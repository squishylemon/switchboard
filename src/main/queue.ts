// Messages that wait for their turn: until Claude is through with the one before, or until a usage limit
// has reset. This keeps the list, also over a restart, and says when the next one goes out; the session
// runner sends it.
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Account, Attachment, PermissionMode, QueuedMessage, SessionQueue } from '../shared/types'
import type { AccountManager } from './accounts'
import { APART, MARGIN, starts, TOO_LATE } from './continuing'
import { log } from './log'
import { dataDir } from './paths'
import { store } from './store'

export interface StoredMessage extends QueuedMessage {
  cwd: string
  /** Written in the office, so it's for the team. */
  office: boolean
  /** It starts the session, unless another one did meanwhile. */
  fresh: boolean
}

export interface StoredQueue extends SessionQueue {
  messages: StoredMessage[]
  /** Claude is working on what came before. Still set at a start, that was never finished. */
  working: boolean
}

const CHECK_EVERY = 5_000

interface Host {
  changed(sessionId: string, queue: SessionQueue | null): void
  /** Claude, or an agent of its in the background, isn't through yet, or something else goes first. */
  occupied(sessionId: string): boolean
  /** Why it can't go out now, whatever the limits say. */
  problem(sessionId: string, m: StoredMessage): string | null
  /** The accounts it may use, and the one it would, given which are at their limit. */
  candidates(m: StoredMessage): Account[]
  choose(sessionId: string, accountId: string | null, limited: (a: Account) => boolean): Account | null
  recheck(sessionId: string, accounts: Account[]): Promise<void>
  send(sessionId: string, m: StoredMessage, attachments: Attachment[], how: { account: string } | { interject: true }): Promise<unknown>
}

const filesDir = (): string => join(dataDir(), 'queue')
/** Attachments can be large, so they have a file of their own beside the list. */
const fileOf = (m: StoredMessage): string => join(filesDir(), `${m.id}.json`)

export class MessageQueue {
  private timer: NodeJS.Timeout | null = null
  private soon: NodeJS.Timeout | null = null
  private started = false
  private closed = false
  private checking = false
  private again = false
  /** Messages the user is changing right now. */
  private editing = new Set<string>()

  constructor(private accounts: AccountManager, private host: Host) {
    for (const [id, q] of Object.entries(this.list)) {
      if (!Array.isArray(q?.messages) || !q.messages.length) { delete this.list[id]; continue }
      for (const m of q.messages) {
        // Nobody knows whether it got there, and it mustn't go out twice.
        if (m.state === 'sending') Object.assign(m, { state: 'waiting', held: 'unsure' })
        else if (q.working) m.held ??= 'closed'
      }
      q.working = false
    }
    this.tidy()
  }

  private get list(): Record<string, StoredQueue> {
    return store.data.queues
  }

  /** Files of messages that are gone. */
  private tidy(): void {
    const known = new Set(Object.values(this.list).flatMap((q) => q.messages.map((m) => `${m.id}.json`)))
    try {
      for (const f of readdirSync(filesDir())) if (!known.has(f)) rmSync(join(filesDir(), f), { force: true })
    } catch {
      // There are none.
    }
  }

  all(): Record<string, StoredQueue> {
    return this.list
  }

  get(sessionId: string): StoredQueue | undefined {
    return this.list[sessionId]
  }

  private find(sessionId: string, id: string): StoredMessage | undefined {
    return this.list[sessionId]?.messages.find((m) => m.id === id)
  }

  /** The one whose turn it is. */
  private head(sessionId: string): StoredMessage | undefined {
    return this.list[sessionId]?.messages.find((m) => !m.held)
  }

  /** Whether a new message has to line up. It doesn't behind ones that wait for the user. */
  open(sessionId: string): boolean {
    const m = this.head(sessionId)
    return !!m && !m.problem
  }

  private changed(sessionId: string): void {
    store.save()
    this.host.changed(sessionId, this.list[sessionId] ?? null)
  }

  add(sessionId: string, m: StoredMessage, attachments: Attachment[], working: boolean): void {
    if (attachments.length) {
      mkdirSync(filesDir(), { recursive: true })
      writeFileSync(fileOf(m), JSON.stringify(attachments))
    }
    const q = (this.list[sessionId] ??= { messages: [], waits: null, working })
    // It goes out before the ones that wait for the user, so that's where it stands.
    const held = q.messages.findIndex((x) => x.held)
    q.messages.splice(held < 0 ? q.messages.length : held, 0, m)
    q.working = working
    this.changed(sessionId)
    store.flush()
    this.poke()
  }

  private drop(sessionId: string, id: string): void {
    const q = this.list[sessionId], m = this.find(sessionId, id)
    if (!q || !m) return
    q.messages = q.messages.filter((x) => x !== m)
    if (!q.messages.length) delete this.list[sessionId]
    this.editing.delete(id)
    this.changed(sessionId)
    store.flush()
    if (m.files.length) try { rmSync(fileOf(m), { force: true }) } catch { /* tidy() gets it at the next start */ }
  }

  remove(sessionId: string, id: string): void {
    if (this.find(sessionId, id)?.state === 'waiting') this.drop(sessionId, id)
    this.poke()
  }

  /** Bypass was turned on or off: that counts for the ones that wait, too. */
  bypass(sessionId: string, mode: PermissionMode): void {
    const those = (this.list[sessionId]?.messages ?? []).filter((m) => m.state === 'waiting' && m.permissionMode !== mode && (mode === 'bypassPermissions' || m.permissionMode === 'bypassPermissions'))
    for (const m of those) m.permissionMode = mode
    if (those.length) this.changed(sessionId)
  }

  /** While it's being changed, it doesn't go out. */
  setEditing(id: string, on: boolean): void {
    this.editing[on ? 'add' : 'delete'](id)
    if (!on) this.poke()
  }

  /** The window was loaded afresh, so nobody is changing anything. */
  noEditing(): void {
    this.editing.clear()
  }

  edit(sessionId: string, id: string, text: string): void {
    const m = this.find(sessionId, id)
    if (m?.state !== 'waiting') throw new Error('This message was already sent.')
    if (!text.trim() && !m.files.length) throw new Error('A message can’t be empty. Remove it instead.')
    m.text = text.trim()
    this.changed(sessionId)
  }

  move(sessionId: string, id: string, delta: number): void {
    const list = this.list[sessionId]?.messages ?? []
    const from = list.findIndex((m) => m.id === id), to = from + Math.sign(delta)
    if (from < 0 || !list[to] || list[from].state === 'sending' || list[to].state === 'sending') return
    ;[list[from], list[to]] = [list[to], list[from]]
    this.changed(sessionId)
  }

  /** None of a session's messages goes out by itself any more, until release(). */
  hold(sessionId: string, why: NonNullable<QueuedMessage['held']>): void {
    const free = this.list[sessionId]?.messages.filter((m) => !m.held && m.state === 'waiting') ?? []
    if (!free.length) return
    for (const m of free) m.held = why
    this.list[sessionId].waits = null
    this.changed(sessionId)
  }

  /** `only`: just the ones held for this. */
  release(sessionId: string, only?: QueuedMessage['held']): void {
    const held = this.list[sessionId]?.messages.filter((m) => m.held && (!only || m.held === only)) ?? []
    if (!held.length) return
    for (const m of held) Object.assign(m, { held: null, problem: null })
    this.changed(sessionId)
    this.poke()
  }

  /** What Claude is doing in this session. */
  follow(sessionId: string, working: boolean): void {
    const q = this.list[sessionId]
    // When Switchboard closes, Claude stops too, but isn't through.
    if (!q || this.closed) return
    if (q.working !== working) { q.working = working; store.save() }
    if (!working) this.poke()
  }

  /** Accounts are ready. */
  start(): void {
    this.started = true
    this.timer = setInterval(() => void this.check(), CHECK_EVERY)
    void this.check()
  }

  stop(): void {
    this.started = false
    this.closed = true
    if (this.timer) clearInterval(this.timer)
    if (this.soon) clearTimeout(this.soon)
  }

  /** Something changed that may let one go. */
  poke(delay = 200): void {
    if (!this.started || this.soon) return
    this.soon = setTimeout(() => {
      this.soon = null
      void this.check()
    }, delay)
  }

  private async check(): Promise<void> {
    if (this.checking) { this.again = true; return }
    this.checking = true
    try {
      const at = (id: string) => this.head(id)?.at ?? Infinity
      for (const id of Object.keys(this.list).sort((a, b) => at(a) - at(b))) {
        if (!this.started) return
        await this.next(id).catch((e) => log({ kind: 'error', sessionId: id, summary: `A queued message didn’t go out: ${(e as Error).message}` }))
      }
    } finally {
      this.checking = false
      if (this.again) { this.again = false; this.poke() }
    }
  }

  /** Send a session's next message if its time has come. */
  private async next(id: string): Promise<void> {
    const m = this.head(id)
    if (!m || !this.ready(id, m)) return
    const problem = this.host.problem(id, m)
    if (problem !== m.problem) { m.problem = problem; this.changed(id) }
    if (problem) return
    const waited = this.list[id].waits
    if (waited && Date.now() - waited.at > TOO_LATE) return this.hold(id, 'late')
    let acc = this.host.choose(id, m.accountId, (a) => this.limited(id, a))
    if (!acc) return this.wait(id, m)
    if (starts.id !== id && Date.now() - starts.last < APART) return this.poke(APART - (Date.now() - starts.last))
    if (waited) {
      // The reset is only what we were told. Asking costs nothing, a message does.
      await this.host.recheck(id, [acc])
      if (!this.started || !this.ready(id, m)) return
      if (starts.id !== id && Date.now() - starts.last < APART) return this.poke(APART)
      acc = this.host.choose(id, m.accountId, (a) => this.limited(id, a))
      if (!acc) return this.wait(id, m)
    }
    await this.go(id, m, { account: acc.id })
  }

  private ready(id: string, m: StoredMessage): boolean {
    return this.head(id) === m && m.state === 'waiting' && !this.editing.has(m.id) && !this.host.occupied(id)
  }

  /** Until when an account is at its limit. After a wait the last reading counts as well, not only what the CLI said. */
  private until(id: string, a: Account): number {
    return this.list[id]?.waits ? this.accounts.blockedUntil(a.id, a.limitedReason ?? '') : a.limitedUntil ?? 0
  }

  private limited(id: string, a: Account): boolean {
    const now = Date.now(), w = this.list[id]?.waits
    // Clocks don't quite agree, so it isn't the very second.
    return this.until(id, a) > now || (!!w && w.accountId === a.id && now < w.at && now >= w.at - MARGIN)
  }

  private wait(id: string, m: StoredMessage): void {
    if (!store.data.settings.autoContinue) return this.hold(id, 'off')
    const q = this.list[id], now = Date.now()
    const able = this.host.candidates(m)
    if (!able.length) return
    const first = able.reduce((best, a) => (this.until(id, a) < this.until(id, best) ? a : best))
    const until = this.until(id, first)
    if (until <= now) return // in the seconds after the reset
    const waits = { at: until + MARGIN, accountId: first.id, limit: first.limitedReason ?? 'usage limit' }
    if (q.waits && q.waits.accountId === waits.accountId && q.waits.at === waits.at) return
    q.waits = waits
    this.changed(id)
  }

  /** From here on it counts as sent. If Switchboard ends in the middle of it, the user has to say what happens. */
  private async go(id: string, m: StoredMessage, how: { account: string } | { interject: true }): Promise<void> {
    const before = m.held
    try {
      const attachments = m.files.length ? (JSON.parse(readFileSync(fileOf(m), 'utf8')) as Attachment[]) : []
      Object.assign(m, { state: 'sending', held: null, problem: null })
      this.changed(id)
      store.flush()
      if (!('interject' in how)) Object.assign(starts, { last: Date.now(), id })
      await this.host.send(id, m, attachments, how)
    } catch (e) {
      Object.assign(m, { state: 'waiting', held: before })
      this.hold(id, 'failed')
      m.problem = m.files.length && (e as NodeJS.ErrnoException).code === 'ENOENT' ? 'Its attachments are gone. Remove it and send it again.' : (e as Error).message
      this.changed(id)
      throw e
    }
    if (this.list[id]) this.list[id].waits = null
    this.drop(id, m.id)
  }

  /** The user wants this one sent now: into the running turn, or without waiting for a limit. */
  async now(id: string, messageId: string, running: () => boolean): Promise<void> {
    const m = this.find(id, messageId)
    if (m?.state !== 'waiting') return
    if (running()) return this.go(id, m, { interject: true })
    const problem = this.host.problem(id, m)
    if (problem) { m.problem = problem; this.changed(id); throw new Error(problem) }
    const limited = (a: Account) => (a.limitedUntil ?? 0) > Date.now()
    await this.host.recheck(id, this.host.candidates(m).filter(limited))
    if (this.find(id, messageId) !== m || (m.state as QueuedMessage['state']) === 'sending') return
    if (running()) return this.go(id, m, { interject: true })
    // Still at the limit as far as we know: then Claude Code has the last word, and the session goes on after it.
    const able = this.host.candidates(m)
    const acc = this.host.choose(id, m.accountId, limited) ?? able.find((a) => a.id === (m.accountId ?? store.data.sessionAccounts[id])) ?? able[0]
    if (!acc) throw new Error('No account is signed in and turned on.')
    await this.go(id, m, { account: acc.id })
  }
}

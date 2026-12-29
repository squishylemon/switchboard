// The outreach of one project: its accounts, what came in, and the drafts on their way out. Whether
// something may go out is decided here and nowhere else: not by the window, and not by an agent.
import { homedir } from 'node:os'
import { createHash, randomUUID } from 'node:crypto'
import { existsSync, renameSync } from 'node:fs'
import { basename } from 'node:path'
import {
  AI_NOTE, AI_NOTES, APPROVAL_MS, DRAFT_LABEL, REPORT_MAX, REPORTS_A_DAY, ROLES_OUT, canApprove, canEdit, connectionId, lengthOf, noteOf, roleKinds, seenOption,
  type ChannelId, type ChannelInfo, type Connection, type Consent, type ConsentOffer, type Draft, type DraftFile, type DraftInput, type DraftKind, type GroupKind, type GroupPost, type GroupText, type Item, type Mode, type OutreachEvent, type OutreachState, type ProblemReport, type ReportDiff, type ReportInput, type Role, type ServiceAccount, type ServiceState
} from '../../shared/outreach'
import { CHANNELS } from '../../shared/channels'
import { SERVICES, channelVia } from '../../shared/services'
import type { SessionRuntime } from '../../shared/types'
import { UNSEEN } from '../../shared/unseen'
import { ChannelError, type Answer, type Ask, type AskFn, type Channel, type Identity, type Line, type Outgoing, type Sent, type Tokens } from './channel'
import { checkedUrl } from '../media'
import { canShootWindows } from '../video/shots'
import { howItGoes } from './agents'
import { wrongAhead } from './ahead'
import { Duty, noDuty, type DutyWorld, type SavedDuty } from './duty'
import { attach, captionsOf, takeFiles, unchanged, type KnownFile } from './files'
import { written } from './format'
import { judge, sender, type Send } from './http'
import buffer from './services/buffer'
import type { Service } from './services/service'
import zernio from './services/zernio'
import { refreshed, revoke, signIn } from './signIn'
import { clean, hasSecret, linkOn, scrub, untrusted, warningsFor } from './text'
import { looksLikeWeakness, privateIn } from '../board/check'
import { alike, noted, pagesOf, tight, unusual, withNote } from './unasked'
import { lock, noVault, unlock } from './vault'
import { ReportQueue, type SavedWork, type Sessions } from './work'

const DAY = 24 * 3600_000
const READ_EVERY = 10 * 60_000
/** How far back a new connection looks, and how long what it found is kept. */
const FIRST_LOOK = 14 * DAY
const KEEP_ITEMS = 30 * DAY
const KEEP_LOG = 365 * DAY
const MAX_ITEMS = 2000
const MAX_WAITING = 200
/** Reports that may wait for a session without the user having seen them. */
const MAX_QUEUED = 20
/** Between two drafts on the same channel. */
const GAP = 3000

const FILES = import.meta.glob<Channel>('./channels/*.ts', { eager: true, import: 'default' })
// Pure, so that Switchboard Lite is built without it.
const ADAPTERS: Record<ChannelId, Channel> = /* @__PURE__ */ (() => Object.fromEntries(Object.entries(FILES).map(([f, a]) => [f.replace(/^.*\/|\.ts$/g, ''), a])))()

const THROUGH: Record<string, Service> = /* @__PURE__ */ (() => ({ buffer, zernio }))()

/** Channels that aren't connected directly: Bluesky's own way was never tried with a real account, and Buffer and Zernio cover it. */
export const UNTESTED = /* @__PURE__ */ new Set<ChannelId>(['bluesky'])

interface SavedConnection extends Pick<Connection, 'id' | 'channel' | 'role' | 'aiNote' | 'autoPaused' | 'error' | 'pausedUntil' | 'readAt'>, Partial<Pick<Connection, 'videoSeen' | 'via'>> {
  fields: Record<string, string>
  tokens: Tokens | null
  who: Identity
  expired: boolean
  cursor: string | null
  /** Failures in a row, and when to look again after one. */
  failures: number
  retryAt: number
}

/** The key of a service. Each of its connections has a copy of it in its fields, so that they work like any other. */
interface SavedService {
  id: string
  token: string
  who: string
  accounts: Omit<ServiceAccount, 'used'>[]
  error: string | null
}

interface SavedItem extends Item {
  connection: string
  ref: string
  thread: string
  where: string
  seenAt: number
  /** Support looked at it by itself, or it's from before it did. */
  looked?: true
}

interface Approval {
  by: 'you' | 'consent'
  at: number
  stamp: string
}

type Kept = 'shown' | 'id' | 'group' | 'version' | 'edits' | 'by' | 'createdAt' | 'status' | 'way' | 'reason' | 'approvedAt' | 'approvedBy' | 'sentAt' | 'url'
interface SavedDraft extends Omit<DraftInput, 'files'>, Pick<Draft, Kept> {
  files: KnownFile[]
  connection: string
  ref: string | null
  thread: string | null
  where: string | null
  /** Used up by sending. */
  approval: Approval | null
  triedAt: number
  trace: string | null
}

interface SavedConsent extends Consent {
  /** Identity.id of the account and place it's for. */
  who: string
  /** What the text says about this connection. When that isn't true any more, the consent ends. */
  terms: string
}

interface Saved extends SavedWork {
  version: 1
  duty: SavedDuty
  connections: SavedConnection[]
  services: SavedService[]
  items: SavedItem[]
  drafts: SavedDraft[]
  /** The texts of posts for many channels, by their group's id. */
  groups: Record<string, GroupPost>
  reports: ProblemReport[]
  modes: Record<Role, Mode>
  consents: SavedConsent[]
  log: OutreachEvent[]
  /** The project's own pages, as the user entered them. Links to them can go out unasked. */
  pages: string[]
  /** What was published automatically, for the limits. */
  counted: { at: number; connection: string; kind: DraftKind; item: string | null; thread: string | null }[]
  /** Fingerprints of the texts that went out, so that none does twice. */
  out: string[]
}

export interface OutreachWorld {
  /** The project's name and folders, as they are now. */
  project(): { name: string; folders: string[] }
  file: string
  /** The folder with the videos Switchboard made for this project. */
  videos: string
  open(url: string): unknown
  copy(text: string): void
  emit(state: OutreachState): void
  log(level: 'info' | 'warn' | 'error', text: string): void
  /** The one switch that stops everything. */
  stopped(): boolean
  /** The name of another project that uses this (Identity.only), or null. */
  usedBy?(channel: ChannelId, only: string): Promise<string | null>
  /** Before this project's file is written for the first time. */
  begin?(): Promise<void>
  /** For work on reports. Without them, released ones only wait. */
  sessions?: Sessions
  /** For what the two begin by themselves. */
  duty?: DutyWorld
  /** People who are about to begin by themselves, in any project. */
  taken?(): string[]
  /** Whether one of these files shows a program's window, or a page of a server on this computer. */
  windowShot?(paths: string[]): boolean
  /** Leads requests somewhere else, for tests. */
  to?(url: string): string
}

type GroupInput = GroupText & { kind: GroupKind; files: DraftFile[]; /** What people read in its video. */ shown?: string; /** Per channel. */ options: Record<string, Record<string, string>>; /** Channels to leave out, and why. */ without: Record<string, string> }
interface GroupMade {
  group: string
  drafts: { id: string; channel: ChannelId; kind: DraftKind; text: 'whole' | 'short'; status: 'waits for the user' | 'goes out' | 'waits for the user, who then posts it by hand'; why: string | null; note?: string }[]
  leftOut: { channel: ChannelId; why: string }[]
}

/** A part of what the user agrees to for Support. Consents with another wording of it end, so they're asked again. */
const REPORTS_TERM = `When the Support specialist makes a report of a message, a Claude session starts on it by itself, at most ${REPORTS_A_DAY} in 24 hours for this project and one at a time. It uses your plan. The session works in a copy of the project and asks you before it runs a command, changes a file, uses a connector or looks something up on the web. Nothing from it gets into your project unless you put it there yourself.`

/** The same for both: nobody has to give them a job any more. Who agreed before that is asked again. */
const BEGINS_TERM: Record<Role, string> = {
  marketing: 'Nobody has to give them a job for that: they begin by themselves after new commits, finished jobs in the studio, new parts of the changelog and new version tags, until you turn that off under “By themselves”. So people can read about work before you have released it, also when its repository is private.',
  support: 'Nobody has to give them a job for that: they begin by themselves when new messages come in, until you turn that off under “By themselves”.'
}

const pagesTerm = (pages: string[]): string => (pages.length ? `\nLinks to these pages of yours go out, too: ${pages.join(', ')}` : '')

const hash = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex')
const empty = (): Saved => ({ version: 1, connections: [], services: [], items: [], drafts: [], groups: {}, reports: [], modes: { marketing: 'picked', support: 'picked' }, consents: [], log: [], counted: [], out: [], reportsPaused: false, starts: [], trees: {}, pages: [], duty: noDuty() })
const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms).unref())
type Line_ = Pick<SavedConnection, 'channel' | 'via' | 'fields'>
/** A channel as a connection has it. */
const infoOf = (c: Pick<SavedConnection, 'channel' | 'via'>): ChannelInfo => channelVia(c.channel, c.via)!
const adapters = new Map<string, Channel>()
/** What talks to it. */
const adapterOf = (c: Pick<SavedConnection, 'channel' | 'via'>): Channel => {
  if (!c.via) return ADAPTERS[c.channel]
  const key = `${c.via} ${c.channel}`
  if (!adapters.has(key)) adapters.set(key, THROUGH[c.via].channel(c.channel))
  return adapters.get(key)!
}
/** Who answers, for messages about a request. */
const answersAs = (c: Pick<SavedConnection, 'channel' | 'via'>): string => (c.via ? SERVICES[c.via].name : CHANNELS[c.channel].name)
const secretsIn = (c: Line_): Record<string, string> => Object.fromEntries(infoOf(c).fields.filter((f) => f.secret).map((f) => [f.key, c.fields[f.key] ?? '']))
const sorted = (o: Record<string, string>) => Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1))
const plural: Record<DraftKind, string> = { reply: 'replies', post: 'posts', release: 'releases', video: 'videos' }
const list = (a: string[]) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : (a[0] ?? ''))
/** Somebody wrote the part that talks to it. */
const canConnect = (info: ChannelInfo): boolean => info.signIn !== 'none' && !!ADAPTERS[info.id] && !UNTESTED.has(info.id) && info.fields.length > 0
const autoKinds = (info: ChannelInfo): DraftKind[] => (info.level === 'automatic' ? (Object.keys(info.auto ?? {}) as DraftKind[]) : [])
/** At the start of a sentence, and inside one. */
const roleName = (r: Role) => (r === 'marketing' ? 'The Marketer' : 'The Support specialist')
const theRole = (r: Role) => roleName(r).replace('The', 'the')

export class ProjectOutreach {
  private data = empty()
  private loaded = false
  private blocked: string | null = null
  private unreadable = false
  private loading: Promise<void> | null = null
  private writing: Promise<unknown> = Promise.resolve()
  private telling: NodeJS.Timeout | null = null
  /** Sign-ins and first checks that are going on. */
  /** Keys of services that are being checked, and what went wrong with one. */
  private checking = new Map<string, string | null>()
  private newKeys = new Set<string>()
  /** The check of a service that counts. One that was called off doesn't bring its key back. */
  private checks = new Map<string, object>()
  private connecting = new Map<string, { stop: AbortController; error: string | null; code: ((code: string) => void) | null }>()
  /** One thing at a time per connection. */
  private lanes = new Map<string, Promise<unknown>>()
  private pumping = new Set<string>()
  private closed = false
  /** The project's file is deleted. Nothing writes it again, whatever was still going on. */
  private over = false
  private queue: ReportQueue
  readonly duty: Duty

  constructor(readonly id: string, private world: OutreachWorld) {
    this.queue = new ReportQueue({
      data: () => this.data, save: () => this.save(), changed: () => this.changed(), tell: () => this.tell(), stopped: () => world.stopped(), closed: () => this.closed || !this.loaded,
      project: id, folders: () => world.project().folders, sessions: world.sessions, secrets: () => this.secrets(),
      log: (text) => world.log('warn', text),
      event: (what, text, r) => this.event({ what, text, channel: r.channel, role: 'support', by: r.by, approvedBy: r.releasedBy })
    })
    this.duty = new Duty({
      data: () => this.data.duty, save: () => this.save(), tell: () => this.tell(), stopped: () => world.stopped(), closed: () => this.closed || !this.loaded,
      project: id, folders: () => world.project().folders, world: world.duty, taken: () => world.taken?.() ?? [],
      channel: (what) => this.data.connections.some((c) => this.takes(c, what)),
      waiting: () => this.unanswered().map((i) => ({ id: i.id, size: (i.title?.untrusted.length ?? 0) + i.text.untrusted.length })).reverse(),
      looked: (ids) => { for (const i of this.data.items) if (ids === 'all' || ids.includes(i.id)) i.looked = true },
      how: () => howItGoes(this.view(), 'marketing'),
      wrote: (kind, by) => Math.max(0, ...this.data.drafts.filter((x) => x.group && (!kind || x.group.kind === kind) && (!by || x.by === by)).map((x) => x.createdAt)),
      log: (text, role) => world.log('info', `${role === 'marketing' ? 'Marketing' : 'Support'}: ${text}`)
    })
  }

  /* ---------- Loading and saving ---------- */

  /** Read what's on the disk. When that fails, it's tried again the next time somebody asks. */
  async load(): Promise<void> {
    if (this.loaded) return
    this.loading ??= this.read_().finally(() => (this.loading = null))
    await this.loading
  }

  private async read_(): Promise<void> {
    this.unreadable = false
    this.blocked = await noVault()
    if (this.blocked) return
    try {
      const saved = await unlock<Saved>(this.world.file)
      this.data = { ...empty(), ...saved }
      this.data.duty = { ...noDuty(), ...this.data.duty }
      this.loaded = true
      // Most projects never use this, so looking alone makes no file.
      if (!saved) return
    } catch {
      // The keychain may only be locked right now, so nothing is thrown away.
      this.unreadable = true
      this.blocked = 'The accounts of this project can’t be read. They belong to another user or computer, or the system’s keychain is locked.'
      return
    }
    // Switchboard ended while these were going out. Nobody can know from here whether they did.
    for (const d of this.data.drafts) if (d.status === 'sending') this.unknown(d, 'Switchboard ended while this was going out.')
    // An update can change what a channel allows.
    this.checkConsents()
    this.sweep()
    this.tidy()
    await this.queue.restore()
    await this.save()
  }

  private async ready(): Promise<void> {
    await this.load()
    if (this.blocked) throw new Error(this.blocked)
  }

  /** On the disk when it's done. */
  private save(): Promise<void> {
    const now = this.writing.then(async () => {
      if (this.over) return
      if (!existsSync(this.world.file)) await this.world.begin?.()
      await lock(this.world.file, this.data)
    })
    this.writing = now.catch(() => {})
    return now
  }

  private changed(): void {
    this.save().catch((e) => this.world.log('error', `Outreach: couldn’t save (${(e as Error).message})`))
    this.tell()
  }

  private tell(): void {
    this.telling ??= setTimeout(() => {
      this.telling = null
      // Before it's read there's only an empty one to show.
      if (!this.closed && (this.loaded || this.blocked)) this.world.emit(this.view())
    }, 100)
  }

  /** Put the unreadable file aside and begin with nothing. */
  async startOver(): Promise<void> {
    await this.load()
    if (!this.unreadable) return
    if (existsSync(this.world.file)) renameSync(this.world.file, `${this.world.file}.broken-${Date.now()}`)
    await this.load()
    this.tell()
  }

  private tidy(): void {
    const d = this.data
    const now = Date.now()
    d.items = d.items.filter((i) => i.seenAt > now - KEEP_ITEMS).slice(0, MAX_ITEMS)
    // What there's a copy or a turn for stays until the user has decided.
    const open = (r: ProblemReport) => !!r.work && (['queued', 'working', 'ready'].includes(r.work.state) || !!d.trees[r.id])
    d.reports = d.reports.filter((r) => open(r) || (r.status === 'waiting' ? d.items.some((i) => i.id === r.source) : r.createdAt > now - KEEP_ITEMS))
    d.log = d.log.filter((e) => e.at > now - KEEP_LOG).slice(0, 5000)
    d.counted = d.counted.filter((c) => c.at > now - DAY || (c.item && d.items.some((i) => i.id === c.item)))
    d.out = d.out.slice(-10_000)
    let old = 0
    d.drafts = d.drafts.filter((x) => !['sent', 'rejected', 'failed'].includes(x.status) || ++old <= 300)
    d.groups = Object.fromEntries(Object.entries(d.groups).filter(([id]) => d.drafts.some((x) => x.group?.id === id)))
  }

  private secrets(more: Record<string, string> = {}): string[] {
    const all = [
      ...this.data.services.map((s) => s.token), ...this.newKeys,
      ...this.data.connections.flatMap((c) => [...channelVia(c.channel, c.via)?.fields.filter((f) => f.secret).map((f) => c.fields[f.key]) ?? [], c.tokens?.access, c.tokens?.refresh, ...Object.values(c.tokens?.extra ?? {})]),
      ...Object.values(more)
    ].filter((s): s is string => !!s)
    // The key in a webhook's address opens it in any other spelling of the address, too. The part of a token
    // after the colon is the secret one, and an application password is as good without its spaces.
    return [...all, ...all.flatMap((s) => [...(URL.canParse(s) ? new URL(s).pathname.split('/') : s.split(':')), s.replace(/\s+/g, '')].filter((p) => p.length >= 20))]
  }

  private event(e: Partial<OutreachEvent> & Pick<OutreachEvent, 'what' | 'text'>): void {
    const text = scrub(e.text, this.secrets())
    this.data.log.unshift({ at: Date.now(), channel: null, role: null, by: null, approvedBy: null, url: null, ...e, text })
    this.world.log(['sent', 'mode', 'report'].includes(e.what) ? 'info' : 'warn', `Outreach: ${text}${e.url ? ` ${e.url}` : ''}`)
  }

  /* ---------- What the window sees ---------- */

  async state(): Promise<OutreachState> {
    await this.load()
    return this.view()
  }

  private view(): OutreachState {
    const d = this.data
    const connections = d.connections.filter((c) => CHANNELS[c.channel]).map((c): Connection => {
      const now = this.connecting.get(c.id)
      return {
        id: c.id, channel: c.channel, via: c.via ?? null, role: c.role, status: now && !now.error ? (now.code ? 'code' : 'connecting') : c.expired ? 'expired' : 'connected',
        account: c.who.name, place: c.who.place, url: c.who.url, able: this.able(c), ...(c.who.max ? { max: c.who.max } : {}),
        aiNote: c.aiNote || !!infoOf(c).ai.required, videoSeen: c.videoSeen ?? null, autoPaused: c.autoPaused, error: now?.error ?? c.error, pausedUntil: c.pausedUntil && c.pausedUntil > Date.now() ? c.pausedUntil : null, readAt: c.readAt
      }
    })
    for (const [id, now] of this.connecting) {
      if (connections.some((c) => c.id === id)) continue
      const [channel, role] = id.split(':')
      connections.push({ id, channel, via: null, role: (role as Role) ?? null, status: now.error ? 'off' : now.code ? 'code' : 'connecting', account: null, place: null, url: null, able: [], aiNote: true, videoSeen: null, autoPaused: null, error: now.error, pausedUntil: null, readAt: null })
    }
    return {
      project: this.id, blocked: this.blocked, unreadable: this.unreadable, stopped: this.world.stopped(),
      modes: { ...d.modes }, pages: [...d.pages], consents: d.consents.map(({ who: _w, terms: _t, ...c }) => c), connectable: Object.values(CHANNELS).filter(canConnect).map((i) => i.id), services: this.services(), connections,
      items: d.items.map(({ connection: _c, ref: _r, thread: _t, where: _w, seenAt: _s, looked: _l, ...i }) => i),
      drafts: d.drafts.map((x) => this.show(x)), groups: { ...d.groups }, reports: d.reports, reportsPaused: d.reportsPaused, log: d.log.slice(0, 500),
      duty: { marketing: this.duty.look('marketing'), support: this.duty.look('support'), every: d.duty.every, ahead: d.duty.ahead.on, program: d.duty.program && basename(d.duty.program), programs: canShootWindows }
    }
  }

  private show(x: SavedDraft): Draft {
    const { files, connection, ref: _r, thread: _t, where, approval, triedAt: _a, trace: _c, ...rest } = x
    const c = this.connection(connection)
    const missing = this.missing(x)
    const name = CHANNELS[x.channel]?.name ?? x.channel
    const goesTo = this.infoFor(x)?.options?.flatMap((o) => (o.goesTo !== undefined && x.options[o.key] ? [o.goesTo + x.options[o.key].replace(/\s+/g, ' ')] : [])) ?? []
    return {
      ...rest,
      via: (x.way === 'direct' && c?.via) || null,
      edits: x.edits ?? 0,
      files: files.map(({ size: _s, sha256: _h, ...f }) => f),
      warnings: warningsFor(this.wordsOf(x).join('\n'), this.secretPlaces()),
      ...(x.group ? { ownWarnings: this.ownWarnings(x) } : {}),
      missing, stamp: missing.length ? null : this.stamp(x),
      to: [name, x.way === 'direct' ? (c?.via ? `through ${c.who.place}` : c?.who.place) : null, ...goesTo, where, c?.who.name && x.way === 'direct' ? `as ${c.who.name}` : null].filter(Boolean).join(', '),
      approvedUntil: approval ? approval.at + APPROVAL_MS : null,
      waits: this.waitsFor(x)
    }
  }

  private waitsFor(d: SavedDraft): Draft['waits'] {
    const c = this.connection(d.connection)
    if (d.status !== 'approved' || d.way !== 'direct' || !d.approval || !c) return null
    const now = Date.now()
    if ((c.pausedUntil ?? 0) > now) return { why: 'break', until: Math.max(c.pausedUntil!, c.retryAt) }
    if (c.retryAt > now) return { why: 'lost', until: c.retryAt }
    if (d.approval.by === 'you') return null
    if (c.autoPaused) return { why: 'paused', until: null }
    const limit = this.limitOf(d)
    return limit.until > now ? { ...limit, until: Number.isFinite(limit.until) ? limit.until : null } : null
  }

  private secretPlaces(): string[] {
    return this.data.connections.flatMap((c) => (c.who.secretPlace && c.who.place ? [c.who.place] : []))
  }

  /** The channel a draft goes to, the way it goes there. By hand, or without a connection: the channel by itself. */
  private infoFor(d: Pick<SavedDraft, 'channel' | 'way' | 'connection'>): ChannelInfo {
    return channelVia(d.channel, d.way === 'direct' ? this.connection(d.connection)?.via : null)!
  }

  /** The same for a role that hasn't written anything yet. */
  private infoNow(channel: ChannelId, role: Role): ChannelInfo | undefined {
    const own = Object.hasOwn(CHANNELS, channel) ? CHANNELS[channel] : undefined
    return own && channelVia(channel, this.connection(connectionId(own, role))?.via)
  }

  private connection(id: string): SavedConnection | undefined {
    return this.data.connections.find((c) => c.id === id)
  }

  /** Whether this project is connected with something only one can use (Identity.only). */
  async uses(channel: ChannelId, only: string): Promise<boolean> {
    await this.load()
    return this.data.connections.some((c) => c.channel === channel && c.who.only === only)
  }

  private need(id: string): SavedConnection {
    const c = this.connection(id)
    if (!c || !CHANNELS[c.channel]) throw new Error('That channel isn’t connected.')
    return c
  }

  private able(c: SavedConnection): DraftKind[] {
    const info = infoOf(c)
    return (Object.keys(info.max) as DraftKind[]).filter((k) => info.can[k].way === 'direct' && (info.can[k].needs ?? []).every((f) => c.fields[f] || (c.tokens && info.fields.some((x) => x.key === f && x.once))) && !c.who.cannot?.includes(k))
  }

  /* ---------- Connecting ---------- */

  async connect(channel: ChannelId, role: Role | null, input: Record<string, string>): Promise<void> {
    await this.ready()
    const info = CHANNELS[channel]
    const adapter = ADAPTERS[channel]
    if (!info || !canConnect(info)) throw new Error('There’s nothing to connect there.')
    if (info.perRole && !ROLES_OUT.includes(role!)) throw new Error('Say who it’s for: the Marketer or the Support specialist.')
    const id = connectionId(info, role ?? 'marketing')
    const through = this.connection(id)?.via
    if (through) throw new Error(`${info.name} goes through ${SERVICES[through].name} in this project. Turn it off there first.`)
    if (this.connecting.get(id)?.error === null) throw new Error(`${info.name} is being connected already.`)
    const old = this.connection(id)
    const fields: Record<string, string> = {}
    for (const f of info.fields) {
      // Left out: as it was, to sign in again without typing everything.
      const v = typeof input?.[f.key] === 'string' ? clean(input[f.key]).trim().slice(0, 4000) : (old?.fields[f.key] ?? '')
      if (v) fields[f.key] = v
      else if (!f.optional) throw new Error(`Fill in “${f.label}”.`)
    }
    const wrong = adapter.checkFields(fields)
    if (wrong) throw new Error(wrong)
    // A key goes to the server it was typed for, and to no other. (The form shows this at the field.)
    const kept = old && info.fields.find((f) => f.secret && fields[f.key] && !(typeof input?.[f.key] === 'string'))
    if (kept) {
      const known = this.hosts(old)
      if (this.hosts({ channel, fields }).some((h) => !known.includes(h))) throw new Error(`Type “${kept.label}” again: the address leads to another server now, and the saved one isn’t sent there.`)
    }
    const now = { stop: new AbortController(), error: null as string | null, code: null as ((code: string) => void) | null }
    this.connecting.set(id, now)
    this.tell()
    const fresh: SavedConnection = { id, channel, role: info.perRole ? role : null, fields, tokens: null, who: { id: '', name: null, place: null, url: null }, expired: false, aiNote: true, autoPaused: null, error: null, pausedUntil: null, readAt: null, cursor: null, failures: 0, retryAt: 0 }
    try {
      const send = this.sender(fresh)
      if (adapter.login) fresh.tokens = await adapter.login.start(this.plainAsk(fresh, send), fields)
      else if (adapter.code) fresh.tokens = await this.withCode(fresh, now)
      else if (adapter.oauth && (!info.signInWith || fields[info.signInWith])) fresh.tokens = await signIn(info.name, adapter.oauth(fields), fields, send, (u) => this.world.open(u), now.stop.signal)
      if (fresh.tokens) fresh.fields = Object.fromEntries(Object.entries(fields).filter(([k]) => !info.fields.find((f) => f.key === k)?.once))
      fresh.who = await adapter.who(this.line(fresh))
      const other = fresh.who.only && (await this.world.usedBy?.(channel, fresh.who.only))
      if (other) throw new Error(`The project “${other}” uses this one already, and only one can. Make another for this project.`)
      if (now.stop.signal.aborted) throw new Error('The sign-in was called off.')
      if (fresh.who.url) fresh.who.url = URL.canParse(fresh.who.url) && new URL(fresh.who.url).protocol === 'https:' ? fresh.who.url : null
      this.connecting.delete(id)
      const before = this.connection(id)
      if (before?.who.id === fresh.who.id) {
        Object.assign(fresh, { aiNote: before.aiNote, videoSeen: before.videoSeen, autoPaused: before.autoPaused, cursor: before.cursor, pausedUntil: before.pausedUntil, readAt: before.readAt })
      }
      this.data.connections = [...this.data.connections.filter((c) => c.id !== id), fresh]
      if (before && before.who.id !== fresh.who.id) this.data.items = this.data.items.filter((i) => i.connection !== id)
      this.checkConsents()
      this.sweep()
      this.changed()
      this.wake()
    } catch (e) {
      const all = this.secrets({ ...secretsIn(fresh), access: fresh.tokens?.access ?? '', refresh: fresh.tokens?.refresh ?? '' })
      now.error = scrub((e as Error).message, all)
      if (now.stop.signal.aborted) this.connecting.delete(id)
      this.tell()
      throw new Error(now.error)
    }
  }

  private async withCode(c: SavedConnection, now: { stop: AbortController; code: ((code: string) => void) | null }): Promise<Tokens> {
    const how = ADAPTERS[c.channel].code!
    const ask = this.plainAsk(c, this.sender(c))
    const { url, keep } = await how.start(ask, c.fields)
    if (new URL(url).protocol !== 'https:' || !this.hosts(c).includes(new URL(url).host)) throw new Error('The sign-in page isn’t on the channel’s own site.')
    const code = await new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Nobody gave the code within ten minutes.')), 10 * 60_000)
      now.code = (v) => (clearTimeout(timer), resolve(v))
      now.stop.signal.addEventListener('abort', () => (clearTimeout(timer), reject(new Error('The sign-in was called off.'))), { once: true })
      this.tell()
      void this.world.open(url)
    })
    now.code = null
    this.tell()
    return how.finish(ask, c.fields, code, keep)
  }

  /** The code from the sign-in page (Connection.status 'code'). */
  code(id: string, code: string): void {
    const give = this.connecting.get(id)?.code
    const v = clean(String(code ?? '')).trim()
    if (!give) throw new Error('No sign-in waits for a code.')
    if (!v || v.length > 500) throw new Error('Paste the code from the page.')
    give(v)
  }

  /** Call a sign-in off, or clear what went wrong with it. */
  cancel(id: string): void {
    this.connecting.get(id)?.stop.abort()
    this.connecting.delete(id)
    this.tell()
  }

  /** Forget everything that came from a connection. */
  private drop(id: string): void {
    this.data.items = this.data.items.filter((i) => i.connection !== id)
    this.data.connections = this.data.connections.filter((c) => c.id !== id)
    this.checkConsents()
    this.tidy()
    this.sweep()
  }

  async disconnect(id: string): Promise<void> {
    await this.ready()
    this.cancel(id)
    const c = this.connection(id)
    if (!c) return
    // Gone here first: nothing starts any more. What's going out right now ends by itself.
    this.drop(id)
    await this.save()
    this.tell()
    const adapter = adapterOf(c)
    if (!adapter || !c.tokens) return
    try {
      const send = this.sender(c)
      const end = adapter.login?.end ?? adapter.code?.end
      if (end) await end(this.plainAsk(c, send), c.tokens)
      else if (adapter.oauth) await revoke(adapter.oauth(c.fields), c.fields, c.tokens, send)
    } catch {
      this.world.log('warn', `Outreach: ${CHANNELS[c.channel].name} couldn’t be told to end the sign-in. The keys are deleted here.`)
    }
  }

  /* ---------- Services: one key for several platforms ---------- */

  private services(): ServiceState[] {
    const known = this.data.services.map((s): ServiceState => {
      const mine = this.data.connections.filter((c) => c.via === s.id)
      const error = this.checking.get(s.id)
      return {
        id: s.id, account: s.who, status: error === null ? 'connecting' : mine.some((c) => c.expired) ? 'expired' : 'connected', error: error ?? s.error,
        accounts: s.accounts.map((a) => ({ ...a, used: mine.some((c) => c.fields.account === a.id) }))
      }
    })
    for (const [id, error] of this.checking) if (!known.some((s) => s.id === id)) known.push({ id, status: error === null ? 'connecting' : 'off', account: null, error, accounts: [] })
    return known
  }

  /** Check a service's key and see which accounts it has. '': the one that's saved, to look again. */
  async connectService(id: string, typed: string): Promise<void> {
    await this.ready()
    const info = Object.hasOwn(SERVICES, id) ? SERVICES[id] : undefined
    const service = THROUGH[id]
    if (!info || !service) throw new Error('Switchboard doesn’t know this service.')
    if (this.checking.get(id) === null) throw new Error(`${info.name} is being connected already.`)
    const old = this.data.services.find((s) => s.id === id)
    const token = clean(String(typed ?? '')).trim() || old?.token
    if (!token) throw new Error('Fill in “API key”.')
    const wrong = service.checkKey(token)
    if (wrong) throw new Error(wrong)
    const turn = {}
    this.checks.set(id, turn)
    this.checking.set(id, null)
    this.newKeys.add(token)
    this.tell()
    try {
      const send = sender(info.name, service.hosts, false, this.world.to)
      const ask: AskFn = async (url, o) => judge(info.name, service, await send(url, { Authorization: `Bearer ${token}` }, o), o?.ok, (t) => scrub(t, this.secrets()))
      const { who, accounts } = await service.accounts(ask)
      if (this.closed || this.checks.get(id) !== turn) return
      // Another key can belong to somebody else. What it can't reach any more ends here.
      const gone = this.data.connections.filter((c) => c.via === id && !accounts.some((a) => a.id === c.fields.account && a.channel === c.channel))
      this.data.services = [...this.data.services.filter((s) => s.id !== id), { id, token, who, accounts, error: null }]
      for (const c of gone) this.drop(c.id)
      for (const c of this.data.connections) if (c.via === id) Object.assign(c, { fields: { ...c.fields, token }, expired: false, error: null, failures: 0, retryAt: 0 })
      this.checking.delete(id)
      if (gone.length) this.event({ what: 'mode', text: `${info.name} no longer has the account for ${list(gone.map((c) => CHANNELS[c.channel].name))}, so ${gone.length === 1 ? 'it isn’t' : 'they aren’t'} connected any more.` })
      this.changed()
      this.wake()
    } catch (e) {
      const why = scrub((e as Error).message, this.secrets())
      if (this.checks.get(id) === turn) this.checking.set(id, why)
      this.tell()
      throw new Error(why)
    } finally {
      this.newKeys.delete(token)
    }
  }

  /** The accounts of a service this project uses, all of them each time: one for each platform. */
  async useAccounts(id: string, ids: string[]): Promise<void> {
    await this.ready()
    const s = this.data.services.find((x) => x.id === id)
    if (!s || !Array.isArray(ids)) throw new Error('That service isn’t connected.')
    const chosen = s.accounts.filter((a) => ids.includes(a.id))
    const twice = chosen.find((a, i) => chosen.findIndex((b) => b.channel === a.channel) !== i)
    if (twice) throw new Error(`Choose one account for ${CHANNELS[twice.channel].name}. A project has one on each platform.`)
    const mine = this.data.connections.filter((c) => c.via === id)
    const fresh = chosen.filter((a) => !mine.some((c) => c.channel === a.channel && c.fields.account === a.id))
    const made: SavedConnection[] = []
    for (const a of fresh) {
      const name = CHANNELS[a.channel].name
      const other = this.connection(a.channel)
      if (other && other.via !== id) throw new Error(`${name} is connected ${other.via ? `through ${SERVICES[other.via].name}` : 'already'} in this project. Disconnect it there first.`)
      if (a.why) throw new Error(`${name}: ${a.why}`)
      const c: SavedConnection = { id: a.channel, channel: a.channel, via: id, role: null, fields: { token: s.token, account: a.id }, tokens: null, who: { id: '', name: null, place: null, url: null }, expired: false, aiNote: true, autoPaused: null, error: null, pausedUntil: null, readAt: null, cursor: null, failures: 0, retryAt: 0 }
      try {
        c.who = await adapterOf(c).who(this.line(c))
      } catch (e) {
        throw new Error(`${name}: ${scrub((e as Error).message, this.secrets())}`)
      }
      made.push(c)
    }
    // Asking takes a while: the key or a connection can be another one by now.
    if (this.data.services.find((x) => x.id === id)?.token !== s.token || made.some((c) => { const o = this.connection(c.id); return o && o.via !== id })) throw new Error('This changed in the meantime. Choose again.')
    for (const c of mine) if (!chosen.some((a) => a.channel === c.channel && a.id === c.fields.account)) this.drop(c.id)
    // Chosen twice at once: there's still one for each platform.
    for (const c of made) if (this.connection(c.id)) this.drop(c.id)
    this.data.connections = [...this.data.connections, ...made]
    this.checkConsents()
    this.sweep()
    this.changed()
    this.wake()
  }

  /** Forget a service's key, and every connection through it. */
  async disconnectService(id: string): Promise<void> {
    await this.ready()
    this.checks.delete(id)
    this.checking.delete(id)
    this.data.services = this.data.services.filter((s) => s.id !== id)
    for (const c of this.data.connections.filter((x) => x.via === id)) this.drop(c.id)
    await this.save()
    this.tell()
  }

  /** The project is being removed: end every sign-in. */
  async close(): Promise<void> {
    this.closed = true
    for (const n of this.connecting.values()) n.stop.abort()
    const kept = this.loaded ? await this.queue.close() : []
    if (kept.length) this.world.log('info', `Outreach: git keeps what sessions changed for reports and wasn’t merged for 30 days: ${kept.map((c) => c.slice(0, 10)).join(', ')}`)
    if (this.loaded) for (const c of [...this.data.connections]) await this.disconnect(c.id).catch(() => {})
    await this.writing
    this.over = true
    this.data.services = []
  }

  /* ---------- Requests ---------- */

  private hosts(c: Line_): string[] {
    const { hosts, oauth } = adapterOf(c)
    const o = oauth?.(c.fields)
    return [...(typeof hosts === 'function' ? hosts(c.fields) : hosts), ...[o?.token, o?.revoke].filter((u): u is string => !!u).map((u) => new URL(u).host)]
  }

  private sender(c: Line_): Send {
    return sender(answersAs(c), this.hosts(c), typeof adapterOf(c).hosts === 'function', this.world.to)
  }

  private plainAsk(c: Line_, send: Send): AskFn {
    const adapter = adapterOf(c)
    return async (url, o) => judge(answersAs(c), adapter, await send(url, adapter.headers ?? {}, o), o?.ok, (t) => scrub(t, this.secrets(secretsIn(c))))
  }

  /** `wrote` is called before each request that could publish something. */
  private line(c: SavedConnection, wrote: () => void = () => {}): Line {
    const adapter = adapterOf(c)
    const name = answersAs(c)
    const send = this.sender(c)
    const renew = async () => {
      try {
        const t = c.tokens!
        c.tokens = adapter.login ? await adapter.login.renew(this.plainAsk(c, send), c.fields, t) : await refreshed(name, adapter.oauth!(c.fields), c.fields, t, send)
        // Some platforms give a new refresh token each time, and the old one ends.
        if (c.who.id) await this.save()
      } catch (e) {
        // Nothing of what was asked for has been sent.
        throw e instanceof ChannelError && e.kind === 'unclear' ? new ChannelError('offline', e.message) : e
      }
    }
    const ask = async (url: string, o: Ask = {}): Promise<Answer> => {
      const writes = !!o.method && !o.reads && !['GET', 'HEAD'].includes(o.method)
      let sent: string[] = []
      const once = async () => {
        const headers = { ...adapter.headers, ...(o.open ? {} : adapter.authorize ? adapter.authorize(c.fields, c.tokens) : bearer(c)) }
        if (writes) {
          if (this.world.stopped()) throw new ChannelError('refused', 'You stopped everything before it went out.')
          wrote()
        }
        // Some keys go in another form, like the base64 of a password. Some servers repeat it in an error.
        sent = Object.entries(headers).filter(([k]) => !(k in (adapter.headers ?? {}))).flatMap(([, v]) => [v, v.replace(/^\w+ /, '')])
        return send(url, headers, o)
      }
      if (c.tokens?.until && c.tokens.until < Date.now() + 60_000) {
        if (!c.tokens.refresh) throw new ChannelError('signIn', `The sign-in to ${name} has ended. Connect it again.`)
        await renew()
      }
      let a = await once()
      // It ended early. 401 means nothing was done, so asking again is safe.
      if (a.status === 401 && c.tokens?.refresh && !o.ok?.includes(401)) {
        await renew()
        a = await once()
      }
      return judge(name, adapter, a, o.ok, (t) => scrub(t, [...sent, ...this.secrets(secretsIn(c))]))
    }
    return { fields: c.fields, tokens: c.tokens, account: c.who, ask }
  }

  /** One after the other, per connection. */
  private inLane<T>(id: string, work: () => Promise<T>): Promise<T> {
    const next = (this.lanes.get(id) ?? Promise.resolve()).then(work)
    this.lanes.set(id, next.catch(() => {}))
    return next
  }

  /** Note what went wrong on a connection, and when to ask again. */
  private trouble(c: SavedConnection, e: unknown): void {
    c.failures++
    const pause = Math.min(6 * 3600_000, 60_000 * 2 ** Math.min(c.failures - 1, 9))
    c.error = scrub(e instanceof ChannelError ? e.message : `Something in Switchboard went wrong: ${(e as Error).message}`, this.secrets())
    if (e instanceof ChannelError && e.kind === 'signIn') c.expired = true
    if (e instanceof ChannelError && e.kind === 'limited') c.pausedUntil = Math.max(e.until ?? 0, Date.now() + pause)
    c.retryAt = Date.now() + pause
  }

  private fine(c: SavedConnection): void {
    Object.assign(c, { failures: 0, retryAt: 0, error: null, pausedUntil: null })
  }

  /* ---------- For the project's board (see src/main/board) ---------- */

  private repository(): SavedConnection | undefined {
    return this.data.connections.find((c) => c.channel === 'github' && !c.via)
  }

  /** The repository the project is connected with, without its key. Null when there's none, or it can't be read. */
  async github(): Promise<{ id: string; user: string; repo: string; url: string | null; private: boolean; canWrite: boolean; expired: boolean; pausedUntil: number | null } | null> {
    await this.load()
    const c = this.repository()
    if (!c?.who.place) return null
    const [user, id] = c.who.id.split('@')
    return { id, user, repo: c.who.place, url: c.who.url, private: !!c.who.secretPlace, canWrite: !!c.fields.token, expired: c.expired, pausedUntil: c.pausedUntil && c.pausedUntil > Date.now() ? c.pausedUntil : null }
  }

  /** One request to that repository's API, in line with the others there. `path` begins after the repository. */
  async askGithub(path: string, o: Ask = {}): Promise<Answer> {
    await this.ready()
    const c = this.repository()
    if (!c) throw new ChannelError('refused', 'GitHub isn’t connected.')
    return this.inLane(c.id, async () => {
      if (this.connection(c.id) !== c) throw new ChannelError('refused', 'GitHub was connected anew in the meantime.')
      try {
        return await this.line(c).ask(`https://api.github.com/repos/${c.fields.repo}${path}`, o)
      } catch (e) {
        // A break and an ended sign-in count for everything on this connection. The rest is the board's own trouble.
        if (e instanceof ChannelError && (e.kind === 'limited' || e.kind === 'signIn')) {
          this.trouble(c, e)
          this.changed()
        }
        throw e
      }
    })
  }

  /** What mustn't get out: the keys of this project's channels, and its private repositories. */
  async inside(): Promise<{ secrets: string[]; repos: string[] }> {
    await this.load()
    return { secrets: this.secrets(), repos: this.secretPlaces() }
  }

  isStopped(): boolean {
    return this.world.stopped()
  }

  /* ---------- Coming in ---------- */

  /** Look for something new. By hand it's done right away, unless the channel asked for a break. */
  async read(id: string): Promise<void> {
    await this.ready()
    const c = this.need(id)
    if (c.pausedUntil && c.pausedUntil > Date.now()) throw new Error(`${answersAs(c)} asked for a break. Try again later.`)
    await this.look(c)
    if (c.error) throw new Error(c.error)
    this.duty.wake()
  }

  private look(c: SavedConnection): Promise<void> {
    return this.inLane(c.id, async () => {
      const adapter = adapterOf(c)
      const first = c.readAt === null
      if (!adapter?.read || c.expired || this.connection(c.id) !== c) return
      try {
        const { found, cursor } = await adapter.read(this.line(c), c.cursor, Date.now() - FIRST_LOOK)
        if (this.connection(c.id) !== c) return
        const home = c.who.url ?? 'https://' + new URL(infoOf(c).setupUrl ?? 'https://example.com').host
        const site = [new URL(home).host]
        for (const f of found) {
          const itemId = `${c.id}/${f.id}`
          const old = this.data.items.find((i) => i.id === itemId)
          const at = Number.isFinite(f.at) ? f.at : Date.now()
          const now = { author: untrusted(f.author, 100), title: f.title ? untrusted(f.title, 300) : null, text: untrusted(f.text), handledAt: old?.handledAt ?? (f.closed ? Date.now() : null) }
          if (old) Object.assign(old, now, { title: now.title ?? old.title })
          else if (at > Date.now() - KEEP_ITEMS) this.data.items.push({ id: itemId, channel: c.channel, kind: f.kind, ...now, url: linkOn(site, f.url, home), at, connection: c.id, ref: f.ref, thread: f.thread, where: f.where, seenAt: Date.now(), ...(first ? { looked: true as const } : {}) })
        }
        this.data.items.sort((a, b) => b.at - a.at)
        c.cursor = cursor
        c.readAt = Date.now()
        this.fine(c)
      } catch (e) {
        this.trouble(c, e)
      }
      this.tidy()
      this.changed()
    })
  }

  async handled(itemId: string, on: boolean): Promise<void> {
    await this.ready()
    const i = this.data.items.find((x) => x.id === itemId)
    if (!i) throw new Error('That’s no longer here.')
    i.handledAt = on ? (i.handledAt ?? Date.now()) : null
    this.changed()
  }

  /* ---------- Drafts ---------- */

  private find(id: string): SavedDraft {
    const d = this.data.drafts.find((x) => x.id === id)
    if (!d) throw new Error('That draft no longer exists.')
    return d
  }

  /** Everything the user approves, and where it goes. */
  private stamp(d: SavedDraft): string {
    const c = d.way === 'direct' ? this.connection(d.connection) : null
    return hash([d.id, d.version, d.role, this.content(d), c?.who.id ?? null, c?.who.place ?? null, c?.who.name ?? null])
  }

  /** The same for two drafts that would publish the same thing in the same place. */
  private content(d: SavedDraft): string {
    return hash([d.connection, d.kind, d.title, d.body, sorted(d.options), d.files.map((f) => [f.role, f.sha256, f.alt ?? '']), d.ref])
  }

  private missing(d: SavedDraft): string[] {
    const info = this.infoFor(d)
    if (!info) return ['Switchboard no longer has this channel.']
    const m: string[] = []
    const c = this.connection(d.connection)
    if (d.way === 'direct') {
      if (!c || c.expired) m.push(c ? `Sign in to ${info.name} again.` : `Connect ${info.name}.`)
      else if (!this.able(c).includes(d.kind)) m.push(`${info.name} is connected without what this needs. ${info.can[d.kind].note ?? ''}`.trim())
    }
    if (info.max[d.kind]?.title && !d.title) m.push('Give it a title.')
    if (!d.body.trim() && !d.files.length) m.push('Write a text.')
    for (const o of info.options ?? []) if (o.kinds.includes(d.kind) && !o.optional && (!o.withFiles || d.files.length) && !d.options[o.key]) m.push(`Choose “${o.label}”.`)
    for (const f of info.files ?? []) if (f.kind === d.kind && d.files.filter((x) => x.role === f.role).length < f.min) m.push(f.min === 1 ? `Add the ${f.role}.` : `Add at least ${f.min} of ${f.role}.`)
    const long = this.tooLong(info, c, d)
    if (long) m.push(long)
    if (info.ai.required && d.by !== 'you' && !this.labelled(info, d)) m.push(`${info.name} wants texts by an AI to say so: “${noteOf(info)}”`)
    return m
  }

  private tooLong(info: ChannelInfo, c: SavedConnection | undefined, d: Pick<DraftInput, 'kind' | 'title' | 'body'>): string | null {
    const max = { ...info.max[d.kind], ...c?.who.max?.[d.kind] }
    if (max.title && lengthOf(d.title ?? '', info) > max.title) return `The title can have ${max.title} characters at most.`
    if (max.body && lengthOf(d.body, info) > max.body) return `The text can have ${max.body} ${info.counts === 'bytes' ? 'bytes' : 'characters'} at most, and has ${lengthOf(d.body, info)}.`
    return null
  }

  /** The platform's own field for "made by an AI", if this kind has it. */
  private aiField(info: ChannelInfo, kind: DraftKind): string | null {
    const key = info.ai.how === 'field' ? info.ai.option : undefined
    return key && info.options?.some((o) => o.key === key && o.kinds.includes(kind)) ? key : null
  }

  private labelled(info: ChannelInfo, d: Pick<SavedDraft, 'kind' | 'body' | 'options'>): boolean {
    const field = this.aiField(info, d.kind)
    return info.ai.how === 'none' || (field ? d.options[field] === 'yes' : noted(d.body, info.format, !!info.ai.required))
  }

  /** Mark a draft as an AI's, the way the channel does it. */
  private label(info: ChannelInfo, d: Pick<SavedDraft, 'kind' | 'body' | 'options'>): void {
    const field = this.aiField(info, d.kind)
    if (field) d.options = { ...d.options, [field]: 'yes' }
    else if (info.ai.how !== 'none') d.body = withNote(d.body, noteOf(info))
  }

  /** A checked copy of what somebody wrote. `agent`: they may only do what their role does. */
  private async take(input: DraftInput, agent: boolean): Promise<Pick<SavedDraft, 'role' | 'channel' | 'kind' | 'title' | 'body' | 'answers' | 'options' | 'files' | 'connection' | 'ref' | 'thread' | 'where' | 'way'>> {
    const { role, kind } = input ?? {}
    const info = this.infoNow(String(input?.channel), role)
    if (!info || !ROLES_OUT.includes(role) || !info.max[kind]) throw new Error('Switchboard doesn’t know this channel or kind of draft.')
    const { way, note } = info.can[kind]
    if (way === 'no') throw new Error(note ?? `${info.name} can’t do this.`)
    const c = this.connection(connectionId(info, role))
    if (way === 'direct' && !c?.via && !canConnect(info)) throw new Error(`Switchboard can’t connect ${info.name} yet.`)
    if (agent && !roleKinds(role, info).includes(kind)) throw new Error(`${roleName(role)} doesn’t write ${plural[kind]} there.`)
    const connection = connectionId(info, role)
    const item = kind === 'reply' ? this.data.items.find((i) => i.id === input.answers && i.connection === connection) : null
    if (kind === 'reply' && !item) throw new Error('What this answers is no longer here.')
    const options: Record<string, string> = {}
    const seen = agent && this.agreed(role, c, kind) ? seenOption(info, kind) : undefined
    for (const o of info.options ?? []) {
      if (!o.kinds.includes(kind)) continue
      // Whatever an agent says: it's as the user chose for the channel, or still to choose.
      if (o === seen) {
        if (c?.videoSeen) options[o.key] = c.videoSeen
        continue
      }
      if (agent && o.yours && ![undefined, '', o.preset].includes(input.options?.[o.key])) throw new Error(`Only the user can set “${o.label}”.`)
      const v = clean(String((agent && o.yours ? null : input.options?.[o.key]) ?? o.preset ?? '')).trim().slice(0, 500)
      if (!v) continue
      if (o.type === 'switch' ? !['yes', 'no'].includes(v) : o.type === 'choice' && !o.choices?.some((c) => c.value === v)) throw new Error(`“${o.label}” can’t be that.`)
      options[o.key] = v
    }
    const title = info.max[kind]!.title ? clean(String(input.title ?? '')).replace(/\s+/g, ' ').trim() || null : null
    const body = clean(String(input.body ?? '')).trim()
    if (hasSecret([title, body, ...Object.values(options), ...(input.files ?? []).map((f) => f.alt)].join('\n'), this.secrets())) throw new SecretError()
    const long = this.tooLong(info, this.connection(connection), { kind, title, body })
    if (long) throw new Error(long)
    const wrong = (c ? adapterOf(c) : ADAPTERS[info.id])?.check?.({ role, channel: info.id, kind, title, body, answers: item?.id ?? null, options, files: input.files ?? [] })
    if (wrong) throw new Error(wrong)
    const files = await takeFiles((input.files ?? []).map((f) => ({ role: f.role, path: String(f.path), ...(f.alt ? { alt: clean(String(f.alt), 2000) } : {}) })), kind, info, agent ? [...this.world.project().folders, this.world.videos] : null)
    return { role, channel: info.id, kind, title, body, answers: item?.id ?? null, options, files, connection, ref: item?.ref ?? null, thread: item?.thread ?? null, where: item?.where ?? null, way }
  }

  /** What people read in a video, checked like the text next to it. The captions belong to it, whatever `shown` says. */
  private async inVideo(shown: string, files: KnownFile[]): Promise<string> {
    let text = clean(shown).trim()
    const lines = (t: string) => `\n${t.split('\n').map((l) => l.replace(/^[ \t]+|[ \t]+$/g, '')).join('\n')}\n`
    for (const f of files) {
      if (f.role !== 'captions') continue
      const said = await captionsOf(f)
      // A key can be cut in two between them.
      if (hasSecret(clean(said.replace(/\s*\n\s*/g, '')), this.secrets())) throw new SecretError()
      // Not when all of them are in it already, as whole lines and in this order.
      if (!lines(text).includes(lines(said))) text = [text, said].filter(Boolean).join('\n')
    }
    if (hasSecret(clean(text), this.secrets())) throw new SecretError()
    return text
  }

  /** The user wrote a draft. */
  async add(input: DraftInput, shown = ''): Promise<string> {
    await this.ready()
    const taken = await this.take(input, false)
    return this.put({ ...taken, shown: await this.inVideo(shown, taken.files) }, 'you').id
  }

  /**
   * An agent wrote a draft. In "auto" it's on its way when this returns, if the user agreed to that
   * for this channel. It says what happened, for the agent; that has nothing secret in it.
   * `shown`: what people read in its video.
   */
  /** A post about the next version says that it isn't out, and nothing that shouldn't be known yet. */
  private notAhead(by: string, ...texts: (string | null | undefined)[]): void {
    const wrong = this.duty.tellsAhead(by) && wrongAhead(texts.filter(Boolean).join('\n'))
    if (wrong) throw new Error(wrong)
  }

  async propose(by: string, input: DraftInput, shown = ''): Promise<{ id: string; status: 'waits for the user' | 'goes out'; why: string | null }> {
    await this.ready()
    if (this.data.drafts.filter((d) => d.status === 'draft').length >= MAX_WAITING) throw new Error('Too many drafts wait for the user already.')
    this.notAhead(by, input.title, input.body, shown, ...(input.files ?? []).map((f) => f.alt))
    let taken: Awaited<ReturnType<ProjectOutreach['take']>> & { shown: string }
    try {
      const got = await this.take(input, true)
      taken = { ...got, shown: await this.inVideo(shown, got.files) }
    } catch (e) {
      if (e instanceof SecretError) this.kept(CHANNELS[input.channel] ? input.channel : null, input.role, by)
      throw e
    }
    const auto = this.data.modes[taken.role] === 'auto'
    if (this.wantsNote(taken)) this.mark(taken)
    const probe = { ...taken, by } as SavedDraft
    const there = this.already(probe)
    if (there) throw new Error(there)
    const why = auto ? this.notAuto(probe) : ''
    const d = this.put(taken, by)
    if (why === null) this.approveIt(d, 'consent')
    else if (why) {
      d.reason = why
      this.event({ what: 'blocked', channel: d.channel, role: d.role, by, text: `A draft by ${by} for ${CHANNELS[d.channel].name} waits for you: ${why}` })
    }
    this.changed()
    return { id: d.id, status: why === null ? 'goes out' : 'waits for the user', why: why || null }
  }

  private kept(channel: ChannelId | null, role: Role, by: string): void {
    this.event({ what: 'blocked', channel, role, by, text: `A draft by ${by} had something in it that looks like a key or a password, so it wasn’t kept.` })
    this.changed()
  }

  /** Whether an agent's draft gets the AI notice. */
  private wantsNote(d: Pick<SavedDraft, 'channel' | 'role' | 'connection'>): boolean {
    return !!this.infoNow(d.channel, d.role)?.ai.required || (this.data.modes[d.role] === 'auto' && !!this.connection(d.connection)?.aiNote)
  }

  /** Add the AI notice. It has to fit, too. */
  private mark(taken: Awaited<ReturnType<ProjectOutreach['take']>>): void {
    const info = this.infoFor(taken)
    this.label(info, taken)
    const long = this.tooLong(info, this.connection(taken.connection), taken)
    if (long) throw new Error(`${long} The last ${noteOf(info).length + 2} are for “${noteOf(info)}”.`)
    const c = this.connection(taken.connection)
    const wrong = (c ? adapterOf(c) : ADAPTERS[info.id])?.check?.(taken)
    if (wrong) throw new Error(`${wrong} The last line, “${noteOf(info)}”, counts, too.`)
  }

  /** Why an agent's draft is one too many, or null. */
  private already(d: SavedDraft): string | null {
    const key = this.content(d)
    if (this.data.out.includes(key)) return 'Exactly this has been published already.'
    return this.data.drafts.some((x) => ['draft', 'approved', 'sending', 'unknown'].includes(x.status) && this.content(x) === key) ? 'Exactly this is waiting already.' : null
  }

  /* ---------- One post for many channels ---------- */

  /** Whether the user posts there by hand: nothing says so but that they did before. */
  private byHand(info: ChannelInfo): boolean {
    return this.data.drafts.some((d) => d.channel === info.id && d.way === 'hand' && d.status === 'sent') || (info.signIn === 'none' && this.data.log.some((e) => e.what === 'sent' && e.channel === info.id))
  }

  /** What of a group goes to a channel: the whole text, or the short one where it's too long. */
  private async fit(input: Omit<DraftInput, 'body'>, text: GroupText, note: (d: Pick<SavedDraft, 'channel' | 'role' | 'connection'>) => boolean, agent: boolean): Promise<Awaited<ReturnType<ProjectOutreach['take']>> & { short: boolean }> {
    let wrong: unknown = new Error('Write a text.')
    for (const body of [text.body, text.short]) {
      if (!body?.trim()) continue
      try {
        const taken = await this.take({ ...input, body: written(body, this.infoNow(input.channel, input.role)!.format) }, agent)
        if (note(taken)) this.mark(taken)
        return { ...taken, short: body !== text.body }
      } catch (e) {
        if (e instanceof SecretError) throw e
        wrong = e
      }
    }
    throw wrong
  }

  /** The pictures a channel takes, and what it doesn't. */
  private async pictures(info: ChannelInfo, kind: DraftKind, files: DraftFile[], agent: boolean): Promise<{ files: DraftFile[]; without: string[] }> {
    const images = files.filter((f) => f.role === 'image')
    const rule = info.files?.find((f) => f.kind === kind && f.role === 'image')
    if (!rule) return { files: [], without: images.length ? [info.needsPicture ? `${info.name} needs a picture. The user adds it there.` : info.can[kind].way === 'hand' ? `The pictures don’t go along to ${info.name}. The user can add them there.` : `Switchboard sends no pictures to ${info.name}.`] : [] }
    const fit: DraftFile[] = []
    const without: string[] = []
    const folders = agent ? [...this.world.project().folders, this.world.videos] : null
    // Only for posts that can have one, along with the pictures. It has its place before them.
    const film = files.find((f) => f.role === 'video')
    const video = film && info.files?.some((f) => f.kind === kind && f.role === 'video')
      ? await takeFiles([film], kind, info, folders).then(() => film, (e: Error) => void without.push(`Without the video: ${e.message}`))
      : undefined
    const most = rule.max - (video ? 1 : 0)
    for (const f of images) {
      if (fit.length >= most) without.push(`${info.name} takes ${most === 1 ? 'one picture' : `${most} pictures`} ${video ? 'with a video' : 'at most'}.`)
      else await takeFiles([f], kind, info, folders).then(() => fit.push(f), (e: Error) => without.push(e.message))
    }
    if (video) fit.push(video)
    return { files: fit, without: [...new Set(without)] }
  }

  /** The user wrote one post for the channels they ticked. It waits for their approval like any other. */
  async addGroup(input: GroupText & { kind: GroupKind; channels: ChannelId[]; files?: DraftFile[] }): Promise<string> {
    if (!Array.isArray(input?.channels) || !input.channels.length) throw new Error('Choose at least one channel.')
    if (input.files?.some((f) => f.role !== 'image')) throw new Error('Only pictures can go with a post for many channels.')
    const { group } = await this.makeGroup('you', { kind: input.kind, title: String(input.title ?? ''), body: String(input.body ?? ''), short: input.short, files: input.files ?? [], options: {}, without: {} }, input.channels)
    return group
  }

  /**
   * An agent wrote one post for many channels: a new version, or a devlog. All of them get the same text
   * and one approval. In "auto" they only go out unasked when every channel may; one by hand, or one that only waits for
   * an option doesn't hold up the others. Nothing is saved when something in it has to be put right first.
   */
  async proposeGroup(by: string, input: GroupInput): Promise<Omit<GroupMade, 'group'>> {
    const { group: _g, ...made } = await this.makeGroup(by, input)
    return made
  }

  /** `ticked`: the user wrote it, for exactly these channels. */
  private async makeGroup(by: string, input: GroupInput, ticked?: ChannelId[]): Promise<GroupMade> {
    await this.ready()
    const role: Role = 'marketing'
    if (!['update', 'devlog'].includes(input.kind)) throw new Error('It has to be an update or a devlog.')
    if (!input.title.trim() || !input.body.trim()) throw new Error('It needs a title and a text.')
    for (const id of [...Object.keys(input.options), ...Object.keys(input.without), ...(ticked ?? [])]) if (!Object.hasOwn(CHANNELS, id)) throw new Error(`There’s no channel “${id}”. Take the ids from the list.`)
    const text: GroupText = { title: clean(input.title).replace(/\s+/g, ' ').trim(), body: clean(input.body).trim(), short: clean(input.short ?? '').trim() || null }
    if (hasSecret([text.title, text.body, text.short].join('\n'), this.secrets())) {
      if (!ticked) this.kept(null, role, by)
      throw new SecretError()
    }
    if (!ticked) for (const t of [text.body, text.short]) if (t) this.notAhead(by, text.title, t, input.shown, ...(input.files ?? []).map((f) => f.alt))
    const leftOut: { channel: ChannelId; why: string }[] = []
    const ready: { taken: Awaited<ReturnType<ProjectOutreach['fit']>>; note: string[] }[] = []
    const wrong: string[] = []
    const badFile = new Map<string, string>()
    let pictured = false
    for (const own of Object.values(CHANNELS)) {
      const info = this.infoNow(own.id, role)!
      const leave = (why: string) => void leftOut.push({ channel: info.id, why })
      const c = this.connection(connectionId(info, role))
      const kind = (['post', 'release'] as const).find((k) => info.max[k] && info.can[k].way !== 'no' && (k === 'post' || input.kind === 'update'))
      const byHand = !!kind && info.can[kind].way === 'hand'
      // One the user doesn't use isn't left out: it was never in.
      if (ticked ? !ticked.includes(info.id) : byHand ? !this.byHand(info) : !c) continue
      if (input.without[info.id]) leave(input.without[info.id])
      else if (!kind) leave(`${info.name} takes no posts, only ${list(roleKinds(role, info).filter((k) => info.max[k]).map((k) => plural[k])) || 'replies'}.`)
      else if (input.kind === 'devlog' && !info.devlog) leave(`${info.name} isn’t a place for devlogs.`)
      else if (!byHand && !c) leave(`Connect ${info.name} first.`)
      else if (!byHand && c!.expired) leave(`The user has to sign in to ${info.name} again.`)
      else if (!byHand && !this.able(c!).includes(kind)) leave(`${info.name} is connected without what this needs. ${info.can[kind].note ?? ''}`.trim())
      else {
        const { files, without } = await this.pictures(info, kind, input.files, !ticked)
        if (info.files?.some((f) => f.kind === kind && f.role === 'image')) {
          pictured ||= files.length > 0
          if (!files.length && without[0]) badFile.set(info.name, without[0])
        }
        const need = info.files?.find((f) => f.kind === kind && f.min > files.filter((x) => x.role === f.role).length)
        if (need) {
          leave(without[0] ?? `${info.name} needs a picture.`)
          continue
        }
        try {
          ready.push({ taken: await this.fit({ role, channel: info.id, kind, title: text.title, answers: null, options: input.options[info.id] ?? {}, files }, text, (d) => !ticked && this.wantsNote(d), !ticked), note: without })
        } catch (e) {
          if (e instanceof SecretError) {
            if (!ticked) this.kept(info.id, role, by)
            throw e
          }
          wrong.push(`${ticked ? info.name : info.id}: ${(e as Error).message}`)
        }
      }
    }
    if (!pictured && badFile.size) wrong.push(...badFile.values())
    // The user ticked these, so none is left out behind their back.
    const refused = (): void => {
      if (ticked && (leftOut.length || wrong.length)) throw new Error([...leftOut.map((l) => `${CHANNELS[l.channel].name}: ${l.why}`), ...wrong].join('\n'))
    }
    refused()
    if (wrong.length) throw new Error(`Nothing was saved yet. Put this right (a \`short\` that fits helps where the text is too long), or name the channel under \`without\` with the reason:\n${wrong.join('\n')}`)
    // From here on nothing waits, so it's all of them or none, on the disk too.
    const made = ready.flatMap(({ taken: { short, ...taken }, note }) => {
      const shown = taken.files.some((f) => f.role === 'video') ? input.shown ?? '' : ''
      const probe = { ...taken, shown, by } as SavedDraft
      const there = this.already(probe)
      if (there) leftOut.push({ channel: taken.channel, why: there })
      return there ? [] : [{ taken: { ...taken, shown }, probe, short, note }]
    })
    refused()
    if (!made.length) throw new Error(`No channel is left for it.${leftOut.map((l) => `\n${l.channel}: ${l.why}`).join('')}`)
    if (this.data.drafts.filter((d) => d.status === 'draft').length + made.length > MAX_WAITING) throw new Error('Too many drafts wait for the user already.')
    const auto = !ticked && this.data.modes[role] === 'auto'
    const judged = made.map((m) => ({ ...m, why: auto ? this.notAuto(m.probe) : '', alone: m.probe.way === 'hand' || (auto && this.missing(m.probe).length > 0 && this.notAuto(m.probe, true) === null) }))
    const holds = judged.find((m) => m.why !== null && !m.alone)
    const group = { id: randomUUID(), kind: input.kind }
    // Kept with the group: a draft's own reason goes as soon as it's edited.
    const without = Object.fromEntries(made.flatMap(({ taken, note }) => (note.length && this.infoFor(taken).files?.some((f) => f.kind === taken.kind && f.role === 'image') ? [[taken.channel, note.join(' ')]] : [])))
    this.data.groups[group.id] = { ...text, ...(input.files.length ? { pictures: input.files.filter((f) => f.role === 'image').map((f) => f.path), without } : {}) }
    // The newest is first in the list, so this keeps the order of the names.
    const drafts = judged.reverse().map(({ taken, why, short, note }) => {
      const d = this.put(taken, by, group)
      const goes = auto && !holds && why === null
      if (goes) this.approveIt(d, 'consent')
      else if (auto) d.reason = why ?? `Waits for you together with ${CHANNELS[holds!.taken.channel].name}.`
      return {
        id: d.id, channel: d.channel, kind: d.kind, text: short ? 'short' as const : 'whole' as const,
        status: goes ? 'goes out' as const : d.way === 'hand' ? 'waits for the user, who then posts it by hand' as const : 'waits for the user' as const,
        why: (auto ? d.reason : null) ?? this.missing(d)[0] ?? null, ...(note.length ? { note: note.join(' ') } : {})
      }
    }).reverse()
    if (auto && holds) this.event({ what: 'blocked', role, by, text: `A post by ${by} for ${list(drafts.map((d) => CHANNELS[d.channel].name))} waits for you. ${CHANNELS[holds.taken.channel].name}: ${holds.why}` })
    this.changed()
    return { group: group.id, drafts, leftOut }
  }

  /** The drafts of a group that wait for the user. */
  private waiting(group: string): SavedDraft[] {
    const all = this.data.drafts.filter((d) => d.group?.id === group && d.status === 'draft')
    if (!all.length) throw new Error('Nothing of this post waits for you any more.')
    return all
  }

  /**
   * The user approves these of a group, each exactly as its stamp says, or none of them. One without a stamp,
   * like one where an option isn't chosen, goes on waiting and doesn't hold up the others.
   */
  async approveGroup(group: string, stamps: Record<string, string>): Promise<void> {
    await this.ready()
    const all = this.waiting(group)
    const given = Object.entries(stamps ?? {})
    if (!given.length) throw new Error(all.map((d) => this.missing(d)[0]).find(Boolean) ?? 'There’s nothing to approve.')
    const chosen = given.map(([id, stamp]) => {
      const d = all.find((x) => x.id === id)
      const now = d && this.show(d)
      if (!d || !now || !canApprove(now) || typeof stamp !== 'string' || stamp !== now.stamp) throw new Error('This changed since you looked at it. Read it again before you approve it.')
      return d
    })
    for (const d of chosen) {
      const twin = this.twin(d)
      if (twin) throw new Error(`${CHANNELS[d.channel].name}: ${twin}`)
    }
    for (const d of chosen) this.approveIt(d, 'you')
    this.changed()
  }

  /** The user doesn't want this one with the others. It's rejected, and waits again once it's edited. */
  async leaveOut(id: string): Promise<void> {
    await this.ready()
    if (!this.find(id).group) throw new Error('This isn’t part of a post for many channels.')
    await this.reject(id, 'You left this channel out of the post.')
  }

  /** Another text for all of a group that waits, or for none when it doesn't fit somewhere. What's left out stays as it is. */
  async editGroup(group: string, input: { title?: string; body: string; short?: string }): Promise<void> {
    await this.ready()
    const before = this.waiting(group).map((d) => ({ d, version: d.version }))
    const old = this.data.groups[group]
    const text: GroupText = {
      title: input.title === undefined ? old?.title ?? '' : clean(String(input.title)).replace(/\s+/g, ' ').trim(),
      body: clean(String(input.body ?? '')).trim(),
      short: (input.short === undefined ? old?.short : clean(String(input.short)).trim()) || null
    }
    if (hasSecret([text.title, text.body, text.short].join('\n'), this.secrets())) throw new SecretError()
    const fresh: Awaited<ReturnType<ProjectOutreach['take']>>[] = []
    for (const { d } of before) {
      const info = this.infoNow(d.channel, d.role)
      try {
        // The notice stays where it was.
        const note = d.by !== 'you' && (!!info && (!!info.ai.required || (info.ai.how !== 'none' && this.labelled(info, d))))
        const { short: _s, ...taken } = await this.fit({ role: d.role, channel: d.channel, kind: d.kind, title: text.title || d.title, answers: d.answers, options: d.options, files: d.files }, text, () => note, false)
        fresh.push(taken)
      } catch (e) {
        throw e instanceof SecretError ? e : new Error(`${info?.name ?? d.channel}: ${(e as Error).message}`)
      }
    }
    // Reading the files takes a while.
    if (this.waiting(group).length !== before.length || before.some(({ d, version }) => d.status !== 'draft' || d.version !== version || d.group?.id !== group)) throw new Error('This changed in the meantime.')
    before.forEach(({ d }, i) => {
      const said = this.content(d)
      Object.assign(d, fresh[i], { version: d.version + 1 })
      if (this.content(d) !== said) d.edits = (d.edits ?? 0) + 1
      this.back(d, null)
    })
    this.data.groups[group] = { ...old, ...text }
    this.changed()
  }

  /** Everything people read of a draft, each part on its own. */
  private wordsOf(d: SavedDraft): string[] {
    return [d.title, d.body, d.shown, ...Object.values(d.options), ...d.files.map((f) => f.alt)].filter((t): t is string => !!t)
  }

  /**
   * The warnings about what only this one of a group says. One about the common text is left out, unless
   * something of its own has the same fault. What can't be told apart counts as its own.
   */
  private ownWarnings(d: SavedDraft): string[] {
    const text = this.data.groups[d.group!.id]
    const places = this.secretPlaces()
    if (!text) return warningsFor(this.wordsOf(d).join('\n'), places)
    const same = (t: string) => t.replace(/\s+/g, ' ').trim()
    const format = this.infoFor(d)?.format ?? 'plain'
    const bodies = [text.body, text.short].filter((t): t is string => !!t).flatMap((t) => [t, written(t, format)]).flatMap((t) => [same(t), ...AI_NOTES.map((n) => same(`${t} ${n}`))])
    // The window shows the pictures of the one that has the most with the common text.
    const most = this.data.drafts.filter((x) => x.group?.id === d.group!.id).reduce((a, b) => (b.files.length > a.files.length ? b : a), d)
    const own = [
      d.title !== text.title && d.title, !bodies.includes(same(d.body)) && d.body, d.shown, ...Object.values(d.options),
      ...d.files.filter((f) => !most.files.some((x) => x.path === f.path && x.alt === f.alt)).map((f) => f.alt)
    ].filter((t): t is string => !!t)
    const common = warningsFor([text.title, text.body, text.short, ...most.files.map((f) => f.alt)].filter(Boolean).join('\n'), places)
    const mine = warningsFor(own.join('\n'), places)
    return warningsFor(this.wordsOf(d).join('\n'), places).filter((w) => mine.includes(w) || !common.includes(w))
  }

  /** What's in a draft that the user should see first, or null. */
  private odd(d: SavedDraft): string | null {
    const from = this.data.items.find((i) => i.id === d.answers)?.author.untrusted ?? null
    const pages = [...this.data.pages, ...this.data.connections.flatMap((k) => [k.who.url, k.who.site]), ...this.data.drafts.map((x) => (x.status === 'sent' ? x.url : null))].filter((u): u is string => !!u)
    for (const t of this.wordsOf(d)) {
      const odd = unusual(t, this.infoFor(d).format, pages, from)
      if (odd) return odd
    }
    // The captions once more, as somebody reads them who doesn't stop between two.
    return d.shown ? unusual(tight(d.shown), 'plain', pages, from) : null
  }

  /** Why a draft can't go out automatically, or null when it can. `filled`: as if nothing were missing any more. */
  private notAuto(d: SavedDraft, filled = false): string | null {
    const info = this.infoFor(d)
    const c = this.connection(d.connection)
    const name = info.name
    if (!autoKinds(info).includes(d.kind)) return info.level === 'automatic' ? `${name} isn’t automatic for ${plural[d.kind]}.` : info.why
    if (!this.agreed(d.role, c, d.kind)) return `You haven’t agreed to automatic ${plural[d.kind]} on ${name}.`
    // Something private can be in it, so the user looks at each.
    if (this.world.windowShot?.(d.files.map((f) => f.path))) return 'There’s a picture of a program’s window, or of a page from this computer’s own server, in it. Look at it before other people do.'
    const unseen = this.notSeenAs(d)
    if (unseen) return unseen
    const missing = this.missing(d)
    if (missing.length && !filled) return missing[0]
    const words = this.wordsOf(d).join('\n')
    const [warning] = warningsFor(words, this.secretPlaces())
    if (warning) return warning
    // What's written comes from commits, files and messages, and none of them knows what's private here.
    const hidden = privateIn(words, { folders: [...this.world.project().folders, homedir()], accounts: [], sessions: [], repos: this.secretPlaces(), secrets: this.secrets() })
    if (hidden) return hidden
    // Whoever doesn't have the fix yet could be attacked with it.
    if (looksLikeWeakness(words)) return 'It reads as if it’s about a security problem. Look at it before other people do.'
    if (this.wordsOf(d).some((t) => t.search(UNSEEN) >= 0)) return 'There are characters in it that nobody can see.'
    const odd = this.odd(d)
    if (odd) return odd
    if (c?.aiNote && !this.labelled(info, d)) return `The last line, “${noteOf(info)}”, can’t be seen well after this text.`
    const recent = this.data.drafts.filter((x) => x.connection === d.connection && ['approved', 'sending', 'sent', 'unknown'].includes(x.status) && x.createdAt > Date.now() - KEEP_ITEMS)
    if (recent.some((x) => alike(`${x.title ?? ''}\n${x.body}`, `${d.title ?? ''}\n${d.body}`))) return 'It says nearly the same as a recent one.'
    const item = d.answers && this.data.items.find((i) => i.id === d.answers)
    if (item && (item.handledAt || this.data.counted.some((k) => k.item === item.id) || this.data.drafts.some((x) => x.answers === item.id && ['approved', 'sending', 'sent', 'unknown'].includes(x.status)))) return 'This was answered already.'
    return null
  }

  /** Why the user hasn't said that these people can see it, for a video that would go out by itself. Or null. */
  private notSeenAs(d: Pick<SavedDraft, 'channel' | 'way' | 'kind' | 'connection' | 'options'>): string | null {
    const o = seenOption(this.infoFor(d), d.kind)
    if (!o) return null
    const chosen = this.connection(d.connection)?.videoSeen
    if (!chosen) return `You haven’t chosen who can see automatic videos on ${CHANNELS[d.channel].name}. You can under “Approval”.`
    return d.options[o.key] === chosen ? null : `Who can see it isn’t what you chose for automatic videos on ${CHANNELS[d.channel].name}.`
  }

  /** The kinds that can be automatic for a role on a connection. */
  private possible(role: Role, c: SavedConnection): DraftKind[] {
    const info = infoOf(c)
    return !c.role || c.role === role ? this.able(c).filter((k) => autoKinds(info).includes(k) && roleKinds(role, info).includes(k)) : []
  }

  /** What the user agrees to about one connection, in the words they see. */
  private terms(role: Role, c: SavedConnection, note = c.aiNote): string {
    const info = infoOf(c)
    const kinds = this.possible(role, c).map((k) => `${plural[k]} (at most ${info.auto![k]!.perHour} an hour and ${info.auto![k]!.perDay} a day)`)
    const said = info.ai.how === 'none' ? '' : info.ai.required ? 'They say that an AI wrote them.' : !note ? 'They don’t say that they’re automatic.' : info.ai.how === 'field' ? 'They have the platform’s own AI label, or end with “' + AI_NOTE + '”.' : `They end with “${AI_NOTE}”.`
    return `• ${info.name}: ${list(kinds)}, on ${[c.who.place, c.who.name && `as ${c.who.name}`].filter(Boolean).join(' ')}. ${said}`.trim()
  }

  /** End the consents that say something else than what's there now. A notice that was added since is no less than they agreed to. */
  private checkConsents(): void {
    this.data.consents = this.data.consents.filter((x) => {
      const c = this.connection(x.connection)
      const whole = x.text.includes(BEGINS_TERM[x.role]) && (x.role !== 'support' || x.text.includes(REPORTS_TERM))
      if (whole && c && CHANNELS[c.channel] && c.who.id === x.who && this.possible(x.role, c).join() === x.kinds.join() && (this.terms(x.role, c) === x.terms || (c.aiNote && this.terms(x.role, c, false) === x.terms))) return true
      this.event({ what: 'mode', channel: x.connection.split(':')[0], role: x.role, text: `${roleName(x.role)} no longer publishes automatically on ${CHANNELS[x.connection.split(':')[0]]?.name ?? x.connection}: something you agreed to changed there. Turn it on again if you still want it.` })
      return false
    })
  }

  private agreed(role: Role, c: SavedConnection | undefined, kind: DraftKind): boolean {
    return !!c && this.data.modes[role] === 'auto' && this.data.consents.some((x) => x.role === role && x.connection === c.id && x.who === c.who.id && x.kinds.includes(kind))
  }

  private put(taken: Awaited<ReturnType<ProjectOutreach['take']>> & { shown: string }, by: string, group?: SavedDraft['group']): SavedDraft {
    const d: SavedDraft = { ...taken, ...(group ? { group } : {}), id: randomUUID(), version: 1, edits: 0, by, createdAt: Date.now(), status: 'draft', reason: null, approvedAt: null, approvedBy: null, sentAt: null, url: null, approval: null, triedAt: 0, trace: null }
    this.data.drafts.unshift(d)
    this.tidy()
    this.changed()
    return d
  }

  async edit(id: string, input: DraftInput, shown?: string): Promise<void> {
    await this.ready()
    const before = this.find(id)
    if (!canEdit(before)) throw new Error('This can’t be changed any more.')
    const { version } = before
    const taken = await this.take({ ...input, channel: before.channel, role: before.role }, false)
    // With another video, what was read in the old one says nothing.
    const same = taken.files.map((f) => f.sha256).join() === before.files.map((f) => f.sha256).join()
    const seen = await this.inVideo(shown ?? (same ? before.shown ?? '' : ''), taken.files)
    // Reading a large file takes a while.
    const d = this.find(id)
    if (!canEdit(d) || d.version !== version) throw new Error('This changed in the meantime.')
    const said = this.content(d)
    Object.assign(d, taken, { version: version + 1, shown: seen })
    if (this.content(d) !== said) d.edits = (d.edits ?? 0) + 1
    this.back(d, null)
    this.changed()
  }

  /** Back to waiting for the user, without an approval. */
  private back(d: SavedDraft, reason: string | null): void {
    Object.assign(d, { status: 'draft', reason, approval: null, approvedAt: null, approvedBy: null })
  }

  private approveIt(d: SavedDraft, by: Approval['by']): void {
    const at = Date.now()
    Object.assign(d, { status: 'approved', reason: null, approval: { by, at, stamp: this.stamp(d) }, approvedAt: at, approvedBy: by })
    setImmediate(() => this.wake())
  }

  /**
   * What the window can show of a draft's files, in their order: an address for <img> and <video>, or
   * null when the file is gone or isn't the one in the draft any more.
   */
  async files(id: string): Promise<(string | null)[]> {
    await this.ready()
    return Promise.all(this.find(id).files.map(async (f) => ((await unchanged(f)) ? checkedUrl(f.path, f.sha256) : null)))
  }

  /** Why this would go out twice, or null. */
  private twin(d: SavedDraft): string | null {
    const key = this.content(d)
    if (this.data.out.includes(key)) return 'Exactly this has been published already.'
    const other = this.data.drafts.find((x) => x !== d && ['approved', 'sending', 'unknown'].includes(x.status) && this.content(x) === key)
    if (!other) return null
    return other.status === 'unknown' ? 'It isn’t clear whether exactly this went out before. Say that first.' : 'Exactly this is on its way already.'
  }

  /** The user approves a draft: exactly the one whose stamp is given. */
  async approve(id: string, stamp: string): Promise<void> {
    await this.ready()
    const d = this.find(id)
    const now = this.show(d)
    if (!canApprove(now)) throw new Error(now.missing[0] ?? 'This can’t be approved now.')
    if (typeof stamp !== 'string' || stamp !== now.stamp) throw new Error('This changed since you looked at it. Read it again before you approve it.')
    const twin = this.twin(d)
    if (twin) throw new Error(twin)
    this.approveIt(d, 'you')
    this.changed()
  }

  async reject(id: string, reason: string): Promise<void> {
    await this.ready()
    const d = this.find(id)
    if (!['draft', 'approved', 'failed'].includes(d.status)) throw new Error('This can’t be rejected any more.')
    this.back(d, clean(String(reason ?? ''), 1000).trim() || null)
    d.status = 'rejected'
    this.changed()
  }

  async remove(id: string): Promise<void> {
    await this.ready()
    if (this.find(id).status === 'sending') throw new Error('It’s going out right now.')
    this.data.drafts = this.data.drafts.filter((d) => d.id !== id)
    this.changed()
  }

  /** Posting by hand: copy the title or the text, or open the page. Only what was approved. */
  async hand(id: string, what: 'title' | 'text' | 'page'): Promise<void> {
    await this.ready()
    this.sweep()
    const d = this.find(id)
    if (d.way !== 'hand' || d.status !== 'approved') throw new Error('Approve it first.')
    if (what === 'page') {
      const url = CHANNELS[d.channel].submitUrl?.replace(/\{(\w+)\}/g, (_, k: string) => encodeURIComponent(d.options[k] ?? ''))
      if (!url) throw new Error('There’s no page to open.')
      await this.world.open(url)
    } else this.world.copy(what === 'title' ? (d.title ?? '') : d.body)
  }

  /** The user posted it by hand. */
  async posted(id: string): Promise<void> {
    await this.ready()
    const d = this.find(id)
    if (d.way !== 'hand' || !['approved', 'draft'].includes(d.status)) throw new Error('This isn’t posted by hand.')
    this.out(d, { url: null }, 'you')
    this.changed()
  }

  /** The user looked whether an unclear one went out. If it didn't, it needs a new approval. */
  async settle(id: string, went: boolean): Promise<void> {
    await this.ready()
    const d = this.find(id)
    if (d.status !== 'unknown') throw new Error('It’s clear what happened with this one.')
    if (!went && (await this.lookFor(d))) throw new Error('It did go out: it’s there.')
    if (d.status !== 'unknown') return
    if (went) this.out(d, { url: null }, d.approvedBy)
    else {
      d.version++
      d.trace = null
      this.back(d, null)
    }
    this.changed()
  }

  /* ---------- Going out ---------- */

  /** Take back approvals that no longer count. */
  private sweep(): void {
    for (const d of this.data.drafts) {
      if (d.status !== 'approved' || !d.approval) continue
      const { by, at, stamp } = d.approval
      if (stamp !== this.stamp(d) || this.missing(d).length) this.back(d, 'The account or the draft changed after it was approved.')
      else if (Date.now() > at + APPROVAL_MS) this.back(d, by === 'you' ? 'The approval ended after 24 hours.' : 'It couldn’t go out within 24 hours, so it waits for you.')
      else if (by === 'consent' && !this.agreed(d.role, this.connection(d.connection), d.kind)) this.back(d, 'It’s no longer published automatically.')
      else if (by === 'consent' && this.notSeenAs(d)) this.back(d, this.notSeenAs(d)!)
    }
  }

  /** When the limits let one more go out automatically. */
  private allowedAt(d: SavedDraft): number {
    return this.limitOf(d).until
  }

  /** The limit that lasts longest, and until when. */
  private limitOf(d: SavedDraft): { why: 'hour' | 'day' | 'thread'; until: number } {
    const limit = this.infoFor(d).auto?.[d.kind]
    if (!limit) return { why: 'day', until: Infinity }
    const { perHour, perDay, perThread } = limit
    const mine = this.data.counted.filter((c) => c.connection === d.connection && c.kind === d.kind).sort((a, b) => b.at - a.at)
    const after = (l: { at: number }[], n: number, span: number) => (l.length >= n ? (l[n - 1]?.at ?? Infinity) + span : 0)
    const all = [
      { why: 'hour' as const, until: after(mine, perHour, 3600_000) },
      { why: 'day' as const, until: after(mine, perDay, DAY) },
      { why: 'thread' as const, until: d.thread && perThread ? after(mine.filter((c) => c.thread === d.thread), perThread, DAY) : 0 }
    ]
    return all.reduce((a, b) => (b.until > a.until ? b : a))
  }

  /** Send what may go out, on every connection. */
  wake(): void {
    if (this.closed || !this.loaded) return
    for (const c of this.data.connections) void this.pump(c.id)
  }

  private async pump(id: string): Promise<void> {
    if (this.pumping.has(id)) return
    this.pumping.add(id)
    try {
      for (;;) {
        const c = this.connection(id)
        if (!c || c.expired || this.closed || this.world.stopped() || (c.pausedUntil ?? 0) > Date.now() || c.retryAt > Date.now()) return
        this.sweep()
        const next = this.data.drafts
          .filter((d) => d.status === 'approved' && d.way === 'direct' && d.connection === id && d.approval)
          .sort((a, b) => a.approval!.at - b.approval!.at)
          .find((d) => {
            if (d.approval!.by === 'you') return true
            if (c.autoPaused) return false
            const at = this.allowedAt(d)
            d.reason = at > Date.now() ? `Waits because of the limits for automatic ${plural[d.kind]}.` : null
            return !d.reason
          })
        if (!next) return this.tell()
        await this.inLane(id, () => this.send(c, next))
        await sleep(GAP)
      }
    } catch (e) {
      this.world.log('error', `Outreach: ${scrub((e as Error).message, this.secrets())}`)
    } finally {
      this.pumping.delete(id)
    }
  }

  private async send(c: SavedConnection, d: SavedDraft): Promise<void> {
    const adapter = adapterOf(c)
    const approval = d.approval
    try {
      // The key may belong to somebody else by now, or lead to another place.
      const who = await adapter.who(this.line(c))
      if (who.id !== c.who.id) throw new ChannelError('signIn', 'The key belongs to another account or place now. Connect it again.')
    } catch (e) {
      this.trouble(c, e)
      const kind = e instanceof ChannelError ? e.kind : 'refused'
      if (d.status === 'approved' && (kind === 'refused' || kind === 'signIn')) this.back(d, c.error)
      return this.changed()
    }
    // Since then the user may have changed it, stopped it or disconnected the channel.
    this.sweep()
    if (!approval || d.approval !== approval || d.status !== 'approved' || this.world.stopped() || this.connection(c.id) !== c) return
    const twin = this.twin(d)
    if (twin) {
      this.back(d, twin)
      return this.changed()
    }
    const auto = approval.by === 'consent'
    if (auto && (c.autoPaused || this.allowedAt(d) > Date.now())) return
    Object.assign(d, { status: 'sending', reason: null, approval: null, triedAt: Date.now(), trace: null })
    const count = { at: d.triedAt, connection: c.id, kind: d.kind, item: d.answers, thread: d.thread }
    if (auto) this.data.counted.push(count)
    try {
      await this.save()
    } catch {
      // Without this on the disk, it could go out twice after a crash.
      this.data.counted = this.data.counted.filter((k) => k !== count)
      this.back(d, 'It wasn’t sent, because Switchboard couldn’t save that it’s going out.')
      return this.tell()
    }
    this.tell()
    let wrote = false
    const { list: files, close } = attach(d.files)
    try {
      const sent = await adapter.send(this.line(c, () => (wrote = true)), this.outgoing(d, files), async (trace) => {
        d.trace = trace
        await this.save()
      })
      this.fine(c)
      this.out(d, sent, approval.by)
    } catch (e) {
      const known = e instanceof ChannelError
      const kind = known ? (e.kind === 'unclear' && !wrote ? 'offline' : e.kind) : wrote ? 'unclear' : 'refused'
      // What certainly didn't go out doesn't count towards the limits.
      if (kind !== 'unclear') this.data.counted = this.data.counted.filter((k) => k !== count)
      const said = scrub(known ? e.message : `Something in Switchboard went wrong: ${(e as Error).message}`, this.secrets())
      if (kind === 'limited' || kind === 'offline') {
        // Nothing went out, so the approval still stands, as long as it would have anyway.
        Object.assign(d, { status: 'approved', approval, reason: `${said} It’s tried again.` })
        this.trouble(c, known ? new ChannelError(kind, e.message, e.until) : e)
      } else if (kind === 'unclear') {
        this.unknown(d, said)
        this.trouble(c, e)
        if (auto) this.pause(c, 'It isn’t clear whether the last one went out.')
        await this.save().catch(() => {})
        await sleep(2000)
        await this.lookFor(d, true)
      } else {
        this.back(d, said)
        d.status = 'failed'
        this.event({ what: 'failed', channel: d.channel, role: d.role, by: d.by, approvedBy: approval.by, text: `${this.name(d)} didn’t go out: ${said}` })
        if (kind === 'signIn') this.trouble(c, e)
        if (auto) this.pause(c, said)
      }
    } finally {
      await close()
    }
    this.sweep()
    this.changed()
  }

  private outgoing(d: SavedDraft, files: Outgoing['files']): Outgoing {
    return { role: d.role, channel: d.channel, kind: d.kind, title: d.title, body: d.body, answers: d.answers, options: d.options, files, ref: d.ref, thread: d.thread, triedAt: d.triedAt, trace: d.trace }
  }

  private name(d: SavedDraft): string {
    return `${DRAFT_LABEL[d.kind]} by ${d.by} on ${CHANNELS[d.channel]?.name ?? d.channel}`
  }

  private out(d: SavedDraft, sent: Sent, by: Draft['approvedBy']): void {
    const url = sent.url && URL.canParse(sent.url) && new URL(sent.url).protocol === 'https:' ? sent.url : null
    Object.assign(d, { status: 'sent', reason: sent.note ? scrub(sent.note, this.secrets()) : null, approval: null, sentAt: Date.now(), url, trace: null })
    this.data.out.push(this.content(d))
    const item = d.answers && this.data.items.find((i) => i.id === d.answers)
    if (item) item.handledAt ??= Date.now()
    this.event({ what: 'sent', channel: d.channel, role: d.role, by: d.by, approvedBy: by, text: `${this.name(d)} is out.`, url })
  }

  private unknown(d: SavedDraft, why: string): void {
    Object.assign(d, { status: 'unknown', approval: null, reason: `${why} It may have gone out. Look there, then say whether it did.` })
    this.event({ what: 'unknown', channel: d.channel, role: d.role, by: d.by, approvedBy: d.approvedBy, text: `${this.name(d)}: it isn’t clear whether it went out.` })
  }

  private pause(c: SavedConnection, why: string): void {
    c.autoPaused = why
    this.event({ what: 'paused', channel: c.channel, role: c.role, text: `Nothing is published automatically on ${CHANNELS[c.channel].name} until you let it go on: ${why}` })
  }

  /** Whether an unclear one is there after all. Only looks; sending again is never decided here. */
  private async lookFor(d: SavedDraft, inside = false): Promise<boolean> {
    const c = this.connection(d.connection)
    const adapter = c && adapterOf(c)
    if (!c || c.expired || !adapter?.find) return false
    const { list: files, close } = attach(d.files)
    const work = () => adapter.find!(this.line(c), this.outgoing(d, files)).catch(() => null)
    const got = await (inside ? work() : this.inLane(c.id, work))
    await close()
    if (!got || d.status !== 'unknown') return false
    this.out(d, got, d.approvedBy)
    this.changed()
    return true
  }

  /* ---------- Picked or automatic ---------- */

  /** What the user would agree to. */
  async offer(role: Role, ids: string[]): Promise<ConsentOffer> {
    await this.ready()
    return this.offerNow(role, ids)
  }

  private offerNow(role: Role, ids: string[]): ConsentOffer & { parts: SavedConsent[] } {
    if (!ROLES_OUT.includes(role) || !Array.isArray(ids)) throw new Error('Say who it’s for.')
    const left: ConsentOffer['left'] = []
    const parts: Omit<SavedConsent, 'text' | 'at'>[] = []
    for (const id of [...new Set(ids)].sort()) {
      const c = this.connection(id)
      const info = c ? infoOf(c) : CHANNELS[String(id).split(':')[0]]
      if (!info) continue
      const kinds = c && !c.expired ? this.possible(role, c) : []
      if (!c || !kinds.length) {
        left.push({ channel: info.id, why: info.level !== 'automatic' ? info.why : !c || c.expired ? 'It isn’t connected.' : `${roleName(role)} has nothing to publish there with this connection.` })
        continue
      }
      parts.push({ role, connection: id, kinds, who: c.who.id, terms: this.terms(role, c) })
    }
    const text = parts.length
      ? `${roleName(role)} publishes for the project “${this.world.project().name}” without asking you. ${role === 'marketing' ? 'An AI writes the texts and chooses the pictures and videos' : 'An AI writes the texts'}, and other people see them right away:\n${parts.map((p) => p.terms).join('\n')}\n${BEGINS_TERM[role]}${role === 'support' ? `\n${REPORTS_TERM}` : ''}${pagesTerm(this.data.pages)}\nA text waits for you first when it has something unusual in it: a link that leads outside the project’s own pages (issues, pull requests and discussions in your own GitHub repository count as yours, although other people write there, too), a Bitcoin or Ethereum address, a phone number, a mention of somebody other than the person it answers, an e-mail address, a path of this computer, the name of a private repository or HTML, or when it says nearly the same as a recent one.\nYou can stop this at any time. What’s out by then stays out.`
      : ''
    return { role, text, connections: parts.map((p) => p.connection), left, stamp: hash([this.id, role, text, parts.map((p) => [p.connection, p.who, p.kinds])]), parts: parts.map((p) => ({ ...p, text, at: 0 })) }
  }

  /** "picked", or "auto" for the connections of an offer the user agreed to. */
  async setMode(role: Role, mode: Mode, ids: string[] = [], stamp = ''): Promise<void> {
    await this.ready()
    if (!ROLES_OUT.includes(role)) throw new Error('Say who it’s for.')
    if (mode === 'auto') {
      const { parts, stamp: now } = this.offerNow(role, ids)
      if (!parts.length) throw new Error('None of these channels can be automatic.')
      if (stamp !== now) throw new Error('Something changed since you read this. Read it again before you agree.')
      this.data.consents = [...this.data.consents.filter((c) => c.role !== role), ...parts.map((p) => ({ ...p, at: Date.now() }))]
      this.event({ what: 'mode', role, text: `You turned on automatic publishing for ${theRole(role)}: ${list(parts.map((p) => CHANNELS[this.connection(p.connection)!.channel].name))}.` })
    } else {
      this.data.consents = this.data.consents.filter((c) => c.role !== role)
      if (this.data.modes[role] === 'auto') this.event({ what: 'mode', role, text: `${roleName(role)} asks you before publishing again.` })
    }
    this.data.modes = { ...this.data.modes, [role]: mode === 'auto' ? 'auto' : 'picked' }
    this.sweep()
    this.changed()
    this.wake()
  }

  /**
   * The project's own pages, one address per line. With "auto" on, a page more is a text more that can go
   * out unasked: then nothing is saved yet, and this returns what the user has to agree to. Their answer
   * comes back as `stamp`.
   */
  async setPages(lines: string[], stamp = ''): Promise<{ text: string; stamp: string } | null> {
    await this.ready()
    const pages = pagesOf(lines)
    const added = pages.filter((p) => !this.data.pages.includes(p))
    const roles = ROLES_OUT.filter((r) => this.data.modes[r] === 'auto' && this.data.consents.some((c) => c.role === r))
    if (added.length && roles.length) {
      const text = `${list(roles.map((r, i) => (i ? theRole(r) : roleName(r))))} can then publish links to ${added.length === 1 ? 'this page' : 'these pages'}, and to everything below, without asking you:\n${added.join('\n')}`
      const now = hash([this.id, text, pages])
      if (stamp !== now) return { text, stamp: now }
    }
    const before = pagesTerm(this.data.pages)
    if (pages.join() === this.data.pages.join()) return null
    this.data.pages = pages
    for (const c of this.data.consents) c.text = c.text.replace(before, '').replace('\nA text waits', () => `${pagesTerm(pages)}\nA text waits`)
    // What's on its way with a link to a page that isn't there any more.
    for (const d of this.data.drafts) {
      const odd = d.status === 'approved' && d.approval?.by === 'consent' ? this.odd(d) : null
      if (odd) this.back(d, odd)
    }
    this.event({ what: 'mode', text: pages.length ? `You set the project’s own pages: ${pages.join(', ')}` : 'You removed the project’s own pages.' })
    this.changed()
    return null
  }

  /** Let a channel go on after something went wrong in "auto". */
  async resume(id: string): Promise<void> {
    await this.ready()
    this.need(id).autoPaused = null
    this.changed()
    this.wake()
  }

  async aiNote(id: string, on: boolean): Promise<void> {
    await this.ready()
    const c = this.need(id)
    if (!on && infoOf(c).ai.required) throw new Error(`${CHANNELS[c.channel].name} wants texts by an AI to say so.`)
    if (c.aiNote === on) return
    c.aiNote = on
    // What the user agreed to says whether there's a notice.
    if (this.data.consents.some((x) => x.connection === id)) this.event({ what: 'mode', channel: c.channel, role: c.role, text: `You turned the line about automatic posts ${on ? 'on' : 'off'} on ${CHANNELS[c.channel].name}.` })
    this.checkConsents()
    this.sweep()
    this.changed()
  }

  /** The user chose who can see videos that go out by themselves there. Those on their way for others go back to waiting. */
  async videoSeen(id: string, who: unknown): Promise<void> {
    await this.ready()
    const c = this.need(id)
    const o = seenOption(infoOf(c))
    const choice = o?.choices?.find((x) => x.value === who)
    if (!choice) throw new Error('That can’t be chosen there.')
    if (c.videoSeen === choice.value) return
    c.videoSeen = choice.value
    this.event({ what: 'mode', channel: c.channel, role: 'marketing', text: `You chose who can see automatic videos on ${CHANNELS[c.channel].name}: ${choice.label}.` })
    this.sweep()
    this.changed()
  }

  /* ---------- Reports to the team ---------- */

  /** It waits for the user, or for its session when they agreed to that. */
  async report(by: string, input: ReportInput): Promise<{ id: string; status: 'waits for the user' | 'gets a session' }> {
    await this.ready()
    const item = this.data.items.find((i) => i.id === input?.source)
    if (!item) throw new Error('What this is about is no longer here.')
    if (!['bug', 'question', 'idea'].includes(input.kind)) throw new Error('It has to be a bug, a question or an idea.')
    if (this.data.reports.filter((r) => r.status === 'waiting').length >= MAX_WAITING) throw new Error('Too many reports wait for the user already.')
    const text = (k: keyof typeof REPORT_MAX) => {
      const t = clean(String(input[k] ?? '')).trim()
      if (t.length > REPORT_MAX[k]) throw new Error(`“${k}” can have ${REPORT_MAX[k]} characters at most.`)
      if (hasSecret(t, this.secrets())) throw new SecretError()
      return untrusted(t, REPORT_MAX[k])
    }
    const r: ProblemReport = { id: randomUUID(), kind: input.kind, version: text('version'), steps: text('steps'), expected: text('expected'), actual: text('actual'), source: item.id, sourceUrl: item.url, channel: item.channel, by, createdAt: Date.now(), status: 'waiting', decidedAt: null, releasedBy: null, work: null }
    this.data.reports.unshift(r)
    const auto = this.data.modes.support === 'auto' && this.data.consents.some((c) => c.role === 'support' && c.text.includes(REPORTS_TERM)) && this.queue.queued < MAX_QUEUED
    if (auto) this.release(r, 'consent')
    this.changed()
    return { id: r.id, status: auto ? 'gets a session' : 'waits for the user' }
  }

  async decide(id: string, release: boolean): Promise<void> {
    await this.ready()
    const r = this.data.reports.find((x) => x.id === id)
    if (r?.status !== 'waiting') throw new Error('This report no longer waits.')
    if (release && !this.data.items.some((i) => i.id === r.source)) throw new Error('What this is about is no longer here.')
    if (release) this.release(r, 'you')
    else Object.assign(r, { status: 'dismissed', decidedAt: Date.now() })
    this.changed()
  }

  private release(r: ProblemReport, by: 'you' | 'consent'): void {
    Object.assign(r, { status: 'released', decidedAt: Date.now(), releasedBy: by })
    this.queue.queue(r)
  }

  async pauseReports(on: boolean): Promise<void> {
    await this.ready()
    this.queue.pause(on)
  }

  async tryReport(id: string): Promise<void> {
    await this.ready()
    this.queue.again(id)
  }

  async copyReport(id: string): Promise<void> {
    await this.ready()
    this.world.copy(this.queue.text(id))
  }

  async reportDiff(id: string): Promise<ReportDiff> {
    await this.ready()
    return this.queue.diff(id)
  }

  /** What changed as a patch, on the clipboard. */
  async copyDiff(id: string): Promise<void> {
    await this.ready()
    this.world.copy(await this.queue.patch(id))
  }

  /** See ReportQueue.shut. */
  async shut(path: string): Promise<string | null | undefined> {
    await this.ready()
    return this.queue.shut(path)
  }

  async mergeReport(id: string, stamp: string): Promise<void> {
    await this.ready()
    await this.queue.merge(id, stamp)
  }

  async dropReport(id: string): Promise<void> {
    await this.ready()
    await this.queue.drop(id)
  }

  /** What a session is up to that works on something from outside. False when it isn't one of this project's. */
  session(rt: SessionRuntime): boolean {
    return this.loaded && this.queue.follow(rt)
  }

  /* ---------- From time to time ---------- */

  /** Once a minute, and after starting. */
  async tick(): Promise<void> {
    await this.load()
    if (this.blocked || this.closed) return
    const before = this.data.items.length + this.data.reports.length
    this.tidy()
    this.sweep()
    if (this.data.items.length + this.data.reports.length !== before) this.changed()
    const now = Date.now()
    for (const c of this.data.connections) {
      const adapter = adapterOf(c)
      if (adapter?.read && !c.expired && now > (c.readAt ?? 0) + (adapter.every ?? READ_EVERY) && now > c.retryAt && now > (c.pausedUntil ?? 0)) await this.look(c)
    }
    this.wake()
    await this.queue.tick()
    await this.duty.check()
  }

  /* ---------- What the two begin by themselves ---------- */

  /** Whether a connection brings in messages, or takes such a post. */
  private takes(c: SavedConnection, what: 'answer' | 'devlog' | 'release' | 'any'): boolean {
    const info = channelVia(c.channel, c.via)
    if (!info || this.connecting.has(c.id)) return false
    if (what === 'answer') return !!adapterOf(c)?.read && (!c.role || c.role === 'support')
    if (c.role && c.role !== 'marketing') return false
    const able = this.able(c)
    const [devlog, release] = [!!info.devlog && able.includes('post'), able.includes('post') || able.includes('release')]
    return what === 'any' ? devlog || release : !c.expired && (what === 'devlog' ? devlog : release)
  }

  /** Newest first. One with a draft or a report was dealt with, whatever became of that. */
  private unanswered(): SavedItem[] {
    const d = this.data
    return d.items.filter((i) => !i.handledAt && !i.looked && !d.drafts.some((x) => x.answers === i.id) && !d.reports.some((r) => r.source === i.id))
  }

  async setDuty(patch: Parameters<Duty['set']>[0]): Promise<void> {
    await this.ready()
    await this.duty.set(patch ?? {})
  }

  /** The program whose window the Marketer may take pictures of. Only the user chooses it. */
  async setProgram(path: string | null): Promise<void> {
    await this.ready()
    this.data.duty.program = path
    await this.save()
    this.tell()
  }

  async program(): Promise<string | null> {
    await this.ready()
    return this.data.duty.program
  }

  /** After starting: what became of the ones that were going out when Switchboard ended. */
  async lookBack(): Promise<void> {
    await this.load()
    for (const d of this.data.drafts.filter((x) => x.status === 'unknown')) await this.lookFor(d)
  }

  stopChanged(): void {
    void this.load().then(() => {
      this.tell()
      this.wake()
      if (this.loaded) {
        this.queue.stopChanged()
        this.duty.stopChanged()
      }
    }, () => {})
  }

  /** Before Switchboard ends. */
  settled(): Promise<unknown> {
    return this.writing
  }
}

/** Says nothing about what was found, because this goes to an agent. */
class SecretError extends Error {
  constructor() {
    super('There’s something in it that looks like a key or a password. Take it out.')
  }
}

const bearer = (c: SavedConnection): Record<string, string> => {
  const token = c.tokens?.access ?? c.fields.token
  return token ? { Authorization: `Bearer ${token}` } : {}
}

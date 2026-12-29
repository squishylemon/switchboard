// One project's board: what's on it, and the way to GitHub. The issues here are how it should be. What
// GitHub was last told is kept with each (`sent`), so whatever is missing goes out as soon as it can:
// after a break, without internet, after a restart. Nothing is ever deleted there.
//
// Three things keep a public repository safe: every text is checked again right before it goes out
// (check.ts), only issues made here or picked by number are touched, and it ends by itself when the
// repository is another one or became public since the user agreed.
import { BOARD_NEW_PER_HOUR, BOARD_PER_HOUR, ISSUE_KINDS, type BoardFix, type BoardGithub, type BoardIssue, type BoardMilestone, type BoardMode, type BoardOffer, type BoardPerson, type BoardPlace, type BoardState, type IssueKind } from '../../shared/board.ts'
import type { Answer, Ask } from '../outreach/channel'
import { clean, linkOn, sameText } from '../outreach/text.ts'
import { leadsAway, looksLikeWeakness, nobodyCalled, privateIn, sameTitle, weakerThan, type Known } from './check.ts'

interface Sent { title: string; body: string; labels: string[]; milestone: number | null; state: 'open' | 'closed'; dropped: boolean; assignee: string | null }

interface SavedIssue extends Omit<BoardIssue, 'place' | 'why'> {
  /** It's meant to be on GitHub. */
  send: boolean
  /** Why it can't be there; the text has to change, or the user has to decide. */
  held: string | null
  /** The user said that it isn't about a weakness. */
  cleared: boolean
  sent: Sent | null
  /** When making it was tried without an answer. */
  tried: number | null
  /** What's still to be written under it. */
  notes: { text: string; tried: number | null }[]
}

interface SavedMilestone extends Omit<BoardMilestone, 'open' | 'done' | 'place' | 'why'> {
  number: number | null
  /** Somebody made it on GitHub before. Issues can be in it, but it isn't changed. */
  taken: boolean
  held: string | null
  sent: string | null
}

export interface SavedBoard {
  version: 1
  mode: BoardMode
  owner: boolean
  /** The repository the user agreed to, as it was then. */
  agreed: { id: string; repo: string; private: boolean; at: number } | null
  notice: string | null
  issues: SavedIssue[]
  milestones: SavedMilestone[]
  next: { issue: number; milestone: number }
  /** What was made and changed on GitHub in the last hour, and made here. */
  made: number[]
  changes: number[]
  filed: number[]
  /** Labels that are there. */
  labels: string[]
  /** Since when to ask what changed there. */
  looked: number
}

export interface Hub { /** The repository's own number: a name can go to another one. */ id: string; /** The number of the account the key belongs to. */ user: string; repo: string; url: string | null; private: boolean; canWrite: boolean; expired: boolean; pausedUntil: number | null }

export interface BoardWorld {
  load(): Promise<SavedBoard | null>
  save(data: SavedBoard): Promise<void>
  /** The project's connection to GitHub, without its key. */
  github(): Promise<Hub | null>
  ask(path: string, o?: Ask): Promise<Answer>
  known(repo: string | null): Promise<Known>
  /** Why nothing may go out right now, though the user agreed: they stopped everything, or the studio's rule for the network. */
  shut(): string | null
  /** The whole hash of a commit in one of the project's folders. */
  commit(hash: string): Promise<string | null>
  emit(state: BoardState): void
  log(level: 'info' | 'warn', text: string): void
  /** The last line of what goes out. */
  note: string
  wait(ms: number): Promise<void>
}

export interface IssueInput { title: string; text: string; kind: IssueKind; security: boolean; labels: string[]; milestone: string | null; who: BoardPerson | null }

const HOUR = 3600_000
const KEEP = 500
const MOST = { title: 200, text: 8000, note: 2000, label: 50, labels: 6 }
/** GitHub asks for a second between changes. */
const PACE = 1100
/** So many requests stay for what else uses the key. */
const RESERVE = 30
/** How often to ask what changed there. */
const LOOK = 10 * 60_000
const ASSIGNED = /^\*\*Assigned to:\*\* .*$/m
const RIGHTS = 'On GitHub: Settings → Developer settings → Personal access tokens → Fine-grained tokens → your token → Edit → Repository permissions → Issues: Read and write → Update. The token stays the same, so then press “Try again” here. In an organisation, an owner may have to approve it first.'

const empty = (): SavedBoard => ({ version: 1, mode: 'off', owner: false, agreed: null, notice: null, issues: [], milestones: [], next: { issue: 1, milestone: 1 }, made: [], changes: [], filed: [], labels: [], looked: 0 })
const same = (a: string[], b: string[]): boolean => [...a].sort().join('\n') === [...b].sort().join('\n')
const kindOf = (e: any): string => (e && typeof e === 'object' && typeof e.kind === 'string' ? e.kind : '')
const statusOf = (e: any): number => Number(e?.answer?.status) || 0
const lower = (role: string): string => role.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())
/** One line. */
const line = (s: string, most: number): string => clean(String(s ?? ''), most).replace(/\s+/g, ' ').trim()

/** Something isn't allowed with this key. */
const needsRights = (e: any): boolean => kindOf(e) === 'refused' && statusOf(e) === 403 && /not accessible|permission|must have|admin rights|scope/i.test(String(e.message))
function rightsText(e: any): string {
  const names: Record<string, string> = { issues: 'Issues', contents: 'Contents', metadata: 'Metadata', pull_requests: 'Pull requests' }
  const wants = String(e?.answer?.needs ?? '').split(/[;,]/).map((x) => x.trim().split('=')).filter(([n]) => names[n]).map(([n, how]) => `“${names[n]}: ${how === 'read' ? 'Read-only' : 'Read and write'}”`)
  // GitHub lists pull requests as another way to the same.
  return `The access token may not do this. It’s missing ${wants.find((w) => w.includes('Issues')) ?? wants[0] ?? '“Issues: Read and write”'}. ${RIGHTS}`
}

export class Board {
  readonly id: string
  private world: BoardWorld
  private data = empty()
  private loaded = false
  private blocked: string | null = null
  private loading: Promise<void> | null = null
  private writing: Promise<unknown> = Promise.resolve()
  private hub: Hub | null = null
  private trouble: { status: BoardGithub['status']; text: string; until: number | null } | null = null
  private failures = 0
  private going: Promise<void> | null = null
  private again = false
  private closed = false
  /** The open issues on GitHub, looked up once per round. */
  private there: any[] | null = null
  /** Few requests are left until then. */
  private low = 0
  private assignable = new Map<string, boolean>()

  constructor(id: string, world: BoardWorld) {
    this.id = id
    this.world = world
  }

  /* ---------- Loading and saving ---------- */

  async load(): Promise<void> {
    if (this.loaded) return
    this.loading ??= (async () => {
      this.blocked = null
      try {
        const saved = await this.world.load()
        this.data = { ...empty(), ...saved }
        this.loaded = true
      } catch {
        this.blocked = 'The board of this project can’t be read. It belongs to another user or computer, or the system’s keychain is locked.'
      }
    })().finally(() => (this.loading = null))
    await this.loading
  }

  private async ready(): Promise<void> {
    await this.load()
    if (this.blocked) throw new Error(this.blocked)
  }

  private save(): Promise<void> {
    const now = this.writing.then(() => (this.closed ? undefined : this.world.save(this.data)))
    this.writing = now.catch(() => {})
    return now
  }

  /** On the disk, and on the screen. */
  private async changed(): Promise<void> {
    const d = this.data
    if (d.issues.length > KEEP) {
      const over = d.issues.filter((i) => i.state === 'closed' && (!i.send || !this.left(i))).sort((a, b) => a.updatedAt - b.updatedAt).slice(0, d.issues.length - KEEP)
      d.issues = d.issues.filter((i) => !over.includes(i))
    }
    await this.save()
    this.tell()
  }

  private tell(): void {
    if (!this.closed) this.world.emit(this.view())
  }

  /** Claude keeps it. Known without waiting once it's loaded. */
  get mode(): BoardMode {
    return this.loaded ? this.data.mode : 'off'
  }

  async state(): Promise<BoardState> {
    await this.load()
    this.hub = await this.world.github().catch(() => null)
    return this.view()
  }

  private view(): BoardState {
    const d = this.data
    return {
      project: this.id, mode: d.mode, owner: d.owner, blocked: this.blocked, notice: d.notice,
      milestones: d.milestones.map(({ number, taken: _t, held, sent, ...m }) => {
        const mine = d.issues.filter((i) => i.milestone === m.id)
        return { ...m, open: mine.filter((i) => i.state === 'open').length, done: mine.filter((i) => i.state === 'closed' && !i.dropped).length, place: held ? 'held' : number && sent !== null ? 'sent' : 'here', why: held }
      }),
      issues: d.issues.map((i) => {
        const { send: _s, held: _h, cleared: _c, sent: _se, tried: _t, notes: _n, ...rest } = i
        return { ...rest, ...this.placeOf(i) }
      }).sort((a, b) => b.createdAt - a.createdAt || Number(b.id.slice(1)) - Number(a.id.slice(1))),
      github: this.hub && this.hubView(this.hub)
    }
  }

  private hubView(h: Hub): BoardGithub {
    const base = { repo: h.repo, url: h.url, private: h.private }
    if (!h.canWrite) return { ...base, status: 'noKey', text: 'GitHub is connected without an access token, so issues can only be read. Add one under “Marketing & support”, Channels, with the permission “Issues: Read and write”.', until: null }
    if (h.expired) return { ...base, status: 'expired', text: 'GitHub no longer accepts the access token. Connect it again under “Marketing & support”, Channels. Nothing is lost: what’s waiting goes out then.', until: null }
    const shut = this.world.shut()
    if (shut) return { ...base, status: 'stopped', text: shut, until: null }
    if (h.pausedUntil) return { ...base, status: 'limited', text: 'GitHub asked for a break. Everything waits here and goes out afterwards.', until: h.pausedUntil }
    if (this.trouble) return { ...base, ...this.trouble }
    return { ...base, status: 'ready', text: null, until: null }
  }

  private placeOf(i: SavedIssue): { place: BoardPlace; why: string | null } {
    if (i.security && !i.github) return { place: 'held', why: 'It’s about a weakness somebody could use, so it stays on this computer.' }
    if (i.held) return { place: 'held', why: i.held }
    if (!i.send) return { place: 'here', why: null }
    return { place: this.left(i) ? 'waits' : 'sent', why: null }
  }

  /** Something about it isn't on GitHub yet. */
  private left(i: SavedIssue): boolean {
    if (!i.sent || !i.github || i.notes.length) return true
    const w = this.wanted(i)
    return (!i.taken && (w.title !== i.sent.title || w.body !== i.sent.body)) || !same(w.labels, i.sent.labels) || w.milestone !== i.sent.milestone || w.state !== i.sent.state || (w.state === 'closed' && w.dropped !== i.sent.dropped) || w.assignee !== i.sent.assignee
  }

  /* ---------- What the user sets ---------- */

  /** What they agree to, as it is right now. */
  async offer(): Promise<BoardOffer> {
    await this.ready()
    const h = await this.world.github()
    if (!h) throw new Error('Connect GitHub first, under “Marketing & support”, Channels.')
    if (!h.canWrite) throw new Error(this.hubView(h).text!)
    // Whether it's public has to be true at this moment, not when it was connected.
    const r = (await this.world.ask('')).body
    if (typeof r?.private !== 'boolean') throw new Error('GitHub didn’t say whether this repository is public. Try again.')
    const text = `${r.private
      ? `${h.repo} is a private repository: everybody who can open it reads the issues.`
      : `${h.repo} is a public repository: everybody on the internet can read the issues, right away, and copies stay even if you delete them later.`} From now on Claude opens, changes, assigns and closes issues and milestones there without asking you, at most ${BOARD_PER_HOUR.issues} new issues and ${BOARD_PER_HOUR.changes} changes an hour. They show the names your employees have in the studio, and what they found and fixed in your project. They appear under the account the access token belongs to. Paths, e-mail addresses, keys, and the names of your accounts and conversations are looked for, and such an issue stays here, as do security problems; that check can miss something. Nothing is deleted on GitHub, and other people’s issues are only touched when you or Claude pick them.`
    return { text, stamp: `${h.id} ${r.private} ${text.length}`, repo: h.repo, private: r.private }
  }

  async setMode(mode: BoardMode, stamp = ''): Promise<void> {
    await this.ready()
    const d = this.data
    if (!['off', 'here', 'github'].includes(mode)) throw new Error('Switchboard doesn’t know this choice.')
    if (mode === 'github') {
      const [o, h] = [await this.offer(), await this.world.github()]
      if (o.stamp !== stamp || !h) throw new Error('Something about the repository changed since. Read it again, please.')
      if (d.agreed && d.agreed.id !== h.id) this.elsewhere()
      d.agreed = { id: h.id, repo: h.repo, private: o.private, at: Date.now() }
      this.trouble = null
      this.failures = 0
    }
    d.mode = mode
    d.notice = null
    await this.changed()
    this.world.log('info', `Board: ${mode === 'off' ? 'Claude doesn’t keep it any more' : mode === 'here' ? 'Claude keeps it, only on this computer' : `Claude keeps it, and it goes to ${d.agreed!.repo}`}`)
    this.wake()
  }

  /** Another repository: what's there has nothing to do with the numbers here. */
  private elsewhere(): void {
    const d = this.data
    d.labels = []
    d.looked = 0
    for (const m of d.milestones) Object.assign(m, { number: null, url: null, sent: null, taken: false })
    for (const i of d.issues) Object.assign(i, { github: null, sent: null, tried: null, notes: [], send: false })
  }

  async setOwner(on: boolean): Promise<void> {
    await this.ready()
    this.data.owner = on === true
    await this.changed()
    this.wake()
  }

  /** The user sends issues that are only here. */
  async publish(ids: string[] | 'all'): Promise<void> {
    await this.ready()
    if (this.data.mode !== 'github') throw new Error('Turn on GitHub for this board first.')
    for (const i of this.data.issues) {
      if (i.send || i.security || i.taken || !(ids === 'all' ? i.state === 'open' : ids.includes(i.id))) continue
      i.send = true
      i.held = await this.problem(i)
    }
    await this.changed()
    this.wake()
  }

  /** The user says it isn't about a weakness. Whether it goes out is another question. */
  async notSecurity(id: string): Promise<void> {
    await this.ready()
    const i = this.need(id)
    Object.assign(i, { security: false, cleared: true, updatedAt: Date.now() })
    await this.changed()
  }

  /** Ask GitHub again now, whatever went wrong. */
  async retry(): Promise<void> {
    await this.ready()
    this.trouble = null
    this.failures = 0
    for (const i of this.data.issues) if (i.held && i.send) i.held = await this.problem(i)
    for (const m of this.data.milestones) m.held = null
    this.tell()
    this.wake()
    await this.going
  }

  async setState(id: string, state: 'open' | 'closed'): Promise<void> {
    await this.set(id, { state: state === 'closed' ? 'closed' : 'open' }, 'you')
  }

  /* ---------- What the studio does ---------- */

  private need(id: unknown): SavedIssue {
    const want = String(id ?? '').trim().toUpperCase()
    const i = this.data.issues.find((x) => x.id === want || (/^#\d+$/.test(want) && x.github?.number === Number(want.slice(1))))
    if (!i) throw new Error('There’s no issue with this id on the board. Take one from “board”, like B12.')
    return i
  }

  private milestoneOf(v: unknown): string | null {
    const want = String(v ?? '').trim()
    if (!want) return null
    const m = this.data.milestones.find((x) => x.id === want.toUpperCase() || x.title.toLowerCase() === want.toLowerCase())
    if (!m) throw new Error(`There’s no milestone “${want.slice(0, 60)}”. ${this.data.milestones.length ? `There are: ${this.data.milestones.filter((x) => !x.closed).map((x) => `${x.id} ${x.title}`).join(', ')}.` : 'The studio’s manager can make one with “milestone”.'}`)
    return m.id
  }

  private labelsOf(v: unknown): string[] {
    return [...new Set((Array.isArray(v) ? v : []).map((x) => line(typeof x === 'string' ? x : '', MOST.label - 1).replace(/,/g, ' ').trim()).filter((x) => x && !/^studio:/i.test(x)))].slice(0, MOST.labels)
  }

  private textOf(input: { title?: unknown; text?: unknown }): { title: string; text: string } {
    const title = line(String(input.title ?? ''), MOST.title), text = clean(String(input.text ?? '')).trim()
    if (!title) throw new Error('Give it a title.')
    if (text.length > MOST.text) throw new Error(`The text is ${text.length} characters long. Say it in at most ${MOST.text}.`)
    return { title, text }
  }

  /** Why its words can't go out, or null. */
  private async problem(i: Pick<SavedIssue, 'title' | 'text' | 'labels' | 'taken' | 'who' | 'by' | 'cleared' | 'security'>): Promise<string | null> {
    // What was on GitHub before is public already. Only labels and names are added to it.
    const words = [...(i.taken ? [] : [i.title, i.text, i.by]), ...i.labels, i.who?.name ?? ''].join('\n')
    if (!i.cleared && ((i.security && !i.taken) || this.weak(i))) return WEAK
    return (await this.privately(words)) ?? (i.taken ? null : this.away(i.title) ?? this.away(i.text))
  }

  private weak(i: Pick<SavedIssue, 'title' | 'text' | 'labels' | 'taken'>): boolean {
    return looksLikeWeakness([...(i.taken ? [] : [i.title, i.text]), ...i.labels].join('\n'))
  }

  private away(text: string): string | null {
    return leadsAway(text, this.data.agreed?.repo ?? '')
  }

  private async privately(words: string): Promise<string | null> {
    return privateIn(words, await this.world.known(this.data.agreed?.repo ?? null))
  }

  /** File one. `quiet`: whoever does it may not publish anything, so it stays here. `again`: put right one of theirs that was held back. */
  async file(by: string, input: IssueInput, o: { quiet?: boolean; again?: string } = {}): Promise<{ id: string; place: BoardPlace; why: string | null }> {
    await this.ready()
    const d = this.data, now = Date.now()
    const words = this.textOf(input)
    const kind = Object.hasOwn(ISSUE_KINDS, input.kind) ? input.kind : 'bug'
    const old = o.again ? this.need(o.again) : null
    if (old && (old.by !== by || old.taken || old.github)) throw new Error('You can only put right an issue you filed yourself, and that isn’t on GitHub yet. Tell the manager about anything else.')
    if (!old) {
      const twin = d.issues.find((i) => !i.outside && (i.state === 'open' || (i.closedAt ?? 0) > now - 24 * HOUR) && sameTitle(i.title, words.title))
      if (twin) throw new Error(`Nothing was filed: ${twin.id} is about the same (“${twin.title}”, ${twin.state}). ${twin.state === 'open' ? 'If you know more about it, say so in your report.' : 'If it’s back, say so in your report, and the manager opens it again.'}`)
      d.filed = d.filed.filter((t) => t > now - HOUR)
      if (d.filed.length >= BOARD_NEW_PER_HOUR) throw new Error(`Nothing was filed: that’s ${BOARD_NEW_PER_HOUR} new issues in an hour already. Put what’s left into your report.`)
    }
    const i: SavedIssue = old ?? {
      id: `B${d.next.issue++}`, ...words, kind, labels: [], milestone: null, by, who: null, state: 'open', dropped: false, fix: null, security: false, taken: false, outside: false, github: null,
      createdAt: now, updatedAt: now, closedAt: null, send: d.mode === 'github' && !o.quiet, held: null, cleared: false, sent: null, tried: null, notes: []
    }
    // The user let the old words go, not new ones about something else. And who may not publish doesn't by putting right.
    if (old?.cleared && weakerThan(`${old.title}\n${old.text}`, `${words.title}\n${words.text}`)) old.cleared = false
    if (o.quiet) i.send = false
    Object.assign(i, words, { kind, labels: this.labelsOf(input.labels), milestone: this.milestoneOf(input.milestone), who: input.who ?? i.who, security: i.security || input.security, updatedAt: now })
    if (!i.cleared && this.weak(i)) i.security = true
    i.held = i.send && !i.security ? await this.problem(i) : null
    if (!old) {
      d.issues.push(i)
      d.filed.push(now)
    }
    await this.changed()
    this.wake()
    return { id: i.id, ...this.placeOf(i) }
  }

  /** Change one: for the manager, and for the user. */
  async set(id: unknown, p: { title?: string; text?: string; kind?: IssueKind; labels?: unknown; milestone?: string; who?: BoardPerson | null; state?: 'open' | 'closed'; dropped?: boolean; note?: string; commit?: string; pull?: number; security?: boolean }, by = 'Claude'): Promise<{ id: string; place: BoardPlace; why: string | null; note?: string }> {
    await this.ready()
    const i = this.need(id), now = Date.now()
    if ((p.title !== undefined || p.text !== undefined) && i.taken) throw new Error('This issue was written on GitHub, so its title and text stay as they are. The rest can be changed.')
    const words = p.title !== undefined || p.text !== undefined ? this.textOf({ title: p.title ?? i.title, text: p.text ?? i.text }) : {}
    const milestone = p.milestone !== undefined ? this.milestoneOf(p.milestone) : i.milestone
    const note = clean(p.note ?? '', MOST.note).trim()
    const commit = p.commit ? await this.commitOf(p.commit) : null
    if (p.pull !== undefined && !(Number.isInteger(p.pull) && p.pull > 0)) throw new Error('“pull” is the number of a pull request.')
    const labels = p.labels !== undefined ? this.labelsOf(p.labels) : i.labels
    const told = (x: Pick<SavedIssue, 'title' | 'text' | 'labels'>) => [...(i.taken ? [] : [x.title, x.text]), ...x.labels].join('\n')
    const weaker = weakerThan(told(i), told({ ...i, ...words, labels }))
    if (i.sent && (i.security || p.security) && (p.title !== undefined || p.text !== undefined)) throw new Error('Nothing was changed: this issue is on GitHub and marked as a security problem, so its words there stay as they are. File what’s new as an issue of its own, with “security”, and it stays here.')
    if (i.sent && weaker) throw new Error('Nothing was changed: this issue is on GitHub, and with these words it reads as if it’s about a security problem. File that as an issue of its own, with “security”, and it stays here.')
    // The user let the old words go, not new ones about something else.
    if (weaker) i.cleared = false
    Object.assign(i, words, { milestone, labels, updatedAt: now })
    if (p.kind && Object.hasOwn(ISSUE_KINDS, p.kind)) i.kind = p.kind
    if (p.who !== undefined) i.who = p.who
    if (p.security || (!i.sent && !i.cleared && this.weak(i))) i.security = true
    const state = p.state ?? i.state
    let left: string | undefined
    if (note || commit || p.pull) {
      i.fix = { note: note || i.fix?.note || '', by: i.who?.name ?? null, commit, pull: p.pull ?? null, url: null }
      if (i.send && !i.security) left = await this.write(i, state)
    }
    if (state !== i.state) {
      if (state === 'open') i.fix = null
      Object.assign(i, { state, closedAt: state === 'closed' ? now : null })
    }
    i.dropped = i.state === 'closed' && (p.dropped ?? i.dropped)
    if (i.send && !i.security) i.held = await this.problem(i)
    await this.changed()
    this.wake()
    if (p.state) this.world.log('info', `Board: ${i.id} ${p.state === 'closed' ? 'closed' : 'opened again'} by ${by}`)
    return { id: i.id, ...this.placeOf(i), ...(left ? { note: left } : {}) }
  }

  private async commitOf(hash: string): Promise<string> {
    const h = String(hash).trim().toLowerCase()
    const all = /^[\da-f]{7,64}$/.test(h) ? await this.world.commit(h) : null
    if (!all) throw new Error('There’s no such commit in the project’s folders. Give its hash as git log shows it, or leave it out.')
    return all
  }

  /** What was done goes under the issue. A note that can't go out stays here, and a plain one takes its place. */
  private async write(i: SavedIssue, state: 'open' | 'closed'): Promise<string | undefined> {
    const f = i.fix!
    const no = f.note && (looksLikeWeakness(f.note) ? 'It reads as if it’s about a security problem.' : (await this.privately(f.note)) ?? this.away(f.note))
    const who = i.who ? ` by ${i.who.name} (AI ${lower(i.who.role)})` : ''
    i.notes.push({ text: `${state === 'closed' ? `Done${who}.` : `An update${who}.`}${f.note && !no ? `\n\n${f.note}` : ''}`, tried: null })
    return no ? `The note stays on this computer: ${no} On GitHub it only says that it’s done.` : undefined
  }

  async milestone(p: { id?: string; title?: string; text?: string; due?: string; closed?: boolean }): Promise<{ id: string }> {
    await this.ready()
    const d = this.data
    let m = p.id ? d.milestones.find((x) => x.id === this.milestoneOf(p.id)) : undefined
    const title = p.title !== undefined ? line(p.title, 100) : m?.title ?? ''
    if (!title) throw new Error('Give it a title.')
    if (p.due && (!/^\d{4}-\d\d-\d\d$/.test(p.due) || Number.isNaN(Date.parse(p.due)))) throw new Error('“due” is a day like 2027-03-31.')
    const twin = d.milestones.find((x) => x !== m && x.title.toLowerCase() === title.toLowerCase())
    if (twin) throw new Error(`There’s a milestone with this title already: ${twin.id}.`)
    if (!m) {
      if (d.milestones.length >= 100) throw new Error('There are 100 milestones already.')
      d.milestones.push((m = { id: `M${d.next.milestone++}`, title, text: '', due: null, closed: false, url: null, number: null, taken: false, held: null, sent: null }))
    } else if (m.taken && (p.title !== undefined || p.text !== undefined || p.due !== undefined || p.closed !== undefined)) throw new Error('Somebody made this milestone on GitHub, so it’s changed there. Issues can be put in it.')
    Object.assign(m, { title, held: null }, p.text !== undefined ? { text: clean(p.text, 1000).trim() } : {}, p.due !== undefined ? { due: p.due || null } : {}, p.closed !== undefined ? { closed: p.closed === true } : {})
    await this.changed()
    this.wake()
    return { id: m.id }
  }

  /** Put an issue on the board that's on GitHub already. What a stranger wrote is kept apart from what the studio says. */
  async take(number: number): Promise<{ id: string; outside: boolean }> {
    await this.ready()
    const d = this.data
    if (d.mode !== 'github') throw new Error('The board isn’t on GitHub.')
    if (!Number.isInteger(number) || number < 1) throw new Error('Give the number of an issue on GitHub.')
    const known = d.issues.find((i) => i.github?.number === number)
    if (known) return { id: known.id, outside: known.outside }
    if (!(await this.sameRepo())) throw new Error(d.notice!)
    let r: any
    try {
      r = (await this.world.ask(`/issues/${number}`)).body
    } catch (e) {
      throw [404, 410].includes(statusOf(e)) ? new Error(`There’s no issue ${number} on GitHub.`) : e
    }
    if (!r?.number || r.pull_request) throw new Error(`${number} is a pull request, not an issue.`)
    const h = (await this.world.github())!
    // Only what's written with the user's own account counts as theirs.
    const outside = !h.user || String(r.user?.id) !== h.user
    const now = Date.now()
    const names = (r.labels ?? []).map((l: any) => String(l?.name ?? l))
    const i: SavedIssue = {
      id: `B${d.next.issue++}`, title: line(String(r.title ?? ''), 300) || `Issue ${number}`, text: clean(String(r.body ?? ''), MOST.text), kind: names.includes('bug') ? 'bug' : names.includes('enhancement') ? 'idea' : 'task', labels: [], milestone: null,
      by: line(String(r.user?.login ?? '?'), 60), who: null, state: r.state === 'closed' ? 'closed' : 'open', dropped: r.state_reason === 'not_planned', fix: null, security: false, taken: true, outside,
      github: { number, url: this.page(r.html_url, `issues/${number}`) }, createdAt: Date.parse(r.created_at) || now, updatedAt: now, closedAt: Date.parse(r.closed_at) || null,
      send: true, held: null, cleared: false, tried: null, notes: [], sent: null
    }
    i.sent = this.wanted(i)
    i.sent.assignee = null
    d.issues.push(i)
    await this.changed()
    this.wake()
    return { id: i.id, outside }
  }

  /* ---------- To GitHub ---------- */

  private page(url: unknown, path: string): string {
    return linkOn(['github.com'], url, `https://github.com/${this.data.agreed?.repo ?? this.hub?.repo ?? ''}/${path}`)
  }

  /** How it should be there. */
  private wanted(i: SavedIssue): Sent {
    const d = this.data
    const name = i.who && `${i.who.name} (AI ${lower(i.who.role)})`
    const labels = [...new Set([ISSUE_KINDS[i.kind].label, ...i.labels, i.who && `studio: ${i.who.name}`.slice(0, MOST.label)].filter((l): l is string => !!l))]
    return {
      // What was added after it was marked as a weakness isn't for there.
      ...(i.security && !i.taken && i.sent ? { title: i.sent.title, body: i.sent.body } : { title: i.title, body: nobodyCalled(`${i.text}\n\n---\n**Found by:** ${i.by === 'Claude' ? 'Claude (AI)' : `${i.by} (AI employee)`}\n**Assigned to:** ${name ?? 'nobody yet'}\n\n${this.world.note}`).trim() }),
      labels: i.taken ? labels.filter((l) => l !== ISSUE_KINDS[i.kind].label) : labels, milestone: d.milestones.find((m) => m.id === i.milestone)?.number ?? null, state: i.state, dropped: i.dropped, assignee: d.owner && d.agreed && i.who ? d.agreed.repo.split('/')[0] : null
    }
  }

  /** Go on with what's left. Several calls are one round. */
  wake(): void {
    if (this.closed || !this.loaded || this.data.mode !== 'github') return
    if (this.going) {
      this.again = true
      return
    }
    this.going = this.round().finally(() => {
      this.going = null
      if (this.again) {
        this.again = false
        this.wake()
      }
    })
  }

  /** What's going on right now is through. */
  async settled(): Promise<void> {
    while (this.going) await this.going
    await this.writing
  }

  /** Every minute. */
  async tick(): Promise<void> {
    await this.load()
    if (this.data.mode === 'github') this.wake()
  }

  async close(): Promise<void> {
    this.closed = true
    await this.settled()
  }

  private async round(): Promise<void> {
    const d = this.data
    this.there = null
    const h = (this.hub = await this.world.github().catch(() => null))
    if (!h?.canWrite || h.expired || h.pausedUntil || !d.agreed || this.world.shut() || (this.trouble?.until ?? 0) > Date.now()) return this.tell()
    const looks = d.issues.some((i) => i.send && i.sent) && d.looked < Date.now() - LOOK
    if (!looks && !d.issues.some((i) => this.goes(i)) && !d.milestones.some((m) => this.milestoneLeft(m))) {
      // What was in the way is over.
      this.trouble = null
      return this.tell()
    }
    try {
      if (!(await this.sameRepo())) return
      if (looks) await this.look()
      for (const m of [...d.milestones]) if (this.milestoneLeft(m)) await this.sendMilestone(m)
      let full = false
      for (const i of [...d.issues]) {
        if (!this.goes(i)) continue
        if (!i.sent && this.recent('made') >= BOARD_PER_HOUR.issues) { full = true; continue }
        try {
          await this.sendIssue(i)
        } catch (e) {
          if (!this.onlyThis(e)) throw e
          i.held = [301, 404, 410].includes(statusOf(e)) && i.github ? 'It isn’t in this repository on GitHub any more.' : clean(String((e as Error).message), 300)
        }
        await this.changed()
        if (this.closed || d.mode !== 'github') return
      }
      this.failures = 0
      this.trouble = full ? { status: 'limited', text: `${BOARD_PER_HOUR.issues} new issues went out in the last hour, which is the most. The rest follows by itself.`, until: Math.min(...d.made) + HOUR } : null
    } catch (e) {
      this.wrong(e)
    } finally {
      await this.changed().catch((e) => this.world.log('warn', `Board: couldn’t save (${(e as Error).message})`))
    }
  }

  private goes(i: SavedIssue): boolean {
    return i.send && !i.held && (!i.security || !!i.sent) && this.left(i)
  }

  /** GitHub doesn't take this one, but the others may be fine. */
  private onlyThis(e: any): boolean {
    return kindOf(e) === 'refused' && !needsRights(e) && [301, 404, 410, 422, 400].includes(statusOf(e)) && !/issues (?:has been|are) (?:disabled|turned off)/i.test(String(e.message))
  }

  private wrong(e: any): void {
    const back = Math.min(30, 2 ** this.failures++) * 60_000
    const kind = kindOf(e)
    if (kind === 'full') this.trouble = { status: 'limited', text: e.message, until: e.until }
    else if (kind === 'limited') this.trouble = { status: 'limited', text: 'GitHub asked for a break. Everything waits here and goes out afterwards.', until: Math.max(e.until ?? 0, Date.now() + back) }
    else if (kind === 'offline' || kind === 'unclear') this.trouble = { status: 'offline', text: 'GitHub can’t be reached right now. Everything waits here and goes out as soon as it can.', until: Date.now() + back }
    else if (kind === 'signIn') this.trouble = null // the connection says so itself
    else if (needsRights(e)) this.trouble = { status: 'rights', text: rightsText(e), until: Date.now() + HOUR }
    else this.trouble = { status: 'refused', text: clean(String(e?.message ?? e), 300), until: Date.now() + HOUR }
    this.world.log('warn', `Board: ${this.trouble?.text ?? e.message}`)
  }

  /** The repository the user agreed to, and still as private as it was. Otherwise it ends here. */
  private async sameRepo(): Promise<boolean> {
    const d = this.data, h = (this.hub = await this.world.github())
    const r = (await this.request('')).body
    const stop = async (why: string) => {
      d.mode = 'here'
      d.notice = why
      this.world.log('warn', `Board: ${why}`)
      await this.changed()
      return false
    }
    if (!h || !d.agreed || String(r?.id) !== d.agreed.id || h.id !== d.agreed.id) return stop('The project is connected with another repository now, so the board is only here again. Turn GitHub on once more if it should go there.')
    if (d.agreed.private && r.private !== true) return stop(`${d.agreed.repo} is public now, and it was private when you turned this on. So the board is only here again. Turn GitHub on once more if everybody may read it.`)
    if (r.has_issues === false) throw Object.assign(new Error('Issues are turned off in this repository. On GitHub: Settings → General → Features → Issues.'), { kind: 'refused' })
    if (!r.private && d.agreed.private === false && this.hub) this.hub = { ...this.hub, private: false }
    return true
  }

  private recent(what: 'made' | 'changes'): number {
    this.data[what] = this.data[what].filter((t) => t > Date.now() - HOUR)
    return this.data[what].length
  }

  private async request(path: string, o: Ask = {}): Promise<Answer> {
    // Before GitHub has to say no.
    if (this.low > Date.now()) throw Object.assign(new Error('Few requests are left.'), { kind: 'limited', until: this.low })
    if (o.method && o.method !== 'GET') {
      if (this.recent('changes') >= BOARD_PER_HOUR.changes) throw Object.assign(new Error(`${BOARD_PER_HOUR.changes} changes went out in the last hour, which is the most. The rest follows by itself.`), { kind: 'full', until: Math.min(...this.data.changes) + HOUR })
      const shut = this.world.shut()
      if (shut || this.closed || this.data.mode !== 'github') throw Object.assign(new Error(shut ?? 'The board isn’t on GitHub any more.'), { kind: 'refused' })
      const last = this.data.changes.at(-1) ?? 0
      if (Date.now() - last < PACE) await this.world.wait(PACE - (Date.now() - last))
      // The project can be connected with another repository while a round is going on.
      if (!this.data.agreed || (await this.world.github())?.id !== this.data.agreed.id) throw Object.assign(new Error('The project is connected with another repository now.'), { kind: 'refused' })
      this.data.changes.push(Date.now())
      // Counted before it's sent, so that a restart in between can't go past the limit.
      await this.save()
    }
    const a = await this.world.ask(path, o)
    const left = a.headers.get('x-ratelimit-remaining'), reset = Number(a.headers.get('x-ratelimit-reset')) * 1000
    this.low = left !== null && Number(left) < RESERVE && reset > Date.now() ? reset : 0
    return a
  }

  private milestoneBody(m: SavedMilestone): { title: string; description: string; state: string; due_on: string | null } {
    return { title: m.title, description: nobodyCalled(m.text), state: m.closed ? 'closed' : 'open', due_on: m.due ? `${m.due}T12:00:00Z` : null }
  }
  private milestoneLeft(m: SavedMilestone): boolean {
    // One without issues there would only be noise.
    return !m.held && !m.taken && m.sent !== JSON.stringify(this.milestoneBody(m)) && (m.number !== null || this.data.issues.some((i) => i.milestone === m.id && i.send && !i.held && !i.security))
  }

  private async sendMilestone(m: SavedMilestone): Promise<void> {
    const words = `${m.title}\n${m.text}`
    m.held = looksLikeWeakness(words) ? WEAK : (await this.privately(words)) ?? this.away(m.text)
    if (m.held) return
    const body = this.milestoneBody(m)
    try {
      if (m.number !== null) await this.request(`/milestones/${m.number}`, { method: 'PATCH', json: body })
      else {
        const { due_on, ...rest } = body
        const r = (await this.request('/milestones', { method: 'POST', json: { ...rest, ...(due_on ? { due_on } : {}) } })).body
        m.number = Number(r?.number) || null
        m.url = this.page(r?.html_url, `milestone/${m.number}`)
      }
    } catch (e) {
      if (statusOf(e) !== 422 || m.number !== null) {
        if (!this.onlyThis(e)) throw e
        m.held = clean(String((e as Error).message), 300)
        return
      }
      // There's one with this title: from somebody else, or from a try without an answer.
      const all = (await this.request('/milestones?state=all&per_page=100&sort=due_on&direction=desc')).body
      const found = (Array.isArray(all) ? all : []).find((x: any) => String(x.title).toLowerCase() === m.title.toLowerCase())
      if (!found) {
        m.held = clean(String((e as Error).message), 300)
        return
      }
      m.number = Number(found.number)
      m.url = this.page(found.html_url, `milestone/${m.number}`)
      m.taken = String(found.creator?.id) !== this.hub?.user
    }
    m.sent = JSON.stringify(body)
    await this.changed()
  }

  /** GitHub would make a missing label itself, in grey and without a word about it. */
  private async haveLabels(names: string[]): Promise<void> {
    for (const name of names) {
      if (this.data.labels.includes(name.toLowerCase())) continue
      const person = name.startsWith('studio: ')
      const a = await this.request('/labels', { method: 'POST', json: { name, color: person ? 'd4c5f9' : 'ededed', description: person ? 'An AI employee of the studio in Switchboard has this' : '' }, ok: [422] })
      if (a.status === 422 && !a.body?.errors?.some?.((e: any) => e?.code === 'already_exists')) throw Object.assign(new Error(`GitHub doesn’t take the label “${name}”.`), { kind: 'refused', answer: { status: 422 } })
      this.data.labels.push(name.toLowerCase())
    }
  }

  private async open(): Promise<any[]> {
    if (this.there) return this.there
    const all: any[] = []
    for (let p = 1; p <= 3; p++) {
      const { body } = await this.request(`/issues?state=open&sort=created&direction=desc&per_page=100&page=${p}`)
      if (!Array.isArray(body)) break
      all.push(...body.filter((i) => !i.pull_request))
      if (body.length < 100) break
    }
    return (this.there = all)
  }

  private async sendIssue(i: SavedIssue): Promise<void> {
    // One that's public already has its words checked when they change (see set).
    i.held = i.sent && i.security && !i.taken ? await this.privately([i.title, i.text, ...i.labels].join('\n')) : await this.problem(i)
    if (i.held) return
    const want = this.wanted(i)
    if (want.assignee && !(await this.canAssign(want.assignee))) want.assignee = null
    if (!i.sent) {
      // It may have got through the last time, though nobody said so.
      const mine = (x: any) => String(x.user?.id) === this.hub?.user && x.title === want.title && sameText(x.body, want.body)
      const list = i.tried ? (await this.request(`/issues?state=all&since=${new Date(i.tried - HOUR).toISOString()}&sort=updated&direction=desc&per_page=100`)).body : await this.open()
      const linked = new Set(this.data.issues.map((x) => x.github?.number))
      let r = (Array.isArray(list) ? list : []).find((x) => i.tried && !linked.has(x.number) && mine(x))
      const twin = !r && (await this.open()).find((x) => !linked.has(x.number) && sameTitle(String(x.title ?? ''), i.title))
      if (twin) {
        i.held = `Issue ${Number(twin.number)} on GitHub has nearly the same title, so this one stays here. To go on with that one, take it onto the board.`
        return
      }
      await this.haveLabels(want.labels)
      if (!r) {
        i.tried = Date.now()
        this.data.made.push(i.tried)
        r = (await this.request('/issues', { method: 'POST', json: { title: want.title, body: want.body, labels: want.labels, ...(want.milestone ? { milestone: want.milestone } : {}), ...(want.assignee ? { assignees: [want.assignee] } : {}) } })).body
        this.there?.push(r)
      }
      if (!Number(r?.number)) throw Object.assign(new Error('GitHub’s answer has no number.'), { kind: 'unclear' })
      i.github = { number: Number(r.number), url: this.page(r.html_url, `issues/${Number(r.number)}`) }
      i.sent = { ...want, state: 'open', dropped: false }
      i.tried = null
      this.world.log('info', `Board: ${i.id} is on GitHub as #${i.github.number}`)
      await this.changed()
    }
    const at = `/issues/${i.github!.number}`
    const now = this.wanted(i), was = i.sent
    now.assignee = want.assignee
    if (now.title !== was.title || now.body !== was.body || !same(now.labels, was.labels) || now.milestone !== was.milestone || now.assignee !== was.assignee) {
      const there = (await this.request(at)).body
      const json: Record<string, unknown> = {}
      if (!i.taken) {
        // What the user changed there stays.
        if (now.title !== was.title && there.title === was.title) json.title = now.title
        if (now.body !== was.body) {
          const to = ASSIGNED.exec(now.body.slice(now.body.lastIndexOf('\n---\n')))![0]
          const body = sameText(there.body, was.body) ? now.body : ASSIGNED.test(String(there.body)) ? String(there.body).replace(ASSIGNED, () => to) : null
          if (body !== null && body !== there.body) json.body = body
        }
      }
      if (!same(now.labels, was.labels)) {
        await this.haveLabels(now.labels.filter((l) => !was.labels.includes(l)))
        const gone = was.labels.filter((l) => !now.labels.includes(l))
        json.labels = [...new Set([...(there.labels ?? []).map((l: any) => String(l?.name ?? l)).filter((l: string) => !gone.includes(l)), ...now.labels])]
      }
      if (now.milestone !== was.milestone) json.milestone = now.milestone
      if (now.assignee !== was.assignee) {
        const others = (there.assignees ?? []).map((a: any) => String(a.login)).filter((l: string) => l !== was.assignee)
        json.assignees = [...others, ...(now.assignee ? [now.assignee] : [])]
      }
      if (Object.keys(json).length) await this.request(at, { method: 'PATCH', json })
      i.sent = { ...now, state: was.state, dropped: was.dropped }
      await this.changed()
    }
    while (i.notes.length) {
      const n = i.notes[0]
      const text = `${nobodyCalled(n.text)}${i.fix && i.notes.length === 1 ? await this.linkOf(i.fix) : ''}\n\n${this.world.note}`
      if (await this.privately(n.text)) { i.notes.shift(); continue }
      const before = n.tried && (await this.request(`${at}/comments?since=${new Date(n.tried - HOUR).toISOString()}&per_page=100`)).body
      if (!(Array.isArray(before) && before.some((c: any) => String(c.user?.id) === this.hub?.user && sameText(c.body, text)))) {
        n.tried = Date.now()
        await this.request(`${at}/comments`, { method: 'POST', json: { body: text } })
      }
      i.notes.shift()
      await this.changed()
    }
    if (i.state !== i.sent.state || (i.state === 'closed' && i.dropped !== i.sent.dropped)) {
      const [state, dropped] = [i.state, i.dropped]
      await this.request(at, { method: 'PATCH', json: { state, state_reason: state === 'open' ? 'reopened' : dropped ? 'not_planned' : 'completed' } })
      Object.assign(i.sent, { state, dropped })
    }
  }

  private async canAssign(login: string): Promise<boolean> {
    // An organisation can't be assigned.
    if (!this.assignable.has(login)) this.assignable.set(login, (await this.request(`/assignees/${login}`, { ok: [404] })).status === 204)
    return this.assignable.get(login)!
  }

  /** The fix, as far as GitHub knows it. */
  private async linkOf(f: BoardFix): Promise<string> {
    const lines: string[] = []
    if (f.pull) {
      const a = await this.request(`/issues/${f.pull}`, { ok: [404, 410] })
      if (a.body?.pull_request) {
        f.url = this.page(a.body.html_url, `pull/${f.pull}`)
        lines.push(`Pull request: #${f.pull}`)
      }
    }
    if (f.commit) {
      // Without the right to read code, nobody can tell.
      const a = await this.request(`/commits/${f.commit}`, { ok: [403, 404, 409, 422] })
      if (a.status === 200) {
        f.url ??= this.page(a.body?.html_url, `commit/${f.commit}`)
        lines.push(`Commit: ${f.commit}`)
      } else lines.push(`Commit: ${f.commit.slice(0, 10)}${a.status === 403 ? '' : ', not on GitHub yet'}`)
    }
    return lines.length ? `\n\n${lines.join('\n')}` : ''
  }

  /** What happened there since: an issue closed or opened by hand, or by a commit. */
  private async look(): Promise<void> {
    const d = this.data, from = Date.now()
    for (let p = 1; p <= 5; p++) {
      const { body } = await this.request(`/issues?state=all&sort=updated&direction=desc&per_page=100&page=${p}${d.looked ? `&since=${new Date(d.looked - 5 * 60_000).toISOString()}` : ''}`)
      if (!Array.isArray(body)) break
      for (const r of body) {
        const i = d.issues.find((x) => x.github?.number === r.number)
        if (!i?.sent) continue
        const state = r.state === 'closed' ? 'closed' : 'open'
        // What was decided here and isn't out yet counts more.
        if (state !== i.sent.state && i.state === i.sent.state) Object.assign(i, { state, closedAt: state === 'closed' ? Date.parse(r.closed_at) || Date.now() : null, updatedAt: Date.now(), dropped: state === 'closed' && r.state_reason === 'not_planned' })
        Object.assign(i.sent, { state, dropped: state === 'closed' && r.state_reason === 'not_planned' })
      }
      if (body.length < 100) break
    }
    d.looked = from
  }
}

const WEAK = 'It reads as if it’s about a security problem. Those stay on this computer until the user says otherwise.'

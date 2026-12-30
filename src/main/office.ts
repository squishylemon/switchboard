// One studio behind the office view. It follows what Claude and its agents really do (their tool
// calls, thoughts, tokens and reports), keeps the workers' records and the money, and passes the
// user's applause and criticism on to the agents. offices.ts says which sessions are whose.
//
// Money is counted in tokens. The ones its sessions use are the studio's income. Wages, rent and
// everything it buys come out of that. None of it ever stops a prompt: a studio in debt still works.
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, extname, isAbsolute, join } from 'node:path'
import {
  answerTo, applicantAnswer, askOf, bondKey, BUILDINGS, canCompact, cantPlace, CAR, CLAUDES_CAR_PAUSE, CLAUDES_PAUSE, CLAUDES_SHARE, claudesNow, claudesSpare, claudesWants, dayOf, dice, DRAWER_FULL, drawerHas, fairRate, findSpot, floorOf, FLOORS, freeFunds, GEAR, helperOf, hireCost, hourScore, isWorkTime, ITEM, lent, LITTLE, managerRate, MANAGER, MAX_AWARDS, MIN_PAYDAY, MINDS, modCost, modelOf, modFits, moodOf, nextWant, NO_DAY, NO_MODS, NOBODY, NOTES,
  owed, payFor, pieceCost, reserveOf, ROLE, roleName, outreachRole, rollWorkspace, SAFE_LEVELS, SELL, STARTER, upkeepOf, wantsRaise, WALLS, YOU,
  type Answer, type CarMods, type ChatKind, type Day, type Feedback, type FiledNote, type Job, type JobStatus, type Live, type NetEntry, type News, type NotesAsk, type OfficeState, type Own, type Piece, type Placed, type Portfolio, type Repo, type RepoText, type Screen, type Thought, type Trait, type Want, type Worker, type Workspace
} from '../shared/office'
import { effortAt, LEVEL, paced, type Level, type Paced } from '../shared/budget'
import { buyable, stampOf, type Plan } from '../shared/arrange'
import { devicesOf } from '../shared/devices'
import { DRAFT_KINDS, type Role as OutreachRole } from '../shared/outreach'
import { toolLabel } from '../shared/connectors'
import { canUndo, noKey, RULE, type Former } from '../shared/staff'
import { dueOf, partOf, startLoan, startOffers, type StartOffer } from '../shared/startLoan'
import { AGENT_TOOLS, basename, COMMAND_TOOLS, doingOf, EDIT_TOOLS, editLines, jobName, NEEDS_MARK, toolSummary, type Doing } from '../shared/tools'
import { noRoomFor, placeOf } from '../shared/plot'
import { christmasOf, FROM_TEAM, MAX_EACH, PRESENT, PRESENTS, type Gift } from '../shared/gifts'
import type { AgentRun, Project, SessionRuntime, TranscriptItem } from '../shared/types'
import { fmtDate, fmtMoney, fmtTokens } from '../shared/format'
import type { AccountManager } from './accounts'
import { emit } from './events'
import { log } from './log'
import { IMAGE_EXTS, MODEL_EXTS, producedFiles } from './media'
import { asBudget, asCandidate, asCar, asHelper, asIdeas, asHours, asLife, asLook, asShift, asMods, asPiece, asRate, asTerms, words } from './officeCheck'
import { asWorkspace, designDesk } from './officeDesk'
import { activityOf, CLOSED_MS, PayClock } from './officeClock'
import { Extras } from './officeExtras'
import { sessionTokens, tokensOf } from './officeHistory'
import { Ideas, isDesigner, isLook, ORDER } from './officeIdeas'
import { NetLog } from './officeNet'
import { mark, writtenBefore, type Person as Named, type SavedMark } from './officeMarks'
import { isSecret, outermost, portfolioOf, record, repoOf, textOf } from './officeRepo'
import { bringBack, keepBefore, retire } from './officeFiles'
import { NEEDS, Staffing } from './officeStaff'
import { asSaved, fresh, hourOf, KEEP_CHAT, KEEP_GIFTS, KEEP_NOTES, papersOf, withBasics, type Saved } from './officeSave'
import { BIG_CHANGE, NOTES_A_JOB, notesIn, passedOn, QUIET, STUCK_AT, testResult, WAITS_LONG } from './officeTalk'
import { agentName, atTheDesk, brief, couldHelp, GOODBYE, GUARDED, handSomeOver, howMuch, LEFT, LONG_JOB_MS, notYourJob, personnelFile, placed, Places, teamOf, tooMany, tooNew, type Team } from './officeTeam'
import { ownWorkOf, type OwnWork } from './ownWork'
import { isBoard, type BoardTools } from './board/tools'
import { deny, instead, isOurs, LOOKS, refusal, safeLook, SERVER, toolsOf, using, withoutSecrets, type OutreachAgents } from './outreach/agents'
import type { Doer, FileChange } from './officeTrace'
import { folderKey } from '../shared/projects'
import { store } from './store'
import { plainCall, whereTo } from './ours'
import { askFirst, guardStrangers, lateWords, noteStranger, strangersIn, toStranger } from './strangers'

const M = 1e6
const HOUR = 3_600_000
const DAY = 24 * HOUR
const TICK_MS = 15_000
const AWAY_MAX = 7 * DAY
const KEEP_JOBS = 150
/** Calls the Marketer or Support can make in one job that began by itself: more than any needs, and an end for one a stranger's words keep busy. */
const CALLS = 100
const KEEP_THOUGHTS = 400
/** Part of the wages people save for things they'd like. The rest is their life outside. */
const SAVE_SHARE = 0.6
const REDECORATE = 0.4 * M
const CLAUDE_LIKES: Trait[] = ['books', 'plants', 'tea']

/** Where an office is kept. */
export interface OfficePlace {
  id: string
  file: string
  thoughts: string
}

export interface OfficeWorld {
  accounts: AccountManager
  claudePath: () => string | null
  /** Sessions that belong to an office and have started. */
  sessionsOf: (officeId: string) => string[]
  /** All of them, for the file from before there were several offices. */
  allSessions: () => string[]
  /** The folder a session works in; '' when nobody knows. */
  cwdOf: (sessionId: string) => string
  /** The project a session is in. */
  projectOf: (sessionId: string) => Project | undefined
  /** The tools of Marketing and Support. */
  outreach: OutreachAgents
  /** The project's milestones and issues, for everybody else. */
  board: BoardTools
  /** Its name, team or work changed. */
  changed: () => void
}

/** A tool call without a result yet. */
interface Call {
  name: string
  input: any
  at: number
  /** What it uses the network for. */
  net: NetEntry[]
  /** The manager heard that it takes long. */
  told: boolean
}

/** Somebody at work: a worker on a job, or the manager in a session. */
interface Shift {
  who: string
  sessionId: string
  job: Job | null
  /** Words that are the report if nothing comes after them. */
  text: string
  /** Tool calls without a result yet, oldest first. */
  calls: Map<string, Call>
  /** The API message they're from: by the next one, all of them have been answered. */
  message: string
  /** They were told to hand some of this over. */
  nudged: boolean
  /** Since the job was started or picked up again. */
  startedAt: number
  window: number
  /** Devices they've worked with on this job. */
  devices: Set<string>
  /** Steps in a row that went wrong, and notes written for colleagues. */
  wrong: number
  noted: number
}

/** What Claude Code answers when the user's rules don't allow a call: nobody is asked then. */
const RULED_OUT = /^(?:Permission to use .{1,2000}? has been denied|WebFetch denied access to |(?:<tool_use_error>)?(?:Error: )?No such tool available)/s
/** Automatic looks at the limits again this long into a request, when a job is given out. */
const PACE_MS = 10 * 60_000
/** A job that was given out and hasn't begun by then never will: something else said no to it. */
const STARTS_MS = 30_000
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s)
const bound = (v: number) => Math.max(0, Math.min(100, v))
const amount = (n: number) => fmtMoney(n, true)
const newId = () => randomUUID().slice(0, 8)

export class Office {
  private data: Saved
  private live = new Map<string, Live>()
  private shifts = new Map<string, Shift>()
  private thoughts = new Map<string, Thought[]>()
  private unsaved = new Set<string>()
  /** Feedback on its way to somebody who's working. */
  private waiting = new Map<string, Feedback[]>()
  /** Tokens counted so far for each API message. */
  private counted = new Map<string, number>()
  /** The sessions that were told about the team in full, and whether anybody worked here then. */
  private briefed = new Map<string, boolean>()
  /** Calls of the Marketer or Support in each session that began by itself. */
  private calls = new Map<string, number>()
  /** Which agents of a session's process are whom. */
  private places = new Map<string, Places>()
  /** What designers suggest about a request before the work on it starts. */
  private ideas = new Ideas()
  /** The level Automatic chose for each session, and when. */
  private paces = new Map<string, Paced & { at: number }>()
  private paced: Paced | null = null
  /** Agent calls that wait for the hook's word: only a job that may begin is one. */
  private early = new Map<string, { a: AgentRun; input: any }>()
  /** Jobs that were given out, by their call's id, and when they last began. */
  private given = new Map<string, { sessionId: string; who: string; id: string; at: number }>()
  private busy = new Set<string>()
  private opening = false
  /** The office is on screen, so its people act things out. */
  private watching = false
  private saveTimer: { at: number; timer: NodeJS.Timeout } | null = null
  private sendTimer: { at: number; timer: NodeJS.Timeout } | null = null
  private liveTimer: NodeJS.Timeout | null = null
  private designing = new Set<string>()
  /** When each worker and the bills ('') were last paid. */
  private settled = new Map<string, number>()
  /** Whether pay and rent run right now. */
  private clock = new PayClock()
  /** Something was paid since the last payday was over. */
  private handed = false
  /** When somebody last wrote a kind of message to the manager. */
  private said = new Map<string, number>()
  readonly net = new NetLog()
  /** Signs, the house front, the car park, plaques, favourites and pets. */
  readonly extras = new Extras({
    data: () => this.data, spend: (n, what) => this.spend(n, what), refund: (n) => this.refund(n), news: (text) => this.news('shop', text), changed: () => this.changed()
  })
  /** Raises, hiring and letting go by themselves. */
  readonly staff = new Staffing({
    data: () => this.data, quiet: () => this.quiet(), paid: (now) => this.clock.runs(now), busyFor: (id, now) => this.busyFor(id, now), changed: () => this.changed(),
    hire: (c, why) => void this.hire(c, {}, why), leave: (w, why) => this.leaves(w, why, true),
    news: (kind, text, worker) => this.news(kind, text, worker), forgotten: (f) => { this.thoughts.delete(f.worker.id); this.unsaved.delete(f.worker.id); rmSync(this.thoughtsFile(f.worker.id), { force: true }) }
  })
  /** Tool calls that wait for permission or were denied: they use nothing, whatever they were going to do. */
  private held = new Set<string>()
  private ticker: NodeJS.Timeout
  /** Switchboard runs from here on. Before that it was closed, however briefly, and nobody earned anything. */
  private since = Date.now()

  constructor(private place: OfficePlace, private world: OfficeWorld) {
    const now = Date.now()
    this.data = fresh(now)
    const damaged = existsSync(place.file) && !this.load(now)
    // An older version puts a studio aside when it doesn't know somebody's role.
    const back = this.data.founded ? null : bringBack(place.file)
    if (back && this.load(now)) {
      const text = damaged ? `The studio’s file was damaged, so the studio is back as it was on ${fmtDate(back.at, { month: 'long' })}. Anything newer is missing, but the damaged file is kept` : 'The studio is back. An older Switchboard couldn’t read its file and had only put it aside'
      this.news('money', text)
      log({ kind: 'info', summary: `Office: “${this.data.name}”. ${text} (${back.path})` })
      this.flush()
    }
    // Nothing runs across a restart.
    for (const j of this.data.jobs) if (j.status === 'running') Object.assign(j, { status: 'stopped', endedAt: j.endedAt ?? j.startedAt })
    for (const j of this.data.jobs) if (j.outreach === 'support' && j.agentId) noteStranger(j.sessionId, j.agentId)
    this.forgetOutreach()
    for (const w of this.data.workers) for (const f of w.feedback) if (f.reached === 'waiting') f.reached = 'next'
    this.ticker = setInterval(() => this.safely(() => this.tick()), TICK_MS)
    this.ticker.unref()
  }

  /** For timers: an error there would stop all of Switchboard. */
  private safely(run: () => void): void {
    try {
      run()
    } catch (e) {
      log({ kind: 'warn', summary: `Office: ${(e as Error).message}` })
    }
  }

  /** Read the studio's file. False if it's damaged: then it has been put aside. */
  private load(now: number): boolean {
    const { file } = this.place
    let text: string
    try {
      text = readFileSync(file, 'utf8')
    } catch (e) {
      // Something else may have it open: that's no damage, and the next start tries again.
      log({ kind: 'warn', summary: `The studio’s file can’t be opened right now: ${(e as Error).message}` })
      return true
    }
    try {
      const raw = JSON.parse(text)
      const old = raw.version !== 2
      // 0.4.0 writes version 2 as well, but knows no presents. What it doesn't know it leaves in.
      if (old) keepBefore(file, '0.4')
      else if (raw.founded && !('gifts' in raw)) keepBefore(file, '0.4.1')
      this.data = asSaved(raw, now, old ? this.world.allSessions() : [])
      if (!this.data.founded) throw new Error('there’s no studio in it')
      if (old) log({ kind: 'info', summary: `Office: “${this.data.name}” moved to the new books. The file from before is kept next to it` })
      return true
    } catch (e) {
      // Keep the file: it may be possible to repair by hand.
      this.data = fresh(now)
      log({ kind: 'warn', summary: `The studio’s file couldn’t be read, so it’s put aside: ${(e as Error).message}` })
      try {
        renameSync(file, `${file}.broken-${now}`)
      } catch (x) {
        log({ kind: 'warn', summary: `Couldn’t put the studio’s old file aside: ${(x as Error).message}` })
      }
      return false
    }
  }

  /** Books from before this was left out can quote messages and drafts (see `quiet`). */
  private forgetOutreach(): void {
    const jobs = new Set(this.data.jobs.map((j) => j.id))
    const theirs = this.data.jobs.filter((j) => j.outreach)
    for (const j of theirs) if (!KEPT.test(j.report)) j.report = ''
    const ids = new Set(theirs.map((j) => j.id))
    for (const w of this.data.workers) {
      const role = outreachRole(w.role)
      if (!role && !theirs.some((j) => j.worker === w.id)) continue
      const all = this.thoughtsOf(w.id)
      // A job that's no longer in the books was one of these if that's what they are.
      const left = all.filter((t) => !ids.has(t.jobId) && (!role || jobs.has(t.jobId)))
      if (left.length === all.length) continue
      this.thoughts.set(w.id, left)
      this.unsaved.add(w.id)
      w.papers = Math.min(w.papers, left.length)
      w.filed = Math.min(w.filed, left.length - w.papers)
      this.save()
    }
  }

  get id(): string {
    return this.place.id
  }

  get founded(): number {
    return this.data.founded
  }

  /** What the list of offices says about it. */
  get summary(): { name: string; founded: number; people: number; working: number } {
    return { name: this.data.name, founded: this.data.founded, people: this.data.workers.length, working: [...this.live.values()].filter((l) => l.working).length }
  }

  /** Sessions its people worked in. */
  get worked(): string[] {
    return [...new Set([...this.data.sessions, ...this.data.jobs.map((j) => j.sessionId)])].filter(Boolean)
  }

  has(sessionId: string): boolean {
    return this.data.sessions.includes(sessionId)
  }

  /* ---------- Keeping it ---------- */

  private save(within = 1500): void {
    const at = Date.now() + within
    if (this.saveTimer && this.saveTimer.at <= at) return
    if (this.saveTimer) clearTimeout(this.saveTimer.timer)
    this.saveTimer = { at, timer: setTimeout(() => this.flush(), within) }
  }

  /** False when it couldn't be saved. It's tried again. */
  flush(): boolean {
    if (this.saveTimer) clearTimeout(this.saveTimer.timer)
    this.saveTimer = null
    if (!this.data.founded) return true
    const write = (file: string, data: unknown) => {
      writeFileSync(file + '.tmp', JSON.stringify(data))
      renameSync(file + '.tmp', file)
    }
    try {
      mkdirSync(dirname(this.place.file), { recursive: true })
      write(this.place.file, this.data)
      if (this.unsaved.size) mkdirSync(this.place.thoughts, { recursive: true })
      for (const id of this.unsaved) write(this.thoughtsFile(id), this.thoughts.get(id) ?? [])
      this.unsaved.clear()
      return true
    } catch (e) {
      log({ kind: 'warn', summary: `Couldn’t save the studio: ${(e as Error).message}` })
      this.save(15_000)
      return false
    }
  }

  /** The session it was opened for has started: from now on it's that session's office. */
  moveTo(place: OfficePlace): void {
    this.flush()
    const old = this.place
    this.place = place
    const saved = this.flush()
    try {
      // The only file there is.
      if (!saved) throw new Error('it can’t be saved in its new place')
      if (existsSync(old.thoughts)) renameSync(old.thoughts, place.thoughts)
      rmSync(old.file, { force: true })
      retire(old.file, this.data.founded)
    } catch (e) {
      log({ kind: 'warn', summary: `Couldn’t move all of the studio’s files: ${(e as Error).message}` })
    }
    this.changed()
    this.liveChanged()
  }

  private thoughtsFile = (id: string) => join(this.place.thoughts, `thoughts-${id}.json`)

  state(): OfficeState {
    const { version: _v, countedTo: _c, seen: _s, left: _l, hour: _h, edits: _e, marks: _m, lookedBack: _k, undo, gifts, ...s } = this.data
    // What was sold since then doesn't come back.
    const added = undo ? s.items.filter((p) => undo.added.includes(p.id)) : []
    // What's in the player's own presents is a surprise.
    const year = this.christmasNow()
    // While the player has switched the seasons off, the ones under the tree wait.
    const list = gifts.list.filter((g) => g.given || year !== null).map((g) => (g.to === YOU && !g.given ? { ...g, present: '' } : g))
    return { id: this.place.id, ...s, clock: this.clock.state(Date.now()), paced: this.paced, gifts: { year, list }, arranged: undo && { at: undo.at, added: added.map((p) => p.id), cost: priceOf(added) + papersOf(undo) }, jobs: s.jobs.map((j) => ({ ...j, brief: '', report: clip(j.report, 200) })) }
  }

  liveNow(): Record<string, Live> {
    return Object.fromEntries(this.live)
  }

  /**
   * Tell the window, and write it down. Money and counters can wait a moment, longer when nobody
   * is looking; anything the user did can't.
   */
  private changed(soon = 40): void {
    const counter = soon > 300
    this.save(counter ? 15_000 : 1500)
    if (counter && !this.watching) soon = 5000
    const at = Date.now() + soon
    if (this.sendTimer && this.sendTimer.at <= at) return
    if (this.sendTimer) clearTimeout(this.sendTimer.timer)
    this.sendTimer = {
      at,
      timer: setTimeout(() => {
        this.sendTimer = null
        this.safely(() => {
          emit({ type: 'office', office: this.place.id, state: this.state() })
          this.world.changed()
        })
      }, soon)
    }
  }

  private liveChanged(): void {
    this.liveTimer ??= setTimeout(() => {
      this.liveTimer = null
      emit({ type: 'officeLive', office: this.place.id, live: this.liveNow() })
      this.world.changed()
    }, this.watching ? 100 : 2000)
  }

  private news(kind: News['kind'], text: string, worker: string | null = null): void {
    this.data.news.push({ id: newId(), at: Date.now(), kind, text, worker })
    this.data.news.splice(0, this.data.news.length - 60)
  }

  private day(): Day {
    const days = this.data.days
    const d = (days[dayOf(Date.now())] ??= { ...NO_DAY })
    for (const k of Object.keys(days).sort().slice(0, -90)) delete days[k]
    return d
  }

  /* ---------- Money ---------- */

  /**
   * Work out pay, rent and people's needs up to now. Whatever changes a rate or the paydays, or hands
   * out money, does this first, so that it only counts from now on. Only time in which somebody works
   * is paid (officeClock.ts), and a notice runs by the same clock.
   */
  private count(now = Date.now()): void {
    const d = this.data
    if (!d.founded) return
    const from = d.countedTo
    const gap = Math.max(0, now - d.countedTo)
    // When the clock was ahead and is right again, what it planned back then would be far away.
    if (now < d.countedTo) this.settled.clear()
    this.since = Math.min(this.since, now)
    d.incomeAt = Math.min(d.incomeAt, now + d.payday.every)
    d.payday.next = Math.min(d.payday.next, now + d.payday.every)
    d.countedTo = now
    const { ms, end } = this.clock.since(Math.max(from, this.since), now)
    const paid = this.clock.runs(now)
    const open = isWorkTime(d, now)
    const day = this.day()
    // A payday pays for the time up to it, however late it's handed out. The rest is for the next one.
    const { next, every } = d.payday
    const last = now < next ? now : now - ((now - next) % every)
    const late = Math.max(0, Math.min(ms, end - last))
    // Nobody minds waiting for their pay while the clock stands still.
    if (now < next) delete d.payday.held
    else d.payday.held = Math.min(now - next, (d.payday.held ?? 0) + gap - ms)
    const passed = now < next || last > from
    const earn = (perDay: number, owed: number, ahead: number): [number, number] =>
      passed ? [owed + ahead + payFor(perDay, ms - late), payFor(perDay, late)] : [owed, ahead + payFor(perDay, ms)]
    for (const w of d.workers) {
      ;[w.owed, w.ahead] = earn(w.rate, w.owed, w.ahead)
      day.wages += payFor(w.rate, ms)
      this.live24(w, Math.min(AWAY_MAX, gap), open, paid)
      if (open && w.notice) w.notice.left -= ms
    }
    const m = d.manager
    ;[m.owed, m.ahead] = earn(m.rate, m.owed, m.ahead)
    day.wages += payFor(m.rate, ms)
    m.rate = managerRate(m)
    const upkeep = upkeepOf(d)
    ;[d.rent, d.rentAhead] = earn(upkeep, d.rent, d.rentAhead)
    day.upkeep += payFor(upkeep, ms)
  }

  private tick(now = Date.now()): void {
    const d = this.data
    if (!d.founded) return
    this.count(now)
    if (isWorkTime(d, now) && this.clock.runs(now)) this.raises(now)
    this.staff.tick(now)
    this.christmas(now)
    this.award(now)
    this.longWaits(now)
    if (now >= d.incomeAt) this.deliver(now)
    if (this.watching) {
      // With little owed there's nobody to pay, and so nobody who would end this payday.
      this.payday()
      return this.changed(500)
    }
    // Nobody is there to carry it in, or to hand out the pay.
    d.funds += d.delivery
    d.delivery = 0
    if (now >= d.payday.next) this.payAll()
    // What's earned is lost when Switchboard doesn't get to close properly. A few minutes of it may be.
    this.save(CLOSED_MS)
  }

  /** The tokens used since last time are on their way. */
  private deliver(now: number): void {
    const d = this.data
    if (d.start?.left) d.start.due = Math.min(d.start.left, d.start.due + dueOf(d, d.earned))
    d.delivery += d.earned
    this.day().income += d.earned
    d.earned = 0
    // In step with payday, however late this ran.
    d.incomeAt += Math.ceil((now - d.incomeAt + 1) / d.payday.every) * d.payday.every
  }

  /** Tokens at the door go in the safe. */
  collect(): number {
    const n = this.data.delivery
    this.data.funds += n
    this.data.delivery = 0
    if (n) this.changed()
    return n
  }

  /** Press what's in the full safe into something denser. It stays worth the same. */
  compact(): void {
    const d = this.data
    if (!canCompact(d)) throw new Error(d.level >= SAFE_LEVELS.length - 1 ? 'There’s nothing denser than diamonds.' : `The safe has to be full first: ${amount(SAFE_LEVELS[d.level].full)}.`)
    const from = SAFE_LEVELS[d.level].name
    d.level++
    this.news('money', `The ${from} in the safe became ${SAFE_LEVELS[d.level].name}`)
    this.changed()
  }

  /**
   * A session this office hasn't counted yet: the tokens it used before go in the safe, once. Its
   * file is read up to where it is now; what comes after that is counted as it happens.
   */
  see(sessionId: string): void {
    const d = this.data
    if (!d.founded || d.seen.includes(sessionId)) return
    d.seen.push(sessionId)
    this.save()
    void this.before(sessionId).then((n) => {
      if (!n) return
      d.funds += n
      this.news('money', `${fmtTokens(n)} tokens from an earlier conversation came in`)
      this.changed()
    })
  }

  /** What a session used so far, without the messages that were counted live already. */
  private async before(sessionId: string): Promise<number> {
    try {
      let sum = 0
      const messages = await sessionTokens(sessionId)
      for (const [id, n] of messages) sum += Math.max(0, n - (this.counted.get(id) ?? 0))
      // The last ones may still be growing.
      for (const [id, n] of [...messages].slice(-40)) this.counted.set(id, Math.max(n, this.counted.get(id) ?? 0))
      return sum
    } catch (e) {
      log({ kind: 'warn', sessionId, summary: `Office: couldn’t count what this session used before (${(e as Error).message})` })
      return 0
    }
  }

  /** Take from the safe; what it can't cover is owed to the bank, up to its limit. */
  private take(n: number): void {
    const d = this.data
    if (n > 0) this.handed = true
    const has = Math.min(n, Math.max(0, d.funds))
    d.funds -= has
    d.loan = lent(d, n - has)
  }

  /** Give somebody the wages they're owed. */
  pay(id: string): number {
    this.count()
    const w = this.worker(id)
    if (!w?.owed) return 0
    const n = this.hand(w)
    this.settled.set(id, this.data.countedTo)
    this.shopping(w)
    this.payday()
    this.changed()
    return n
  }

  private hand(p: Pick<Worker, 'owed' | 'paid' | 'savings'>, share = SAVE_SHARE): number {
    const n = p.owed
    this.take(n)
    p.owed = 0
    p.paid += n
    p.savings += n * share
    return n
  }

  /** What isn't the team's wages: rent, the loan, and Claude's own pay. */
  payBills(): number {
    this.count()
    const d = this.data
    const rent = d.rent
    d.rent = 0
    this.take(rent)
    const wage = this.hand(d.manager, CLAUDES_SHARE)
    if (wage) this.claudeShops()
    this.settled.set('', d.countedTo)
    const back = Math.min(d.loan, Math.max(0, d.funds))
    d.loan -= back
    d.funds -= back
    this.payday()
    this.changed()
    return rent + wage + back
  }

  payAll(): number {
    let n = this.payBills()
    for (const w of this.data.workers) n += this.pay(w.id)
    return n
  }

  /** Once everything is settled, the next payday is due. What people earn meanwhile is for that one. */
  private payday(): void {
    const d = this.data
    const now = d.countedTo
    const open = (id: string, n: number) => n >= LITTLE && (this.settled.get(id) ?? 0) < d.payday.next
    if (now < d.payday.next || open('', d.rent + d.manager.owed) || d.workers.some((w) => open(w.id, w.owed))) return
    d.payday.next += Math.ceil((now - d.payday.next + 1) / d.payday.every) * d.payday.every
    delete d.payday.held
    for (const p of [...d.workers, d.manager]) {
      p.owed += p.ahead
      p.ahead = 0
    }
    d.rent += d.rentAhead
    d.rentAhead = 0
    this.giveBack(partOf(d))
    // Every few minutes everybody is paid: only trouble is news, and no news when there was nothing to pay.
    if (d.loan > 1000 && this.handed) this.news('pay', 'Everyone was paid, but the safe is empty: the studio is in debt')
    this.handed = false
  }

  /** Take the starting loan, once: `people` picks one of startOffers(). */
  borrow(people: unknown): void {
    const d = this.data
    if (!d.founded) throw new Error('Open the studio first.')
    this.count()
    if (d.start) throw new Error('A studio gets one starting loan, and this one has had it.')
    if (d.loan >= LITTLE) throw new Error(`The studio owes the bank ${amount(d.loan)}. Once that’s paid back, it can have a starting loan.`)
    const offer = startOffers(d).find((o) => o.people === people)
    if (!offer) throw new Error('The studio can’t have that starting loan now.')
    this.lend(offer)
    this.changed()
  }

  private lend(o: StartOffer): void {
    const d = this.data
    d.start = startLoan(o, Date.now())
    d.funds += o.got
    const day = this.day()
    day.loan = (day.loan ?? 0) - o.got
    this.news('money', `The bank lent the studio ${amount(o.got)} to start with`)
  }

  /** Pay back all that's left of the starting loan. */
  repay(): void {
    const d = this.data
    this.count()
    const left = d.start?.left ?? 0
    if (!left) return
    if (left > freeFunds(d)) throw new Error(`That takes ${amount(left)}. ${amount(freeFunds(d))} is free to spend.`)
    this.giveBack(left)
    this.changed()
  }

  private giveBack(n: number): void {
    const s = this.data.start
    if (!s || !(n > 0)) return
    this.data.funds -= n
    s.left -= n
    s.due = Math.min(s.left, Math.max(0, s.due - n))
    const day = this.day()
    day.loan = (day.loan ?? 0) + n
    if (!s.left) this.news('money', 'The starting loan is paid back')
  }

  /** Buy something. The debt comes first, except for what the studio can't do without (`needed`). */
  private spend(n: number, what: string, needed = false): void {
    const d = this.data
    const free = needed ? Math.max(0, d.funds) : freeFunds(d)
    if (n > free) {
      const debt = !needed && d.loan >= LITTLE ? `The studio owes the bank ${amount(d.loan)}, and that has to be paid back first. ` : ''
      throw new Error(`${what} costs ${amount(n)}. ${debt}${debt ? `${amount(free)} is free to spend.` : `There’s ${amount(free)} in the safe.`}`)
    }
    d.funds -= n
    this.day().shop += n
  }

  /** Money that comes back from the shop. */
  private refund(n: number): void {
    this.data.funds += n
    this.day().shop -= n
  }

  /* ---------- The studio ---------- */

  /** Open the studio. What its sessions used so far is in the safe; a new session starts with nothing. `people`: with a starting loan for that many, unless the safe has enough. */
  async found(name: string, people: unknown = 0): Promise<void> {
    if (this.data.founded || this.opening) return
    if (existsSync(this.place.file)) throw new Error('There’s already a studio here, but its file couldn’t be opened. Nothing is lost. Close Switchboard and open it again to try once more.')
    this.opening = true
    try {
      const sessions = this.world.sessionsOf(this.place.id)
      let funds = 0
      for (const id of sessions) funds += await this.before(id)
      const now = Date.now()
      const empty = this.data
      this.data = {
        ...fresh(now), founded: now, name: words(name, 24) || 'My studio', funds, seen: sessions, left: this.data.left,
        items: withBasics(STARTER.map((p) => ({ ...p, id: newId() })), 0)
      }
      this.news('money', `${this.data.name} opened its doors`)
      const offer = startOffers(this.data).find((o) => o.people === people)
      if (offer) this.lend(offer)
      if (!this.flush()) {
        clearTimeout(this.saveTimer!.timer)
        this.saveTimer = null
        this.data = empty
        throw new Error(`The new studio couldn’t be saved, so it wasn’t opened. Nothing is lost. Check that the disk isn’t full and that Switchboard may write to ${dirname(this.place.file)}, then try again.`)
      }
      this.changed()
    } finally {
      this.opening = false
    }
  }

  /** Close the studio for good, with everything in it. */
  reset(): void {
    if ([...this.live.values()].some((l) => l.working)) throw new Error('Someone is still working. Wait until they’re done.')
    for (const w of [...this.data.workers, ...this.data.staff.former.map((f) => f.worker)]) rmSync(this.thoughtsFile(w.id), { force: true })
    rmSync(this.thoughtsFile(MANAGER), { force: true })
    rmSync(this.place.file, { force: true })
    retire(this.place.file, this.data.founded)
    // Claude in its sessions still thinks it has a team.
    this.data = { ...fresh(Date.now()), left: [...new Set([...this.data.left, ...this.data.sessions])].slice(-100) }
    this.live.clear()
    this.thoughts.clear()
    this.unsaved.clear()
    this.briefed.clear()
    this.said.clear()
    this.net.clear()
    this.changed()
    this.liveChanged()
  }

  change(patch: { name?: string; control?: 'auto' | 'manual'; payEvery?: number; ownDesks?: boolean; budget?: unknown; ideas?: unknown; life?: unknown; you?: unknown; hours?: unknown }): void {
    const d = this.data
    if (patch.name !== undefined) {
      const name = words(patch.name, 24)
      if (!name) throw new Error('Give the studio a name.')
      d.name = name
    }
    if (patch.control === 'auto' || patch.control === 'manual') d.control = patch.control
    if (typeof patch.ownDesks === 'boolean') d.ownDesks = patch.ownDesks
    if (patch.budget) {
      d.budget = asBudget(patch.budget)
      this.paces.clear()
      this.paced = null
    }
    if (patch.ideas) d.ideas = asIdeas(patch.ideas)
    if (patch.life) d.life = asLife(patch.life)
    if (patch.you) d.you = asLook(patch.you)
    if (patch.hours) d.hours = asHours(patch.hours)
    if (typeof patch.payEvery === 'number' && patch.payEvery > 0) {
      const every = Math.max(MIN_PAYDAY, Math.min(7 * DAY, Math.round(patch.payEvery)))
      this.count()
      const by = d.countedTo + every
      d.payday = { every, next: Math.min(d.payday.next, by) }
      d.incomeAt = Math.min(d.incomeAt, by)
    }
    this.changed()
  }

  /** The office is on screen (or not any more). */
  watch(on: boolean): void {
    if (this.watching === on) return
    this.watching = on
    if (!on) {
      // Nobody sees them carry the rest.
      for (const id of [MANAGER, ...this.data.workers.map((w) => w.id)]) if (!this.live.get(id)?.working) this.clearDesk(id)
      return this.tick()
    }
    // The window has heard little while nobody was looking.
    if (this.liveTimer) clearTimeout(this.liveTimer)
    this.liveTimer = null
    this.liveChanged()
    this.tick()
    this.changed()
  }

  buy(p: Omit<Placed, 'id' | 'worker'>): Placed {
    const it = Object.hasOwn(ITEM, String(p?.item)) ? ITEM[p.item] : null
    if (!it || it.fixed) throw new Error('That isn’t for sale.')
    const at = { item: it.id, ...spotIn(it.id, p) }
    const d = this.data
    const why = cantPlace(at, d.items, d.tier, undefined, d.lot?.level) ?? noRoomFor(it.id, d.items, d.tier, d.lot)
    if (why) throw new Error(why)
    this.spend(it.price, it.name)
    // Without a desk of their own, the player keeps the first one they buy.
    const placed: Placed = { id: newId(), ...at, ...(it.id === 'desk' && !d.items.some((i) => i.worker === YOU) ? { worker: YOU } : {}) }
    d.items.push(placed)
    this.changed()
    return placed
  }

  move(id: string, x: number, y: number, turn: number, tint?: number): void {
    const d = this.data
    const p = d.items.find((i) => i.id === id)
    if (!p) throw new Error('That isn’t there any more.')
    if (!Object.hasOwn(ITEM, p.item)) throw new Error('That’s from a newer version. It stays where it is until Switchboard is up to date.')
    // The tint of a plaque is the style it's for.
    const at = spotIn(p.item, { x, y, turn, tint: p.item === 'plaque' ? p.tint : tint ?? p.tint })
    const why = cantPlace({ ...p, ...at }, d.items, d.tier, id, d.lot?.level)
    if (why) throw new Error(why)
    // Its cable doesn't come along.
    if (p.x !== at.x || p.y !== at.y || p.turn !== at.turn) this.unplug([id])
    Object.assign(p, at)
    d.items = withBasics(d.items, d.tier)
    this.changed()
  }

  /** Whatever it cost back then, it brings in a share of today's price. */
  sell(id: string): void {
    const d = this.data
    const p = d.items.find((i) => i.id === id)
    if (!p || ITEM[p.item].fixed) throw new Error('That can’t be sold.')
    if (p.id === NOTES) throw new Error('Everybody’s notes are in there. You can move it, but not sell it.')
    if (p.worker === YOU) throw new Error('That’s your own desk. You can move it, but not sell it.')
    if (p.worker) throw new Error(`That’s ${this.worker(p.worker)?.name ?? 'somebody'}’s desk.`)
    d.items = withBasics(d.items.filter((i) => i !== p), d.tier)
    this.unplug([id])
    this.extras.sold([p])
    this.refund(ITEM[p.item].price * SELL)
    this.changed()
  }

  /**
   * Apply a plan from shared/arrange.ts: all of it or nothing. The window only says where things go;
   * what they are and cost is worked out here. Desks keep their cables, since whoever moves them plugs
   * them in again. Returns what was bought.
   */
  arrange(raw: unknown): Placed[] {
    const d = this.data
    const plan = raw as Partial<Plan> | null
    if (!Array.isArray(plan?.items) || !Array.isArray(plan.add)) throw new Error('That isn’t a plan for an office.')
    if (plan.from !== stampOf(d.items, d.tier)) throw new Error('The office has changed since this plan was made. Make a new one.')
    const to = new Map(plan.items.map((p) => [p?.id, p]))
    if (to.size !== plan.items.length || to.size !== d.items.length) throw new Error('That plan doesn’t have everything in it that’s in the office.')
    const known = (p: Pick<Placed, 'item'>) => Object.hasOwn(ITEM, p.item)
    const moved = d.items.map((p): Placed => {
      const q = to.get(p.id)
      if (!q || q.item !== p.item || q.tint !== p.tint || q.worker !== p.worker) throw new Error('That plan doesn’t have everything in it that’s in the office.')
      // What a newer version put there stays where it is.
      return known(p) && !placeOf(p.item) ? { ...p, ...spotIn(p.item, q), tint: p.tint } : p
    })
    const added = plan.add.map((p): Placed => {
      const it = known(p ?? { item: '' }) ? ITEM[p.item] : null
      if (!it || !buyable(it.id)) throw new Error('That isn’t for sale.')
      return { id: newId(), item: it.id, ...spotIn(it.id, p) }
    })
    const all = [...moved, ...added]
    // Outside, nothing has moved; what's new there comes in the order it was thought up in.
    for (const [i, p] of added.entries()) {
      if (!placeOf(p.item)) continue
      const before = [...moved, ...added.slice(0, i)]
      const why = cantPlace(p, before, d.tier) ?? noRoomFor(p.item, before, d.tier)
      if (why) throw new Error(why)
    }
    const there = all.filter((p) => known(p) && !placeOf(p.item))
    for (const p of there) {
      const why = cantPlace(p, there, d.tier, p.id)
      if (why) throw new Error(why)
    }
    const papers = ([['wall', WALLS, d.ownWalls], ['floor', FLOORS, d.ownFloors]] as const).flatMap(([what, list, own]) => {
      const n = plan[what]
      if (n === undefined || n === d[what]) return []
      if (!Number.isInteger(n) || !list[n]) throw new Error('That isn’t for sale.')
      return [{ what, n, was: d[what], cost: own.includes(n) ? 0 : list[n].price, bought: !own.includes(n) }]
    })
    if (!added.length && !papers.length && stampOf(moved, d.tier) === plan.from) return []
    const cost = priceOf(added) + papers.reduce((n, p) => n + p.cost, 0)
    if (cost) this.spend(cost, 'The new décor')
    for (const { what, n, bought } of papers) {
      if (bought) (what === 'wall' ? d.ownWalls : d.ownFloors).push(n)
      d[what] = n
    }
    d.undo = { at: Date.now(), added: added.map((p) => p.id), cost, ...(papers.length ? { papers } : {}), before: d.items.map(({ id, x, y, turn }) => ({ id, x, y, turn })) }
    d.items = all
    this.news('shop', `${d.name} was rearranged`)
    this.changed()
    // The view takes a while to act it out, but it's done.
    this.flush()
    return added
  }

  /**
   * Put everything back to where it was before the last plan. Its décor goes back to the shop for the
   * full price; what was sold since then is gone, and what was bought since then stays where it is.
   * Returns what came back into the safe.
   */
  undoArrange(): number {
    const d = this.data
    const u = d.undo
    if (!u) throw new Error('There’s nothing to undo.')
    const was = new Map(u.before.map((p) => [p.id, p]))
    const back = d.items.filter((p) => u.added.includes(p.id))
    const items = d.items.filter((p) => !back.includes(p)).map((p): Placed => (placeOf(p.item) ? p : { ...p, ...was.get(p.id) }))
    const there = items.filter((p) => Object.hasOwn(ITEM, p.item))
    const newer = there.find((p) => !was.has(p.id) && cantPlace(p, there, d.tier, p.id))
    if (newer) throw new Error(`The ${ITEM[newer.item].name.toLowerCase()} from after that is in the way. Move it first.`)
    const refund = priceOf(back) + papersOf(u)
    d.items = items
    for (const { what, n, was: old, bought } of u.papers ?? []) {
      // Changed again since then: that stays.
      if (d[what] === n) d[what] = old
      if (bought && d[what] !== n) { const own = what === 'wall' ? d.ownWalls : d.ownFloors; if (own.includes(n)) own.splice(own.indexOf(n), 1) }
    }
    d.undo = null
    this.refund(refund)
    this.changed()
    this.flush()
    return refund
  }

  /** Put up wallpaper or lay a floor, buying it first if need be. */
  decorate(what: 'wall' | 'floor', n: number): void {
    const d = this.data
    const [list, own] = what === 'wall' ? [WALLS, d.ownWalls] : [FLOORS, d.ownFloors]
    if (!Number.isInteger(n) || !list[n] || (what !== 'wall' && what !== 'floor')) throw new Error('That isn’t for sale.')
    if (!own.includes(n)) {
      this.spend(list[n].price, list[n].name)
      own.push(n)
    }
    d[what] = n
    this.changed()
  }

  /** Move to the next bigger building. What stood at the back wall stays at the back wall. */
  expand(): void {
    const d = this.data
    const next = BUILDINGS[d.tier + 1]
    if (!next) throw new Error('This is the biggest building there is.')
    this.spend(next.price, next.name)
    this.count()
    const from = floorOf(d.tier)
    const to = floorOf(++d.tier)
    const moved = d.items.filter((p) => p.y === from.y && !placeOf(p.item) && !['wall', 'floor'].includes(ITEM[p.item].kind))
    for (const p of moved) p.y = to.y
    this.unplug(moved.map((p) => p.id))
    d.items = withBasics(d.items, d.tier)
    this.extras.makeRoom((p) => placeOf(p.item) === 'out', 'The new building')
    // The old layout was for the old walls.
    d.undo = null
    this.news('shop', `The studio moved up: ${next.name}`)
    this.changed()
  }

  /** Plug in the router, the switch, or a desk's cable. */
  wire(what: unknown): void {
    const { items, network: n } = this.data
    if (what === 'router' || what === 'switch') n[what] = true
    else if (!items.some((i) => i.id === what && i.item === 'desk')) throw new Error('There’s no cable for that.')
    else if (!n.wired.includes(what as string)) n.wired = [...n.wired, what as string]
    this.changed()
  }

  private unplug(ids: string[]): void {
    const n = this.data.network
    n.wired = n.wired.filter((w) => !ids.includes(w))
  }

  /* ---------- What the player buys for themselves ---------- */

  private own(who: unknown): Own {
    if (who !== 'you') throw new Error('They buy their own things.')
    return this.data.mine
  }

  /** One piece of a desk, the way `look` has it. New colours for something they have are free. */
  gear(who: 'you', piece: Piece, look: Partial<Workspace>): void {
    const o = this.own(who)
    const p = asPiece(piece)
    const all = asWorkspace(look, o.wish)
    const next: Workspace = { ...o.wish, editor: all.editor, motto: all.motto, [p]: all[p], ...(p === 'monitors' ? { bezel: all.bezel } : {}) }
    const cost = pieceCost(p, next)
    const same = o.bought.includes(p) && kindOf(p, next) === kindOf(p, o.wish)
    if (!same) this.spend(cost, p in GEAR ? GEAR[p as keyof typeof GEAR].find((g) => g.id === kindOf(p, next).split(' ')[0])?.name ?? 'That' : 'That')
    o.wish = next
    if (!o.bought.includes(p)) o.bought = [...o.bought, p]
    this.changed()
  }

  /** Another car, without the old one's extras, or a new colour for this one, which is free. */
  car(who: 'you', spec: unknown): void {
    const o = this.own(who)
    if (!Object.hasOwn(CAR, String((spec as any)?.model))) throw new Error('That car isn’t for sale.')
    const car = asCar(spec)
    const model = CAR[car.model!]
    if (model.id === o.car.model) o.car = { ...car, mods: o.car.mods }
    else {
      this.spend(model.price, `The ${model.name}`)
      o.car = car
      this.news('car', `You bought a ${model.name}`)
    }
    this.changed()
  }

  /** Extras for a car. Taking one off is free. */
  tune(who: 'you', raw: unknown): void {
    const o = this.own(who)
    const now = { ...NO_MODS, ...o.car.mods }
    const mods = asMods(raw)
    const parts = Object.keys(mods) as (keyof CarMods)[]
    const model = modelOf(o.car)
    // What it has already may stay, whatever fits today.
    if (parts.some((k) => mods[k] !== now[k] && !modFits(model, k, mods[k] as never))) throw new Error(`That doesn’t fit on the ${model.name}.`)
    const cost = parts.reduce((n, k) => n + modCost(now, k, mods[k] as never), 0)
    if (cost) this.spend(cost, 'That')
    o.car = { ...o.car, mods: { ...now, ...mods } }
    this.changed()
  }

  /* ---------- Christmas ---------- */

  /** Presents go by the calendar, also when the office always looks like Christmas or like another season. With no seasons, there are none. */
  private christmasNow(now = Date.now()): number | null {
    return store.data.settings.officeSeason === 'none' ? null : christmasOf(new Date(now))
  }

  seasonChanged(): void {
    this.safely(() => {
      if (this.data.founded) this.christmas(Date.now())
      this.changed()
    })
  }

  /** The team's presents for the player, once each Christmas; and after it, whatever is left under the tree finds its owner. */
  private christmas(now: number): void {
    const { gifts, founded, workers } = this.data
    const year = this.christmasNow(now)
    // By the calendar it may still be Christmas when the player has switched it off: then they can switch it on again.
    const late = gifts.list.filter((g) => !g.given && g.year !== christmasOf(new Date(now)))
    for (const g of late) this.receive(g, now)
    if (late.length) this.news('shop', late.length > 1 ? 'The presents left under the tree were handed out' : 'The present left under the tree was handed over')
    // Every year is written down, so that no change of the PC's clock brings the same ones twice.
    const team = year !== null && !gifts.years.includes(year)
    if (team) {
      gifts.years.push(year)
      const d = dice((founded % 1e9) + year)
      const from = [...workers.map((w) => ({ id: w.id, name: w.name })), { id: MANAGER, name: 'Claude' }].map((p) => ({ p, k: d.next() })).sort((a, b) => a.k - b.k)
      const had = gifts.list.filter((g) => g.to === YOU).map((g) => g.present)
      // Something new, as long as there is.
      const what = PRESENTS.map((p) => ({ p, k: d.next() + (had.includes(p.id) ? 1 : 0) })).sort((a, b) => a.k - b.k)
      for (let i = 0; i < FROM_TEAM; i++) {
        const { p } = from[i % from.length]
        this.wrap({ present: what[i].p.id, to: YOU, from: p.id, by: p.name, year }, now)
      }
      this.news('shop', 'There are presents for you under the tree')
    }
    if (late.length || team) this.keepGifts()
  }

  private wrap(g: Pick<Gift, 'present' | 'to' | 'from' | 'by' | 'year'>, now: number): Gift {
    const gift: Gift = { id: newId(), ...g, at: now, given: null }
    this.data.gifts.list.push(gift)
    return gift
  }

  /** Save at once: nobody should pay for or get anything twice. */
  private keepGifts(): void {
    const { gifts } = this.data
    const old = gifts.list.filter((g) => g.given)
    const gone = new Set(old.slice(0, Math.max(0, old.length - KEEP_GIFTS)))
    if (gone.size) gifts.list = gifts.list.filter((g) => !gone.has(g))
    this.changed()
    this.flush()
  }

  /** It's theirs now: they're glad about it, more so when it suits them, and a toy goes on their desk if there's room. */
  private receive(g: Gift, now: number): void {
    g.given = now
    const w = this.worker(g.to)
    const p = Object.hasOwn(PRESENT, g.present) ? PRESENT[g.present] : null
    const traits = w?.traits ?? (g.to === MANAGER ? CLAUDE_LIKES : [])
    // Nobody knows what the player likes, but a team that always gets it wrong would be sad. It's kept with the present.
    if (g.to === YOU ? Math.random() < 2 / 3 : p?.loves.some((t) => traits.includes(t))) g.loved = true
    if (w) {
      const n = g.loved ? 14 : 7
      const left = w.morale ? w.morale.n * (1 - (now - w.morale.at) / (2 * DAY)) : 0
      if (left < n) w.morale = { at: now, n, why: 'a present' }
      w.fun = bound(w.fun + n * 2)
    }
    const o: Own | undefined = w ?? (g.to === MANAGER ? this.data.manager : g.to === YOU ? this.data.mine : undefined)
    if (!o || !p?.toy) return
    // Workers who haven't bought their toys yet still get to choose them. The player's desk may start with this one.
    const has = o.bought.includes('toys')
    if (!has && w) return
    const toys = has ? o.wish.toys : []
    if (toys.length >= 4 || toys.includes(p.toy)) return
    o.wish = { ...o.wish, toys: [...toys, p.toy] }
    if (!has) o.bought = [...o.bought, 'toys']
  }

  /** A present for somebody, wrapped and under the tree. The same one twice for one person is a double click. */
  buyGift(present: unknown, to: unknown): Gift {
    const { gifts } = this.data
    const now = Date.now()
    const year = this.christmasNow(now)
    if (year === null) throw new Error('Presents are only for sale at Christmas.')
    const p = Object.hasOwn(PRESENT, String(present)) ? PRESENT[String(present)] : null
    if (!p) throw new Error('That isn’t for sale.')
    const name = to === MANAGER ? 'Claude' : this.worker(String(to))?.name
    if (!this.data.founded || !name) throw new Error('They don’t work here any more.')
    const theirs = gifts.list.filter((g) => g.to === to && g.year === year)
    if (theirs.some((g) => g.present === p.id)) throw new Error(`You have ${p.name} for ${name} already.`)
    if (theirs.length >= MAX_EACH) throw new Error(`${MAX_EACH} presents are enough for ${name} this Christmas.`)
    this.spend(p.price, 'That present')
    const g = this.wrap({ present: p.id, to: String(to), from: YOU, by: 'You', year }, now)
    this.keepGifts()
    return g
  }

  /** Hand a present to whoever it's for, or open one of the player's own. */
  giveGift(id: unknown): Gift {
    const g = this.data.gifts.list.find((x) => x.id === id)
    if (!g) throw new Error('That present isn’t there any more.')
    if (g.given) throw new Error(g.to === YOU ? 'You’ve opened that one already.' : 'They have that one already.')
    this.receive(g, Date.now())
    const what = PRESENT[g.present]?.name ?? 'a present'
    if (g.to === YOU) this.news('shop', `${g.by} gave you ${what}`)
    else this.news('shop', `You gave ${this.worker(g.to)?.name ?? 'Claude'} ${what}`, g.to)
    this.keepGifts()
    return g
  }

  /* ---------- People ---------- */

  private worker(id: string | null): Worker | undefined {
    return this.data.workers.find((w) => w.id === id)
  }

  /** `why`: the rules bring them in, and the player can undo it. */
  hire(raw: unknown, o: { model?: string; effort?: string; pay?: number }, why = ''): string {
    const d = this.data
    if (!d.founded) throw new Error('Open the studio first.')
    const b = BUILDINGS[d.tier]
    const c = asCandidate(raw)
    const terms = asTerms(o)
    const { name } = c
    const rate = o?.pay === undefined ? askOf(c) : asRate(o.pay)
    if (applicantAnswer(c, rate).answer !== 'yes') throw new Error(`${name} doesn’t start for ${amount(rate)} a day.`)
    if (d.workers.length >= b.staff) throw new Error(`The ${b.name.toLowerCase()} has room for ${b.staff} people. Get a bigger building first.`)
    if (c.legend && d.legends.includes(c.legend)) throw new Error(`There’s only one ${name}, and they’ve worked here already.`)
    const free = d.items.find((i) => i.item === 'desk' && !i.worker)
    const at = free ? null : findSpot('desk', d.items, d.tier)
    if (!free && !at) throw new Error('There’s no room for another desk. Move something first.')
    const cost = hireCost(d)
    if (cost.fee + cost.desk) this.spend(cost.fee + cost.desk, free ? 'Hiring somebody' : 'Hiring somebody and their desk', !d.workers.length)
    const now = Date.now()
    const id = newId()
    const w: Worker = {
      id, name, newCars: true, role: c.role, look: c.look, car: c.car, traits: c.traits, ...terms, hiredAt: now, wish: { ...rollWorkspace(c.seed, c.role, c.traits), ...(c.motto ? { motto: c.motto } : {}) }, ownDesign: false, bought: ['mug'], savings: 0,
      rate, owed: 0, ahead: 0, paid: 0, raise: null, askedAt: now, askedWon: 0, morale: null, awards: [], won: 0, range: [], tokens: 0, jobs: 0, failed: 0, tools: 0, errors: 0, files: 0, added: 0, removed: 0, thoughts: 0, workMs: 0, papers: 0, filed: 0, lastWorkAt: now,
      hunger: 20 + (c.seed % 30), thirst: 20 + (c.seed % 40), energy: 95, fun: 70, feedback: [], agents: [this.newAgent(name, c.role)], ...(c.legend ? { legend: c.legend } : {})
    }
    if (c.legend) d.legends = [...d.legends, c.legend]
    this.count()
    d.workers.push(w)
    d.hired++
    if (free) free.worker = id
    else d.items.push({ id: newId(), item: 'desk', ...at!, turn: 0, tint: c.seed % 5, worker: id })
    if (why) {
      w.ruled = { at: now, ...cost, item: d.items.find((i) => i.worker === id)?.id ?? null, why }
      this.staff.write('hire', w, `${why}. ${amount(rate)} a day${cost.fee + cost.desk ? `, and ${amount(cost.fee + cost.desk)} once` : ''}`, true, now)
    }
    this.staff.hired(c.role)
    this.news('hire', `${name} joined as ${roleName(c.role)}${why && `. ${why}`}`, id)
    this.changed()
    // What happens by itself uses no tokens: the dice chose their desk.
    if (d.ownDesks && !why) void this.design(w, false)
    return id
  }

  /** The janitor: one for each studio, paid by the day from now on like rent, and never on the team. */
  helper(what: unknown, raw?: unknown): void {
    const d = this.data
    if (!d.founded) throw new Error('Open the studio first.')
    const h = helperOf(d)
    const last = d.helpers?.[0]
    // They cost by the day, so what was before counts at the old rate.
    this.count()
    if (what === 'hire') {
      if (h) throw new Error(`${h.name} looks after the rooms already.`)
      const c = asHelper(raw)
      d.helpers = [{ id: `helper-${newId()}`, ...c, hiredAt: Date.now() }]
      this.news('hire', `${c.name} looks after the rooms now`)
    } else if (what === 'back') {
      if (h || !last) throw new Error('There’s nobody to ask back.')
      delete last.left
      this.news('hire', `${last.name} is back to look after the rooms`)
    } else if (!h) throw new Error('They don’t work here any more.')
    else if (what === 'go') {
      h.left = Date.now()
      this.news('leave', `${h.name} doesn’t look after the rooms any more`)
    } else if (what === 'change') {
      const v = (raw ?? {}) as { name?: unknown; shift?: unknown }
      if (v.name !== undefined) {
        const name = words(v.name, 16)
        if (!name) throw new Error('Give them a name.')
        h.name = name
      }
      if (v.shift !== undefined) h.shift = asShift(v.shift)
    } else throw new Error('That can’t be done.')
    this.changed()
  }

  /** A name for Claude Code to know them by. */
  private newAgent(name: string, role: string): string {
    const base = `${name.normalize('NFD').replace(/[^a-zA-Z0-9]+/g, '').toLowerCase() || 'worker'}-${role}`
    let n = base
    for (let i = 2; [...this.data.workers, ...this.data.staff.former.map((f) => f.worker)].some((w) => w.agents.includes(n)); i++) n = `${base}-${i}`
    return n
  }

  changeWorker(id: string, patch: Partial<Pick<Worker, 'name' | 'role' | 'model' | 'effort' | 'look'>>): void {
    const w = this.worker(id)
    if (!w) throw new Error('They don’t work here any more.')
    const name = patch.name === undefined ? w.name : words(patch.name, 16)
    const role = patch.role ?? w.role
    if (!name || !Object.hasOwn(ROLE, role)) throw new Error('Give them a name and a main skill.')
    if (name !== w.name || role !== w.role) w.agents.push(this.newAgent(name, role))
    Object.assign(w, { name, role, ...asTerms({ model: patch.model ?? w.model, effort: patch.effort ?? w.effort }), ...(patch.look ? { look: asLook(patch.look) } : {}) })
    this.changed()
  }

  letGo(id: string): void {
    const w = this.worker(id)
    if (!w) return
    if (this.busyFor(id)) throw new Error(`${w.name} is in the middle of a job.`)
    this.leaves(w, 'You let them go', false)
  }

  /** How long somebody has been at work, 0 if they aren't: on a job, about to begin one, or waiting for an answer. */
  private busyFor(id: string, now = Date.now()): number {
    const l = this.live.get(id)
    if (l?.working || l?.asking) return Math.max(1, now - l.since)
    const begins = [...this.given].some(([k, g]) => g.id === id && !this.shifts.has(k) && Math.abs(now - g.at) < STARTS_MS)
    return begins || [...this.shifts.values()].some((s) => s.who === id && s.job?.status === 'running') ? 1 : 0
  }

  /** Nobody works in any session of the studio, in the background either. */
  private quiet(): boolean {
    return !this.busy.size && ![...this.live.values()].some((l) => l.working) && !this.data.workers.some((w) => this.busyFor(w.id))
  }

  /** Somebody goes, and can be asked back for a while. */
  private leaves(w: Worker, why: string, own: boolean): void {
    const d = this.data
    const { id } = w
    const had: Omit<Former, 'worker'> = {
      at: Date.now(), why, ...this.extras.of(id),
      bonds: Object.fromEntries(Object.entries(d.bonds).filter(([k]) => k.split('|').includes(id))), gifts: d.gifts.list.filter((g) => g.to === id)
    }
    this.goes(w)
    const { notice: _n, ruled: _r, ...record } = w
    d.staff.former.push({ worker: { ...record, raise: null }, ...had })
    this.staff.write('leave', w, why, own)
    this.news('leave', own ? `${w.name} left the studio. ${why}` : `${w.name} left the studio`)
    this.changed()
    this.liveChanged()
  }

  private goes(w: Worker): void {
    const { id } = w
    // They won't be here for the next payday.
    this.count()
    w.owed += w.ahead
    w.ahead = 0
    this.pay(id)
    const d = this.data
    d.workers = d.workers.filter((x) => x !== w)
    // Their presents go with them, wrapped or not.
    d.gifts.list = d.gifts.list.filter((g) => g.to !== id)
    for (const i of d.items) if (i.worker === id) delete i.worker
    this.live.delete(id)
    this.net.forget(id)
    this.extras.left(id)
    for (const k of Object.keys(d.bonds)) if (k.split('|').includes(id)) delete d.bonds[k]
  }

  /** Ask somebody back who left lately: at the old wage, with everything as it was. Only a new desk costs something. */
  private askBack(id: unknown): void {
    const d = this.data
    const f = d.staff.former.find((x) => x.worker.id === id)
    if (!f) throw new Error('They can’t be asked back any more.')
    const { name, role } = f.worker
    const b = BUILDINGS[d.tier]
    if (d.workers.length >= b.staff) throw new Error(`The ${b.name.toLowerCase()} has room for ${b.staff} people. Get a bigger building first.`)
    const free = d.items.find((i) => i.item === 'desk' && !i.worker)
    const at = free ? null : findSpot('desk', d.items, d.tier)
    if (!free && !at) throw new Error('There’s no room for another desk. Move something first.')
    if (!free) this.spend(ITEM.desk.price, `A desk for ${name}`, !d.workers.length)
    this.count()
    const now = Date.now()
    const w: Worker = { ...f.worker, lastWorkAt: now, askedAt: now }
    d.staff.former = d.staff.former.filter((x) => x !== f)
    d.workers.push(w)
    if (free) free.worker = w.id
    else d.items.push({ id: newId(), item: 'desk', ...at!, turn: 0, tint: 0, worker: w.id })
    for (const [k, bond] of Object.entries(f.bonds)) {
      const other = k.split('|').find((x) => x !== w.id)
      if (this.worker(other ?? null)) d.bonds[k] = bond
      else for (const o of d.staff.former) if (o.worker.id === other) o.bonds[k] = bond
    }
    d.gifts.list = [...f.gifts, ...d.gifts.list].sort((x, y) => x.at - y.at)
    this.extras.returned(w.id, f)
    this.staff.hired(role)
    this.staff.write('back', w, 'You asked them back', false, now)
    this.news('hire', `${name} is back as ${roleName(role)}`, w.id)
    this.liveChanged()
  }

  /** Somebody the rules hired goes again, and everything that was paid for it comes back, once. */
  private undoHire(w: Worker): void {
    const d = this.data
    if (!w.ruled || !canUndo(w, Date.now())) throw new Error(`That can be undone for ${RULE.undoDays} days. You can still let ${w.name} go.`)
    if (this.busyFor(w.id)) throw new Error(`${w.name} is in the middle of a job.`)
    const { fee, desk, item } = w.ruled
    const bought = desk ? d.items.find((i) => i.id === item && i.worker === w.id) : undefined
    this.goes(w)
    this.staff.forget({ worker: w, at: 0, why: '', bonds: {}, gifts: [], bays: [], pets: {} })
    if (bought) {
      d.items = withBasics(d.items.filter((i) => i !== bought), d.tier)
      this.unplug([bought.id])
      this.extras.sold([bought])
    }
    const back = fee + (bought ? desk : 0)
    this.refund(back)
    d.staff.no[noKey('hire', w.role)] = Date.now()
    this.staff.write('undo', w, `You undid it${back ? `, and ${amount(back)} came back` : ''}`, false)
    this.news('leave', `${w.name} isn’t with the studio any more: you undid the hire`)
    this.liveChanged()
  }

  /** What the player decides about pay and staff. */
  staffing(what: unknown, a?: unknown, b?: unknown): void {
    if (!this.data.founded) throw new Error('Open the studio first.')
    const w = this.worker(typeof a === 'string' ? a : null)
    if (what === 'rules') this.staff.set(a)
    else if (what === 'no') this.staff.no(a)
    else if (what === 'back') this.askBack(a)
    else if (what === 'forget') {
      const f = this.data.staff.former.find((x) => x.worker.id === a)
      if (f) this.staff.forget(f)
    } else if (!w) throw new Error('They don’t work here any more.')
    else if (what === 'stays') this.staff.pin(w, b === true)
    else if (what === 'keep') this.staff.pin(w, true, true)
    else if (what === 'undo') this.undoHire(w)
    else throw new Error('That can’t be done.')
    this.changed()
  }

  /** Hunger and the rest, over the last `ms`. While nobody is paid, nothing gets so bad that it costs mood. */
  private live24(w: Worker, ms: number, open: boolean, paid: boolean): void {
    const l = this.live.get(w.id)
    // Somebody whose job waits for the user has a rest.
    const working = !!l?.working && paid
    const toward = (v: number, to: number, by: number) => (v < to ? Math.min(to, v + by) : Math.max(to, v - by))
    // A longer gap was Switchboard being closed, not a long day.
    let h = Math.min(ms, CLOSED_MS) / HOUR
    if (!working && !open) {
      // At home they eat, sleep and play.
      h = ms / HOUR
      w.hunger = toward(w.hunger, 10, 90 * h)
      w.thirst = toward(w.thirst, 10, 120 * h)
      w.energy = toward(w.energy, 100, 45 * h)
      w.fun = toward(w.fun, 85, 60 * h)
      return
    }
    const most = (v: number, to: number, end: number) => (paid ? bound(to) : Math.max(v, Math.min(end, to)))
    w.hunger = most(w.hunger, w.hunger + 32 * h, MINDS.hunger)
    w.thirst = most(w.thirst, w.thirst + 60 * h, MINDS.thirst)
    w.energy = bound(w.energy + (working ? -(16 + 24 * (l?.context ?? 0)) : 14) * h)
    const fun = w.fun - (working ? 14 : 34) * h
    w.fun = paid ? bound(fun) : Math.min(w.fun, Math.max(MINDS.fun, fun))
    if (this.watching) return
    if (w.hunger > 85) w.hunger = 20
    if (w.thirst > 85) w.thirst = 15
    if (w.fun < 15 && !working) w.fun = 70
  }

  /** Something the view acted out: a coffee, lunch, a game. */
  did(id: string, gives: Partial<Record<'drink' | 'food' | 'fun' | 'rest' | 'chat' | 'calm', number>>): void {
    const w = this.worker(id)
    if (!w) return
    const g = (k: keyof typeof gives) => bound(Number(gives?.[k]) || 0)
    w.thirst = bound(w.thirst - g('drink'))
    w.hunger = bound(w.hunger - g('food'))
    w.energy = bound(w.energy + g('rest') * 0.4 + g('calm') * 0.15)
    w.fun = bound(w.fun + g('fun') + g('chat') * 0.6 + g('calm') * 0.4)
    this.changed(400)
  }

  /** Two people had a chat in the view, and know each other a little better or worse. */
  talked(a: string, b: string, o: { points: number; fact?: { id: string; teller: string }; used?: string }): void {
    if (a === b || !this.worker(a) || !this.worker(b)) return
    const now = Date.now()
    const bond = (this.data.bonds[bondKey(a, b)] ??= { points: 0, talks: 0, lastAt: 0, facts: [] })
    const more = Number.isFinite(o?.points) ? Math.max(-20, Math.min(20, o.points)) : 0
    Object.assign(bond, { points: Math.max(-100, Math.min(1000, bond.points + more)), talks: bond.talks + 1, lastAt: now })
    const f = o?.fact
    if (f && typeof f.id === 'string' && /^[\w-]{1,40}$/.test(f.id) && (f.teller === a || f.teller === b) && !bond.facts.some((x) => x.id === f.id && x.teller === f.teller)) bond.facts = [...bond.facts, { id: f.id, teller: f.teller, at: now, used: null }].slice(-30)
    const used = bond.facts.find((x) => x.id === o?.used)
    if (used) used.used = now
    this.changed(400)
  }

  /** People buy the next thing they'd like from what they saved, one on a payday, and keep something back. */
  private shopping(w: Worker): void {
    const spare = w.savings - reserveOf(w)
    const want = nextWant(w)
    if (want) {
      if (spare >= want.price) this.buys(w, want, w.id, w.name)
      return
    }
    // Claude may think up the new one, on the user's plan, so not whenever there's money.
    if (spare < REDECORATE || Date.now() - (w.redoneAt ?? w.hiredAt) < 30 * DAY) return
    w.redoneAt = Date.now()
    w.savings -= REDECORATE
    if (this.data.ownDesks) void this.design(w, true)
    else w.wish = rollWorkspace(Date.now() % 1e9, w.role, w.traits)
    this.news('desk', `${w.name} is redoing their desk`, w.id)
  }

  private buys(o: Own & { savings: number }, want: Want, id: string, name: string): void {
    o.savings -= want.price
    if (want.kind === 'piece') {
      if (want.look) o.wish = { ...o.wish, ...want.look }
      if (!o.bought.includes(want.piece)) o.bought = [...o.bought, want.piece]
    } else if (want.kind === 'mod') o.car = { ...o.car, mods: { ...(o.car.mods ?? NO_MODS), ...want.mods } }
    else o.car = { ...o.car, model: want.model, color: want.color ?? o.car.color, kind: CAR[want.model].kind, extra: 'none', mods: NO_MODS }
    this.news(want.kind === 'piece' ? 'desk' : 'car', `${name} bought ${want.name}`, id)
  }

  /** Claude takes a few days between two things, whatever is saved. What makes room stays Claude's. */
  private claudeShops(): void {
    const m = this.data.manager
    const now = Date.now()
    // The clock may have been ahead.
    m.boughtAt = Math.min(m.boughtAt, now)
    m.carAt = Math.min(m.carAt, now)
    if (now - m.boughtAt < CLAUDES_PAUSE) return
    const { next, car, settled } = claudesWants(m)
    const spare = claudesSpare(m)
    const want = car && settled && now - m.carAt >= CLAUDES_CAR_PAUSE && spare >= car.price ? car : next
    if (!want || spare < want.price) return
    if (want.kind === 'car') {
      m.garage = [...m.garage, m.car]
      m.kept = m.kept.filter((k) => k !== 'car')
      m.carAt = now
    }
    const old = want.kind === 'piece' ? claudesNow(m, want.piece) : undefined
    if (old) m.shelf = [...m.shelf, old.id]
    m.boughtAt = now
    this.buys(m, want, MANAGER, 'Claude')
  }

  /** The player sets Claude's day rate, or null: it grows with the work again. */
  claudesPay(rate: unknown): void {
    if (rate !== null && !Number.isFinite(rate)) throw new Error('That isn’t a day rate.')
    this.count()
    const m = this.data.manager
    m.pay = rate === null ? null : managerRate({ jobs: 0, pay: rate as number })
    m.rate = managerRate(m)
    this.changed()
  }

  /** Have Claude think up a worker's desk, in their voice. The dice's version stays if that fails. */
  private async design(w: Worker, again: boolean): Promise<void> {
    const claude = this.world.claudePath()
    const acc = this.world.accounts.pick()
    if (!claude || !acc || this.designing.has(w.id)) return
    this.designing.add(w.id)
    try {
      const { desk, usage } = await designDesk(claude, acc, w, again ? w.wish : null)
      const n = usage ? usage.input + usage.output + usage.cacheRead + usage.cacheWrite : 0
      if (usage) store.addStats(acc.id, { inputTokens: usage.input, outputTokens: usage.output, cacheReadTokens: usage.cacheRead, cacheWriteTokens: usage.cacheWrite })
      w.wish = desk
      w.ownDesign = true
      w.tokens += n
      this.news('desk', `${w.name} designed their own desk`, w.id)
      this.changed()
    } catch (e) {
      log({ kind: 'info', accountId: acc.id, summary: `${w.name} couldn’t design their desk (${(e as Error).message}); a random one will do` })
    } finally {
      this.designing.delete(w.id)
    }
  }

  /* ---------- Pay talks and awards ---------- */

  /** Whoever earns clearly too little, or won the most awards, asks for more. */
  private raises(now: number): void {
    for (const w of this.data.workers) {
      // Once the player has made an offer, it's theirs to settle.
      if (w.raise?.rounds || (!w.raise && (w.again ?? 0) > now)) continue
      const open = w.raise
      const ask = open ?? wantsRaise(w, this.data.workers, now)
      if (!ask) continue
      const rule = this.staff.raise(w, ask, now)
      if (rule?.answer === 'yes') {
        w.raise = { at: now, rounds: 0, wants: ask.wants, why: ask.why }
        Object.assign(w, { askedAt: now, askedWon: w.won })
        this.answerRaise(w.id, 'accept', undefined, rule.why)
        continue
      }
      if (rule) {
        w.raise = null
        this.news('raise', `${w.name} would like ${amount(ask.wants)} a day, but not yet. ${rule.why}`, w.id)
        this.changed()
        continue
      }
      if (open) continue
      w.raise = { ...ask, at: now, rounds: 0 }
      w.askedAt = now
      w.askedWon = w.won
      this.news('raise', `${w.name} asks for a raise: ${amount(ask.wants)} a day`, w.id)
      this.write(w.id, 'raise', { n: amount(ask.wants) })
      this.changed()
    }
  }

  /** The player's answer to somebody who asked for a raise, and what they say to that. */
  answerRaise(id: string, answer: 'accept' | 'refuse' | 'counter', offer?: number, rule = ''): Answer & { rate: number } {
    const w = this.worker(id)
    const r = w?.raise
    if (!w || !r) throw new Error('They aren’t asking for a raise any more.')
    const now = Date.now()
    const done = (n: number, why: string) => { w.raise = null; w.morale = { at: now, n, why } }
    let said: Answer
    if (answer === 'accept') said = { answer: 'yes', wants: r.wants }
    else if (answer === 'refuse') said = { answer: 'no', wants: r.wants }
    else {
      const pay = asRate(offer)
      if (pay < w.rate) throw new Error(`${w.name} earns ${amount(w.rate)} already.`)
      said = answerTo({ offer: pay, wants: r.wants, fair: r.why === 'awards' ? r.wants : fairRate(w), mood: moodOf(w, this.data, now).mood, now: w.rate })
    }
    if (said.answer === 'yes') {
      this.count()
      w.rate = said.wants
      w.raisedAt = now
      done(answer === 'accept' ? 10 : 5, 'a raise')
      if (rule) this.staff.write('raise', w, rule, true, now)
      this.news('raise', `${w.name} now earns ${amount(w.rate)} a day${rule && `. ${rule}`}`, id)
    } else if (said.answer === 'less') w.raise = { ...r, wants: Math.min(r.wants, said.wants), rounds: r.rounds + 1 }
    else done(r.why === 'fair' ? -14 : -8, 'no raise')
    this.changed()
    return { ...said, rate: w.rate }
  }

  private tally(w: Worker, add: { changes?: number; applause?: number; tokens?: number }): void {
    this.award(Date.now())
    const h = (this.data.hour.by[w.id] ??= { changes: 0, applause: 0, tokens: 0 })
    h.changes += add.changes ?? 0
    h.applause += add.applause ?? 0
    h.tokens += add.tokens ?? 0
  }

  /** When an hour is over, the best of it wins, if it was a working hour and somebody did something. */
  private award(now: number): void {
    const d = this.data
    const { at, by } = d.hour
    if (hourOf(now) === at) return
    d.hour = { at: hourOf(now), by: {} }
    if (!isWorkTime(d, at + HOUR / 2)) return
    const best = d.workers.map((w) => ({ w, h: by[w.id] })).filter((x) => x.h && hourScore(x.h) > 0).sort((a, b) => hourScore(b.h) - hourScore(a.h) || a.h.tokens - b.h.tokens)[0]
    if (!best) return
    best.w.awards = [...best.w.awards, { at, ...best.h }].slice(-MAX_AWARDS)
    best.w.won++
    this.news('award', `${best.w.name} is employee of the hour`, best.w.id)
    this.changed()
  }

  /* ---------- Between colleagues ---------- */

  /** Somebody writes to the manager about something that really happened; not the same thing again and again. */
  private write(from: string, kind: ChatKind, values: Record<string, string>): void {
    const now = Date.now()
    const key = `${from} ${kind}`
    if (QUIET[kind] && now - (this.said.get(key) ?? 0) < QUIET[kind]) return
    this.said.set(key, now)
    this.data.chat = [...this.data.chat, { id: newId(), at: now, from, kind, values }].slice(-KEEP_CHAT)
    this.changed()
  }

  /** Commands that have been running for a while. */
  private longWaits(now: number): void {
    for (const s of this.shifts.values()) {
      if (s.job?.status !== 'running') continue
      for (const c of s.calls.values()) {
        if (c.told || !COMMAND_TOOLS.has(c.name) || now - c.at < WAITS_LONG || this.live.get(s.who)?.asking) continue
        c.told = true
        this.write(s.who, 'waiting', { job: s.job.title, n: String(Math.floor((now - c.at) / 60_000)) })
      }
    }
  }

  /** Notes for colleagues in what somebody just wrote. */
  private notes(s: Shift, text: string): void {
    const d = this.data
    for (const { to, text: said } of notesIn(text, s.who, d.workers)) {
      if (s.noted >= NOTES_A_JOB) return
      if (d.notes.some((n) => n.from === s.who && n.to === to.id && n.text === said)) continue
      s.noted++
      d.notes = [...d.notes, { id: newId(), from: s.who, to: to.id, text: said, at: Date.now(), jobId: s.job!.id, read: null }].slice(-KEEP_NOTES)
      this.changed()
    }
  }

  /**
   * Notes that wait for somebody, as they get them now. Only from the same session or folder: in a
   * shared office, a note about one project has no business in another.
   */
  private readNotes(w: Worker, sessionId: string): string {
    const d = this.data
    const cwd = this.world.cwdOf(sessionId)
    const list = d.notes.flatMap((note) => {
      if (note.to !== w.id || note.read !== null) return []
      const job = d.jobs.find((j) => j.id === note.jobId)
      if (!job || (job.sessionId !== sessionId && (!cwd || this.world.cwdOf(job.sessionId) !== cwd))) return []
      return [{ note, from: this.worker(note.from)?.name ?? job.who, job: job.title }]
    }).slice(0, 5)
    if (!list.length) return ''
    for (const { note } of list) note.read = Date.now()
    log({ kind: 'info', sessionId, summary: `Office: gave ${w.name} ${list.length === 1 ? 'a note' : `${list.length} notes`} from ${[...new Set(list.map((x) => x.from))].join(' and ')}` })
    this.changed()
    return passedOn(list)
  }

  /* ---------- What they made ---------- */

  /** The folders its people worked in, the latest first. */
  private folders(): string[] {
    return outermost(this.worked.reverse().map((s) => this.world.cwdOf(s)))
  }

  repo(): Promise<Repo> {
    return repoOf(this.data.edits, this.data.marks, this.folders(), (id) => this.data.jobs.some((j) => j.id === id && j.status === 'running'))
  }

  repoFile(path: string): Promise<RepoText> {
    return textOf(path, this.data.edits, this.data.marks, this.folders())
  }

  portfolio(who: string): Promise<Portfolio> {
    const p = who === MANAGER ? this.data.manager : this.worker(who)
    if (!p) throw new Error('They don’t work here any more.')
    return portfolioOf(who, p, this.data.jobs, this.data.edits, this.folders())
  }

  /* ---------- Feedback ---------- */

  /**
   * Applaud or criticise somebody. If they're in the middle of a job it reaches them at their next
   * step. Either way it goes in their file, which they get with every job from now on.
   */
  feedback(id: string, kind: Feedback['kind'], text: string, jobId: string | null, redo = false): Feedback['reached'] {
    if (kind !== 'applause' && kind !== 'criticism') throw new Error('Applaud or criticise.')
    const d = this.data
    const w = this.worker(id)
    const file = w ?? (id === MANAGER ? d.manager : null)
    if (!file) throw new Error('They don’t work here any more.')
    text = words(text, 1000)
    if (kind === 'criticism' && !text) throw new Error('Say what should be better, so they know how to improve.')
    const l = this.live.get(id)
    const job = d.jobs.find((j) => j.id === (jobId ?? l?.jobId)) ?? (w ? d.jobs.findLast((j) => j.worker === id) : undefined)
    // The manager's jobs are the sessions themselves.
    const now = !!l?.working && (w ? !jobId || jobId === l.jobId : d.sessions.includes(l.sessionId ?? ''))
    const f: Feedback = { id: newId(), at: Date.now(), kind, text, job: job?.title ?? '', jobId: w ? job?.id ?? null : l?.sessionId ?? null, doing: now ? l!.label : '', reached: now ? 'waiting' : redo ? 'redo' : 'next' }
    file.feedback.push(f)
    file.feedback.splice(0, file.feedback.length - 40)
    if (now) this.waiting.set(id, [...(this.waiting.get(id) ?? []), f])
    if (job) job.verdict = kind
    if (w) {
      if (kind === 'applause') this.tally(w, { applause: 1 })
      w.fun = bound(w.fun + (kind === 'applause' ? 15 : -5))
      this.news(kind === 'applause' ? 'praise' : 'criticism', kind === 'applause' ? `You applauded ${w.name}` : `You criticised ${w.name}: “${clip(text, 80)}”`, id)
    }
    this.changed()
    return f.reached
  }

  forget(id: string, feedbackId: string): void {
    const file = this.worker(id) ?? (id === MANAGER ? this.data.manager : null)
    if (!file) return
    file.feedback = file.feedback.filter((f) => f.id !== feedbackId)
    this.waiting.set(id, (this.waiting.get(id) ?? []).filter((f) => f.id !== feedbackId))
    this.changed()
  }

  /** Hand over what's waiting for somebody; for the manager, in one session. */
  private handOver(id: string, sessionId?: string): Feedback[] {
    const all = this.waiting.get(id) ?? []
    const list = all.filter((f) => !sessionId || f.jobId === sessionId)
    if (!list.length) return list
    this.waiting.set(id, all.filter((f) => !list.includes(f)))
    for (const f of list) f.reached = 'now'
    this.changed()
    return list
  }

  /* ---------- For the session runner ---------- */

  /** Give a session to the team, or take it away from them. */
  assign(sessionId: string, on: boolean): void {
    const d = this.data
    if (!d.founded || d.sessions.includes(sessionId) === on) return
    if (on) this.see(sessionId)
    if (on) {
      d.sessions = [...d.sessions, sessionId].slice(-300)
      d.left = d.left.filter((s) => s !== sessionId)
    } else {
      d.sessions = d.sessions.filter((s) => s !== sessionId)
      this.goodbye(sessionId)
    }
    this.changed()
  }

  /** Claude thinks a team works on this session, but it doesn't any more: say so with the next message. */
  goodbye(sessionId: string): void {
    this.data.left = [...this.data.left.filter((s) => s !== sessionId), sessionId].slice(-100)
  }

  /** Who works on a session's next message; null for just Claude. */
  team(sessionId: string): Team | null {
    const d = this.data
    return d.founded && d.sessions.includes(sessionId) ? teamOf(d.workers, toolsOf, SERVER, this.boardIn(sessionId)) : strangersIn(sessionId).length ? GUARDED : d.left.includes(sessionId) ? LEFT : null
  }

  /** What's said about the project's board in this session; null where Claude keeps none. */
  private boardIn(sessionId: string): ReturnType<BoardTools['words']> {
    return ownWorkOf(sessionId) ? null : this.world.board.words(this.world.projectOf(sessionId)?.id)
  }

  /** A CLI process started for this session and knows nothing yet. */
  joined(sessionId: string): void {
    this.briefed.delete(sessionId)
    this.places.set(sessionId, new Places(this.data.workers))
  }

  knows(sessionId: string, types: string[]): void {
    this.placesIn(sessionId).knows(types)
  }

  called(sessionId: string, type: string): string {
    const w = this.places.get(sessionId)?.who(type, this.data.workers)
    return w ? agentName(w) : type
  }

  private placesIn(sessionId: string): Places {
    let p = this.places.get(sessionId)
    if (!p) this.places.set(sessionId, (p = new Places(this.data.workers)))
    return p
  }

  /** Who an agent is: by the job it has, or else by its type. */
  whoIs(sessionId: string, input: any): Worker | undefined {
    const job = input.agent_id && this.data.jobs.findLast((j) => j.sessionId === sessionId && j.agentId === input.agent_id)
    return (job && this.worker(job.worker)) || (input.agent_type ? this.placesIn(sessionId).who(String(input.agent_type), this.data.workers) : undefined)
  }

  /** Claude Code asks what a hook has to say. */
  hook(sessionId: string, id: string, input: any): Record<string, unknown> {
    const d = this.data
    const add = (hookEventName: string, additionalContext: string) => (additionalContext ? { hookSpecificOutput: { hookEventName, additionalContext } } : {})
    const places = this.placesIn(sessionId)
    const w = this.whoIs(sessionId, input)
    const size = Number(input.context_window?.context_window_size)
    if (size) for (const s of this.shifts.values()) if (s.sessionId === sessionId && (input.agent_id ? s.job?.agentId === input.agent_id : s.who === MANAGER)) s.window = size
    if (input.agent_id && w && outreachRole(w.role) === 'support') noteStranger(sessionId, String(input.agent_id))
    // Support's report only gets to the manager through Switchboard (see `heard`). One that comes late doesn't.
    const late = lateWords(sessionId, id, input)
    if (late) return late
    if (!d.sessions.includes(sessionId)) {
      const closed = guardStrangers(sessionId, id, input)
      if (closed || id === 'before') return closed ?? {}
    }
    if (id === 'prompt' && !d.sessions.includes(sessionId)) {
      if (!d.left.includes(sessionId)) return {}
      d.left = d.left.filter((s) => s !== sessionId)
      this.save()
      this.briefed.delete(sessionId)
      return add('UserPromptSubmit', GOODBYE)
    }
    // Whoever leads one of these has nothing to know but the one job.
    const own = ownWorkOf(sessionId)
    if (own && id === 'prompt') return {}
    if (id === 'prompt') {
      const anybody = d.workers.length > 0
      const full = this.briefed.get(sessionId) !== anybody
      this.briefed.set(sessionId, anybody)
      // An agent in the background that's through speaks up like the user does. That's no new request.
      const notified = /<task-notification>\s*<task-id>/.test(String(input.prompt ?? ''))
      if (!notified) this.ideas.request(sessionId)
      const level = this.levelIn(sessionId, !notified)
      const designers = d.workers.filter((x) => isDesigner(x.role) && places.of(x)).map(agentName)
      const use = { level, auto: d.budget.choice === 'auto', ideas: this.ideas.rule(sessionId, d.ideas, level, designers) }
      return add('UserPromptSubmit', [brief({ studio: d.name, workers: d.workers, live: (x) => this.live.get(x), jobs: d.jobs, sessionId, full, notes: d.manager.feedback.slice(-6), places, use, board: this.boardIn(sessionId)?.manager, needs: d.staff.hiring === 'off' ? '' : NEEDS }), this.ideas.next(sessionId, d.ideas)].filter(Boolean).join('\n\n'))
    }
    if (own && id === 'before' && input.agent_id) {
      const n = (this.calls.get(sessionId) ?? 0) + 1
      this.calls.set(sessionId, n)
      if (n > CALLS) return deny('This job has used up its calls. What you saved stays, and the rest comes another time. Don’t call anything else: end now with your report.')
    }
    if (id === 'before' && input.agent_id && w) {
      const job = this.jobOf(sessionId, input.agent_id)
      const why = this.ideas.has(sessionId, job?.id) ? this.ideas.limit(String(input.tool_name), LOOKS, job!.tools) : null
      if (why) return deny(why)
    }
    const no = id === 'before' && this.guard(sessionId, input, w)
    if (no) return no
    if (id === 'after' && input.tool_name === 'Grep' && w && outreachRole(w.role)) return withoutSecrets(input, isSecret)
    if (id === 'before' && !input.agent_id) {
      if (own) return this.ownJob(sessionId, own, input, places)
      // Once the session is taken away from the team, Claude may do everything itself again.
      const why = d.sessions.includes(sessionId) ? notYourJob(String(input.tool_name), input.tool_input, d.workers, places) : null
      if (why) return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: why } }
      const plain = this.plain(sessionId, input)
      if (plain) return plain
      if (input.tool_name === 'SendMessage') return this.reach(sessionId, input.tool_input)
      // Somebody hired or renamed since the process started goes by another name there.
      const to = AGENT_TOOLS.has(String(input.tool_name)) ? places.who(String(input.tool_input?.subagent_type ?? ''), d.workers) : undefined
      if (to) return this.give(sessionId, input, to, places)
      const question = d.sessions.includes(sessionId) && input.tool_name === 'AskUserQuestion' ? this.ideas.question(sessionId, String(input.tool_use_id), input.tool_input) : null
      return question ? using(question) : {}
    }
    if (id === 'after' && !input.agent_id) {
      const news = [d.sessions.includes(sessionId) && !own ? places.news(d.workers) : '', own ? '' : this.ideasAfter(sessionId, input), atTheDesk(this.handOver(MANAGER, sessionId))].filter(Boolean).join('\n\n')
      const report = this.heard(sessionId, input)
      return report ? instead(input, report, news) : add('PostToolUse', news)
    }
    if (!w) return {}
    const again = id === 'start' && d.jobs.some((j) => j.agentId === input.agent_id && (j.rounds > 1 || j.endedAt !== null))
    if (id === 'start') return add('SubagentStart', [personnelFile(w, d.workers.filter((o) => o !== w), places.changed(w), this.boardIn(sessionId)?.team), own || this.ideas.has(sessionId, this.jobOf(sessionId, input.agent_id)?.id) ? '' : howMuch(w, this.levelIn(sessionId)), again ? '' : this.readNotes(w, sessionId)].filter(Boolean).join('\n\n'))
    if (id === 'after') {
      const list = this.handOver(w.id)
      if (list.length) log({ kind: 'info', sessionId, summary: `Office: told ${w.name} what you think of their work` })
      return add('PostToolUse', [this.tooLong(w, input.agent_id), this.readNotes(w, sessionId), atTheDesk(list)].filter(Boolean).join('\n\n'))
    }
    if (id === 'stop') {
      const list = this.handOver(w.id)
      const wrong = list.filter((f) => f.kind === 'criticism')
      if (!wrong.length) return {}
      log({ kind: 'info', sessionId, summary: `Office: ${w.name} was about to finish; your criticism keeps them at it` })
      return { decision: 'block', reason: atTheDesk(wrong) }
    }
    return {}
  }

  /** How much this session's work may use. `again`: Automatic looks at the limits once more. */
  private levelIn(sessionId: string, again = false): Level {
    const { choice, most } = this.data.budget
    if (choice !== 'auto') return choice
    const had = this.paces.get(sessionId)
    if (had && !again) return had.level
    const now = Date.now()
    const is = paced(store.data.usage[store.data.sessionAccounts[sessionId]], had?.level ?? null, most, now)
    this.paces.set(sessionId, { ...is, at: now })
    if (this.paced?.level !== is.level || this.paced.why !== is.why) {
      this.paced = is
      this.changed()
    }
    return is.level
  }

  /** Who is on a job in a session, with the ones who are about to begin. */
  private atWork(sessionId: string): string[] {
    for (const [id, g] of this.given) if (this.shifts.get(id)?.job?.status !== 'running' && Date.now() - g.at > STARTS_MS) this.given.delete(id)
    return [...this.given].filter(([id, g]) => g.sessionId === sessionId && (this.shifts.get(id)?.job?.status ?? 'running') === 'running').map(([, g]) => g.who)
  }

  /** Why nobody else can begin in a session right now, or null. */
  private full(sessionId: string, level: Level): string | null {
    const { people } = LEVEL[level]
    const names = people === null ? [] : this.atWork(sessionId)
    return people !== null && names.length >= people ? tooMany(level, names) : null
  }

  /** The manager gives somebody a job: as the agent the process knows, if they can begin, at the effort the level lets. */
  private give(sessionId: string, input: any, w: Worker, places: Places): Record<string, unknown> {
    const type = places.of(w, true)
    if (!type) return {}
    const mark = NEEDS_MARK.exec(String(input.tool_input.description ?? ''))
    if (mark) input = { ...input, tool_input: { ...input.tool_input, description: jobName(input.tool_input.description) } }
    const id = String(input.tool_use_id)
    const ours = this.data.sessions.includes(sessionId)
    const look = ours && isLook(input.tool_input)
    const before = this.paces.get(sessionId)
    const level = this.levelIn(sessionId, !!before && Date.now() - before.at > PACE_MS)
    if (ours) {
      const no = (look ? this.ideas.refuse(sessionId, this.data.ideas, level, w, !!this.live.get(w.id)?.working) : this.ideas.waits(sessionId)) ?? this.full(sessionId, level)
      if (no) {
        this.early.delete(id)
        return deny(no)
      }
      this.given.set(id, { sessionId, who: w.name, id: w.id, at: Date.now() })
      if (mark) this.staff.needed(id, mark[1].toLowerCase(), w, Date.now())
      const early = this.early.get(id)
      this.early.delete(id)
      if (early) this.run(sessionId, early.a, early.input)
    }
    const effort = effortAt(level, input.tool_input.effort ?? w.effort)
    if (look) {
      this.ideas.begin(sessionId, id)
      // Waited for: what they suggest is settled before anything else starts.
      return using({ ...placed(w, type, input.tool_input, 'low'), prompt: `${input.tool_input.prompt}\n\n${ORDER}`, run_in_background: false })
    }
    return type !== input.tool_input.subagent_type || outreachRole(w.role) || effort || mark ? using(placed(w, type, input.tool_input, effort)) : {}
  }

  /** What the manager hears right after a designer is through, or after the user has said what goes in. */
  private ideasAfter(sessionId: string, input: any): string {
    const id = String(input.tool_use_id)
    const r = input.tool_response
    if (input.tool_name === 'AskUserQuestion') return this.ideas.answered(sessionId, id, r?.answers)
    if (!this.ideas.has(sessionId, id)) return ''
    if (Array.isArray(r?.content)) this.ideas.handIn(sessionId, id, this.shifts.get(id)?.job?.who ?? 'The designer', r.content.map((c: any) => c?.text ?? '').join('\n'))
    return this.ideas.next(sessionId, this.data.ideas)
  }

  /**
   * What nobody gets past, asked before every call of the manager and of each agent: Marketing and
   * Support have only their own tools, nobody else has those, and Switchboard's data stays closed.
   */
  private guard(sessionId: string, input: any, w: Worker | undefined): Record<string, unknown> | null {
    const tool = String(input.tool_name)
    const { agent_id: agent } = input
    const { cwd, folders } = this.where(sessionId, input)
    const was = !agent ? null : strangersIn(sessionId).includes(String(agent)) ? 'support' : this.jobOf(sessionId, agent)?.outreach ?? this.placesIn(sessionId).role(String(input.agent_type))
    const role = agent && w ? outreachRole(w.role) : null
    if (was !== role) return deny('Your main skill was changed while you were at this job. End it now, with a short report.')
    if (role && w) {
      const project = this.world.projectOf(sessionId)
      const why = refusal(role, tool, input.tool_input, folders, cwd, isSecret)
      if (why) return deny(why)
      if (LOOKS.includes(tool)) return safeLook(tool, input.tool_input, cwd, folders)
      if (!isOurs(tool)) return null
      if (!project) return deny('This conversation isn’t in a project, and channels and messages belong to one. Say so in your report.')
      return this.world.outreach.allow(input.tool_use_id, tool, { sessionId, agent, role, name: w.name, project: project.id })
    }
    if (isOurs(tool)) return deny('Only the studio’s Marketer and Support specialist can use this. Give them the job.')
    if (isBoard(tool) && agent && !w) return deny('Only the studio’s own people can use the board.')
    if (isBoard(tool)) return this.world.board.allow(input.tool_use_id, tool, { sessionId, project: this.world.projectOf(sessionId)?.id, worker: agent ? w ?? null : null, team: this.data.workers })
    const files = EDIT_TOOLS.has(tool) || LOOKS.includes(tool)
    const into = files ? whereTo(tool, input.tool_input, cwd, folders) : null
    if (into === 'away') return deny('This leads to another computer, or it’s a kind of path the studio doesn’t use. Give an ordinary path, like C:/folder/file.')
    if (into) return deny(tool === 'Grep' || tool === 'Glob' ? 'Switchboard’s own data, or the record of a conversation, is in there. It’s closed to everybody in the studio. Name a folder that doesn’t have it.' : 'This is Switchboard’s own data. It’s closed to everybody in the studio.')
    // The manager's own messages go to `reach`, which can say more.
    const closed = tool === 'SendMessage' && !agent ? null : toStranger(sessionId, input)
    return closed ?? askFirst(input) ?? (agent ? this.plain(sessionId, input) : null)
  }

  /** The folder a call is made in, and all that belong to the session. */
  private where(sessionId: string, input: any): { cwd: string; folders: string[] } {
    const home = this.world.cwdOf(sessionId)
    return { cwd: String(input.cwd || home), folders: [...(this.world.projectOf(sessionId)?.folders ?? []), home].filter(Boolean) }
  }

  /** The call goes on with the path that was checked, if it was written in some odd way. */
  private plain(sessionId: string, input: any): Record<string, unknown> | null {
    const { cwd, folders } = this.where(sessionId, input)
    const plain = EDIT_TOOLS.has(input.tool_name) || LOOKS.includes(input.tool_name) ? plainCall(input.tool_name, input.tool_input, cwd, folders, false) : null
    return plain && using(plain)
  }

  private jobOf(sessionId: string, agent: unknown): Job | undefined {
    return this.data.jobs.findLast((j) => j.sessionId === sessionId && j.agentId === agent)
  }

  private fromSupport(sessionId: string, agent: unknown): boolean {
    return !!agent && strangersIn(sessionId).includes(String(agent))
  }

  /** What the manager hears instead of Support's own words, which could be a stranger's; null for anybody else's report. */
  private heard(sessionId: string, input: any): string | null {
    const r = input.tool_response
    if (!AGENT_TOOLS.has(String(input.tool_name)) || !Array.isArray(r?.content)) return null
    if (!this.fromSupport(sessionId, r.agentId) && this.placesIn(sessionId).role(String(r.agentType)) !== 'support') return null
    return this.world.outreach.summary(String(r.agentId), this.jobOf(sessionId, r.agentId)?.who ?? 'Support')
  }

  /** In a session Switchboard started by itself: its one job goes to its one person, whatever Claude wrote. Nothing else is possible there. */
  private ownJob(sessionId: string, own: OwnWork, input: any, places: Places): Record<string, unknown> {
    if (!AGENT_TOOLS.has(String(input.tool_name))) return deny('Here you only start the agent you were told to. End with one short sentence.')
    const before = this.data.jobs.filter((j) => j.sessionId === sessionId && j.worker === own.worker && j.id !== input.tool_use_id)
    if (before.some((j) => j.status === 'running' || j.status === 'done') || before.length > 2) return deny('This job was given out already. End with one short sentence.')
    const w = this.worker(own.worker)
    const type = w && outreachRole(w.role) === own.role && places.of(w)
    if (!w || !type) return deny('They can’t do this job any more. End with one short sentence.')
    return using(placed(w, type, { description: own.title, prompt: own.job, run_in_background: false }))
  }

  /** Who could begin with something for this right now: 'busy' when everybody is at work, null when nobody is hired. */
  person(role: OutreachRole, not: string[]): { id: string; name: string } | 'busy' | null {
    const all = this.data.founded ? this.data.workers.filter((w) => outreachRole(w.role) === role) : []
    const free = all.filter((w) => !this.live.get(w.id)?.working && !not.includes(w.id)).sort((a, b) => b.energy - a.energy)[0]
    return free ? { id: free.id, name: free.name } : all.length ? 'busy' : null
  }

  /** Whether its calls were used up before it was through. */
  ranOut(sessionId: string): boolean {
    return (this.calls.get(sessionId) ?? 0) > CALLS
  }

  agentOf(id: string): string | null {
    const w = this.worker(id)
    return w ? agentName(w) : null
  }

  /** Jobs that ended well since then and changed files. */
  finished(since: number): Job[] {
    return this.data.jobs.filter((j) => j.status === 'done' && !j.outreach && (j.endedAt ?? 0) > since && j.files.length)
  }

  /** How the job of the Marketer or Support in a session of their own stands: one that was refused, because it had been given out, doesn't count. */
  outreachJob(sessionId: string): Job | undefined {
    const all = this.data.jobs.filter((j) => j.sessionId === sessionId && j.outreach)
    return all.findLast((j) => j.status === 'done') ?? all.findLast((j) => j.status === 'running') ?? all.at(-1)
  }

  /** Which of the two for the outreach work here. */
  get outreach(): OutreachRole[] {
    return this.data.founded ? this.data.workers.flatMap((w) => outreachRole(w.role) ?? []) : []
  }

  /**
   * Claude Code only finds agents by their id. The manager may use somebody's name: put the id of
   * their job there. Notes that wait for them go along, because an agent that's picked up again
   * doesn't get what the SubagentStart hook says.
   */
  private reach(sessionId: string, message: any): Record<string, unknown> {
    const { jobs, workers } = this.data
    const places = this.placesIn(sessionId)
    const to = String(message?.to ?? '').trim().replace(/^@/, '')
    const known = jobs.findLast((j) => j.agentId === to)
    const w = known ? this.worker(known.worker) : workers.find((x) => x.name.toLowerCase() === to.toLowerCase()) ?? places.who(to, workers)
    if (strangersIn(sessionId).includes(to) && !w) return toStranger(sessionId, { tool_name: 'SendMessage', tool_input: message }) ?? {}
    if (!to || !w) return {}
    const mine = jobs.filter((j) => j.worker === w.id && j.sessionId === sessionId && j.agentId)
    const job = known ?? mine.findLast((j) => j.status === 'running') ?? mine.at(-1)
    // Support's answer would come without Switchboard's summary, and somebody with another main skill still has the old tools.
    if (outreachRole(w.role) === 'support' || (job && (job.outreach ?? null) !== outreachRole(w.role))) return deny(`${w.name} can't be sent anything about an earlier job. Give them a new one with the Agent tool, with everything they need in it.`)
    const notes = job && typeof message.message === 'string' ? this.readNotes(w, sessionId) : ''
    // Somebody who's through would begin again.
    const no = job && job.status !== 'running' ? this.ideas.waits(sessionId) ?? this.full(sessionId, this.levelIn(sessionId)) : null
    if (no) return deny(no)
    if (job) this.given.set(job.id, { sessionId, who: job.who, id: job.worker, at: Date.now() })
    if (known && !notes) return {}
    return { hookSpecificOutput: { hookEventName: 'PreToolUse', ...(job
      ? { updatedInput: { ...message, to: job.agentId, ...(notes ? { message: `${message.message}\n\n${notes}` } : {}) } }
      : { permissionDecision: 'deny', permissionDecisionReason: places.of(w) ? `${w.name} hasn't had a job in this conversation yet, so there's nothing to follow up on. Give them one with the Agent tool: subagent_type "${agentName(w)}".` : tooNew(w) }) } }
  }

  /** Tell somebody who has been on a job for long, once, that others could take over part of it. */
  private tooLong(w: Worker, agentId: unknown): string {
    const s = [...this.shifts.values()].find((x) => x.who === w.id && x.job?.status === 'running' && x.job.agentId === agentId)
    if (!s || w.role === 'support' || s.nudged || Date.now() - s.startedAt < LONG_JOB_MS) return ''
    // Whoever took over would have to wait for them.
    if (this.full(s.sessionId, this.levelIn(s.sessionId))) return ''
    const places = this.placesIn(s.sessionId)
    const free = couldHelp(w, this.data.workers.filter((x) => x === w || places.of(x)), (id) => !!this.live.get(id)?.working)
    if (!free.length) return ''
    s.nudged = true
    const minutes = Math.round((Date.now() - s.startedAt) / 60_000)
    log({ kind: 'info', sessionId: s.sessionId, summary: `Office: ${w.name} has been on “${s.job!.title}” for ${minutes} minutes; asked them to hand some of it over` })
    return handSomeOver(minutes, free)
  }

  /** The conversation was summarised, and with it what the manager knew about the team. */
  compacted(sessionId: string): void {
    this.briefed.delete(sessionId)
  }

  private at(id: string): Live {
    let l = this.live.get(id)
    if (!l) this.live.set(id, (l = { ...NOBODY, devices: [] }))
    return l
  }

  /** An agent started, moved on or finished. */
  run(sessionId: string, a: AgentRun, input?: any): void {
    if (!this.data.founded) return
    let s = this.shifts.get(a.toolUseId)
    if (!s) {
      const places = this.placesIn(sessionId)
      const w = places.who(a.type, this.data.workers)
      // Somebody the process can't start never gets the job: the hook says so to the manager.
      if (!w || a.status !== 'running' || !places.of(w)) return
      const own = ownWorkOf(sessionId)
      if (!own && this.data.sessions.includes(sessionId) && !this.given.has(a.toolUseId)) {
        this.early.set(a.toolUseId, { a, input: input ?? this.early.get(a.toolUseId)?.input })
        return
      }
      const job: Job = {
        id: a.toolUseId, worker: w.id, who: w.name, sessionId, agentId: a.taskId, title: clip(own?.title ?? jobName(a.description), 90), brief: clip(own?.job ?? String(input?.prompt ?? ''), 6000), status: 'running', ...(outreachRole(w.role) ? { outreach: outreachRole(w.role)! } : {}), startedAt: Date.now(), endedAt: null,
        tokens: 0, level: this.levelIn(sessionId), tools: 0, errors: 0, rounds: 1, files: [], models: [], images: [], report: '', verdict: null, context: null
      }
      s = { who: w.id, sessionId, job, text: '', calls: new Map(), message: '', nudged: false, startedAt: job.startedAt, window: M, devices: new Set(), wrong: 0, noted: 0 }
      this.shifts.set(a.toolUseId, s)
      this.data.jobs.push(job)
      this.data.jobs.splice(0, this.data.jobs.length - KEEP_JOBS)
      this.begin(s)
    }
    const job = s.job!
    job.agentId = a.taskId ?? job.agentId
    if (a.status === 'running' && job.status !== 'running') {
      Object.assign(job, { status: 'running', endedAt: null, rounds: job.rounds + 1 })
      s.calls.clear()
      Object.assign(s, { startedAt: Date.now(), text: '', nudged: false, devices: new Set(), wrong: 0, noted: 0 })
      this.begin(s)
    } else if (a.status !== 'running' && job.status === 'running') this.finish(s, a.status === 'completed' ? 'done' : a.status)
  }

  private begin(s: Shift): void {
    const w = this.worker(s.who)
    const job = s.job!
    if (!w) return
    w.lastWorkAt = Date.now()
    this.staff.stay(w, 'They got a job', true)
    const l = this.at(w.id)
    const screen: Screen = { kind: 'talk', title: job.rounds > 1 ? 'One more thing' : 'New job', lines: [job.title, '', ...job.brief.split('\n').slice(0, 40)].map((x) => clip(x, 200)), image: null, at: Date.now() }
    Object.assign(l, { working: true, jobId: job.id, job: job.title, sessionId: s.sessionId, since: s.startedAt, doing: 'think', label: 'Reading the job', waiting: null, online: null, screens: [screen, ...l.screens].slice(0, 3), context: null, tokens: job.tokens, devices: this.devices(w.id) })
    this.write(w.id, 'started', { job: job.title })
    this.changed()
    this.liveChanged()
  }

  private finish(s: Shift, status: JobStatus): void {
    const job = s.job!
    const w = this.worker(s.who)
    const now = Date.now()
    s.calls.clear()
    Object.assign(job, { status, endedAt: now, report: quiet(s) ? this.world.outreach.kept(job.agentId ?? '') : clip(s.text || job.report, 12000) })
    this.ideas.handIn(s.sessionId, job.id, job.who, status === 'done' ? job.report : '')
    if (status === 'done') this.staff.worked(now)
    if (w) {
      w.lastWorkAt = now
      w.workMs += now - s.startedAt
      if (status === 'done') w.jobs++
      else if (status === 'failed') w.failed++
      this.write(w.id, status === 'done' ? 'finished' : status === 'failed' ? 'failed' : 'stopped', { job: job.title })
      this.news('job', status === 'done' ? `${w.name} finished “${job.title}”` : `${w.name} stopped at “${job.title}”`, w.id)
      const l = this.at(w.id)
      job.context = l.jobId === job.id ? l.context : job.context
      const other = [...this.shifts.values()].findLast((x) => x.who === w.id && x.job?.status === 'running')
      if (other) Object.assign(l, { jobId: other.job!.id, job: other.job!.title, sessionId: other.sessionId, since: other.startedAt })
      else Object.assign(l, { working: false, doing: 'idle', label: '', waiting: null, online: null, asking: false })
      if (other) this.settle(l, w.id)
      l.devices = this.devices(w.id)
      // What didn't reach them in time is in their file for the next job.
      if (!other) for (const f of this.waiting.get(w.id) ?? []) f.reached = 'next'
      if (!other) this.waiting.delete(w.id)
      if (!other && !this.watching) this.clearDesk(w.id)
    }
    // Follow-ups find the job by the same id, so keep recent ones.
    let many = [...this.shifts.values()].filter((x) => x.job).length - 60
    for (const [id, x] of this.shifts) {
      if (many <= 0) break
      if (x.job && x.job.status !== 'running' && this.shifts.delete(id)) many--
    }
    this.changed()
    this.liveChanged()
  }

  /** The manager's desk: Claude itself, in whichever session is busy. */
  private front(sessionId: string): Shift {
    const key = `front ${sessionId}`
    let s = this.shifts.get(key)
    if (!s) this.shifts.set(key, (s = { who: MANAGER, sessionId, job: null, text: '', calls: new Map(), message: '', nudged: false, startedAt: Date.now(), window: M, devices: new Set(), wrong: 0, noted: 0 }))
    return s
  }

  /** A message in a session, or inside an agent. */
  item(sessionId: string, item: TranscriptItem, agent?: string): void {
    if (!this.data.founded || item.role === 'notice') return
    const s = agent ? this.shifts.get(agent) : this.front(sessionId)
    if (!s) return
    const l = this.at(s.who)
    if (item.role === 'assistant' && item.id !== s.message) {
      // Claude only goes on once every call has its result, so whatever is still open got lost.
      s.message = item.id
      s.calls.clear()
      this.waits(l, s.who)
    }
    for (const b of item.blocks) {
      if (b.kind === 'thinking') {
        this.think(s, l, b.text)
        Object.assign(l, { doing: 'think', label: 'Thinking' })
      } else if (b.kind === 'text' && item.role === 'assistant') {
        // A message Support quotes could have a "Note for" somebody in it.
        if (s.job && s.job.outreach !== 'support') this.notes(s, b.text)
        // Words before the next step are a note to themselves; the last ones are the report.
        if (s.text) this.think(s, l, s.text)
        s.text = b.text
        // Whether it was the report only shows when the job ends right after it.
        Object.assign(l, { doing: 'talk', label: s.who === MANAGER ? 'Talking to you' : 'Making a note' })
        this.show(l, { kind: 'talk', title: s.who === MANAGER ? 'Reply' : 'Note', lines: quiet(s) ? [] : b.text.split('\n'), image: null, at: Date.now() })
      } else if (b.kind === 'tool_use') this.uses(s, l, b.id, b.name, b.input)
      else if (b.kind === 'tool_result') this.gets(s, l, b.toolUseId, b.content, b.isError, b.media?.at(-1)?.kind === 'image' ? b.media.at(-1)!.src : null)
      else if (item.role === 'user' && b.kind === 'text' && s.who === MANAGER) {
        s.text = ''
        this.show(l, { kind: 'talk', title: 'From you', lines: b.text.split('\n'), image: null, at: Date.now() })
      }
    }
    if (s.job) l.jobId = s.job.id
    // Last words can come in after the job is over.
    if (s.job && !l.working) Object.assign(l, { doing: 'idle', label: '', waiting: null, online: null })
    this.liveChanged()
  }

  /** The newest call somebody is waiting for, over everything they have open. */
  private open(who: string): { shift: Shift; call: Call; waiting: NonNullable<Live['waiting']> } | null {
    let last: { shift: Shift; call: Call } | undefined
    for (const s of this.shifts.values()) if (s.who === who) for (const c of s.calls.values()) if (!last || c.at >= last.call.at) last = { shift: s, call: c }
    return last ? { ...last, waiting: { label: callLabel(last.call.name, last.call.input, quiet(last.shift)), since: last.call.at } } : null
  }

  /** What they wait for and are online for, from the calls that are open. */
  private waits(l: Live, who: string): void {
    l.waiting = this.open(who)?.waiting ?? null
    let net: NetEntry | undefined
    for (const s of this.shifts.values()) if (s.who === who) for (const c of s.calls.values()) for (const n of c.net) if (!net || n.at >= net.at) net = n
    l.online = net ? { host: net.host, what: net.what, at: net.at } : null
  }

  /** Devices of everything somebody is working on. */
  private devices(who: string): string[] {
    return [...new Set([...this.shifts.values()].filter((s) => s.who === who && (!s.job || s.job.status === 'running')).flatMap((s) => [...s.devices]))]
  }

  /** After a result: back to the newest call that's still open, or to thinking. */
  private settle(l: Live, who: string): void {
    const o = this.open(who)
    this.waits(l, who)
    if (!o) return void Object.assign(l, { doing: 'think', label: 'Thinking' })
    const { doing } = doingOf(o.call.name, o.call.input)
    Object.assign(l, { doing, label: o.waiting.label })
    this.show(l, screenFor(doing, o.call.name, o.call.input, quiet(o.shift)))
  }

  private think(s: Shift, l: Live, text: string): void {
    if (quiet(s)) return
    const t = text.trim()
    const file = s.who === MANAGER ? this.data.manager : this.worker(s.who)
    // Last words of somebody who left aren't kept.
    if (!t || !file) return
    const now = Date.now()
    const list = this.thoughtsOf(s.who)
    list.push({ at: now, text: clip(t, 6000), jobId: s.job?.id ?? s.sessionId, job: s.job?.title ?? 'Running the studio', then: '' })
    list.splice(0, list.length - KEEP_THOUGHTS)
    this.unsaved.add(s.who)
    file.thoughts++
    file.papers++
    file.filed = Math.min(file.filed, Math.max(0, list.length - file.papers))
    l.thought = clip(t, 400)
    l.thoughtAt = now
    this.changed(1000)
  }

  thoughtsOf(id: string): Thought[] {
    // The id becomes a part of a file's name.
    if (id !== MANAGER && !this.worker(id)) return []
    let list = this.thoughts.get(id)
    if (!list) {
      list = []
      try {
        if (existsSync(this.thoughtsFile(id))) list = JSON.parse(readFileSync(this.thoughtsFile(id), 'utf8'))
      } catch {
        /* start a new pile */
      }
      this.thoughts.set(id, list!)
    }
    return list!
  }

  /** The papers on somebody's desk go in the notes drawer. The report still has them. */
  filePapers(id: string): void {
    const file = this.worker(id) ?? this.data.manager
    if (!file.papers) return
    // The last pile may still go on top.
    if (drawerHas(this.data) >= DRAWER_FULL) throw new Error('The notes drawer is overflowing. Tidy it first.')
    file.filed += file.papers
    file.papers = 0
    this.changed()
  }

  /** The same by themselves, while nobody is there to see them walk over: only if there's a drawer with room. */
  private clearDesk(id: string): void {
    if (this.data.items.some((i) => i.id === NOTES) && drawerHas(this.data) < DRAWER_FULL) this.filePapers(id)
  }

  /** Everything in the drawer is put with the older ones. */
  tidyDrawer(): void {
    for (const p of [this.data.manager, ...this.data.workers]) p.filed = 0
    this.changed()
  }

  /** Everybody's notes in the drawer or among the older ones, newest first. Those still on a desk aren't there yet. */
  drawer(ask: NotesAsk): { list: FiledNote[]; total: number } {
    const words = String(ask?.find ?? '').toLowerCase().split(/\s+/).filter(Boolean)
    const all: FiledNote[] = []
    for (const p of [{ ...this.data.manager, id: MANAGER, name: 'Claude' }, ...this.data.workers]) {
      if (ask?.who && ask.who !== p.id) continue
      const list = this.thoughtsOf(p.id)
      const desk = Math.max(0, list.length - p.papers)
      const older = Math.max(0, desk - p.filed)
      for (const t of ask?.older ? list.slice(0, older) : list.slice(older, desk)) {
        const text = words.length ? `${p.name} ${t.job} ${t.text} ${t.then}`.toLowerCase() : ''
        if (words.every((w) => text.includes(w))) all.push({ ...t, who: p.id })
      }
    }
    return { list: all.sort((a, b) => b.at - a.at).slice(0, Math.max(0, Number(ask?.most) || 0)), total: all.length }
  }

  private uses(s: Shift, l: Live, id: string, name: string, input: any): void {
    if (s.text) this.think(s, l, s.text)
    s.text = ''
    s.calls.set(id, { name, input, at: Date.now(), net: this.held.has(id) ? [] : this.net.begin(s.who, name, input), told: false })
    for (const x of devicesOf(name, input)) s.devices.add(x)
    const { doing } = doingOf(name, input)
    const label = callLabel(name, input, quiet(s))
    const last = this.thoughts.get(s.who)?.at(-1)
    if (last && !last.then && Date.now() - last.at < 10 * 60_000) last.then = label
    this.waits(l, s.who)
    Object.assign(l, { doing, label, waiting: { label, since: Date.now() }, devices: this.devices(s.who) })
    this.show(l, screenFor(doing, name, input, quiet(s)))
    if (s.job) s.job.tools++
    const w = this.worker(s.who)
    if (!w) return
    w.tools++
    const kind = name.startsWith('mcp__') ? name.split('__')[1] : ['run', 'web', 'look', 'search'].includes(doing) ? doing : ''
    if (kind) this.widen(w, kind)
  }

  /** Another kind of file or tool they've worked with. */
  private widen(w: Worker, kind: string): void {
    if (w.range.length < 40 && !w.range.includes(kind)) w.range.push(kind)
  }

  private gets(s: Shift, l: Live, id: string, content: string, failed: boolean, image: string | null): void {
    if (failed) {
      // The job never began, or the user skipped the question.
      this.given.delete(id)
      this.early.delete(id)
      this.ideas.handIn(s.sessionId, id, '', '')
      this.ideas.answered(s.sessionId, id, null)
    }
    const c = s.calls.get(id)
    s.calls.delete(id)
    this.held.delete(id)
    if (!c) return
    if (failed && RULED_OUT.test(content)) this.net.drop(s.who, c.net)
    else this.net.end(c.net, c.name, c.input, content, failed)
    const w = this.worker(s.who)
    if (s.job) this.tells(s, c, content, failed)
    if (failed) {
      if (s.job) s.job.errors++
      if (w) w.errors++
    }
    const { doing } = doingOf(c.name, c.input)
    // What they asked for is on the screen already; the answer stays out.
    if (quiet(s)) this.waits(l, s.who)
    else if (image) this.show(l, { kind: 'look', title: basename(toolSummary(c.name, c.input)) || 'Screenshot', lines: [], image, at: Date.now() })
    else if (doing !== 'write' && doing !== 'plan') {
      const first = screenFor(doing, c.name, c.input)
      const out = content.split('\n').map((x) => (doing === 'read' ? x.replace(/^\s*\d+[\t→]/, '') : x))
      this.show(l, { ...first, lines: [...first.lines, ...(failed ? ['! ' + out[0], ...out.slice(1)] : out)] })
    }
    this.settle(l, s.who)
    if (failed) return
    if (!EDIT_TOOLS.has(c.name)) return this.produced(s, c, content)
    const path = String(c.input?.file_path ?? c.input?.notebook_path ?? '')
    if (!path) return
    const parts = editLines(c.name, c.input)
    const added = parts.reduce((n, p) => n + p.added.length, 0)
    const removed = parts.reduce((n, p) => n + p.removed.length, 0)
    this.wrote(s, s.job, w, path, added, removed, parts.flatMap((p) => [...p.removed.map((x) => '-' + x), ...p.added.map((x) => '+' + x)]))
  }

  private shiftOf(d: Doer): Shift | undefined {
    return d.agent ? this.shifts.get(d.agent) : this.front(d.sessionId)
  }

  /** Who that is. Helpers that aren't in the team are Claude's own. */
  personOf(d: Doer): Named {
    const s = this.shiftOf(d)
    return s ? { who: s.who, name: this.worker(s.who)?.name ?? s.job?.who ?? 'Claude' } : { who: MANAGER, name: 'Claude' }
  }

  /** Files that commands changed. They're somebody's work only as far as it's sure whose, and not one of very many. */
  traced(list: (FileChange & { people: Named[] })[]): void {
    if (!this.data.founded) return
    const marks: SavedMark[] = []
    for (const c of list) {
      const s = c.kind === 'sure' && !c.bulk ? this.shiftOf(c.who[0]) : undefined
      // Their job can be over by the time it's known.
      if (s) this.wrote(s, s.job, this.worker(s.who), c.path, c.added, c.removed, c.lines, c.at)
      else marks.push({ path: c.path, at: c.at, kind: c.kind === 'team' && c.people.length === 1 ? 'sure' : c.kind, who: c.people })
    }
    this.marked(marks)
  }

  /** An edit tool changed a file. Those of helpers who aren't in the team have no job to go with. */
  edited(d: Doer, path: string): void {
    if (this.data.founded && !this.shiftOf(d)) this.marked([{ path, at: Date.now(), kind: 'sure', who: [this.personOf(d)] }])
  }

  private marked(list: SavedMark[]): void {
    const fine = list.filter((m) => !isSecret(m.path))
    if (!fine.length) return
    mark(this.data.marks, fine)
    emit({ type: 'officeRepo', office: this.place.id, path: fine[0].path })
    this.changed(1000)
  }

  /** Once: files that commands changed before 0.5.1, as far as the transcripts say so clearly. */
  async lookBack(transcript: (sessionId: string) => string | null): Promise<void> {
    if (!this.data.founded || this.data.lookedBack) return
    const jobs = new Map(this.data.jobs.flatMap((j) => [[j.id, j], ...(j.agentId ? [[j.agentId, j] as const] : [])] as [string, Job][]))
    for (const id of this.worked) {
      const file = transcript(id)
      if (!file) continue
      const found = await writtenBefore(file, { who: MANAGER, name: 'Claude' }, (call, agent) => {
        const j = jobs.get(call) ?? jobs.get(agent)
        return j ? { who: j.worker, name: j.who } : null
      }).catch(() => [])
      const folders = this.folders().map((f) => folderKey(f) + '/')
      // Whoever is on record for it already stays as they are.
      const has = new Set(this.data.edits.map((e) => `${e.who}\n${folderKey(e.path)}`))
      const named = new Set(this.data.edits.map((e) => folderKey(e.path)))
      this.marked(found.filter((m) => folders.some((f) => folderKey(m.path).startsWith(f)) && !(m.who.length ? has.has(`${m.who[0].who}\n${folderKey(m.path)}`) : named.has(folderKey(m.path)))))
    }
    this.data.lookedBack = true
    this.changed()
  }

  private wrote(s: Shift, job: Job | null, w: Worker | undefined, path: string, added: number, removed: number, lines: string[], now = Date.now()): void {
    // What Claude changes itself, without a team, is a commit for each session and day.
    const commit = job ? { commit: job.id, title: job.title } : { commit: `${s.sessionId} ${dayOf(now)}`, title: 'Changes Claude made itself' }
    const full = isAbsolute(path) ? path : join(this.world.cwdOf(s.sessionId), path)
    const old = record(this.data.edits, { at: now, who: s.who, name: w?.name ?? job?.who ?? 'Claude', ...commit, path: full, added, removed }, lines)
    // Too old to keep, but whose it was stays.
    if (old.length) mark(this.data.marks, old.map((e) => ({ path: e.path, at: e.at, kind: 'sure', who: [{ who: e.who, name: e.name }], edits: 1, added: e.added, removed: e.removed })))
    emit({ type: 'officeRepo', office: this.place.id, path: full })
    if (!job) return this.changed(1000)
    if (added + removed >= BIG_CHANGE) this.write(s.who, 'bigChange', { job: job.title, file: basename(path), n: String(added + removed) })
    if (MODEL_EXTS.includes(extname(path).slice(1).toLowerCase())) keep(job.models, full)
    let f = job.files.find((x) => x.path === path)
    if (!f) {
      job.files.push((f = { path, added: 0, removed: 0, edits: 0 }))
      if (w) w.files++
    }
    f.added += added
    f.removed += removed
    f.edits++
    if (w) {
      w.added += added
      w.removed += removed
      this.tally(w, { changes: added + removed })
      const ext = /\.([a-z0-9]{1,8})$/i.exec(path)?.[1].toLowerCase()
      if (ext) this.widen(w, ext)
    }
    this.changed(1000)
  }

  /** What the manager hears about a step that's over. */
  private tells(s: Shift, c: Call, output: string, failed: boolean): void {
    const job = s.job!.title
    const test = testResult(c.name, c.input, output, failed)
    s.wrong = failed ? s.wrong + 1 : 0
    if (test) this.write(s.who, test, { job })
    if (s.wrong === STUCK_AT) this.write(s.who, 'stuck', { job, n: String(s.wrong) })
    else if (s.wrong === 1 && !test) this.write(s.who, 'error', { job })
  }

  /** Pictures and 3D models a command or a connector wrote. */
  private produced(s: Shift, c: Call, output: string): void {
    if (!s.job) return
    for (const { file } of producedFiles({ name: c.name, input: c.input, ts: c.at }, output, Date.now(), this.world.cwdOf(s.sessionId), [...IMAGE_EXTS, ...MODEL_EXTS])) {
      keep(MODEL_EXTS.includes(extname(file).slice(1).toLowerCase()) ? s.job.models : s.job.images, file)
      this.changed(1000)
    }
  }

  /** Put something on the monitors: the same thing again replaces itself. */
  private show(l: Live, s: Screen): void {
    s = { ...s, title: clip(s.title, 80), lines: s.lines.slice(0, 90).map((x) => clip(x.replace(/\t/g, '  '), 200)) }
    const same = l.screens.findIndex((x) => x.kind === s.kind && x.title === s.title)
    l.screens = [s, ...l.screens.filter((_, i) => i !== same)].slice(0, 3)
  }

  /** Tokens an API message used so far. */
  usage(sessionId: string, messageId: string, u: any, agent?: string): void {
    const d = this.data
    if (!d.founded || !u) return
    this.see(sessionId)
    const total = tokensOf(u)
    const more = total - (this.counted.get(messageId) ?? 0)
    if (more <= 0) return
    this.counted.set(messageId, total)
    if (this.counted.size > 6000) for (const k of [...this.counted.keys()].slice(0, 3000)) this.counted.delete(k)
    const s = agent ? this.shifts.get(agent) : this.front(sessionId)
    const w = s && this.worker(s.who)
    if (s) this.at(s.who).context = Math.min(1, total / s.window)
    if (s) this.net.claude(s.who, messageId, total)
    // Every token is income, whoever used it.
    d.earned += more
    if (w && s?.job) {
      w.tokens += more
      w.energy = bound(w.energy - more / (3 * M))
      s.job.tokens += more
      this.at(w.id).tokens = s.job.tokens
      this.tally(w, { tokens: more })
    } else if (!agent) d.manager.tokens += more
    this.changed(700)
    this.liveChanged()
  }

  /** A tool call mustn't run, or not before the user allows it. */
  hold(sessionId: string, id: string): void {
    if (this.held.has(id)) return
    this.held.add(id)
    this.callOf(sessionId, id, (s, c) => { this.net.drop(s.who, c.net); c.net = [] })
  }

  /** The user allowed it: it runs from now on. */
  allowed(sessionId: string, id: string): void {
    if (this.held.delete(id)) this.callOf(sessionId, id, (s, c) => { c.net = this.net.begin(s.who, c.name, c.input) })
  }

  private callOf(sessionId: string, id: string, change: (s: Shift, c: Call) => void): void {
    for (const s of this.shifts.values()) {
      const c = s.sessionId === sessionId && s.calls.get(id)
      if (!c) continue
      change(s, c)
      this.waits(this.at(s.who), s.who)
      this.liveChanged()
    }
  }

  /** A session began or stopped being one that pay runs for; null also when it's in another studio now. */
  paidFor(sessionId: string, a: ReturnType<typeof activityOf>): void {
    if (this.clock.is(sessionId) === a) return
    const now = Date.now()
    this.count(now)
    this.clock.set(sessionId, a, now)
    if (this.data.founded) this.changed()
  }

  /** A session's next message waits for a usage limit, or doesn't any more. */
  queued(sessionId: string, on: boolean): void {
    if (this.clock.waits(sessionId) === on) return
    this.clock.queue(sessionId, on)
    if (this.data.founded) this.changed()
  }

  /** What a session is up to: whether the manager works, and who waits for an answer. */
  runtime(rt: SessionRuntime): void {
    this.paidFor(rt.sessionId, activityOf(rt))
    if (!this.data.founded) return
    if (rt.status !== 'idle') this.see(rt.sessionId)
    for (const p of rt.pending) if (p.toolUseId) this.hold(rt.sessionId, p.toolUseId)
    const working = ['starting', 'running', 'waiting'].includes(rt.status)
    const was = this.busy.has(rt.sessionId)
    const l = this.at(MANAGER)
    const before = JSON.stringify([l.working, l.asking, l.sessionId])
    if (working) {
      this.busy.add(rt.sessionId)
      if (!was) Object.assign(l, { since: Date.now(), ...(l.waiting ? {} : { doing: 'think', label: 'Reading your message' }) })
    } else {
      this.busy.delete(rt.sessionId)
      this.shifts.get(`front ${rt.sessionId}`)?.calls.clear()
      this.shifts.get(`front ${rt.sessionId}`)?.devices.clear()
      l.devices = this.devices(MANAGER)
      this.waits(l, MANAGER)
      if (was) this.data.manager.jobs++
    }
    l.working = this.busy.size > 0
    if (was && !l.working && !this.watching) this.clearDesk(MANAGER)
    l.sessionId = working ? rt.sessionId : l.working ? [...this.busy][this.busy.size - 1] : l.sessionId
    if (!l.working) {
      Object.assign(l, { doing: 'idle', label: '', waiting: null, online: null })
      for (const f of this.waiting.get(MANAGER) ?? []) f.reached = 'next'
      this.waiting.delete(MANAGER)
    }
    l.asking = rt.pending.some((p) => !p.agent)
    let asks = false
    for (const s of this.shifts.values()) {
      if (s.sessionId !== rt.sessionId || !s.job || s.job.status !== 'running') continue
      const asking = rt.pending.some((p) => p.agent && p.agent === s.job!.agentId)
      const wl = this.at(s.who)
      if (wl.asking !== asking) asks = true
      wl.asking = asking
    }
    if (asks || before !== JSON.stringify([l.working, l.asking, l.sessionId])) this.liveChanged()
  }

  job(id: string): Job | null {
    return this.data.jobs.find((j) => j.id === id) ?? null
  }

  /** What the studio owes right now, for the log and tests. */
  get debt(): number {
    return owed(this.data)
  }

  stop(): void {
    clearInterval(this.ticker)
    this.count()
    this.flush()
  }

  /** Another studio's file takes the place of this one's: nothing here may write or tell anything any more. */
  leave(): void {
    this.stop()
    for (const t of [this.saveTimer?.timer, this.sendTimer?.timer, this.liveTimer]) if (t) clearTimeout(t)
    this.data = fresh(Date.now())
  }

}

/** Remember a file somebody made, once. */
function keep(list: string[], file: string): void {
  if (!list.includes(file) && list.length < 40) list.push(file)
}

/**
 * Marketing and Support work with what people wrote to the project and with texts that aren't out yet.
 * None of that gets into the studio, its books or the window: only which tool they use.
 */
const quiet = (s: Shift): boolean => !!s.job?.outreach
/** Reports Switchboard wrote for them (OutreachAgents.kept). */
const KEPT = /^((Wrote|Filed) [a-z\d ]+\.( You find everything under “Marketing & support”\.)?)?$/

const callLabel = (name: string, input: any, quiet = false): string => clip(quiet && (name === 'Grep' || name === 'Glob') ? 'Looking through the files' : AGENT_TOOLS.has(name) ? `Giving out a job: ${input?.description ?? ''}` : doingOf(name, input).label, 160)

/** A place in the grid, from whatever the view sent. */
function spotIn(item: string, p: { x: number; y: number; turn: number; tint: number }): { x: number; y: number; turn: number; tint: number } {
  if (![p.x, p.y].every(Number.isInteger)) throw new Error('That’s outside the building.')
  const below = (n: number, max = 1) => (Number.isInteger(n) && n >= 0 && n < max ? n : 0)
  return { x: p.x, y: p.y, turn: below(p.turn, ITEM[item].turns), tint: below(p.tint, ITEM[item].tints) }
}

/** What these cost in the shop. */
const priceOf = (items: Placed[]): number => items.reduce((n, p) => n + (ITEM[p.item]?.price ?? 0), 0)

/** What was paid for in a piece, without its colours. */
function kindOf(p: Piece, w: Workspace): string {
  const v = w[p]
  if (p === 'toys') return [...w.toys].sort().join()
  if (p === 'mug' || p === 'strip') return v ? 'yes' : 'no'
  if (p === 'keyboard') return `${w.keyboard.size} ${!!w.keyboard.glow}`
  if (p === 'pad') return `${w.pad.pattern} ${w.pad.wide}`
  if (p === 'mouse') return w.mouse.shape
  return typeof v === 'string' ? v : (v as { style?: string } | null)?.style ?? 'none'
}

/** What a tool call puts on the monitor. */
function screenFor(kind: Doing, name: string, input: any, quiet = false): Screen {
  const at = Date.now()
  // The view picks what to draw by the tool, the kind of a draft and what a file ends with (office/roleScreens.ts).
  if (quiet) return { kind, title: LOOKS.includes(name) ? name + extname(String(input?.file_path ?? '')) : toolLabel(name), lines: DRAFT_KINDS.includes(input?.kind) && name.endsWith('__draft') ? [`kind: ${input.kind}`] : [], image: null, at }
  const s = (title: string, lines: string[]): Screen => ({ kind, title, lines, image: null, at })
  const file = basename(String(input?.file_path ?? input?.notebook_path ?? ''))
  if (kind === 'write') return s(file, editLines(name, input).flatMap((p, i) => [...(i ? [' ⋯'] : []), ...p.removed.map((x) => '-' + x), ...p.added.map((x) => '+' + x)]))
  if (kind === 'read') return s(file, [])
  if (kind === 'run') return s('Terminal', String(input?.command ?? '').split('\n').slice(0, 6).map((x, i) => (i ? '  ' : '$ ') + x))
  if (kind === 'search') return s(`Find: ${input?.pattern ?? ''}`, [])
  if (kind === 'web') return s(toolSummary(name, input), [])
  if (kind === 'plan') return s('Plan', (input?.todos ?? []).map((t: any) => `${t.status === 'completed' ? '[x]' : t.status === 'in_progress' ? '[>]' : '[ ]'} ${t.content ?? ''}`))
  if (kind === 'call') return s(name === 'SendMessage' ? 'Follow-up' : 'New job for the team', [String(input?.description ?? input?.summary ?? ''), '', ...String(input?.prompt ?? input?.message ?? '').split('\n')])
  return s(doingOf(name, input).label.replace(/^Using /, ''), Object.entries(input ?? {}).map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`))
}

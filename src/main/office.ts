// The studio behind the office view. It follows what Claude and its agents really do (their tool
// calls, thoughts, tokens and reports), keeps the workers' records and the money, and passes the
// user's applause and criticism on to the agents. Everything lives in office.json.
//
// Money is counted in tokens. The plan brings them in, a little every hour; wages are the tokens
// each worker used. None of it ever stops a prompt: a studio in debt still works.
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  APPLAUSE_PAY, BUILDINGS, cantPlace, dayOf, findSpot, floorOf, FLOORS, HIRE_FEE, HOME_MS, ITEM, JOB_PAY, MANAGER, NO_DAY, NOBODY, owed, pieceName, PIECE_PRICE, PIECES, PLAN_WEEK, PLAN_WEEK_UNKNOWN, ROLE, roleName,
  rollLook, rollWorkspace, dice, SELL, STARTER, WALLS,
  type Candidate, type Day, type Feedback, type Income, type Job, type JobStatus, type Live, type LookSpec, type News, type OfficeState, type Placed, type Screen, type Thought, type Worker
} from '../shared/office'
import { AGENT_TOOLS, basename, doingOf, EDIT_TOOLS, editLines, toolSummary, type Doing } from '../shared/tools'
import type { AgentRun, Effort, SessionRuntime, TranscriptItem } from '../shared/types'
import type { AccountManager } from './accounts'
import { emit } from './events'
import { log } from './log'
import { designDesk } from './officeDesk'
import { agentName, atTheDesk, brief, GOODBYE, LEFT, notYourJob, personnelFile, teamOf, type Studio, type Team } from './officeTeam'
import { dataDir } from './paths'
import { store } from './store'

const M = 1e6
const HOUR = 3_600_000
const DAY = 24 * HOUR
const TICK_MS = 15_000
/** Income keeps coming for this long while Switchboard is closed. */
const AWAY_MAX = 7 * DAY
const KEEP_JOBS = 150
const KEEP_THOUGHTS = 400
/** Part of the wages workers spend on their desks. */
const SAVE_SHARE = 0.25
const REDECORATE = 20 * M

interface Saved extends Omit<OfficeState, 'incomes'> {
  version: 1
  /** Income and rent are worked out up to here. */
  countedTo: number
  /** What accounts turned out to allow in a week. */
  weeks: Record<string, { week: number; at: number }>
  /** Sessions taken away from the team whose Claude hasn't been told yet. */
  left: string[]
}

/** Somebody at work: a worker on a job, or the manager in a session. */
interface Shift {
  who: string
  sessionId: string
  job: Job | null
  /** Words that are the report if nothing comes after them. */
  text: string
  calls: Map<string, { name: string; input: any }>
  /** Since the job was started or picked up again. */
  startedAt: number
  tokens: number
  window: number
}

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s)
const bound = (v: number) => Math.max(0, Math.min(100, v))

function fresh(now: number): Saved {
  return {
    version: 1, founded: 0, name: '', funds: 0, delivery: 0, overhead: 0, rent: 0, loan: 0, payday: { every: HOUR, next: now + HOUR }, control: 'auto', tier: 0, wall: 0, floor: 0, ownWalls: [0], ownFloors: [0],
    items: [], workers: [], you: { ...rollLook(dice(1)), hair: 0, style: 'short', skin: 0, outfit: 'overalls', top: 0, pants: 0, hat: 'none', hatColor: 0, glasses: false, beard: false },
    manager: { feedback: [], papers: 0, thoughts: 0, tokens: 0, jobs: 0 }, jobs: [], news: [], days: {}, ownDesks: true, sessions: [], countedTo: now, weeks: {}, left: []
  }
}

export class Office implements Studio {
  private data: Saved
  private file = join(dataDir(), 'office.json')
  private thoughtsDir = join(dataDir(), 'office')
  private live = new Map<string, Live>()
  private shifts = new Map<string, Shift>()
  private thoughts = new Map<string, Thought[]>()
  private unsaved = new Set<string>()
  /** Feedback on its way to somebody who's working. */
  private waiting = new Map<string, Feedback[]>()
  /** Tokens counted so far for each API message. */
  private counted = new Map<string, number>()
  /** The team each session was last told about in full. */
  private briefed = new Map<string, string>()
  private busy = new Set<string>()
  /** The office is on screen, so its people act things out. */
  private watching = false
  private saveTimer: { at: number; timer: NodeJS.Timeout } | null = null
  private sendTimer: { at: number; timer: NodeJS.Timeout } | null = null
  private liveTimer: NodeJS.Timeout | null = null
  private designing = new Set<string>()
  /** When each worker and the bills ('') were last paid. */
  private settled = new Map<string, number>()
  private ticker: NodeJS.Timeout

  constructor(private accounts: AccountManager, private claudePath: () => string | null) {
    this.data = fresh(Date.now())
    if (existsSync(this.file)) {
      try {
        this.data = { ...this.data, ...JSON.parse(readFileSync(this.file, 'utf8')) }
      } catch (e) {
        // Keep the file: it may be possible to repair by hand.
        renameSync(this.file, `${this.file}.broken-${Date.now()}`)
        log({ kind: 'warn', summary: `The studio’s file couldn’t be read, so it starts empty: ${(e as Error).message}` })
      }
    }
    // Nothing runs across a restart.
    for (const j of this.data.jobs) if (j.status === 'running') Object.assign(j, { status: 'stopped', endedAt: j.endedAt ?? j.startedAt })
    for (const w of this.data.workers) for (const f of w.feedback) if (f.reached === 'waiting') f.reached = 'next'
    this.ticker = setInterval(() => this.tick(), TICK_MS)
    this.ticker.unref()
  }

  /* ---------- Keeping it ---------- */

  private save(within = 1500): void {
    const at = Date.now() + within
    if (this.saveTimer && this.saveTimer.at <= at) return
    if (this.saveTimer) clearTimeout(this.saveTimer.timer)
    this.saveTimer = { at, timer: setTimeout(() => this.flush(), within) }
  }

  flush(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer.timer)
    this.saveTimer = null
    if (!this.data.founded) return
    const write = (file: string, data: unknown) => {
      writeFileSync(file + '.tmp', JSON.stringify(data))
      renameSync(file + '.tmp', file)
    }
    try {
      write(this.file, this.data)
      if (this.unsaved.size) mkdirSync(this.thoughtsDir, { recursive: true })
      for (const id of this.unsaved) write(this.thoughtsFile(id), this.thoughts.get(id) ?? [])
      this.unsaved.clear()
    } catch (e) {
      log({ kind: 'warn', summary: `Couldn’t save the studio: ${(e as Error).message}` })
    }
  }

  private thoughtsFile = (id: string) => join(this.thoughtsDir, `thoughts-${id}.json`)

  state(): OfficeState {
    const { version: _v, countedTo: _c, weeks: _w, left: _l, ...s } = this.data
    return { ...s, incomes: this.incomes(), jobs: s.jobs.map((j) => ({ ...j, brief: '', report: clip(j.report, 200) })) }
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
        emit({ type: 'office', state: this.state() })
      }, soon)
    }
  }

  private liveChanged(): void {
    this.liveTimer ??= setTimeout(() => {
      this.liveTimer = null
      emit({ type: 'officeLive', live: this.liveNow() })
    }, this.watching ? 100 : 2000)
  }

  private news(kind: News['kind'], text: string, worker: string | null = null): void {
    this.data.news.push({ id: randomUUID().slice(0, 8), at: Date.now(), kind, text, worker })
    this.data.news.splice(0, this.data.news.length - 60)
  }

  private day(): Day {
    const days = this.data.days
    const d = (days[dayOf(Date.now())] ??= { ...NO_DAY })
    for (const k of Object.keys(days).sort().slice(0, -90)) delete days[k]
    return d
  }

  /* ---------- Money ---------- */

  /** What each signed-in plan allows in a week, measured where possible. */
  private incomes(): Income[] {
    const now = Date.now()
    return this.accounts.accounts.filter((a) => a.loggedIn).map((a) => {
      const usual = PLAN_WEEK[(a.subscriptionType ?? '').toLowerCase()] ?? PLAN_WEEK_UNKNOWN
      const w = store.data.usage[a.id]?.sevenDay
      const end = w?.resetsAt ? Date.parse(w.resetsAt) : NaN
      const old = this.data.weeks[a.id]
      if (w?.utilization && w.utilization >= 8 && end > now && (!old || now - old.at > HOUR)) {
        // The tokens recorded in the plan's current week, against the share of it the plan says is used.
        const start = end - 7 * DAY
        let tokens = 0
        for (const [day, s] of Object.entries(store.data.stats[a.id] ?? {})) {
          const from = Date.parse(day)
          const part = Math.max(0, Math.min(from + DAY, now) - Math.max(from, start)) / Math.max(1, Math.min(from + DAY, now) - from)
          tokens += part * (s.inputTokens + s.outputTokens + s.cacheReadTokens + s.cacheWriteTokens)
        }
        const seen = tokens / (w.utilization / 100)
        // A plan used mostly outside Switchboard says little here.
        if (tokens > 5 * M && seen > usual * 0.1) this.data.weeks[a.id] = { week: old ? old.week * 0.8 + seen * 0.2 : Math.min(seen, usual * 12), at: now }
      }
      const measured = this.data.weeks[a.id]
      return { accountId: a.id, label: a.label, week: Math.round(measured?.week ?? usual), measured: !!measured }
    })
  }

  private tick(): void {
    const d = this.data
    if (!d.founded) return
    const now = Date.now()
    const ms = Math.min(AWAY_MAX, Math.max(0, now - d.countedTo))
    d.countedTo = now
    const income = (this.incomes().reduce((n, i) => n + i.week, 0) / (7 * DAY)) * ms
    const rent = (BUILDINGS[d.tier].upkeep / DAY) * ms
    d.delivery += income
    d.rent += rent
    const day = this.day()
    day.income += income
    day.upkeep += rent
    for (const w of d.workers) this.live24(w, ms, now)
    if (this.watching) return this.changed(500)
    // Nobody is there to carry it in, or to hand out the pay.
    d.funds += d.delivery
    d.delivery = 0
    if (now >= d.payday.next) this.payAll()
    // Time alone is no reason to write the file: `countedTo` tells how much of it passed.
  }

  /** Tokens at the door go in the safe. */
  collect(): number {
    const n = this.data.delivery
    this.data.funds += n
    this.data.delivery = 0
    if (n) this.changed()
    return n
  }

  /** Take from the safe; what it can't cover is owed to the bank. */
  private take(n: number): void {
    const d = this.data
    const has = Math.min(n, Math.max(0, d.funds))
    d.funds -= has
    d.loan += n - has
  }

  /** Give somebody the wages they're owed. */
  pay(id: string): number {
    const w = this.worker(id)
    if (!w?.owed) return 0
    const n = w.owed
    this.take(n)
    this.settled.set(id, Date.now())
    w.owed = 0
    w.paid += n
    w.savings += n * SAVE_SHARE
    this.shopping(w)
    this.payday()
    this.changed()
    return n
  }

  /** The bills that aren't wages: what the manager and other sessions used, rent, and the loan. */
  payBills(): number {
    const d = this.data
    const bills = d.overhead + d.rent
    d.overhead = d.rent = 0
    this.take(bills)
    this.settled.set('', Date.now())
    const back = Math.min(d.loan, Math.max(0, d.funds))
    d.loan -= back
    d.funds -= back
    this.payday()
    this.changed()
    return bills + back
  }

  payAll(): number {
    let n = this.payBills()
    for (const w of this.data.workers) n += this.pay(w.id)
    return n
  }

  /** Once everything is settled, the next payday is due. What busy people earn meanwhile is for that one. */
  private payday(): void {
    const d = this.data
    const now = Date.now()
    const open = (id: string, n: number) => n > 100_000 && (this.settled.get(id) ?? 0) < d.payday.next
    if (now < d.payday.next || open('', d.overhead + d.rent) || d.workers.some((w) => open(w.id, w.owed))) return
    d.payday.next += Math.ceil((now - d.payday.next + 1) / d.payday.every) * d.payday.every
    this.news('pay', d.loan > 0 ? 'Everyone was paid, but the safe is empty: the studio is in debt' : 'Everyone was paid')
  }

  private spend(n: number, what: string): void {
    const d = this.data
    if (d.funds < n) throw new Error(`${what} costs ${Math.round(n / 1e5) / 10}M tokens. There’s ${Math.round(Math.max(0, d.funds) / 1e5) / 10}M in the safe.`)
    d.funds -= n
    this.day().shop += n
  }

  /* ---------- The studio ---------- */

  found(name: string): void {
    if (this.data.founded) return
    const now = Date.now()
    const recorded = Object.values(store.data.stats).flatMap((d) => Object.values(d)).reduce((n, s) => n + s.inputTokens + s.outputTokens + s.cacheReadTokens + s.cacheWriteTokens, 0)
    const week = this.incomes().reduce((n, i) => n + i.week, 0)
    this.data = {
      ...fresh(now), founded: now, name: clip(name.trim() || 'My studio', 24), weeks: this.data.weeks,
      // Everything the room's safe collected so far, or enough to get going.
      funds: Math.max(recorded, 60 * M, week / 7),
      items: STARTER.map((p) => ({ ...p, id: randomUUID().slice(0, 8) }))
    }
    this.news('money', `${this.data.name} opened its doors`)
    this.changed()
    this.flush()
  }

  /** Close the studio for good, with everything in it. */
  reset(): void {
    if ([...this.live.values()].some((l) => l.working)) throw new Error('Someone is still working. Wait until they’re done.')
    for (const w of this.data.workers) rmSync(this.thoughtsFile(w.id), { force: true })
    rmSync(this.thoughtsFile(MANAGER), { force: true })
    rmSync(this.file, { force: true })
    this.data = fresh(Date.now())
    this.live.clear()
    this.thoughts.clear()
    this.unsaved.clear()
    this.briefed.clear()
    this.changed()
    this.liveChanged()
  }

  change(patch: { name?: string; control?: 'auto' | 'manual'; payEvery?: number; ownDesks?: boolean; you?: LookSpec }): void {
    const d = this.data
    if (patch.name !== undefined) {
      if (!patch.name.trim()) throw new Error('Give the studio a name.')
      d.name = clip(patch.name.trim(), 24)
    }
    if (patch.control) d.control = patch.control
    if (patch.ownDesks !== undefined) d.ownDesks = patch.ownDesks
    if (patch.you) d.you = patch.you
    if (patch.payEvery) {
      const every = Math.max(15 * 60_000, Math.min(7 * DAY, patch.payEvery))
      d.payday = { every, next: Math.min(d.payday.next, Date.now() + every) }
    }
    this.changed()
  }

  /** The office is on screen (or not any more). */
  watch(on: boolean): void {
    if (this.watching === on) return
    this.watching = on
    if (!on) return this.tick()
    // The window has heard little while nobody was looking.
    if (this.liveTimer) clearTimeout(this.liveTimer)
    this.liveTimer = null
    this.liveChanged()
    this.tick()
    this.changed()
  }

  buy(p: Omit<Placed, 'id' | 'worker'>): Placed {
    const it = ITEM[p.item]
    if (!it || it.fixed) throw new Error('That isn’t for sale.')
    const d = this.data
    const why = cantPlace(p, d.items, d.tier)
    if (why) throw new Error(why)
    this.spend(it.price, it.name)
    const placed: Placed = { id: randomUUID().slice(0, 8), item: p.item, x: p.x, y: p.y, turn: p.turn, tint: p.tint }
    d.items.push(placed)
    this.changed()
    return placed
  }

  move(id: string, x: number, y: number, turn: number, tint?: number): void {
    const d = this.data
    const p = d.items.find((i) => i.id === id)
    if (!p) throw new Error('That isn’t there any more.')
    const why = cantPlace({ ...p, x, y, turn }, d.items, d.tier, id)
    if (why) throw new Error(why)
    Object.assign(p, { x, y, turn, tint: tint ?? p.tint })
    this.changed()
  }

  sell(id: string): void {
    const d = this.data
    const p = d.items.find((i) => i.id === id)
    if (!p || ITEM[p.item].fixed) throw new Error('That can’t be sold.')
    if (p.worker) throw new Error(`That’s ${this.worker(p.worker)?.name ?? 'somebody'}’s desk.`)
    d.items = d.items.filter((i) => i !== p)
    d.funds += ITEM[p.item].price * SELL
    this.day().shop -= ITEM[p.item].price * SELL
    this.changed()
  }

  /** Put up wallpaper or lay a floor, buying it first if need be. */
  decorate(what: 'wall' | 'floor', n: number): void {
    const d = this.data
    const [list, own] = what === 'wall' ? [WALLS, d.ownWalls] : [FLOORS, d.ownFloors]
    if (!list[n]) throw new Error('That isn’t for sale.')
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
    const from = floorOf(d.tier)
    const to = floorOf(++d.tier)
    for (const p of d.items) if (p.y === from.y && !['wall', 'floor'].includes(ITEM[p.item].kind)) p.y = to.y
    this.news('shop', `The studio moved up: ${next.name}`)
    this.changed()
  }

  /* ---------- People ---------- */

  private worker(id: string | null): Worker | undefined {
    return this.data.workers.find((w) => w.id === id)
  }

  private byAgent(name: unknown): Worker | undefined {
    return this.data.workers.find((w) => w.agents.includes(String(name)))
  }

  hire(c: Candidate, o: { model: string; effort: Effort }): string {
    const d = this.data
    const b = BUILDINGS[d.tier]
    if (!ROLE[c.role]) throw new Error('Pick a main skill.')
    const name = clip(c.name.trim(), 16)
    if (!name) throw new Error('Give them a name.')
    if (d.workers.length >= b.staff) throw new Error(`The ${b.name.toLowerCase()} has room for ${b.staff} people. Get a bigger building first.`)
    const free = d.items.find((i) => i.item === 'desk' && !i.worker)
    const at = free ? null : findSpot('desk', d.items, d.tier)
    if (!free && !at) throw new Error('There’s no room for another desk. Move something first.')
    this.spend(HIRE_FEE + (free ? 0 : ITEM.desk.price), free ? 'Hiring somebody' : 'Hiring somebody and their desk')
    const now = Date.now()
    const id = randomUUID().slice(0, 8)
    const w: Worker = {
      id, name, role: c.role, look: c.look, car: c.car, traits: c.traits, model: o.model, effort: o.effort, hiredAt: now, wish: rollWorkspace(c.seed, c.role, c.traits), ownDesign: false, bought: ['mug'], savings: 0,
      owed: 0, paid: 0, tokens: 0, jobs: 0, failed: 0, tools: 0, errors: 0, files: 0, added: 0, removed: 0, thoughts: 0, workMs: 0, papers: 0, lastWorkAt: now,
      hunger: 20 + (c.seed % 30), thirst: 20 + (c.seed % 40), energy: 95, fun: 70, feedback: [], agents: [this.newAgent(name, c.role)]
    }
    d.workers.push(w)
    if (free) free.worker = id
    else d.items.push({ id: randomUUID().slice(0, 8), item: 'desk', ...at!, turn: 0, tint: c.seed % 5, worker: id })
    this.news('hire', `${name} joined as ${roleName(c.role)}`, id)
    this.changed()
    if (d.ownDesks) void this.design(w, false)
    return id
  }

  /** A name for Claude Code to know them by. */
  private newAgent(name: string, role: string): string {
    const base = `${name.normalize('NFD').replace(/[^a-zA-Z0-9]+/g, '').toLowerCase() || 'worker'}-${role}`
    let n = base
    for (let i = 2; this.data.workers.some((w) => w.agents.includes(n)); i++) n = `${base}-${i}`
    return n
  }

  changeWorker(id: string, patch: Partial<Pick<Worker, 'name' | 'role' | 'model' | 'effort' | 'look' | 'car'>>): void {
    const w = this.worker(id)
    if (!w) throw new Error('They don’t work here any more.')
    const name = patch.name === undefined ? w.name : clip(patch.name.trim(), 16)
    const role = patch.role ?? w.role
    if (!name || !ROLE[role]) throw new Error('Give them a name and a main skill.')
    if (name !== w.name || role !== w.role) w.agents.push(this.newAgent(name, role))
    Object.assign(w, patch, { name, role })
    this.changed()
  }

  letGo(id: string): void {
    const w = this.worker(id)
    if (!w) return
    if (this.live.get(id)?.working) throw new Error(`${w.name} is in the middle of a job.`)
    this.pay(id)
    const d = this.data
    d.workers = d.workers.filter((x) => x !== w)
    for (const i of d.items) if (i.worker === id) delete i.worker
    this.live.delete(id)
    this.thoughts.delete(id)
    this.unsaved.delete(id)
    rmSync(this.thoughtsFile(id), { force: true })
    this.news('leave', `${w.name} left the studio`)
    this.changed()
    this.liveChanged()
  }

  /** Hunger and the rest, over the last `ms`. */
  private live24(w: Worker, ms: number, now: number): void {
    const l = this.live.get(w.id)
    const toward = (v: number, to: number, by: number) => (v < to ? Math.min(to, v + by) : Math.max(to, v - by))
    // A longer gap was Switchboard being closed, not a long day.
    let h = Math.min(ms, 5 * 60_000) / HOUR
    if (!l?.working && now - w.lastWorkAt > HOME_MS) {
      // At home they eat, sleep and play.
      h = ms / HOUR
      w.hunger = toward(w.hunger, 10, 90 * h)
      w.thirst = toward(w.thirst, 10, 120 * h)
      w.energy = toward(w.energy, 100, 45 * h)
      w.fun = toward(w.fun, 85, 60 * h)
      return
    }
    w.hunger = bound(w.hunger + 32 * h)
    w.thirst = bound(w.thirst + 60 * h)
    w.energy = bound(w.energy + (l?.working ? -(16 + 24 * (l.context ?? 0)) : 14) * h)
    w.fun = bound(w.fun - (l?.working ? 14 : 34) * h)
    if (this.watching) return
    if (w.hunger > 85) w.hunger = 20
    if (w.thirst > 85) w.thirst = 15
    if (w.fun < 15 && !l?.working) w.fun = 70
  }

  /** Something the view acted out: a coffee, lunch, a game. */
  did(id: string, gives: Partial<Record<'drink' | 'food' | 'fun' | 'rest' | 'chat' | 'calm', number>>): void {
    const w = this.worker(id)
    if (!w) return
    w.thirst = bound(w.thirst - (gives.drink ?? 0))
    w.hunger = bound(w.hunger - (gives.food ?? 0))
    w.energy = bound(w.energy + (gives.rest ?? 0) * 0.4 + (gives.calm ?? 0) * 0.15)
    w.fun = bound(w.fun + (gives.fun ?? 0) + (gives.chat ?? 0) * 0.6 + (gives.calm ?? 0) * 0.4)
    this.changed(400)
  }

  /** Workers buy the next pieces of the desk they want, from what they saved. */
  private shopping(w: Worker): void {
    for (const p of PIECES) {
      if (w.bought.includes(p)) continue
      if (w.savings < PIECE_PRICE[p]) return
      w.savings -= PIECE_PRICE[p]
      w.bought.push(p)
      this.news('desk', `${w.name} bought ${pieceName(p, w.wish)}`, w.id)
    }
    if (w.savings < REDECORATE) return
    w.savings -= REDECORATE
    if (this.data.ownDesks) void this.design(w, true)
    else w.wish = rollWorkspace(Date.now() % 1e9, w.role, w.traits)
    this.news('desk', `${w.name} is redoing their desk`, w.id)
  }

  /** Have Claude think up a worker's desk, in their voice. The dice's version stays if that fails. */
  private async design(w: Worker, again: boolean): Promise<void> {
    const claude = this.claudePath()
    const acc = this.accounts.pick()
    if (!claude || !acc || this.designing.has(w.id)) return
    this.designing.add(w.id)
    try {
      const { desk, usage } = await designDesk(claude, acc, w, again ? w.wish : null)
      const n = usage ? usage.input + usage.output + usage.cacheRead + usage.cacheWrite : 0
      if (usage) store.addStats(acc.id, { inputTokens: usage.input, outputTokens: usage.output, cacheReadTokens: usage.cacheRead, cacheWriteTokens: usage.cacheWrite })
      w.wish = desk
      w.ownDesign = true
      w.owed += n
      w.tokens += n
      this.day().wages += n
      this.news('desk', `${w.name} designed their own desk`, w.id)
      this.changed()
    } catch (e) {
      log({ kind: 'info', accountId: acc.id, summary: `${w.name} couldn’t design their desk (${(e as Error).message}); a random one will do` })
    } finally {
      this.designing.delete(w.id)
    }
  }

  /* ---------- Feedback ---------- */

  /**
   * Applaud or criticise somebody. If they're in the middle of a job it reaches them at their next
   * step. Either way it goes in their file, which they get with every job from now on.
   */
  feedback(id: string, kind: Feedback['kind'], text: string, jobId: string | null, redo = false): Feedback['reached'] {
    const d = this.data
    const w = this.worker(id)
    const file = w ?? (id === MANAGER ? d.manager : null)
    if (!file) throw new Error('They don’t work here any more.')
    text = clip(text.replace(/\s+/g, ' ').trim(), 1000)
    if (kind === 'criticism' && !text) throw new Error('Say what should be better, so they know how to improve.')
    const l = this.live.get(id)
    const job = d.jobs.find((j) => j.id === (jobId ?? l?.jobId)) ?? (w ? d.jobs.findLast((j) => j.worker === id) : undefined)
    // The manager's jobs are the sessions themselves.
    const now = !!l?.working && (w ? !jobId || jobId === l.jobId : d.sessions.includes(l.sessionId ?? ''))
    const f: Feedback = { id: randomUUID().slice(0, 8), at: Date.now(), kind, text, job: job?.title ?? '', jobId: w ? job?.id ?? null : l?.sessionId ?? null, doing: now ? l!.label : '', reached: now ? 'waiting' : redo ? 'redo' : 'next' }
    file.feedback.push(f)
    file.feedback.splice(0, file.feedback.length - 40)
    if (now) this.waiting.set(id, [...(this.waiting.get(id) ?? []), f])
    if (job) {
      if (kind === 'applause' && job.verdict !== 'applause') {
        const bonus = job.tokens * APPLAUSE_PAY
        d.funds += bonus
        this.day().clients += bonus
      }
      job.verdict = kind
    }
    if (w) {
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
    if (on) {
      d.sessions = [...d.sessions, sessionId].slice(-300)
      d.left = d.left.filter((s) => s !== sessionId)
    } else {
      d.sessions = d.sessions.filter((s) => s !== sessionId)
      d.left = [...d.left, sessionId].slice(-100)
    }
    this.changed()
  }

  /** Who works on a session's next message; null for just Claude. */
  team(sessionId: string): Team | null {
    const d = this.data
    if (!d.founded) return null
    return d.sessions.includes(sessionId) ? teamOf(d.workers) : d.left.includes(sessionId) ? LEFT : null
  }

  /** A CLI process started for this session and knows nothing yet. */
  joined(sessionId: string): void {
    this.briefed.delete(sessionId)
  }

  /** Claude Code asks what a hook has to say. */
  hook(sessionId: string, id: string, input: any): Record<string, unknown> {
    const d = this.data
    const add = (hookEventName: string, additionalContext: string) => (additionalContext ? { hookSpecificOutput: { hookEventName, additionalContext } } : {})
    const w = input.agent_type ? this.byAgent(input.agent_type) : undefined
    const size = Number(input.context_window?.context_window_size)
    if (size) for (const s of this.shifts.values()) if (s.sessionId === sessionId && (input.agent_id ? s.job?.agentId === input.agent_id : s.who === MANAGER)) s.window = size
    if (id === 'prompt' && !d.sessions.includes(sessionId)) {
      if (!d.left.includes(sessionId)) return {}
      d.left = d.left.filter((s) => s !== sessionId)
      this.save()
      return add('UserPromptSubmit', GOODBYE)
    }
    if (id === 'prompt') {
      const key = teamOf(d.workers).key
      const full = this.briefed.get(sessionId) !== key
      this.briefed.set(sessionId, key)
      return add('UserPromptSubmit', brief({ studio: d.name, workers: d.workers, live: (x) => this.live.get(x), jobs: d.jobs, sessionId, full, notes: d.manager.feedback.slice(-6) }))
    }
    if (id === 'before' && !input.agent_id) {
      const why = notYourJob(String(input.tool_name), input.tool_input, d.workers)
      return why ? { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: why } } : {}
    }
    if (id === 'after' && !input.agent_id) return add('PostToolUse', atTheDesk(this.handOver(MANAGER, sessionId)))
    if (!w) return {}
    if (id === 'start') return add('SubagentStart', personnelFile(w, d.workers.filter((o) => o !== w)))
    if (id === 'after') {
      const list = this.handOver(w.id)
      if (list.length) log({ kind: 'info', sessionId, summary: `Office: told ${w.name} what you think of their work` })
      return add('PostToolUse', atTheDesk(list))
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

  /** The conversation was summarised, and with it what the manager knew about the team. */
  compacted(sessionId: string): void {
    this.briefed.delete(sessionId)
  }

  private at(id: string): Live {
    let l = this.live.get(id)
    if (!l) this.live.set(id, (l = { ...NOBODY }))
    return l
  }

  /** An agent started, moved on or finished. */
  run(sessionId: string, a: AgentRun, input?: any): void {
    if (!this.data.founded) return
    let s = this.shifts.get(a.toolUseId)
    if (!s) {
      const w = this.byAgent(a.type)
      if (!w || a.status !== 'running') return
      const job: Job = {
        id: a.toolUseId, worker: w.id, who: w.name, sessionId, agentId: a.taskId, title: clip(a.description, 90), brief: clip(String(input?.prompt ?? ''), 6000), status: 'running', startedAt: Date.now(), endedAt: null,
        tokens: 0, tools: 0, errors: 0, rounds: 1, files: [], report: '', verdict: null, context: null
      }
      s = { who: w.id, sessionId, job, text: '', calls: new Map(), startedAt: job.startedAt, tokens: 0, window: M }
      this.shifts.set(a.toolUseId, s)
      this.data.jobs.push(job)
      this.data.jobs.splice(0, this.data.jobs.length - KEEP_JOBS)
      this.begin(s)
    }
    const job = s.job!
    job.agentId = a.taskId ?? job.agentId
    if (a.status === 'running' && job.status !== 'running') {
      Object.assign(job, { status: 'running', endedAt: null, rounds: job.rounds + 1 })
      Object.assign(s, { startedAt: Date.now(), tokens: 0, text: '' })
      this.begin(s)
    } else if (a.status !== 'running' && job.status === 'running') this.finish(s, a.status === 'completed' ? 'done' : a.status)
  }

  private begin(s: Shift): void {
    const w = this.worker(s.who)
    const job = s.job!
    if (!w) return
    w.lastWorkAt = Date.now()
    const l = this.at(w.id)
    const screen: Screen = { kind: 'talk', title: job.rounds > 1 ? 'One more thing' : 'New job', lines: [job.title, '', ...job.brief.split('\n').slice(0, 40)].map((x) => clip(x, 200)), image: null, at: Date.now() }
    Object.assign(l, { working: true, jobId: job.id, job: job.title, sessionId: s.sessionId, since: s.startedAt, doing: 'think', label: 'Reading the job', screens: [screen, ...l.screens].slice(0, 3), context: null, tokens: job.tokens })
    this.changed()
    this.liveChanged()
  }

  private finish(s: Shift, status: JobStatus): void {
    const job = s.job!
    const w = this.worker(s.who)
    const now = Date.now()
    Object.assign(job, { status, endedAt: now, report: clip(s.text || job.report, 12000) })
    if (w) {
      w.lastWorkAt = now
      w.workMs += now - s.startedAt
      if (status === 'done') {
        w.jobs++
        const pay = s.tokens * JOB_PAY
        this.data.funds += pay
        this.day().clients += pay
      } else if (status === 'failed') w.failed++
      this.news('job', status === 'done' ? `${w.name} finished “${job.title}”` : `${w.name} stopped at “${job.title}”`, w.id)
      const l = this.at(w.id)
      job.context = l.jobId === job.id ? l.context : job.context
      const other = [...this.shifts.values()].findLast((x) => x.who === w.id && x.job?.status === 'running')
      if (other) Object.assign(l, { jobId: other.job!.id, job: other.job!.title, sessionId: other.sessionId, since: other.startedAt })
      else Object.assign(l, { working: false, doing: 'idle', label: '', asking: false })
      // What didn't reach them in time is in their file for the next job.
      if (!other) for (const f of this.waiting.get(w.id) ?? []) f.reached = 'next'
      if (!other) this.waiting.delete(w.id)
    }
    // Follow-ups find the job by the same id, so keep recent ones.
    for (const [id, x] of this.shifts) {
      if (this.shifts.size <= 60) break
      if (x.job && x.job.status !== 'running') this.shifts.delete(id)
    }
    this.changed()
    this.liveChanged()
  }

  /** The manager's desk: Claude itself, in whichever session is busy. */
  private front(sessionId: string): Shift {
    const key = `front ${sessionId}`
    let s = this.shifts.get(key)
    if (!s) this.shifts.set(key, (s = { who: MANAGER, sessionId, job: null, text: '', calls: new Map(), startedAt: Date.now(), tokens: 0, window: M }))
    return s
  }

  /** A message in a session, or inside an agent. */
  item(sessionId: string, item: TranscriptItem, agent?: string): void {
    if (!this.data.founded || item.role === 'notice') return
    const s = agent ? this.shifts.get(agent) : this.front(sessionId)
    if (!s) return
    const l = this.at(s.who)
    for (const b of item.blocks) {
      if (b.kind === 'thinking') {
        this.think(s, l, b.text)
        Object.assign(l, { doing: 'think', label: 'Thinking' })
      } else if (b.kind === 'text' && item.role === 'assistant') {
        // Words before the next step are a note to themselves; the last ones are the report.
        if (s.text) this.think(s, l, s.text)
        s.text = b.text
        Object.assign(l, { doing: 'talk', label: s.who === MANAGER ? 'Talking to you' : 'Writing the report' })
        this.show(l, { kind: 'talk', title: s.who === MANAGER ? 'Reply' : 'Report', lines: b.text.split('\n'), image: null, at: Date.now() })
      } else if (b.kind === 'tool_use') this.uses(s, l, b.id, b.name, b.input)
      else if (b.kind === 'tool_result') this.gets(s, l, b.toolUseId, b.content, b.isError, b.media?.at(-1)?.kind === 'image' ? b.media.at(-1)!.src : null)
      else if (item.role === 'user' && b.kind === 'text' && s.who === MANAGER) {
        s.text = ''
        this.show(l, { kind: 'talk', title: 'From you', lines: b.text.split('\n'), image: null, at: Date.now() })
      }
    }
    if (s.job) l.jobId = s.job.id
    this.liveChanged()
  }

  private think(s: Shift, l: Live, text: string): void {
    const t = text.trim()
    if (!t) return
    const now = Date.now()
    const file = this.worker(s.who) ?? this.data.manager
    const list = this.thoughtsOf(s.who)
    list.push({ at: now, text: clip(t, 6000), jobId: s.job?.id ?? s.sessionId, job: s.job?.title ?? 'Running the studio', then: '' })
    list.splice(0, list.length - KEEP_THOUGHTS)
    this.unsaved.add(s.who)
    file.thoughts++
    file.papers++
    l.thought = clip(t, 400)
    l.thoughtAt = now
    this.changed(1000)
  }

  thoughtsOf(id: string): Thought[] {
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

  /** Papers go in the filing cabinet. The report still has them. */
  filePapers(id: string): void {
    const file = this.worker(id) ?? this.data.manager
    file.papers = 0
    this.changed()
  }

  private uses(s: Shift, l: Live, id: string, name: string, input: any): void {
    if (s.text) this.think(s, l, s.text)
    s.text = ''
    s.calls.set(id, { name, input })
    const { doing, label: plain } = doingOf(name, input)
    const label = AGENT_TOOLS.has(name) ? `Giving out a job: ${input?.description ?? ''}` : plain
    const last = this.thoughts.get(s.who)?.at(-1)
    if (last && !last.then && Date.now() - last.at < 10 * 60_000) last.then = clip(label, 160)
    Object.assign(l, { doing, label: clip(label, 160) })
    this.show(l, screenFor(doing, name, input))
    if (s.job) s.job.tools++
    const w = this.worker(s.who)
    if (w) w.tools++
  }

  private gets(s: Shift, l: Live, id: string, content: string, failed: boolean, image: string | null): void {
    const c = s.calls.get(id)
    s.calls.delete(id)
    if (!c) return
    const w = this.worker(s.who)
    if (failed) {
      if (s.job) s.job.errors++
      if (w) w.errors++
    }
    const { doing } = doingOf(c.name, c.input)
    if (image) this.show(l, { kind: 'look', title: basename(toolSummary(c.name, c.input)) || 'Screenshot', lines: [], image, at: Date.now() })
    else if (doing !== 'write' && doing !== 'plan') {
      const first = screenFor(doing, c.name, c.input)
      const out = content.split('\n').map((x) => (doing === 'read' ? x.replace(/^\s*\d+[\t→]/, '') : x))
      this.show(l, { ...first, lines: [...first.lines, ...(failed ? ['! ' + out[0], ...out.slice(1)] : out)] })
    }
    if (failed || !EDIT_TOOLS.has(c.name) || !s.job) return
    const path = String(c.input?.file_path ?? c.input?.notebook_path ?? '')
    if (!path) return
    const parts = editLines(c.name, c.input)
    const added = parts.reduce((n, p) => n + p.added.length, 0)
    const removed = parts.reduce((n, p) => n + p.removed.length, 0)
    let f = s.job.files.find((x) => x.path === path)
    if (!f) {
      s.job.files.push((f = { path, added: 0, removed: 0, edits: 0 }))
      if (w) w.files++
    }
    f.added += added
    f.removed += removed
    f.edits++
    if (w) {
      w.added += added
      w.removed += removed
    }
    this.changed(1000)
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
    const total = (u.input_tokens ?? 0) + (u.output_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0)
    const more = total - (this.counted.get(messageId) ?? 0)
    if (more <= 0) return
    this.counted.set(messageId, total)
    if (this.counted.size > 6000) for (const k of [...this.counted.keys()].slice(0, 3000)) this.counted.delete(k)
    const s = agent ? this.shifts.get(agent) : this.front(sessionId)
    const w = s && this.worker(s.who)
    if (s) this.at(s.who).context = Math.min(1, total / s.window)
    if (w && s?.job) {
      w.owed += more
      w.tokens += more
      w.energy = bound(w.energy - more / (3 * M))
      s.job.tokens += more
      s.tokens += more
      this.at(w.id).tokens = s.job.tokens
      this.day().wages += more
    } else {
      d.overhead += more
      if (!agent) d.manager.tokens += more
      this.day().overhead += more
    }
    this.changed(700)
    this.liveChanged()
  }

  /** What a session is up to: whether the manager works, and who waits for an answer. */
  runtime(rt: SessionRuntime): void {
    if (!this.data.founded) return
    const working = ['starting', 'running', 'waiting'].includes(rt.status)
    const was = this.busy.has(rt.sessionId)
    const l = this.at(MANAGER)
    const before = JSON.stringify([l.working, l.asking, l.sessionId])
    if (working) {
      this.busy.add(rt.sessionId)
      if (!was) Object.assign(l, { since: Date.now(), doing: 'think', label: 'Reading your message' })
    } else {
      this.busy.delete(rt.sessionId)
      if (was) this.data.manager.jobs++
    }
    l.working = this.busy.size > 0
    l.sessionId = working ? rt.sessionId : l.working ? [...this.busy][this.busy.size - 1] : l.sessionId
    if (!l.working) {
      Object.assign(l, { doing: 'idle', label: '' })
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
    this.flush()
  }

  /** The name Claude Code knows a worker by. */
  agentOf(id: string): string | null {
    const w = this.worker(id)
    return w ? agentName(w) : null
  }
}

/** What a tool call puts on the monitor. */
function screenFor(kind: Doing, name: string, input: any): Screen {
  const at = Date.now()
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

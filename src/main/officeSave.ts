// What an office keeps on disk, and how files from older versions become today's.
import { asBudget, asHelpers, asIdeas, asLife } from './officeCheck'
import { wholeExtras } from './officeExtras'
import { asMarks, type SavedMark } from './officeMarks'
import { asStaff, freshStaff } from './officeStaff'
import type { Arranged } from '../shared/arrange'
import { BUDGET } from '../shared/budget'
import type { Gift } from '../shared/gifts'
import { LEGENDS } from '../shared/legends'
import { asStart } from '../shared/startLoan'
import {
  bondKey, CARS, CHAT_KINDS, CLAUDES_DESK, claudesTaste, dice, fairRate, findSpot, firstCar, managerRate, MAX_AWARDS, meet, NINE_TO_FIVE, NO_MODS, NOTES, PAYDAY, PIECES, PLAIN, rollLook, rollWorkspace, YOU,
  type CarSpec, type Job, type Manager, type OfficeState, type Own, type Placed, type RepoEdit, type Worker
} from '../shared/office'

/** `path` is the whole one. `title`: the job's. */
export interface SavedEdit extends RepoEdit {
  path: string
  title: string
}

/** The way back from the last plan that was applied: where everything stood before. */
export interface Undo extends Arranged {
  before: Pick<Placed, 'id' | 'x' | 'y' | 'turn'>[]
  /** Wallpaper and floor, if it changed them. */
  papers?: { what: 'wall' | 'floor'; n: number; was: number; cost: number; bought: boolean }[]
}
/** What its wallpaper and floor cost. */
export const papersOf = (u: Undo): number => (u.papers ?? []).reduce((n, p) => n + p.cost, 0)

export interface Saved extends Omit<OfficeState, 'id' | 'arranged' | 'clock' | 'gifts' | 'paced'> {
  version: 2
  /** Pay, rent and people's needs are worked out up to here. */
  countedTo: number
  /** Sessions whose tokens from before this office are in the safe already. */
  seen: string[]
  /** Sessions taken away from the team whose Claude hasn't been told yet. */
  left: string[]
  /** What everybody did in this hour, for the employee of the hour. */
  hour: { at: number; by: Record<string, { changes: number; applause: number; tokens: number }> }
  /** What everybody changed, oldest first (see officeRepo.ts). */
  edits: SavedEdit[]
  /** Who changed a file, where there's no more to say (see officeMarks.ts). */
  marks: SavedMark[]
  /** Transcripts from before 0.5.1 were looked through for files that commands changed. */
  lookedBack: boolean
  undo: Undo | null
  /** Presents under the tree and the ones people got, oldest first. `years`: when the team gave the player theirs. */
  gifts: { years: number[]; list: Gift[] }
}

export const KEEP_NOTES = 40
export const KEEP_CHAT = 100
export const KEEP_GIFTS = 200

const HOUR = 3_600_000
/** Money was worth this much less before version 2. */
const OLD_SCALE = 50
export const hourOf = (t: number): number => Math.floor(t / HOUR) * HOUR

const pebble = (color: number): CarSpec => ({ kind: 'hatch', color, extra: 'none', model: 'pebble', mods: NO_MODS })
const newManager = (): Manager => ({ feedback: [], papers: 0, filed: 0, thoughts: 0, tokens: 0, jobs: 0, savings: 0, rate: managerRate({ jobs: 0 }), owed: 0, ahead: 0, paid: 0, wish: { ...CLAUDES_DESK, toys: [] }, bought: ['mug'], car: pebble(5), pay: null, kept: [], shelf: [], garage: [], boughtAt: 0, carAt: 0 })

export function fresh(now: number): Saved {
  return {
    version: 2, founded: 0, name: '', funds: 0, delivery: 0, level: 0, earned: 0, incomeAt: now + PAYDAY, rent: 0, rentAhead: 0, loan: 0, payday: { every: PAYDAY, next: now + PAYDAY }, hours: NINE_TO_FIVE, control: 'auto', tier: 0, wall: 0, floor: 0, ownWalls: [0], ownFloors: [0],
    items: [], workers: [], hired: 0, you: { ...rollLook(dice(1)), hair: 0, style: 'short', skin: 0, outfit: 'overalls', top: 0, pants: 0, hat: 'none', hatColor: 0, glasses: false, beard: false }, mine: { wish: PLAIN, bought: [], car: pebble(1) },
    manager: newManager(), jobs: [], news: [], days: {}, ownDesks: true, budget: BUDGET, ideas: 'ask', sessions: [], countedTo: now, seen: [], left: [], hour: { at: hourOf(now), by: {} },
    notes: [], bonds: {}, chat: [], network: { router: false, switch: false, wired: [] }, legends: [], edits: [], marks: [], lookedBack: true, undo: null, gifts: { years: [], list: [] }, staff: freshStaff()
  }
}

const seedOf = (id: string): number => [...id].reduce((n, c) => (Math.imul(n, 31) + c.charCodeAt(0)) >>> 0, 7)

/** A car with everything today's cars have. */
export const wholeCar = (c: CarSpec): CarSpec => ({ ...c, model: CARS.some((m) => m.id === c.model) ? c.model : CARS.find((m) => m.kind === c.kind)?.id ?? 'pebble', mods: { ...NO_MODS, ...c.mods } })

/** A worker from an older file, with what they're missing. */
function wholeWorker(w: Worker, old: boolean): Worker {
  const seed = seedOf(w.id)
  const full: Worker = {
    ...w,
    car: wholeCar(w.car ?? firstCar(dice(seed))),
    wish: { ...rollWorkspace(seed, w.role, w.traits ?? []), ...w.wish },
    ahead: w.ahead ?? 0, raise: w.raise ?? null, askedAt: w.askedAt ?? 0, askedWon: w.askedWon ?? 0, morale: w.morale ?? null, awards: (w.awards ?? []).slice(-MAX_AWARDS), won: w.won ?? 0, filed: w.filed ?? 0,
    // What they've worked with wasn't written down: a guess from the files they changed.
    range: w.range ?? Array.from({ length: Math.min(6, Math.floor((w.files ?? 0) / 8)) }, (_, i) => `before ${i + 1}`)
  }
  if (old) Object.assign(full, { owed: 0, savings: Math.round((w.savings ?? 0) / OLD_SCALE) })
  // Everybody starts the new pay system at a fair rate, with a day before anybody asks for more.
  if (typeof w.rate !== 'number') Object.assign(full, { rate: fairRate(full), askedAt: Date.now() })
  return full
}

const whole = (o: Partial<Own> | undefined, or: Own): Own => ({ wish: { ...or.wish, ...o?.wish }, bought: o?.bought ?? or.bought, car: wholeCar(o?.car ?? or.car) })

/**
 * Until 0.4.0 the player chose Claude's things. What isn't as Claude would have it must be the player's
 * choice, and stays. Before version 2, Claude had all of it from the start.
 */
function wholeManager(raw: any, or: Manager, old: boolean): Manager {
  const m: Manager = { ...or, ...raw, ...whole(raw, { ...or, wish: CLAUDES_DESK }) }
  if (old) Object.assign(m, { rate: managerRate(m), bought: [...PIECES] })
  if (Array.isArray(raw?.kept)) return m
  // They're bought one by one now.
  if (!m.bought.includes('toys')) m.wish = { ...m.wish, toys: [] }
  return { ...m, kept: [...m.bought.filter((p) => !claudesTaste(m, p)), ...(m.car.model !== or.car.model || JSON.stringify(m.car.mods) !== JSON.stringify(NO_MODS) ? ['car' as const] : [])] }
}

/** What came with round two: the network, and what people tell each other. Whatever doesn't fit any more goes. */
function together(raw: any): Pick<Saved, 'items' | 'notes' | 'bonds' | 'chat' | 'network' | 'legends' | 'edits' | 'gifts'> {
  meet(raw.items ?? [])
  const items = withBasics(raw.items ?? [], raw.tier ?? 0)
  const people = new Set((raw.workers ?? []).map((w: Worker) => w.id))
  const list = (v: unknown): any[] => (Array.isArray(v) ? v : [])
  const wired = list(raw.network?.wired).filter((id) => items.some((i) => i.id === id && i.item === 'desk'))
  return {
    items,
    notes: list(raw.notes).slice(-KEEP_NOTES),
    bonds: Object.fromEntries(Object.entries(raw.bonds ?? {}).filter(([k]) => { const [a, b] = k.split('|'); return people.has(a) && people.has(b) && k === bondKey(a, b) })) as Saved['bonds'],
    chat: list(raw.chat).filter((m) => CHAT_KINDS.includes(m?.kind)).slice(-KEEP_CHAT),
    network: { router: raw.network?.router === true, switch: raw.network?.switch === true, wired },
    legends: [...new Set([...list(raw.legends), ...(raw.workers ?? []).map((w: Worker) => w.legend)])].filter((id) => LEGENDS.some((l) => l.id === id)),
    gifts: { years: list(raw.gifts?.years), list: list(raw.gifts?.list) },
    edits: list(raw.edits).length ? raw.edits : list(raw.jobs).flatMap(editsBefore)
  }
}

/** What every studio has, once there's room for it: a network rack, a desk for the player, and the cabinet for everybody's notes. */
export const withBasics = (items: Saved['items'], tier: number): Saved['items'] => withNotes(withDesk(withRack(items, tier), tier), tier)

function withNotes(items: Saved['items'], tier: number): Saved['items'] {
  if (!items.length || items.some((i) => i.id === NOTES)) return items
  const at = findSpot('cabinet', items, tier)
  return at ? [...items, { id: NOTES, item: 'cabinet', ...at, turn: 0, tint: 0 }] : items
}

function withRack(items: Saved['items'], tier: number): Saved['items'] {
  if (!items.length || items.some((i) => i.item === 'network')) return items
  const at = findSpot('network', items, tier)
  return at ? [...items, { id: 'network', item: 'network', ...at, turn: 0, tint: 0 }] : items
}

function withDesk(items: Saved['items'], tier: number): Saved['items'] {
  if (!items.length || items.some((i) => i.worker === YOU)) return items
  const at = findSpot('desk', items, tier)
  return at ? [...items, { id: 'your-desk', item: 'desk', ...at, turn: 0, tint: 0, worker: YOU }] : items
}

/** Jobs from before single edits were written down say what they changed in each file. */
const editsBefore = (j: Job): SavedEdit[] => (j.files ?? []).map((f) => ({ at: j.endedAt ?? j.startedAt, who: j.worker, name: j.who, commit: j.id, title: j.title, path: f.path, added: f.added, removed: f.removed }))

/**
 * Today's office from whatever a file holds. Before version 2, the plan's allowance was the income
 * and the tokens used were the wages, all at fifty times today's prices. The money in the safe
 * stays, with what was on its way to it. What was owed for tokens goes: they don't cost anything now.
 * `sessions`: the ones that exist already. The old safe had all of their tokens in it.
 */
export function asSaved(raw: any, now: number, sessions: string[]): Saved {
  const base = fresh(now)
  const old = raw.version !== 2
  const { overhead: _o, weeks: _w, incomes: _i, sign: _s, front: _f, lot: _l, pets: _p, start: _st, favourites: _v, plaques: _q, ...kept } = raw
  const d: Saved = {
    ...base, ...kept, version: 2,
    workers: (raw.workers ?? []).map((w: Worker) => wholeWorker(w, old)),
    jobs: (raw.jobs ?? []).map((j: Job) => ({ ...j, models: j.models ?? [], images: j.images ?? [] })),
    ...together(raw), ...wholeExtras(raw), marks: asMarks(raw.marks), lookedBack: raw.lookedBack === true,
    budget: asBudget(raw.budget), ideas: asIdeas(raw.ideas), helpers: asHelpers(raw.helpers), life: raw.life === undefined ? undefined : asLife(raw.life), ...(asStart(raw.start) && { start: asStart(raw.start) }),
    staff: asStaff(raw, (w) => wholeWorker(w, false)),
    mine: whole(raw.mine, base.mine),
    manager: wholeManager(raw.manager, base.manager, old)
  }
  if (!old) return d
  const every = !raw.payday || raw.payday.every === HOUR ? PAYDAY : raw.payday.every
  return {
    ...d,
    funds: (raw.funds ?? 0) + (raw.delivery ?? 0), delivery: 0, rent: 0, loan: 0, hired: d.workers.length || (raw.jobs?.length ? 1 : 0),
    payday: { every, next: now + every }, incomeAt: now + every,
    seen: [...new Set([...sessions, ...(raw.sessions ?? [])])]
  }
}

/** The job board: what hangs on it, turning it over, the drawer below it, and who does all that. */
import { MANAGER, YOU, type Job } from '../../../shared/office'
import { winnerOf } from './awards'
import { bossLife } from './boss'
import { pick } from './chance'
import { give } from './errands'
import { AWARDS, BOARD, fill } from './lines'
import type { Actor, OfficeSim, Script } from './sim'
import { readFor } from './talk'
import { goTo } from './use'
import { T } from './world'

export type Side = 'jobs' | 'awards'
/** A page of the board's panel. */
export type Page = Side | 'drawer' | 'news'

/** Cards there's room for. */
export const SLOTS = 15
/** How long it takes to turn it over, in seconds. */
export const TURN = 1.25
/** After this many seconds without anybody free for it, a card is put away and an award is up without the walk. */
const ENOUGH = 150

/**
 * What's true comes from the studio: running jobs hang on the board, all others are in its drawer, and the award
 * goes to who won last. This only remembers what somebody in the picture still has to do about it.
 */
export interface Board {
  /** How often it was turned over: with an even number the jobs are in front. */
  turns: number
  /** Which job hangs where. */
  slots: (string | null)[]
  /** Jobs that were still going the last time anything changed. */
  going: Set<string>
  /** Finished jobs whose cards are still up: which → since when. */
  done: Map<string, number>
  /** The award that hangs there, and since when a newer one waits to be put up. */
  pinned: { id: string; at: number; won: number } | null
  due: number | null
  /** The player tries again after this. */
  retry: number
  /** Who's putting cards away, whose card they have in hand, and who's putting up an award. */
  filing: string | null
  card: string | null
  pinning: string | null
  /** Somebody has the drawer open. */
  open: boolean
  /** The side the player asked for, on their way to it. */
  want: Side | null
  /** The page its panel opens with, and how the panel hears about another one while it's open. */
  page: Page
  onPage: ((p: Page) => void) | null
}

export const newBoard = (): Board => ({
  turns: 0, slots: Array(SLOTS).fill(null), going: new Set(), done: new Map(), pinned: null, due: null, retry: 0, filing: null, card: null, pinning: null, open: false, want: null, page: 'jobs', onPage: null
})

export const sideOf = (s: OfficeSim): Side => (s.board.turns % 2 ? 'awards' : 'jobs')
export const turning = (s: OfficeSim): boolean => s.scene.flip !== s.board.turns
/** Nobody stands at it to look at something. */
const free = (s: OfficeSim): boolean => { const p = s.items('board')[0]; return !!p && !s.taken.has(`${p.id}:0`) }

/* ---------- What hangs on it ---------- */

/** Look at what changed. The first time everything is where it belongs already. */
export function noticeBoard(s: OfficeSim, first: boolean): void {
  const b = s.board
  const show = !first && s.items('board').length > 0
  const going = new Set(s.state.jobs.filter((j) => j.status === 'running').map((j) => j.id))
  for (const id of b.going) if (show && !going.has(id) && !b.done.has(id)) b.done.set(id, s.t)
  b.going = going
  const w = winnerOf(s.state.workers)
  const last = w?.awards[w.awards.length - 1]
  if (w && last && show && last.at > (b.pinned?.at ?? 0)) {
    if (b.due === null) {
      b.due = s.t
      const you = s.actors.get(YOU)
      if (you && s.auto && !you.carry && !you.mate && !s.asked && free(s)) { s.safeDoor = 0; s.run(you, bossLife(s, you)) }
    }
  } else hang(s)
  arrange(s)
}

/** The award that's true now is the one on the board. */
function hang(s: OfficeSim): void {
  const w = winnerOf(s.state.workers)
  s.board.pinned = w && { id: w.id, at: w.awards[w.awards.length - 1].at, won: w.won }
  s.board.due = null
}

/** Every card keeps its place for as long as it hangs there. */
function arrange(s: OfficeSim): void {
  const b = s.board
  const jobs = new Map(s.state.jobs.map((j) => [j.id, j]))
  for (const id of [...b.done.keys()]) if (b.going.has(id) || !jobs.has(id)) b.done.delete(id)
  b.slots = b.slots.map((id) => (id && (b.going.has(id) || b.done.has(id)) ? id : null))
  for (const id of [...b.going, ...b.done.keys()]) {
    if (b.slots.includes(id)) continue
    let i = b.slots.indexOf(null)
    // On a full board, work that's still going matters more.
    if (i < 0 && b.going.has(id)) { i = b.slots.findIndex((x) => x && b.done.has(x)); if (i >= 0) b.done.delete(b.slots[i]!) }
    if (i >= 0) b.slots[i] = id
    else b.done.delete(id)
  }
  s.scene.cards = b.slots.map((id): Job | null => (id && jobs.get(id)) || null)
  const w = b.pinned && s.workerOf(b.pinned.id)
  s.scene.award = w ? { look: w.look, won: b.pinned!.won } : null
}

/* ---------- Who does it ---------- */

/** Every second: find somebody for what's left to do. */
export function tendBoard(s: OfficeSim): void {
  const b = s.board
  if (b.due === null && !b.done.size) return
  const none = !s.items('board').length
  if (b.due !== null && !b.pinning) {
    const waits = s.t - b.due
    if (none || waits > ENOUGH) { hang(s); arrange(s) }
    // The player puts it up in auto mode, unless they're busy for long.
    else if (!s.auto || waits > 40) ask(s, 'pin', pinUp, null, winnerOf(s.state.workers)?.id)
  }
  if (b.done.size && !b.filing) {
    const [id, since] = [...b.done][0]
    if (none || s.t - since > ENOUGH) { b.done.clear(); arrange(s) }
    else if (s.t - since > 2) ask(s, 'file', putAway, s.state.jobs.find((j) => j.id === id)?.worker ?? null)
  }
}

/** Send whoever fits best: `first` if they can, and never `not`. */
function ask(s: OfficeSim, chore: 'pin' | 'file', go: (s: OfficeSim, a: Actor) => Script, first: string | null, not?: string): void {
  if (!free(s) || s.errands.some((e) => e.chore === chore && e.until > Date.now())) return
  let best: Actor | null = null
  let least = Infinity
  for (const a of s.actors.values()) {
    if (a.id === not || a.where !== 'here' || a.gone || a.fresh || a.carry || a.mate || (a.kind !== 'worker' && (a.kind !== 'manager' || a.working)) || s.liveOf(a.id).asking) continue
    const cost = (a.id === first ? -1.5 : 0) + (a.open ? 0 : a.working && a.sitting ? 1 : 4) + (a.kind === 'manager' ? 1.5 : 0) + Math.random()
    if (cost < least) { least = cost; best = a }
  }
  if (!best) return
  if (best.id === MANAGER) s.run(best, go(s, best))
  else give(s, { who: best.id, chore, until: Date.now() + 20_000, atWork: true, ready: () => free(s), go })
}

/** Whether the player has an award to put up. */
export const awardWaits = (s: OfficeSim): boolean => s.board.due !== null && !s.board.pinning && s.t >= s.board.retry && free(s)

/* ---------- At the board ---------- */

/** Turn it over by hand, unless that side is in front already. They stand at it. */
export function* turnTo(s: OfficeSim, a: Actor, side: Side): Script {
  while (turning(s)) yield
  if (sideOf(s) === side) return
  if (!a.say && Math.random() < 0.25) {
    // Said before, so that no bubble is in front of it while it turns.
    const text = pick(BOARD.turn)
    s.say(a, text, readFor(text))
    yield* s.hold(a, readFor(text) + 0.1, 'one')
    if (turning(s) || sideOf(s) === side) { yield* turnTo(s, a, side); return }
  }
  s.board.turns++
  while (turning(s)) { a.arms = s.scene.flip % 1 < 0.45 ? 'one' : 'up'; yield }
  a.arms = 'down'
}

/** Walk there to see one side of it. */
export function* seeSide(s: OfficeSim, a: Actor, side: Side): Script {
  const p = s.items('board')[0]
  if (p && (yield* s.walkUp(a, () => { const q = s.item(p.id); return q ? s.beside(q, a) : null }, true))) yield* turnTo(s, a, side)
}

/** Take the cards of finished jobs off the board, and drop them in the drawer. */
export function* putAway(s: OfficeSim, a: Actor): Script {
  const b = s.board
  const p = s.items('board')[0]
  if (!p || b.filing) return
  b.filing = a.id
  a.up = 'Tidying up the job board'
  try {
    if (!(yield* goTo(s, a, p, 0, true))) return
    yield* turnTo(s, a, 'jobs')
    let title = ''
    while (b.done.size) {
      yield* s.hold(a, 0.45, 'up')
      const id = [...b.done.keys()][0]
      // Somebody may be at it again by now.
      if (!id) break
      const job = s.state.jobs.find((j) => j.id === id)
      title = job?.title ?? ''
      b.done.delete(id)
      arrange(s)
      b.card = job?.worker ?? null
      a.carry = 'card'
      yield* s.hold(a, 0.3, 'one')
    }
    if (!a.carry) return
    a.up = 'Putting a finished job in the drawer'
    b.open = true
    yield* s.hold(a, 0.4, 'one')
    a.low = true
    yield* s.hold(a, 0.7, ['one', 'type0'], 3)
    a.carry = null
    yield* s.hold(a, 0.4, 'type0')
    b.open = false
    a.low = false
    const text = fill(pick(BOARD.drawer), { job: title || 'this one' })
    s.say(a, text, readFor(text))
    yield* s.hold(a, 0.9)
  } finally {
    // Whatever came up, a card that's off the board is in the drawer.
    if (a.carry === 'card') a.carry = null
    Object.assign(b, { filing: null, card: null, open: false })
    a.low = false
  }
}

/** Put up the award of whoever just became employee of the hour. */
export function* pinUp(s: OfficeSim, a: Actor): Script {
  const b = s.board
  const p = s.items('board')[0]
  if (!p || b.due === null || b.pinning) return
  b.pinning = a.id
  a.carry = 'award'
  a.up = 'Putting up the award'
  try {
    if (!(yield* goTo(s, a, p))) return
    yield* turnTo(s, a, 'awards')
    yield* s.hold(a, 1.3, ['up', 'one'], 3)
    hang(s)
    arrange(s)
    a.carry = null
    const q = s.item(p.id) ?? p
    s.puff({ x: q.x * T + 24, y: q.y * T + 16 }, 'star', 4)
    const text = fill(pick(AWARDS.pinUp), { other: b.pinned ? s.workerOf(b.pinned.id)?.name : undefined })
    s.say(a, text, readFor(text))
    yield* s.hold(a, readFor(text))
  } finally {
    if (a.carry === 'award') a.carry = null
    b.pinning = null
    b.retry = s.t + 5
  }
}

/** At work: from the job board to the desk, what hands do there, and the short breaks in between. */
import { isWorkTime, type Placed } from '../../../shared/office'
import { actOf } from '../../../shared/plot'
import type { Doing } from '../../../shared/tools'
import { turnTo } from './board'
import { pick, rand } from './chance'
import { sipping } from './desk'
import { proudOf } from './days'
import { nextErrand } from './errands'
import { BOARD, BREAK, fill, OVERTIME } from './lines'
import type { Arms } from './people'
import type { Actor, OfficeSim, Script } from './sim'
import { gives, goTo, letGo, placeAt } from './use'
import { spot, T } from './world'

/** Milliseconds a job may be under way for its worker to still go by the board. */
const FRESH = 12_000

/** Hands for each kind of work, with little breaks. */
function handsFor(doing: Doing, t: number, seed: number): Arms {
  const k = t + seed * 0.61
  const beat = (rate: number) => Math.floor(k * rate) % 2
  if (doing === 'think') return k % 7 < 5.4 ? (beat(5) ? 'write1' : 'write0') : 'chin'
  if (doing === 'call') return 'phone'
  if (doing === 'read' || doing === 'search' || doing === 'web' || doing === 'look') return k % 9 < 6.5 ? (beat(1.6) ? 'mouse1' : 'mouse0') : 'chin'
  return k % 6 < 5.2 ? (beat(8) ? 'type1' : 'type0') : 'type0'
}

/** From here on they wait for a command, up close as well. */
const WAITS = 900
/** With nothing to do until a command is through: a sip, at the same moment as up close, and a look at the screen. */
function waitingHands(ms: number): Arms {
  const { mug } = sipping(ms)
  return mug > 0.7 ? 'sip' : mug > 0.05 ? 'cup' : 'chin'
}

/** Off to the board for the card of their job. The work itself doesn't wait for this. */
function* takeCard(s: OfficeSim, a: Actor): Script {
  const l = s.liveOf(a.id)
  const board = s.items('board')[0]
  if (!board || !l.jobId || Date.now() - l.since > FRESH) return
  a.up = 'Taking a job from the board'
  if (!(yield* s.walkUp(a, placeAt(s, a, board), true)) || !a.working) return
  yield* turnTo(s, a, 'jobs')
  if (!a.working) return
  const job = s.liveOf(a.id)
  s.say(a, fill(pick(BOARD.take), { job: job.job || 'this one' }), 2)
  yield* s.hold(a, 0.6, 'one')
  s.keep(a.id, job.jobId)
  a.carry = 'card'
  yield* s.hold(a, 0.2, 'one')
  letGo(s, a)
}

/** To their desk as fast as they can. */
function* toDesk(s: OfficeSim, a: Actor): Script {
  if (s.seated(a.id)) return
  if (a.sitting) s.standUp(a)
  if (!(yield* s.walk(a, () => s.deskTile(a.id), true))) {
    const at = s.deskTile(a.id)
    if (at) Object.assign(a, spot(at.x, at.y))
  }
  const p = s.deskOf(a.id)
  if (p && a.working) s.sitAt(a, p)
}

export function* work(s: OfficeSim, a: Actor): Script {
  const worker = a.kind === 'worker'
  let job = s.liveOf(a.id).jobId
  const late = worker && !isWorkTime(s.state, Date.now())
  if (worker) {
    const board = s.items('board')[0]
    const via = !!board && !!job && Date.now() - s.liveOf(a.id).since <= FRESH
    s.sendPlane(a, via ? board : s.deskOf(a.id))
    if (via) { if (a.sitting) s.standUp(a); yield* takeCard(s, a) }
  }
  if (!a.working) return
  a.up = 'Hurrying to the desk'
  yield* toDesk(s, a)
  a.carry = null
  a.up = ''
  if (late && a.working) s.say(a, pick(OVERTIME.start), 2.4)
  let remark = s.t + rand(50, 110)
  while (a.working) {
    const l = s.liveOf(a.id)
    if (l.jobId !== job) {
      // The next job came in while they were at it.
      job = l.jobId
      s.keep(a.id, null)
      if (worker && job) s.sendPlane(a, s.deskOf(a.id))
    }
    if (l.asking) {
      if (a.sitting) {
        s.standUp(a)
        a.x += 17
        a.stand = null
      }
      a.dir = 'down'
      a.arms = 'one'
      if (!a.say) s.say(a, '', 1.4, 'bang')
    } else {
      const p = s.deskOf(a.id)
      if (!a.sitting && p) s.sitAt(a, p)
      const waited = l.waiting ? Date.now() - l.waiting.since : 0
      a.arms = waited > WAITS ? waitingHands(waited - WAITS) : handsFor(l.doing, s.t, a.seed)
      a.face = 'plain'
      const errand = worker && a.sitting ? nextErrand(s, a) : undefined
      if (errand) {
        // The work goes on: only the person in the picture gets up.
        s.standUp(a)
        yield* errand.go(s, a)
        letGo(s, a)
        a.carry = null
        if (a.working) yield* toDesk(s, a)
        a.up = ''
        continue
      }
      if (worker && a.sitting && s.t > a.breakAt) {
        const need = needOf(s, a)
        if (need && (waited > 1500 || need.level > 88)) { yield* quickBreak(s, a, need.what); continue }
      }
      if (late && s.t > remark) { remark = s.t + rand(70, 160); if (!a.say) s.say(a, pick(OVERTIME.during), 2.6) }
    }
    yield
  }
  s.keep(a.id, null)
  a.arms = 'down'
  const last = worker ? s.state.jobs.findLast((j) => j.worker === a.id) : null
  if (last?.status === 'failed') s.say(a, 'Hmm…', 2.4, 'cross')
  else if (last?.status === 'stopped') s.say(a, 'Okay, stopping', 2)
  else { s.say(a, a.kind === 'manager' ? '' : 'Done!', 2.4, 'check'); if (worker && proudOf(s, a)) a.proud = s.t + 300; yield* s.hold(a, 1.1, 'up') }
  yield* s.hold(a, 1.2)
  s.release(a)
}

/** At their own desk, with nothing to do. */
export function* atDesk(s: OfficeSim, a: Actor, secs: number): Script<boolean> {
  if (!s.seated(a.id)) {
    if (!(yield* s.walk(a, () => s.deskTile(a.id)))) return false
    const p = s.deskOf(a.id)
    if (!p) return false
    s.sitAt(a, p)
  }
  // Nothing that ought to be on their screen: up close it shows the wallpaper, or Paybook and Hallway at Claude's.
  a.up = pick(['Daydreaming', 'Taking a breather', 'Waiting for the next job', 'Stretching a little', 'Between two jobs'])
  a.open = true
  const pose = pick<[Arms, Arms]>([['mouse0', 'mouse1'], ['chin', 'chin'], ['mouse0', 'chin'], ['write0', 'write1'], ['cup', 'sip']])
  yield* s.hold(a, secs, pose, 0.8)
  return true
}

/* ---------- Hungry or thirsty ---------- */

export const FOOD = ['fridge', 'vending', 'counter', 'fruit', 'popcorn', 'snackbar', 'pizzaoven', 'icecream']
export const DRINKS = ['coffee', 'cooler', 'vending', 'teatrolley']

/** What somebody can't put off much longer. */
export function needOf(s: OfficeSim, a: Actor): { what: 'food' | 'cup'; level: number } | null {
  const w = s.workerOf(a.id)
  if (!w) return null
  const food = w.hunger - 6
  return Math.max(food, w.thirst) < 62 ? null : food > w.thirst ? { what: 'food', level: food } : { what: 'cup', level: w.thirst }
}

/** The closest thing that has it and is free. */
export function sourceOf(s: OfficeSim, a: Actor, what: 'food' | 'cup'): Placed | null {
  let best: Placed | null = null
  let least = Infinity
  for (const p of s.state.items) {
    if (!(what === 'cup' ? DRINKS : FOOD).includes(actOf(p.item)) || s.taken.has(`${p.id}:0`)) continue
    const d = Math.abs(p.x * T - a.x) + Math.abs(p.y * T - a.y)
    if (d < least) { least = d; best = p }
  }
  return best
}

/** Something from the kitchen, and straight back to the desk with it. A question from the job comes first. */
function* quickBreak(s: OfficeSim, a: Actor, what: 'food' | 'cup'): Script {
  a.breakAt = s.t + rand(120, 220)
  const p = sourceOf(s, a, what)
  if (!p) return
  const on = () => a.working && !s.liveOf(a.id).asking
  s.standUp(a)
  a.up = what === 'cup' ? 'Getting a drink' : 'Getting a snack'
  if (Math.random() < 0.6) s.say(a, pick(what === 'cup' ? BREAK.drink : BREAK.eat), 2)
  if ((yield* goTo(s, a, p, 0, true)) && on()) {
    yield* s.hold(a, 1.6, ['one', 'type0'], 1.4)
    a.arms = what
    gives(s, a, p)
  }
  letGo(s, a)
  if (!a.working) return
  yield* toDesk(s, a)
  a.up = ''
  const bite: Arms = what === 'cup' ? 'sip' : 'bite'
  for (let i = 0; i < 2 && on(); i++) { yield* s.hold(a, 0.9, what); yield* s.hold(a, 0.6, bite) }
}

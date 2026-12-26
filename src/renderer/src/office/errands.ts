/** Things somebody has to go and do because something really happened: a note for a colleague, a model to print, a talk about pay. */
import { type Job, type Raise, type SharedNote, type Worker } from '../../../shared/office'
import { amountText } from '../room/safe'
import { celebrate, starOf } from './awards'
import { pick } from './chance'
import { lifeOf } from './life'
import { fill, NOTE, RAISE, type Manner } from './lines'
import type { Actor, OfficeSim, Script } from './sim'
import { readFor, remember } from './talk'
import { goTo } from './use'
import { spot, YOU } from './world'

export interface Errand {
  who: string
  /** Too late after this: it's dropped without a word. */
  until: number
  /** Worth a short walk even in the middle of a job. */
  atWork: boolean
  /** Something at the job board, which only one of them has to do. */
  chore?: 'pin' | 'file'
  /** False while it has to wait, for a machine or for somebody. */
  ready?: () => boolean
  go: (s: OfficeSim, a: Actor) => Script
}

/** What was there already the last time the state changed. */
export interface Known { notes: Set<string>; printed: Set<string>; won: Map<string, number>; raises: Map<string, { raise: Raise | null; rate: number }> }
export const nothing = (): Known => ({ notes: new Set(), printed: new Set(), won: new Map(), raises: new Map() })

/** Take the next errand somebody has, if they can do it now. */
export function nextErrand(s: OfficeSim, a: Actor): Errand | undefined {
  if (!s.errands.length) return undefined
  const now = Date.now()
  s.errands = s.errands.filter((e) => e.until > now)
  const i = s.errands.findIndex((e) => e.who === a.id && (e.atWork || !a.working) && (!e.ready || e.ready()))
  return i < 0 ? undefined : s.errands.splice(i, 1)[0]
}

export function give(s: OfficeSim, e: Errand): void {
  s.errands.push(e)
  const a = s.actors.get(e.who)
  // Whoever is only passing the time goes at once.
  if (a?.where === 'here' && a.open && !a.working && !a.mate && !a.gone) s.run(a, lifeOf(s, a))
}

/** Look for what's new. The first time, everything is old already. */
export function notice(s: OfficeSim, first: boolean): void {
  const k = s.known
  const now = Date.now()
  for (const n of s.state.notes) {
    if (k.notes.has(n.id)) continue
    k.notes.add(n.id)
    if (!first && now - n.at < 60_000 && s.actors.get(n.from)?.where === 'here') give(s, { who: n.from, until: n.at + 90_000, atWork: true, go: (_, a) => deliver(s, a, n) })
  }
  const printer = s.items('printer3d')[0]
  s.figures.clear()
  for (const j of s.state.jobs) {
    if (!j.models.length || j.status === 'running') continue
    if (printer) s.figures.set(j.worker, seedOf(j))
    if (k.printed.has(j.id)) continue
    k.printed.add(j.id)
    if (first || !printer || s.actors.get(j.worker)?.where !== 'here') continue
    s.making.add(j.worker)
    give(s, { who: j.worker, until: now + 10 * 60_000, atWork: false, ready: () => { const p = s.items('printer3d')[0]; return !p || !s.taken.has(`${p.id}:0`) }, go: (_, a) => printOut(s, a, j) })
  }
  for (const w of s.state.workers) {
    const a = s.actors.get(w.id)
    const before = k.won.get(w.id) ?? w.won
    k.won.set(w.id, w.won)
    if (!first && w.won > before && a?.where === 'here') celebrate(s, a)
    const was = k.raises.get(w.id)
    k.raises.set(w.id, { raise: w.raise, rate: w.rate })
    if (w.raise && w.raise.at !== was?.raise?.at) give(s, { who: w.id, until: now + 15 * 60_000, atWork: false, go: (_, m) => askForMore(s, m) })
    else if (!first && a?.where === 'here' && was?.raise) answered(s, a, w, was.raise, was.rate)
  }
}

/* ---------- Notes ---------- */

/** Over to a colleague's desk with something they wrote down. The note itself gets there without this. */
function* deliver(s: OfficeSim, a: Actor, n: SharedNote): Script {
  const m = s.actors.get(n.to)
  if (!m) return
  a.carry = 'note'
  a.up = `Taking a note to ${m.name}`
  const reach = () => m.where === 'here' && (s.seated(m.id) || !s.deskOf(m.id))
  const at = yield* s.walkUp(a, () => {
    const d = reach() ? null : s.deskTile(m.id)
    return reach() ? s.next(m.stand ?? m, a) : d && s.next(spot(d.x, d.y), a)
  }, true)
  if (!at) return
  const file = /[\w-]+\.[a-z]\w{0,5}\b/i.exec(n.text)?.[0]
  const job = s.state.jobs.find((j) => j.id === n.jobId)?.title
  const line = !reach() ? pick(NOTE.away) : file ? fill(pick(NOTE.file), { file }) : job ? fill(pick(NOTE.job), { job }) : 'This is for you'
  s.say(a, line, readFor(line))
  yield* s.hold(a, readFor(line) * 0.7, 'one')
  a.carry = null
  s.left.set(m.id, s.t + 45)
  yield* s.hold(a, 0.5, 'type0')
  if (reach()) {
    s.say(m, fill(pick(NOTE.thanks), { name: a.name }), 2.4)
    remember(s, a, m, 2)
    yield* s.hold(a, 1.6)
  }
}

/* ---------- Pay ---------- */

const mannerOf = (s: OfficeSim, w: Worker): Manner => (w.raise?.why === 'awards' || starOf(s)?.id === w.id ? 'arrogant' : w.traits.includes('quiet') ? 'modest' : 'confident')

/** To the player, to ask for more. The answer is given in a panel. */
function* askForMore(s: OfficeSim, a: Actor): Script {
  const you = s.actors.get(YOU)!
  a.up = 'Looking for you'
  for (let i = 0; ; i++) {
    if (!(yield* s.walkUp(a, () => s.next(you.stand ?? you, a)))) return
    if (Math.hypot(you.x - a.x, you.y - a.y) < 44) break
    if (i > 3) return
  }
  const w = s.workerOf(a.id)
  if (!w?.raise) return
  const { at, rounds } = w.raise
  a.dir = you.x < a.x - 4 ? 'left' : you.x > a.x + 4 ? 'right' : you.y < a.y ? 'up' : 'down'
  a.up = 'Asking you for a raise'
  if (s.auto && !you.carry && !you.mate && !s.asked) s.run(you, listen(s, you, a))
  const lines = RAISE.ask[mannerOf(s, w)]
  for (const text of [pick(lines.filter((l) => !l.includes('{n}'))), pick(lines.filter((l) => l.includes('{n}')))]) {
    const t = fill(text, { n: amountText(w.raise.wants) })
    s.say(a, t, readFor(t) + 0.6)
    yield* s.hold(a, readFor(t) + 0.9, ['one', 'down'], 1.2)
  }
  const end = s.t + 16
  while (s.t < end) { const r = s.workerOf(a.id)?.raise; if (r?.at !== at || r.rounds !== rounds) break; yield }
  yield* s.hold(a, 1.6)
}

function* listen(s: OfficeSim, you: Actor, a: Actor): Script {
  const end = s.t + 9
  you.up = `Listening to ${a.name}`
  while (s.t < end && a.where === 'here') { you.dir = a.x < you.x - 4 ? 'left' : a.x > you.x + 4 ? 'right' : a.y < you.y ? 'up' : 'down'; yield }
}

/** How they take what the player said about their pay. */
function answered(s: OfficeSim, a: Actor, w: Worker, r: Raise, rate: number): void {
  if (w.raise && w.raise.rounds === r.rounds) return
  const yes = w.rate > rate
  const text = fill(pick(w.raise ? RAISE.counterNo : yes ? (w.rate >= r.wants ? RAISE.accepted : RAISE.counterYes) : RAISE.refused), { n: amountText(w.rate) })
  s.say(a, text, readFor(text) + 0.4)
  if (!a.sitting) a.face = yes ? 'happy' : 'sad'
  if (yes) s.puff(a, 'star', 3)
}

/* ---------- The 3D printer ---------- */

const seedOf = (j: Job): number => [...(j.models.at(-1) ?? '')].reduce((n, c) => (Math.imul(n, 31) + c.charCodeAt(0)) >>> 0, 7)

/** Print a model from their last job, and put it on their desk. */
function* printOut(s: OfficeSim, a: Actor, j: Job): Script {
  const p = s.items('printer3d')[0]
  try {
    if (!p || !(yield* goTo(s, a, p))) return
    a.up = 'Printing a model'
    s.say(a, pick(['Let’s see it for real', 'Layer by layer…', 'Fresh from the printer, soon']), 2.6)
    yield* s.hold(a, 1.2, 'one')
    const from = s.t
    const secs = 16
    while (s.t < from + secs) {
      s.scene.print = { k: (s.t - from) / secs, seed: seedOf(j) }
      a.arms = Math.floor((s.t - from) / 4) % 2 ? 'chin' : 'down'
      yield
    }
    yield* s.hold(a, 0.6, 'one')
    s.scene.print = null
    a.carry = 'figure'
    if (!(yield* s.walk(a, () => s.deskTile(a.id)))) return
    a.dir = s.deskOf(a.id)?.turn ? 'down' : 'up'
    a.up = 'Finding a place for it'
    yield* s.hold(a, 0.7, 'one')
    s.puff({ x: a.x, y: a.y }, 'star', 2)
  } finally {
    // Whatever came up, it's on their desk in the end.
    s.scene.print = null
    s.making.delete(a.id)
    if (a.carry === 'figure') a.carry = null
  }
}


/** The janitor: comes on foot, looks after the rooms with a trolley and a mop, and goes home. Never has a job of the player's. */
import { helperOf, helperOnDuty, type Helper } from '../../../shared/office'
import type { Dir } from '../room/art'
import { pick, rand } from './chance'
import { JANITOR } from './lines'
import { clean, thank, type Mess } from './mess'
import type { Arms } from './people'
import type { Actor, OfficeSim, Script } from './sim'
import { walkIn, walkOff } from './street'
import { tileOf, type Point } from './world'

const ORDER: Record<Mess['kind'], number> = { spill: 0, cup: 1, crumbs: 2, paper: 3 }
/** What's worst first, and what's close. */
const next = (s: OfficeSim, a: Actor): Mess | undefined => s.messes.filter((m) => !m.who).sort((p, q) => ORDER[p.kind] - ORDER[q.kind] || Math.hypot(p.x - a.x, p.y - a.y) - Math.hypot(q.x - a.x, q.y - a.y))[0]
const onDuty = (s: OfficeSim): Helper | null => { const h = helperOf(s.state); return h && helperOnDuty(h.shift, s.state, Date.now()) ? h : null }

export function* helperLife(s: OfficeSim, a: Actor): Script {
  for (;;) {
    yield
    if (a.gone && a.where === 'home') return
    if (a.where !== 'here') {
      if (a.gone || !onDuty(s)) continue
      yield* walkIn(s, a)
      s.say(a, pick(helperOf(s.state)?.shift === 'evening' ? JANITOR.evening : JANITOR.hello), 2.6)
    }
    if (a.gone || !onDuty(s)) {
      s.say(a, pick(JANITOR.bye), 2.6)
      yield* walkOff(s, a)
      a.trolley = null
      if (a.gone) return
      continue
    }
    const m = next(s, a)
    if (m) {
      if (Math.random() < 0.5) s.say(a, pick(m.kind === 'spill' ? JANITOR.spill : m.kind === 'cup' ? JANITOR.cup : JANITOR.crumbs), 2.2)
      if (yield* clean(s, a, m, true)) thank(s, a, m)
      else yield* look(s, a, 2)
      s.release(a)
      continue
    }
    yield* chore(s, a)
    s.release(a)
    a.up = 'Looking for something to clean'
    yield* look(s, a, rand(3, 9))
  }
}

/** Stand there for a while, unless something needs cleaning or somebody else needs the place. */
function* look(s: OfficeSim, a: Actor, secs: number, arms: Arms | [Arms, Arms] = 'down', rate = 2): Script<boolean> {
  const at = tileOf(a)
  for (const end = s.t + secs; s.t < end;) {
    const by = s.taken.get(`@${at.x},${at.y}`)
    if ((by && by !== a.id) || a.gone) return false
    a.arms = typeof arms === 'string' ? arms : arms[Math.floor(s.t * rate) % 2]
    if (next(s, a)?.kind === 'spill') return false
    yield
  }
  return true
}

/** What there's to do when nothing lies about. They never keep a thing to themselves: whoever wants it gets it. */
function* chore(s: OfficeSim, a: Actor): Script {
  const free = (...ids: string[]) => s.items(...ids).filter((p) => !s.taken.has(`${p.id}:0`))
  const at = function* (up: string, ...ids: string[]): Script<boolean> {
    const l = free(...ids)
    if (!l.length) return false
    const id = pick(l).id
    a.up = up
    return !!(yield* s.walkUp(a, () => { const p = s.item(id); return p ? s.beside(p, a) : null }))
  }
  const n = Math.random()
  if (n < 0.16 && (yield* at('Watering the plants', 'plant', 'palm', 'cactus', 'planter', 'bonsai', 'tree'))) {
    for (const end = s.t + 3.4; s.t < end;) { a.arms = 'pour'; if (Math.random() < 0.3) s.drops({ x: a.x + (a.dir === 'left' ? -13 : a.dir === 'right' ? 13 : 4), y: a.y - 12 }); yield }
    return
  }
  if (n >= 0.16 && n < 0.26 && (yield* at('Wiping the board', 'whiteboard'))) { yield* look(s, a, 3.5, ['one', 'up'], 2); return }
  if (n >= 0.26 && n < 0.38 && (yield* at('Dusting', 'trophies', 'statue', 'books', 'globe', 'armour', 'piano', 'aquarium', 'dino', 'cabinet'))) { yield* look(s, a, 3.5, ['one', 'type0'], 3); return }
  if (n >= 0.38 && n < 0.48 && (yield* at('Emptying the bins', 'printer', 'counter', 'vending', 'coffee', 'table'))) { a.low = true; yield* look(s, a, 1.8, ['type0', 'type1'], 2); a.low = false; return }
  if (n >= 0.48 && n < 0.56) {
    const snow = s.season === 'christmas' && s.snow
    a.up = snow ? 'Clearing the snow by the door' : 'Sweeping in front of the door'
    if (yield* s.walk(a, { x: 28, y: 29 })) { a.dir = 'right'; yield* look(s, a, 6, ['mop0', 'mop1'], 1.6) }
    return
  }
  if (n >= 0.56 && n < 0.64) {
    const to = s.anywhere()
    a.up = 'Having a cup of tea'
    if (to && (yield* s.walk(a, to))) {
      a.dir = 'down'
      if (Math.random() < 0.6) s.say(a, pick(JANITOR.tea), 2.6)
      for (let i = 0; i < 4; i++) if (!(yield* look(s, a, 2, 'cup')) || !(yield* look(s, a, 0.8, 'sip'))) return
    }
    return
  }
  // Two or three places in a row, close to each other
  a.up = 'Mopping the floor'
  for (let i = 0; i < 3; i++) {
    const to = s.anywhere()
    if (!to || !(yield* s.walk(a, to))) return
    a.dir = pick<Dir>(['left', 'right', 'down'])
    if (!(yield* look(s, a, rand(2.5, 4.5), ['mop0', 'mop1'], 1.8))) return
  }
}

/** The trolley rolls along behind. */
export function follow(a: Actor, still: boolean): void {
  if (a.where !== 'here' && a.where !== 'street') { a.trolley = null; return }
  const p: Point = (a.trolley ??= { x: a.x - 15, y: a.y })
  const [dx, dy] = [a.x - p.x, a.y - p.y]
  const d = Math.hypot(dx, dy)
  if (still || d > 90) { p.x = a.x - 14; p.y = a.y; return }
  if (d > 15) { p.x += (dx / d) * (d - 15); p.y += (dy / d) * (d - 15) }
}

type G = CanvasRenderingContext2D
export function drawTrolley(g: G, p: Point, mop: boolean): void {
  const r = (x: number, y: number, w: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(Math.round(p.x) + x, Math.round(p.y) + y, w, h) }
  r(-7, -1, 14, 2, 'rgba(50,20,10,0.28)')
  // A bucket with water, bottles, and a bag for the rubbish
  r(-7, -14, 14, 13, '#3a1c14'); r(-6, -13, 12, 11, '#e0b23c'); r(-6, -13, 12, 1, '#f3d27a'); r(-6, -7, 12, 1, '#b0841f')
  r(-5, -12, 5, 4, '#3f6ea8'); r(-5, -12, 5, 1, '#a8d8ff'); r(2, -17, 3, 5, '#3a1c14'); r(3, -16, 1, 4, '#e5736a'); r(1, -6, 4, 4, '#6b737d')
  r(-5, -1, 2, 2, '#2f2a36'); r(3, -1, 2, 2, '#2f2a36')
  if (mop) { r(-4, -27, 1, 16, '#cf8f54'); r(-6, -29, 5, 4, '#3a1c14'); r(-5, -28, 3, 3, '#d5dce3') }
}
/** The keys on their belt. */
export function drawKeys(g: G, a: Actor): void {
  if (a.dir === 'up' || a.low) return
  const x = Math.round(a.x) + (a.dir === 'left' ? 1 : a.dir === 'right' ? -3 : 4)
  const y = Math.round(a.y) - 8
  g.fillStyle = '#f6c945'; g.fillRect(x, y, 2, 1); g.fillRect(x, y + 1, 1, 2); g.fillStyle = '#d5dce3'; g.fillRect(x + 1, y + 1, 1, 3)
}
export const isMopping = (a: Actor): boolean => a.arms === 'mop0' || a.arms === 'mop1'

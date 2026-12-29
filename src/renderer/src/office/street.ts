/** Outside: cars, and the courier. */
import type { CarSpec, LookSpec } from '../../../shared/office'
import type { Dir } from '../room/art'
import { amountText } from '../room/safe'
import { pick, rand } from './chance'
import type { Actor, Car, OfficeSim, Script } from './sim'
import { DOOR, OUT, RAMP_IN, RAMP_OUT, spot, WW } from './world'

/** Where wheels go: the two sides of the road, the lane in the car park, and a parked car. */
export const UPPER = OUT.road + 27
export const LOWER = OUT.road + 59
export const LANE = OUT.lane + 23
export const PARKED = OUT.park + 46

const ride = (id: string, spec: CarSpec, x: number, y: number, dir: Dir): Car => ({ id, spec, x, y, dir, v: 0, moving: false, seq: 0, flash: 0 })
const drop = (s: OfficeSim, c: Car) => { s.cars = s.cars.filter((x) => x !== c) }

export function* pause(s: OfficeSim, secs: number): Script {
  const end = s.t + secs
  while (s.t < end) yield
}

export function* driveIn(s: OfficeSim, a: Actor, spec: CarSpec): Script {
  const x = s.spaceOf(a.id)
  if (x === null) { yield* walkIn(s, a); return }
  a.where = 'car'
  a.up = 'Driving in'
  const c = ride(a.id, spec, s.edge(1), UPPER, 'left')
  c.v = 120
  s.cars.push(c)
  yield* s.drive(c, [{ x: RAMP_IN, dir: 'left', max: 170 }, { y: LANE + 8, dir: 'up', max: 75 }, { x, dir: 'right', max: 100 }, { y: PARKED, dir: 'up', max: 45 }])
  c.flash = 0.7
  yield* pause(s, 0.5)
  a.where = 'here'
  a.up = 'Coming in'
  const by = s.kerb(x)
  Object.assign(a, spot(by.x, by.y))
}

export function* driveOff(s: OfficeSim, a: Actor): Script {
  const c = s.cars.find((x) => x.id === a.id)
  if (!c) { yield* walkOff(s, a); return }
  yield* s.walk(a, s.kerb(c.x))
  a.where = 'car'
  a.carry = null
  c.flash = 0.7
  a.up = 'Driving home'
  yield* pause(s, 0.6)
  yield* s.drive(c, [{ y: LANE + 8, dir: 'up', max: 32 }, { x: RAMP_OUT, dir: 'right', max: 100 }, { y: LOWER + 8, dir: 'down', max: 70 }, { x: s.edge(1), dir: 'right', max: 170 }])
  drop(s, c)
  a.where = 'home'
}

/** Where the way along the front of the building leaves the map, on the left. */
export const WAY = { x: 0, y: 29 }

/** Straight to somewhere, also where the map ends and nothing is in the way. */
export function* stroll(s: OfficeSim, a: Actor, x: number, speed = 48): Script {
  a.dir = x < a.x ? 'left' : 'right'
  a.moving = true
  while (!s.still && a.x !== x) {
    const dt: number = yield
    const m = Math.min(Math.abs(x - a.x), speed * a.pace * dt * (a.working ? 1.9 : 1))
    a.x += Math.sign(x - a.x) * m
    a.stride += m
  }
  a.x = x
  a.moving = false
}

/** Without a parking space they come on foot. */
export function* walkIn(s: OfficeSim, a: Actor): Script {
  const from = spot(WAY.x, WAY.y)
  Object.assign(a, { x: s.edge(-1), y: from.y, where: 'street', up: 'Walking to work' })
  yield* stroll(s, a, from.x)
  a.where = 'here'
  a.up = 'Coming in'
}

export function* walkOff(s: OfficeSim, a: Actor): Script {
  a.up = 'Walking home'
  yield* s.walk(a, WAY)
  a.where = 'street'
  yield* stroll(s, a, s.edge(-1))
  a.carry = null
  a.where = 'home'
}

/* ---------- The street ---------- */

const COURIER: LookSpec = { hair: 4, style: 'short', skin: 3, outfit: 'overalls', top: 5, pants: 4, hat: 'cap', hatColor: 2, glasses: false, beard: true }

/** The plan's tokens arrive by van: the courier leaves them by the door. */
export function* courierRun(s: OfficeSim): Script {
  if (s.still) { s.atDoor = s.state.delivery; return }
  const c = ride('van', { kind: 'van', color: 2, extra: 'stripes' }, s.edge(1), UPPER, 'left')
  c.v = 120
  s.cars.push(c)
  yield* s.drive(c, [{ x: RAMP_IN, dir: 'left', max: 160 }, { y: LANE + 16, dir: 'up', max: 70 }, { x: DOOR.x - 58, dir: 'right', max: 95 }])
  yield* pause(s, 0.6)
  const a = s.visitor(COURIER)
  Object.assign(a, spot(28, 34), { where: 'here', carry: 'sack', up: 'Delivering tokens' })
  yield* s.walk(a, { x: 31, y: 29 })
  a.dir = 'up'
  yield* s.hold(a, 0.5, 'type0')
  a.carry = null
  const n = s.state.delivery
  s.note({ x: DOOR.x + 34, y: DOOR.y - 6 }, `+${amountText(n)}`)
  s.atDoor = n
  if (Math.random() < 0.6) s.say(a, pick(['Delivery!', 'Sign here… kidding', 'Heavy ones today']), 2.2)
  yield* s.hold(a, 0.8, 'one')
  yield* s.walk(a, { x: 28, y: 34 })
  s.actors.delete(a.id)
  yield* pause(s, 0.6)
  yield* s.drive(c, [{ x: RAMP_OUT, dir: 'right', max: 100 }, { y: LOWER + 8, dir: 'down', max: 70 }, { x: s.edge(1), dir: 'right', max: 170 }])
  drop(s, c)
}

function* passing(s: OfficeSim): Script {
  const left = Math.random() < 0.5
  const kinds = ['hatch', 'sedan', 'van', 'pickup', 'sport', 'beetle'] as const
  const c = ride(`street${++s.seq}`, { kind: pick(kinds), color: Math.floor(rand(0, 9)), extra: pick(['none', 'none', 'none', 'stripes', 'rack', 'taxi'] as const) }, s.edge(left ? 1 : -1), left ? UPPER : LOWER, left ? 'left' : 'right')
  c.v = 140
  s.cars.push(c)
  yield* s.drive(c, [{ x: left ? -(s.edge(1) - WW) : s.edge(1), dir: c.dir, max: rand(140, 190) }])
  drop(s, c)
}

/** Cars passing by, and a delivery every few minutes. */
export function* traffic(s: OfficeSim): Script {
  let next = s.t + 5
  let van = s.t + 24
  for (;;) {
    yield
    if (s.t > next) {
      next = s.t + rand(9, 34)
      if (!s.still) s.street(passing(s))
    }
    if (s.t > van) {
      van = s.t + rand(170, 260)
      if (s.state.delivery > 1000 && !s.atDoor) s.street(courierRun(s))
    }
  }
}

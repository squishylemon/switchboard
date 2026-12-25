/** Outside: cars, the courier, and the cat, who goes where it likes. */
import { sideways, type CarSpec, type LookSpec } from '../../../shared/office'
import type { Dir } from '../room/art'
import { amountText } from '../room/safe'
import { pick, rand } from './chance'
import type { Actor, Car, OfficeSim, Script } from './sim'
import { DOOR, OUT, RAMP_IN, RAMP_OUT, spot, T, WW } from './world'

/** Where wheels go: the two sides of the road, the lane in the car park, and a parked car. */
const UPPER = OUT.road + 27
const LOWER = OUT.road + 59
const LANE = OUT.lane + 23
const PARKED = OUT.park + 46

const ride = (id: string, spec: CarSpec, x: number, y: number, dir: Dir): Car => ({ id, spec, x, y, dir, v: 0, moving: false, seq: 0, flash: 0 })
const drop = (s: OfficeSim, c: Car) => { s.cars = s.cars.filter((x) => x !== c) }

function* pause(s: OfficeSim, secs: number): Script {
  const end = s.t + secs
  while (s.t < end) yield
}

export function* driveIn(s: OfficeSim, a: Actor, spec: CarSpec): Script {
  a.where = 'car'
  a.up = 'Driving in'
  const x = s.spaceOf(a.id)
  const c = ride(a.id, spec, s.edge(1), UPPER, 'left')
  c.v = 120
  s.cars.push(c)
  yield* s.drive(c, [{ x: RAMP_IN, dir: 'left', max: 170 }, { y: LANE + 8, dir: 'up', max: 75 }, { x, dir: 'right', max: 100 }, { y: PARKED, dir: 'up', max: 45 }])
  c.flash = 0.7
  yield* pause(s, 0.5)
  a.where = 'here'
  a.up = 'Coming in'
  Object.assign(a, spot(Math.floor(x / T), 30))
}

export function* driveOff(s: OfficeSim, a: Actor): Script {
  yield* s.walk(a, { x: Math.floor(s.spaceOf(a.id) / T), y: 30 })
  a.where = 'car'
  a.carry = null
  const c = s.cars.find((x) => x.id === a.id)
  if (c) {
    c.flash = 0.7
    a.up = 'Driving home'
    yield* pause(s, 0.6)
    yield* s.drive(c, [{ y: LANE + 8, dir: 'up', max: 32 }, { x: RAMP_OUT, dir: 'right', max: 100 }, { y: LOWER + 8, dir: 'down', max: 70 }, { x: s.edge(1), dir: 'right', max: 170 }])
    drop(s, c)
  }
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

/* ---------- The cat ---------- */

export function* catLife(s: OfficeSim): Script {
  const c = s.cat
  const sit = function* (secs: number): Script {
    const end = s.t + secs
    while (s.t < end) {
      if (c.love > s.t) { if (Math.random() < 0.06) s.puff(c, 'heart', 1, 12); c.pose = 'sit' }
      yield
    }
  }
  for (;;) {
    yield
    c.z = null
    const seen = s.version
    const nap = Math.random() < 0.35 ? s.items('cattree', 'sofa', 'rug', 'carpet', 'beanbag', 'armchair').filter((p) => !s.taken.has(`${p.id}:0`)) : []
    const p = nap.length ? pick(nap) : null
    if (p) {
      const flat = p.item === 'rug' || p.item === 'carpet'
      const at = flat ? { x: p.x + 2, y: p.y + 1 } : { x: p.x, y: p.y + 1 }
      if (!flat && sideways(p)) continue
      if (!s.isFree(at.x, at.y) || !(yield* s.walk(c, at))) continue
      const from = { x: c.x, y: c.y }
      if (!flat) {
        const base = (p.y + 1) * T
        Object.assign(c, { x: p.x * T + (p.item === 'sofa' ? 24 : 8), y: p.y * T + (p.item === 'cattree' ? -12 : p.item === 'beanbag' ? 6 : 8), z: base + 0.4 })
      }
      yield* sit(1.5)
      c.pose = 'sleep'
      const end = s.t + rand(16, 45)
      while (s.t < end && c.love < s.t && seen === s.version && !s.taken.has(`${p.id}:0`)) { if (Math.random() < 0.004) s.puff(c, 'zzz', 1, 10); yield }
      c.pose = 'sit'
      yield* sit(1)
      if (!flat) Object.assign(c, from, { z: null })
      continue
    }
    const at = s.anywhere()
    if (at) yield* s.walk(c, at)
    c.pose = 'sit'
    yield* sit(rand(3, 11))
  }
}

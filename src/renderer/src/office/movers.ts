/**
 * Heave & Niece carry out a new layout. By then it's applied and saved: this only decides what the office shows on the way
 * from the old one to the new one. While `sim.acting` is there the sim takes the furniture from it instead of from the
 * state, and anything that comes up (`sim.finish()`, something moved in another way) just drops it. The pictures are in contractor.ts.
 */
import { stampOf } from '../../../shared/arrange'
import { floorOf, ITEM, sizeOf, type OfficeState, type Placed } from '../../../shared/office'
import { pick } from './chance'
import { cargoOf, HANG, type Act, type Cargo } from './contractor'
import { CONTRACTOR } from './lines'
import type { Actor, Car, OfficeSim, Script } from './sim'
import { LANE, LOWER, PARKED, pause, UPPER } from './street'
import { placeOf } from '../../../shared/plot'
import { DOOR, RAMP_IN, RAMP_OUT, spot, T, tileOf } from './world'

export interface Show {
  /** The furniture as the office shows it. Things are copies, so they can be wheeled about. */
  items: Placed[]
  /** What has to get to its new place, by id. */
  todo: Map<string, Placed>
  /** Being wheeled across the room, by id: where to. Whoever sits at it stays there. */
  moving: Map<string, Placed>
  /** Still in the van. */
  fresh: Set<string>
  /** Somebody is on it already. */
  claimed: Set<string>
  /** The layout it's about. */
  stamp: string
  /** How fast they go, and how much fits on a trolley, so that a big job doesn't take longer than a minute or so. */
  pace: number
  load: number
  /** When it's over in any case. */
  late: number
}

/** What somebody of the two has at hand. */
export interface Crew { who: 0 | 1; act: Act; cargo: Cargo | null; hang: { p: Placed; k: number } | null }

/** Longest time for all of it, from the van's arrival on. */
const LATEST = 120
const VAN = 'movevan'
const crewId = (who: 0 | 1) => `mover${who}`

/** People may sit at it, or something always counts on it being there: it's wheeled over in one piece, never put on a trolley. */
const rides = (p: Placed): boolean => p.item === 'desk' || !!ITEM[p.item].fixed || p.item === 'network' || p.item === 'board'
const layer = (p: Placed): string => { const { kind } = ITEM[p.item]; return kind === 'wall' || kind === 'floor' ? kind : '' }
function overlap(a: Placed, b: Placed): boolean {
  if (layer(a) !== layer(b)) return false
  const [p, q] = [sizeOf(a), sizeOf(b)]
  return a.x < b.x + q.w && b.x < a.x + p.w && (layer(a) === 'wall' || (a.y < b.y + q.h && b.y < a.y + p.h))
}

/** Start acting out the layout that has just been applied; null when there's nothing to act out. */
export function begin(s: OfficeSim, before: Placed[], state: OfficeState): Show | null {
  const old = new Map(before.map((p) => [p.id, p]))
  const todo = new Map<string, Placed>()
  const items: Placed[] = []
  const fresh = new Set<string>()
  const out: Placed[] = []
  for (const p of state.items) {
    const was = old.get(p.id)
    // What's new in the garden is simply there: that's not their trade.
    if (!was && placeOf(p.item)) { items.push(p); out.push(p); continue }
    if (!was || !ITEM[p.item]) { if (!ITEM[p.item]) items.push(p); else { todo.set(p.id, { ...p }); fresh.add(p.id) } continue }
    items.push({ ...was })
    if (was.x !== p.x || was.y !== p.y || was.turn !== p.turn) todo.set(p.id, { ...p })
  }
  if (out.length) shine(s, out)
  if (!todo.size) return null
  if (s.still) { shine(s, [...todo.values()]); return null }
  const n = [...todo.values()].reduce((sum, p) => sum + (fresh.has(p.id) ? 0.6 : rides(p) ? 1.3 : 1), 0)
  const show: Show = { items, todo, fresh, moving: new Map(), claimed: new Set(), stamp: stampOf(state.items, state.tier), pace: Math.min(3.2, 1.3 + n / 26), load: Math.max(1, Math.min(6, Math.round(n / 7))), late: s.t + LATEST }
  // Those from last time have to be gone.
  for (const who of [0, 1] as const) s.actors.delete(crewId(who))
  s.cars = s.cars.filter((c) => c.id !== VAN)
  s.street(visit(s, show))
  return show
}

/**
 * Somebody was hired or let go meanwhile, or got something new: they go on, and what's new is simply there. False when
 * something they carry out was moved or is gone.
 */
export function follow(show: Show, state: OfficeState): boolean {
  const stamp = stampOf(state.items, state.tier)
  if (stamp === show.stamp) return true
  if (stamp.split('|')[0] !== show.stamp.split('|')[0]) return false
  const there = new Map([...show.items.map((p) => [p.id, p] as const), ...show.todo])
  const now = new Map(state.items.map((p) => [p.id, p]))
  for (const [id, p] of there) {
    const q = now.get(id)
    if (!q || q.x !== p.x || q.y !== p.y || q.turn !== p.turn) return false
  }
  for (const p of [...show.items, ...show.todo.values()]) {
    const { tint, worker } = now.get(p.id)!
    p.tint = tint
    if (worker) p.worker = worker
    else delete p.worker
  }
  show.items = [...show.items, ...state.items.filter((p) => !there.has(p.id)).map((p) => ({ ...p }))]
  show.stamp = stamp
  return true
}

/** How far they got in an office nobody looks at any more, by its id. */
const unfinished = new Map<string, { items: Placed[]; stamp: string }>()

/** The view closes. */
export function leave(s: OfficeSim): void {
  const { acting: show } = s
  if (show) unfinished.set(s.state.id, { items: show.items.map((p) => ({ ...p, x: Math.round(p.x), y: Math.round(p.y) })), stamp: show.stamp })
  else unfinished.delete(s.state.id)
}

/** The view is back: they come again and do the rest, unless the layout is another one by now. */
export function goOn(s: OfficeSim, state: OfficeState): Show | null {
  const was = unfinished.get(state.id)
  unfinished.delete(state.id)
  return was && was.stamp === stampOf(state.items, state.tier) ? begin(s, was.items, state) : null
}

/** Glints over what's new or somewhere else. */
export function shine(s: OfficeSim, list: Placed[], most = 14): void {
  const big = [...list].filter((p) => layer(p) !== 'floor').sort((a, b) => sizeOf(b).w - sizeOf(a).w).slice(0, most)
  for (const p of big) {
    const { w, h } = sizeOf(p)
    const wall = layer(p) === 'wall'
    const f = floorOf(s.state.tier)
    s.effect('sparkle', { x: (p.x + w / 2) * T, y: wall ? f.y * T - 14 : (p.y + h) * T }, w * T, wall ? 26 : h * T + 10)
  }
}

function dust(s: OfficeSim, p: Placed): void {
  const { w, h } = sizeOf(p)
  if (layer(p) !== 'wall') s.effect('dust', { x: (p.x + w / 2) * T, y: (p.y + h) * T }, w * T, 0)
}

/* ---------- Coming and going ---------- */

function* visit(s: OfficeSim, show: Show): Script {
  const c: Car = { id: VAN, spec: { kind: 'van', color: 0, extra: 'none' }, van: { kind: 'movevan', working: false, load: 1 }, x: s.edge(1), y: UPPER, dir: 'left', v: 130, moving: false, seq: 0, flash: 0 }
  s.cars.push(c)
  const mine = () => s.cars.includes(c)
  yield* s.drive(c, [{ x: RAMP_IN, dir: 'left', max: 190 }, { y: LANE + 8, dir: 'up', max: 85 }])
  if (s.acting === show) {
    yield* s.drive(c, [{ x: DOOR.x, dir: 'right', max: 130 }, { y: PARKED, dir: 'up', max: 55 }])
    if (!mine()) return
    c.van!.working = true
    yield* pause(s, 0.4)
    const crew = ([0, 1] as const).map((who) => {
      const a = s.mover(crewId(who), who)
      Object.assign(a, spot(who ? 31 : 28, 34), { where: 'here', pace: show.pace, crew: { who, act: 'walk', cargo: null, hang: null } satisfies Crew })
      a.script = mover(s, show, a, c)
      return a
    })
    while (mine() && crew.some((a) => s.actors.get(a.id) === a)) yield
    if (!mine()) return
    c.van!.working = false
    yield* pause(s, 0.6)
    yield* s.drive(c, [{ y: LANE + 8, dir: 'up', max: 32 }])
  }
  yield* s.drive(c, [{ x: RAMP_OUT, dir: 'right', max: 110 }, { y: LOWER + 8, dir: 'down', max: 70 }, { x: s.edge(1), dir: 'right', max: 170 }])
  s.cars = s.cars.filter((x) => x !== c)
}

/** One of the two: work for as long as it goes on, then off again. */
function* mover(s: OfficeSim, show: Show, a: Actor, van: Car): Script {
  const me = a.crew!
  const job = work(s, show, a, van)
  let r = job.next(0)
  while (!r.done && s.acting === show) r = job.next(yield)
  job.return(undefined)
  Object.assign(me, { act: 'walk', cargo: null, hang: null })
  a.moving = false
  a.pace = Math.max(1.2, show.pace * 0.7)
  s.say(a, pick(CONTRACTOR.done), 2.4)
  me.act = me.who ? 'wave' : 'wipe'
  yield* pause(s, me.who ? 1.6 : 1.2)
  me.act = 'walk'
  yield* s.walk(a, { x: a.crew!.who ? 31 : 28, y: 30 })
  if (!me.who) s.say(a, pick(CONTRACTOR.leave), 2.4)
  yield* s.walk(a, { x: me.who ? 31 : 28, y: 34 })
  yield* pause(s, 0.3)
}

/* ---------- The work ---------- */

function* work(s: OfficeSim, show: Show, a: Actor, van: Car): Script {
  const me = a.crew!
  const f = floorOf(s.state.tier)
  const slow = 1 / show.pace
  /** On the trolley. */
  const hands: string[] = []
  const load = (id: string | null) => { const p = id && show.todo.get(id); me.cargo = p ? cargoOf(p, s.extraOf(p)) : null }
  const chat = (chance: number, secs = 2) => { if (!a.say && Math.random() < chance) s.say(a, pick(Math.random() < 0.6 ? CONTRACTOR.move : me.who ? CONTRACTOR.niece : CONTRACTOR.uncle), secs) }
  /** Nothing is in the way there but what's leaving right now. */
  const inTheWay = (q: Placed) => show.items.filter((p) => p.id !== q.id && !show.moving.has(p.id) && show.todo.has(p.id) && overlap(p, q))
  const middle = (p: Placed) => { const { w, h } = sizeOf(p); return { x: (p.x + w / 2) * T, y: layer(p) === 'wall' ? (f.y + 1) * T : (p.y + h) * T } }
  const far = (p: Placed) => { const m = middle(p); return Math.hypot(m.x - a.x, m.y - a.y) }

  /** From the van, what there's room for already (or anything, when it has to be). */
  const fetch = (any: boolean) => {
    const list = [...show.fresh].filter((id) => !show.claimed.has(id) && (any || !inTheWay(show.todo.get(id)!).length)).slice(0, show.load + 2)
    for (const id of list) { show.claimed.add(id); show.fresh.delete(id); hands.push(id) }
    van.van!.load = Math.min(1, show.fresh.size / 12)
    load(hands[0] ?? null)
  }
  const toVan = function* (any: boolean): Script {
    yield* s.walk(a, { x: me.who ? 31 : 28, y: 30 })
    yield* s.walk(a, { x: me.who ? 31 : 28, y: 34 })
    a.dir = me.who ? 'left' : 'right'
    fetch(any)
    yield* pause(s, 0.7 * slow)
    yield* s.walk(a, { x: me.who ? 31 : 28, y: 30 })
  }
  const pickUp = function* (id: string): Script {
    show.claimed.add(id)
    const p = show.items.find((x) => x.id === id)!
    yield* s.walkUp(a, () => s.beside(p, a))
    yield* pause(s, 0.8 * slow)
    show.items = show.items.filter((x) => x.id !== id)
    hands.push(id)
    load(id)
    dust(s, p)
    s.refresh()
    chat(0.25)
  }
  const putDown = function* (id: string): Script {
    const q = show.todo.get(id)!
    load(id)
    aside(s, q)
    yield* s.walkUp(a, () => s.beside(q, a))
    if (layer(q) === 'wall') {
      me.cargo = null
      me.hang = { p: q, k: 0 }
      const secs = HANG * Math.max(0.36, slow)
      while (me.hang.k < 1) me.hang.k = Math.min(1, me.hang.k + (yield) / secs)
      me.hang = null
    } else yield* pause(s, 0.6 * slow)
    hands.splice(hands.indexOf(id), 1)
    settle(id, q)
    load(hands[0] ?? null)
  }
  const settle = (id: string, q: Placed) => {
    aside(s, q)
    show.items = [...show.items.filter((x) => x.id !== id), { ...q }]
    show.todo.delete(id)
    show.moving.delete(id)
    dust(s, q)
    s.refresh()
  }
  /** Wheeled over as it stands, with whoever sits at it. */
  const wheel = function* (id: string): Script {
    show.claimed.add(id)
    const q = show.todo.get(id)!
    const p = show.items.find((x) => x.id === id)!
    me.cargo = null
    yield* s.walkUp(a, () => s.beside(p, a))
    yield* pause(s, 0.4 * slow)
    const owner = p.worker ? s.actors.get(p.worker) : null
    if (owner && owner.where === 'here' && !owner.working && !owner.say && Math.random() < 0.4) s.say(owner, pick(CONTRACTOR.team), 2.6)
    else chat(0.25)
    aside(s, q, p.worker)
    show.moving.set(id, q)
    s.refresh()
    dust(s, p)
    const { w, h } = sizeOf(q)
    const side = middle(q).x >= a.x ? 1 : -1
    // Whole pixels, or the picture gets blurred
    const at = { x: p.x * T, y: p.y * T }
    const glide = (x: number, y: number) => {
      at.x = x
      at.y = y
      p.x = Math.round(Math.max(f.x * T, Math.min((f.x + f.w - w) * T, x))) / T
      p.y = Math.round(Math.max(f.y * T, Math.min((f.y + f.h - h) * T, y))) / T
      for (const b of s.actors.values()) if (b.seat?.id === id && b.where === 'here') {
        s.sitAt(b, p)
        // Should they get up on the way
        const to = s.closest(tileOf(b))
        if (to) b.stand = spot(to.x, to.y)
      }
    }
    const go = s.walk(a, () => s.beside(q, a))
    for (let r = go.next(0); !r.done;) {
      const dt = yield
      r = go.next(dt)
      const k = 1 - Math.exp(-dt * 9)
      glide(at.x + (a.x + side * ((w * T) / 2 + 9) - (w * T) / 2 - at.x) * k, at.y + (a.y + 3 - h * T - at.y) * k)
    }
    const from = { ...at }
    for (let k = 0; k < 1;) { k = Math.min(1, k + (yield) / 0.3); glide(from.x + (q.x * T - from.x) * k, from.y + (q.y * T - from.y) * k) }
    settle(id, q)
    for (const b of s.actors.values()) if (b.seat?.id === id && b.where === 'here') s.sitAt(b, q)
  }

  // In they come, with what there's room for already.
  if (me.who) yield* pause(s, 0.5)
  fetch(false)
  yield* s.walk(a, { x: me.who ? 31 : 28, y: 30 })
  if (!me.who) s.say(a, pick(CONTRACTOR.arrive), 2.6)
  yield* s.walk(a, { x: me.who ? 30 : 29, y: f.y + f.h - 2 })
  const carried = me.cargo
  me.cargo = null
  me.act = me.who ? 'measure' : 'plan'
  a.dir = me.who ? 'right' : 'down'
  if (me.who) s.say(a, pick(CONTRACTOR.look), 2)
  yield* pause(s, 1.2)
  me.act = 'walk'
  me.cargo = carried

  let stuck = 0
  let emptying = hands.length > 0
  while (show.todo.size) {
    const near = (ids: string[]) => ids.sort((x, y) => far(show.todo.get(x)!) - far(show.todo.get(y)!))
    const ready = near(hands.filter((id) => !inTheWay(show.todo.get(id)!).length))
    emptying &&= ready.length > 0
    if (emptying) { stuck = 0; yield* putDown(ready[0]); continue }
    const left = show.items.filter((p) => show.todo.has(p.id) && !show.claimed.has(p.id))
    const cost = (p: Placed) => far(p) + (inTheWay(show.todo.get(p.id)!).length ? 130 : 0) - (hands.some((id) => overlap(p, show.todo.get(id)!)) ? 300 : 0)
    const light = left.filter((p) => !rides(p)).sort((x, y) => cost(x) - cost(y))
    if (light.length && (hands.length < show.load || !ready.length)) {
      yield* pickUp(light[0].id)
      emptying = hands.length >= show.load || light.length === 1
      continue
    }
    if (ready.length) { emptying = true; continue }
    const heavy = left.filter(rides).sort((x, y) => cost(x) - cost(y))
    // In a ring, the first one goes before its place is free; the other one of the two makes room meanwhile.
    if (heavy.length && (!inTheWay(show.todo.get(heavy[0].id)!).length || !show.moving.size || stuck > 1.5)) { stuck = 0; yield* wheel(heavy[0].id); continue }
    if (!hands.length && !heavy.length && show.fresh.size) { yield* toVan(stuck > 1.5); if (hands.length) { emptying = true; continue } }
    // What's in the way belongs to the other one: wait for it, but not for long.
    if (hands.length && stuck > 2.5) { stuck = 0; yield* putDown(hands[0]); continue }
    stuck += yield
  }
  // Both are done together.
  if (s.acting === show) s.finish(true)
}

/** Whoever stands where something goes makes room, unless they're on their way anyway. */
function aside(s: OfficeSim, q: Placed, owner?: string): void {
  if (layer(q)) return
  const { w, h } = sizeOf(q)
  const on = (x: number, y: number) => x >= q.x && y >= q.y && x < q.x + w && y < q.y + h
  for (const b of s.actors.values()) {
    if (b.where !== 'here' || b.moving || b.seat || b.crew || b.id === owner || (b.kind !== 'worker' && b.kind !== 'manager') || b.carry) continue
    const x = Math.floor(b.x / T)
    const y = Math.floor((b.y - 1) / T)
    if (!on(x, y)) continue
    let to: [number, number] | null = null
    for (let r = 1; r < 6 && !to; r++) for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, r], [r, -r], [-r, -r]]) if (!to && !on(x + dx, y + dy) && s.isFree(x + dx, y + dy)) to = [x + dx, y + dy]
    if (to) s.run(b, stepAside(s, b, { x: to[0], y: to[1] }))
  }
}

function* stepAside(s: OfficeSim, a: Actor, to: { x: number; y: number }): Script {
  yield* s.walk(a, to, true)
}

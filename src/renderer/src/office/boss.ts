/** The player: what they do by themselves, and what they're told to do. */
import { DRAWER_FULL, drawerHas, LITTLE, MANAGER, NOTES, owed, type Placed } from '../../../shared/office'
import { actOf } from '../../../shared/plot'
import { amountText } from '../room/safe'
import { awardWaits, pinUp, turnTo } from './board'
import { pick, rand } from './chance'
import { admireSeason, bringGift, giveSweets, isTree, waiting } from './festive'
import { idle, lifeOf } from './life'
import { YOU as MINE } from './lines'
import { plugIn, setUp, undone } from './network'
import { stroke } from './pets'
import type { Actor, Hit, OfficeSim, Script } from './sim'
import { drawerWithRoom, goTo, use } from './use'
import { seatsOf, spot, YOU, type Point } from './world'

const due = (s: OfficeSim): boolean => Date.now() >= s.state.payday.next && owed(s.state) - s.state.loan >= LITTLE

/** On auto: carries in deliveries, hands out the pay, and wanders about in between. */
export function* bossLife(s: OfficeSim, a: Actor): Script {
  for (;;) {
    yield
    if (s.asked && !s.asked.seen) { yield* toComputer(s, a); s.release(a); continue }
    if (waiting(s)) { yield* giveSweets(s, a); s.release(a); continue }
    if (awardWaits(s)) { yield* pinUp(s, a); s.release(a); continue }
    if (s.atDoor > 0) { yield* bringIn(s, a); s.release(a); continue }
    if (due(s)) { yield* payRound(s, a); s.release(a); continue }
    if (undone(s)) { yield* plugIn(s, a); s.release(a); continue }
    if (overflows(s) && s.t >= a.fileAt) { yield* sortNotes(s, a); s.release(a); continue }
    const piles = untidy(s)
    if (piles.length && (piles[0].n > 18 || Math.random() < 0.4)) { yield* tidy(s, a, piles.slice(0, 3).map((p) => p.id)); s.release(a); continue }
    const busy = [...s.actors.values()].filter((m) => (m.kind === 'worker' || m.kind === 'manager') && m.where === 'here' && m.working && m.sitting)
    if (busy.length && Math.random() < 0.35) { yield* visit(s, a, pick(busy)); s.release(a); continue }
    yield* idle(s, a)
  }
}

/** Desks with papers worth filing, the highest pile first. */
function untidy(s: OfficeSim): { id: string; n: number }[] {
  if (!drawerWithRoom(s)) return []
  return [MANAGER, ...s.state.workers.map((w) => w.id)].map((id) => ({ id, n: s.deskOf(id) ? s.papersOf(id) : 0 })).filter((p) => p.n > 6).sort((x, y) => y.n - x.n)
}

const overflows = (s: OfficeSim): boolean => !!s.item(NOTES) && drawerHas(s.state) >= DRAWER_FULL && !s.taken.has(`${NOTES}:0`)

/** Go through the overflowing drawer, and put what's in it with the older notes. */
function* sortNotes(s: OfficeSim, a: Actor): Script {
  a.fileAt = s.t + 20
  a.up = 'Tidying the notes drawer'
  const p = s.item(NOTES)
  if (!p || !(yield* goTo(s, a, p))) return
  a.up = 'Tidying the notes drawer'
  s.say(a, pick(MINE.papers), 2.4)
  a.low = true
  yield* s.hold(a, 2.4, ['type0', 'type1'], 3)
  a.low = false
  a.carry = 'papers'
  yield* s.hold(a, 1.6, ['one', 'type0'], 2)
  s.host.tidy()
  a.carry = null
  yield* s.hold(a, 0.6, 'type0')
}

/** From desk to desk for the papers, and into the drawer with them. */
function* tidy(s: OfficeSim, a: Actor, ids: string[]): Script {
  a.up = 'Tidying up papers'
  let some = false
  for (const id of ids) {
    if (!drawerWithRoom(s)) break
    if (!(yield* s.walkUp(a, () => { const d = s.deskTile(id); return d && s.next(spot(d.x, d.y), a) }))) continue
    if (Math.random() < 0.6) s.say(a, pick(MINE.papers), 2.4)
    // Whatever lies on the floor first
    if (s.papersOf(id) > 18) { a.low = true; yield* s.hold(a, 1.6, ['type0', 'type1'], 3); a.low = false }
    yield* s.hold(a, 1, ['one', 'type0'], 2)
    // From here on they count as filed, whatever comes up on the way.
    s.host.file(id)
    a.carry = 'papers'
    some = true
    yield* s.hold(a, 0.3)
  }
  const cabinet = s.item(NOTES)
  if (!some || !cabinet || !(yield* goTo(s, a, cabinet))) return
  yield* s.hold(a, 1.5, 'one')
  a.carry = null
  yield* s.hold(a, 0.6, 'type0')
}

/** What the player is up to there, also for sim.ask. */
export const AT_COMPUTER = 'At the computer'

/** To their own computer, where a question or a request waits. Without a desk of their own, Claude's has to do. */
export function* toComputer(s: OfficeSim, a: Actor): Script {
  const q = s.asked
  if (!q) return
  q.seen = true
  a.up = 'Going to the computer'
  const mine = s.deskOf(YOU)
  const at = mine ? yield* s.walk(a, () => s.deskTile(YOU), true) : yield* s.walkUp(a, () => { const d = s.deskTile(MANAGER); return d && s.next(spot(d.x, d.y), a) }, true)
  // Even if there's no way through, it gets asked.
  if (s.asked !== q) return
  const p = s.deskOf(YOU)
  if (at && p) s.sitAt(a, p)
  a.up = AT_COMPUTER
  s.host.computer(q.id)
  // What comes next shows up on the same screen.
  for (let now = q; s.asked; yield) {
    if (s.asked !== now) { now = s.asked; now.seen = true; s.host.computer(now.id) }
    a.arms = Math.floor(s.t * 0.7) % 3 ? 'mouse0' : 'chin'
  }
  yield* s.hold(a, 1.4)
}

/** Look over somebody's shoulder. */
function* visit(s: OfficeSim, a: Actor, m: Actor): Script {
  if (!(yield* s.walkUp(a, () => s.next(m.stand ?? m, a)))) return
  a.dir = m.x < a.x ? 'left' : 'right'
  a.up = `Watching ${m.name} work`
  if (Math.random() < 0.7) s.say(a, pick(['How’s it going?', 'Interesting…', 'Oh, what’s that?', 'Hm!', 'Don’t mind me']), 2.2)
  yield* s.hold(a, rand(4, 8), ['down', 'chin'], 0.4)
}

/** Sacks from the door into the safe. */
function* bringIn(s: OfficeSim, a: Actor): Script {
  a.up = 'Carrying in the tokens'
  if (!(yield* s.walk(a, { x: 31, y: 29 }))) { s.atDoor = 0; s.host.collect(); return }
  a.dir = 'up'
  yield* s.hold(a, 0.5, 'type0')
  a.carry = 'sack'
  s.atDoor = 0
  yield* putAway(s, a)
}

function* putAway(s: OfficeSim, a: Actor): Script {
  const there = yield* s.walkUp(a, () => s.atSafe(a))
  const safe = s.safe()
  if (!safe || !there) { a.carry = null; s.host.collect(); return }
  a.dir = 'up'
  s.safeDoor = 2
  yield* s.hold(a, 0.4, 'type0')
  a.carry = null
  s.coins({ x: a.x, y: a.y - 14 }, safe.mouth, 12)
  s.host.collect()
  yield* s.hold(a, 1.2, 'one')
  s.safeDoor = 0
}

/** Bills first, then an envelope for everybody. Whoever is at home finds theirs on the desk. */
export function* payRound(s: OfficeSim, a: Actor): Script {
  a.up = 'Payday'
  yield* s.walkUp(a, () => s.atSafe(a))
  const safe = s.safe()
  a.dir = 'up'
  s.safeDoor = 2
  yield* s.hold(a, 0.7, 'one')
  const bills = s.state.rent + s.state.manager.owed
  if (safe && bills >= LITTLE) { s.coins(safe.mouth, { x: safe.mouth.x + 30, y: safe.mouth.y - 60 }, 8); s.note({ x: safe.mouth.x + 26, y: safe.mouth.y - 30 }, `Bills ${amountText(-bills)}`, '#ffb0a0') }
  s.host.bills()
  a.carry = 'wages'
  yield* s.hold(a, 0.8)
  s.safeDoor = 0
  const left = s.state.workers.filter((w) => w.owed > 0).map((w) => w.id)
  while (left.length) {
    // Whoever is closest comes next.
    const place = (id: string): Point => { const m = s.actors.get(id); const d = s.deskOf(id); return m?.where === 'here' ? m.stand ?? m : d ? spot(d.x + 1, d.y + 1) : a }
    left.sort((x, y) => Math.hypot(place(x).x - a.x, place(x).y - a.y) - Math.hypot(place(y).x - a.x, place(y).y - a.y))
    const id = left.shift()!
    for (let tries = 0; tries < 3; tries++) {
      if (!(yield* s.walkUp(a, () => { const to = place(id); return to === a ? null : s.next(to, a) }))) break
      if (Math.hypot(place(id).x - a.x, place(id).y - a.y) < 44) break
    }
    const w = s.workerOf(id)
    if (!w || w.owed <= 0) continue
    a.up = `Paying ${w.name}`
    yield* s.hold(a, 0.35, 'one')
    s.handPay(a, w)
    yield* s.hold(a, 0.9, 'one')
  }
  a.carry = null
  a.up = ''
}

/** Who has it to themselves right now. Some things have more than one seat. */
const holder = (s: OfficeSim, a: Actor, p: Placed): Actor | undefined => {
  const by = (seatsOf(p.item) ?? [0]).map((_, i) => s.taken.get(`${p.id}:${i}`))
  return by.every((id) => id && id !== a.id) ? s.actors.get(by[0]!) : undefined
}

/** The player uses something. Whoever is only on their way to it does something else; whoever is at it may finish. */
function* myTurn(s: OfficeSim, a: Actor, p: Placed): Script {
  let until = 0
  for (let m = holder(s, a, p); m; m = holder(s, a, p)) {
    if (m.moving) { s.run(m, lifeOf(s, m)); break }
    if (!until) {
      yield* s.walkUp(a, () => s.next(m.stand ?? m, a), true)
      until = s.t + 40
      if (holder(s, a, p) !== m) continue
      s.say(a, pick(['After you!', 'No rush', 'I’ll wait']), 2)
    }
    if (s.t > until) { s.say(a, 'I’ll come back later', 2.4); return }
    a.up = `Waiting for ${m.name}`
    yield* s.hold(a, 0.3)
  }
  if (!(yield* use(s, a, p)) && !['pingpong', 'pool', 'foosball', 'cattree'].includes(actOf(p.item))) s.say(a, 'I can’t get there', 2.4)
}

/** The player was told to use something. `had`: what they carried when they were told. */
export function* orderTo(s: OfficeSim, a: Actor, hit: Hit, had: Actor['carry'] = null): Script {
  if (hit.kind === 'sacks') {
    if (!(yield* s.walk(a, { x: 31, y: 29 }, true))) return
    a.dir = 'up'
    if (s.atDoor <= 0) return
    yield* s.hold(a, 0.35, 'type0')
    a.carry = 'sack'
    s.atDoor = 0
    s.say(a, 'To the safe!', 1.6)
    return
  }
  if (hit.kind === 'pet') { yield* stroke(s, a, hit.id); return }
  if (hit.kind === 'treat') { yield* giveSweets(s, a, true); return }
  if (hit.kind === 'gift') { yield* bringGift(s, a, hit.id); return }
  if (hit.kind === 'tree') { const d = s.decor.find(isTree); if (d) yield* admireSeason(s, a, d); return }
  if (hit.kind === 'decor') { const d = s.decor[+hit.id]; if (d) yield* admireSeason(s, a, d); return }
  if (hit.kind === 'car') { const c = s.cars.find((x) => x.id === hit.id); if (c) yield* s.walk(a, s.kerb(c.x), true); a.dir = 'down'; return }
  if (hit.kind === 'person' || hit.kind === 'papers') {
    const m = s.actors.get(hit.id)
    if (m?.where !== 'here' || m === a) return
    if (!(yield* s.walkUp(a, () => s.next(m.stand ?? m, a), true))) return
    a.dir = m.x < a.x - 4 ? 'left' : m.x > a.x + 4 ? 'right' : m.y < a.y ? 'up' : 'down'
    const w = s.workerOf(m.id)
    if (had === 'wages' && w && w.owed > 0) s.handPay(a, w)
    return
  }
  const p = hit.kind === 'movers' ? undefined : s.item(hit.id)
  if (!p) return
  if (hit.kind === 'drawer') {
    if (!(yield* s.walkUp(a, () => { const q = s.item(p.id); return q ? s.beside(q, a) : null }, true))) return
    a.up = 'Looking through the drawer'
    a.low = true
    try { s.board.open = true; yield* s.hold(a, 2.6, ['one', 'type0'], 1.6) } finally { s.board.open = false; a.low = false }
    if (s.board.want && p.id === s.items('board')[0]?.id) yield* turnTo(s, a, s.board.want)
    return
  }
  if (p.item === 'network') {
    if (undone(s)) yield* setUp(s, a)
    else yield* s.walkUp(a, () => { const q = s.item(p.id); return q ? s.beside(q, a) : null }, true)
    return
  }
  if (p.item === 'desk' && p.worker === YOU) {
    if (s.asked) { yield* toComputer(s, a); return }
    if (!(yield* s.walk(a, () => s.deskTile(YOU), true))) return
    const q = s.deskOf(YOU)
    if (q) s.sitAt(a, q)
    a.up = 'At your desk'
    yield* s.hold(a, 1e9, ['mouse0', 'chin'], 0.4)
    return
  }
  if (p.item === 'safe') {
    if (had === 'sack') { yield* putAway(s, a); return }
    if (!(yield* s.walkUp(a, () => s.atSafe(a), true))) return
    a.dir = 'up'
    s.safeDoor = 2
    yield* s.hold(a, 0.6, 'one')
    if (had === 'wages') a.carry = null
    else if (owed(s.state) - s.state.loan >= LITTLE) { s.host.bills(); a.carry = 'wages'; s.say(a, 'Payday!', 1.8) }
    yield* s.hold(a, 0.6)
    s.safeDoor = 0
    return
  }
  if (p.item === 'desk' || p.item === 'manager' || p.item === 'board' || p.item === 'cabinet') {
    yield* s.walkUp(a, () => { const q = s.item(p.id); return q ? (q.item === 'board' || q.item === 'cabinet' ? s.beside(q, a) : s.next(spot(q.x + 1, q.y + 1), a)) : null }, true)
    // They asked for the other side on the way.
    if (p.item === 'board' && s.board.want && p.id === s.items('board')[0]?.id) yield* turnTo(s, a, s.board.want)
    return
  }
  yield* myTurn(s, a, p)
}

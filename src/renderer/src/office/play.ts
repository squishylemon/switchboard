/** Two people doing something together. */
import { ITEM, sizeOf, type Item, type Placed } from '../../../shared/office'
import { actOf } from '../../../shared/plot'
import { pick, rand, type Stand } from './chance'
import { fill, PLAY } from './lines'
import type { Actor, OfficeSim, Script } from './sim'
import { converse, remember, stageBetween } from './talk'
import { spot, T } from './world'

/** The other one walks to their place and stays until the first one is through. */
function* join(s: OfficeSim, m: Actor, a: Actor, at: Stand, up: string): Script {
  if (!(yield* s.walk(m, at))) return
  m.dir = at.dir
  m.up = up
  while (m.mate === a.id && a.mate === m.id) yield
}

/** Do something with somebody for a while; false when it didn't come to it. */
export function* together(s: OfficeSim, a: Actor, m: Actor, A: Stand, B: Stand, up: string, secs: number, act: (t: number) => void): Script<boolean> {
  s.claim(a, `@${A.x},${A.y}`)
  s.run(m, join(s, m, a, B, up))
  m.mate = a.id
  a.mate = m.id
  a.up = up
  if (!(yield* s.walk(a, A))) return false
  a.dir = A.dir
  const b = spot(B.x, B.y)
  const late = s.t + 14
  while (Math.hypot(m.x - b.x, m.y - b.y) > 1 || m.moving) {
    if (m.mate !== a.id || s.t > late) return false
    yield
  }
  const from = s.t
  while (s.t < from + secs && m.mate === a.id) { act(s.t - from); yield }
  if (m.mate === a.id) m.mate = null
  a.mate = null
  return s.t - from > secs / 2
}

/** Who has time for something together, friends first and rivals last. */
export function pals(s: OfficeSim, a: Actor): Actor[] {
  const list = [...s.actors.values()].filter((m) => m !== a && m.where === 'here' && m.open && !m.working && !m.mate && !m.moving && (m.kind !== 'you' || s.auto))
  const rank = (m: Actor) => (m.kind === 'worker' && a.kind === 'worker' ? { friends: 0, colleagues: 1, strangers: 2, rivals: 3 }[stageBetween(s, a, m)] : 2) + Math.random() * 1.5
  const ranks = new Map(list.map((m) => [m, rank(m)]))
  return list.sort((x, y) => ranks.get(x)! - ranks.get(y)!)
}

/** Walk over, ask, and wait for the answer. */
export function* invite(s: OfficeSim, a: Actor, m: Actor, ask: readonly string[], yes: readonly string[], chance: number): Script<boolean> {
  const ok = Math.random() < chance
  const values = { name: a.name, other: m.name }
  return (yield* converse(s, a, m, [[0, pick(ask)], [1, pick(ok ? yes : PLAY.no)]], values, 'Asking a colleague')) && ok
}

/** Ping-pong, pool or table football, against somebody if anybody has time. */
export function* match(s: OfficeSim, a: Actor, p: Placed): Script<boolean> {
  const act = actOf(p.item)
  const air = act !== p.item
  const pong = act === 'pingpong'
  // The player's own turn doesn't start with a round of questions.
  let m: Actor | undefined
  if (a.kind === 'you' && !s.auto) m = pals(s, a).find((x) => x.kind !== 'manager')
  else for (const x of pals(s, a).filter((x) => x.kind !== 'manager').slice(0, 2)) {
    if (yield* invite(s, a, x, PLAY[air ? 'airhockey' : (act as 'pingpong' | 'pool' | 'foosball')], pong && !air ? PLAY.yes : PLAY.yes.filter((l) => !/Pong|bat/.test(l)), x.kind === 'worker' && a.kind === 'worker' && stageBetween(s, a, x) === 'rivals' ? 0.6 : 0.8)) { m = x; break }
  }
  p = s.item(p.id) ?? p
  if (!s.claim(a, `${p.id}:0`)) return false
  const { w, h } = sizeOf(p)
  // At the ends of the table. At table football the players stand along its sides, if there's room.
  const free = (list: Stand[]): Stand | null => list.find((q) => s.isFree(q.x, q.y)) ?? null
  const across = (): [Stand | null, Stand | null] => [free([0, 1, 2].slice(0, h).map((d) => ({ x: p.x - 1, y: p.y + d, dir: 'right' }))), free([0, 1, 2].slice(0, h).map((d) => ({ x: p.x + w, y: p.y + d, dir: 'left' })))]
  const along = (): [Stand | null, Stand | null] => { const mid = w > 2 ? [1, 0, 2] : [0, 1]; return [free(mid.map((d) => ({ x: p.x + d, y: p.y - 1, dir: 'down' }))), free(mid.map((d) => ({ x: p.x + d, y: p.y + h, dir: 'up' })))] }
  const foos = act === 'foosball'
  const [first, second] = (w > h) !== foos ? [across, along] : [along, across]
  let [A, B] = first()
  if (foos && !(A && B)) { const other = second(); if (other[0] && other[1]) [A, B] = other }
  const up = air ? 'Playing air hockey' : pong ? 'Playing ping-pong' : foos ? 'Playing table football' : 'Playing pool'
  const ends = w > h ? [{ x: p.x * T - 1, y: p.y * T + 8 }, { x: (p.x + w) * T + 1, y: p.y * T + 8 }] : [{ x: (p.x + 1) * T, y: p.y * T - 16 }, { x: (p.x + 1) * T, y: (p.y + h) * T - 14 }]
  if (A && B && m?.where === 'here' && !m.working && !m.mate) {
    const by = m
    let hit = -1
    const ok = yield* together(s, a, m, A, B, up, rand(12, 20), (t) => {
      a.near = by.near = p.id
      const k = Math.floor(t / 0.62)
      for (const [who, mine] of [[a, 0], [by, 1]] as const) who.arms = pong ? (k % 2 === mine ? 'hit1' : 'hit0') : foos ? (Math.floor(t * 6 + mine * 1.5) % 3 ? 'type0' : 'type1') : k % 6 < 3 === (mine === 0) ? (Math.floor(t * 3) % 2 ? 'mouse1' : 'mouse0') : 'chin'
      if (k === hit) return
      hit = k
      if (pong) s.throwAt(ends[k % 2], ends[1 - (k % 2)], air ? '#e5534b' : '#ffffff', air ? 0.4 : 0.6, air ? 1 : 13)
    })
    if (!ok) return false
    const win = Math.random() < 0.5 ? a : by
    const lost = win === a ? by : a
    s.say(win, pick(PLAY.won), 2.4)
    win.face = 'happy'
    yield* s.hold(a, 1.6, win === a ? 'up' : 'down')
    s.say(lost, fill(pick(PLAY.lost), { other: win.name }), 2.4)
    remember(s, a, by, stageBetween(s, a, by) === 'rivals' ? -1 : 3)
    for (const x of [a, by]) if (x.kind === 'worker') s.host.did(x.id, ITEM[p.item].gives as NonNullable<Item['gives']>)
    yield* s.hold(a, 1.2, win === a ? 'up' : 'down')
    return true
  }
  const at = A ?? B
  if (!at || !(yield* s.walk(a, at))) return false
  a.dir = at.dir
  a.up = up
  yield* s.hold(a, rand(7, 12), pong ? ['hit0', 'hit1'] : foos ? ['type0', 'type1'] : ['mouse0', 'mouse1'], 1.6)
  if (a.kind === 'worker') s.host.did(a.id, { fun: 25 })
  return true
}

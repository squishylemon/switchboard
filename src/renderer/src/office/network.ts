/** The office's network: where its cables run, what goes through them, and how the player lays them. */
import { floorOf, ITEM, MANAGER, sizeOf, WORLD, type Placed } from '../../../shared/office'
import { pick } from './chance'
import { YOU as MINE } from './lines'
import { knownOf, lately, rackOf, useOf, type Net } from './rack'
import type { Actor, OfficeSim, Script } from './sim'
import { spot, T, type Point } from './world'

type G = CanvasRenderingContext2D

export interface Cable {
  /** The desk it goes to (the id of the item), and whose that is. */
  id: string
  who: string
  /** Its corners, from the rack to the desk, and how far along each one is. */
  pts: Point[]
  at: number[]
  len: number
  color: string
}

const COLORS = ['#3f6ea8', '#c9a23a', '#5a9a52', '#b0504a', '#8a8f9c', '#8a62a8', '#cf8a4a']
/** Next to each other in a bundle, the first in the middle. */
const LANES = [0, 2, -2, 4, -4, 6, -6]
const W = WORLD.w

/** The way for every cable: along the walls and under the furniture, and together with others for as long as possible. */
export function layOut(items: Placed[], tier: number): Cable[] {
  const rack = items.find((p) => p.item === 'network')
  if (!rack) return []
  const f = floorOf(tier)
  const cost = new Float64Array(W * WORLD.h).fill(Infinity)
  for (let y = f.y; y < f.y + f.h; y++) for (let x = f.x; x < f.x + f.w; x++) cost[y * W + x] = y === f.y ? 0.6 : x === f.x || x === f.x + f.w - 1 || y === f.y + f.h - 1 ? 0.8 : 1.6
  for (const p of items) {
    const kind = ITEM[p.item]?.kind
    if (!kind || kind === 'wall' || kind === 'floor') continue
    const { w, h } = sizeOf(p)
    const desk = p.item === 'desk' || p.item === 'manager'
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      // Not where somebody's chair rolls.
      const chair = desk && j === (p.turn ? 0 : 1)
      const n = (p.y + j) * W + p.x + i
      if (cost[n] < Infinity) cost[n] = chair ? 3 : Math.min(cost[n], 0.9)
    }
  }
  // Nobody should trip in the doorway.
  for (let x = 27; x < 33; x++) for (let y = f.y + f.h - 2; y < f.y + f.h; y++) cost[y * W + x] = 6
  const end = (p: Placed): number => (p.y + (p.turn && p.item === 'desk' ? 1 : 0)) * W + p.x + 1
  const from = rack.y * W + rack.x
  const far = (p: Placed) => Math.abs(p.x + 1 - rack.x) + Math.abs(p.y - rack.y)
  const desks = items.filter((p) => p.item === 'desk' || p.item === 'manager').sort((a, b) => far(a) - far(b) || a.x - b.x || a.y - b.y)
  return desks.map((p, i) => {
    const way = search(cost, from, end(p))
    for (const n of way) cost[n] = Math.min(cost[n], 0.3)
    const lane = LANES[i % LANES.length]
    const at = (n: number): Point => { const x = n % W; const y = Math.floor(n / W); return { x: x * T + (x === f.x ? 7 : 8) + lane, y: y * T + (y === f.y ? 7 : y === f.y + f.h - 1 ? 9 : 8) + lane } }
    const all = way.map(at)
    const pts = all.filter((q, k) => !k || k === all.length - 1 || !((all[k - 1].x === q.x && all[k + 1].x === q.x) || (all[k - 1].y === q.y && all[k + 1].y === q.y)))
    const lens = [0]
    for (let k = 1; k < pts.length; k++) lens.push(lens[k - 1] + Math.abs(pts[k].x - pts[k - 1].x) + Math.abs(pts[k].y - pts[k - 1].y))
    return { id: p.id, who: p.item === 'manager' ? MANAGER : p.worker ?? '', pts, at: lens, len: lens[lens.length - 1] ?? 0, color: COLORS[i % COLORS.length] }
  })
}

/** The cheapest way over the floor, with few corners. */
function search(cost: Float64Array, from: number, to: number): number[] {
  const step = [1, -1, W, -W]
  // One place for each direction somebody can come from.
  const best = new Float64Array(cost.length * 4).fill(Infinity)
  const came = new Int32Array(cost.length * 4).fill(-1)
  const buckets: number[][] = []
  const push = (k: number, c: number) => { best[k] = c; (buckets[Math.floor(c * 10)] ??= []).push(k) }
  for (let d = 0; d < 4; d++) push(from * 4 + d, 0)
  for (let b = 0; b < buckets.length; b++) for (let i = 0; i < (buckets[b]?.length ?? 0); i++) {
    const k = buckets[b][i]
    if (Math.floor(best[k] * 10) < b) continue
    const n = k >> 2
    if (n === to) {
      const out: number[] = []
      for (let q = k; q >= 0; q = came[q]) if (out[0] !== q >> 2) out.unshift(q >> 2)
      return out
    }
    for (let d = 0; d < 4; d++) {
      const m = n + step[d]
      if (!(cost[m] < Infinity)) continue
      const c = best[k] + cost[m] + (n !== from && d !== (k & 3) ? 0.9 : 0)
      if (c < best[m * 4 + d]) { came[m * 4 + d] = k; push(m * 4 + d, c) }
    }
  }
  return []
}

/** The cables that are plugged in, in the order of the ports. The manager's comes with the switch. */
export function pluggedIn(s: OfficeSim): Cable[] {
  const n = s.state.network
  return n.router && n.switch ? s.cables.filter((c) => c.who === MANAGER || n.wired.includes(c.id)) : []
}

/** How the rack looks right now. */
export const netOf = (s: OfficeSim): Net => ({
  router: s.state.network.router, switch: s.state.network.switch, step: rackOf(s.state),
  ports: pluggedIn(s).map((c) => useOf(s.liveOf(c.who), s.online(c.who))),
  known: lately(knownOf(s.state.id))
})

/* ---------- Drawing ---------- */

/** A cable up to a point along it. */
export function drawCable(g: G, c: Cable, color = c.color, upTo = c.len): void {
  for (const [dy, ink] of [[1, 'rgba(40,20,10,0.35)'], [0, color]] as const) {
    g.fillStyle = ink
    for (let i = 1; i < c.pts.length && c.at[i - 1] < upTo; i++) {
      const p = c.pts[i - 1]
      const q = c.pts[i]
      const k = Math.min(1, (upTo - c.at[i - 1]) / (c.at[i] - c.at[i - 1]))
      const x = Math.round(p.x + (q.x - p.x) * k)
      const y = Math.round(p.y + (q.y - p.y) * k)
      g.fillRect(Math.min(p.x, x), Math.min(p.y, y) + dy, Math.abs(x - p.x) + 1, Math.abs(y - p.y) + 1)
    }
  }
}

/** Something going through it, there and back. */
export function drawTraffic(g: G, c: Cable, t: number, still: boolean): void {
  if (still) { drawCable(g, c, '#d8fff0'); return }
  const n = 1 + Math.floor(c.len / 110)
  for (let i = 0; i < n * 2; i++) {
    const out = i % 2 === 0
    const k = (t * 74 + (i * c.len) / (n * 2)) % c.len
    const d = out ? c.len - k : k
    let s = 1
    while (s < c.pts.length - 1 && c.at[s] < d) s++
    const p = c.pts[s - 1]
    const q = c.pts[s]
    const m = (d - c.at[s - 1]) / Math.max(1, c.at[s] - c.at[s - 1])
    const x = Math.round(p.x + (q.x - p.x) * m)
    const y = Math.round(p.y + (q.y - p.y) * m)
    g.fillStyle = out ? 'rgba(255,240,170,0.35)' : 'rgba(120,255,210,0.35)'
    g.fillRect(x - 1, y - 1, 3, 3)
    g.fillStyle = out ? '#fff6c8' : '#a8ffe0'
    g.fillRect(x, y, 1, 1)
  }
}

/** How far a point is from a cable. */
export function away(c: Cable, p: Point): number {
  let least = Infinity
  for (let i = 1; i < c.pts.length; i++) {
    const a = c.pts[i - 1]
    const b = c.pts[i]
    const dx = Math.max(Math.min(a.x, b.x) - p.x, 0, p.x - Math.max(a.x, b.x))
    const dy = Math.max(Math.min(a.y, b.y) - p.y, 0, p.y - Math.max(a.y, b.y))
    least = Math.min(least, Math.max(dx, dy))
  }
  return least
}

/* ---------- Plugging it in ---------- */

/** What comes next: the router, the switch, then one desk after the other. Null when it's all done. */
export function undone(s: OfficeSim): string | null {
  const n = s.state.network
  const can = (id: string) => (s.wiredAt.get(id) ?? 0) < s.t
  if (!s.items('network').length) return null
  if (!n.router) return can('router') ? 'router' : null
  if (!n.switch) return can('switch') ? 'switch' : null
  return s.cables.find((c) => c.who !== MANAGER && !n.wired.includes(c.id) && can(c.id))?.id ?? null
}

/** Tell the main process. If it doesn't take it, there's no second try for a while. */
export function plug(s: OfficeSim, what: string): void {
  s.wiredAt.set(what, s.t + 60)
  s.host.wire(what)
}

/** The next step by hand: at the rack for the router and the switch, and on to a desk with a cable. */
export function* plugIn(s: OfficeSim, a: Actor): Script {
  const what = undone(s)
  const rack = s.items('network')[0]
  if (!what || !rack) return
  try {
    const cable = what !== 'router' && what !== 'switch'
    a.up = cable ? 'Laying a network cable' : `Setting up the ${what}`
    if (!(yield* s.walkUp(a, () => { const p = s.item(rack.id); return p ? s.beside(p, a) : null }))) { plug(s, what); return }
    a.low = true
    if (!cable) {
      s.say(a, pick(MINE.network), 2.6)
      yield* s.hold(a, 3.4, ['crimp0', 'crimp1'], 3)
      plug(s, what)
      s.puff(a, 'check')
      const late = s.t + 3
      while (s.t < late && !s.state.network[what]) yield
      return
    }
    yield* s.hold(a, 1.6, ['crimp0', 'crimp1'], 3)
    a.low = false
    a.carry = 'cable'
    const goal = () => { const d = s.item(what); if (!d) return null; const c = s.chair(d).tile; return s.next(spot(c.x, c.y), a) }
    const to = goal()
    if (to) {
      const end = spot(to.x, to.y)
      const whole = Math.max(1, Math.hypot(end.x - a.x, end.y - a.y))
      s.laying = { id: what, k: 0 }
      // It unrolls behind them as they get closer.
      s.unroll = () => { if (s.laying) s.laying.k = Math.max(s.laying.k, Math.min(1, 1 - Math.hypot(end.x - a.x, end.y - a.y) / whole)) }
      const there = yield* s.walkUp(a, goal)
      s.unroll = null
      if (there && s.laying) s.laying.k = 1
      if (there) {
        a.carry = null
        a.low = true
        if (Math.random() < 0.7) s.say(a, pick(MINE.crimp), 2.4)
        yield* s.hold(a, 2.8, ['crimp0', 'crimp1'], 3)
      }
    }
    plug(s, what)
    s.puff(a, 'check')
    a.low = false
    yield* s.hold(a, 0.5, 'one')
    // The line stays where it is until it's known to be plugged in.
    const late = s.t + 3
    while (s.t < late && !s.state.network.wired.includes(what)) yield
  } finally {
    s.laying = null
    s.unroll = null
    a.low = false
    if (a.carry === 'cable') a.carry = null
  }
}

/** All of it, one after the other, when the player is told to. */
export function* setUp(s: OfficeSim, a: Actor): Script {
  while (undone(s)) { yield* plugIn(s, a); yield }
}

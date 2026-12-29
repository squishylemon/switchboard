/**
 * What goes on outside: how high the grass is, how much snow lies on the paving, whether it rains, who walks by, and the
 * firms that see to it all. The pictures are in outside.ts, cars and the courier in street.ts.
 *
 * Grass, snow and trees aren't counted up: each comes from when somebody last saw to it, so they go on while the office is
 * closed. A visit counts from its beginning. Whatever breaks it off, the work is done and there's never a second one owed.
 */
import { dice, floorOf, MANAGER, rollLook, type LookSpec } from '../../../shared/office'
import type { Season } from '../../../shared/season'
import { pick, rand } from './chance'
import { FIRM, OUTSIDE, PASSER } from './lines'
import {
  birdAt, CREW, drawBird, drawFalling, drawHeap, drawCone, drawPuddles, drawGrowth, drawSquirrel, drawTrimmer, findTrees, makeLawn, newGrass, PACE, REACH, squirrelAt, walkerRoom,
  type BirdKind, type Lawn, type Tool, type Tree, type Walker, type WalkerKind
} from './outside'
import { snows } from './when'
import { newSwept, sweep, type Moment, type SnowCover, type Swept } from './seasons'
import type { Actor, Car, OfficeSim, Script } from './sim'
import { LANE, LOWER, PARKED, pause, stroll, UPPER, WAY } from './street'
import { DOOR, OUT, PAD, RAMP_IN, RAMP_OUT, route, spot, T, tileOf, WW, type Point } from './world'

const MIN = 60_000

/* ---------- The switch ---------- */

// Kept on this computer only, for all studios, like the seasons.
const KEY = 'office-outside'
export const outsideOn = (): boolean => localStorage.getItem(KEY) !== 'off'
export const setOutside = (on: boolean): void => { if (on) localStorage.removeItem(KEY); else localStorage.setItem(KEY, 'off') }

/* ---------- The weather ---------- */

/** The same number from 0 to 1 for the same place or time each time. */
const chance = (a: number, b = 0): number => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v) }

/** The weather stays for this long, and takes a few minutes to change. */
const SPELL = 25 * MIN
const TURN = 3 * MIN
/** Something that's different from spell to spell, without a jump in between. */
function spells(now: number, of: (n: number) => number): number {
  const n = Math.floor(now / SPELL)
  const k = Math.min(1, (now - n * SPELL) / TURN)
  return of(n - 1) * (1 - k) + of(n) * k
}
const rainAt = (now: number): number => spells(now, (n) => (chance(n, 5) < 0.15 ? 0.35 + 0.65 * chance(n, 6) : 0))
const snowAt = (now: number): number => spells(now, (n) => 0.2 + 0.8 * chance(n, 7))
/** How hard it snows (at Christmas) or rains, 0 to 1. */
export const fallingAt = (season: Season | null, now = Date.now()): number => (season === 'christmas' ? (snows() ? snowAt(now) : 0) : rainAt(now))
/** How much water stands about: it takes half an hour to dry. */
export function wetAt(season: Season | null, now = Date.now()): number {
  if (season === 'christmas') return 0
  let wet = 0
  for (let i = 0; i < 10; i++) wet = Math.max(wet, rainAt(now - i * TURN) * (1 - i / 10))
  return wet
}

/* ---------- Since when ---------- */

interface Since { mown: number; ploughed: number; bins: number; trees: Record<string, number> }
const stored = new Map<string, Since>()
const place = (id: string) => `${KEY}-since:${id}`
/** When everything was last seen to at a studio. */
export function sinceOf(id: string): Since {
  const known = stored.get(id)
  if (known) return known
  const now = Date.now()
  let s: Since = { mown: now - 50 * MIN, ploughed: now - 25 * MIN, bins: now - 60 * MIN, trees: {} }
  try { const old = JSON.parse(localStorage.getItem(place(id)) ?? 'null'); if (old && typeof old === 'object') s = { ...s, ...old, trees: { ...old.trees } } } catch { /* then it starts anew */ }
  stored.set(id, s)
  // Now, or the grass would start anew each time until the first visit
  keep(id)
  return s
}
const keep = (id: string): void => { try { localStorage.setItem(place(id), JSON.stringify(sinceOf(id))) } catch { /* only for as long as the app is open, then */ } }

/** How fast grass grows, from January on. */
const GROWTH = [0.1, 0.1, 0.5, 0.9, 1.2, 1.2, 1, 1, 0.9, 0.7, 0.4, 0.1]
/** Time to call somebody, and how long it takes to get there in July. */
const HIGH = 0.55
const GROWS = 75 * MIN
/** How high the lawn is, 0 to 1. */
export function grassAt(id: string, now = Date.now()): number {
  return Math.min(0.85, 0.04 + Math.max(0, now - sinceOf(id).mown) / GROWS * HIGH * GROWTH[new Date(now).getMonth()])
}
/** How much of the paving has snowed in again, 0 to 1. */
export function snowedIn(id: string, now = Date.now()): number {
  const from = Math.max(sinceOf(id).ploughed, now - 6 * 60 * MIN)
  let sum = 0
  for (let t = from; t < now; t += 5 * MIN) sum += snowAt(t) * Math.min(5 * MIN, now - t)
  return Math.min(1, sum / (55 * MIN))
}
const treeKey = (t: Tree) => `${t.x},${t.y}`
/** How bushy a tree is, 0 to 1. Those further off stay as they are. */
function grownAt(s: OfficeSim, y: Yard, t: Tree, now: number): number {
  if (!y.near.has(t)) return 0.1 + 0.6 * chance(t.x, t.y)
  const { trees } = sinceOf(s.state.id)
  let at = trees[treeKey(t)]
  if (at === undefined) { at = trees[treeKey(t)] = now - chance(t.x, t.y) * 130 * MIN; keep(s.state.id) }
  return Math.min(1, Math.max(0, now - at) / (110 * MIN))
}

/* ---------- The ground ---------- */

interface Box { x: number; y: number; w: number; h: number }
/** What the painted ground has on top of it. It's made with the ground and stays as long. */
export interface Yard {
  trees: Tree[]
  /** Those of the garden round the building, which somebody trims. */
  near: Set<Tree>
  /** The garden, which somebody mows. Beyond it's a meadow and keeps its height. */
  zone: Box
  /** Null while snow lies. */
  lawn: Lawn | null
  cover: SnowCover | null
  swept: Swept
  /** The ground with its lawn, so that a frame has only one picture to draw. Null: the ground itself. */
  shown: HTMLCanvasElement | null
  /** Whose garden it shows right now. */
  id: string
  /** How high the grass and the snow were when each strip was last painted. */
  strips: number[]
}

const CELL = 8
const COLS = Math.ceil((WW + PAD.x * 2) / CELL)
/** As wide as what's painted again at once. */
const STRIP = 96

/** Call it with a new ground, before it's dressed up. `season` says whether there's snow instead of a lawn. */
export function makeYard(s: OfficeSim, ground: HTMLCanvasElement, season: Season | null, tier: number): Yard {
  const f = floorOf(tier)
  const zone = { x: Math.max(0, f.x * T - 160), y: Math.max(0, f.y * T - 140), w: 0, h: 0 }
  zone.w = Math.min(WW, (f.x + f.w) * T + 160) - zone.x
  zone.h = OUT.path - zone.y
  const trees = findTrees(ground)
  const near = new Set(trees.filter((t) => t.x > zone.x + 16 && t.x < zone.x + zone.w - 16 && t.y > zone.y + 36 && t.y < zone.y + zone.h - 6))
  const y: Yard = { trees, near, zone, lawn: null, cover: null, swept: newSwept(), shown: null, id: s.state.id, strips: [] }
  if (season === 'christmas' && s.snow) return y
  const wild = newGrass(0.2 + 0.25 * GROWTH[new Date().getMonth()])
  y.lawn = makeLawn(ground, season, tier, grown(y, wild, grassAt(s.state.id), zone))
  y.shown = document.createElement('canvas')
  y.shown.width = ground.width
  y.shown.height = ground.height
  return y
}

/** The lawn at a height, in stripes as long as it's short. */
function grown(y: Yard, grass: Lawn['grass'], h: number, area: Box): Lawn['grass'] {
  const from = { x: Math.max(area.x, y.zone.x), y: Math.max(area.y, y.zone.y) }
  const to = { x: Math.min(area.x + area.w, y.zone.x + y.zone.w), y: Math.min(area.y + area.h, y.zone.y + y.zone.h) }
  for (let j = Math.floor((from.y + PAD.y) / CELL); j < (to.y + PAD.y) / CELL; j++) for (let i = Math.floor((from.x + PAD.x) / CELL); i < (to.x + PAD.x) / CELL; i++) {
    const k = j * COLS + i
    grass.high[k] = Math.min(255, 255 * h * (0.75 + 0.5 * chance(i >> 2, j >> 2)))
    grass.cut[k] = h > 0.35 ? 0 : grass.cut[k] || 1 + ((i >> 1) & 1)
  }
  return grass
}

/** The ground and the lawn into one picture: all of it, or a part of the world. No grass grows inside the building, so that goes without. */
export function compose(y: Yard, ground: HTMLCanvasElement, area: Box = { x: -PAD.x, y: -PAD.y, w: ground.width, h: ground.height }, grass = true): void {
  if (!y.shown || !y.lawn) return
  const g = y.shown.getContext('2d')!
  const [x0, y0] = [Math.max(0, Math.floor(area.x + PAD.x)), Math.max(0, Math.floor(area.y + PAD.y))]
  const [w, h] = [Math.min(ground.width - x0, Math.ceil(area.w)), Math.min(ground.height - y0, Math.ceil(area.h))]
  if (w <= 0 || h <= 0) return
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.drawImage(ground, x0, y0, w, h, x0, y0, w, h)
  g.setTransform(1, 0, 0, 1, PAD.x, PAD.y)
  if (grass) y.lawn.draw(g, { x: x0 - PAD.x, y: y0 - PAD.y, w, h }, { t: 0, still: true, dark: 0 })
}

/** The paving: the way along the building, the car park, the road and its pavements. */
const PAVING = { y: OUT.path - 16, h: OUT.grass + 16 - (OUT.path - 16) }

/** One strip of the garden, or of the paving, is brought up to date when it has changed enough to see. Snow on a new ground, and another studio's garden, come all at once. */
export function tendGround(s: OfficeSim, y: Yard, ground: HTMLCanvasElement): void {
  if (s.firm === 'mowing' || s.firm === 'roads') return
  const { id } = s.state
  const other = y.id !== id
  if (other) { y.id = id; y.strips = [] }
  const all = other || (!!y.cover && !y.strips.length)
  const now = y.lawn ? grassAt(id) : snowedIn(id)
  const area = y.lawn ? y.zone : { x: -PAD.x, w: ground.width, ...PAVING }
  const n = Math.ceil(area.w / STRIP)
  for (let i = 0; i < n; i++) {
    if (Math.abs((y.strips[i] ?? (y.lawn && !other ? now : 0)) - now) < 0.015) continue
    y.strips[i] = now
    const part = { x: area.x + i * STRIP, y: area.y, w: Math.min(STRIP, area.x + area.w - i * STRIP - area.x), h: area.h }
    if (y.lawn) {
      grown(y, y.lawn.grass, now, part)
      y.lawn.paint(part)
      compose(y, ground, { x: part.x - 8, y: part.y - 16, w: part.w + 16, h: part.h + 16 })
    } else if (y.cover) {
      sweep(y.swept, part.x, part.y, part.w, part.h, 1 - now)
      // A little of the strip before it as well: snow is heaped up along what's clear, and there was more of that then
      y.cover.paint(1, y.swept, { ...part, x: part.x - 16, w: part.w + 16 })
    }
    if (!all) return
  }
}

/* ---------- Every second ---------- */

export type FirmId = keyof typeof FIRM

/** What somebody from a firm has at hand. */
export interface Job { firm: FirmId; tool: Tool | null; tree: Tree | null; left: boolean; /** Working on the spot. */ busy: boolean }
/** What lies or stands about while a firm is there. */
export interface Lying { x: number; y: number; kind: 'cone' | 'branches'; size: number }

/** Too dark to see what one is doing, or children at the door who come first. */
const day = (s: OfficeSim): boolean => s.scene.dark < 0.4

export function tendOutside(s: OfficeSim, ground: HTMLCanvasElement | null): void {
  const y = s.yard
  if (!y || !ground) return
  tendGround(s, y, ground)
  const on = outsideOn() && !s.still
  if (s.t > s.firmAt) {
    s.firmAt = s.t + 60
    if (!s.firm && !s.acting && !s.visit && !s.cars.some((c) => c.van)) {
      const next = due(s, y)
      if (next && on) { s.firmAt = s.t + rand(300, 600); call(s, y, next) }
      // Nobody is seen, but the work gets done.
      else if (next) done(s, y, next)
    }
  }
  if (!on) return
  if (s.t > s.walkerAt) {
    const hour = new Date().getHours()
    const late = hour < 6 || hour >= 22
    s.walkerAt = s.t + (late ? rand(110, 260) : rand(28, 85)) * (fallingAt(s.season) > 0.5 && s.season !== 'christmas' ? 2 : 1)
    s.street(passer(s, late))
  }
  meet(s)
}

/** Which firm there's something to do for. */
function due(s: OfficeSim, y: Yard): FirmId | null {
  const { id } = s.state
  const now = Date.now()
  if (y.cover && snowedIn(id) > 0.55) return 'roads'
  if (!day(s)) return null
  const dry = y.lawn && rainAt(now) < 0.1
  if (dry && grassAt(id) >= HIGH) return 'mowing'
  if (dry && bushy(s, y).length) return 'trees'
  return now - sinceOf(id).bins > 150 * MIN ? 'bins' : null
}

const bushy = (s: OfficeSim, y: Yard): Tree[] => {
  const now = Date.now()
  return [...y.near].map((t) => ({ t, n: grownAt(s, y, t, now) })).filter((x) => x.n > 0.8 && beside(s, x.t)).sort((a, b) => b.n - a.n).slice(0, 3).map((x) => x.t)
}

/** From now on it counts as done. */
function done(s: OfficeSim, y: Yard, firm: FirmId): void {
  const since = sinceOf(s.state.id)
  const now = Date.now()
  if (firm === 'mowing') since.mown = now
  else if (firm === 'roads') since.ploughed = now
  else if (firm === 'bins') since.bins = now
  else for (const t of bushy(s, y)) since.trees[treeKey(t)] = now
  keep(s.state.id)
}

/** The firms are asked for as soon as there's something to do. For tests, too. */
export function call(s: OfficeSim, y: Yard, firm: FirmId): void {
  if (firm === 'roads') s.street(ploughing(s, y))
  else s.street(visit(s, y, firm))
  // The trees get theirs one by one, or the leaves would be off before the ladder's up.
  if (firm !== 'trees') done(s, y, firm)
  s.firm = firm
}

/* ---------- The firms ---------- */

/** The firms have a place of their own, at the end of the car park where nobody else goes. */
const STOP = 876
const CREW_AT = { x: 53, y: 30 }

/** As long as the garden they came for is still there. */
const still = (s: OfficeSim, y: Yard): boolean => s.yard === y && y.id === s.state.id

const chat = (s: OfficeSim, a: Actor, firm: FirmId, chances = 0.02): void => { if (!a.say && Math.random() < chances) s.say(a, pick(FIRM[firm].work), 2.6) }

function hand(s: OfficeSim, firm: FirmId, who: 0 | 1, tool: Tool | null, at: Point): Actor {
  const id = `firm${who}`
  s.actors.delete(id)
  const a = s.outsider(id, CREW[firm][who])
  return Object.assign(a, { ...at, where: 'here' as const, pace: 1, job: { firm, tool, tree: null, left: false, busy: false } satisfies Job })
}

function* visit(s: OfficeSim, y: Yard, firm: Exclude<FirmId, 'roads'>): Script {
  const kind = ({ mowing: 'mowvan', trees: 'treevan', bins: 'rubbish' } as const)[firm]
  const c: Car = { id: 'firm', spec: { kind: 'van', color: 0, extra: 'none' }, van: { kind, working: false, load: 0 }, x: s.edge(1), y: UPPER, dir: 'left', v: 110, moving: false, seq: 0, flash: 0 }
  s.cars.push(c)
  yield* s.drive(c, [{ x: RAMP_IN, dir: 'left', max: 150 }, { y: LANE + 8, dir: 'up', max: 75 }, { x: STOP, dir: 'right', max: 100 }, { y: PARKED, dir: 'up', max: 45 }])
  c.van!.working = true
  yield* pause(s, 0.8)
  const work = { mowing: mow, trees: trim, bins: empty }[firm]
  const at = [spot(CREW_AT.x, CREW_AT.y), spot(CREW_AT.x - 1, CREW_AT.y)]
  const crew = ([0, 1] as const).map((who) => hand(s, firm, who, firm === 'mowing' ? (who ? 'mower' : 'rideon') : null, at[who]))
  const shared = { left: null as Run[] | null, trees: firm === 'trees' ? bushy(s, y) : [] }
  let first = true
  for (const a of crew) a.script = (function* (): Script {
    yield* work(s, y, a, c, shared)
    // Whatever is left goes along with it.
    if (first && firm === 'mowing' && still(s, y)) { first = false; yield* tidy(s, y) }
    if (a === crew[0] && still(s, y)) { s.say(a, pick(FIRM[firm].done), 3); yield* pause(s, 2) }
    yield* go(s, a, spot(CREW_AT.x, CREW_AT.y))
  })()
  while (crew.some((a) => s.actors.get(a.id) === a)) yield
  s.lying = []
  yield* pause(s, 0.8)
  c.van!.working = false
  yield* s.drive(c, [{ y: LANE + 8, dir: 'up', max: 32 }, { x: RAMP_OUT, dir: 'left', max: 60 }, { y: LOWER + 8, dir: 'down', max: 60 }, { x: s.edge(1), dir: 'right', max: 150 }])
  s.cars = s.cars.filter((x) => x !== c)
  s.firm = null
}

/** To a place outside, round trees and the pond. Whatever has wheels is a little quicker than feet. */
function* go(s: OfficeSim, a: Actor, to: Point, speed = 50, map = around(s)): Script<boolean> {
  const path = route(map, tileOf(a), tileOf(to))
  if (!path) return false
  for (const p of path) yield* line(s, a, p.x, p.y, speed)
  a.moving = false
  return true
}
/** In a straight line. `each` is told after every step. */
function* line(s: OfficeSim, a: Actor, x: number, y: number, speed: number, each?: () => void): Script {
  const [dx, dy] = [x - a.x, y - a.y]
  if (Math.hypot(dx, dy) > 0.5) a.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up'
  for (;;) {
    const d = Math.hypot(x - a.x, y - a.y)
    if (d < 0.05) return
    a.moving = true
    const m = Math.min(d, speed * (yield))
    a.x += ((x - a.x) / d) * m
    a.y += ((y - a.y) / d) * m
    a.stride += m
    each?.()
  }
}

/** Where nobody can walk or drive outside: what blocks the way, and under the crowns of the trees. */
function around(s: OfficeSim): Uint8Array {
  const map = s.blocked.slice()
  const f = floorOf(s.state.tier)
  for (let y = f.y; y < f.y + f.h; y++) map.fill(1, y * 60 + f.x, y * 60 + f.x + f.w)
  for (const t of s.yard?.trees ?? []) for (let y = Math.floor((t.y - 34) / T); y <= Math.floor(t.y / T); y++) for (let x = Math.floor((t.x - 13) / T); x <= Math.floor((t.x + 12) / T); x++) if (x >= 0 && y >= 0 && x < 60 && y < OUT.path / T) map[y * 60 + x] = 1
  return map
}

/** A lane to mow: a column, and its first and last row. */
interface Run { x: number; y0: number; y1: number }
interface Shared { left: Run[] | null; trees: Tree[] }

/** All lanes of the garden, up and down between what stands there. */
function lanes(s: OfficeSim, y: Yard, map: Uint8Array): Run[] {
  const { zone } = y
  const out: Run[] = []
  const [rows, cols] = [Math.floor((zone.y + zone.h) / T), Math.floor((zone.x + zone.w) / T)]
  const lawn = (x: number, r: number) => !map[r * 60 + x] && !(r >= DOOR.y / T && Math.abs(x + 0.5 - DOOR.x / T) < 2.5)
  for (let x = Math.ceil(zone.x / T); x < cols; x++) for (let r = Math.ceil(zone.y / T); r < rows; r++) {
    if (!lawn(x, r)) continue
    const from = r
    while (r + 1 < rows && lawn(x, r + 1)) r++
    // In front of the building it's only a strip.
    if (r > from) out.push({ x, y0: from, y1: r })
  }
  // Only where one can get to
  return out.filter((q) => route(map, CREW_AT, { x: q.x, y: q.y1 }))
}

function* mow(s: OfficeSim, y: Yard, a: Actor, _: Car, all: Shared): Script {
  const map = around(s)
  all.left ??= lanes(s, y, map)
  const job = a.job!
  const [speed, reach] = job.tool === 'rideon' ? [92, 6] : [62, REACH.mower]
  if (job.tool === 'mower') yield* pause(s, 1.2)
  while (all.left.length && still(s, y)) {
    const at = tileOf(a)
    // The next lane, from its nearer end. The two start on different sides.
    const far = (q: Run) => Math.min(Math.abs(q.y0 - at.y), Math.abs(q.y1 - at.y)) + Math.abs(q.x - at.x) * 1.5
    const next = all.left.reduce((best, q) => (far(q) < far(best) ? q : best))
    all.left.splice(all.left.indexOf(next), 1)
    const down = Math.abs(next.y0 - at.y) <= Math.abs(next.y1 - at.y)
    const [from, to] = down ? [next.y0, next.y1] : [next.y1, next.y0]
    if (!(yield* go(s, a, spot(next.x, from), speed, map))) continue
    const way = down ? 1 : -1
    let cut = down ? next.y0 * T : (next.y1 + 1) * T
    const end = down ? (next.y1 + 1) * T : next.y0 * T
    const cutTo = (to: number, all = false) => {
      to = down ? Math.min(end, to) : Math.max(end, to)
      if (!all && (to - cut) * way < CELL) return
      const part = { x: next.x * T, y: Math.min(cut, to), w: T, h: Math.abs(to - cut) }
      cut = to
      if (part.h < 1 || !still(s, y) || !y.lawn || !s.ground) return
      y.lawn.mow(part.x, part.y, part.w, part.h, down ? 'down' : 'up')
      compose(y, s.ground, { x: part.x - 8, y: part.y - 16, w: part.w + 16, h: part.h + 24 })
    }
    yield* line(s, a, spot(next.x, 0).x, spot(0, to).y, speed, () => { cutTo(a.y + way * reach); chat(s, a, 'mowing', 0.0012) })
    cutTo(end, true)
  }
  a.moving = false
}

/** What the machines couldn't reach, a strip at a time. */
function* tidy(s: OfficeSim, y: Yard): Script {
  const { zone, lawn } = y
  for (let x = zone.x; lawn && x < zone.x + zone.w && still(s, y); x += STRIP) {
    const part = { x, y: zone.y, w: Math.min(STRIP, zone.x + zone.w - x), h: zone.h }
    for (let j = Math.floor((part.y + PAD.y) / CELL); j < (part.y + part.h + PAD.y) / CELL; j++) for (let i = Math.floor((x + PAD.x) / CELL); i < (x + part.w + PAD.x) / CELL; i++) lawn.grass.high[j * COLS + i] = Math.min(12, lawn.grass.high[j * COLS + i])
    lawn.paint(part)
    if (s.ground) compose(y, s.ground, { x: x - 8, y: part.y - 16, w: part.w + 16, h: part.h + 16 })
    yield
  }
  y.strips = []
}

/** Where to stand beside a tree; null when one can't get there. */
function beside(s: OfficeSim, t: Tree): { at: Point; left: boolean } | null {
  const map = around(s)
  const [x, y] = [Math.floor(t.x / T), Math.floor(t.y / T)]
  for (const left of [true, false]) for (const r of [y, y + 1, y - 1]) {
    const c = left ? x - 2 : x + 2
    if (c >= 0 && c < 60 && r >= 0 && !map[r * 60 + c] && route(map, CREW_AT, { x: c, y: r })) return { at: spot(c, r), left }
  }
  return null
}

function* trim(s: OfficeSim, y: Yard, a: Actor, van: Car, all: Shared): Script {
  const job = a.job!
  const up = a.id === 'firm0'
  for (const [i, t] of all.trees.entries()) {
    const to = beside(s, t)
    if (!to || !still(s, y)) continue
    if (!up) yield* pause(s, 0.7)
    if (!(yield* go(s, a, to.at, 56))) continue
    // Not on each other's feet
    if (!up) yield* line(s, a, to.at.x + (to.left ? -14 : 14), to.at.y + 5, 40)
    a.moving = false
    a.dir = to.left ? 'right' : 'left'
    if (!up) {
      // Holds the ladder's foot in sight, so to speak
      const heap: Lying = { x: t.x + (to.left ? 24 : -24), y: t.y + 5, kind: 'branches', size: 0 }
      s.lying.push(heap, { x: t.x - 30, y: t.y + 9, kind: 'cone', size: 1 }, { x: t.x + 30, y: t.y + 11, kind: 'cone', size: 1 })
      const end = s.t + 13
      while (s.t < end && still(s, y)) { heap.size = Math.min(1, 1 - (end - s.t - 2) / 11); chat(s, a, 'trees', 0.004); yield }
      a.carry = 'box'
      while (heap.size > 0 && still(s, y)) heap.size -= (yield) * 0.7
      a.carry = null
      s.lying = []
      van.van!.load = Math.min(1, (i + 1) / 3)
      continue
    }
    yield* pause(s, 0.6)
    Object.assign(job, { tree: t, left: to.left, busy: true })
    const end = s.t + 10
    while (s.t < end && still(s, y)) { chat(s, a, 'trees', 0.004); yield }
    if (still(s, y)) { sinceOf(s.state.id).trees[treeKey(t)] = Date.now(); keep(s.state.id) }
    Object.assign(job, { tree: null, busy: false })
    yield* pause(s, 2.4)
  }
}

function* empty(s: OfficeSim, y: Yard, a: Actor, van: Car): Script {
  const one = a.id === 'firm0'
  if (!one) yield* pause(s, 1.4)
  for (let i = 0; i < 2 && still(s, y); i++) {
    yield* go(s, a, spot(one ? 33 : 34, 29), 58)
    a.dir = 'up'
    yield* pause(s, 0.9)
    a.carry = 'box'
    chat(s, a, 'bins', 0.7)
    yield* go(s, a, spot(CREW_AT.x, CREW_AT.y), 46)
    a.dir = 'right'
    yield* pause(s, 0.6)
    a.carry = null
    van.van!.load = Math.min(1, van.van!.load + 0.25)
  }
}

/* ---------- Snow ---------- */

function* ploughing(s: OfficeSim, y: Yard): Script {
  const c: Car = { id: 'firm', spec: { kind: 'van', color: 0, extra: 'none' }, van: { kind: 'plough', working: true, load: 0 }, x: s.edge(1), y: UPPER, dir: 'left', v: 80, moving: false, seq: 0, flash: 0 }
  s.cars.push(c)
  const clear = (x: number, top: number, w: number, h: number) => {
    if (!still(s, y) || !y.cover) return
    sweep(y.swept, x, top, w, h)
    y.cover.paint(1, y.swept, { x: x - CELL, y: top - CELL, w: w + CELL * 2, h: h + CELL * 2 })
  }
  let last = c.x
  /** What the blade leaves clear. It's wider than the lane: the heaps lie beside it. */
  const behind = () => {
    const moved = c.dir === 'left' || c.dir === 'right' ? Math.abs(c.x - last) : Infinity
    if (moved < CELL) return
    const [from, w] = moved === Infinity ? [c.x - 28, 56] : [Math.min(c.x, last) - CELL, Math.min(moved, 80) + CELL * 2]
    last = c.x
    if (c.dir === 'up' || c.dir === 'down') clear(from, c.y - 40, w, 48)
    else if (c.y > OUT.road + 40) clear(from, OUT.road + 32, w, OUT.grass - OUT.road - 30)
    else if (c.y > OUT.hedge) clear(from, OUT.walk - 4, w, OUT.road + 34 - OUT.walk)
    else clear(from, OUT.park - 2, w, OUT.hedge - OUT.park)
  }
  const drive = function* (legs: Parameters<OfficeSim['drive']>[1]): Script {
    last = c.x
    const d = s.drive(c, legs)
    for (let r = d.next(0); !r.done; r = d.next(yield)) behind()
  }
  const shovel = hand(s, 'roads', 1, 'shovel', spot(WAY.x, WAY.y))
  const blower = hand(s, 'roads', 0, 'blower', spot(WAY.x, 30))
  const crew = [blower, shovel]
  blower.script = (function* (): Script {
    Object.assign(blower, { x: s.edge(-1), where: 'street' })
    blower.y = spot(0, 30).y
    let x0 = blower.x
    const on = () => { const x = blower.x + REACH.blower; if (x - x0 >= CELL) { clear(x0 - CELL, OUT.path - 6, x - x0 + CELL, OUT.park - OUT.path + 8); x0 = x } chat(s, blower, 'roads', 0.0015) }
    yield* line(s, blower, spot(53, 30).x, blower.y, 54, on)
    yield* pause(s, 0.5)
    s.say(blower, pick(FIRM.roads.done), 3)
    yield* line(s, blower, s.edge(-1), blower.y, 70)
  })()
  shovel.script = (function* (): Script {
    Object.assign(shovel, { x: s.edge(-1) - 40, where: 'street' })
    yield* stroll(s, shovel, spot(32, 29).x, 50)
    shovel.dir = 'left'
    shovel.job!.busy = true
    const end = s.t + 15
    while (s.t < end) { chat(s, shovel, 'roads', 0.003); yield }
    shovel.job!.busy = false
    clear(DOOR.x - 32, DOOR.y - 4, 64, OUT.park - DOOR.y)
    yield* stroll(s, shovel, s.edge(-1), 56)
  })()
  const max = 105
  yield* drive([{ x: -(s.edge(1) - WW), dir: 'left', max }])
  Object.assign(c, { y: LOWER, dir: 'right' })
  yield* pause(s, 1)
  yield* drive([{ x: s.edge(1), dir: 'right', max }])
  Object.assign(c, { y: UPPER, dir: 'left' })
  yield* pause(s, 1)
  yield* drive([{ x: RAMP_IN, dir: 'left', max }, { y: LANE + 8, dir: 'up', max: 60 }, { x: RAMP_OUT, dir: 'right', max: 80 }, { y: LOWER + 8, dir: 'down', max: 60 }, { x: s.edge(1), dir: 'right', max }])
  s.cars = s.cars.filter((x) => x !== c)
  while (crew.some((a) => s.actors.get(a.id) === a)) yield
  // Every corner they went past
  for (let x = -PAD.x; x < WW + PAD.x && still(s, y); x += STRIP) { clear(x, PAVING.y, STRIP, PAVING.h); yield }
  y.strips = [0]
  s.firm = null
}

/* ---------- People walking by ---------- */

/** Always the same few people from round here: their pictures are kept by their look. */
let people: LookSpec[] | null = null
const neighbour = (n: number): LookSpec => (people ??= Array.from({ length: 14 }, (_, i) => rollLook(dice(i * 77 + 5))))[n % 14]

function kindNow(s: OfficeSim, late: boolean): WalkerKind {
  const rain = s.season !== 'christmas' && fallingAt(s.season) > 0.15
  if (rain) return pick(['umbrella', 'umbrella', 'umbrella', 'jogger'] as const)
  const month = new Date().getMonth()
  const warm = month > 3 && month < 9
  const list: WalkerKind[] = ['plain', 'plain', 'dog', 'dog', 'coffee', 'jogger']
  if (!late) list.push('pram', 'coffee')
  if (!late && s.season !== 'christmas') list.push('cyclist')
  if (!late && warm) list.push('icecream', 'balloon', 'cyclist')
  return pick(list)
}

/** Somebody goes along the road, on one of its two pavements. Cars that turn into the car park go first. */
export function* passer(s: OfficeSim, late = false, kind = kindNow(s, late)): Script {
  const left = Math.random() < 0.5
  const near = Math.random() < 0.7
  const n = ++s.seq
  const walker: Walker = { kind, look: neighbour(n * 5 + Math.floor(Math.random() * 14)), seed: Math.floor(Math.random() * 999) }
  const a = s.outsider(`walker${n}`, walker.look)
  const to = left ? -(s.edge(1) - WW) : s.edge(1)
  Object.assign(a, { x: left ? s.edge(1) : -(s.edge(1) - WW), y: (near ? OUT.walk : OUT.far) + (left ? 8 : 14), where: 'street', walker, dir: left ? 'left' : 'right' })
  const speed = PACE[kind] * rand(0.92, 1.1)
  const says = Math.random() < 0.45 ? rand(0.25, 0.75) * Math.abs(to - a.x) : Infinity
  const start = a.x
  let said = false
  while (a.x !== to) {
    const dt: number = yield
    // Still on the way when the switch or the season changes: they go on walking
    const ahead = (left ? -1 : 1) * (walkerRoom(kind) + 6)
    const waits = near && [RAMP_IN, RAMP_OUT].some((r) => Math.abs(a.x + ahead - r) < 30 && Math.abs(a.x - r) > 24 && s.cars.some((c) => c.moving && Math.abs(c.x - r) < 70 && c.y > OUT.lane && c.y < OUT.far && (Math.abs(c.x - r) < 6 || c.dir === 'up' || c.dir === 'down')))
    a.moving = !waits
    if (waits) continue
    const m = Math.min(Math.abs(to - a.x), speed * dt)
    a.x += Math.sign(to - a.x) * m
    a.stride += m
    if (!said && Math.abs(a.x - start) > says) { said = true; if (!a.say) s.say(a, pick(lineFor(s, kind)), 3) }
  }
  s.actors.delete(a.id)
}

function lineFor(s: OfficeSim, kind: WalkerKind): readonly string[] {
  if (kind === 'dog' || kind === 'pram') return PASSER[kind]
  if (kind === 'jogger' || kind === 'cyclist') return PASSER.fast
  if (s.season === 'christmas' && s.snow) return Math.random() < 0.5 ? PASSER.snow : PASSER.any
  return fallingAt(s.season) > 0.15 && kind === 'umbrella' ? PASSER.rain : PASSER.any
}

/* ---------- What the office makes of it ---------- */

/** What somebody at the window says. */
export function windowLine(s: OfficeSim): string {
  const { window: w } = OUTSIDE
  if (s.firm) return pick(w[s.firm])
  const walkers = [...s.actors.values()].filter((a) => a.walker)
  if (walkers.length && Math.random() < 0.7) return pick(walkers.some((a) => a.walker!.kind === 'dog') ? w.dog : w.walker)
  if (s.season === 'christmas' && s.snow) return pick(Math.random() < 0.6 ? w.snow : w.any)
  if (fallingAt(s.season) > 0.15) return pick(w.rain)
  if (outsideOn() && day(s) && Math.random() < 0.4) return pick(w.bird)
  return pick(w.any)
}

/** On the way in or out, they say hello to whoever is outside. */
function meet(s: OfficeSim): void {
  for (const a of s.actors.values()) {
    if (a.kind === 'courier' || a.id === MANAGER || a.where !== 'here' || a.y < DOOR.y + 8 || a.say || a.working || s.t < (s.met.get(a.id) ?? 0)) continue
    const b = [...s.actors.values()].find((o) => (o.walker || o.job) && !o.say && !o.job?.tree && Math.abs(o.x - a.x) < 60 && Math.abs(o.y - a.y) < 130)
    if (!b) continue
    s.met.set(a.id, s.t + 90)
    if (Math.random() < 0.4) continue
    const key = b.job ? 'firm' : b.walker!.kind === 'dog' ? 'dog' : 'walker'
    s.say(a, pick(OUTSIDE.meet[key]), 2.6)
    s.street((function* (): Script { yield* pause(s, 1.8); if (s.actors.get(b.id) === b && !b.say) s.say(b, pick(OUTSIDE.answer[key]), 2.6) })())
    return
  }
}

/* ---------- Drawing ---------- */

type G = CanvasRenderingContext2D
interface Drawn { z: number; draw: () => void }

/** What's flat or part of the ground: puddles, and what has grown on the trees. */
export function drawYard(g: G, s: OfficeSim, view: Box, m: Moment, wet: number): void {
  const y = s.yard
  if (!y) return
  drawPuddles(g, wet, m)
  const now = Date.now()
  for (const t of y.trees) if (t.x > view.x - 30 && t.x < view.x + view.w + 30 && t.y > view.y - 4 && t.y < view.y + view.h + 54) drawGrowth(g, t, grownAt(s, y, t, now), s.season, m)
}

const BIRDS: BirdKind[] = ['sparrow', 'blackbird', 'sparrow', 'robin']
/** Animals, and what the firms have put down. */
export function addYard(g: G, s: OfficeSim, list: Drawn[], m: Moment): void {
  const y = s.yard
  if (!y) return
  for (const o of s.lying) list.push({ z: o.y, draw: () => (o.kind === 'cone' ? drawCone(g, o.x, o.y) : drawHeap(g, o.x, o.y, 'branches', o.size)) })
  if (!outsideOn() || s.firm || m.dark > 0.4 || (s.season !== 'christmas' && (m.falling ?? 0) > 0.1)) return
  const { x, y: top, w } = y.zone
  const homes: Point[] = [{ x: x + 40, y: OUT.path - 60 }, { x: x + w - 60, y: OUT.path - 90 }, { x: x + w - 84, y: OUT.path - 78 }, { x: x + 56, y: Math.max(top + 90, 150) }]
  homes.forEach((home, i) => {
    if (s.season === 'christmas' && i !== 3) return
    const b = birdAt(home, i * 3 + 1, m)
    if (b) list.push({ z: b.up > 20 ? 1e5 : b.y, draw: () => drawBird(g, b.x, b.y, BIRDS[i], b.pose, b.left, b.up) })
  })
  // Two times in five it's about
  if (m.still || Math.floor(m.t / 60) % 5 > 1) return
  const pair = pairOf(y)
  if (!pair) return
  const q = squirrelAt(pair[0], pair[1], m)
  list.push({ z: q.y + 1, draw: () => drawSquirrel(g, q.x, q.y, q.left, q.run, q.up) })
}

const pairs = new WeakMap<Yard, [Point, Point] | null>()
/** Two trees that aren't far from each other. */
function pairOf(y: Yard): [Point, Point] | null {
  let p = pairs.get(y)
  if (p !== undefined) return p
  p = null
  const list = [...y.near].sort((a, b) => b.y - a.y)
  for (const a of list) for (const b of list) if (!p && a !== b && Math.abs(a.y - b.y) < 70 && Math.abs(a.x - b.x) > 40 && Math.abs(a.x - b.x) < 150) p = [{ x: a.x + 8, y: a.y + 3 }, { x: b.x - 8, y: b.y + 3 }]
  pairs.set(y, p)
  return p
}

/** Up the ladder, over the tree. */
export function drawTree(g: G, s: OfficeSim, a: Actor, m: Moment): void {
  const { tree: t, left } = a.job!
  if (!t) return
  drawTrimmer(g, t.x, t.y, left, m, a.look)
  drawFalling(g, t.x, t.y, s.season, m)
}

/**
 * Spilled drinks, cups that stay behind and crumbs: who makes them, who cleans them up, and how they look.
 * Only a picture: nothing of it is saved, and it changes neither mood nor money.
 */
import { floorOf, ITEM, sizeOf, type Placed } from '../../../shared/office'
import { familyOf } from '../../../shared/plot'
import type { Dir } from '../room/art'
import { pick, rand } from './chance'
import { fill, MESS } from './lines'
import type { Actor, OfficeSim, Script } from './sim'
import { sourceOf } from './work'
import { DOOR, spot, T, tileOf, type Point } from './world'

export type MessKind = 'spill' | 'cup' | 'crumbs' | 'paper'
export interface Mess {
  id: number
  kind: MessKind
  /** The middle of it, and the tile that is. */
  x: number
  y: number
  tile: Point
  /** The table it's on. */
  on: string | null
  /** Office time it happened, and who it was. */
  at: number
  by: string
  color: string
  seed: number
  /** Who's cleaning it up, and how far they are. */
  who: string | null
  k: number
  /** Who has walked past already. */
  passed: Set<string>
}

/** The most there can be, by building. */
const MOST = [2, 3, 4, 6]
/** Seconds between two spilled drinks. */
const PAUSE = 20 * 60
/** After this long whoever is free does it; when nobody comes for another ten minutes, it's gone. */
const NUDGE = 20 * 60
const GONE = 30 * 60
/** Seconds it takes. */
const TAKES: Record<MessKind, number> = { spill: 4, cup: 1.2, crumbs: 3, paper: 1 }
const UP: Record<MessKind, string> = { spill: 'Wiping up a spill', cup: 'Clearing away a cup', crumbs: 'Sweeping up crumbs', paper: 'Picking up some paper' }

const lively = (s: OfficeSim): boolean => (s.state.life ?? 'lively') === 'lively'
const traits = (s: OfficeSim, a: Actor) => s.workerOf(a.id)?.traits ?? []
/** How likely somebody cleans up what they did. */
const tidiness = (s: OfficeSim, a: Actor): number => (a.kind === 'manager' || traits(s, a).includes('neat') ? 1 : traits(s, a).includes('messy') ? 0.1 : 0.6)
const room = (s: OfficeSim): boolean => lively(s) && s.messes.length < MOST[s.state.tier]

/** Somewhere on the floor that's in nobody's way: not at the door, at a desk or under the safe. */
export function clear(s: OfficeSim, t: Point): boolean {
  const f = floorOf(s.state.tier)
  if (t.x < f.x || t.y < f.y || t.x >= f.x + f.w || t.y >= f.y + f.h || s.blocked[t.y * 60 + t.x]) return false
  if (t.y >= f.y + f.h - 2 && Math.abs(t.x + 0.5 - DOOR.x / T) < 3) return false
  if (s.messes.some((m) => m.tile.x === t.x && m.tile.y === t.y)) return false
  return !s.state.items.some((p) => {
    if (!['desk', 'manager', 'safe'].includes(p.item)) return false
    const { w, h } = sizeOf(p)
    return t.x >= p.x - 1 && t.x <= p.x + w && t.y >= p.y - 1 && t.y <= p.y + h
  })
}

function put(s: OfficeSim, a: Actor, kind: MessKind, tile: Point, color = '#7a4a26'): Mess {
  const at = spot(tile.x, tile.y)
  const m: Mess = { id: ++s.seq, kind, x: at.x, y: at.y - 4, tile, on: null, at: s.t, by: a.id, color, seed: Math.floor(Math.random() * 1e6), who: null, k: 0, passed: new Set() }
  s.messes.push(m)
  return m
}

const COLOR: Record<string, string> = { cooler: '#8fc8e8', teatrolley: '#b9793a', vending: '#b04a7a', lemonade: '#e8d058', soda: '#b04a7a', bar: '#c98a3a' }
const AHEAD: Record<Dir, [number, number]> = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] }

/** Now and then a drink doesn't get where it was going: 2 in 100, more with people who work in a mess. */
export const slips = (s: OfficeSim, a: Actor): boolean => room(s) && s.t >= s.spillAt && a.kind !== 'manager' && Math.random() < (traits(s, a).includes('messy') ? 0.05 : 0.02)

/** On the way with it. What they do then is up to who they are. */
export function* spill(s: OfficeSim, a: Actor, from: Placed): Script<boolean> {
  let goal: Point | null = null
  for (let i = 0; i < 12 && !goal; i++) { const t = s.anywhere(); if (t && clear(s, t) && Math.abs(t.x * T - a.x) + Math.abs(t.y * T - a.y) < 160) goal = t }
  if (!goal || !(yield* s.walk(a, goal))) return false
  const [dx, dy] = AHEAD[a.dir]
  const here = tileOf(a)
  const ahead = { x: here.x + dx, y: here.y + dy }
  const at = clear(s, ahead) ? ahead : here
  if (!clear(s, at)) return false
  s.spillAt = s.t + PAUSE
  const m = put(s, a, 'spill', at, COLOR[familyOf(from.item)] ?? COLOR[from.item])
  for (let i = 0; i < 8; i++) s.drops({ x: m.x + rand(-5, 5), y: m.y - rand(6, 14) })
  a.up = 'Spilled a drink'
  s.say(a, pick(MESS.spill), 2)
  a.face = 'sad'
  yield* s.hold(a, 1.1, 'up')
  a.face = 'plain'
  yield* after(s, a, m)
  return true
}

/** They made it: clean it up at once, or look the other way. */
function* after(s: OfficeSim, a: Actor, m: Mess): Script {
  if (Math.random() < tidiness(s, a)) {
    if (m.kind === 'spill') { s.say(a, pick(MESS.mine), 2); yield* s.hold(a, 0.8, 'down') }
    yield* clean(s, a, m)
    return
  }
  a.up = 'Whistling'
  if (m.kind === 'spill') s.say(a, pick(MESS.not), 2.2)
  s.puff(a, 'note', 2, 34)
  const away = s.anywhere()
  if (away) yield* s.walk(a, away)
}

/** After a snack: a cup or plate stays on the table, or there are crumbs, or the paper doesn't quite make it to the bin. */
export function* leftovers(s: OfficeSim, a: Actor, table: Placed | null): Script {
  if (!room(s) || a.kind === 'manager') return
  if (table && ITEM[table.item] && Math.random() < 0.25) {
    if (s.messes.some((m) => m.on === table.id)) return
    const { w, h } = sizeOf(table)
    const m = put(s, a, 'cup', { x: table.x, y: table.y })
    Object.assign(m, { on: table.id, x: (table.x + w / 2) * T + rand(-5, 5), y: (table.y + h / 2) * T - 6 })
    yield* after(s, a, m)
    return
  }
  if (Math.random() >= 0.125) return
  const here = tileOf(a.stand ?? a)
  const near = [[1, 0], [-1, 0], [0, 1], [1, 1], [-1, 1]].map(([x, y]) => ({ x: here.x + x, y: here.y + y })).filter((t) => clear(s, t))
  if (!near.length) return
  const at = pick(near)
  if (Math.random() < 0.35) {
    s.throwAt({ x: a.x, y: a.y - 24 }, spot(at.x, at.y), '#f7f3ea', 0.5, 14)
    yield* s.hold(a, 0.6, 'up')
    if (!clear(s, at)) return
    s.say(a, pick(MESS.miss), 1.8)
    yield* after(s, a, put(s, a, 'paper', at))
  } else yield* after(s, a, put(s, a, 'crumbs', at))
}

/** Where to stand to clean it, and which way to look. */
export function besideMess(s: OfficeSim, a: Actor, m: Mess): { x: number; y: number; dir: Dir } | null {
  const p = m.on ? s.item(m.on) : null
  if (m.on) return p ? s.beside(p, a) : null
  const { x, y } = m.tile
  const list = ([[x - 1, y, 'right'], [x + 1, y, 'left'], [x, y - 1, 'down'], [x, y + 1, 'up']] as [number, number, Dir][]).map(([x, y, dir]) => ({ x, y, dir })).filter((t) => s.isFree(t.x, t.y, a.id))
  const far = (t: Point) => Math.hypot(t.x * T + 8 - a.x, t.y * T + 13 - a.y)
  return list.sort((q, r) => far(q) - far(r))[0] ?? null
}

/** Go there and clean it up. Whoever is called away leaves it as it was, for others. */
export function* clean(s: OfficeSim, a: Actor, m: Mess, mop = false): Script<boolean> {
  if (m.who || !s.messes.includes(m)) return false
  m.who = a.id
  let done = false
  let away = false
  try {
    a.up = UP[m.kind]
    if (!(yield* s.walkUp(a, () => besideMess(s, a, m)))) return false
    const floor = !m.on
    const secs = TAKES[m.kind] * (mop ? 0.75 : 1)
    const from = s.t
    a.low = floor && !mop
    while (s.t < from + secs && s.messes.includes(m)) {
      m.k = Math.min(0.99, (s.t - from) / secs)
      const b = Math.floor(s.t * 3) % 2
      a.arms = !floor || m.kind === 'paper' ? 'one' : mop ? (b ? 'mop1' : 'mop0') : b ? 'wipe1' : 'wipe0'
      yield
    }
    a.low = false
    away = s.messes.includes(m)
    s.messes = s.messes.filter((x) => x !== m)
    // The janitor's trolley has room for it.
    if (m.kind === 'cup' && !mop) {
      a.carry = 'dishes'
      const sink = sourceOf(s, a, 'food') ?? sourceOf(s, a, 'cup')
      if (sink && (yield* s.walkUp(a, () => { const q = s.item(sink.id); return q ? s.beside(q, a) : null }))) yield* s.hold(a, 1, ['one', 'type0'], 1.4)
      a.carry = null
    }
    done = true
    return true
  } finally {
    m.who = null
    m.k = 0
    if (!done && away && !s.messes.includes(m)) s.messes.push(m)
  }
}

/** Something somebody with time cleans up, though it wasn't them. */
export function notMine(s: OfficeSim, a: Actor): Mess | null {
  for (const m of s.messes) {
    if (m.who) continue
    if (s.t - m.at > NUDGE) return m
    if (m.passed.has(a.id) || m.by === a.id) continue
    // Only neat people even see it.
    m.passed.add(a.id)
    if (traits(s, a).includes('neat') && Math.random() < 0.3) return m
  }
  return null
}

export function* tidyUp(s: OfficeSim, a: Actor, m: Mess): Script<boolean> {
  s.say(a, pick(s.t - m.at > NUDGE ? MESS.fine : MESS.yours), 2.4)
  return yield* clean(s, a, m)
}

/** Whoever made it sees that somebody else has cleaned it up. */
export function thank(s: OfficeSim, a: Actor, m: Mess): void {
  const by = s.actors.get(m.by)
  if (by && by !== a && by.where === 'here' && !by.working && !by.say && Math.hypot(by.x - a.x, by.y - a.y) < 130 && Math.random() < 0.6) s.say(by, fill(pick(MESS.thanks), { name: a.name }), 2.4)
}

/** Once a second: what's under furniture by now, or lay there for too long, is gone. */
export function tendMess(s: OfficeSim): void {
  if (!s.messes.length) return
  if (!lively(s)) { s.messes = []; return }
  const f = floorOf(s.state.tier)
  s.messes = s.messes.filter((m) => {
    if (!m.who && s.t - m.at > GONE + 10) return false
    if (m.on) return !!s.item(m.on) && !s.acting?.moving.has(m.on)
    return !s.blocked[m.tile.y * 60 + m.tile.x] && m.tile.x >= f.x && m.tile.y >= f.y && m.tile.x < f.x + f.w && m.tile.y < f.y + f.h
  })
}

/* ---------- Drawing ---------- */

type G = CanvasRenderingContext2D
/** `now`: office time, for one that dries up. */
export function drawMess(g: G, m: Mess, now: number, still: boolean): void {
  const r = (x: number, y: number, w: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(Math.round(m.x) + x, Math.round(m.y) + y, w, h) }
  const left = still ? 1 : 1 - m.k
  g.globalAlpha = Math.max(0, Math.min(1, (GONE + 10 - (now - m.at)) / 10))
  if (m.kind === 'spill') {
    const rx = 7.5 * Math.sqrt(left)
    const ry = 3.6 * Math.sqrt(left)
    const flip = m.seed % 2 ? 1 : -1
    const base = g.globalAlpha
    g.globalAlpha = base * 0.8
    for (let y = -Math.ceil(ry); y <= ry; y++) { const w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y / (ry + 0.5)) ** 2))); if (w > 0) r(-w + flip * (y >> 1), y, w * 2, 1, m.color) }
    if (left > 0.5) { r(flip * 9, 2, 2, 1, m.color); r(flip * -9, -3, 2, 1, m.color); r(flip * 7, -4, 1, 1, m.color); r(flip * -8, 4, 2, 1, m.color) }
    g.globalAlpha = base * 0.55
    if (left > 0.3) { r(-3, -2, 4, 1, '#ffffff'); r(2, -1, 1, 1, '#ffffff') }
  } else if (m.kind === 'cup') {
    if (m.seed % 3) { r(-3, -5, 6, 6, '#3a1c14'); r(-2, -4, 4, 4, ['#f7f3ea', '#e58a5a', '#7cb8b0'][m.seed % 3]); r(-2, -4, 4, 1, '#6b3a22'); r(3, -3, 1, 2, '#3a1c14') }
    else { r(-5, -2, 10, 4, '#3a1c14'); r(-4, -2, 8, 3, '#f7f3ea'); r(-2, -2, 4, 1, '#d5cdbb'); r(-1, -2, 2, 1, '#cf8f54') }
  } else if (m.kind === 'paper') { r(-3, -4, 6, 6, '#3a1c14'); r(-2, -3, 4, 4, '#f7f3ea'); r(-1, -2, 2, 1, '#c4bda8'); r(0, 0, 2, 1, '#d5cdbb') }
  else for (let i = 0; i < 9 * left; i++) { const n = (m.seed * (i + 3) * 7919) % 997; r((n % 15) - 7, (n % 7) - 3, 1 + (n % 2), 1, i % 3 ? '#c98a4a' : '#7a4a26') }
  g.globalAlpha = 1
}

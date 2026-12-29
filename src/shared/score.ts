// How good a room looks, from 0 to 100: what "Auto decorate" (arrange.ts) aims at, and what a script can check. It only
// looks at where things stand, so it's the same for a room somebody made by hand. The limits were tuned by looking at pictures.
import { CATALOG, partsOf } from './catalog/index.ts'
import { DOOR_X, floorOf, ITEM, sizeOf, type Placed } from './office.ts'
import { actOf, familyOf, placeOf } from './plot.ts'

/* ---------- How high things are ---------- */

/** Rows behind something that its picture covers. */
export const COVERS: Record<string, number> = { desk: 2, manager: 2, coffeetable: 0, beanbag: 0, table: 0, palm: 2, books: 2, safe: 2, server: 2, board: 2, vending: 2, arcade: 2, fridge: 2, coffee: 2, phonebooth: 2, popcorn: 2, fireplace: 2, armour: 2, statue: 2, trophies: 2, lamp: 2, pinball: 2 }
/** How high the picture of something is, in pixels from the bottom of its tiles: `up` and `h` in office/furniture.ts. A rack grows, and coins pile up on the safe. */
const TOP: Record<string, number> = {
  desk: 62, manager: 62, safe: 99, network: 61, board: 48, books: 47, cabinet: 28, printer: 26, server: 43, meeting: 37, easel: 35, printer3d: 31, coffee: 41, cooler: 37, fridge: 41, vending: 43, counter: 31, table: 33, fruit: 26,
  arcade: 43, pingpong: 36, pool: 38, tv: 35, jukebox: 38, aquarium: 35, telescope: 37, piano: 35, cattree: 39, sofa: 28, armchair: 32, beanbag: 17, coffeetable: 18, lamp: 43, massage: 32, plant: 29, palm: 51, cactus: 27, planter: 27,
  glass: 52, screen: 39, globe: 29, trophies: 43, statue: 43, fountain: 42, phonebooth: 45, teatrolley: 31, popcorn: 43, foosball: 35, pinball: 55, hammock: 35, fireplace: 47, bonsai: 39, armour: 47,
  gong: 35, hologram: 46, gumball: 32, snackbar: 41, pizzaoven: 47, icecream: 44, recordplayer: 34, chess: 27, railway: 46, pouf: 14, paperlamp: 31, arclamp: 51, nappod: 37, balloons: 44, flag: 47, cubes: 41, tree: 68, dino: 61
}
/** Between which heights above the floor something hangs on the wall. */
const HANGS: Record<string, [number, number]> = {
  window: [8, 44], picture: [17, 39], poster: [17, 38], clock: [24, 39], neon: [13, 40], whiteboard: [13, 41], lights: [35, 47], dartboard: [20, 35], shelf: [18, 39], pennants: [28, 44],
  neonart: [17, 41], worldclocks: [21, 42], mosswall: [10, 44], worldmap: [15, 42]
}
/** The same two for the catalogue, whose pictures know it themselves: from where to where above the front of its tiles. Plain Node has no pictures and goes by the size. */
let look: ((item: string) => [number, number]) | null = null
const looked = new Map<string, [number, number]>()
export function measure(by: (item: string) => [number, number]): void { look = by }
function spanOf(item: string): [number, number] | undefined {
  if (!look || !item.includes('.')) return undefined
  let s = looked.get(item)
  if (!s) looked.set(item, (s = look(item)))
  return s
}
export const topOf = (item: string): number | undefined => TOP[item] ?? spanOf(item)?.[1]

export const isFlatInside = (item: string): boolean => ITEM[item].kind === 'wall' || ITEM[item].kind === 'floor'
export const isDesk = (item: string): boolean => item === 'desk' || item === 'manager'

/** How high above the floor line the wall is hidden, for each column. */
export function hiddenBy(things: Omit<Placed, 'id'>[], width: number): Float32Array {
  const out = new Float32Array(width)
  for (const p of things) {
    if (isFlatInside(p.item)) continue
    const { w, h } = sizeOf(p)
    const top = (topOf(p.item) ?? 32 + h * 16) - (p.y + h) * 16
    for (let x = Math.max(0, p.x); x < p.x + w; x++) out[x] = Math.max(out[x], top)
  }
  return out
}
/** How much of something on the wall can't be seen at this column, from 0 to 1. */
export function lost(p: Pick<Placed, 'item' | 'turn'>, x: number, hidden: Float32Array): number {
  const [from, to] = HANGS[p.item] ?? spanOf(p.item) ?? [12, 44]
  const { w } = sizeOf(p)
  let n = 0
  for (let i = x; i < x + w; i++) n += Math.min(1, Math.max(0, (hidden[i] - from) / (to - from)))
  return n / w
}

/* ---------- What belongs together ---------- */

export type Theme = 'lounge' | 'kitchen' | 'dining' | 'meeting' | 'games' | 'music' | 'reading' | 'green' | 'entrance' | 'office'
const THEMES: Record<Theme, string> = {
  lounge: 'sofa couch loveseat daybed armchair easychair rocker beanbag pouf footstool coffeetable lowtable sidetable tv massage hammock nappod nook canopybed arclamp fireplace heater cattree petbed scratcher pettoys pettunnel hutch',
  kitchen: '',
  dining: 'table roundtable bistro dresser cakestand fruit sideboard',
  meeting: 'meeting roundtable easel drawingtable lectern magazines hologram board globe',
  games: 'pingpong pool foosball airhockey arcade pinball jukebox cardtable chess boardgames railway popcorn gumball soda toybox puppets swing robot tv',
  music: 'piano organ guitar drums recordplayer radio jukebox musicbox',
  reading: 'books bookcase armchair easychair rocker nook footstool sidetable fireplace heater chess magazines globe telescope orrery tallclock',
  green: 'plant palm cactus bonsai planter tree flowerpot plantstand bench waterfeature fountain terrarium aquarium',
  entrance: 'coatstand umbrellas mirror',
  office: 'printer cabinet server network board safe printer3d phonebooth drawers letterrack sideboard toolchest bookcase books trophies showcase gong'
}
const BY = Object.fromEntries(Object.entries(THEMES).map(([k, v]) => [k, new Set(v.split(' ').filter(Boolean))])) as Record<Theme, Set<string>>
/** Asked for thousands of places, so each item is only looked up once. */
function known<T>(of: (item: string) => T): (item: string) => T {
  const all = new Map<string, T>()
  return (item) => { let v = all.get(item); if (v === undefined) all.set(item, (v = of(item))); return v }
}
export const isPlant = known((item): boolean => ['plant', 'palm', 'cactus', 'bonsai', 'planter', 'tree', 'flowerpot', 'plantstand', 'terrarium'].includes(familyOf(item)))
export const isLamp = known((item): boolean => ['lamp', 'arclamp', 'paperlamp', 'standinglamp', 'floorlantern', 'candles', 'fireplace', 'sconce', 'window', 'roundwindow', 'neon', 'neonart', 'lights', 'heater'].includes(familyOf(item)))
/** Something to look at from the door. */
const FOCAL = new Set(['fireplace', 'tree', 'fountain', 'waterfeature', 'aquarium', 'statue', 'jukebox', 'piano', 'organ', 'pingpong', 'pool', 'airhockey', 'arcade', 'dino', 'railway', 'hologram', 'orrery', 'tallclock', 'bar', 'snackbar', 'heater', 'trophies', 'showcase', 'pillar', 'bookcase', 'throne'])
const themes = known((item) => new Set((Object.keys(THEMES) as Theme[]).filter((t) => (t === 'kitchen' ? ITEM[item].kind === 'kitchen' : BY[t].has(familyOf(item))))))
const hasTheme = (item: string, t: Theme): boolean => themes(item).has(t)
/** Goes with any group: a lamp, a plant, a small thing to look at. */
const joins = (item: string): boolean => isLamp(item) || isPlant(item) || ITEM[item].kind === 'decor'

interface Box { x: number; y: number; w: number; h: number }
const apart = (a: Box, b: Box): number => Math.max(a.x - b.x - b.w, b.x - a.x - a.w, a.y - b.y - b.h, b.y - a.y - a.h, 0)

/** Places in a room by theme, the largest first, and what stands in one. A thing counts for one group only. */
export function groupsOf(things: Omit<Placed, 'id'>[]): { groups: { theme: Theme; size: number }[]; inside: Set<number> } {
  const list = things.map((p, i) => ({ i, p, ...sizeOf(p), x: p.x, y: p.y })).filter(({ p }) => !isFlatInside(p.item) && !isDesk(p.item))
  const inside = new Set<number>()
  const groups: { theme: Theme; size: number; has: number[] }[] = []
  for (const theme of Object.keys(THEMES) as Theme[]) {
    const mine = list.filter((o) => hasTheme(o.p.item, theme))
    const seen = new Set<number>()
    for (const first of mine) {
      if (seen.has(first.i)) continue
      const part = [first]
      seen.add(first.i)
      for (let k = 0; k < part.length; k++) for (const o of mine) if (!seen.has(o.i) && apart(part[k], o) <= 2) { seen.add(o.i); part.push(o) }
      const guests = list.filter((o) => !seen.has(o.i) && joins(o.p.item) && part.some((q) => apart(q, o) <= 1))
      if (part.length >= 2 && part.length + guests.length >= 3) groups.push({ theme, size: part.length + guests.length, has: [...part, ...guests].map((o) => o.i) })
    }
  }
  groups.sort((a, b) => b.size - a.size)
  const out: { theme: Theme; size: number }[] = []
  for (const g of groups) {
    const fresh = g.has.filter((i) => !inside.has(i))
    // Mostly things of its own, or it's another word for the same corner.
    if (fresh.length >= 3 || (fresh.length >= 2 && fresh.length * 2 >= g.size)) out.push({ theme: g.theme, size: g.size })
    for (const i of g.has) inside.add(i)
  }
  return { groups: out, inside }
}

/** The largest rectangle without furniture whose short side is `min` or more. */
export function largestEmpty(solid: ArrayLike<number>, w: number, h: number, min = 3): Box | null {
  const up = new Int16Array(w)
  let best: Box | null = null
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) up[x] = solid[y * w + x] ? 0 : up[x] + 1
    for (let x = 0; x < w; x++) {
      let low = Infinity
      for (let i = x; i < w && up[i]; i++) {
        low = Math.min(low, up[i])
        if (low < min) break
        if (i - x + 1 >= min && (i - x + 1) * low > (best ? best.w * best.h : 0)) best = { x, y: y - low + 1, w: i - x + 1, h: low }
      }
    }
  }
  return best
}

/* ---------- The score ---------- */

export interface Score { total: number; parts: Record<string, number>; off: Record<string, number>; raw: Record<string, number> }

/** 1 between `a` and `b`, down to 0 at `lo` and `hi`. */
const inside = (n: number, lo: number, a: number, b: number, hi: number): number => (n < a ? Math.max(0, (n - lo) / (a - lo)) : n > b ? Math.max(0, (hi - n) / (hi - b)) : 1)
/** How many places besides work suit a building. */
export const ZONES = [1, 2, 4, 6]
/** How much of the floor things should cover besides desks. */
export const COVER: [number, number] = [0.14, 0.26]
/** How many of the same there may be before it's too many of them. */
export const mostOf = (item: string): number => (isPlant(item) || isLamp(item) ? 5 : ['barstool', 'pouf', 'glass', 'window'].includes(familyOf(item)) ? 6 : 3)

/** `cover`: how much of the floor should be covered, for a room that's meant to be emptier. */
export function scoreOf(all: Omit<Placed, 'id'>[], tier: number, cover: [number, number] = COVER): Score {
  const f = floorOf(tier)
  const { w: W, h: H } = f
  const area = W * H
  const things = all.filter((p) => Object.hasOwn(ITEM, p.item) && !placeOf(p.item)).map((p) => ({ ...p, x: p.x - f.x, y: ITEM[p.item].kind === 'wall' ? 0 : p.y - f.y }))
  const solid = new Uint8Array(area)
  const shut = new Uint8Array(area)
  const lit = new Uint8Array(area)
  const wall = new Uint8Array(W)
  let covered = 0
  let rugs = 0
  let plants = 0
  const furniture = things.filter((p) => !isFlatInside(p.item))
  for (const p of things) {
    const { w, h } = sizeOf(p)
    const { kind } = ITEM[p.item]
    if (kind === 'wall') wall.fill(1, Math.max(0, p.x), p.x + w)
    else if (kind === 'floor') rugs += w * h
    else for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const k = (p.y + j) * W + p.x + i
      solid[k] = 1
      if (!isDesk(p.item) || j === (p.turn ? 1 : 0)) shut[k] = 1
      if (!isDesk(p.item)) covered++
    }
    if (isPlant(p.item)) plants += familyOf(p.item) === 'tree' ? 2 : 1
    if (isLamp(p.item)) for (let y = Math.max(0, p.y - 5); y < Math.min(H, p.y + h + 5); y++) for (let x = Math.max(0, p.x - 5); x < Math.min(W, p.x + w + 5); x++) if (Math.hypot(Math.max(p.x - x, x - p.x - w + 1, 0), Math.max(p.y - y, y - p.y - h + 1, 0)) <= 5) lit[y * W + x] = 1
  }

  // The wall: hung, or behind something tall
  const hidden = hiddenBy(furniture, W)
  let used = 0
  let gap = 0
  let run = 0
  for (let x = 0; x < W; x++) { if (wall[x] || hidden[x] > 20) { used++; run = 0 } else gap = Math.max(gap, ++run) }

  const { groups, inside: grouped } = groupsOf(things)
  const free = things.map((p, i) => [p, i] as const).filter(([p]) => !isFlatInside(p.item) && !isDesk(p.item) && !ITEM[p.item].fixed)
  const zones = groups.filter((g) => g.theme !== 'office' && g.theme !== 'entrance').length

  // From the door to every seat
  const door = DOOR_X - 1 - f.x
  const far = new Int16Array(area).fill(-1)
  const queue = [(H - 1) * W + door, (H - 1) * W + door + 1].filter((k) => !shut[k])
  for (const k of queue) far[k] = 0
  for (let n = 0; n < queue.length; n++) {
    const k = queue[n]
    const x = k % W
    for (const m of [x ? k - 1 : -1, x < W - 1 ? k + 1 : -1, k - W, k + W]) if (m >= 0 && m < area && far[m] < 0 && !shut[m]) { far[m] = far[k] + 1; queue.push(m) }
  }
  const ways: number[] = []
  let barred = 0
  for (const p of furniture) {
    const { gives, kind } = ITEM[p.item]
    if (!isDesk(p.item) && !gives && kind !== 'comfort') continue
    const { w, h } = sizeOf(p)
    let least = Infinity
    let straight = Infinity
    for (let y = p.y - 1; y <= p.y + h; y++) for (let x = p.x - 1; x <= p.x + w; x++) {
      if (x < 0 || y < 0 || x >= W || y >= H || ((x < p.x || x >= p.x + w) && (y < p.y || y >= p.y + h))) continue
      straight = Math.min(straight, Math.min(Math.abs(x - door), Math.abs(x - door - 1)) + H - 1 - y)
      if (far[y * W + x] >= 0) least = Math.min(least, far[y * W + x])
    }
    if (least === Infinity) barred++
    else ways.push((least + 4) / (straight + 4))
  }
  const way = ways.length ? ways.reduce((a, b) => a + b, 0) / ways.length : 1

  const styles = new Map<string, number>()
  let crafted = 0
  for (const p of things) { const { style } = partsOf(p.item); if (style) { crafted++; styles.set(style.id, (styles.get(style.id) ?? 0) + 1) } }
  const [first = 0, second = 0] = [...styles.values()].sort((a, b) => b - a)

  const empty = largestEmpty(solid, W, H)
  const seen = furniture.some((p) => FOCAL.has(familyOf(p.item)) && Math.hypot(p.x + sizeOf(p).w / 2 - door - 1, H - p.y - sizeOf(p).h) <= 12)
  const raw = {
    cover: covered / area, rugs: rugs / area, empty: empty ? (empty.w * empty.h) / area : 0, grouped: free.length ? free.filter(([, i]) => grouped.has(i)).length / free.length : 0,
    zones, way, wall: used / W, gap, light: lit.reduce((a, b) => a + b, 0) / area, plants: (plants * 25) / area, style: crafted ? (first + second) / crafted : 0.5, focal: +seen
  }
  const wanted = ZONES[tier] ?? 1
  // A tile weighs more in a small room.
  const slack = 12 / area
  const parts = {
    cover: 12 * inside(raw.cover, cover[0] * 0.43, cover[0], cover[1], cover[1] + 0.14),
    rugs: 6 * inside(raw.rugs, 0.02, 0.11, 0.27, 0.42),
    empty: 12 * inside(raw.empty, -1, 0, 0.035 + slack, 0.15 + slack),
    grouped: 18 * inside(raw.grouped, 0.35, 0.85, 1, 2),
    zones: 12 * inside(zones, wanted / 2 - 0.01, wanted, 99, 100),
    way: 8 * inside(way, 0, 0, 1.25, 1.8),
    wall: 6 * inside(raw.wall, 0.4, 0.65, 0.92, 1.1) + 4 * inside(gap, -1, 0, 5, 12),
    light: 7 * inside(raw.light, 0.4, 0.85, 1, 2),
    plants: 5 * inside(raw.plants, 0.15, 0.55, 1.5, 3),
    style: 5 * inside(raw.style, 0.5, 0.85, 1, 2),
    focal: 5 * raw.focal
  }

  // What looks wrong
  const off = { facing: 0, covered: 0, table: 0, adrift: 0, lonely: 0, many: 0, crammed: 0, barred: barred * 20 }
  const seat = (p: { item: string }) => ['sofa', 'armchair', 'pouf', 'beanbag'].includes(actOf(p.item))
  const count = new Map<string, number>()
  for (const p of furniture) {
    const { w, h } = sizeOf(p)
    if (!isDesk(p.item) && ITEM[p.item].kind !== 'floor') count.set(p.item, (count.get(p.item) ?? 0) + 1)
    if (['sofa', 'armchair'].includes(actOf(p.item)) && ((p.turn === 1 && p.y < 2) || (p.turn === 2 && !p.x) || (p.turn === 3 && p.x + w === W))) off.facing += 5
    if (['coffeetable', 'lowtable'].includes(familyOf(p.item)) && !furniture.some((o) => seat(o) && apart({ ...p, w, h }, { ...o, ...sizeOf(o) }) <= 1)) off.table += 5
    if (WALLED.has(actOf(p.item)) && p.y > 0 && p.x > 0 && p.x + w < W && p.y + h < H && !furniture.some((o) => o !== p && apart({ ...p, w, h }, { ...o, ...sizeOf(o) }) === 0)) off.adrift += 5
    if (!isDesk(p.item) && behindDesk(furniture, p)) off.covered += 3
    // One chair on its own, or a small thing in the middle of nowhere
    const near = furniture.filter((o) => o !== p && !isDesk(o.item) && apart({ ...p, w, h }, { ...o, ...sizeOf(o) }) <= 1).length
    if (!near && !isDesk(p.item) && (seat(p) || (p.x > 0 && p.y > 0 && p.x + w < W && p.y + h < H))) off.lonely += 3
    const top = (p.y + h) * 16 - (topOf(p.item) ?? 32 + h * 16)
    if (furniture.some((o) => isDesk(o.item) && o.y + 2 <= p.y && top < o.y * 16 + 34 && o.x < p.x + w && p.x < o.x + sizeOf(o).w)) off.covered += 5
  }
  for (const [item, n] of count) off.many += 3 * Math.max(0, n - mostOf(item))
  for (const p of things) if (ITEM[p.item].kind === 'wall' && lost(p, p.x, hidden) > 0.45) off.covered += 2
  // So full in one place that there's hardly a way through
  for (let y = 0; y + 6 <= H; y += 2) for (let x = 0; x + 6 <= W; x += 2) { let n = 0; for (let j = y; j < y + 6; j++) for (let i = x; i < x + 6; i++) n += shut[j * W + i]; if (n > 18) off.crammed += 2 }
  off.crammed = Math.min(10, off.crammed)
  const less = Math.min(20, off.crammed + off.facing + off.covered + off.table + off.adrift + off.lonely + off.many) + off.barred
  return { total: Math.max(0, Math.round(Object.values(parts).reduce((a, b) => a + b, 0) - less)), parts, off, raw }
}
/** Low, and right above a desk, whose screen hides it. */
export function behindDesk(all: Omit<Placed, 'id'>[], p: Omit<Placed, 'id'>): boolean {
  const { w, h } = sizeOf(p)
  return p.y > 0 && all.some((o) => isDesk(o.item) && o.y >= p.y + h && o.y - p.y - h < 1 && o.x < p.x + w && p.x < o.x + sizeOf(o).w)
}
/** Looks lost in the middle of a room. */
const WALLED = new Set(['books', 'fridge', 'coffee', 'cooler', 'vending', 'counter', 'server', 'network', 'cabinet', 'printer', 'fireplace', 'arcade', 'jukebox', 'pizzaoven'])

/** The garden, from 0 to 100: things in clusters, a way to each, and lawn left between them. */
export function gardenScore(all: Omit<Placed, 'id'>[], room: number): number {
  const out = all.filter((p) => placeOf(p.item) === 'out' && !['steppingstones', 'fence'].includes(familyOf(p.item)))
  if (!out.length) return 0
  const box = out.map((p) => ({ x: p.x, y: p.y, ...sizeOf(p) }))
  const near = box.filter((b) => box.some((o) => o !== b && apart(b, o) <= 2)).length / out.length
  const stones = all.some((p) => familyOf(p.item) === 'steppingstones')
  return Math.round(60 * inside(near, 0.3, 0.85, 1, 2) + (stones ? 20 : 8) + 20 * inside(out.length / room, -1, 0, 0.6, 1))
}

/** What a style offers of a family, or nothing. */
const items = new Map(CATALOG.map((i) => [i.id, i]))
export const inStyle = (family: string, style: string): string | null => (items.has(`${family}.${style}`) ? `${family}.${style}` : null)
/** Two things that belong to the same kind of corner. */
export const related = (a: string, b: string): boolean => (Object.keys(THEMES) as Theme[]).some((t) => t !== 'office' && hasTheme(a, t) && hasTheme(b, t))

// The studio's plot: what can be done outside, what it costs, and where things may stand there. The main process
// checks and keeps it, the view shows it. With .ts, so that plain Node can load this file for scripts/screenshots.
//
// Nothing here runs while the file is loaded: office.ts and this file need each other.
import { partsOf } from './catalog/index.ts'
import { ACTS, FLAT } from './catalog/families.ts'
import { STYLE } from './catalog/styles.ts'
import { cantPlace, CAR, DOOR_X, floorOf, FRONT, ITEM, SELL, sizeOf, WORLD, type CarSpec, type Placed } from './office.ts'

const K = 1e3
const M = 1e6
/** As TILE in office.ts, which may not be there yet. */
const T = 16

/** In a style: the same rounding as for everything in the catalogue. */
const inStyle = (price: number, style: string | null): number => (price ? Math.max(1, Math.round((price * (STYLE[style ?? ''] ?? { factor: 1 }).factor) / K)) * K : 0)
/** Another style, or something else in the same place: going up costs the difference, going down brings back a share of it (SELL). Below 0: that much comes back. */
export const swapCost = (from: number, to: number): number => (to >= from ? to - from : (to - from) * SELL)

/* ---------- The sign ---------- */

export type SignShape = 'board' | 'hanging' | 'letters' | 'slab' | 'arch' | 'marquee' | 'pylon' | 'display'
export type SignPlace = 'path' | 'roof' | 'road'
export type SignLettering = 'pixel' | 'bold' | 'outlined' | 'stencil' | 'script'
export type SignLight = 'none' | 'spots' | 'glow' | 'bulbs' | 'neon'
export interface Sign {
  shape: SignShape
  /** Id of a style; null for the free board only. */
  style: string | null
  lettering: SignLettering
  light: SignLight
  /** Which of the 8 colours it glows in: SIGN_GLOWS in the renderer's signArt.ts. */
  glow: number
}
/** One text for all of them. Without a sign on the path, the free board stands there. */
export interface Signs extends Partial<Record<SignPlace, Sign>> {
  /** '': the studio's name. */
  text: string
}
/** Where a shape can stand. In any other place it's drawn as if it stood in its first one. */
export const SIGN_PLACES: Record<SignShape, SignPlace[]> = { board: ['path'], hanging: ['path'], letters: ['path', 'roof'], slab: ['path', 'road'], arch: ['path'], marquee: ['roof', 'road'], pylon: ['road'], display: ['roof', 'road'] }
export const SIGN_SHAPES = ['board', 'hanging', 'letters', 'slab', 'arch', 'marquee', 'pylon', 'display'] as const satisfies readonly SignShape[]
export const SIGN_LETTERINGS: SignLettering[] = ['pixel', 'bold', 'outlined', 'stencil', 'script']
export const SIGN_LIGHTS: SignLight[] = ['none', 'spots', 'glow', 'bulbs', 'neon']
export const SIGN_TEXT = 24
export const FREE_SIGN: Sign = { shape: 'board', style: null, lettering: 'pixel', light: 'none', glow: 0 }
const SIGN_PRICES: Record<SignShape, number> = { board: 100 * K, hanging: 150 * K, letters: 400 * K, slab: 500 * K, arch: 900 * K, marquee: 1.5 * M, pylon: 4 * M, display: 6 * M }
export const signPrice = (s: Pick<Sign, 'shape' | 'style'> | null | undefined): number => (!s || (s.shape === 'board' && !s.style) ? 0 : inStyle(SIGN_PRICES[s.shape], s.style))

/* ---------- The house front ---------- */

export type HouseFront = 'brick' | 'white' | 'timber' | 'ivy' | 'stone' | 'neon' | 'glass' | 'gold'
/** `own`: the ones paid for. Brick is free, and what's there without this. */
export interface Front { id: HouseFront; own: HouseFront[] }
export const FRONT_PRICES: Record<HouseFront, number> = { brick: 0, white: 300 * K, timber: 500 * K, ivy: 700 * K, stone: 900 * K, neon: 2 * M, glass: 3 * M, gold: 9 * M }

/* ---------- The car park ---------- */

export type Surface = 'tarmac' | 'gravel' | 'concrete' | 'redtarmac' | 'paving' | 'grassgrid' | 'brick' | 'pixeltiles' | 'marble'
export type Marking = 'lines' | 'corners' | 'dashes' | 'boxes'
export interface Lot {
  /** A place in LOT_LEVELS. */
  level: number
  surface: Surface
  /** What's paid for. */
  surfaces: Surface[]
  marking: Marking
  markings: Marking[]
  /** A place in LOT_PAINTS. */
  paint: number
  /** Who parks where, by the id of the bay sign: a worker, YOU, MANAGER or VISITORS. */
  bays: Record<string, string>
  /** On the turntable of the showroom. */
  show: Pick<CarSpec, 'model' | 'color'> | null
}
export const VISITORS = 'visitors'
export const NO_LOT: Lot = { level: 0, surface: 'tarmac', surfaces: ['tarmac'], marking: 'lines', markings: ['lines'], paint: 0, bays: {}, show: null }
/** `things`: how many there's room for. */
export const LOT_LEVELS = [
  { name: 'Car park', price: 0, things: 12 }, { name: 'Tidy car park', price: 2 * M, things: 24 }, { name: 'Company car park', price: 10 * M, things: 40 }, { name: 'Showroom', price: 40 * M, things: 60 }
]
export const SHOWROOM = 3
export const SURFACES: { id: Surface; name: string; price: number }[] = [
  { id: 'tarmac', name: 'Tarmac', price: 0 }, { id: 'gravel', name: 'Gravel', price: 200 * K }, { id: 'concrete', name: 'Concrete', price: 400 * K }, { id: 'redtarmac', name: 'Red tarmac', price: 500 * K },
  { id: 'paving', name: 'Paving', price: 600 * K }, { id: 'grassgrid', name: 'Grass grid', price: 800 * K }, { id: 'brick', name: 'Brick', price: 900 * K }, { id: 'pixeltiles', name: 'Pixel tiles', price: 1.5 * M }, { id: 'marble', name: 'Marble', price: 6 * M }
]
export const MARKINGS: { id: Marking; name: string; price: number }[] = [{ id: 'lines', name: 'Lines', price: 0 }, { id: 'corners', name: 'Corners', price: 100 * K }, { id: 'dashes', name: 'Dashes', price: 100 * K }, { id: 'boxes', name: 'Full boxes', price: 100 * K }]
export const LOT_PAINTS = [
  { name: 'White', color: '#dfe0e6' }, { name: 'Yellow', color: '#f2cc4a' }, { name: 'Orange', color: '#ee9440' }, { name: 'Red', color: '#e06050' },
  { name: 'Pink', color: '#f29bbd' }, { name: 'Blue', color: '#6fb0ea' }, { name: 'Turquoise', color: '#5fd0c4' }, { name: 'Green', color: '#86c86a' }
]

/** The middle of each parking space in pixels, nearest to the door first; the way to the door stays free. */
export const SPACES: number[] = []
for (let i = 0; i < 11; i++) for (const side of [-1, 1]) SPACES.push((30 + side * (3 + i * 2)) * T)
/** The space above or below a column. */
export const spaceAt = (x: number): number | undefined => SPACES.find((s) => x >= s / T - 1 && x < s / T + 1)
/** The showroom's turntable takes the last two spaces on the right. */
export const TURNTABLE = [50, 54] as const
/** The spaces cars can park in. */
export const spacesOf = (level: number): number[] => (level >= SHOWROOM ? SPACES.filter((s) => s < TURNTABLE[0] * T || s >= TURNTABLE[1] * T) : SPACES)

/** The bay sign for a space, as [the sign, who parks there]. */
export function bayOf(space: number, items: Placed[], lot: Lot | undefined): [Placed, string] | null {
  for (const p of lot ? items : []) if (Object.hasOwn(lot!.bays, p.id) && isBaySign(p.item) && spaceAt(p.x) === space) return [p, lot!.bays[p.id]]
  return null
}
export const isBaySign = (item: string): boolean => partsOf(item).family?.id === 'baysign'

/** Things of 8 different families in one style that stand there at once earn its plaque. */
export const SET = 8
/** The families that stand there in each style. */
export function setsOf(items: Pick<Placed, 'item'>[]): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  for (const { item } of items) {
    const { family, style } = partsOf(item)
    if (family && style && !(out[style.id] ??= []).includes(family.id)) out[style.id].push(family.id)
  }
  return out
}

/* ---------- Trees, water and paths ---------- */

export const POND = { x: 88, y: 330, rx: 46, ry: 24 }
export const PICNIC = { x: 54, y: 24 }

let planted: [number, number, number][] | null = null
/** Every tree there can be: its tile and its kind. */
export function allTrees(): [number, number, number][] {
  if (planted) return planted
  const trees: [number, number, number][] = (planted = [])
  let seed = 77
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const free = (x: number, y: number) => !trees.some(([a, b]) => Math.abs(a - x) < 3 && Math.abs(b - y) < 3) && Math.hypot((x * T - POND.x) / 70, (y * T - POND.y) / 50) > 1 && !(Math.abs(x - PICNIC.x - 1) < 4 && Math.abs(y - PICNIC.y - 1) < 4)
  for (let i = 0; i < 90; i++) {
    const x = Math.floor(rnd() * 100) - 20
    const y = Math.floor(rnd() * 40) - 12
    if (free(x, y)) trees.push([x, y, i % 3])
  }
  for (let i = 0; i < 22; i++) { const x = i * 5 - 21 + (i % 2); if (free(x, 45)) trees.push([x, 45, i % 3]) }
  for (let i = 0; i < 26; i++) { const x = Math.floor(rnd() * 100) - 20; const y = 49 + Math.floor(rnd() * 9); if (free(x, y)) trees.push([x, y, (i + 1) % 3]) }
  for (const x of [-18, -13, -8, -3, 1, 58, 62, 67, 72, 77]) trees.push([x, 32 + (Math.abs(x) % 3), Math.abs(x) % 3])
  return trees
}

export const nearBuilding = (x: number, y: number, tier: number): boolean => {
  const f = floorOf(tier)
  return x > f.x - 3 && x < f.x + f.w + 2 && y > f.y - 5 && y < FRONT + 3
}

/** The trees that stand there. Whatever is put on one hides it, and so does a sign by the road; it's back when that goes. */
export function treesOf(items: Placed[], tier: number, signs?: Signs): [number, number, number][] {
  const garden = items.filter((p) => placeOf(p.item) === 'out')
  const road = !!signs?.road
  return allTrees().filter(([x, y]) => !nearBuilding(x, y, tier) && !nearBuilding(x + 1, y, tier) && !(road && x >= 0 && x < 5 && y >= 31 && y < 37) &&
    // Its crown reaches two rows up.
    !garden.some((p) => { const { w, h } = sizeOf(p); return x >= p.x && x < p.x + w && y >= p.y && y - 2 < p.y + h }))
}

/* ---------- Where things go ---------- */

/** 'out': the garden. 'parking': the car park. Null for what belongs inside, and for what this version doesn't know. */
export function placeOf(item: string): 'out' | 'parking' | null {
  const at = partsOf(item).family?.place
  return at === 'out' || at === 'parking' ? at : null
}
/** Which old item something is used like. */
export function actOf(item: string): string {
  let act = acts.get(item)
  if (act === undefined) {
    const { family } = partsOf(item)
    acts.set(item, (act = (family && ACTS[family.id]) ?? item))
  }
  return act
}
const acts = new Map<string, string>()
/** The family of something from the catalogue, or the id of an old item. */
export const familyOf = (item: string): string => partsOf(item).family?.id ?? item
export const isFlat = (item: string): boolean => FLAT.includes(familyOf(item))
/** Two things on the same layer can't share a tile. */
const layerOf = (item: string): string => { const f = familyOf(item); return isFlat(item) ? (f === 'wheelstop' ? 'stop' : 'flat') : '' }

/** Tiles of something that nobody can walk through, from its corner. Of what has a roof, only the posts. */
function solidOf(p: Pick<Placed, 'item' | 'turn'>): [number, number][] {
  const f = familyOf(p.item)
  const { w, h } = sizeOf(p)
  if (isFlat(p.item) || ['gardenarch', 'carport', 'carwash'].includes(f)) return []
  const out: [number, number][] = []
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!['gazebo', 'pergola'].includes(f) || ((x === 0 || x === w - 1) && (y === 0 || y === h - 1))) out.push([x, y])
  return out
}

const inPond = (x: number, y: number): boolean => Math.hypot((x * T + 8 - POND.x) / (POND.rx + 6), (y * T + 8 - POND.y) / (POND.ry + 4)) < 1

/** Tiles nobody can stand on. */
export function blockedMap(items: Placed[], tier: number, signs?: Signs): Uint8Array<ArrayBuffer> {
  const m = new Uint8Array(WORLD.w * WORLD.h)
  const put = (x: number, y: number, w: number, h: number, v = 1) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (i >= 0 && j >= 0 && i < WORLD.w && j < WORLD.h) m[j * WORLD.w + i] = v }
  const f = floorOf(tier)
  for (const [x, y] of treesOf(items, tier, signs)) put(x, y, 1, 1)
  for (let y = 0; y < WORLD.h; y++) for (let x = 0; x < WORLD.w; x++) if (inPond(x, y)) put(x, y, 1, 1)
  put(PICNIC.x, PICNIC.y, 3, 2)
  put(f.x - 1, f.y - 3, f.w + 2, f.h + 4)
  put(f.x, f.y, f.w, f.h, 0)
  put(DOOR_X - 1, FRONT, 2, 1, 0)
  put(0, 36, WORLD.w, 1)
  put(0, 38, WORLD.w, 4)
  put(0, 43, WORLD.w, 3)
  for (const p of items) {
    const it = ITEM[p.item]
    if (!it || it.kind === 'wall' || it.kind === 'floor') continue
    const { w, h } = sizeOf(p)
    // At a desk only the desk itself is in the way, not the row with the chair.
    if (p.item === 'desk') put(p.x, p.y + (p.turn ? 1 : 0), w, 1)
    else if (p.item === 'manager') put(p.x, p.y, w, 1)
    else if (placeOf(p.item)) for (const [x, y] of solidOf(p)) put(p.x + x, p.y + y, 1, 1)
    else put(p.x, p.y, w, h)
  }
  return m
}

/** Every tile somebody can walk to from the front door, outside. */
function walkable(blocked: Uint8Array): Uint8Array {
  const seen = new Uint8Array(blocked.length)
  const todo = [29 * WORLD.w + DOOR_X - 1, 29 * WORLD.w + DOOR_X].filter((n) => !blocked[n])
  for (const n of todo) seen[n] = 1
  while (todo.length) {
    const n = todo.pop()!
    const x = n % WORLD.w
    for (const m of [x ? n - 1 : -1, x < WORLD.w - 1 ? n + 1 : -1, n - WORLD.w, n + WORLD.w]) if (m >= 0 && m < seen.length && !seen[m] && !blocked[m]) { seen[m] = 1; todo.push(m) }
  }
  return seen
}
/** Somebody can stand on it or next to it. */
function reached(p: Placed, seen: Uint8Array): boolean {
  const { w, h } = sizeOf(p)
  const at = (x: number, y: number) => x >= 0 && y >= 0 && x < WORLD.w && y < WORLD.h && !!seen[y * WORLD.w + x]
  for (let y = p.y; y < p.y + h; y++) { if (at(p.x - 1, y) || at(p.x + w, y)) return true; for (let x = p.x; x < p.x + w; x++) if (at(x, y)) return true }
  for (let x = p.x; x < p.x + w; x++) if (at(x, p.y - 1) || at(x, p.y + h)) return true
  return false
}

const over = (a: Pick<Placed, 'item' | 'turn' | 'x' | 'y'>, b: Placed): boolean => {
  const s = sizeOf(a)
  const t = sizeOf(b)
  return a.x < b.x + t.w && b.x < a.x + s.w && a.y < b.y + t.h && b.y < a.y + s.h
}
const the = (item: string): string => `The ${ITEM[item].name.toLowerCase()}`
/** In the hedge, the ramps stay free. */
export const RAMPS = [[5, 9], [51, 55]]

/** Why something for the garden or the car park can't stand here, or null when it can. cantPlace() asks this for all of them. */
export function cantPlaceOutside(p: Omit<Placed, 'id'>, items: Placed[], tier: number, self?: string, level = 0): string | null {
  const { w, h } = sizeOf(p)
  const f = floorOf(tier)
  const garden = placeOf(p.item) === 'out'
  if (garden) {
    if (p.x < 0 || p.y < 0 || p.x + w > WORLD.w || p.y + h > FRONT) return 'That belongs on the meadow.'
    if (p.x < f.x + f.w + 1 && p.x + w > f.x - 1 && p.y + h > f.y - 4) return 'That’s too close to the building.'
    for (let y = p.y; y < p.y + h; y++) for (let x = p.x; x < p.x + w; x++) if (inPond(x, y)) return 'The pond is in the way.'
    if (p.x < PICNIC.x + 3 && p.x + w > PICNIC.x && p.y < PICNIC.y + 2 && p.y + h > PICNIC.y) return 'The picnic table is in the way.'
  } else {
    const bay = h === 3
    const stop = familyOf(p.item) === 'wheelstop'
    if (bay || stop) {
      const s = SPACES.find((c) => c / T - 1 === p.x)
      if (s === undefined || p.y !== 31) return stop ? 'It goes at the head of a parking space.' : 'It goes on a parking space.'
      if (!spacesOf(level).includes(s)) return 'The turntable is in the way.'
    } else {
      if (p.y !== 30 && p.y !== 36) return 'It goes along the pavement or into the hedge.'
      if (p.x < 5 || p.x + w > 55) return 'That’s outside the car park.'
      if (p.x < DOOR_X + 2 && p.x + w > DOOR_X - 2) return 'Keep the way to the door free.'
      if (p.y === 36 && RAMPS.some(([a, b]) => p.x < b && p.x + w > a)) return 'Keep the way in and out free.'
    }
  }
  const others = items.filter((o) => o.id !== self)
  const hit = others.find((o) => placeOf(o.item) && layerOf(o.item) === layerOf(p.item) && over(p, o))
  if (hit) return `${the(hit.item)} is in the way.`
  if (!solidOf(p).length) return null
  // Nothing solid can stand where cars and people come and go, so every space keeps its way to the door. In the garden
  // people still have to get to what they use.
  const now = { ...p, id: self ?? '' }
  const before = walkable(blockedMap(others, tier))
  const after = walkable(blockedMap([...others, now], tier))
  if (familyOf(p.item) === 'fence') return null
  if (ITEM[p.item].gives && !reached(now, after)) return 'Nobody could get there.'
  const cut = others.find((o) => placeOf(o.item) && ITEM[o.item].gives && reached(o, before) && !reached(o, after))
  return cut ? `Nobody could get to the ${ITEM[cut.item].name.toLowerCase()} any more.` : null
}

/** How many things the garden of each building has room for. */
export const GARDEN_ROOM = [40, 70, 100, 150]
/** What's in the garden or the car park, and how much there's room for. In the garden, fences and what lies flat count as a quarter. */
export function roomOutside(place: 'out' | 'parking', items: Pick<Placed, 'item'>[], tier: number, lot?: Lot): { used: number; room: number } {
  const there = items.filter((p) => placeOf(p.item) === place)
  if (place === 'parking') return { used: there.length, room: LOT_LEVELS[lot?.level ?? 0].things }
  return { used: there.reduce((n, p) => n + (isFlat(p.item) || familyOf(p.item) === 'fence' ? 0.25 : 1), 0), room: GARDEN_ROOM[tier] }
}
/** Why there's no room for one more of these, or null. For buying; what stands there already can always be moved. */
export function noRoomFor(item: string, items: Placed[], tier: number, lot?: Lot): string | null {
  const place = placeOf(item)
  if (!place) return null
  const { used, room } = roomOutside(place, [...items, { item }], tier, lot)
  if (used <= room) return null
  return place === 'out' ? `The garden is full: ${room} things fit in it${tier < 3 ? ', and more around a bigger building' : ''}.` : `The car park is full: ${room} things fit on it${(lot?.level ?? 0) < SHOWROOM ? ', and more after an upgrade' : ''}.`
}

/** Somebody can use it: they stand where OfficeSim.beside() in the view looks for a place. */
function usable(p: Placed, seen: Uint8Array): boolean {
  const { w, h } = sizeOf(p)
  const at = (x: number, y: number) => x >= 0 && y >= 0 && x < WORLD.w && y < WORLD.h && !!seen[y * WORLD.w + x]
  const mid = p.x + ((w - 1) >> 1)
  return at(p.x - 1, p.y + h - 1) || at(p.x + w, p.y + h - 1) || [mid, mid + 1, mid - 1].some((x) => x >= p.x && x < p.x + w && (at(x, p.y + h) || at(x, p.y - 1)))
}
/** Whether something in the garden has a way around it here, and all the others keep theirs. */
function leavesWay(p: Placed, others: Placed[], before: Uint8Array, tier: number): boolean {
  const { w, h } = sizeOf(p)
  const fence = familyOf(p.item) === 'fence'
  // One piece of a fence goes next to another.
  if (others.some((o) => { const s = sizeOf(o); return !(fence && familyOf(o.item) === 'fence') && p.x <= o.x + s.w && o.x <= p.x + w && p.y <= o.y + s.h && o.y <= p.y + h })) return false
  const after = walkable(blockedMap([...others, p], tier))
  return usable(p, after) && others.every((o) => usable(o, after) || !usable(o, before))
}

/** Whether people can get to all of these in the garden, and still to what was there before. */
export function findWay(added: Placed[], others: Placed[], tier: number): boolean {
  const garden = others.filter((o) => placeOf(o.item) === 'out' && !isFlat(o.item))
  const before = walkable(blockedMap(garden, tier))
  const after = walkable(blockedMap([...garden, ...added], tier))
  return added.every((p) => isFlat(p.item) || usable(p, after)) && garden.every((o) => usable(o, after) || !usable(o, before))
}

/** The nearest free place outside, or null. In the garden with room to walk around it, if there is any. */
export function findOutside(p: Omit<Placed, 'id'>, items: Placed[], tier: number, level = 0): { x: number; y: number } | null {
  const all: [number, number, number][] = []
  for (let y = 0; y < 37; y++) for (let x = 0; x < WORLD.w; x++) all.push([Math.hypot(x - p.x, y - p.y), x, y])
  all.sort((a, b) => a[0] - b[0])
  if (placeOf(p.item) === 'out' && !isFlat(p.item)) {
    const others = items.filter((o) => placeOf(o.item) === 'out' && !isFlat(o.item))
    const before = walkable(blockedMap(others, tier))
    for (const [, x, y] of all) if (leavesWay({ ...p, id: '', x, y }, others, before, tier) && !cantPlace({ ...p, x, y }, items, tier, undefined, level)) return { x, y }
  }
  for (const [, x, y] of all) if (!cantPlace({ ...p, x, y }, items, tier, undefined, level)) return { x, y }
  return null
}

/** A car that goes without petrol: it plugs in at a charging point. */
export const isElectric = (c: CarSpec): boolean => c.model === 'voltra' || c.model === 'glider' || !!c.mods?.electric
export const isCar = (model: unknown): boolean => Object.hasOwn(CAR, String(model))

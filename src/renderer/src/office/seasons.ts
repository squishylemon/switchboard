/**
 * What the office wears at Christmas, Halloween and Easter, inside and outside. Only drawing: which season it is comes from
 * seasonOf() in shared/season.ts, and what the player can do with the presents and sweets belongs to the sim.
 *
 * Still things, painted once when the ground is painted:
 *   const cover = dressGround(ground, season, tier)   // the canvas from makeGround, before the wall things go on it
 *   dressWall(ground, season, tier)              // garland along the back wall, after the wall things
 *   front = dressFront(makeHouseFront(id, tier), season)
 *   // At Christmas `cover` is the snow, and null otherwise. All of it lies at first, with the paving swept. To change it:
 *   cover.paint(amount, swept)                   // 0 to 1; with a fourth argument only that part of the world
 *   sweep(swept, x, y, w, h)                     // a plough was here; `swept` is from newSwept()
 *
 * Every frame, with `m = { t, still, dark }` (seconds, reduced motion, 0 by day to 1 at night; and `snow`, `falling`, 0 to 1):
 *   for (const p of outsideThings(season, tier)) list.push({ z: p.y, draw: () => drawPiece(g, p.piece, p.x, p.y, m) })
 *   list.push({ z: DOOR.y + 3.5, draw: () => drawEntrance(g, season, tier, m) })    // just after the front wall and the door
 *   drawWallLights(g, season, tier, m)                                              // after the ground, before the list
 *   drawPostTrim(g, season, x, y, m); drawSignTrim(g, season, box, m)               // after drawLampPost and the sign on the path
 *   drawAir(g, season, view, tier, m)                                               // after the list, before drawNight
 *   lamps.push(...seasonLamps(season, tier, m))                                     // only when it's dark
 *
 * A Christmas tree on 2×2 tiles from (tx, ty): const x = (tx + 1) * T, y = (ty + 2) * T - TREE_UP
 *   drawPiece(g, 'tree', x, y, m); PRESENT_SLOTS.forEach(([dx, dy], i) => drawPresent(g, x + dx, y + dy, seeds[i]))
 * A hat, right after drawPerson(g, x, y, dir, pose, bareHead(look)): drawHat(g, x, y, dir, pose.legs, hatFor(season, seed))
 * A child at the door: drawTreater(g, x, y, dir, kind, legs, asking)
 *
 * All positions (x, y) are where something stands: the middle of its bottom edge, like people's feet.
 */
import { floorOf, type LookSpec } from '../../../shared/office'
import type { Season } from '../../../shared/season'
import { C, outline, paint, type Dir, type Px } from '../room/art'
import { oval } from './furniture'
import type { Legs } from './people'
import { DOOR, OUT, PAD, RAMP_IN, RAMP_OUT, T, WALL_H, WH, WW, type Lamp } from './world'

type G = CanvasRenderingContext2D
/** Seconds since the office opened, whether to keep still, and how dark it is (0 to 1). */
export interface Moment {
  t: number
  still: boolean
  dark: number
  /** How much snow lies, and how heavily it falls: 0 to 1, and 1 when left out. */
  snow?: number
  falling?: number
}
/** From here on there's enough snow for a snowman, and for a cap on posts and signs. */
const ENOUGH = 0.35
const snowy = (m: Moment): boolean => (m.snow ?? 1) >= ENOUGH
interface View { x: number; y: number; w: number; h: number }

const r = (g: G, x: number, y: number, w: number, h: number, c: string): void => {
  g.fillStyle = c
  g.fillRect(Math.round(x), Math.round(y), w, h)
}
const rng = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647
/** The same number from 0 to 1 for the same place each time. */
const chance = (a: number, b = 0): number => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v) }
const rows = (px: Px, x: number, y: number, art: string[], key: Record<string, string>): void => {
  art.forEach((line, j) => { for (let i = 0; i < line.length; i++) if (key[line[i]]) px(x + i, y + j, 1, 1, key[line[i]]) })
}

const SNOW = '#e6eef7'
const SNOW_L = '#ffffff'
const SNOW_D = '#b9cbe0'
const FIR = ['#3f7f52', '#6fae78', '#2c5e3e']
const PUMPKIN = ['#e0782c', '#f7a34e', '#a94f1c']
/** Fairy lights, baubles and paper. */
const FESTIVE = ['#e5534b', '#ffd166', '#5fc08a', '#7cc4ff']
/** Eggs and bunting: colour, light, dark. */
const PASTEL = [['#f7a9c6', '#ffd9e6', '#cf7f9f'], ['#8fd0ee', '#d0f0ff', '#5fa3c8'], ['#f7d94a', '#fff2a8', '#cfa52c'], ['#b79cff', '#dccfff', '#8a70d0'], ['#9ad9a4', '#d0f4d4', '#64ab74']]

/* ---------- The ground ---------- */

/** makeGround's own colours, and what they turn into. What isn't named is grass in a shadow if it's green, and stays otherwise. */
interface Coat {
  /** The meadow, and what fills the view beyond the painted ground. */
  grass: [string, string, string, string]
  /** Round trees, trees with fruit (and the fruit), firs: normal, light, dark. */
  round: string[]
  fruit: string[]
  fir: string[]
  /** Hedge: normal, light, dark. */
  hedge: string[]
  /** Flowers of the usual meadow go. */
  bare: boolean
}
const COATS: Record<Season, Coat> = {
  christmas: { grass: [SNOW, '#e0e9f3', '#c4d3e4', SNOW_L], round: ['#5d8f74', SNOW, '#3f6b56'], fruit: ['#7a9f84', SNOW, '#577c66', '#c0453c'], fir: [FIR[0], SNOW, FIR[2]], hedge: ['#47775a', SNOW_L, '#2f5742'], bare: true },
  halloween: { grass: ['#8a9f4c', '#859a49', '#66793a', '#a9b562'], round: ['#d9772e', '#f3a549', '#a64e1f'], fruit: ['#c99a35', '#ecc95a', '#96691f', '#b8463e'], fir: ['#3a6a4c', '#5f9068', '#284c38'], hedge: ['#4c6b38', '#829248', '#364f2c'], bare: true },
  easter: { grass: ['#86c45c', '#81bf59', '#62a043', '#a8dc78'], round: ['#5fa850', '#94d474', '#418240'], fruit: ['#f0a6c2', '#ffd6e4', '#cb7c9d', '#ffffff'], fir: FIR, hedge: ['#4a8f48', '#8fcf6c', '#33693a'], bare: false }
}
/** Christmas where no snow lies: a tired winter green. */
const WINTER: Coat = { grass: ['#96a672', '#91a16e', '#77875a', '#adb98a'], round: ['#648a62', '#8aac80', '#47684a'], fruit: ['#7c9563', '#a3b886', '#5b7349', '#c0453c'], fir: FIR, hedge: ['#4a7350', '#7c9f70', '#33543c'], bare: true }
/** For the part of the view the painted ground doesn't reach. */
export const meadowOf = (s: Season, snow = 1): string => (s === 'christmas' && snow < 0.5 ? WINTER : COATS[s]).grass[0]

/** makeGround's own colours, for the rest of the year. */
const USUAL: Coat = { grass: ['#7fb45a', '#7bb057', '#5f9440', '#98cc70'], round: ['#4f8f4a', '#7fbf6a', '#356b38'], fruit: ['#7fae4e', '#a9d070', '#5a8438', '#f0a03c'], fir: FIR, hedge: ['#3f7a42', '#79b45e', '#2c5a34'], bare: false }
/** The colours of grass and leaves right now, without what snow puts on them: for whatever grows outside. */
export const coatOf = (s: Season | null, snow = 0): Coat => (!s ? USUAL : s === 'christmas' ? (snow < 0.5 ? WINTER : { ...WINTER, round: ['#5d8f74', '#86b098', '#3f6b56'], fruit: ['#7a9f84', '#a3c0aa', '#577c66', '#c0453c'] }) : COATS[s])

const num = (hex: string): number => parseInt(hex.slice(1, 7), 16)
const TREE_COLORS = { round: ['#4f8f4a', '#7fbf6a', '#356b38'], fruit: ['#7fae4e', '#a9d070', '#5a8438', '#f0a03c'], fir: ['#3f7f52', '#6fae78', '#2c5e3e'] }
const FLOWERS = ['#fff6dc', '#f7a9c6', '#f7d94a', '#b79cff', '#e58a8a', '#d98a2c'].map(num)

/**
 * Change the colours of what's painted, pixel by pixel. Green with a dark outline above it is a tree or a bush, where snow
 * settles from the top. `skip` leaves out the building. Returns what's where: 1 for open meadow, 2 for trees and the like.
 */
function recolour(g: G, coat: Coat, snow: boolean, skip: (x: number, y: number) => boolean): Uint8Array {
  const { width: w, height: h } = g.canvas
  const image = g.getImageData(0, 0, w, h)
  const d = image.data
  const leaves = new Map<number, number>()
  for (const k of ['round', 'fruit', 'fir'] as const) TREE_COLORS[k].forEach((c, i) => leaves.set(num(c), num(coat[k][i])))
  const ground = new Map<number, number>()
  ;['#7fb45a', '#7bb057', '#5f9440', '#98cc70'].forEach((c, i) => ground.set(num(c), num(coat.grass[i])))
  const other = new Map<number, number>()
  ;['#3f7a42', '#79b45e', '#2c5a34'].forEach((c, i) => other.set(num(c), num(coat.hedge[i])))
  other.set(num('#5f9a4e'), num(snow ? SNOW : coat.hedge[1]))
  if (snow) for (const [a, b] of [['#4a93b8', '#a9cde2'], ['#5fb0cf', '#c2e0ee'], ['#a8e0f0', '#f4fbff'], ['#c9b078', '#d3dbe4'], ['#86c06a', '#ffffff']]) other.set(num(a), num(b))
  // The bushes along the front wall
  other.set(num('#93cc7c'), num(coat.round[1])); other.set(num('#336b38'), num(coat.round[2]))
  const line = num(C.line)
  const base = num(coat.grass[0])
  const meadow = new Uint8Array(w * h)
  for (let x = 0; x < w; x++) {
    // How far below the top edge of a tree we are, or -1 when not in one
    let deep = leaves.has((d[x * 4] << 16) | (d[x * 4 + 1] << 8) | d[x * 4 + 2]) ? 9 : -1
    // The last leaf's new colour, for pixels where two of a tree's greens were blended
    let last = -1
    const cap = 2 + Math.floor(chance(x >> 1, 3) * 3)
    for (let y = 0; y < h; y++) {
      const i = (y * w + x) * 4
      if (!d[i + 3] || skip(x, y)) { deep = -1; continue }
      const c = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2]
      let to = c
      if (c === line) { deep = 0; last = -1; meadow[y * w + x] = 2; continue }
      // Paving is grey, which no part of a tree is
      if (deep >= 0 && Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) <= 40) deep = -1
      const leaf = leaves.get(c)
      if (leaf !== undefined && deep >= 0) {
        to = snow && deep < cap ? num(deep < cap - 1 ? SNOW_L : SNOW_D) : leaf
        last = to
        deep++
      } else if (other.has(c)) { to = other.get(c)!; if (deep >= 0) deep++ }
      else if (ground.has(c)) { to = ground.get(c)!; deep = -1; meadow[y * w + x] = 1 }
      else if (coat.bare && FLOWERS.includes(c)) to = deep >= 0 ? num(snow ? '#c0453c' : PUMPKIN[1]) : base
      else if (last >= 0 && deep > 0 && d[i + 1] > d[i]) { to = last; deep++ }
      else if (d[i + 1] > d[i] * 1.06 && d[i + 1] > d[i + 2] * 1.12) {
        // Grass in the shade, or a stem: as much darker as it was before. Shade on snow is blue and never deep.
        const k = Math.min(1.08, d[i + 1] / 180)
        const dim = snow ? [0.35 + 0.65 * k, 0.45 + 0.55 * k, 0.62 + 0.38 * k] : [k, k, k]
        to = 0
        for (const [n, s] of [[0, 16], [1, 8], [2, 0]]) to |= Math.min(255, Math.round(((base >> s) & 255) * dim[n])) << s
        deep = -1
        meadow[y * w + x] = 1
      } else if (deep >= 0) deep++
      if (deep >= 0) meadow[y * w + x] = 2
      if (to !== c) { d[i] = to >> 16; d[i + 1] = (to >> 8) & 255; d[i + 2] = to & 255 }
    }
  }
  g.putImageData(image, 0, 0)
  return meadow
}

/** What's where on makeGround's picture, before anything is dressed: 1 for open meadow, 2 for trees and the like, 0 for the rest. One for each pixel, PAD included. */
export function meadowOn(ground: HTMLCanvasElement, tier: number): Uint8Array {
  const f = floorOf(tier)
  const copy = paint(ground.width, ground.height, (_, g) => g.drawImage(ground, 0, 0))
  return recolour(copy.getContext('2d')!, WINTER, false, (a, b) => {
    const [x, y] = [a - PAD.x, b - PAD.y]
    return (x >= f.x * T - 7 && x < (f.x + f.w) * T + 7 && y >= f.y * T - WALL_H - 7 && y < DOOR.y + 8) || (Math.abs(x - DOOR.x) <= 24 && y > DOOR.y - 4 && y < DOOR.y + 12)
  })
}

/** Snow lying on an edge `w` long with its foot on `y`, dripping over it unevenly. */
function drift(px: Px, x: number, y: number, w: number, high = 3): void {
  px(x, y - high, w, high, SNOW); px(x + 1, y - high - 1, w - 2, 1, SNOW_L); px(x, y - high, w, 1, SNOW_L)
  for (let i = 0; i < w; i += 3) { const n = Math.floor(chance(x + i, y) * 3); if (n) { px(x + i, y, Math.min(3, w - i), n, SNOW); px(x + i, y + n - 1, Math.min(3, w - i), 1, SNOW_D) } }
}

/** A web in a corner, `n` wide. `sx`, `sy`: which way it opens. */
function web(px: Px, x: number, y: number, n: number, sx: 1 | -1, sy: 1 | -1 = 1, c = 'rgba(240,240,250,0.75)'): void {
  const dot = (a: number, b: number) => px(sx > 0 ? x + a : x - a - 1, sy > 0 ? y + b : y - b - 1, 1, 1, c)
  for (let i = 0; i < n; i++) { dot(i, 0); if (i) dot(0, i); if (i && i < n * 0.8) dot(i, i) }
  for (const k of [0.45, 0.85]) { const m = Math.round(n * k); for (let i = 1; i < m; i++) { const b = Math.round((m - i) * (1 - 0.35 * Math.sin((i / m) * Math.PI))); if (b > 0) dot(i, b) } }
}

function egg(px: Px, x: number, y: number, k: number): void {
  const [c, l, d] = PASTEL[k % PASTEL.length]
  px(x + 1, y, 3, 7, c); px(x, y + 2, 5, 4, c); px(x + 1, y + 1, 1, 2, l); px(x + 4, y + 3, 1, 3, d); px(x + 1, y + 6, 3, 1, d)
  if (k % 3 === 0) { px(x, y + 3, 5, 1, '#fff6dc') } else if (k % 3 === 1) { for (const [a, b] of [[1, 4], [3, 2], [3, 5]]) px(x + a, y + b, 1, 1, '#ffffff') } else for (let i = 0; i < 5; i++) px(x + i, y + 3 + (i % 2), 1, 1, '#ffffff')
}

const pumpkinShape = (px: Px, x: number, y: number, w: number, h: number): void => {
  const [c, l, d] = PUMPKIN
  px(x + 1, y, w - 2, h, c); px(x, y + 1, w, h - 2, c); px(x + 2, y, Math.max(2, (w >> 1) - 2), 1, l); px(x + 1, y + 1, 1, h - 3, l)
  for (let i = 3; i < w - 1; i += 3) px(x + i, y + 1, 1, h - 2, d)
  px(x + 1, y + h - 1, w - 2, 1, d); px(x + w - 1, y + 2, 1, h - 3, d)
  px(x + (w >> 1) - 1, y - 2, 2, 2, '#5f7a3a'); px(x + (w >> 1), y - 3, 2, 1, '#7f9a4a')
}

const CACHE = new Map<string, HTMLCanvasElement>()
const kept = (key: string, make: () => HTMLCanvasElement): HTMLCanvasElement => {
  let c = CACHE.get(key)
  if (!c) CACHE.set(key, (c = make()))
  return c
}

/** Which 8×8 pixels of the ground have been cleared, 0 to 255 each, PAD included. */
export type Swept = Uint8Array<ArrayBuffer>
const CELL = 8
const CELLS = { w: Math.ceil((WW + PAD.x * 2) / CELL), h: Math.ceil((WH + PAD.y * 2) / CELL) }
/** All paving cleared, as somebody does before we look; or nothing yet. */
export const newSwept = (clean = true): Swept => new Uint8Array(CELLS.w * CELLS.h).fill(clean ? 255 : 0)
/** Clear a part of the world, or with `to` below 1 let it snow in again. Only paving can be cleared: the meadow keeps its snow. */
export function sweep(s: Swept, x: number, y: number, w: number, h: number, to = 1): void {
  const [x0, y0] = [Math.max(0, Math.floor((x + PAD.x) / CELL)), Math.max(0, Math.floor((y + PAD.y) / CELL))]
  const [x1, y1] = [Math.min(CELLS.w, Math.ceil((x + w + PAD.x) / CELL)), Math.min(CELLS.h, Math.ceil((y + h + PAD.y) / CELL))]
  for (let j = y0; j < y1; j++) s.fill(Math.round(to * 255), j * CELLS.w + x0, j * CELLS.w + x1)
}
/** Fresh snow on what was cleared: call it now and then with how much fell. */
export function snowIn(s: Swept, by: number): void { for (let i = 0; i < s.length; i++) s[i] = Math.max(0, s[i] - by * 255) }

let patches: Uint8Array | null = null
/** How much snow there has to be, 0 to 255, before it stays on a pixel: in patches that grow together, never as an even haze. Repeats every 256 pixels. */
function holds(x: number, y: number): number {
  if (!patches) {
    patches = new Uint8Array(256 * 256)
    const patch = (px: number, py: number, size: number, seed: number) => {
      const n = 256 / size
      const [a, b] = [Math.floor(px / size), Math.floor(py / size)]
      const [u, v] = [px / size - a, py / size - b]
      const at = (i: number, j: number) => chance(((a + i) % n) + seed, (b + j) % n)
      return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v
    }
    for (let i = 0; i < patches.length; i++) { const [px, py] = [i & 255, i >> 8]; patches[i] = Math.min(215, 6 + 210 * (0.62 * patch(px, py, 32, 3) + 0.3 * patch(px, py, 8, 40) + 0.08 * chance(px, py))) }
  }
  return patches[((y & 255) << 8) | (x & 255)]
}

/** The snow on the painted ground, as an amount. It keeps the ground without any and with all of it, and picks for each pixel. */
export interface SnowCover {
  /** `amount` 0 to 1; what `swept` says was cleared stays nearly bare. `area`, in the world, is for a plough: only that part is painted again. */
  paint(amount: number, swept?: Swept, area?: View): void
}
/** What can happen to a pixel: nothing, snow, snow that can be cleared, and the heaps along the edge of the paving. */
const [ALWAYS, LIES, PAVED, HEAP] = [0, 1, 2, 3]

function coverOf(ground: HTMLCanvasElement, none: ImageData, all: ImageData, kind: Uint8Array): SnowCover {
  const w = ground.width
  const a = new Uint32Array(none.data.buffer)
  const b = new Uint32Array(all.data.buffer)
  // `kind` also carries how high up a heap a pixel is, so heaps grow with the snow
  const need = new Uint8Array(w * ground.height)
  for (let i = 0; i < need.length; i++) {
    const k = kind[i] & 3
    if (k === ALWAYS) continue
    const n = holds(i % w, Math.floor(i / w))
    need[i] = k === HEAP ? Math.min(235, 30 + (kind[i] >> 2) * 24 + n * 0.12) : n
  }
  return {
    paint(amount, swept, area) {
      const g = ground.getContext('2d')!
      const x0 = Math.max(0, Math.floor((area?.x ?? -PAD.x) + PAD.x))
      const y0 = Math.max(0, Math.floor((area?.y ?? -PAD.y) + PAD.y))
      const x1 = area ? Math.min(w, Math.ceil(area.x + PAD.x + area.w)) : w
      const y1 = area ? Math.min(ground.height, Math.ceil(area.y + PAD.y + area.h)) : ground.height
      if (x1 <= x0 || y1 <= y0) return
      const image = g.getImageData(x0, y0, x1 - x0, y1 - y0)
      const out = new Uint32Array(image.data.buffer)
      const lies = amount * 255
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const i = y * w + x
        const k = kind[i] & 3
        if (k === ALWAYS) continue
        let n = lies
        if (k === PAVED) {
          // The edge of what's cleared is as ragged as the snow
          const e = (need[i] & 7) - 3
          const c = Math.min(CELLS.h - 1, Math.max(0, (y + e) >> 3)) * CELLS.w + Math.min(CELLS.w - 1, Math.max(0, (x + e) >> 3))
          n *= 1 - ((swept ? swept[c] : 255) / 255) * 0.86
        }
        out[(y - y0) * (x1 - x0) + x - x0] = n > need[i] ? b[i] : a[i]
      }
      g.putImageData(image, x0, y0)
    }
  }
}

/** The season on everything flat outside: meadow, trees, hedge, picnic table, paving and roof edge. `ground` is makeGround's. At Christmas it returns the snow, if there is any. */
export function dressGround(ground: HTMLCanvasElement, season: Season, tier: number, snow = true): SnowCover | null {
  const g = ground.getContext('2d')!
  const f = floorOf(tier)
  const [X, Y, W, H] = [f.x * T, f.y * T, f.w * T, f.h * T]
  const inBuilding = (x: number, y: number) => x >= X - 7 && x < X + W + 7 && y >= Y - WALL_H - 7 && y < Y + H + 8
  const onMat = (x: number, y: number) => Math.abs(x - DOOR.x) <= 24 && y > DOOR.y - 4 && y < DOOR.y + 12
  const width = ground.width
  g.save()
  g.setTransform(1, 0, 0, 1, 0, 0)
  // Tables are the only wood out here with a lit edge
  const tops: [number, number][] = []
  if (season === 'christmas') {
    const d = g.getImageData(0, 0, width, ground.height).data
    const lit = num(C.woodH)
    for (let y = 0; y < ground.height; y++) for (let x = 0; x < width; x++) { const i = (y * width + x) * 4; if (((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]) === lit && !inBuilding(x - PAD.x, y - PAD.y)) tops.push([x - PAD.x, y - PAD.y]) }
  }
  const skip = (x: number, y: number) => inBuilding(x - PAD.x, y - PAD.y) || onMat(x - PAD.x, y - PAD.y)
  let none: ImageData | null = null
  if (season === 'christmas') {
    // First without any snow, then again from the start with all of it
    const was = g.getImageData(0, 0, width, ground.height)
    recolour(g, WINTER, false, skip)
    none = g.getImageData(0, 0, width, ground.height)
    g.putImageData(was, 0, 0)
  }
  const meadow = recolour(g, COATS[season], season === 'christmas', skip)
  // Trees stand in the way too
  const kind = none ? new Uint8Array(meadow.length) : null
  if (kind) for (let i = 0; i < kind.length; i++) kind[i] = meadow[i] ? 4 : 0
  for (let i = 0; i < meadow.length; i++) if (meadow[i] === 2) meadow[i] = 0
  g.setTransform(1, 0, 0, 1, PAD.x, PAD.y)
  const px: Px = (x, y, w, h, c) => r(g, x, y, w, h, c)
  const rnd = rng(4021)
  /** Up to `n` places where `w`×`h` of open meadow is free; they don't touch each other. */
  const places = (n: number, w: number, h: number, draw: (x: number, y: number, i: number) => void, ok?: (x: number, y: number) => boolean) => {
    for (let i = 0, tries = 0; i < n && tries < n * 6; tries++) {
      const x = Math.floor(rnd() * (width - w - 4)) + 2
      const y = Math.floor(rnd() * (ground.height - h - 4)) + 2
      let free = !ok || ok(x - PAD.x, y - PAD.y)
      for (let b = -1; free && b <= h; b++) for (let a = -1; a <= w; a++) if (!meadow[(y + b) * width + x + a]) { free = false; break }
      if (!free) continue
      for (let b = 0; b < h; b++) meadow.fill(0, (y + b) * width + x, (y + b) * width + x + w)
      draw(x - PAD.x, y - PAD.y, i++)
    }
  }
  const lot = { x: 72, w: WW - 144 }
  if (season === 'christmas') {
    // Soft waves in the snow
    places(130, 26, 6, (x, y, i) => { const w = 14 + (i % 4) * 4; px(x + 3, y, w - 6, 1, SNOW_L); px(x + 1, y + 1, w - 3, 2, '#eff5fb'); px(x + 2, y + 3, w - 3, 1, '#cfdceb'); px(x + 6, y + 4, w - 9, 1, '#d8e3ef') })
    // Tracks of a bird
    places(9, 40, 14, (x, y, i) => { for (let k = 0; k < 6; k++) { const a = x + k * 6; const b = y + 4 + Math.round(Math.sin(k + i) * 3); px(a, b, 1, 3, '#a9bdd4'); px(a - 1, b, 3, 1, '#a9bdd4') } })
    // On the table: thick on top, and over the edge
    for (const [x, y] of tops) { const n = 2 + Math.floor(chance(x >> 1, y) * 2); px(x, y - 2, 1, 1, SNOW_L); px(x, y - 1, 1, n + 1, SNOW); px(x, y + n, 1, 1, SNOW_D) }
    // All of the paving under snow; only the kerbs show through. It's the cover that leaves it out where it's cleared.
    g.setTransform(1, 0, 0, 1, 0, 0)
    const image = g.getImageData(0, 0, width, ground.height)
    const all = new Uint32Array(image.data.buffer)
    const bits = (hex: string) => { const c = num(hex); return (0xff000000 | ((c & 255) << 16) | (c & 0xff00) | (c >> 16)) >>> 0 }
    const [plain, light, shade, kerb, foot, soft] = [SNOW, SNOW_L, '#dbe6f1', '#c9d7e7', '#a3b5ca', '#f3f8fc'].map(bits)
    const paved = (x0: number, x1: number, y0: number, y1: number) => {
      for (let y = y0; y < y1; y++) {
        const edge = [OUT.path, OUT.park - 3, OUT.hedge - 1, OUT.walk, OUT.road, OUT.far - 1].includes(y)
        for (let x = x0; x < x1; x++) {
          const i = (y + PAD.y) * width + x + PAD.x
          if (kind![i] || skip(x + PAD.x, y + PAD.y)) continue
          kind![i] = PAVED
          // Few and short streaks
          const c = holds((x >> 1) + 90, y + 40)
          all[i] = edge ? kerb : c > 158 ? shade : c < 52 && y % 2 ? light : plain
        }
      }
    }
    paved(lot.x - 3, lot.x + lot.w + 3, OUT.path, OUT.hedge)
    paved(-PAD.x, WW + PAD.x, OUT.walk, OUT.grass)
    for (const x of [RAMP_IN, RAMP_OUT]) paved(x - 24, x + 24, OUT.hedge, OUT.walk)
    // Heaped up along the edges: up to nine pixels, less with less snow. Not in front of the door and the ramps.
    const heap = (x0: number, x1: number, y: number, up: boolean) => {
      for (let x = x0; x < x1; x++) {
        if (Math.abs(x - DOOR.x) < 27 && y < OUT.park || y > OUT.hedge - 4 && [RAMP_IN, RAMP_OUT].some((q) => Math.abs(x - q) < 25)) continue
        const n = Math.round(4 + 2 * Math.sin(x / 19 + y) + 1.5 * Math.sin(x / 7) + chance(x >> 1, y) * 1.4)
        for (let j = 0; j < n; j++) {
          const at = up ? y - j : y + j
          const i = (at + PAD.y) * width + x + PAD.x
          if ((kind![i] & 3) !== PAVED) continue
          kind![i] = HEAP | (j << 2)
          all[i] = j === n - 1 ? (up ? light : foot) : j > n - 3 && up ? soft : plain
        }
      }
    }
    heap(lot.x, lot.x + lot.w, OUT.path, false); heap(lot.x, lot.x + lot.w, OUT.park - 4, true)
    heap(lot.x, lot.x + lot.w, OUT.hedge - 1, true)
    heap(-PAD.x, WW + PAD.x, OUT.walk, false); heap(-PAD.x, WW + PAD.x, OUT.grass - 1, true)
    g.putImageData(image, 0, 0)
    g.setTransform(1, 0, 0, 1, PAD.x, PAD.y)
  } else if (season === 'halloween') {
    // Fallen leaves, thicker in some places
    places(620, 3, 2, (x, y, i) => { const c = ['#d9772e', '#b8553a', '#e0a63c', '#96602a'][i % 4]; px(x, y, 2, 1, c); px(x + 1, y + 1, 2, 1, c) })
    // Where nobody walks: beyond the world and behind the road
    places(26, 13, 12, (x, y) => { px(x + 1, y + 10, 11, 2, 'rgba(40,40,10,0.28)'); g.drawImage(piece('pumpkin').img, x, y) }, (x, y) => x < -14 || x > WW || y < -14 || y > OUT.grass + 4)
    for (let x = -PAD.x + 40; x < WW + PAD.x; x += 96 + Math.floor(rnd() * 80)) if (Math.abs(x - 112) > 40 && Math.abs(x - 848) > 40) web(px, x, OUT.hedge + 1, 10, x % 2 ? 1 : -1)
  } else {
    // Tulips and daffodils in rows of their own, then eggs somebody hid badly
    places(64, 25, 11, (x, y, i) => {
      const [c, l, d] = PASTEL[[0, 2, 3, 2, 0][i % 5]]
      for (let k = 0; k < 4 + (i % 3); k++) {
        const a = x + k * 4 + (k % 2)
        const b = y + ((k * 5 + i) % 4)
        px(a + 1, b + 4, 1, 4, '#3f8a42'); px(a, b + 6, 1, 1, '#5fa850')
        if (i % 5 === 1 || i % 5 === 3) { px(a, b + 1, 3, 3, c); px(a + 1, b, 1, 1, l); px(a + 1, b + 2, 1, 1, '#e8873a') } else { px(a, b, 3, 4, c); px(a + 1, b, 1, 1, d); px(a, b + 1, 1, 2, l) }
      }
    })
    places(58, 9, 10, (x, y, i) => { g.drawImage(kept(`egg${i % 15}`, () => outline(paint(5, 7, (p) => egg(p, 0, 0, i % 15)))), x + 1, y); for (const a of [0, 3, 7]) { px(x + a, y + 6 + (a % 2), 1, 3, '#62a043') } })
    places(150, 5, 4, (x, y) => { px(x + 1, y, 1, 3, '#ffffff'); px(x, y + 1, 3, 1, '#ffffff'); px(x + 1, y + 1, 1, 1, '#f7d94a') })
  }
  // The roof edge at the back and the tops of the side walls
  const [bx, by] = [X - 7, Y - WALL_H - 7]
  if (season === 'christmas') {
    for (const x of [bx, X + W]) { px(x, by + 5, 7, H + WALL_H + 2, SNOW); px(x, by + 5, 1, H + WALL_H + 2, SNOW_L); px(x + 6, by + 5, 1, H + WALL_H + 2, SNOW_D) }
    drift(px, bx - 1, by + 4, W + 16, 5)
  } else if (season === 'halloween') for (const [x, s] of [[bx, 1], [X + W + 7, -1]] as const) web(px, x, by + 7, 16, s, 1, 'rgba(240,240,250,0.5)')
  g.restore()
  if (!none || !kind) return null
  const all = g.getImageData(0, 0, width, ground.height)
  const [a, b] = [new Uint32Array(none.data.buffer), new Uint32Array(all.data.buffer)]
  // Whatever else snow has changed: trees, table, hedge, roof
  for (let i = 0; i < kind.length; i++) if (kind[i] === 4 || !kind[i]) kind[i] = a[i] === b[i] ? ALWAYS : LIES
  const cover = coverOf(ground, none, all, kind)
  cover.paint(+snow)
  return snow ? cover : null
}

/** The front wall for the season, with `snow` from 0 to 1 at Christmas. Put it where makeHouseFront's would go: it brings its own place. */
export function dressFront(front: { img: HTMLCanvasElement; x: number; y: number }, season: Season, snow = 1): { img: HTMLCanvasElement; x: number; y: number } {
  const UP = 6
  const w = front.img.width
  const img = paint(w, front.img.height + UP, (px, g) => {
    g.drawImage(front.img, 0, UP)
    const h = front.img.height + UP
    const was = g.getImageData(0, 0, w, h)
    recolour(g, WINTER, false, () => false)
    const none = g.getImageData(0, 0, w, h)
    if (season === 'christmas' && !snow) return
    g.putImageData(was, 0, 0)
    recolour(g, COATS[season], season === 'christmas', () => false)
    const a = DOOR.x - front.x - 16
    for (const [x, len] of [[0, a], [a + 32, w - a - 32]]) {
      if (season === 'christmas') drift(px, x, UP + 3, len, 4)
      if (season === 'halloween') { web(px, x + 2, UP + 5, 9, 1); web(px, x + len - 2, UP + 5, 9, -1); web(px, x + (len >> 1), UP + 5, 8, 1) }
      if (season === 'easter') for (let i = 9; i < len - 8; i += 26) g.drawImage(kept(`egg${(i * 7) % 15}`, () => outline(paint(5, 7, (p) => egg(p, 0, 0, (i * 7) % 15)))), x + i, UP + 12)
    }
    if (season !== 'christmas' || snow >= 1) return
    const all = g.getImageData(0, 0, w, h)
    const [from, to] = [new Uint32Array(none.data.buffer), new Uint32Array(all.data.buffer)]
    for (let i = 0; i < to.length; i++) if (holds(i % w, Math.floor(i / w)) >= snow * 255) to[i] = from[i]
    g.putImageData(all, 0, 0)
  })
  return { img, x: front.x, y: front.y - UP }
}

/* ---------- Along the walls ---------- */

/** How far apart the garland is pinned up, and how far it hangs down between. */
const SWAG = 32
const hang = (x: number): number => Math.round(5 * Math.sin((((x % SWAG) + 0.5) / SWAG) * Math.PI))

/** Along the top of the back wall, no more than 16 pixels down, so windows, boards and clocks stay clear. Painted into the ground after them. */
export function dressWall(ground: HTMLCanvasElement, season: Season, tier: number): void {
  const g = ground.getContext('2d')!
  const f = floorOf(tier)
  const [X, W] = [f.x * T, f.w * T]
  const y = f.y * T - WALL_H + 2
  g.save()
  g.setTransform(1, 0, 0, 1, PAD.x, PAD.y)
  const px: Px = (a, b, w, h, c) => r(g, a, b, w, h, c)
  if (season === 'christmas') {
    for (let i = 0; i < W; i++) { const h = hang(i); px(X + i, y + h, 1, 4 + (i % 3 === 0 ? 1 : 0), i % 4 === 1 ? FIR[0] : FIR[2]); if (i % 3 === 1) px(X + i, y + h, 1, 1, FIR[1]); px(X + i, y + h + 4 + (i % 3 === 0 ? 1 : 0), 1, 1, 'rgba(30,20,20,0.35)') }
    for (let i = 0; i <= W; i += SWAG) { const a = Math.min(X + W - 5, Math.max(X + 4, X + i)); px(a - 4, y - 1, 9, 5, C.line); px(a - 3, y, 3, 3, '#d8453c'); px(a + 1, y, 3, 3, '#d8453c'); px(a, y + 1, 1, 2, '#8a2c2a'); px(a - 2, y + 4, 2, 3, '#b8332e'); px(a + 1, y + 4, 2, 3, '#b8332e'); px(a - 3, y, 2, 1, '#ff8a7a') }
  } else {
    for (let i = 0; i < W; i++) px(X + i, y + hang(i), 1, 1, season === 'halloween' ? '#241c30' : '#fff6dc')
    for (let i = 4; i < W - 6; i += 8) {
      const a = X + i
      const h = y + hang(i + 3)
      if (season === 'easter') {
        const [c, l, d] = PASTEL[((i - 4) / 8) % PASTEL.length]
        for (let k = 0; k < 4; k++) px(a + k, h + 1 + k * 2 - (k ? 1 : 0), 7 - k * 2, k ? 2 : 1, c)
        px(a, h + 1, 7, 1, l); px(a + 5, h + 2, 1, 2, d); px(a + 3, h + 3, 1, 1, '#ffffff')
      } else if ((i - 4) % 32 === 8) {
        // A paper bat
        rows(px, a - 1, h + 1, ['b...b...b', 'bb.bbb.bb', 'bbbbbbbbb', '.b.bbb.b.', '....b....'], { b: '#2b2140' }); px(a + 2, h + 2, 1, 1, '#ffb35c'); px(a + 4, h + 2, 1, 1, '#ffb35c')
      } else if ((i - 4) % 16 === 0) { px(a, h + 1, 7, 6, C.line); pumpkinShape(px, a + 1, h + 2, 5, 4); }
      else { for (let k = 0; k < 4; k++) px(a + k, h + 1 + k * 2 - (k ? 1 : 0), 7 - k * 2, k ? 2 : 1, i % 3 ? '#4a3560' : '#241c30') }
    }
    if (season === 'halloween') { web(px, X, y - 2, 20, 1); web(px, X + W, y - 2, 20, -1) }
  }
  g.restore()
}

/** The little lamps in the garland. Easter has none. */
export function drawWallLights(g: G, season: Season, tier: number, m: Moment): void {
  if (season === 'easter') return
  const f = floorOf(tier)
  const y = f.y * T - WALL_H + 2
  for (let i = 8, n = 0; i < f.w * T - 4; i += 8, n++) {
    if (i % SWAG === 0) continue
    const x = f.x * T + i
    // Each one goes out for a moment in its own time; keeping still, all are on
    const lit = m.still || Math.floor(m.t * 1.3 + n * 2.6) % 5 !== 0
    if (season === 'christmas') { const c = FESTIVE[n % 4]; r(g, x - 1, y + hang(i) + 2, 3, 3, C.line); r(g, x, y + hang(i) + 2, 2, 2, lit ? c : '#5a4a4a'); if (lit) r(g, x, y + hang(i) + 2, 1, 1, '#ffffff') }
    else if (i % 16 === 8) r(g, x - 1, y + hang(i) - 1, 2, 2, lit ? '#ffb35c' : '#6b4a3a')
  }
}

/** Over the front wall and the door: lights, a garland on the door frame, and something on the lamp posts. */
export function drawEntrance(g: G, season: Season, tier: number, m: Moment): void {
  const f = floorOf(tier)
  const [a, b] = [f.x * T - 4, (f.x + f.w) * T + 4]
  const top = DOOR.y - 32
  if (season !== 'easter') for (let x = a, n = 0; x < b; x += 10, n++) {
    if (Math.abs(x - DOOR.x) < 21) continue
    const lit = m.still || Math.floor(m.t * 1.1 + n * 1.7) % 4 !== 0
    const c = season === 'christmas' ? FESTIVE[n % 4] : n % 2 ? '#ffb35c' : '#b77cff'
    r(g, x - 1, DOOR.y + 1 + (n % 2), 3, 4, C.line); r(g, x, DOOR.y + 2 + (n % 2), 1, 2, lit ? c : '#6b5a5a')
  }
  // On the beam over the door, clear of the glass
  for (let i = -18; i < 18; i++) {
    const h = Math.round(1.5 * Math.abs(Math.sin((i / 12) * Math.PI)))
    if (season === 'christmas') { r(g, DOOR.x + i, top - 1 + h, 1, 4, i % 3 ? FIR[0] : FIR[2]); if (i % 3 === 0) r(g, DOOR.x + i, top - 1 + h, 1, 1, FIR[1]) }
    else if (season === 'easter') { r(g, DOOR.x + i, top + h, 1, 3, i % 3 ? '#5fa850' : '#418240'); if (i % 5 === 0) { const [c, l] = PASTEL[Math.abs(i / 5) % 5]; r(g, DOOR.x + i, top - 1 + h, 3, 3, c); r(g, DOOR.x + i + 1, top + h, 1, 1, l) } }
  }
  if (season === 'christmas') {
    r(g, DOOR.x - 5, top - 3, 11, 7, C.line); r(g, DOOR.x - 4, top - 2, 4, 5, '#d8453c'); r(g, DOOR.x + 1, top - 2, 4, 5, '#d8453c'); r(g, DOOR.x - 1, top - 1, 3, 3, '#ff8a7a')
    if (snowy(m)) { r(g, DOOR.x - 18, top - 4, 36, 3, SNOW); r(g, DOOR.x - 17, top - 5, 34, 1, SNOW_L); r(g, DOOR.x - 5, top - 3, 11, 1, C.line) }
  } else if (season === 'halloween') {
    const px: Px = (x, y, w, h, c) => r(g, x, y, w, h, c)
    web(px, DOOR.x - 15, top + 4, 10, 1); web(px, DOOR.x + 15, top + 4, 10, -1)
    const s = m.still ? 4 : 4 + Math.round(2.5 + 2.5 * Math.sin(m.t * 0.7))
    r(g, DOOR.x + 24, top + 12, 1, 1, '#241c30')
    r(g, DOOR.x + 11, top + 4, 1, s, 'rgba(240,240,250,0.7)'); r(g, DOOR.x + 10, top + 4 + s, 3, 2, '#241c30'); r(g, DOOR.x + 9, top + 3 + s, 1, 1, '#241c30'); r(g, DOOR.x + 13, top + 3 + s, 1, 1, '#241c30'); r(g, DOOR.x + 9, top + 6 + s, 1, 1, '#241c30'); r(g, DOOR.x + 13, top + 6 + s, 1, 1, '#241c30')
  }
}

/** On a lamp post with its foot at (x, y), after drawLampPost. */
export function drawPostTrim(g: G, season: Season, x: number, y: number, m: Moment): void {
  if (season === 'christmas') { if (snowy(m)) { r(g, x - 5, y - 51, 11, 2, SNOW); r(g, x - 4, y - 52, 9, 1, SNOW_L) } r(g, x - 3, y - 36, 7, 4, C.line); r(g, x - 2, y - 35, 2, 2, '#e5534b'); r(g, x + 1, y - 35, 2, 2, '#e5534b'); r(g, x - 1, y - 32, 1, 3, '#b8332e'); r(g, x + 1, y - 32, 1, 3, '#b8332e') }
  else if (season === 'halloween') web((a, b, w, h, c) => r(g, a, b, w, h, c), x + 1, y - 39, 8, 1)
  else { r(g, x - 3, y - 36, 7, 4, C.line); r(g, x - 2, y - 35, 2, 2, '#f7a9c6'); r(g, x + 1, y - 35, 2, 2, '#f7a9c6'); r(g, x, y - 34, 1, 1, '#f7d94a') }
}
/** On the studio's sign by the path, after the sign itself. The box is its picture's, without the outline. */
export function drawSignTrim(g: G, season: Season, { x, y, w }: { x: number; y: number; w: number }, m: Moment): void {
  const px: Px = (a, b, c, d, e) => r(g, a, b, c, d, e)
  if (season === 'christmas') { if (!snowy(m)) return; px(x - 1, y - 3, w + 2, 3, SNOW); px(x, y - 4, w - 1, 1, SNOW_L); for (let i = 3; i < w - 4; i += 7) px(x + i, y, 3, 1, SNOW_D) }
  else if (season === 'halloween') { web(px, x, y, 8, 1); web(px, x + w, y, 8, -1) }
  else for (const [a, k] of [[x - 1, 0], [x + 4, 2], [x + w - 7, 3], [x + w - 2, 0]]) { px(a, y - 2, 4, 4, C.line); px(a + 1, y - 2, 2, 4, PASTEL[k][0]); px(a, y - 1, 4, 2, PASTEL[k][0]); px(a + 1, y - 1, 2, 2, PASTEL[k][1]) }
}

/* ---------- Things that stand somewhere ---------- */

export type PieceName =
  | 'tree' | 'snowman' | 'sledge' | 'pottedfir'
  | 'pumpkin' | 'pumpkins' | 'lantern' | 'bowl' | 'baretree'
  | 'branches' | 'basket' | 'nest' | 'eggbush'

interface Piece {
  w: number
  h: number
  draw: (px: Px, g: G) => void
  /** What moves or shines, from the picture's top-left corner without the outline. */
  live?: (g: G, x: number, y: number, m: Moment) => void
  /** Its light at night, from where it stands: how high, how wide, how bright, and whether it flickers. */
  lamp?: { up: number; r: number; a: number; flicker?: true }
}

/** Places for the lamps on the Christmas tree. */
const TREE_LAMPS: [number, number][] = [[17, 9], [13, 15], [21, 17], [10, 23], [17, 22], [24, 25], [8, 32], [15, 30], [22, 33], [28, 34], [5, 41], [12, 39], [19, 41], [26, 42], [31, 43]]
/** How far the foot of the Christmas tree stands above the front edge of its 2×2 tiles: that's where the presents go. */
export const TREE_UP = 9

/** Holes with fire behind them; `x`, `y` from the pumpkin's corner. */
const grin = (g: G, x: number, y: number, m: Moment): void => {
  const c = m.still || Math.sin(m.t * 9) + Math.sin(m.t * 5.3) > -0.9 ? '#ffe08a' : '#ffb84a'
  r(g, x, y, 2, 2, c); r(g, x + 5, y, 2, 2, c); r(g, x + 1, y - 1, 1, 1, c); r(g, x + 5, y - 1, 1, 1, c)
  r(g, x, y + 3, 7, 1, c); r(g, x + 1, y + 4, 5, 1, c); r(g, x + 2, y + 3, 1, 1, PUMPKIN[2]); r(g, x + 4, y + 4, 1, 1, PUMPKIN[2])
}

const PIECES: Record<PieceName, Piece> = {
  // 34×58 on a foot of its own; the star reaches above the garland on the wall
  tree: { w: 36, h: 59, draw: (px) => {
    px(12, 50, 12, 9, '#a83f39'); px(12, 50, 12, 2, '#d86a5e'); px(22, 52, 2, 7, '#762a28'); px(12, 57, 12, 2, '#762a28'); px(16, 47, 4, 4, C.woodD)
    for (let i = 0; i < 5; i++) {
      // Five skirts, each wider than the one above, with a ragged hem in its own shade
      const y = 5 + i * 9
      for (let j = 0; j < 12; j++) { const b = Math.round((5.5 + i * 2.6) * (0.45 + (0.55 * j) / 11)); px(18 - b, y + j, b * 2, 1, j > 8 ? FIR[2] : FIR[0]); if (j > 1 && j < 9) { px(18 - b, y + j, Math.max(1, b >> 2), 1, FIR[1]); px(18 + b - 2, y + j, 2, 1, FIR[2]) } }
      const b = Math.round(5.5 + i * 2.6)
      for (let k = -b; k < b; k += 3) px(18 + k, y + 12, 2, 1, FIR[2])
      for (let k = 0; k < b; k++) px(18 - b + 2 + ((k * 7 + i * 3) % (b * 2 - 3)), y + 3 + ((k * 5) % 6), 2, 1, k % 2 ? FIR[1] : FIR[2])
    }
    // Tinsel, hanging in bows from left to right
    for (const [y, b] of [[16, 6], [25, 9], [34, 12], [43, 14]]) for (let k = -b; k <= b; k++) { const q = Math.round(3 * Math.sin(((k + b) / (2 * b)) * Math.PI)); px(18 + k, y + q, 1, 1, k % 3 ? '#f0c75e' : '#fff2c4') }
    ;[[14, 21, 0], [20, 29, 1], [11, 30, 3], [25, 38, 0], [16, 37, 4], [8, 46, 1], [22, 47, 3], [29, 47, 4]].forEach(([x, y, k]) => { const [c, l, d] = [['#e5534b', '#ffb0a8', '#a2322e'], ['#ffd166', '#fff6dc', '#c08a2c'], [], ['#7cc4ff', '#ffffff', '#4a8ac0'], ['#c79bff', '#f0e4ff', '#8a62c4']][k]; px(x, y, 3, 3, c); px(x, y, 1, 1, l); px(x + 2, y + 2, 1, 1, d) })
    // The star
    px(17, 0, 2, 8, '#f6c945'); px(14, 3, 8, 2, '#f6c945'); px(15, 5, 6, 1, '#f6c945'); px(15, 6, 2, 2, '#dd9f2c'); px(19, 6, 2, 2, '#dd9f2c'); px(17, 1, 1, 4, '#fff0a8')
  }, live: (g, x, y, m) => {
    TREE_LAMPS.forEach(([a, b], i) => { const lit = m.still || Math.floor(m.t * 1.6 + i * 2.3) % 4 !== 0; r(g, x + a, y + b, 2, 2, lit ? FESTIVE[i % 4] : '#24503a'); if (lit) r(g, x + a, y + b, 1, 1, '#ffffff') })
    if (m.still || Math.floor(m.t * 1.2) % 5 === 0) { r(g, x + 17, y + 3, 2, 2, '#ffffff') }
  }, lamp: { up: 30, r: 60, a: 0.85 } },
  snowman: { w: 24, h: 33, draw: (px) => {
    oval(px, 12, 25, 10, 8, SNOW_D); oval(px, 11, 24, 9, 7, SNOW); oval(px, 12, 14, 7, 6, SNOW_D); oval(px, 11, 13, 6, 5, SNOW_L); px(5, 21, 4, 3, SNOW_L)
    // Hat, coal, carrot, scarf, twigs
    px(7, 0, 9, 6, '#30303a'); px(7, 0, 9, 1, '#5c6172'); px(5, 6, 13, 2, '#30303a'); px(7, 4, 9, 2, '#c0453c')
    px(9, 11, 2, 2, '#241c20'); px(14, 11, 2, 2, '#241c20'); px(12, 13, 5, 2, '#f08a3c'); px(12, 13, 4, 1, '#ffb35c'); px(10, 16, 4, 1, '#5a5e6a')
    px(6, 18, 12, 3, '#c0453c'); px(6, 18, 12, 1, '#e5736a'); px(15, 20, 3, 7, '#c0453c'); px(15, 26, 3, 1, '#fff6dc')
    px(11, 23, 2, 2, '#30303a'); px(11, 27, 2, 2, '#30303a')
    px(0, 18, 4, 1, C.wood); px(0, 16, 1, 2, C.wood); px(3, 19, 2, 1, C.wood); px(20, 18, 4, 1, C.wood); px(22, 16, 1, 2, C.wood)
  } },
  sledge: { w: 26, h: 15, draw: (px) => {
    px(2, 13, 22, 2, '#9aa3ad'); px(0, 9, 2, 5, '#9aa3ad'); px(1, 8, 3, 1, '#d5dce3'); for (const x of [6, 18]) px(x, 9, 2, 4, C.woodD)
    px(3, 6, 21, 3, C.woodL); px(3, 6, 21, 1, C.woodH); px(3, 9, 21, 1, C.wood)
    px(8, 0, 9, 6, '#4f8f4a'); px(8, 0, 9, 1, '#86c06a'); px(12, 0, 2, 6, '#ffd166'); px(17, 2, 6, 4, '#c0453c'); px(17, 2, 6, 1, '#e5736a'); px(19, 2, 1, 4, '#fff6dc')
  } },
  pottedfir: { w: 15, h: 29, draw: (px) => {
    px(3, 22, 9, 7, '#a83f39'); px(3, 22, 9, 1, '#d86a5e'); px(10, 23, 2, 6, '#762a28'); px(6, 20, 3, 2, C.woodD)
    for (let i = 0; i < 3; i++) for (let j = 0; j < 8; j++) { const b = Math.round((3.5 + i * 1.8) * (0.4 + (0.6 * j) / 7)); px(7.5 - b, 2 + i * 6 + j, b * 2, 1, j < 2 && i ? SNOW : j > 5 ? FIR[2] : FIR[0]); px(7.5 - b, 2 + i * 6 + j, 1 + (b >> 1), 1, j < 3 ? SNOW_L : j < 5 ? FIR[1] : FIR[0]) }
    px(6, 0, 3, 3, '#ffd166'); px(6, 0, 1, 1, '#fff6dc')
  }, live: (g, x, y, m) => { ([[8, 8], [5, 12], [10, 14], [4, 18], [8, 18], [11, 19]] as const).forEach(([a, b], i) => r(g, x + a, y + b, 1, 2, m.still || Math.floor(m.t * 1.4 + i * 1.7) % 3 ? FESTIVE[i % 4] : '#24503a')) }, lamp: { up: 14, r: 26, a: 0.6 } },
  pumpkin: { w: 11, h: 10, draw: (px) => pumpkinShape(px, 0, 3, 11, 7) },
  pumpkins: { w: 27, h: 17, draw: (px) => { pumpkinShape(px, 9, 4, 13, 9); pumpkinShape(px, 0, 8, 11, 8); pumpkinShape(px, 17, 11, 9, 6) },
    live: (g, x, y, m) => grin(g, x + 12, y + 7, m), lamp: { up: 8, r: 34, a: 0.75, flicker: true } },
  lantern: { w: 13, h: 13, draw: (px) => pumpkinShape(px, 0, 3, 13, 10), live: (g, x, y, m) => grin(g, x + 3, y + 6, m), lamp: { up: 6, r: 34, a: 0.8, flicker: true } },
  // Sweets on a little table, for whoever rings
  bowl: { w: 16, h: 24, draw: (px) => {
    for (const x of [2, 12]) px(x, 14, 2, 10, C.woodD)
    px(0, 11, 16, 4, C.woodM); px(0, 11, 16, 1, C.woodH); px(0, 14, 16, 1, C.wood)
    px(2, 5, 12, 5, '#4a3560'); px(3, 10, 10, 1, '#2f2140'); px(2, 5, 12, 1, '#7f5fa0'); px(6, 7, 4, 2, PUMPKIN[1])
    ;['#e5534b', '#ffd166', '#6cf0c0', '#ff9f5a', '#ff7ab8'].forEach((c, i) => { px(3 + i * 2, 2 + (i % 2), 3, 3, c); px(3 + i * 2, 2 + (i % 2), 1, 1, '#ffffff') })
    px(6, 0, 4, 2, '#7cc4ff'); px(6, 0, 1, 1, '#ffffff')
  } },
  baretree: { w: 42, h: 54, draw: (px) => {
    const [a, l, d] = ['#5a4038', '#7f6050', '#3f2b28']
    const branch = (x: number, y: number, n: number, sx: number, sy: number, w: number) => { for (let i = 0; i < n; i++) { const q = Math.max(1, Math.round(w * (1 - i / n))); px(x + i * sx, y + i * sy, q + 1, q + 1, i % 5 === 2 ? l : a) } }
    for (let i = 0; i < 34; i++) { const w = 4 + Math.round((i / 34) ** 2 * 4); px(21 - w / 2 + Math.sin(i / 7) * 1.5, 20 + i, w, 1, a); px(21 - w / 2 + Math.sin(i / 7) * 1.5, 20 + i, 1, 1, l); px(20 + w / 2 + Math.sin(i / 7) * 1.5, 20 + i, 1, 1, d) }
    px(15, 52, 13, 2, a); px(13, 53, 4, 1, a); px(27, 53, 4, 1, a)
    branch(19, 28, 17, -0.95, -0.9, 3); branch(22, 26, 18, 0.95, -0.85, 3); branch(20, 21, 19, -0.3, -1, 3); branch(22, 21, 15, 0.45, -1, 2)
    branch(11, 20, 9, -1, -0.2, 2); branch(9, 18, 10, -0.2, -1, 2); branch(31, 17, 9, 1, -0.1, 2); branch(33, 15, 10, 0.3, -1, 2); branch(16, 8, 6, -1, -0.7, 1)
    // A hollow that looks back
    px(19, 34, 4, 5, '#1f1418'); px(20, 35, 1, 2, '#ffb35c'); px(22, 35, 1, 2, '#ffb35c')
    web(px, 23, 25, 8, 1, -1)
  } },
  // Twigs with catkins in a jug, hung with eggs
  branches: { w: 22, h: 36, draw: (px) => {
    for (const [dx, n] of [[-9, 21], [-3, 26], [4, 24], [9, 19]]) for (let i = 0; i < n; i++) { const x = 11 + (dx * i) / n; px(x, 26 - i, 1, 1, C.wood); if (i === n - 1 || (i > 11 && i % 8 === 0)) { px(x - 1, 25 - i, 2, 2, '#fff6dc'); px(x, 26 - i, 1, 1, '#cfc4b0') } if (i > 9 && i % 8 === 4) px(x + 1, 25 - i, 2, 1, '#86c06a') }
    px(6, 25, 10, 11, '#7cb8c8'); px(6, 25, 10, 2, '#b8e2ec'); px(14, 27, 2, 9, '#4f8a9c'); px(7, 34, 8, 2, '#4f8a9c'); px(6, 30, 10, 1, '#fff6dc')
    ;[[1, 10, 0], [8, 9, 3], [17, 12, 1]].forEach(([x, y, k]) => { const [c, l, d] = PASTEL[k]; px(x + 1, y - 2, 1, 2, '#fff6dc'); px(x + 1, y, 2, 6, c); px(x, y + 1, 4, 4, c); px(x, y + 2, 4, 1, '#ffffff'); px(x + 1, y + 1, 1, 1, l); px(x + 3, y + 3, 1, 2, d) })
  } },
  basket: { w: 19, h: 19, draw: (px) => {
    for (let i = 0; i <= 14; i++) { const h = Math.round(9 * Math.sin((i / 14) * Math.PI)); px(2 + i, 10 - h, 1, 2, C.woodM) }
    ;[3, 8, 1].forEach((k, i) => egg(px, 2 + i * 5, 6 - (i % 2), k))
    px(1, 10, 17, 2, '#86c06a'); px(0, 11, 19, 7, '#d0a05c'); px(1, 18, 17, 1, '#8f6a34'); px(0, 11, 19, 1, '#f0c88a')
    for (let y = 12; y < 18; y += 2) for (let x = y % 4 ? 1 : 3; x < 18; x += 4) px(x, y, 2, 1, '#a87a3c')
    px(13, 9, 5, 4, '#f7a9c6'); px(15, 10, 1, 2, '#cf7f9f'); px(13, 13, 2, 3, '#f7a9c6')
  } },
  nest: { w: 26, h: 14, draw: (px) => {
    ;[0, 7, 3, 11].forEach((k, i) => egg(px, 3 + i * 5, 2 - (i % 2) * 2, k))
    oval(px, 13, 9, 13, 4, '#c9a24e'); for (let i = 0; i < 16; i++) px((i * 7) % 23, 7 + ((i * 3) % 6), 4, 1, i % 2 ? '#ecd07c' : '#96742c')
  } },
  // Blossom on a round bush, with eggs in it
  eggbush: { w: 30, h: 32, draw: (px) => {
    px(13, 24, 4, 8, C.wood); px(13, 24, 1, 8, C.woodL)
    oval(px, 15, 14, 15, 12, '#cb7c9d'); oval(px, 14, 12, 14, 11, '#f0a6c2'); oval(px, 11, 8, 8, 6, '#ffd6e4')
    for (let i = 0; i < 22; i++) px(3 + ((i * 11) % 24), 4 + ((i * 7) % 18), 2, 1, i % 3 ? '#ffd6e4' : '#cb7c9d')
    ;[[5, 14, 1], [13, 17, 2], [21, 12, 4], [12, 7, 3]].forEach(([x, y, k]) => { px(x + 2, y - 2, 1, 2, '#8a4a68'); egg(px, x, y, k) })
  } }
}

/** The still picture of something with its outline, painted once; for a shop or a list too. */
export function piece(name: PieceName): { img: HTMLCanvasElement; w: number; h: number } {
  const p = PIECES[name]
  return { img: kept(name, () => outline(paint(p.w, p.h, p.draw))), w: p.w, h: p.h }
}
/** Where something standing at (x, y) is on the screen: for the pointer. */
export function pieceBox(name: PieceName, x: number, y: number): View {
  const { w, h } = PIECES[name]
  return { x: Math.round(x - w / 2) - 1, y: Math.round(y) - h - 1, w: w + 2, h: h + 2 }
}
/** Something standing at (x, y), with what moves on it. */
export function drawPiece(g: G, name: PieceName, x: number, y: number, m: Moment): void {
  const b = pieceBox(name, x, y)
  r(g, b.x + 2, y - 2, b.w - 3, 3, 'rgba(40,25,25,0.22)')
  g.drawImage(piece(name).img, b.x, b.y)
  PIECES[name].live?.(g, b.x + 1, b.y + 1, m)
}
/** The light it gives at night, or null. Add `inside: true` for things in the building. */
export function pieceLamp(name: PieceName, x: number, y: number, m: Moment): Lamp | null {
  const l = PIECES[name].lamp
  return l ? { x, y: y - l.up, r: l.r + (l.flicker && !m.still ? 1.5 * Math.sin(m.t * 7 + x) : 0), a: l.a } : null
}

/** What stands around the building; the snowman only with enough `snow`. `tile`: nobody can walk there; those without one are where nobody can go anyway. */
export function outsideThings(season: Season, tier: number, snow = 1): { piece: PieceName; x: number; y: number; tile?: [number, number] }[] {
  const f = floorOf(tier)
  // One tile away from the walls, where makeGround plants no trees
  const at = (piece: PieceName, side: -1 | 1, row: number) => { const x = side < 0 ? f.x - 2 : f.x + f.w + 1; return { piece, x: x * T + 8, y: row * T + 14, tile: [x, row] as [number, number] } }
  const byDoor = (piece: PieceName) => [-25, 25].map((dx) => ({ piece, x: DOOR.x + dx, y: DOOR.y + 16 }))
  const low = f.y + f.h - 2
  if (season === 'christmas') return [...byDoor('pottedfir'), ...(snow >= ENOUGH ? [at('snowman', 1, low)] : []), at('sledge', -1, low)]
  if (season === 'halloween') return [...byDoor('lantern'), at('baretree', 1, low), at('pumpkins', -1, low), { piece: 'pumpkin', x: DOOR.x + 84, y: DOOR.y + 17 }, { piece: 'pumpkins', x: DOOR.x + 104, y: DOOR.y + 17 }]
  return [...byDoor('branches'), at('eggbush', 1, low), at('nest', -1, low)]
}

/* ---------- Presents and sweets ---------- */

/** Paper, light, dark, ribbon. */
const PAPERS = [['#c0453c', '#e5736a', '#8a2c2a', '#ffd166'], ['#3f7f52', '#6fae78', '#2c5e3e', '#fff6dc'], ['#3f6ea8', '#6f9cd6', '#2a4a78', '#ffffff'], ['#e8b23c', '#ffd98a', '#b0801f', '#c0453c'], ['#7d4f94', '#a072b6', '#5b3670', '#ffb3c9'], ['#e8e2d4', '#ffffff', '#b9b19c', '#c0453c']]
/** Width and height without the bow: a cube, a flat one, a tall one, a tiny one, a big one. */
const BOXES = [[9, 8], [13, 6], [7, 12], [6, 5], [14, 11]]
/** Kinds of presents: any number is a seed for one of these. */
export const PRESENTS = PAPERS.length * BOXES.length
const boxOf = (seed: number) => BOXES[Math.abs(seed) % BOXES.length]

/** A present with its foot at (x, y): on the floor, on a desk, or in somebody's arms. */
export function drawPresent(g: G, x: number, y: number, seed: number): void {
  const [w, h] = boxOf(seed)
  const k = Math.abs(seed) % PRESENTS
  const img = kept(`present${k}`, () => outline(paint(w, h + 3, (px) => {
    const [c, l, d, b] = PAPERS[k % PAPERS.length]
    const mid = w >> 1
    px(0, 3, w, h, c); px(0, 3, w, 2, l); px(w - 1, 5, 1, h - 2, d); px(0, h + 2, w, 1, d)
    if (k % 2 && w > 7) for (let i = 1; i < w - 1; i += 3) for (let j = 6; j < h + 2; j += 3) px(i + ((j / 3) % 2), j, 1, 1, l)
    px(mid - (w > 8 ? 1 : 0), 3, w > 8 ? 2 : 1, h, b); if (h > 6) px(0, 3 + (h >> 1), w, 1, b)
    px(mid - 3, 0, 2, 2, b); px(mid + 1, 0, 2, 2, b); px(mid - 1, 1, 2, 2, b)
  })))
  g.drawImage(img, Math.round(x) - (img.width >> 1), Math.round(y) - img.height + 1)
}
export function presentBox(x: number, y: number, seed: number): View {
  const [w, h] = boxOf(seed)
  return { x: Math.round(x) - (w >> 1) - 1, y: Math.round(y) - h - 4, w: w + 2, h: h + 5 }
}
/** Where presents lie around the foot of the tree, from where it stands; from the back to the front, so draw them in this order after the tree. */
export const PRESENT_SLOTS: [number, number][] = [[-10, 1], [10, 1], [-3, 3], [5, 3], [-11, 8], [11, 8], [-2, 8], [4, 8]]

/** One wrapped sweet, for a hand or a throw; its middle is at (x, y). */
export function drawSweet(g: G, x: number, y: number, seed: number): void {
  const c = ['#e5534b', '#ffd166', '#5fc08a', '#ff9f5a', '#ff7ab8'][Math.abs(seed) % 5]
  r(g, x - 4, y - 2, 9, 4, C.line); r(g, x - 2, y - 3, 5, 6, C.line); r(g, x - 3, y - 1, 1, 2, c); r(g, x + 3, y - 1, 1, 2, c); r(g, x - 1, y - 2, 3, 4, c); r(g, x - 1, y - 2, 1, 1, '#ffffff')
}

/* ---------- Hats ---------- */

export type HatName = 'santa' | 'antlers' | 'witch' | 'bunny' | /** For a birthday, in any season. */ 'party'
/** The same person always gets the same one; `seed` can be anything that belongs to them. */
export const hatFor = (season: Season, seed: number): HatName => (season === 'halloween' ? 'witch' : season === 'easter' ? 'bunny' : Math.abs(seed) % 3 ? 'santa' : 'antlers')

const bare = new WeakMap<LookSpec, LookSpec>()
/** Somebody without their own hat, so two don't sit on top of each other. The same object each time, which drawPerson needs. */
export function bareHead(look: LookSpec): LookSpec {
  if (look.hat === 'none') return look
  let b = bare.get(look)
  if (!b) bare.set(look, (b = { ...look, hat: 'none' }))
  return b
}

/** Room above the head, and beside it. The head is 12 wide. */
const HAT_UP = 9
const HAT_IN = 6
function hatArt(name: HatName, dir: Dir): HTMLCanvasElement {
  const side = dir === 'left' || dir === 'right'
  const img = outline(paint(24, HAT_UP + 6, (p) => {
    // (0, 0) is the top-left corner of the head, looking right when it looks sideways
    const px: Px = (x, y, w, h, c) => p(x + HAT_IN, y + HAT_UP, w, h, c)
    if (name === 'santa') {
      const [c, l, d] = ['#c93a34', '#ee6a5e', '#93262a']
      px(0, -1, 12, 3, c); px(1, -3, 10, 2, c); px(2, -5, 8, 2, c)
      if (side) { px(0, -6, 6, 2, c); px(-2, -5, 4, 2, c); px(-3, -3, 3, 4, d); px(-4, 0, 4, 4, '#ffffff'); px(-1, 3, 1, 1, '#d5dce3'); px(3, -5, 5, 1, l) }
      else { px(6, -6, 6, 2, c); px(10, -5, 4, 2, c); px(12, -3, 3, 4, d); px(12, 0, 4, 4, '#ffffff'); px(15, 3, 1, 1, '#d5dce3'); px(3, -4, 4, 1, l) }
      px(-1, 1, 14, 3, '#ffffff'); px(-1, 3, 14, 1, '#d5dce3')
    } else if (name === 'antlers') {
      const horn = (x: number, s: 1 | -1) => { const q = (a: number, b: number, w: number, h: number, c: string) => px(s > 0 ? x + a : x - a - w + 1, b, w, h, c); q(0, -4, 2, 5, '#9c6e4a'); q(1, -7, 2, 4, '#b98a60'); q(3, -4, 3, 1, '#9c6e4a'); q(5, -6, 1, 2, '#b98a60') }
      if (side) { horn(4, -1); horn(7, 1) } else { horn(3, -1); horn(8, 1) }
      px(0, 0, 12, 2, '#c0453c'); px(0, 0, 12, 1, '#e5736a')
      if (side) px(3, 0, 3, 3, '#8f6044'); else { px(-3, 0, 4, 3, '#8f6044'); px(11, 0, 4, 3, '#8f6044'); if (dir === 'down') { px(-2, 1, 2, 1, '#e8b0a0'); px(12, 1, 2, 1, '#e8b0a0') } }
    } else if (name === 'party') {
      for (let i = 0; i < 5; i++) px(2 + i, 1 - (i + 1) * 2, 8 - i * 2 > 0 ? 8 - i * 2 : 1, 2, i % 2 ? '#ffd166' : '#d85a8a')
      px(1, 1, 10, 1, '#a83f6a'); px(5, -9, 2, 2, '#fff6dc')
    } else if (name === 'witch') {
      const [c, l, d] = ['#4a3560', '#745a94', '#2f2140']
      px(1, -2, 10, 4, c); px(2, -4, 8, 2, c); px(side ? 2 : 4, -6, 6, 2, c); px(side ? 0 : 7, -7, 5, 2, d); px(3, -4, 2, 2, l)
      px(1, -1, 10, 2, PUMPKIN[0]); if (dir !== 'up') { px(side ? 7 : 5, -2, 3, 4, '#ffd166'); px(side ? 8 : 6, -1, 1, 2, d) }
      px(-4, 1, 20, 2, c); px(-4, 1, 20, 1, l); px(-3, 3, 18, 1, d)
    } else {
      const ear = (x: number, folded: boolean) => {
        const inner = dir === 'up' ? '#e8e2d4' : '#f7a9c6'
        if (folded) { px(x, -5, 4, 6, '#ffffff'); px(x + 1, -7, 5, 3, '#ffffff'); px(x + 4, -5, 3, 3, '#ffffff'); px(x + 1, -4, 2, 4, inner); px(x + 4, -3, 3, 1, '#d5cdbb') }
        else { px(x, -7, 4, 8, '#ffffff'); px(x + 1, -8, 2, 1, '#ffffff'); px(x + 1, -6, 2, 6, inner); px(x + 3, -5, 1, 5, '#e0d8ca') }
      }
      if (side) { ear(2, false); ear(6, false) } else { ear(1, false); ear(7, true) }
      px(0, 0, 12, 2, '#f7a9c6'); px(0, 0, 12, 1, '#ffd9e6')
    }
  }))
  if (dir !== 'left') return img
  return paint(img.width, img.height, (_, g) => { g.translate(img.width, 0); g.scale(-1, 1); g.drawImage(img, 0, 0) })
}

/** On the head of somebody drawn at the same (x, y) with the same legs. On a portrait: drawHat(g, 12, 35, 'down', 'stand', …). */
export function drawHat(g: G, x: number, y: number, dir: Dir, legs: Legs, name: HatName): void {
  // Where people.ts puts the head: 27 above the feet, one higher in mid-step, lower when sitting or kneeling
  const top = Math.round(y) - 27 + (legs === 'sit' ? 5 : legs === 'kneel' ? 6 : legs === 1 || legs === 3 ? -1 : 0)
  const img = kept(`${name}${dir}`, () => hatArt(name, dir))
  g.drawImage(img, Math.round(x) - 13 + (dir === 'left' ? 1 : 0), top - HAT_UP - 1)
}

/* ---------- Trick or treat ---------- */

export type Treater = 'ghost' | 'witch' | 'pumpkin' | 'skeleton'
export const TREATERS: Treater[] = ['ghost', 'witch', 'pumpkin', 'skeleton']

function child(kind: Treater, dir: Dir, legs: 'stand' | 0 | 1 | 2 | 3, asking: boolean): HTMLCanvasElement {
  const side = dir === 'left' || dir === 'right'
  const back = dir === 'up'
  const step = legs === 'stand' ? 0 : [1, 0, -1, 0][legs]
  const up = legs === 1 || legs === 3 ? 1 : 0
  const img = outline(paint(22, 30, (px) => {
    // Feet on row 29, a head of 10×9 from row 9 down
    const top = 9 - up
    const leg = (x: number, lift: number, c: string, d: string) => { px(x, 23, 3, 5 - lift, c); px(x, 27 - lift, side ? 4 : 3, 2, d) }
    const [lc, ld] = { ghost: ['#5b79ae', '#5a3423'], witch: ['#e0782c', '#30203a'], pumpkin: ['#4f8f4a', '#2c5e3e'], skeleton: ['#262833', '#191b23'] }[kind]
    if (side) { leg(9 - step * 2, step > 0 ? 1 : 0, lc, ld); leg(9 + step * 2, step < 0 ? 1 : 0, lc, ld) } else { leg(7, step > 0 ? 1 : 0, lc, ld); leg(12, step < 0 ? 1 : 0, lc, ld) }
    if (kind === 'witch') for (const x of side ? [9] : [7, 12]) px(x, 25, 3, 1, '#4a3560')
    if (kind === 'skeleton') for (const x of side ? [10] : [8, 13]) px(x, 24, 1, 3, '#f0ece0')
    const skin = ['#f3b98a', '#ffd2a6', '#d68f63']
    const eyes = (y: number, c = '#2a1a1a') => { if (back) return; if (side) px(13, y, 1, 2, c); else { px(8, y, 1, 2, c); px(13, y, 1, 2, c) } }
    if (kind === 'ghost') {
      const [c, l, d] = ['#e9eef8', '#ffffff', '#b8c4dc']
      px(7, top - 2, 8, 2, c); px(6, top, 10, 5, c); px(5, top + 4, 12, 7, c); px(4, top + 10, 14, 5, c)
      px(8, top - 2, 4, 1, l); px(6, top, 2, 6, l); px(16, top + 7, 1, 8, d); px(17, top + 11, 1, 4, d)
      for (let i = 0; i < 14; i += 4) px(4 + i, top + 15, 2, 1, i % 8 ? d : c)
      if (!back) for (const x of side ? [12] : [8, 12]) { px(x, top + 3, 2, 3, '#2b2140') }
      if (!back && !side) px(10, top + 7, 2, 1, '#8a94b0')
    } else {
      const [c, l, d] = { witch: ['#6a4688', '#9068b0', '#452a5c'], pumpkin: PUMPKIN, skeleton: ['#30323e', '#4a4d5c', '#1d1f28'] }[kind]
      const body = top + 9
      if (kind === 'pumpkin') {
        px(side ? 6 : 5, body, side ? 10 : 12, 7, c); px(side ? 7 : 6, body - 1, side ? 8 : 10, 9, c); px(side ? 7 : 6, body, 1, 6, l); px(side ? 15 : 16, body + 1, 1, 5, d); for (const x of [9, 13]) px(x, body - 1, 1, 9, d)
        if (!back && !side) { px(8, body + 1, 2, 2, '#3a1c14'); px(12, body + 1, 2, 2, '#3a1c14'); px(8, body + 5, 6, 1, '#3a1c14'); px(10, body + 4, 1, 1, '#3a1c14') }
      } else {
        const [x, w] = side ? [8, 6] : [7, 8]
        px(x, body, w, 6, c); px(x, body, w, 1, l); px(x + w - 1, body + 1, 1, 5, d)
        if (kind === 'witch') { px(x - 1, body + 4, w + 2, 3, c); px(x - 1, body + 6, w + 2, 1, d); px(x, body + 2, w, 1, PUMPKIN[0]) }
        else if (!back) { px(side ? 11 : 10, body, side ? 1 : 2, 6, '#f0ece0'); for (const y of [1, 3]) px(x + 1, body + y, w - 2, 1, '#f0ece0') } else { px(10, body, 2, 6, '#f0ece0') }
      }
      // Head
      if (kind === 'skeleton') {
        const b = '#f0ece0'
        px(6, top, 10, 7, b); px(7, top - 1, 8, 1, '#ffffff'); px(side ? 8 : 7, top + 7, side ? 7 : 8, 2, b); px(15, top + 1, 1, 6, '#c4bda8')
        if (!back) { for (const x of side ? [12] : [7, 12]) px(x, top + 3, 3, 3, '#1d1f28'); if (!side) px(10, top + 6, 2, 1, '#1d1f28'); for (const x of side ? [11, 13] : [8, 10, 12]) px(x, top + 8, 1, 1, '#6b6355') }
      } else {
        const hair = kind === 'witch' ? ['#d86a2c', '#f09a4e', '#a84a1c'] : ['#6d3b22', '#96582f', '#4b2517']
        px(6, top, 10, 9, back ? hair[0] : skin[0]); px(6, top, 10, 3, hair[0]); px(6, top, 10, 1, hair[1])
        if (side) px(6, top, 4, 8, hair[0]); else if (!back) { px(6, top + 3, 1, 3, hair[0]); px(15, top + 3, 1, 3, hair[0]); px(8, top + 6, 1, 1, skin[2]); px(13, top + 6, 1, 1, skin[2]); px(10, top + 7, 2, 1, '#a24a3c') }
        eyes(top + 4)
        if (kind === 'witch') {
          if (!side) { px(5, top + 2, 1, 7, hair[0]); px(16, top + 2, 1, 7, hair[2]); if (back) for (const x of [8, 11, 14]) px(x, top + 3, 1, 5, hair[2]) } else px(4, top + 3, 3, 7, hair[2])
          px(3, top + 1, 16, 2, '#3a2a50'); px(3, top + 1, 16, 1, '#6a4f88'); px(6, top - 2, 10, 3, '#3a2a50'); px(8, top - 5, 6, 3, '#3a2a50'); px(10, top - 8, 3, 3, '#3a2a50'); px(12, top - 9, 3, 2, '#3a2a50'); px(6, top - 1, 10, 1, PUMPKIN[0])
        } else { px(6, top - 1, 10, 2, '#4f8f4a'); px(7, top - 2, 7, 1, '#86c06a'); px(5, top + 1, 3, 2, '#4f8f4a'); px(14, top + 1, 3, 2, '#336b38'); px(10, top - 5, 2, 3, '#7a5236'); px(11, top - 6, 2, 1, '#7a5236') }
      }
    }
    // Arms, and a bucket for the sweets
    const [ac, hc] = { ghost: ['#e9eef8', '#e9eef8'], witch: ['#6a4688', skin[0]], pumpkin: ['#4f8f4a', skin[0]], skeleton: ['#30323e', '#f0ece0'] }[kind]
    const bucket = (x: number, y: number) => { px(x, y, 6, 5, PUMPKIN[0]); px(x, y, 6, 1, '#5a2a14'); px(x, y + 1, 1, 3, PUMPKIN[1]); px(x + 5, y + 1, 1, 4, PUMPKIN[2]); if (!back) { px(x + 1, y + 2, 1, 1, '#3a1c14'); px(x + 4, y + 2, 1, 1, '#3a1c14'); px(x + 2, y + 3, 2, 1, '#3a1c14') } }
    const b = top + 10
    if (side) { if (asking) { px(12, b, 3, 2, ac); px(15, b, 1, 2, hc); bucket(15, b + 1) } else { px(10 + step, b, 2, 4, ac); px(10 + step, b + 4, 2, 1, hc); bucket(9 + step, b + 5) } }
    else if (asking && !back) { px(5, b, 3, 2, ac); px(14, b, 3, 2, ac); bucket(8, b); px(7, b + 1, 1, 2, hc); px(14, b + 1, 1, 2, hc) }
    else { px(4, b, 2, 4, ac); px(4, b + 4, 2, 1, hc); px(16, b, 2, 4, ac); px(16, b + 4, 2, 1, hc); bucket(15, b + 5) }
  }))
  if (dir !== 'left') return img
  return paint(img.width, img.height, (_, g) => { g.translate(img.width, 0); g.scale(-1, 1); g.drawImage(img, 0, 0) })
}

/** A child in a costume with their feet at (x, y), about two thirds as tall as a grown-up. `legs` as for people; `asking` holds the bucket out. */
export function drawTreater(g: G, x: number, y: number, dir: Dir, kind: Treater, legs: 'stand' | 0 | 1 | 2 | 3, asking = false): void {
  const img = kept(`${kind}${dir}${legs}${asking}`, () => child(kind, dir, legs, asking))
  r(g, Math.round(x) - 6, Math.round(y) - 2, 12, 3, 'rgba(50,20,10,0.28)')
  g.drawImage(img, Math.round(x) - 12, Math.round(y) - img.height + 2)
}

/* ---------- In the air ---------- */

/** Three depths of snow: how many in a square of 192, pixels a second down and sideways, size, and how much one sees of them. */
const FLAKES = [[26, 13, 3, 1, 0.75], [15, 22, 6, 2, 0.9], [5, 34, 9, 3, 1]]
const SQUARE = 192

/** Ghosts float around a place beside or behind the building. */
function ghosts(tier: number, m: Moment): { x: number; y: number; left: boolean; k: number }[] {
  const f = floorOf(tier)
  const t = m.still ? 0 : m.t
  const [l, w, b] = [f.x * T, f.w * T, f.y * T]
  return [[l - 44, b + 30, 14], [l + w + 46, b + 70, 16], [l + w * 0.3, b - WALL_H - 34, 60], [l - 70, b + f.h * T - 40, 22]].map(([x, y, far], i) => ({
    x: x + far * Math.sin(t * 0.17 + i * 1.9), y: y + 5 * Math.sin(t * 0.9 + i * 2.1) + 3 * Math.sin(t * 0.31 + i), left: Math.cos(t * 0.17 + i * 1.9) < 0, k: i
  }))
}
const GHOST = ['....wwwwww....', '..wwwwwwwwww..', '.wwwwwwwwwwwl.', '.wwwwwwwwwwwl.', 'wwwwwbbwwbbwwl', 'wwwwwbbwwbbwwl', 'wwwwwbbwwbbwwl', 'wwwwwwwwwwwwwl', 'wwwwwwwbbwwwwl', 'wwwwwwwbbwwwwl', 'wwwwwwwwwwwwwl', 'wwwwwwwwwwwwwl', 'wwwwwwwwwwwwll', 'wwwwwwwwwwwwl.', '.wwwwwwwwwwwl.', '.wwwwwwwwwwl..', '..wwwwwwwwl...', '...wwwl.wl....', '....wl........']
const ghostArt = (left: boolean): HTMLCanvasElement => kept(`spook${left}`, () => {
  const img = outline(paint(14, 19, (px) => rows(px, 0, 0, GHOST, { w: '#eaf0ff', l: '#b4c0e4', b: '#2b2140' })), '#8f9ac8')
  // Drawn looking right
  return left ? paint(img.width, img.height, (_, g) => { g.translate(img.width, 0); g.scale(-1, 1); g.drawImage(img, 0, 0) }) : img
})
const BAT = [['b.........b', 'bb..b.b..bb', 'bbb.bbb.bbb', '.bbbbbbbbb.', '..b.bbb.b..', '.....b.....'], ['....b.b....', '....bbb....', '.bbbbbbbbb.', 'bbbbbbbbbbb', 'bb.b.b.b.bb', 'b.........b']]

const RABBIT = [
  ['.......ww...', '......ww.ww.', '......wpww..', '......wwpw..', '.....wwwwww.', '..wwwwwwwbw.', '.wwwwwwwwwwp', 'wwwwwwwwwww.', 'wwwwwwwwwd..', '.wwwwwwwww..', '.dww..dww...'],
  ['............', '.....www....', '.....wppww..', '......wwwww.', '..wwwwwwwbw.', 'wwwwwwwwwwwp', 'wwwwwwwwwww.', '.wwwwwwwwd..', 'www.....ww..', 'dw.......ww.', '............']
]
/** Where the rabbit is: a few hops, a rest, and on; along the left of the building, behind it, and back. */
function rabbit(tier: number, m: Moment): { x: number; y: number; up: number; left: boolean; hop: boolean } {
  const f = floorOf(tier)
  const [x0, y0, y1, x1] = [f.x * T - 20, (f.y + f.h - 5) * T, f.y * T - WALL_H - 11, (f.x + f.w) * T + 14]
  const long = y0 - y1 + x1 - x0
  // Four hops of 12 pixels in 1.6 seconds, then 2.6 seconds of nibbling
  const t = m.still ? 60 : m.t
  const n = Math.floor(t / 4.2)
  const q = Math.min(4, (t - n * 4.2) / 0.4)
  const phase = q % 1
  const way = (n * 4 + Math.floor(q) + phase) * 12
  const back = Math.floor(way / long) % 2 === 1
  const d = back ? long - (way % long) : way % long
  const rising = d < y0 - y1
  return { x: rising ? x0 : x0 + d - (y0 - y1), y: rising ? y0 - d : y1, up: q < 4 ? Math.round(5 * Math.sin(phase * Math.PI)) : 0, left: back, hop: q < 4 && phase > 0.15 && phase < 0.85 }
}

/**
 * What falls, flies, floats and hops outside; never over the building, where people work. Draw it over everything in the
 * world but before the night. `view` is the part of the world one sees. Keeping still: no weather, and the rest stands.
 */
export function drawAir(g: G, season: Season, view: View, tier: number, m: Moment): void {
  const f = floorOf(tier)
  g.save()
  g.beginPath()
  g.rect(view.x, view.y, view.w, view.h)
  g.rect(f.x * T - 7, f.y * T - WALL_H - 7, f.w * T + 14, f.h * T + WALL_H + 7)
  g.clip('evenodd')
  const { t } = m
  if (season === 'christmas' && !m.still) {
    // One square, painted once a frame and laid out like tiles: seen from far away it takes thousands of flakes
    const c = kept('flakes', () => paint(SQUARE + 8, SQUARE + 8, () => {}))
    const q = c.getContext('2d')!
    q.clearRect(0, 0, c.width, c.height)
    FLAKES.forEach(([most, down, across, size, a], k) => {
      const n = Math.round(most * (m.falling ?? 1))
      q.globalAlpha = a
      for (let i = 0; i < n; i++) {
        const sway = Math.sin(t * (0.5 + chance(i, k) * 0.6) + i) * (3 + k * 2)
        const fx = (((chance(i, k + 5) * SQUARE + t * across + sway - view.x) % SQUARE) + SQUARE) % SQUARE
        const fy = (((chance(i, k + 9) * SQUARE + t * down * (0.85 + chance(i, k + 2) * 0.3) - view.y) % SQUARE) + SQUARE) % SQUARE
        // A little shade below, or white would be lost on white
        if (size > 1) r(q, fx, fy + 1, size, size, '#9fb6d2')
        r(q, fx, fy, size, size, k ? '#ffffff' : '#f8fcff')
        if (size === 3) for (const [a2, b2] of [[0, 0], [2, 0], [0, 2], [2, 2]]) r(q, fx + a2, fy + b2, 1, 1, '#d6e3f0')
      }
    })
    for (let y = -4; y < view.h; y += SQUARE) for (let x = -4; x < view.w; x += SQUARE) g.drawImage(c, view.x + x, view.y + y)
  } else if (season === 'halloween') {
    if (!m.still) for (let i = 0; i < 16; i++) {
      // Leaves let go one by one; the same ones in every square of 384
      const q = (t * (9 + (i % 5) * 2) + i * 71) % 384
      const x0 = i * 97 + Math.sin(t * 1.3 + i) * 9 + t * 4
      for (let y = Math.floor(view.y / 384) * 384 + q; y < view.y + view.h; y += 384) for (let x = Math.floor(view.x / 384) * 384 + (x0 % 384); x < view.x + view.w; x += 384) { const flat = Math.sin(t * 3 + i) > 0; r(g, x, y, flat ? 3 : 2, flat ? 2 : 3, ['#d9772e', '#b8553a', '#e0a63c'][i % 3]) }
    }
    for (const s of ghosts(tier, m)) {
      g.globalAlpha = 0.74 + 0.08 * m.dark
      g.drawImage(ghostArt(s.left), Math.round(s.x) - 8, Math.round(s.y) - 10)
      g.globalAlpha = 0.18
      r(g, s.x - 5, s.y + 15, 10, 2, '#1c1830')
      g.globalAlpha = 1
    }
    // Bats cross behind the building, more of them in the dark
    const [mid, span] = [(f.x + f.w / 2) * T, f.w * T + 260]
    for (let i = 0; i < (m.dark > 0 ? 6 : 3); i++) {
      const q = m.still ? (i * 0.31 + 0.12) % 1 : (t * (0.028 + i * 0.004) + i * 0.31) % 1
      const x = mid - span / 2 + (i % 2 ? 1 - q : q) * span
      const y = f.y * T - WALL_H - 62 - i * 13 + Math.sin(q * 29 + i) * 9
      const flap = m.still ? i % 2 : Math.floor(t * 7 + i * 0.6) % 2
      rows((a, b, w, h, c) => r(g, a, b, w, h, c), Math.round(x), Math.round(y), BAT[flap], { b: '#2b2140' })
      r(g, Math.round(x) + 4, Math.round(y) + 2, 1, 1, '#ff9a5c'); r(g, Math.round(x) + 6, Math.round(y) + 2, 1, 1, '#ff9a5c')
    }
  } else if (season === 'easter') {
    const b = rabbit(tier, m)
    r(g, b.x - 5, b.y - 1, 10, 2, 'rgba(40,60,20,0.3)')
    g.drawImage(kept(`rabbit${b.hop}${b.left}`, () => {
      const img = outline(paint(12, 11, (px) => rows(px, 0, 0, RABBIT[b.hop ? 1 : 0], { w: '#f4eee2', d: '#cfc4b0', p: '#f0a0b0', b: '#2a1a1a' })))
      return b.left ? paint(img.width, img.height, (_, q) => { q.translate(img.width, 0); q.scale(-1, 1); q.drawImage(img, 0, 0) }) : img
    }), Math.round(b.x) - 7, Math.round(b.y) - 12 - b.up)
    // Butterflies in the garden
    for (let i = 0; i < 4; i++) {
      const s = m.still ? 0 : t
      const x = (i % 2 ? (f.x + f.w) * T + 46 : f.x * T - 50) + Math.sin(s * 0.4 + i * 2) * 26
      const y = f.y * T + 20 + i * 38 + Math.sin(s * 0.9 + i) * 12 + Math.sin(s * 3 + i) * 2
      const open = m.still || Math.floor(s * 6 + i) % 2 === 0
      const c = PASTEL[[3, 2, 0, 1][i]]
      if (open) { r(g, x - 3, y - 2, 3, 3, c[0]); r(g, x + 1, y - 2, 3, 3, c[0]); r(g, x - 2, y + 1, 2, 2, c[1]); r(g, x + 1, y + 1, 2, 2, c[1]) } else { r(g, x - 1, y - 3, 1, 4, c[0]); r(g, x + 1, y - 3, 1, 4, c[2]) }
      r(g, x, y - 2, 1, 5, '#3a2a30')
    }
  }
  g.restore()
}

/** All lights outside and in the garland at night. What stands inside has its own: pieceLamp. */
export function seasonLamps(season: Season, tier: number, m: Moment): Lamp[] {
  const out: Lamp[] = []
  for (const p of outsideThings(season, tier)) { const l = pieceLamp(p.piece, p.x, p.y, m); if (l) out.push(l) }
  const f = floorOf(tier)
  if (season !== 'easter') for (let x = 40; x < f.w * T; x += 72) out.push({ x: f.x * T + x, y: f.y * T - WALL_H + 8, r: 40, a: season === 'christmas' ? 0.5 : 0.35, inside: true })
  if (season === 'halloween') for (const s of ghosts(tier, m)) out.push({ x: s.x, y: s.y, r: 24, a: 0.65 })
  return out
}

/* ---------- Through a window ---------- */

/** Sky above, sky below, hill, foot of the hill: by day, at dusk, at night. */
const VIEWS: Record<Season, [string, string, string, string][]> = {
  christmas: [['#a9c4da', '#dbe7f0', '#f4f8fc', '#cddbea'], ['#8d86b0', '#e8b9b0', '#dfe2f0', '#b4bdd8'], ['#1b2350', '#34407c', '#a4b4dc', '#7f90c0']],
  halloween: [['#c9a06a', '#f0cf94', '#8c7a3c', '#6a5a30'], ['#7a3f5c', '#e8813c', '#4a3440', '#33242e'], ['#1f1838', '#4a2f5c', '#241c30', '#17121f']],
  easter: [['#7cc4ea', '#d4f0f7', '#8fd06a', '#6cb255'], ['#c98ca8', '#f9c99a', '#84b060', '#68944e'], ['#1b2350', '#34407c', '#2f4f5e', '#243e4a']]
}

/** What a window shows in a season: the same arguments as sky() in overlay.ts, to be drawn instead of it. */
export function drawSeasonSky(g: G, x: number, y: number, w: number, h: number, season: Season, m: Moment, seed: number): void {
  const [a, b, hill, foot] = VIEWS[season][m.dark >= 1 ? 2 : m.dark > 0 ? 1 : 0]
  const t = m.still ? 0 : m.t
  const night = m.dark >= 1
  g.save()
  g.beginPath()
  g.rect(x, y, w, h)
  g.clip()
  r(g, x, y, w, h, a); r(g, x, y + h * 0.45, w, Math.ceil(h * 0.55), b)
  if (night) for (let i = 0; i < 7; i++) if (m.still || (t * 0.6 + i * 1.7) % 6 > 0.5) r(g, x + ((i * 13 + seed * 7) % w), y + ((i * 5 + seed) % Math.floor(h * 0.5)), 1, 1, '#fff6dc')
  if (season === 'halloween') {
    // A big moon, and a bat in front of it now and then
    const c = night ? '#ffc06a' : '#f8e2b0'
    r(g, x + w - 12, y + 3, 5, 11, c); r(g, x + w - 14, y + 4, 9, 9, c); r(g, x + w - 15, y + 6, 11, 5, c); r(g, x + w - 12, y + 6, 2, 2, night ? '#e09a48' : '#eccf94'); r(g, x + w - 8, y + 9, 2, 1, night ? '#e09a48' : '#eccf94')
  } else if (season === 'easter' && !night) { r(g, x + w - 11, y + 3, 6, 6, '#fff2a8'); r(g, x + w - 12, y + 4, 8, 4, '#fff2a8') }
  if (!night && season !== 'halloween') { const cx = x + ((t * 1.4 + seed * 11) % (w + 24)) - 12; r(g, cx - 6, y + 6, 13, 3, season === 'easter' ? '#ffffff' : '#c8d8e6'); r(g, cx - 3, y + 4, 7, 2, season === 'easter' ? '#ffffff' : '#d8e4ee') }
  for (let i = 0; i < w; i++) { const k = Math.round(4 + 2.5 * Math.sin((i + seed * 9) / 7)); r(g, x + i, y + h - k - 2, 1, k + 2, hill); r(g, x + i, y + h - 2, 1, 2, foot) }
  const on = (i: number) => y + h - Math.round(4 + 2.5 * Math.sin((i + seed * 9) / 7)) - 2
  if (season === 'christmas') {
    for (const i of [6, 25]) { const k = on(i); for (let j = 0; j < 4; j++) { r(g, x + i - j, k - 8 + j * 2, j * 2 + 1, 2, night ? '#2c5060' : '#4a8060'); r(g, x + i - j, k - 8 + j * 2, j + 1, 1, night ? '#c4d0ec' : '#ffffff') } r(g, x + i, k, 1, 1, C.woodD) }
    if (night) { r(g, x + 25, on(25) - 9, 1, 1, '#ffd166'); r(g, x + 24, on(25) - 4, 1, 1, '#e5534b'); r(g, x + 26, on(25) - 2, 1, 1, '#ffd166') }
    for (let i = 0; i < 14; i++) r(g, x + ((i * 11 + seed + Math.sin(t + i) * 2 + w) % w), y + ((i * 7 + t * (5 + (i % 3) * 2)) % h), i % 5 ? 1 : 2, i % 5 ? 1 : 2, '#ffffff')
  } else if (season === 'halloween') {
    const k = on(8)
    const c = night ? '#120d1a' : '#4a3028'
    r(g, x + 8, k - 11, 2, 12, c); for (let i = 0; i < 5; i++) { r(g, x + 7 - i, k - 7 - i, 1, 2, c); r(g, x + 10 + i, k - 9 - i, 1, 2, c) } r(g, x + 3, k - 9, 3, 1, c); r(g, x + 13, k - 11, 3, 1, c)
    r(g, x + 24, on(24) - 3, 5, 4, night ? '#c05f20' : PUMPKIN[0]); r(g, x + 26, on(24) - 4, 1, 1, '#4f6a2a'); if (m.dark > 0) { r(g, x + 25, on(24) - 2, 1, 1, '#ffe08a'); r(g, x + 27, on(24) - 2, 1, 1, '#ffe08a') }
    const q = (t * 5 + seed * 9) % (w + 40)
    const flap = Math.floor(t * 6) % 2
    r(g, x + q - 6, y + 6 + Math.sin(t * 2) * 2, 5, 1, '#241c30'); r(g, x + q - 7, y + (flap ? 5 : 7) + Math.sin(t * 2) * 2, 2, 1, '#241c30'); r(g, x + q - 2, y + (flap ? 5 : 7) + Math.sin(t * 2) * 2, 2, 1, '#241c30')
  } else {
    for (let i = 3; i < w - 2; i += 5) if (i !== 28) { const c = PASTEL[(i + seed) % 5][night ? 2 : 0]; r(g, x + i, on(i) + 1 + (i % 3), 2, 2, c) }
    const [c, l] = PASTEL[seed % 5]
    r(g, x + 27, on(28) - 3, 3, 7, c); r(g, x + 26, on(28) - 1, 5, 4, c); r(g, x + 26, on(28), 5, 1, l); r(g, x + 25, on(28) + 3, 7, 1, foot)
  }
  g.restore()
}

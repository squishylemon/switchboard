/**
 * What makes the outside live: grass that grows and is mown, trees that get bushy and are trimmed, the people and vehicles
 * who see to it, snow ploughs, passers-by, birds, a squirrel and rain. Only drawing: who comes when belongs to the sim.
 *
 * Once, when the ground is painted, straight after makeGround and before dressGround:
 *   const trees = findTrees(ground)
 *   const lawn = makeLawn(ground, season, tier)       // keep lawn.grass over a new wallpaper: makeLawn(…, old.grass)
 * Now and then: lawn.grow(0.02); lawn.paint()         // everything, about once a minute
 * Behind a mower: lawn.mow(x, y, w, h, dir)           // cuts and paints only that part
 *
 * Every frame, with `m = { t, still, dark, snow?, falling? }` as for the seasons:
 *   lawn.draw(g, view, m)                                            // after the ground
 *   for (const a of trees) drawGrowth(g, a, grown, season, m)        // after the lawn, before the list; 0 just trimmed, 1 bushy
 *   drawPuddles(g, wet, m)                                           // after the ground; 0 to 1
 *   list.push({ z: y, draw: () => drawVehicle(g, x, y, dir, 'plough', { moving, working }, m) })
 *   list.push({ z: y, draw: () => drawWalker(g, x, y, dir, { kind: 'dog', look, seed }, stride, m) })
 *   list.push({ z: y, draw: () => drawWorker(g, x, y, dir, 'mower', stride, m) })
 *   drawRain(g, view, tier, m)                                       // after the list, before drawNight; m.falling is how hard
 *   lamps.push(...vehicleLamps(x, y, dir, 'plough', { moving, working }, m))
 *   drawBeacon(g, x, y, dir, 'plough', { working }, m)               // after drawNight, so it really glows
 *
 * (x, y) is where feet or wheels stand: the middle, and the lowest point. `stride` is how far somebody has walked, in pixels.
 */
import { floorOf, type LookSpec } from '../../../shared/office'
import type { Season } from '../../../shared/season'
import { C, outline, paint, type Dir, type Px } from '../room/art'
import { drawText, textWidth } from '../room/font'
import { oval } from './furniture'
import { drawPerson, type Arms, type Legs } from './people'
import { coatOf, meadowOn, type Moment } from './seasons'
import { DOOR, OUT, PAD, T, WALL_H, WH, WW, type Lamp } from './world'

type G = CanvasRenderingContext2D
interface View { x: number; y: number; w: number; h: number }
type Shade = [string, string, string]

const r = (g: G, x: number, y: number, w: number, h: number, c: string): void => {
  g.fillStyle = c
  g.fillRect(Math.round(x), Math.round(y), w, h)
}
/** The same number from 0 to 1 for the same place each time. */
const chance = (a: number, b = 0): number => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v) }
const s3 = (s: string): Shade => s.split(' ') as Shade
const rows = (px: Px, x: number, y: number, art: string[], key: Record<string, string>): void => {
  art.forEach((line, j) => { for (let i = 0; i < line.length; i++) if (key[line[i]]) px(x + i, y + j, 1, 1, key[line[i]]) })
}
/** A line of dots, for ladders, leads and spokes. */
const line = (px: Px, x0: number, y0: number, x1: number, y1: number, c: string, thick = 1): void => {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)
  for (let i = 0; i <= n; i++) px(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, thick, 1, c)
}
const CACHE = new Map<string, HTMLCanvasElement>()
const kept = (key: string, make: () => HTMLCanvasElement): HTMLCanvasElement => {
  let c = CACHE.get(key)
  if (!c) { if (CACHE.size > 600) CACHE.clear(); CACHE.set(key, (c = make())) }
  return c
}
const mirrored = (c: HTMLCanvasElement): HTMLCanvasElement => paint(c.width, c.height, (_, g) => { g.save(); g.translate(c.width, 0); g.scale(-1, 1); g.drawImage(c, 0, 0); g.restore() })
const sideways = (d: Dir): boolean => d === 'left' || d === 'right'
/** A sprite with its bottom middle on (x, y). */
const stand = (g: G, c: HTMLCanvasElement, x: number, y: number): void => g.drawImage(c, Math.round(x) - (c.width >> 1), Math.round(y) - c.height + 1)
const shadow = (g: G, x: number, y: number, w: number): void => { r(g, x - w / 2, y - 2, w, 3, 'rgba(30,30,20,0.26)') }

/** Cars have a darker outline than furniture. */
const LINE = '#2a1a1a'
const TYRE = '#26262e'
const DARK = '#30303a'
const STEEL = s3('#aab2bd #e2e8ee #737c88')
const AMBER = '#ffb52e'
const WHITE = s3('#eceae2 #ffffff #b9b6aa')

/** Made-up firms. The short name is what fits on a vehicle. */
export const FIRMS = {
  mowing: { name: 'Tuft & Daughter', short: 'TUFT' },
  trees: { name: 'Twig & Nephew', short: 'TWIG' },
  roads: { name: 'Town Works', short: 'TOWN' },
  bins: { name: 'Binjamin', short: 'BIN' },
  /** The contractor who moves the furniture: see contractor.ts. */
  movers: { name: 'Heave & Niece', short: 'HEAVE' }
} as const

/* ---------- Grass ---------- */

/** Patches of 8×8 pixels, PAD included: how high it is (0 to 255), and which way it was last mown (0 not lately, 1 light, 2 dark). */
export interface Grass { high: Uint8Array<ArrayBuffer>; cut: Uint8Array<ArrayBuffer> }
const CELL = 8
const COLS = Math.ceil((WW + PAD.x * 2) / CELL)
const ROWS = Math.ceil((WH + PAD.y * 2) / CELL)
export const newGrass = (high = 0.3): Grass => {
  const g = { high: new Uint8Array(COLS * ROWS), cut: new Uint8Array(COLS * ROWS) }
  // A little uneven, in patches of its own
  for (let i = 0; i < g.high.length; i++) g.high[i] = Math.min(255, 255 * high * (0.75 + 0.5 * chance((i % COLS) >> 2, Math.floor(i / COLS) >> 2)))
  return g
}

export interface Lawn {
  grass: Grass
  /** Paint what changed: everything, or one part of the world. */
  paint(area?: View): void
  /** Cut a part and paint it. Up and right leave a light stripe, down and left a dark one, so lanes to and fro show. */
  mow(x: number, y: number, w: number, h: number, dir: Dir): void
  /** Everything a little higher; 1 is from bare to knee-high. Paint afterwards. */
  grow(by: number): void
  /** How high it is on average, 0 to 1: time to call somebody? Around the building only, where one sees it. */
  height(): number
  draw(g: G, view: View, m: Moment): void
}

/** Blades of one patch at one height, 12×14 with its foot in the lowest 8 rows. Five kinds of patch, so they don't repeat in rows. */
const KINDS = 5
const LEVELS = 5
function tuft(kind: number, level: number, season: Season | null): HTMLCanvasElement {
  return kept(`tuft${kind} ${level} ${season}`, () => paint(12, 14, (px) => {
    const [, , d, l] = coatOf(season).grass
    const n = [0, 1, 2, 3, 4][level - 1] + (kind % 2)
    for (let i = 0; i < n; i++) {
      const x = 2 + Math.floor(chance(kind, i) * 7)
      const y = 7 + Math.floor(chance(i, kind + 9) * 7)
      const h = Math.max(1, level - Math.floor(chance(kind + 3, i) * 2))
      // A blade bent either way, a straight one in the middle, lit from the left
      px(x, y - h, 1, h + 1, d)
      if (level > 1) { px(x + 1, y - h - (level > 3 ? 1 : 0), 1, h + 1, i % 2 ? d : l); px(x - 1, y - (h >> 1), 1, (h >> 1) + 1, l) }
      if (level > 3) px(x + 2, y - h + 2, 1, h - 1, d)
    }
  }))
}
const BLOOMS = ['#fff6dc', '#f7d94a', '#f7a9c6', '#b79cff']

export function makeLawn(ground: HTMLCanvasElement, season: Season | null, tier: number, grass: Grass = newGrass()): Lawn {
  const w = ground.width
  const where = meadowOn(ground, tier)
  // Lily pads are green too
  const d = ground.getContext('2d')!.getImageData(0, 0, w, ground.height).data
  for (let i = 0; i < where.length; i++) if (where[i] === 1 && ((d[i * 4] === 0x4f && d[i * 4 + 1] === 0x8f) || (d[i * 4] === 0x86 && d[i * 4 + 1] === 0xc0) || (d[i * 4] === 0x6b && d[i * 4 + 1] === 0x9a))) where[i] = 0
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= ground.height ? 0 : where[y * w + x])
  /** 2 when all of a patch is meadow, 1 when some of it is. */
  const open = new Uint8Array(COLS * ROWS)
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) { let n = 0; for (let b = 0; b < CELL; b++) for (let a = 0; a < CELL; a++) if (at(i * CELL + a, j * CELL + b) === 1) n++; open[j * COLS + i] = n === 64 ? 2 : n ? 1 : 0 }
  const layer = document.createElement('canvas')
  layer.width = w
  layer.height = ground.height
  const g = layer.getContext('2d')!
  const coat = coatOf(season)
  const f = floorOf(tier)
  const cells = (x: number, y: number, ww: number, h: number) => [Math.max(0, Math.floor((x + PAD.x) / CELL)), Math.max(0, Math.floor((y + PAD.y) / CELL)), Math.min(COLS, Math.ceil((x + PAD.x + ww) / CELL)), Math.min(ROWS, Math.ceil((y + PAD.y + h) / CELL))]
  const lawn: Lawn = {
    grass,
    paint(area) {
      const [x0, y0, x1, y1] = area ? cells(area.x, area.y, area.w, area.h) : [0, 0, COLS, ROWS]
      if (x1 <= x0 || y1 <= y0) return
      g.save()
      g.beginPath()
      g.rect(x0 * CELL, y0 * CELL, (x1 - x0) * CELL, (y1 - y0) * CELL)
      g.clip()
      g.clearRect(x0 * CELL, y0 * CELL, (x1 - x0) * CELL, (y1 - y0) * CELL)
      // Stripes first
      for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) {
        const k = j * COLS + i
        if (!open[k] || !grass.cut[k]) continue
        g.fillStyle = grass.cut[k] === 1 ? 'rgba(236,255,170,0.24)' : 'rgba(30,84,24,0.17)'
        if (open[k] === 2) g.fillRect(i * CELL, j * CELL, CELL, CELL)
        else for (let b = 0; b < CELL; b++) for (let a = 0; a < CELL; a++) if (at(i * CELL + a, j * CELL + b) === 1) g.fillRect(i * CELL + a, j * CELL + b, 1, 1)
      }
      // Then blades from the back to the front, with those around the area whose blades reach into it
      for (let j = Math.max(0, y0 - 1); j < Math.min(ROWS, y1 + 1); j++) for (let i = Math.max(0, x0 - 1); i < Math.min(COLS, x1 + 1); i++) {
        const k = j * COLS + i
        const level = Math.min(LEVELS, Math.floor((grass.high[k] / 255) * LEVELS + chance(i, j) * 0.9))
        if (!open[k] || level < 1) continue
        const [x, y] = [i * CELL, j * CELL]
        // Not over paving, and not where a patch is mostly something else
        if (at(x + 4, y + 4) !== 1 || at(x + 1, y + 7) !== 1 || at(x + 8, y + 7) !== 1 || !at(x + 4, y - 4)) continue
        // High grass is softer, or it would shout louder than the people in front of it
        g.globalAlpha = [1, 1, 0.9, 0.75, 0.62][level - 1]
        g.drawImage(tuft(Math.floor(chance(j, i + 7) * KINDS), level, season), x - 2, y - 6)
        g.globalAlpha = 1
        const p = chance(i + 31, j)
        if (level > 2 && p > 0.93) {
          // What comes with high grass: flowers, or heads of seed when it's cold
          const [a, b] = [x + 1 + ((i * 3) % 5), y - level + 2]
          g.fillStyle = coat.grass[2]; g.fillRect(a + 1, b + 1, 1, level + 2)
          if (coat.bare) { g.fillStyle = '#c9a85c'; g.fillRect(a + 1, b - 1, 1, 3) }
          else { g.fillStyle = BLOOMS[Math.floor(p * 997) % 4]; g.fillRect(a, b, 3, 1); g.fillRect(a + 1, b - 1, 1, 3); g.fillStyle = '#d98a2c'; g.fillRect(a + 1, b, 1, 1) }
        }
      }
      g.restore()
    },
    mow(x, y, ww, h, dir) {
      const [x0, y0, x1, y1] = cells(x, y, ww, h)
      for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { grass.high[j * COLS + i] = 8; grass.cut[j * COLS + i] = dir === 'up' || dir === 'right' ? 1 : 2 }
      // Blades from below reached up here
      lawn.paint({ x, y: y - CELL, w: ww, h: h + CELL })
    },
    grow(by) {
      for (let i = 0; i < grass.high.length; i++) {
        grass.high[i] = Math.min(255, grass.high[i] + Math.max(1, by * 255 * (0.7 + 0.6 * chance((i % COLS) >> 2, Math.floor(i / COLS) >> 2))))
        // Stripes are gone once it's a hand high
        if (grass.high[i] > 90) grass.cut[i] = 0
      }
    },
    height() {
      const [x0, y0, x1, y1] = cells(f.x * T - 160, f.y * T - 140, f.w * T + 320, OUT.path - f.y * T + 140)
      let [n, sum] = [0, 0]
      for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) if (open[j * COLS + i] === 2) { n++; sum += grass.high[j * COLS + i] }
      return n ? sum / n / 255 : 0
    },
    draw(to, view, m) {
      // Under half a foot of snow there's nothing left to see
      if (season === 'christmas' && (m.snow ?? 1) >= 0.6) return
      const x = Math.max(0, Math.floor(view.x + PAD.x))
      const y = Math.max(0, Math.floor(view.y + PAD.y))
      const [vw, vh] = [Math.min(w, Math.ceil(view.x + view.w + PAD.x)) - x, Math.min(ground.height, Math.ceil(view.y + view.h + PAD.y)) - y]
      if (vw > 0 && vh > 0) to.drawImage(layer, x, y, vw, vh, x - PAD.x, y - PAD.y, vw, vh)
    }
  }
  lawn.paint()
  return lawn
}

/* ---------- Trees ---------- */

/** A tree of the garden: the foot of its trunk, and round, with fruit, or a fir. */
export interface Tree { x: number; y: number; kind: 0 | 1 | 2 }

/** Where makeGround has planted trees, read from its picture: a trunk is six pixels of three browns with an outline below. */
export function findTrees(ground: HTMLCanvasElement): Tree[] {
  const [w, h] = [ground.width, ground.height]
  const d = new Uint32Array(ground.getContext('2d')!.getImageData(0, 0, w, h).data.buffer)
  const bits = (hex: string) => { const c = parseInt(hex.slice(1), 16); return (0xff000000 | ((c & 255) << 16) | (c & 0xff00) | (c >> 16)) >>> 0 }
  const [a, b, c, edge, fir, fruit] = [C.woodL, C.wood, C.woodD, C.line, '#3f7f52', '#7fae4e'].map(bits)
  const out: Tree[] = []
  for (let y = 14; y < h - 1; y++) for (let x = 0; x < w - 6; x++) {
    const i = y * w + x
    if (d[i] !== a || d[i + 1] !== a || d[i + 2] !== b || d[i + 3] !== b || d[i + 4] !== c || d[i + 5] !== c || d[i + w] !== edge || d[i + w + 5] !== edge) continue
    let kind: Tree['kind'] = 0
    for (let k = 14; k < 28; k++) { const q = d[i - k * w + 1]; if (q === fir) kind = 2; else if (q === fruit) kind = 1 }
    out.push({ x: x + 3 - PAD.x, y: y + 1 - PAD.y, kind })
  }
  return out
}

/** A crown that has outgrown the one in the ground, which it covers: `size` 1 with some shoots, 2 bushy. The trunk stays the ground's. */
function crown(kind: Tree['kind'], size: 1 | 2, season: Season | null, snow: boolean): HTMLCanvasElement {
  return kept(`crown${kind}${size}${season}${snow}`, () => {
    const coat = coatOf(season, snow ? 1 : 0)
    const [c, l, d, f] = kind === 2 ? coat.fir : kind === 1 ? coat.fruit : coat.round
    const art = paint(50, 46, (px, g) => {
      const grow = size * 2
      if (kind === 2) {
        for (let i = 0; i < 4; i++) {
          const b = 6 + i * 2.6 + grow
          for (let j = 0; j < 9; j++) { const q = Math.round(b * (0.5 + j / 16)); px(25 - q, 6 + i * 8 + j - grow, q * 2, 1, j > 6 ? d : c); if (j > 1 && j < 5) px(25 - q + 1, 6 + i * 8 + j - grow, q >> 1, 1, l) }
          // Long needles at the hem
          for (let k = -Math.round(b); k < b; k += 4) px(25 + k, 15 + i * 8 - grow, 2, 1 + ((k + i) & 1), d)
        }
        px(24, 2 - size, 2, 5, c)
      } else {
        const [cx, cy, a, b] = [25, 21, 16 + size, 15 + size]
        oval(px, cx, cy + 2, a, b, d); oval(px, cx - 1, cy, a, b, c)
        // Bumps all around, dark below and light above
        for (let i = 0; i < 11; i++) { const q = (i / 11) * Math.PI * 2 + 0.3; const [x, y] = [cx + Math.cos(q) * a, cy + Math.sin(q) * b]; oval(px, Math.round(x), Math.round(y), 3 + size, 2 + size, Math.sin(q) > 0.25 ? d : c); if (Math.sin(q) < 0.2) oval(px, Math.round(x) - 1, Math.round(y) - 1, 2 + (size >> 1), 1 + (size >> 1), l) }
        oval(px, cx, cy + 1, a - 3, b - 3, c); oval(px, cx - 5, cy - 6, 8, 6, l); oval(px, cx - 4, cy - 4, 8, 6, c)
        for (let i = 0; i < 16; i++) px(cx - 14 + ((i * 11) % 27), cy - 11 + ((i * 7) % 24), 3, 1, i % 2 ? l : d)
        if (f) for (let i = 0; i < 8; i++) px(cx - 12 + ((i * 9) % 23), cy - 8 + ((i * 11) % 19), 2, 2, f)
        // Shoots that stick out
        if (size === 2) for (const [x, y, n] of [[13, 7, 4], [33, 4, 5], [42, 13, 3]]) { px(x, y - n, 1, n, d); px(x + 1, y - n, 2, 1, l); px(x - 1, y - n + 2, 1, 1, l) }
      }
      if (!snow) return
      const q = g.getImageData(0, 0, 50, 46).data
      for (let x = 0; x < 50; x++) for (let y = 0; y < 30; y++) if (q[(y * 50 + x) * 4 + 3]) { const n = 2 + Math.floor(chance(x >> 1, kind) * 3); px(x, y, 1, n, '#ffffff'); px(x, y + n, 1, 1, '#b9cbe0'); break }
    })
    return outline(art)
  })
}

/** What has grown on one tree, over the one in the ground. `grown`: below 0.12 it was just trimmed, to 0.4 it's as painted, then it gets bushier. */
export function drawGrowth(g: G, tree: Tree, grown: number, season: Season | null, m: Moment): void {
  const { x, y, kind } = tree
  const snow = season === 'christmas' && (m.snow ?? 1) >= 0.35
  if (grown >= 0.4) {
    const c = crown(kind, grown < 0.75 ? 1 : 2, season, snow)
    // It moves a little in the wind, each in its own time
    const sway = !m.still && grown >= 0.75 && Math.sin(m.t * 0.8 + x) > 0.86 ? 1 : 0
    g.drawImage(c, x - 26 + sway, y - 50)
  } else if (grown < 0.12 && !snow) {
    // Fresh cuts: pale edges where the saw went, and sawn-off twigs
    const pale = kind === 2 ? '#9ccf9a' : '#c3e59a'
    if (kind === 2) for (const [a, b, n] of [[-9, -20, 6], [3, -20, 6], [-7, -28, 4], [3, -28, 4], [-5, -36, 3]]) r(g, x + a, y + b, n, 1, pale)
    else for (const [a, b, n] of [[-9, -40, 7], [-13, -34, 3], [4, -39, 6], [10, -33, 3], [-14, -24, 2], [12, -23, 2]]) r(g, x + a, y + b, n, 1, pale)
    for (const [a, b] of [[-5, -11], [3, -8]]) { r(g, x + a, y + b, 3, 3, C.line); r(g, x + a + 1, y + b + 1, 1, 1, C.woodH) }
  }
}

/* ---------- Heaps and what flies about ---------- */

export type Stuff = 'grass' | 'branches' | 'leaves' | 'snow'
const STUFF: Record<Stuff, string[]> = {
  grass: ['#6ea548', '#98cc70', '#4c7f34'], branches: ['#4f8f4a', '#86c06a', '#336b38'], leaves: ['#7fae4e', '#d9a03c', '#5a8438'], snow: ['#e6eef7', '#ffffff', '#b9cbe0']
}
/** A heap on the ground, up to 30 wide and 14 high; `size` 0 to 1. */
export function drawHeap(g: G, x: number, y: number, stuff: Stuff, size = 1): void {
  if (size <= 0) return
  const n = Math.max(1, Math.min(4, Math.ceil(size * 4)))
  shadow(g, x + 1, y, 8 + n * 6)
  stand(g, kept(`heap${stuff}${n}`, () => outline(paint(6 + n * 6, 3 + n * 3, (px) => {
    const [w, h] = [6 + n * 6, 3 + n * 3]
    const [c, l, d] = STUFF[stuff]
    for (let i = 0; i < w; i++) { const k = Math.max(1, Math.round(h * Math.sin(((i + 0.5) / w) * Math.PI) ** 0.7 - (i > 2 && i < w - 3 ? chance(i >> 2, n) * 1.6 : 0))); px(i, h - k, 1, k, c); px(i, h - k, 1, 1, i < w * 0.65 ? l : c); px(i, h - Math.max(1, k >> 2), 1, Math.max(1, k >> 2), d) }
    for (let i = 0; i < w; i++) { const a = 3 + ((i * 7) % (w - 7)); const k = h * Math.sin(((a + 0.5) / w) * Math.PI) ** 0.7 - 3; if (k > 1) px(a, h - 1 - ((i * 5) % Math.floor(k)), 2, 1, i % 2 ? l : d) }
    if (stuff === 'branches') for (let i = 0; i < n + 1; i++) { const a = 2 + ((i * 11) % (w - 6)); line(px, a, h - 2, a + (i % 2 ? 6 : -1) + 1, Math.max(0, h - 7 - i), C.woodM); px(a, h - 2, 2, 2, C.woodH) }
  }), stuff === 'snow' ? '#8499b5' : C.line)), x, y)
}

/** What a machine throws out: from (x, y) towards `dir`, over about 26 pixels. Keeping still: nothing. */
export function drawSpray(g: G, x: number, y: number, dir: Dir, stuff: Stuff, m: Moment): void {
  if (m.still) return
  const [dx, dy] = { left: [-1, 0], right: [1, 0], up: [0, -0.6], down: [0, 0.6] }[dir]
  for (let i = 0; i < 12; i++) {
    // Up, over and down again, in under half a second
    const q = (m.t * (2.1 + (i % 3) * 0.3) + i * 0.17) % 1
    const wide = (chance(i, 4) - 0.5) * 12
    const far = q * (16 + chance(i) * 12)
    const a = x + dx * far + (dx ? 0 : wide)
    const b = y + dy * far + (dx ? wide * 0.3 : 0) - Math.sin(q * Math.PI) * (7 + (i % 4) * 2)
    r(g, a, b, stuff === 'snow' && i % 3 === 0 ? 2 : 1 + (i % 2), stuff === 'snow' && i % 3 === 0 ? 2 : 1, STUFF[stuff][i % 3])
  }
}
/** Leaves coming down from a tree that's being trimmed; (x, y) is the foot of the tree. */
export function drawFalling(g: G, x: number, y: number, season: Season | null, m: Moment): void {
  if (m.still) return
  const c = coatOf(season).round
  for (let i = 0; i < 12; i++) {
    const q = (m.t * (0.45 + (i % 4) * 0.07) + i * 0.23) % 1
    const flat = Math.sin(m.t * 5 + i) > 0
    r(g, x - 15 + ((i * 13) % 31) + Math.sin(m.t * 2.4 + i) * 3, y - 30 + q * 30, flat ? 3 : 1, flat ? 1 : 2, i % 5 === 4 ? C.woodL : c[i % 3])
  }
}

/** A cone to stand around work. */
export function drawCone(g: G, x: number, y: number): void {
  shadow(g, x, y, 10)
  stand(g, kept('cone', () => outline(paint(9, 11, (px) => { px(0, 9, 9, 2, '#d9622c'); px(2, 6, 5, 3, '#f0813c'); px(3, 3, 3, 3, '#ffffff'); px(3, 1, 3, 2, '#f0813c'); px(4, 0, 1, 1, '#f0813c'); px(2, 6, 1, 3, '#ffb07a') }))), x, y)
}

/* ---------- Vehicles ---------- */

export type VehicleKind = 'mowvan' | 'treevan' | 'plough' | 'rubbish' | 'movevan'
/** `working`: blade down and amber light on; for the tree van and the rubbish lorry, just the light; for the movers' van, its back open and the ramp down. `load`: 0 to 1, branches on the bed, or how full the movers' van is. */
export interface Going { moving?: boolean; working?: boolean; load?: number }

interface Make { len: number; paint: Shade; firm: keyof typeof FIRMS; wheels: number[]; label: [number, number, string]; beacon: number | null }
/** Lengths are from the side; all are 26 wide. The beacon is how far from the middle it sits towards the nose. */
const MAKES: Record<VehicleKind, Make> = {
  mowvan: { len: 52, paint: s3('#5da257 #8fce7f #3e7440'), firm: 'mowing', wheels: [6, 37], label: [6, 19, '#2f6236'], beacon: null },
  treevan: { len: 56, paint: s3('#3f8f8a #6dbdb4 #2b6765'), firm: 'trees', wheels: [7, 41], label: [8, 26, '#fff6dc'], beacon: 22 },
  plough: { len: 54, paint: s3('#e58a2c #ffb765 #ad5f18'), firm: 'roads', wheels: [6, 17, 39], label: [6, 23, '#5a2f10'], beacon: 20 },
  rubbish: { len: 62, paint: s3('#4b78b0 #7fa8dc #315480'), firm: 'bins', wheels: [9, 20, 47], label: [20, 18, '#ffffff'], beacon: 24 },
  movevan: { len: 62, paint: s3('#b8434c #e58a80 #842c38'), firm: 'movers', wheels: [8, 45], label: [4, 11, '#842c38'], beacon: null }
}
const GLASS = ['#a8d8e8', '#d8f0f8']

/** A flat-nosed cab, 15 long, with its front at `x1`. */
function cab(px: Px, x1: number, top: number, [c, l, d]: Shade): void {
  const x = x1 - 15
  px(x, top, 13, 38 - top, c); px(x + 13, top + 3, 1, 35 - top, c); px(x + 14, top + 12, 1, 26 - top, c); px(x, top, 13, 1, l); px(x, top + 1, 1, 36 - top, d)
  px(x + 3, top + 3, 9, 8, GLASS[0]); px(x + 3, top + 3, 9, 1, GLASS[1]); px(x + 5, top + 4, 2, 5, GLASS[1]); px(x + 9, top + 3, 1, 8, d)
  px(x + 3, top + 14, 3, 1, d); px(x + 1, 34, 14, 1, d); px(x + 13, 29, 2, 3, '#fff2a8'); px(x + 11, 35, 5, 3, DARK)
}
function sideArt(px: Px, kind: VehicleKind, load: number): void {
  const { len, paint: p, wheels } = MAKES[kind]
  const [c, l, d] = p
  px(2, 35, len - 4, 4, DARK)
  if (kind === 'mowvan') {
    // A panel van with a sloping nose and a lawn along its foot
    px(0, 12, 38, 25, c); px(1, 11, 36, 1, l); px(0, 12, 1, 24, l)
    for (let i = 0; i < 12; i++) px(38, 12 + i, 2 + Math.round(i * 0.55), 1, c)
    px(38, 24, 13, 13, c); px(44, 23, 7, 1, l); px(51, 27, 1, 9, d)
    px(36, 15, 6, 8, GLASS[0]); for (let i = 0; i < 8; i++) px(42, 15 + i, 1 + Math.round(i * 0.45), 1, GLASS[0]); px(36, 15, 6, 1, GLASS[1]); px(42, 15, 1, 8, d); px(34, 13, 1, 23, d); px(36, 26, 3, 1, d)
    px(3, 15, 29, 14, '#f4eedb'); px(3, 15, 29, 1, '#ffffff'); for (let i = 0; i < 29; i++) px(3 + i, 29 - 1 - Math.floor(chance(i, 2) * 3), 1, 1 + Math.floor(chance(i, 2) * 3), i % 3 ? c : l)
    px(0, 33, 51, 1, d); px(49, 27, 3, 3, '#fff2a8'); px(0, 26, 2, 4, '#e5534b'); px(48, 35, 5, 3, DARK)
  } else if (kind === 'treevan') {
    // An open bed with boards, a ladder over it, and what was cut off
    if (load > 0) { const n = 3 + Math.round(load * 9); for (let i = 0; i < 37; i++) { const h = Math.round(n * (0.7 + 0.3 * Math.sin(i / 3)) + chance(i) * 2); px(1 + i, 23 - h, 1, h, i % 3 ? '#4f8f4a' : '#336b38'); px(1 + i, 23 - h, 1, 1, '#86c06a') } for (const [x, h] of [[5, 5], [17, 7], [29, 4]]) line(px, x, 22, x + 5, 20 - h * load, C.woodL) }
    px(0, 22, 39, 14, c); px(0, 22, 39, 1, l); px(0, 35, 39, 1, d); for (const x of [0, 38]) px(x, 20, 1, 16, d)
    cab(px, 56, 11, p)
    for (const x of [2, 36]) px(x, 8, 1, 14, STEEL[2])
    px(0, 7, 53, 1, STEEL[1]); px(0, 10, 53, 1, STEEL[2]); for (let x = 2; x < 52; x += 4) px(x, 8, 1, 2, STEEL[0])
    px(0, 26, 2, 4, '#e5534b')
  } else if (kind === 'plough') {
    // Grit in a hopper, stripes at the back
    px(3, 12, 32, 2, '#d8d2c4'); for (let i = 0; i < 30; i++) px(4 + i, 12 - Math.round(2.5 * Math.sin((i / 29) * Math.PI)), 1, 3, i % 4 ? '#e8e2d4' : '#c9c2b0')
    for (let i = 0; i < 9; i++) px(1 + (i >> 2), 14 + i, 36 - (i >> 1), 1, STEEL[0])
    px(1, 14, 36, 1, STEEL[1]); for (const x of [10, 20, 30]) px(x, 15, 1, 8, STEEL[2])
    px(0, 21, 38, 14, c); px(0, 21, 38, 1, l); px(0, 34, 38, 1, d); for (let i = 0; i < 38; i++) if ((i >> 2) % 2) px(i, 32, 1, 2, '#ffffff')
    cab(px, 54, 10, p); px(37, 24, 2, 10, d); px(0, 26, 2, 4, '#e5534b')
  } else if (kind === 'movevan') {
    // A tall box, with an armchair on the move painted on it
    px(0, 6, 46, 29, '#f4eedb'); px(0, 6, 46, 1, '#ffffff'); px(0, 6, 1, 28, '#ffffff'); px(45, 7, 1, 28, '#c9bfa4'); px(0, 5, 46, 1, '#d8cfb8')
    px(0, 28, 46, 7, c); px(0, 28, 46, 1, l); px(0, 34, 46, 1, d)
    px(34, 16, 8, 7, c); px(34, 16, 8, 1, l); px(33, 19, 2, 6, d); px(41, 19, 2, 6, d); px(35, 22, 6, 2, l); px(34, 25, 1, 1, DARK); px(41, 25, 1, 1, DARK)
    px(22, 22, 8, 1, l); px(26, 24, 4, 1, l)
    cab(px, 62, 13, p); px(46, 32, 1, 3, DARK); px(0, 29, 2, 4, '#ffd9a0')
  } else {
    // A rounded body that swallows bins at the back
    px(9, 9, 37, 27, c); px(6, 12, 3, 24, c); px(10, 8, 34, 1, l); for (const x of [16, 38, 44]) px(x, 10, 1, 25, d)
    px(1, 15, 7, 17, STEEL[0]); px(2, 14, 6, 1, STEEL[1]); px(0, 22, 4, 9, DARK); px(1, 31, 8, 3, STEEL[2]); px(0, 33, 3, 2, '#e5534b')
    px(18, 15, 19, 13, d); px(18, 15, 19, 1, c); px(9, 34, 37, 1, d)
    cab(px, 62, 12, WHITE); px(48, 28, 13, 3, c)
  }
  for (const x of wheels) { px(x + 1, 33, 8, 10, TYRE); px(x, 34, 10, 8, TYRE); px(x + 3, 36, 4, 4, '#b7bcc8'); px(x + 4, 37, 2, 2, '#6b6f7c') }
}

/** From behind (nose away, up) or from the front, a little from above: 28 wide, 54 deep. */
function endArt(px: Px, kind: VehicleKind, front: boolean, load: number): void {
  const { paint: p } = MAKES[kind]
  const body = kind === 'rubbish' && front ? WHITE : p
  const [c, l, d] = p
  for (const x of [0, 26]) { px(x, 13, 2, 9, TYRE); px(x, 33, 2, 8, TYRE) }
  for (const x of [1, 22]) px(x, 48, 5, 6, TYRE)
  const top = (y: number, h: number) => {
    // What one sees of the load from above
    if (kind === 'treevan') { px(1, y, 26, h, d); px(3, y + 1, 22, h - 2, '#4a3a30'); if (load > 0) for (let i = 0; i < 10 + load * 30; i++) { const [a, b] = [3 + ((i * 7) % 19), y + 1 + ((i * 5) % (h - 4))]; px(a, b, 4, 3, ['#4f8f4a', '#336b38', '#86c06a'][i % 3]) } }
    else if (kind === 'plough') { px(1, y, 26, h, STEEL[0]); px(1, y, 26, 1, STEEL[1]); px(4, y + 2, 20, h - 4, '#c9c2b0'); px(6, y + 3, 14, h - 7, '#e8e2d4') }
    else if (kind === 'movevan') { px(1, y, 26, h, '#f4eedb'); px(1, y, 26, 1, '#ffffff'); px(1, y, 1, h, '#ffffff'); px(26, y, 1, h, '#c9bfa4'); px(3, y + 2, 22, h - 4, '#e6dcc2'); px(4, y + 3, 20, h - 6, '#f4eedb') }
    else { px(1, y, 26, h, c); px(1, y, 26, 1, l); px(1, y, 1, h, l); px(26, y, 1, h, d); for (let k = 4; k < h - 1; k += 5) px(3, y + k, 22, 1, d) }
  }
  if (front) {
    top(3, 23)
    px(2, 24, 24, 9, body[0]); px(2, 24, 24, 1, body[1]); px(2, 24, 1, 9, body[1]); px(25, 24, 1, 9, body[2])
    px(3, 33, 22, 8, GLASS[0]); px(3, 33, 22, 1, GLASS[1]); px(5, 35, 4, 4, GLASS[1]); px(2, 33, 1, 8, body[2]); px(25, 33, 1, 8, body[2])
    px(1, 41, 26, 9, body[0]); px(1, 41, 26, 1, body[1]); px(26, 42, 1, 8, body[2]); px(1, 49, 26, 3, DARK)
    for (const x of [2, 22]) { px(x, 43, 4, 4, '#fff2a8'); px(x, 43, 2, 1, '#ffffff') } px(8, 43, 12, 4, body[2]); px(9, 44, 10, 1, body[0])
    for (const x of [-1, 27]) px(x, 32, 2, 5, DARK)
  } else {
    px(2, 3, 24, 9, body === WHITE ? WHITE[0] : kind === 'rubbish' ? WHITE[0] : c); px(2, 3, 24, 1, kind === 'rubbish' ? WHITE[1] : l); px(3, 2, 22, 1, GLASS[0])
    top(11, 20)
    if (kind === 'treevan') { px(1, 31, 26, 19, c); px(1, 31, 26, 1, l); px(2, 40, 24, 1, d) }
    else if (kind === 'plough') { px(1, 31, 26, 19, c); for (let i = 0; i < 26; i++) px(1 + i, 36, 1, 5, ((i + 40) >> 2) % 2 ? '#ffffff' : '#d8453c'); px(9, 43, 10, 6, STEEL[2]); px(9, 43, 10, 1, STEEL[1]) }
    else if (kind === 'rubbish') { px(1, 30, 26, 20, c); px(3, 32, 22, 14, DARK); px(3, 32, 22, 2, STEEL[2]); px(3, 41, 22, 5, STEEL[0]); px(3, 41, 22, 1, STEEL[1]); for (const x of [7, 19]) px(x, 35, 2, 8, STEEL[2]) }
    else if (kind === 'movevan') {
      px(1, 22, 26, 28, '#f4eedb'); px(1, 22, 26, 1, '#ffffff'); px(1, 45, 26, 5, c); px(1, 45, 26, 1, l)
      if (load) {
        // Open: boxes and a lamp inside, more of them the fuller it is
        px(3, 24, 22, 21, '#3a2c30'); px(3, 24, 22, 2, '#241a20'); px(3, 43, 22, 2, '#6b5648'); px(12, 24, 4, 1, '#fff2a8')
        const n = Math.round((load - 1 / 3) * 9)
        for (const [i, [a, b, w, h]] of ([[4, 36, 8, 7], [15, 35, 9, 8], [5, 30, 7, 6], [11, 38, 5, 5], [16, 29, 7, 6], [10, 27, 5, 4]] as const).entries()) if (i < n) { px(a, b, w, h, i % 2 ? '#d8ad74' : '#c49a62'); px(a, b, w, 1, '#eab878'); px(a + (w >> 1), b, 1, h, '#8f6a34'); px(a, b + h - 1, w, 1, '#8f6a34') }
      } else { px(13, 23, 1, 22, '#c9bfa4'); px(14, 23, 1, 22, '#ffffff'); for (const x of [6, 20]) px(x, 24, 1, 20, '#d8cfb8'); px(11, 35, 2, 4, DARK); px(15, 35, 2, 4, DARK); px(4, 27, 6, 5, l); px(17, 27, 6, 5, l) }
    }
    else { px(1, 31, 26, 19, c); px(4, 33, 9, 7, GLASS[0]); px(15, 33, 9, 7, GLASS[0]); px(4, 33, 9, 1, GLASS[1]); px(15, 33, 9, 1, GLASS[1]); px(13, 31, 2, 19, d); px(11, 42, 2, 2, DARK) }
    px(1, 49, 26, 3, DARK); for (const x of [2, 23]) px(x, 44, 3, 4, '#e5534b')
  }
  if (kind === 'treevan') { for (const x of [9, 17]) px(x, front ? 1 : 3, 1, front ? 31 : 27, STEEL[1]); for (let y = 5; y < 30; y += 4) px(10, y, 7, 1, STEEL[0]) }
}

function bodyOf(kind: VehicleKind, dir: Dir, load: number, open = false): HTMLCanvasElement {
  const q = kind === 'movevan' ? (open ? 1 + Math.round(Math.max(0, Math.min(1, load)) * 2) : 0) : kind === 'treevan' ? Math.round(Math.max(0, Math.min(1, load)) * 3) : 0
  return kept(`${kind}${dir}${q}`, () => {
    if (!sideways(dir)) return outline(paint(30, 55, (px, g) => { g.translate(1, 0); endArt(px, kind, dir === 'down', q / 3) }), LINE)
    const { len, firm, label: [lx, ly, ink] } = MAKES[kind]
    let c = outline(paint(len + 1, 43, (px) => sideArt(px, kind, q / 3)), LINE)
    if (dir === 'left') c = mirrored(c)
    // Written afterwards: it reads the same whichever way they drive
    const s = FIRMS[firm].short
    drawText(c.getContext('2d')!, s, dir === 'left' ? c.width - lx - 1 - textWidth(s) : lx + 1, ly, ink)
    return c
  })
}
/** The blade by itself, as it can be up or down: from the side, and across the whole lane. */
const blade = (dir: Dir): HTMLCanvasElement => kept(`blade${dir}`, () => {
  if (!sideways(dir)) return outline(paint(36, dir === 'down' ? 11 : 6, (px) => { const h = dir === 'down' ? 11 : 6; px(0, 0, 36, h, '#f2b632'); px(0, 0, 36, 1, '#ffe08a'); px(0, h - 2, 36, 2, STEEL[2]); if (dir === 'down') { for (let i = 0; i < 36; i++) if (((i + 2) >> 2) % 3 === 0) px(i, 3, 1, 4, DARK); px(0, 7, 36, 1, '#b57f16') } }), LINE)
  const c = outline(paint(10, 17, (px) => { for (let i = 0; i < 17; i++) { const x = i < 2 ? 2 : i > 13 ? 2 : 1; px(x, i, 6, 1, i > 5 && i < 10 ? DARK : '#f2b632'); px(x + 5, i, 1, 1, '#b57f16'); px(x, i, 1, 1, '#ffe08a') } px(4, 15, 6, 2, STEEL[1]) }), LINE)
  return dir === 'left' ? mirrored(c) : c
})

/** A vehicle with its wheels on (x, y), like drawCar: x is its middle, y the lowest point. */
export function drawVehicle(g: G, x: number, y: number, dir: Dir, kind: VehicleKind, go: Going, m: Moment): void {
  x = Math.round(x)
  y = Math.round(y)
  const c = bodyOf(kind, dir, go.load ?? 0, go.working)
  const long = sideways(dir)
  const s = dir === 'left' ? -1 : 1
  r(g, x - (c.width >> 1) + 1, y - (long ? 4 : 50), c.width - 1, long ? 6 : 52, 'rgba(20,14,30,0.3)')
  const bump = go.moving && !m.still && Math.floor(m.t * 12) % 4 === 0 ? 1 : 0
  const up = go.working ? 0 : 4
  const reach = (MAKES[kind].len >> 1) + 4
  if (kind === 'plough' && dir === 'up') g.drawImage(blade(dir), x - 19, y - 59 - up)
  g.drawImage(c, x - (c.width >> 1), y - c.height + 2 - bump)
  if (kind === 'plough') {
    if (long) { r(g, x + s * reach - (s > 0 ? 6 : 1), y - 9 - up, 8, 3, STEEL[2]); g.drawImage(blade(dir), x + s * (reach + 3) - 6, y - 17 - up) }
    else if (dir === 'down') g.drawImage(blade(dir), x - 19, y - 8 - up)
  }
  if (kind === 'movevan' && go.working && dir !== 'down') {
    // The ramp from the back to the ground
    if (dir === 'up') { r(g, x - 11, y + 1, 22, 12, LINE); r(g, x - 10, y + 1, 20, 11, STEEL[0]); r(g, x - 10, y + 1, 1, 11, STEEL[1]); for (let i = 0; i < 5; i++) r(g, x - 8, y + 2 + i * 2, 16, 1, STEEL[2]) }
    else { const a = x - s * 31; const px: Px = (q, b, w, h, col) => r(g, q, b, w, h, col); line(px, a, y - 9, a - s * 13, y - 1, LINE, 3); line(px, a, y - 10, a - s * 13, y - 2, STEEL[1], 2) }
  }
  // Wheels turn: a dark spot goes round the hub
  if (long && go.moving && !m.still) for (const w of MAKES[kind].wheels) { const a = m.t * 11 * s; const cx = x + s * (w + 5 - MAKES[kind].len / 2) - (s < 0 ? 1 : 0); r(g, cx + Math.cos(a) * 1.8, y - 5 + Math.sin(a) * 1.8, 1, 1, TYRE) }
  const b = beaconAt(x, y - bump, dir, kind)
  if (b) { r(g, b.x - 3, b.y - 2, 6, 5, LINE); r(g, b.x - 2, b.y - 1, 4, 3, go.working && flash(m) ? '#ffe08a' : go.working ? AMBER : '#b0701e') }
  if (kind === 'plough' && go.working && go.moving) {
    // Snow rolls before the blade and off to the side
    const [a, q] = long ? [x + s * (reach + 10), y] : [x + 17, dir === 'down' ? y + 6 : y - 50]
    for (let i = 0; i < 7; i++) { const k = m.still ? 0.5 : (m.t * 2.6 + i * 0.29) % 1; const n = 5 - Math.round(k * 3); r(g, long ? a + s * k * 5 - 2 : x - 16 + i * 5, q - 2 - Math.sin(k * Math.PI) * 7 + (i % 3), n, n, i % 2 ? '#ffffff' : '#dbe6f1') }
    drawSpray(g, long ? a : a + 2, long ? y + 1 : q, long ? 'down' : 'right', 'snow', m)
  }
}
/** On for a moment, twice a second at most; keeping still, it's simply on. */
const flash = (m: Moment): boolean => m.still || (m.t * 1.4) % 1 < 0.45
function beaconAt(x: number, y: number, dir: Dir, kind: VehicleKind): { x: number; y: number } | null {
  const b = MAKES[kind].beacon
  if (b === null) return null
  const top = { mowvan: 0, treevan: 35, plough: 36, rubbish: 34, movevan: 0 }[kind]
  return dir === 'right' ? { x: x + b, y: y - top } : dir === 'left' ? { x: x - b, y: y - top } : dir === 'down' ? { x, y: y - 29 } : { x, y: y - 49 }
}
/** How long it is on screen, as carLength does; the plough with its blade. */
export const vehicleLength = (kind: VehicleKind): number => MAKES[kind].len + (kind === 'plough' ? 20 : 0)

/** Headlights while it drives and the amber light, for drawNight. */
export function vehicleLamps(x: number, y: number, dir: Dir, kind: VehicleKind, go: Going, m: Moment): Lamp[] {
  const out: Lamp[] = []
  const n = MAKES[kind].len / 2 + 18
  if (go.moving) { const [dx, dy] = { left: [-n, -8], right: [n, -8], up: [0, -68], down: [0, 12] }[dir]; out.push({ x: x + dx, y: y + dy, r: 46, a: 0.75 }) }
  // The light in the back of the open van
  if (kind === 'movevan' && go.working && dir === 'up') out.push({ x, y: y - 14, r: 34, a: 0.7 })
  const b = go.working ? beaconAt(x, y, dir, kind) : null
  if (b) out.push({ ...b, r: 40, a: flash(m) ? 0.6 : 0.35 })
  return out
}
/** The amber glow itself, over the night. By day it's faint. */
export function drawBeacon(g: G, x: number, y: number, dir: Dir, kind: VehicleKind, go: Going, m: Moment): void {
  const b = go.working ? beaconAt(Math.round(x), Math.round(y), dir, kind) : null
  if (!b || !flash(m)) return
  g.save()
  for (const [n, a] of [[11, 0.1], [7, 0.16], [4, 0.3]]) { g.globalAlpha = a * (0.45 + 0.75 * m.dark); r(g, b.x - n, b.y - (n >> 1), n * 2, n, AMBER); r(g, b.x - (n >> 1), b.y - n, n, n * 2, AMBER) }
  g.restore()
}

/* ---------- People at work ---------- */

const look = (l: Partial<LookSpec>): LookSpec => ({ hair: 0, style: 'short', skin: 0, outfit: 'overalls', top: 1, pants: 3, hat: 'none', hatColor: 0, glasses: false, beard: false, ...l })
/** Who comes: two from each firm. The same objects each time, which drawPerson needs. */
export const CREW = {
  mowing: [look({ hair: 5, hat: 'straw', beard: true, skin: 4 }), look({ hair: 3, style: 'ponytail', hat: 'cap', hatColor: 3 })],
  trees: [look({ hair: 2, skin: 1, top: 3, hat: 'cap', hatColor: 0, pants: 4 }), look({ hair: 1, style: 'bun', top: 8, pants: 2, skin: 3 })],
  roads: [look({ hair: 4, top: 2, pants: 0, hat: 'beanie', hatColor: 1, skin: 2 }), look({ hair: 0, style: 'curly', top: 2, pants: 0 })],
  bins: [look({ hair: 8, style: 'bun', top: 2, pants: 4, skin: 1 }), look({ hair: 4, style: 'bald', top: 2, pants: 4, beard: true })],
  movers: [look({ hair: 5, style: 'short', top: 7, pants: 5, hat: 'cap', hatColor: 1, beard: true }), look({ hair: 1, style: 'ponytail', top: 7, pants: 5, hat: 'cap', hatColor: 1, skin: 3 })]
} as const satisfies Record<keyof typeof FIRMS, LookSpec[]>

/** Which pair of legs belongs to a distance walked, as in the sim. */
export const legsAt = (stride: number, moving = true): Legs => (moving ? ((Math.floor(stride / 7) % 4) as Legs) : 'stand')
/** From people.ts's own pixels to the world: `a` across and `b` down in its 22×34 picture, `w` how wide the thing is. */
const onBody = (x: number, y: number, dir: Dir, a: number, b: number, w = 1): [number, number] => [Math.round(x) + (dir === 'left' ? 11 - a - w : a - 11), Math.round(y) - 34 + b]

export type Tool = 'mower' | 'blower' | 'shovel' | 'rideon'
/** From (x, y), how far a machine is in front of whoever pushes it: cut the grass or clear the snow there. */
export const REACH: Record<Tool, number> = { mower: 17, blower: 17, shovel: 13, rideon: 0 }

const machine = (tool: 'mower' | 'blower', dir: Dir): HTMLCanvasElement => kept(`${tool}${dir}`, () => {
  const [c, l, d] = tool === 'mower' ? s3('#d8453c #ff8a78 #962c28') : s3('#e58a2c #ffb765 #ad5f18')
  // Wider from behind than it is, or one wouldn't see it past whoever pushes
  if (dir === 'up') return outline(paint(28, 16, (px) => {
    for (const x of [0, 25]) px(x, 8, 3, 8, TYRE)
    px(2, 5, 24, 8, c); px(2, 5, 24, 1, l); px(2, 12, 24, 1, d)
    if (tool === 'blower') { px(0, 1, 28, 6, STEEL[0]); px(0, 1, 28, 1, STEEL[1]); px(21, 0, 4, 7, c); px(21, 0, 4, 1, l) } else { px(8, 2, 12, 4, DARK); px(5, 11, 18, 5, '#3a3d4a'); px(5, 11, 18, 1, '#5c6172') }
  }))
  if (!sideways(dir)) return outline(paint(16, 15, (px) => {
    px(0, 8, 2, 6, TYRE); px(14, 8, 2, 6, TYRE); px(1, 5, 14, 7, c); px(1, 5, 14, 1, l); px(1, 11, 14, 1, d); px(5, 2, 6, 5, DARK); px(5, 2, 6, 1, '#6b6f7c')
    if (tool === 'blower') { px(0, 9, 16, 5, STEEL[0]); px(0, 9, 16, 1, STEEL[1]); for (let i = 1; i < 16; i += 3) px(i, 11, 2, 2, d); px(9, 0, 4, 5, c); px(9, 0, 4, 1, l) }
  }))
  const art = outline(paint(21, 16, (px) => {
    if (tool === 'mower') { px(4, 6, 15, 6, c); px(5, 5, 13, 1, l); px(18, 8, 2, 4, d); px(4, 11, 15, 1, d); px(9, 1, 7, 5, DARK); px(9, 1, 7, 1, '#6b6f7c'); px(11, 0, 3, 1, '#b7bcc8'); px(0, 5, 5, 6, '#3a3d4a'); px(0, 5, 5, 1, '#5c6172') }
    else { px(3, 5, 10, 7, c); px(3, 5, 10, 1, l); px(4, 1, 6, 4, DARK); px(12, 6, 7, 9, STEEL[0]); px(12, 6, 7, 1, STEEL[1]); px(17, 8, 3, 6, DARK); px(18, 9, 1, 4, d); px(10, 0, 4, 6, c); px(10, 0, 6, 2, l) }
    for (const x of tool === 'mower' ? [4, 15] : [4]) { px(x, 11, 4, 5, TYRE); px(x + 1, 12, 2, 2, '#b7bcc8') }
  }))
  return dir === 'left' ? mirrored(art) : art
})

/** The ride-on in two halves: what's behind the driver, and what's in front. */
const rideOn = (dir: Dir, near: boolean): HTMLCanvasElement => kept(`rideon${dir}${near}`, () => {
  const [c, l, d] = s3('#8a5a9a #b78cc6 #5e3c6d')
  if (!sideways(dir)) return outline(paint(24, 30, (px) => {
    const up = dir === 'up'
    if (!near) {
      for (const x of up ? [3, 18] : [0, 20]) px(x, up ? 4 : 6, up ? 3 : 4, up ? 7 : 11, TYRE)
      if (up) { px(6, 2, 12, 14, c); px(6, 2, 12, 1, l); px(6, 2, 1, 13, l); px(17, 3, 1, 12, d); px(9, 5, 6, 1, d); px(9, 8, 6, 1, d) } else { px(5, 4, 14, 12, DARK); px(5, 4, 14, 1, '#5c6172') }
      px(1, 14, 22, 5, '#e8dcc0'); px(1, 14, 22, 1, '#fffaf0')
    } else if (up) { px(0, 17, 5, 12, TYRE); px(19, 17, 5, 12, TYRE); px(4, 19, 16, 8, c); px(4, 19, 16, 1, l); px(4, 26, 16, 1, d); px(6, 14, 12, 7, DARK); px(6, 14, 12, 1, '#5c6172'); for (const x of [5, 16]) px(x, 22, 3, 2, '#e5534b') }
    else { px(3, 21, 4, 8, TYRE); px(17, 21, 4, 8, TYRE); px(6, 16, 12, 12, c); px(6, 16, 12, 1, l); px(6, 21, 12, 1, l); px(6, 27, 12, 1, d); px(8, 24, 8, 2, DARK); for (const x of [6, 15]) px(x, 22, 3, 2, '#fff2a8'); px(9, 14, 6, 2, DARK) }
  }))
  const art = outline(paint(34, 22, (px) => {
    if (!near) { px(3, 1, 3, 10, DARK); px(3, 9, 11, 3, DARK); px(3, 1, 1, 9, '#5c6172'); return }
    px(2, 11, 14, 6, c); px(2, 11, 14, 1, l); px(15, 14, 5, 4, d); px(19, 8, 13, 9, c); px(20, 7, 11, 1, l); px(31, 9, 2, 7, d); px(29, 10, 3, 2, '#fff2a8'); for (const x of [22, 25]) px(x, 11, 2, 4, d)
    line(px, 19, 8, 16, 3, DARK); px(14, 2, 4, 1, DARK)
    px(11, 17, 15, 3, '#e8dcc0'); px(11, 17, 15, 1, '#fffaf0')
    px(2, 13, 8, 9, TYRE); px(1, 14, 10, 7, TYRE); px(4, 15, 4, 5, '#e8dcc0'); px(5, 16, 2, 2, '#a8987a')
    px(25, 16, 6, 6, TYRE); px(27, 18, 2, 2, '#e8dcc0')
  }))
  return dir === 'left' ? mirrored(art) : art
})

/** Somebody with a tool, with their feet at (x, y); on the ride-on, its wheels. Clippings and snow fly while `moving`. */
export function drawWorker(g: G, x: number, y: number, dir: Dir, tool: Tool, stride: number, m: Moment, who?: LookSpec, moving = true): void {
  const long = sideways(dir)
  const s = dir === 'left' ? -1 : 1
  who ??= tool === 'rideon' ? CREW.mowing[0] : tool === 'mower' ? CREW.mowing[1] : tool === 'blower' ? CREW.roads[0] : CREW.roads[1]
  x = Math.round(x)
  y = Math.round(y)
  if (tool === 'rideon') {
    const jolt = moving && !m.still && Math.floor(m.t * 9) % 3 === 0 ? 1 : 0
    r(g, x - (long ? 17 : 12), y - (long ? 3 : 24), long ? 34 : 24, long ? 4 : 26, 'rgba(30,30,20,0.28)')
    if (moving) drawSpray(g, long ? x - s * 4 : x + 11, y - 3, long ? 'down' : 'right', 'grass', m)
    const [a, b] = [rideOn(dir, false), rideOn(dir, true)]
    stand(g, a, x, y)
    drawPerson(g, x - (long ? s * 6 : 0), y - (long ? 7 : dir === 'up' ? 9 : 10) - jolt, dir, { legs: 'sit', arms: long ? 'type0' : 'down', face: 'plain' }, who, false)
    stand(g, b, x, y)
    return
  }
  const legs = legsAt(stride, moving)
  if (tool === 'shovel') {
    // Push, lift, throw: one and a half seconds
    const q = m.still || !moving ? 0 : (m.t % 1.5) / 1.5
    const lift = q > 0.55 ? Math.sin(((q - 0.55) / 0.45) * Math.PI) * 9 : 0
    const push = q < 0.55 ? Math.sin((q / 0.55) * Math.PI) * 4 : 0
    const back = dir === 'up'
    const px: Px = (a, b, w, h, c) => r(g, a, b, w, h, c)
    const scoop = () => {
      const [ax, ay] = long ? [x + s * (13 + push), y - 3 - lift] : [x + (back ? 14 : 5), y + (back ? -9 - push : 1 + push) - lift]
      line(px, long ? x + s * 5 : x + 6, y - 14, ax, ay - 2, LINE, 2); line(px, long ? x + s * 5 : x + 6, y - 14, ax, ay - 3, C.woodL)
      r(g, ax - 5, ay - 3, 11, 6, LINE); r(g, ax - 4, ay - 2, 9, 4, '#4b78b0'); r(g, ax - 4, ay - 2, 9, 1, '#7fa8dc')
      if (q > 0.3 && q < 0.8) { r(g, ax - 3, ay - 5, 7, 4, '#ffffff'); r(g, ax - 3, ay - 2, 7, 1, '#b9cbe0') }
      if (q > 0.75) for (let i = 0; i < 6; i++) r(g, ax + s * (4 + i * 2 + (q - 0.75) * 30), ay - 6 - (i % 3) * 2 + (q - 0.75) * 24, 2, 2, i % 2 ? '#ffffff' : '#dbe6f1')
    }
    if (back) scoop()
    drawPerson(g, x, y, dir, { legs: 'stand', arms: long ? 'type0' : 'type1', face: 'plain' }, who)
    if (!back) scoop()
    return
  }
  const c = machine(tool, dir)
  const [mx, my] = long ? [x + s * (REACH[tool] + 1), y] : dir === 'up' ? [x, y - 7] : [x, y + 11]
  const px: Px = (a, b, w, h, col) => r(g, a, b, w, h, col)
  const device = () => {
    shadow(g, mx, my, long ? 20 : 16)
    if (moving) { if (tool === 'blower') drawSpray(g, mx + (long ? s * 2 : 3), my - 14, long ? dir : 'right', 'snow', m); else drawSpray(g, mx - (long ? s * 6 : -8), my - 3, long ? 'down' : 'right', 'grass', m) }
    if (long) { line(px, x + s * 6, y - 14, mx - s * 6, my - 7, LINE, 2); line(px, x + s * 6, y - 14, mx - s * 6, my - 8, '#6b6f7c') }
    else for (const a of [-6, 5]) { line(px, x + a, y - (dir === 'up' ? 12 : 11), x + a, my - (dir === 'up' ? 2 : 9), LINE, 2) }
    stand(g, c, mx, my)
  }
  if (dir === 'up') device()
  drawPerson(g, x, y, dir, { legs, arms: 'type0', face: 'plain' }, who)
  if (dir !== 'up') device()
}

/** Somebody up a ladder sawing at a tree; (x, y) is the foot of the tree. Draw it over the tree, with drawFalling. `left`: on which side of the trunk. */
export function drawTrimmer(g: G, x: number, y: number, left: boolean, m: Moment, who: LookSpec = CREW.trees[0]): void {
  const s = left ? 1 : -1
  const px: Px = (a, b, w, h, c) => r(g, a, b, w, h, c)
  shadow(g, x - s * 16, y + 3, 14)
  for (const [c, w] of [[LINE, 3], ['#d8b25a', 1]] as const) for (const a of [-4, 4]) line(px, x - s * 18 + a - (w >> 1), y + 3, x - s * 9 + a - (w >> 1), y - 34, c, w)
  for (let i = 1; i < 9; i++) { const a = x - s * (18 - i); r(g, a - 3, y + 3 - i * 4, 7, 1, '#f0d68a') }
  const saw = m.still ? 0 : Math.round(2 * Math.sin(m.t * 13))
  drawPerson(g, x - s * 14, y - 13, left ? 'right' : 'left', { legs: 'stand', arms: 'type0', face: 'plain' }, who, false)
  // A bow saw, to and fro
  const [a, b] = [x - s * 4 + s * saw - (s < 0 ? 12 : 0), y - 30]
  r(g, a - 1, b - 1, 14, 3, LINE); r(g, a, b - 5, 12, 1, LINE); for (const k of [0, 11]) r(g, a + k, b - 5, 1, 5, LINE); r(g, a, b, 12, 1, '#e2e8ee'); r(g, a + (s > 0 ? 0 : 9), b - 4, 3, 4, '#e58a2c')
  if (!m.still) for (let i = 0; i < 4; i++) { const q = (m.t * 2 + i / 4) % 1; r(g, x + s * (2 + i), b + 2 + q * 10, 1, 1, '#f0d68a') }
}

/* ---------- Passers-by ---------- */

export type WalkerKind = 'plain' | 'dog' | 'pram' | 'jogger' | 'cyclist' | 'umbrella' | 'balloon' | 'icecream' | 'coffee'
export const WALKERS: WalkerKind[] = ['plain', 'dog', 'pram', 'jogger', 'cyclist', 'umbrella', 'balloon', 'icecream', 'coffee']
/** Pixels a second that suit each of them. */
export const PACE: Record<WalkerKind, number> = { plain: 34, dog: 30, pram: 28, jogger: 66, cyclist: 95, umbrella: 36, balloon: 26, icecream: 22, coffee: 34 }
export interface Walker { kind: WalkerKind; look: LookSpec; /** Picks the breed, the colours. */ seed: number }
export type Breed = 'terrier' | 'sausage' | 'poodle'
export const BREEDS: Breed[] = ['terrier', 'sausage', 'poodle']

const DOGS: Record<Breed, { key: Record<string, string>; side: string[]; down: string[]; up: string[]; legs: string }> = {
  terrier: { legs: 'w', key: { w: '#f4eee2', d: '#cfc4b0', b: '#a86a3c', k: '#2a1a1a', r: '#d8453c' },
    side: ['..........bb....', '.w.......bbbww..', '.w.......bbwkwwk', '..w......brwwww.', '..wbbbwwwwrww...', '..wbbbbwwwwww...', '..wwwbwwwwwd....', '...dwwwwwwd.....'],
    down: ['bb....bb', 'bbwwwwbb', '.wkwwkw.', '.wwkkww.', '..rrrr..', '.wwwwww.', '.wwwwww.', '.dwwwwd.'], up: ['..b..b..', '..bbbb..', '..bwwb..', '..rrrr..', '.wwwwww.', '.wbbbbw.', '.wbwwbw.', '.dwwwwd.'] },
  sausage: { legs: 'c', key: { c: '#8f5330', d: '#6b3a22', l: '#c47f4c', k: '#2a1a1a', r: '#3f8fd0' },
    side: ['................', '...........ccc..', 'c.........dcckcc', '.c........dcccck', '.cccccccccrccl..', '.ccccccccccrl...', '.dcccccccccll...', '..dddddddddl....'],
    down: ['........', '.dccccd.', 'ddckkcdd', 'ddcllcdd', '..lkkl..', '..rrrr..', '..clll..', '..dccd..'], up: ['........', '.dccccd.', '.dccccd.', '..rrrr..', '..cccc..', '..cccc..', '..cddc..', '..dccd..'] },
  poodle: { legs: 'p', key: { p: '#d9c9e8', l: '#f6eeff', d: '#a893bd', k: '#2a1a1a', r: '#f7a9c6' },
    side: ['.........lll....', 'll......lppppp..', 'lpp.....ppppkppk', '.pd.....dppppp..', '..d.....rrppd...', '..pplllllppp....', '..ppppppplpp....', '..dppd..dppd....'],
    down: ['..llll..', '.lppppp.', 'dpkppkpd', 'dpppkppd', '.drrrrd.', '.lpppll.', '.pppppp.', '.dppppd.'], up: ['..llll..', '.lppppp.', '.pppppp.', '.dppppd.', '..rrrr..', '.lpllpp.', '.pppppp.', '.dppppd.'] }
}
/** A dog with its paws at (x, y), 16 long. `stride` moves its legs. */
export function drawDog(g: G, x: number, y: number, dir: Dir, breed: Breed, stride: number, moving = true, m?: Moment): void {
  const a = DOGS[breed]
  const step = moving ? Math.floor(stride / 4) % 2 : 0
  const wag = m && !m.still ? Math.floor(m.t * 6) % 2 : 0
  shadow(g, x, y, sideways(dir) ? 14 : 8)
  const c = kept(`${breed}${dir}${step}${moving}${wag}`, () => {
    const long = sideways(dir)
    const short = breed === 'sausage' ? 2 : 4
    const img = outline(paint(long ? 16 : 8, 8 + short, (px) => {
      rows(px, 0, 0, long ? a.side : dir === 'up' ? a.up : a.down, a.key)
      const c1 = a.key[a.legs]
      const far = a.key.d
      if (long) { for (const [i, q] of [[3, 0], [10, 1]]) { px(i + (step ? 1 - q * 2 : 0), 8, 1, short, far); px(i + 2 - (step ? 1 - q * 2 : 0), 8, 1, short, c1) } if (wag) { px(0, 1, 1, 2, a.key[a.legs]) } }
      else { px(1, 8, 2, short - (step ? 1 : 0), c1); px(5, 8, 2, short - (moving && !step ? 1 : 0), c1); if (dir === 'up') px(wag ? 4 : 3, 4, 1, 3, far) }
    }))
    return dir === 'left' ? mirrored(img) : img
  })
  stand(g, c, x, y)
}

/** A child, 23 high, in one of five outfits. `arm`: one hand up, for a string or another hand. */
export function drawChild(g: G, x: number, y: number, dir: Dir, seed: number, legs: Legs, arm = false): void {
  const step = typeof legs === 'number' ? [1, 0, -1, 0][legs] : 0
  const n = Math.abs(seed) % 5
  shadow(g, x, y, 11)
  stand(g, kept(`child${dir}${step}${n}${arm}`, () => {
    const side = sideways(dir)
    const [c, l, d] = [s3('#e0b23c #f3d27a #b0841f'), s3('#d9776a #f0a090 #ab5048'), s3('#4f8f4a #74b364 #37693a'), s3('#7d4f94 #a072b6 #5b3670'), s3('#3f6ea8 #6494cc #2c4f7e')][n]
    const [h, hl, hd] = [s3('#6d3b22 #96582f #4b2517'), s3('#d8a13c #f0c75e #a87820'), s3('#2b2430 #4a4052 #191420'), s3('#a83f39 #cf6a58 #7a2a2a'), s3('#3a2a22 #5b4334 #241812')][n]
    const [k, kd] = [['#f3b98a', '#d68f63'], ['#ffd9bd', '#e3ab86'], ['#a9693f', '#86502d'], ['#f3b98a', '#d68f63'], ['#7a4a2e', '#5e3620']][n]
    const img = outline(paint(16, 23, (px) => {
      const leg = (a: number, up: number) => { px(a, 17, 3, 4 - up, '#4a5f8c'); px(a, 20 - up, side ? 4 : 3, 2, C.boot) }
      if (side) { leg(6 - step * 2, step > 0 ? 1 : 0); leg(6 + step * 2, step < 0 ? 1 : 0) } else { leg(4, step > 0 ? 1 : 0); leg(9, step < 0 ? 1 : 0) }
      px(side ? 5 : 4, 11, side ? 6 : 8, 7, c); px(side ? 5 : 4, 11, side ? 6 : 8, 1, l); px(side ? 5 : 4, 17, side ? 6 : 8, 1, d)
      px(3, 2, 10, 9, dir === 'up' ? h : k); px(3, 1, 10, 3, h); px(4, 0, 8, 1, hl); if (dir === 'up') px(5, 5, 1, 4, hd)
      if (side) { px(3, 2, 4, 8, h); px(3, 9, 3, 1, hd); px(10, 6, 1, 2, '#2a1a1a'); px(11, 9, 2, 1, '#a24a3c') } else if (dir === 'down') { px(3, 4, 1, 3, h); px(12, 4, 1, 3, h); px(5, 6, 1, 2, '#2a1a1a'); px(10, 6, 1, 2, '#2a1a1a'); px(7, 9, 2, 1, '#a24a3c'); px(5, 8, 1, 1, kd); px(10, 8, 1, 1, kd) }
      if (n % 2) { if (side) px(1, 4, 2, 5, h); else { px(1, 4, 2, 5, h); px(13, 4, 2, 5, h) } }
      if (side) { if (arm) { px(8, 9, 2, 4, c); px(9, 7, 2, 2, k) } else { px(7 + step, 12, 2, 4, d); px(7 + step, 16, 2, 1, k) } }
      else { px(2, 12, 2, 4, d); px(2, 16, 2, 1, k); if (arm) { px(12, 9, 2, 4, c); px(12, 7, 2, 2, k) } else { px(12, 12, 2, 4, d); px(12, 16, 2, 1, k) } }
    }))
    return dir === 'left' ? mirrored(img) : img
  }), x, y)
}

const pram = (dir: Dir, k: number): HTMLCanvasElement => kept(`pram${dir}${k}`, () => {
  const [c, l, d] = [s3('#3f6ea8 #6494cc #2c4f7e'), s3('#c0453c #e5736a #8a2c2a'), s3('#7d4f94 #a072b6 #5b3670')][k]
  if (dir === 'up') return outline(paint(26, 20, (px) => {
    for (const x of [1, 22]) px(x, 13, 3, 7, TYRE)
    px(2, 6, 22, 10, c); px(2, 6, 22, 1, l); px(23, 7, 1, 9, d); px(3, 15, 20, 1, d); px(3, 2, 20, 6, d); px(5, 1, 16, 5, c); px(5, 1, 16, 1, l)
  }))
  if (!sideways(dir)) return outline(paint(14, 19, (px) => {
    px(1, 13, 2, 6, TYRE); px(11, 13, 2, 6, TYRE); px(1, 5, 12, 10, c); px(1, 5, 12, 1, l); px(12, 6, 1, 9, d); px(2, 14, 10, 1, d)
    px(1, 1, 12, 5, c); px(2, 0, 10, 1, l); px(3, 4, 8, 4, '#4a3a40'); px(5, 4, 4, 4, '#f3b98a'); px(6, 6, 1, 1, '#2a1a1a'); px(8, 6, 1, 1, '#2a1a1a'); px(2, 8, 10, 4, '#fff6dc'); px(2, 8, 10, 1, '#ffffff')
  }))
  const img = outline(paint(22, 21, (px) => {
    // The hood is on the side of whoever pushes
    for (let i = 0; i < 9; i++) px(4 + Math.max(0, 3 - i), 2 + i, 9 - Math.max(0, 3 - i), 1, c); px(7, 1, 6, 1, l); for (const x of [7, 10]) px(x, 3, 1, 7, d)
    px(4, 10, 16, 6, c); px(5, 16, 13, 1, d); px(4, 10, 16, 1, l); px(13, 8, 6, 2, '#fff6dc'); px(12, 6, 3, 3, '#f3b98a')
    line(px, 7, 17, 16, 19, '#6b6f7c'); line(px, 16, 17, 7, 19, '#6b6f7c')
    for (const x of [4, 15]) { px(x, 16, 5, 5, TYRE); px(x + 1, 17, 3, 3, '#b7bcc8'); px(x + 2, 18, 1, 1, TYRE) }
  }))
  return dir === 'left' ? mirrored(img) : img
})

/** Colours of the umbrella, the balloon, the bicycle and the headband. */
const BRIGHT = [s3('#c0453c #ee7a6c #8a2c2a'), s3('#3f8fd0 #7cc0f0 #2b6496'), s3('#e8b23c #ffdc85 #b0801f'), s3('#5fa850 #94d474 #3f7a38'), s3('#c25f9c #ee9cca #8a3c6c')]

/** An umbrella held over somebody, 26 wide; its top is 47 above their feet. */
export function drawUmbrella(g: G, x: number, y: number, seed: number): void {
  r(g, x + 5, y - 36, 1, 20, LINE)
  const c = kept(`umbrella${seed % 5}`, () => outline(paint(26, 12, (px) => {
    const [a, l, d] = BRIGHT[Math.abs(seed) % 5]
    for (let i = 0; i < 9; i++) { const w = Math.round(13 * Math.sqrt(1 - ((8.5 - i) / 9.5) ** 2)); px(13 - w, 2 + i, w * 2, 1, a); px(13 - w, 2 + i, Math.max(1, w >> 1), 1, i < 7 ? l : a); px(13 + (w >> 1), 2 + i, w - (w >> 1), 1, d) }
    // Points at the hem, a tip on top
    for (let x1 = 0; x1 < 26; x1 += 5) { px(x1 + 1, 11, 3, 1, x1 < 12 ? a : d) } px(12, 0, 2, 2, DARK)
  })))
  g.drawImage(c, Math.round(x) - 14 + 1, Math.round(y) - 48)
}

/** Somebody walking by, with what they have with them. Everything moves with `stride`; standing, pass moving = false. */
export function drawWalker(g: G, x: number, y: number, dir: Dir, w: Walker, stride: number, m: Moment, moving = true): void {
  x = Math.round(x)
  y = Math.round(y)
  const seed = Math.abs(w.seed)
  const long = sideways(dir)
  const s = dir === 'left' ? -1 : 1
  const legs = legsAt(stride, moving)
  const px: Px = (a, b, ww, h, c) => r(g, a, b, ww, h, c)
  const person = (arms: Arms, lift = 0, shade = true) => drawPerson(g, x, y - lift, dir, { legs, arms, face: 'plain' }, w.look, shade)
  const bob = legs === 1 || legs === 3 ? 1 : 0
  switch (w.kind) {
    case 'dog': {
      const breed = BREEDS[seed % 3]
      const [dx, dy] = long ? [x + s * 25, y + 1] : [x + 15, y + (dir === 'up' ? -6 : 5)]
      const dog = () => drawDog(g, dx, dy, dir, breed, stride * 1.3, moving, m)
      if (dy < y) dog()
      person('down')
      if (dy >= y) dog()
      // The lead hangs a little
      const [ax, ay, bx, by] = [x + (long ? s * 5 : 8), y - 10, dx + (long ? s * 2 : 0), dy - (breed === 'sausage' ? 6 : 8)]
      for (let i = 0; i <= 14; i++) { const q = i / 14; r(g, ax + (bx - ax) * q, ay + (by - ay) * q + Math.sin(q * Math.PI) * 3, 1, 1, '#a83f39') }
      break
    }
    case 'pram': {
      const c = pram(dir, seed % 3)
      const [mx, my] = long ? [x + s * 19, y] : [x, y + (dir === 'up' ? -6 : 11)]
      const push = () => { shadow(g, mx, my, long ? 18 : 12); if (long) { line(px, x + s * 6, y - 14, mx - s * 7, y - 11, LINE, 2) } stand(g, c, mx, my - (moving && !m.still && Math.floor(stride / 9) % 3 === 0 ? 1 : 0)) }
      if (dir === 'up') push()
      person('type0')
      if (dir !== 'up') push()
      break
    }
    case 'jogger': {
      person('type' + (Math.floor(stride / 7) % 2) as Arms)
      const [c, l] = BRIGHT[seed % 5]
      const top = 7 - bob
      const [hx, hy] = onBody(x, y, dir, 5, top + 3, 12)
      r(g, hx, hy, 12, 2, c); r(g, hx, hy, 12, 1, l)
      if (long) { const [a, b] = onBody(x, y, dir, 2, top + 4 + bob, 3); r(g, a, b, 3, 1, c); r(g, a, b + 1, 1, 2, c) } else if (dir === 'up') { r(g, x, hy + 2, 1, 3, c); r(g, x + 2, hy + 2, 1, 2, c) }
      if (!m.still && moving) for (let i = 0; i < 2; i++) { const q = (m.t * 1.2 + i / 2) % 1; if (q < 0.5) r(g, x - s * (7 + q * 8), y - 27 + q * 6 + i * 3, 1, 2, '#8fd0ee') }
      break
    }
    case 'cyclist': {
      const [c, l, d] = BRIGHT[seed % 5]
      const spin = m.still ? 0.4 : (stride / 6) * s
      if (long) {
        shadow(g, x, y, 30)
        for (const a of [-10, 10]) {
          const cx = x + a
          for (let i = 0; i < 24; i++) { const q = (i / 24) * Math.PI * 2; r(g, cx + Math.cos(q) * 6, y - 6 + Math.sin(q) * 6, 1, 1, LINE); r(g, cx + Math.cos(q) * 5, y - 6 + Math.sin(q) * 5, 1, 1, '#8a919c') }
          for (const k of [0, 1]) line(px, cx + Math.cos(spin + k * 1.57) * 4, y - 6 + Math.sin(spin + k * 1.57) * 4, cx - Math.cos(spin + k * 1.57) * 4, y - 6 - Math.sin(spin + k * 1.57) * 4, '#b7bcc8')
        }
        const frame = (dx: number, dy: number, col: string, n: number) => { line(px, x - s * 10 + dx, y - 6 + dy, x + dx, y - 6 + dy, col, n); line(px, x - s * 10 + dx, y - 6 + dy, x - s * 4 + dx, y - 15 + dy, col, n); line(px, x + dx, y - 6 + dy, x + s * 7 + dx, y - 15 + dy, col, n); line(px, x - s * 4 + dx, y - 14 + dy, x + s * 7 + dx, y - 14 + dy, col, n); line(px, x + s * 10 + dx, y - 6 + dy, x + s * 6 + dx, y - 18 + dy, col, n) }
        frame(-1, 0, LINE, 3); frame(0, 0, c, 1)
        drawPerson(g, x - s * 2, y - 7, dir, { legs, arms: 'type0', face: 'plain' }, w.look, false)
        r(g, x + s * 7 - 2, y - 20, 4, 2, LINE); r(g, x - s * 7 - 3, y - 17, 6, 2, LINE)
        if (seed % 2) { r(g, x + s * 11 - 4, y - 22, 9, 8, LINE); r(g, x + s * 11 - 3, y - 20, 7, 5, C.woodL); r(g, x + s * 11 - 3, y - 18, 7, 1, C.wood); r(g, x + s * 11 - 2, y - 22, 2, 2, '#f7a9c6'); r(g, x + s * 11 + 1, y - 22, 2, 2, '#f7d94a') }
      } else {
        shadow(g, x, y, 12)
        if (dir === 'up') { r(g, x - 2, y - 24, 4, 12, LINE) }
        drawPerson(g, x, y - 7, dir, { legs, arms: 'down', face: 'plain' }, w.look, false)
        r(g, x - 2, y - 13, 5, 14, LINE); r(g, x - 1, y - 12, 1, 12, '#8a919c'); if (dir === 'down') { r(g, x - 9, y - 18, 19, 3, LINE); r(g, x - 6, y - 17, 13, 1, c); r(g, x - 2, y - 16, 5, 5, LINE); r(g, x - 1, y - 15, 3, 3, '#fff2a8') } else { r(g, x - 3, y - 15, 7, 3, LINE); r(g, x - 1, y - 11, 3, 2, '#e5534b') }
      }
      // A helmet
      const top = 7 - bob
      const [hx, hy] = onBody(x - (long ? s * 2 : 0), y - 7, dir, 4, top - 1, 14)
      r(g, hx + 2, hy - 1, 10, 1, LINE); r(g, hx, hy, 14, 1, LINE); r(g, hx - 1, hy + 1, 16, 4, LINE)
      r(g, hx + 2, hy, 10, 1, l); r(g, hx + 1, hy + 1, 12, 1, c); r(g, hx, hy + 2, 14, 2, c); r(g, hx, hy + 3, 14, 1, d); for (const k of [4, 7, 10]) r(g, hx + k, hy + 1, 1, 2, LINE)
      break
    }
    case 'umbrella': person('one'); drawUmbrella(g, x + (long ? s * 1 : 3) - (long && s < 0 ? 5 : 0), y - bob, seed); break
    case 'balloon': {
      // A grown-up, and a child with a balloon
      const [kx, ky] = long ? [x + s * 17, y + 1] : [x + 15, y + (dir === 'up' ? -1 : 1)]
      const sway = m.still ? 0 : Math.sin(m.t * 1.7 + seed) * 2.5 - (moving && long ? s * 2 : 0)
      person('down')
      const [hx, hy] = [kx + (long ? s * 2 : 5), ky - 15]
      const [bx, by] = [hx + sway, ky - 43 + (m.still ? 0 : Math.sin(m.t * 1.1) * 1.5)]
      line(px, hx, hy, bx, by, 'rgba(60,40,40,0.75)')
      drawChild(g, kx, ky, dir, seed, legsAt(stride * 1.4, moving), true)
      const c = kept(`balloon${seed % 5}`, () => outline(paint(11, 14, (p) => { const [a, l, d] = BRIGHT[(seed + 1) % 5]; oval(p, 6, 6, 5, 6, d); oval(p, 5, 5, 5, 5, a); p(2, 2, 2, 4, l); p(3, 1, 2, 1, '#ffffff'); p(4, 12, 3, 2, d) })))
      g.drawImage(c, Math.round(bx) - 6, Math.round(by) - 14)
      break
    }
    case 'icecream': {
      const lick = !m.still && m.t % 4 < 0.8
      if (dir !== 'up') person('one')
      const [ix, iy] = onBody(x, y, dir, long ? (lick ? 14 : 16) : lick ? 14 : 16, 19 - (lick ? 9 : 10) - bob, 5)
      r(g, ix - 1, iy - 1, 7, 6, LINE); r(g, ix, iy + 4, 5, 6, LINE)
      const c = [['#f7a9c6', '#ffd9e6'], ['#fff2c4', '#ffffff'], ['#8f5a3c', '#b98058'], ['#a8dcc0', '#d8f6e4']][seed % 4]
      r(g, ix, iy, 5, 4, c[0]); r(g, ix + 1, iy, 2, 1, c[1]); r(g, ix + 1, iy + 4, 3, 3, '#e0a860'); r(g, ix + 2, iy + 7, 1, 2, '#c08840')
      if (dir === 'up') person('one')
      break
    }
    case 'coffee': person(!m.still && m.t % 5 < 1 ? 'sip' : 'cup'); break
    default: person('down')
  }
}
/** How much room somebody needs before and behind them, for turning round and for not walking into each other. */
export const walkerRoom = (k: WalkerKind): number => ({ plain: 9, dog: 34, pram: 31, jogger: 9, cyclist: 18, umbrella: 14, balloon: 26, icecream: 10, coffee: 10 })[k]

/* ---------- Animals ---------- */

export type BirdKind = 'sparrow' | 'blackbird' | 'robin'
const BIRDS: Record<BirdKind, Record<string, string>> = {
  sparrow: { b: '#9a6b42', l: '#c99c6c', w: '#efe2cc', k: '#2a1a1a', y: '#5a4a3a' }, blackbird: { b: '#33303c', l: '#575366', w: '#33303c', k: '#ffd166', y: '#f0a03c' }, robin: { b: '#8a7455', l: '#b39c78', w: '#e0703c', k: '#2a1a1a', y: '#5a4a3a' }
}
const BIRD = {
  stand: ['.....bb..', '....bbkby', '.lbbbbw..', 'bbbbbww..', '..bbwww..', '...y.y...'],
  peck: ['.........', 'b........', 'bblbbb...', '.bbbbbbb.', '..bwwwkb.', '...y.y..y'],
  fly0: ['...l.....', '...ll....', '...lbb...', 'bbbbbbkby', '..bwwww..', '.........'],
  fly1: ['.........', '......bb.', 'bbbbbbkby', '..blwww..', '...ll....', '...l.....']
}
/** Where a bird is at a time: it comes down to `home`, hops and pecks for a while, and is off again. Null while it's away. */
export function birdAt(home: { x: number; y: number }, i: number, m: Moment): { x: number; y: number; up: number; pose: keyof typeof BIRD; left: boolean } | null {
  const left = i % 2 === 1
  const s = left ? -1 : 1
  if (m.still) return { x: home.x, y: home.y, up: 0, pose: i % 2 ? 'peck' : 'stand', left }
  const t = (m.t + i * 1.3) % 26
  const fly = (['fly0', 'fly1'] as const)[Math.floor(m.t * 9 + i) % 2]
  if (t < 2) { const q = 1 - t / 2; return { x: home.x - s * q * 120, y: home.y, up: 90 * q * q + 1, pose: fly, left } }
  if (t < 17) { const n = Math.floor((t - 2) / 1.5); const q = Math.min(1, ((t - 2) % 1.5) / 0.25); return { x: home.x + s * 6 * ((n + q) % 4), y: home.y, up: Math.round(3 * Math.sin(q * Math.PI)), pose: q >= 1 && Math.floor(t * 3 + i) % 3 ? 'peck' : 'stand', left } }
  if (t < 19.5) { const q = (t - 17) / 2.5; return { x: home.x + s * (12 + q * 170), y: home.y, up: 130 * q ** 1.3, pose: fly, left } }
  return null
}
/** One bird, `up` pixels above (x, y). */
export function drawBird(g: G, x: number, y: number, kind: BirdKind, pose: keyof typeof BIRD, left: boolean, up = 0): void {
  if (up < 40) r(g, x - 3, y - 1, 6, 2, 'rgba(30,30,20,0.2)')
  stand(g, kept(`${kind}${pose}${left}`, () => { const c = outline(paint(9, 6, (px) => rows(px, 0, 0, BIRD[pose], BIRDS[kind]))); return left ? mirrored(c) : c }), x, y - up)
}

const SQUIRREL = {
  sit: ['.tt......', 'tttt..b..', 'tltt.bbb.', 'tltt.bkbb', '.tttbbbb.', '..tbbww..', '..bbbww..', '.bbbbbb..', '..bb.bb..'],
  run: ['.........', '.........', '.ttt.....', 'tttttt.b.', 'tll.bbbkb', '...bbbbb.', '..bbbbw..', '.b...b...', '.........']
}
/** Where a squirrel is between two trees: it sits, runs over, sits, and runs back. */
export function squirrelAt(a: { x: number; y: number }, b: { x: number; y: number }, m: Moment): { x: number; y: number; up: number; left: boolean; run: boolean } {
  const secs = Math.max(0.5, Math.hypot(b.x - a.x, b.y - a.y) / 70)
  const t = m.still ? 0 : m.t % ((secs + 5) * 2)
  const back = t >= secs + 5
  const k = Math.max(0, (t % (secs + 5)) - 5) / secs
  const [p, q] = back ? [b, a] : [a, b]
  return { x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k, up: k > 0 ? Math.round(3 * Math.abs(Math.sin(k * secs * 9))) : 0, left: k > 0 ? q.x < p.x : back, run: k > 0 }
}
export function drawSquirrel(g: G, x: number, y: number, left: boolean, run: boolean, up = 0): void {
  r(g, x - 4, y - 1, 8, 2, 'rgba(30,30,20,0.22)')
  stand(g, kept(`squirrel${left}${run}`, () => { const c = outline(paint(9, 9, (px) => rows(px, 0, 0, run ? SQUIRREL.run : SQUIRREL.sit, { t: '#c4662c', l: '#eea060', b: '#a8522a', w: '#f7e6cc', k: '#2a1a1a' }))); return left ? mirrored(c) : c }), x, y - up)
}

/* ---------- Rain ---------- */

/** Where water stands: the middle, and how far it reaches at most. On paving and tar only, clear of the door. */
const PUDDLES: [number, number, number, number][] = [[182, OUT.path + 18, 17, 4], [612, OUT.path + 11, 14, 4], [330, OUT.lane + 14, 22, 6], [664, OUT.lane + 10, 18, 5], [830, OUT.path + 20, 12, 3], [60, OUT.walk + 9, 14, 3], [404, OUT.walk + 7, 16, 3], [760, OUT.walk + 9, 12, 3], [250, OUT.road + 14, 24, 5], [560, OUT.road + 48, 26, 5], [900, OUT.road + 18, 20, 5], [-120, OUT.road + 44, 22, 5], [1080, OUT.road + 40, 24, 5]]
/** Puddles, from none to as big as they get; rings in them while it rains. */
export function drawPuddles(g: G, wet: number, m: Moment): void {
  if (wet <= 0) return
  const px: Px = (a, b, w, h, c) => r(g, a, b, w, h, c)
  PUDDLES.forEach(([x, y, w, h], i) => {
    const k = Math.min(1, wet * (0.8 + chance(i) * 0.5))
    const [a, b] = [Math.round(w * k), Math.max(1, Math.round(h * k))]
    if (a < 4) return
    oval(px, x, y, a, b, 'rgba(46,58,82,0.5)'); oval(px, x + 4, y - 1, Math.max(3, a - 6), Math.max(1, b - 1), 'rgba(128,170,200,0.55)')
    r(g, x - (a >> 1), y - (b >> 1), a >> 1, 1, 'rgba(230,244,252,0.8)'); r(g, x + 2, y + (b >> 1), a >> 2, 1, 'rgba(230,244,252,0.5)')
    if (!m.still && (m.falling ?? 1) > 0) for (let n = 0; n < 2; n++) { const q = (m.t * 1.3 + i * 0.37 + n * 0.5) % 1; const c = `rgba(230,244,252,${0.8 * (1 - q)})`; const [cx, cy, e] = [x - a / 2 + chance(Math.floor(m.t * 1.3 + i * 0.37 + n * 0.5), i + n) * a, y, 1 + Math.round(q * 4)]; r(g, cx - e, cy, 1, 1, c); r(g, cx + e, cy, 1, 1, c); if (b > 2) r(g, cx - (e >> 1), cy - 1, e, 1, c) }
  })
}
const rainTiles: HTMLCanvasElement[] = []
const tileOfRain = (at: number, S: number): [HTMLCanvasElement, G] => {
  const c = (rainTiles[at] ??= Object.assign(document.createElement('canvas'), { width: S, height: S }))
  const g = c.getContext('2d')!
  g.clearRect(0, 0, S, S)
  return [c, g]
}
/** How many drops, or which moment, each tile shows. */
const shows: string[] = []
/** One layer of rain, that fits together with itself on all sides. */
function rainTile(near: number, n: number, S: number): HTMLCanvasElement {
  if (shows[near] === `${n}`) return rainTiles[near]
  shows[near] = `${n}`
  const [c, g] = tileOfRain(near, S)
  g.fillStyle = near ? 'rgba(214,234,250,0.75)' : 'rgba(150,182,214,0.6)'
  for (let i = near; i < n; i += 2) {
    const down = chance(i, 3) * S
    const [x, y] = [Math.floor((((chance(i) * S - down * 0.16) % S) + S) % S), Math.floor(down)]
    for (const a of [x, x - S]) for (const b of [y, y - S, y + S]) { g.fillRect(a, b, 1, 4 + near * 2); g.fillRect(a + 1, b - 3, 1, 3) }
  }
  return c
}
/** Drops that land, somewhere else five times a second. */
function splashTile(t: number, n: number, S: number): HTMLCanvasElement {
  const now = `${n} ${Math.floor(t * 15)}`
  if (shows[2] === now) return rainTiles[2]
  shows[2] = now
  const [c, g] = tileOfRain(2, S)
  g.fillStyle = 'rgba(226,240,252,0.7)'
  for (let i = 0; i < n; i++) {
    const k = Math.floor(t * 5 + i * 0.31)
    const [x, y] = [1 + Math.floor(chance(k, i) * (S - 2)), 1 + Math.floor(chance(i, k) * (S - 2))]
    g.fillRect(x - 1, y - 1, 1, 1); g.fillRect(x + 1, y - 1, 1, 1); g.fillRect(x, y, 1, 1)
  }
  return c
}
/** Rain outside only, never over the building. `m.falling` 0 to 1 is how hard. Keeping still: none, the puddles tell. */
export function drawRain(g: G, view: View, tier: number, m: Moment): void {
  const n = Math.round(46 * (m.falling ?? 1))
  if (m.still || n <= 0) return
  const f = floorOf(tier)
  const S = 192
  // Everything in it falls equally fast, so a whole layer is one tile that slides. Single drops, or a clip round the building, take many times as long
  const layer = (c: HTMLCanvasElement, dx: number, dy: number) => {
    [dx, dy] = [Math.round(dx % S), Math.round(dy % S)]
    g.translate(dx, dy)
    g.fillStyle = g.createPattern(c, 'repeat')!
    g.beginPath()
    g.rect(view.x - dx, view.y - dy, view.w, view.h)
    g.rect(f.x * T - 7 - dx, f.y * T - WALL_H - 7 - dy, f.w * T + 14, DOOR.y - f.y * T + WALL_H + 7)
    g.fill('evenodd')
    g.translate(-dx, -dy)
  }
  g.save()
  for (const near of [0, 1]) {
    const fall = m.t * (near ? 330 : 250)
    layer(rainTile(near, n, S), -fall * 0.16, fall)
  }
  // Where drops land
  layer(splashTile(m.t, n, S), 0, 0)
  g.restore()
}

/** The ground everything stands on: building, garden, car park and road, where people can walk, and the light. */
import { DOOR_X, floorOf, FRONT, ITEM, sideways, sizeOf, TILE, WORLD, YOU, type Placed } from '../../../shared/office'
import { C, outline, paint } from '../room/art'
import { drawText, fit, fontText, textWidth } from '../room/font'
import { FLOOR_ART, oval, WALL_ART } from './furniture'

export const T = TILE
export { YOU }
export const WW = WORLD.w * T
export const WH = WORLD.h * T
/** How high the back wall is. */
export const WALL_H = 48
/** The middle of the front door, and the line it stands on. */
export const DOOR = { x: DOOR_X * T, y: FRONT * T }
/** Rows of the outside, in pixels. */
export const OUT = { path: 29 * T, park: 31 * T, lane: 34 * T, hedge: 36 * T, walk: 37 * T, road: 38 * T, far: 42 * T, grass: 43 * T }
/** Where the car park meets the road: cars come in on the left and leave on the right. */
export const RAMP_IN = 7 * T
export const RAMP_OUT = 53 * T
const RAMP_W = 3 * T

/** Parking spaces, nearest to the door first; the way to the door stays free. */
export const SPACES: number[] = []
for (let i = 0; i < 11; i++) for (const side of [-1, 1]) SPACES.push(DOOR.x + side * (3 + i * 2) * T)

const rng = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647

/* ---------- Walking ---------- */

export interface Point { x: number; y: number }
export const tileOf = (p: Point): Point => ({ x: Math.floor(p.x / T), y: Math.floor((p.y - 1) / T) })
/** Where feet go on a tile. */
export const spot = (x: number, y: number): Point => ({ x: x * T + T / 2, y: y * T + 13 })

/** More ground around the walkable part, so there's something to see when zoomed out. */
export const PAD = { x: 336, y: 208 }
/** The car park, and the pond in the garden. */
const LOT = { x: 72, w: WW - 144 }
const POND = { x: 88, y: 330, rx: 46, ry: 24 }
const PICNIC = { x: 54, y: 24 }

const TREES: [number, number, number][] = []
{
  const rnd = rng(77)
  const free = (x: number, y: number) => !TREES.some(([a, b]) => Math.abs(a - x) < 3 && Math.abs(b - y) < 3) && Math.hypot((x * T - POND.x) / 70, (y * T - POND.y) / 50) > 1 && !(Math.abs(x - PICNIC.x - 1) < 4 && Math.abs(y - PICNIC.y - 1) < 4)
  for (let i = 0; i < 90; i++) {
    const x = Math.floor(rnd() * 100) - 20
    const y = Math.floor(rnd() * 40) - 12
    if (free(x, y)) TREES.push([x, y, i % 3])
  }
  for (let i = 0; i < 22; i++) { const x = i * 5 - 21 + (i % 2); if (free(x, 45)) TREES.push([x, 45, i % 3]) }
  for (let i = 0; i < 26; i++) { const x = Math.floor(rnd() * 100) - 20; const y = 49 + Math.floor(rnd() * 9); if (free(x, y)) TREES.push([x, y, (i + 1) % 3]) }
  for (const x of [-18, -13, -8, -3, 1, 58, 62, 67, 72, 77]) TREES.push([x, 32 + (Math.abs(x) % 3), Math.abs(x) % 3])
}

/** Tiles nobody can stand on. */
export function blockedMap(items: Placed[], tier: number): Uint8Array<ArrayBuffer> {
  const m = new Uint8Array(WORLD.w * WORLD.h)
  const put = (x: number, y: number, w: number, h: number, v = 1) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (i >= 0 && j >= 0 && i < WORLD.w && j < WORLD.h) m[j * WORLD.w + i] = v }
  const f = floorOf(tier)
  for (const [x, y] of TREES) if (!nearBuilding(x, y, tier)) put(x, y, 1, 1)
  for (let y = 0; y < WORLD.h; y++) for (let x = 0; x < WORLD.w; x++) if (Math.hypot((x * T + 8 - POND.x) / (POND.rx + 6), (y * T + 8 - POND.y) / (POND.ry + 4)) < 1) put(x, y, 1, 1)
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
    else put(p.x, p.y, w, h)
  }
  return m
}

/** The way from one tile to another in straight lines, or null. The goal itself may be blocked (a chair, a sofa). */
export function route(blocked: Uint8Array, from: Point, to: Point): Point[] | null {
  const W = WORLD.w
  const H = WORLD.h
  const start = from.y * W + from.x
  const goal = to.y * W + to.x
  if (start === goal) return []
  // Cost so far for each tile and direction of arrival, so turns can cost extra.
  const best = new Float32Array(W * H).fill(Infinity)
  const came = new Int32Array(W * H).fill(-1)
  const heap: [number, number, number][] = [[0, start, -1]]
  best[start] = 0
  const push = (n: [number, number, number]) => { heap.push(n); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p } }
  const pop = () => { const top = heap[0]; const last = heap.pop()!; if (heap.length) { heap[0] = last; let i = 0; for (;;) { const a = i * 2 + 1; if (a >= heap.length) break; const b = a + 1 < heap.length && heap[a + 1][0] < heap[a][0] ? a + 1 : a; if (heap[i][0] <= heap[b][0]) break; [heap[b], heap[i]] = [heap[i], heap[b]]; i = b } } return top }
  const step = [1, -1, W, -W]
  while (heap.length) {
    const [, at, dir] = pop()
    if (at === goal) break
    for (let d = 0; d < 4; d++) {
      const n = at + step[d]
      if (n < 0 || n >= W * H || (d < 2 && Math.floor(n / W) !== Math.floor(at / W))) continue
      if (blocked[n] && n !== goal) continue
      const cost = best[at] + 1 + (dir >= 0 && dir !== d ? 0.6 : 0)
      if (cost >= best[n]) continue
      best[n] = cost
      came[n] = at
      push([cost + Math.abs((n % W) - to.x) + Math.abs(Math.floor(n / W) - to.y), n, d])
    }
  }
  if (came[goal] < 0) return null
  const path: Point[] = []
  for (let n = goal; n !== start; n = came[n]) path.unshift(spot(n % W, Math.floor(n / W)))
  // Keep only the corners
  return path.filter((p, i) => i === path.length - 1 || !((path[i + 1].x === p.x && (i ? path[i - 1].x : spot(from.x, from.y).x) === p.x) || (path[i + 1].y === p.y && (i ? path[i - 1].y : spot(from.x, from.y).y) === p.y)))
}

/** Where people sit on soft things: [x, y] from the top-left corner of the tiles, for their feet. */
export const SEATS: Record<string, [number, number][]> = { sofa: [[12, 10], [35, 10]], armchair: [[8, 10]], beanbag: [[8, 13]], massage: [[8, 9]], hammock: [[24, 9]], pouf: [[8, 12]], nappod: [[16, 9]] }
/** The same when it faces left. */
const SEATS_LEFT: Record<string, [number, number][]> = { sofa: [[5, 21], [5, 39]], armchair: [[5, 12]] }
/** A place on something, the way it stands, and where whoever sits there looks. */
export function seatOn(p: Placed, slot: number): { x: number; y: number; dir: 'down' | 'up' | 'left' | 'right' } {
  const [x, y] = (sideways(p) ? SEATS_LEFT : SEATS)[p.item][slot]
  return { x: p.x * T + (p.turn === 3 ? T - x : x), y: p.y * T + y, dir: (['down', 'up', 'left', 'right'] as const)[p.turn] ?? 'down' }
}

/* ---------- Painting it ---------- */

const nearBuilding = (x: number, y: number, tier: number): boolean => {
  const f = floorOf(tier)
  return x > f.x - 3 && x < f.x + f.w + 2 && y > f.y - 5 && y < FRONT + 3
}

let treeArt: HTMLCanvasElement[] | null = null
function trees(): HTMLCanvasElement[] {
  return (treeArt ??= [0, 1, 2].map((k) => outline(paint(k === 2 ? 26 : 34, 44, (px) => {
    const w = k === 2 ? 26 : 34
    px(w / 2 - 3, 30, 6, 14, C.wood); px(w / 2 - 3, 30, 2, 14, C.woodL); px(w / 2 + 1, 30, 2, 14, C.woodD)
    if (k === 2) for (let i = 0; i < 4; i++) { const b = 10 + i * 5; px(w / 2 - b / 2, 2 + i * 8, b, 8, '#3f7f52'); px(w / 2 - b / 2, 9 + i * 8, b, 2, '#2c5e3e'); px(w / 2 - b / 2 + 2, 3 + i * 8, b / 2, 1, '#6fae78') }
    else {
      const [a, l, d] = k ? ['#7fae4e', '#a9d070', '#5a8438'] : ['#4f8f4a', '#7fbf6a', '#356b38']
      oval(px, w / 2, 17, 16, 15, d); oval(px, w / 2 - 1, 15, 15, 14, a); oval(px, w / 2 - 5, 10, 8, 7, l); oval(px, w / 2 - 4, 12, 8, 7, a)
      for (let i = 0; i < 9; i++) px(6 + ((i * 11) % 23), 6 + ((i * 7) % 20), 3, 1, i % 2 ? l : d)
      if (k) for (let i = 0; i < 6; i++) px(8 + ((i * 9) % 18), 9 + ((i * 11) % 15), 2, 2, '#f0a03c')
    }
  }))))
}

const lampPosts = [100, 260, 420, 560, 700, 860]

/** Everything flat, painted once for a building with its wallpaper and floor. It reaches PAD further than the world on every side. */
export function makeGround(tier: number, wall: number, floor: number): HTMLCanvasElement {
  const rnd = rng(1234)
  const f = floorOf(tier)
  const X = f.x * T
  const Y = f.y * T
  const W = f.w * T
  const H = f.h * T
  const L = -PAD.x
  const R = WW + PAD.x
  const full = R - L
  const any = () => Math.floor(L + rnd() * full)
  const anyY = () => Math.floor(rnd() * (WH + PAD.y * 2)) - PAD.y
  return paint(full, WH + PAD.y * 2, (px, g) => {
    g.translate(PAD.x, PAD.y)
    // Grass with tufts and flowers
    px(L, -PAD.y, full, WH + PAD.y * 2, '#7fb45a')
    for (let y = -PAD.y; y < WH + PAD.y; y += 16) for (let x = L; x < R; x += 16) if ((x / 16 + y / 16) % 2) px(x, y, 16, 16, '#7bb057')
    for (let i = 0; i < 3400; i++) { const x = any(); const y = anyY(); px(x, y, 1, 2, '#5f9440'); px(x + 2, y + 1, 1, 1, '#98cc70') }
    for (let i = 0; i < 46; i++) {
      // Flowers grow in patches
      const cx = any(); const cy = anyY(); const c = ['#fff6dc', '#f7a9c6', '#f7d94a', '#b79cff', '#e58a8a'][i % 5]
      for (let k = 0; k < 3 + (i % 5); k++) { const x = cx + Math.floor(rnd() * 26) - 13; const y = cy + Math.floor(rnd() * 16) - 8; px(x + 1, y + 2, 1, 2, '#4f8f4a'); px(x, y, 3, 1, c); px(x + 1, y - 1, 1, 3, c); px(x + 1, y, 1, 1, '#d98a2c') }
    }
    // The pond
    oval(px, POND.x, POND.y, POND.rx + 4, POND.ry + 4, '#6b9a4a'); oval(px, POND.x, POND.y, POND.rx + 2, POND.ry + 2, '#c9b078'); oval(px, POND.x, POND.y, POND.rx, POND.ry, '#4a93b8'); oval(px, POND.x - 3, POND.y - 3, POND.rx - 7, POND.ry - 7, '#5fb0cf')
    for (const [x, y, w] of [[-26, -8, 12], [6, 4, 16], [-12, 11, 9], [18, -12, 8]]) px(POND.x + x, POND.y + y, w, 1, '#a8e0f0')
    for (const [x, y] of [[-20, 6], [14, -6], [22, 8]]) { oval(px, POND.x + x, POND.y + y, 5, 3, '#4f8f4a'); px(POND.x + x - 3, POND.y + y - 2, 4, 1, '#86c06a'); px(POND.x + x + 1, POND.y + y - 1, 3, 1, '#4a93b8') }
    px(POND.x + 15, POND.y - 9, 3, 3, '#f7a9c6'); px(POND.x + 16, POND.y - 10, 1, 1, '#fff6dc')
    for (const [x, h] of [[-44, 12], [-41, 15], [-38, 10], [40, 13], [43, 9]]) { px(POND.x + x, POND.y + 10 - h, 1, h, '#4f7a3a'); px(POND.x + x, POND.y + 7 - h, 1, 4, '#7a4a2e') }
    // A picnic table
    const tx = PICNIC.x * T
    const ty = PICNIC.y * T
    px(tx + 2, ty + 28, 46, 4, 'rgba(30,50,20,0.25)')
    for (const y of [2, 25]) { px(tx, ty + y - 1, 48, 6, C.line); px(tx + 1, ty + y, 46, 3, C.woodM); px(tx + 1, ty + y, 46, 1, C.woodH) }
    px(tx + 3, ty + 7, 42, 17, C.line); px(tx + 4, ty + 8, 40, 13, C.woodL); px(tx + 4, ty + 8, 40, 1, C.woodH); for (const y of [12, 16]) px(tx + 4, ty + y, 40, 1, C.woodM); px(tx + 4, ty + 21, 40, 2, C.wood)
    // Pavement in front of the building
    const slabs = (x0: number, x1: number, y0: number, y1: number) => { px(x0, y0, x1 - x0, y1 - y0, '#c9c2b4'); for (let x = x0; x < x1; x += 16) px(x, y0, 1, y1 - y0, '#a89f8e'); for (let y = y0; y < y1; y += 16) { px(x0, y, x1 - x0, 1, '#ddd7ca'); px(x0, Math.min(y + 15, y1 - 1), x1 - x0, 1, '#a89f8e') } }
    slabs(LOT.x, LOT.x + LOT.w, OUT.path, OUT.park)
    px(DOOR.x - 24, DOOR.y + 8, 48, OUT.path - DOOR.y - 8, '#c9c2b4'); for (let x = -24; x < 24; x += 16) px(DOOR.x + x, DOOR.y + 8, 1, 8, '#a89f8e')
    // Car park
    const tar = (x0: number, x1: number, y0: number, y1: number, c: string) => { px(x0, y0, x1 - x0, y1 - y0, c); for (let i = 0; i < ((y1 - y0) * (x1 - x0)) / 90; i++) px(x0 + Math.floor(rnd() * (x1 - x0 - 2)), y0 + Math.floor(rnd() * (y1 - y0)), 2, 1, i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.10)') }
    px(LOT.x - 3, OUT.park - 3, LOT.w + 6, OUT.hedge - OUT.park + 5, '#8f8778'); px(LOT.x - 3, OUT.park - 3, LOT.w + 6, 1, '#b5ad9c')
    tar(LOT.x, LOT.x + LOT.w, OUT.park, OUT.hedge, '#6b6d78')
    for (const x of SPACES) { px(x - 16, OUT.park + 2, 2, 44, '#dfe0e6'); px(x + 15, OUT.park + 2, 2, 44, '#dfe0e6') }
    for (let i = 0; i < 7; i++) px(DOOR.x - 28 + i * 8, OUT.park + 4, 5, 40, 'rgba(255,255,255,0.75)')
    for (const x of [DOOR.x - 190, DOOR.x + 170]) { px(x, OUT.lane + 15, 14, 2, 'rgba(255,255,255,0.45)'); for (let i = 0; i < 4; i++) px(x + 14 + i, OUT.lane + 12 + i, 1, 8 - i * 2, 'rgba(255,255,255,0.45)') }
    // The road
    slabs(L, R, OUT.walk, OUT.road)
    tar(L, R, OUT.road, OUT.far, '#5b5d68')
    slabs(L, R, OUT.far, OUT.grass)
    px(L, OUT.road, full, 2, '#d8d2c4'); px(L, OUT.far - 2, full, 2, '#d8d2c4')
    for (let x = L; x < R; x += 34) px(x, OUT.road + 31, 18, 2, '#f0e6c8')
    for (const x of [RAMP_IN, RAMP_OUT]) { px(x - RAMP_W / 2, OUT.hedge, RAMP_W, OUT.road - OUT.hedge + 2, '#63656f'); px(x - RAMP_W / 2, OUT.hedge + 2, 2, OUT.road - OUT.hedge - 2, '#8f8778'); px(x + RAMP_W / 2 - 2, OUT.hedge + 2, 2, OUT.road - OUT.hedge - 2, '#8f8778') }
    for (const [x, up] of [[RAMP_IN, 1], [RAMP_OUT, 0]]) { px(x - 1, OUT.hedge + 4, 2, 16, '#f0e6c8'); for (let i = 0; i < 4; i++) px(x - 1 - i, up ? OUT.hedge + 4 + i : OUT.hedge + 19 - i, 2 + i * 2, 1, '#f0e6c8') }
    // A hedge with gaps for the ramps
    for (let x = L; x < R; x += 12) {
      if (Math.abs(x + 6 - RAMP_IN) < RAMP_W / 2 + 6 || Math.abs(x + 6 - RAMP_OUT) < RAMP_W / 2 + 6) continue
      px(x, OUT.hedge + 1, 12, 14, '#3f7a42'); px(x, OUT.hedge + 1, 12, 2, '#79b45e'); px(x, OUT.hedge + 13, 12, 2, '#2c5a34'); px(x + 3, OUT.hedge + 5, 3, 1, '#5f9a4e'); px(x + 8, OUT.hedge + 8, 2, 1, '#5f9a4e'); px(x + 11, OUT.hedge + 3, 1, 10, '#356b38')
    }
    // Trees and bushes
    for (const [x, y, k] of [...TREES].sort((a, b) => a[1] - b[1])) {
      if (nearBuilding(x, y, tier) || nearBuilding(x + 1, y, tier)) continue
      const t = trees()[k]
      px(x * T + 8 - 11, y * T + 12, 22, 4, 'rgba(30,50,20,0.3)'); px(x * T + 8 - 8, y * T + 11, 16, 6, 'rgba(30,50,20,0.2)')
      g.drawImage(t, x * T + 8 - t.width / 2, y * T + 15 - t.height)
    }
    // Shadow of the building, then its walls
    px(X - 8, Y - WALL_H - 4, W + 24, H + WALL_H + 16, 'rgba(30,40,20,0.22)')
    px(X - 7, Y - WALL_H - 7, W + 14, H + WALL_H + 15, '#2b1410')
    px(X - 5, Y - WALL_H - 5, W + 10, 3, '#5a3626'); px(X - 6, Y - WALL_H - 6, W + 12, 1, '#7a4a34')
    const clip = (x: number, y: number, w: number, h: number, draw: () => void) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); draw(); g.restore() }
    clip(X, Y - WALL_H, W, WALL_H, () => WALL_ART[wall]?.(px, X, Y - WALL_H, W, WALL_H, rnd))
    px(X, Y - WALL_H, W, 2, 'rgba(0,0,0,0.28)')
    clip(X, Y, W, H, () => FLOOR_ART[floor]?.(px, X, Y, W, H, rnd))
    px(X, Y, W, 3, 'rgba(60,25,10,0.28)'); px(X, Y + 3, W, 2, 'rgba(60,25,10,0.13)'); px(X, Y, 3, H, 'rgba(60,25,10,0.14)')
    // The way in
    px(DOOR.x - 16, DOOR.y - 2, 32, 12, '#8a7a68'); px(DOOR.x - 14, DOOR.y, 28, 8, '#6d7a3e'); px(DOOR.x - 13, DOOR.y + 1, 26, 6, '#8c9a52'); for (let i = -11; i < 12; i += 4) px(DOOR.x + i, DOOR.y + 2, 2, 4, '#a7b46a')
  })
}

/** The front wall, cut low so we can look in, with bushes along it; drawn in front of the people inside. */
export function makeFront(tier: number): { img: HTMLCanvasElement; x: number; y: number } {
  const f = floorOf(tier)
  const X = f.x * T - 7
  const W = f.w * T + 14
  const img = paint(W, 21, (px) => {
    const part = (a: number, b: number) => {
      px(a, 0, b - a, 14, '#2b1410'); px(a + 1, 1, b - a - 2, 4, '#5a3626'); px(a + 1, 1, b - a - 2, 1, '#7a4a34')
      px(a + 1, 6, b - a - 2, 7, '#b0604a')
      for (let j = 0; j < 7; j += 3) { px(a + 1, 6 + j, b - a - 2, 1, '#8f4a38'); for (let i = a + 1 + (j % 2 ? 4 : 0); i < b - 2; i += 8) px(i, 6 + j, 1, 3, '#8f4a38') }
      px(a + 1, 6, b - a - 2, 1, 'rgba(255,210,180,0.3)')
      // Bushes with flowers
      for (let x = a + 3, i = 0; x < b - 13; x += 13, i++) {
        const h = 9 + (i % 3)
        px(x, 20 - h, 12, h, C.line); px(x + 1, 21 - h, 10, h - 2, '#4f8f4a'); px(x + 2, 21 - h, 7, 1, '#93cc7c'); px(x + 2, 22 - h, 3, 1, '#86c06a'); px(x + 1, 18, 10, 1, '#336b38'); px(x + 10, 22 - h, 1, h - 4, '#336b38')
        const c = ['#e58a8a', '#f7d94a', '#fff6dc', '#b79cff', '#f7a9c6'][(i * 3) % 5]
        for (const [fx, fy] of [[3, 3], [7, 2], [5, 5]]) { px(x + fx, 20 - h + fy, 2, 2, c); px(x + fx, 20 - h + fy, 1, 1, '#ffffff') }
      }
    }
    part(0, DOOR.x - X - 16)
    part(DOOR.x - X + 16, W)
  })
  return { img, x: X, y: DOOR.y - 4 }
}

/** Two panes of glass that slide apart, `open` from 0 to 1. */
export function drawDoor(g: CanvasRenderingContext2D, open: number): void {
  const r = (x: number, y: number, w: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h) }
  const top = DOOR.y - 32
  const w = 15 - Math.round(open * 12)
  for (const side of [-1, 1]) {
    const x = side < 0 ? DOOR.x - 15 : DOOR.x + 15 - w
    r(x, top + 4, w, 37, 'rgba(180,225,240,0.30)')
    r(x, top + 4, w, 1, '#d5dce3'); r(x, top + 40, w, 1, '#8a949e'); r(side < 0 ? x + w - 1 : x, top + 4, 1, 37, '#d5dce3')
    if (w > 6) r(side < 0 ? x + w - 4 : x + 3, top + 20, 1, 7, '#8d6420')
  }
  for (const x of [DOOR.x - 18, DOOR.x + 15]) { r(x, top, 3, 42, C.line); r(x + 1, top + 1, 1, 40, '#8f5330') }
  r(DOOR.x - 18, top, 36, 4, C.line)
  r(DOOR.x - 17, top + 1, 34, 2, '#8f5330')
}

/** The studio's name on a board by the path. */
export function drawSign(g: CanvasRenderingContext2D, name: string): void {
  const r = (x: number, y: number, w: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h) }
  const s = fit(fontText(name), 110)
  const w = Math.max(40, textWidth(s) + 14)
  const x = DOOR.x - 34 - w
  const y = OUT.path - 16
  for (const a of [x + 6, x + w - 9]) { r(a, y + 14, 3, 14, C.line); r(a + 1, y + 14, 1, 13, C.woodL) }
  r(x - 1, y - 1, w + 2, 18, C.line); r(x, y, w, 16, C.woodM); r(x, y, w, 1, C.woodH); r(x, y + 15, w, 1, C.woodD); r(x + 2, y + 2, w - 4, 12, C.paper)
  drawText(g, s, x + (w - textWidth(s)) / 2, y + 5, C.ink)
}

export function drawLampPost(g: CanvasRenderingContext2D, x: number, y: number, on: boolean): void {
  const r = (a: number, b: number, w: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(a, b, w, h) }
  r(x - 1, y - 40, 3, 40, C.line); r(x, y - 40, 1, 40, '#6b737d'); r(x - 3, y - 2, 7, 3, C.line)
  r(x - 4, y - 48, 9, 9, C.line); r(x - 3, y - 47, 7, 7, on ? '#fff2a8' : '#c4c9b0'); r(x - 5, y - 49, 11, 2, C.line)
}
export { lampPosts }

/* ---------- Light ---------- */

export interface Lamp { x: number; y: number; r: number; /** 0 to 1. */ a: number; /** The walls keep it in. */ inside?: boolean }

/** 0 by day, 1 at night, with an hour and a half of dusk and dawn. */
export function darkness(d: Date): number {
  const hour = d.getHours() + d.getMinutes() / 60
  const k = hour < 12 ? (7.5 - hour) / 1.5 : (hour - 17.5) / 2
  return Math.max(0, Math.min(1, k))
}

const SMALL = 4
let nightMap: HTMLCanvasElement | null = null
/**
 * Lay the night over a part of the world, except around the lamps. Worked out at a quarter of the size, which also makes
 * the edges soft. `inside`: how bright the building is kept.
 */
export function drawNight(g: CanvasRenderingContext2D, view: { x: number; y: number; w: number; h: number }, dark: number, lamps: Lamp[], tier: number, inside: number): void {
  if (dark <= 0) return
  const w = Math.ceil(view.w / SMALL) + 1
  const h = Math.ceil(view.h / SMALL) + 1
  nightMap ??= document.createElement('canvas')
  if (nightMap.width !== w || nightMap.height !== h) { nightMap.width = w; nightMap.height = h }
  const n = nightMap.getContext('2d')!
  n.globalCompositeOperation = 'source-over'
  n.clearRect(0, 0, w, h)
  n.fillStyle = `rgba(18,16,64,${0.62 * dark})`
  n.fillRect(0, 0, w, h)
  n.globalCompositeOperation = 'destination-out'
  const f = floorOf(tier)
  n.fillStyle = `rgba(0,0,0,${inside})`
  n.fillRect((f.x * T - view.x) / SMALL, (f.y * T - WALL_H - view.y) / SMALL, (f.w * T) / SMALL, (f.h * T + WALL_H) / SMALL)
  const walls = new Path2D()
  walls.rect((f.x * T - view.x) / SMALL, (f.y * T - WALL_H - view.y) / SMALL, (f.w * T) / SMALL, (f.h * T + WALL_H) / SMALL)
  for (const l of lamps) {
    const x = (l.x - view.x) / SMALL
    const y = (l.y - view.y) / SMALL
    const r = l.r / SMALL
    if (x + r < 0 || y + r < 0 || x - r > w || y - r > h) continue
    const gr = n.createRadialGradient(x, y, 0, x, y, r)
    gr.addColorStop(0, `rgba(0,0,0,${l.a})`)
    gr.addColorStop(1, 'rgba(0,0,0,0)')
    n.fillStyle = gr
    if (l.inside) { n.save(); n.clip(walls) }
    n.fillRect(x - r, y - r, r * 2, r * 2)
    if (l.inside) n.restore()
  }
  g.imageSmoothingEnabled = true
  g.drawImage(nightMap, view.x, view.y, w * SMALL, h * SMALL)
  g.imageSmoothingEnabled = false
}

export { floorOf as floorOfTier }

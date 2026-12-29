/** The ground everything stands on: building, garden, car park and road, where people can walk, and the light. */
import { DOOR_X, floorOf, FRONT, sideways, sizeOf, TILE, WORLD, YOU, type Placed } from '../../../shared/office'
import { actOf, blockedMap, familyOf, PICNIC, placeOf, POND, SPACES, treesOf, type Signs } from '../../../shared/plot'
import { C, outline, paint } from '../room/art'
import { FLOOR_ART, nudgeOf, oval, setWalls, WALL_ART } from './furniture'

export const T = TILE
export { blockedMap, SPACES, YOU }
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

const rng = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647

/* ---------- Walking ---------- */

export interface Point { x: number; y: number }
export const tileOf = (p: Point): Point => ({ x: Math.floor(p.x / T), y: Math.floor((p.y - 1) / T) })
/** Where feet go on a tile. */
export const spot = (x: number, y: number): Point => ({ x: x * T + T / 2, y: y * T + 13 })

/** More ground around the walkable part, so there's something to see when zoomed out. */
export const PAD = { x: 336, y: 208 }
/** The car park. */
export const LOT = { x: 72, w: WW - 144 }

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

/** [x, y] from the top-left corner of the tiles, for their feet. 'up': with their back to us. 'behind': what they sit at is in front of them. */
type Seat = [x: number, y: number, how?: 'up' | 'behind']
/** Where people sit on soft things. */
export const SEATS: Record<string, Seat[]> = { sofa: [[12, 10], [35, 10]], armchair: [[8, 10]], beanbag: [[8, 13]], massage: [[8, 9]], hammock: [[24, 9]], pouf: [[8, 12]], nappod: [[16, 9]],
  // From the catalogue: those that aren't as wide as what they're used like
  loveseat: [[9, 10], [23, 10]], bench: [[9, 11], [23, 11]], barstool: [[8, 9]], swing: [[16, 9]], nook: [[16, 24]], canopybed: [[24, 20]], gardenbench: [[9, 11], [23, 11]], gardenswing: [[15, 10], [33, 10]], hottub: [[10, 19], [22, 19]],
  bistro: [[5, 9], [27, 9]], gardentable: [[12, -1], [36, 27, 'up'], [36, -1], [12, 27, 'up']], drums: [[16, 8, 'behind']] }
/** The same when it faces left. */
const SEATS_LEFT: Record<string, Seat[]> = { sofa: [[5, 21], [5, 39]], armchair: [[5, 12]], loveseat: [[5, 15], [5, 28]], bench: [[5, 13], [5, 26]], gardenbench: [[5, 13], [5, 26]] }
/** And turned away: so high that the head shows above the back. */
const SEATS_AWAY: Record<string, Seat[]> = { sofa: [[12, 1], [35, 1]], couch: [[12, 1], [35, 1]], loveseat: [[9, 1], [23, 1]], bench: [[9, 3], [23, 3]], armchair: [[8, 1]], easychair: [[8, -3]], rocker: [[8, -3]], throne: [[8, -17]], gardenbench: [[9, 1], [23, 1]] }
const seatsIn = (of: Record<string, Seat[]>, item: string): Seat[] | undefined => of[familyOf(item)] ?? of[actOf(item)]
/** The seats of something, or none. */
export const seatsOf = (item: string): Seat[] | undefined => seatsIn(SEATS, item)
/** A place on something, the way it stands, where whoever sits there looks, and whether it's in front of them. */
export function seatOn(p: Placed, slot: number): { x: number; y: number; dir: 'down' | 'up' | 'left' | 'right'; behind: boolean } {
  const [x, y, how] = ((p.turn === 1 && SEATS_AWAY[familyOf(p.item)]) || seatsIn(sideways(p) ? SEATS_LEFT : SEATS, p.item)!)[slot]
  return { x: p.x * T + (p.turn === 3 ? T - x : x) + nudgeOf(p), y: p.y * T + y, dir: how === 'up' ? how : (['down', 'up', 'left', 'right'] as const)[p.turn] ?? 'down', behind: p.turn === 1 || how === 'behind' }
}

/* ---------- Painting it ---------- */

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

/**
 * Everything flat, painted once for a building with its wallpaper and floor. It reaches PAD further than the world on every
 * side. Trees and the hedge make room for `items` and for a sign by the road.
 */
export function makeGround(tier: number, wall: number, floor: number, items: Placed[] = [], signs?: Signs): HTMLCanvasElement {
  const rnd = rng(1234)
  const f = floorOf(tier)
  const X = f.x * T
  const Y = f.y * T
  setWalls(X, X + f.w * T)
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
    // A hedge with gaps for the ramps, and for what stands in it
    const hedge = items.filter((p) => p.y === OUT.hedge / T && placeOf(p.item) === 'parking')
    for (let x = L; x < R; x += 12) {
      if (hedge.some((p) => x < (p.x + sizeOf(p).w) * T && x + 12 > p.x * T)) continue
      if (Math.abs(x + 6 - RAMP_IN) < RAMP_W / 2 + 6 || Math.abs(x + 6 - RAMP_OUT) < RAMP_W / 2 + 6) continue
      px(x, OUT.hedge + 1, 12, 14, '#3f7a42'); px(x, OUT.hedge + 1, 12, 2, '#79b45e'); px(x, OUT.hedge + 13, 12, 2, '#2c5a34'); px(x + 3, OUT.hedge + 5, 3, 1, '#5f9a4e'); px(x + 8, OUT.hedge + 8, 2, 1, '#5f9a4e'); px(x + 11, OUT.hedge + 3, 1, 10, '#356b38')
    }
    // Trees and bushes
    for (const [x, y, k] of treesOf(items, tier, signs).sort((a, b) => a[1] - b[1])) {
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
 * the edges soft. `inside`: how bright the building is kept. `rooms`: parts of it whose light is on (k 1) or off (0).
 */
export function drawNight(g: CanvasRenderingContext2D, view: { x: number; y: number; w: number; h: number }, dark: number, lamps: Lamp[], tier: number, inside: number, rooms: { x: number; y: number; w: number; h: number; k: number }[] = []): void {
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
  if (rooms.every((z) => z.k > 0.99)) n.fillRect((f.x * T - view.x) / SMALL, (f.y * T - WALL_H - view.y) / SMALL, (f.w * T) / SMALL, (f.h * T + WALL_H) / SMALL)
  else for (const z of rooms) {
    // The top ones light the wall behind them as well.
    const up = z.y === f.y ? WALL_H : 0
    n.fillStyle = `rgba(0,0,0,${inside * (0.18 + 0.82 * Math.max(0, z.k))})`
    n.fillRect((z.x * T - view.x) / SMALL, (z.y * T - up - view.y) / SMALL, (z.w * T) / SMALL, (z.h * T + up) / SMALL)
  }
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

/** Everything that can stand, hang or lie in the office, drawn in code. Tiles are 16 pixels. */
import { ITEM, sideways, sizeOf, type Placed } from '../../../shared/office'
import { placeOf } from '../../../shared/plot'
import { C, outline, paint, type Px } from '../room/art'
import { craftedArt, craftedParts } from './crafted'
import { MORE_ART, MORE_FLOORS, MORE_WALLS } from './furniture-more'
import { Limited } from './limited'
import { RACK_ART } from './rack'

/** Normal, light, dark. */
type Shade = [string, string, string]
const s3 = (s: string) => s.split(' ') as Shade
const CLOTH = ['#a8434a #cf6a68 #7a2f3a', '#3f8f8a #62b5ac #2b6765', '#d8a13c #f0c75e #a87820', '#3f5a8c #5b79ae #2c4070', '#7d4f94 #a072b6 #5b3670', '#6f9a5c #93bd7c #4d7040',
  // More of them only for the main colour of something; the second colours count to six, so old things look as they did.
  '#d98aa0 #f2b4c2 #a85f76', '#4a4d58 #6c7080 #30323c', '#e4dac6 #faf4e6 #bcae92', '#c9703c #e6965e #964e26'].map(s3)
const WOOD: Shade[] = ['#ad6a3c #cf8f54 #8f5330', '#6b3a22 #8f5330 #4b2517', '#e8e2d4 #ffffff #b9b19c', '#3a3d4a #5c6172 #262833', '#a34f3a #c96f52 #7a3628'].map(s3)
const POTS: Shade[] = ['#b9603c #eea874 #8d4329', '#e8e2d4 #ffffff #b9b19c', '#3f6ea8 #6f9cd6 #2a4a78', '#d8a13c #f3d27a #a87820'].map(s3)
const LEAF: Shade = ['#4f8f4a', '#86c06a', '#336b38']
const METAL: Shade = ['#9aa3ad', '#d5dce3', '#6b737d']
const FELT = ['#2f7d5b #45a077 #215a41', '#3f6ea8 #6494cc #2c4f7e', '#a83f39 #cf6a58 #7a2a2a'].map(s3)

const box = (px: Px, x: number, y: number, w: number, h: number, [c, l, d]: Shade): void => {
  px(x, y, w, h, c)
  px(x, y, w, 1, l)
  px(x, y + h - 1, w, 1, d)
  px(x + w - 1, y + 1, 1, h - 2, d)
}
const grain = (px: Px, x: number, y: number, w: number, h: number, [, l, d]: Shade): void => {
  for (let i = 0; i < (w * h) / 60; i++) px(x + 2 + ((i * 17) % Math.max(1, w - 8)), y + 2 + ((i * 7) % Math.max(1, h - 4)), 5, 1, i % 2 ? d : l)
}
const leaf = (px: Px, x: number, y: number, w: number, h: number): void => { px(x, y, w, h, LEAF[0]); px(x, y, w, 1, LEAF[1]); px(x + w - 1, y + 1, 1, h - 1, LEAF[2]) }
const oval = (px: Px, cx: number, cy: number, rx: number, ry: number, c: string): void => {
  for (let y = -ry; y <= ry; y++) {
    const w = Math.floor(rx * Math.sqrt(1 - (y * y) / (ry * ry)))
    if (w > 0) px(cx - w, cy + y, w * 2, 1, c)
  }
}
const BOOKS = ['#a83f39', '#3f6ea8', '#4f8f4a', '#d8a13c', '#7d4f94', '#c96442', '#3f8f8a', '#e0d3b0', '#5b3a6b']
const books = (px: Px, x: number, y: number, w: number, h: number, seed: number): void => {
  let n = seed
  for (let i = 0; i < w - 1;) {
    const bw = Math.min(w - i, 2 + ((n * 5 + seed) % 3))
    const bh = h - 2 - ((n * 7) % 4)
    if ((n + seed) % 9 !== 7) {
      const c = BOOKS[(n * 4 + seed) % BOOKS.length]
      px(x + i, y + h - bh, bw, bh, c)
      px(x + i, y + h - bh, 1, bh, 'rgba(255,255,255,0.28)')
      px(x + i + bw - 1, y + h - bh, 1, bh, 'rgba(0,0,0,0.22)')
    }
    i += bw
    n++
  }
}

export interface Art {
  /** Size of the drawing; its bottom middle goes on the bottom middle of the tiles. */
  w: number
  h: number
  draw: (px: Px, tint: number, turn: number, g: CanvasRenderingContext2D) => void
  /** Pixels between it and the front edge of its tiles. */
  up?: number
  /** No dark outline around it. */
  bare?: true
  /** A quarter turn from this, or facing left. Facing right is the same mirrored. */
  side?: Art
}

/** The job board hangs between two posts and turns over in the middle. Its panel's corner in the picture, and its size. */
export const BOARD_AT = { x: 5, y: 0, w: 36, h: 32 }
/** What stays where it is: the posts, what the panel turns on, and the drawer below. */
export function boardFrame(px: Px): void {
  for (const x of [0, 43]) { box(px, x, 0, 3, 46, [C.woodM, C.woodH, C.woodD]); px(x, 1, 1, 44, C.woodL); px(x - (x ? 2 : 0), 44, 5, 2, C.woodD) }
  for (const x of [2, 41]) { px(x, 14, 3, 4, METAL[2]); px(x, 14, 3, 1, METAL[1]); px(x, 15, 3, 1, METAL[0]) }
  box(px, 3, 35, 40, 9, [C.wood, C.woodL, C.woodD])
  drawerFront(px, 0, 0, 0)
}
/** The front of the drawer, pulled out by `out` pixels. */
export function drawerFront(px: Px, x: number, y: number, out: number): void {
  if (out) { px(x + 5, y + 36, 36, out + 1, '#2b1410'); for (let i = 0; i < 6; i++) px(x + 8 + i * 5, y + 36 + (i % 2), 4, out, i % 2 ? C.paperL : '#e2d3ac') }
  box(px, x + 5, y + 36 + out, 36, 7, [C.woodL, C.woodH, C.wood])
  px(x + 19, y + 38 + out, 8, 3, C.paperL); px(x + 20, y + 39 + out, 5, 1, '#9c8a68')
  for (const k of [11, 33]) { px(x + k, y + 39 + out, 3, 1, METAL[1]); px(x + k, y + 40 + out, 3, 1, METAL[2]) }
}
/** One side of the panel: cork for the jobs, cloth for the awards. */
export function boardPanel(px: Px, x: number, y: number, side: 'jobs' | 'awards'): void {
  box(px, x, y, 36, 32, [C.woodL, C.woodH, C.wood])
  if (side === 'awards') { px(x + 1, y + 1, 34, 30, '#6e2b3a'); px(x + 1, y + 1, 34, 1, '#4e1c28'); px(x + 1, y + 30, 34, 1, '#8f4152'); return }
  px(x + 1, y + 1, 34, 30, '#c49a62')
  px(x + 1, y + 1, 34, 1, '#9c7640')
  for (let i = 0; i < 26; i++) px(x + 2 + ((i * 13) % 32), y + 3 + ((i * 7) % 27), 1, 1, '#b08650')
}

/** Hanging on the wall: `up` is then the distance from the floor. */
export const ART: Record<string, Art> = {
  board: { w: 46, h: 46, up: 2, draw: (px) => { boardFrame(px); boardPanel(px, BOARD_AT.x, BOARD_AT.y, 'jobs') } },
  books: { w: 30, h: 46, up: 1, draw: (px, t) => {
    const w = WOOD[[0, 1, 2][t] ?? 0]
    box(px, 0, 0, 30, 46, w)
    px(0, 0, 30, 2, w[1])
    for (let r = 0; r < 3; r++) { const y = 4 + r * 13; px(2, y, 26, 11, '#351810'); books(px, 3, y, 24, 11, r * 5 + t * 3 + 1); px(2, y + 11, 26, 2, w[1]) }
    px(2, 43, 26, 2, w[2])
  } },
  cabinet: { w: 14, h: 27, up: 1, draw: (px, t) => {
    const c = ([METAL, s3('#4f8f8a #7cb8b0 #356563'), s3('#c96442 #e58660 #9d4530')] as Shade[])[t] ?? METAL
    box(px, 0, 0, 14, 27, c)
    for (const y of [3, 11, 19]) { px(1, y, 12, 7, c[0]); px(1, y, 12, 1, c[1]); px(1, y + 6, 12, 1, c[2]); px(5, y + 2, 4, 1, c[2]); px(5, y + 3, 4, 1, '#ffffff') }
  } },
  printer: { w: 15, h: 25, up: 1, draw: (px) => {
    box(px, 1, 13, 13, 12, WOOD[0])
    px(3, 16, 9, 6, C.woodD)
    px(3, 0, 9, 3, C.paperL)
    box(px, 0, 3, 15, 11, ['#cfc8bb', '#f0ebdf', '#9d9587'])
    px(2, 9, 11, 2, '#3a3636')
    px(11, 5, 2, 1, '#5fd38a')
    px(2, 5, 5, 1, '#8c8577')
  } },
  server: { w: 15, h: 42, up: 1, draw: (px) => {
    box(px, 0, 0, 15, 42, ['#30333f', '#565b6d', '#1c1e27'])
    for (let y = 3; y < 38; y += 5) { px(2, y, 11, 4, '#191b23'); px(2, y, 11, 1, '#454a5a'); for (let x = 8; x < 12; x += 2) px(x, y + 2, 1, 1, '#2f3340') }
  } },
  network: RACK_ART[0],
  meeting: { w: 62, h: 34, up: 3, draw: (px, t) => {
    const w = WOOD[[0, 1, 2][t] ?? 0]
    for (const x of [7, 51]) px(x, 22, 4, 12, w[2])
    px(2, 2, 58, 18, w[0]); px(0, 4, 62, 14, w[0]); px(2, 2, 58, 1, w[1]); px(0, 4, 1, 14, w[1])
    grain(px, 3, 4, 56, 13, w)
    px(0, 18, 62, 3, w[2]); px(2, 20, 58, 2, w[2])
    for (const [x, y] of [[8, 5], [26, 4], [44, 6], [14, 12], [36, 12]]) { px(x, y, 8, 5, C.paperL); px(x + 1, y + 1, 5, 1, '#b9a98c'); px(x + 1, y + 3, 4, 1, '#b9a98c') }
    px(24, 11, 4, 4, '#f7f3ea'); px(25, 11, 2, 1, '#6b3a22')
  }, side: { w: 32, h: 66, up: 1, draw: (px, t) => {
    const w = WOOD[[0, 1, 2][t] ?? 0]
    for (const x of [4, 24]) px(x, 52, 4, 14, w[2])
    px(2, 0, 28, 52, w[0]); px(0, 2, 32, 48, w[0]); px(2, 0, 28, 1, w[1]); px(0, 2, 1, 48, w[1])
    grain(px, 2, 3, 27, 46, w)
    px(0, 50, 32, 3, w[2]); px(2, 52, 28, 2, w[2])
    for (const [x, y] of [[4, 5], [18, 11], [5, 21], [18, 30], [6, 39]]) { px(x, y, 8, 6, C.paperL); px(x + 1, y + 1, 5, 1, '#b9a98c'); px(x + 1, y + 3, 4, 1, '#b9a98c') }
    px(22, 21, 4, 4, '#f7f3ea'); px(23, 21, 2, 1, '#6b3a22')
  } } },
  easel: { w: 18, h: 34, up: 1, draw: (px) => {
    for (let i = 0; i < 18; i++) { px(4 - Math.floor(i / 6), 16 + i, 2, 1, C.wood); px(12 + Math.floor(i / 6), 16 + i, 2, 1, C.woodD) }
    px(8, 0, 2, 32, C.woodD)
    box(px, 1, 4, 16, 14, [C.paperL, '#ffffff', C.paperD])
    px(2, 5, 14, 5, '#7cc4ea'); px(2, 10, 14, 4, '#5fa04e'); px(4, 8, 5, 4, '#6a4a6b'); px(5, 7, 3, 1, '#6a4a6b'); px(11, 6, 3, 3, '#fff2a8'); px(2, 14, 14, 3, '#3f6ea8'); px(5, 15, 5, 1, '#a8d8e8')
    px(0, 18, 18, 2, C.woodL)
  } },
  printer3d: { w: 16, h: 30, up: 1, draw: (px) => {
    box(px, 1, 19, 14, 11, WOOD[3])
    px(3, 22, 10, 5, '#262833')
    box(px, 0, 0, 16, 20, ['#3a3d4a', '#686e80', '#22242e'])
    px(2, 3, 12, 13, '#15171f')
    px(2, 14, 12, 2, '#8a92a5')
    px(12, 17, 2, 1, '#5fd38a')
  } },
  coffee: { w: 16, h: 40, up: 1, draw: (px) => {
    box(px, 0, 20, 16, 20, WOOD[0])
    px(0, 19, 16, 3, '#e8e2d4'); px(0, 19, 16, 1, '#ffffff')
    px(2, 25, 12, 12, C.wood); px(7, 28, 2, 4, C.woodH)
    box(px, 1, 1, 14, 19, ['#a83f39', '#d86a5e', '#762a28'])
    px(2, 0, 5, 2, '#5a3423'); px(8, 0, 5, 2, '#5a3423')
    px(3, 4, 10, 4, '#2a1a1a'); px(4, 5, 3, 1, '#ffb35c'); px(9, 5, 2, 2, '#d5dce3')
    px(3, 10, 10, 8, '#30303a'); px(6, 10, 4, 2, '#d5dce3'); px(6, 14, 4, 4, '#f7f3ea'); px(10, 15, 1, 2, '#f7f3ea'); px(3, 18, 10, 1, '#9aa3ad')
  } },
  cooler: { w: 12, h: 36, up: 1, draw: (px) => {
    px(2, 0, 8, 12, '#8fd0ee'); px(1, 3, 10, 8, '#8fd0ee'); px(2, 1, 2, 9, '#d8f4ff'); px(9, 3, 1, 8, '#5fa8cc'); px(1, 6, 10, 1, '#b8e6f8')
    box(px, 0, 12, 12, 24, ['#e8ecf0', '#ffffff', '#b7c0ca'])
    px(2, 15, 8, 7, '#c7d0d8'); px(3, 16, 2, 3, '#3f8fd0'); px(7, 16, 2, 3, '#d05a4a'); px(3, 21, 6, 1, '#8a949e')
    px(2, 27, 8, 6, '#d5dce3')
  } },
  fridge: { w: 15, h: 40, up: 1, draw: (px, t) => {
    const c = ([s3('#f0ece0 #ffffff #c4bda8'), s3('#a83f39 #d86a5e #762a28'), s3('#7cb8b0 #a8dcd2 #4f8f8a'), METAL] as Shade[])[t] ?? METAL
    box(px, 0, 0, 15, 40, c)
    px(0, 13, 15, 1, c[2]); px(0, 14, 15, 1, c[1])
    px(2, 5, 1, 6, '#6b737d'); px(2, 18, 1, 9, '#6b737d')
    px(8, 4, 3, 3, '#f0c75e'); px(9, 18, 4, 5, C.paperL); px(10, 17, 1, 1, '#c0392b'); px(10, 20, 2, 1, '#8c7b5b'); px(6, 25, 2, 2, '#5fa04e')
  } },
  vending: { w: 16, h: 42, up: 1, draw: (px, t) => {
    const c = ([s3('#c0453c #e5736a #8a2c2a'), s3('#3f6ea8 #6f9cd6 #2a4a78'), s3('#4f8f4a #79b86a #33632f')] as Shade[])[t] ?? METAL
    box(px, 0, 0, 16, 42, c)
    px(2, 2, 12, 4, '#fff6dc'); px(3, 3, 7, 1, c[2]); px(3, 4, 9, 1, c[0])
    px(2, 8, 9, 23, '#1c2030')
    const pop = ['#f0c75e', '#e5736a', '#8fd3ff', '#7fbf5e', '#f7a9c6', '#ffb35c']
    for (let r = 0; r < 4; r++) { for (let i = 0; i < 3; i++) px(3 + i * 3, 9 + r * 6, 2, 3, pop[(r * 3 + i * 2 + t) % 6]); px(2, 12 + r * 6, 9, 1, '#4a5068') }
    px(12, 12, 2, 4, '#30303a'); px(12, 13, 2, 1, '#6cf0c0'); px(12, 18, 2, 5, '#9aa3ad')
    px(3, 34, 9, 4, '#15171f'); px(3, 34, 9, 1, c[2])
  } },
  counter: { w: 47, h: 30, up: 1, draw: (px, t) => {
    const w = WOOD[[0, 2, 3][t] ?? 0]
    box(px, 0, 12, 47, 18, w)
    px(0, 10, 47, 4, '#d5dce3'); px(0, 10, 47, 1, '#ffffff'); px(0, 13, 47, 1, '#8a949e')
    for (const x of [2, 17, 32]) { px(x, 16, 13, 12, w[0]); px(x, 16, 13, 1, w[1]); px(x, 27, 13, 1, w[2]); px(x + 5, 18, 3, 1, w[2]) }
    // Sink, kettle, toaster and a cake
    px(17, 10, 13, 2, '#8a949e'); px(18, 11, 11, 1, '#5b6470'); px(23, 4, 1, 6, '#9aa3ad'); px(23, 4, 4, 1, '#d5dce3'); px(26, 5, 1, 2, '#9aa3ad')
    px(3, 4, 7, 7, '#c0453c'); px(3, 4, 7, 1, '#e5736a'); px(4, 2, 5, 2, '#8a2c2a'); px(10, 5, 2, 1, '#8a2c2a'); px(2, 5, 1, 4, '#30303a')
    px(35, 5, 9, 6, '#d5dce3'); px(35, 5, 9, 1, '#ffffff'); px(37, 3, 2, 3, '#cf8f54'); px(40, 3, 2, 3, '#cf8f54'); px(43, 7, 1, 2, '#30303a')
  } },
  table: { w: 32, h: 32, up: 1, draw: (px, t) => {
    const w = WOOD[[0, 2, 4][t] ?? 0]
    px(14, 14, 4, 14, w[2]); px(9, 27, 14, 3, w[2])
    oval(px, 16, 13, 16, 9, w[2]); oval(px, 16, 11, 16, 9, w[0]); oval(px, 16, 10, 14, 7, w[1]); oval(px, 16, 11, 14, 7, w[0])
    px(6, 8, 7, 4, '#f7f3ea'); px(8, 7, 3, 3, '#5fa04e'); px(9, 7, 2, 1, '#c0453c'); px(19, 11, 7, 4, '#f7f3ea'); px(20, 10, 4, 3, '#eab878'); px(15, 5, 3, 5, '#f0c75e'); px(15, 4, 1, 2, '#e58a8a'); px(17, 4, 1, 2, '#e58a8a')
  } },
  fruit: { w: 16, h: 25, up: 1, draw: (px) => {
    for (const x of [2, 12]) px(x, 10, 2, 15, C.woodD)
    px(1, 8, 14, 5, C.woodM); px(1, 8, 14, 1, C.woodH); px(1, 17, 14, 4, C.woodM); px(1, 17, 14, 1, C.woodH)
    px(2, 4, 4, 4, '#c0453c'); px(2, 4, 2, 1, '#f09a8a'); px(6, 5, 4, 3, '#f0a03c'); px(6, 5, 2, 1, '#ffd08a'); px(10, 4, 4, 4, '#7fbf5e'); px(5, 2, 5, 3, '#f7d94a'); px(9, 1, 2, 2, '#f7d94a')
    px(3, 14, 4, 3, '#7d4f94'); px(8, 14, 5, 3, '#c0453c')
  } },
  arcade: { w: 16, h: 42, up: 1, draw: (px, t) => {
    const c = ([s3('#7d4f94 #a072b6 #5b3670'), s3('#c0453c #e5736a #8a2c2a'), s3('#3f6ea8 #6f9cd6 #2a4a78'), s3('#2b2d42 #4a4f6c #1a1b2a')] as Shade[])[t]
    box(px, 0, 0, 16, 42, c)
    px(1, 1, 14, 6, '#fff2a8'); px(2, 2, 12, 4, ['#ff7ab8', '#ffd166', '#6cf0c0', '#ff9f5a'][t]); px(3, 3, 3, 2, '#fff6dc'); px(8, 3, 5, 1, '#fff6dc')
    px(2, 9, 12, 12, '#0d1018')
    px(0, 22, 16, 5, c[1]); px(0, 26, 16, 1, c[2]); px(3, 21, 1, 3, '#30303a'); px(2, 20, 3, 2, '#e5534b'); px(8, 23, 2, 2, '#f0c75e'); px(11, 23, 2, 2, '#6cf0c0'); px(13, 24, 1, 1, '#ff7ab8')
    px(4, 31, 8, 6, c[2]); px(6, 33, 1, 2, '#f0c75e'); px(9, 33, 1, 2, '#f0c75e')
  } },
  pingpong: { w: 62, h: 34, up: 2, draw: (px, t) => {
    const c = ([s3('#2f7d5b #45a077 #215a41'), s3('#3f6ea8 #6494cc #2c4f7e'), s3('#a83f39 #cf6a58 #7a2a2a')] as Shade[])[t]
    for (const x of [6, 53]) px(x, 24, 3, 10, '#30303a')
    px(0, 2, 62, 20, c[0]); px(0, 2, 62, 1, c[1]); px(0, 22, 62, 3, c[2])
    px(0, 2, 62, 1, '#ffffff'); px(0, 21, 62, 1, '#ffffff'); px(0, 2, 1, 20, '#ffffff'); px(61, 2, 1, 20, '#ffffff'); px(1, 11, 60, 1, 'rgba(255,255,255,0.7)')
    px(30, 0, 2, 22, '#e8e8f0'); for (let y = 0; y < 22; y += 2) px(30, y, 1, 1, '#9aa3ad'); px(29, 0, 4, 1, '#ffffff')
  }, side: { w: 32, h: 66, up: 1, draw: (px, t) => {
    const c = FELT[t] ?? FELT[0]
    for (const x of [3, 26]) px(x, 54, 3, 12, '#30303a')
    px(0, 0, 32, 53, c[0]); px(0, 53, 32, 3, c[2])
    px(0, 0, 32, 1, '#ffffff'); px(0, 52, 32, 1, '#ffffff'); px(0, 0, 1, 53, '#ffffff'); px(31, 0, 1, 53, '#ffffff'); px(16, 1, 1, 51, 'rgba(255,255,255,0.7)')
    px(0, 27, 32, 2, c[2]); px(0, 21, 32, 6, '#e8e8f0'); for (let x = 0; x < 32; x += 2) for (const y of [23, 25]) px(x + (y % 4 === 3 ? 1 : 0), y, 1, 1, '#9aa3ad'); px(0, 21, 32, 1, '#ffffff'); px(0, 20, 1, 8, '#6b737d'); px(31, 20, 1, 8, '#6b737d')
  } } },
  pool: { w: 62, h: 36, up: 2, draw: (px, t) => {
    const c = ([s3('#2f7d5b #45a077 #215a41'), s3('#3f6ea8 #6494cc #2c4f7e'), s3('#8a2c2a #b04a42 #641e1e')] as Shade[])[t]
    for (const x of [4, 52]) { px(x, 24, 6, 12, C.woodD); px(x, 24, 2, 12, C.wood) }
    px(0, 0, 62, 24, C.woodM); px(0, 0, 62, 1, C.woodH); px(0, 24, 62, 5, C.woodD); px(0, 24, 62, 1, C.wood)
    px(4, 3, 54, 18, c[0]); px(4, 3, 54, 1, c[2]); px(4, 3, 1, 18, c[2])
    for (const x of [3, 30, 57]) for (const y of [2, 20]) px(x, y, 3, 3, '#15171f')
    ;[['#fff6dc', 14, 11], ['#f0c75e', 42, 8], ['#c0453c', 45, 11], ['#3f6ea8', 42, 14], ['#30303a', 48, 9], ['#7d4f94', 48, 13], ['#e07fa6', 25, 7]].forEach(([k, x, y]) => { px(x as number, y as number, 3, 3, k as string); px(x as number, y as number, 1, 1, '#ffffff') })
    for (let i = 0; i < 16; i++) px(16 + i, 16 + Math.floor(i / 6), 1, 1, C.woodH)
  }, side: { w: 32, h: 68, up: 0, draw: (px, t) => {
    const c = ([FELT[0], FELT[1], s3('#8a2c2a #b04a42 #641e1e')] as Shade[])[t] ?? FELT[0]
    for (const x of [2, 24]) { px(x, 55, 6, 13, C.woodD); px(x, 55, 2, 13, C.wood) }
    px(0, 0, 32, 55, C.woodM); px(0, 0, 32, 1, C.woodH); px(0, 55, 32, 5, C.woodD); px(0, 55, 32, 1, C.wood)
    px(4, 3, 24, 49, c[0]); px(4, 3, 24, 1, c[2]); px(4, 3, 1, 49, c[2])
    for (const x of [2, 27]) for (const y of [2, 26, 50]) px(x, y, 3, 3, '#15171f')
    ;[['#fff6dc', 14, 40], ['#f0c75e', 14, 17], ['#c0453c', 11, 13], ['#3f6ea8', 17, 13], ['#30303a', 14, 10], ['#7d4f94', 20, 9], ['#e07fa6', 7, 30]].forEach(([k, x, y]) => { px(x as number, y as number, 3, 3, k as string); px(x as number, y as number, 1, 1, '#ffffff') })
    for (let i = 0; i < 16; i++) px(20 + Math.floor(i / 6), 28 + i, 1, 1, C.woodH)
  } } },
  tv: { w: 32, h: 34, up: 1, draw: (px) => {
    box(px, 0, 22, 32, 12, WOOD[1])
    px(3, 25, 10, 6, C.woodD); px(19, 25, 10, 6, C.woodD); px(14, 27, 4, 3, '#30303a'); px(15, 28, 1, 1, '#6cf0c0')
    px(12, 19, 8, 3, '#22242e')
    box(px, 2, 0, 28, 20, ['#22242e', '#4a4f5c', '#15171f'])
    px(4, 2, 24, 15, '#0d1018')
    px(5, 23, 5, 2, '#f7f3ea'); px(6, 22, 1, 1, '#30303a')
  } },
  jukebox: { w: 17, h: 37, up: 1, draw: (px) => {
    px(2, 0, 13, 37, C.woodM); px(0, 4, 17, 33, C.woodM); px(3, 0, 11, 1, C.woodH); px(16, 4, 1, 33, C.woodD)
    px(3, 2, 11, 10, '#fff2a8'); px(4, 3, 9, 8, '#5a2a3a'); px(5, 6, 7, 3, '#30303a'); px(8, 7, 1, 1, '#f0c75e')
    px(1, 13, 15, 5, '#e8e2d4'); for (let x = 2; x < 15; x += 2) px(x, 15, 1, 1, '#c0453c')
    px(3, 20, 11, 12, '#4b2517'); for (let y = 21; y < 32; y += 2) px(4, y, 9, 1, '#d8a13c')
    px(1, 34, 15, 3, C.woodD)
  } },
  aquarium: { w: 32, h: 34, up: 1, draw: (px) => {
    box(px, 0, 20, 32, 14, WOOD[1])
    px(2, 23, 13, 9, C.woodD); px(17, 23, 13, 9, C.woodD); px(12, 27, 1, 2, C.woodH); px(19, 27, 1, 2, C.woodH)
    px(0, 0, 32, 21, '#d5dce3'); px(1, 2, 30, 17, '#3f9fc4'); px(1, 2, 30, 1, '#a8e6f8'); px(0, 0, 32, 2, '#30333f'); px(1, 16, 30, 3, '#e0c48c')
    for (const [x, h] of [[4, 7], [6, 9], [24, 8], [27, 6]]) { px(x, 16 - h, 1, h, '#4f8f4a'); px(x + 1, 17 - h, 1, 3, '#86c06a') }
    px(13, 12, 7, 5, '#8a7a94'); px(14, 11, 4, 1, '#8a7a94'); px(15, 14, 3, 3, '#4a3f58')
  } },
  telescope: { w: 20, h: 36, up: 1, draw: (px) => {
    px(9, 16, 2, 18, C.woodL)
    for (let i = 0; i < 14; i++) { px(9 - Math.floor(i / 2), 20 + i, 2, 2, C.wood); px(10 + Math.floor(i / 2), 20 + i, 2, 2, C.woodD) }
    for (let i = 0; i < 14; i++) { px(1 + i, 2 + Math.floor(i * 0.8), 4, 5, '#c79a3e'); px(1 + i, 2 + Math.floor(i * 0.8), 4, 1, '#f3d27a') }
    px(0, 0, 5, 7, '#8d6420'); px(1, 1, 3, 5, '#a8d8e8')
  } },
  piano: { w: 32, h: 34, up: 1, draw: (px, t) => {
    const w = t ? s3('#f0ece0 #ffffff #c4bda8') : s3('#30303a #565b6d #1c1e27')
    box(px, 0, 2, 32, 32, w)
    px(0, 0, 32, 3, w[1]); px(3, 6, 26, 7, w[2]); px(10, 5, 12, 7, C.paperL); px(11, 7, 10, 1, '#8c7b5b'); px(11, 9, 8, 1, '#8c7b5b')
    px(0, 17, 32, 6, '#fff6dc'); px(0, 22, 32, 1, '#c4bda8'); for (let x = 2; x < 32; x += 3) px(x, 17, 1, 5, '#c4bda8'); for (let x = 1; x < 31; x += 3) if (x % 7 > 1) px(x, 17, 2, 3, '#1c1e27')
    px(0, 23, 32, 1, w[2]); px(14, 30, 1, 2, '#d8a13c'); px(17, 30, 1, 2, '#d8a13c')
  } },
  cattree: { w: 18, h: 38, up: 1, draw: (px, t) => {
    const c = CLOTH[[2, 1, 4][t] ?? 2]
    px(4, 8, 3, 28, '#d9c49a'); px(12, 18, 3, 18, '#d9c49a'); for (let y = 9; y < 34; y += 3) { px(4, y, 3, 1, '#b39a68'); if (y > 18) px(12, y, 3, 1, '#b39a68') }
    px(0, 6, 12, 4, c[0]); px(0, 6, 12, 1, c[1]); px(0, 9, 12, 1, c[2]); px(0, 3, 2, 4, c[0]); px(10, 3, 2, 4, c[0])
    px(7, 18, 11, 4, c[0]); px(7, 18, 11, 1, c[1]); px(7, 21, 11, 1, c[2])
    px(0, 34, 18, 4, c[0]); px(0, 34, 18, 1, c[1]); px(0, 37, 18, 1, c[2]); px(15, 22, 1, 5, '#8c7b5b'); px(14, 27, 3, 3, '#e58a8a')
  } },
  sofa: { w: 48, h: 27, up: 0, draw: (px, t, turn) => {
    const c = CLOTH[t % CLOTH.length]
    px(3, 24, 4, 3, C.woodD); px(41, 24, 4, 3, C.woodD)
    if (turn) {
      px(1, 2, 46, 22, c[0]); px(3, 0, 42, 3, c[0]); px(3, 0, 42, 1, c[1]); px(1, 22, 46, 2, c[2]); px(0, 8, 4, 16, c[0]); px(44, 8, 4, 16, c[0]); px(0, 8, 4, 1, c[1]); px(44, 8, 4, 1, c[1]); px(47, 9, 1, 15, c[2])
      px(23, 3, 1, 18, c[2])
      return
    }
    px(3, 0, 42, 13, c[0]); px(4, 0, 40, 1, c[1]); px(23, 2, 1, 10, c[2]); px(5, 3, 16, 1, c[1]); px(26, 3, 16, 1, c[1])
    px(4, 12, 40, 8, c[1]); px(4, 12, 40, 1, c[2]); px(23, 13, 1, 7, c[0]); px(4, 19, 40, 5, c[0]); px(4, 23, 40, 1, c[2])
    for (const x of [0, 43]) { px(x, 7, 5, 17, c[0]); px(x, 7, 5, 2, c[1]); px(x + 4, 9, 1, 15, c[2]) }
    const p = CLOTH[(t + 2) % 6]
    px(7, 6, 7, 7, p[0]); px(7, 6, 7, 1, p[1]); px(13, 7, 1, 6, p[2])
  }, side: { w: 22, h: 60, up: 0, draw: (px, t) => {
    const c = CLOTH[t % CLOTH.length]
    const p = CLOTH[(t + 2) % 6]
    px(2, 57, 3, 3, C.woodD); px(17, 57, 3, 3, C.woodD)
    px(12, 0, 10, 50, c[0]); px(12, 0, 10, 1, c[1]); px(12, 1, 2, 48, c[1]); px(21, 1, 1, 50, c[2])
    px(2, 10, 11, 36, c[1]); px(1, 10, 2, 36, c[0]); px(2, 28, 11, 1, c[2]); px(12, 10, 1, 36, c[2]); px(14, 27, 7, 1, c[2])
    px(0, 4, 17, 7, c[0]); px(0, 4, 17, 2, c[1]); px(0, 11, 13, 1, c[2])
    px(8, 14, 6, 8, p[0]); px(8, 14, 6, 1, p[1]); px(13, 15, 1, 7, p[2])
    px(0, 42, 17, 6, c[1]); px(0, 45, 22, 12, c[0]); px(0, 45, 17, 1, c[1]); px(0, 56, 22, 1, c[2]); px(21, 45, 1, 12, c[2]); px(16, 47, 1, 9, c[2])
  } } },
  armchair: { w: 20, h: 26, up: 0, draw: (px, t, turn) => {
    const c = CLOTH[t % CLOTH.length]
    px(2, 23, 3, 3, C.woodD); px(15, 23, 3, 3, C.woodD)
    if (turn) { px(1, 2, 18, 21, c[0]); px(3, 0, 14, 3, c[0]); px(3, 0, 14, 1, c[1]); px(1, 21, 18, 2, c[2]); px(0, 8, 3, 15, c[0]); px(17, 8, 3, 15, c[0]); px(19, 9, 1, 14, c[2]); return }
    px(2, 1, 16, 12, c[0]); px(4, 0, 12, 1, c[1]); px(5, 3, 10, 1, c[1])
    px(4, 12, 12, 7, c[1]); px(4, 12, 12, 1, c[2]); px(4, 18, 12, 5, c[0]); px(4, 22, 12, 1, c[2])
    for (const x of [0, 16]) { px(x, 8, 4, 15, c[0]); px(x, 8, 4, 2, c[1]); px(x + 3, 10, 1, 13, c[2]) }
  }, side: { w: 20, h: 32, up: 0, draw: (px, t) => {
    const c = CLOTH[t % CLOTH.length]
    px(2, 29, 3, 3, C.woodD); px(15, 29, 3, 3, C.woodD)
    px(11, 0, 9, 24, c[0]); px(11, 0, 9, 1, c[1]); px(11, 1, 2, 20, c[1]); px(19, 1, 1, 24, c[2])
    px(2, 9, 10, 10, c[1]); px(1, 9, 2, 10, c[0]); px(11, 9, 1, 10, c[2])
    px(0, 5, 14, 5, c[0]); px(0, 5, 14, 1, c[1]); px(0, 10, 12, 1, c[2])
    px(0, 17, 15, 4, c[1]); px(0, 20, 20, 9, c[0]); px(0, 20, 15, 1, c[1]); px(0, 28, 20, 1, c[2]); px(19, 20, 1, 9, c[2]); px(14, 22, 1, 6, c[2])
  } } },
  beanbag: { w: 18, h: 16, up: 1, draw: (px, t) => {
    const c = CLOTH[t % CLOTH.length]
    px(2, 5, 14, 11, c[0]); px(0, 8, 18, 7, c[0]); px(5, 1, 8, 5, c[0]); px(7, 0, 4, 2, c[1]); px(3, 6, 6, 1, c[1]); px(2, 7, 2, 3, c[1]); px(1, 14, 16, 2, c[2]); px(16, 9, 2, 5, c[2]); px(9, 2, 1, 9, c[2])
  } },
  coffeetable: { w: 30, h: 17, up: 1, draw: (px, t) => {
    const w = WOOD[[0, 1, 2][t] ?? 0]
    for (const x of [2, 25]) px(x, 10, 3, 7, w[2])
    px(0, 2, 30, 9, w[0]); px(0, 2, 30, 1, w[1]); px(0, 10, 30, 2, w[2]); grain(px, 2, 3, 26, 7, w)
    px(4, 4, 8, 5, '#3f6ea8'); px(4, 4, 8, 1, '#6f9cd6'); px(5, 6, 4, 1, '#fff6dc'); px(20, 1, 5, 5, '#f7f3ea'); px(21, 1, 3, 1, '#6b3a22'); px(25, 2, 1, 2, '#d5cdbb')
  }, side: { w: 15, h: 33, up: 1, draw: (px, t) => {
    const w = WOOD[[0, 1, 2][t] ?? 0]
    for (const x of [1, 11]) px(x, 25, 3, 8, w[2])
    px(0, 0, 15, 25, w[0]); px(0, 0, 15, 1, w[1]); px(0, 25, 15, 2, w[2]); grain(px, 0, 1, 14, 22, w)
    px(4, 4, 6, 8, '#3f6ea8'); px(4, 4, 6, 1, '#6f9cd6'); px(5, 7, 3, 1, '#fff6dc'); px(5, 16, 5, 5, '#f7f3ea'); px(6, 16, 3, 1, '#6b3a22'); px(10, 17, 1, 2, '#d5cdbb')
  } } },
  lamp: { w: 14, h: 42, up: 1, draw: (px, t) => {
    const c = ([s3('#f4d58a #fff2c4 #d6a951'), s3('#e58a8a #ffc2b8 #b85f5a'), s3('#a8d8c4 #d8f4e6 #6fa890'), s3('#c9b8f0 #ece2ff #9480c8'), s3('#8fb8e4 #c4dcf6 #5f88b8'), s3('#f4f0e6 #ffffff #c8c0ae'), s3('#4a4d58 #7a8092 #30323c')] as Shade[])[t]
    px(6, 12, 2, 28, '#8d6420'); px(6, 12, 1, 28, '#c79a3e'); px(3, 39, 8, 3, '#8d6420'); px(3, 39, 8, 1, '#c79a3e')
    px(3, 0, 8, 4, c[0]); px(2, 4, 10, 4, c[0]); px(1, 8, 12, 4, c[0]); px(3, 0, 8, 1, c[1]); px(1, 11, 12, 1, c[2]); px(4, 2, 2, 9, c[1])
  } },
  massage: { w: 20, h: 32, up: 0, draw: (px, t) => {
    const c = ([s3('#30303a #565b6d #1c1e27'), s3('#8a4a3a #b06a54 #633024'), s3('#d8d0bc #f4eedd #a89f88')] as Shade[])[t]
    px(2, 0, 16, 18, c[0]); px(3, 0, 14, 1, c[1]); px(5, 2, 10, 5, c[1]); px(5, 7, 10, 1, c[2]); for (const y of [10, 13]) px(5, y, 10, 1, c[2])
    px(3, 17, 14, 8, c[1]); px(3, 24, 14, 1, c[2]); px(4, 25, 12, 7, c[0]); px(9, 26, 1, 5, c[2])
    for (const x of [0, 16]) { px(x, 10, 4, 18, c[0]); px(x, 10, 4, 2, c[1]); px(x + 3, 12, 1, 16, c[2]) }
    px(17, 12, 2, 1, '#6cf0c0'); px(17, 14, 2, 1, '#ff7a5c')
  } },
  plant: { w: 18, h: 28, up: 1, draw: (px, t) => {
    const p = POTS[t % 4]
    px(8, 9, 2, 10, LEAF[2])
    for (const [x, y, w, h] of [[0, 6, 7, 4], [11, 5, 7, 4], [6, 0, 6, 7], [2, 11, 7, 4], [10, 11, 6, 4], [3, 2, 4, 4], [12, 1, 4, 4]]) leaf(px, x, y, w, h)
    px(4, 18, 10, 10, p[0]); px(3, 17, 12, 3, p[0]); px(3, 17, 12, 1, p[1]); px(12, 20, 2, 8, p[2]); px(4, 27, 10, 1, p[2])
  } },
  palm: { w: 30, h: 50, up: 1, draw: (px, t) => {
    const p = POTS[t % 4]
    for (let i = 0; i < 26; i++) px(14 + (i < 12 ? 1 : 0), 13 + i, 3, 1, i % 4 === 0 ? '#7a5230' : '#a9794a')
    const frond = (x0: number, y0: number, dx: number, n: number, sag: number) => { for (let i = 0; i < n; i++) { const y = y0 + (i * i * sag) / n; px(x0 + dx * i, y, 1, 3, i % 2 ? LEAF[0] : LEAF[1]); px(x0 + dx * i, y + 3, 1, 1, LEAF[2]) } }
    frond(15, 9, -1, 15, 0.8); frond(16, 9, 1, 14, 0.8); frond(15, 7, -1, 12, 0.2); frond(16, 7, 1, 13, 0.25); frond(15, 5, -1, 8, -0.4); frond(16, 5, 1, 8, -0.4); frond(15, 11, -1, 9, 1.4); frond(16, 11, 1, 9, 1.4)
    px(9, 39, 13, 11, p[0]); px(8, 38, 15, 3, p[0]); px(8, 38, 15, 1, p[1]); px(20, 41, 2, 9, p[2]); px(9, 49, 13, 1, p[2])
  } },
  cactus: { w: 14, h: 26, up: 1, draw: (px, t) => {
    const p = POTS[(t + 1) % 4]
    px(5, 2, 5, 16, '#5f9a52'); px(5, 2, 1, 16, '#93cc7c'); px(9, 3, 1, 15, '#3f7040'); px(1, 6, 3, 6, '#5f9a52'); px(1, 10, 5, 3, '#5f9a52'); px(1, 6, 1, 6, '#93cc7c'); px(11, 4, 3, 6, '#5f9a52'); px(9, 8, 5, 3, '#5f9a52')
    for (let y = 4; y < 17; y += 3) { px(7, y, 1, 1, '#e8f4d0'); px(6, y + 1, 1, 1, '#e8f4d0') }
    px(6, 0, 3, 2, '#f7a9c6'); px(7, 0, 1, 1, '#fff2a8')
    px(3, 17, 9, 9, p[0]); px(2, 16, 11, 3, p[0]); px(2, 16, 11, 1, p[1]); px(10, 19, 2, 7, p[2])
  } },
  planter: { w: 32, h: 26, up: 1, draw: (px, t) => {
    const w = WOOD[[0, 2, 3][t] ?? 0]
    for (let i = 0; i < 6; i++) { leaf(px, i * 5, 4 + ((i * 5) % 4), 6, 6); leaf(px, 1 + i * 5, 9, 5, 5) }
    for (const [x, y, c] of [[4, 3, '#e58a8a'], [14, 5, '#f0c75e'], [23, 2, '#e58a8a'], [27, 7, '#f7f3ea']] as const) { px(x, y, 3, 3, c); px(x + 1, y + 1, 1, 1, '#d98a2c') }
    box(px, 0, 14, 32, 12, w); px(0, 14, 32, 2, w[1]); grain(px, 1, 16, 30, 8, w)
  }, side: { w: 16, h: 42, up: 1, draw: (px, t) => {
    const w = WOOD[[0, 2, 3][t] ?? 0]
    px(0, 13, 16, 18, w[0]); px(0, 13, 1, 18, w[1]); px(15, 13, 1, 18, w[2]); px(2, 13, 12, 17, '#4b2f1e')
    for (let i = 0; i < 6; i++) { leaf(px, (i % 2) * 7 + 1, 1 + i * 4, 7, 6); leaf(px, 5 - (i % 2) * 4, 4 + i * 4, 6, 5) }
    for (const [x, y, c] of [[3, 3, '#e58a8a'], [10, 9, '#f0c75e'], [4, 16, '#e58a8a'], [11, 22, '#f7f3ea']] as const) { px(x, y, 3, 3, c); px(x + 1, y + 1, 1, 1, '#d98a2c') }
    box(px, 0, 29, 16, 13, w); px(0, 29, 16, 2, w[1]); grain(px, 0, 31, 15, 9, w)
  } } },
  glass: { w: 16, h: 38, up: 4, bare: true, draw: (px) => {
    px(0, 0, 16, 38, 'rgba(190,230,240,0.28)'); px(0, 0, 16, 2, '#8a949e'); px(0, 36, 16, 2, '#6b737d'); px(0, 2, 1, 34, 'rgba(255,255,255,0.5)'); px(15, 2, 1, 34, 'rgba(90,110,120,0.55)')
    for (let i = 0; i < 9; i++) { px(4 + i, 18 - i, 2, 1, 'rgba(255,255,255,0.5)'); px(8 + Math.floor(i / 2), 30 - i, 1, 1, 'rgba(255,255,255,0.45)') }
    px(0, 21, 16, 2, 'rgba(255,255,255,0.35)')
  }, side: { w: 4, h: 52, up: 0, bare: true, draw: (px) => {
    px(0, 0, 4, 16, 'rgba(190,230,240,0.55)'); px(0, 0, 1, 16, '#d5dce3'); px(1, 0, 2, 16, '#8a949e'); px(3, 0, 1, 16, '#5b6470')
    px(0, 16, 4, 34, 'rgba(190,230,240,0.42)'); px(0, 16, 1, 34, 'rgba(255,255,255,0.65)'); px(3, 16, 1, 34, 'rgba(90,110,120,0.6)'); px(0, 16, 4, 1, '#d5dce3'); px(0, 50, 4, 2, '#6b737d')
  } } },
  screen: { w: 32, h: 38, up: 1, draw: (px, t) => {
    const c = ([s3('#f4ead0 #fffaf0 #d2c39c'), s3('#a8434a #cf6a68 #7a2f3a'), s3('#3f6b6a #5b908c #2b4e50'), s3('#2b2d42 #4a4f6c #1a1b2a')] as Shade[])[t]
    for (let i = 0; i < 3; i++) {
      const x = i * 11 - (i ? 1 : 0)
      const y = i % 2 ? 2 : 0
      box(px, x, y, 11, 36, WOOD[1])
      px(x + 1, y + 2, 9, 31, c[i % 2 ? 2 : 0]); px(x + 1, y + 2, 9, 1, c[1])
      px(x + 5, y + 10 + i * 3, 1, 16 - i * 3, t ? '#e8c26a' : '#5a7a4a'); leaf(px, x + 2, y + 9 + i * 3, 4, 2); leaf(px, x + 6, y + 14 + i * 2, 3, 2); px(x + 5, y + 7 + i * 3, 3, 3, '#f7a9c6')
    }
  } },
  globe: { w: 16, h: 28, up: 1, draw: (px) => {
    px(7, 17, 2, 7, '#8d6420'); px(3, 24, 10, 4, C.woodD); px(3, 24, 10, 1, C.woodL)
    oval(px, 8, 9, 8, 8, '#3f8fc4'); px(3, 5, 4, 5, '#6fb35c'); px(5, 10, 3, 4, '#6fb35c'); px(10, 4, 4, 4, '#6fb35c'); px(11, 9, 3, 3, '#6fb35c'); px(4, 3, 3, 1, '#d8f4ff'); px(13, 11, 1, 3, '#2a6a96')
    px(1, 1, 1, 2, '#c79a3e'); px(0, 3, 1, 12, '#c79a3e'); px(1, 15, 2, 2, '#c79a3e')
  } },
  trophies: { w: 32, h: 42, up: 1, draw: (px) => {
    box(px, 0, 0, 32, 42, WOOD[1])
    px(2, 3, 28, 30, '#3a2418'); px(2, 3, 28, 1, '#24140c'); px(2, 12, 28, 1, C.woodL); px(2, 22, 28, 1, C.woodL); px(2, 32, 28, 2, C.woodL); px(4, 36, 24, 4, C.woodD); px(15, 37, 2, 1, '#f3d27a')
    px(3, 4, 1, 28, 'rgba(255,255,255,0.18)'); px(5, 4, 1, 28, 'rgba(255,255,255,0.1)')
  } },
  statue: { w: 18, h: 42, up: 1, draw: (px) => {
    const g = '#f6c945'
    box(px, 1, 32, 16, 10, ['#8a8c9c', '#c4c6d4', '#5f6172']); px(4, 35, 10, 3, '#d8a13c')
    px(5, 1, 8, 9, g); px(5, 1, 8, 2, '#fff0a8'); px(12, 3, 1, 7, '#dd9f2c'); px(7, 5, 1, 2, '#a96f1b'); px(10, 5, 1, 2, '#a96f1b')
    px(4, 11, 10, 10, g); px(4, 11, 10, 1, '#fff0a8'); px(12, 12, 2, 9, '#dd9f2c'); px(2, 12, 2, 7, '#dd9f2c'); px(14, 4, 2, 9, g); px(14, 2, 3, 3, '#fff0a8')
    px(5, 21, 3, 11, g); px(10, 21, 3, 11, '#dd9f2c'); px(5, 21, 1, 11, '#fff0a8')
  } },
  fountain: { w: 34, h: 42, up: 0, draw: (px) => {
    const c: Shade = ['#c9c4d4', '#eeeaf6', '#9a95a8']
    oval(px, 17, 32, 17, 9, c[2]); oval(px, 17, 30, 17, 9, c[0]); oval(px, 17, 29, 15, 7, c[1]); oval(px, 17, 30, 14, 6, '#4fa8cc'); oval(px, 17, 29, 9, 3, '#8fd4ea')
    px(15, 12, 4, 18, c[0]); px(15, 12, 1, 18, c[1]); px(18, 12, 1, 18, c[2]); oval(px, 17, 14, 9, 4, c[2]); oval(px, 17, 12, 9, 4, c[0]); oval(px, 17, 12, 7, 2, '#8fd4ea'); px(16, 6, 2, 6, c[1])
  } },

  // On the wall
  window: { w: 44, h: 36, up: 8, draw: (px, t) => {
    const c = CLOTH[[0, 1, 2, 4][t] ?? 0]
    px(2, 3, 40, 33, C.woodL); px(2, 3, 40, 1, C.woodH); px(2, 33, 40, 3, C.woodM); px(5, 6, 34, 26, '#7cc4ea')
    px(0, 0, 44, 3, C.woodD); px(0, 0, 44, 1, C.woodL)
    for (const [x, d] of [[1, 1], [36, -1]]) { px(x, 2, 7, 32, c[0]); px(x + (d > 0 ? 1 : 5), 2, 1, 32, c[1]); px(x + 3, 2, 1, 32, c[2]); px(x, 33, 7, 1, '#e8cf96') }
  } },
  picture: { w: 28, h: 22, up: 17, draw: (px, t) => {
    box(px, 0, 0, 28, 22, ['#c79a3e', '#f3d27a', '#8d6420'])
    px(2, 2, 24, 18, C.paperL)
    if (t === 0) { px(2, 2, 24, 9, '#f0b77a'); px(2, 8, 24, 4, '#e58a6a'); px(17, 5, 5, 5, '#fff2c4'); px(2, 12, 24, 8, '#4a7a8c'); px(6, 9, 9, 4, '#6a4a6b'); px(16, 14, 6, 1, '#ffe3a8') }
    else if (t === 1) { px(2, 2, 24, 18, '#8fc4a8'); px(10, 5, 8, 8, '#e3964a'); px(10, 3, 2, 3, '#e3964a'); px(16, 3, 2, 3, '#e3964a'); px(11, 8, 2, 2, '#3d5c2c'); px(15, 8, 2, 2, '#3d5c2c'); px(13, 10, 2, 1, '#e58a8a'); px(8, 13, 12, 7, '#e3964a'); px(11, 14, 6, 6, '#fff0d8') }
    else if (t === 2) { px(2, 2, 24, 18, '#e8dcc0'); px(4, 4, 9, 9, '#c0453c'); px(11, 8, 11, 8, '#3f6ea8'); px(7, 13, 6, 5, '#f0c75e'); px(18, 4, 5, 5, '#30303a') }
    else if (t === 3) { px(2, 2, 24, 18, '#1b2350'); for (let i = 0; i < 12; i++) px(3 + ((i * 7) % 22), 3 + ((i * 5) % 12), 1, 1, '#fff6dc'); px(18, 4, 4, 4, '#fff2c4'); px(2, 15, 24, 5, '#26406a'); px(8, 9, 5, 7, '#0f1530'); px(9, 7, 3, 2, '#0f1530') }
    else if (t === 4) { px(2, 2, 24, 18, '#cfe8f0'); px(2, 13, 24, 7, '#7fbf5e'); for (const [x, c] of [[5, '#e58a8a'], [10, '#f0c75e'], [15, '#c0453c'], [20, '#a072b6']] as const) { px(x + 1, 9, 1, 7, '#4f8f4a'); px(x, 7, 3, 3, c); px(x + 1, 8, 1, 1, '#fff2a8') } }
    else { px(2, 2, 24, 18, '#f7a9c6'); px(8, 5, 12, 12, '#fff6dc'); px(10, 7, 8, 8, '#f0c75e'); px(12, 9, 4, 4, '#c96442'); px(4, 4, 2, 2, '#fff6dc'); px(22, 15, 2, 2, '#fff6dc') }
  } },
  poster: { w: 14, h: 21, up: 17, draw: (px, t) => {
    const bg = ['#2b2d42', '#c0453c', '#f0c75e', '#3f8f8a', '#7d4f94', '#fff6dc'][t]
    px(0, 0, 14, 21, bg); px(0, 0, 14, 1, 'rgba(255,255,255,0.4)')
    if (t === 0) { px(4, 3, 6, 10, '#d5dce3'); px(5, 1, 4, 3, '#e5534b'); px(6, 6, 2, 2, '#3f8fc4'); px(2, 10, 2, 5, '#e5534b'); px(10, 10, 2, 5, '#e5534b'); px(6, 14, 2, 4, '#ffb35c') }
    else if (t === 1) { px(3, 4, 8, 8, '#fff6dc'); px(5, 6, 4, 4, '#c0453c'); px(2, 15, 10, 1, '#fff6dc'); px(3, 17, 8, 1, '#fff6dc') }
    else if (t === 2) { px(3, 5, 8, 6, '#30303a'); px(4, 6, 2, 2, '#f0c75e'); px(8, 6, 2, 2, '#f0c75e'); px(5, 9, 4, 1, '#f0c75e'); px(2, 14, 10, 2, '#30303a') }
    else if (t === 3) { px(2, 12, 10, 1, '#fff6dc'); for (let i = 0; i < 5; i++) px(2 + i * 2, 12 - [3, 5, 4, 8, 9][i], 1, [3, 5, 4, 8, 9][i], '#f0c75e'); px(3, 16, 8, 1, '#a8d8d0') }
    else if (t === 4) { px(5, 3, 4, 4, '#f7a9c6'); px(3, 7, 8, 7, '#f7a9c6'); px(4, 14, 2, 4, '#f7a9c6'); px(8, 14, 2, 4, '#f7a9c6'); px(6, 4, 1, 1, '#30303a') }
    else { px(2, 3, 10, 1, '#c0453c'); px(2, 6, 10, 1, '#30303a'); px(2, 8, 8, 1, '#30303a'); px(2, 10, 9, 1, '#30303a'); px(4, 13, 6, 5, '#3f6ea8') }
  } },
  clock: { w: 15, h: 15, up: 24, draw: (px, t) => {
    const c = ['#8f5330', '#30303a', '#c0453c'][t]
    px(3, 0, 9, 15, c); px(0, 3, 15, 9, c); px(1, 1, 13, 13, c); px(3, 2, 9, 11, C.paperL); px(2, 3, 11, 9, C.paperL)
    for (const [x, y] of [[7, 2], [7, 12], [2, 7], [12, 7]]) px(x, y, 1, 1, C.ink)
  } },
  whiteboard: { w: 46, h: 28, up: 13, draw: (px) => {
    box(px, 0, 0, 46, 26, METAL); px(2, 2, 42, 21, '#fbfdff'); px(8, 26, 30, 2, '#6b737d'); for (const [x, c] of [[10, '#c0453c'], [15, '#3f6ea8'], [20, '#4f8f4a']] as const) px(x, 25, 4, 1, c)
    // A plan with boxes and arrows
    px(5, 5, 8, 6, '#3f6ea8'); px(6, 6, 6, 4, '#fbfdff'); px(18, 5, 8, 6, '#c0453c'); px(19, 6, 6, 4, '#fbfdff'); px(18, 14, 8, 6, '#4f8f4a'); px(19, 15, 6, 4, '#fbfdff')
    px(13, 8, 5, 1, '#30303a'); px(16, 7, 1, 3, '#30303a'); px(22, 11, 1, 3, '#30303a'); px(21, 12, 3, 1, '#30303a')
    for (let i = 0; i < 5; i++) px(30, 5 + i * 3, [11, 8, 12, 6, 10][i], 1, '#8a949e'); px(5, 15, 9, 1, '#e0a03c'); px(5, 18, 7, 1, '#e0a03c')
  } },
  lights: { w: 64, h: 12, up: 35, bare: true, draw: (px) => { for (let x = 0; x < 64; x++) px(x, 2 + Math.round(5 * Math.sin((((x % 16) / 16) * Math.PI))), 1, 1, '#4a3a2a') } },
  dartboard: { w: 15, h: 15, up: 20, draw: (px) => {
    oval(px, 7.5, 7, 7.5, 7, '#30303a'); oval(px, 7.5, 7, 6, 6, '#e8dcc0'); oval(px, 7.5, 7, 5, 5, '#c0453c'); oval(px, 7.5, 7, 4, 4, '#e8dcc0'); oval(px, 7.5, 7, 3, 3, '#4f8f4a'); px(6, 6, 3, 3, '#c0453c'); px(10, 3, 3, 1, '#f0c75e'); px(13, 2, 1, 3, '#3f6ea8')
  } },

  // On the floor
  rug: { w: 64, h: 46, up: 1, bare: true, draw: (px, t) => {
    const c = CLOTH[t % CLOTH.length]
    const o = CLOTH[(t + 2) % 6]
    oval(px, 32, 23, 32, 22, 'rgba(60,25,10,0.22)'); oval(px, 32, 22, 32, 21, c[2]); oval(px, 32, 22, 29, 19, '#e8cf96'); oval(px, 32, 22, 27, 17, c[0]); oval(px, 32, 22, 19, 12, '#e8cf96'); oval(px, 32, 22, 17, 11, c[2]); oval(px, 32, 22, 9, 6, o[0])
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; px(31 + Math.cos(a) * 23, 21 + Math.sin(a) * 14.5, 2, 2, o[0]) }
  } },
  carpet: { w: 80, h: 46, up: 1, bare: true, draw: (px, t) => {
    const c = CLOTH[t % CLOTH.length]
    const o = CLOTH[(t + 3) % 6]
    px(2, 2, 78, 44, 'rgba(60,25,10,0.22)'); px(1, 0, 78, 44, c[0]); for (let y = 1; y < 44; y += 2) { px(0, y, 1, 1, '#e8cf96'); px(79, y, 1, 1, '#e8cf96') }
    px(4, 3, 72, 1, '#e8cf96'); px(4, 40, 72, 1, '#e8cf96'); px(4, 3, 1, 38, '#e8cf96'); px(75, 3, 1, 38, '#e8cf96'); px(7, 6, 66, 32, c[2])
    for (let y = 9; y < 36; y += 9) for (let x = 11 + ((y / 9) % 2 | 0) * 6; x < 70; x += 12) { px(x, y + 2, 5, 1, o[1]); px(x + 1, y + 1, 3, 3, o[1]); px(x + 2, y, 1, 5, o[1]); px(x + 2, y + 2, 1, 1, c[2]) }
  }, side: { w: 48, h: 78, up: 1, bare: true, draw: (px, t) => {
    const c = CLOTH[t % CLOTH.length]
    const o = CLOTH[(t + 3) % 6]
    px(2, 2, 46, 76, 'rgba(60,25,10,0.22)'); px(0, 1, 46, 76, c[0]); for (let x = 1; x < 46; x += 2) { px(x, 0, 1, 1, '#e8cf96'); px(x, 77, 1, 1, '#e8cf96') }
    px(3, 4, 40, 1, '#e8cf96'); px(3, 73, 40, 1, '#e8cf96'); px(3, 4, 1, 70, '#e8cf96'); px(42, 4, 1, 70, '#e8cf96'); px(6, 7, 34, 64, c[2])
    for (let y = 10; y < 68; y += 9) for (let x = 9 + (((y - 1) / 9) % 2 | 0) * 6; x < 36; x += 12) { px(x, y + 2, 5, 1, o[1]); px(x + 1, y + 1, 3, 3, o[1]); px(x + 2, y, 1, 5, o[1]); px(x + 2, y + 2, 1, 1, c[2]) }
  } } },
  mat: { w: 46, h: 14, up: 1, bare: true, draw: (px, t) => {
    const c = CLOTH[t % CLOTH.length]
    px(1, 1, 46, 13, 'rgba(60,25,10,0.22)'); px(0, 0, 46, 13, c[0]); px(0, 0, 46, 1, c[1]); px(2, 2, 42, 9, c[2]); px(4, 3, 38, 7, c[0]); for (let x = 7; x < 40; x += 6) { px(x, 5, 3, 3, '#e8cf96'); px(x + 1, 6, 1, 1, c[2]) }
  }, side: { w: 14, h: 46, up: 1, bare: true, draw: (px, t) => {
    const c = CLOTH[t % CLOTH.length]
    px(1, 1, 13, 45, 'rgba(60,25,10,0.22)'); px(0, 0, 13, 45, c[0]); px(0, 0, 13, 1, c[1]); px(2, 2, 9, 41, c[2]); px(3, 4, 7, 37, c[0]); for (let y = 7; y < 40; y += 6) { px(5, y, 3, 3, '#e8cf96'); px(6, y + 1, 1, 1, c[2]) }
  } } },
  // More of everything
  phonebooth: { w: 16, h: 44, up: 1, draw: (px, t, _turn, g) => {
    const c = ([s3('#b8403a #e0716a #7f2826'), s3('#34507c #5b7fb4 #223659'), s3('#3f7a5a #6aa884 #29543d'), s3('#e8e2d4 #ffffff #b9b19c')] as Shade[])[t] ?? CLOTH[0]
    box(px, 0, 3, 16, 41, c)
    px(1, 1, 14, 2, c[0]); px(3, 0, 10, 1, c[1]); px(0, 3, 16, 1, c[1]); px(15, 2, 1, 1, c[2])
    px(2, 5, 12, 5, '#fff6dc'); px(2, 9, 12, 1, '#d9c9a0')
    // A receiver on the sign
    px(5, 6, 6, 1, c[2]); px(4, 7, 2, 2, c[2]); px(10, 7, 2, 2, c[2])
    // The glass can be looked through
    g.clearRect(2, 12, 12, 27)
    px(2, 12, 12, 27, 'rgba(178,222,236,0.34)')
    px(11, 18, 3, 6, '#30333f'); px(11, 18, 3, 1, '#565b6d'); px(12, 20, 1, 1, '#6cf0c0'); px(12, 24, 1, 5, '#30333f')
    for (const y of [20, 29]) { px(2, y, 12, 1, c[0]); px(2, y + 1, 12, 1, 'rgba(40,20,15,0.25)') }
    px(2, 12, 1, 27, 'rgba(255,255,255,0.45)'); for (let i = 0; i < 6; i++) px(4 + i, 18 - i, 1, 1, 'rgba(255,255,255,0.6)')
    px(1, 39, 14, 4, c[0]); px(1, 39, 14, 1, c[1]); px(4, 41, 8, 1, c[2]); px(3, 25, 1, 3, '#f3d27a')
  } },
  teatrolley: { w: 17, h: 30, up: 1, draw: (px, t) => {
    const w = WOOD[[0, 1, 2][t] ?? 0]
    px(1, 12, 1, 15, '#c79a3e'); px(15, 12, 1, 15, '#8d6420')
    for (const x of [0, 13]) { px(x, 26, 4, 4, '#30303a'); px(x + 1, 27, 2, 2, '#c79a3e') }
    px(0, 11, 17, 5, w[0]); px(0, 11, 17, 1, w[1]); px(0, 15, 17, 1, w[2])
    px(1, 22, 15, 3, w[0]); px(1, 22, 15, 1, w[1]); px(1, 24, 15, 1, w[2])
    // The pot with its flowers, two cups, and cake below
    px(2, 5, 8, 6, '#f7f3ea'); px(3, 4, 6, 1, '#f7f3ea'); px(3, 4, 6, 1, '#ffffff'); px(5, 2, 2, 2, '#c96f8a'); px(9, 6, 1, 5, '#c9c2b0'); px(10, 6, 1, 2, '#f7f3ea'); px(11, 5, 1, 2, '#f7f3ea'); px(0, 6, 2, 1, '#e6dfcd'); px(0, 7, 1, 2, '#e6dfcd'); px(1, 9, 1, 1, '#e6dfcd')
    px(4, 7, 2, 2, '#e58a8a'); px(6, 8, 2, 1, '#5fa04e')
    px(12, 8, 4, 3, '#f7f3ea'); px(12, 8, 4, 1, '#8a5a34'); px(11, 11, 6, 1, '#e58a8a')
    px(3, 18, 6, 4, '#eab878'); px(3, 18, 6, 1, '#fff2dc'); px(4, 20, 4, 1, '#c0453c'); px(11, 19, 4, 3, ['#3f6ea8', '#a8434a', '#4f8f4a'][t] ?? '#3f6ea8'); px(11, 19, 4, 1, '#f3d27a')
  } },
  popcorn: { w: 17, h: 42, up: 1, draw: (px, t) => {
    const c = ([s3('#c0453c #e5736a #8a2c2a'), s3('#3f6ea8 #6f9cd6 #2a4a78'), s3('#2b2d42 #4a4f6c #1a1b2a')] as Shade[])[t] ?? CLOTH[0]
    // A striped roof with a scalloped edge
    for (let i = 0; i < 17; i++) { const on = Math.floor((i + 1) / 3) % 2; px(i, 2, 1, 5, on ? '#fff6dc' : c[0]); px(i, 7, 1, (i + 1) % 3 === 1 ? 2 : 1, on ? '#d9c9a0' : c[2]) }
    px(1, 0, 15, 2, c[0]); px(1, 0, 15, 1, c[1]); px(0, 2, 17, 1, 'rgba(255,255,255,0.35)')
    px(1, 9, 15, 15, '#c79a3e'); px(2, 9, 13, 14, '#3a2a3a'); px(2, 9, 13, 5, '#5a4048')
    // The kettle, and what came out of it
    px(6, 9, 1, 2, '#9aa3ad'); px(10, 9, 1, 2, '#9aa3ad'); px(5, 11, 7, 3, '#b9c2ca'); px(5, 11, 7, 1, '#eef2f6'); px(5, 13, 7, 1, '#7a838d')
    for (let x = 2; x < 15; x++) { const h = [3, 4, 4, 5, 6, 6, 7, 6, 6, 5, 5, 4, 3][x - 2]; px(x, 23 - h, 1, h, '#fff2c0'); if (x % 3 === 0) px(x, 24 - h, 1, 1, '#f0c75e'); if (x % 4 === 1) px(x, 25 - h, 1, 1, '#ffffff'); if (x % 5 === 2) px(x, 21, 1, 1, '#e8bf62') }
    px(2, 9, 1, 14, 'rgba(255,255,255,0.35)')
    box(px, 0, 23, 17, 12, c); px(2, 26, 13, 5, '#fff6dc'); for (const [x, w] of [[3, 2], [6, 2], [9, 2], [12, 2]]) px(x, 28, w, 1, c[0])
    // Wheels like a cart's
    for (const x of [0, 10]) { px(x + 1, 34, 5, 8, '#c79a3e'); px(x, 35, 7, 6, '#c79a3e'); px(x + 2, 36, 3, 4, '#4b2517'); px(x + 1, 37, 5, 2, '#4b2517'); px(x + 3, 35, 1, 6, '#f3d27a'); px(x + 1, 38, 5, 1, '#f3d27a') }
  } },
  foosball: { w: 48, h: 34, up: 1, draw: (px, t) => {
    const f = FELT[t] ?? FELT[0]
    for (const x of [3, 40]) { px(x, 22, 5, 12, C.woodD); px(x, 22, 2, 12, C.wood) }
    px(0, 2, 48, 19, C.woodM); px(0, 2, 48, 1, C.woodH); px(0, 21, 48, 6, C.woodD); px(0, 21, 48, 1, C.wood)
    px(3, 5, 42, 13, f[0]); px(3, 5, 42, 1, f[2]); px(23, 6, 1, 12, f[1]); px(20, 9, 1, 5, f[1]); px(27, 9, 1, 5, f[1]); px(21, 8, 6, 1, f[1]); px(21, 14, 6, 1, f[1])
    px(2, 9, 2, 5, '#15171f'); px(44, 9, 2, 5, '#15171f')
    px(6, 23, 7, 2, '#f7f3ea'); px(35, 23, 7, 2, '#f7f3ea')
  }, side: { w: 32, h: 52, up: 1, draw: (px, t) => {
    const f = FELT[t] ?? FELT[0]
    for (const x of [2, 25]) { px(x, 40, 5, 12, C.woodD); px(x, 40, 2, 12, C.wood) }
    px(0, 1, 32, 38, C.woodM); px(0, 1, 32, 1, C.woodH); px(0, 39, 32, 6, C.woodD); px(0, 39, 32, 1, C.wood)
    px(4, 4, 24, 32, f[0]); px(4, 4, 24, 1, f[2]); px(4, 19, 24, 1, f[1]); px(13, 16, 6, 1, f[1]); px(13, 23, 6, 1, f[1]); px(12, 17, 1, 6, f[1]); px(19, 17, 1, 6, f[1])
    px(13, 2, 6, 3, '#15171f'); px(13, 35, 6, 3, '#15171f'); px(12, 41, 8, 2, '#f7f3ea')
  } } },
  pinball: { w: 17, h: 54, up: 1, draw: (px, t) => {
    const c = ([s3('#c0453c #e5736a #8a2c2a'), s3('#3f5a8c #5b79ae #2c4070'), s3('#7d4f94 #a072b6 #5b3670'), s3('#2f7d5b #45a077 #215a41')] as Shade[])[t] ?? CLOTH[0]
    for (const x of [1, 13]) px(x, 42, 3, 12, '#9aa3ad'); for (const x of [3, 15]) px(x, 42, 1, 12, '#6b737d')
    // The back with its picture and the score
    box(px, 0, 0, 17, 18, c); px(2, 2, 13, 10, '#1b2350')
    if (t === 0) { px(4, 5, 4, 6, '#ffb35c'); px(5, 3, 2, 2, '#f7d94a'); px(9, 7, 5, 5, '#e5534b'); px(10, 5, 3, 2, '#ffd166') }
    else if (t === 1) { px(9, 3, 4, 4, '#fff2c4'); px(3, 4, 1, 1, '#ffffff'); px(6, 6, 1, 1, '#ffffff'); px(4, 8, 6, 2, '#d5dce3'); px(6, 7, 2, 1, '#7cc4ff') }
    else if (t === 2) { px(5, 4, 7, 5, '#c79bff'); px(6, 5, 2, 2, '#1b2350'); px(9, 5, 2, 2, '#1b2350'); px(6, 9, 5, 2, '#c79bff') }
    else { px(3, 8, 11, 4, '#4f8f4a'); px(6, 4, 2, 5, '#a9794a'); px(4, 3, 6, 2, '#86c06a'); px(11, 4, 2, 2, '#f7d94a') }
    px(2, 13, 13, 3, '#15171f')
    // The table slopes towards whoever plays
    box(px, 0, 18, 17, 26, c); px(2, 19, 13, 21, '#26304e'); px(2, 19, 13, 1, '#111728')
    for (const [x, y, k] of [[4, 22, '#ff7ab8'], [10, 21, '#6cf0c0'], [7, 26, '#ffd166']] as const) { px(x, y, 3, 3, k); px(x + 1, y, 1, 1, '#ffffff'); px(x, y + 3, 3, 1, '#111728') }
    px(3, 31, 1, 4, '#7cc4ff'); px(13, 29, 1, 6, '#7cc4ff'); px(5, 36, 3, 1, '#fff6dc'); px(9, 36, 3, 1, '#fff6dc'); px(8, 38, 1, 2, '#0a0d18')
    px(0, 40, 17, 1, '#d5dce3'); px(0, 41, 17, 3, c[2]); px(7, 41, 3, 2, '#f0c75e'); px(16, 32, 1, 3, '#e5534b')
  } },
  hammock: { w: 50, h: 34, up: 1, draw: (px, t) => {
    const c = CLOTH[t % CLOTH.length]
    // A wooden stand, bent like a boat
    for (const [x, d] of [[2, -1], [45, 1]]) { px(x, 4, 3, 26, C.woodL); px(x, 4, 1, 26, C.woodH); px(x + 2, 4, 1, 26, C.wood); px(x + d, 1, 3, 4, C.woodL); px(x + d, 1, 3, 1, C.woodH) }
    px(1, 29, 48, 3, C.woodL); px(1, 29, 48, 1, C.woodH); px(1, 31, 48, 1, C.wood); for (const x of [3, 41]) px(x, 32, 6, 2, C.woodD)
    const dip = (x: number) => Math.round(9 * Math.sin((x / 34) * Math.PI) ** 0.7)
    for (let i = 0; i < 3; i++) { px(5 + i, 5 + i, 2, 1, '#e8cf96'); px(43 - i, 5 + i, 2, 1, '#e8cf96') }
    for (let x = 0; x <= 34; x++) {
      const y = 6 + dip(x)
      const k = Math.floor(x / 4) % 2
      px(8 + x, y, 1, 3, k ? c[2] : '#c9b88c')
      px(8 + x, y + 2, 1, 9 - Math.round(3 * Math.abs(x / 17 - 1)), k ? c[0] : '#fff0cc')
      px(8 + x, y + 2, 1, 1, k ? c[1] : '#ffffff')
      if (x % 3 === 0) px(8 + x, y + 11 - Math.round(3 * Math.abs(x / 17 - 1)), 1, 2, '#e8cf96')
    }
    px(10, 6, 7, 5, '#f7f3ea'); px(10, 6, 7, 1, '#ffffff'); px(10, 10, 7, 1, '#c9c2b0')
  } },
  fireplace: { w: 34, h: 46, up: 1, draw: (px, t) => {
    const c = ([s3('#a8573f #c97a5e #7c3c2c'), s3('#9a9ba4 #c4c6cf #6c6d78'), s3('#e9e4de #ffffff #bdb5b0')] as Shade[])[t] ?? CLOTH[0]
    // The chimney goes up the wall
    px(5, 0, 24, 14, c[0]); px(28, 0, 1, 14, c[2]); px(5, 0, 1, 14, c[1])
    px(2, 16, 30, 30, c[0]); px(2, 16, 1, 30, c[1]); px(31, 16, 1, 30, c[2])
    if (t < 2) for (let y = 1; y < 42; y += t ? 7 : 4) for (let i = 0; i < 6; i++) {
      const w = t ? 8 : 6
      const x = i * w + (Math.floor(y / (t ? 7 : 4)) % 2) * (w >> 1)
      const [a, b] = y < 14 ? [5, 29] : [2, 32]
      if (x >= a && x < b) px(x, y, 1, t ? 6 : 3, c[2])
      if (x + 1 >= a && x + w <= b && i % 2) px(x + 1, y, w - 1, 1, c[1])
      px(a, y + (t ? 6 : 3), b - a, 1, c[2])
    } else { for (const x of [4, 27]) { px(x, 19, 3, 23, c[1]); px(x + 2, 19, 1, 23, c[2]) } px(9, 3, 16, 9, c[1]); px(10, 4, 14, 7, c[0]); px(13, 6, 2, 1, '#d6ced4'); px(15, 7, 5, 1, '#d6ced4') }
    // The mantelpiece with what people put there
    px(0, 13, 34, 4, t === 2 ? c[1] : C.woodM); px(0, 13, 34, 1, t === 2 ? '#ffffff' : C.woodH); px(0, 16, 34, 1, t === 2 ? c[2] : C.woodD)
    px(3, 8, 2, 5, '#fff6dc'); px(3, 7, 1, 1, '#ffb35c'); px(6, 9, 2, 4, '#fff6dc'); px(6, 8, 1, 1, '#ffb35c')
    px(13, 6, 8, 7, C.woodD); px(14, 7, 6, 5, C.paperL); px(17, 8, 1, 2, C.ink); px(17, 9, 2, 1, C.ink)
    px(26, 8, 5, 5, '#3f8f8a'); px(27, 7, 3, 1, '#3f8f8a'); px(26, 8, 1, 4, '#62b5ac'); px(27, 4, 1, 3, LEAF[0]); px(29, 3, 1, 4, LEAF[2]); px(28, 3, 1, 1, '#f7a9c6')
    // The opening, sooty at the top
    px(8, 23, 18, 20, '#1a100e'); px(10, 21, 14, 2, '#1a100e'); px(9, 22, 1, 1, '#1a100e'); px(24, 22, 1, 1, '#1a100e'); px(10, 24, 14, 9, '#2e1c18')
    px(10, 39, 14, 3, '#5a3423'); px(10, 39, 14, 1, '#8f5330'); px(13, 37, 9, 2, '#6b3a22'); px(13, 37, 9, 1, '#9c6a48'); px(23, 39, 1, 3, '#d8a878')
    px(0, 43, 34, 3, c[2]); px(0, 43, 34, 1, c[1])
  } },
  bonsai: { w: 26, h: 38, up: 1, draw: (px, t) => {
    const p = POTS[[2, 0, 1][t] ?? 0]
    // A little stand, a flat pot, and a crooked old trunk
    px(3, 33, 20, 2, C.woodM); px(3, 33, 20, 1, C.woodH); px(4, 35, 3, 3, C.woodD); px(19, 35, 3, 3, C.woodD)
    px(4, 27, 18, 5, p[0]); px(3, 26, 20, 2, p[0]); px(3, 26, 20, 1, p[1]); px(20, 28, 2, 4, p[2]); px(5, 31, 16, 1, p[2]); px(6, 32, 3, 1, p[2]); px(17, 32, 3, 1, p[2]); px(5, 25, 16, 1, '#6f9a4a')
    for (const [x, y, w, h] of [[10, 21, 6, 4], [12, 17, 5, 5], [14, 13, 4, 5], [11, 11, 5, 3], [9, 8, 4, 4], [16, 16, 5, 2], [6, 15, 7, 2]]) { px(x, y, w, h, '#8a5a3a'); px(x, y, 1, h, '#b07a50'); px(x + w - 1, y, 1, h, '#5e3a24') }
    const pad = (x: number, y: number, w: number): void => { px(x + 1, y, w - 2, 2, LEAF[1]); px(x, y + 1, w, 4, LEAF[0]); px(x + 2, y + 1, 4, 1, LEAF[1]); px(x + 1, y + 5, w - 2, 1, LEAF[2]); for (let i = 2; i < w - 2; i += 4) { px(x + i, y + 3, 2, 1, LEAF[2]); px(x + i + 1, y + 2, 1, 1, LEAF[1]) } }
    pad(5, 1, 14); pad(0, 10, 11); pad(15, 11, 11)
    if (t === 2) for (const [x, y] of [[7, 3], [12, 2], [16, 4], [3, 12], [8, 13], [18, 13], [23, 12]]) { px(x, y, 2, 2, '#f7a9c6'); px(x, y, 1, 1, '#ffe3ee') }
  } },
  armour: { w: 20, h: 46, up: 1, draw: (px, t) => {
    const m = t ? s3('#d8a13c #ffe08a #96681c') : METAL
    const plume = t ? CLOTH[4] : CLOTH[0]
    box(px, 2, 41, 14, 5, WOOD[1])
    // The halberd
    px(18, 6, 1, 38, C.woodL); px(17, 3, 3, 8, METAL[0]); px(17, 3, 1, 8, METAL[1]); px(18, 0, 1, 4, METAL[1]); px(16, 5, 1, 4, METAL[2])
    px(8, 0, 4, 2, plume[1]); px(6, 1, 4, 3, plume[0]); px(5, 3, 2, 5, plume[2])
    // Helmet
    px(6, 4, 7, 9, m[0]); px(7, 3, 5, 1, m[1]); px(6, 4, 2, 7, m[1]); px(12, 5, 1, 8, m[2]); px(7, 7, 6, 2, '#15171f'); px(9, 9, 1, 4, m[2]); px(11, 10, 1, 2, m[2]); px(7, 13, 5, 1, m[2])
    // Breastplate, shoulders and arms
    px(4, 14, 11, 11, m[0]); px(4, 14, 11, 1, m[1]); px(5, 15, 2, 8, m[1]); px(9, 15, 1, 10, m[2]); px(14, 15, 1, 10, m[2])
    px(1, 14, 4, 4, m[0]); px(1, 14, 4, 1, m[1]); px(14, 14, 4, 4, m[0]); px(14, 14, 4, 1, m[1]); px(17, 15, 1, 3, m[2])
    px(1, 18, 3, 8, m[0]); px(1, 18, 1, 8, m[1]); px(1, 21, 3, 1, m[2]); px(1, 26, 3, 3, m[2]); px(15, 18, 3, 6, m[0]); px(17, 18, 1, 6, m[2]); px(16, 24, 4, 3, m[2])
    // Skirt and legs
    px(4, 25, 11, 4, m[2]); for (let x = 4; x < 15; x += 2) px(x, 25, 1, 4, m[0])
    for (const x of [5, 10]) { px(x, 29, 4, 10, m[0]); px(x, 29, 1, 10, m[1]); px(x + 3, 29, 1, 10, m[2]); px(x, 33, 4, 1, m[2]); px(x, 32, 4, 1, m[1]); px(x - 1, 39, 5, 2, m[0]); px(x - 1, 39, 5, 1, m[1]) }
  } },
  shelf: { w: 30, h: 21, up: 18, draw: (px, t) => {
    const w = WOOD[[0, 1, 2, 3][t] ?? 0]
    px(0, 15, 30, 3, w[0]); px(0, 15, 30, 1, w[1]); px(0, 17, 30, 1, w[2])
    for (const x of [4, 24]) { px(x, 18, 2, 3, w[2]); px(x, 18, 1, 2, w[0]) }
    if (t === 0) { books(px, 1, 3, 13, 12, 3); leaf(px, 17, 5, 5, 4); leaf(px, 21, 3, 5, 4); leaf(px, 19, 7, 6, 3); px(18, 10, 7, 5, POTS[0][0]); px(18, 10, 7, 1, POTS[0][1]) }
    else if (t === 1) { px(2, 6, 7, 9, '#c79a3e'); px(3, 7, 5, 7, '#8fc4d8'); px(3, 11, 5, 3, '#5fa04e'); books(px, 11, 4, 10, 11, 7); px(23, 10, 5, 5, '#f7f3ea'); px(23, 10, 5, 1, '#6b3a22'); px(28, 11, 1, 3, '#f7f3ea') }
    else if (t === 2) { px(3, 11, 6, 4, '#e8a878'); px(4, 5, 1, 6, LEAF[0]); px(6, 3, 1, 8, LEAF[0]); px(5, 2, 3, 2, '#f7a9c6'); px(3, 5, 3, 2, '#f7a9c6'); px(12, 12, 9, 3, '#a8434a'); px(13, 9, 7, 3, '#3f6ea8'); px(13, 10, 7, 1, '#fff6dc'); px(12, 13, 9, 1, '#fff6dc'); px(23, 8, 5, 7, '#f0c75e'); px(24, 9, 3, 1, '#fff2c4') }
    else { px(2, 8, 5, 7, '#d5dce3'); px(3, 6, 3, 2, '#e5534b'); px(3, 9, 3, 2, '#1c2030'); px(1, 10, 1, 3, '#9aa3ad'); px(7, 10, 1, 3, '#9aa3ad'); px(10, 4, 8, 11, '#30333f'); px(11, 5, 6, 5, '#6cf0c0'); px(12, 12, 1, 1, '#e5534b'); px(15, 12, 1, 1, '#ffd166'); books(px, 20, 4, 9, 11, 5) }
  } },
  pennants: { w: 46, h: 16, up: 28, bare: true, draw: (px, t) => {
    const set = [['#e5534b', '#ffd166', '#4f8f8a'], ['#3f6ea8', '#f7f3ea', '#7cc4ff'], ['#f7a9c6', '#fff6dc', '#c79bff'], ['#4f8f4a', '#f0c75e', '#a8573f'], ['#2b2d42', '#f0b03c', '#2b2d42'], ['#c0453c', '#f7f3ea', '#4f8f4a']][t] ?? []
    const at = (x: number) => 1 + Math.round(4 * Math.sin((x / 45) * Math.PI))
    for (let i = 0; i < 6; i++) {
      const x = 1 + i * 7.5
      const y = at(x + 3)
      for (let j = -1; j < 10; j++) { const k = Math.max(0, 3.6 - j * 0.42); px(x + 3 - k, y + j + 1, Math.round(k * 2) + 1, 1, C.line) }
      for (let j = 0; j < 7; j++) { const k = 2.6 - j * 0.42; if (k >= 0) { px(x + 3 - k, y + j + 1, Math.round(k * 2) + 1, 1, set[i % 3]); px(x + 3 - k, y + j + 1, 1, 1, 'rgba(255,255,255,0.4)') } }
    }
    for (let x = 0; x < 46; x++) px(x, at(x), 1, 1, '#4a3a2a')
  } },
  starrug: { w: 48, h: 46, up: 1, bare: true, draw: (px, t) => {
    const c = CLOTH[t % CLOTH.length]
    const o = CLOTH[(t + 2) % 6]
    // A star with five round points, row by row
    const star = (cx: number, cy: number, r: number, color: string): void => {
      const p = Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5; const k = i % 2 ? r * 0.56 : r; return [cx + Math.cos(a) * k, cy + Math.sin(a) * k * 0.95] })
      for (let y = Math.floor(cy - r); y <= cy + r; y++) {
        const xs: number[] = []
        for (let i = 0; i < 10; i++) { const [x1, y1] = p[i]; const [x2, y2] = p[(i + 1) % 10]; if (y1 <= y + 0.5 !== y2 <= y + 0.5) xs.push(x1 + ((y + 0.5 - y1) / (y2 - y1)) * (x2 - x1)) }
        xs.sort((a, b) => a - b)
        for (let i = 0; i + 1 < xs.length; i += 2) px(xs[i], y, Math.max(1, Math.round(xs[i + 1]) - Math.round(xs[i])), 1, color)
      }
    }
    star(24.5, 26, 23.5, 'rgba(60,25,10,0.22)'); star(24, 24.5, 23.5, c[2]); star(24, 24.5, 21, '#e8cf96'); star(24, 24.5, 19, c[0]); star(24, 24.5, 12, '#e8cf96'); star(24, 24.5, 10, o[0]); star(24, 24.5, 4, o[1])
  } },
  ...MORE_ART
}

export interface Sprite { img: HTMLCanvasElement; /** From the top-left corner of its tiles. */ dx: number; dy: number }

/** More than the largest building has room for, so that nothing is drawn again for every frame. */
const cache = new Limited<Sprite>(800)
const mirrored = (img: HTMLCanvasElement): HTMLCanvasElement => paint(img.width, img.height, (_, g) => { g.translate(img.width, 0); g.scale(-1, 1); g.drawImage(img, 0, 0) })

/** Between the side walls of the building that's painted, in pixels. */
let walls: { left: number; right: number } | null = null
export function setWalls(left: number, right: number): void { walls = { left, right } }
/** Many pictures are wider than their tiles. Beside a wall they move over, so that only the outline is on it. */
function moveOver(p: Pick<Placed, 'item' | 'turn'> & { x: number }, s: Sprite): number {
  const { kind } = ITEM[p.item]
  if (!walls || kind === 'wall' || kind === 'floor' || placeOf(p.item)) return 0
  const x = p.x * 16
  if (x < walls.left || x + sizeOf(p).w * 16 > walls.right) return 0
  const left = walls.left - 1 - x - s.dx
  const right = walls.right + 1 - x - s.dx - s.img.width
  return left > 0 ? left : Math.min(0, right)
}

/** The picture of something, and where it goes. Desks, the safe and the neon sign draw themselves. `step`: how far the network rack has grown. With its `x` it stays off the walls. */
export function sprite(p: Pick<Placed, 'item' | 'turn' | 'tint'> & { x?: number }, step = 0): Sprite | null {
  const key = `${p.item} ${p.turn} ${p.tint} ${p.item === 'network' ? step : ''}`
  let s = cache.get(key)
  if (!s) {
    const front: Art | null = p.item === 'network' ? RACK_ART[step] : ART[p.item] ?? craftedArt(p.item)
    if (!front) return null
    const a = (sideways(p) && front.side) || front
    const { w, h } = sizeOf(p)
    const img = paint(a.w, a.h, (px, g) => a.draw(px, p.tint, p.turn, g))
    const o = p.turn === 3 || (p.item === 'telescope' && p.turn) ? mirrored(a.bare ? img : outline(img)) : a.bare ? img : outline(img)
    // Wall things hang above the floor line, everything else stands on its tiles.
    const foot = ITEM[p.item].kind === 'wall' ? 0 : h * 16
    s = { img: o, dx: Math.round((w * 16 - o.width) / 2), dy: foot - (a.up ?? 0) - o.height + (a.bare ? 0 : 1) }
    cache.set(key, s)
  }
  const by = p.x === undefined ? 0 : moveOver({ ...p, x: p.x }, s)
  return by ? { ...s, dx: s.dx + by } : s
}
/** How far something beside a wall is moved over, for whoever sits on it. */
export function nudgeOf(p: Placed): number {
  const s = sprite({ item: p.item, turn: p.turn, tint: p.tint })
  return s ? moveOver(p, s) : 0
}

const roofed = new Limited<{ under: HTMLCanvasElement; over: HTMLCanvasElement }>(80)
/** What stands behind whoever is under it and what's in front of them, each as large as its sprite. Null for what has no roof. */
export function partsOfRoofed(p: Pick<Placed, 'item' | 'turn' | 'tint'>): { under: HTMLCanvasElement; over: HTMLCanvasElement } | null {
  const key = `${p.item} ${p.turn} ${p.tint}`
  let s = roofed.get(key)
  if (!s) {
    const parts = craftedParts(p.item)
    if (!parts) return null
    const img = (a: Art) => { const c = paint(a.w, a.h, (px, g) => a.draw(px, p.tint, p.turn, g)); return a.bare ? c : outline(c) }
    s = { under: img(parts.under), over: img(parts.over) }
    roofed.set(key, s)
  }
  return s
}

/* ---------- Walls and floors ---------- */

type Tile = (px: Px, x: number, y: number, w: number, h: number, rnd: () => number) => void

const planks = (tones: string[], gap: string, shine: string): Tile => (px, x0, y0, w, h, rnd) => {
  for (let y = y0; y < y0 + h; y += 8) {
    let x = x0 - Math.floor(rnd() * 30)
    while (x < x0 + w) {
      const len = 34 + Math.floor(rnd() * 30)
      const a = Math.max(x0, x)
      const b = Math.min(x0 + w, x + len)
      if (b > a) {
        px(a, y, b - a, 8, tones[Math.floor(rnd() * tones.length)])
        px(a, y, b - a, 1, shine)
        px(a, y + 7, b - a, 1, gap)
        px(b - 1, y, 1, 8, gap)
        for (let i = 0; i < 3; i++) if (b - a > 16) px(a + 3 + Math.floor(rnd() * (b - a - 14)), y + 2 + Math.floor(rnd() * 4), 4 + Math.floor(rnd() * 7), 1, 'rgba(60,30,15,0.2)')
      }
      x += len
    }
  }
}
const carpet = (a: string, b: string, line: string): Tile => (px, x0, y0, w, h, rnd) => {
  for (let y = y0; y < y0 + h; y += 16) for (let x = x0; x < x0 + w; x += 16) {
    const turned = ((x - x0) / 16 + (y - y0) / 16) % 2
    px(x, y, 16, 16, turned ? a : b)
    for (let i = 0; i < 9; i++) px(x + Math.floor(rnd() * 15), y + Math.floor(rnd() * 15), turned ? 2 : 1, turned ? 1 : 2, 'rgba(255,255,255,0.09)')
    px(x + 15, y, 1, 16, line)
    px(x, y + 15, 16, 1, line)
  }
}

export const FLOOR_ART: Tile[] = [
  planks(['#cf9257', '#c98b51', '#d4995f', '#c5864b'], '#a0653a', 'rgba(255,225,170,0.28)'),
  planks(['#7a4a30', '#714329', '#825236', '#6a3e27'], '#4b2a1a', 'rgba(255,220,180,0.14)'),
  carpet('#7f8794', '#868e9b', 'rgba(40,45,60,0.18)'),
  (px, x0, y0, w, h) => {
    for (let y = y0; y < y0 + h; y += 16) for (let x = x0; x < x0 + w; x += 16) {
      const dark = ((x - x0) / 16 + (y - y0) / 16) % 2
      px(x, y, 16, 16, dark ? '#4f7f7c' : '#efe6d2'); px(x, y, 16, 1, 'rgba(255,255,255,0.35)'); px(x + 15, y, 1, 16, 'rgba(0,0,0,0.14)'); px(x, y + 15, 16, 1, 'rgba(0,0,0,0.14)'); px(x + 3, y + 3, 4, 1, 'rgba(255,255,255,0.3)')
    }
  },
  (px, x0, y0, w, h, rnd) => {
    px(x0, y0, w, h, '#a7a8ab')
    for (let i = 0; i < (w * h) / 90; i++) px(x0 + Math.floor(rnd() * (w - 6)), y0 + Math.floor(rnd() * h), 2 + Math.floor(rnd() * 5), 1, i % 2 ? 'rgba(255,255,255,0.16)' : 'rgba(60,60,75,0.1)')
    for (let x = x0 + 64; x < x0 + w; x += 64) px(x, y0, 1, h, 'rgba(60,60,75,0.28)')
    for (let y = y0 + 48; y < y0 + h; y += 48) px(x0, y, w, 1, 'rgba(60,60,75,0.28)')
  },
  (px, x0, y0, w, h) => {
    // Parquet: blocks of four boards, turned by turns
    const t = ['#c08a56', '#b67e4a', '#cb9864', '#b07848']
    for (let y = y0; y < y0 + h; y += 16) for (let x = x0; x < x0 + w; x += 16) {
      const turned = ((x - x0) / 16 + (y - y0) / 16) % 2
      for (let i = 0; i < 4; i++) {
        const c = t[(i * 3 + (x * 5 + y * 7) / 16) % 4 | 0]
        if (turned) { px(x + i * 4, y, 4, 16, c); px(x + i * 4, y, 1, 16, 'rgba(255,230,180,0.28)'); px(x + i * 4 + 3, y, 1, 16, 'rgba(80,40,15,0.35)') }
        else { px(x, y + i * 4, 16, 4, c); px(x, y + i * 4, 16, 1, 'rgba(255,230,180,0.28)'); px(x, y + i * 4 + 3, 16, 1, 'rgba(80,40,15,0.35)') }
      }
    }
  },
  (px, x0, y0, w, h, rnd) => {
    for (let y = y0; y < y0 + h; y += 32) for (let x = x0; x < x0 + w; x += 32) {
      const W = Math.min(32, x0 + w - x)
      const H = Math.min(32, y0 + h - y)
      px(x, y, W, H, ((x - x0) / 32 + (y - y0) / 32) % 2 ? '#f0edea' : '#e4e0de'); px(x, y, W, 1, '#ffffff'); px(x + W - 1, y, 1, H, '#c4bfc0'); px(x, y + H - 1, W, 1, '#c4bfc0')
      // A vein across some of the slabs, with a branch
      if (rnd() > 0.42) continue
      let vx = Math.floor(rnd() * 14) - 4
      const lean = rnd() < 0.5 ? 1 : -1
      if (lean < 0) vx = W - vx
      for (let i = 0; i < H - 3; i++) {
        vx += rnd() < 0.72 ? lean : 0
        if (vx >= 1 && vx < W - 2) { px(x + vx, y + 1 + i, i % 7 < 4 ? 2 : 1, 1, '#d6ced4'); if (i > 9 && i < 16) px(x + vx - lean * (i - 9), y + 1 + i, 1, 1, '#dcd6da') }
      }
    }
  },
  carpet('#5f8a5a', '#668f60', 'rgba(20,50,30,0.16)'),
  planks(['#e4dccd', '#ddd4c3', '#eae2d5', '#d8cebc'], '#b8ab96', 'rgba(255,255,255,0.5)'),
  (px, x0, y0, w, h) => {
    // Herringbone: boards of four by one, lying and standing by turns along the diagonal
    const t = ['#c48b54', '#b87d47', '#cf9861', '#bd834d', '#c99159']
    const mod = (n: number) => ((n % 8) + 8) % 8
    for (let j = 0; j < h / 4; j++) for (let i = 0; i < w / 4; i++) {
      const d = mod(i - j)
      const lying = d < 4
      const [x, y] = [x0 + i * 4, y0 + j * 4]
      px(x, y, 4, 4, t[lying ? (((i - d) * 3 + j * 7) % 5 + 5) % 5 : ((i * 7 + (j - 7 + d) * 3) % 5 + 5) % 5])
      if (lying) { px(x, y, 4, 1, 'rgba(255,232,190,0.3)'); px(x, y + 3, 4, 1, 'rgba(80,40,15,0.32)'); if (d === 3) px(x + 3, y, 1, 4, 'rgba(80,40,15,0.32)') }
      else { px(x, y, 1, 4, 'rgba(255,232,190,0.3)'); px(x + 3, y, 1, 4, 'rgba(80,40,15,0.32)'); if (d === 4) px(x, y + 3, 4, 1, 'rgba(80,40,15,0.32)') }
    }
  },
  (px, x0, y0, w, h, rnd) => {
    px(x0, y0, w, h, '#ddd5ca')
    const chips = ['#b9604a', '#7f8a94', '#f7f3ea', '#c9a25e', '#5f7f78', '#a8988a', '#efe8dc']
    for (let i = 0; i < (w * h) / 34; i++) {
      const [x, y] = [x0 + Math.floor(rnd() * (w - 4)), y0 + Math.floor(rnd() * (h - 3))]
      const c = chips[Math.floor(rnd() * chips.length)]
      const k = rnd()
      if (k > 0.75) { px(x, y, 3, 2, c); px(x + 1, y - 1, 1, 1, c) } else if (k > 0.35) { px(x, y, 2, 1, c); px(x, y + 1, 1, 1, c) } else px(x, y, 1, 1, c)
    }
    for (let x = x0 + 48; x < x0 + w; x += 48) px(x, y0, 1, h, '#c79a3e')
    for (let y = y0 + 48; y < y0 + h; y += 48) px(x0, y, w, 1, '#c79a3e')
  },
  (px, x0, y0, w, h, rnd) => {
    const t = ['#c2714e', '#b96845', '#cb7c58', '#bd6c4a', '#c67854']
    for (let y = y0; y < y0 + h; y += 16) for (let x = x0; x < x0 + w; x += 16) {
      px(x, y, 16, 16, '#d9b796'); px(x, y, 15, 15, t[Math.floor(rnd() * 5)]); px(x, y, 15, 1, 'rgba(255,220,190,0.35)'); px(x, y, 1, 15, 'rgba(255,220,190,0.2)'); px(x, y + 14, 15, 1, 'rgba(90,35,15,0.25)'); px(x + 14, y, 1, 15, 'rgba(90,35,15,0.18)')
      for (let i = 0; i < 3; i++) px(x + 2 + Math.floor(rnd() * 10), y + 2 + Math.floor(rnd() * 10), 2, 1, rnd() < 0.5 ? 'rgba(90,35,15,0.14)' : 'rgba(255,225,200,0.16)')
    }
  },
  carpet('#34446e', '#3a4b78', 'rgba(10,15,40,0.25)'),
  (px, x0, y0, w, h) => {
    // Tatami: mats of two by one with a cloth edge, each row half a mat further
    for (let y = y0; y < y0 + h; y += 32) for (let x = x0 - (((y - y0) / 32) % 2) * 32; x < x0 + w; x += 64) {
      px(x, y, 64, 32, (x / 64 + y / 32) % 2 | 0 ? '#c8c288' : '#c2bb80')
      for (let j = 1; j < 32; j += 2) px(x, y + j, 64, 1, 'rgba(110,110,50,0.13)')
      for (let i = 7; i < 64; i += 8) px(x + i, y, 1, 32, 'rgba(255,255,220,0.16)')
      px(x, y, 64, 2, '#3f5a48'); px(x, y + 30, 64, 2, '#3f5a48'); for (let i = 3; i < 64; i += 6) { px(x + i, y, 2, 1, '#b99a4a'); px(x + i, y + 31, 2, 1, '#b99a4a') }
      px(x, y, 1, 32, 'rgba(60,60,20,0.45)')
    }
  },
  (px, x0, y0, w, h, rnd) => {
    for (let y = y0; y < y0 + h; y += 32) for (let x = x0; x < x0 + w; x += 32) {
      const W = Math.min(32, x0 + w - x)
      const H = Math.min(32, y0 + h - y)
      px(x, y, W, H, ((x - x0) / 32 + (y - y0) / 32) % 2 ? '#2b2c36' : '#25262f'); px(x, y, W, 1, '#454754'); px(x, y, 1, H, '#363843'); px(x + W - 1, y, 1, H, '#17181f'); px(x, y + H - 1, W, 1, '#17181f')
      if (rnd() > 0.55) continue
      let vx = Math.floor(rnd() * 14) - 2
      const lean = rnd() < 0.5 ? 1 : -1
      const gold = rnd() < 0.3
      if (lean < 0) vx = W - vx
      for (let i = 0; i < H - 3; i++) {
        vx += rnd() < 0.7 ? lean : 0
        if (vx >= 1 && vx < W - 2) { px(x + vx, y + 1 + i, i % 9 < 3 ? 2 : 1, 1, gold ? '#8f7440' : '#6a6c7c'); if (i > 9 && i < 17) px(x + vx - lean * (i - 9), y + 1 + i, 1, 1, gold ? '#6e5a34' : '#4c4e5c') }
      }
    }
  },
  (px, x0, y0, w, h, rnd) => {
    // The carpet of every arcade there ever was
    px(x0, y0, w, h, '#241c40')
    for (let i = 0; i < (w * h) / 40; i++) px(x0 + Math.floor(rnd() * w), y0 + Math.floor(rnd() * h), 1, 1, i % 3 ? '#352a5c' : '#5a4a8a')
    const ink = ['#e0559a', '#3fb8a8', '#d8a83c', '#4f8fd0', '#9a6ad0']
    for (let y = y0; y < y0 + h; y += 24) for (let x = x0; x < x0 + w; x += 24) {
      const c = ink[Math.floor(rnd() * 5)]
      const [a, b] = [x + 3 + Math.floor(rnd() * 8), y + 3 + Math.floor(rnd() * 8)]
      const k = Math.floor(rnd() * 5)
      if (k === 0) for (let i = 0; i < 14; i++) px(a + i, b + 4 + Math.round(2.5 * Math.sin(i * 0.9)), 1, 2, c)
      else if (k === 1) for (let i = 0; i < 8; i++) { px(a + 5 - i * 0.6, b + i, 1, 1, c); px(a + 5 + i * 0.6, b + i, 1, 1, c); if (i === 7) px(a + 1, b + i, 9, 1, c) }
      else if (k === 2) { oval(px, a + 5, b + 5, 5, 5, c); oval(px, a + 5, b + 5, 3, 3, '#241c40') }
      else if (k === 3) for (let i = 0; i < 4; i++) { px(a + i * 3, b + (i % 2) * 4, 3, 1, c); px(a + 2 + i * 3, b, 1, 5, c) }
      else { px(a + 3, b, 2, 8, c); px(a, b + 3, 8, 2, c) }
    }
  },
  ...MORE_FLOORS
]

/** Wallpaper above, panelling below: `h` is the height of the wall. */
export const WALL_ART: Tile[] = [
  (px, x, y, w, h) => {
    px(x, y, w, h, '#7fa99b'); for (let i = 0; i < w; i += 12) px(x + i, y, Math.min(6, w - i), h, '#78a294')
    for (let j = 4; j < h - 16; j += 10) for (let i = 3 + ((j / 10) % 2 | 0) * 6; i < w - 2; i += 12) { px(x + i, y + j, 1, 3, '#a9cdb4'); px(x + i - 1, y + j, 3, 1, '#c5e0c0') }
    wainscot(px, x, y + h - 14, w, WOOD[0])
  },
  (px, x, y, w, h) => { px(x, y, w, h, '#efe2c4'); for (let i = 0; i < w; i += 16) px(x + i, y, 1, h, '#e4d5b2'); wainscot(px, x, y + h - 14, w, WOOD[2]) },
  (px, x, y, w, h, rnd) => {
    px(x, y, w, h, '#8f4a38')
    for (let j = 0; j < h; j += 6) for (let i = -((j / 6) % 2) * 6; i < w; i += 12) { const a = Math.max(0, i); const b = Math.min(w, i + 11); if (b > a) { px(x + a, y + j, b - a, 5, ['#b0604a', '#a8573f', '#bb6d55', '#9d4f3a'][Math.floor(rnd() * 4)]); px(x + a, y + j, b - a, 1, 'rgba(255,210,180,0.2)') } }
    px(x, y + h - 3, w, 3, C.woodD)
  },
  (px, x, y, w, h, rnd) => { px(x, y, w, h, '#2c3a66'); for (let i = 0; i < w * h / 130; i++) { const a = Math.floor(rnd() * (w - 3)); const b = Math.floor(rnd() * (h - 20)); px(x + a + 1, y + b, 1, 3, '#f0d890'); px(x + a, y + b + 1, 3, 1, '#f0d890') } wainscot(px, x, y + h - 14, w, WOOD[3]) },
  (px, x, y, w, h) => { px(x, y, w, h, '#d08a68'); for (let i = 0; i < w; i += 14) for (let j = 2; j < h - 15; j += 12) { px(x + i + 4, y + j, 6, 6, '#c27a58'); px(x + i + 6, y + j + 2, 2, 2, '#f0c4a0') } wainscot(px, x, y + h - 14, w, WOOD[1]) },
  (px, x, y, w, h) => { px(x, y, w, h, '#8f5a38'); for (let i = 0; i < w; i += 13) { px(x + i, y, 1, h, '#5f3820'); px(x + i + 1, y, 1, h, '#b57a4e'); for (let j = 5; j < h; j += 11) px(x + i + 4, y + j + (i % 5), 5, 1, '#7a4a2c') } px(x, y + h - 3, w, 3, '#5f3820'); px(x, y + 8, w, 2, '#b57a4e'); px(x, y + 10, w, 1, '#5f3820') },
  (px, x, y, w, h, rnd) => { px(x, y, w, h, '#b4b5ba'); for (let i = 0; i < w * h / 60; i++) px(x + Math.floor(rnd() * (w - 4)), y + Math.floor(rnd() * h), 2 + Math.floor(rnd() * 3), 1, i % 2 ? '#bfc0c6' : '#a6a7ad'); for (let i = 40; i < w; i += 40) { px(x + i, y, 1, h, '#94959c'); for (const j of [5, h - 9]) { px(x + i - 6, y + j, 2, 2, '#94959c'); px(x + i + 5, y + j, 2, 2, '#94959c') } } px(x, y + h - 2, w, 2, '#83848c') },
  (px, x, y, w, h, rnd) => {
    px(x, y, w, h, '#f4d5dc')
    for (let i = 0; i < w; i += 34) { for (let j = 0; j < 24; j++) px(x + Math.min(w - 2, i + 4 + Math.floor(j * 0.9)), y + 30 - j, 2, 1, '#9c6a58') }
    for (let i = 0; i < w * h / 70; i++) { const a = Math.floor(rnd() * (w - 3)); const b = Math.floor(rnd() * (h - 18)); px(x + a, y + b, 3, 2, i % 3 ? '#f09ab4' : '#ffffff'); px(x + a + 1, y + b - 1, 1, 1, '#f7b9cb') }
    wainscot(px, x, y + h - 14, w, WOOD[2])
  },
  (px, x, y, w, h) => { px(x, y, w, h, '#33466f'); for (let i = 0; i < w; i += 16) { px(x + i, y, 8, h, '#2a3a60'); px(x + i + 7, y, 1, h, '#c9b98c'); px(x + i + 15, y, 1, h, '#4a5f8c') } wainscot(px, x, y + h - 14, w, WOOD[2]) },
  (px, x, y, w, h) => {
    const [c, l, d] = ['#a3b496', '#c0cfb2', '#7f9074']
    px(x, y, w, h, c); px(x, y + 3, w, 1, l); px(x, y + 4, w, 1, d)
    const panel = (a: number, b: number, W: number, H: number): void => { px(a, b, W, 1, d); px(a, b, 1, H, d); px(a, b + H, W + 1, 1, l); px(a + W, b, 1, H, l); px(a + 2, b + 2, W - 3, H - 3, '#a9ba9c') }
    for (let i = 4; i < w; i += 32) { panel(x + i, y + 8, 24, 20); panel(x + i, y + 34, 24, 6) }
    px(x, y + 31, w, 1, l); px(x, y + 32, w, 1, d); px(x, y + h - 4, w, 4, '#e8e4d8'); px(x, y + h - 4, w, 1, '#ffffff')
  },
  (px, x, y, w, h, rnd) => {
    px(x, y, w, h, '#c9c5bd')
    for (let j = 0; j < h; j += 6) for (let i = -((j / 6) % 2) * 6; i < w; i += 12) { const a = Math.max(0, i); const b = Math.min(w, i + 11); if (b > a) { px(x + a, y + j, b - a, 5, ['#eeebe4', '#e8e4dc', '#f4f1eb', '#e3dfd6'][Math.floor(rnd() * 4)]); px(x + a, y + j, b - a, 1, '#ffffff'); if (rnd() < 0.12) px(x + a + 2, y + j + 2, 4, 1, '#d3cdc2') } }
    px(x, y + h - 3, w, 3, '#8a8478')
  },
  (px, x, y, w, h, rnd) => {
    px(x, y, w, h, '#1f4538')
    const frond = (a: number, b: number, lean: number, [c, l]: [string, string]): void => {
      // A stem with pointed leaves on both sides
      for (let i = 0; i < 20; i++) { const sx = a + (lean * i * i) / 26; const k = Math.round(6 * Math.sin((i / 20) * Math.PI)); if (i % 3 < 2) { px(sx - k, b + i + (k >> 1), k, 1, c); px(sx + 1, b + i + (k >> 1), k, 1, c) } px(sx, b + i, 1, 2, l) }
    }
    const broad = (a: number, b: number): void => { oval(px, a, b, 6, 7, '#3f8a58'); oval(px, a - 1, b - 1, 4, 5, '#56a56c'); px(a, b - 7, 1, 15, '#8ccf92'); for (const j of [-3, 1, 4]) { px(a - 5, b + j, 3, 1, '#1f4538'); px(a + 3, b + j + 1, 3, 1, '#1f4538') } }
    for (let i = -4; i < w + 8; i += 11) frond(x + i, y - 2 + Math.floor(rnd() * 26), rnd() < 0.5 ? 1 : -1, ['#2c5e48', '#3b7758'])
    for (let i = 3; i < w + 8; i += 19) frond(x + i + Math.floor(rnd() * 6), y + Math.floor(rnd() * 24), rnd() < 0.5 ? 1 : -1, ['#357a54', '#6bb27c'])
    for (let i = 10; i < w + 8; i += 27) broad(x + i + Math.floor(rnd() * 8), y + 8 + Math.floor(rnd() * 22))
    for (let i = 24; i < w; i += 61) { const b = y + 8 + Math.floor(rnd() * 18); px(x + i, b, 5, 3, '#f08a6a'); px(x + i + 1, b - 1, 3, 5, '#f7a98a'); px(x + i + 2, b + 1, 1, 1, '#ffe08a') }
    px(x, y + h - 4, w, 4, C.woodD); px(x, y + h - 4, w, 1, C.wood)
  },
  (px, x, y, w, h, rnd) => {
    for (const [i, c] of ['#6fb4e4', '#82c1ea', '#97ceef', '#b0dbf3', '#c9e8f6'].entries()) { px(x, y + i * 9, w, 12, c); if (i) for (let a = 0; a < w; a += 4) px(x + a, y + i * 9 - 1, 2, 1, c) }
    for (let i = 4; i < w; i += 37) {
      const a = x + i + Math.floor(rnd() * 12)
      const b = y + 6 + Math.floor(rnd() * 20)
      const k = rnd() < 0.5 ? 0 : 4
      px(a + 2, b + 4, 16 + k, 4, '#ffffff'); px(a, b + 6, 20 + k, 4, '#ffffff'); px(a + 6, b, 8, 4, '#ffffff'); px(a + 4, b + 2, 12 + k, 2, '#ffffff'); px(a, b + 10, 20 + k, 2, '#dcebf5'); px(a + 14 + k, b + 4, 2, 2, '#dcebf5'); px(a + 6, b + 6, 4, 2, '#eef6fb')
    }
    px(x, y + h - 5, w, 5, '#f4f1ea'); px(x, y + h - 5, w, 1, '#ffffff'); px(x, y + h - 1, w, 1, '#b9c4cc')
  },
  (px, x, y, w, h) => {
    // Fans in rows, like scales
    px(x, y, w, h, '#1d2f36')
    for (let j = 0, row = 0; j < h + 8; j += 8, row++) for (let i = -(row % 2) * 10; i < w + 10; i += 20) for (const [r, c] of [[10, '#c9a24a'], [9, '#1d2f36'], [7, '#8f7434'], [6, '#24404a'], [3, '#c9a24a'], [2, '#1d2f36']] as const) {
      for (let k = 0; k <= r; k++) { const q = Math.floor(Math.sqrt(r * r - k * k)); if (q && y + j - k >= y) px(x + i + 10 - q, y + j - k, q * 2, 1, c) }
    }
    px(x, y + h - 9, w, 9, '#141f24'); px(x, y + h - 9, w, 1, '#e8c86a'); px(x, y + h - 7, w, 1, '#8f7434'); for (let i = 0; i < w; i += 10) px(x + i + 4, y + h - 5, 2, 3, '#c9a24a')
  },
  (px, x, y, w, h) => {
    const [l, k] = ['#cfe2f7', '#8fb4de']
    px(x, y, w, h, '#2f5f9e'); for (let i = 0; i < w; i += 8) px(x + i, y, 1, h, i % 40 ? '#3a6bab' : '#4a7cbb'); for (let j = 4; j < h; j += 8) px(x, y + j, w, 1, '#3a6bab')
    for (let i = 6; i < w; i += 96) {
      // A floor plan, a gear and a car, with their measurements
      px(x + i, y + 8, 28, 1, l); px(x + i, y + 27, 28, 1, l); px(x + i, y + 8, 1, 20, l); px(x + i + 27, y + 8, 1, 20, l); px(x + i + 12, y + 8, 1, 11, l); px(x + i + 12, y + 18, 9, 1, l); px(x + i, y + 32, 28, 1, k); px(x + i, y + 30, 1, 5, k); px(x + i + 27, y + 30, 1, 5, k)
      const [a, b] = [x + i + 48, y + 20]
      for (let q = 0; q < 24; q++) { const v = (q / 24) * Math.PI * 2; px(a + Math.cos(v) * 8, b + Math.sin(v) * 8, 1, 1, l); if (q % 3 === 0) px(a + Math.cos(v) * 10 - 0.5, b + Math.sin(v) * 10 - 0.5, 2, 2, l); if (q % 2) px(a + Math.cos(v) * 3, b + Math.sin(v) * 3, 1, 1, l) }
      px(a - 13, b, 27, 1, k)
      const [c, d] = [x + i + 68, y + 18]
      px(c, d + 4, 20, 1, l); px(c, d + 4, 1, 6, l); px(c + 19, d + 4, 1, 6, l); px(c, d + 9, 20, 1, l); px(c + 5, d, 9, 1, l); px(c + 4, d + 1, 1, 3, l); px(c + 14, d + 1, 1, 3, l); px(c + 9, d, 1, 4, l); for (const q of [3, 13]) { px(c + q, d + 8, 4, 4, l); px(c + q + 1, d + 9, 2, 2, '#2f5f9e') } px(c, d + 15, 20, 1, k)
    }
    px(x, y + h - 4, w, 4, '#e8e4d8'); px(x, y + h - 4, w, 1, '#ffffff')
  },
  (px, x, y, w, h) => {
    px(x, y, w, h, '#c79a3e'); for (let i = 0; i < w; i += 2) px(x + i, y, 1, h, '#c3953a')
    const motif = ['....a....', '...aba...', '..abbba..', '.a.aba.a.', 'aba.a.aba', 'abbaaabba', '.aabbbaa.', '...aba...', '..a.a.a..', '.aa.a.aa.', '....a....']
    for (let j = 0, row = 0; j < h - 12; j += 12, row++) for (let i = -(row % 2) * 9; i < w; i += 18) motif.forEach((line, b) => [...line].forEach((q, a) => { if (q !== '.' && i + 4 + a >= 0) px(x + i + 4 + a, y + j + b, 1, 1, q === 'a' ? '#f0cf7a' : '#e0b552') }))
    wainscot(px, x, y + h - 14, w, WOOD[1])
  },
  ...MORE_WALLS
]

function wainscot(px: Px, x: number, y: number, w: number, [c, l, d]: Shade): void {
  px(x, y, w, 14, c)
  for (let i = 0; i < w; i += 9) { px(x + i, y + 2, 1, 10, d); px(x + i + 1, y + 2, 1, 10, l) }
  px(x, y, w, 1, l)
  px(x, y + 1, w, 1, d)
  px(x, y + 12, w, 2, d)
}

export { box, BOOKS, CLOTH, oval, WOOD, type Shade, type Tile }

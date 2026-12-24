/** Everything that can stand, hang or lie in the office, drawn in code. Tiles are 16 pixels. */
import { ITEM, sizeOf, type Placed } from '../../../shared/office'
import { C, outline, paint, type Px } from '../room/art'

/** Normal, light, dark. */
type Shade = [string, string, string]
const s3 = (s: string) => s.split(' ') as Shade
const CLOTH = ['#a8434a #cf6a68 #7a2f3a', '#3f8f8a #62b5ac #2b6765', '#d8a13c #f0c75e #a87820', '#3f5a8c #5b79ae #2c4070', '#7d4f94 #a072b6 #5b3670', '#6f9a5c #93bd7c #4d7040'].map(s3)
const WOOD: Shade[] = ['#ad6a3c #cf8f54 #8f5330', '#6b3a22 #8f5330 #4b2517', '#e8e2d4 #ffffff #b9b19c', '#3a3d4a #5c6172 #262833', '#a34f3a #c96f52 #7a3628'].map(s3)
const POTS: Shade[] = ['#b9603c #eea874 #8d4329', '#e8e2d4 #ffffff #b9b19c', '#3f6ea8 #6f9cd6 #2a4a78', '#d8a13c #f3d27a #a87820'].map(s3)
const LEAF: Shade = ['#4f8f4a', '#86c06a', '#336b38']
const METAL: Shade = ['#9aa3ad', '#d5dce3', '#6b737d']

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

interface Art {
  /** Size of the drawing; its bottom middle goes on the bottom middle of the tiles. */
  w: number
  h: number
  draw: (px: Px, tint: number, turn: number, g: CanvasRenderingContext2D) => void
  /** Pixels between it and the front edge of its tiles. */
  up?: number
  /** No dark outline around it. */
  bare?: true
}

/** Hanging on the wall: `up` is then the distance from the floor. */
export const ART: Record<string, Art> = {
  board: { w: 46, h: 42, up: 2, draw: (px) => {
    for (const x of [4, 39]) px(x, 28, 3, 14, C.woodD)
    box(px, 0, 0, 46, 32, [C.woodL, C.woodH, C.wood])
    px(3, 3, 40, 26, '#c49a62')
    px(3, 3, 40, 1, '#9c7640')
    for (let i = 0; i < 26; i++) px(4 + ((i * 13) % 37), 5 + ((i * 7) % 22), 1, 1, '#b08650')
  } },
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
  meeting: { w: 62, h: 34, up: 3, draw: (px, t) => {
    const w = WOOD[[0, 1, 2][t] ?? 0]
    for (const x of [7, 51]) px(x, 22, 4, 12, w[2])
    px(2, 2, 58, 18, w[0]); px(0, 4, 62, 14, w[0]); px(2, 2, 58, 1, w[1]); px(0, 4, 1, 14, w[1])
    grain(px, 3, 4, 56, 13, w)
    px(0, 18, 62, 3, w[2]); px(2, 20, 58, 2, w[2])
    for (const [x, y] of [[8, 5], [26, 4], [44, 6], [14, 12], [36, 12]]) { px(x, y, 8, 5, C.paperL); px(x + 1, y + 1, 5, 1, '#b9a98c'); px(x + 1, y + 3, 4, 1, '#b9a98c') }
    px(24, 11, 4, 4, '#f7f3ea'); px(25, 11, 2, 1, '#6b3a22')
  } },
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
  } },
  pool: { w: 62, h: 36, up: 2, draw: (px, t) => {
    const c = ([s3('#2f7d5b #45a077 #215a41'), s3('#3f6ea8 #6494cc #2c4f7e'), s3('#8a2c2a #b04a42 #641e1e')] as Shade[])[t]
    for (const x of [4, 52]) { px(x, 24, 6, 12, C.woodD); px(x, 24, 2, 12, C.wood) }
    px(0, 0, 62, 24, C.woodM); px(0, 0, 62, 1, C.woodH); px(0, 24, 62, 5, C.woodD); px(0, 24, 62, 1, C.wood)
    px(4, 3, 54, 18, c[0]); px(4, 3, 54, 1, c[2]); px(4, 3, 1, 18, c[2])
    for (const x of [3, 30, 57]) for (const y of [2, 20]) px(x, y, 3, 3, '#15171f')
    ;[['#fff6dc', 14, 11], ['#f0c75e', 42, 8], ['#c0453c', 45, 11], ['#3f6ea8', 42, 14], ['#30303a', 48, 9], ['#7d4f94', 48, 13], ['#e07fa6', 25, 7]].forEach(([k, x, y]) => { px(x as number, y as number, 3, 3, k as string); px(x as number, y as number, 1, 1, '#ffffff') })
    for (let i = 0; i < 16; i++) px(16 + i, 16 + Math.floor(i / 6), 1, 1, C.woodH)
  } },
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
    const c = CLOTH[t % 6]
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
  } },
  armchair: { w: 20, h: 26, up: 0, draw: (px, t, turn) => {
    const c = CLOTH[t % 6]
    px(2, 23, 3, 3, C.woodD); px(15, 23, 3, 3, C.woodD)
    if (turn) { px(1, 2, 18, 21, c[0]); px(3, 0, 14, 3, c[0]); px(3, 0, 14, 1, c[1]); px(1, 21, 18, 2, c[2]); px(0, 8, 3, 15, c[0]); px(17, 8, 3, 15, c[0]); px(19, 9, 1, 14, c[2]); return }
    px(2, 1, 16, 12, c[0]); px(4, 0, 12, 1, c[1]); px(5, 3, 10, 1, c[1])
    px(4, 12, 12, 7, c[1]); px(4, 12, 12, 1, c[2]); px(4, 18, 12, 5, c[0]); px(4, 22, 12, 1, c[2])
    for (const x of [0, 16]) { px(x, 8, 4, 15, c[0]); px(x, 8, 4, 2, c[1]); px(x + 3, 10, 1, 13, c[2]) }
  } },
  beanbag: { w: 18, h: 16, up: 1, draw: (px, t) => {
    const c = CLOTH[t % 6]
    px(2, 5, 14, 11, c[0]); px(0, 8, 18, 7, c[0]); px(5, 1, 8, 5, c[0]); px(7, 0, 4, 2, c[1]); px(3, 6, 6, 1, c[1]); px(2, 7, 2, 3, c[1]); px(1, 14, 16, 2, c[2]); px(16, 9, 2, 5, c[2]); px(9, 2, 1, 9, c[2])
  } },
  coffeetable: { w: 30, h: 17, up: 1, draw: (px, t) => {
    const w = WOOD[[0, 1, 2][t] ?? 0]
    for (const x of [2, 25]) px(x, 10, 3, 7, w[2])
    px(0, 2, 30, 9, w[0]); px(0, 2, 30, 1, w[1]); px(0, 10, 30, 2, w[2]); grain(px, 2, 3, 26, 7, w)
    px(4, 4, 8, 5, '#3f6ea8'); px(4, 4, 8, 1, '#6f9cd6'); px(5, 6, 4, 1, '#fff6dc'); px(20, 1, 5, 5, '#f7f3ea'); px(21, 1, 3, 1, '#6b3a22'); px(25, 2, 1, 2, '#d5cdbb')
  } },
  lamp: { w: 14, h: 42, up: 1, draw: (px, t) => {
    const c = ([s3('#f4d58a #fff2c4 #d6a951'), s3('#e58a8a #ffc2b8 #b85f5a'), s3('#a8d8c4 #d8f4e6 #6fa890'), s3('#c9b8f0 #ece2ff #9480c8')] as Shade[])[t]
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
  } },
  glass: { w: 16, h: 38, up: 4, bare: true, draw: (px) => {
    px(0, 0, 16, 38, 'rgba(190,230,240,0.28)'); px(0, 0, 16, 2, '#8a949e'); px(0, 36, 16, 2, '#6b737d'); px(0, 2, 1, 34, 'rgba(255,255,255,0.5)'); px(15, 2, 1, 34, 'rgba(90,110,120,0.55)')
    for (let i = 0; i < 9; i++) { px(4 + i, 18 - i, 2, 1, 'rgba(255,255,255,0.5)'); px(8 + Math.floor(i / 2), 30 - i, 1, 1, 'rgba(255,255,255,0.45)') }
    px(0, 21, 16, 2, 'rgba(255,255,255,0.35)')
  } },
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
    const c = CLOTH[t % 6]
    const o = CLOTH[(t + 2) % 6]
    oval(px, 32, 23, 32, 22, 'rgba(60,25,10,0.22)'); oval(px, 32, 22, 32, 21, c[2]); oval(px, 32, 22, 29, 19, '#e8cf96'); oval(px, 32, 22, 27, 17, c[0]); oval(px, 32, 22, 19, 12, '#e8cf96'); oval(px, 32, 22, 17, 11, c[2]); oval(px, 32, 22, 9, 6, o[0])
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; px(31 + Math.cos(a) * 23, 21 + Math.sin(a) * 14.5, 2, 2, o[0]) }
  } },
  carpet: { w: 80, h: 46, up: 1, bare: true, draw: (px, t) => {
    const c = CLOTH[t % 6]
    const o = CLOTH[(t + 3) % 6]
    px(2, 2, 78, 44, 'rgba(60,25,10,0.22)'); px(1, 0, 78, 44, c[0]); for (let y = 1; y < 44; y += 2) { px(0, y, 1, 1, '#e8cf96'); px(79, y, 1, 1, '#e8cf96') }
    px(4, 3, 72, 1, '#e8cf96'); px(4, 40, 72, 1, '#e8cf96'); px(4, 3, 1, 38, '#e8cf96'); px(75, 3, 1, 38, '#e8cf96'); px(7, 6, 66, 32, c[2])
    for (let y = 9; y < 36; y += 9) for (let x = 11 + ((y / 9) % 2 | 0) * 6; x < 70; x += 12) { px(x, y + 2, 5, 1, o[1]); px(x + 1, y + 1, 3, 3, o[1]); px(x + 2, y, 1, 5, o[1]); px(x + 2, y + 2, 1, 1, c[2]) }
  } },
  mat: { w: 46, h: 14, up: 1, bare: true, draw: (px, t) => {
    const c = CLOTH[t % 6]
    px(1, 1, 46, 13, 'rgba(60,25,10,0.22)'); px(0, 0, 46, 13, c[0]); px(0, 0, 46, 1, c[1]); px(2, 2, 42, 9, c[2]); px(4, 3, 38, 7, c[0]); for (let x = 7; x < 40; x += 6) { px(x, 5, 3, 3, '#e8cf96'); px(x + 1, 6, 1, 1, c[2]) }
  } }
}

export interface Sprite { img: HTMLCanvasElement; /** From the top-left corner of its tiles. */ dx: number; dy: number }

const cache = new Map<string, Sprite>()

/** The picture of something, and where it goes. Desks, the safe and the neon sign draw themselves. */
export function sprite(p: Pick<Placed, 'item' | 'turn' | 'tint'>): Sprite | null {
  const a = ART[p.item]
  if (!a) return null
  const key = `${p.item} ${p.turn} ${p.tint}`
  let s = cache.get(key)
  if (!s) {
    const { w, h } = sizeOf(p)
    const img = paint(a.w, a.h, (px, g) => a.draw(px, p.tint, p.turn, g))
    const o = a.bare ? img : outline(img)
    // Wall things hang above the floor line, everything else stands on its tiles.
    const foot = ITEM[p.item].kind === 'wall' ? 0 : h * 16
    s = { img: o, dx: Math.round((w * 16 - o.width) / 2), dy: foot - (a.up ?? 0) - o.height + (a.bare ? 0 : 1) }
    cache.set(key, s)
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
  carpet('#5f8a5a', '#668f60', 'rgba(20,50,30,0.16)')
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
  }
]

function wainscot(px: Px, x: number, y: number, w: number, [c, l, d]: Shade): void {
  px(x, y, w, 14, c)
  for (let i = 0; i < w; i += 9) { px(x + i, y + 2, 1, 10, d); px(x + i + 1, y + 2, 1, 10, l) }
  px(x, y, w, 1, l)
  px(x, y + 1, w, 1, d)
  px(x, y + 12, w, 2, d)
}

export { box, BOOKS, CLOTH, oval, WOOD, type Shade }

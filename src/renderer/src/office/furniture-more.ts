/**
 * More things to buy, more wallpapers and more floors, in the way of furniture.ts, which adds them to its own lists.
 * What moves or glows is here as well: overlay.ts asks LIVE and LAMPS for whatever it doesn't know itself.
 * This file imports nothing from furniture.ts but types, or the two would wait for each other.
 */
import type { Placed } from '../../../shared/office'
import { C, type Px } from '../room/art'
import type { Art, Shade, Tile } from './furniture'
import type { Scene } from './overlay'
import type { Lamp } from './world'

type G = CanvasRenderingContext2D
const s3 = (s: string): Shade => s.split(' ') as Shade
const WOODS = ['#ad6a3c #cf8f54 #8f5330', '#6b3a22 #8f5330 #4b2517', '#e8e2d4 #ffffff #b9b19c', '#3a3d4a #5c6172 #262833'].map(s3)
const DYES = ['#a8434a #cf6a68 #7a2f3a', '#3f8f8a #62b5ac #2b6765', '#d8a13c #f0c75e #a87820', '#3f5a8c #5b79ae #2c4070', '#7d4f94 #a072b6 #5b3670', '#6f9a5c #93bd7c #4d7040'].map(s3)
const LEAF = s3('#4f8f4a #86c06a #336b38')
const METAL = s3('#9aa3ad #d5dce3 #6b737d')
const BRASS = s3('#c79a3e #f3d27a #8d6420')
const BONE = s3('#e9dfc4 #fffaf0 #b8a986')

const box = (px: Px, x: number, y: number, w: number, h: number, [c, l, d]: Shade): void => { px(x, y, w, h, c); px(x, y, w, 1, l); px(x, y + h - 1, w, 1, d); px(x + w - 1, y + 1, 1, h - 2, d) }
const oval = (px: Px, cx: number, cy: number, rx: number, ry: number, c: string): void => {
  for (let y = -ry; y <= ry; y++) { const w = Math.floor(rx * Math.sqrt(1 - (y * y) / (ry * ry || 1))); if (w > 0) px(cx - w, cy + y, w * 2, 1, c) }
}
const line = (px: Px, x0: number, y0: number, x1: number, y1: number, c: string, thick = 1): void => {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)
  for (let i = 0; i <= n; i++) px(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), thick, thick, c)
}
/** A picture made of letters, each with its colour. */
const map = (px: Px, x: number, y: number, rows: string[], ink: Record<string, string>, k = 1): void => rows.forEach((row, j) => [...row].forEach((q, i) => { if (ink[q]) px(x + i * k, y + j * k, k, k, ink[q]) }))
const flip = (g: G, w: number): void => { g.translate(w, 0); g.scale(-1, 1) }
/** The same rug a quarter turn round. */
const quarter = (a: Art): Art => ({ ...a, side: { ...a, w: a.h, h: a.w, draw: (px, t, turn, g) => { g.translate(a.h, 0); g.rotate(Math.PI / 2); a.draw(px, t, turn, g) } } })
const leafy = (px: Px, spots: number[][], [c, l, d] = LEAF): void => {
  for (const [x, y, r] of spots) oval(px, x, y + 1, r + 1, r, d)
  for (const [x, y, r] of spots) oval(px, x, y, r, r - 1, c)
  // Light on the upper side of each tuft, never beyond its edge
  for (const [x, y, r] of spots) for (let i = 0; i < r * 2; i++) { const [a, b] = [((i * 7) % (r * 2 - 2)) - r + 1, ((i * 5) % Math.max(2, r)) - r + 1]; if (a * a + b * b < (r - 2) ** 2) px(x + a, y + b, 2, 1, i % 3 ? l : c) }
}

/* ---------- Neon shapes ---------- */

const SHAPES: { ink: string; rows: string[] }[] = [
  { ink: '#ff5f8f', rows: ['..##...##..', '.#..#.#..#.', '#....#....#', '#.........#', '#.........#', '.#.......#.', '..#.....#..', '...#...#...', '....#.#....', '.....#.....'] },
  { ink: '#ffc94a', rows: ['..#..#..#..', '...#..#..#.', '..#..#..#..', '...........', '.########..', '.#......###', '.#......#.#', '.#......###', '.#......#..', '..######...'] },
  { ink: '#6cf0c0', rows: ['......###..', '.....#..#..', '....#..#...', '...#..#....', '..#...####.', '.#......#..', '.####..#...', '....#.#....', '...##......', '...#.......'] },
  { ink: '#9fd0ff', rows: ['....###....', '..##.#...#.', '.#..#...###', '#..#.....#.', '#..#.......', '#..#.......', '#...#.....#', '.#...#####.', '..##....#..', '....####...'] },
  { ink: '#c79bff', rows: ['.#.......#.', '#.#.....#.#', '#..#####..#', '#.........#', '#..#...#..#', '#.........#', '#....#....#', '#...#.#...#', '.#.......#.', '..#######..'] },
  { ink: '#7fe07a', rows: ['....###....', '...#...#...', '.#.#...#...', '#.##...#.#.', '#..#...##.#', '.#.#...#..#', '..##...#.#.', '...#...##..', '...#...#...', '.#########.'] }
]
const neon = (px: Px, x: number, y: number, tint: number, on: boolean): void => { const s = SHAPES[tint % SHAPES.length]; map(px, x, y, s.rows, { '#': on ? s.ink : '#6b5a7a' }, 2) }

/* ---------- The world, on paper ---------- */

const WORLD = [
  '..####......................###.........',
  '.########.####.......#..#################',
  '.#########.##.......####################.',
  '...#######..........###################..',
  '....#####..........###.###############...',
  '....####............#...############.#...',
  '.....##............######.####.####......',
  '......##...........#######.##...##.......',
  '........####.......########.....#.#......',
  '........######......######........##.....',
  '........#####........####...........##...',
  '.........####........###.#.........####..',
  '.........###.........##............####..',
  '.........##..............................',
  '.........#...............................'
]

/* ---------- Things ---------- */

export const MORE_ART: Record<string, Art> = {
  gong: { w: 28, h: 34, up: 1, draw: (px) => {
    const w = WOODS[1]
    for (const x of [1, 24]) { box(px, x, 3, 3, 28, w); px(x - 1, 31, 5, 3, w[2]) }
    px(0, 2, 28, 3, w[0]); px(0, 2, 28, 1, w[1]); px(1, 0, 3, 2, w[1]); px(24, 0, 3, 2, w[1]); px(4, 27, 20, 2, w[2])
    px(9, 5, 1, 4, '#e8d4a8'); px(18, 5, 1, 4, '#e8d4a8')
    oval(px, 14, 16, 9, 9, BRASS[2]); oval(px, 14, 15, 9, 8, BRASS[0]); oval(px, 14, 15, 7, 6, BRASS[2]); oval(px, 14, 15, 6, 5, BRASS[0]); oval(px, 14, 15, 3, 2, BRASS[1])
    px(8, 10, 4, 1, BRASS[1]); px(7, 12, 1, 3, BRASS[1])
    px(21, 22, 4, 4, '#a8434a'); px(21, 22, 4, 1, '#cf6a68'); line(px, 23, 26, 21, 31, w[1])
  } },
  hologram: { w: 30, h: 30, up: 2, draw: (px) => {
    oval(px, 15, 20, 15, 8, '#1c1e27'); px(0, 14, 30, 7, '#30333f'); oval(px, 15, 13, 15, 7, '#565b6d'); oval(px, 15, 14, 14, 6, '#30333f'); oval(px, 15, 14, 11, 4, '#1b3a4c'); oval(px, 15, 14, 8, 3, '#2f8fb0'); oval(px, 15, 14, 4, 1, '#a8f0ff')
    for (const x of [2, 8, 20, 26]) px(x, 19 + (x > 5 && x < 24 ? 3 : 0), 3, 1, '#6cf0ff')
    px(11, 24, 8, 2, '#15171f'); px(12, 24, 2, 1, '#5fd38a'); px(15, 24, 2, 1, '#ffc94a'); px(6, 28, 18, 2, '#15171f')
  } },
  gumball: { w: 14, h: 31, up: 1, draw: (px, t) => {
    const c = ([s3('#c0453c #e5736a #8a2c2a'), s3('#3f8f8a #62b5ac #2b6765'), s3('#d8a13c #f3d27a #a87820')])[t] ?? METAL
    px(5, 0, 4, 2, c[0]); px(3, 2, 8, 2, c[0]); px(3, 2, 8, 1, c[1])
    oval(px, 7, 9, 7, 6, '#bfe6f2'); oval(px, 7, 10, 6, 5, '#e8f6fa')
    const pop = ['#e5534b', '#ffd166', '#6fb4e4', '#7fbf5e', '#f7a9c6']
    for (let i = 0; i < 17; i++) { const y = 13 - Math.floor(i / 6) * 2; px(2 + (i % 6) * 2 + (y === 11 ? 0 : 1) - (y < 10 ? 1 : 0), y, 2, 2, pop[(i * 3 + t) % 5]) }
    px(3, 5, 1, 4, '#ffffff'); px(4, 4, 2, 1, '#ffffff')
    px(2, 15, 10, 8, c[0]); px(2, 15, 10, 1, c[1]); px(11, 16, 1, 7, c[2]); px(5, 17, 4, 3, METAL[0]); px(6, 18, 2, 1, METAL[1]); px(5, 21, 4, 2, '#30303a')
    px(5, 23, 4, 5, METAL[0]); px(5, 23, 1, 5, METAL[1]); px(2, 28, 10, 3, c[0]); px(2, 28, 10, 1, c[1]); px(2, 30, 10, 1, c[2])
  } },
  snackbar: { w: 47, h: 41, up: 0, draw: (px, t) => {
    const c = [s3('#a8434a #cf6a68 #7a2f3a'), s3('#3f8f8a #62b5ac #2b6765'), s3('#3f5a8c #5b79ae #2c4070')][t] ?? DYES[0]
    // Under a lit-up shelf of bottles and jars: a cake, buns and crisps on the bar
    box(px, 0, 0, 47, 17, WOODS[1]); px(2, 2, 43, 6, '#351810'); px(2, 10, 43, 7, '#351810'); px(2, 8, 43, 2, WOODS[1][1])
    ;['#4f8f4a', '#d8a13c', '#e8e2d4', '#a83f39', '#6fb4e4', '#c79bff', '#d8a13c', '#4f8f4a', '#e8e2d4', '#a83f39'].forEach((k, i) => { const x = 4 + i * 4; const tall = i % 3 ? 4 : 5; px(x, 8 - tall, 2, tall, k); px(x, 8 - tall, 1, tall, 'rgba(255,255,255,0.4)'); if (tall === 5) px(x, 2, 1, 1, k) })
    box(px, 0, 20, 47, 17, WOODS[0]); px(1, 23, 45, 12, c[0]); for (let x = 1; x < 46; x += 5) { px(x, 23, 1, 12, c[2]); px(x + 1, 23, 1, 12, c[1]) }
    px(-1, 18, 49, 4, '#e8e2d4'); px(0, 18, 47, 1, '#ffffff'); px(0, 21, 47, 1, '#b9b19c')
    px(5, 12, 10, 6, 'rgba(220,240,248,0.6)'); px(6, 14, 8, 4, '#f7a9c6'); px(6, 14, 8, 1, '#fff6dc'); px(9, 12, 2, 2, '#c0453c'); px(9, 11, 2, 1, METAL[1])
    px(20, 15, 10, 3, METAL[0]); for (const x of [20, 24, 27]) { px(x, 13, 3, 2, '#d8954c'); px(x, 13, 3, 1, '#f3bd7a') }
    px(35, 12, 6, 6, '#c0453c'); px(35, 14, 6, 2, '#ffd166'); px(35, 11, 2, 2, '#f7d94a'); px(38, 10, 2, 3, '#f7d94a')
    // Three stools
    for (const x of [5, 20, 35]) { px(x, 28, 8, 3, C.line); px(x + 1, 28, 6, 2, c[1]); px(x + 1, 30, 6, 1, c[2]); px(x + 3, 31, 2, 8, METAL[0]); px(x + 1, 35, 6, 1, METAL[1]); px(x + 1, 39, 6, 2, METAL[2]) }
  } },
  pizzaoven: { w: 30, h: 46, up: 1, draw: (px) => {
    const c = s3('#c9785a #e09a78 #9a5038')
    box(px, 11, 0, 8, 14, c); px(10, 0, 10, 2, '#5a5560'); for (const y of [5, 9]) px(11, y, 8, 1, c[2])
    oval(px, 15, 22, 15, 12, c[2]); px(0, 22, 30, 7, c[0]); oval(px, 15, 21, 15, 11, c[0])
    for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) { const x = 2 + i * 6 + (j % 2) * 3; const y = 13 + j * 3; if (Math.abs(x + 2 - 15) < 14 - Math.max(0, 5 - j * 2)) { px(x, y, 4, 1, j % 2 ? c[1] : c[2]) } }
    // Its mouth, dark but for the fire
    oval(px, 15, 23, 9, 6, '#e8d9c0'); px(6, 23, 18, 6, '#e8d9c0'); oval(px, 15, 24, 7, 5, '#2b1410'); px(8, 24, 14, 5, '#2b1410')
    px(0, 28, 30, 3, '#d8d0c0'); px(0, 28, 30, 1, '#ffffff'); px(0, 30, 30, 1, '#a89f8c')
    box(px, 1, 31, 28, 15, s3('#8a7f78 #aaa098 #645a55')); px(5, 34, 20, 12, '#2b1410')
    for (const [x, y] of [[6, 42], [11, 42], [16, 42], [21, 42], [8, 38], [13, 38], [18, 38]]) { px(x, y, 4, 4, WOODS[1][1]); px(x + 1, y + 1, 2, 2, '#e0b080') }
  } },
  icecream: { w: 31, h: 44, up: 0, draw: (px, t) => {
    const c = [s3('#f7a9c6 #ffd1e0 #d07898'), s3('#8fd3c4 #c0eee2 #5fa898'), s3('#ffd98a #fff0c0 #d8a850')][t] ?? METAL
    px(15, 8, 2, 18, METAL[1])
    for (let j = 0; j < 9; j++) { const k = Math.round(15 * Math.sqrt(1 - ((8 - j) / 9) ** 2)); for (let i = -k; i < k; i++) px(16 + i, j + 1, 1, 1, Math.floor(((i / Math.max(1, k)) + 1) * 3.5) % 2 ? '#ffffff' : c[0]) }
    px(15, 0, 2, 2, c[2]); for (let i = 0; i < 7; i++) px(1 + i * 4 + (i > 3 ? 1 : 0), 10, 3, 2, i % 2 ? '#ffffff' : c[0])
    box(px, 1, 23, 28, 14, c); px(1, 21, 28, 3, '#ffffff'); px(1, 23, 28, 1, c[2]); px(3, 27, 24, 6, '#ffffff')
    // Tubs, and a cone on the front
    ;['#f7a9c6', '#8a5a3c', '#fff0c0', '#a8dcb0'].forEach((k, i) => { px(3 + i * 6, 18, 5, 4, METAL[0]); oval(px, 5 + i * 6 + 1, 18, 2, 2, k); px(4 + i * 6, 17, 1, 1, '#ffffff') })
    map(px, 11, 26, ['..##..', '.####.', '.oooo.', 'oooooo', '.wwww.', '.wxww.', '..ww..', '..w...'], { '#': '#8a5a3c', o: '#f28aae', w: '#e0a860', x: '#b87c3c' })
    for (const x of [7, 23]) { oval(px, x, 39, 5, 4, '#30303a'); oval(px, x, 39, 3, 2, METAL[1]); px(x - 1, 39, 2, 1, '#30303a') }
  } },
  recordplayer: { w: 30, h: 33, up: 1, draw: (px, t) => {
    const w = WOODS[[0, 1, 2][t] ?? 0]
    for (const x of [2, 25]) px(x, 28, 3, 5, w[2])
    box(px, 0, 10, 30, 19, w); px(2, 13, 26, 13, '#351810')
    // Records, back to back
    for (let i = 0; i < 12; i++) { const k = ['#c0453c', '#3f6ea8', '#f0c75e', '#e8e2d4', '#4f8f4a', '#7d4f94', '#30303a'][(i * 3 + t) % 7]; px(3 + i * 2, 15 + (i % 5 === 3 ? 1 : 0), 2, 11, k); px(3 + i * 2, 15 + (i % 5 === 3 ? 1 : 0), 1, 11, 'rgba(255,255,255,0.25)') }
    px(14, 13, 2, 13, w[0])
    // The player with its lid up
    px(5, 0, 17, 5, 'rgba(190,220,235,0.75)'); px(5, 0, 17, 1, '#ffffff'); box(px, 4, 5, 20, 6, s3('#4a4f5c #7a8294 #30333f'))
    oval(px, 12, 7, 6, 2, '#15171f'); oval(px, 12, 7, 2, 1, '#e5534b'); px(20, 5, 1, 1, METAL[1]); line(px, 20, 6, 17, 8, METAL[1])
    px(25, 6, 4, 4, '#a8434a'); px(25, 6, 4, 1, '#cf6a68')
  } },
  chess: { w: 31, h: 26, up: 1, draw: (px) => {
    const w = WOODS[0]
    for (const x of [0, 24]) { px(x, 14, 7, 3, '#a8434a'); px(x, 14, 7, 1, '#cf6a68'); px(x + 1, 17, 1, 8, w[2]); px(x + 5, 17, 1, 8, w[2]) }
    px(14, 15, 3, 9, w[2]); px(10, 23, 11, 2, w[2])
    px(6, 5, 19, 10, w[0]); px(6, 5, 19, 1, w[1]); px(6, 14, 19, 2, w[2])
    for (let j = 0; j < 4; j++) for (let i = 0; i < 8; i++) px(8 + i * 2, 6 + j * 2, 2, 2, (i + j) % 2 ? '#7a4a2c' : '#e8cfa0')
    // White on the left, black on the right, in the middle of a game
    for (const [x, y, k] of [[8, 5, 0], [8, 9, 0], [10, 7, 0], [12, 11, 0], [14, 8, 0], [22, 5, 1], [22, 9, 1], [20, 7, 1], [18, 11, 1], [16, 6, 1]]) { const c = k ? ['#22222a', '#6b7080'] : ['#ffffff', '#c9bfa4']; px(x, y, 2, 3, c[0]); px(x + 1, y + 1, 1, 2, c[1]) }
  } },
  railway: { w: 47, h: 45, up: 1, draw: (px) => {
    for (const x of [3, 40]) { px(x, 34, 4, 11, WOODS[0][2]); px(x, 34, 1, 11, WOODS[0][0]) }
    px(0, 8, 47, 24, '#7fb45a'); px(0, 32, 47, 4, WOODS[0][0]); px(0, 32, 47, 1, WOODS[0][1]); px(0, 35, 47, 1, WOODS[0][2])
    for (let i = 0; i < 50; i++) px((i * 17) % 46, 9 + ((i * 11) % 22), 1, 1, i % 2 ? '#93c56b' : '#6a9c4a')
    // The track
    oval(px, 23, 20, 20, 9, '#8c7b6a'); oval(px, 23, 20, 16, 6, '#7fb45a')
    for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2; px(23 + Math.cos(a) * 18 - 1, 20 + Math.sin(a) * 7.5 - 1, 2, 2, '#5a4030') }
    for (const [rx, ry] of [[19, 8.4], [17, 6.6]]) for (let i = 0; i < 90; i++) { const a = (i / 90) * Math.PI * 2; px(Math.round(23 + Math.cos(a) * rx), Math.round(20 + Math.sin(a) * ry), 1, 1, '#c4c9d4') }
    // A mountain with a tunnel at the back, a pond, a house and two trees
    for (let j = 0; j < 17; j++) { const k = Math.round(1.5 + j * 0.8); px(12 - k, j, k * 2, 1, j < 5 ? '#f4f7fa' : '#8a8090'); px(12 - k, j, Math.max(1, k >> 1), 1, j < 5 ? '#ffffff' : '#a89eae') }
    oval(px, 12, 14, 4, 4, '#2b2430'); px(8, 14, 8, 3, '#2b2430')
    oval(px, 18, 21, 4, 2, '#6fb4e4'); px(16, 20, 3, 1, '#c4e9f5')
    px(26, 17, 9, 6, '#f3e3c0'); px(26, 22, 9, 1, '#c9bfa4'); px(25, 14, 11, 3, '#c0453c'); px(25, 14, 11, 1, '#e5736a'); px(28, 19, 2, 2, '#6fb4e4'); px(32, 19, 2, 4, '#8f5330')
    for (const [x, y] of [[42, 7], [38, 5]]) { px(x + 1, y + 6, 1, 3, '#5a3423'); px(x, y + 1, 3, 5, LEAF[0]); px(x, y + 1, 1, 4, LEAF[1]); px(x + 1, y, 1, 1, LEAF[1]) }
  } },
  pouf: { w: 16, h: 13, up: 1, draw: (px, t) => {
    const [c, l, d] = DYES[t % 6]
    px(1, 2, 14, 9, c); px(0, 4, 16, 6, c); px(3, 0, 10, 2, l); px(1, 2, 14, 2, l); px(1, 11, 14, 2, d); px(6, 1, 4, 1, c); for (const x of [3, 7, 11]) px(x, 5, 1, 6, d); px(15, 5, 1, 5, d)
  } },
  paperlamp: { w: 13, h: 30, up: 1, draw: (px, t) => {
    const c = [s3('#fff0cc #ffffff #e0c898'), s3('#ffc8b0 #ffe8dc #e09a80'), s3('#cfe8d4 #f0fff2 #98c0a0')][t] ?? METAL
    px(1, 0, 11, 28, c[0]); px(1, 0, 3, 28, c[1]); px(10, 0, 2, 28, c[2])
    for (const y of [0, 9, 18, 26]) { px(0, y, 13, 2, WOODS[1][0]); px(0, y, 13, 1, WOODS[1][1]) }
    px(0, 0, 1, 30, WOODS[1][0]); px(12, 0, 1, 30, WOODS[1][2]); px(6, 2, 1, 24, 'rgba(90,50,30,0.5)')
    line(px, 7, 24, 9, 13, '#8a7a5a'); px(8, 14, 3, 2, '#8a9a5a'); px(5, 18, 3, 1, '#8a9a5a')
  } },
  arclamp: { w: 30, h: 50, up: 1, draw: (px, t, turn, g) => {
    if (turn) flip(g, 30)
    const c = [BRASS, s3('#4a4f5c #7a8294 #30333f'), s3('#c0453c #e5736a #8a2c2a')][t] ?? BRASS
    for (let i = 0; i <= 40; i++) { const a = Math.PI + (i / 40) * Math.PI * 0.94; px(Math.round(14 + Math.cos(a) * 10), Math.round(12 + Math.sin(a) * 12), 2, 2, i < 22 ? METAL[1] : METAL[0]) }
    px(4, 12, 2, 34, METAL[0]); px(4, 12, 1, 34, METAL[1])
    px(0, 45, 11, 5, '#e8e4de'); px(0, 45, 11, 1, '#ffffff'); px(0, 49, 11, 1, '#b0aaa4'); px(6, 47, 3, 1, '#c8c2bc')
    oval(px, 23, 16, 7, 6, c[0]); px(16, 16, 14, 2, c[0]); px(17, 13, 2, 4, c[1]); px(20, 10, 4, 1, c[1]); px(16, 18, 14, 1, c[2]); px(28, 13, 1, 5, c[2])
    px(19, 19, 8, 2, '#fff2c0'); px(21, 21, 4, 1, '#ffe08a')
  } },
  nappod: { w: 31, h: 37, up: 0, draw: (px, t) => {
    const c = DYES[[1, 0, 3][t] ?? 1]
    // A white egg, open in front, with a soft inside
    oval(px, 15, 19, 15, 17, '#a9b2c0'); oval(px, 14, 18, 14, 16, '#eef1f5'); oval(px, 10, 10, 7, 6, '#ffffff')
    oval(px, 16, 19, 11, 13, '#8a93a4'); oval(px, 16, 20, 10, 12, c[2]); oval(px, 16, 21, 9, 11, c[0]); px(9, 12, 14, 1, c[1])
    px(7, 23, 18, 6, c[1]); px(7, 23, 18, 1, '#ffffff'); px(7, 28, 18, 2, c[2]); px(11, 13, 10, 6, '#fff6e6'); px(11, 18, 10, 1, '#d8ccb4')
    px(4, 32, 23, 3, '#eef1f5'); px(6, 35, 19, 2, '#6b737d'); px(12, 33, 6, 1, '#6cf0ff'); px(22, 33, 2, 1, '#5fd38a')
  } },
  balloons: { w: 20, h: 43, up: 1, draw: (px, t) => {
    const set = [['#e5534b', '#ffd166', '#6fb4e4'], ['#f7a9c6', '#fff0f4', '#e07fa6'], ['#8fd3c4', '#c79bff', '#ffd98a'], ['#e8c86a', '#f4f0e4', '#30303a']][t] ?? []
    ;[[5, 8], [14, 6], [10, 15]].forEach(([x, y], i) => { line(px, x, y + 6, 10, 37, '#f0e6d8') ; oval(px, x, y, 5, 6, C.line); oval(px, x, y, 4, 5, set[i]); px(x - 2, y - 3, 1, 3, 'rgba(255,255,255,0.85)'); px(x - 1, y - 4, 2, 1, 'rgba(255,255,255,0.85)'); px(x - 1, y + 5, 2, 2, set[i]) })
    px(7, 37, 7, 6, set[0]); px(7, 37, 7, 1, 'rgba(255,255,255,0.5)'); px(10, 37, 1, 6, set[1]); px(8, 35, 2, 2, set[1]); px(11, 35, 2, 2, set[1])
  } },
  flag: { w: 16, h: 46, up: 1, draw: (px, t) => {
    // Flags of nowhere in particular
    const [a, b, c] = [['#a8434a', '#f0b0a0', '#fff6dc'], ['#3f6ea8', '#ffd166', '#f7f3ea'], ['#4f8f4a', '#cfe08a', '#fff6dc'], ['#30344f', '#7cc4d8', '#ffe08a'], ['#7d4f94', '#f7a9c6', '#fff6dc'], ['#3f8f8a', '#f28a5a', '#fff6dc']][t % 6]
    px(2, 2, 2, 40, BRASS[0]); px(2, 2, 1, 40, BRASS[1]); px(1, 0, 4, 3, BRASS[1]); px(0, 42, 8, 4, BRASS[2]); px(0, 42, 8, 1, BRASS[1])
    for (let i = 0; i < 11; i++) { const y = 5 + Math.round(i * 0.7); const h = 21 - Math.round(i * 0.35) + (i % 4 > 1 ? 1 : 0); px(4 + i, y, 1, h, a); px(4 + i, y + 7, 1, 6, b); px(4 + i, y + h - 1, 1, 1, c); if (i % 4 === 2) px(4 + i, y, 1, h, 'rgba(0,0,0,0.2)'); if (i % 4 === 0) px(4 + i, y, 1, h, 'rgba(255,255,255,0.22)') }
    px(7, 14, 4, 4, c); px(8, 13, 2, 6, c)
  } },
  cubes: { w: 46, h: 36, up: 1, draw: (px, t) => {
    const w = WOODS[[0, 2, 3][t] ?? 0]
    box(px, 0, 0, 46, 36, w); px(0, 0, 46, 3, w[1]); px(0, 3, 46, 1, w[2])
    // One can see through the open ones
    const hole = (i: number, j: number): [number, number] => [2 + i * 15, 5 + j * 16]
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const [x, y] = hole(i, j); px(x, y, 12, 13, w[2]); px(x + 1, y + 1, 11, 12, t === 1 ? '#8f8672' : '#2c1812'); px(x, y + 13, 12, 1, w[1]) }
    const [a, b, c, d, e] = [hole(0, 0), hole(1, 0), hole(2, 0), hole(0, 1), hole(2, 1)]
    ;['#a83f39', '#3f6ea8', '#d8a13c', '#4f8f4a'].forEach((k, i) => { px(a[0] + 1 + i * 2, a[1] + 4 + (i % 2), 2, 9 - (i % 2), k); px(a[0] + 1 + i * 2, a[1] + 4 + (i % 2), 1, 9 - (i % 2), 'rgba(255,255,255,0.3)') })
    px(b[0] + 4, b[1] + 8, 5, 5, '#e8e2d4'); px(b[0] + 2, b[1] + 3, 4, 5, LEAF[0]); px(b[0] + 6, b[1] + 2, 4, 6, LEAF[0]); px(b[0] + 3, b[1] + 3, 2, 1, LEAF[1]); px(b[0] + 7, b[1] + 2, 2, 1, LEAF[1])
    px(c[0] + 2, c[1] + 5, 8, 8, '#c49a62'); px(c[0] + 2, c[1] + 5, 8, 1, '#eab878'); px(c[0] + 5, c[1] + 8, 2, 1, '#6b3a22')
    px(d[0] + 2, d[1] + 6, 8, 7, '#7d4f94'); px(d[0] + 2, d[1] + 6, 8, 1, '#a072b6'); px(d[0] + 5, d[1] + 9, 2, 1, '#e8dff0')
    px(e[0] + 3, e[1] + 5, 6, 8, '#3f8f8a'); px(e[0] + 4, e[1] + 3, 4, 2, '#3f8f8a'); px(e[0] + 3, e[1] + 5, 2, 7, '#62b5ac')
  }, side: { w: 14, h: 72, up: 1, draw: (px, t) => {
    const w = WOODS[[0, 2, 3][t] ?? 0]
    px(0, 0, 14, 42, w[0]); px(0, 0, 14, 1, w[1]); px(0, 0, 1, 42, w[1]); px(13, 1, 1, 41, w[2]); for (const y of [14, 28]) px(1, y, 12, 1, w[2])
    // What stands on top, and its narrow end
    px(3, 4, 7, 5, '#e8e2d4'); leafy(px, [[6, 3, 4]]); px(4, 19, 6, 5, '#3f6ea8'); px(4, 19, 6, 1, '#6f9cd6'); px(5, 21, 3, 1, '#fff6dc')
    box(px, 0, 42, 14, 30, w); px(0, 42, 14, 2, w[1]); px(2, 46, 10, 23, w[2]); px(3, 47, 9, 22, w[0])
  } } },
  tree: { w: 40, h: 66, up: 2, draw: (px, t) => {
    const c = [LEAF, s3('#7fa04a #b0c870 #58752f'), s3('#e0a03c #ffd070 #a86a24')][t] ?? LEAF
    px(18, 30, 5, 26, '#7a4a30'); px(18, 30, 1, 26, '#a06a44'); px(22, 30, 1, 26, '#553020'); line(px, 20, 40, 11, 29, '#7a4a30', 2); line(px, 21, 36, 30, 26, '#7a4a30', 2)
    leafy(px, [[10, 24, 9], [30, 23, 9], [20, 28, 8], [13, 14, 10], [27, 13, 10], [20, 9, 9]], c)
    for (const [x, y] of [[9, 26], [17, 20], [26, 24], [31, 15], [14, 10], [23, 14]]) { px(x, y, 4, 1, c[2]); px(x + 1, y + 1, 2, 1, c[2]) }
    // A round bed with a bench round it
    oval(px, 20, 56, 13, 5, '#4a3024'); px(5, 55, 30, 9, WOODS[0][0]); px(5, 55, 30, 2, WOODS[0][1]); px(7, 53, 26, 2, '#5a3a2a'); for (let x = 9; x < 35; x += 5) px(x, 57, 1, 7, WOODS[0][2]); px(5, 64, 30, 2, WOODS[0][2])
    for (const x of [10, 14, 25, 29]) { px(x, 52, 3, 2, LEAF[1]); px(x + 1, 51, 1, 1, '#ffffff') }
  } },
  dino: { w: 47, h: 60, up: 1, draw: (px) => {
    const [c, l, d] = BONE
    // The plinth
    box(px, 0, 47, 47, 13, WOODS[1]); px(0, 45, 47, 3, '#d8d0c0'); px(0, 45, 47, 1, '#ffffff'); px(17, 51, 13, 5, BRASS[0]); px(17, 51, 13, 1, BRASS[1]); px(19, 53, 9, 1, BRASS[2])
    px(23, 28, 1, 17, METAL[2])
    // Tail, back and neck: vertebrae with a gap after each
    const spine: [number, number][] = [[1, 20], [5, 23], [9, 25], [13, 25], [17, 24], [21, 22], [25, 20], [28, 17], [30, 13], [32, 10]]
    spine.forEach(([x, y], i) => { const k = i < 2 ? 2 : 3; px(x, y, 3, k, c); px(x, y, 3, 1, l); px(x + 1, y - 1, 1, 1, l); px(x + 3, y + 1, 1, 1, d) })
    // Ribs
    for (let i = 0; i < 5; i++) { const x = 17 + i * 2.6; px(x, 26 - i, 1, 9 - Math.abs(i - 2), c); px(x + 1, 34 - i - Math.abs(i - 2), 1, 1, d) }
    // Skull and jaw
    px(31, 2, 11, 6, c); px(30, 3, 2, 5, c); px(41, 4, 5, 4, c); px(31, 2, 11, 1, l); px(41, 4, 5, 1, l); px(33, 4, 3, 2, '#2b1410'); px(38, 5, 2, 1, '#2b1410'); px(43, 5, 1, 1, '#2b1410')
    for (let x = 37; x < 46; x += 2) px(x, 8, 1, 2, l)
    line(px, 32, 9, 44, 13, c, 2); for (let x = 37; x < 45; x += 2) px(x, 9 + Math.round((x - 32) / 3) - 1, 1, 1, l)
    // Arms, hips and legs
    line(px, 28, 23, 32, 26, c); px(32, 26, 1, 3, c); px(33, 28, 1, 1, l)
    px(13, 26, 6, 5, c); px(13, 26, 6, 1, l); px(15, 28, 2, 2, d)
    line(px, 15, 31, 20, 36, c, 2); line(px, 20, 37, 16, 42, c, 2); px(15, 43, 8, 2, c); px(22, 44, 2, 1, l)
    line(px, 13, 31, 11, 36, d, 2); line(px, 11, 37, 7, 42, d, 2); px(6, 43, 7, 2, d)
  } },
  neonart: { w: 26, h: 24, up: 17, bare: true, draw: (px, t) => {
    // The glass tubes on a clear plate
    px(0, 0, 26, 24, 'rgba(30,24,44,0.55)'); px(0, 0, 26, 1, 'rgba(255,255,255,0.35)'); px(0, 0, 1, 24, 'rgba(255,255,255,0.2)'); for (const x of [1, 24]) for (const y of [1, 22]) px(x, y, 1, 1, METAL[1])
    neon(px, 2, 2, t, true)
  } },
  worldclocks: { w: 46, h: 21, up: 21, draw: (px, t) => {
    const c = [WOODS[0], s3('#4a4f5c #7a8294 #30333f'), BRASS][t] ?? WOODS[0]
    box(px, 0, 0, 46, 21, WOODS[t === 0 ? 1 : 3])
    for (let i = 0; i < 3; i++) { const x = 8 + i * 15; oval(px, x, 8, 7, 6, c[1]); oval(px, x, 8, 6, 6, c[0]); oval(px, x, 8, 5, 5, '#fff6e0'); for (const [a, b] of [[0, -4], [0, 4], [-5, 0], [4, 0]]) px(x + a, 8 + b, 1, 1, '#8c7b5b'); px(x - 5, 16, 10, 3, C.paperL); px(x - 3 + (i % 2), 17, 6 - i, 1, '#8c7b5b') }
  } },
  mosswall: { w: 46, h: 34, up: 10, draw: (px, t) => {
    box(px, 0, 0, 46, 34, WOODS[[0, 1, 3][t] ?? 0]); px(2, 2, 42, 30, '#2f5a34')
    // Tufts of four greens, close to each other everywhere
    for (let i = 0; i < 60; i++) { const [x, y] = [4 + ((i * 17 + t * 3) % 37), 4 + ((i * 11 + (i >> 2)) % 26)]; const r = 2 + (i % 2); const k = [['#3f7a3f', '#5f9a4a'], ['#5f9a4a', '#86c06a'], ['#4a8a5a', '#79b88a'], ['#86a04a', '#b8cc70']][(i * 3 + (i >> 3)) % 4]; oval(px, x, y, r + 1, r, k[0]); px(x - r + 1, y - r + 1, r, 1, k[1]); px(x - 1, y, 2, 1, k[1]) }
    // A few ferns and flowers grow out of it
    for (const [x, y] of [[8, 9], [33, 7], [22, 20], [38, 22]]) for (let i = 0; i < 6; i++) { px(x - i, y + i, 2, 1, '#a8d878'); px(x + i, y + i, 2, 1, '#6fae52') }
    const bloom = [['#f7a9c6', '#fff6dc'], ['#ffd166', '#ffffff'], ['#c79bff', '#fff2a8']][t] ?? ['#ffffff', '#ffd166']
    for (const [x, y] of [[13, 23], [28, 12], [36, 16], [18, 6], [7, 27]]) { px(x, y + 1, 3, 1, bloom[0]); px(x + 1, y, 1, 3, bloom[0]); px(x + 1, y + 1, 1, 1, bloom[1]) }
  } },
  worldmap: { w: 47, h: 27, up: 15, draw: (px, t) => {
    const [sea, land, edge] = [['#e8d4a4', '#a8794a', '#c9ac72'], ['#7cb8d8', '#8fbf6a', '#5f9cc0'], ['#2c3a56', '#d8a85c', '#3f5070']][t] ?? ['#e8d4a4', '#a8794a', '#c9ac72']
    box(px, 0, 0, 47, 27, WOODS[t === 1 ? 0 : 1]); px(2, 2, 43, 23, sea); for (let x = 9; x < 45; x += 9) px(x, 2, 1, 23, edge); for (const y of [8, 14, 20]) px(2, y, 43, 1, edge)
    map(px, 3, 5, WORLD, { '#': land })
    for (const [x, y, k] of [[10, 9, '#e5534b'], [24, 8, '#ffd166'], [36, 10, '#e5534b'], [39, 17, '#6cf0c0']] as const) { px(x, y - 1, 2, 2, k); px(x, y + 1, 1, 1, C.line) }
  } },
  sheepskin: quarter({ w: 32, h: 16, up: 0, bare: true, draw: (px, t) => {
    const [c, l, d] = [s3('#f0e8d8 #ffffff #cfc2a8'), s3('#a88a6a #c8ac88 #806448'), s3('#5a5660 #7c7884 #403c48')][t] ?? BONE
    // A whole one: narrow at the neck, four short legs, and curls all along the edge
    const half = [0, 3, 4, 6, 6, 6, 5, 5, 5, 5, 5, 5, 5, 5, 6, 7, 7, 6, 5, 4, 2]
    const edge = (x: number): number => half[Math.min(half.length - 1, Math.floor(x * 0.68))] + (x % 4 < 2 ? 1 : 0)
    for (let x = 1; x < 30; x++) { const k = edge(x); px(x, 8 - k + 1, 1, k * 2, 'rgba(60,25,10,0.22)') }
    for (let x = 1; x < 30; x++) { const k = edge(x); px(x, 8 - k, 1, k * 2, d); if (x > 1 && x < 29) px(x, 9 - k, 1, k * 2 - 2, c) }
    for (let i = 0; i < 34; i++) { const x = 4 + ((i * i * 7 + i * 5) % 23); const y = 4 + ((i * 7 + (i >> 1)) % 8); px(x, y, 2, 1, l); px(x + 2, y + 1, 1, 1, i % 2 ? d : l) }
  } }),
  roadrug: quarter({ w: 78, h: 46, up: 1, bare: true, draw: (px) => {
    // The one from every nursery: roads, a pond, houses and a park
    px(0, 1, 78, 45, 'rgba(60,25,10,0.2)'); px(0, 0, 78, 45, '#5f9a4a'); px(1, 1, 76, 43, '#86bf62')
    const road = '#6b6d78'
    px(1, 9, 76, 8, road); px(1, 30, 76, 8, road); px(14, 1, 8, 43, road); px(52, 9, 8, 35, road)
    for (let x = 3; x < 76; x += 6) for (const y of [12, 33]) if (!(x > 11 && x < 23) && !(x > 49 && x < 61)) px(x, y, 3, 1, '#fff2c0')
    for (let y = 2; y < 44; y += 6) for (const x of [18, 56]) if (!(y > 6 && y < 18) && !(y > 27 && y < 39) && !(x === 56 && y < 18)) px(x, y, 1, 3, '#fff2c0')
    for (let i = 0; i < 4; i++) { px(23, 10 + i * 2, 4, 1, '#ffffff'); px(47, 31 + i * 2, 4, 1, '#ffffff') }
    oval(px, 36, 23, 8, 5, '#c4e9f5'); oval(px, 36, 23, 7, 4, '#6fb4e4'); px(31, 21, 4, 1, '#ffffff')
    const house = (x: number, y: number, k: string): void => { px(x, y + 3, 7, 5, '#fff0d0'); px(x - 1, y + 1, 9, 3, k); px(x + 1, y, 5, 1, k); px(x + 3, y + 5, 2, 3, '#8f5330') }
    house(4, 19, '#c0453c'); house(64, 19, '#3f6ea8'); house(27, 0, '#d8a13c'); house(66, 0, '#7d4f94'); house(30, 37, '#c0453c'); house(67, 38, '#3f8f8a')
    for (const [x, y] of [[4, 4], [8, 40], [42, 4], [48, 3], [46, 23], [25, 24], [42, 41]]) { oval(px, x, y, 3, 2, '#4f8f4a'); px(x - 1, y - 1, 2, 1, '#a8dc7c') }
    for (const [x, y, k] of [[38, 10, '#e5534b'], [64, 14, '#ffd166'], [8, 34, '#6fb4e4']] as const) { px(x, y, 5, 3, k); px(x + 1, y, 2, 1, '#e8f6fa') }
  } }),
  persian: quarter({ w: 94, h: 62, up: 1, bare: true, draw: (px, t) => {
    const [a, b, c] = [['#8a2f38', '#2c3f66', '#e0c080'], ['#2c4a5c', '#8a3f34', '#e4cfa0'], ['#3f5a44', '#7a3340', '#e0c890']][t] ?? ['#8a2f38', '#2c3f66', '#e0c080']
    px(2, 1, 92, 61, 'rgba(60,25,10,0.2)')
    for (let y = 1; y < 60; y += 2) { px(0, y, 3, 1, c); px(91, y, 3, 1, c) }
    px(3, 0, 88, 60, a); px(5, 2, 84, 56, c); px(6, 3, 82, 54, b); px(13, 10, 68, 40, c); px(14, 11, 66, 38, a)
    // The border: flowers and leaves by turns
    const bud = (x: number, y: number, i: number): void => { if (i % 2) { px(x, y + 1, 5, 3, c); px(x + 1, y, 3, 5, c); px(x + 2, y + 2, 1, 1, a) } else { px(x + 1, y + 2, 3, 1, '#8fae8a'); px(x + 2, y + 1, 1, 3, '#8fae8a') } }
    for (let i = 0; i < 11; i++) { bud(8 + i * 7.3, 4, i); bud(8 + i * 7.3, 51, i + 1) }
    for (let i = 1; i < 6; i++) { bud(7, 5 + i * 7.6, i + 1); bud(82, 5 + i * 7.6, i) }
    // A medallion in the middle and a quarter of one in each corner
    const rings = (cx: number, cy: number, r: number): void => [[r, c], [r - 1, b], [r - 5, c], [r - 6, a], [r - 9, c], [r - 11, b]].forEach(([k, q]) => { const n = k as number; if (n > 0) for (let j = -n; j <= n; j++) { const w = Math.round((n - Math.abs(j)) * 1.35 + (Math.abs(j) % 4 < 2 ? 1 : 0)); const y = cy + j; if (y < 11 || y > 48) continue; const x0 = Math.max(14, cx - w); const x1 = Math.min(80, cx + w); if (x1 > x0) px(x0, y, x1 - x0, 1, q as string) } })
    rings(47, 30, 17); for (const [x, y] of [[14, 11], [80, 11], [14, 48], [80, 48]]) rings(x, y, 11)
    for (const [x, y] of [[28, 20], [64, 20], [28, 38], [64, 38], [36, 14], [56, 14], [36, 44], [56, 44]]) { px(x - 1, y, 4, 1, c); px(x, y - 1, 2, 3, c); px(x + 3, y + 1, 2, 1, '#8fae8a') }
  } })
}

/* ---------- What moves and what glows ---------- */

const pen = (g: G): Px => (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)) }

/** The moving parts, (x, y) being the corner of the picture without its outline. */
export const LIVE: Record<string, (g: G, p: Placed, x: number, y: number, s: Scene) => void> = {
  gong: (g, p, x, y, s) => { if (s.used.has(p.id) && !s.still && (s.t * 1.2) % 1 < 0.5) for (const k of [-1, 1]) { const px = pen(g); px(x + 14 + k * 12, y + 12, 1, 7, '#fff2a8'); px(x + 14 + k * 15, y + 10, 1, 11, 'rgba(255,242,168,0.6)') } },
  hologram: (g, _, x, y, s) => {
    const px = pen(g)
    const k = s.still ? 0.6 : s.t * 0.7
    g.save()
    g.globalAlpha = 0.16
    for (let j = 0; j < 24; j++) { const w = 5 + (23 - j) * 0.42; px(x + 15 - w, y - 10 + j, w * 2, 1, '#6cf0ff') }
    // A globe of light: three meridians that turn, and three parallels
    g.globalAlpha = 0.9
    const [cx, cy, r] = [x + 15, y - 3, 11]
    for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; px(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 1, 1, '#d4fbff') }
    for (let m = 0; m < 3; m++) { const w = Math.cos(k + (m * Math.PI) / 3) * r; for (let i = 0; i < 22; i++) { const a = -Math.PI / 2 + (i / 21) * Math.PI; px(cx + Math.cos(a) * w, cy + Math.sin(a) * r, 1, 1, '#6cf0ff') } }
    for (const j of [-5, 0, 5]) { const w = Math.sqrt(r * r - j * j); for (let i = -w; i < w; i += 2) px(cx + i, cy + j, 1, 1, '#3fc0dc') }
    const a = k * 2
    px(cx + Math.cos(a) * 14, cy + Math.sin(a) * 4, 2, 2, Math.sin(a) < 0 ? '#ffc94a80' : '#ffe08a')
    g.restore()
  },
  pizzaoven: (g, _, x, y, s) => {
    const px = pen(g)
    const k = s.still ? 0 : s.t
    for (let i = 0; i < 12; i++) { const mid = 1 - Math.abs(i - 5.5) / 7; const n = Math.max(1, Math.round(7 * mid * (0.7 + 0.3 * Math.sin(k * 7 + i * 1.9)))); px(x + 9 + i, y + 28 - n, 1, n, '#e0502c'); px(x + 9 + i, y + 28 - Math.round(n * 0.6), 1, Math.round(n * 0.6), '#ffb04a') }
    for (let i = 0; i < 2; i++) { const q = (k * 0.35 + i / 2) % 1; g.globalAlpha = 0.35 * (1 - q); px(x + 13 + Math.sin(q * 6 + i) * 2, y - 2 - q * 9, 3, 3, '#ffffff'); g.globalAlpha = 1 }
  },
  recordplayer: (g, p, x, y, s) => {
    const a = s.still ? 0.6 : s.t * (s.used.has(p.id) ? 5 : 2.4)
    const px = pen(g)
    px(x + 11.5 + Math.cos(a) * 4, y + 7 + Math.sin(a) * 1.2, 2, 1, '#8a92a5'); px(x + 11.5 - Math.cos(a) * 4, y + 7 - Math.sin(a) * 1.2, 1, 1, '#565b6d')
    if (s.used.has(p.id) && !s.still) for (let i = 0; i < 2; i++) { const q = (s.t * 0.6 + i / 2) % 1; g.globalAlpha = 1 - q; const [a, b] = [x + 22 + i * 4 + Math.sin(q * 6) * 2, y - q * 12]; px(a, b, 1, 4, C.line); px(a - 2, b + 3, 3, 2, C.line); px(a + 1, b, 2, 1, C.line); g.globalAlpha = 1 }
  },
  railway: (g, p, x, y, s) => {
    // The train goes round, through the tunnel at the back
    const px = pen(g)
    const k = s.still ? 1.2 : s.t * (s.used.has(p.id) ? 1.5 : 0.7)
    for (let i = 3; i >= 0; i--) {
      const a = k - i * 0.3
      const [cx, cy] = [x + 23 + Math.cos(a) * 18, y + 20 + Math.sin(a) * 7.5]
      if (cy < y + 18 && cx < x + 17 && cx > x + 6) continue
      const c = ['#c0453c', '#3f6ea8', '#d8a13c', '#3f6ea8'][i]
      px(cx - 3, cy - 4, 6, 5, C.line); px(cx - 2, cy - 3, 4, 3, c); px(cx - 2, cy - 3, 4, 1, 'rgba(255,255,255,0.45)')
      if (!i) { px(cx - 1, cy - 6, 2, 3, '#30303a'); if (!s.still) { const q = (s.t * 1.4) % 1; g.globalAlpha = 0.6 * (1 - q); px(cx - 1, cy - 8 - q * 5, 2, 2, '#ffffff'); g.globalAlpha = 1 } }
    }
  },
  nappod: (g, p, x, y, s) => { if (s.used.has(p.id)) pen(g)(x + 12, y + 33, 6, 1, s.still || Math.sin(s.t * 1.5) > 0 ? '#c79bff' : '#6cf0ff') },
  neonart: (g, p, x, y, s) => {
    if (!s.still && Math.floor(s.t * 9 + x) % 131 === 3) { neon(pen(g), x + 1, y + 1, p.tint, false); return }
    g.save(); g.globalAlpha = 0.22 + 0.13 * s.dark
    const c = SHAPES[p.tint % SHAPES.length]
    const px = pen(g)
    c.rows.forEach((row, j) => [...row].forEach((q, i) => { if (q === '#') px(x + i * 2, y + j * 2, 4, 4, c.ink) }))
    g.restore()
    neon(px, x + 1, y + 1, p.tint, true)
    c.rows.forEach((row, j) => [...row].forEach((q, i) => { if (q === '#') px(x + 1 + i * 2, y + 1 + j * 2, 1, 1, '#ffffff') }))
  },
  worldclocks: (g, _, x, y, s) => {
    // Here in the middle, six hours behind on its left, eight ahead on its right
    const px = pen(g)
    const m = s.now.getMinutes() / 60
    ;[-6, 0, 8].forEach((ahead, i) => { const h = (((s.now.getHours() + ahead + 24) % 12) + m) / 12; for (const [a, n, c] of [[h, 2, C.ink], [m, 4, '#c0453c']] as const) for (let j = 0; j <= n; j++) px(x + 7.5 + i * 15 + Math.sin(a * Math.PI * 2) * j, y + 8 - Math.cos(a * Math.PI * 2) * j, 1, 1, c) })
  }
}

/** The light they give at night, (x, y) being the corner of the picture. */
export const LAMPS: Record<string, (p: Placed, x: number, y: number, s: Scene) => Lamp> = {
  paperlamp: (_, x, y) => ({ x: x + 7, y: y + 14, r: 52, a: 0.8 }),
  arclamp: (p, x, y) => ({ x: x + (p.turn ? 8 : 24), y: y + 26, r: 78, a: 0.88 }),
  hologram: (_, x, y) => ({ x: x + 16, y: y + 4, r: 46, a: 0.75 }),
  neonart: (_, x, y) => ({ x: x + 13, y: y + 12, r: 40, a: 0.75 }),
  pizzaoven: (_, x, y, s) => ({ x: x + 16, y: y + 26, r: s.still ? 44 : 44 + 1.5 * Math.sin(s.t * 6), a: 0.8 }),
  snackbar: (_, x, y) => ({ x: x + 24, y: y + 12, r: 48, a: 0.7 }),
  nappod: (_, x, y) => ({ x: x + 16, y: y + 28, r: 24, a: 0.5 })
}

/* ---------- Floors ---------- */

const pave = (px: Px, x0: number, y0: number, w: number, h: number, tw: number, th: number, each: (x: number, y: number, i: number, j: number) => void): void => { for (let j = 0; j * th < h; j++) for (let i = 0; i * tw < w; i++) each(x0 + i * tw, y0 + j * th, i, j) }

export const MORE_FLOORS: Tile[] = [
  // Cork
  (px, x0, y0, w, h, rnd) => {
    px(x0, y0, w, h, '#c99a68')
    for (let i = 0; i < (w * h) / 13; i++) px(x0 + Math.floor(rnd() * (w - 2)), y0 + Math.floor(rnd() * h), 1 + Math.floor(rnd() * 2), 1, ['#b98855', '#d8ae7e', '#bf8f5c', '#a87848'][Math.floor(rnd() * 4)])
    pave(px, x0, y0, w, h, 32, 32, (x, y) => { px(x + 31, y, 1, 32, 'rgba(90,50,20,0.22)'); px(x, y + 31, 32, 1, 'rgba(90,50,20,0.22)') })
  },
  // Hexagons
  (px, x0, y0, w, h) => {
    px(x0, y0, w, h, '#a9a49c')
    const tone = ['#e9e4da', '#dfd9cd', '#e4ded3', '#8fa8a4', '#e6e1d6', '#d9d3c6', '#c98f72']
    for (let j = -1, row = 0; j * 9 < h; j++, row++) for (let i = -1; i * 12 < w + 6; i++) { const x = x0 + i * 12 + (row % 2) * 6; const y = y0 + j * 9; const c = tone[(((i * 5 + j * 3 + (i * j) % 4) % 7) + 7) % 7]; for (let k = 0; k < 11; k++) { const cut = k < 3 ? 5 - k * 2 : k > 7 ? 5 - (10 - k) * 2 : 0; px(x + cut, y + k, 11 - cut * 2, 1, k < 3 ? 'rgba(255,255,255,0)' : c); if (k < 3) { px(x + cut, y + k, 11 - cut * 2, 1, c); px(x + cut, y + k, 2, 1, 'rgba(255,255,255,0.4)') } } }
  },
  // Old bricks
  (px, x0, y0, w, h, rnd) => {
    px(x0, y0, w, h, '#8a7466')
    const tone = ['#b0705a', '#a8664f', '#ba7c64', '#9f6250', '#b47660']
    pave(px, x0, y0, w, h, 16, 16, (x, y, i, j) => { for (const k of [0, 1]) { const c = tone[Math.floor(rnd() * 5)]; const [a, b, W, H] = (i + j) % 2 ? [x, y + k * 8, 15, 7] : [x + k * 8, y, 7, 15]; px(a, b, W, H, c); px(a, b, W, 1, 'rgba(255,220,195,0.25)'); px(a, b + H - 1, W, 1, 'rgba(70,25,15,0.2)'); if (rnd() < 0.4) px(a + 2, b + 3, 3, 1, 'rgba(70,25,15,0.18)') } })
  },
  // A lawn
  (px, x0, y0, w, h, rnd) => {
    pave(px, x0, y0, w, h, 32, 32, (x, y, i) => px(x, y, 32, 32, i % 2 ? '#7cae58' : '#74a651'))
    for (let i = 0; i < (w * h) / 26; i++) { const [x, y] = [x0 + Math.floor(rnd() * (w - 2)), y0 + Math.floor(rnd() * (h - 3))]; px(x, y, 1, 2, i % 2 ? '#8fc068' : '#659646'); if (i % 3 === 0) px(x + 1, y + 1, 1, 1, '#8fc068') }
    for (let i = 0; i < (w * h) / 2600; i++) { const [x, y] = [x0 + 2 + Math.floor(rnd() * (w - 6)), y0 + 2 + Math.floor(rnd() * (h - 6))]; px(x, y + 1, 3, 1, '#f7f3ea'); px(x + 1, y, 1, 3, '#f7f3ea'); px(x + 1, y + 1, 1, 1, '#ffd166') }
  },
  // Mosaic
  (px, x0, y0, w, h, rnd) => {
    px(x0, y0, w, h, '#cfdcdc')
    const tone = ['#4f93b0', '#5fa3bd', '#73b3c8', '#4a88a8', '#8cc4d2', '#5b9cb8']
    pave(px, x0, y0, w, h, 4, 4, (x, y, i, j) => { const wave = Math.round(3 * Math.sin(i / 4)) ; const gold = (((j + wave) % 16) + 16) % 16 === 0; px(x, y, 3, 3, gold ? '#e0c878' : tone[Math.floor(rnd() * 6)]) })
  },
  // The deck of a spaceship
  (px, x0, y0, w, h) => {
    pave(px, x0, y0, w, h, 32, 32, (x, y, i, j) => {
      px(x, y, 32, 32, (i + j) % 2 ? '#59606f' : '#525968'); px(x, y, 32, 1, '#747c8e'); px(x, y, 1, 32, '#6a7284'); px(x + 31, y, 1, 32, '#3a3f4c'); px(x, y + 31, 32, 1, '#3a3f4c')
      for (const a of [3, 27]) for (const b of [3, 27]) { px(x + a, y + b, 2, 2, '#3f4452'); px(x + a, y + b, 1, 1, '#8a92a5') }
      const k = (i * 3 + j * 5) % 7
      if (k === 2) for (let q = 9; q < 23; q += 3) { px(x + 8, y + q, 16, 1, '#343946'); px(x + 8, y + q + 1, 16, 1, '#6a7284') }
      if (k === 5) { px(x + 7, y + 15, 18, 2, '#2f7f94'); px(x + 7, y + 15, 18, 1, '#5fc8dc') }
    })
  }
]

/* ---------- Wallpapers ---------- */

/** Boards along the bottom. */
const skirting = (px: Px, x: number, y: number, w: number, [c, l, d]: Shade): void => { px(x, y, w, 5, c); px(x, y, w, 1, l); px(x, y + 4, w, 1, d) }

export const MORE_WALLS: Tile[] = [
  // Dots
  (px, x, y, w, h) => {
    px(x, y, w, h, '#f3d9c4')
    const c = ['#e58a7a', '#7fb8ac', '#f0b85c', '#f7f3ea']
    for (let j = 0; j * 9 < h - 8; j++) for (let i = 0; i * 12 < w; i++) { const a = x + i * 12 + (j % 2) * 6 + 2; const b = y + 3 + j * 9; const k = c[(i + j * 3) % 4]; px(a + 1, b, 2, 4, k); px(a, b + 1, 4, 2, k) }
    skirting(px, x, y + h - 5, w, WOODS[2])
  },
  // Tartan
  (px, x, y, w, h) => {
    px(x, y, w, h, '#7a2f34')
    for (let i = 0; i < w; i += 24) { px(x + i, y, 8, h, 'rgba(24,52,44,0.75)'); px(x + i + 3, y, 2, h, 'rgba(24,30,40,0.5)'); px(x + i + 15, y, 1, h, '#d8b45c') }
    for (let j = 0; j < h; j += 24) { px(x, y + j, w, 8, 'rgba(24,52,44,0.6)'); px(x, y + j + 3, w, 2, 'rgba(24,30,40,0.45)'); px(x, y + j + 15, w, 1, '#d8b45c') }
    for (let j = 0; j < h; j += 2) for (let i = j % 4; i < w; i += 4) px(x + i, y + j, 1, 1, 'rgba(255,230,200,0.09)')
    px(x, y + h - 14, w, 14, WOODS[1][0]); px(x, y + h - 14, w, 1, WOODS[1][1]); px(x, y + h - 13, w, 1, WOODS[1][2]); for (let i = 0; i < w; i += 16) { px(x + i + 2, y + h - 10, 12, 1, WOODS[1][2]); px(x + i + 2, y + h - 10, 1, 7, WOODS[1][2]); px(x + i + 2, y + h - 3, 12, 1, WOODS[1][1]) }
  },
  // The seventies: arches in a row
  (px, x, y, w, h) => {
    px(x, y, w, h, '#f0dcb4')
    const c = ['#7a4632', '#c8623c', '#e6993f', '#f0c46a', '#f0dcb4']
    for (const [row, base] of [[0, y + 21], [1, y + h - 4]]) for (let i = -(row as number) * 16; i < w + 16; i += 32) c.forEach((k, n) => { const r = 15 - n * 3; const cx = x + i + 16; for (let j = 0; j <= r; j++) { const q = Math.round(Math.sqrt(r * r - j * j)); if (q && base - j - 3 >= y) px(cx - q, base - j - 3, q * 2, 1, k) } px(cx - r, base - 3, r * 2, 3, k) })
    skirting(px, x, y + h - 5, w, WOODS[1])
  },
  // Hand-made tiles, green, with a band
  (px, x, y, w, h, rnd) => {
    px(x, y, w, h, '#d8dccf')
    const c = ['#3f7f70', '#4a8c7c', '#377466', '#569888', '#458674']
    for (let j = 0; j * 7 < h; j++) for (let i = 0; i * 7 < w; i++) { const [a, b] = [x + i * 7, y + j * 7]; const band = j === 4; px(a, b, 6, 6, band ? (i % 2 ? '#e8e0cc' : '#d09a4c') : c[Math.floor(rnd() * 5)]); px(a, b, 6, 1, 'rgba(255,255,255,0.28)'); if (rnd() < 0.35) px(a + 1, b + 1, 2, 2, 'rgba(255,255,255,0.22)'); if (band && i % 2) { px(a + 2, b + 1, 2, 4, '#3f7f70'); px(a + 1, b + 2, 4, 2, '#3f7f70') } }
    px(x, y + h - 3, w, 3, '#2c5a50')
  },
  // Mountains one behind the other
  (px, x, y, w, h, rnd) => {
    ;['#f4c8a4', '#f6d3b0', '#f8dfc2', '#fae9d4'].forEach((k, i) => px(x, y + i * 7, w, h, k))
    for (let i = 60; i < w; i += 190) { oval(px, x + i, y + 13, 7, 7, '#fff4dc') }
    const p = rnd() * 6
    ;[['#c9a8b8', 17, 7, 19], ['#9a86a8', 24, 6, 13], ['#665f8a', 31, 5, 16], ['#3d4468', 38, 3, 9]].forEach(([k, at, high, wide], n) => { for (let i = 0; i < w; i++) { const v = i / (wide as number); const top = Math.round((at as number) + (high as number) * (Math.abs(((v + p + n) % 2) - 1) * -1.4 + 0.5 + 0.35 * Math.sin(v * 2.7 + n))); px(x + i, y + top, 1, h - top, k as string) } })
    for (let i = 0; i < w; i += 5) { const n = 3 + Math.floor(rnd() * 5); for (let j = 0; j < n; j++) px(x + i + 2 - (j >> 1), y + h - 5 - n + j, 1 + (j >> 1) * 2, 1, '#2a3050') }
    skirting(px, x, y + h - 5, w, WOODS[0])
  },
  // Outer space
  (px, x, y, w, h, rnd) => {
    px(x, y, w, h, '#171a36')
    for (let i = 0; i < (w * h) / 300; i++) { const [a, b] = [Math.floor(rnd() * (w - 14)), Math.floor(rnd() * (h - 12))]; px(x + a, y + b, 10 + Math.floor(rnd() * 5), 2, 'rgba(110,80,170,0.16)') }
    for (let i = 0; i < (w * h) / 48; i++) px(x + Math.floor(rnd() * w), y + Math.floor(rnd() * h), 1, 1, ['#ffffff', '#9fb4e8', '#6a74a8', '#ffe6b0'][Math.floor(rnd() * 4)])
    const world: [string, string, string, number, boolean][] = [['#d8935c', '#f0b880', '#a8643c', 7, true], ['#5f9cc8', '#a0d0e8', '#3f6c98', 5, false], ['#b86a78', '#d8949c', '#88485a', 4, false], ['#7fb09c', '#b0d8c4', '#557f70', 6, false]]
    for (let i = 26, n = 0; i < w - 12; i += 46, n++) {
      const [c, l, d, r, ring] = world[n % 4]
      const [a, b] = [x + i, y + 12 + ((n * 11) % 18)]
      oval(px, a, b, r, r, d); oval(px, a - 1, b - 1, r - 1, r - 1, c); px(a - r + 2, b - r + 3, r - 1, 1, l); px(a - r + 3, b + 1, r, 1, l)
      if (ring) { px(a - r - 5, b + 1, 6, 1, '#f0dcae'); px(a + r - 2, b - 1, 6, 1, '#f0dcae'); px(a - r, b + 2, r * 2 - 1, 1, '#f0dcae') }
    }
    px(x, y + h - 5, w, 5, '#30344f'); px(x, y + h - 5, w, 1, '#6cc8f0'); px(x, y + h - 1, w, 1, '#1c1f34')
  }
]
/** The two colours of each behind somebody's desk in a video call. */
export const MORE_WALL_TONES: [string, string][] = [['#f3d9c4', '#ecccb4'], ['#6a3230', '#5f3a34'], ['#e6b878', '#dca860'], ['#458674', '#4f927f'], ['#d8b4b4', '#b89ab0'], ['#1c2042', '#252a50']]

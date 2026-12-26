/** The safe the tokens go in, for the room and the office. Past SAFE_FULL its door won't shut and the rest piles up outside. */
import { SAFE_FULL, SAFE_LEVELS } from '../../../shared/office'
import { C, outline, paint, type Px } from './art'
import { drawText, textWidth } from './font'

/** The safe's size. It stands on the floor at y + SAFE_H. */
export const SAFE_W = 44
export const SAFE_H = 46
/** Tokens each coin outside the safe stands for. */
const PER_COIN = 2_000_000
const MAX_COINS = 260
const GOLD = { hi: '#fff0a8', c: '#f6c945', m: '#dd9f2c', d: '#a96f1b', line: '#6e4312' }

/** A coin in the heap; `shade` goes from 0 on the lit side to 1. */
const oneCoin = (px: Px, x: number, y: number, n: number, shade: number): void => {
  const dim = shade * 6 + ((n * 5) % 4) > 5
  px(x, y, 4, 2, dim ? GOLD.m : GOLD.c)
  px(x, y, 1 + ((n * 3) % 3), 1, dim ? GOLD.c : GOLD.hi)
  px(x + 3, y, 1, 2, dim ? GOLD.d : GOLD.m)
  px(x, y + 2, 4, 1, GOLD.line)
}

/** Coins filling a box from the bottom up, `level` from 0 to 1. */
function fillCoins(px: Px, x: number, y: number, w: number, h: number, level: number): void {
  const top = Math.round(h * Math.min(1, level))
  if (top < 1) return
  px(x, y + h - top, w, top, GOLD.d)
  for (let r = 0; r * 2 < top; r++) {
    const cy = y + h - 2 - r * 2
    if (cy < y) break
    for (let i = 0; i * 4 < w; i++) {
      const cx = x + i * 4 + (r % 2 ? 2 : 0)
      const n = (i * 7 + r * 5) % 6
      const cw = Math.min(3, x + w - cx)
      if (cw <= 0) continue
      px(cx, cy, cw, 1, n === 0 ? GOLD.hi : n < 4 ? GOLD.c : GOLD.m)
      px(cx, cy + 1, cw, 1, n % 2 ? GOLD.m : GOLD.d)
    }
  }
  // An uneven top
  for (let i = 0; i * 5 < w; i++) if ((i * 3) % 4 < 2 && top < h) px(x + i * 5, y + h - top - 1, Math.min(3, w - i * 5), 1, i % 2 ? GOLD.c : GOLD.hi)
}

/* ---------- What it's filled with ---------- */

/** Coins in the room's safe; in the office's, whatever its level is. */
export type Stuff = 'coins' | (typeof SAFE_LEVELS)[number]['name']
const stuffOf = (full: number): Stuff => SAFE_LEVELS.find((l) => l.full === full)?.name ?? 'coins'

/** A bundle of notes with its paper band, 9 by 5. */
const notes = (px: Px, x: number, y: number, n: number): void => {
  const [c, l, d] = n % 3 ? ['#6fae6a', '#a8d89a', '#3f7a48'] : ['#7fb98a', '#b8e0b4', '#477f5c']
  px(x, y, 9, 5, c); px(x, y, 9, 1, l); px(x, y + 2, 9, 1, d); px(x, y + 4, 9, 1, d); px(x + 8, y, 1, 5, d)
  px(x + 3, y, 3, 5, '#fff6dc'); px(x + 3, y + 4, 3, 1, '#d9c79a')
}
/** The end of a bar with its stamp, 10 by 5: narrower at the top. */
const bar = (px: Px, x: number, y: number, gold: boolean): void => {
  const [c, l, w, d, line] = gold ? ['#f3c23a', '#ffe88a', '#fffbe0', '#b9781c', '#6e4312'] : ['#c3ccd8', '#e9eff6', '#ffffff', '#8792a6', '#4a5366']
  px(x + 1, y, 8, 5, c); px(x, y + 2, 10, 3, c)
  px(x + 1, y, 8, 1, l); px(x + 2, y, 3, 1, w); px(x, y + 2, 1, 2, l); px(x + 1, y + 1, 1, 1, l)
  px(x + 8, y + 1, 1, 3, d); px(x + 9, y + 2, 1, 3, d); px(x, y + 4, 10, 1, d); px(x + 3, y + 2, 4, 1, d)
  px(x, y, 1, 2, line); px(x + 9, y, 1, 2, line)
}
/** A cut diamond, 7 by 6: a flat top and a point below. */
const gem = (px: Px, x: number, y: number, n: number): void => {
  const [c, l, d] = [['#7fdcf2', '#d8f8ff', '#3a9cc4'], ['#a8e6f8', '#ffffff', '#5aaed4'], ['#8fc8f8', '#e4f2ff', '#4a86cc']][n % 3]
  px(x + 1, y, 5, 1, l); px(x, y + 1, 7, 1, c); px(x, y + 2, 7, 1, l); px(x + 1, y + 3, 5, 1, c); px(x + 2, y + 4, 3, 1, d); px(x + 3, y + 5, 1, 1, d)
  px(x + 2, y + 1, 3, 1, '#ffffff'); px(x + 5, y + 1, 2, 2, d); px(x + 4, y + 3, 2, 1, d); px(x + 3, y + 3, 1, 1, '#ffffff')
}

/** A shelf or the window filled from the bottom up, `level` from 0 to 1. */
function fill(px: Px, stuff: Stuff, x: number, y: number, w: number, h: number, level: number): void {
  if (stuff === 'coins') return fillCoins(px, x, y, w, h, level)
  if (level <= 0) return
  const [pw, ph] = stuff === 'cash' ? [9, 5] : stuff === 'diamonds' ? [8, 6] : [10, 5]
  const across = Math.floor(w / pw)
  const rows = Math.max(1, Math.floor((h + 1) / ph))
  const n = Math.max(1, Math.round(across * rows * Math.min(1, level)))
  const left = x + ((w - across * pw) >> 1)
  // The back is dark behind them, so that each piece stands out.
  for (let i = n - 1; i >= 0; i--) {
    const row = Math.floor(i / across)
    const cx = left + (i % across) * pw
    const cy = y + h - ph * (row + 1)
    if (stuff === 'cash') notes(px, cx, cy, i * 7 + row)
    else if (stuff === 'diamonds') gem(px, cx, cy, i * 5 + row)
    else { bar(px, cx, cy, stuff === 'gold') }
  }
}

const STEEL = { hi: '#a3b1c6', l: '#7e8ca4', c: '#62708a', d: '#46526a', dd: '#2f384b', in: '#171c28' }

/** Dial, wheel and barred window: what's on the door when it's shut. */
function doorFront(px: Px, x: number, y: number, level: number, stuff: Stuff): void {
  px(x, y, 34, 36, STEEL.c)
  px(x, y, 34, 1, STEEL.hi)
  px(x, y, 1, 36, STEEL.l)
  px(x + 33, y, 1, 36, STEEL.dd)
  px(x, y + 35, 34, 1, STEEL.dd)
  // The window: how full it is, at a glance
  px(x + 4, y + 4, 26, 15, STEEL.dd)
  px(x + 5, y + 5, 24, 13, STEEL.in)
  fill(px, stuff, x + 5, y + 5, 24, 13, level)
  px(x + 6, y + 6, 1, 5, 'rgba(255,255,255,0.45)')
  px(x + 8, y + 6, 1, 3, 'rgba(255,255,255,0.3)')
  for (const bx of [12, 20]) {
    px(x + bx, y + 5, 2, 13, STEEL.l)
    px(x + bx, y + 5, 1, 13, STEEL.hi)
  }
  px(x + 4, y + 19, 26, 1, STEEL.hi)
  // Dial
  px(x + 5, y + 24, 8, 6, C.woodD)
  px(x + 6, y + 23, 6, 8, C.woodD)
  px(x + 6, y + 24, 6, 6, '#d8a13c')
  px(x + 7, y + 25, 4, 4, '#f3d27a')
  px(x + 9, y + 24, 1, 3, STEEL.dd)
  // Wheel
  px(x + 23, y + 22, 2, 10, '#d5dce8')
  px(x + 19, y + 26, 10, 2, '#d5dce8')
  px(x + 21, y + 23, 6, 1, STEEL.hi); px(x + 21, y + 30, 6, 1, STEEL.d)
  px(x + 20, y + 24, 1, 6, STEEL.hi); px(x + 27, y + 24, 1, 6, STEEL.d)
  px(x + 23, y + 26, 2, 2, '#d8a13c')
}

/** 0 shut, 1 half open, 2 open. */
export type Door = 0 | 1 | 2

function safe(level: number, door: Door, stuff: Stuff): HTMLCanvasElement {
  // Room on the left for the open door
  return outline(paint(SAFE_W + 8, SAFE_H, (px) => {
    const x = 8
    px(x, 0, SAFE_W, SAFE_H - 3, STEEL.d)
    px(x, 0, SAFE_W, 4, STEEL.l)
    px(x, 0, SAFE_W, 1, STEEL.hi)
    px(x, 4, 1, SAFE_H - 7, STEEL.c)
    px(x + SAFE_W - 2, 4, 2, SAFE_H - 7, STEEL.dd)
    px(x, SAFE_H - 4, SAFE_W, 1, STEEL.dd)
    for (const fx of [3, SAFE_W - 10]) px(x + fx, SAFE_H - 3, 7, 3, STEEL.dd)
    px(x + 4, 5, 36, 38, STEEL.dd)
    if (door === 0) {
      doorFront(px, x + 5, 6, level, stuff)
      for (const hy of [11, 31]) { px(x + 1, hy, 5, 6, STEEL.l); px(x + 1, hy, 5, 1, STEEL.hi); px(x + 1, hy + 5, 5, 1, STEEL.dd) }
      return
    }
    // Inside: three shelves, filled from the bottom
    px(x + 5, 6, 34, 36, STEEL.in)
    px(x + 5, 6, 34, 2, '#0e121b')
    fill(px, stuff, x + 7, 31, 30, 11, level * 3)
    px(x + 5, 29, 34, 2, STEEL.c); px(x + 5, 29, 34, 1, STEEL.hi)
    fill(px, stuff, x + 7, 19, 30, 10, level * 3 - 1)
    px(x + 5, 17, 34, 2, STEEL.c); px(x + 5, 17, 34, 1, STEEL.hi)
    fill(px, stuff, x + 7, 8, 30, 9, level * 3 - 2)
    if (door === 1) {
      px(x + 1, 5, 16, 38, STEEL.c); px(x + 1, 5, 16, 1, STEEL.hi); px(x + 15, 5, 2, 38, STEEL.hi); px(x + 1, 42, 16, 1, STEEL.dd)
      px(x + 4, 10, 8, 14, STEEL.dd); px(x + 10, 29, 2, 7, '#d5dce8')
    } else {
      px(x - 7, 4, 9, 41, STEEL.c); px(x - 7, 4, 9, 1, STEEL.hi); px(x - 7, 4, 2, 41, STEEL.hi); px(x - 7, 44, 9, 1, STEEL.dd); px(x + 1, 5, 1, 39, STEEL.dd)
      for (const by of [10, 20, 30]) px(x - 9 + 1, by, 3, 3, '#d8a13c')
    }
  }))
}

const safes = new Map<string, HTMLCanvasElement>()

/** The safe with its top-left corner at x, y. An overfull one can't be shut. */
export function drawSafe(g: CanvasRenderingContext2D, x: number, y: number, amount: number, door: Door, full = SAFE_FULL): void {
  const level = Math.max(0, Math.min(1, amount / full))
  if (amount > full) door = 2
  // Twenty steps are all that can be told apart.
  const step = amount > 0 ? Math.max(1, Math.round(level * 20)) : 0
  const stuff = stuffOf(full)
  const key = `${stuff} ${step} ${door}`
  let c = safes.get(key)
  if (!c) safes.set(key, (c = safe(step / 20, door, stuff)))
  g.drawImage(c, Math.round(x) - 9, Math.round(y) - 1)
}

/** Where coin number n lands: each rolls down until its neighbours hold it. */
const spots: { x: number; y: number }[] = []
{
  let seed = 11
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const high = new Map<number, number>()
  const h = (c: number) => high.get(c) ?? 0
  for (let i = 0; i < MAX_COINS; i++) {
    let c = Math.round((rnd() + rnd() + rnd() - 1.5) * (3 + i / 26))
    for (let k = 0; k < 40; k++) {
      const way = h(c - 1) < h(c + 1) ? -1 : 1
      if (h(c + way) + 1 < h(c)) c += way
      else break
    }
    high.set(c, h(c) + 1)
    spots.push({ x: c * 3 + (h(c) % 2 ? 1 : 0), y: -h(c) * 2 })
  }
}

const piles = new Map<string, HTMLCanvasElement>()
/** Bundles, bars and diamonds are worth more than a coin, so fewer of them lie outside. */
const MAX_PIECES = 28

/** How many coins, bundles, bars or diamonds lie outside. */
export function coinsOutside(amount: number, full = SAFE_FULL): number {
  if (amount <= full) return 0
  return stuffOf(full) === 'coins' ? Math.min(MAX_COINS, 12 + Math.ceil((amount - full) / PER_COIN)) : Math.min(MAX_PIECES, 3 + Math.ceil(((amount - full) / full) * MAX_PIECES))
}

/** A stack with every row lying in the gaps of the one below: bundles and bars. Diamonds make a loose heap. */
function stack(n: number, stuff: Stuff): HTMLCanvasElement {
  if (stuff === 'diamonds') {
    const mine = spots.slice(0, n).map((s) => ({ x: Math.round(s.x * 1.7), y: (s.y + 2) * 2 }))
    const w = 2 * Math.max(...mine.map((s) => Math.abs(s.x))) + 10
    const h = 6 - Math.min(...mine.map((s) => s.y))
    return outline(paint(w, h, (px) => [...mine].sort((a, b) => a.y - b.y).forEach((s, i) => {
      const [x, y] = [w / 2 + s.x - 3, h - 6 + s.y]
      px(x, y - 1, 7, 1, '#2f6f96'); px(x - 1, y, 9, 3, '#2f6f96'); px(x, y + 3, 7, 1, '#2f6f96'); px(x + 1, y + 4, 5, 1, '#2f6f96'); px(x + 2, y + 5, 3, 1, '#2f6f96')
      gem(px, x, y, i)
    })), '#1f4a6b')
  }
  let base = 2
  while ((base * (base + 1)) / 2 < n) base++
  const [pw, ph] = [11, 5]
  const at: [number, number][] = []
  for (let row = 0; at.length < n; row++) for (let i = 0; i < base - row && at.length < n; i++) at.push([i * pw + (row * pw) / 2, row])
  const rows = at[at.length - 1][1] + 1
  return outline(paint(base * pw - 1, rows * ph, (px) => at.forEach(([x, row], i) => {
    const y = (rows - row - 1) * ph
    if (stuff === 'cash') notes(px, Math.round(x) + ((i * 3) % 2), y, i * 5)
    else bar(px, Math.round(x), y, stuff === 'gold')
  })), stuff === 'silver' ? '#3c4456' : stuff === 'cash' ? '#24462f' : GOLD.line)
}

/** What doesn't fit: a heap around (cx, y), y being the floor in front of it. `walls`: nothing lies further left or right. Returns how high it is. */
export function drawPile(g: CanvasRenderingContext2D, cx: number, y: number, amount: number, full = SAFE_FULL, walls: [number, number] = [-Infinity, Infinity]): number {
  const n = coinsOutside(amount, full)
  if (!n) return 0
  const within = (x: number, half: number) => Math.max(walls[0] + half, Math.min(walls[1] - half, x))
  const stuff = stuffOf(full)
  const key = `${stuff} ${n}`
  let c = piles.get(key)
  if (!c && stuff !== 'coins') piles.set(key, (c = stack(n, stuff)))
  if (!c) {
    if (piles.size > 60) piles.clear()
    const mine = spots.slice(0, n)
    const w = 2 * Math.max(...mine.map((s) => Math.abs(s.x))) + 8
    const h = 4 - Math.min(...mine.map((s) => s.y))
    c = outline(paint(w, h, (px) => {
      // Higher coins sit further back, so they're drawn first.
      ;[...mine].sort((a, b) => a.y - b.y).forEach((s, i) => oneCoin(px, w / 2 + s.x - 2, h - 3 + s.y + 1, i * 7 + s.x + 200, 0.5 + s.x / w))
    }), GOLD.line)
    piles.set(key, c)
  }
  cx = within(cx, (c.width >> 1) + 2)
  g.fillStyle = 'rgba(60,25,10,0.28)'
  g.fillRect(Math.round(cx) - (c.width >> 1) - 2, Math.round(y) - 2, c.width + 4, 4)
  g.drawImage(c, Math.round(cx) - (c.width >> 1), Math.round(y) - c.height + 1)
  // Coins that rolled away. Bars don't roll.
  if (stuff === 'coins' || stuff === 'cash') for (let i = 0; i < Math.min(14, stuff === 'cash' ? n / 4 : n / 9); i++) {
    const a = i * 2.4 + 0.6
    coin(g, within(cx + Math.cos(a) * (c.width / 2 + 5 + ((i * 7) % 9)), 4), y + 1 + Math.abs(Math.sin(a)) * 7)
  }
  return c.height
}

/** One coin, lying or in the air. */
export function coin(g: CanvasRenderingContext2D, x: number, y: number): void {
  x = Math.round(x)
  y = Math.round(y)
  g.fillStyle = GOLD.line
  g.fillRect(x - 2, y - 2, 5, 4)
  g.fillStyle = GOLD.c
  g.fillRect(x - 1, y - 1, 3, 2)
  g.fillStyle = GOLD.hi
  g.fillRect(x - 1, y - 1, 2, 1)
}

/** Glints on the gold, `n` of them blinking in turn inside a box. */
export function glints(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, t: number, n: number): void {
  g.fillStyle = '#ffffff'
  for (let i = 0; i < n; i++) {
    const k = t * 0.7 + i * 0.37
    if (k % 1 > 0.16) continue
    const s = Math.floor(k) * 31 + i * 17
    const gx = Math.round(x + ((s * 13) % Math.max(1, w)))
    const gy = Math.round(y + ((s * 7) % Math.max(1, h)))
    g.fillRect(gx, gy - 1, 1, 3)
    g.fillRect(gx - 1, gy, 3, 1)
  }
}

/** Short amounts: 950, 12.3k, 694.8M, 1.24B. */
export function amountText(n: number): string {
  const a = Math.abs(n)
  const s = a >= 1e9 ? `${(a / 1e9).toFixed(2)}B` : a >= 1e6 ? `${(a / 1e6).toFixed(a >= 1e8 ? 1 : 2)}M` : a >= 1e4 ? `${(a / 1e3).toFixed(1)}k` : String(Math.round(a))
  return n < 0 ? `-${s}` : s
}

/** A counter on the wall with the amount; it warns when the safe is overfull. */
export function drawCounter(g: CanvasRenderingContext2D, cx: number, y: number, amount: number, t: number, full = SAFE_FULL): void {
  const over = amount > full
  const w = 42
  const x = Math.round(cx - w / 2)
  const r = (dx: number, dy: number, rw: number, rh: number, c: string) => {
    g.fillStyle = c
    g.fillRect(x + dx, y + dy, rw, rh)
  }
  r(0, 0, w, 14, C.line)
  r(1, 1, w - 2, 12, '#c79a3e')
  r(1, 1, w - 2, 1, '#f3d27a')
  r(1, 12, w - 2, 1, '#8d6420')
  r(3, 3, w - 6, 9, over ? '#2a0f0f' : '#1c1710')
  const s = over && t % 4 > 3.1 ? 'FULL!' : amountText(amount)
  drawText(g, s, Math.round(cx - textWidth(s) / 2), y + 4, over ? '#ff7a5c' : '#ffc94a')
}

/** A money bag, 1 to 3 in size, sitting on y. */
const sacks = new Map<number, HTMLCanvasElement>()
export function drawSack(g: CanvasRenderingContext2D, cx: number, y: number, size: 1 | 2 | 3): void {
  let c = sacks.get(size)
  if (!c) {
    const w = 6 + size * 2
    c = outline(paint(w, w + 2, (px) => {
      px(1, 3, w - 2, w - 1, '#c9a063')
      px(0, 5, w, w - 4, '#c9a063')
      px(1, 3, 2, w - 2, '#e6c48a')
      px(w - 2, 5, 2, w - 4, '#9c7640')
      px(2, w + 1, w - 4, 1, '#9c7640')
      px((w >> 1) - 1, 0, 3, 2, '#e6c48a')
      px((w >> 1) - 2, 2, 5, 1, '#8a4a2a')
      px((w >> 1) - 1, 5, 2, w - 5, '#8f6a34')
    }))
    sacks.set(size, c)
  }
  g.drawImage(c, Math.round(cx) - (c.width >> 1), Math.round(y) - c.height + 1)
}

export const sackSize = (n: number): 1 | 2 | 3 => (n < 100_000 ? 1 : n < 1_000_000 ? 2 : 3)

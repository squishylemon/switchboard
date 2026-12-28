/** Whatever lies on the floor: `bare: true`, as large as its tiles less 2 pixels. */
import type { Drawings, Pen } from './pen'
import type { Shade } from '../furniture'

/** A fringe at both short ends, for the styles with straight edges. Returns how much room it takes. */
const ends = (p: Pen, long: boolean): [number, number] => {
  const e = p.style.edge
  if (e !== 'square' && e !== 'bevel') return [0, 0]
  for (let i = 1; i < (long ? p.h : p.w) - 1; i += e === 'square' ? 2 : 3) for (const far of [false, true]) {
    if (long) p.px(far ? p.w - 3 : 0, i, 3, 1, far ? p.trim[2] : p.trim[0]); else p.px(i, far ? p.h - 3 : 0, 1, 3, far ? p.trim[2] : p.trim[0])
  }
  return long ? [2, 0] : [0, 2]
}
/** Cloth that lies flat, with rounded or cut corners when the style has them. */
const cloth = (p: Pen, x: number, y: number, w: number, h: number, c: string): void => {
  const n = p.style.edge === 'round' ? Math.min(4, h >> 2) : 0
  for (let j = 0; j < n; j++) { const by = [4, 2, 1, 1][j + 4 - n]; p.px(x + by, y + j, w - by * 2, 1, c); p.px(x + by, y + h - 1 - j, w - by * 2, 1, c) }
  p.px(x, y + n, w, h - n * 2, c)
}
/** Border, a line and the field with the style's pattern. */
const field = (p: Pen, border: number, m: Shade = p.main): [number, number, number, number] => {
  const [ex, ey] = ends(p, p.w >= p.h)
  const [x, y, w, h] = [ex, ey, p.w - ex * 2, p.h - ey * 2]
  cloth(p, x, y, w, h, p.trim[2]); cloth(p, x, y, w, h - 1, p.trim[0])
  if (p.style.edge === 'band') { p.px(x, y, w, 1, p.trim[1]); p.px(x + 1, y + 1, w - 2, 1, p.trim[2]) }
  const b = border + (p.style.edge === 'band' ? 1 : 0)
  cloth(p, x + b, y + b, w - b * 2, h - b * 2, m[0])
  p.pattern(x + b + 1, y + b + 1, w - b * 2 - 2, h - b * 2 - 2, m)
  return [x + b, y + b, w - b * 2, h - b * 2]
}
/** A frame of one colour. */
const line = (p: Pen, x: number, y: number, w: number, h: number, c: string, t = 1): void => { p.px(x, y, w, t, c); p.px(x, y + h - t, w, t, c); p.px(x, y, t, h, c); p.px(x + w - t, y, t, h, c) }
/** A sheet for the sign: a disc, a diamond, a square or a ring of the trim, by the style's edge. */
const medallion = (p: Pen, cx: number, cy: number, r: number, k: number, m: Shade = p.second): void => {
  const e = p.style.edge
  const at = (s: number, c: string): void => {
    for (let j = -s; j <= s; j++) { const w = e === 'square' ? s - 1 : e === 'bevel' ? Math.round((s - Math.abs(j)) * 1.35) : e === 'band' ? Math.min(s, Math.round((s - Math.abs(j)) + s * 0.45)) : Math.round(s * Math.sqrt(1 - (j / (s + 0.5)) ** 2)); if (w > 0 && (e !== 'square' || Math.abs(j) < s)) p.px(cx - w, cy + j, w * 2, 1, c) }
  }
  at(r, p.trim[0]); at(r - 2, m[0])
  p.emblem(cx, cy, k)
}
const corners = (p: Pen, x: number, y: number, w: number, h: number, by: number): void => { for (const a of [x + by, x + w - by]) for (const b of [y + by, y + h - by]) p.emblem(a, b) }

const small = (p: Pen): void => {
  const [x, y, w, h] = field(p, 3)
  line(p, x + 2, y + 2, w - 4, h - 4, p.second[0])
  medallion(p, p.w >> 1, p.h >> 1, 10, 1)
}
const area = (p: Pen): void => {
  const [x, y, w, h] = field(p, 6, p.second)
  // Signs all along the border, and three medallions in a row
  line(p, x - 1, y - 1, w + 2, h + 2, p.main[2]); line(p, x + 2, y + 2, w - 4, h - 4, p.main[0])
  const long = p.w >= p.h
  for (const k of [-1, 1]) p.oval((p.w >> 1) + (long ? k * 17 : 0), (p.h >> 1) + (long ? 0 : k * 17), 5, 5, p.main)
  medallion(p, p.w >> 1, p.h >> 1, 12, 2, p.main)
}
const runner = (p: Pen): void => {
  field(p, 2)
  const long = p.w >= p.h
  const n = (long ? p.w : p.h) / 2
  for (const k of [-26, -13, 0, 13, 26]) {
    const [cx, cy] = long ? [n + k, p.h >> 1] : [p.w >> 1, n + k]
    if (k % 26) { p.px(cx - 2, cy - 1, 4, 2, p.second[0]); p.px(cx - 1, cy - 2, 2, 4, p.second[0]) }
    else { p.px(cx - 5, cy - 4, 10, 8, p.second[0]); p.px(cx - 4, cy - 5, 8, 10, p.second[0]); p.emblem(cx, cy) }
  }
}
const oval = (p: Pen): void => {
  const [cx, cy] = [p.w >> 1, p.h >> 1]
  const at = (by: number, m: Shade): void => p.oval(cx, cy, cx - by + 0.4, cy - by, [m[0], m[0], m[0]])
  at(0, p.trim)
  // Rings like a braided rug; how many depends on the edge
  const e = p.style.edge
  const rings = e === 'round' ? [2, 5, 8] : e === 'band' ? [5, 7] : e === 'bevel' ? [2, 4, 9] : [3, 4]
  rings.forEach((by, i) => at(by, i % 2 ? p.trim : p.second))
  const by = rings[rings.length - 1] + 2
  at(by, p.main); p.inOval(cx, cy, cx - by + 0.4, cy - by, () => p.pattern(0, 0, p.w, p.h, p.main))
  medallion(p, cx, cy, 11, 2)
}
const grand = (p: Pen): void => {
  const [x, y, w, h] = field(p, 3, p.main)
  // A wide border with signs in it, then the field, a large medallion and quarter ones in the corners
  line(p, x + 11, y + 11, w - 22, h - 22, p.trim[0], 2)
  p.px(x + 13, y + 13, w - 26, h - 26, p.second[0]); p.pattern(x + 13, y + 13, w - 26, h - 26, p.second)
  corners(p, x, y, w, h, 6)
  const long = p.w >= p.h
  for (const k of long ? [-22, 0, 22] : [-8, 8]) for (const b of [y + 6, y + h - 6]) p.emblem((p.w >> 1) + k, b)
  for (const k of long ? [-8, 8] : [-22, 0, 22]) for (const a of [x + 6, x + w - 6]) p.emblem(a, (p.h >> 1) + k)
  medallion(p, p.w >> 1, p.h >> 1, 14, 2, p.main)
}

export const RUGS: Drawings = {
  doormat: {
    w: 30, h: 14, up: 1, bare: true,
    draw: (p) => {
      const [x, y, w, h] = field(p, 1)
      // Bristles, and a clean spot in the middle for the sign
      for (let j = 1; j < h - 1; j += 2) for (let i = j % 4; i < w - 2; i += 4) p.px(x + 1 + i, y + j, 1, 1, p.main[2])
      p.px(x + (w >> 1) - 7, y + 1, 14, h - 2, p.second[0])
      p.emblem(15, 7)
    }
  },
  smallrug: { w: 46, h: 30, up: 1, bare: true, draw: small, side: { w: 30, h: 46, up: 1, bare: true, draw: small } },
  squarerug: {
    w: 46, h: 46, up: 1, bare: true,
    draw: (p) => {
      const [x, y, w, h] = field(p, 3)
      // Four fields around a cross
      const [cx, cy] = [23, 23]
      p.px(x, cy - 3, w, 6, p.second[0]); p.px(cx - 3, y, 6, h, p.second[0]); for (const k of [-4, 3]) { p.px(x, cy + k, w, 1, p.trim[0]); p.px(cx + k, y, 1, h, p.trim[0]) }
      medallion(p, cx, cy, 12, 2)
      corners(p, x, y, w, h, 7)
    }
  },
  arearug: { w: 62, h: 46, up: 1, bare: true, draw: area, side: { w: 46, h: 62, up: 1, bare: true, draw: area } },
  ovalrug: { w: 78, h: 46, up: 1, bare: true, draw: oval, side: { w: 46, h: 78, up: 1, bare: true, draw: oval } },
  longrunner: { w: 78, h: 14, up: 1, bare: true, draw: runner, side: { w: 14, h: 78, up: 1, bare: true, draw: runner } },
  grandrug: { w: 94, h: 62, up: 1, bare: true, draw: grand, side: { w: 62, h: 94, up: 1, bare: true, draw: grand } },
  inlay: {
    w: 64, h: 64, up: 0, bare: true,
    draw: (p) => {
      const { px } = p
      // Stone or wood in the floor itself, so it has no fringe and fills its tiles: a compass in a ring
      px(0, 0, 64, 64, p.trim[2]); px(1, 1, 62, 62, p.second[0]); p.pattern(1, 1, 62, 62, p.second)
      line(p, 3, 3, 58, 58, p.trim[0], 2)
      p.oval(32, 32, 28.4, 28, [p.trim[0], p.trim[0], p.trim[0]])
      p.oval(32, 32, 26.4, 26, [p.main[0], p.main[0], p.main[0]]); p.inOval(32, 32, 26.4, 26, () => p.pattern(4, 4, 56, 56, p.main))
      const ray = (n: number, wide: number, across: boolean): void => { for (let i = -n; i <= n; i++) { const k = Math.round((1 - Math.abs(i) / n) * wide); if (k) { if (across) { px(32 + i, 32 - k, 1, k, p.second[1]); px(32 + i, 32, 1, k, p.second[2]) } else { px(32 - k, 32 + i, k, 1, p.second[1]); px(32, 32 + i, k, 1, p.second[2]) } } } }
      const slant = (n: number): void => { for (let i = 0; i <= n; i++) { const k = Math.max(1, Math.round((1 - i / n) * 5)); for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) px(32 + a * i - (k >> 1), 32 + b * i, k, 1, a > 0 ? p.trim[0] : p.trim[1]) } }
      const e = p.style.edge
      if (e !== 'square') slant(17)
      if (e === 'round') { p.oval(32, 32, 18.4, 18, [p.second[0], p.second[0], p.second[0]]); p.oval(32, 32, 16.4, 16, [p.main[2], p.main[2], p.main[2]]) } else { ray(25, 7, true); ray(25, 7, false) }
      p.oval(32, 32, 10, 10, [p.trim[0], p.trim[0], p.trim[0]]); p.oval(32, 32, 9, 9, [p.second[0], p.second[0], p.second[0]])
      p.emblem(32, 32, 2)
      for (const a of [9, 55]) for (const b of [9, 55]) p.emblem(a, b)
    }
  }
}

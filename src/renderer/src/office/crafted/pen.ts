/** What the drawings of the catalogue are made with. How to use it is at the top of ../crafted.ts. */
import type { Edge, Legs, Ornament, Pattern, Style } from '../../../../shared/catalog/types'
import type { Px } from '../../room/art'
import type { Shade } from '../furniture'

/** One side of something. Its bottom middle goes on the bottom middle of its tiles, which are 16 pixels each. */
interface View {
  /** Size of the drawing in pixels. */
  w: number
  h: number
  /** Pixels between it and the front edge of its tiles. On the wall: from the floor line. */
  up?: number
  /** No dark outline around it: for rugs and light. */
  bare?: true
  draw: (p: Pen) => void
  /** For what people or cars go under: the part in front of them, such as a roof and its front posts. `draw` is then only what's behind them. */
  over?: (p: Pen) => void
}
export interface Drawing extends View {
  /** A quarter turn from this, or facing left. Facing right is the same mirrored. */
  side?: View
}
export type Drawings = Record<string, Drawing>

const mix = (hex: string, to: string, k: number): string => {
  const at = (s: string, i: number) => parseInt(s.slice(i, i + 2), 16)
  return `#${[1, 3, 5].map((i) => Math.round(at(hex, i) + (at(to, i) - at(hex, i)) * k).toString(16).padStart(2, '0')).join('')}`
}
/** The style's ornament as one sign, for `emblem`: also for those that are a row in `ornament`. l light, c normal, d dark. */
const SIGNS: Record<Ornament, string[]> = {
  carving: ['.ll...ll.', 'c..c.c..c', 'c.c.c.c.c', '.d..d..d.'],
  inlay: ['..l..', '.lcd.', 'lcccd', '.ccd.', '..d..'],
  star: ['...l...', '...l...', 'lllcccc', '.lcccd.', '..ccd..', '.lc.cd.', '.c...d.'],
  leaf: ['....ll', '.lllcc', 'llcccd', 'lccdcd', '.cdcd.', 'd.dd..'],
  heart: ['.l..l.', 'llllcc', 'lccccd', '.cccd.', '..cd..'],
  bolts: ['.l.l.c.', 'llllccc', '.lc.cc.', 'lc...cd', '.cc.cd.', 'cccdddd', '.c.d.d.'],
  studs: ['...l...', '.l...c.', '...l...', 'l.lcd.d', '...d...', '.c...d.', '...d...'],
  stitch: ['l...c', '.l.c.', '..c..', '.c.d.', 'c...d'],
  glow: ['.lll.', 'l...c', 'l.l.c', 'c...c', '.ccc.'],
  none: ['.lcc.', 'lc.cc', 'c...d', 'cc.dd', '.cdd.']
}

/** A colour with its light and its shade: [normal, light, dark]. */
export const shade = (hex: string): Shade => [hex, mix(hex, '#fff6dc', 0.3), mix(hex, '#1e0c1c', 0.34)]

export class Pen {
  readonly main: Shade
  readonly second: Shade
  readonly trim: Shade
  readonly accent: Shade
  readonly style: Required<Style['details']>
  /** Which style it is, only for a few that get something of their own (a knight robot). Empty for an unknown one. */
  readonly id: string

  constructor(
    /** A rectangle in one colour, for whatever has no method here. */
    readonly px: Px,
    readonly g: CanvasRenderingContext2D,
    s: Style,
    /** The size of the drawing. */
    readonly w: number,
    readonly h: number,
    /** 0 front, 1 back (or a quarter turn), 2 left, 3 right (drawn as left and mirrored). */
    readonly turn: number,
    readonly tint: number
  ) {
    this.id = s.id
    const m = s.materials
    this.main = shade(m.main)
    this.second = shade(m.second)
    this.trim = shade(m.trim)
    this.accent = shade(m.accent)
    this.style = { legs: 'straight', edge: 'square', pattern: 'plain', ornament: 'none', ...s.details }
  }

  /** A part seen from the front, with the style's edge. `pattern`: true for the style's own, or one of them. */
  box(x: number, y: number, w: number, h: number, m: Shade = this.main, pattern: boolean | Pattern = false, edge: Edge = this.style.edge): void {
    const { px } = this
    const r = edge === 'round' && w > 4 && h > 4 ? 1 : 0
    px(x + r, y, w - r * 2, h, m[0])
    if (r) px(x, y + r, w, h - r * 2, m[0])
    if (pattern) this.pattern(x + 1, y + 1, w - 2, h - 2, m, pattern === true ? undefined : pattern)
    px(x + r, y, w - r * 2, 1, m[1])
    px(x + r, y + h - 1, w - r * 2, 1, m[2])
    px(x + w - 1, y + 1, 1, h - 2, m[2])
    if (edge === 'bevel' && w > 6 && h > 6) { px(x + 1, y + 1, w - 2, 1, m[1]); px(x, y + 1, 1, h - 2, m[1]); px(x + 1, y + h - 2, w - 2, 1, m[2]) }
    if (edge === 'band' && h > 6) { px(x, y + h - 3, w, 2, this.trim[0]); px(x, y + h - 3, w, 1, this.trim[1]) }
  }

  /** A flat top: `d` pixels of it from above, and its front edge below that. */
  top(x: number, y: number, w: number, d: number, m: Shade = this.main, front = 3): void {
    const { px } = this
    const r = this.style.edge === 'round' ? 1 : 0
    px(x + r, y, w - r * 2, d, m[0])
    px(x, y + r, w, d - r, m[0])
    if (['grain', 'marble', 'check', 'diamonds'].includes(this.style.pattern)) this.pattern(x + 1, y + 1, w - 2, d - 1, m)
    px(x + r, y, w - r * 2, 1, m[1])
    const [c, l] = this.style.edge === 'band' ? [this.trim[0], this.trim[1]] : [m[2], m[0]]
    px(x, y + d, w, front, c)
    px(x, y + d, w, 1, this.style.edge === 'bevel' ? m[1] : l)
    if (r) this.g.clearRect(x, y + d + front - 1, 1, 1), this.g.clearRect(x + w - 1, y + d + front - 1, 1, 1)
  }

  /** Something soft: a seat, a cushion, a mattress. */
  cushion(x: number, y: number, w: number, h: number, m: Shade = this.second): void {
    const { px } = this
    px(x + 1, y, w - 2, h, m[0])
    px(x, y + 1, w, h - 2, m[0])
    if (this.style.pattern !== 'grain') this.pattern(x + 1, y + 1, w - 2, h - 2, m)
    px(x + 1, y, w - 2, 1, m[1])
    px(x + 1, y + h - 1, w - 2, 1, m[2])
    px(x + w - 1, y + 1, 1, h - 2, m[2])
  }

  /** The style's legs, at both ends of `w`; `h` is how long they are. */
  legs(x: number, y: number, w: number, h: number, kind: Legs = this.style.legs): void {
    const { px } = this
    const [c, l, d] = this.trim
    if (kind === 'none') { px(x + 1, y, w - 2, h, this.main[2]); return }
    const wide = { straight: 2, tapered: 3, hairpin: 4, block: 4, turned: 3, sled: 2 }[kind]
    for (const [at, right] of [[x, false], [x + w - wide, true]] as const) {
      const c0 = right ? d : c
      if (kind === 'tapered') { px(at, y, 3, Math.ceil(h / 2), c0); px(right ? at + 1 : at, y + Math.ceil(h / 2), 2, h - Math.ceil(h / 2), c0) }
      else if (kind === 'hairpin') for (let i = 0; i < h; i++) { const k = Math.round((i / Math.max(1, h - 1)) * 1); px(at + k, y + i, 1, 1, c); px(at + 3 - k, y + i, 1, 1, d) }
      else if (kind === 'turned') { px(at + 1, y, 1, h, c0); for (let i = 0; i < h; i += 3) px(at, y + i, 3, 2, c0) }
      else px(at, y, wide, h, c0)
      if (kind !== 'hairpin') px(at + (kind === 'turned' ? 1 : 0), y, 1, h, right ? c : l)
    }
    if (kind === 'sled') { px(x, y + h - 1, w, 1, c); px(x, y + h - 1, Math.ceil(w / 3), 1, l) }
  }

  /** `n` doors or drawers side by side, with a handle each. */
  doors(x: number, y: number, w: number, h: number, n: number, m: Shade = this.main): void {
    const { px } = this
    for (let i = 0; i < n; i++) {
      const a = x + Math.round((i * w) / n)
      const b = x + Math.round(((i + 1) * w) / n) - 1
      px(a, y, b - a, h, m[0])
      if (this.style.pattern !== 'grain') this.pattern(a + 1, y + 1, b - a - 2, h - 2, m)
      px(a, y, b - a, 1, m[1]); px(a, y + h - 1, b - a, 1, m[2]); px(b - 1, y, 1, h, m[2])
      if (h < 7) px((a + b) / 2 - 1, y + (h >> 1), 3, 1, this.trim[1])
      else { const k = i % 2 ? a + 2 : b - 3; px(k, y + (h >> 1) - 1, 1, 3, this.trim[1]) }
    }
  }

  /** Filled, with light on top. */
  oval(cx: number, cy: number, rx: number, ry: number, m: Shade): void {
    const row = (y: number, r: number, k: number, c: string) => { const w = Math.floor(r * Math.sqrt(Math.max(0, 1 - (y * y) / (k * k)))); if (w > 0) this.px(cx - w, cy + y, w * 2, 1, c) }
    for (let y = -ry; y <= ry; y++) row(y, rx, ry, y > ry * 0.6 ? m[2] : y < -ry * 0.6 ? m[1] : m[0])
  }

  /** Something round and upright, such as a vase, a pot or a column: how wide each row is, from the top. `pattern` as for `box`. */
  body(cx: number, y: number, widths: number[], m: Shade = this.main, pattern: boolean | Pattern = false): void {
    const { px, g } = this
    const rows = widths.map((w, j) => [cx - (w >> 1), y + j, w] as const)
    for (const [x, at, w] of rows) px(x, at, w, 1, m[0])
    const most = Math.max(...widths)
    if (pattern) {
      g.save()
      g.beginPath()
      for (const [x, at, w] of rows) g.rect(x, at, w, 1)
      g.clip()
      this.pattern(cx - (most >> 1), y, most, widths.length, m, pattern === true ? undefined : pattern)
      g.restore()
    }
    for (const [x, at, w] of rows) if (w > 3) { px(x, at, 1, 1, m[1]); px(x + w - (w > 9 ? 2 : 1), at, w > 9 ? 2 : 1, 1, m[2]) }
    const last = rows[rows.length - 1]
    px(rows[0][0], y, widths[0], 1, m[1])
    px(last[0], last[1], last[2], 1, m[2])
  }

  /** Fill this with the style's pattern (or another one), in the shades of `m`. Its ground has to be there already. */
  pattern(x: number, y: number, w: number, h: number, m: Shade, kind: Pattern = this.style.pattern): void {
    const { px } = this
    const [, l, d] = m
    const a = this.accent[0]
    if (kind === 'plain' || w < 2 || h < 2) return
    if (kind === 'grain') { for (let i = 0; i < Math.ceil((w * h) / 50); i++) { const k = Math.min(5, w); px(x + ((i * 17) % (w - k + 1)), y + ((i * 7) % h), k, 1, i % 2 ? d : l) } return }
    if (kind === 'panels') { for (let i = 0; i + 6 <= w; i += 8) { const b = Math.min(7, w - i); px(x + i, y + 1, b - 1, 1, d); px(x + i, y + 1, 1, h - 2, d); px(x + i + b - 2, y + 2, 1, h - 3, l); px(x + i + 1, y + h - 2, b - 2, 1, l) } return }
    if (kind === 'marble') { for (let i = 0; i < w; i += 9) for (let j = 0, k = i; j < h && k < w; j++) { px(x + k, y + j, (i + j) % 5 < 2 && k + 1 < w ? 2 : 1, 1, i % 2 ? d : l); if ((j * 3 + i) % 4) k++ } return }
    if (kind === 'flowers') { for (let j = 1; j + 1 < h; j += 5) for (let i = 1 + ((j / 5 | 0) % 2) * 3; i + 1 < w; i += 7) { px(x + i - 1, y + j, 3, 1, a); px(x + i, y + j - 1, 1, 3, a); px(x + i, y + j, 1, 1, this.accent[1]) } return }
    // The rest repeats: a colour for each pixel, or none
    const at: (i: number, j: number) => string | null = {
      stripes: (i: number) => (i % 6 < 2 ? l : i % 6 === 2 ? d : null),
      check: (i: number, j: number) => ((i >> 2) + (j >> 2)) % 2 ? null : d,
      dots: (i: number, j: number) => (j % 4 === 1 && (i + (j >> 2) * 3) % 6 === 2 ? a : null),
      weave: (i: number, j: number) => ((i + j * 2) % 4 === 0 ? d : (i + j * 2) % 4 === 2 && j % 2 ? l : null),
      diamonds: (i: number, j: number) => ((i + j) % 8 === 0 || (i - j + 800) % 8 === 0 ? l : null),
      tufted: (i: number, j: number) => { const k = (i + ((j / 4 | 0) % 2) * 4) % 8; return j % 4 === 2 && k === 3 ? d : j % 4 === 1 && k === 3 ? l : null },
      bricks: (i: number, j: number) => (j % 4 === 3 || (i + ((j >> 2) % 2) * 4) % 8 === 7 ? d : null)
    }[kind]
    for (let j = 0; j < h; j++) for (let i = 0; i < w;) {
      const c = at(i, j)
      let n = 1
      while (i + n < w && at(i + n, j) === c) n++
      if (c) px(x + i, y + j, n, 1, c)
      i += n
    }
  }

  /** The style's ornament along a line: `y` is its middle, about 5 pixels high. Rows of studs fill `w`, a single star sits in the middle of it. */
  ornament(x: number, y: number, w: number, kind: Ornament = this.style.ornament): void {
    const { px } = this
    const [c, l, d] = this.accent
    const m = x + (w >> 1)
    const shape = (rows: string[]) => rows.forEach((r, j) => [...r].forEach((q, i) => { if (q !== '.') px(m - (r.length >> 1) + i, y - (rows.length >> 1) + j, 1, 1, q === 'l' ? l : q === 'd' ? d : c) }))
    if (kind === 'studs') for (let i = 1; i < w - 1; i += 4) { px(x + i, y, 2, 1, l); px(x + i, y + 1, 2, 1, d) }
    else if (kind === 'stitch') for (let i = 1; i < w - 2; i += 4) px(x + i, y, 2, 1, l)
    else if (kind === 'bolts') for (const i of [1, w - 3]) { px(x + i, y - 1, 2, 2, c); px(x + i, y - 1, 1, 1, l) }
    else if (kind === 'carving') shape(['.ll...ll.', 'c..c.c..c', 'c.c.c.c.c', '.d..d..d.'])
    else if (kind === 'inlay') shape(['..l..', '.lcd.', 'lcccd', '.ccd.', '..d..'])
    else if (kind === 'star') shape(['..l..', 'llccc', '.ccc.', '.c.d.'])
    else if (kind === 'leaf') shape(['...ll', '.lccc', 'lccd.', 'cdd..'])
    else if (kind === 'heart') shape(['ll.lc', 'lcccc', '.ccd.', '..d..'])
    else if (kind === 'glow') {
      this.glow(x, y - 2, w, 5)
      px(x + 1, y, w - 2, 1, c)
      px(x + 2, y, w - 4, 1, l)
    }
  }

  /** The style's ornament as a single sign with its middle at (cx, cy), `k` times as large: 5 to 9 pixels wide at 1. Every style has one. */
  emblem(cx: number, cy: number, k = 1, m: Shade = this.accent): void {
    const rows = SIGNS[this.style.ornament]
    const x = cx - Math.floor((rows[0].length * k) / 2)
    const y = cy - Math.floor((rows.length * k) / 2)
    rows.forEach((r, j) => [...r].forEach((q, i) => { if (q !== '.') this.px(x + i * k, y + j * k, k, k, m[q === 'l' ? 1 : q === 'd' ? 2 : 0]) }))
  }

  /** A slanting line, `w` pixels wide. */
  line(x0: number, y0: number, x1: number, y1: number, c: string, w = 1): void {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)
    for (let i = 0; i <= n; i++) this.px(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), w, 1, c)
  }

  /** The top end of something tall, 4 pixels high: a board, a curve, a banded edge or steps, by the style's edge. */
  crown(x: number, y: number, w: number, m: Shade = this.main): void {
    const { px } = this
    const row = (j: number, by: number, c: string) => px(x + by, y + j, w - by * 2, 1, c)
    const e = this.style.edge
    if (e === 'round') { row(0, Math.round(w * 0.3), m[1]); row(1, Math.round(w * 0.12), m[0]); row(2, 0, m[0]); row(3, 0, m[2]) }
    else if (e === 'band') { row(0, 1, this.trim[1]); row(1, 0, this.trim[0]); row(2, 1, m[0]); row(3, 1, m[2]) }
    else if (e === 'bevel') { row(0, Math.round(w * 0.36), m[1]); row(1, Math.round(w * 0.22), m[0]); row(2, Math.round(w * 0.1), m[0]); row(3, 0, m[2]) }
    else { row(1, 0, m[1]); row(2, 0, m[0]); row(3, 0, m[2]) }
  }

  /** The lower end of cloth that hangs, 5 pixels high: a fringe, scallops, tassels or points, by the style's edge. */
  hem(x: number, y: number, w: number, m: Shade = this.main): void {
    const { px } = this
    const [c, l, d] = this.trim
    const e = this.style.edge
    if (e === 'square') { px(x, y, w, 2, c); px(x, y, w, 1, l); for (let i = 0; i < w; i += 2) px(x + i, y + 2, 1, 3, i % 4 ? d : c); return }
    if (e === 'band') { px(x, y, w, 1, m[0]); px(x, y + 1, w, 2, c); px(x, y + 1, w, 1, l); const n = Math.max(2, Math.round(w / 9)); for (let i = 0; i < n; i++) px(x + Math.round(1 + (i * (w - 4)) / (n - 1)), y + 3, 2, 2, c); return }
    const n = Math.max(1, Math.round(w / 7))
    for (let i = 0; i < w; i++) {
      const k = Math.abs((((i + 0.5) * n) / w) % 1 - 0.5) * 2 // 0 in the middle of a part, 1 between two
      const h = e === 'round' ? 1 + Math.round(4 * Math.sqrt(1 - k * k)) : 5 - Math.round(4 * k)
      px(x + i, y, 1, h, m[0]); px(x + i, y + h - 1, 1, 1, c)
    }
  }

  /** Whatever `draw` draws shows only inside this oval, which is as large as `oval` makes it. */
  inOval(cx: number, cy: number, rx: number, ry: number, draw: () => void): void {
    const { g } = this
    g.save()
    g.beginPath()
    for (let y = -ry; y <= ry; y++) { const w = Math.floor(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry)))); if (w > 0) g.rect(cx - w, cy + y, w * 2, 1) }
    g.clip()
    draw()
    g.restore()
  }

  /** Light of the accent's colour on what's drawn already, never beside it. */
  glow(x: number, y: number, w: number, h: number): void {
    const { g } = this
    g.save()
    g.globalCompositeOperation = 'source-atop'
    g.globalAlpha = 0.3
    g.fillStyle = this.accent[0]
    g.fillRect(x, y, w, h)
    g.fillRect(x + 1, y + 1, w - 2, h - 2)
    g.restore()
  }
}

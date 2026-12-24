/**
 * The room's pixel letters as a real font, for text in panels: it wraps, can be selected and is read
 * aloud like any other. The file (TrueType) is put together here from the glyphs the canvas uses.
 */
import { G, REPLACE, SPACE } from './font'

export const PIXEL_FONT = 'Switchboard Pixel'
/** Font units in a pixel. A line is 10 pixels: 8 above the baseline (7 for capitals) and 2 below. */
const U = 100

class Bytes {
  list: number[] = []
  u8(...v: number[]): this { for (const x of v) this.list.push(x & 255); return this }
  u16(...v: number[]): this { for (const x of v) this.list.push((x >> 8) & 255, x & 255); return this }
  u32(...v: number[]): this { for (const x of v) this.list.push((x >>> 24) & 255, (x >>> 16) & 255, (x >>> 8) & 255, x & 255); return this }
  pad(n = 4): this { while (this.list.length % n) this.list.push(0); return this }
  add(b: Bytes): this { for (const x of b.list) this.list.push(x); return this }
}

/** A glyph's pixels as few rectangles [x, y, w, h]: a run that repeats in the rows below is one. */
function rects(rows: string[]): [number, number, number, number][] {
  const out: [number, number, number, number][] = []
  let open = new Map<string, [number, number, number, number]>()
  rows.forEach((row, j) => {
    const next: typeof open = new Map()
    for (const m of row.matchAll(/#+/g)) {
      const key = `${m.index} ${m[0].length}`
      const r = open.get(key) ?? [m.index, j, m[0].length, 0]
      if (!r[3]) out.push(r)
      r[3]++
      next.set(key, r)
    }
    open = next
  })
  return out
}

function outline(rows: string[]): Bytes {
  const list = rects(rows)
  const b = new Bytes()
  if (!list.length) return b
  const top = (y: number) => (7 - y) * U
  const xs = list.flatMap((r) => [r[0] * U, (r[0] + r[2]) * U])
  const ys = list.flatMap((r) => [top(r[1]), top(r[1] + r[3])])
  b.u16(list.length, Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys))
  list.forEach((_, i) => b.u16(i * 4 + 3))
  b.u16(0)
  for (let i = 0; i < list.length * 4; i++) b.u8(1)
  // Clockwise from the top left, each point relative to the one before
  const pts = list.flatMap(([x, y, w, h]) => [[x * U, top(y)], [(x + w) * U, top(y)], [(x + w) * U, top(y + h)], [x * U, top(y + h)]])
  for (const k of [0, 1]) pts.forEach((p, i) => b.u16(p[k] - (i ? pts[i - 1][k] : 0)))
  return b.pad()
}

function build(): ArrayBuffer {
  // Characters in order, each with the glyph it shows. Glyph 0 is "missing", 1 is the space.
  const names = Object.keys(G)
  const chars = new Map<number, number>([[32, 1], [160, 1]])
  names.forEach((c, i) => chars.set(c.charCodeAt(0), i + 2))
  for (const [c, as] of Object.entries(REPLACE)) if (c > ' ') chars.set(c.charCodeAt(0), names.indexOf(as) + 2)
  const codes = [...chars.keys()].sort((a, b) => a - b)
  const glyphs = [new Bytes(), new Bytes(), ...names.map((c) => outline(G[c].split('/')))]
  const widths = [5, SPACE + 1, ...names.map((c) => G[c].indexOf('/') + 1)]
  const n = glyphs.length
  const wide = Math.max(...widths) * U

  const glyf = new Bytes()
  const loca = new Bytes()
  for (const g of glyphs) { loca.u32(glyf.list.length); glyf.add(g) }
  loca.u32(glyf.list.length)

  const hmtx = new Bytes()
  for (const w of widths) hmtx.u16(w * U, 0)

  const seg = codes.length + 1
  const pow = 2 ** Math.floor(Math.log2(seg))
  const cmap = new Bytes().u16(0, 1, 3, 1).u32(12).u16(4, 16 + seg * 8, 0, seg * 2, pow * 2, Math.log2(pow), (seg - pow) * 2)
  cmap.u16(...codes, 0xffff, 0, ...codes, 0xffff, ...codes.map((c) => chars.get(c)! - c), 1, ...Array<number>(seg).fill(0))

  const labels = [[1, PIXEL_FONT], [2, 'Regular'], [4, PIXEL_FONT], [6, PIXEL_FONT.replace(/ /g, '')]] as [number, string][]
  const name = new Bytes().u16(0, labels.length, 6 + labels.length * 12)
  let at = 0
  for (const [id, s] of labels) { name.u16(3, 1, 0x409, id, s.length * 2, at); at += s.length * 2 }
  for (const [, s] of labels) name.u16(...[...s].map((c) => c.charCodeAt(0)))

  const most = Math.max(...names.map((c) => rects(G[c].split('/')).length))
  const tables: Record<string, Bytes> = {
    'OS/2': new Bytes().u16(4, 5 * U, 400, 5, 0, 650, 600, 0, 75, 650, 600, 0, 350, U, 3 * U, 0).u8(0, 0, 0, 0, 0, 0, 0, 0, 0, 0).u32(3, 0, 0, 0).u8(32, 32, 32, 32)
      .u16(0xc0, codes[0], codes[codes.length - 1], 8 * U, -2 * U, 0, 8 * U, 2 * U).u32(1, 0).u16(5 * U, 7 * U, 0, 32, 0),
    cmap, glyf,
    head: new Bytes().u16(1, 0, 1, 0).u32(0, 0x5f0f3cf5).u16(0, 10 * U).u32(0, 0, 0, 0).u16(0, -2 * U, wide, 7 * U, 0, 7, 2, 1, 0),
    hhea: new Bytes().u16(1, 0, 8 * U, -2 * U, 0, wide, 0, 0, wide, 1, 0, 0, 0, 0, 0, 0, 0, n),
    hmtx, loca,
    maxp: new Bytes().u16(1, 0, n, most * 4, most, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0),
    name,
    post: new Bytes().u16(3, 0, 0, 0, -U, U).u32(0, 0, 0, 0, 0)
  }
  const tags = Object.keys(tables).sort()
  const p2 = 2 ** Math.floor(Math.log2(tags.length))
  const head = new Bytes().u16(1, 0, tags.length, p2 * 16, Math.log2(p2), (tags.length - p2) * 16)
  let offset = 12 + tags.length * 16
  const body = new Bytes()
  for (const tag of tags) {
    const t = tables[tag]
    const length = t.list.length
    t.pad()
    let sum = 0
    for (let i = 0; i < t.list.length; i += 4) sum = (sum + ((t.list[i] << 24) | (t.list[i + 1] << 16) | (t.list[i + 2] << 8) | t.list[i + 3])) >>> 0
    head.u8(...[...tag].map((c) => c.charCodeAt(0))).u32(sum, offset, length)
    offset += t.list.length
    body.add(t)
  }
  return new Uint8Array([...head.list, ...body.list]).buffer
}

let loading: Promise<void> | null = null
/** Make the font available to the page. */
export function loadPixelFont(): Promise<void> {
  loading ??= new FontFace(PIXEL_FONT, build()).load().then((f) => void document.fonts.add(f))
  return loading
}

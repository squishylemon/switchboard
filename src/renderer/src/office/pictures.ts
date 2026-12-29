/**
 * Pictures and models that grow while somebody looks: what the programs in workScreens.ts and spareScreens.ts have open.
 * Everything is made of shapes with coordinates from 0 to 1, so it's sharp on a monitor of 12 pixels and on one of 150.
 */
import type { Px } from '../room/art'

type G = CanvasRenderingContext2D
type P = [number, number]
const F = Math.floor
const clamp = (v: number): number => Math.max(0, Math.min(1, v))

function canvas(w: number, h: number): [HTMLCanvasElement, G] {
  const c = document.createElement('canvas')
  c.width = Math.max(1, w)
  c.height = Math.max(1, h)
  return [c, c.getContext('2d', { willReadFrequently: true })!]
}

/* ---------- Frames ---------- */

const frames = new Map<string, { at: number; img: HTMLCanvasElement }>()
/** A screen that's painted again only when its frame number changes; in between it's one drawImage. `key` says what it is. */
export function cached(g: G, x: number, y: number, w: number, h: number, key: string, frame: number, draw: (px: Px, g: G) => void): void {
  if (w < 1 || h < 1) return
  const id = `${key} ${w} ${h}`
  let f = frames.get(id)
  if (!f || f.at !== frame) {
    // The one that hasn't been painted for longest makes room.
    if (!f && frames.size >= 90) frames.delete(frames.keys().next().value!)
    const img = f?.img ?? canvas(w, h)[0]
    const q = img.getContext('2d')!
    q.clearRect(0, 0, w, h)
    q.imageSmoothingEnabled = false
    draw((a, b, c, d, e) => { q.fillStyle = e; q.fillRect(Math.round(a), Math.round(b), Math.round(c), Math.round(d)) }, q)
    frames.delete(id)
    frames.set(id, (f = { at: frame, img }))
  }
  g.drawImage(f.img, x, y)
}

/* ---------- Paintings ---------- */

interface Brush { ell(x: number, y: number, rx: number, ry: number, c: string): void; poly(c: string, ...p: P[]): void; box(x: number, y: number, w: number, h: number, c: string): void }
interface Motif { colors: string[]; layers: ((b: Brush) => void)[] }
/** Made up, from the back to the front. Each is 3 by 2. */
const MOTIFS: Motif[] = [
  // An island with a palm tree
  { colors: ['#7fd0f0', '#fff0b0', '#2f8fc0', '#f0d088', '#4fa85a', '#8a5a34'], layers: [
    (b) => { b.box(0, 0, 1, 1, '#7fd0f0'); b.box(0, 0.35, 1, 0.65, '#b4e6f6'); b.ell(0.8, 0.22, 0.08, 0.12, '#fff0b0') },
    (b) => { b.box(0, 0.62, 1, 0.38, '#2f8fc0'); b.box(0, 0.62, 1, 0.05, '#7cc8e4'); b.box(0.08, 0.76, 0.16, 0.03, '#7cc8e4'); b.box(0.72, 0.84, 0.18, 0.03, '#7cc8e4') },
    (b) => { b.ell(0.45, 0.82, 0.32, 0.16, '#d8b066'); b.ell(0.45, 0.78, 0.31, 0.14, '#f0d088') },
    (b) => { b.poly('#8a5a34', [0.42, 0.78], [0.49, 0.78], [0.54, 0.32], [0.5, 0.3]); b.poly('#a87444', [0.42, 0.78], [0.45, 0.78], [0.52, 0.32], [0.5, 0.3]) },
    (b) => { b.poly('#3a8a4a', [0.52, 0.3], [0.3, 0.2], [0.22, 0.42], [0.36, 0.3]); b.poly('#3a8a4a', [0.52, 0.3], [0.72, 0.2], [0.8, 0.42], [0.66, 0.3]); b.poly('#5fbf68', [0.52, 0.31], [0.4, 0.08], [0.26, 0.16], [0.42, 0.2]); b.poly('#5fbf68', [0.52, 0.31], [0.6, 0.06], [0.76, 0.12], [0.62, 0.2]); b.ell(0.5, 0.34, 0.025, 0.04, '#6b3a22'); b.ell(0.55, 0.35, 0.025, 0.04, '#6b3a22') }
  ] },
  // A cat
  { colors: ['#f2b8a0', '#e8873a', '#fff2e0', '#b85a24', '#4cb782', '#3a2430'], layers: [
    (b) => { b.box(0, 0, 1, 1, '#8a6ab8'); b.ell(0.5, 0.55, 0.42, 0.6, '#a88ad0') },
    (b) => { b.ell(0.5, 1.04, 0.3, 0.36, '#e8873a'); b.poly('#e8873a', [0.29, 0.42], [0.31, 0.08], [0.46, 0.26]); b.poly('#e8873a', [0.71, 0.42], [0.69, 0.08], [0.54, 0.26]); b.ell(0.5, 0.48, 0.24, 0.3, '#e8873a') },
    (b) => { b.ell(0.5, 0.62, 0.12, 0.13, '#fff2e0'); b.ell(0.5, 1, 0.13, 0.2, '#fff2e0'); b.poly('#f2b8a0', [0.32, 0.32], [0.33, 0.17], [0.4, 0.27]); b.poly('#f2b8a0', [0.68, 0.32], [0.67, 0.17], [0.6, 0.27]) },
    (b) => { for (const x of [0.43, 0.49, 0.55]) b.box(x, 0.2, 0.025, 0.13, '#b85a24'); for (const y of [0.48, 0.56]) { b.box(0.27, y, 0.08, 0.035, '#b85a24'); b.box(0.65, y, 0.08, 0.035, '#b85a24') } },
    (b) => { b.ell(0.4, 0.46, 0.055, 0.08, '#d8f0a0'); b.ell(0.6, 0.46, 0.055, 0.08, '#d8f0a0'); b.ell(0.4, 0.46, 0.022, 0.07, '#3a2430'); b.ell(0.6, 0.46, 0.022, 0.07, '#3a2430'); b.poly('#d85a6a', [0.46, 0.56], [0.54, 0.56], [0.5, 0.62]); b.box(0.49, 0.62, 0.02, 0.05, '#3a2430') }
  ] },
  // A potion
  { colors: ['#2a2448', '#6af0c8', '#2fb898', '#c8f4ff', '#c08a50', '#ffe48a'], layers: [
    (b) => { b.box(0, 0, 1, 1, '#2a2448'); b.ell(0.5, 0.6, 0.44, 0.5, '#3c3468'); b.box(0, 0.86, 1, 0.14, '#5a3c34'); b.box(0, 0.86, 1, 0.03, '#7c5444') },
    (b) => { b.ell(0.5, 0.62, 0.2, 0.29, '#c8f4ff'); b.box(0.44, 0.18, 0.12, 0.24, '#c8f4ff'); b.ell(0.5, 0.62, 0.175, 0.255, '#4a4478'); b.box(0.462, 0.2, 0.076, 0.24, '#4a4478') },
    (b) => { b.poly('#2fb898', [0.335, 0.56], [0.665, 0.56], [0.67, 0.68], [0.62, 0.8], [0.54, 0.87], [0.46, 0.87], [0.38, 0.8], [0.33, 0.68]); b.poly('#6af0c8', [0.335, 0.56], [0.665, 0.56], [0.66, 0.61], [0.34, 0.61]) },
    (b) => { b.box(0.43, 0.08, 0.14, 0.13, '#c08a50'); b.box(0.43, 0.08, 0.14, 0.04, '#e0b078'); b.box(0.42, 0.24, 0.16, 0.05, '#e5534b') },
    (b) => { b.ell(0.43, 0.72, 0.022, 0.034, '#d4fff2'); b.ell(0.55, 0.78, 0.018, 0.028, '#d4fff2'); b.ell(0.57, 0.67, 0.022, 0.034, '#d4fff2'); b.box(0.37, 0.5, 0.025, 0.14, '#ffffff'); for (const [x, y] of [[0.16, 0.3], [0.82, 0.22], [0.86, 0.6], [0.2, 0.66]]) { b.box(x - 0.012, y - 0.05, 0.024, 0.1, '#ffe48a'); b.box(x - 0.034, y - 0.017, 0.068, 0.034, '#ffe48a') } }
  ] },
  // A castle at night
  { colors: ['#241f48', '#5a4a98', '#f4ecc0', '#8a86a8', '#5c5880', '#ffc84a'], layers: [
    (b) => { b.box(0, 0, 1, 1, '#241f48'); b.box(0, 0.4, 1, 0.6, '#3c3474'); b.box(0, 0.62, 1, 0.38, '#6a4a98'); b.ell(0.2, 0.24, 0.09, 0.135, '#f4ecc0'); b.ell(0.235, 0.21, 0.07, 0.11, '#241f48') },
    (b) => { b.poly('#322a5c', [0, 0.7], [0.18, 0.5], [0.36, 0.72], [0.7, 0.55], [1, 0.74], [1, 1], [0, 1]); b.ell(0.55, 1.05, 0.5, 0.28, '#2f5a50') },
    (b) => { b.box(0.38, 0.46, 0.36, 0.38, '#8a86a8'); b.box(0.32, 0.34, 0.12, 0.5, '#a09cbc'); b.box(0.68, 0.34, 0.12, 0.5, '#76729a'); b.box(0.5, 0.24, 0.12, 0.4, '#9692b4') },
    (b) => { b.poly('#c84a62', [0.3, 0.35], [0.38, 0.12], [0.46, 0.35]); b.poly('#a83a58', [0.66, 0.35], [0.74, 0.12], [0.82, 0.35]); b.poly('#d85a70', [0.48, 0.25], [0.56, 0.02], [0.64, 0.25]); for (const x of [0.45, 0.52, 0.59, 0.65]) b.box(x, 0.42, 0.03, 0.05, '#a09cbc') },
    (b) => { b.ell(0.56, 0.74, 0.05, 0.1, '#3a2430'); b.box(0.51, 0.74, 0.1, 0.1, '#3a2430'); for (const [x, y] of [[0.36, 0.44], [0.72, 0.44], [0.54, 0.34], [0.36, 0.6], [0.72, 0.6]]) b.box(x, y, 0.035, 0.08, '#ffc84a'); for (const [x, y] of [[0.08, 0.1], [0.44, 0.1], [0.88, 0.12], [0.92, 0.36], [0.06, 0.44]]) b.box(x, y, 0.016, 0.024, '#ffffff') }
  ] },
  // A mushroom house
  { colors: ['#bfe8c8', '#e5534b', '#fff6ec', '#f4e0c0', '#5aa85a', '#7a4a30'], layers: [
    (b) => { b.box(0, 0, 1, 1, '#bfe8c8'); b.ell(0.2, 0.5, 0.2, 0.3, '#98d4ac'); b.ell(0.84, 0.46, 0.22, 0.34, '#98d4ac'); b.ell(0.5, 1.05, 0.7, 0.32, '#5aa85a') },
    (b) => { b.poly('#f4e0c0', [0.38, 0.46], [0.62, 0.46], [0.68, 0.86], [0.32, 0.86]); b.poly('#dcc098', [0.56, 0.46], [0.62, 0.46], [0.68, 0.86], [0.58, 0.86]) },
    (b) => { b.ell(0.5, 0.46, 0.34, 0.12, '#a8343c'); b.poly('#e5534b', [0.16, 0.46], [0.2, 0.28], [0.32, 0.13], [0.5, 0.07], [0.68, 0.13], [0.8, 0.28], [0.84, 0.46]) },
    (b) => { b.ell(0.36, 0.26, 0.05, 0.07, '#fff6ec'); b.ell(0.57, 0.19, 0.045, 0.06, '#fff6ec'); b.ell(0.7, 0.36, 0.05, 0.065, '#fff6ec'); b.ell(0.47, 0.39, 0.035, 0.045, '#fff6ec'); b.ell(0.24, 0.41, 0.03, 0.04, '#fff6ec') },
    (b) => { b.ell(0.46, 0.7, 0.05, 0.08, '#7a4a30'); b.box(0.41, 0.7, 0.1, 0.16, '#7a4a30'); b.ell(0.59, 0.62, 0.035, 0.05, '#ffe48a'); for (const [x, c] of [[0.14, '#ffe48a'], [0.24, '#f08ab0'], [0.78, '#f08ab0'], [0.88, '#ffe48a']] as const) { b.box(x - 0.006, 0.84, 0.012, 0.1, '#3a7a44'); b.ell(x, 0.83, 0.024, 0.036, c) } }
  ] }
]
export const MOTIF_COUNT = MOTIFS.length
export const colorsOf = (n: number): string[] => MOTIFS[n % MOTIFS.length].colors

interface Art { sketch: HTMLCanvasElement; layers: { img: HTMLCanvasElement; top: number; bottom: number }[] }
const arts = new Map<string, Art>()
function art(n: number, w: number, h: number): Art {
  const key = `${n} ${w} ${h}`
  let a = arts.get(key)
  if (a) return a
  const [all, whole] = canvas(w, h)
  const layers = MOTIFS[n].layers.map((paint) => {
    const [img, g] = canvas(w, h)
    let [top, bottom] = [h, 0]
    const put = (x0: number, y0: number, x1: number, y1: number, c: string, inside: (x: number, y: number) => boolean) => {
      g.fillStyle = c
      for (let y = Math.max(0, F(y0 * h)); y < Math.min(h, Math.ceil(y1 * h)); y++) for (let x = Math.max(0, F(x0 * w)); x < Math.min(w, Math.ceil(x1 * w)); x++) if (inside((x + 0.5) / w, (y + 0.5) / h)) { g.fillRect(x, y, 1, 1); top = Math.min(top, y); bottom = Math.max(bottom, y + 1) }
    }
    paint({
      ell: (x, y, rx, ry, c) => put(x - rx, y - ry, x + rx, y + ry, c, (a, b) => ((a - x) / rx) ** 2 + ((b - y) / ry) ** 2 <= 1),
      box: (x, y, bw, bh, c) => put(x, y, x + bw, y + bh, c, (a, b) => a >= x && a < x + bw && b >= y && b < y + bh),
      poly: (c, ...p) => put(Math.min(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[0])), Math.max(...p.map((q) => q[1])), c, (a, b) => {
        let hit = false
        for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > b !== p[j][1] > b && a < ((p[j][0] - p[i][0]) * (b - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) hit = !hit
        return hit
      })
    })
    whole.drawImage(img, 0, 0)
    return { img, top, bottom }
  })
  // The sketch: a line wherever one colour of the finished picture meets another
  const { data } = whole.getImageData(0, 0, all.width, all.height)
  const [sketch, s] = canvas(w, h)
  s.fillStyle = '#7a8ab0'
  const far = (i: number, j: number) => Math.abs(data[i] - data[j]) + Math.abs(data[i + 1] - data[j + 1]) + Math.abs(data[i + 2] - data[j + 2]) > 90
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if ((x + 1 < w && far(i, i + 4)) || (y + 1 < h && far(i, i + w * 4))) s.fillRect(x, y, 1, 1) }
  if (arts.size >= 40) arts.delete(arts.keys().next().value!)
  arts.set(key, (a = { sketch, layers }))
  return a
}

/** A painting that's `k` done (0 to 1): the sketch first, then layer upon layer. Returns the layer being painted (-1: the sketch) and where the brush is. */
export function painting(g: G, x: number, y: number, w: number, h: number, motif: number, k: number): { layer: number; bx: number; by: number } {
  const a = art(motif % MOTIFS.length, w, h)
  const SKETCH = 0.16
  /** The part of an image a brush has gone over so far, from left to right and back. */
  const upTo = (img: HTMLCanvasElement, top: number, bottom: number, q: number): [number, number] => {
    const size = Math.max(1, Math.round(h / 12))
    const rows = Math.max(1, Math.ceil((bottom - top) / size))
    const row = Math.min(rows - 1, F(q * rows))
    const part = q * rows - row
    const [yy, done] = [top + row * size, Math.max(1, Math.round(part * w))]
    if (row) g.drawImage(img, 0, top, w, row * size, x, y + top, w, row * size)
    const from = row % 2 ? w - done : 0
    const tall = Math.min(size, h - yy)
    if (tall > 0) g.drawImage(img, from, yy, done, tall, x + from, y + yy, done, tall)
    return [x + (row % 2 ? from : done), y + Math.min(h - 1, yy + (size >> 1))]
  }
  g.fillStyle = '#f6f2ea'
  g.fillRect(x, y, w, h)
  if (k < SKETCH) { const [bx, by] = upTo(a.sketch, 0, h, k / SKETCH); return { layer: -1, bx, by } }
  g.drawImage(a.sketch, x, y)
  const n = a.layers.length
  const at = clamp((k - SKETCH) / (1 - SKETCH)) * n
  for (let i = 0; i < n; i++) {
    const l = a.layers[i]
    if (at >= i + 1) g.drawImage(l.img, x, y)
    else { const [bx, by] = upTo(l.img, l.top, l.bottom, at - i); return { layer: i, bx, by } }
  }
  return { layer: n - 1, bx: x + w * 0.7, by: y + h * 0.6 }
}

/* ---------- Models ---------- */

/** A block: its middle, its size, its colour, and how wide its top is (1: as wide as the bottom, 0: a point). y goes up. */
type Solid = [x: number, y: number, z: number, w: number, h: number, d: number, color: string, top?: number]
/** The first solid is what the block at the beginning becomes. All fit between -1 and 1. */
const MODELS: Solid[][] = [
  // A rocket
  [[0, 0.02, 0, 0.56, 0.9, 0.56, '#f0f2f6'], [0, 0.7, 0, 0.56, 0.5, 0.56, '#e5534b', 0.12], [0, -0.55, 0, 0.44, 0.24, 0.44, '#8a93a5', 1.27], [0, -0.75, 0, 0.36, 0.18, 0.36, '#4a5060', 0.7], [0.42, -0.5, 0, 0.3, 0.6, 0.1, '#e5534b', 0.45], [-0.42, -0.5, 0, 0.3, 0.6, 0.1, '#e5534b', 0.45], [0, -0.5, 0.42, 0.1, 0.6, 0.3, '#e5534b', 0.45], [0, -0.5, -0.42, 0.1, 0.6, 0.3, '#e5534b', 0.45], [0, 0.2, 0.29, 0.26, 0.26, 0.06, '#5ab0e8'], [0, -0.2, 0, 0.6, 0.08, 0.6, '#f0a03c']],
  // A cottage
  [[0, -0.35, 0, 1.2, 0.7, 0.9, '#f2e2c4'], [0, 0.3, 0, 1.4, 0.6, 1.1, '#c8553d', 0.3], [0, -0.75, 0, 1.6, 0.1, 1.3, '#6aa858'], [0.42, 0.42, -0.1, 0.18, 0.62, 0.18, '#9a8a80'], [0.1, -0.45, 0.47, 0.24, 0.48, 0.06, '#7a4a30'], [-0.34, -0.3, 0.47, 0.26, 0.24, 0.05, '#7ac8f0'], [0.42, -0.3, 0.47, 0.2, 0.24, 0.05, '#7ac8f0'], [0.62, -0.3, 0, 0.05, 0.24, 0.3, '#7ac8f0'], [0.1, -0.68, 0.6, 0.3, 0.06, 0.18, '#b4b8c0'], [-0.62, -0.58, 0.5, 0.24, 0.26, 0.24, '#3f8a4a', 0.6]],
  // A robot
  [[0, -0.08, 0, 0.7, 0.6, 0.46, '#4cb0c0'], [0, 0.5, 0, 0.6, 0.42, 0.46, '#e8ecf2'], [0, 0.26, 0, 0.2, 0.1, 0.2, '#5a6270'], [0, 0.52, 0.24, 0.46, 0.2, 0.04, '#24304a'], [-0.12, 0.52, 0.27, 0.08, 0.1, 0.03, '#7af0c0'], [0.12, 0.52, 0.27, 0.08, 0.1, 0.03, '#7af0c0'], [0, 0.8, 0, 0.05, 0.2, 0.05, '#5a6270'], [0, 0.92, 0, 0.13, 0.12, 0.13, '#f0a03c'], [-0.46, -0.1, 0, 0.18, 0.56, 0.2, '#e8ecf2', 1.2], [0.46, -0.1, 0, 0.18, 0.56, 0.2, '#e8ecf2', 1.2], [-0.18, -0.58, 0, 0.2, 0.42, 0.24, '#5a6270'], [0.18, -0.58, 0, 0.2, 0.42, 0.24, '#5a6270'], [-0.18, -0.84, 0.05, 0.28, 0.12, 0.38, '#4cb0c0'], [0.18, -0.84, 0.05, 0.28, 0.12, 0.38, '#4cb0c0'], [0, -0.04, 0.25, 0.26, 0.2, 0.04, '#ffd75a']],
  // A truck
  [[-0.3, 0.12, 0, 1.1, 0.62, 0.66, '#f4f0e6'], [0.56, -0.02, 0, 0.46, 0.4, 0.62, '#3f8fd0'], [0.53, 0.3, 0, 0.4, 0.26, 0.6, '#5ab0e8', 0.72], [0, -0.28, 0, 1.6, 0.14, 0.56, '#4a5060'], [-0.55, -0.4, 0.3, 0.3, 0.3, 0.14, '#2a2e38'], [0.52, -0.4, 0.3, 0.3, 0.3, 0.14, '#2a2e38'], [-0.55, -0.4, -0.3, 0.3, 0.3, 0.14, '#2a2e38'], [0.52, -0.4, -0.3, 0.3, 0.3, 0.14, '#2a2e38'], [0.8, -0.1, 0.2, 0.05, 0.1, 0.12, '#ffe48a'], [0.8, -0.1, -0.2, 0.05, 0.1, 0.12, '#ffe48a'], [-0.3, 0.12, 0.34, 0.7, 0.16, 0.03, '#f0a03c'], [-0.3, 0.12, -0.34, 0.7, 0.16, 0.03, '#f0a03c']],
  // A lighthouse
  [[0, -0.1, 0, 0.56, 1.1, 0.56, '#f4f0e6', 0.7], [0, -0.78, 0, 1.2, 0.26, 1.1, '#7a8494', 0.75], [0, 0.48, 0, 0.56, 0.08, 0.56, '#4a5060'], [0, 0.62, 0, 0.32, 0.22, 0.32, '#ffe48a'], [0, 0.84, 0, 0.46, 0.24, 0.46, '#e5534b', 0.1], [0, -0.3, 0, 0.56, 0.18, 0.56, '#e5534b', 0.93], [0, 0.12, 0, 0.48, 0.18, 0.48, '#e5534b', 0.93], [0, -0.52, 0.28, 0.18, 0.28, 0.08, '#7a4a30'], [0.42, -0.55, 0.1, 0.3, 0.26, 0.34, '#f2e2c4'], [0.42, -0.36, 0.1, 0.36, 0.14, 0.4, '#c8553d', 0.3]]
]
export const MODEL_COUNT = MODELS.length
export const partsOf = (n: number): number => MODELS[n % MODELS.length].length

type V = [number, number, number]
const mix = (a: number, b: number, k: number): number => a + (b - a) * k
const shades = new Map<string, string[]>()
/** Five tones of a colour, dark to light. */
function tones(c: string): string[] {
  let s = shades.get(c)
  if (!s) shades.set(c, (s = [0.45, 0.72, 0.87, 1, 1.1].map((k) => '#' + [1, 3, 5].map((i) => Math.min(255, Math.round(parseInt(c.slice(i, i + 2), 16) * k)).toString(16).padStart(2, '0')).join(''))))
  return s
}
/** A line without soft edges. */
export function line(px: Px, x0: number, y0: number, x1: number, y1: number, c: string): void {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1)
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)
  for (let i = 0; i <= n; i++) px(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, 1, 1, c)
}
function quad(px: Px, p: P[], c: string): void {
  const ys = p.map((q) => q[1])
  for (let y = Math.ceil(Math.min(...ys) - 0.5); y + 0.5 <= Math.max(...ys); y++) {
    let [a, b] = [Infinity, -Infinity]
    for (let i = 0; i < p.length; i++) {
      const [u, v] = [p[i], p[(i + 1) % p.length]]
      if (u[1] > y + 0.5 === v[1] > y + 0.5) continue
      const x = u[0] + ((y + 0.5 - u[1]) / (v[1] - u[1])) * (v[0] - u[0])
      a = Math.min(a, x); b = Math.max(b, x)
    }
    if (b > a) { const s = Math.round(a); px(s, y, Math.max(1, Math.round(b) - s), 1, c) }
  }
}
const SIDES = [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 6, 7], [3, 2, 1, 0]]

export interface Show { yaw: number; pitch: number; /** Lines only, colours, or colours with lines. */ mode: 'wire' | 'solid' | 'both'; /** Of its lines; '' for a dark tone of each part's own colour. */ line: string; /** The one being worked on. */ hot?: string }
/** A model that's `k` done: a block, then part after part in grey, then its colours. `size` pixels are 1. Returns the part they're at. */
export function modelling(px: Px, cx: number, cy: number, size: number, n: number, k: number, o: Show): number {
  const all = MODELS[n % MODELS.length]
  const m = all.length
  // 0 to .15 the block, to .7 the parts, to .9 the colours
  const parts = 1 + clamp((k - 0.15) / 0.55) * (m - 1)
  const color = clamp((k - 0.7) / 0.2) * m
  const [sy, cyw, sp, cp] = [Math.sin(o.yaw), Math.cos(o.yaw), Math.sin(o.pitch), Math.cos(o.pitch)]
  const faces: { p: P[]; z: number; c: string; dark: string; i: number }[] = []
  const now = k >= 0.9 ? -1 : k > 0.7 ? Math.min(m - 1, F(color)) : Math.min(m - 1, Math.ceil(parts) - 1)
  for (let i = 0; i < Math.min(m, Math.ceil(parts)); i++) {
    const [x, y, z, w, h, d, c, top = 1] = all[i]
    const grow = i ? clamp(parts - i) : 1
    const block = i ? 1 : clamp((k - 0.04) / 0.11)
    const [W, H, D, T] = [mix(1, w, block) * grow, mix(1, h, block) * grow, mix(1, d, block) * grow, mix(1, top, block)]
    const [X, Y, Z] = [mix(0, x, block), mix(0, y, block), mix(0, z, block)]
    const at = ([[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1], [-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]] as V[]).map(([a, b, e]): V => {
      const q = b > 0 ? T : 1
      const [vx, vy, vz] = [X + (a * W * q) / 2, Y + (b * H) / 2, Z + (e * D * q) / 2]
      const [rx, rz] = [vx * cyw + vz * sy, vz * cyw - vx * sy]
      return [cx + rx * size, cy - (vy * cp - rz * sp) * size, rz * cp + vy * sp]
    })
    const shade = tones(color > i ? c : o.mode === 'solid' ? '#a2aabc' : '#7e8698')
    SIDES.forEach((s, side) => {
      const p = s.map((v): P => [at[v][0], at[v][1]])
      const area = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * (p[1][1] - p[0][1]) + ((p[2][0] - p[0][0]) * (p[3][1] - p[0][1]) - (p[3][0] - p[0][0]) * (p[2][1] - p[0][1]))
      if (o.mode !== 'wire' && area >= 0) return
      // Light from the top left
      const turn = side < 4 ? Math.cos([Math.PI, Math.PI / 2, 0, -Math.PI / 2][side] + o.yaw + 0.7) : 0
      faces.push({ p, z: s.reduce((sum, v) => sum + at[v][2], 0) / 4, c: shade[side === 4 ? 4 : side === 5 ? 0 : 1 + Math.round(1 + turn)], dark: shade[0], i })
    })
  }
  faces.sort((a, b) => a.z - b.z)
  for (const f of faces) {
    if (o.mode !== 'wire') quad(px, f.p, f.c)
    if (o.mode !== 'solid') f.p.forEach((q, i) => { const v = f.p[(i + 1) % 4]; line(px, q[0], q[1], v[0], v[1], f.i === now && o.hot ? o.hot : o.line || (color > f.i ? f.dark : '#c4cee4')) })
  }
  return now
}

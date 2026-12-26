/**
 * What makes one style of video different from another: colours, backgrounds, the frames around pictures,
 * how things come in and how one scene turns into the next. The scenes themselves are in draw.ts, the type in text.ts.
 * Within a style, a video's title decides small things (patterns, directions, the order of colours), so that no two are alike.
 */
import { SIZE, type Storyboard, type Style } from '../../../shared/storyboard'
import { alpha, clear, hsl, inkOn, mix, type Glance, type Palette } from './colours'
import { FACES, type Faces, type G, type Shade } from './text'

export interface Box { x: number; y: number; w: number; h: number }
/** Draws a scene: `t` is seconds from its start, `u` the same from when its parts come in. */
export type Painter = (g: G, t: number, u: number) => void
export interface Ink {
  /** What text without a card stands on, for contrast. */
  back: string
  text: string; soft: string
  /** Lines and marks, and what's written on them. */
  mark: string; onMark: string
  card: string; onCard: string; line: string
  code: Record<Shade, string>
}
export interface Look {
  faces: Faces
  ink: (scene: number) => Ink
  /** Everything behind a scene. */
  backdrop: (scene: number) => Painter
  /** What a frame adds around a picture: top, sides, bottom. */
  edge: [number, number, number]
  radius: number
  /** Draws a frame and its shadow into a layer, once: shadows are slow. `card`: for text, without the parts only a picture has. */
  frame: (g: G, outer: Box, scene: number, card: boolean) => void
  /** How far frames lean, in radians. */
  lean: (scene: number) => number
  /** Something comes in, `after` seconds from the start. */
  enter: (g: G, u: number, after: number, b: Box, draw: () => void) => void
  /** How far a zoom has got, 0 to 1. */
  zoom: (t: number, seconds: number) => number
  /** How much closer it gets. */
  closer: number
  /** How long before the start (below zero) things came in in the first scene, so that its first frame isn't empty. */
  first: number
  /** Seconds from one scene to the next, and what it looks like in between. */
  turn: number
  between: (g: G, k: number, before: OffscreenCanvas, after: OffscreenCanvas, scene: number) => void
}

export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
export const ease = (k: number) => { const c = clamp(k); return c * c * (3 - 2 * c) }
/** Fast at first, then slower and slower. */
export const out = (k: number, power = 3) => 1 - (1 - clamp(k)) ** power
/** A little too far, then back. */
const spring = (k: number) => { const c = clamp(k) - 1; return 1 + 2.4 * c ** 3 + 1.4 * c ** 2 }
export const layer = (w: number, h: number): [OffscreenCanvas, OffscreenCanvasRenderingContext2D] => {
  const c = new OffscreenCanvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)))
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.imageSmoothingQuality = 'high'
  return [c, g]
}
export const round = (g: G, b: Box, r: number) => { g.beginPath(); g.roundRect(b.x, b.y, b.w, b.h, r) }
/** A corner that's cut in steps, as in old games. */
export const notched = (g: G, b: Box, n: number, color: string) => {
  g.fillStyle = color
  const [x, y, w, h] = [b.x, b.y, b.w, b.h].map(Math.round)
  g.fillRect(x + n, y, w - n * 2, h)
  g.fillRect(x, y + n, w, h - n * 2)
}
/** A number from 0 to 1 that's always the same for the same words. */
export function chance(...of: (string | number)[]): number {
  let n = 2166136261
  for (const c of of.join('|')) n = Math.imul(n ^ c.charCodeAt(0), 16777619)
  n = Math.imul(n ^ (n >>> 15), 2246822507)
  return ((n ^ (n >>> 13)) >>> 0) / 4294967296
}
/** A line as if by hand, up to `k` of its length. */
export function scribble(g: G, x: number, y: number, w: number, k: number, color: string, thick: number, seed: string | number): void {
  if (k <= 0) return
  const n = 24
  g.strokeStyle = color
  g.lineWidth = thick
  g.lineCap = 'round'
  g.lineJoin = 'round'
  g.beginPath()
  for (let i = 0; i <= n * k; i++) g.lineTo(x + (w * i) / n, y + Math.sin(i * 0.55 + chance(seed) * 6) * thick * 0.7 + Math.sin(i * 0.21 + chance(seed, 2) * 6) * thick)
  g.stroke()
}

const DARK_CODE: Record<Shade, string> = { plain: '#dcdde4', word: '#c79bff', text: '#a5d6a0', number: '#f3b87a', note: '#8b91a1', call: '#7fb8ff' }
const LIGHT_CODE: Record<Shade, string> = { plain: '#2b2b36', word: '#7a3fc0', text: '#2f7a3a', number: '#a85a10', note: '#77747f', call: '#1f62b8' }

function inkOf(back: string, text: string, card: string, accent: string, darkCard: boolean, o: Partial<Ink> = {}): Ink {
  const mark = clear(accent, back)
  return { back, text, soft: mix(text, back, 0.28), mark, onMark: inkOn(mark), card, onCard: darkCard ? '#f5f3ee' : '#23212a', line: darkCard ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.16)', code: darkCard ? DARK_CODE : LIGHT_CODE, ...o }
}

type Make = (s: Storyboard, p: Palette, glance: Glance) => Omit<Look, 'faces'>
/** How much larger than the frame a drifting background is. */
const SLACK = 96
/** Background that slides slowly, by whole pixels: that's as fast as standing still. */
const drifting = (c: OffscreenCanvas, dx: number, dy: number): Painter => (g, t) => {
  const k = Math.min(SLACK, t * 5)
  g.drawImage(c, -Math.round(dx > 0 ? SLACK - k : k), -Math.round(dy > 0 ? SLACK - k : k))
}

/* ---------- Clean: apps and tools ---------- */

const clean: Make = (s, p) => {
  const { w, h } = SIZE[s.shape]
  const dark = s.theme === 'dark'
  const back = dark ? hsl(p.mood, 0.28, 0.1) : hsl(p.mood, 0.35, 0.96)
  const ink = inkOf(back, dark ? '#f7f6fb' : '#1d1c26', dark ? hsl(p.mood, 0.22, 0.15) : '#ffffff', s.accent, dark)
  const pattern = Math.floor(chance(s.title, 'pattern') * 3)
  const make = (i: number) => {
    const [c, g] = layer(w + SLACK, h + SLACK)
    const lin = g.createLinearGradient(0, 0, c.width, c.height)
    lin.addColorStop(0, dark ? hsl(p.mood, 0.32, 0.19) : hsl(p.mood, 0.5, 0.92))
    lin.addColorStop(1, back)
    g.fillStyle = lin
    g.fillRect(0, 0, c.width, c.height)
    for (const [x, y, color, r] of [[i % 2 ? 0 : c.width, 0, s.accent, 0.7], [i % 2 ? c.width : 0, c.height, p.second, 0.55]] as const) {
      const rad = g.createRadialGradient(x, y, 0, x, y, Math.max(w, h) * r)
      rad.addColorStop(0, alpha(color, dark ? 0.34 : 0.3))
      rad.addColorStop(1, alpha(color, 0))
      g.fillStyle = rad
      g.fillRect(0, 0, c.width, c.height)
    }
    g.fillStyle = g.strokeStyle = alpha(ink.text, dark ? 0.08 : 0.09)
    g.lineWidth = 2
    if (pattern === 0) for (let y = 24; y < c.height; y += 48) for (let x = 24; x < c.width; x += 48) { g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill() }
    else if (pattern === 1) { for (let x = 0; x < c.width; x += 96) g.fillRect(x, 0, 2, c.height); for (let y = 0; y < c.height; y += 96) g.fillRect(0, y, c.width, 2) }
    else for (let r = 120; r < c.width * 1.3; r += 120) { g.beginPath(); g.arc(i % 2 ? 0 : c.width, c.height, r, 0, 7); g.stroke() }
    return c
  }
  const down = chance(s.title, 'push') > 0.5
  return {
    ink: () => ink, radius: 20, edge: [46, 0, 0], first: -0.7, turn: 0.55, closer: 0.28, lean: () => 0,
    backdrop: (i) => drifting(make(i), i % 2 ? 1 : -1, down ? 1 : -1),
    frame: (g, b, _i, card) => {
      g.save()
      g.shadowColor = dark ? 'rgba(0,0,0,0.55)' : 'rgba(40,36,70,0.28)'; g.shadowBlur = 60; g.shadowOffsetY = 22
      g.fillStyle = ink.card
      round(g, b, 20); g.fill()
      g.restore()
      if (card) return
      g.fillStyle = alpha(ink.onCard, 0.24)
      for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(b.x + 28 + i * 26, b.y + 23, 7, 0, 7); g.fill() }
    },
    enter: (g, u, after, _b, draw) => {
      const k = out((u - after) / 0.55, 4)
      if (k <= 0) return
      g.save(); g.globalAlpha *= clamp(k * 1.4); g.translate(0, (1 - k) * 44); draw(); g.restore()
    },
    // In quickly, as somebody who shows a detail would, and then only a little more
    zoom: (t, seconds) => ease((t - 0.9) / Math.min(1.5, seconds * 0.35)) * 0.86 + clamp(t / seconds) * 0.14,
    between: (g, k, a, b, i) => {
      const e = out(k, 4)
      if (down) { const y = Math.round(h * e); g.drawImage(a, 0, -y); g.drawImage(b, 0, h - y) }
      else { const x = Math.round(w * e), d = i % 3 ? 1 : -1; g.drawImage(a, -x * d, 0); g.drawImage(b, (w - x) * d, 0) }
    }
  }
}

/* ---------- Adventure: games ---------- */

const adventure: Make = (s, p, glance) => {
  const { w, h } = SIZE[s.shape]
  const dark = s.theme === 'dark'
  const back = dark ? hsl(p.mood, 0.4, 0.09) : hsl(p.mood, 0.45, 0.88)
  const ink = inkOf(back, dark ? '#fbf7ee' : '#1b1a22', dark ? hsl(p.mood, 0.35, 0.09) : '#fffdf8', s.accent, dark)
  const { views } = glance
  /** Hills from one side to the other. */
  const ridge = (g: G, width: number, y: number, high: number, seed: string, color: string) => {
    g.fillStyle = color
    g.beginPath()
    g.moveTo(0, h + SLACK)
    const [a, b, c] = [1, 2, 3].map((n) => chance(s.title, seed, n) * 7)
    for (let x = 0; x <= width; x += 12) g.lineTo(x, y - high * (0.5 * Math.sin(x / 310 + a) + 0.3 * Math.abs(Math.sin(x / 130 + b)) + 0.12 * Math.sin(x / 41 + c)))
    g.lineTo(width, h + SLACK)
    g.fill()
  }
  const make = (i: number) => {
    const [c, g] = layer(w + SLACK, h + SLACK)
    const lin = g.createLinearGradient(0, 0, 0, h)
    lin.addColorStop(0, dark ? hsl(p.mood, 0.5, 0.12) : hsl(p.mood, 0.5, 0.86))
    lin.addColorStop(1, dark ? mix(hsl(p.mood, 0.45, 0.2), s.accent, 0.35) : mix(hsl(p.mood, 0.6, 0.93), s.accent, 0.25))
    g.fillStyle = lin
    g.fillRect(0, 0, c.width, c.height)
    // The sky is one of the pictures, out of focus
    const view = views[i % Math.max(1, views.length)]
    if (view) {
      const [tiny, t] = layer(c.width / 64, c.height / 64)
      cover(t, view, { x: 0, y: 0, w: tiny.width, h: tiny.height }, [0.5, 0.5])
      g.globalAlpha = dark ? 0.3 : 0.26
      g.drawImage(tiny, 0, 0, c.width, c.height)
      g.globalAlpha = 1
    }
    const [x, y] = [c.width * (0.2 + 0.6 * chance(s.title, i, 'sun')), h * 0.62]
    const rad = g.createRadialGradient(x, y, 0, x, y, h * 0.6)
    rad.addColorStop(0, alpha(mix(s.accent, '#fff2cc', 0.4), dark ? 0.34 : 0.6)); rad.addColorStop(1, alpha(s.accent, 0))
    g.fillStyle = rad
    g.fillRect(0, 0, c.width, c.height)
    ridge(g, c.width, h * 0.8, 150, `far${i}`, mix(back, hsl(p.mood, 0.45, dark ? 0.24 : 0.72), 0.7))
    ridge(g, c.width, h * 0.92, 120, `mid${i}`, mix(back, hsl(p.mood, 0.4, dark ? 0.15 : 0.62), 0.7))
    return c
  }
  return {
    ink: () => ink, radius: 6, edge: [5, 5, 5], first: -0.7, turn: 0.65, closer: 0.2, lean: () => 0,
    backdrop: (i) => {
      const far = drifting(make(i), i % 2 ? 1 : -1, -1)
      const [near, n] = layer(w + SLACK * 2, 170)
      n.translate(0, 170 - h - SLACK)
      ridge(n, near.width, h + SLACK - 70, 90, `near${i}`, dark ? hsl(p.mood, 0.45, 0.05) : hsl(p.mood, 0.4, 0.5))
      return (g, t) => {
        far(g, t, t)
        g.drawImage(near, -Math.round(i % 2 ? SLACK * 2 - Math.min(SLACK * 2, t * 14) : Math.min(SLACK * 2, t * 14)), h - 120)
        sparks(g, w, h, t, i, alpha(mix(s.accent, '#ffffff', 0.45), 0.55))
      }
    },
    frame: (g, b, _i, card) => {
      g.save()
      g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 70; g.shadowOffsetY = 18
      g.fillStyle = card ? ink.card : dark ? '#f3ead6' : '#ffffff'
      round(g, b, 6); g.fill()
      g.restore()
      if (card) { g.fillStyle = ink.mark; g.fillRect(b.x, b.y, b.w, 7) }
    },
    enter: (g, u, after, b, draw) => {
      const k = out((u - after) / 0.6)
      if (k <= 0) return
      // Uncovered from the left while it still slides
      g.save(); g.beginPath(); g.rect(b.x - 80, b.y - 100, (b.w + 200) * k, b.h + 200); g.clip(); g.translate((1 - k) * -70, 0); draw(); g.restore()
    },
    zoom: (t, seconds) => clamp(t / seconds),
    between: (g, k, a, b, i) => {
      const e = ease(k)
      const slant = h * 0.28
      const thick = w * 0.06
      const right = (i + Math.floor(chance(s.title, 'wipe') * 2)) % 2 === 0
      const path = (from: number, to: number) => {
        const m = (x: number) => (right ? x : w - x)
        g.beginPath(); g.moveTo(m(from + slant), 0); g.lineTo(m(to + slant), 0); g.lineTo(m(to), h); g.lineTo(m(from), h); g.closePath()
      }
      const x = -slant - thick * 1.6 + (w + slant + thick * 1.6) * e
      g.drawImage(a, 0, 0)
      g.save(); path(-w * 2, x); g.clip(); g.drawImage(b, 0, 0); g.restore()
      g.fillStyle = s.accent; path(x - 1, x + thick); g.fill()
      g.fillStyle = p.second; path(x + thick * 1.2, x + thick * 1.6); g.fill()
    }
  }
}

/** Specks of light that rise. */
export function sparks(g: G, w: number, h: number, t: number, seed: number, color: string): void {
  g.fillStyle = color
  for (let n = 0; n < 22; n++) {
    const [a, b, c] = [chance(seed, n, 'a'), chance(seed, n, 'b'), chance(seed, n, 'c')]
    const y = (((b - t * (0.02 + c * 0.03)) % 1) + 1) % 1
    g.beginPath(); g.arc(a * w + Math.sin(t * (0.4 + c) + n) * 18, y * h, (2 + c * 4) * Math.sin(y * Math.PI), 0, 7); g.fill()
  }
}

/* ---------- Pixel: retro games ---------- */

/** One pixel of the scenery. */
export const DOT = 6
const pixel: Make = (s, p) => {
  const { w, h } = SIZE[s.shape]
  const dark = s.theme === 'dark'
  const [W, H] = [w / DOT, h / DOT]
  const back = dark ? hsl(p.mood, 0.4, 0.16) : hsl(p.mood, 0.5, 0.86)
  const box = dark ? hsl(p.mood, 0.42, 0.11) : '#fbf4de'
  const ink = inkOf(back, dark ? '#ffffff' : '#201c33', box, s.accent, dark, { line: dark ? '#f2ecd8' : '#2a2540', onCard: dark ? '#fdf8e8' : '#2a2540' })
  const place = Math.floor(chance(s.title, 'place') * 3)
  /** Ground made of steps, as wide as two screens so that it can go round. */
  const ground = (i: number, n: number, top: number, high: number, color: string, edge: string) => {
    const [c, g] = layer(W * 2, H)
    const step = place === 1 ? 14 - n * 2 : 4
    for (let x = 0; x < W * 2; x += step) {
      const a = (x / (W * 2)) * Math.PI * 2
      const wave = place === 1 ? chance(s.title, i, n, x) : 0.5 + 0.3 * Math.sin(a * (3 + n) + chance(s.title, i, n) * 7) + 0.2 * Math.sin(a * (7 + n * 2))
      const y = Math.round((top * H - high * wave) / 2) * 2
      g.fillStyle = color; g.fillRect(x, y, step, H)
      g.fillStyle = edge; g.fillRect(x, y, step, 2)
      if (place === 2 && n === 1 && chance(i, x) > 0.72) { g.fillStyle = color; for (let k = 0; k < 6; k++) g.fillRect(x + 2 - k, y - 14 + k * 3, k * 2 + 1, 3) }
      if (place === 1) { g.fillStyle = edge; for (let k = 0; k < 5; k++) if (chance(i, n, x, k) > 0.6) g.fillRect(x + 2 + (k % 2) * 4, y + 6 + k * 5, 2, 2) }
    }
    return c
  }
  return {
    ink: () => ink, radius: 0, edge: [12, 12, 12], first: -0.7, turn: 0.55, closer: 0.25, lean: () => 0,
    backdrop: (i) => {
      const [sky, k] = layer(W, H)
      const bands = 9
      for (let n = 0; n < bands; n++) {
        const f = n / (bands - 1)
        k.fillStyle = dark ? mix(hsl(p.mood, 0.5, 0.09), mix(hsl(p.mood, 0.45, 0.3), s.accent, 0.3), f) : mix(hsl(p.mood, 0.6, 0.72), hsl(p.mood + 20, 0.7, 0.93), f)
        const y = Math.round((n * H * 0.85) / bands)
        k.fillRect(0, y, W, H)
        // Where two bands meet, every second dot
        if (n) for (let x = 0; x < W; x += 2) k.fillRect(x, y - 1, 1, 1)
      }
      if (dark) { k.fillStyle = '#fff6d8'; for (let n = 0; n < 70; n++) { const b = chance(i, n, 's') > 0.85 ? 2 : 1; k.fillRect(Math.floor(chance(i, n, 'x') * W), Math.floor(chance(i, n, 'y') * H * 0.6), b, b) } }
      const [sx, sy] = [Math.round(W * (0.15 + 0.7 * chance(s.title, i, 'sun'))), Math.round(H * 0.2)]
      k.fillStyle = dark ? '#f4ecd0' : '#ffe48a'
      for (const [a, b] of [[7, 13], [9, 11], [11, 9], [13, 7]]) k.fillRect(sx - a, sy - b, a * 2, b * 2)
      const tone = (l: number) => mix(hsl(p.mood, 0.42, dark ? l : l + 0.34), s.accent, 0.16)
      const [far, near] = [ground(i, 0, 0.84, 34, tone(0.22), tone(0.28)), ground(i, 1, 0.97, 24, tone(0.12), tone(0.18))]
      const [small, g2] = layer(W, H)
      const slide = (c: OffscreenCanvas, x: number) => { const at = Math.round(x) % c.width; g2.drawImage(c, -at, 0); g2.drawImage(c, c.width - at, 0) }
      return (g, t) => {
        g2.drawImage(sky, 0, 0)
        g2.fillStyle = dark ? alpha('#ffffff', 0.16) : '#ffffff'
        for (let n = 0; n < 4; n++) {
          const x = Math.round((chance(i, n, 'cx') * (W + 80) + t * (2 + n)) % (W + 80)) - 60, y = Math.round(H * (0.1 + 0.11 * n))
          g2.fillRect(x, y, 44, 5); g2.fillRect(x + 8, y - 5, 24, 5); g2.fillRect(x + 6, y + 5, 30, 3)
        }
        slide(far, t * 5); slide(near, t * 14)
        g.imageSmoothingEnabled = false
        g.drawImage(small, 0, 0, w, h)
        g.imageSmoothingEnabled = true
      }
    },
    frame: (g, b) => {
      const e = DOT * 2
      notched(g, { x: b.x + e, y: b.y + e, w: b.w, h: b.h }, DOT, 'rgba(0,0,0,0.4)')
      notched(g, b, DOT, ink.line)
      notched(g, { x: b.x + DOT, y: b.y + DOT, w: b.w - e, h: b.h - e }, DOT, ink.card)
    },
    enter: (g, u, after, _b, draw) => {
      const k = Math.floor(((u - after) / 0.24) * 4)
      if (k < 0) return
      g.save(); g.translate(0, [18, 6, -6, 0][Math.min(3, k)]); draw(); g.restore()
    },
    zoom: (t, seconds) => Math.round(ease((t - 0.8) / Math.min(1.2, seconds * 0.3)) * 6) / 6,
    between: (g, k, a, b, i) => {
      const n = 120
      const [cols, rows] = [w / n, h / n]
      g.drawImage(a, 0, 0)
      const lead = 0.55
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const far = [x / cols, y / rows, (x / cols + y / rows) / 2, 1 - x / cols][(i + place) % 4]
        const at = far * lead + (BAYER[(y % 4) * 4 + (x % 4)] / 16) * (1 - lead)
        if (at < k) g.drawImage(b, x * n, y * n, n, n, x * n, y * n, n, n)
      }
    }
  }
}
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]

/* ---------- Paper: calm ones ---------- */

const paper: Make = (s, p) => {
  const { w, h } = SIZE[s.shape]
  const dark = s.theme === 'dark'
  const back = dark ? hsl(p.mood, 0.2, 0.15) : mix('#f8f2e4', hsl(p.mood, 0.4, 0.9), 0.18)
  const ink = inkOf(back, dark ? '#f4ecdc' : '#332d28', dark ? '#f7f0e1' : '#fffdf6', s.accent, false, { soft: dark ? '#cfc5b4' : '#665c52' })
  const sort = Math.floor(chance(s.title, 'paper') * 3)
  const make = () => {
    const [c, g] = layer(w, h)
    g.fillStyle = back
    g.fillRect(0, 0, w, h)
    // Washes of water colour
    for (let n = 0; n < 5; n++) {
      const [x, y, r] = [chance(s.title, n, 'x') * w, (chance(s.title, n, 'y') > 0.5 ? 0.98 : 0.02) * h, (0.25 + chance(s.title, n, 'r') * 0.25) * Math.min(w, h)]
      const rad = g.createRadialGradient(x, y, 0, x, y, r)
      const color = [s.accent, p.second, p.third][n % 3]
      rad.addColorStop(0, alpha(color, dark ? 0.2 : 0.17)); rad.addColorStop(0.75, alpha(color, dark ? 0.13 : 0.12)); rad.addColorStop(1, alpha(color, 0))
      g.fillStyle = rad
      g.fillRect(0, 0, w, h)
    }
    // Fibres
    for (let n = 0; n < 900; n++) {
      g.fillStyle = alpha(n % 2 ? '#ffffff' : '#4a3f30', dark ? 0.045 : 0.06)
      g.fillRect(chance(n, 'fx') * w, chance(n, 'fy') * h, 4 + chance(n, 'fw') * 22, 2)
    }
    g.fillStyle = alpha(ink.text, 0.07)
    if (sort === 1) for (let y = 120; y < h; y += 72) g.fillRect(0, y, w, 2)
    if (sort === 2) for (let y = 36; y < h; y += 54) for (let x = 36; x < w; x += 54) g.fillRect(x, y, 4, 4)
    return c
  }
  let one: OffscreenCanvas | undefined
  return {
    ink: () => ink, radius: 3, edge: [24, 24, 24], first: -1.5, turn: 0.95, closer: 0.09,
    lean: (i) => (chance(s.title, i, 'lean') - 0.5) * 0.045,
    backdrop: () => { const c = (one ??= make()); return (g) => g.drawImage(c, 0, 0) },
    frame: (g, b, i, card) => {
      g.save()
      g.shadowColor = dark ? 'rgba(0,0,0,0.55)' : 'rgba(70,52,30,0.36)'; g.shadowBlur = 34; g.shadowOffsetY = 12
      g.fillStyle = ink.card
      round(g, b, 3); g.fill()
      g.restore()
      if (card) return
      const [x, tape] = [b.x + b.w * (0.3 + 0.4 * chance(s.title, i, 'tape')), 170]
      g.save(); g.translate(x, b.y); g.rotate((chance(i, 'tape') - 0.5) * 0.16)
      g.fillStyle = alpha(mix(s.accent, '#fff6dc', 0.45), 0.82)
      g.fillRect(-tape / 2, -25, tape, 46)
      g.restore()
    },
    enter: (g, u, after, _b, draw) => {
      const k = ease((u - after) / 1)
      if (k <= 0) return
      g.save(); g.globalAlpha *= k; draw(); g.restore()
    },
    zoom: (t, seconds) => clamp(t / seconds),
    between: (g, k, a, b) => { g.drawImage(a, 0, 0); g.globalAlpha = ease(k); g.drawImage(b, 0, 0); g.globalAlpha = 1 }
  }
}

/* ---------- Loud: big news ---------- */

const loud: Make = (s, p) => {
  const { w, h } = SIZE[s.shape]
  const dark = s.theme === 'dark'
  const start = Math.floor(chance(s.title, 'first') * 3)
  const colours = start % 2 ? [s.accent, p.third, p.second] : [s.accent, p.second, p.third]
  const black = '#141418'
  const inks = colours.map((back, i) => {
    const on = inkOn(back)
    const next = colours[(i + 1) % 3]
    return inkOf(back, on, dark ? black : '#ffffff', next, dark, { soft: on, mark: next, onMark: inkOn(next), line: black, onCard: dark ? '#ffffff' : black })
  })
  const ink = (i: number) => inks[i % 3]
  const make = (i: number) => {
    const back = colours[i % 3]
    const [c, g] = layer(w + SLACK, h + SLACK)
    g.fillStyle = back
    g.fillRect(0, 0, c.width, c.height)
    g.fillStyle = mix(back, ink(i).text === '#ffffff' ? '#000000' : '#ffffff', 0.2)
    const kind = (i + start) % 3
    if (kind === 0) {
      // Rays
      const [x, y, r] = [c.width * (i % 2 ? 0.25 : 0.75), c.height * 0.55, c.width + c.height]
      for (let n = 0; n < 14; n++) { const a = (n / 14) * Math.PI * 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.lineTo(x + Math.cos(a + 0.224) * r, y + Math.sin(a + 0.224) * r); g.fill() }
    } else if (kind === 1) {
      // Printed dots, larger towards one corner
      for (let y = 0, n = 0; y < c.height + 30; y += 32, n++) for (let x = n % 2 ? 0 : 32; x < c.width + 30; x += 64) {
        const r = 26 * clamp((x / c.width + y / c.height) / 1.5 - 0.22)
        if (r > 1) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill() }
      }
    } else for (let x = -c.height; x < c.width; x += 180) { g.beginPath(); g.moveTo(x, c.height); g.lineTo(x + c.height, 0); g.lineTo(x + c.height + 90, 0); g.lineTo(x + 90, c.height); g.fill() }
    return c
  }
  return {
    ink, radius: 14, edge: [12, 12, 12], first: -0.5, turn: 0.6, closer: 0.25,
    lean: (i) => (i % 2 ? -1 : 1) * (0.018 + 0.016 * chance(s.title, i, 'lean')),
    backdrop: (i) => drifting(make(i), i % 2 ? 1 : -1, -1),
    frame: (g, b, i) => {
      g.fillStyle = black
      round(g, { ...b, x: b.x + 18, y: b.y + 18 }, 14); g.fill()
      round(g, b, 14); g.fill()
      g.fillStyle = ink(i).card
      round(g, { x: b.x + 10, y: b.y + 10, w: b.w - 20, h: b.h - 20 }, 6); g.fill()
    },
    enter: (g, u, after, b, draw) => {
      const c = (u - after) / 0.38
      if (c <= 0) return
      const k = 0.5 + 0.5 * spring(c)
      const [x, y] = [b.x + b.w / 2, b.y + b.h / 2]
      g.save(); g.globalAlpha *= clamp(c * 4); g.translate(x, y); g.scale(k, k); g.translate(-x, -y); draw(); g.restore()
    },
    zoom: (t, seconds) => out((t - 0.9) / 0.5, 4) * 0.8 + clamp(t / seconds) * 0.2,
    between: (g, k, a, b, i) => {
      // A block of colour slams over the old scene and leaves the new one behind
      const side = i % 4
      const run = side % 2 ? h : w
      const over = k >= 0.45
      const e = run * (over ? ease((k - 0.45) / 0.5) : out(k / 0.45, 1.5))
      const bar = (from: number, to: number, color: string) => {
        g.fillStyle = color
        const x = Math.round(side < 2 ? from : run - to)
        if (side % 2) g.fillRect(0, x, w, Math.ceil(to - from))
        else g.fillRect(x, 0, Math.ceil(to - from), h)
      }
      g.drawImage(over ? b : a, 0, 0)
      if (over) { bar(e, run, ink(i).mark); bar(e - run * 0.05, e, black) }
      else { bar(0, e, ink(i).mark); bar(e, e + run * 0.05, black) }
    }
  }
}

/** Fills a box with part of a picture; `at` says which part when it doesn't have the box's shape. */
export function cover(g: G, p: ImageBitmap | OffscreenCanvas, b: Box, at: [number, number], zoom = 1): void {
  const k = Math.max(b.w / p.width, b.h / p.height) * zoom
  const [w, h] = [b.w / k, b.h / k]
  g.drawImage(p, (p.width - w) * at[0], (p.height - h) * at[1], w, h, b.x, b.y, b.w, b.h)
}

const MAKE: Record<Style, Make> = { clean, adventure, pixel, paper, loud }
export const lookOf = (s: Storyboard, glance: Glance): Look => ({ faces: FACES[s.style], ...MAKE[s.style](s, glance.palette(s.accent), glance) })

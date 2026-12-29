/**
 * What's on a phone or a computer while nobody works: short videos, a stream, a video page and a voice channel.
 * One function each, for a phone (upright) and a monitor (lying), from about 6 by 10 pixels. All of it is made up.
 *
 *   drawSpare(g, x, y, w, h, 'stream', { seed, age, still })
 *
 * `age` is for how long it has been open, in ms: everything follows from it. Pictures change every 9 seconds at most.
 */
import type { Px } from '../room/art'
import { cached, modelling, MODEL_COUNT, MOTIF_COUNT, painting } from './pictures'

type G = CanvasRenderingContext2D
const F = Math.floor
export type SpareApp = 'shorts' | 'stream' | 'video' | 'voice'
export const SPARE_APPS: SpareApp[] = ['shorts', 'stream', 'video', 'voice']
/** What they're called, their colour, and their sign: five rows of five. None of them exists. */
export const SPARE_LOOK: Record<SpareApp, { name: string; color: string; sign: string[] }> = {
  shorts: { name: 'Blip', color: '#f2c14e', sign: ['..#..', '.#.#.', '#...#', '.#.#.', '..#..'] },
  stream: { name: 'Lantern', color: '#e8833a', sign: ['.###.', '#...#', '#.#.#', '#...#', '.###.'] },
  video: { name: 'Longplay', color: '#4a9a6a', sign: ['#####', '.....', '####.', '.....', '##...'] },
  voice: { name: 'Cabin', color: '#c98a4a', sign: ['..#..', '.###.', '#####', '.#.#.', '.#.#.'] }
}

/** Such a screen in its frame: always in the app's colour with its sign, so it's never taken for work. */
export function drawFramed(g: G, x: number, y: number, w: number, h: number, app: SpareApp, v: SpareView): void {
  const { color, sign } = SPARE_LOOK[app]
  const px: Px = (a, b, c, d, e) => { g.fillStyle = e; g.fillRect(x + a, y + b, c, d) }
  // With room, a strip with the sign; on a small monitor the sign is in the corner.
  const top = h > 40 ? 9 : 1
  px(0, 0, w, h, color)
  drawSpare(g, x + 1, y + top, w - 2, h - top - 1, app, v)
  const [sx, sy] = top > 1 ? [3, 2] : [w - 7, h - 7]
  if (top === 1) px(sx - 1, sy - 1, 8, 8, color)
  sign.forEach((r, j) => [...r].forEach((c, i) => { if (c === '#') px(sx + i, sy + j, 1, 1, '#2b1a14') }))
}
export interface SpareView { seed: number; age: number; still: boolean; /** Colours of those in the voice channel: their hair or shirts. Made up without. */ people?: string[]; /** Which of them talks, or -1. Made up without. */ talks?: number }

const calm = window.matchMedia('(prefers-reduced-motion: reduce)')
const at = (seed: number, i: number): number => { let h = Math.imul(seed ^ (i * 374761393), 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0 }
const some = (seed: number, i: number, room: number, from = 0.4): number => Math.max(1, F(room * (from + (1 - from) * ((at(seed, i) % 100) / 100))))
const FACES = ['#e58a5a', '#7a6ad8', '#3f8fd0', '#d85a8a', '#5aa85a', '#e0b23c', '#4a9aa0']

interface Now { seed: number; t: number; people: string[]; talks?: number }
type Spare = (px: Px, g: G, w: number, h: number, o: Now) => void

export function drawSpare(g: G, x: number, y: number, w: number, h: number, app: SpareApp, v: SpareView): void {
  const still = v.still || calm.matches
  const t = still ? 4 : Math.max(0, v.age) / 1000
  const people = v.people?.length ? v.people : FACES.slice(v.seed % 3, (v.seed % 3) + 4)
  cached(g, x, y, w, h, `${app} ${v.seed} ${still} ${people.join()} ${v.talks ?? ''}`, still ? 0 : F(t * (w < 60 ? 5 : 10)), (px, q) => DRAW[app](px, q, w, h, { seed: v.seed, t, people, talks: v.talks }))
}

/** A clip: a picture that drifts, a model that turns, or somebody who dances. */
function clip(px: Px, g: G, x: number, y: number, w: number, h: number, n: number, t: number): void {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip()
  if (n % 3 === 0) {
    // Wider than its window, so it can move along
    const wide = Math.max(w, Math.round(h * 1.5)) + Math.max(2, F(w / 8))
    painting(g, x - Math.round((wide - w) * (0.5 + 0.5 * Math.sin(t * 0.4))), y, wide, h, at(n, 1) % MOTIF_COUNT, 1)
  } else if (n % 3 === 1) {
    const back = ['#f0b4a0', '#a8d8c8', '#b4b0e8'][at(n, 2) % 3]
    px(x, y, w, h, back); px(x, y + F(h * 0.72), w, h, '#00000022')
    modelling(px, x + w / 2, y + h * 0.5, Math.min(w * 0.6, h * 0.46), at(n, 3) % MODEL_COUNT, 1, { yaw: t * 0.8, pitch: 0.35, mode: 'solid', line: '' })
  } else {
    const c = FACES[at(n, 4) % 7]
    const u = Math.max(1, F(Math.min(w / 9, h / 12)))
    const [mx, base] = [x + F(w / 2) + Math.round(Math.sin(t * 2.6) * u), y + h - F(h * 0.14)]
    px(x, y, w, h, '#3a2f5c'); px(x, y + F(h * 0.3), w, F(h * 0.4), '#54407a'); px(x, base - u, w, h, '#241f3a')
    const arm = Math.sin(t * 2.6) > 0 ? 1 : -1
    px(mx - u, base - u * 3, u, u * 3, '#2a3a5c'); px(mx + (arm > 0 ? u : 0), base - u * 3, u, u * 3, '#2a3a5c')
    px(mx - u, base - u * 6, u * 3, u * 3, c); px(mx - u, base - u * 9, u * 3, u * 3, '#f0b98a'); px(mx - u, base - u * 9, u * 3, u, '#5a3422')
    px(mx - u * (arm > 0 ? 3 : 2), base - u * (arm > 0 ? 8 : 6), u, u * 3, c); px(mx + u * (arm > 0 ? 2 : 3), base - u * (arm > 0 ? 6 : 8), u, u * 3, c); px(mx + u * (arm > 0 ? -2 : 2), base - u * 6, u, u, c)
  }
  g.restore()
}

/** One clip after the other, pushed up from below. */
const shorts: Spare = (px, g, w, h, o) => {
  px(0, 0, w, h, '#101016')
  const vw = w > h ? Math.max(6, F(h * 0.6)) : w
  const x = F((w - vw) / 2)
  const LEN = 9
  const i = F(o.t / LEN)
  const go = Math.min(1, (o.t % LEN) / 0.45)
  const up = i ? Math.round(h * (1 - go) ** 3) : 0
  if (up) clip(px, g, x, up - h, vw, h, o.seed + i - 1, o.t)
  clip(px, g, x, up, vw, h, o.seed + i, o.t)
  // Two bars of film around it, and beads that fill up until the next one
  const hole = Math.max(2, F(h / 9))
  if (vw > 9) for (let y = 1; y < h; y += hole) { px(x, y, 1, Math.max(1, hole >> 1), '#fff2c0'); px(x + vw - 1, y, 1, Math.max(1, hole >> 1), '#fff2c0') }
  const u = Math.max(1, F(h / 40))
  const beads = vw > 11 ? 5 : 3
  const done = F(((o.t % LEN) / LEN) * (beads + 1))
  const step = F(vw / (beads + 1))
  px(x, h - u * 3, vw, u * 3, '#5a3d1c')
  for (let i = 0; i < beads; i++) px(x + step * (i + 1) - (u >> 1), h - u * 2, u, u, i < done ? '#ffe08a' : '#8f6a34')
  if (h > 40) { px(x + 2, 2, some(o.seed, i, vw - 6) + 2, 4, '#5a3d1c'); px(x + 3, 3, some(o.seed, i, vw - 6), 2, '#ffe08a') }
}

/** Somebody plays, and the chat goes by. */
const stream: Spare = (px, g, w, h, o) => {
  px(0, 0, w, h, '#2b1a10')
  const side = w > h
  const [vw, vh] = side ? [w - Math.max(5, F(w * 0.28)), h - (h > 40 ? 10 : 0)] : [w, Math.max(5, F(w * 0.7))]
  // Their game: hills go by, and a small hero jumps
  px(0, 0, vw, vh, '#7ac8f0')
  const run = o.t * vw * 0.12
  for (let i = 0; i < vw; i++) {
    const a = F(vh * (0.55 + 0.1 * Math.sin((i + run * 0.4) * (7 / vw)))); px(i, a, 1, vh - a, '#8fd08a')
    const b = F(vh * 0.8); px(i, b, 1, vh - b, F((i + run) / Math.max(2, vw / 14)) % 2 ? '#8a5a34' : '#9c6a40'); px(i, b, 1, Math.max(1, F(vh / 20)), '#4a9a4a')
  }
  const u = Math.max(1, F(vh / 14))
  const jump = Math.max(0, Math.sin(o.t * 1.7)) * vh * 0.22
  px(F(vw * 0.35), F(vh * 0.8) - u * 3 - jump, u * 2, u * 3, '#e5534b'); px(F(vw * 0.35), F(vh * 0.8) - u * 3 - jump, u * 2, u, '#f0b98a')
  if (vw > 11) { const cx = ((vw * 1.2 - ((run * 1) % (vw * 1.4)))); if (cx > 0 && cx < vw - u) px(cx, F(vh * 0.52), u, u, '#ffd24a') }
  // Their face in the corner
  const f = Math.max(3, F(vh * 0.3))
  px(vw - f - 1, vh - f - 1, f + 1, f + 1, '#2b1a10'); px(vw - f, vh - f, f, f, '#e8833a')
  const nod = Math.sin(o.t * 1.1) > 0.3 ? 1 : 0
  if (f > 5) { const s = F(f * 0.5); px(vw - f + F(f / 4), vh - s - F(f / 4) + nod, s, s, '#f0b98a'); px(vw - f + F(f / 4) - 1, vh - s - F(f / 4) + nod - 1, s + 2, Math.max(1, F(s / 3)), '#3a2430'); px(vw - f + 1, vh - F(f / 4), f - 2, F(f / 4), '#2fc4b8') } else px(vw - f + 1, vh - f + 1, f - 2, f - 1, '#f0b98a')
  // A little lamp is lit for as long as somebody plays
  const lit = Math.max(2, F(vh / 9))
  px(1, 1, lit, lit, '#2b1a10'); if (lit > 2) px(2, 2, lit - 2, lit - 2, '#ffd166')
  if (side && vh < h) { px(0, vh, vw, h - vh, '#3d2616'); px(3, vh + 2, 6, 6, '#e8833a'); px(12, vh + 3, F(vw * 0.4), 2, '#ffe6c4'); px(12, vh + 6, F(vw * 0.25), 1, '#b08a60'); px(vw - 20, vh + 2, 16, 6, '#e8833a') }
  // The chat: a line more every second and a half
  const [cx, cy, cw] = side ? [vw + 1, 0, w - vw - 1] : [0, vh + 1, w]
  px(cx, cy, cw, h - cy, '#3d2616')
  const row = cw > 16 ? 5 : 2
  const rows = F((h - cy - 1) / row)
  const n = F(o.t / 1.5) + rows
  for (let i = 0; i < rows; i++) { const m = n - rows + i; const y = cy + 1 + i * row; const p = cw > 16 ? 3 : 1; px(cx + 1, y, p, p, FACES[at(o.seed, m) % 7]); px(cx + p + 2, y + (p > 1 ? 1 : 0), some(o.seed, m + 99, cw - p - 4), 1, '#e0c49c') }
}

/** A long video over its film strip: the scenes so far and those to come. A snail crawls along, to where it is now. */
const video: Spare = (px, g, w, h, o) => {
  px(0, 0, w, h, '#dfe9d2')
  const big = h > 40
  const strip = big ? Math.max(12, F(h * 0.2)) : h > 14 ? 5 : 3
  const LEN = 60
  const n = F(o.t / LEN)
  const vh = w > h ? h - strip : Math.min(h - strip, F(w * 0.8))
  // A scene lasts a while, too
  clip(px, g, 0, 0, w, vh, o.seed + n * 7 + F((o.t % LEN) / 15), o.t)
  const at0 = (o.t % LEN) / LEN
  px(0, vh, w, strip, '#2f4a38')
  const cells = big ? 6 : 4
  const cw = F(w / cells)
  for (let i = 0; i < cells; i++) {
    const [cx, now] = [i * cw + 1, i === F(at0 * cells)]
    if (big) { clip(px, g, cx + 1, vh + 2, cw - 3, strip - 6, o.seed + n * 7 + i, 0); if (now) { px(cx, vh + 1, cw - 1, 1, '#ffe08a'); px(cx, vh + strip - 4, cw - 1, 1, '#ffe08a') } }
    else px(cx, vh + 1, cw - 1, strip - 2, now ? '#ffe08a' : '#6fae84')
  }
  if (big) { const x = 2 + F(at0 * (w - 9)); px(0, vh + strip - 2, w, 1, '#6fae84'); px(x, vh + strip - 4, 5, 2, '#f3b98a'); px(x + 1, vh + strip - 6, 3, 3, '#c96442'); px(x + 5, vh + strip - 5, 1, 2, '#f3b98a') }
  // Upright, there's room below for what it is about
  const y = vh + strip + 2
  if (h - y > 3) { px(1, y, some(o.seed, n, w - 3, 0.6), big ? 2 : 1, '#2f4a38'); for (let i = 1; y + i * 4 < h - 1; i++) px(1, y + i * 4, some(o.seed, n + i, w - 3), 1, '#8fae94') }
}

/** Friends in a call: faces at the round windows of a hut. The window of whoever talks is lit. */
const voice: Spare = (px, _g, w, h, o) => {
  px(0, 0, w, h, '#8a5a34')
  const board = Math.max(3, F(h / 9))
  for (let y = 0; y < h; y += board) px(0, y, w, 1, '#74482a')
  const n = Math.min(o.people.length, w * h < 160 ? 2 : 6)
  // As many beside each other as make the largest windows
  let [cols, best] = [1, 0]
  for (let c = 1; c <= n; c++) { const s = Math.min(w / c, h / Math.ceil(n / c)); if (s > best + 0.01) { best = s; cols = c } }
  const rows = Math.ceil(n / cols)
  const d = Math.max(3, Math.min(F(best) - 1, F((h - 1) / rows)))
  const turn = F(o.t / 3.4)
  const talks = o.talks ?? (at(o.seed, turn) % 4 === 0 ? -1 : at(o.seed, turn + 70) % n)
  const disc = (x: number, y: number, s: number, c: string) => { const cut = s > 9 ? F(s / 4) : s > 4 ? 1 : 0; for (let i = 0; i < s; i++) { const e = Math.min(i, s - 1 - i); const q = Math.max(0, cut - e); px(x + q, y + i, s - q * 2, 1, c) } }
  for (let i = 0; i < n; i++) {
    const row = F(i / cols)
    const inRow = Math.min(cols, n - row * cols)
    const [x, y] = [Math.round(((i % cols) + 0.5) * (w / inRow) - d / 2), Math.round((row + 0.5) * (h / rows) - d / 2)]
    const on = i === talks
    disc(x, y, d, on ? '#ffe08a' : '#4a2c18')
    const e = d > 12 ? 2 : 1
    if (d > 4) disc(x + e, y + e, d - e * 2, on ? '#f0b45c' : '#6a7f8a')
    const s = Math.max(2, F(d * 0.42))
    const bob = on && s > 5 && Math.sin(o.t * 3) > 0 ? 1 : 0
    const [hx, hy] = [x + F((d - s) / 2), y + F((d - s * 1.5) / 2) + (s > 3 ? 1 : 0) - bob]
    if (s < 4) { px(hx, hy, s, s, '#f0b98a'); px(hx, hy, s, 1, o.people[i]); continue }
    px(hx - F(s * 0.2), hy + s, F(s * 1.4), Math.max(1, F(s * 0.35)) + bob, o.people[i]); px(hx, hy, s, s, ['#f0b98a', '#c88a5c', '#8a5a3c'][at(o.seed, i + 20) % 3]); px(hx, hy, s, Math.max(1, F(s * 0.32)), ['#3a2430', '#6b3a22', '#d8a84a'][at(o.seed, i + 30) % 3])
    if (s > 6) { const q = Math.max(1, F(s / 8)); px(hx + F(s * 0.25), hy + F(s * 0.5), q, q, '#2a2430'); px(hx + F(s * 0.66), hy + F(s * 0.5), q, q, '#2a2430'); px(hx + F(s * 0.36), hy + F(s * 0.75), Math.max(2, F(s * 0.3)), bob ? q + 1 : q, '#a04a4a') }
  }
}

const DRAW: Record<SpareApp, Spare> = { shorts, stream, video, voice }

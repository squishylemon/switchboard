/**
 * The programs people make things with, one function each: a painting program and two for models, a level editor and a
 * balance table, screens for an interface, sound tracks, a tester's list, a security scan and a page of text.
 *
 * Real work (code, commands, web pages) has its own windows in screens.ts. These are open beside it, and in front while
 * somebody thinks. All are made up; of the real job they show no more than its title and a picture somebody made and looked at.
 * What's on them follows from how long they've been at the job, so the small monitor and the close-up agree. Nothing blinks more than once in two
 * seconds, and without motion everything is finished.
 */
import type { Live, RoleId } from '../../../shared/office'
import type { Px } from '../room/art'
import { drawText, fit, fontText, textWidth } from '../room/font'
import { cached, colorsOf, line, modelling, MODEL_COUNT, MOTIF_COUNT, painting, partsOf } from './pictures'

type G = CanvasRenderingContext2D
const F = Math.floor
export type WorkApp = 'paint' | 'model' | 'sculpt' | 'design' | 'level' | 'balance' | 'tracks' | 'checks' | 'guard' | 'page'

const PROGRAMS: Partial<Record<RoleId, WorkApp[]>> = {
  artist2d: ['paint'], artist3d: ['sculpt', 'model'], ui: ['design'], gamedesigner: ['level', 'balance'], sound: ['tracks'], tester: ['checks'], security: ['guard'], writer: ['page']
}
export const WORK_APP_NAME: Record<WorkApp, string> = { paint: 'Paint', model: 'Modeller', sculpt: 'Sculptor', design: 'Design', level: 'Level', balance: 'Balance', tracks: 'Tracks', checks: 'Checks', guard: 'Guard', page: 'Page' }
export const WORK_ICON: Record<WorkApp, [string[], Record<string, string>]> = {
  paint: [['.wwwww.', 'wrrwbbw', 'wrrwbbw', 'wwwwwww', 'wyywwkw', 'wyywkkw', '.wwwww.'], { w: '#f2e6d4', r: '#e5534b', b: '#3f8fe0', y: '#f0b23c', k: '#4a3a34' }],
  model: [['...l...', '.lllll.', 'aalllbb', 'aaalbbb', 'aaabbbb', '.aabbb.', '...b...'], { l: '#a8e0d8', a: '#4aa89c', b: '#2a7a72' }],
  sculpt: [['.ooooo.', 'ohhoooo', 'ohooood', 'ooooood', 'ooooodd', 'oooddd.', '.dddd..'], { o: '#f08a3c', h: '#ffd0a0', d: '#b85a1c' }],
  design: [['ppp.ccc', 'ppp.ccc', 'ppp.ccc', '.......', 'yyy.ggg', 'yyy.ggg', 'yyy.ggg'], { p: '#8f5ae0', c: '#f0705a', y: '#f0b23c', g: '#3fb8a0' }],
  level: [['sssssss', 'ssssyss', 'gggsyss', 'dddsyss', 'dddsggg', 'dddsddd', 'dddsddd'], { s: '#8fd0f0', y: '#ffd75a', g: '#5aa85a', d: '#8a5a34' }],
  balance: [['wwwwwww', 'wwwwwrw', 'wwwwrww', 'wrwrwww', 'wwrwwww', 'wwwwwww', 'kkkkkkk'], { w: '#eef4ea', r: '#3f9a5a', k: '#a8bca8' }],
  tracks: [['kkkkkkk', 'kkkgkkk', 'kgkgkgk', 'ggggggg', 'kgkgkgk', 'kkkgkkk', 'kkkkkkk'], { k: '#2a2440', g: '#f0a03c' }],
  checks: [['wwwwwww', 'wwwwwgw', 'wwwwggw', 'wgwggww', 'wgggwww', 'wwgwwww', 'wwwwwww'], { w: '#ffffff', g: '#2f9a58' }],
  guard: [['bbbbbbb', 'bcccccb', 'bccwccb', 'bcwwwcb', '.bcwcb.', '..bcb..', '...b...'], { b: '#1f4a80', c: '#4a9ae0', w: '#ffffff' }],
  page: [['wwwww..', 'wkkkww.', 'wwwwwww', 'wkkkkkw', 'wwwwwww', 'wkkkwww', 'wwwwwww'], { w: '#ffffff', k: '#5a7ab0' }]
}
export const isWork = (a: string | null | undefined): a is WorkApp => !!a && a in WORK_ICON

/** A number from a text, and one of many that belong to a number. */
function hash(s: string, h = 2166136261): number {
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  h = Math.imul(h ^ (h >>> 15), 2246822519)
  return (h ^ (h >>> 13)) >>> 0
}
const at = (seed: number, i: number): number => hash(String(i), seed)
const some = (seed: number, i: number, room: number, from = 0.4): number => Math.max(2, F(room * (from + (1 - from) * ((at(seed, i) % 100) / 100))))

/** The programs of a role, the one in front first. It's another one at the next job when there are two. */
export function programsOf(role: RoleId | undefined, live: Live): WorkApp[] {
  const all = (role && PROGRAMS[role]) || []
  return all.length > 1 && hash(live.jobId ?? '') % 2 ? [...all].reverse() : all
}

export interface WorkView { app: WorkApp; seed: number; /** At the job for this long, in ms. */ age: number; /** The job's title. */ title: string; /** One they made and looked at. */ image: string | null; still: boolean }
export const workView = (app: WorkApp, live: Live, now: number, still: boolean): WorkView => ({
  app, seed: hash(live.jobId ?? live.job), age: Math.max(0, now - live.since), title: live.job, image: (app === 'paint' && live.screens.find((s) => s.kind === 'look' && s.image)?.image) || null, still
})

/** They look at the last thing for this long before the program comes back to the front. */
const LINGER = 9000
/** What a small monitor in the office shows: a program, or a number for which of their real screens. Monitor 0 has the newest. */
export function onSmall(apps: WorkApp[], live: Live, n: number, now: number): WorkApp | number {
  if (!apps.length) return n
  const thinks = live.doing === 'think' && !live.waiting && live.label !== 'Reading the job' && now - (live.screens[0]?.at ?? 0) > LINGER
  if (n === 0) return thinks || !live.screens.length ? apps[0] : 0
  if (n === 1) return (thinks && apps[1]) || (thinks ? 0 : apps[0])
  return live.screens[n - 1] ? n - 1 : apps[apps.length - 1]
}

const calm = window.matchMedia('(prefers-reduced-motion: reduce)')
const images = new Map<string, HTMLImageElement | null>()
function imageOf(src: string): HTMLImageElement | null {
  const known = images.get(src)
  if (known !== undefined) return known
  if (images.size > 12) images.clear()
  images.set(src, null)
  const img = new Image()
  img.onload = () => images.set(src, img)
  img.src = src
  return null
}

/** What a program's function gets. `k` is how far the thing is (0 to 1), `n` which one it is, `t` seconds that don't jump. */
interface Now { seed: number; n: number; k: number; t: number; still: boolean; blink: boolean; title: string; img: HTMLImageElement | null }
type Program = (px: Px, g: G, w: number, h: number, o: Now) => void

/** Draw a program: small, about 12 by 11 pixels and up, or as a window from about 70 by 28. */
export function drawWork(g: G, x: number, y: number, w: number, h: number, v: WorkView): void {
  const still = v.still || calm.matches
  const tiny = w < 60
  const t = still ? 0 : v.age / 1000
  // Something new after two and a half minutes; the finished one stays for a while
  const round = 150
  const n = v.seed + F(t / round)
  const k = still ? 1 : Math.min(1, ((t % round) / round) * 1.2)
  const img = v.image ? imageOf(v.image) : null
  cached(g, x, y, w, h, `${v.app} ${v.seed} ${v.title} ${still} ${img ? v.image : ''}`, still ? 0 : F(t * (tiny ? 4 : 10)), (px, q) =>
    DRAW[v.app](px, q, w, h, { seed: v.seed, n, k, t, still, blink: still || F(t) % 2 === 0, title: v.title, img }))
}

/** A window's top: its name and what it has open. A low window goes without. Returns where the rest begins. */
function head(px: Px, g: G, w: number, h: number, bar: string, ink: string, name: string, title: string): number {
  if (h < 40) return 0
  px(0, 0, w, 11, bar); px(0, 10, w, 1, '#00000030')
  for (let i = 0; i < 3; i++) px(w - 14 + i * 4, 4, 3, 3, ink + (i < 2 ? '88' : ''))
  drawText(g, name, 4, 2, ink)
  const from = textWidth(name) + 10
  if (w - from > 46) drawText(g, fit(fontText(title), w - from - 18), from, 2, ink + '99')
  return 11
}
/** Bars like words. */
function text(px: Px, x: number, y: number, room: number, seed: number, c: string, k = 2, h = 2, end = 999): void {
  for (let i = 0, a = 0; a < Math.min(room, end); i++) { const len = Math.min(room - a, end - a, (2 + (at(seed, i) % 6)) * k); px(x + a, y, Math.max(1, len), h, c); a += len + k }
}

/* ---------- 2D artist ---------- */

const paint: Program = (px, g, w, h, o) => {
  const put = (x: number, y: number, pw: number, ph: number) => {
    if (!o.img) return painting(g, x, y, pw, ph, o.n % MOTIF_COUNT, o.k)
    // Their own picture, whole, on a chequered ground
    for (let j = 0; j < ph; j += 3) for (let i = 0; i < pw; i += 3) px(x + i, y + j, Math.min(3, pw - i), Math.min(3, ph - j), (i + j) % 2 ? '#d4d6dc' : '#f2f3f6')
    const s = Math.min(pw / o.img.width, ph / o.img.height)
    const [a, b] = [Math.max(1, Math.round(o.img.width * s)), Math.max(1, Math.round(o.img.height * s))]
    g.imageSmoothingEnabled = s < 1
    g.drawImage(o.img, x + F((pw - a) / 2), y + F((ph - b) / 2), a, b)
    g.imageSmoothingEnabled = false
    return { layer: 4, bx: x + pw * 0.7, by: y + ph * 0.6 }
  }
  const colors = colorsOf(o.n % MOTIF_COUNT)
  px(0, 0, w, h, '#3a3d48')
  if (w < 60) {
    px(0, 0, 2, h, '#565b6a'); for (let i = 1; i < h; i += 2) px(0, i, 1, 1, i === 3 ? '#ffb04a' : '#aab0c0')
    const side = w > 15 ? 3 : 0
    if (side) for (let i = 0; i * 2 + 1 < h; i++) px(w - 2, 1 + i * 2, 2, 1, colors[i % colors.length])
    const [rw, rh] = [w - 4 - side, h - 2]
    const ph = Math.min(rh, Math.max(6, Math.round(rw / (h > w ? 0.85 : 1.35))))
    put(3, 1 + F((rh - ph) / 2), rw, ph)
    return
  }
  const top = head(px, g, w, h, '#4c505e', '#ffffff', 'Paint', o.title)
  const H = h - top
  // Tools
  px(0, top, 11, H, '#4c505e')
  const tool = o.k < 0.16 ? 1 : o.k >= 1 ? 0 : 2 + (F(o.k * 12) % 2)
  for (let i = 0; i * 9 + 9 < H - (H > 60 ? 12 : 0); i++) {
    const [x, y] = [2, top + 2 + i * 9]
    px(x - 1, y - 1, 9, 9, i === tool ? '#ffb04a' : '#5e6374')
    const c = i === tool ? '#3a2a10' : '#dfe3ec'
    if (i === 0) { px(x + 1, y + 1, 5, 1, c); px(x + 1, y + 5, 5, 1, c); px(x + 1, y + 1, 1, 5, c); px(x + 5, y + 1, 1, 5, c) }
    else if (i === 1) for (let q = 0; q < 5; q++) px(x + 1 + q, y + 5 - q, 1, 1, c)
    else if (i === 2) { px(x + 3, y, 3, 3, c); px(x + 2, y + 3, 2, 2, c); px(x + 1, y + 5, 1, 1, c) }
    else if (i === 3) { px(x + 1, y + 2, 4, 4, c); px(x + 2, y + 1, 3, 1, c); px(x + 6, y + 4, 1, 2, c) }
    else if (i === 4) { px(x + 2, y + 1, 4, 3, c); px(x + 1, y + 4, 4, 2, c) }
    else { px(x + 2, y + 1, 3, 3, c); px(x + 3, y + 4, 1, 3, c) }
  }
  const wide = w > 104
  const side = wide ? 32 : 0
  const below = wide ? 0 : H > 60 ? 21 : 0
  const [rw, rh] = [w - 15 - side, H - 5 - below]
  const pw = Math.min(rw, F(rh * 1.5))
  const ph = Math.min(rh, F(pw / 1.3))
  const [x, y] = [13 + F((rw - pw) / 2), top + 2 + F((rh - ph) / 2)]
  px(x + 1, y + 1, pw + 1, ph + 1, '#1e2028'); px(x - 1, y - 1, pw + 2, ph + 2, '#20222a')
  const b = put(x, y, pw, ph)
  // The brush
  if (!o.still && o.k < 1 && !o.img) { px(b.bx - 2, b.by - 2, 5, 1, '#ffffff'); px(b.bx - 2, b.by + 2, 5, 1, '#ffffff'); px(b.bx - 2, b.by - 2, 1, 5, '#ffffff'); px(b.bx + 2, b.by - 2, 1, 5, '#ffffff'); px(b.bx, b.by, 1, 1, '#20222a') }
  const swatches = (sx: number, sy: number, per: number, rows: number) => { for (let i = 0; i < per * rows; i++) { const c = colors[i % colors.length]; px(sx + (i % per) * 7, sy + F(i / per) * 7, 6, 6, c); if (F(i / colors.length) % 2) px(sx + (i % per) * 7, sy + F(i / per) * 7, 6, 6, '#ffffff55') } }
  if (below) { swatches(13, h - 20, F((w - 15) / 7), 1); for (let i = 0; i < 5; i++) { const lw = F((w - 16) / 5); px(13 + i * lw, h - 11, lw - 1, 9, i === b.layer ? '#7a88b8' : '#4c505e'); px(15 + i * lw, h - 9, lw - 5, 5, i <= b.layer ? colors[i] : '#5e6374') } }
  if (!wide) return
  // Colours, and the layers they add one after the other
  const sx = w - side + 1
  px(sx - 1, top, side, H, '#4c505e')
  swatches(sx + 1, top + 2, 4, H > 50 ? 2 : 1)
  let ly = top + (H > 50 ? 19 : 11)
  if (H > 58) { drawText(g, 'Layers', sx + 1, ly - 1, '#c4c9d6'); ly += 9 }
  const rowsOf = Math.min(6, F((h - ly - 1) / 7))
  for (let i = 0; i < rowsOf; i++) {
    const l = rowsOf - 2 - i
    const has = l <= b.layer
    px(sx + 1, ly + i * 7, 28, 6, l === b.layer ? '#7a88b8' : has ? '#5e6374' : '#454956')
    if (has) { px(sx + 2, ly + 1 + i * 7, 5, 4, l < 0 ? '#f6f2ea' : colors[l]); px(sx + 9, ly + 2 + i * 7, some(o.n, l + 9, 13), 1, '#dfe3ec'); px(sx + 26, ly + 2 + i * 7, 2, 2, '#ffffff') }
  }
}

/* ---------- 3D artist ---------- */

const turning = (o: Now): number => 0.6 + (o.still ? 0 : o.t * 0.3)

/** Four views, light. */
const model: Program = (px, g, w, h, o) => {
  px(0, 0, w, h, '#8a929c')
  const top = w < 60 ? 0 : head(px, g, w, h, '#2a7a72', '#ffffff', 'Modeller', o.title)
  const tiny = w < 60
  const bar = tiny ? 0 : w > 110 ? 10 : 0
  if (bar) for (let i = 0; i * 8 + 9 < h - top; i++) { px(1, top + 1 + i * 8, 8, 7, i === 2 ? '#a8e0d8' : '#a4acb6'); const c = '#3a4650'; if (i % 3 === 0) { px(3, top + 3 + i * 8, 4, 3, c) } else if (i % 3 === 1) { px(4, top + 2 + i * 8, 1, 5, c); px(2, top + 4 + i * 8, 5, 1, c) } else { px(3, top + 5 + i * 8, 1, 1, c); px(4, top + 4 + i * 8, 1, 1, c); px(5, top + 3 + i * 8, 1, 1, c) } }
  const [vw, vh] = [F((w - bar - 1) / 2), F((h - top - 1) / 2)]
  const m = o.n % MODEL_COUNT
  for (let i = 0; i < 4; i++) {
    const [x, y] = [bar + (i % 2) * (vw + 1), top + F(i / 2) * (vh + 1)]
    const live = i === 1
    const [ww, hh] = [i % 2 ? w - x : vw, i > 1 ? h - y : vh]
    px(x, y, ww, hh, live ? '#5c6672' : '#c4cad0')
    if (!tiny && !live) for (let q = 6; q < Math.max(ww, hh); q += 8) { if (q < ww) px(x + q, y, 1, hh, '#b4bbc2'); if (q < hh) px(x, y + q, ww, 1, '#b4bbc2') }
    g.save(); g.beginPath(); g.rect(x, y, ww, hh); g.clip()
    // From above, turning, from the front, from the side
    const [yaw, pitch] = [[0, Math.PI / 2 - 0.001], [turning(o), 0.45], [0, 0], [Math.PI / 2, 0]][i]
    modelling(px, x + ww / 2, y + hh / 2 + (live ? 0 : 0.5), Math.min(ww, hh) * (tiny ? 0.52 : 0.44), m, o.k, { yaw, pitch, mode: live ? (tiny || o.k >= 0.9 ? 'solid' : 'both') : tiny ? 'solid' : 'wire', line: live ? '' : '#4a5a78', hot: '#e8702a' })
    g.restore()
    if (!tiny && hh > 24 && ww > 40) drawText(g, ['Top', 'Free', 'Front', 'Side'][i], x + 2, y + 1, live ? '#ffffff' : '#5a6672')
    if (live && !tiny) { px(x, y, ww, 1, '#a8e0d8'); px(x, y, 1, hh, '#a8e0d8'); px(x + ww - 1, y, 1, hh, '#a8e0d8'); px(x, y + hh - 1, ww, 1, '#a8e0d8') }
  }
}

/** One large view, dark. */
const sculpt: Program = (px, g, w, h, o) => {
  px(0, 0, w, h, '#26282e')
  const m = o.n % MODEL_COUNT
  const tiny = w < 60
  const top = tiny ? 0 : head(px, g, w, h, '#17181c', '#ffb070', 'Sculptor', o.title)
  const list = w > 104 ? 34 : 0
  const strip = tiny ? 1 : h - top > 40 ? 8 : 0
  const [vw, vh] = [w - list, h - top - strip]
  const [cx, cy] = [F(vw / 2), top + F(vh / 2)]
  // The floor
  px(0, top, vw, vh, '#33363e')
  const yaw = turning(o)
  if (!tiny) {
    g.save(); g.beginPath(); g.rect(0, top, vw, vh); g.clip()
    const s = vh * 0.46
    const to = (a: number, b: number): [number, number] => { const [rx, rz] = [a * Math.cos(yaw) + b * Math.sin(yaw), b * Math.cos(yaw) - a * Math.sin(yaw)]; return [cx + rx * s, cy + 0.88 * s * Math.cos(0.4) + rz * Math.sin(0.4) * s] }
    for (let i = -4; i <= 4; i++) { const q = i * 0.4; line(px, ...to(q, -1.6), ...to(q, 1.6), i ? '#444852' : '#4c8a58'); line(px, ...to(-1.6, q), ...to(1.6, q), i ? '#444852' : '#a04a4c') }
    g.restore()
  }
  const now = modelling(px, cx, cy + (tiny ? 0.5 : 0), Math.min(vw * 0.6, vh * (tiny ? 0.56 : 0.5)), m, o.k, { yaw, pitch: 0.4, mode: tiny || o.k >= 0.9 ? 'solid' : 'both', line: '', hot: '#ff9a3c' })
  if (tiny) { px(0, h - 1, w, 1, '#17181c'); px(0, h - 1, Math.max(1, Math.round(w * o.k)), 1, '#f08a3c'); return }
  if (vh > 34) {
    // Which way is up
    const [ax, ay] = [vw - 9, top + 9]
    line(px, ax, ay, ax + Math.cos(yaw) * 6, ay - Math.sin(yaw) * 2, '#e5534b'); line(px, ax, ay, ax + Math.sin(yaw) * 6, ay + Math.cos(yaw) * 2, '#4a8ae0'); line(px, ax, ay, ax, ay - 6, '#6ac06a')
    for (let i = 0; i < 4; i++) { px(2, top + 3 + i * 8, 7, 7, i === (o.k < 0.7 ? 1 : 2) ? '#f08a3c' : '#4a4e5a'); px(4, top + 5 + i * 8, 3, 3, '#e4e7ee') }
  }
  if (strip) { px(0, h - strip, w, strip, '#1e2026'); for (let i = 4; i < w; i += 6) px(i, h - strip + 2, 1, i % 4 ? 2 : 3, '#5a5f6c'); px(3 + (w - 7) * o.k, h - strip + 1, 2, strip - 2, '#f08a3c') }
  if (!list) return
  // Its parts, and the colour of the one they're at
  px(vw, top, list, h - top - strip, '#1e2026')
  const n = partsOf(m)
  const parts = 1 + Math.max(0, Math.min(1, (o.k - 0.15) / 0.55)) * (n - 1)
  for (let i = 0; i < n && top + 7 + i * 5 < h - strip - 1; i++) {
    const has = i < Math.ceil(parts)
    if (i === now) px(vw + 1, top + 2 + i * 5, list - 2, 5, '#5a3c22')
    px(vw + 3, top + 3 + i * 5, 3, 3, has ? '#f08a3c' : '#3a3e48'); px(vw + 9, top + 4 + i * 5, some(o.n, i, list - 14), 1, has ? '#c8cdd8' : '#3a3e48')
  }
}

/* ---------- UI designer ---------- */

const UI = [['#6a5ae0', '#efeefe'], ['#e0604a', '#fdeeea'], ['#1f9a80', '#e6f7f2']]
/** Screens side by side, joined by lines, with a component moving into its place. */
const design: Program = (px, g, w, h, o) => {
  px(0, 0, w, h, '#e4e6ec')
  const [main, soft] = UI[o.n % 3]
  const tiny = w < 60
  /** A screen with `n` of its 6 parts there. */
  const phone = (x: number, y: number, pw: number, ph: number, kind: number, n: number) => {
    px(x, y, pw, ph, '#ffffff')
    const u = Math.max(1, F(ph / 14))
    const [ix, iw] = [x + u, pw - u * 2]
    if (n > 0) px(x, y, pw, u * 2, kind === 1 ? '#ffffff' : main)
    if (n > 0 && u > 1) px(ix, y + F(u * 0.6), F(iw * 0.4), Math.max(1, F(u * 0.7)), kind === 1 ? main : '#ffffff')
    if (n > 1) { if (kind === 0) px(ix, y + u * 3, iw, u * 4, soft); else if (kind === 1) { const r = u * 2; px(x + F(pw / 2) - r, y + u * 3, r * 2, r * 2, soft); px(x + F(pw / 2) - r + u, y + u * 3 + F(u / 2), r, r, main) } else for (let i = 0; i < 4; i++) { const bh = u * (1 + (at(o.n, i) % 4)); px(ix + F((i * iw) / 4), y + u * 7 - bh, Math.max(1, F(iw / 4) - 1), bh, i === 2 ? main : '#c8c4f0') } }
    if (n > 2) px(ix, y + u * 8, F(iw * 0.8), Math.max(1, F(u * 0.7)), '#4a4e60')
    if (n > 3) px(ix, y + u * 9 + F(u / 2), F(iw * 0.6), Math.max(1, F(u / 2)), '#b4b8c6')
    if (n > 4 && ph > 11) { px(ix, y + ph - u * 3, iw, Math.max(1, F(u * 1.8)), main); if (u > 2) px(ix + F(iw * 0.3), y + ph - u * 3 + F(u * 0.7), F(iw * 0.4), 1, '#ffffff') }
  }
  const step = 2 + o.k * 14
  if (tiny) {
    const n = Math.max(1, Math.min(3, F((w - 1) / 8)))
    const pw = Math.min(8, F((w - 1) / n) - 1)
    const x0 = F((w - n * (pw + 1) + 1) / 2)
    for (let i = 0; i < n; i++) phone(x0 + i * (pw + 1), 1, pw, h - 2, i, Math.ceil(step * (n / 3) - i * 5))
    return
  }
  const top = head(px, g, w, h, '#ffffff', '#3a3e50', 'Design', o.title)
  const H = h - top
  const list = w > 104 ? 22 : 0
  if (list) { px(0, top, list, H, '#ffffff'); for (let i = 0; i * 7 + 6 < H; i++) { const y = top + 3 + i * 7; px(3 + (i % 3 ? 3 : 0), y, 3, 3, i % 3 ? '#b4b8c6' : main); px(8 + (i % 3 ? 3 : 0), y + 1, some(o.seed, i, 9), 1, '#7a7f92') } }
  const n = Math.max(2, Math.min(4, F((w - list) / 34)))
  const ph = H - (H > 40 ? 14 : 5)
  const pw = Math.min(F(ph * 0.62), F((w - list - 6) / n) - 7)
  const gap = F((w - list - n * pw) / (n + 1))
  const y = top + (H > 40 ? 9 : 2)
  for (let i = 0; i < n; i++) {
    const x = list + gap + i * (pw + gap)
    const is = step * (n / 3) - i * 5
    if (H > 40) px(x, y - 4, some(o.seed, i + 40, pw - 4), 2, '#8a8fa4')
    px(x + 1, y + 1, pw, ph, '#c8ccd6')
    phone(x, y, pw, ph, i % 3, Math.ceil(is))
    if (i < n - 1 && is > 5) { px(x + pw, y + F(ph / 2), gap, 1, '#4a9af0'); px(x + pw + gap - 2, y + F(ph / 2) - 1, 1, 3, '#4a9af0') }
    // The one being worked on, with corners to pull at
    if (o.k < 1 && is > 0 && is <= 5) { for (const [a, b, c, d] of [[-1, -1, pw + 2, 1], [-1, ph, pw + 2, 1], [-1, -1, 1, ph + 2], [pw, -1, 1, ph + 2]]) px(x + a, y + b, c, d, '#4a9af0'); for (const [a, b] of [[-2, -2], [pw - 1, -2], [-2, ph - 1], [pw - 1, ph - 1]]) { px(x + a, y + b, 3, 3, '#4a9af0'); px(x + a + 1, y + b + 1, 1, 1, '#ffffff') } }
  }
}

/* ---------- Game designer ---------- */

/** What a level is made of, by letter: ground, bricks, water, coins, spikes, the way in and the way out. */
const LEVELS = [
  ['......................', '..............ccc.....', '.............bbbbb....', '......cc..........c..o', '.....bbbb........bbb.o', '..c.........b........o', '.i......s..bb......ggg', 'gggggwwggggggggwwggggg', 'dddddwwddddddddwwddddd'],
  ['bbbbbbbbbbbbbbbbbbbbbb', 'b....b.......b......ob', 'b.cc.b.bbbbb.b.bbbb.ob', 'b....b.b...b...b..b..b', 'bb.bbb.b.c.bbbbb..bb.b', 'b......b.........s...b', 'b.bbbbbbbbbbb.bbbbbb.b', 'bi........c........c.b', 'bbbbbbbbbbbbbbbbbbbbbb']
]
const TILE: Record<string, [string, string]> = { g: ['#8a5a34', '#5fbf5a'], d: ['#8a5a34', '#7a4e2c'], b: ['#a86a58', '#c88a74'], w: ['#3f8fe0', '#8fc8ff'], c: ['', '#ffd24a'], s: ['', '#d8dce6'], i: ['', '#4cc26a'], o: ['', '#e5534b'] }
/** A map that's laid tile by tile, and somebody who tries it. */
const level: Program = (px, g, w, h, o) => {
  const map = LEVELS[o.n % 2]
  const [cols, rows] = [map[0].length, map.length]
  const tiny = w < 60
  const top = tiny ? 0 : head(px, g, w, h, '#3a4a6a', '#ffffff', 'Level', o.title)
  const H = h - top
  const side = w > 104 ? 20 : 0
  px(0, top, w, H, o.n % 2 ? '#2c2a40' : '#a8dcf4')
  const u = tiny ? 2 : Math.max(3, Math.min(8, F(H / rows)))
  // When it's wider than the monitor, that goes along with the tiles, and then with who's trying it
  const seen = F((w - side) / u)
  const built = o.k < 0.8 && !o.still
  const run = o.still ? 0.4 : (o.t * 0.04) % 1
  const from = Math.max(0, Math.min(cols - seen, Math.round((built ? (o.k / 0.8) * cols - seen * 0.7 : run * cols - seen / 2))))
  const x0 = seen >= cols ? F((w - side - cols * u) / 2) : 0
  const y0 = Math.max(top, top + F((H - rows * u) / (o.n % 2 ? 2 : 1)))
  const skip = Math.max(0, rows - F(H / u))
  const all = map.join('').replace(/\./g, '').length
  const have = Math.min(1, 0.15 + (o.k * 0.85) / 0.8) * all
  let n = 0
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
    const q = map[r][c]
    if (q === '.') continue
    n++
    const [x, y] = [x0 + (c - from) * u, y0 + (r - skip) * u]
    if (n > have || c < from || c > from + seen || r < skip) continue
    const [a, b] = TILE[q]
    if (a) { px(x, y, u, u, a); px(x, y, u, Math.max(1, F(u / 3)), b); if (q === 'b' && u > 3) px(x + F(u / 2), y + F(u / 3), 1, u - F(u / 3), '#8a5244') }
    else if (q === 's') { px(x + F(u / 2), y, 1, u, b); px(x, y + F(u / 2), u, u - F(u / 2), b) }
    else if (q === 'c') px(x + (u > 3 ? 1 : 0), y + (u > 3 ? 1 : 0), Math.max(1, u - (u > 3 ? 2 : 1)), Math.max(1, u - (u > 3 ? 2 : 1)), b)
    else px(x + F(u / 4), y, Math.max(1, F(u / 2)), u, b)
  }
  if (!tiny) for (let c = 0; c <= Math.min(cols, seen); c++) px(x0 + c * u, y0, 1, Math.min(rows * u, h - y0), '#00000014')
  // The way through, once the map is there
  if (o.k > 0.8 || o.still) {
    const c = run * (cols - 2) + 1
    const r = o.n % 2 ? 7 : 5.6 - Math.abs(Math.sin(c * 1.2)) * 1.6
    if (c >= from && c < from + seen) { const s = Math.max(2, u - 1); const [x, y] = [x0 + (c - from) * u, y0 + (r - skip) * u]; px(x, y, s, s, '#ff8a3c'); if (s > 2) px(x + s - 2, y + 1, 1, 1, '#ffffff') }
  }
  if (!side) return
  px(w - side, top, side, H, '#56688c')
  Object.values(TILE).forEach(([a, b], i) => { const [x, y] = [w - side + 2 + (i % 2) * 9, top + 3 + F(i / 2) * 9]; if (y + 8 > h) return; px(x - 1, y - 1, 9, 9, i === F(o.t / 6) % 8 ? '#ffe48a' : '#3a4a6a'); px(x, y, 7, 7, a || '#a8dcf4'); px(x + (a ? 0 : 2), y + (a ? 0 : 1), a ? 7 : 3, a ? 2 : 5, b) })
}

/** Numbers in a table, and the curve they make. */
const balance: Program = (px, g, w, h, o) => {
  px(0, 0, w, h, '#fbfdf9')
  const tiny = w < 60
  const top = tiny ? 2 : head(px, g, w, h, '#3f8a56', '#ffffff', 'Balance', o.title)
  if (tiny) px(0, 0, w, 2, '#3f8a56')
  const H = h - top
  /** Costs rise, and get corrected until the curve is smooth. */
  const value = (i: number) => { const good = 0.12 + 0.85 * (i / 11) ** 1.6; return Math.max(0.05, Math.min(1, good + ((at(o.n, i) % 100) / 100 - 0.5) * 0.5 * (o.k * 12 > i + 1 ? 0 : 1))) }
  const at12 = Math.min(11, F(o.k * 12))
  const chart = (x: number, y: number, cw: number, ch: number) => { for (let i = 0; i < 12; i++) { const a = F((i * cw) / 12); const bw = Math.max(1, F(((i + 1) * cw) / 12) - a - (cw > 20 ? 1 : 0)); const bh = Math.max(1, Math.round(value(i) * ch)); px(x + a, y + ch - bh, bw, bh, i === at12 && o.k < 1 ? '#f0a03c' : '#5ab87a') } }
  if (tiny) {
    if (w < 16) { for (let i = 0; top + 1 + i * 2 < h - 8; i++) { px(1, top + 1 + i * 2, 4, 1, '#8a96a0'); px(7, top + 1 + i * 2, 3, 1, i === at12 % 4 ? '#f0a03c' : '#b8c4bc') } chart(0, h - 7, w, 7); return }
    const half = F(w * 0.45)
    for (let i = 0; top + 1 + i * 2 < h; i++) { px(1, top + 1 + i * 2, half - 4, 1, '#8a96a0'); px(half - 2, top + 1 + i * 2, 2, 1, i === at12 % 5 ? '#f0a03c' : '#5ab87a') }
    chart(half + 1, top + 1, w - half - 2, H - 1)
    return
  }
  const side = w > 104
  const [tw, ch] = [side ? F(w * 0.55) : w, side ? H - 8 : F(H * 0.36)]
  const th = side ? H : H - ch - 4
  const cols = tw > 100 ? 4 : 3
  const cw = F(tw / cols)
  px(0, top, tw, 8, '#dcecd8')
  if (h > 40) ['Item', 'Cost', 'Gain', 'Wait'].slice(0, cols).forEach((s, i) => drawText(g, s, 3 + i * cw, top, '#3a5a44'))
  const rows = F((th - 8) / 8)
  const first = Math.max(0, Math.min(12 - rows, at12 - rows + 2))
  for (let r = 0; r < rows; r++) {
    const i = first + r
    const y = top + 9 + r * 8
    px(0, y + 7, tw, 1, '#e0e8dc'); px(3, y + 2, some(o.n, i + 60, cw - 6), 2, '#7a8a80')
    for (let c = 1; c < cols; c++) {
      const v = Math.round(value(i) * [0, 480, 90, 60][c])
      if (i === at12 && c === 1 && o.k < 1) { px(c * cw, y - 1, cw, 9, '#f0a03c'); px(c * cw + 1, y, cw - 2, 7, '#fff4dc') }
      drawText(g, String(v), c * cw + 3, y - 1, '#4a5a50')
    }
  }
  for (let c = 1; c < cols; c++) px(c * cw - 1, top, 1, th, '#d0dccc')
  if (side) { px(tw, top, w - tw, H, '#f0f6ee'); chart(tw + 4, top + 4, w - tw - 8, ch) } else { px(0, h - ch - 3, w, ch + 3, '#f0f6ee'); chart(4, h - ch - 1, w - 8, ch) }
}

/* ---------- Sound designer ---------- */

const TRACKS = ['#f0a03c', '#4ab8d0', '#e0608a', '#8fc85a', '#a884e8']
const tracks: Program = (px, g, w, h, o) => {
  px(0, 0, w, h, '#1f1c2a')
  const tiny = w < 60
  const top = tiny ? 0 : head(px, g, w, h, '#35304a', '#ffd8a0', 'Tracks', o.title)
  const names = tiny ? 0 : w > 104 ? 24 : 9
  const ruler = tiny ? 0 : h > 40 ? 5 : 3
  const foot = !tiny && h > 58 ? 11 : 0
  const room = h - top - ruler - foot
  const n = tiny ? Math.max(2, F(h / 4)) : Math.min(5, F(room / 9))
  const th = room / n
  const len = w - names
  const play = o.still ? 0.6 : (o.t * 0.035) % 1
  const loud = (j: number, x: number) => { const beat = Math.abs(Math.sin(x * (0.11 + j * 0.05) + j)) * 0.7 + 0.3; return beat * (0.35 + ((at(o.n + j, x) % 100) / 100) * 0.65) }
  if (ruler) { px(names, top, len, ruler, '#2c283c'); for (let i = 0; i < len; i += 8) px(names + i, top + ruler - (i % 32 ? 2 : ruler), 1, i % 32 ? 2 : ruler, '#6a6484') }
  for (let j = 0; j < n; j++) {
    const y = top + ruler + F(j * th)
    const hh = F((j + 1) * th) - F(j * th) - 1
    const c = TRACKS[j % 5]
    px(names, y, len, hh, '#282436')
    // New pieces come in as the job goes on
    for (let a = at(o.n, j) % 6, i = 0; a < len; i++) {
      const bw = Math.min(len - a, F(len * (0.14 + (at(o.n + j, i) % 20) / 100)))
      const there = o.k >= 1 || (i * n + j) / (n * 4) < o.k * 1.2
      if (there && bw > 2) {
        px(names + a, y, bw, hh, c + '44'); if (!tiny) px(names + a, y, bw, 1, c)
        if (j % 5 === 3 && hh > 4) for (let q = 1; q < bw - 3; q += 4) px(names + a + q, y + 2 + (at(o.n + i, q) % (hh - 3)), 3, 1, c)
        else for (let q = 0; q < bw; q++) { const v = Math.max(1, Math.round(loud(j, a + q) * (hh - (tiny ? 0 : 2)))); px(names + a + q, y + (tiny ? 0 : 1) + F((hh - (tiny ? 0 : 1) - v) / 2), 1, v, c) }
      }
      a += bw + (tiny ? 1 : 2 + (at(o.n, i + j) % 7))
    }
    if (names) { px(0, y, names - 1, hh, '#35304a'); px(2, y + 2, 3, 3, c); if (names > 20) { px(8, y + 2, some(o.seed, j, 13), 1, '#b8b0d0'); if (hh > 7) { px(8, y + 5, 13, 1, '#1f1c2a'); px(8 + (at(o.seed, j) % 10), y + 4, 2, 3, '#e4def4') } } }
  }
  const x = names + F(play * len)
  px(x, top, 1, h - top - foot, '#ffffff')
  if (!tiny) px(x - 2, top, 5, 2, '#ffffff')
  if (!foot) return
  // Stop, play, and how loud it is
  px(0, h - foot, w, foot, '#35304a'); px(4, h - 8, 5, 5, '#b8b0d0'); for (let i = 0; i < 5; i++) px(14 + i, h - 9 + F(i / 2) + 1, 1, 6 - 2 * F(i / 2), '#8fe08a')
  const bars = F((w - 32) / 3)
  for (let q = 0; q < 2; q++) { const v = o.still ? 0.6 : 0.5 + 0.18 * Math.sin(o.t * 1.4 + q) + 0.1 * Math.sin(o.t * 2.3 + q * 2); for (let i = 0; i < bars; i++) px(26 + i * 3, h - 8 + q * 3, 2, 2, i < v * bars ? (i > bars * 0.85 ? '#e5534b' : i > bars * 0.65 ? '#ffd24a' : '#6ac06a') : '#4a4462') }
}

/* ---------- Tester ---------- */

const checks: Program = (px, g, w, h, o) => {
  px(0, 0, w, h, '#ffffff')
  const tiny = w < 60
  const top = tiny ? 2 : head(px, g, w, h, '#2f7a8a', '#ffffff', 'Checks', o.title)
  if (tiny) px(0, 0, w, 2, '#2f7a8a')
  const TOTAL = 16
  const done = o.k * TOTAL
  /** Two go wrong at first, and one of them is right by the end. */
  const bad = (i: number) => (i === 4 && o.k < 0.7) || i === 11
  const [row, box] = tiny ? [3, 2] : [8, 6]
  const foot = tiny ? 0 : h > 40 ? 10 : 0
  const rows = Math.ceil((h - top - foot - 1) / row)
  const first = Math.max(0, Math.min(TOTAL - rows + 1, F(done) - rows + 2))
  for (let r = 0; r < rows; r++) {
    const i = first + r
    if (i >= TOTAL) break
    const y = top + 1 + r * row
    const now = i === F(done) && o.k < 1
    if (now) px(0, y - (tiny ? 0 : 1), w, row, '#e2f2f5')
    const is = i < F(done)
    const c = !is ? '#b8c2cc' : bad(i) ? '#e5534b' : '#3fa866'
    if (tiny) px(1, y, box, box, c)
    else if (!is) { px(4, y, box, box, now ? '#2f7a8a' : '#c4ccd4'); px(5, y + 1, box - 2, box - 2, '#ffffff'); if (now) px(6, y + 2, 2, 2, '#2f7a8a') }
    else { px(4, y, box, box, c); if (bad(i)) for (let q = 0; q < 4; q++) { px(5 + q, y + 1 + q, 1, 1, '#ffffff'); px(8 - q, y + 1 + q, 1, 1, '#ffffff') } else { px(5, y + 3, 1, 1, '#ffffff'); px(6, y + 4, 1, 1, '#ffffff'); px(7, y + 3, 1, 1, '#ffffff'); px(8, y + 2, 1, 1, '#ffffff') } }
    if (tiny) px(4, y, some(o.seed, i, w - 6), 1, is ? '#6a7684' : '#c4ccd4')
    else { text(px, 14, y + 2, some(o.seed, i, w - (w > 90 ? 46 : 20)), at(o.seed, i), is || now ? '#6a7684' : '#c4ccd4'); if (is && w > 90) px(w - 18, y + 2, 4 + (at(o.seed, i) % 10), 2, bad(i) ? '#f4b8b4' : '#d0dcd4') }
  }
  if (!foot) return
  px(0, h - foot, w, foot, '#eef2f4')
  const [good, wrong] = [Array.from({ length: F(done) }, (_, i) => i).filter((i) => !bad(i)).length, Array.from({ length: F(done) }, (_, i) => i).filter(bad).length]
  drawText(g, String(good), 4, h - 9, '#2f8a52'); drawText(g, String(wrong), 18, h - 9, '#c83c34')
  px(30, h - 6, w - 35, 3, '#d4dce0'); px(30, h - 6, F((w - 35) * Math.min(1, done / TOTAL)), 3, '#3fa866')
}

/* ---------- Security engineer ---------- */

const guard: Program = (px, g, w, h, o) => {
  px(0, 0, w, h, '#0f1a2c')
  const tiny = w < 60
  const top = tiny ? 0 : head(px, g, w, h, '#1f3a60', '#a8dcff', 'Guard', o.title)
  const H = h - top
  /** A padlock; open until its check is through. */
  const lock = (x: number, y: number, s: number, shut: boolean, c: string) => {
    const t1 = Math.max(1, F(s / 5))
    const body = y + F(s * 0.45)
    const up = shut ? 0 : t1
    px(x + t1, y - up, s - t1 * 2, t1, c); px(x + t1, y - up, t1, F(s * 0.45) + (shut ? 0 : up), c); px(x + s - t1 * 2, y - up, t1, shut ? F(s * 0.45) : t1 + 1, c)
    px(x, body, s, s - F(s * 0.45), c); if (s > 6) px(x + F(s / 2) - F(t1 / 2), body + t1, t1, t1 * 2, '#0f1a2c')
  }
  const all = 14
  const done = o.k * all
  const side = tiny ? (w > 15 ? 9 : 0) : Math.min(F(w * 0.42), H)
  if (side || tiny) {
    // A shield, with a line that goes over it
    const [sw, sx, sy] = tiny ? [side ? 7 : Math.min(w - 4, h - 3), side ? 1 : F((w - Math.min(w - 4, h - 3)) / 2), side ? F((h - 9) / 2) : 1] : [side - 10, 5, top + F((H - (side - 10) * 1.15) / 2)]
    const sh = F(sw * 1.15) + (tiny ? 1 : 0)
    for (let j = 0; j < sh; j++) { const q = j / sh; const ww = q < 0.5 ? sw : Math.max(1, Math.round(sw * Math.sqrt(Math.max(0, 1 - ((q - 0.5) / 0.5) ** 2)))); const x = sx + F((sw - ww) / 2); px(x, sy + j, ww, 1, '#4a9ae0'); if (ww > 2 && j && j < sh - 1) px(x + 1, sy + j, ww - 2, 1, q < o.k ? '#2a6aa8' : '#1c3a60') }
    if (tiny) lock(sx + F(sw / 2) - 1, sy + 2, 3, true, o.k >= 1 ? '#7af0b0' : '#dff0ff')
    else { const s = F(sw * 0.42); lock(sx + F((sw - s) / 2), sy + F(sh * 0.24), s, o.k >= 0.95, o.k >= 0.95 ? '#7af0b0' : '#dff0ff') }
    if (o.k < 1) px(sx - 1, sy + F(sh * (o.still ? 0.5 : 0.5 - 0.5 * Math.cos(o.t * 0.7))), sw + 2, 1, '#7ae0ff')
  }
  if (tiny && !side && h <= w) return
  const x0 = tiny ? (side ? 10 : 1) : side + 2
  const from = tiny && !side ? F(h * 0.6) : top
  const row = tiny ? 2 : 9
  const rows = F((h - from - 1) / row)
  const first = Math.max(0, Math.min(all - rows, F(done) - rows + 2))
  for (let r = 0; r < rows; r++) {
    const i = first + r
    const y = from + (tiny ? 1 : 2) + r * row
    const is = i < F(done)
    const now = i === F(done) && o.k < 1
    const weak = i % 6 === 3 && o.k < 0.8
    const c = is ? (weak ? '#ffb84a' : '#5ad08a') : now ? '#7ae0ff' : '#33486a'
    if (tiny) { px(x0, y, 1, 1, c); px(x0 + 2, y, some(o.seed, i, w - x0 - 3), 1, is || now ? '#7a9ac0' : '#2a3c5a'); continue }
    lock(x0 + 1, y, 6, is && !weak, c)
    px(x0 + 11, y + 1, some(o.seed, i, w - x0 - 15), 2, is || now ? '#8ab0d8' : '#2a3c5a')
    px(x0 + 11, y + 5, w - x0 - 15, 1, '#22344e'); px(x0 + 11, y + 5, (w - x0 - 15) * Math.max(0, Math.min(1, done - i)), 1, c)
  }
}

/* ---------- Writer ---------- */

const page: Program = (px, g, w, h, o) => {
  const tiny = w < 60
  px(0, 0, w, h, '#cfd6e2')
  const top = tiny ? 0 : head(px, g, w, h, '#3f64a8', '#ffffff', 'Page', '')
  const m = tiny ? 1 : 5
  const pw = tiny ? Math.min(w - 2, Math.max(10, F(h * 1.1))) : Math.min(w - 12, 116)
  const x = F((w - pw) / 2)
  const y = top + (tiny ? 1 : 3)
  if (!tiny) px(x + 1, y + 1, pw, h, '#a8b2c4')
  px(x, y, pw, h - y, '#ffffff')
  const [step, tall] = tiny ? [2, 1] : [5, 2]
  const inner = pw - m * 2
  const big = tiny ? 2 : 13
  // The heading is the job, as far as it fits
  if (tiny) px(x + m, y + 1, F(inner * 0.6), 1, '#3f64a8')
  else { drawText(g, fit(fontText(o.title), inner), x + m, y + 3, '#2a3a5c'); px(x + m, y + 11, inner, 1, '#c8d4e8') }
  const rows = Math.max(1, F((h - y - big - (tiny ? 1 : 3)) / step))
  const ALL = 26
  const typed = o.k * ALL
  const from = Math.max(0, Math.min(ALL - rows, F(typed) - rows + 1))
  for (let r = 0; r < rows; r++) {
    const i = from + r
    // Paragraphs of five
    if (i > typed || i >= ALL || i % 6 === 5) continue
    const room = i % 6 === 4 ? F(inner * 0.55) : inner - (at(o.n, i) % (tiny ? 2 : 9))
    const end = Math.min(room, (typed - i) * room)
    const yy = y + big + (tiny ? 1 : 2) + r * step
    text(px, x + m, yy, room, at(o.n, i), '#7a8498', tiny ? 1 : 2, tall, end)
    if (i === F(typed) && o.blink && o.k < 1) px(x + m + end, yy - (tiny ? 0 : 1), 1, tiny ? 1 : 4, '#2a3a5c')
  }
}

const DRAW: Record<WorkApp, Program> = { paint, model, sculpt, design, level, balance, tracks, checks, guard, page }
export const WORK_APPS = Object.keys(DRAW) as WorkApp[]

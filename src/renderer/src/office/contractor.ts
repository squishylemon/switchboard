/**
 * Auto decorate, to look at: the preview of a plan, and Heave & Niece, who come with their van and carry it out. Only
 * drawing: who goes where belongs to the sim. (x, y) is where feet or wheels stand, as in outside.ts.
 *
 * The preview, over the office and after drawNight, so that it's as clear by night as by day:
 *   const c = changesOf(state.items, plan)                                // once for each plan
 *   ... draw the office without its furniture                             // what stays is in the preview too, so that all overlaps are right
 *   drawPreview(g, c, tier, m, (p) => ({ ws, scene }), hoveredId)         // veil, old places, new places; an arrow for one of them
 *   drawKey(g, x, y, 'moved')                                             // the same signs for a legend: 'old', 'moved', 'turned', 'new'
 *
 * The van is one of the vehicles of outside.ts, kind 'movevan', and goes the same way in:
 *   drawVehicle(g, x, y, 'up', 'movevan', { moving, working, load }, m)   // working: back open, ramp down; load: how full, 0 to 1
 *   lamps.push(...vehicleLamps(x, y, 'up', 'movevan', { moving, working }, m))
 *
 * The work, everything pushed to the list with z: y:
 *   drawMover(g, x, y, dir, 'walk', stride, m, who)                       // who: 0 the contractor, 1 his niece
 *   const cargo = cargoOf(p, { ws, scene })                               // once for each thing; under a sheet, wrapped, rolled up or as it is
 *   drawHaul(g, x, y, dir, cargo, stride, m, who)                         // somebody with it on the trolley
 *   drawLift(g, x, y, dir, cargo, stride, m)                              // or both of them carrying it; (x, y) is under the thing
 *   drawCargo(g, x, y, cargo)                                             // or just standing there, waiting
 *   drawHanging(g, p, fy, k, m, { ws, scene }, who)                       // onto the wall, k from 0 to 1 over HANG seconds; z: fy + 11
 *   drawDust(g, x, y, w, k, m); drawSparkle(g, x, y, w, h, k, m)          // when it's put down, and when it's done; k over DUST and SPARKLE
 *
 * Keeping still (m.still), nothing moves by itself; dust and sparkles are one picture. Leave them out or show them briefly.
 */
import type { Plan } from '../../../shared/arrange'
import { floorOf, ITEM, PLAIN, sizeOf, type Placed, type Workspace } from '../../../shared/office'
import { placeOf as groundOf } from '../../../shared/plot'
import { C, outline, paint, type Dir, type Px } from '../room/art'
import { drawSafe, SAFE_H } from '../room/safe'
import { drawChair, drawDesk } from './desk'
import { sprite } from './furniture'
import { CREW, legsAt } from './outside'
import { drawLive, neonSize, type Scene } from './overlay'
import { drawPerson, type Arms, type Face } from './people'
import type { Moment } from './seasons'
import { T, WALL_H } from './world'

type G = CanvasRenderingContext2D
type Thing = Pick<Placed, 'item' | 'x' | 'y' | 'turn' | 'tint'> & { id?: string; worker?: string }
/** What a picture needs to know that isn't in the plan: whose desk it is, and the sim's scene for windows, neon and lights. */
export interface Extra { ws?: Workspace; scene?: Scene }

const r = (g: G, x: number, y: number, w: number, h: number, c: string): void => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)) }
const pen = (g: G): Px => (x, y, w, h, c) => r(g, x, y, w, h, c)
const clamp = (v: number): number => Math.max(0, Math.min(1, v))
const ease = (k: number): number => { k = clamp(k); return k * k * (3 - 2 * k) }
const line = (px: Px, x0: number, y0: number, x1: number, y1: number, c: string, thick = 1): void => {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)
  for (let i = 0; i <= n; i++) px(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, thick, thick, c)
}
const shade = (g: G, x: number, y: number, w: number): void => r(g, x - w / 2, y - 2, w, 4, 'rgba(50,20,10,0.28)')
const wall = (p: Pick<Placed, 'item'>): boolean => ITEM[p.item].kind === 'wall'
const flat = (p: Pick<Placed, 'item'>): boolean => ITEM[p.item].kind === 'floor'

/* ---------- Pictures of things ---------- */

interface Pic { img: HTMLCanvasElement; /** From the top-left corner of its tiles; for the wall, from its column and the floor line. */ dx: number; dy: number }
const pics = new Map<string, Pic>()
const deskPics = new WeakMap<Workspace, Map<string, Pic>>()

/** Anything somebody can own as one picture, desks with their chair included. */
export function pictureOf(p: Thing, { ws = PLAIN, scene }: Extra = {}): Pic {
  const desk = p.item === 'desk' || p.item === 'manager'
  const key = `${p.item} ${p.turn} ${p.tint} ${scene && !desk ? `${scene.name} ${Math.round(scene.dark * 3)} ${scene.net.step}` : ''}`
  let from = pics
  if (desk) { from = deskPics.get(ws) ?? new Map(); deskPics.set(ws, from) }
  let c = from.get(key)
  if (c) return c
  const wide = sizeOf(p).w * T
  if (desk) {
    const y = 34
    c = trimmed(paint(wide + 12, 84, (_, g) => {
      const top = () => drawDesk(g, 6, y, { ws, tint: p.tint, turn: p.turn, papers: 0, state: 'off', screens: [], writing: false }, 0, 0, wide)
      const seat = () => drawChair(g, 6 + wide / 2, y + (p.turn ? 14 : 31), ws.chair, !p.turn)
      if (p.turn) { seat(); top() } else { top(); seat() }
    }), -6, -y)
  } else if (p.item === 'safe') c = trimmed(paint(wide + 8, SAFE_H + 24, (_, g) => drawSafe(g, 6, 12, 0, 0, 1)), -4, T - SAFE_H - 12)
  else {
    const q = sprite(p, scene?.net.step)
    const size = q ? { w: q.img.width, h: q.img.height } : neonSize(scene?.name ?? 'Studio')
    const [dx, dy] = [q?.dx ?? 0, q?.dy ?? -40]
    c = trimmed(paint(size.w + 8, size.h + 8, (px, g) => {
      if (q) g.drawImage(q.img, 4, 4)
      const o = q && p.item !== 'lights' ? 1 : 0
      if (scene && (wall(p) || p.item === 'aquarium')) drawLive(g, { id: '', x: p.x, y: p.y, item: p.item, turn: p.turn, tint: p.tint }, 4 + o, 4 + o, scene)
      else if (!q) { px(4, 4, size.w, size.h, C.line); px(5, 5, size.w - 2, size.h - 2, '#2b2430') }
    }), dx - 4, dy - 4)
  }
  if (from.size > 300) from.clear()
  from.set(key, c)
  return c
}
/** Without the empty space round it. */
function trimmed(img: HTMLCanvasElement, dx: number, dy: number): Pic {
  const { width: w, height: h } = img
  const d = img.getContext('2d')!.getImageData(0, 0, w, h).data
  let [x0, y0, x1, y1] = [w, h, 0, 0]
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 60) { x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1) }
  if (x1 <= x0) return { img, dx, dy }
  return { img: paint(x1 - x0, y1 - y0, (_, g) => g.drawImage(img, -x0, -y0)), dx: dx + x0, dy: dy + y0 }
}

/* ---------- Things on the move ---------- */

export type Wrap = 'bare' | 'sheet' | 'paper' | 'roll'
/** Something ready to be moved. */
export interface Cargo { img: HTMLCanvasElement; how: Wrap; w: number; h: number }
/** Goes as it is: it's small, or everybody wants to see it. */
const BARE = new Set(['plant', 'palm', 'cactus', 'bonsai', 'planter', 'globe', 'lamp', 'cooler', 'fruit', 'teatrolley', 'easel', 'telescope', 'beanbag', 'cabinet', 'safe', 'network', 'statue', 'armour', 'cattree', 'gong', 'gumball', 'icecream', 'pouf', 'paperlamp', 'arclamp', 'balloons', 'flag', 'tree', 'dino'])
export const wrapOf = (item: string): Wrap => (ITEM[item].kind === 'wall' ? 'paper' : ITEM[item].kind === 'floor' ? 'roll' : BARE.has(item) ? 'bare' : 'sheet')

const loads = new WeakMap<HTMLCanvasElement, Map<Wrap, Cargo>>()
/** How something travels, made from its own picture: under a dust sheet, in brown paper, rolled up, or as it is with a strap. */
export function cargoOf(p: Thing, extra?: Extra, how: Wrap = wrapOf(p.item)): Cargo {
  const { img } = pictureOf(p, extra)
  let all = loads.get(img)
  if (!all) loads.set(img, (all = new Map()))
  let c = all.get(how)
  if (!c) {
    const made = how === 'sheet' ? sheet(img) : how === 'paper' ? paper(img) : how === 'roll' ? roll(img) : strapped(img, p.item)
    all.set(how, (c = { img: made, how, w: made.width, h: made.height }))
  }
  return c
}

/** A dust sheet falls over whatever is below: its top follows the thing, its hem hangs in folds, and the feet look out. */
function sheet(img: HTMLCanvasElement): HTMLCanvasElement {
  const { width: w, height: h } = img
  const d = img.getContext('2d')!.getImageData(0, 0, w, h).data
  const top = Array.from({ length: w }, (_, x) => { let y = 0; while (y < h && d[(y * w + x) * 4 + 3] < 60) y++; return y })
  // Cloth can't follow every corner: it spans the gaps and falls off steeply at the sides
  const over = top.map((_, x) => { let y = h; for (let i = Math.max(0, x - w); i < w; i++) { const far = Math.abs(i - x); y = Math.min(y, top[i] + (far < 5 ? far * 0.35 : 1.75 + (far - 5) * 2.4)) } return Math.max(0, Math.round(y)) })
  return outline(paint(w + 4, h + 2, (px, g) => {
    g.drawImage(img, 2, 1)
    for (let x = -2; x < w + 2; x++) {
      const i = Math.max(0, Math.min(w - 1, x))
      const y = over[i] + (x < 0 ? -x * 3 : x >= w ? (x - w + 1) * 3 : 0)
      const fold = Math.sin(x * 0.55) + 0.6 * Math.sin(x * 0.23 + 1)
      const hem = h - 3 - Math.round(fold * 1.2)
      if (hem <= y) continue
      const steep = Math.abs((over[Math.min(w - 1, i + 1)] ?? 0) - (over[Math.max(0, i - 1)] ?? 0)) > 2
      px(x + 2, y, 1, hem - y, '#e9e2d0')
      // Folds only show where the cloth hangs, not where it lies on top
      const hang = y + 5 + Math.round(Math.abs(fold) * 3)
      if (hang < hem) px(x + 2, hang, 1, hem - hang, fold > 0.75 ? '#fbf7ea' : fold < -0.7 ? '#c3b99f' : '#ddd4bd')
      px(x + 2, y, 1, steep ? 1 : 2, '#ffffff')
      px(x + 2, hem - 1, 1, 1, '#b5aa8e')
      if (x > w - 4) px(x + 2, y + 1, 1, hem - y - 1, '#c3b99f')
    }
  }))
}
/** Brown paper and string, with the corners looking out so one can tell what it is. */
function paper(img: HTMLCanvasElement): HTMLCanvasElement {
  const [w, h] = [img.width, Math.max(12, img.height)]
  return paint(w, h, (px, g) => {
    g.drawImage(img, 0, 0)
    const cut = Math.max(2, Math.min(6, Math.floor(Math.min(w, h) / 4)))
    for (let y = 0; y < h; y++) {
      const e = Math.max(0, cut - Math.min(y, h - 1 - y))
      if (y === 0 || y === h - 1) { px(e, y, w - e * 2, 1, C.line); continue }
      px(e, y, w - e * 2, 1, y < 3 ? '#d8ad74' : y > h - 4 ? '#a87f48' : '#c49a62')
      px(e, y, 1, 1, C.line); px(w - 1 - e, y, 1, 1, C.line)
    }
    px(w >> 1, 1, 1, h - 2, '#f7e6bd'); px(1, h >> 1, w - 2, 1, '#f7e6bd')
    px((w >> 1) - 2, (h >> 1) - 1, 2, 1, '#ffffff'); px((w >> 1) + 1, (h >> 1) - 1, 2, 1, '#ffffff')
  })
}
/** A rug rolled up, with its own colours along the roll. */
function roll(img: HTMLCanvasElement): HTMLCanvasElement {
  const w = Math.min(46, Math.max(22, Math.min(img.width, img.height)))
  return outline(paint(w, 10, (px, g) => {
    g.drawImage(img, Math.round((img.width - w) / 2), Math.round(img.height * 0.3), w, 10, 0, 0, w, 10)
    px(0, 0, w, 2, 'rgba(255,255,255,0.35)'); px(0, 6, w, 4, 'rgba(40,15,20,0.28)'); px(0, 9, w, 1, 'rgba(40,15,20,0.25)')
    // The end of it, where one sees the turns
    px(w - 6, 0, 6, 10, '#d8c8a4'); px(w - 5, 1, 4, 8, '#a8946c'); px(w - 4, 3, 2, 4, '#d8c8a4'); px(w - 6, 0, 1, 10, 'rgba(40,15,20,0.4)')
    for (const x of [Math.round(w * 0.25), Math.round(w * 0.6)]) px(x, 0, 2, 10, '#f7e6bd')
  }))
}
/** As it is. Big things get a strap round them. */
function strapped(img: HTMLCanvasElement, item: string): HTMLCanvasElement {
  if (img.height < 26 || ITEM[item].kind === 'decor') return img
  return paint(img.width, img.height, (px, g) => { g.drawImage(img, 0, 0); g.globalCompositeOperation = 'source-atop'; const y = Math.round(img.height * 0.55); px(0, y, img.width, 3, '#e58a2c'); px(0, y, img.width, 1, '#ffc27a'); px((img.width >> 1) - 2, y - 1, 4, 5, '#aab2bd') })
}

/** The thing by itself, waiting on the floor; `up` lifts it. */
export function drawCargo(g: G, x: number, y: number, c: Cargo, up = 0): void {
  shade(g, x, y, c.w - 2)
  g.drawImage(c.img, Math.round(x - c.w / 2), Math.round(y - up) - c.h + 1)
}

const trolleys = new Map<number, HTMLCanvasElement>()
const trolleyWidth = (c: Cargo | null): number => Math.max(24, Math.min(72, (c?.w ?? 20) + 4))
/** A flat trolley with its wheels on (x, y). */
export function drawTrolley(g: G, x: number, y: number, c: Cargo | null, m: Moment, moving = false): void {
  const w = trolleyWidth(c)
  let t = trolleys.get(w)
  if (!t) trolleys.set(w, (t = outline(paint(w, 8, (px) => { px(0, 0, w, 4, '#cf8f54'); px(0, 0, w, 1, '#eab878'); px(0, 3, w, 1, '#8f5330'); for (const a of [0, w - 2]) px(a, 0, 2, 4, '#b8434c'); for (const a of [2, w - 7]) { px(a, 4, 5, 4, '#26262e'); px(a + 2, 5, 1, 2, '#b7bcc8') } }))))
  shade(g, x, y, w)
  const jolt = moving && !m.still && Math.floor(m.t * 10) % 4 === 0 ? 1 : 0
  if (c) g.drawImage(c.img, Math.round(x - c.w / 2), Math.round(y) - 8 - c.h + 1 - jolt)
  g.drawImage(t, Math.round(x) - (t.width >> 1), Math.round(y) - t.height + 1)
}

/* ---------- The people ---------- */

/** What the contractor and his niece do. */
export type Act = 'walk' | 'box' | 'boxes' | 'plan' | 'measure' | 'wipe' | 'wave' | 'talk'
/** The contractor, then his niece: the same objects each time, which drawPerson needs. */
export const MOVERS = CREW.movers

/** From people.ts's own pixels to the world, mirrored when they face left; `w` is how wide the thing is. */
const onBody = (g: G, x: number, y: number, dir: Dir): Px => (a, b, w, h, c) => r(g, Math.round(x) + (dir === 'left' ? 11 - a - w : a - 11), Math.round(y) - 34 + b, w, h, c)
/** What they wear over their overalls: a belt with tools, and the firm's patch on the back. */
function belt(g: G, x: number, y: number, dir: Dir): void {
  const px = onBody(g, x, y, dir)
  if (dir === 'left' || dir === 'right') { px(7, 25, 8, 2, '#5a3423'); px(8, 26, 3, 4, '#7a4a2e'); px(8, 24, 1, 2, '#ffd75a'); px(10, 24, 1, 2, '#c3ccd8'); return }
  px(6, 25, 10, 2, '#5a3423')
  if (dir === 'up') { px(9, 20, 4, 3, '#f4eedb'); px(10, 21, 2, 1, '#b8434c'); px(6, 26, 3, 4, '#7a4a2e'); px(7, 24, 1, 2, '#c3ccd8') } else { px(10, 25, 2, 2, '#f0c75e'); px(13, 26, 3, 4, '#7a4a2e'); px(14, 24, 1, 2, '#ffd75a') }
}

/** The contractor (`who` 0) or his niece (1) with their feet at (x, y). `stride` is how far they've walked; not moving, leave out `moving`. */
export function drawMover(g: G, x: number, y: number, dir: Dir, act: Act, stride: number, m: Moment, who: 0 | 1 = 0, moving = act === 'walk'): void {
  const look = MOVERS[who]
  const t = m.still ? 0 : m.t
  const side = dir === 'left' || dir === 'right'
  const px = onBody(g, x, y, dir)
  const arms: Arms = act === 'box' || act === 'boxes' ? 'box' : act === 'plan' ? 'book' : act === 'measure' ? 'type0' : act === 'wipe' ? 'chin' : act === 'wave' ? (Math.floor(t * 4) % 2 ? 'one' : m.still ? 'one' : 'up') : 'down'
  const face: Face = act === 'wave' ? 'happy' : act === 'wipe' ? 'blink' : act === 'talk' ? (Math.floor(t * 6) % 2 ? 'talk' : 'plain') : t % 4 > 3.85 ? 'blink' : 'plain'
  // A pile of boxes is held in front of them, so going away from us it's behind them
  const boxes = () => {
    const n = act === 'boxes' ? 2 : 1
    const sway = moving && !m.still ? Math.round(Math.sin(stride / 7) * 0.8) : 0
    for (let i = 0; i < n; i++) { const [a, b, w] = side ? [13 + (i ? sway : 0), 17 - i * 9, 13] : dir === 'up' ? [0 + (i ? 1 + sway : 0), 14 - i * 9, i ? 20 : 22] : [4 + (i ? 1 + sway : 0), 18 - i * 9, i ? 12 : 14]; px(a - 1, b - 1, w + 2, 11, C.line); px(a, b, w, 9, i ? '#d8ad74' : '#c49a62'); px(a, b, w, 1, '#eab878'); px(a + (w >> 1) - 1, b, 2, 9, '#e8d4a8'); px(a, b + 8, w, 1, '#8f6a34'); px(a + 2, b + 5, 3, 1, '#8f6a34'); px(a + 2, b + 3, 2, 1, '#b8434c') }
  }
  const carries = act === 'box' || act === 'boxes'
  if (carries && dir === 'up') boxes()
  drawPerson(g, x, y, dir, { legs: act === 'measure' ? 'kneel' : legsAt(stride, moving), arms, face }, look)
  if (act !== 'measure') belt(g, x, y, dir)
  if (carries && dir !== 'up') {
    boxes()
    // Hands round the lowest one
    if (side) px(14, 24, 3, 3, '#f3b98a'); else { px(3, 22, 3, 4, '#f3b98a'); px(16, 22, 3, 4, '#f3b98a') }
  }
  if (act === 'plan') {
    // The drawing, unrolled: white lines on blue
    const up = !m.still && Math.floor(t * 0.7) % 3 === 0 ? -1 : 0
    if (dir === 'up') { px(1, 16 + up, 3, 9, C.line); px(2, 17 + up, 2, 7, '#3f6ea8'); px(18, 16 + up, 3, 9, C.line); px(18, 17 + up, 2, 7, '#3f6ea8') }
    else if (side) { px(14, 15 + up, 9, 12, C.line); px(15, 16 + up, 7, 10, '#3f6ea8'); px(16, 18 + up, 4, 1, '#dcecff'); px(16, 18 + up, 1, 5, '#dcecff'); px(18, 21 + up, 3, 3, '#dcecff'); px(19, 22 + up, 1, 1, '#3f6ea8'); px(14, 21 + up, 2, 3, '#f3b98a') }
    else { px(1, 18 + up, 20, 12, C.line); px(2, 19 + up, 18, 10, '#3f6ea8'); px(2, 19 + up, 18, 1, '#6494cc'); px(4, 21 + up, 9, 1, '#dcecff'); px(4, 21 + up, 1, 6, '#dcecff'); px(4, 26 + up, 14, 1, '#dcecff'); px(17, 21 + up, 1, 6, '#dcecff'); px(7, 23 + up, 3, 2, '#dcecff'); px(12, 23 + up, 3, 2, '#ffe08a'); px(1, 23 + up, 2, 3, '#f3b98a'); px(19, 23 + up, 2, 3, '#f3b98a') }
  }
  if (act === 'measure') {
    // The tape goes out and snaps back
    const q = m.still ? 0.6 : (t % 3) / 3
    const len = Math.round(30 * (q < 0.5 ? ease(q / 0.5) : q < 0.86 ? 1 : 1 - ease((q - 0.86) / 0.14)))
    const s = dir === 'left' ? -1 : 1
    const x0 = Math.round(x) + s * 9
    if (len > 0) { r(g, s > 0 ? x0 : x0 - len, y - 2, len, 3, C.line); r(g, s > 0 ? x0 : x0 - len, y - 1, len, 1, '#ffd75a'); for (let i = 3; i < len; i += 4) r(g, x0 + s * i, y - 1, 1, 1, '#7a5a10') }
    r(g, x0 - 3, y - 6, 7, 7, C.line); r(g, x0 - 2, y - 5, 5, 5, '#e5b32c'); r(g, x0 - 1, y - 4, 2, 2, '#30303a')
  }
  if (act === 'wipe') {
    // A cloth over the forehead, and a drop that got away
    const a = m.still ? 0 : Math.round(Math.sin(t * 5) * 2)
    if (dir !== 'up') { px((side ? 11 : 9) + a, 10, 6, 4, C.line); px((side ? 11 : 9) + a, 10, 5, 3, '#ffffff'); px((side ? 11 : 9) + a, 12, 5, 1, '#cfd8e4') }
    const k = m.still ? 0.35 : (t * 0.9) % 1
    if (k < 0.7) px(side ? 4 - k * 5 : 19 + k * 4, 8 + k * k * 18, 2, 2, '#7cc4ea')
  }
}

/** How far the middle of the trolley is from whoever pushes it. */
export const haulAhead = (c: Cargo | null): number => (trolleyWidth(c) >> 1) + 9
/**
 * Somebody with a loaded trolley, their feet at (x, y). To the side they push it. Up and down it's behind them on the
 * screen, so that a cupboard never hides who's moving it: going away from us they push it, towards us they pull it.
 */
export function drawHaul(g: G, x: number, y: number, dir: Dir, c: Cargo | null, stride: number, m: Moment, who: 0 | 1 = 0, moving = true): void {
  const side = dir === 'left' || dir === 'right'
  const s = dir === 'left' ? -1 : 1
  const w = trolleyWidth(c)
  const [tx, ty] = side ? [x + s * haulAhead(c), y] : [x, y - 9]
  const px = pen(g)
  drawTrolley(g, tx, ty, c, m, moving)
  if (side) { const a = tx - s * (w / 2 - 1); line(px, a, y - 7, x + s * 7, y - 14, C.line, 3); line(px, a + (s < 0 ? 1 : 0), y - 6, x + s * 7 + (s < 0 ? 1 : 0), y - 13, '#c3ccd8') }
  else for (const a of [-7, 6]) { line(px, x + a, y - 12, x + a, y - 7, C.line, 2) }
  drawPerson(g, x, y, dir, { legs: legsAt(stride, moving), arms: side || dir === 'up' ? 'type0' : 'down', face: 'plain' }, MOVERS[who])
  belt(g, x, y, dir)
}

/** Both of them with something between them; (x, y) is the floor below the middle of it. The contractor goes first. */
export function drawLift(g: G, x: number, y: number, dir: Dir, c: Cargo, stride: number, m: Moment, moving = true): void {
  const side = dir === 'left' || dir === 'right'
  const s = dir === 'left' ? -1 : 1
  const bob = moving && !m.still && Math.floor(stride / 7) % 2 ? 1 : 0
  const body = (bx: number, by: number, d: Dir, who: 0 | 1) => { drawPerson(g, bx, by, d, { legs: legsAt(stride + who * 7, moving), arms: 'type0', face: 'plain' }, MOVERS[who]); belt(g, bx, by, d) }
  const thing = () => drawCargo(g, x, y + (side ? 0 : 2), c, 8 + bob)
  if (side) {
    // The first one walks backwards, face to face with his niece
    const n = c.w / 2 + 6
    body(x + s * n, y - 1, s > 0 ? 'left' : 'right', 0)
    body(x - s * n, y - 1, dir, 1)
    thing()
    for (const e of [-1, 1]) { r(g, x + e * (c.w / 2 - 1) - 2, y - 14 - bob, 4, 4, C.line); r(g, x + e * (c.w / 2 - 1) - 1, y - 13 - bob, 2, 2, e === s ? '#f3b98a' : '#e0a071') }
  } else {
    // At its two sides, both looking where they're going
    thing()
    body(x - c.w / 2 - 5, y + 1, dir, 0)
    body(x + c.w / 2 + 5, y + 1, dir, 1)
  }
}

/* ---------- Onto the wall ---------- */

/** How long hanging something takes, in seconds. */
export const HANG = 5
let steps: HTMLCanvasElement | null = null
/**
 * Hanging something up: `k` 0 to 1. `fy` is the floor line, `p` has its new column. Up the steps with it (to 0.35), on
 * the wall with a hammer (to 0.85), and down again. Until 0.35 the thing isn't on the wall yet; from then on it's where
 * it belongs, so the ground can be painted with it when k reaches 1.
 */
export function drawHanging(g: G, p: Thing, fy: number, k: number, m: Moment, extra?: Extra, who: 0 | 1 = 0): void {
  const q = pictureOf(p, extra)
  // They stand to the left of the middle, so that one sees what's being hung
  const mid = p.x * T + q.dx + q.img.width / 2 - (q.img.width < 20 ? 6 : Math.min(18, q.img.width / 2 - 4))
  steps ??= outline(paint(18, 22, (px) => { for (let i = 0; i < 22; i++) { px(4 - Math.round(i * 0.18), i, 2, 1, C.woodL); px(12 + Math.round(i * 0.18), i, 2, 1, C.wood) } for (const y of [0, 7, 14]) { px(3 - (y >> 3), y, 12 + (y >> 2), 2, C.woodH); px(3 - (y >> 3), y + 2, 12 + (y >> 2), 1, C.woodD) } }))
  const foot = fy + 12
  shade(g, mid, foot, 20)
  g.drawImage(steps, Math.round(mid) - 10, foot - 23)
  const up = k < 0.2 ? ease(k / 0.2) : k > 0.88 ? 1 - ease((k - 0.88) / 0.12) : 1
  const rise = ease((k - 0.12) / 0.23)
  // Held in front of them, then in its place
  const [x, y] = [p.x * T + q.dx, fy + q.dy]
  g.drawImage(q.img, x, Math.round(y + (1 - rise) * Math.max(0, fy - 4 - (y + q.img.height)) + (1 - up) * 8))
  const tapping = k > 0.38 && k < 0.85
  const hit = tapping && (m.still || Math.floor(m.t * 5) % 2 === 0)
  const feet = foot - 2 - Math.round(up * 12)
  const px = Math.round(mid)
  drawPerson(g, px, feet, 'up', { legs: 'stand', arms: k > 0.88 ? 'down' : tapping ? 'one' : 'up', face: 'plain' }, MOVERS[who], false)
  belt(g, px, feet, 'up')
  if (tapping) {
    const [hx, hy] = [px + 6, feet - 21 + (hit ? 0 : 3)]
    r(g, hx - 1, hy - 1, 4, 9, C.line); r(g, hx, hy, 2, 7, C.woodL); r(g, hx - 3, hy - 4, 8, 5, C.line); r(g, hx - 2, hy - 3, 6, 3, '#c3ccd8'); r(g, hx - 2, hy - 3, 6, 1, '#ffffff')
    if (hit) for (const [a, b] of [[-6, -6], [1, -9], [8, -6]]) r(g, hx + a, hy + b, 2, 2, '#fff2a8')
  }
}

/* ---------- Dust and shine ---------- */

/** Seconds that a puff of dust and the sparkle at the end last. */
export const DUST = 0.7
export const SPARKLE = 1.1
/** Dust from under something `w` wide that was just put down with its foot on (x, y). */
export function drawDust(g: G, x: number, y: number, w: number, k: number, m: Moment): void {
  if (m.still) k = 0.45
  if (k <= 0 || k >= 1) return
  g.save()
  g.globalAlpha = 0.85 * (1 - k * k)
  const go = 1 - (1 - k) ** 2
  for (let i = 0; i < 8; i++) {
    const s = i % 2 ? 1 : -1
    const n = i >> 1
    const cx = x + s * (w / 2 - 2 + go * (5 + n * 3.5))
    const cy = y - 1 - n * 1.4 - go * (3 + (i % 3) * 2)
    const size = Math.max(1, Math.round((5 - n * 0.7) * (0.5 + Math.sin(Math.min(1, k * 1.4) * Math.PI * 0.6))))
    r(g, cx - size, cy - (size >> 1), size * 2, size, '#c9b896'); r(g, cx - (size >> 1), cy - size, size, size * 2, '#c9b896')
    r(g, cx - (size >> 1), cy - (size >> 1) - 1, size, Math.max(1, size >> 1), '#f0e6cc')
  }
  g.restore()
}
/** Everything in its place: glints over something `w` by `h`, its bottom middle at (x, y). */
export function drawSparkle(g: G, x: number, y: number, w: number, h: number, k: number, m: Moment): void {
  if (m.still) k = 0.5
  if (k <= 0 || k >= 1) return
  const spots = [[-0.42, 0.75], [0.36, 0.95], [0.02, 0.5], [0.46, 0.35], [-0.3, 0.2]]
  spots.forEach(([a, b], i) => {
    const q = m.still ? 0.5 : k * 1.6 - i * 0.14
    if (q <= 0 || q >= 1) return
    glint(g, x + a * w, y - b * h, Math.round(Math.sin(q * Math.PI) * (i % 2 ? 2 : 4)))
  })
}
function glint(g: G, x: number, y: number, n: number): void {
  r(g, x - n - 1, y - 1, n * 2 + 3, 3, 'rgba(90,50,10,0.4)'); r(g, x - 1, y - n - 1, 3, n * 2 + 3, 'rgba(90,50,10,0.4)')
  r(g, x - n, y, n * 2 + 1, 1, '#ffe066'); r(g, x, y - n, 1, n * 2 + 1, '#ffe066')
  if (n > 1) { r(g, x - 1, y, 3, 1, '#ffffff'); r(g, x, y - 1, 1, 3, '#ffffff') }
}

/* ---------- The preview ---------- */

/** What a plan changes. Things that only turn round on the spot are `turned`. */
export interface Changes { moved: { from: Placed; to: Placed; turned: boolean }[]; fresh: Omit<Placed, 'id'>[]; same: Placed[] }
export function changesOf(items: readonly Placed[], plan: Pick<Plan, 'items' | 'add'>): Changes {
  const old = new Map(items.map((p) => [p.id, p]))
  const out: Changes = { moved: [], fresh: plan.add.filter((p) => ITEM[p.item]), same: [] }
  for (const to of plan.items) {
    const from = old.get(to.id)
    if (!from || !ITEM[to.item] || groundOf(to.item)) continue
    const spot = from.x === to.x && from.y === to.y
    if (spot && from.turn === to.turn) out.same.push(to)
    else out.moved.push({ from, to, turned: spot })
  }
  return out
}

/** The signs of the preview. They differ in shape and outline, not only in colour: blue and yellow are far apart for everybody. */
export type Sign = 'old' | 'moved' | 'turned' | 'new'
const BLUE = '#8fd4ff'
const GOLD = '#ffd84a'
const INK = '#1c2038'
/** A square with an arrow for what moves, a round one with a plus for what's new, a cross for a place that gets empty. */
export function drawBadge(g: G, x: number, y: number, sign: Sign): void {
  x = Math.round(x) - 5
  y = Math.round(y) - 5
  const px: Px = (a, b, w, h, c) => r(g, x + a, y + b, w, h, c)
  if (sign === 'new') { px(2, 0, 7, 11, INK); px(0, 2, 11, 7, INK); px(1, 1, 9, 9, INK); px(3, 1, 5, 9, GOLD); px(1, 3, 9, 5, GOLD); px(2, 2, 7, 7, GOLD); px(5, 3, 1, 5, INK); px(3, 5, 5, 1, INK); return }
  if (sign === 'old') { for (let i = 0; i < 5; i++) { px(2 + i, 2 + i, 3, 3, INK); px(6 - i, 2 + i, 3, 3, INK) } for (let i = 0; i < 5; i++) { px(3 + i, 3 + i, 1, 1, '#ffffff'); px(7 - i, 3 + i, 1, 1, '#ffffff') } return }
  px(0, 0, 11, 11, INK); px(1, 1, 9, 9, BLUE)
  if (sign === 'moved') { px(2, 5, 6, 1, INK); px(6, 3, 1, 5, INK); px(7, 4, 1, 3, INK); px(8, 5, 1, 1, INK) }
  else { px(3, 2, 3, 1, INK); px(2, 3, 1, 5, INK); px(3, 8, 5, 1, INK); px(8, 6, 1, 2, INK); px(6, 1, 1, 3, INK); px(7, 2, 1, 1, INK); px(6, 2, 2, 1, INK) }
}
/** One place as the preview marks it, 24 by 16 with its top-left corner at (x, y), for a legend beside the plan. */
export function drawKey(g: G, x: number, y: number, sign: Sign): void {
  if (sign === 'old') { hatch(g, x, y, 24, 16); dashes(g, x, y, 24, 16, '#ffffff', 3, 3); return }
  frame(g, x, y, 24, 16, sign)
  drawBadge(g, x + 12, y + 8, sign)
}
const hatches = new Map<string, HTMLCanvasElement>()
function hatching(w: number, h: number): HTMLCanvasElement {
  const key = `${w} ${h}`
  let c = hatches.get(key)
  if (!c) hatches.set(key, (c = paint(w, h, (px) => { for (let j = 0; j < h; j++) for (let i = (6 - (j % 6)) % 6; i < w; i += 6) px(i, j, 1, 1, 'rgba(255,255,255,0.34)') })))
  return c
}
function hatch(g: G, x: number, y: number, w: number, h: number): void {
  r(g, x, y, w, h, 'rgba(16,18,40,0.3)')
  g.drawImage(hatching(w, h), Math.round(x), Math.round(y))
}
function dashes(g: G, x: number, y: number, w: number, h: number, c: string, on: number, off: number): void {
  for (let i = 0; i < w; i += on + off) { r(g, x + i, y, Math.min(on, w - i), 1, c); r(g, x + i, y + h - 1, Math.min(on, w - i), 1, c) }
  for (let j = 0; j < h; j += on + off) { r(g, x, y + j, 1, Math.min(on, h - j), c); r(g, x + w - 1, y + j, 1, Math.min(on, h - j), c) }
}
/** The tiles something will take up: a closed line for what moves, a dotted one for what's new. */
function frame(g: G, x: number, y: number, w: number, h: number, sign: Sign): void {
  const c = sign === 'new' ? GOLD : BLUE
  g.globalAlpha *= 0.32
  r(g, x, y, w, h, c)
  g.globalAlpha /= 0.32
  if (sign === 'new') { dashes(g, x, y, w, h, INK, 99, 0); dashes(g, x, y, w, h, c, 2, 2) } else { dashes(g, x, y, w, h, c, 99, 0) }
}

const ghosts = new WeakMap<HTMLCanvasElement, Partial<Record<Sign, HTMLCanvasElement>>>()
/** A thing that isn't there yet, or not for long: its own picture, tinted, with the line that belongs to its sign round it. */
function ghostOf(img: HTMLCanvasElement, sign: Sign): HTMLCanvasElement {
  let all = ghosts.get(img)
  if (!all) ghosts.set(img, (all = {}))
  const kind = sign === 'turned' ? 'moved' : sign
  let c = all[kind]
  if (!c) {
    const { width: w, height: h } = img
    const d = img.getContext('2d')!.getImageData(0, 0, w, h).data
    const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] > 60
    c = paint(w + 2, h + 2, (px, g) => {
      if (kind === 'old') {
        // Only its shape, hatched
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (solid(x, y)) { const edge = !solid(x - 1, y) || !solid(x + 1, y) || !solid(x, y - 1) || !solid(x, y + 1); px(x + 1, y + 1, 1, 1, edge ? ((x + y) >> 1) % 3 ? 'rgba(255,255,255,0.75)' : 'rgba(0,0,0,0)' : (x + y) % 6 ? 'rgba(20,22,44,0.5)' : 'rgba(255,255,255,0.5)') }
        return
      }
      g.globalAlpha = 0.8
      g.drawImage(img, 1, 1)
      g.globalAlpha = 0.26
      g.globalCompositeOperation = 'source-atop'
      px(0, 0, w + 2, h + 2, kind === 'new' ? GOLD : BLUE)
      g.globalCompositeOperation = 'source-over'
      g.globalAlpha = 1
      for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) if (!solid(x, y) && (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) px(x + 1, y + 1, 1, 1, kind === 'new' ? ((x + y + 200) >> 1) % 2 ? GOLD : INK : BLUE)
    })
    all[kind] = c
  }
  return c
}

const veils = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>()
/** What stays where it is lies under the same veil as the room. */
function veiled(img: HTMLCanvasElement): HTMLCanvasElement {
  let c = veils.get(img)
  if (!c) veils.set(img, (c = paint(img.width, img.height, (px, g) => { g.drawImage(img, 0, 0); g.globalCompositeOperation = 'source-atop'; px(0, 0, img.width, img.height, 'rgba(22,26,56,0.5)') })))
  return c
}

/** Where something's tiles are; on the wall, the piece of wall it takes. */
function placeOf(p: Thing, tier: number): { x: number; y: number; w: number; h: number } {
  const fy = floorOf(tier).y * T
  const { w, h } = sizeOf(p)
  return wall(p) ? { x: p.x * T, y: fy - WALL_H + 2, w: w * T, h: WALL_H - 4 } : { x: p.x * T, y: p.y * T, w: w * T, h: h * T }
}
/** One thing in the preview: a place that gets empty ('old'), or where something will be. */
export function drawGhost(g: G, p: Thing, tier: number, sign: Sign, m: Moment, extra?: Extra): void {
  const q = pictureOf(p, extra)
  const at = placeOf(p, tier)
  const [x, y] = [p.x * T + q.dx, (wall(p) ? floorOf(tier).y * T : p.y * T) + q.dy]
  g.save()
  if (sign === 'old') {
    // Only its place: the thing itself is somewhere else already
    const o = wall(p) ? { x, y, w: q.img.width, h: q.img.height } : { x: at.x + 1, y: at.y + 1, w: at.w - 2, h: at.h - 2 }
    hatch(g, o.x, o.y, o.w, o.h); dashes(g, o.x, o.y, o.w, o.h, 'rgba(255,255,255,0.7)', 3, 3)
    g.restore()
    return
  }
  // They breathe a little: what's new and what moves take turns
  g.globalAlpha = m.still ? 0.95 : 0.9 + 0.1 * Math.sin(m.t * 2.6 + (sign === 'new' ? Math.PI : 0))
  if (!wall(p)) frame(g, at.x, at.y, at.w, at.h, sign)
  g.drawImage(ghostOf(q.img, sign), x - 1, y - 1)
  g.restore()
}
/** From the old place to the new one, in dots that wander along, with a point at the end. */
export function drawArrow(g: G, from: Thing, to: Thing, tier: number, m: Moment): void {
  const [a, b] = [placeOf(from, tier), placeOf(to, tier)]
  const [x0, y0, x1, y1] = [a.x + a.w / 2, a.y + a.h / 2, b.x + b.w / 2, b.y + b.h / 2]
  const len = Math.hypot(x1 - x0, y1 - y0)
  if (len < 12) return
  const [ux, uy] = [(x1 - x0) / len, (y1 - y0) / len]
  const off = m.still ? 0 : (m.t * 14) % 8
  for (const back of [true, false]) for (let i = off; i < len - 8; i += 8) r(g, x0 + ux * i - (back ? 2 : 1), y0 + uy * i - (back ? 2 : 1), back ? 5 : 3, back ? 5 : 3, back ? INK : '#ffffff')
  for (const back of [true, false]) for (let i = 0; i < 9; i++) for (let s = -i * 0.7; s <= i * 0.7 + 0.01; s += 0.5) { const [cx, cy] = [x1 - ux * i - uy * s, y1 - uy * i + ux * s]; r(g, cx - (back ? 1 : 0), cy - (back ? 1 : 0), back ? 3 : 1, back ? 3 : 1, back ? INK : '#ffffff') }
}

/**
 * The whole preview over the office as it is now: a veil that pushes today back, the places that get empty, and the new
 * layout. `extra` says whose desk something is. `hot` is the id of what the mouse is on: it gets an arrow from old to new.
 */
export function drawPreview(g: G, c: Changes, tier: number, m: Moment, extra: (p: Thing) => Extra = () => ({}), hot?: string | null): void {
  const f = floorOf(tier)
  r(g, f.x * T, f.y * T - WALL_H, f.w * T, f.h * T + WALL_H, 'rgba(22,26,56,0.5)')
  for (const { from, turned } of c.moved) if (!turned) drawGhost(g, from, tier, 'old', m, extra(from))
  // What it's about shows itself at its old place too, as a shadow
  const hit = hot ? c.moved.find((x) => x.to.id === hot && !x.turned) : null
  if (hit) { const q = pictureOf(hit.from, extra(hit.from)); g.drawImage(ghostOf(q.img, 'old'), hit.from.x * T + q.dx - 1, (wall(hit.from) ? f.y * T : hit.from.y * T) + q.dy - 1) }
  const all: { p: Thing; sign: Sign | 'same'; z: number }[] = [
    ...c.same.map((p) => ({ p: p as Thing, sign: 'same' as const, z: 0 })),
    ...c.moved.map(({ to, turned }) => ({ p: to as Thing, sign: (turned ? 'turned' : 'moved') as Sign, z: 0 })),
    ...c.fresh.map((p) => ({ p: p as Thing, sign: 'new' as Sign, z: 0 }))
  ]
  for (const a of all) a.z = wall(a.p) ? -2 : flat(a.p) ? -1 : a.p.y + sizeOf(a.p).h
  all.sort((a, b) => a.z - b.z)
  for (const { p, sign } of all) {
    if (sign !== 'same') { drawGhost(g, p, tier, sign, m, extra(p)); continue }
    const q = pictureOf(p, extra(p))
    g.drawImage(veiled(q.img), p.x * T + q.dx, (wall(p) ? f.y * T : p.y * T) + q.dy)
  }
  // On top, so that none is hidden behind a palm
  for (const { p, sign } of all) {
    if (sign === 'same') continue
    const q = pictureOf(p, extra(p))
    const top = (wall(p) ? f.y * T : p.y * T) + q.dy
    // A rug's sign goes in its corner, since a table may stand in the middle
    if (flat(p)) drawBadge(g, p.x * T + 8, (p.y + sizeOf(p).h) * T - 8, sign)
    else drawBadge(g, p.x * T + q.dx + q.img.width / 2, Math.max(f.y * T - WALL_H + 5, top - 1), sign)
  }
  if (hit) drawArrow(g, hit.from, hit.to, tier, m)
}

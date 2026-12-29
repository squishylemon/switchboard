/** A worker's desk with their own things on it: small, as it stands in the office, and up close in the desk cam. */
import { PLAIN, type Live, type LookSpec, type Piece, type Screen, type Toy, type Workspace } from '../../../shared/office'
import { C, outline, paint, type Px } from '../room/art'
import { drawText, fit, fontText, textWidth, wrap } from '../room/font'
import type { Backstage } from './backstage'
import { PAGE_ROWS, type Desktop } from './desktop'
import { deviceSize, drawDevice } from './devices'
import { box, oval, WOOD, type Shade } from './furniture'
import { drawTinyLock, roleOf } from './lockscreens'
import { SKIN, TOPS } from './people'
import { disguised, drawTinyRole, headsetOf, KIT, outreachOf, SHORT } from './roleScreens'
import { drawScreen, type Look } from './screens'
import { drawFramed, type SpareApp, type SpareView } from './spareScreens'
import { drawWork, onSmall, programsOf, workView, type WorkApp } from './workScreens'

type G = CanvasRenderingContext2D
type Rect = [number, number, number, number]
const rect = (g: G, x: number, y: number, w: number, h: number, c: string): void => {
  g.fillStyle = c
  g.fillRect(Math.round(x), Math.round(y), w, h)
}

/** A colour, lighter (k > 0) or darker. */
export function tone(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16)
  const f = (v: number) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)).toString(16).padStart(2, '0')
  return `#${f(n >> 16)}${f((n >> 8) & 255)}${f(n & 255)}`
}
const shade = (c: string): Shade => [c, tone(c, 0.35), tone(c, -0.35)]

/* ---------- In the office ---------- */

/** Where the monitors stand on a 48-pixel desk: outer boxes, with y counted up from the desk top. */
const SMALL: Record<Workspace['monitors'], Rect[]> = {
  single: [[13, 17, 22, 16]],
  dual: [[4, 16, 20, 15], [25, 16, 20, 15]],
  stacked: [[13, 15, 22, 14], [13, 29, 22, 13]],
  ultrawide: [[5, 17, 38, 16]],
  portrait: [[4, 16, 23, 15], [29, 21, 14, 20]],
  triple: [[0, 14, 15, 13], [16, 16, 17, 15], [34, 14, 15, 13]],
  laptop: [[14, 13, 20, 13]],
  crt: [[12, 20, 24, 19]]
}

/** Which of their screens is on each monitor, when it isn't in this order: the middle one of three has the newest. */
const ORDER: Partial<Record<Workspace['monitors'], number[]>> = { triple: [1, 0, 2] }

export interface DeskView {
  ws: Workspace
  tint: number
  turn: number
  papers: number
  /** Dark while nobody's in, their lock screen while they're here and not working. */
  state: 'off' | 'rest' | 'on'
  screens: Screen[]
  /** What they're doing, for the programs they make things with. */
  live?: Live
  /** A page lies in front of them. */
  writing: boolean
  /** Their mug is in their hand. */
  drinking?: boolean
  /** What they spend a break with. Never drawn while there's work. */
  spare?: (SpareView & { app: SpareApp }) | null
  /** Weeks they've been here: the plant has grown. */
  weeks?: number
}

const tables = new Map<string, HTMLCanvasElement>()
/** How big the plant on a desk is by now: 0 to 3, after 2, 5 and 10 weeks. It never dies. */
export const grown = (weeks = 0): 0 | 1 | 2 | 3 => (weeks >= 10 ? 3 : weeks >= 5 ? 2 : weeks >= 2 ? 1 : 0)
/** The plants when they've grown, 10 by 16 with the pot at the bottom. */
function taller(px: Px, plant: Workspace['plant'], n: number): void {
  const pot = (c: string, w = 5) => px(5 - Math.ceil(w / 2), 13, w, 3, c)
  if (plant === 'cactus') { const h = 5 + n * 2; px(3, 13 - h, 3, h, '#5f9a52'); px(3, 13 - h, 1, h, '#93cc7c'); px(1, 9 - n, 2, 1, '#5f9a52'); px(1, 7 - n, 1, 2, '#5f9a52'); if (n > 1) { px(6, 10 - n, 2, 1, '#5f9a52'); px(7, 7 - n, 1, 3, '#5f9a52') } if (n > 2) px(4, 12 - h, 1, 1, '#ff8ab8'); pot('#b9603c') }
  else if (plant === 'succulent') { const w = 6 + n; px(5 - (w >> 1), 11, w, 2, '#7ab88a'); px(5 - (w >> 1) + 1, 10 - (n >> 1), w - 2, 1 + (n >> 1), '#a8dcb4'); if (n > 1) { px(4, 7, 1, 3, '#5f9a6a'); px(3, 6, 3, 1, '#ffb0a8') } if (n > 2) { px(1, 12, 1, 3, '#7ab88a'); px(8, 12, 1, 2, '#7ab88a') } pot('#e8e2d4', 4) }
  else if (plant === 'bonsai') { px(5, 8 - n, 1, 5 + n, C.woodD); px(2 - (n > 1 ? 1 : 0), 7 - n * 2, 6 + n, 3, '#4f8f4a'); px(3, 7 - n * 2, 4, 1, '#86c06a'); px(1, 10 - n, 4, 2, '#4f8f4a'); if (n > 1) { px(6, 9 - n, 3, 2, '#4f8f4a'); px(6, 9 - n, 2, 1, '#86c06a') } pot('#3f6ea8', 6) }
  else { for (let i = 0; i <= n; i++) { const [x, y] = [[4, 10 - n * 2], [7, 9 - n], [1, 10 - n], [5, 11 - n * 3]][i]; px(x + 1, y + 2, 1, 11 - y, '#4f8f4a'); px(x, y, 3, 3, i % 2 ? '#f0b0c0' : '#e58a8a'); px(x + 1, y + 1, 1, 1, '#f7d94a') } pot('#f7f3ea', 3) }
}
/** The desk itself: 23 pixels high, the top in its first 10. A plain one has the wood it was bought in. */
function table(tint: number, wide: number, front: boolean, desk: Workspace['desk'] = PLAIN.desk): HTMLCanvasElement {
  const { style } = desk
  const key = `${style === 'plain' ? tint : desk.color} ${style} ${wide} ${front}`
  let c = tables.get(key)
  if (!c) {
    if (tables.size > 200) tables.clear()
    const w = style === 'plain' ? WOOD[tint % WOOD.length] : shade(desk.color)
    const grain = (px: Px) => { for (let i = 0; i < wide / 8; i++) px(3 + ((i * 17) % (wide - 10)), 3 + ((i * 3) % 5), 5, 1, i % 2 ? w[1] : w[2]) }
    tables.set(key, (c = outline(paint(wide, 23, (px) => {
      if (style === 'oak') {
        // Heavy, with a drawer on each side
        const brass = '#e8c060'
        px(1, 11, 14, 12, w[0]); px(wide - 15, 11, 14, 12, w[0]); px(14, 11, 1, 12, w[2]); px(wide - 15, 11, 1, 12, w[1]); px(1, 22, 14, 1, w[2]); px(wide - 15, 22, 14, 1, w[2])
        if (front) { px(15, 11, wide - 30, 9, w[2]); px(4, 14, 8, 6, w[1]); px(5, 15, 6, 4, w[0]); px(wide - 12, 14, 8, 6, w[1]); px(wide - 11, 15, 6, 4, w[0]) } else for (const x of [3, wide - 13]) for (const y of [13, 18]) { px(x, y, 10, 4, w[1]); px(x + 1, y + 1, 9, 3, w[0]); px(x + 4, y + 2, 3, 1, brass) }
        px(0, 0, wide, 9, w[0]); px(0, 0, wide, 1, w[1]); px(0, 9, wide, 2, w[2]); grain(px); px(2, 7, wide - 4, 1, w[2])
      } else if (style === 'glass') {
        const [g1, g2, g3] = [tone(desk.color, 0.45), '#f4fdff', tone(desk.color, -0.1)]
        for (const x of [3, wide - 5]) { px(x, 10, 2, 13, '#c3ccd8'); px(x + 1, 10, 1, 13, '#7d8799') }
        px(5, 19, wide - 10, 1, '#98a3b4')
        px(0, 0, wide, 10, g1); px(0, 0, wide, 1, g2); px(0, 9, wide, 2, g3)
        for (let i = 0; i < 3; i++) for (let y = 1; y < 9; y++) px(8 + i * 15 + (9 - y), y, i === 1 ? 3 : 1, 1, tone(desk.color, 0.75))
      } else if (style === 'steel') {
        for (const x of [1, wide - 4]) { px(x, 10, 3, 13, w[0]); px(x, 10, 1, 13, w[1]); px(x + 2, 10, 1, 13, w[2]) }
        for (let i = 0; i < 9; i++) { px(4 + i * ((wide - 9) / 9), 12 + i, 2, 1, w[2]); px(wide - 6 - i * ((wide - 9) / 9), 12 + i, 2, 1, w[2]) }
        if (!front) { px(wide - 17, 11, 13, 9, w[0]); px(wide - 17, 11, 13, 1, w[1]); px(wide - 13, 14, 5, 1, w[2]) }
        px(0, 0, wide, 10, w[0]); px(0, 0, wide, 1, w[1]); px(0, 9, wide, 2, w[2])
        for (const x of [2, wide - 3]) for (const y of [2, 7]) px(x, y, 1, 1, w[2])
        for (let i = 0; i < 4; i++) px(6 + i * 11, 3 + (i % 2) * 3, 7, 1, w[1])
      } else if (style === 'standing') {
        // Two pillars that go up and down, and the button for it
        for (const x of [8, wide - 13]) { px(x, 10, 5, 6, '#e4e8ee'); px(x + 4, 10, 1, 6, '#9aa3ad'); px(x + 1, 16, 3, 5, '#b7bfcb'); px(x - 4, 21, 13, 2, '#4a4f5c'); px(x - 4, 21, 13, 1, '#7d8799') }
        px(13, 12, wide - 26, 2, '#7d8799')
        px(0, 0, wide, 10, w[0]); px(0, 0, wide, 1, w[1]); px(0, 9, wide, 2, w[2]); grain(px)
        if (!front) { px(wide - 9, 11, 7, 3, '#30333f'); px(wide - 8, 12, 1, 1, '#6cf0c0'); px(wide - 6, 12, 3, 1, '#ffffff') }
      } else if (style === 'gaming') {
        const lit = tone(desk.color, 0.25)
        for (let y = 0; y < 12; y++) { const k = Math.round(Math.abs(6 - y) * 0.8); px(2 + k, 11 + y, 4, 1, '#30333f'); px(wide - 6 - k, 11 + y, 4, 1, '#30333f') }
        px(6, 13, wide - 12, 2, '#24262e'); px(1, 22, 8, 1, '#4a4f5c'); px(wide - 9, 22, 8, 1, '#4a4f5c')
        px(0, 0, wide, 9, '#2b2e39'); px(0, 0, wide, 1, '#4a4f5c'); px(0, 9, wide, 2, desk.color); px(0, 9, wide, 1, lit)
        for (let y = 1; y < 9; y += 2) for (let x = (y >> 1) % 2 ? 1 : 3; x < wide - 1; x += 4) px(x, y, 1, 1, '#363a47')
        px(0, 1, 1, 8, desk.color); px(wide - 1, 1, 1, 8, desk.color); for (let i = 0; i < 6; i++) px(wide - 14 + i, 7 - i, 2, 1, desk.color)
      } else {
        px(2, 10, 3, 13, w[2]); px(wide - 5, 10, 3, 13, w[2])
        if (front) px(5, 11, wide - 10, 9, w[2])
        else { px(5, 11, wide - 10, 3, w[2]); box(px, wide - 17, 11, 13, 11, w); px(wide - 15, 13, 9, 3, w[1]); px(wide - 15, 18, 9, 3, w[1]); px(wide - 12, 14, 3, 1, w[2]); px(wide - 12, 19, 3, 1, w[2]) }
        px(0, 0, wide, 10, w[0]); px(0, 0, wide, 1, w[1]); px(0, 9, wide, 2, w[2])
        grain(px)
      }
    }))))
  }
  return c
}

/** Headsets and controllers: small on the desk in the office, bigger up close. */
const HEADSET = (h: NonNullable<Workspace['headset']>): [number, number, (px: Px) => void] => {
  const [a, l, d] = shade(h.color)
  if (h.style === 'buds') return [10, 7, (px) => { px(0, 2, 10, 5, a); px(1, 1, 8, 1, a); px(1, 1, 8, 1, l); px(0, 4, 10, 1, d); px(2, 0, 2, 3, '#ffffff'); px(6, 0, 2, 3, '#ffffff'); px(3, 2, 1, 1, '#9aa3ad'); px(7, 2, 1, 1, '#9aa3ad') }]
  if (h.style === 'over') return [11, 10, (px) => { px(2, 0, 7, 1, l); px(1, 1, 9, 1, a); px(0, 2, 2, 4, '#30333f'); px(9, 2, 2, 4, '#30333f'); px(0, 5, 3, 5, a); px(8, 5, 3, 5, a); px(0, 5, 1, 5, l); px(10, 5, 1, 5, d); px(3, 6, 1, 3, '#30333f'); px(7, 6, 1, 3, '#30333f') }]
  return [13, 11, (px) => { px(3, 0, 7, 1, '#5b6070'); px(2, 1, 9, 1, '#30333f'); px(1, 2, 2, 4, '#30333f'); px(10, 2, 2, 4, '#30333f'); px(0, 5, 4, 5, '#30333f'); px(9, 5, 4, 5, '#30333f'); px(1, 6, 2, 3, a); px(10, 6, 2, 3, a); px(1, 6, 1, 1, l); px(4, 10, 3, 1, '#5b6070'); px(3, 9, 1, 1, '#5b6070'); px(7, 9, 2, 2, d); px(7, 9, 1, 1, l) }]
}
const CONTROLLER = (k: NonNullable<Workspace['controller']>): [number, number, (px: Px) => void] => {
  const [a, l, d] = shade(k.color)
  if (k.style === 'pad') return [13, 9, (px) => { px(1, 1, 11, 5, a); px(2, 0, 3, 1, d); px(8, 0, 3, 1, d); px(2, 1, 9, 1, l); px(0, 3, 4, 6, a); px(9, 3, 4, 6, a); px(0, 3, 1, 5, l); px(12, 3, 1, 5, d); px(4, 6, 5, 1, d); px(3, 2, 1, 3, '#30333f'); px(2, 3, 3, 1, '#30333f'); px(9, 2, 1, 1, '#f7d94a'); px(8, 3, 1, 1, '#5f9aff'); px(10, 3, 1, 1, '#e5534b'); px(9, 4, 1, 1, '#5fd38a'); px(5, 4, 1, 1, '#30333f'); px(7, 5, 1, 1, '#30333f') }]
  if (k.style === 'retro') return [13, 7, (px) => { px(0, 0, 13, 7, a); px(0, 0, 13, 1, l); px(0, 6, 13, 1, d); px(1, 1, 11, 5, '#30333f'); px(3, 2, 1, 3, '#d5dce3'); px(2, 3, 3, 1, '#d5dce3'); px(6, 4, 2, 1, '#9aa3ad'); px(9, 3, 1, 2, '#e5534b'); px(11, 2, 1, 2, '#e5534b') }]
  return [14, 11, (px) => { px(0, 6, 14, 5, a); px(0, 6, 14, 1, l); px(0, 10, 14, 1, d); px(3, 2, 1, 5, '#d5dce3'); px(2, 0, 3, 3, '#e5534b'); px(2, 0, 1, 1, '#ffb0a0'); for (const [x, y, c] of [[7, 7, '#f7d94a'], [9, 7, '#5fd38a'], [11, 7, '#5f9aff'], [7, 9, '#ffffff'], [9, 9, '#e5534b'], [11, 9, '#c78aff']] as const) px(x, y, 1, 1, c) }]
}
/** Something from the lists above, as wide as it is there, once per design. */
const extra = (what: 'headset' | 'controller', ws: Workspace): HTMLCanvasElement | null => {
  const v = what === 'headset' ? headsetOf(ws) : ws.controller
  return v && small(`${what} ${v.style} ${v.color}`, ...(what === 'headset' ? HEADSET(headsetOf(ws)!) : CONTROLLER(ws.controller!)))
}

const smalls = new Map<string, HTMLCanvasElement>()
/** Small things on a desk, each drawn once per colour. */
function small(key: string, w: number, h: number, fn: (px: Px) => void): HTMLCanvasElement {
  let c = smalls.get(key)
  if (!c) {
    if (smalls.size > 600) smalls.clear()
    smalls.set(key, (c = outline(paint(w, h, fn))))
  }
  return c
}

const TOY: Record<Toy, [number, number, (px: Px) => void]> = {
  duck: [5, 5, (px) => { px(0, 2, 5, 3, '#f7d94a'); px(1, 0, 3, 3, '#f7d94a'); px(3, 1, 2, 1, '#f08a3c'); px(1, 1, 1, 1, '#30303a') }],
  robot: [5, 7, (px) => { px(0, 0, 5, 3, '#9aa3ad'); px(1, 1, 1, 1, '#6cf0c0'); px(3, 1, 1, 1, '#6cf0c0'); px(1, 3, 3, 3, '#c0453c'); px(0, 6, 2, 1, '#6b737d'); px(3, 6, 2, 1, '#6b737d') }],
  dino: [6, 6, (px) => { px(3, 0, 3, 3, '#5f9a52'); px(5, 1, 1, 1, '#30303a'); px(1, 2, 4, 3, '#5f9a52'); px(0, 3, 1, 1, '#5f9a52'); px(1, 5, 1, 1, '#3f7040'); px(4, 5, 1, 1, '#3f7040'); px(2, 1, 1, 1, '#93cc7c') }],
  cube: [4, 4, (px) => { px(0, 0, 4, 4, '#30303a'); px(0, 0, 2, 2, '#e5534b'); px(2, 0, 2, 2, '#f7d94a'); px(0, 2, 2, 2, '#3f8fd0'); px(2, 2, 2, 2, '#4cb782') }],
  plush: [5, 6, (px) => { px(0, 0, 2, 2, '#c9a08a'); px(3, 0, 2, 2, '#c9a08a'); px(0, 1, 5, 3, '#c9a08a'); px(1, 2, 1, 1, '#30303a'); px(3, 2, 1, 1, '#30303a'); px(0, 4, 5, 2, '#b08a74') }],
  photo: [5, 5, (px) => { px(0, 0, 5, 5, '#c79a3e'); px(1, 1, 3, 3, '#a8d8e8'); px(2, 2, 1, 2, '#6d3b22') }],
  headphones: [6, 5, (px) => { px(1, 0, 4, 1, '#30303a'); px(0, 1, 1, 2, '#30303a'); px(5, 1, 1, 2, '#30303a'); px(0, 2, 2, 3, '#e5534b'); px(4, 2, 2, 3, '#e5534b') }],
  globe: [5, 6, (px) => { px(0, 0, 5, 4, '#3f8fc4'); px(1, 0, 2, 2, '#6fb35c'); px(3, 2, 1, 1, '#6fb35c'); px(1, 5, 3, 1, '#8d6420'); px(2, 4, 1, 1, '#8d6420') }],
  rocket: [4, 7, (px) => { px(1, 0, 2, 1, '#e5534b'); px(1, 1, 2, 4, '#e8ecf0'); px(1, 2, 1, 1, '#3f8fd0'); px(0, 4, 1, 2, '#e5534b'); px(3, 4, 1, 2, '#e5534b'); px(1, 6, 2, 1, '#ffb35c') }],
  camera: [6, 5, (px) => { px(0, 1, 6, 4, '#30333f'); px(1, 0, 2, 1, '#30333f'); px(2, 2, 2, 2, '#8fc4dc'); px(5, 1, 1, 1, '#e5534b') }],
  figure: [4, 7, (px) => { px(1, 0, 2, 2, '#f3b98a'); px(1, 0, 2, 1, '#5b3a6b'); px(0, 2, 4, 2, '#7d4f94'); px(1, 4, 2, 2, '#30303a'); px(0, 6, 4, 1, '#f0c75e') }],
  speaker: [4, 6, (px) => { px(0, 0, 4, 6, '#30333f'); px(1, 1, 2, 1, '#9aa3ad'); px(1, 3, 2, 2, '#9aa3ad') }]
}

/** A pile of papers, `n` sheets high, standing on y. Returns the top. */
export function drawPapers(g: G, x: number, y: number, n: number): number {
  const h = Math.min(15, Math.ceil(n * 0.8))
  if (h <= 0) return y
  rect(g, x - 1, y - h - 1, 11, h + 2, C.line)
  for (let i = 0; i < h; i++) rect(g, x + ((i * 7) % 3 === 0 ? -0 : 0), y - 1 - i, 9, 1, i % 2 ? '#fff6dc' : '#dcc79a')
  rect(g, x, y - h, 9, 1, '#ffffff')
  rect(g, x + 2, y - h, 5, 1, '#b9a98c')
  return y - h
}
/** Papers go on the desk, then in a pile beside it, then in more piles. */
export const pileSizes = (n: number): number[] => [Math.min(n, 18), Math.min(Math.max(0, n - 18), 22), Math.min(Math.max(0, n - 40), 26)]

/**
 * The desk top with everything on it; (x, y) is the top-left corner of its tiles. The chair and its owner go in front
 * (turn 0: we see their back) or behind (turn 1).
 */
export function drawDesk(g: G, x: number, y: number, d: DeskView, t: number, now: number, wide = 48): void {
  const { ws } = d
  const turned = d.turn === 1
  const top = turned ? y + 11 : y - 1
  const off = (wide - 48) >> 1
  // Light behind the desk
  if (ws.strip && d.state !== 'off') { g.globalAlpha = 0.35; rect(g, x + 1, top - 5, wide - 2, 4, ws.strip); g.globalAlpha = 0.18; rect(g, x - 1, top - 9, wide + 2, 5, ws.strip); g.globalAlpha = 1 }
  g.drawImage(table(d.tint, wide - 2, turned, ws.desk), x, top - 1)
  // The Marketer and Support have their own programs, and something that shows from afar what they do.
  const role = outreachOf(ws)
  const mine = role && d.state === 'on' ? disguised(role, d.screens, now) : null
  const programs = d.live && d.state === 'on' ? programsOf(roleOf(ws), d.live) : []
  const shows = (i: number) => onSmall(programs, d.live!, ORDER[ws.monitors]?.[i] ?? i, now)
  const look: Look = { editor: ws.editor, colors: [ws.pad.colors[0], ws.keyboard.accent, ws.mouse.accent] }
  const monitors = () => SMALL[ws.monitors].forEach(([mx, up, w, h], i) => {
    const sx = x + off + mx
    // Turned around, they stand at the near edge so their owner's face stays visible.
    const sy = top + 3 - up + (turned ? 9 : 0)
    const crt = ws.monitors === 'crt'
    const c = ws.bezel
    rect(g, sx - 1, sy - 1, w + 2, h + 2, C.line)
    rect(g, sx, sy, w, h, c)
    rect(g, sx, sy, w, 1, tone(c, 0.35))
    rect(g, sx, sy + h - 1, w, 1, tone(c, -0.3))
    if (up - h > 0 && ws.monitors !== 'stacked' && !turned) { rect(g, sx + (w >> 1) - 2, sy + h + 1, 4, up - h, tone(c, -0.4)); rect(g, sx + (w >> 1) - 4, sy + up, 8, 1, C.line) }
    if (turned) {
      // Its back, with a sticker
      rect(g, sx + 3, sy + 3, w - 6, h - 6, tone(c, -0.15))
      rect(g, sx + (w >> 1) - 2, sy + (h >> 1) - 2, 4, 4, i ? ws.mouse.accent : ws.keyboard.accent)
      return
    }
    const p = crt ? 3 : 1
    if (d.state === 'rest') {
      const main = MAIN[ws.monitors] ?? 0
      if (d.spare && i === main) { drawFramed(g, sx + p, sy + p, w - p * 2, h - p * 2 - (crt ? 1 : 0), d.spare.app, d.spare); return }
      drawTinyLock(g, sx + p, sy + p, w - p * 2, h - p * 2 - (crt ? 1 : 0), ws, i === main ? 0 : i < main ? i + 1 : i, t, now)
      rect(g, sx + p, sy + p, w - p * 2, 1, 'rgba(255,255,255,0.12)')
    } else if (mine) drawTinyRole(g, sx + p, sy + p, w - p * 2, h - p * 2 - (crt ? 1 : 0), role!, mine[ORDER[ws.monitors]?.[i] ?? i], t, now)
    else if (programs.length && typeof shows(i) === 'string') drawWork(g, sx + p, sy + p, w - p * 2, h - p * 2 - (crt ? 1 : 0), workView(shows(i) as WorkApp, d.live!, now, false))
    else drawScreen(g, sx + p, sy + p, w - p * 2, h - p * 2 - (crt ? 1 : 0), d.screens[shows(i) as number] ?? d.screens[0] ?? null, look, d.state, t + i * 3, now)
  })
  const put = (img: HTMLCanvasElement, cx: number, base: number) => g.drawImage(img, Math.round(x + off + cx - img.width / 2), Math.round(top + base - img.height + 1))
  const things = () => {
    const l = ws.lamp
    if (l === 'arm') put(small('arm' + ws.mouse.accent, 7, 13, (px) => { px(0, 1, 5, 3, ws.mouse.accent); px(4, 2, 1, 5, '#6b737d'); px(5, 6, 1, 5, '#6b737d'); px(3, 11, 4, 2, '#4a4f5c'); px(0, 4, 5, 1, '#fff2a8') }), 4, 5)
    else if (l === 'lava') { put(small('lava', 5, 12, (px) => { px(1, 0, 3, 1, '#9aa3ad'); px(1, 1, 3, 8, '#7d4f94'); px(0, 9, 5, 3, '#9aa3ad') }), 4, 5); const k = Math.floor(t * 1.2) % 5; rect(g, x + off + 3, top - 1 - k, 2, 2, '#ff7ab8') }
    else if (l === 'moon') put(small('moon', 7, 9, (px) => { oval(px, 3.5, 3, 3.5, 3, '#fff2c4'); px(4, 1, 1, 2, '#e8cf96'); px(2, 4, 1, 1, '#e8cf96'); px(2, 7, 3, 2, C.woodD) }), 4, 5)
    else if (l === 'banker') put(small('banker', 8, 10, (px) => { px(0, 0, 8, 4, '#3f8f6a'); px(0, 0, 8, 1, '#7cc79f'); px(1, 4, 6, 1, '#fff2a8'); px(3, 5, 1, 4, '#c79a3e'); px(1, 8, 6, 2, '#c79a3e') }), 5, 5)
    const p = ws.plant
    const up = grown(d.weeks)
    if (p !== 'none' && up) put(small(`${p} ${up}`, 10, 16, (px) => taller(px, p, up)), 44, 4)
    else if (p === 'cactus') put(small('p1', 5, 8, (px) => { px(1, 0, 3, 5, '#5f9a52'); px(1, 0, 1, 5, '#93cc7c'); px(0, 5, 5, 3, '#b9603c') }), 44, 4)
    else if (p === 'succulent') put(small('p2', 6, 6, (px) => { px(0, 1, 6, 2, '#7ab88a'); px(1, 0, 4, 1, '#a8dcb4'); px(1, 3, 4, 3, '#e8e2d4') }), 44, 4)
    else if (p === 'bonsai') put(small('p3', 8, 9, (px) => { px(1, 0, 6, 3, '#4f8f4a'); px(0, 2, 4, 2, '#4f8f4a'); px(1, 0, 4, 1, '#86c06a'); px(4, 3, 1, 3, C.woodD); px(1, 6, 6, 3, '#3f6ea8') }), 43, 4)
    else if (p === 'flower') put(small('p4', 5, 9, (px) => { px(1, 0, 3, 3, '#e58a8a'); px(2, 1, 1, 1, '#f7d94a'); px(2, 3, 1, 3, '#4f8f4a'); px(1, 6, 3, 3, '#f7f3ea') }), 44, 4)
    ws.toys.slice(0, 4).forEach((k, i) => { const [w, h, fn] = TOY[k]; put(small('t' + k, w, h, fn), [38, 11, 31, 18][i], i % 2 ? 4 : 5) })
  }
  if (role) put(small(`kit ${role} ${d.state === 'on'}`, ...KIT[role](d.state === 'on')), 40, turned ? 3 : 2)
  if (!turned) monitors()
  things()
  // The keyboard, the pad with the mouse, the mug where its owner's head doesn't hide it
  const kb = ws.keyboard
  const kw = kb.size === 'full' ? 15 : kb.size === 'compact' ? 12 : kb.size === 'split' ? 14 : 9
  if (ws.monitors !== 'laptop' || turned) {
    rect(g, x + off + 24 - (kw >> 1) - 1, top + 3, kw + 2, 6, C.line)
    rect(g, x + off + 24 - (kw >> 1), top + 4, kw, 4, kb.case)
    rect(g, x + off + 25 - (kw >> 1), top + 5, kw - 2, 2, kb.keys)
    if (kb.size === 'split') rect(g, x + off + 23, top + 4, 2, 4, C.line)
    if (kb.glow && d.state !== 'off') { g.globalAlpha = 0.45; rect(g, x + off + 24 - (kw >> 1), top + 7, kw, 1, kb.glow); g.globalAlpha = 1 }
  } else { rect(g, x + off + 13, top + 2, 22, 6, C.line); rect(g, x + off + 14, top + 3, 20, 4, ws.bezel); rect(g, x + off + 16, top + 4, 16, 2, kb.keys) }
  const pad = ws.pad
  const pw = pad.wide ? 13 : 9
  rect(g, x + off + 33, top + 2, pw, 7, pad.colors[0])
  rect(g, x + off + 34, top + 4, pw - 2, 1, pad.colors[1])
  rect(g, x + off + 34, top + 6, pw - 4, 1, pad.colors[2])
  rect(g, x + off + 37, top + 4, 3, 3, ws.mouse.color)
  rect(g, x + off + 38, top + 4, 1, 1, ws.mouse.accent)
  if (!d.drinking) put(small('mug' + ws.mug, 4, 4, (px) => { px(0, 0, 3, 4, ws.mug); px(0, 0, 3, 1, '#4b2517'); px(3, 1, 1, 2, ws.mug) }), 45, 9)
  // Headphones hang from the edge; earbuds lie in their case. The controller is beside the papers.
  const worn = headsetOf(ws)
  const hung = worn && worn.style !== 'buds' && extra('headset', ws)
  if (hung) { rect(g, x + off + 41, top + 10, 1, 2, '#30333f'); g.drawImage(hung, x + off + 41 - (hung.width >> 1), top + 11) }
  else if (ws.headset) put(small('buds' + ws.headset.color, 4, 3, (px) => { px(0, 0, 4, 3, ws.headset!.color); px(0, 0, 4, 1, tone(ws.headset!.color, 0.4)); px(1, 1, 1, 1, '#ffffff'); px(3, 1, 1, 1, '#ffffff') }), 27, 1)
  const k = ws.controller
  if (k) put(small(`${k.style} ${k.color}`, 7, 5, (px) => {
    const [a, l, dd] = shade(k.color)
    if (k.style === 'stick') { px(0, 3, 7, 2, a); px(0, 3, 7, 1, l); px(1, 1, 1, 2, '#d5dce3'); px(1, 0, 2, 2, '#e5534b'); px(4, 4, 1, 1, '#f7d94a'); px(6, 4, 1, 1, '#5fd38a') }
    else if (k.style === 'retro') { px(0, 2, 7, 3, a); px(0, 2, 7, 1, l); px(1, 3, 2, 1, '#30333f'); px(5, 3, 1, 1, '#e5534b') }
    else { px(1, 1, 5, 2, a); px(1, 1, 5, 1, l); px(0, 2, 2, 3, a); px(5, 2, 2, 3, dd); px(1, 2, 1, 1, '#30333f'); px(5, 2, 1, 1, '#f7d94a') }
  }), d.papers ? 13 : 9, 9)
  if (d.writing) { rect(g, x + off + 27, top + 2, 7, 7, '#fff6dc'); rect(g, x + off + 28, top + 4, 4, 1, '#8c7b5b') }
  drawPapers(g, x + off + 1, top + 9, pileSizes(d.papers)[0])
  if (turned) monitors()
}

const chairs = new Map<string, HTMLCanvasElement>()
/** Wheels on five feet. */
const feet = (px: Px, y: number) => { px(7, y - 3, 2, 3, '#4a4f5c'); px(2, y, 12, 2, '#30303a'); px(1, y + 2, 3, 2, '#1c1e27'); px(12, y + 2, 3, 2, '#1c1e27'); px(7, y + 2, 2, 2, '#1c1e27') }
/**
 * A chair with (cx, y) the middle of its feet: seen from behind, or from the front with the seat towards us. Sitting
 * people go in front of it from the other side. With only a colour it's an ordinary office chair.
 */
export function drawChair(g: G, cx: number, y: number, chair: string | Workspace['chair'], back: boolean): void {
  const { style, color } = typeof chair === 'string' ? { style: 'basic' as const, color: chair } : chair
  const key = `${style} ${color} ${back}`
  let c = chairs.get(key)
  if (!c) {
    if (chairs.size > 200) chairs.clear()
    const [a, l, d] = shade(color)
    chairs.set(key, (c = outline(paint(16, back ? 16 : 24, (px) => {
      if (style === 'stool') {
        const o = back ? 0 : 8
        px(3, 2 + o, 10, 4, a); px(4, 1 + o, 8, 1, l); px(3, 2 + o, 1, 3, l); px(3, 5 + o, 10, 1, d); px(4, 6 + o, 2, 10, '#8f5330'); px(10, 6 + o, 2, 10, '#8f5330'); px(4, 11 + o, 8, 1, '#6b3a22'); px(4, 6 + o, 1, 10, '#cf8f54')
      } else if (style === 'ball') {
        const cy = back ? 8 : 16
        oval(px, 8, cy, 8, 7.5, a); oval(px, 7, cy - 1, 6, 5.5, tone(color, 0.12)); px(4, cy - 5, 4, 1, l); px(3, cy - 4, 2, 2, l); px(1, cy + 2, 14, 1, d); px(2, cy - 2, 12, 1, d); px(4, cy + 6, 8, 1, d)
      } else if (style === 'mesh') {
        // You can see through it
        const net = (x: number, y0: number, w: number, h: number) => { for (let j = 0; j < h; j++) for (let i = j % 2; i < w; i += 2) px(x + i, y0 + j, 1, 1, a) }
        if (back) { net(4, 1, 8, 7); px(3, 0, 10, 1, l); px(3, 0, 1, 9, a); px(12, 0, 1, 9, d); px(3, 8, 10, 1, d); px(7, 1, 2, 8, '#4a4f5c'); px(5, 5, 6, 1, '#4a4f5c'); px(1, 5, 2, 1, '#30303a'); px(13, 5, 2, 1, '#30303a'); feet(px, 12) } else { net(3, 1, 10, 11); px(2, 0, 12, 1, l); px(2, 0, 1, 13, a); px(13, 0, 1, 13, d); px(2, 12, 12, 1, d); px(0, 9, 2, 1, '#30303a'); px(14, 9, 2, 1, '#30303a'); px(1, 14, 14, 3, a); px(1, 14, 14, 1, l); px(1, 16, 14, 1, d); feet(px, 20) }
      } else if (style === 'leather') {
        // High, soft and buttoned
        const gold = '#e8c060'
        if (back) { px(2, 1, 12, 9, a); px(3, 0, 10, 1, l); px(2, 1, 1, 8, l); px(13, 1, 1, 8, d); px(2, 9, 12, 1, d); px(0, 5, 2, 5, a); px(14, 5, 2, 5, d); for (const [x, y2] of [[5, 3], [10, 3], [7, 6]]) px(x, y2, 1, 1, d); feet(px, 12); px(2, 12, 12, 1, gold) } else { px(1, 1, 14, 12, a); px(2, 0, 12, 1, l); px(1, 1, 1, 11, l); px(14, 1, 1, 11, d); for (const [x, y2] of [[4, 3], [8, 3], [12, 3], [6, 6], [10, 6], [4, 9], [8, 9], [12, 9]]) { px(x, y2, 1, 1, d); px(x - 1, y2 - 1, 1, 1, l) } px(0, 9, 3, 6, a); px(0, 9, 3, 1, l); px(13, 9, 3, 6, a); px(13, 9, 3, 1, l); px(2, 13, 12, 4, l); px(2, 14, 12, 3, a); px(2, 16, 12, 1, d); feet(px, 20); px(2, 20, 12, 1, gold) }
      } else if (style === 'gaming') {
        const k = '#262933'
        if (back) { px(3, 0, 10, 10, k); px(2, 2, 2, 6, a); px(12, 2, 2, 6, a); px(5, 0, 6, 1, '#4a4f5c'); px(5, 2, 2, 1, a); px(9, 2, 2, 1, a); px(7, 4, 2, 5, a); px(7, 4, 1, 5, l); px(1, 7, 2, 2, '#30303a'); px(13, 7, 2, 2, '#30303a'); feet(px, 12); px(3, 12, 10, 1, a) } else { px(3, 0, 10, 13, k); px(1, 2, 3, 9, a); px(12, 2, 3, 9, a); px(1, 2, 1, 9, l); px(14, 2, 1, 9, d); px(5, 1, 6, 3, a); px(5, 1, 6, 1, l); px(7, 5, 2, 7, a); px(5, 9, 6, 3, l); px(5, 11, 6, 1, a); px(1, 13, 14, 4, a); px(4, 13, 8, 4, k); px(1, 13, 14, 1, l); px(1, 16, 14, 1, d); feet(px, 20); px(3, 20, 10, 1, a) }
      } else if (back) { px(3, 0, 10, 9, a); px(4, 0, 8, 1, l); px(3, 0, 1, 8, l); px(12, 1, 1, 8, d); px(3, 8, 10, 1, d); px(5, 2, 6, 4, d); px(1, 6, 2, 3, '#30303a'); px(13, 6, 2, 3, '#30303a'); px(7, 9, 2, 3, '#4a4f5c'); px(2, 12, 12, 2, '#30303a'); px(1, 14, 3, 2, '#1c1e27'); px(12, 14, 3, 2, '#1c1e27'); px(7, 14, 2, 2, '#1c1e27') }
      else { px(2, 0, 12, 13, a); px(3, 0, 10, 1, l); px(13, 1, 1, 12, d); px(1, 13, 14, 4, l); px(1, 16, 14, 1, d); px(7, 17, 2, 3, '#4a4f5c'); px(2, 20, 12, 2, '#30303a'); px(1, 22, 3, 2, '#1c1e27'); px(12, 22, 3, 2, '#1c1e27') }
    }))))
  }
  g.drawImage(c, Math.round(cx) - (c.width >> 1), Math.round(y) - c.height + 1)
}

/* ---------- One piece at a time, for the shops ---------- */

/** The smallest picture around everything that was drawn. */
function trim(c: HTMLCanvasElement): HTMLCanvasElement {
  const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
  let [x0, y0, x1, y1] = [c.width, c.height, -1, -1]
  for (let i = 3; i < d.length; i += 4) if (d[i]) { const x = (i >> 2) % c.width; const y = Math.floor((i >> 2) / c.width); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
  if (x1 < 0) return paint(1, 1, () => {})
  return paint(x1 - x0 + 1, y1 - y0 + 1, (_, g) => g.drawImage(c, -x0, -y0))
}

/** A picture of one piece the way a workspace has it, at most 90 by 56 pixels. Empty when there's none. */
export function drawPiece(p: Piece, ws: Workspace): HTMLCanvasElement {
  const bare: Workspace = { ...PLAIN, bezel: ws.bezel, editor: ws.editor, mouse: ws.mouse }
  if (p === 'desk') return table(0, 46, false, ws.desk)
  if (p === 'chair') return trim(paint(24, 30, (_, g) => drawChair(g, 12, 27, ws.chair, false)))
  if (p === 'headset' || p === 'controller') return (ws[p] && extra(p, ws)) ?? paint(1, 1, () => {})
  if (p === 'toys') return trim(paint(60, 26, (_, g) => ws.toys.forEach((k, i) => { const [w, h, fn] = TOY[k]; const img = small('t' + k, w, h, fn); g.drawImage(img, 2 + (i % 6) * 9, 11 + (i > 5 ? 12 : 0) - img.height) })))
  if (p === 'strip') return ws.strip ? paint(60, 22, (px) => { px(0, 0, 60, 22, '#2b2430'); for (let i = 0; i < 9; i++) { px(4 + i, 11 - i, 52 - i * 2, 1, ws.strip! + ['ff', 'aa', '88', '66', '55', '44', '33', '22', '11'][i]) } px(3, 12, 54, 3, tone(ws.strip!, 0.5)); px(3, 15, 54, 1, ws.strip!) }) : paint(1, 1, () => {})
  if (p === 'monitors') return trim(paint(60, 50, (px, g) => {
    const big = ws.monitors === 'crt' ? 2 : 1
    const y1 = 46
    for (const [x, up, w, h] of SMALL[ws.monitors]) {
      const [a, l, d] = shade(ws.bezel)
      const [X, Y] = [x + 6, y1 - up]
      if (up - h > 0 && ws.monitors !== 'laptop' && !(ws.monitors === 'stacked' && up > 20)) { px(X + (w >> 1) - 2, Y + h, 4, up - h + 1, d); px(X + (w >> 1) - 5, y1, 10, 2, C.line) }
      px(X - 1, Y - 1, w + 2, h + 2, C.line); px(X, Y, w, h, a); px(X, Y, w, 1, l); px(X, Y + h - 1, w, 1, d)
      px(X + big, Y + big, w - big * 2, h - big * 2, ws.editor[0])
      for (let i = 0; i < (h - big * 2 - 2) / 2; i++) { const o = (i % 3) * 2; px(X + big + 1 + o, Y + big + 1 + i * 2, Math.max(2, Math.min(w - big * 2 - 2 - o, 4 + ((i * 5 + x) % 7))), 1, ws.editor[2 + ((i + x) % 3)]) }
    }
    if (ws.monitors === 'laptop') { px(17, y1, 26, 4, C.line); px(18, y1, 24, 3, ws.bezel); px(20, y1 + 1, 20, 1, ws.keyboard.keys) }
    void g
  }))
  if (p === 'keyboard') {
    const k = ws.keyboard
    const rows = ROWS[k.size]
    const u = k.size === 'tiny' ? 5 : k.size === 'compact' ? 4 : 3
    return trim(paint(90, 30, (px) => {
      const len = (r: string) => [...r].reduce((n, c) => n + (c === ' ' ? 0.5 : Number(c)), 0) * u
      const wide = Math.max(...rows.map(len))
      const h = rows.length * 4 + 3
      const plate = (x: number, w: number) => { if (k.glow) px(x - 2, 2, w + 4, h + 4, k.glow + '66'); px(x - 1, 3, w + 2, h + 2, C.line); px(x, 4, w, h, k.case); px(x, 4, w, 1, tone(k.case, 0.4)); px(x, 3 + h, w, 1, tone(k.case, -0.4)) }
      const half = Math.round(wide / 2)
      if (k.size === 'split') { plate(4, half - 2); plate(8 + half, half - 1) } else plate(4, Math.round(wide) + 3)
      rows.forEach((row, j) => { let x = 6 + (wide - len(row)) / 2; let i = 0; for (const c of row) { const w = (c === ' ' ? 0.5 : Number(c)) * u; if (c !== ' ') { const col = !i || Number(c) > 1 && i % 3 !== 1 ? k.accent : k.keys; px(Math.round(x), 6 + j * 4, w - 1, 3, col); px(Math.round(x), 8 + j * 4, w - 1, 1, k.glow ?? tone(col, -0.35)); i++ } x += w } })
    }))
  }
  // The rest is taken from the close-up.
  return trim(paint(CAM_W, CAM_H, (px, g) => {
    if (p === 'pad') { g.beginPath(); g.rect(184, 119, 64, 56); g.clip(); drawPad(px, { ...ws, pad: { ...ws.pad, wide: false } }) }
    else if (p === 'mouse') mouse(g, ws, 100, 60)
    else if (p === 'mug') drawMug(g, ws.mug, mugAt(0, 0))
    else if (p === 'lamp') { drawPlantAndLamp(px, { ...bare, lamp: ws.lamp }); if (ws.lamp === 'lava') [[17, 88, 6], [15, 98, 5], [20, 104, 4]].forEach(([x, y, w]) => px(x, y, w, 5, '#ff7ab8')) }
    else drawPlantAndLamp(px, { ...bare, plant: ws.plant })
  }))
}

/* ---------- The desk cam ---------- */

export const CAM_W = 300
export const CAM_H = 186
const EDGE = 104

const LARGE: Record<Workspace['monitors'], Rect[]> = {
  single: [[80, 8, 140, 84]],
  dual: [[14, 14, 134, 78], [152, 14, 134, 78]],
  stacked: [[84, 50, 132, 48], [84, 1, 132, 48]],
  ultrawide: [[34, 14, 232, 78]],
  portrait: [[24, 18, 150, 74], [184, 2, 78, 92]],
  triple: [[2, 24, 88, 66], [94, 12, 112, 78], [210, 24, 88, 66]],
  laptop: [[82, 22, 136, 82]],
  crt: [[84, 2, 132, 92]]
}

export interface Cam {
  ws: Workspace
  look: LookSpec
  tint: number
  papers: number
  live: Live
  seated: boolean
  /** Has nothing to do, but plays about with the mouse. */
  playing: boolean
  state: 'off' | 'rest' | 'on'
  wall: [string, string]
  /** Their computer, which remembers its windows between frames. */
  desktop: Desktop
  /** Nothing moves by itself. */
  still: boolean
  /** The manager's: what's on their monitor when there's no work. */
  office?: Backstage
  /** What they spend a break with, on their main monitor. */
  spare?: DeskView['spare']
}

/** The wall goes on a little above the picture, for when they lean back. */
const LEAN = 6

/** The desk top up close, in what it's made of. */
function deskTop(px: Px, desk: Workspace['desk'], w: Shade): void {
  const H = CAM_H - EDGE
  const { style, color } = desk
  if (style === 'glass') {
    const c = tone(color, 0.45)
    px(0, EDGE, CAM_W, H, c); px(0, EDGE, CAM_W, 2, '#f4fdff'); px(0, EDGE + 2, CAM_W, 2, tone(color, -0.1))
    for (const [x, k] of [[40, 22], [70, 5], [190, 34], [232, 6]]) for (let y = 4; y < H; y++) px(x + Math.round((H - y) * 0.8), EDGE + y, k, 1, 'rgba(255,255,255,0.28)')
    return
  }
  if (style === 'steel') {
    px(0, EDGE, CAM_W, H, w[0]); px(0, EDGE, CAM_W, 1, w[1]); px(0, EDGE + 1, CAM_W, 2, w[2])
    for (let i = 0; i < 130; i++) px((i * 61) % CAM_W, EDGE + 4 + ((i * 23) % (H - 5)), 20 + ((i * 11) % 34), 1, i % 2 ? w[1] + '44' : w[2] + '33')
    for (const x of [6, CAM_W - 10]) for (const y of [EDGE + 8, CAM_H - 10]) { px(x, y, 4, 4, w[2]); px(x, y, 3, 1, w[1]) }
    return
  }
  if (style === 'gaming') {
    px(0, EDGE, CAM_W, H, '#23252f'); px(0, EDGE, CAM_W, 1, tone(color, 0.5)); px(0, EDGE + 1, CAM_W, 2, color)
    for (let y = EDGE + 5; y < CAM_H; y += 4) for (let x = (((y - EDGE - 5) / 4) % 2) * 4; x < CAM_W; x += 8) { px(x, y, 3, 2, '#2d303c'); px(x + 4, y, 3, 1, '#1b1d25') }
    for (let i = 0; i < 34; i++) { px(CAM_W - 36 + i, EDGE + 38 - i, 5, 1, color); px(CAM_W - 24 + i, EDGE + 38 - i, 2, 1, color) }
    return
  }
  px(0, EDGE, CAM_W, H, w[0])
  px(0, EDGE, CAM_W, 1, w[1]); px(0, EDGE + 1, CAM_W, 2, 'rgba(0,0,0,0.12)')
  for (let y = EDGE + 14; y < CAM_H; y += 18) px(0, y, CAM_W, 1, 'rgba(60,25,10,0.16)')
  for (let i = 0; i < 90; i++) px((i * 53) % CAM_W, EDGE + 4 + ((i * 29) % (H - 6)), 8 + ((i * 7) % 16), 1, i % 2 ? w[1] + '88' : w[2] + '88')
  // Oak has knots
  if (style === 'oak') for (const [x, y] of [[58, 60], [170, 12], [282, 66]]) for (const [r, c] of [[7, w[2]], [6, w[0]], [4, w[2]], [2, w[0]]] as const) oval(px, x, EDGE + y, r * 1.6, r * 0.7, c)
}

/** Where the ring light or the speech bubble stands when the monitors leave no room beside them. */
const BESIDE: Partial<Record<Workspace['monitors'], number>> = { dual: 168, ultrawide: 192, portrait: 184, triple: 194 }

/** Everything that doesn't move, painted once per design. */
function backdrop(c: Cam, devices: boolean): HTMLCanvasElement {
  const { ws } = c
  const w = ws.desk.style === 'plain' ? WOOD[c.tint % WOOD.length] : shade(ws.desk.color)
  return paint(CAM_W, CAM_H + LEAN, (px, g) => {
    g.translate(0, LEAN)
    px(0, -LEAN, CAM_W, EDGE + LEAN, c.wall[0])
    for (let x = 0; x < CAM_W; x += 24) px(x, -LEAN, 12, EDGE + LEAN, c.wall[1])
    if (ws.strip) {
      const gr = g.createLinearGradient(0, EDGE, 0, 20)
      gr.addColorStop(0, ws.strip + 'cc'); gr.addColorStop(1, ws.strip + '00')
      g.fillStyle = gr
      g.fillRect(0, 0, CAM_W, EDGE)
      px(0, EDGE - 2, CAM_W, 2, tone(ws.strip, 0.5))
    }
    deskTop(px, ws.desk, w)
    // Monitors with stands and bezels; their screens are drawn live
    for (const [x, y, mw, mh] of LARGE[ws.monitors]) {
      const [a, l, d] = shade(ws.bezel)
      const stand = ws.monitors !== 'laptop' && !(ws.monitors === 'stacked' && y < 20)
      if (stand) { px(x + (mw >> 1) - 9, y + mh, 18, Math.max(4, EDGE + 6 - y - mh), C.line); px(x + (mw >> 1) - 8, y + mh, 16, Math.max(3, EDGE + 5 - y - mh), d); px(x + (mw >> 1) - 24, EDGE + 5, 48, 7, C.line); px(x + (mw >> 1) - 23, EDGE + 6, 46, 5, a); px(x + (mw >> 1) - 23, EDGE + 6, 46, 1, l) }
      px(x - 1, y - 1, mw + 2, mh + 2, C.line); px(x, y, mw, mh, a); px(x, y, mw, 1, l); px(x, y + 1, 1, mh - 1, l); px(x, y + mh - 1, mw, 1, d); px(x + mw - 1, y + 1, 1, mh - 1, d)
      px(x + mw - 7, y + mh - 3, 3, 1, '#6cf0c0')
      if (ws.monitors === 'crt') { px(x + 6, y + mh - 9, 24, 1, d); px(x + mw - 22, y + mh - 9, 4, 4, d) }
    }
    if (ws.monitors === 'laptop') { const [a, l, d] = shade(ws.bezel); px(68, EDGE, 164, 46, C.line); px(69, EDGE, 162, 45, a); px(69, EDGE, 162, 2, l); px(69, EDGE + 43, 162, 2, d); px(126, EDGE + 32, 48, 11, d); px(127, EDGE + 33, 46, 9, l) }
    const role = outreachOf(ws)
    if (role) {
      const kit = KIT[role](c.state === 'on')
      const wide = BESIDE[ws.monitors]
      if (!wide) twice(px, kit, 244, EDGE + 6, 3)
      drawPad(px, ws)
      if (wide) twice(px, SHORT(kit), wide, EDGE + 22)
    } else drawPad(px, ws)
    drawPlantAndLamp(px, ws)
    // Devices take the place of the toys in front
    ws.toys.slice(0, devices ? 2 : 4).forEach((k, i) => bigToy(px, k, [38, 262, 66, 238][i], [EDGE + 12, EDGE + 14, EDGE + 7, EDGE + 7][i]))
    const headset = headsetOf(ws)
    if (headset) twice(px, HEADSET(headset), role !== 'support' ? 26 : ws.controller ? 66 : 274, role !== 'support' || ws.controller ? EDGE + 48 : CAM_H - 3) // Support's is never under the papers
    if (ws.controller) twice(px, CONTROLLER(ws.controller), 278, CAM_H - 5)
    keyboard(px, g, ws)
  })
}

/** Their motto on a sticky note, hanging from a monitor. */
function note(g: G, ws: Workspace): void {
  if (!ws.motto) return
  const [, my, , mh] = LARGE[ws.monitors][0]
  const [x, y] = ws.monitors === 'laptop' ? [34, 34] : [ws.monitors === 'dual' ? 107 : ws.monitors === 'portrait' ? 128 : 82, my + mh - 5]
  rect(g, x + 1, y + 2, 41, 33, 'rgba(0,0,0,0.25)')
  rect(g, x, y, 41, 33, '#fff2a8')
  rect(g, x, y, 41, 4, '#f0dc78')
  rect(g, x + 35, y + 29, 6, 4, '#e8d06a')
  wrap(fontText(ws.motto), 37, 3).forEach((s, i) => drawText(g, s, x + 3, y + 5 + i * 9, '#5b3320'))
}

function drawPad(px: Px, ws: Workspace): void {
  const p = ws.pad
  const x = p.wide ? 52 : 186
  const y = 122
  const w = p.wide ? 188 : 58
  const h = p.wide ? 58 : 52
  px(x - 1, y, w + 2, h + 2, 'rgba(40,20,10,0.35)')
  px(x, y - 1, w, h + 2, C.line); px(x - 1, y, w + 2, h, C.line); px(x, y, w, h, p.colors[0])
  const [, b, c] = p.colors
  if (p.pattern === 'stripes') for (let i = 0; i < w; i += 12) { px(x + i, y, Math.min(5, w - i), h, b); px(x + i + 5, y, Math.min(1, Math.max(0, w - i - 5)), h, c) }
  else if (p.pattern === 'checker') for (let j = 0; j < h; j += 7) for (let i = (j / 7) % 2 ? 7 : 0; i < w; i += 14) px(x + i, y + j, Math.min(7, w - i), Math.min(7, h - j), b)
  else if (p.pattern === 'waves') for (let i = 0; i < w; i++) for (let k = 0; k < 4; k++) px(x + i, y + 8 + k * 13 + Math.round(3 * Math.sin((i + k * 5) / 5)), 1, 3, k % 2 ? c : b)
  else if (p.pattern === 'dots') for (let j = 4; j < h - 2; j += 8) for (let i = 4 + ((j - 4) % 16 ? 5 : 0); i < w - 2; i += 10) px(x + i, y + j, 3, 3, (i + j) % 3 ? b : c)
  else if (p.pattern === 'sunset') { px(x, y + (h >> 1), w, h >> 1, b); const cx = x + (w >> 1); for (let r = -16; r < 0; r++) { const k = Math.floor(16 * Math.sqrt(1 - (r * r) / 256)); if (r % 4) px(cx - k, y + (h >> 1) + r, k * 2, 1, c) } for (let j = 4; j < h >> 1; j += 5) px(x, y + (h >> 1) + j, w, 1, p.colors[0]) }
  else if (p.pattern === 'art' && p.art) {
    // Their own drawing, as big as it fits, repeated on a wide pad
    const k = Math.max(1, Math.floor(Math.min((p.wide ? 80 : w - 4) / 16, (h - 4) / 8)))
    const n = p.wide ? 2 : 1
    for (let m = 0; m < n; m++) {
      const ox = x + Math.round((w / n) * (m + 0.5)) - 8 * k
      const oy = y + (h >> 1) - 4 * k
      p.art.forEach((row, j) => [...row].forEach((d, i) => d !== '0' && px(ox + i * k, oy + j * k, k, k, p.colors[Number(d)])))
    }
  }
  px(x, y, w, 1, 'rgba(255,255,255,0.22)')
}

/** Rows of keys: how many units each key is wide. */
const ROWS = {
  full: ['11111111111111 111', '11111111111112 111', '2111111111112 111', '31111111111 1 1', '2 26 2 111'], compact: ['11111111111112', '11111111111112', '2111111111112', '3111111111121', '2 26 2 11'],
  split: ['111111     111111', '111111     111111', '111111     111111', '211111     111112', ' 1123     3211 '], tiny: ['1111111111', '1111111111', '1111111111', '12 4 21']
}

/** Boxes of every key, for the paint and for the ones being pressed. */
export function keyBoxes(ws: Workspace): Rect[] {
  const lap = ws.monitors === 'laptop'
  const size = lap ? 'compact' : ws.keyboard.size
  const rows = ROWS[size]
  const u = size === 'tiny' ? 9 : size === 'full' ? 7 : 8
  const wide = Math.max(...rows.map((r) => [...r].reduce((n, c) => n + (c === ' ' ? 0.5 : Number(c)), 0))) * u
  const x0 = Math.round(150 - wide / 2) - (lap ? 0 : 14)
  const out: Rect[] = []
  rows.forEach((row, j) => {
    const total = [...row].reduce((n, c) => n + (c === ' ' ? 0.5 : Number(c)), 0) * u
    let x = x0 + (size === 'split' || size === 'tiny' ? Math.round((wide - total) / 2) : 0)
    for (const c of row) {
      if (c !== ' ') out.push([Math.round(x), (lap ? EDGE + 4 : 134) + j * (lap ? 5 : 8), Number(c) * u - 1, lap ? 4 : 7])
      x += (c === ' ' ? 0.5 : Number(c)) * u
    }
  })
  return out
}

function keyboard(px: Px, g: G, ws: Workspace): void {
  const k = ws.keyboard
  const keys = keyBoxes(ws)
  const x = Math.min(...keys.map((b) => b[0]))
  const right = Math.max(...keys.map((b) => b[0] + b[2]))
  const y = keys[0][1]
  const bottom = Math.max(...keys.map((b) => b[1] + b[3]))
  const lap = ws.monitors === 'laptop'
  if (!lap) {
    if (k.glow) { g.fillStyle = k.glow + '44'; g.fillRect(x - 10, y - 8, right - x + 20, bottom - y + 18); g.fillStyle = k.glow + '55'; g.fillRect(x - 7, y - 6, right - x + 14, bottom - y + 13) }
    const plate = (a: number, b: number) => { px(a - 5, y - 5, b - a + 10, bottom - y + 11, 'rgba(40,20,10,0.35)'); px(a - 5, y - 6, b - a + 10, bottom - y + 11, C.line); px(a - 4, y - 5, b - a + 8, bottom - y + 9, k.case); px(a - 4, y - 5, b - a + 8, 1, tone(k.case, 0.4)); px(a - 4, bottom + 3, b - a + 8, 1, tone(k.case, -0.4)) }
    if (k.size === 'split') { const m = (x + right) / 2; plate(x, Math.max(...keys.filter((b) => b[0] < m).map((b) => b[0] + b[2]))); plate(Math.min(...keys.filter((b) => b[0] > m).map((b) => b[0])), right) } else plate(x, right)
  }
  keys.forEach(([a, b, w, h], i) => {
    const special = i === 0 || w > (lap ? 8 : 9) && i % 3 !== 1 || i === keys.length - 1
    const c = special ? k.accent : k.keys
    px(a, b, w, h, tone(c, -0.35)); px(a, b, w, h - (lap ? 1 : 2), c); px(a, b, w, 1, tone(c, 0.35))
    if (k.glow) px(a, b + h - 1, w, 1, k.glow)
    else if (!special && !lap) px(a + 2, b + 2, 2, 1, tone(c, -0.45))
  })
}

function drawPlantAndLamp(px: Px, ws: Workspace): void {
  const l = ws.lamp
  const x = 6
  const base = EDGE + 18
  const [a, h, d] = shade(ws.mouse.accent)
  if (l === 'arm') { px(x + 6, base - 4, 22, 6, C.line); px(x + 7, base - 3, 20, 4, '#4a4f5c'); for (let i = 0; i < 26; i++) px(x + 16 - Math.round(i * 0.35), base - 4 - i, 3, 1, '#9aa3ad'); for (let i = 0; i < 24; i++) px(x + 8 + i, base - 30 - Math.round(i * 0.6), 2, 3, '#9aa3ad'); px(x + 24, base - 50, 24, 12, C.line); px(x + 25, base - 49, 22, 9, a); px(x + 25, base - 49, 22, 1, h); px(x + 25, base - 41, 22, 1, d); px(x + 27, base - 40, 18, 2, '#fff2a8') }
  else if (l === 'lava') { px(x + 6, base - 50, 16, 52, C.line); px(x + 9, base - 49, 10, 4, '#9aa3ad'); px(x + 8, base - 45, 12, 32, '#7d4f94'); px(x + 8, base - 45, 2, 32, '#b48ac8'); px(x + 7, base - 13, 14, 14, '#9aa3ad'); px(x + 7, base - 13, 3, 14, '#d5dce3') }
  else if (l === 'moon') { oval(px, x + 18, base - 24, 17, 17, C.line); oval(px, x + 18, base - 24, 16, 16, '#fff2c4'); for (const [cx, cy, r] of [[12, -30, 3], [24, -20, 4], [16, -16, 2], [26, -32, 2]]) oval(px, x + cx, base + cy, r, r, '#ecd9a0'); px(x + 9, base - 7, 18, 9, C.line); px(x + 10, base - 6, 16, 7, C.wood); px(x + 10, base - 6, 16, 1, C.woodH) }
  else if (l === 'banker') { px(x + 15, base - 30, 3, 28, '#c79a3e'); px(x + 5, base - 3, 24, 6, C.line); px(x + 6, base - 2, 22, 4, '#c79a3e'); px(x + 6, base - 2, 22, 1, '#f3d27a'); px(x - 4, base - 44, 42, 16, C.line); px(x - 3, base - 43, 40, 13, '#3f8f6a'); px(x - 3, base - 43, 40, 2, '#7cc79f'); px(x - 1, base - 30, 36, 2, '#fff2a8') }
  const p = ws.plant
  const X = 272
  const pot = (c: string) => { px(X - 1, base - 13, 24, 16, C.line); px(X, base - 12, 22, 14, c); px(X, base - 12, 22, 2, tone(c, 0.35)); px(X + 17, base - 10, 5, 12, tone(c, -0.3)) }
  const leaf = (x2: number, y2: number, w: number, h2: number, c = '#4f8f4a') => { px(x2 - 1, y2 - 1, w + 2, h2 + 2, C.line); px(x2, y2, w, h2, c); px(x2, y2, w, 1, tone(c, 0.35)); px(x2 + w - 1, y2 + 1, 1, h2 - 1, tone(c, -0.3)) }
  if (p === 'cactus') { leaf(X + 6, base - 42, 11, 30, '#5f9a52'); leaf(X - 1, base - 32, 6, 11, '#5f9a52'); leaf(X + 18, base - 36, 6, 12, '#5f9a52'); for (let i = 0; i < 7; i++) px(X + 8 + (i % 2) * 5, base - 38 + i * 4, 1, 2, '#e8f4d0'); px(X + 9, base - 45, 5, 3, '#f7a9c6'); pot('#b9603c') }
  else if (p === 'succulent') { for (const [x2, y2, w, h2] of [[0, -20, 9, 8], [13, -20, 9, 8], [5, -26, 12, 9], [7, -18, 8, 6]]) leaf(X + x2, base + y2, w, h2, '#7ab88a'); pot('#e8e2d4') }
  else if (p === 'bonsai') { px(X + 9, base - 28, 4, 16, C.woodD); px(X + 5, base - 30, 5, 4, C.woodD); leaf(X - 8, base - 42, 20, 11); leaf(X + 6, base - 50, 20, 13); leaf(X + 12, base - 36, 14, 8); pot('#3f6ea8') }
  else if (p === 'flower') { px(X + 10, base - 34, 2, 22, '#4f8f4a'); leaf(X + 13, base - 26, 8, 5); for (const [x2, y2] of [[0, -4], [0, 4], [-5, 0], [5, 0]]) { px(X + 7 + x2, base - 42 + y2, 7, 7, '#e58a8a'); px(X + 7 + x2, base - 42 + y2, 7, 1, '#ffc2b8') } px(X + 8, base - 41, 5, 5, '#f7d94a'); pot('#f7f3ea') }
}

function bigToy(px: Px, k: Toy, cx: number, base: number): void {
  // The small ones, three times the size, are charming enough up close.
  twice(px, TOY[k], cx, base, 3)
}
/** A small drawing with every pixel `s` times as big, standing on `base`. */
function twice(px: Px, [w, h, fn]: [number, number, (px: Px) => void], cx: number, base: number, s = 2): void {
  const img = outline(paint(w, h, fn))
  const d = img.getContext('2d')!.getImageData(0, 0, img.width, img.height).data
  const x0 = Math.round(cx - (img.width * s) / 2)
  const y0 = base - (h + 2) * s
  for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) {
    const i = (y * img.width + x) * 4
    if (d[i + 3]) px(x0 + x * s, y0 + y * s, s, s, `rgb(${d[i]},${d[i + 1]},${d[i + 2]})`)
  }
}

const backs = new WeakMap<Workspace, { key: string; img: HTMLCanvasElement; keys: Rect[] }>()

/** Where their arms are, so they move from one thing to the next instead of jumping. */
interface Body {
  at: number
  mode: string
  /** Each hand's place, and how far it still is from where it's going. */
  left: Reach
  right: Reach
  /** The mug: 0 on the desk, 1 at the mouth. */
  mug: number
  sipAt: number
  lean: number
  /** The page: 0 out of sight, 1 in front of them. */
  page: number
}
interface Reach { x: number; y: number; dx: number; dy: number; to: string }
const bodies = new WeakMap<Desktop, Body>()

/** A place in the middle of a movement that was somewhere else a moment ago. Once it's there it follows exactly. */
function reach(r: Reach, to: string, x: number, y: number, dt: number, still: boolean): [number, number] {
  if (r.to !== to) { r.dx = r.to ? r.x - x : 0; r.dy = r.to ? r.y - y : 40; r.to = to }
  const k = still ? 0 : Math.exp(-dt / 75)
  r.dx = Math.abs(r.dx) < 0.6 ? 0 : r.dx * k
  r.dy = Math.abs(r.dy) < 0.6 ? 0 : r.dy * k
  r.x = x + r.dx
  r.y = y + r.dy
  return [r.x, r.y]
}
const ease = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k))

/** Drinking: reach for the mug, lift it, drink, put it down, and sit back for a while. */
const SIP = 9500
export function sipping(ms: number): { mug: number; drink: number; holds: boolean } {
  const c = ms % SIP
  return { mug: c < 1500 ? ease((c - 550) / 950) : c < 3300 ? 1 : 1 - ease((c - 3300) / 1000), drink: c > 1500 && c < 3300 ? Math.sin(((c - 1500) / 1800) * Math.PI) : 0, holds: c < 4500 }
}

/** The main monitor of each setup. */
const MAIN: Partial<Record<Workspace['monitors'], number>> = { triple: 1 }
/** The page they write on. */
const PAGE = { x: 84, y: 121, w: 120, h: 65 }

/** The close-up. Whatever's on the monitors can be read here. */
export function drawCam(g: G, c: Cam, t: number, now: number): void {
  const { ws, live, desktop, still } = c
  const devices = live.devices.filter((d) => deviceSize(d, 'big')).slice(0, 3)
  const key = `${c.tint} ${c.wall.join()} ${devices.length > 0} ${c.state === 'on' && !!outreachOf(ws)}`
  let b = backs.get(ws)
  if (b?.key !== key) backs.set(ws, (b = { key, img: backdrop(c, devices.length > 0), keys: keyBoxes(ws) }))
  const { keys } = b!

  desktop.step({ live, seated: c.seated, on: c.state === 'on', playing: c.playing, still, office: c.office, role: outreachOf(ws), work: programsOf(roleOf(ws), live) }, now)
  const hands = desktop.hands
  let body = bodies.get(desktop)
  if (!body || now - body.at > 4000) bodies.set(desktop, (body = { at: now, mode: '', left: { x: 0, y: 0, dx: 0, dy: 0, to: '' }, right: { x: 0, y: 0, dx: 0, dy: 0, to: '' }, mug: 0, sipAt: 0, lean: 0, page: 0 }))
  const dt = Math.min(200, now - body.at)
  body.at = now
  if (hands.do === 'sip' && body.mode !== 'sip') body.sipAt = now
  body.mode = hands.do
  const sip = hands.do === 'sip' ? sipping(now - body.sipAt) : { mug: Math.max(0, body.mug - dt / 380), drink: 0, holds: false }
  body.mug = still ? 0 : sip.mug
  body.lean = still ? 0 : body.lean + ((hands.do === 'sip' ? LEAN : 0) - body.lean) * (1 - Math.exp(-dt / 260))

  g.imageSmoothingEnabled = false
  g.save()
  g.translate(0, Math.round(body.lean))
  g.drawImage(b!.img, 0, -LEAN)
  let side = 0
  LARGE[ws.monitors].forEach(([x, y, w, h], i) => {
    const p = ws.monitors === 'crt' ? 9 : 3
    const box = [x + p, y + p, w - p * 2, h - p * 2 - (ws.monitors === 'crt' ? 4 : 1)] as const
    if (c.state === 'off') drawScreen(g, ...box, null, { editor: ws.editor, colors: ws.pad.colors }, 'off', t, now)
    else if (c.spare && c.state === 'rest' && i === (MAIN[ws.monitors] ?? 0)) drawFramed(g, ...box, c.spare.app, c.spare)
    else if (i === (MAIN[ws.monitors] ?? 0)) desktop.draw(g, ...box, ws, t, now)
    else desktop.drawSide(g, ...box, side++, ws, t, now)
  })
  cables(g, ws, devices)
  note(g, ws)
  if (ws.lamp === 'lava' && c.state !== 'off') for (let i = 0; i < 3; i++) { const k = (t * 0.12 + i / 3) % 1; rect(g, 16 + Math.sin(k * 9 + i) * 2, EDGE + 2 - k * 28, 6 - i, 5, '#ff7ab8') }
  devicesOn(g, ws, devices, t)
  papers(g, c)
  steam(g, body.mug, t, still || c.state === 'off')

  // The mouse is where the pointer is, on a pad instead of a screen.
  const p = desktop.pointer(now)
  const lap = ws.monitors === 'laptop'
  const mx = Math.round((lap ? 198 : 201) + p.x * 27)
  const my = Math.round((lap ? 151 : 124) + p.y * (lap ? 9 : 22))
  const mid = keys.reduce((m, q) => m + q[0] + q[2] / 2, 0) / keys.length
  const ky = keys[0][1] + 24
  // The page comes in while they write, and stays until they're back at the keys.
  const w = c.state === 'on' && live.doing === 'think' ? desktop.writing() : null
  const wantPage = w && (hands.do === 'write' || (w.done && hands.do === 'rest')) ? 1 : 0
  body.page = still ? wantPage : Math.max(0, Math.min(1, body.page + (wantPage ? dt : -dt) / 260))
  if (hands.do === 'type') for (const i of [(hands.keys * 7) % keys.length, (hands.keys * 13 + 5) % keys.length]) press(g, ws, keys[i])
  if (hands.do === 'tab') {
    const row = rowStart(keys, 1)
    const last = rowStart(keys, 99)
    press(g, ws, keys[last + 1])
    if (hands.pressed) press(g, ws, keys[row])
  }
  mouse(g, ws, mx, my)
  if (hands.do === 'mouse' && hands.click) { rect(g, mx + 1, my + 1, 5, 6, 'rgba(255,255,255,0.45)') }
  const pen = body.page > 0 && desktop.page ? page(g, desktop, w ?? desktop.writing(), Math.round((1 - ease(body.page)) * 72)) : null
  // The mug stands on the desk until it's lifted, then it's nearer than everything else.
  const mug = mugAt(body.mug, sip.drink)
  if (body.mug < 0.05) drawMug(g, ws.mug, mug)

  if (hands.do === 'away') {
    body.left.to = body.right.to = ''
    if (c.state !== 'on') { const text = 'Away from the desk'; const tw = textWidth(text) + 14; rect(g, 150 - tw / 2, 166, tw, 15, C.line); rect(g, 151 - tw / 2, 167, tw - 2, 13, C.paper); drawText(g, text, 157 - tw / 2, 170, C.ink) }
    g.restore()
    return
  }
  const move = (r: Reach, to: string, x: number, y: number) => reach(r, to, x, y, dt, still)
  const k = hands.do === 'type' ? hands.keys : 0

  // Left hand
  if (hands.do === 'type') hand(g, c, ...move(body.left, 'keys', mid - 26 + ((k * 5) % 9), ky - (k % 2) * 2), 'keys', -1, k)
  else if (hands.do === 'tab') { const [a] = [keys[rowStart(keys, 1)]]; hand(g, c, ...move(body.left, 'tab', a[0] + 9, a[1] + 8 - (hands.pressed ? 0 : 3)), 'tab', -1, hands.pressed ? 1 : 0) }
  else if (body.page > 0.5) hand(g, c, ...move(body.left, 'page', PAGE.x - 2, PAGE.y + 44), 'flat', -1, 0)
  else hand(g, c, ...move(body.left, 'rest', mid - 34, 164), 'flat', -1, 0)

  // Right hand
  if (hands.do === 'sip' ? sip.holds : body.mug > 0.05) {
    const [hx, hy] = move(body.right, 'mug', mug.x + mug.w / 2 + 3 * mug.s, mug.y + 6 * mug.s)
    if (body.mug >= 0.05) drawMug(g, ws.mug, mug)
    hand(g, c, hx, hy, 'fist', 1, 0)
  } else if (hands.do === 'mouse') hand(g, c, ...move(body.right, 'mouse', mx + 7, my + 11), 'mouse', 1, hands.click ? 1 : 0)
  else if (pen && hands.do === 'write') hand(g, c, ...move(body.right, 'pen', pen.x + 11, pen.y), 'pen', 1, 0)
  else if (hands.do === 'type') hand(g, c, ...move(body.right, 'keys', mid + 26 - ((k * 3) % 9), ky - ((k + 1) % 2) * 2), 'keys', 1, k + 1)
  else hand(g, c, ...move(body.right, 'rest', body.page > 0.5 ? 219 : mid + 34, 164), 'flat', 1, 0)
  g.restore()
}

/** The first key of a row; the last row for anything beyond. */
function rowStart(keys: Rect[], row: number): number {
  let n = 0
  let at = 0
  for (let i = 1; i < keys.length; i++) if (keys[i][1] !== keys[i - 1][1]) { at = i; if (++n === row) break }
  return at
}
function press(g: G, ws: Workspace, [x, y, w, h]: Rect): void {
  rect(g, x, y + 1, w, h - 1, ws.keyboard.glow ?? tone(ws.keyboard.keys, parseInt(ws.keyboard.keys.slice(1, 3), 16) > 200 ? -0.3 : 0.6))
}

/** What they're working with, switched on, between the monitors and the keyboard, and beside the sticky note (see note). */
const spotsOf = (ws: Workspace): number[][] => {
  if (ws.monitors === 'laptop') return [[36, EDGE + 33], [262, EDGE + 27], [36, EDGE + 12]]
  const [second, third] = ws.monitors === 'dual' || ws.monitors === 'portrait' ? [82, 36] : [150, 58]
  return [[207, EDGE + 18], [second, EDGE + 17], [third, EDGE + 20]]
}
function devicesOn(g: G, ws: Workspace, ids: string[], t: number): void {
  ids.forEach((id, i) => drawDevice(g, id, spotsOf(ws)[i][0], spotsOf(ws)[i][1], 'big', t + i))
}
/** What they're plugged in with, behind everything else on the desk. */
function cables(g: G, ws: Workspace, ids: string[]): void {
  ids.forEach((id, i) => {
    const [x, y] = spotsOf(ws)[i]
    // Power goes over the edge, the picture to the monitor
    const { h } = deviceSize(id, 'big')!
    const side = x < 150 ? 1 : -1
    rect(g, x + side * 6, EDGE, 2, y - EDGE - 3, '#24262e'); rect(g, x - side * 7, EDGE, 1, y - EDGE - 3, '#3a3d48')
    if (h < 24) { rect(g, Math.min(x + side * 6, 150), EDGE + 1, Math.abs(150 - x - side * 6), 2, '#24262e') }
  })
}

/** The pile on the left. */
function papers(g: G, c: Cam): void {
  let y = EDGE + 74
  const sheets = Math.min(30, c.papers)
  for (let i = 0; i < sheets; i++) { const dx = ((i * 7) % 5) - 2; rect(g, 5 + dx, y - i, 44, 1, i % 2 ? '#fff6dc' : '#d9c49a') }
  y -= sheets
  if (!sheets) return
  rect(g, 4, y - 30, 47, 32, C.line); rect(g, 5, y - 29, 45, 30, C.paperL); rect(g, 5, y - 29, 45, 1, '#ffffff')
  for (let i = 0; i < 6; i++) rect(g, 9, y - 25 + i * 4, [34, 30, 36, 22, 33, 14][i], 1, '#9c8a68')
  if (c.papers > sheets) drawText(g, `+${c.papers - sheets}`, 47 - textWidth(`+${c.papers - sheets}`), y - 8, '#a83f39')
}

/** Handwriting nobody can read. */
function scribble(g: G, s: string, x: number, y: number): void {
  for (const m of s.matchAll(/\S+/g)) {
    const a = textWidth(s.slice(0, m.index)) + (m.index ? 1 : 0)
    const w = textWidth(m[0])
    for (let i = 0; i < w; i++) { const k = (i * 5 + m.index * 3) % 7; rect(g, x + a + i, y + [4, 3, 5, 4, k === 3 ? 1 : 3, 5][(i + m.index) % 6], 1, k < 3 ? 2 : 1, '#3f5a8c') }
  }
}

/** The page in front of them, written from the top. Returns where the tip of the pencil is. */
function page(g: G, d: Desktop, w: ReturnType<Desktop['writing']>, down: number): { x: number; y: number } {
  const { x, y: y0, w: pw, h } = PAGE
  const y = y0 + down
  const sheet = () => {
    rect(g, x - 1, y - 1, pw + 2, h + 2, C.line); rect(g, x, y, pw, h, C.paperL); rect(g, x, y, pw, 1, '#ffffff'); rect(g, x + 10, y, 1, h, '#f0b0a0')
    for (let i = 1; i <= PAGE_ROWS; i++) rect(g, x, y + 1 + i * 11, pw, 1, '#cfe0ea')
  }
  rect(g, x + 2, y + 2, pw + 1, h, 'rgba(40,20,10,0.3)')
  sheet()
  const lines = d.page!.lines
  if (!w) return { x: x + 14, y: y + 10 }
  const text = () => { for (let i = 0; i <= w.row; i++) { const s = i < w.row ? lines[w.from + i] : lines[w.from + i].slice(0, w.chars); if (d.page!.scribble) scribble(g, s, x + 14, y + 3 + i * 11); else drawText(g, s, x + 14, y + 3 + i * 11, '#3f5a8c') } }
  if (w.turn > 0) {
    // Turning: the page goes up from the bottom, with a clean one below it.
    const left = Math.round(h * (1 - ease(w.turn)))
    g.save()
    g.beginPath()
    g.rect(x - 1, y - 1, pw + 2, left + 1)
    g.clip()
    sheet()
    text()
    g.restore()
    const curl = Math.min(9, h - left)
    rect(g, x, y + left, pw, 3, 'rgba(60,40,20,0.25)'); rect(g, x, y + left - curl, pw, curl, '#f1e2bb'); rect(g, x, y + left - curl, pw, 1, '#ffffff'); rect(g, x, y + left, pw, 1, C.line)
    return { x: x + pw - 14, y: y + left - 2 }
  }
  text()
  const line = lines[w.from + w.row]
  const now = line.slice(0, w.chars)
  const tx = x + 15 + textWidth(now)
  const ty = y + 10 + w.row * 11
  if (w.done) {
    // The pencil lies on the page.
    const yy = y + Math.min(h - 6, 17 + w.row * 11)
    rect(g, x + 78, yy, 32, 4, C.line); rect(g, x + 80, yy + 1, 25, 2, '#e0b23c'); rect(g, x + 78, yy + 1, 3, 2, '#f7e6bd'); rect(g, x + 105, yy + 1, 4, 2, '#e58a8a')
  }
  // Up between words, a small stroke for each letter
  return { x: tx + (now.length % 2), y: now.endsWith(' ') || !now ? ty - 3 : ty - (now.length % 3 === 1 ? 2 : 0) }
}

interface Mug { x: number; y: number; w: number; h: number; s: number; drink: number }
/** The mug's middle and size, on its way from the desk to the mouth. */
function mugAt(k: number, drink: number): Mug {
  const s = 1 + k * 1.3
  return { x: Math.round(262 - k * 96), y: Math.round(145 + k * 24 - Math.sin(k * Math.PI) * 16 - drink * 15), w: Math.round(20 * s), h: Math.round(22 * s), s, drink }
}
function drawMug(g: G, color: string, m: Mug): void {
  const [a, l, d] = shade(color)
  const { s } = m
  const x = Math.round(m.x - m.w / 2)
  const y = Math.round(m.y - m.h / 2)
  const px: Px = (qx, qy, w, h, c) => rect(g, qx, qy, w, h, c)
  // The handle
  const hw = Math.round(6 * s)
  const hh = Math.round(12 * s)
  rect(g, x + m.w - 1, y + Math.round(5 * s), hw, hh, C.line); rect(g, x + m.w - 1, y + Math.round(6 * s), hw - 1, hh - 2, a); rect(g, x + m.w - 1, y + Math.round(8 * s), Math.max(1, hw - 3), Math.max(2, hh - Math.round(6 * s)), tone(color, -0.6))
  rect(g, x, y, m.w, m.h, C.line); rect(g, x + 1, y + 1, m.w - 2, m.h - 2, a)
  rect(g, x + 1, y + 1, Math.round(4 * s), m.h - 2, l); rect(g, x + m.w - 1 - Math.round(4 * s), y + 1, Math.round(4 * s), m.h - 2, d)
  const rx = m.w / 2
  // Tilted towards them, more of the coffee shows, and then less of it
  const ry = 4 * s * (1 + m.drink * 0.7)
  oval(px, m.x, y + 1, rx, ry, C.line); oval(px, m.x, y + 1, rx - 1, ry - 1, l); oval(px, m.x, y + 1, rx - 2.5 * s, Math.max(1, ry - 1.6 * s), tone(color, -0.45)); oval(px, m.x, y + 1 + m.drink * 3, rx - 3 * s, Math.max(1, ry - 2 * s - m.drink * 2), '#4b2517')
  if (s > 1.6) rect(g, m.x - Math.round(rx * 0.4), y - 1 + m.drink * 2, Math.round(rx * 0.5), 1, '#8a5232')
}
function steam(g: G, mug: number, t: number, off: boolean): void {
  if (off || mug > 0.05) return
  for (let i = 0; i < 9; i++) { const k = (i + t * 3) % 9; g.globalAlpha = 0.4 * (1 - k / 9); rect(g, 262 + Math.sin(k / 1.6 + (i % 2) * 2) * 2 + (i % 2 ? 3 : -3), 128 - k * 1.7, 1, 2, '#ffffff') }
  g.globalAlpha = 1
}

function mouse(g: G, ws: Workspace, x: number, y: number): void {
  const [a, l, d] = shade(ws.mouse.color)
  const m = ws.mouse
  rect(g, x - 1, y + 2, 16, 22, 'rgba(30,15,10,0.35)')
  if (m.shape === 'ball') { rect(g, x - 1, y, 17, 22, C.line); rect(g, x, y + 1, 15, 20, a); rect(g, x, y + 1, 15, 1, l); rect(g, x + 3, y + 5, 9, 9, C.line); rect(g, x + 4, y + 6, 7, 7, m.accent); rect(g, x + 5, y + 7, 2, 2, '#ffffff'); return }
  if (m.shape === 'vertical') { rect(g, x + 1, y - 4, 13, 27, C.line); rect(g, x + 2, y - 3, 11, 25, a); rect(g, x + 2, y - 3, 3, 25, l); rect(g, x + 10, y - 1, 3, 23, d); rect(g, x + 5, y, 4, 2, m.accent); return }
  rect(g, x, y, 14, 23, C.line); rect(g, x - 1, y + 3, 16, 17, C.line); rect(g, x + 1, y + 1, 12, 21, a); rect(g, x, y + 4, 14, 15, a); rect(g, x + 2, y + 1, 10, 1, l); rect(g, x + 12, y + 5, 2, 14, d); rect(g, x + 7, y + 1, 1, 8, C.line); rect(g, x + 6, y + 3, 3, 4, m.accent)
  if (m.shape === 'gaming') { rect(g, x + 4, y + 13, 6, 5, m.accent); rect(g, x, y + 8, 2, 5, m.accent); rect(g, x + 5, y + 14, 4, 3, tone(m.accent, 0.4)) }
}

/** A hand and its sleeve, coming in from below. `n` picks which fingers are down. */
function hand(g: G, c: Cam, x: number, y: number, pose: 'keys' | 'flat' | 'pen' | 'mouse' | 'tab' | 'fist', side: 1 | -1, n: number): void {
  const [s, sl, sd] = SKIN[c.look.skin % SKIN.length].split(' ')
  const [a, l, d] = TOPS[c.look.top % TOPS.length].split(' ')
  x = Math.round(x)
  y = Math.round(y)
  const wx = x + side * 6
  // Sleeve down to the edge
  for (let i = 0; y + 15 + i < CAM_H + 2; i++) { const o = Math.round(i * 0.45) * side; rect(g, wx - 9 + o, y + 14 + i, 18, 1, C.line); rect(g, wx - 8 + o, y + 14 + i, 16, 1, i === 1 ? l : a); rect(g, wx + 5 + o, y + 14 + i, 3, 1, d) }
  const finger = (fx: number, fy: number, len: number) => { rect(g, fx - 1, fy - 1, 5, len + 2, C.line); rect(g, fx, fy, 3, len + 2, s); rect(g, fx, fy, 3, 1, sl); rect(g, fx + 1, fy + 1, 1, 1, sl) }
  const back = () => { rect(g, x - 8, y, 17, 16, C.line); rect(g, x - 7, y + 1, 15, 14, s); rect(g, x - 7, y + 1, 15, 2, sl); rect(g, x + 5, y + 4, 3, 11, sd) }
  if (pose === 'mouse') {
    // The palm covers the back of the mouse; two fingers lie on its buttons.
    finger(x - 6, y - 10 + n, 10 - n)
    finger(x + 1, y - 10, 10)
    back()
    rect(g, x - 10, y + 3, 4, 8, C.line); rect(g, x - 9, y + 4, 3, 6, s); rect(g, x - 9, y + 4, 3, 1, sl)
    rect(g, x - 2, y + 1, 1, 5, sd)
    return
  }
  back()
  if (pose === 'pen') {
    rect(g, x - 9, y - 4, 7, 7, C.line); rect(g, x - 8, y - 3, 5, 6, s)
    for (let i = 0; i < 18; i++) rect(g, x - 11 + Math.round(i * 0.6), y - 1 - i, 3, 1, i < 3 ? '#f7e6bd' : i > 15 ? '#e58a8a' : '#e0b23c')
    rect(g, x - 11, y - 1, 1, 1, '#30303a')
    return
  }
  if (pose === 'fist') {
    // Around the handle, coming from the right
    for (let i = 0; i < 3; i++) { rect(g, x - 12, y - 1 + i * 5, 9, 6, C.line); rect(g, x - 11, y + i * 5, 9, 4, s); rect(g, x - 11, y + i * 5, 7, 1, sl) }
    return
  }
  if (pose === 'tab') {
    // One on Tab, the thumb on Alt
    finger(x - 7, y - 6 + n * 2, 7 - n * 2); finger(x - 3, y - 5, 5); finger(x + 1, y - 3, 3); finger(x + 5, y - 2, 2)
    rect(g, x + 7, y + 7, 9, 6, C.line); rect(g, x + 7, y + 8, 8, 4, s); rect(g, x + 7, y + 8, 8, 1, sl)
    return
  }
  for (let i = 0; i < 4; i++) { const up = pose === 'keys' && n % 4 === i ? 2 : pose === 'flat' ? [0, 2, 2, 1][side > 0 ? i : 3 - i] : 0; finger(x - 7 + i * 4, y - 5 - up, 6 + up) }
}

/** Their name on a small plate at the desk. */
export function namePlate(g: G, cx: number, y: number, name: string): void {
  const s = fit(fontText(name), 44)
  const w = textWidth(s) + 6
  rect(g, cx - w / 2 - 1, y - 1, w + 2, 11, C.line)
  rect(g, cx - w / 2, y, w, 9, C.woodL)
  rect(g, cx - w / 2, y, w, 1, C.woodH)
  drawText(g, s, cx - w / 2 + 3, y + 1, C.ink)
}

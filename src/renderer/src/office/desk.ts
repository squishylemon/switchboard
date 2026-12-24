/** A worker's desk with their own things on it: small, as it stands in the office, and up close in the desk cam. */
import type { LookSpec, Screen, Toy, Workspace } from '../../../shared/office'
import { C, outline, paint, type Px } from '../room/art'
import { drawText, fit, fontText, textWidth, wrap } from '../room/font'
import { box, oval, WOOD, type Shade } from './furniture'
import { SKIN, TOPS } from './people'
import { drawScreen, type Look } from './screens'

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

export interface DeskView {
  ws: Workspace
  tint: number
  turn: number
  papers: number
  /** Dark while nobody's in, a screen saver while they're away from the desk. */
  state: 'off' | 'rest' | 'on'
  screens: Screen[]
  /** A page lies in front of them. */
  writing: boolean
}

const tables = new Map<string, HTMLCanvasElement>()
function table(tint: number, wide: number, front: boolean): HTMLCanvasElement {
  const key = `${tint} ${wide} ${front}`
  let c = tables.get(key)
  if (!c) {
    const w = WOOD[tint % WOOD.length]
    tables.set(key, (c = outline(paint(wide, 23, (px) => {
      px(2, 10, 3, 13, w[2]); px(wide - 5, 10, 3, 13, w[2])
      if (front) px(5, 11, wide - 10, 9, w[2])
      else { px(5, 11, wide - 10, 3, w[2]); box(px, wide - 17, 11, 13, 11, w); px(wide - 15, 13, 9, 3, w[1]); px(wide - 15, 18, 9, 3, w[1]); px(wide - 12, 14, 3, 1, w[2]); px(wide - 12, 19, 3, 1, w[2]) }
      px(0, 0, wide, 10, w[0]); px(0, 0, wide, 1, w[1]); px(0, 9, wide, 2, w[2])
      for (let i = 0; i < wide / 8; i++) px(3 + ((i * 17) % (wide - 10)), 3 + ((i * 3) % 5), 5, 1, i % 2 ? w[1] : w[2])
    }))))
  }
  return c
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
  g.drawImage(table(d.tint, wide - 2, turned), x, top - 1)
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
    drawScreen(g, sx + p, sy + p, w - p * 2, h - p * 2 - (crt ? 1 : 0), d.screens[i] ?? d.screens[0] ?? null, look, d.state, t + i * 3, now, false)
  })
  const put = (img: HTMLCanvasElement, cx: number, base: number) => g.drawImage(img, Math.round(x + off + cx - img.width / 2), Math.round(top + base - img.height + 1))
  const things = () => {
    const l = ws.lamp
    if (l === 'arm') put(small('arm' + ws.mouse.accent, 7, 13, (px) => { px(0, 1, 5, 3, ws.mouse.accent); px(4, 2, 1, 5, '#6b737d'); px(5, 6, 1, 5, '#6b737d'); px(3, 11, 4, 2, '#4a4f5c'); px(0, 4, 5, 1, '#fff2a8') }), 4, 5)
    else if (l === 'lava') { put(small('lava', 5, 12, (px) => { px(1, 0, 3, 1, '#9aa3ad'); px(1, 1, 3, 8, '#7d4f94'); px(0, 9, 5, 3, '#9aa3ad') }), 4, 5); const k = Math.floor(t * 1.2) % 5; rect(g, x + off + 3, top - 1 - k, 2, 2, '#ff7ab8') }
    else if (l === 'moon') put(small('moon', 7, 9, (px) => { oval(px, 3.5, 3, 3.5, 3, '#fff2c4'); px(4, 1, 1, 2, '#e8cf96'); px(2, 4, 1, 1, '#e8cf96'); px(2, 7, 3, 2, C.woodD) }), 4, 5)
    else if (l === 'banker') put(small('banker', 8, 10, (px) => { px(0, 0, 8, 4, '#3f8f6a'); px(0, 0, 8, 1, '#7cc79f'); px(1, 4, 6, 1, '#fff2a8'); px(3, 5, 1, 4, '#c79a3e'); px(1, 8, 6, 2, '#c79a3e') }), 5, 5)
    const p = ws.plant
    if (p === 'cactus') put(small('p1', 5, 8, (px) => { px(1, 0, 3, 5, '#5f9a52'); px(1, 0, 1, 5, '#93cc7c'); px(0, 5, 5, 3, '#b9603c') }), 44, 4)
    else if (p === 'succulent') put(small('p2', 6, 6, (px) => { px(0, 1, 6, 2, '#7ab88a'); px(1, 0, 4, 1, '#a8dcb4'); px(1, 3, 4, 3, '#e8e2d4') }), 44, 4)
    else if (p === 'bonsai') put(small('p3', 8, 9, (px) => { px(1, 0, 6, 3, '#4f8f4a'); px(0, 2, 4, 2, '#4f8f4a'); px(1, 0, 4, 1, '#86c06a'); px(4, 3, 1, 3, C.woodD); px(1, 6, 6, 3, '#3f6ea8') }), 43, 4)
    else if (p === 'flower') put(small('p4', 5, 9, (px) => { px(1, 0, 3, 3, '#e58a8a'); px(2, 1, 1, 1, '#f7d94a'); px(2, 3, 1, 3, '#4f8f4a'); px(1, 6, 3, 3, '#f7f3ea') }), 44, 4)
    ws.toys.slice(0, 4).forEach((k, i) => { const [w, h, fn] = TOY[k]; put(small('t' + k, w, h, fn), [38, 11, 31, 18][i], i % 2 ? 4 : 5) })
  }
  if (!turned) monitors()
  things()
  // The keyboard, the pad with the mouse, the mug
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
  put(small('mug' + ws.mug, 4, 4, (px) => { px(0, 0, 3, 4, ws.mug); px(0, 0, 3, 1, '#4b2517'); px(3, 1, 1, 2, ws.mug) }), 30, 9)
  if (d.writing) { rect(g, x + off + 27, top + 2, 7, 7, '#fff6dc'); rect(g, x + off + 28, top + 4, 4, 1, '#8c7b5b') }
  drawPapers(g, x + off + 1, top + 9, pileSizes(d.papers)[0])
  if (turned) monitors()
}

const chairs = new Map<string, HTMLCanvasElement>()
/** An office chair seen from behind, with (cx, y) the middle of its feet. Sitting people go in front of it from the other side. */
export function drawChair(g: G, cx: number, y: number, color: string, back: boolean): void {
  const key = color + back
  let c = chairs.get(key)
  if (!c) {
    const [a, l, d] = shade(color)
    chairs.set(key, (c = outline(paint(16, back ? 16 : 24, (px) => {
      if (back) { px(3, 0, 10, 9, a); px(4, 0, 8, 1, l); px(3, 0, 1, 8, l); px(12, 1, 1, 8, d); px(3, 8, 10, 1, d); px(5, 2, 6, 4, d); px(1, 6, 2, 3, '#30303a'); px(13, 6, 2, 3, '#30303a'); px(7, 9, 2, 3, '#4a4f5c'); px(2, 12, 12, 2, '#30303a'); px(1, 14, 3, 2, '#1c1e27'); px(12, 14, 3, 2, '#1c1e27'); px(7, 14, 2, 2, '#1c1e27') }
      else { px(2, 0, 12, 13, a); px(3, 0, 10, 1, l); px(13, 1, 1, 12, d); px(1, 13, 14, 4, l); px(1, 16, 14, 1, d); px(7, 17, 2, 3, '#4a4f5c'); px(2, 20, 12, 2, '#30303a'); px(1, 22, 3, 2, '#1c1e27'); px(12, 22, 3, 2, '#1c1e27') }
    }))))
  }
  g.drawImage(c, Math.round(cx) - (c.width >> 1), Math.round(y) - c.height + 1)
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
  /** What they're writing down. */
  thought: string
  hands: 'type' | 'write' | 'mouse' | 'rest' | 'away'
  state: 'off' | 'rest' | 'on'
  screens: Screen[]
  wall: [string, string]
}

/** Everything that doesn't move, painted once per design. */
function backdrop(c: Cam): HTMLCanvasElement {
  const { ws } = c
  const w = WOOD[c.tint % WOOD.length]
  return paint(CAM_W, CAM_H, (px, g) => {
    px(0, 0, CAM_W, EDGE, c.wall[0])
    for (let x = 0; x < CAM_W; x += 24) px(x, 0, 12, EDGE, c.wall[1])
    if (ws.strip) {
      const gr = g.createLinearGradient(0, EDGE, 0, 20)
      gr.addColorStop(0, ws.strip + 'cc'); gr.addColorStop(1, ws.strip + '00')
      g.fillStyle = gr
      g.fillRect(0, 0, CAM_W, EDGE)
      px(0, EDGE - 2, CAM_W, 2, tone(ws.strip, 0.5))
    }
    // Desk top
    px(0, EDGE, CAM_W, CAM_H - EDGE, w[0])
    px(0, EDGE, CAM_W, 1, w[1]); px(0, EDGE + 1, CAM_W, 2, 'rgba(0,0,0,0.12)')
    for (let y = EDGE + 14; y < CAM_H; y += 18) px(0, y, CAM_W, 1, 'rgba(60,25,10,0.16)')
    for (let i = 0; i < 90; i++) px((i * 53) % CAM_W, EDGE + 4 + ((i * 29) % (CAM_H - EDGE - 6)), 8 + ((i * 7) % 16), 1, i % 2 ? w[1] + '88' : w[2] + '88')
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
    drawPad(px, ws)
    drawPlantAndLamp(px, ws)
    ws.toys.slice(0, 4).forEach((k, i) => bigToy(px, k, [38, 262, 66, 238][i], [EDGE + 12, EDGE + 14, EDGE + 7, EDGE + 7][i]))
    keyboard(px, g, ws)
    // The mug, from a little above
    const [a, l, d] = shade(ws.mug)
    px(252, 134, 20, 22, C.line); px(253, 135, 18, 20, a); px(253, 135, 4, 20, l); px(267, 135, 4, 20, d); px(271, 140, 6, 11, C.line); px(272, 142, 3, 7, a); px(272, 144, 2, 3, w[0]); oval(px, 262, 135, 10, 4, C.line); oval(px, 262, 135, 9, 3, l); oval(px, 262, 135, 7, 2, '#4b2517')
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
  const [w, h, fn] = TOY[k]
  const s = 3
  const img = outline(paint(w, h, fn))
  const d = img.getContext('2d')!.getImageData(0, 0, img.width, img.height).data
  const x0 = Math.round(cx - (img.width * s) / 2)
  const y0 = base - (h + 2) * s
  for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) {
    const i = (y * img.width + x) * 4
    if (d[i + 3]) px(x0 + x * s, y0 + y * s, s, s, `rgb(${d[i]},${d[i + 1]},${d[i + 2]})`)
  }
}

const backs = new WeakMap<Workspace, { key: string; img: HTMLCanvasElement }>()

/** The close-up. Whatever's on the monitors can be read here. */
export function drawCam(g: G, c: Cam, t: number, now: number): void {
  const { ws } = c
  const key = `${c.tint} ${c.wall.join()}`
  let b = backs.get(ws)
  if (b?.key !== key) backs.set(ws, (b = { key, img: backdrop(c) }))
  g.imageSmoothingEnabled = false
  g.drawImage(b.img, 0, 0)
  const look: Look = { editor: ws.editor, colors: [ws.pad.colors[0], ws.keyboard.accent, ws.mouse.accent] }
  LARGE[ws.monitors].forEach(([x, y, w, h], i) => {
    const p = ws.monitors === 'crt' ? 9 : 3
    const s = c.screens[i] ?? null
    drawScreen(g, x + p, y + p, w - p * 2, h - p * 2 - (ws.monitors === 'crt' ? 4 : 1), s, look, c.state === 'on' && !s ? 'rest' : c.state, t + i * 5, now, true)
  })
  note(g, ws)
  if (ws.lamp === 'lava' && c.state !== 'off') for (let i = 0; i < 3; i++) { const k = (t * 0.12 + i / 3) % 1; rect(g, 16 + Math.sin(k * 9 + i) * 2, EDGE + 2 - k * 28, 6 - i, 5, '#ff7ab8') }
  // The papers: the pile on the left, and the one being written on
  let y = EDGE + 74
  const sheets = Math.min(30, c.papers)
  for (let i = 0; i < sheets; i++) { const dx = ((i * 7) % 5) - 2; rect(g, 5 + dx, y - i, 44, 1, i % 2 ? '#fff6dc' : '#d9c49a') }
  y -= sheets
  if (sheets) {
    rect(g, 4, y - 30, 47, 32, C.line); rect(g, 5, y - 29, 45, 30, C.paperL); rect(g, 5, y - 29, 45, 1, '#ffffff')
    for (let i = 0; i < 6; i++) rect(g, 9, y - 25 + i * 4, [34, 30, 36, 22, 33, 14][i], 1, '#9c8a68')
    if (c.papers > sheets) drawText(g, `+${c.papers - sheets}`, 47 - textWidth(`+${c.papers - sheets}`), y - 8, '#a83f39')
  }
  if (c.hands === 'write' && c.thought) {
    const px0 = 84
    const py = 122
    rect(g, px0 - 1, py - 1, 122, 66, C.line); rect(g, px0, py, 120, 64, C.paperL); rect(g, px0, py, 120, 1, '#ffffff'); rect(g, px0 + 10, py, 1, 64, '#f0b0a0')
    for (let i = 1; i < 6; i++) rect(g, px0, py + 1 + i * 11, 120, 1, '#cfe0ea')
    const all = wrap(fontText(c.thought.replace(/\s+/g, ' ')), 102, 60)
    // Written at a steady pace, turning the page when it's full
    const chars = all.join('').length
    const at = Math.floor((t * 26) % (chars + 90))
    let left = at
    let line = 0
    while (line < all.length && left > all[line].length) left -= all[line++].length
    const from = Math.max(0, Math.min(line, all.length - 1) - 4)
    for (let i = from; i <= Math.min(line, all.length - 1); i++) drawText(g, i < line ? all[i] : all[i].slice(0, left), px0 + 14, py + 3 + (i - from) * 11, '#3f5a8c')
    const row = Math.min(line, all.length - 1)
    hand(g, c, px0 + 16 + Math.min(100, textWidth(all[row]?.slice(0, left) ?? '')), py + 12 + (row - from) * 11, t, true)
    return
  }
  // A mouse, wherever the pad is
  const mx = 214 + (c.hands === 'mouse' ? Math.round(Math.sin(t * 2.3) * 5) : 0)
  const my = 138 + (c.hands === 'mouse' ? Math.round(Math.cos(t * 1.7) * 4) : 0)
  mouse(g, ws, mx, my)
  const s = c.screens[0]
  if (c.hands === 'type') {
    const keys = keyBoxes(ws)
    const k = Math.floor(t * 11)
    for (const i of [(k * 7) % keys.length, (k * 13 + 5) % keys.length]) { const [a, b2, w, h] = keys[i]; rect(g, a, b2 + 1, w, h - 1, ws.keyboard.glow ?? tone(ws.keyboard.keys, 0.6)) }
    const mid = keys.reduce((m, q) => m + q[0] + q[2] / 2, 0) / keys.length
    const ky = keys[0][1] + 24
    hand(g, c, mid - 26 + ((k * 5) % 9), ky - (k % 2) * 2, t, false, -1)
    hand(g, c, mid + 26 - ((k * 3) % 9), ky - ((k + 1) % 2) * 2, t, false, 1)
  } else if (c.hands === 'mouse') hand(g, c, mx + 7, my + 12, t, false, 1)
  if (c.state === 'on' && s) return
  if (c.hands === 'away') { const text = 'Away from the desk'; const w = textWidth(text) + 14; rect(g, 150 - w / 2, 166, w, 15, C.line); rect(g, 151 - w / 2, 167, w - 2, 13, C.paper); drawText(g, text, 157 - w / 2, 170, C.ink) }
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

/** A hand and its sleeve, coming in from below. */
function hand(g: G, c: Cam, x: number, y: number, t: number, pen: boolean, side = 1): void {
  const [s, sl, sd] = SKIN[c.look.skin % SKIN.length].split(' ')
  const [a, l, d] = TOPS[c.look.top % TOPS.length].split(' ')
  x = Math.round(x)
  y = Math.round(y)
  const wx = x + side * 6
  // Sleeve down to the edge
  for (let i = 0; y + 15 + i < CAM_H + 2; i++) { const o = Math.round(i * 0.45) * side; rect(g, wx - 9 + o, y + 14 + i, 18, 1, C.line); rect(g, wx - 8 + o, y + 14 + i, 16, 1, i === 1 ? l : a); rect(g, wx + 5 + o, y + 14 + i, 3, 1, d) }
  rect(g, x - 8, y, 17, 16, C.line); rect(g, x - 7, y + 1, 15, 14, s); rect(g, x - 7, y + 1, 15, 2, sl); rect(g, x + 5, y + 4, 3, 11, sd)
  if (pen) { rect(g, x - 9, y - 4, 7, 7, C.line); rect(g, x - 8, y - 3, 5, 6, s); for (let i = 0; i < 18; i++) rect(g, x - 11 + Math.round(i * 0.6), y - 1 - i, 3, 1, i < 3 ? '#f7e6bd' : i > 15 ? '#e58a8a' : '#e0b23c'); return }
  // Fingers: up and down over the keys
  for (let i = 0; i < 4; i++) { const up = Math.floor(t * 9 + i * 1.7) % 3 === 0 ? 2 : 0; rect(g, x - 8 + i * 4, y - 6 - up, 5, 8, C.line); rect(g, x - 7 + i * 4, y - 5 - up, 3, 8, s); rect(g, x - 7 + i * 4, y - 5 - up, 3, 1, sl) }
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

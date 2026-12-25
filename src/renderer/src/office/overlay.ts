/** The parts of the furniture that move or shine: screens, fish, clock hands, water, lights. Drawn over the sprites each frame. */
import type { Job, LookSpec, Placed, Worker } from '../../../shared/office'
import { C } from '../room/art'
import { drawText, fontText, textWidth, wrap } from '../room/font'
import { portrait, TOPS } from './people'
import { drawModel } from './props'
import type { Lamp } from './world'

type G = CanvasRenderingContext2D
const r = (g: G, x: number, y: number, w: number, h: number, c: string): void => {
  g.fillStyle = c
  g.fillRect(Math.round(x), Math.round(y), w, h)
}

export interface Scene {
  t: number
  now: Date
  /** 0 by day to 1 at night. */
  dark: number
  name: string
  jobs: Job[]
  workers: Worker[]
  /** Things somebody is using right now, by id. */
  used: Set<string>
  /** Jobs whose card somebody took from the board. */
  held: Set<string>
  /** People at work, for how fast the servers blink. */
  busy: number
  applause: number
  /** Hide what flickers. */
  still: boolean
  /** The job board: 0 with the jobs, 1 with the awards, and in between while it turns over. */
  flip: number
  /** What the 3D printer makes, and how far it is. */
  print: { k: number; seed: number } | null
  /** `ports`: one for each cable, 2 with something going through. */
  net: { router: boolean; switch: boolean; ports: number[] }
}

/** The studio's name on its neon sign. */
const neonLines = (name: string): string[] => wrap(fontText(name), 58, 3)
/** The sign makes itself, as high as the name needs. */
export const neonSize = (name: string): { w: number; h: number } => ({ w: 64, h: neonLines(name).length * 9 + 8 })
export const NEON = ['#ff7ab8', '#6cf0c0', '#7cc4ff', '#ffc94a', '#c79bff']

const SKY: [number, string, string][] = [[0, '#7cc4ea', '#c4e9f5'], [0.5, '#c9788c', '#f3b37a'], [1, '#1b2350', '#34407c']]

/** The view from a window: sky, clouds or stars, and a hill. `w`×`h` at (x, y). */
function sky(g: G, x: number, y: number, w: number, h: number, s: Scene, seed: number): void {
  const [, a, b] = s.dark >= 1 ? SKY[2] : s.dark > 0 ? SKY[1] : SKY[0]
  r(g, x, y, w, h, a)
  r(g, x, y + h * 0.45, w, Math.ceil(h * 0.55), b)
  g.save()
  g.beginPath()
  g.rect(x, y, w, h)
  g.clip()
  if (s.dark >= 1) {
    for (let i = 0; i < 9; i++) if ((s.t * 0.6 + i * 1.7) % 6 > 0.5) r(g, x + ((i * 13 + seed * 7) % w), y + ((i * 5 + seed) % Math.floor(h * 0.6)), 1, 1, '#fff6dc')
    if (seed % 2 === 0) { r(g, x + w - 11, y + 4, 6, 6, '#fff2c4'); r(g, x + w - 13, y + 4, 4, 4, a) }
  } else for (let i = 0; i < 2; i++) {
    const cx = x + ((s.t * (1.2 + i * 0.5) + i * 23 + seed * 11) % (w + 24)) - 12
    r(g, cx - 6, y + 5 + i * 6, 13, 3, '#ffffff'); r(g, cx - 3, y + 3 + i * 6, 7, 2, '#ffffff')
  }
  const hill = s.dark >= 1 ? ['#24385a', '#1c2c48'] : ['#7fbf5e', '#5fa04e']
  for (let i = 0; i < w; i++) { const k = Math.round(3 + 2.5 * Math.sin((i + seed * 9) / 7)); r(g, x + i, y + h - k - 2, 1, k + 2, hill[0]); r(g, x + i, y + h - 2, 1, 2, hill[1]) }
  g.restore()
}

/** Draw the live parts of something whose sprite's top-left corner (without its outline) is at (x, y). */
export function drawLive(g: G, p: Placed, x: number, y: number, s: Scene): void {
  const { t } = s
  const on = s.used.has(p.id)
  const k = s.still ? 0 : t
  switch (p.item) {
    case 'window': {
      sky(g, x + 5, y + 6, 34, 26, s, p.x)
      r(g, x + 21, y + 6, 2, 26, C.woodL); r(g, x + 5, y + 18, 34, 2, C.woodL); r(g, x + 5, y + 18, 34, 1, C.woodH)
      break
    }
    case 'clock': {
      const h = ((s.now.getHours() % 12) + s.now.getMinutes() / 60) / 12
      const m = s.now.getMinutes() / 60
      for (const [a, len, c] of [[h, 3, C.ink], [m, 5, '#c0453c']] as const) for (let i = 0; i <= len; i++) r(g, x + 7 + Math.sin(a * Math.PI * 2) * i, y + 7 - Math.cos(a * Math.PI * 2) * i, 1, 1, c)
      break
    }
    case 'neon': {
      const c = NEON[p.tint % NEON.length]
      const lines = neonLines(s.name)
      const flick = !s.still && Math.floor(t * 9) % 97 === 3
      r(g, x + 1, y + 1, 62, lines.length * 9 + 6, '#241c30'); r(g, x + 1, y + 1, 62, 1, '#4a3f5c')
      lines.forEach((text, i) => {
        const w = textWidth(text)
        g.globalAlpha = flick ? 0.15 : 0.32
        r(g, x + 30 - w / 2, y + 2 + i * 9, w + 4, i < lines.length - 1 ? 9 : 13, c)
        g.globalAlpha = 1
        drawText(g, text, x + 32 - w / 2, y + 5 + i * 9, flick ? '#6b5a7a' : c)
      })
      break
    }
    case 'lights':
      for (let i = 0; i < 8; i++) {
        const bx = x + 4 + i * 8
        const lit = s.still || Math.floor(t * 1.5 + i) % 4 !== 0
        const c = [['#ffd166', '#ff7ab8', '#6cf0c0', '#7cc4ff'], ['#fff2a8', '#fff2a8', '#ffe07a', '#fff6dc'], ['#e5534b', '#4cb782', '#ffd166', '#e5534b']][p.tint % 3][i % 4]
        const by = y + 3 + Math.round(5 * Math.sin((((bx - x) % 16) / 16) * Math.PI))
        r(g, bx - 1, by, 3, 4, C.line); r(g, bx, by, 1, 3, lit ? c : '#6b5a4a'); r(g, bx - 1, by + 1, 3, 1, lit ? c : '#6b5a4a')
      }
      break
    case 'tv': {
      if (!on) { r(g, x + 25, y + 15, 1, 1, '#e5534b'); break }
      const f = Math.floor(k * 6)
      r(g, x + 4, y + 2, 24, 15, '#7cc4ea'); r(g, x + 4, y + 12, 24, 5, '#5fa04e')
      for (let i = 0; i < 3; i++) r(g, x + 4 + ((i * 9 + 48 - (f % 24)) % 24), y + 10 - (i % 2) * 3, 3, 3, '#c49a62')
      r(g, x + 10, y + 9 - (f % 8 < 4 ? [0, 3, 4, 2][f % 4] : 0), 2, 3, '#e5534b'); r(g, x + 5, y + 3, 6, 1, '#ffffff')
      break
    }
    case 'arcade': {
      const f = Math.floor(k * 5)
      r(g, x + 2, y + 9, 12, 12, '#0d1018')
      if (on) {
        for (let i = 0; i < 6; i++) r(g, x + 3 + (i % 3) * 4 + (f % 4 < 2 ? 0 : 1), y + 10 + Math.floor(i / 3) * 3, 2, 2, i % 2 ? '#6cf0c0' : '#ff7ab8')
        r(g, x + 3 + (Math.floor(k * 7) % 9), y + 19, 3, 1, '#ffd166'); r(g, x + 5 + ((f * 3) % 7), y + 18 - (f % 4), 1, 1, '#ffffff')
      } else if (f % 8 < 5) { r(g, x + 4, y + 13, 8, 1, '#ffd166'); r(g, x + 5, y + 15, 6, 1, '#ff7ab8') }
      break
    }
    case 'aquarium':
      for (const [i, c, sp] of [[0, '#f08a3c', 3.1], [1, '#ffd166', 2.3], [2, '#e5534b', 4]] as const) {
        const span = 24
        const q = (k * sp + i * 19) % (span * 2)
        const right = q < span
        const fx = x + 3 + (right ? q : span * 2 - q)
        const fy = y + 5 + i * 4 + Math.round(Math.sin(k * 1.4 + i * 2))
        r(g, fx, fy, 3, 2, c); r(g, right ? fx - 1 : fx + 3, fy - (Math.floor(k * 5) % 2), 1, 2, c); r(g, right ? fx + 2 : fx, fy, 1, 1, '#1a1a22')
      }
      for (let i = 0; i < 3; i++) { const q = (k * 5 + i * 5) % 14; r(g, x + 10 + (i % 2), y + 16 - q, 1, 1, '#d8f4ff') }
      break
    case 'jukebox': {
      const f = Math.floor(k * (on ? 6 : 1.4))
      for (let i = 0; i < 4; i++) { r(g, x, y + 6 + i * 7, 1, 5, NEON[(f + i) % NEON.length]); r(g, x + 16, y + 6 + i * 7, 1, 5, NEON[(f + i + 2) % NEON.length]) }
      if (on) r(g, x + 6 + (f % 5), y + 6, 1, 1, '#ffffff')
      break
    }
    case 'server': {
      const speed = 0.7 + s.busy * 2.4
      for (let i = 0; i < 7; i++) for (let j = 0; j < 2; j++) if ((Math.floor(k * speed * (1 + ((i * 3 + j) % 4) * 0.4)) + i * 5 + j * 3) % 3) r(g, x + 8 + j * 2, y + 5 + i * 5, 1, 1, i === 3 && s.busy ? '#ffc94a' : '#5fe39a')
      for (let i = 0; i < 7; i++) r(g, x + 3, y + 5 + i * 5, 2 + ((i + Math.floor(k * speed)) % 3), 1, '#3f8fd0')
      break
    }
    case 'coffee':
      if (on) { r(g, x + 7, y + 12, 1, 3, '#6b3a22'); r(g, x + 6, y + 15, 3, 1, '#6b3a22') }
      for (let i = 0; i < 3; i++) { const q = (k * 0.7 + i / 3) % 1; g.globalAlpha = 0.5 * (1 - q) * (on ? 1 : 0.5); r(g, x + 7 + Math.sin(q * 7 + i) * 1.6, y + 1 - q * 9, 2, 2, '#ffffff'); g.globalAlpha = 1 }
      break
    case 'cooler':
      if (on) for (let i = 0; i < 3; i++) { const q = (k * 1.6 + i / 3) % 1; r(g, x + 4 + i * 2, y + 10 - q * 8, 1, 1, '#ffffff') }
      break
    case 'vending':
      if (!s.still && Math.floor(t * 2) % 11 === 0) r(g, x + 2, y + 3, 9, 1, 'rgba(255,255,255,0.45)')
      break
    case 'fountain': {
      for (const [dx, dir] of [[-1, -1], [1, 1], [0, 0]]) for (let i = 0; i < 4; i++) { const q = (k * 1.5 + i / 4) % 1; r(g, x + 17 + dx + dir * q * 8, y + 5 - 5 * Math.sin(q * Math.PI) + q * q * 7, 1, 2, '#d8f4ff') }
      for (let i = 0; i < 5; i++) { const q = (k * 1.3 + i / 5) % 1; r(g, x + 9 + i * 4, y + 15 + q * 14, 1, 3, 'rgba(216,244,255,0.8)') }
      break
    }
    case 'fireplace': {
      // Flames of different heights, the brightest in the middle
      for (let i = 0; i < 14; i++) {
        const mid = 1 - Math.abs(i - 6.5) / 7.5
        const wave = 0.62 + 0.24 * Math.sin(k * 7 + i * 1.9) + 0.14 * Math.sin(k * 12.3 + i * 3.1)
        const n = Math.max(1, Math.round(15 * mid * wave))
        r(g, x + 10 + i, y + 39 - n, 1, n, '#e0502c')
        r(g, x + 10 + i, y + 39 - Math.round(n * 0.68), 1, Math.round(n * 0.68), '#ff9a3c')
        if (mid > 0.35) r(g, x + 10 + i, y + 39 - Math.round(n * 0.36), 1, Math.round(n * 0.36), '#ffe08a')
      }
      for (let i = 0; i < 3; i++) { const q = (k * 0.8 + i / 3) % 1; if (q < 0.8) r(g, x + 13 + i * 3 + Math.sin(q * 9 + i) * 2, y + 34 - q * 12, 1, 1, '#ffd166') }
      for (let i = 0; i < 4; i++) r(g, x + 12 + i * 3, y + 40, 2, 1, (Math.floor(k * 3) + i) % 3 ? '#ff7a3c' : '#c0402c')
      break
    }
    case 'popcorn':
      r(g, x + 5, y + 13, 7, 1, '#ffb35c')
      for (let i = 0; i < (on ? 7 : 2); i++) { const q = (k * (on ? 1.5 : 0.5) + i / 7) % 1; r(g, x + 3 + ((i * 5 + Math.floor(k * 1.5 + i / 7) * 3) % 11), y + 19 - Math.sin(q * Math.PI) * 6, 1, 1, i % 2 ? '#ffffff' : '#fff2c0') }
      break
    case 'teatrolley':
      for (let i = 0; i < 2; i++) { const q = (k * 0.6 + i / 2) % 1; g.globalAlpha = 0.5 * (1 - q); r(g, x + 11 + Math.sin(q * 6 + i) * 1.5, y + 3 - q * 7, 1, 2, '#ffffff'); g.globalAlpha = 1 }
      break
    case 'pinball': {
      const f = Math.floor(k * (on ? 8 : 1.5))
      for (const [i, bx, by, c] of [[0, 4, 22, '#ffd1e6'], [1, 10, 21, '#d4fff0'], [2, 7, 26, '#fff2c4']] as const) if ((f + i) % 3 === 0) r(g, x + bx, y + by, 3, 3, c)
      for (let i = 0; i < 4; i++) r(g, x + 4 + i * 3, y + 14, 2, 1, on || (f + i) % 4 ? '#ff9a3c' : '#5a3a1c')
      for (let i = 0; i < 4; i++) { const c = (f + i) % 2 ? '#fff2a8' : '#8f7434'; r(g, x + 1, y + 2 + i * 3, 1, 1, c); r(g, x + 15, y + 2 + i * 3, 1, 1, c) }
      if (on) {
        r(g, x + 8 + 5 * Math.sin(k * 3.1), y + 29 + 7 * Math.sin(k * 4.3 + 1), 2, 2, '#ffffff')
        if (f % 5 === 0) r(g, x + 5, y + 35, 3, 1, '#fff6dc')
      }
      break
    }
    case 'foosball': {
      // Rods with little players, which only move in a game
      const long = p.turn ? 32 : 13
      for (let i = 0; i < 6; i++) {
        const a = p.turn ? 6 + i * 5 : 6 + i * 7
        const slide = on ? Math.round(2 * Math.sin(k * (3 + (i % 3)) + i * 2)) : 0
        const c = i % 2 ? '#3f6ea8' : '#e0533f'
        const own = p.turn ? [6, 13, 20] : [7, 13]
        if (p.turn) { r(g, x + 1, y + a, 30, 1, '#c4c9d4'); for (const q of own) { r(g, x + q + slide, y + a - 1, 3, 3, c); r(g, x + q + slide, y + a - 1, 3, 1, '#ffe0c0') } }
        else { r(g, x + a, y + 3, 1, 17, '#c4c9d4'); for (const q of own) { r(g, x + a - 1, y + q - 1 + slide, 3, 3, c); r(g, x + a - 1, y + q - 1 + slide, 3, 1, '#ffe0c0') } r(g, x + a - 1, y + 21 + slide, 3, 3, '#30303a') }
      }
      if (on) { const [u, v] = [Math.sin(k * 2.3) * 0.5 + 0.5, Math.sin(k * 3.7 + 1) * 0.5 + 0.5]; r(g, x + (p.turn ? 5 + v * 20 : 5 + u * 36), y + (p.turn ? 5 + u * (long - 3) : 6 + v * 9), 2, 2, '#ffffff') }
      break
    }
    case 'phonebooth':
      if (s.dark > 0 || on) { r(g, x + 2, y + 5, 12, 1, '#ffffff'); r(g, x + 2, y + 12, 12, 1, '#fff2a8') }
      break
    case 'printer3d': {
      const n = s.print ? Math.floor(s.print.k * 6) : 0
      if (s.print) drawModel(g, x + 5, y + 14, s.print.seed, s.print.k, false)
      const hx = !s.print ? 1 : 4 + ((k * 7) % 8 < 4 ? (k * 7) % 4 : 4 - ((k * 7) % 4))
      r(g, x + 2, y + 4, 12, 1, '#6b737d'); r(g, x + hx + 1, y + 4, 2, 9 - n, '#c4c9d4'); r(g, x + hx + 1, y + 13 - n, 1, 1, '#ffd166')
      break
    }
    case 'network': {
      const { router, switch: hub, ports } = s.net
      if (router) {
        for (const [dx, dy] of [[2, 0], [11, 0]]) { r(g, x + dx, y - 6 + dy, 2, 7, C.line); r(g, x + dx, y - 6 + dy, 1, 6, '#5a5e6a') }
        r(g, x + 1, y, 13, 5, C.line); r(g, x + 2, y + 1, 11, 3, '#e8ecf0'); r(g, x + 2, y + 3, 11, 1, '#b7c0ca')
        const busy = ports.includes(2)
        r(g, x + 3, y + 2, 1, 1, '#4cb782')
        for (let i = 0; i < 3; i++) r(g, x + 5 + i * 2, y + 2, 1, 1, busy && !s.still && Math.floor(k * 9 + i * 1.7) % 3 === 0 ? '#ffc94a' : '#5fe39a')
      }
      if (hub) {
        r(g, x + 2, y + 9, 11, 8, '#2f5f8a'); r(g, x + 2, y + 9, 11, 1, '#5b8fbf')
        // A light over each socket
        for (let i = 0; i < 12; i++) {
          const px = x + 3 + (i % 6) * 2 - (i % 6 > 4 ? 1 : 0)
          const py = y + 11 + Math.floor(i / 6) * 3
          r(g, px, py + 1, 1, 1, '#10141c')
          if (ports[i]) r(g, px, py, 1, 1, ports[i] === 2 ? (s.still || Math.floor(k * 11 + i * 2.3) % 3 ? '#8dffc4' : '#ffc94a') : '#3f8f6a')
        }
      }
      break
    }
    case 'printer':
      if (on) { const q = Math.min(9, Math.floor((k * 6) % 12)); r(g, x + 3, y + 11, 9, q, '#fff6dc'); if (q > 3) r(g, x + 5, y + 13, 5, 1, '#9c8a68') }
      break
    case 'lamp':
      break
    case 'board': {
      // A card for each job: the colour is its worker's, the pin tells how it stands
      const cards = s.jobs.slice(-12)
      cards.forEach((j, i) => {
        const cx = x + 4 + (i % 6) * 6 + (i % 2)
        const cy = y + 5 + Math.floor(i / 6) * 11
        const w = s.workers.find((q) => q.id === j.worker)
        if (s.held.has(j.id)) { r(g, cx, cy, 5, 8, '#a98148'); r(g, cx + 2, cy - 1, 1, 2, '#ffc94a'); return }
        r(g, cx, cy, 5, 8, j.status === 'running' ? '#ffffff' : '#fff0c8'); r(g, cx, cy, 5, 2, ink(w))
        r(g, cx + 1, cy + 4, 3, 1, '#9c8a68'); r(g, cx + 1, cy + 6, 2, 1, '#9c8a68')
        r(g, cx + 2, cy - 1, 1, 2, j.status === 'running' ? (Math.floor(t * 2) % 2 ? '#ffc94a' : '#e5a02c') : j.status === 'done' ? '#3f8f3a' : '#c0392b')
      })
      break
    }
    case 'trophies': {
      const n = Math.min(12, Math.floor(s.applause / 10))
      for (let i = 0; i < n; i++) {
        const cx = x + 5 + (i % 4) * 6
        const cy = y + 5 + Math.floor(i / 4) * 10
        r(g, cx, cy, 5, 3, '#f6c945'); r(g, cx, cy, 5, 1, '#fff0a8'); r(g, cx + 2, cy + 3, 1, 2, '#dd9f2c'); r(g, cx + 1, cy + 5, 3, 1, '#a96f1b')
      }
      break
    }
  }
}

/** The colour a worker's cards have. */
const ink = (w: Worker | undefined): string => (w ? TOPS[w.look.top % TOPS.length].slice(0, 7) : '#9aa3ad')

const faces = new WeakMap<LookSpec, HTMLCanvasElement>()

/** The job board. It turns over: jobs on one side, the employee of the hour on the other. (x, y) is its sprite's corner. */
export function drawBoard(g: G, img: HTMLCanvasElement, p: Placed, x: number, y: number, s: Scene, w: Worker | null): void {
  const PANEL = 34
  const f = w ? s.flip : 0
  const k = Math.abs(Math.cos(f * Math.PI))
  if (k < 1) {
    for (const dx of [5, 40]) { r(g, x + dx - 1, y + 16, 5, PANEL - 16, C.line); r(g, x + dx, y + 16, 3, PANEL - 16, C.woodD) }
    g.drawImage(img, 0, PANEL, img.width, img.height - PANEL, x, y + PANEL, img.width, img.height - PANEL)
    const h = Math.max(3, Math.round(PANEL * k))
    g.drawImage(img, 0, 0, img.width, PANEL, x, y + ((PANEL - h) >> 1), img.width, h)
    if (k < 0.97) return
  } else g.drawImage(img, x, y)
  if (f < 0.5 || !w) { drawLive(g, p, x + 1, y + 1, s); return }
  r(g, x + 4, y + 4, 40, 26, '#6e2b3a'); r(g, x + 4, y + 4, 40, 1, '#8f4152'); r(g, x + 4, y + 29, 40, 1, '#4e1c28')
  let face = faces.get(w.look)
  if (!face) faces.set(w.look, (face = portrait(w.look, 'happy')))
  r(g, x + 5, y + 4, 26, 26, '#c79a3e')
  g.drawImage(face, 1, 1, 24, 24, x + 6, y + 5, 24, 24)
  drawIcon(g, 'star', x + 34, y + 7)
  const n = String(w.won)
  drawText(g, n, x + 38 - textWidth(n) / 2, y + 17, '#ffe08a')
}

/** A job's card, in somebody's hand or on their desk. */
export function drawCard(g: G, x: number, y: number, w: Worker | undefined): void {
  r(g, x - 1, y - 1, 7, 9, C.line); r(g, x, y, 5, 7, '#ffffff'); r(g, x, y, 5, 2, ink(w)); r(g, x + 1, y + 3, 3, 1, '#9c8a68'); r(g, x + 1, y + 5, 2, 1, '#9c8a68')
}

/** The light something gives off at night, or null. (x, y) is the top-left corner of its sprite. */
export function lampOf(p: Placed, x: number, y: number, s: Scene): Lamp | null {
  switch (p.item) {
    case 'lamp': return { x: x + 7, y: y + 14, r: 70, a: 0.85 }
    case 'neon': return { x: x + 32, y: y + 12, r: 60, a: 0.8 }
    case 'lights': return { x: x + 32, y: y + 10, r: 56, a: 0.6 }
    case 'tv': return s.used.has(p.id) ? { x: x + 16, y: y + 14, r: 60, a: 0.8 } : null
    case 'arcade': return { x: x + 8, y: y + 14, r: 34, a: 0.75 }
    case 'jukebox': return { x: x + 8, y: y + 16, r: 40, a: 0.75 }
    case 'aquarium': return { x: x + 16, y: y + 10, r: 38, a: 0.75 }
    case 'vending': return { x: x + 8, y: y + 16, r: 32, a: 0.7 }
    case 'server': return { x: x + 8, y: y + 20, r: 22, a: 0.5 }
    case 'fireplace': return { x: x + 17, y: y + 36, r: s.still ? 66 : 66 + 2 * Math.sin(s.t * 6), a: 0.9 }
    case 'popcorn': return { x: x + 8, y: y + 16, r: 30, a: 0.65 }
    case 'pinball': return { x: x + 8, y: y + 20, r: 36, a: 0.7 }
    case 'phonebooth': return { x: x + 8, y: y + 18, r: 30, a: 0.65 }
  }
  return null
}

/* ---------- Small signs above people's heads ---------- */

export type Icon = 'heart' | 'note' | 'zzz' | 'sweat' | 'cup' | 'bang' | 'dots' | 'star' | 'coin' | 'bulb' | 'food' | 'check' | 'cross' | 'angry' | 'clap' | 'cloud'
const ICONS: Record<Icon, [string[], Record<string, string>]> = {
  heart: [['.rr.rr.', 'rprrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'], { r: '#e5534b', p: '#ffb0a8' }],
  note: [['..bbbb', '..b..b', '..b..b', 'bbb.bb', 'bbbbbb', '.b..b.'], { b: '#3f5a8c' }],
  zzz: [['bbbb...', '..b....', '.b.....', 'bbbb.bb', '......b', '....bb.', '....bbb'], { b: '#5b79ae' }],
  sweat: [['..b..', '..b..', '.bbb.', 'bwbbb', 'bwbbb', '.bbb.'], { b: '#58a8d8', w: '#d8f4ff' }],
  cup: [['.s..s.', 's..s..', 'wwwww.', 'wwwwww', 'wwwwww', '.www..'], { w: '#c96442', s: '#c4bda8' }],
  bang: [['rr', 'rr', 'rr', 'rr', '..', 'rr', 'rr'], { r: '#d9482b' }],
  dots: [['bb.bb.bb', 'bb.bb.bb'], { b: '#5b3320' }],
  star: [['...y...', '..yyy..', 'yyywyyy', '.yyyyy.', '.yy.yy.', '.y...y.'], { y: '#f0b02c', w: '#fff6dc' }],
  coin: [['.yyy.', 'ywyyo', 'yyyyo', 'yyyyo', '.ooo.'], { y: '#f6c945', w: '#fff6dc', o: '#a96f1b' }],
  bulb: [['.yyy.', 'ywyyy', 'yyyyy', '.yyy.', '.ggg.', '..g..'], { y: '#f7d94a', w: '#ffffff', g: '#6b737d' }],
  food: [['.oooo.', 'oooooo', 'gggggg', 'rrrrrr', 'oooooo'], { o: '#d8a13c', g: '#5fa04e', r: '#c0453c' }],
  check: [['.....g', '....gg', 'g..gg.', 'gggg..', '.gg...'], { g: '#3f8f3a' }],
  cross: [['r...r', 'rr.rr', '.rrr.', 'rr.rr', 'r...r'], { r: '#c0392b' }],
  angry: [['.r..r.', 'rr..rr', '......', 'rr..rr', '.r..r.'], { r: '#d9482b' }],
  clap: [['.s..s.', 'ss..ss', 'sss.ss', 'ssssss', '.ssss.', '..ss..'], { s: '#e8a878' }],
  cloud: [['..www..', '.wwwww.', 'wwwwwww', '.wwwww.'], { w: '#ffffff' }]
}
export const iconSize = (i: Icon): [number, number] => [ICONS[i][0][0].length, ICONS[i][0].length]
export function drawIcon(g: G, i: Icon, x: number, y: number): void {
  const [rows, key] = ICONS[i]
  rows.forEach((row, j) => { for (let k = 0; k < row.length; k++) if (row[k] !== '.') r(g, x + k, y + j, 1, 1, key[row[k]]) })
}

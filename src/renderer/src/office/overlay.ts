/** The parts of the furniture that move or shine: screens, fish, clock hands, water, lights. Drawn over the sprites each frame. */
import type { Job, Placed, Worker } from '../../../shared/office'
import { C } from '../room/art'
import { drawText, fontText, textWidth, wrap } from '../room/font'
import { TOPS } from './people'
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
  /** People at work, for how fast the servers blink. */
  busy: number
  applause: number
  /** Hide what flickers. */
  still: boolean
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
    case 'printer3d': {
      const q = (k * 0.05) % 1
      const n = Math.floor(q * 8)
      for (let i = 0; i < n; i++) r(g, x + 5 + (i > 5 ? 1 : 0), y + 13 - i, i > 5 ? 4 : 6, 1, i % 2 ? '#ff9f5a' : '#e58660')
      const hx = 4 + ((k * 7) % 8 < 4 ? (k * 7) % 4 : 4 - ((k * 7) % 4))
      r(g, x + 2, y + 4, 12, 1, '#6b737d'); r(g, x + hx + 1, y + 4, 2, 9 - n, '#c4c9d4'); r(g, x + hx + 1, y + 13 - n, 1, 1, '#ffd166')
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
        r(g, cx, cy, 5, 8, j.status === 'running' ? '#ffffff' : '#fff0c8'); r(g, cx, cy, 5, 2, w ? TOPS[w.look.top % TOPS.length].slice(0, 7) : '#9aa3ad')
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

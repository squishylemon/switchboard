/** Games, music and toys. */
import { shade, type Drawings, type Pen } from './pen'

const LEAF = shade('#4f9a4a')
const LIGHT = shade('#ffe08a')
const STEEL = shade('#aab4be')
const BRASS = shade('#e0b840')
const ROPE = shade('#dcc08c')
const FELT = shade('#2f7f56')
const WHITE = shade('#f7f3ea')
const DARK = '#2a1a22'

/** The table for air hockey, seen along `w`; the goals are at the ends, or above and below. */
const airhockey = (p: Pen): void => {
  const { px } = p
  const long = p.w > p.h
  const d = p.h - 16 // how deep the top is
  p.legs(3, p.h - 8, p.w - 6, 8)
  p.box(0, d - 2, p.w, 11, p.main, true); p.ornament(8, d + 4, p.w - 16)
  const m = p.style.edge === 'band' ? p.trim : p.main
  px(1, 0, p.w - 2, d, m[0]); px(0, 1, p.w, d - 2, m[0]); px(1, 0, p.w - 2, 1, m[1]); px(0, d - 1, p.w, 2, m[2])
  // The field with its little holes, and the lines
  const [x, y, w, h] = [3, 3, p.w - 6, d - 6]
  px(x, y, w, h, '#eef6fa'); px(x, y, w, 1, '#b8c8d4'); px(x, y, 1, h, '#b8c8d4')
  for (let j = 2; j < h; j += 3) for (let i = 2; i < w; i += 3) px(x + i, y + j, 1, 1, '#cfdde6')
  const [cx, cy] = [p.w >> 1, d >> 1]
  p.oval(cx, cy, 6.4, 6, shade(p.accent[0])); p.oval(cx, cy, 5.4, 5, ['#eef6fa', '#eef6fa', '#eef6fa'])
  if (long) { px(cx - 1, y, 2, h, '#d2483f'); for (const k of [x + 11, p.w - 15]) px(k, y, 1, h, '#3f7fc0'); for (const k of [0, p.w - 4]) px(k, cy - 4, 4, 8, DARK) }
  else { px(x, cy - 1, w, 2, '#d2483f'); for (const k of [y + 9, d - 13]) px(x, k, w, 1, '#3f7fc0'); for (const k of [0, d - 4]) px(cx - 4, k, 8, 4, DARK) }
  // Two mallets and the puck
  const mallet = (a: number, b: number, c: string): void => { const s = shade(c); p.oval(a, b + 1, 4, 3, [s[2], s[2], s[2]]); p.oval(a, b, 4, 3, s); px(a - 1, b - 2, 2, 3, s[1]) }
  if (long) { mallet(12, cy - 2, '#e8504a'); mallet(p.w - 11, cy + 3, '#3f8fe0'); p.oval(cx + 9, cy - 3, 3, 2, shade('#2f3340')) }
  else { mallet(cx - 4, 11, '#e8504a'); mallet(cx + 4, d - 11, '#3f8fe0'); p.oval(cx + 5, cy - 7, 3, 2, shade('#2f3340')) }
}

export const FUN: Drawings = {
  boardgames: {
    w: 14, h: 38, up: 1,
    draw: (p) => {
      const { px } = p
      p.legs(1, 34, 12, 4)
      // A chessboard leans on top, a pawn stands in front
      px(1, 0, 10, 10, DARK); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) px(2 + i * 2, 1 + j * 2, 2, 2, (i + j) % 2 ? '#7a4a2e' : '#f3e2b8')
      p.box(0, 9, 14, 26)
      px(11, 5, 2, 2, WHITE[0]); px(11, 7, 1, 1, WHITE[0]); px(10, 8, 4, 1, WHITE[0])
      px(1, 11, 12, 13, p.main[2]); px(1, 11, 12, 1, DARK)
      for (const [x, y, w, c] of [[2, 21, 10, '#d2483f'], [3, 18, 9, '#3f7fc0'], [2, 15, 9, '#f0c23c'], [4, 13, 7, '#5fa85a']] as const) { const h = y === 13 ? 2 : 3; px(x, y, w, h, c); px(x, y, w, 1, 'rgba(255,255,255,0.4)'); px(x + 2, y + 1, 3, 1, '#ffffff'); px(x + w - 1, y, 1, h, 'rgba(30,12,28,0.35)') }
      px(1, 25, 12, 9, p.second[0]); p.pattern(1, 25, 12, 9, p.second); px(1, 25, 12, 1, p.second[1]); px(1, 33, 12, 1, p.second[2])
      p.ornament(1, 29, 12)
    }
  },
  radio: {
    w: 14, h: 34, up: 1,
    draw: (p) => {
      const { px } = p
      p.legs(1, 25, 12, 9)
      p.top(0, 18, 14, 3, p.main, 1); p.box(1, 21, 12, 6, p.main); p.ornament(1, 24, 12)
      // The radio: an arch, a box or steps
      p.line(11, 7, 13, 0, STEEL[0]); px(13, 0, 1, 1, STEEL[1])
      const y = p.style.edge === 'round' || p.style.edge === 'bevel' ? 4 : 7
      if (y === 4) p.crown(0, y, 14, p.second)
      p.box(0, 7, 14, 12, p.second, true)
      // The lit scale, the slats of the speaker, two knobs
      px(1, 8, 12, 4, p.trim[2]); px(2, 9, 10, 2, LIGHT[0]); px(2, 9, 10, 1, LIGHT[1]); px(8, 8, 1, 4, '#d2483f')
      px(1, 13, 8, 5, p.trim[2]); for (const k of [13, 15, 17]) px(1, k, 8, 1, p.trim[1])
      for (const k of [13, 16]) { px(10, k, 2, 2, p.accent[0]); px(10, k, 1, 1, p.accent[1]) }
    }
  },
  guitar: {
    w: 14, h: 38, up: 1,
    draw: (p) => {
      const { px } = p
      const e = p.style.edge
      p.legs(2, 32, 10, 6)
      px(1, 31, 12, 2, p.trim[2])
      // The body: a figure eight, a block, two horns or a V
      const half = (j: number): number => e === 'round' ? [3, 4, 5, 5, 4, 4, 5, 6, 7, 7, 7, 7, 7, 6, 4][j] : e === 'square' ? [4, 6, 6, 4, 4, 4, 7, 7, 7, 7, 7, 7, 7, 5, 5][j] : e === 'band' ? [6, 7, 6, 5, 4, 5, 6, 6, 7, 7, 7, 6, 6, 5, 3][j] : [2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 7, 7, 7][j]
      p.g.save(); p.g.beginPath()
      for (let j = 0; j < 15; j++) { const k = half(j); if (e === 'bevel' && j > 10) { const n = (j - 10); p.g.rect(7 - k, 17 + j, 7 - n, 1); p.g.rect(7 + n, 17 + j, 7 - n, 1) } else p.g.rect(7 - k, 17 + j, k * 2, 1) }
      p.g.clip()
      px(0, 17, 14, 15, p.main[0]); p.pattern(0, 17, 14, 15, p.main); px(0, 17, 1, 15, p.main[1]); px(12, 17, 2, 15, p.main[2]); px(0, 30, 14, 2, p.main[2])
      p.g.restore()
      if (e === 'round' || e === 'square') p.oval(7, 21, 3, 3, [DARK, DARK, DARK]); else { px(4, 21, 6, 1, STEEL[0]); px(4, 23, 6, 1, STEEL[1]) }
      px(5, 28, 4, 1, p.trim[2]); p.ornament(1, 26, 12)
      // Neck, frets, strings and the head with its pegs
      px(6, 4, 3, 17, p.trim[0]); px(6, 4, 1, 17, p.trim[1]); for (let y = 6; y < 20; y += 3) px(6, y, 3, 1, STEEL[1]); px(7, 5, 1, 23, '#f3ead2')
      px(5, 0, 5, 5, p.trim[0]); px(5, 0, 5, 1, p.trim[1]); for (const y of [1, 3]) { px(4, y, 1, 1, STEEL[1]); px(10, y, 1, 1, STEEL[1]) }
    }
  },
  drums: {
    w: 32, h: 34, up: 1,
    draw: (p) => {
      const { px } = p
      const shell = (x: number, y: number, w: number, h: number): void => { p.box(x, y, w, h, p.main, true, 'square'); px(x, y + h - 2, w, 1, STEEL[0]); p.oval(x + (w >> 1), y, w / 2 + 0.4, 3, STEEL); p.oval(x + (w >> 1), y, w / 2 - 0.6, 2, WHITE) }
      // Cymbals on their stands
      for (const [x, y] of [[5, 5], [27, 3]]) { px(x, y, 1, 28, STEEL[0]); p.line(x, 28, x - 3, 33, STEEL[2]); p.line(x, 28, x + 3, 33, STEEL[2]) }
      shell(8, 10, 8, 9); shell(17, 10, 8, 9)
      for (const [x, y] of [[5, 5], [27, 3]]) { p.oval(x, y, 5, 2, BRASS); px(x - 5, y, 10, 1, BRASS[0]); px(x - 3, y - 1, 4, 1, BRASS[1]); px(x - 1, y - 2, 2, 1, BRASS[2]) }
      p.legs(23, 28, 9, 6); shell(23, 19, 9, 11)
      p.legs(0, 26, 8, 8); shell(0, 20, 8, 7)
      // The large one in front carries the sign
      p.oval(16, 24, 9.4, 9, p.trim); p.oval(16, 24, 8.4, 8, p.second); p.oval(16, 24, 6.4, 6, [p.second[0], p.second[0], p.second[0]])
      p.emblem(16, 24)
    }
  },
  organ: {
    w: 30, h: 46, up: 1,
    draw: (p) => {
      const { px } = p
      const e = p.style.edge
      p.legs(1, 42, 28, 4)
      // Pipes, in an order that follows the edge: a hill, a valley, steps or two towers
      px(1, 14, 28, 14, p.main[2])
      for (let i = 0; i < 9; i++) {
        const k = Math.abs(i - 4)
        const top = e === 'round' ? k * 2 : e === 'bevel' ? [0, 3, 6, 5, 2, 5, 6, 3, 0][i] : e === 'band' ? (4 - k) * 2 : [0, 0, 3, 3, 6, 6, 9, 9, 9][i]
        const x = 2 + i * 3
        px(x, top, 3, 27 - top, p.trim[0]); px(x, top, 1, 27 - top, p.trim[1]); px(x + 2, top, 1, 27 - top, p.trim[2]); px(x, top, 3, 1, DARK); px(x, 21 - (i % 2), 2, 2, DARK)
      }
      p.box(0, 24, 30, 4, p.main); for (const x of [0, 27]) p.box(x, 10, 3, 15, p.main)
      // Keys stick out in front
      p.box(0, 27, 30, 16, p.main); px(1, 28, 28, 5, '#fbf6e6'); for (let i = 2; i < 28; i += 2) px(i, 28, 1, 5, '#b8ae98'); for (let i = 3; i < 28; i += 4) px(i, 28, 2, 3, DARK)
      px(0, 33, 30, 2, p.trim[0]); px(0, 33, 30, 1, p.trim[1])
      px(2, 35, 26, 7, p.second[0]); p.pattern(2, 35, 26, 7, p.second); px(2, 35, 26, 1, p.second[2]); p.ornament(3, 38, 24)
      px(11, 21, 8, 6, '#fbf6e6'); px(12, 23, 6, 1, '#6a5a5a'); px(12, 25, 5, 1, '#6a5a5a')
    }
  },
  airhockey: { w: 62, h: 42, up: 1, draw: airhockey, side: { w: 32, h: 72, up: 1, draw: airhockey } },
  cardtable: {
    w: 32, h: 32, up: 1,
    draw: (p) => {
      const { px } = p
      const e = p.style.edge
      p.legs(4, 20, 24, 12)
      p.box(3, 19, 26, 9, p.main, true); p.ornament(5, 24, 22)
      // The top: round, square, with cut corners or a metal rim; felt in the middle
      const at = (y0: number, by: number, m: string): void => {
        const h = 21 - by * 2
        for (let j = 0; j < h; j++) { const v = Math.min(j, h - 1 - j); const cut = e === 'round' ? [7, 5, 3, 2, 1, 1][v] ?? 0 : e === 'bevel' ? Math.max(0, 6 - v) : e === 'band' ? [2, 1][v] ?? 0 : 0; px(by + cut, y0 + by + j, 32 - (by + cut) * 2, 1, m) }
      }
      const rim = e === 'band' ? p.trim : p.second
      at(2, 0, rim[2]); at(0, 0, rim[0]); at(0, 2, FELT[2]); at(0, 3, FELT[0]); px(9, 0, 14, 1, rim[1])
      // Two hands of cards, one open, and chips
      const card = (x: number, y: number, c: string): void => { px(x, y, 4, 5, '#fffdf4'); px(x + 3, y, 1, 5, '#cbbf9f'); px(x + 1, y + 1, 1, 2, c) }
      card(8, 12, '#d2483f'); card(11, 11, DARK); card(14, 12, '#d2483f')
      for (const x of [15, 18]) { px(x, 4, 4, 4, '#c0403c'); px(x + 1, 5, 2, 2, '#f4c0b0'); px(x + 3, 4, 1, 4, '#8a2a30') }
      for (const [x, y, c] of [[22, 13, '#3f7fc0'], [22, 11, '#3f7fc0'], [25, 12, '#f0c23c'], [8, 6, '#d2483f']] as const) { px(x, y, 3, 2, c); px(x, y, 3, 1, 'rgba(255,255,255,0.5)') }
    }
  },
  toybox: {
    w: 14, h: 28, up: 1,
    draw: (p) => {
      const { px } = p
      p.legs(1, 25, 12, 3)
      // The open lid behind; a bear, a ball and a windmill look out
      p.box(0, 4, 14, 8, p.second); px(1, 6, 12, 5, p.second[2])
      px(10, 3, 1, 10, WHITE[0]); px(8, 1, 3, 2, '#e8504a'); px(11, 0, 2, 3, '#f0c23c'); px(11, 3, 3, 2, '#4a9fd0'); px(9, 3, 2, 3, '#5fb07a')
      px(1, 5, 2, 2, '#a8703c'); px(5, 5, 2, 2, '#a8703c'); px(1, 6, 6, 7, '#c08a50'); px(1, 6, 6, 1, '#dca870'); px(2, 8, 1, 1, DARK); px(5, 8, 1, 1, DARK); px(3, 9, 2, 2, '#f0d8a8'); px(3, 9, 1, 1, DARK)
      p.oval(10, 12, 3, 3, shade('#e8504a')); px(9, 10, 1, 4, WHITE[0])
      p.box(0, 13, 14, 13, p.main, true); px(0, 13, 14, 2, p.trim[0]); px(0, 13, 14, 1, p.trim[1])
      p.emblem(7, 20)
    }
  },
  puppets: {
    w: 30, h: 46, up: 1,
    draw: (p) => {
      const { px } = p
      p.legs(1, 43, 28, 3)
      p.crown(0, 0, 30); p.box(0, 4, 30, 40)
      p.ornament(3, 6, 24)
      // The stage: a sky, a hill and two puppets
      px(3, 10, 24, 18, '#8cc8e8'); px(3, 10, 24, 1, '#4f86a8'); px(3, 23, 24, 5, LEAF[0]); px(3, 23, 24, 1, LEAF[1]); p.oval(21, 14, 2, 2, LIGHT)
      px(9, 16, 5, 5, '#f0c49a'); px(8, 14, 7, 2, '#e0b23c'); px(8, 13, 1, 1, '#e0b23c'); px(11, 13, 1, 1, '#e0b23c'); px(14, 13, 1, 1, '#e0b23c'); px(10, 18, 1, 1, DARK); px(12, 18, 1, 1, DARK); px(8, 21, 7, 7, '#c0403c'); px(7, 22, 1, 3, '#f0c49a')
      px(17, 17, 6, 5, '#5fa84a'); px(16, 19, 3, 2, '#5fa84a'); px(18, 18, 1, 1, '#ffffff'); px(18, 22, 5, 6, '#4a8a3c'); px(23, 18, 1, 8, '#e8a03c'); px(16, 20, 2, 1, '#e8504a')
      // Curtains, held open
      for (const r of [false, true]) for (let j = 0; j < 18; j++) { const w = j < 10 ? 6 - (j >> 2) : 4; const x = r ? 27 - w : 3; px(x, 10 + j, w, 1, p.accent[0]); px(r ? x : x + w - 1, 10 + j, 1, 1, p.accent[1]); px(r ? x + w - 2 : x + 1, 10 + j, 1, 1, p.accent[2]) }
      for (let i = 0; i < 24; i++) px(3 + i, 9, 1, 2 + (i % 6 === 0 || i % 6 === 5 ? 0 : 1), i % 6 === 5 ? p.accent[2] : p.accent[0])
      px(0, 28, 30, 2, p.trim[0]); px(0, 28, 30, 1, p.trim[1])
      px(2, 31, 26, 11, p.second[0]); p.pattern(2, 31, 26, 11, p.second); px(2, 31, 26, 1, p.second[2]); px(2, 41, 26, 1, p.second[1])
      p.emblem(15, 36)
    }
  },
  musicbox: {
    w: 14, h: 32, up: 1,
    draw: (p) => {
      const { px } = p
      p.legs(1, 25, 12, 7)
      // The lid stands open, with a mirror; a dancer turns in front of it
      p.box(0, 0, 14, 15, p.main); px(2, 2, 10, 12, '#a9cfdc'); px(2, 2, 10, 1, '#6f98a8'); p.line(3, 10, 8, 5, '#d8f0f6')
      px(6, 3, 2, 1, '#6b3a22'); px(6, 4, 2, 2, '#f0c49a'); px(4, 4, 1, 3, '#f0c49a'); px(9, 4, 1, 3, '#f0c49a'); px(5, 6, 4, 2, '#e8608a'); px(3, 8, 8, 2, '#f8a8c0'); px(4, 8, 6, 1, '#ffd8e4'); px(6, 10, 1, 4, '#f0c49a'); px(8, 9, 2, 1, '#f0c49a')
      px(4, 13, 6, 2, BRASS[0]); px(4, 13, 6, 1, BRASS[1])
      p.box(0, 15, 14, 11, p.main, true); px(0, 15, 14, 2, p.trim[0]); px(0, 15, 14, 1, p.trim[1])
      px(1, 18, 12, 6, p.second[0]); p.ornament(1, 21, 12)
    }
  },
  swing: {
    w: 32, h: 46, up: 1,
    draw: (p) => {
      const { px } = p
      const [c, l, d] = p.trim
      // The frame: slanting posts, or a hoop for round styles
      if (p.style.edge === 'round') { for (const [by, m] of [[0, d], [1, c]] as const) for (let j = by; j < 42; j++) { const k = j < 16 ? Math.round((16 - by) * Math.sqrt(1 - ((16 - j) / (16 - by + 0.01)) ** 2)) : 16 - by; const t = j < 3 + by ? k * 2 : 3; if (k > 0) { px(16 - k, j, Math.min(t, k), 1, m); px(16 + k - Math.min(t, k), j, Math.min(t, k), 1, m) } } px(1, 16, 1, 26, l) }
      else { px(3, 0, 26, 4, c); px(3, 0, 26, 1, l); px(3, 3, 26, 1, d); for (let j = 2; j < 42; j++) { const k = Math.round((j / 42) * 4); px(4 - k, j, 3, 1, c); px(4 - k, j, 1, 1, l); px(25 + k, j, 3, 1, d) } }
      px(0, 41, 7, 3, c); px(0, 41, 7, 1, l); px(25, 41, 7, 3, d); px(0, 44, 32, 1, d); px(0, 43, 32, 1, c)
      // Ropes, a back, a soft seat
      for (const x of [8, 22]) for (let j = 3; j < 34; j++) px(x + (j % 2), j, 1, 1, j % 2 ? ROPE[2] : ROPE[1])
      p.box(6, 18, 20, 11, p.main, true); p.emblem(16, 23)
      p.cushion(6, 28, 20, 5); p.box(5, 32, 22, 4, p.main)
    }
  },
  terrarium: {
    w: 30, h: 42, up: 1,
    draw: (p) => {
      const { px } = p
      p.legs(1, 37, 28, 5)
      p.box(0, 24, 30, 14)
      p.doors(2, 30, 27, 7, 2, p.second); p.ornament(2, 27, 26)
      // Glass, with plants, a stone and a lizard under a lamp
      p.crown(0, 0, 30, p.trim); px(1, 4, 28, 20, '#cfeaea'); px(2, 4, 26, 3, '#f6f2c4')
      for (const [x, y, m] of [[3, 9, LEAF[2]], [7, 6, LEAF[0]], [10, 11, LEAF[1]]] as const) p.line(7, 20, x, y, m, 2)
      for (const [x, y] of [[24, 9], [21, 12], [26, 13]]) { p.oval(x, y, 3, 3, LEAF); px(x, y, 1, 21 - y, LEAF[2]) }
      px(2, 20, 26, 4, '#7a5234'); px(2, 20, 26, 1, '#5fa04e'); px(2, 22, 26, 1, '#c9a26a')
      p.oval(15, 19, 5, 3, shade('#8a8e94'))
      px(12, 14, 6, 2, '#f0a03c'); px(17, 13, 3, 3, '#f0a03c'); px(19, 13, 1, 1, DARK); px(10, 15, 3, 1, '#d0802c'); px(9, 16, 2, 1, '#d0802c'); px(13, 16, 1, 1, '#d0802c'); px(17, 16, 1, 1, '#d0802c')
      p.line(4, 14, 9, 7, '#ffffff'); p.line(6, 15, 9, 11, '#f0ffff')
      for (const x of [0, 28]) { px(x, 4, 2, 20, p.trim[0]); px(x, 4, 1, 20, p.trim[1]) } px(0, 23, 30, 2, p.trim[0]); px(0, 23, 30, 1, p.trim[1])
    }
  },
  scratcher: {
    w: 14, h: 34, up: 1,
    draw: (p) => {
      const { px } = p
      // A soft place on top, the post in rope, a heavy foot and a mouse on a string
      p.box(0, 26, 14, 8, p.main, true); p.ornament(1, 30, 12)
      px(3, 5, 7, 22, ROPE[0]); px(3, 5, 1, 22, ROPE[1]); px(9, 5, 1, 22, ROPE[2]); for (let y = 6; y < 26; y += 2) { px(3, y, 4, 1, ROPE[2]); px(6, y + 1, 4, 1, ROPE[2]) }
      px(3, 12, 7, 3, p.main[0]); px(3, 12, 7, 1, p.main[1])
      p.cushion(0, 1, 14, 5); px(0, 5, 14, 2, p.trim[0]); px(0, 5, 14, 1, p.trim[1])
      px(12, 7, 1, 9, WHITE[0]); px(11, 16, 3, 4, p.accent[0]); px(11, 16, 1, 1, p.accent[1]); px(13, 20, 1, 2, p.accent[2])
    }
  },
  pettunnel: {
    w: 30, h: 19, up: 1,
    draw: (p) => {
      const { px } = p
      // Hoops hold the cloth; the way in is on the left
      // and sags a little between them
      const sag = (x: number): number => Math.round(2 * Math.sin(((((x - 7) % 11) + 0.5) / 11) * Math.PI))
      p.g.save(); p.g.beginPath(); for (let x = 6; x < 29; x++) p.g.rect(x, 1 + sag(x), 1, 18 - sag(x)); p.g.clip()
      px(6, 0, 23, 19, p.main[0]); p.pattern(6, 1, 23, 16, p.main); px(6, 16, 23, 3, p.main[2])
      p.g.restore()
      for (let x = 6; x < 29; x++) px(x, 1 + sag(x), 1, 1, p.main[1])
      for (const x of [17, 28]) { px(x, 0, 2, 19, p.trim[0]); px(x, 0, 1, 18, p.trim[1]) }
      if (p.style.edge === 'band') for (const y of [5, 14]) px(11, y, 17, 1, p.trim[0])
      p.oval(6, 9, 6, 9, p.trim); p.oval(6, 9, 5, 8, p.second); p.oval(6, 9, 4, 7, [DARK, DARK, DARK])
p.oval(23, 9, 5, 5, [p.second[0], p.second[0], p.second[0]]); p.emblem(23, 9)
      // Somebody's ball inside
      px(4, 13, 3, 3, p.accent[0]); px(4, 13, 1, 1, p.accent[1])
    },
    side: {
      w: 14, h: 32, up: 1,
      draw: (p) => {
        const { px } = p
        p.box(1, 0, 12, 26, p.main, true, 'round'); px(1, 1, 1, 24, p.main[1])
        for (const y of [0, 9, 18]) { px(0, y, 14, 2, p.trim[0]); px(0, y, 14, 1, p.trim[1]) }
        px(2, 2, 10, 7, p.second[0]); p.ornament(1, 5, 12)
        p.oval(7, 24, 7, 8, p.trim); p.oval(7, 24, 6, 7, p.second); p.oval(7, 24, 5, 6, [DARK, DARK, DARK]); px(6, 26, 3, 3, p.accent[0]); px(6, 26, 1, 1, p.accent[1])
      }
    }
  },
  pettoys: {
    w: 14, h: 22, up: 1,
    draw: (p) => {
      const { px } = p
      // A bone, a ball and a fish stick out of the basket
      for (const [x, y] of [[0, 1], [2, 0], [4, 9], [6, 8]]) px(x, y, 3, 3, WHITE[0]); p.line(2, 3, 5, 9, WHITE[0], 3); px(2, 0, 2, 1, '#ffffff')
      p.oval(11, 9, 3, 4, shade('#e8504a')); px(9, 8, 5, 1, WHITE[0])
      px(8, 1, 3, 6, '#4a9fd0'); px(7, 2, 5, 3, '#4a9fd0'); px(8, 0, 1, 1, '#4a9fd0'); px(8, 2, 1, 1, '#ffffff'); px(9, 3, 1, 4, '#8fcbea')
      p.box(0, 10, 14, 12, p.main, p.style.pattern === 'plain' ? 'weave' : true); px(0, 10, 14, 2, p.trim[0]); px(0, 10, 14, 1, p.trim[1])
      px(1, 13, 12, 7, p.second[0]); p.emblem(7, 16)
    }
  }
}

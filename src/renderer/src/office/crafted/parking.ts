/** The car park. A space is 2 wide and 3 deep; cars stand in it with their nose or their tail to us. */
import type { Shade } from '../furniture'
import { bloom, bush, row } from './decor'
import { house } from './garden'
import type { Drawings, Pen } from './pen'

const DARK = '#22242e'
const STEEL: Shade = ['#9aa3ad', '#d5dce3', '#6b737d']
const post = (p: Pen, x: number, y: number, h: number, w = 3, m: Shade = p.trim) => { p.px(x, y, w, h, m[0]); p.px(x, y, 1, h, m[1]); p.px(x + w - 1, y, 1, h, m[2]) }

const bike = (p: Pen, x: number, y: number, m: Shade) => {
  for (const at of [x, x + 13]) { p.px(at + 1, y, 5, 1, DARK); p.px(at + 1, y + 6, 5, 1, DARK); p.px(at, y + 1, 1, 5, DARK); p.px(at + 6, y + 1, 1, 5, DARK); p.px(at + 3, y + 3, 1, 1, STEEL[1]) }
  p.line(x + 3, y + 3, x + 6, y - 3, m[0]); p.line(x + 6, y - 2, x + 14, y - 2, m[1]); p.line(x + 9, y + 3, x + 14, y - 2, m[0]); p.line(x + 6, y - 2, x + 9, y + 3, m[0]); p.line(x + 3, y + 3, x + 9, y + 3, m[2]); p.line(x + 14, y - 4, x + 16, y + 3, m[0])
  p.px(x + 4, y - 4, 4, 1, DARK); p.px(x + 13, y - 5, 4, 1, DARK)
}

export const PARKING: Drawings = {
  charger: {
    w: 18, h: 40, up: 1,
    draw: (p) => {
      p.legs(2, 36, 12, 4); p.box(1, 32, 14, 5, p.trim, false, 'square')
      p.box(2, 5, 12, 28, p.main, true); p.crown(1, 1, 14, p.main); p.px(3, 0, 10, 1, p.accent[1])
      // A screen, a bolt, a green light, and the cable at its side
      p.box(4, 8, 8, 7, [DARK, '#4a5268', '#12141c'], false, 'square'); p.px(5, 9, 6, 4, p.accent[0]); p.px(5, 9, 4, 1, p.accent[1])
      p.px(8, 16, 3, 3, '#ffd23f'); p.px(6, 18, 4, 2, '#ffd23f'); p.px(6, 20, 3, 3, '#ffd23f'); p.px(7, 16, 2, 2, '#ffe88a')
      p.px(5, 24, 6, 1, '#6cf08a'); p.ornament(2, 28, 12)
      p.px(14, 11, 3, 6, DARK); p.px(14, 11, 3, 1, '#59606e'); p.px(15, 17, 1, 14, p.accent[2]); p.px(14, 30, 1, 2, p.accent[2]); p.px(14, 14, 3, 1, p.accent[0])
    }
  },
  // Cars drive under it: `draw` is what's behind them, `over` the roof and the front posts.
  carport: {
    w: 34, h: 62, up: 0,
    draw: (p) => {
      p.px(2, 18, 30, 42, 'rgba(20,16,30,0.28)')
      for (const x of [0, 31]) { post(p, x, 16, 44); p.px(x, 40, 3, 2, p.trim[2]) }
    },
    over: (p) => {
      const [top] = house(p)
      for (const x of [0, 31]) { post(p, x, 26, 36); p.box(x - (x ? 1 : 0), 57, 4, 5, p.trim, false, 'square') }
      p.box(0, 0, 34, 21, top, true); p.px(1, 0, 32, 2, top[1])
      p.box(0, 20, 34, 7, p.main); p.ornament(2, 23, 30)
      p.line(3, 31, 7, 27, p.trim[0], 2); p.line(29, 31, 25, 27, p.trim[2], 2)
    }
  },
  wheelstop: {
    w: 28, h: 9, up: 4,
    draw: (p) => { p.box(0, 0, 28, 5, p.main); p.pattern(1, 1, 26, 3, p.main); p.box(0, 4, 28, 5, p.main); for (const x of [2, 9, 16, 23]) { p.px(x, 5, 4, 3, p.accent[0]); p.px(x, 5, 4, 1, p.accent[1]) } if (p.style.ornament !== 'none') p.ornament(8, 2, 12) }
  },
  bollard: {
    w: 12, h: 27, up: 1,
    draw: (p) => {
      const top = { square: [10, 10, 10], round: [4, 8, 10], bevel: [4, 6, 8], band: [8, 10, 10] }[p.style.edge]
      p.legs(1, 24, 10, 3); p.box(0, 21, 12, 4, p.trim)
      p.body(6, 0, [...top, ...row(19, p.style.edge === 'bevel' ? 8 : 10)], p.main, true)
      p.px(1, 6, 10, 4, p.accent[0]); p.px(1, 6, 10, 1, p.accent[1]); p.px(9, 6, 2, 4, p.accent[2])
      p.ornament(0, 15, 12)
    }
  },
  // The plate stays free in the middle: 14 wide and 8 high from [3, 5], for a name or a P
  baysign: {
    w: 20, h: 37, up: 1,
    draw: (p) => {
      p.legs(5, 33, 10, 4); post(p, 9, 17, 17, 2)
      p.crown(0, 0, 20, p.main); p.box(0, 3, 20, 16, p.main, true)
      p.px(2, 4, 16, 10, p.trim[0]); p.px(3, 5, 14, 8, '#fffaf0'); p.px(3, 12, 14, 1, '#d8d0c0')
      p.px(8, 6, 1, 6, '#2f62b0'); p.px(9, 6, 1, 6, '#2f62b0'); p.px(10, 6, 2, 1, '#2f62b0'); p.px(12, 7, 1, 2, '#2f62b0'); p.px(10, 9, 2, 1, '#2f62b0')
      p.ornament(1, 16, 18); p.px(8, 23, 4, 2, p.trim[1])
    }
  },
  // Paint on the ground, a little worn: the space shines through
  baypaint: {
    w: 32, h: 48, up: 0, bare: true,
    draw: (p) => {
      const { g } = p
      g.globalAlpha = 0.85
      const m = p.main
      p.px(1, 1, 30, 46, m[0]); p.pattern(2, 2, 28, 44, m)
      const e = p.style.edge
      p.px(1, 1, 30, 2, p.second[0]); p.px(1, 45, 30, 2, p.second[0]); p.px(1, 3, 2, 42, p.second[0]); p.px(29, 3, 2, 42, p.second[0])
      if (e === 'bevel') for (const [x, y] of [[3, 3], [27, 3], [3, 43], [27, 43]]) p.px(x, y, 2, 2, p.second[0])
      if (e === 'band') { p.px(3, 6, 26, 2, p.trim[0]); p.px(3, 40, 26, 2, p.trim[0]) }
      p.oval(16, 24, 12, 11, [p.second[0], p.second[0], p.second[0]]); p.emblem(16, 24, 3)
      g.globalAlpha = 1
      if (e === 'round') for (const x of [1, 29]) for (const y of [1, 45]) g.clearRect(x, y, 2, 2)
      // Worn where the wheels go
      for (let i = 0; i < 26; i++) g.clearRect(i % 2 ? 6 + (i % 3) : 23 + (i % 3), 4 + ((i * 11) % 40), 2, 1)
    }
  },
  bikeshelter: {
    w: 48, h: 45, up: 1,
    draw: (p) => {
      const [top] = house(p)
      for (const x of [1, 44]) post(p, x, 12, 32)
      p.px(4, 14, 40, 22, '#b4d4de'); for (const x of [8, 22, 36]) for (let j = 0; j < 8; j++) p.px(x + 6 - j, 17 + j, 2, 1, '#e6f6fa'); p.px(4, 14, 40, 2, '#7a9ca8'); p.px(17, 14, 1, 22, p.trim[0]); p.px(30, 14, 1, 22, p.trim[0]); p.px(4, 35, 40, 2, p.trim[0])
      for (const x of [9, 17, 28, 36]) { p.px(x, 33, 1, 10, STEEL[0]); p.px(x + 2, 33, 1, 10, STEEL[2]); p.px(x, 32, 3, 1, STEEL[1]) }
      p.px(3, 37, 42, 7, '#8f939c'); p.px(3, 37, 42, 1, '#b4b8c0')
      bike(p, 3, 37, p.accent); bike(p, 25, 37, ['#d8433f', '#f08a7a', '#8f2c30'])
      p.box(0, 0, 48, 11, top, true); p.px(1, 0, 46, 2, top[1])
      p.box(0, 10, 48, 5, p.main); p.ornament(2, 12, 44)
    }
  },
  kerbplanter: {
    w: 32, h: 25, up: 1,
    draw: (p) => {
      bush(p, 7, 3, [6, 10, 12, 14, 14, 14, 14]); bush(p, 25, 2, [6, 10, 12, 14, 14, 14, 14, 14]); bush(p, 16, 0, [6, 8, 10, 12, 12, 12, 12, 12, 12, 12])
      for (const [x, y] of [[5, 6], [16, 3], [26, 5], [12, 8], [21, 8]]) bloom(p, x, y)
      // Low and heavy, with something that cars can see
      p.box(0, 10, 32, 13, p.main, true, p.style.edge); p.px(0, 9, 32, 2, p.main[1])
      p.ornament(2, 15, 28); p.px(0, 22, 32, 3, p.trim[0]); for (let x = 1; x < 32; x += 6) p.px(x, 22, 3, 2, p.accent[0])
    }
  },
  carwash: {
    w: 36, h: 70, up: 0,
    draw: (p) => {
      p.px(3, 22, 30, 46, '#5b7f94'); for (let y = 26; y < 66; y += 7) for (let x = 5 + (y % 5); x < 30; x += 9) { p.px(x, y, 5, 1, '#a8d8ea'); p.px(x + 2, y + 2, 2, 2, '#ffffff') }
      for (const x of [0, 32]) post(p, x, 22, 46, 4, p.main)
    },
    over: (p) => {
      // Brushes left and right of the car, a curtain above it
      for (const x of [3, 28]) for (let y = 31; y < 65; y++) { const k = Math.floor((y + (x > 9 ? 2 : 0)) / 3) % 2; p.px(x + (x > 9 && y % 2 ? 1 : 0), y, 4, 1, k ? p.accent[0] : p.second[0]) }
      for (const x of [0, 33]) { p.box(x, 27, 3, 43, p.main, false, 'square') }
      for (const x of [0, 31]) p.box(x, 63, 5, 7, p.trim, false, 'square')
      for (let x = 7; x < 29; x += 3) { const h = 6 + ((x * 5) % 3); p.px(x, 33, 3, h, x % 2 ? p.accent[0] : p.second[0]); p.px(x, 33, 1, h, x % 2 ? p.accent[1] : p.second[1]) }
      p.box(0, 0, 36, 18, p.second, true); p.px(1, 0, 34, 2, p.second[1])
      p.box(0, 17, 36, 16, p.main)
      // The sign: a car in its foam
      p.box(5, 19, 26, 11, ['#3f8fc4', '#8fd4ea', '#2a6a96'], false, 'square')
      p.px(11, 24, 14, 3, '#fffaf0'); p.px(14, 21, 8, 3, '#fffaf0'); p.px(15, 22, 3, 2, '#3a5878'); p.px(19, 22, 2, 2, '#3a5878'); p.px(13, 27, 3, 1, DARK); p.px(20, 27, 3, 1, DARK)
      for (const [x, y] of [[8, 22], [10, 20], [25, 21], [27, 24], [8, 26]]) p.px(x, y, 2, 2, '#e4f6fb')
      p.ornament(1, 14, 34)
    }
  },
  airpump: {
    w: 18, h: 34, up: 1,
    draw: (p) => {
      p.legs(1, 30, 12, 4); p.box(0, 11, 14, 20, p.main, true); p.crown(0, 9, 14, p.main)
      // A large dial on top, the hose rolled up on the front
      p.body(7, 0, [6, 8, 10, 12, 12, 12, 12, 10, 8, 6], p.trim); p.px(4, 2, 6, 6, '#fffaf0'); p.px(3, 3, 8, 4, '#fffaf0'); p.line(7, 5, 9, 3, '#d8433f'); p.px(4, 3, 1, 1, DARK); p.px(4, 6, 1, 1, DARK); p.px(9, 6, 1, 1, DARK)
      p.oval(7, 20, 5, 5, [DARK, '#4a5060', DARK]); p.oval(7, 20, 3, 3, p.second); p.oval(7, 20, 1, 1, [DARK, DARK, DARK])
      p.px(12, 20, 4, 1, DARK); p.px(16, 14, 1, 7, DARK); p.px(14, 12, 4, 3, p.accent[0]); p.px(14, 12, 4, 1, p.accent[1])
      p.ornament(1, 28, 12)
    }
  }
}

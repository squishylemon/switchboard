/** Whatever hangs on the wall. `up` is how far above the floor line it ends; the wall is 48 pixels high. */
import { shade, type Drawings, type Pen } from './pen'

const LEAF = shade('#4f9a4a')
const PAPER = shade('#f3ead2')
const CORK = shade('#c08f58')
const LIGHT = shade('#ffe08a')
const NOTES = ['#f7e27a', '#f4a6b4', '#a8d8e8', '#bfe0a0', '#ffffff']

/** Sky through glass, with the light falling in. */
const glass = (p: Pen, x: number, y: number, w: number, h: number): void => {
  p.px(x, y, w, h, '#8cc4e4'); p.px(x, y + Math.round(h * 0.6), w, h - Math.round(h * 0.6), '#b4dcee'); p.px(x, y, w, 1, '#6a9cbc')
  for (let j = 1; j < h; j++) { const a = Math.round(w * 0.65 - j * 0.6); if (a >= 0 && a + 2 < w) p.px(x + a, y + j, 2, 1, '#d8f0f8') }
}
/** The rod that cloth hangs from. */
const rod = (p: Pen, y: number): void => { p.px(0, y, p.w, 2, p.trim[0]); p.px(0, y, p.w, 1, p.trim[1]); for (const x of [0, p.w - 2]) { p.px(x, y - 1, 2, 4, p.trim[0]); p.px(x, y - 1, 1, 3, p.trim[1]) } }

export const WALLS: Drawings = {
  wallmirror: {
    w: 13, h: 23, up: 17,
    draw: (p) => {
      p.box(0, 0, 13, 23, p.main)
      p.px(2, 2, 9, 18, '#a9cfdc'); p.px(2, 2, 9, 1, '#6f98a8')
      for (let i = 0; i < 6; i++) { p.px(3 + i, 11 - i, 2, 1, '#e4f6fb'); p.px(3 + i, 15 - i, 1, 1, '#d2ecf4') }
      p.ornament(1, 20, 11)
    }
  },
  sconce: {
    w: 12, h: 24, up: 18,
    draw: (p) => {
      const { px } = p
      const e = p.style.edge
      // The plate on the wall, and an arm to the light
      p.box(1, 14, 10, 10, p.main)
      p.ornament(1, 19, 10)
      px(5, 11, 2, 4, p.trim[0]); px(5, 11, 1, 4, p.trim[1])
      if (e === 'round') { p.oval(6, 6, 6, 6, LIGHT); px(3, 3, 3, 2, '#fffbe6'); px(3, 11, 6, 1, p.trim[0]) }
      else if (e === 'band') { for (let j = 0; j < 8; j++) { const k = 3 + Math.round(j * 0.4); px(6 - k, 1 + j, k * 2, 1, j ? p.second[0] : p.second[1]) } px(0, 8, 12, 1, p.trim[0]); px(2, 9, 8, 2, '#fff2b8'); px(5, 0, 2, 1, p.trim[0]) }
      else if (e === 'square') { px(1, 1, 10, 1, p.trim[1]); px(1, 2, 10, 9, p.trim[0]); px(2, 3, 8, 7, LIGHT[0]); px(3, 4, 4, 5, '#fff6cc'); px(6, 2, 1, 9, p.trim[2]); px(4, 0, 4, 1, p.trim[0]) }
      else { px(3, 8, 6, 3, p.trim[0]); px(2, 7, 8, 2, p.trim[1]); px(3, 4, 6, 4, '#f08a3c'); px(4, 2, 4, 5, '#ffc04a'); px(5, 0, 2, 6, '#ffe89a') }
    }
  },
  tapestry: {
    w: 28, h: 36, up: 8,
    draw: (p) => {
      rod(p, 1)
      p.px(2, 3, 24, 28, p.main[0]); p.pattern(2, 3, 24, 28, p.main)
      p.px(2, 3, 1, 28, p.main[1]); p.px(25, 3, 1, 28, p.main[2])
      p.px(4, 5, 20, 24, p.trim[0]); p.px(5, 6, 18, 22, p.second[0]); p.px(5, 6, 18, 1, p.second[2])
      p.emblem(14, 17, 2)
      p.px(7, 8, 14, 1, p.trim[0]); p.px(7, 25, 14, 1, p.trim[0])
      p.hem(2, 31, 24)
    }
  },
  curtains: {
    w: 46, h: 41, up: 4,
    draw: (p) => {
      const { px } = p
      p.box(8, 5, 30, 30, p.trim, false, 'square'); glass(p, 10, 7, 26, 26); px(22, 7, 2, 26, p.trim[0]); px(10, 18, 26, 1, p.trim[0])
      // Each half is held to its side by a tie
      for (const r of [false, true]) for (let j = 0; j < 36; j++) {
        const w = j < 20 ? 15 - Math.round((j / 20) ** 2 * 7) : 8 + Math.min(3, (j - 20) >> 1)
        const x = r ? 46 - w : 0
        px(x, 5 + j, w, 1, p.main[0]); p.g.save(); p.g.beginPath(); p.g.rect(x, 5 + j, w, 1); p.g.clip(); p.pattern(r ? 30 : 0, 5, 16, 36, p.main); p.g.restore()
        for (let i = 3; i < w; i += 4) px(r ? 45 - i : i, 5 + j, 1, 1, p.main[2])
        px(r ? x : x + w - 1, 5 + j, 1, 1, p.main[1])
      }
      for (const x of [0, 37]) { px(x, 24, 9, 2, p.accent[0]); px(x, 24, 9, 1, p.accent[1]) }
      px(1, 2, 44, 6, p.second[0]); px(1, 2, 44, 1, p.second[1]); p.hem(1, 8, 44, p.second)
      p.ornament(4, 5, 38)
      px(0, 0, 46, 2, p.trim[0]); px(0, 0, 46, 1, p.trim[1])
    }
  },
  wallplanter: {
    w: 14, h: 27, up: 12,
    draw: (p) => {
      const { px } = p
      px(6, 0, 2, 2, p.trim[0]); p.line(6, 1, 1, 14, p.trim[0]); p.line(7, 1, 12, 14, p.trim[2])
      // Long leaves to all sides, no two alike
      for (const [x, y, m] of [[2, 6, LEAF[2]], [11, 9, LEAF[2]], [9, 4, LEAF[0]], [0, 10, LEAF[0]], [5, 5, LEAF[1]], [13, 12, LEAF[0]]] as const) p.line(6, 14, x, y, m, 2)
      px(9, 4, 2, 1, LEAF[1]); px(0, 10, 2, 1, LEAF[1])
      p.box(1, 15, 12, 12, p.main, true)
      px(0, 14, 14, 3, p.trim[0]); px(0, 14, 14, 1, p.trim[1])
      p.ornament(1, 22, 12)
      for (const [x, y] of [[11, 13], [12, 15], [11, 17], [12, 19], [11, 21]]) { px(x, y, 2, 2, LEAF[0]); px(x, y, 1, 1, LEAF[1]) }
    }
  },
  banner: {
    w: 14, h: 34, up: 10,
    draw: (p) => {
      const { px } = p
      rod(p, 1)
      // It ends in two tails, a tip, a curve or straight
      for (let i = 0; i < 12; i++) {
        const k = Math.abs(i - 5.5) / 5.5
        const h = { square: 25 + Math.round(k * 5), round: 23 + Math.round(6 * Math.sqrt(1 - k * k * 0.95)), band: 27, bevel: 30 - Math.round(k * 8) }[p.style.edge]
        px(1 + i, 3, 1, h, p.main[0]); p.g.save(); p.g.beginPath(); p.g.rect(1 + i, 3, 1, h); p.g.clip(); p.pattern(1, 3, 12, 31, p.main); p.g.restore()
        px(1 + i, 1 + h, 1, 2, p.trim[0])
      }
      px(1, 3, 1, 22, p.main[1]); px(12, 3, 1, 22, p.main[2])
      if (p.style.edge === 'band') for (const x of [1, 6, 11]) px(x, 30, 2, 3, p.trim[0])
      px(1, 8, 12, 11, p.second[0]); px(1, 8, 12, 1, p.trim[0]); px(1, 18, 12, 1, p.trim[0])
      p.emblem(7, 13)
    }
  },
  coathooks: {
    w: 28, h: 32, up: 8,
    draw: (p) => {
      const { px } = p
      p.box(0, 0, 28, 8, p.main, true)
      p.ornament(9, 3, 10)
      const c = p.accent
      // A coat with its sleeves, a scarf and a hat
      px(4, 9, 4, 2, c[1]); px(2, 10, 8, 3, c[0]); px(0, 12, 2, 12, c[2]); px(10, 12, 2, 12, c[2]); px(1, 11, 10, 2, c[0]); px(2, 12, 8, 19, c[0]); px(2, 13, 1, 17, c[1]); px(9, 13, 1, 18, c[2]); px(6, 11, 1, 20, c[2])
      px(4, 10, 1, 4, c[2]); px(7, 10, 1, 4, c[2]); for (const y of [16, 20, 24]) px(7, y, 1, 1, '#f3ead2'); px(3, 24, 2, 1, c[2]); px(0, 23, 2, 1, c[1]); px(10, 23, 2, 1, c[1])
      px(13, 9, 3, 16, p.second[0]); px(12, 9, 2, 12, p.second[2]); for (const y of [12, 16, 20, 23]) px(13, y, 3, 1, p.trim[0]); for (const x of [13, 15]) px(x, 25, 1, 2, p.second[0])
      px(20, 10, 6, 4, '#c9a26a'); px(20, 10, 6, 1, '#e4c48c'); px(20, 13, 6, 2, c[0]); px(18, 15, 10, 2, '#c9a26a'); px(18, 15, 10, 1, '#e4c48c')
      for (const x of [5, 13, 22]) { px(x, 5, 2, 5, p.trim[0]); px(x, 5, 1, 4, p.trim[1]) }
    }
  },
  corkboard: {
    w: 28, h: 27, up: 13,
    draw: (p) => {
      const { px } = p
      p.box(0, 0, 28, 27, p.main, true)
      px(2, 2, 24, 18, CORK[0]); px(2, 2, 24, 1, CORK[2]); for (let i = 0; i < 26; i++) px(3 + ((i * 11) % 22), 3 + ((i * 5) % 16), 1, 1, i % 2 ? CORK[1] : CORK[2])
      for (const [x, y, w, h, c] of [[4, 4, 6, 7], [12, 3, 7, 5], [21, 5, 4, 6], [5, 13, 5, 5], [12, 10, 6, 8], [20, 13, 5, 5]].map((n, i) => [...n, i])) {
        px(x, y, w, h, NOTES[c % 5]); px(x, y + h - 1, w, 1, 'rgba(60,30,20,0.25)'); px(x + 1, y + 2, w - 2, 1, 'rgba(60,30,20,0.35)'); if (h > 5) px(x + 1, y + 4, w - 3, 1, 'rgba(60,30,20,0.35)')
        px(x + (w >> 1), y, 1, 1, '#d2483f')
      }
      p.ornament(2, 23, 24)
    }
  },
  menuboard: {
    w: 28, h: 34, up: 9,
    draw: (p) => {
      const { px } = p
      p.crown(2, 0, 24); p.box(0, 4, 28, 30, p.main, true)
      px(3, 4, 22, 6, p.second[0]); px(3, 4, 22, 1, p.second[1]); px(3, 9, 22, 1, p.second[2]); p.ornament(4, 7, 20)
      px(2, 11, 24, 20, '#2a3532'); px(2, 11, 24, 1, '#1a2220')
      // A cup, and what everything costs
      const chalk = '#eef2e8'
      px(4, 14, 5, 4, chalk); px(9, 15, 1, 2, chalk); px(3, 19, 7, 1, chalk); px(5, 12, 1, 1, chalk); px(7, 12, 1, 1, chalk)
      px(13, 13, 10, 1, '#f0c050'); px(13, 14, 8, 1, '#f0c050')
      for (const [y, w] of [[17, 6], [20, 5], [23, 13], [26, 11], [29, 14]]) { px(y < 21 ? 13 : 4, y, w, 1, '#c4d0c8'); px(21, y, 3, 1, p.accent[1]) }
    }
  },
  cuckoo: {
    w: 14, h: 36, up: 7,
    draw: (p) => {
      const { px } = p
      const e = p.style.edge
      p.box(1, 6, 12, 19, p.main, true)
      px(3, 5, 8, 6, p.main[2])
      // Its roof is a gable, a curve, flat or in steps
      for (let j = 0; j < 7; j++) { const k = e === 'round' ? [3, 5, 6, 6, 7, 7, 7][j] : e === 'bevel' ? [2, 2, 4, 4, 6, 6, 7][j] : e === 'band' ? (j < 2 ? 0 : 7) : j + 1; const t = e === 'band' ? 3 : 2; if (k) { px(7 - k, j, k * 2, 1, j < t || e === 'band' && j < 5 ? p.trim[0] : p.trim[2]); px(7 - k, j, 2, 1, p.trim[1]); px(5 + k, j, 2, 1, p.trim[0]) } }
      px(4, 6, 6, 5, '#2e1c1e'); px(5, 7, 4, 4, '#ffd23f'); px(5, 7, 3, 1, '#fff0a0'); px(9, 8, 2, 1, '#f0703a'); px(7, 7, 1, 1, '#2a1a18')
      p.oval(7, 16, 5, 5, p.trim); p.oval(7, 16, 4, 4, PAPER); px(7, 13, 1, 4, '#3a2420'); px(7, 16, 3, 1, '#3a2420')
      p.ornament(1, 22, 12)
      for (const [x, h] of [[3, 6], [10, 3]]) { px(x, 25, 1, h, p.trim[1]); px(x - 1, 25 + h, 3, 4, p.trim[0]); px(x - 1, 25 + h, 1, 4, p.trim[1]) }
      px(6, 25, 1, 7, p.trim[1]); p.oval(7, 33, 3, 3, p.accent)
    }
  },
  plates: {
    w: 30, h: 34, up: 9,
    draw: (p) => {
      const { px } = p
      p.crown(0, 0, 30); p.box(0, 4, 30, 30, p.main, true)
      p.ornament(3, 7, 24)
      px(2, 10, 26, 12, p.main[2]); px(2, 10, 26, 1, '#2a1a22'); px(2, 24, 26, 8, p.main[2])
      // Large plates above, cups on hooks below
      for (let i = 0; i < 3; i++) { const x = 6 + i * 9; p.oval(x, 17, 5, 5, shade('#f7f3ea')); p.oval(x, 17, 4, 4, i % 2 ? p.second : p.accent); p.oval(x, 17, 3, 3, shade('#f7f3ea')); px(x - 1, 16, 2, 2, i % 2 ? p.second[0] : p.accent[0]) }
      px(1, 22, 28, 2, p.main[0]); px(1, 22, 28, 1, p.main[1])
      for (let i = 0; i < 4; i++) { const x = 4 + i * 6; const m = i % 2 ? p.accent : shade('#f7f3ea'); px(x + 1, 24, 1, 2, p.trim[1]); px(x, 26, 4, 4, m[0]); px(x, 26, 4, 1, m[1]); px(x + 4, 27, 1, 2, m[2]) }
    }
  },
  roundwindow: {
    w: 30, h: 32, up: 10,
    draw: (p) => {
      const { px } = p
      const o = p.style.ornament
      p.oval(15, 16, 15, 16, p.main); p.inOval(15, 16, 15, 16, () => p.pattern(0, 0, 30, 32, p.main))
      p.oval(15, 15, 12, 12, p.trim)
      p.inOval(15, 15, 11, 11, () => {
        glass(p, 4, 4, 22, 22)
        const [c, l] = p.trim
        if (o === 'carving' || o === 'inlay') { p.line(4, 15, 26, 15, c); p.line(15, 4, 15, 26, c); p.line(7, 7, 23, 23, c); p.line(23, 7, 7, 23, c); p.oval(15, 15, 5, 5, p.trim); p.oval(15, 15, 4, 4, p.accent); if (o === 'carving') for (const [x, y] of [[9, 12], [21, 12], [12, 8], [18, 8], [9, 18], [21, 18], [12, 22], [18, 22]]) p.oval(x, y, 2, 2, x % 2 ? p.accent : p.second) }
        else if (o === 'leaf') { p.line(4, 24, 24, 8, p.trim[2], 2); for (const [x, y] of [[9, 16], [13, 13], [17, 14], [19, 8], [21, 11], [14, 18]]) { px(x, y, 4, 2, LEAF[0]); px(x, y, 3, 1, LEAF[1]) } }
        else if (o === 'star' && p.style.edge === 'band') { px(4, 18, 22, 9, '#2f7fa8'); for (let i = 0; i < 6; i++) px(4 + i * 4, 18 + (i % 2), 2, 1, '#d8f0f8'); px(12, 14, 8, 2, '#7a4526'); px(15, 7, 1, 7, '#7a4526'); px(16, 8, 3, 5, '#f7f3ea') }
        else if (p.style.edge === 'round') { px(14, 4, 2, 23, c); px(4, 14, 23, 2, c); px(14, 4, 1, 23, l) }
        else if (p.style.edge === 'bevel') { p.line(4, 15, 15, 4, c); p.line(15, 4, 26, 15, c); p.line(26, 15, 15, 26, c); p.line(15, 26, 4, 15, c); px(15, 4, 1, 22, c); px(4, 15, 22, 1, c) }
        else for (const k of [10, 18]) { px(k, 4, 2, 23, c); px(4, k, 23, 2, c) }
      })
      if (o === 'bolts' || o === 'studs' || o === 'star') for (const [x, y] of [[14, 1], [1, 15], [27, 15], [5, 5], [23, 5]]) { px(x, y, 2, 2, p.accent[0]); px(x, y, 1, 1, p.accent[1]) }
      // The sign sits at the bottom of the frame
      if (o !== 'none') { p.box(9, 25, 12, 7, p.main); p.ornament(10, 28, 10) }
    }
  },
  wallpanel: {
    w: 30, h: 30, up: 12,
    draw: (p) => {
      const { px } = p
      px(0, 0, 30, 30, p.trim[2])
      // Nine fields: the style's pattern and its sign by turns
      for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
        const [x, y] = [1 + i * 10 - (i ? 1 : 0), 1 + j * 10 - (j ? 1 : 0)]
        const sign = (i + j) % 2 === 0
        p.box(x, y, i === 1 ? 10 : 9, j === 1 ? 10 : 9, sign ? p.second : p.main, !sign)
        if (sign) p.emblem(x + 4 + (i === 1 ? 1 : 0), y + 4 + (j === 1 ? 1 : 0))
      }
    }
  },
  barometer: {
    w: 14, h: 35, up: 8,
    draw: (p) => {
      const { px } = p
      p.crown(3, 0, 8)
      p.box(3, 4, 8, 14, p.main, true); px(6, 5, 2, 11, '#f3ead2'); px(6, 9, 1, 7, '#d2483f'); px(6, 15, 2, 2, '#d2483f'); for (const y of [6, 8, 10, 12]) px(8, y, 1, 1, p.trim[1])
      p.oval(7, 22, 7, 7, p.main); p.oval(7, 22, 6, 6, p.trim); p.oval(7, 22, 5, 5, PAPER)
      px(3, 21, 1, 1, '#4a9fd0'); px(4, 19, 1, 1, '#4a9fd0'); px(7, 18, 1, 1, '#f0b63c'); px(9, 19, 1, 1, '#f0b63c'); px(10, 21, 1, 1, '#d2483f'); p.line(7, 22, 9, 19, '#3a2420'); px(6, 22, 2, 2, '#3a2420')
      p.box(2, 28, 10, 6, p.main); p.ornament(2, 31, 10)
    }
  },
  wallcase: {
    w: 28, h: 31, up: 11,
    draw: (p) => {
      const { px } = p
      p.crown(0, 0, 28); p.box(0, 4, 28, 27)
      p.doors(2, 5, 25, 13, 2, p.second)
      px(2, 18, 24, 7, p.main[2]); px(2, 18, 24, 1, '#2a1a22')
      // Two cups, a jar and a small plant
      for (const [x, m] of [[4, p.accent], [9, p.trim]] as const) { px(x, 21, 3, 4, m[0]); px(x, 21, 3, 1, m[1]); px(x + 3, 22, 1, 2, m[0]) }
      px(15, 19, 4, 6, '#cfe6ea'); px(15, 21, 4, 4, '#c98a4a'); px(15, 19, 4, 1, p.trim[0]); px(21, 22, 3, 3, p.second[0]); px(20, 20, 5, 2, LEAF[0]); px(21, 19, 2, 1, LEAF[1])
      p.ornament(2, 28, 24)
    }
  },
  calendar: {
    w: 14, h: 24, up: 15,
    draw: (p) => {
      const { px } = p
      p.box(0, 1, 14, 11, p.main, true); p.oval(7, 7, 5, 5, p.second); p.emblem(7, 7)
      px(0, 12, 14, 12, '#fffdf4'); px(0, 23, 14, 1, '#c9bfa8'); px(13, 12, 1, 12, '#ddd3bc'); px(0, 12, 14, 2, p.trim[0]); px(0, 12, 14, 1, p.trim[1])
      for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) if (i + j * 5 < 18) px(2 + i * 2, 15 + j * 2, 1, 1, i === 4 ? '#d2483f' : '#6a6470')
      px(7, 18, 3, 3, '#d2483f'); px(8, 19, 1, 1, '#ffffff')
      for (const x of [3, 9]) { px(x, 0, 2, 3, p.trim[2]); px(x, 0, 1, 2, p.trim[1]) }
    }
  },
  triptych: {
    w: 46, h: 32, up: 9,
    draw: (p) => {
      const { px } = p
      // One picture across three frames: a sun, hills and the style's sign in the sky
      for (const [x, y, w, h] of [[0, 4, 13, 25], [15, 0, 16, 32], [33, 4, 13, 25]]) {
        p.box(x, y, w, h, p.trim)
        p.g.save(); p.g.beginPath(); p.g.rect(x + 2, y + 2, w - 4, h - 4); p.g.clip()
        px(0, 0, 46, 32, p.second[0])
        p.oval(23, 12, 8, 8, shade('#f6d06a'))
        for (let i = 0; i < 46; i++) { const a = Math.round(17 + 4 * Math.sin(i / 6 + 1)); px(i, a, 1, 32, p.main[0]) }
        p.g.beginPath(); for (let i = 0; i < 46; i++) p.g.rect(i, Math.round(17 + 4 * Math.sin(i / 6 + 1)), 1, 32); p.g.clip(); p.pattern(0, 12, 46, 20, p.main)
        for (let i = 0; i < 46; i++) { const b = Math.round(24 + 3 * Math.sin(i / 7 + 4)); px(i, b, 1, 32, p.main[2]); px(i, b, 1, 1, p.main[1]) }
        p.g.restore()
      }
      p.emblem(23, 11)
    }
  },
  garland: {
    w: 62, h: 19, up: 26, bare: true,
    draw: (p) => {
      const { px } = p
      const dip = (x: number) => Math.round(1 + 5 * Math.sin((((x % 31) + 0.5) / 31) * Math.PI))
      const flat = ['studs', 'stitch', 'none', 'bolts', 'glow'].includes(p.style.ornament)
      for (let i = 0; i < 9; i++) {
        const x = 1 + Math.round(i * 6.6)
        const y = dip(x + 3) + 1
        const m = [p.main, p.second, p.accent][i % 3]
        // Pennants and signs by turns; without a sign there are lamps
        if (i % 2) { if (flat) { px(x + 2, y, 3, 2, p.trim[0]); p.oval(x + 3, y + 5, 3, 4, p.style.ornament === 'glow' ? p.accent : LIGHT); px(x + 2, y + 3, 1, 2, '#ffffff') } else p.emblem(x + 3, y + 4, 1, p.accent) }
        else for (let k = 0; k < 7; k++) { const e = Math.abs(k - 3) / 3; const h = p.style.edge === 'round' ? 4 + Math.round(6 * Math.sqrt(1 - e * e)) : p.style.edge === 'band' ? 7 + Math.round(3 * e) : 11 - Math.round(8 * e); px(x + k, y, 1, h, m[0]); px(x + k, y + h - 1, 1, 1, m[2]); px(x + k, y, 1, 1, m[1]); if (h > 6) px(x + k, y + 2, 1, 1, m === p.second ? p.trim[0] : p.second[0]) }
      }
      for (let x = 0; x < 62; x++) px(x, dip(x), 1, 1, p.trim[2])
      for (const x of [0, 30, 60]) { px(x, 0, 2, 3, p.trim[0]); px(x, 0, 1, 1, p.trim[1]) }
    }
  },
  crest: {
    w: 14, h: 26, up: 14,
    draw: (p) => {
      const { px } = p
      const e = p.style.edge
      // A small crown, and the shield below: a point, a curve, a tongue or cut corners
      for (const x of [3, 6, 9]) { px(x, x === 6 ? 0 : 1, 2, 3, '#e0b23c'); px(x, x === 6 ? 0 : 1, 1, 1, '#f8e08a') }
      px(3, 3, 8, 2, '#e0b23c'); px(3, 4, 8, 1, '#a87a24')
      const half = (j: number): number => e === 'square' ? (j < 13 ? 7 : 20 - j) : e === 'round' ? (j < 9 ? 7 : Math.round(7 * Math.sqrt(1 - ((j - 9) / 12) ** 2))) : e === 'band' ? (j < 15 ? 7 : j < 18 ? 5 : 3) : j < 3 ? 4 + j : j < 10 ? 7 : Math.round(7 - (j - 9) * 0.6)
      const inside = (by: number, draw: () => void): void => { p.g.save(); p.g.beginPath(); for (let j = by; j < 20; j++) { const k = Math.min(half(j), half(j + by)) - by; if (k > 0) p.g.rect(7 - k, 6 + j, k * 2, 1) } p.g.clip(); draw(); p.g.restore() }
      inside(0, () => { px(0, 6, 14, 20, p.trim[0]); px(0, 6, 14, 1, p.trim[1]); px(0, 6, 1, 20, p.trim[1]) })
      inside(1, () => {
        px(0, 6, 7, 20, p.main[0]); px(7, 6, 7, 20, p.second[0]); p.pattern(0, 6, 7, 20, p.main); p.pattern(7, 6, 7, 20, p.second)
        px(0, 10, 14, 9, e === 'round' ? p.second[0] : p.main[2]); px(0, 10, 14, 1, p.trim[0]); px(0, 18, 14, 1, p.trim[0])
      })
      p.emblem(7, 14)
    }
  }
}

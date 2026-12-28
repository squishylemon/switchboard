/** The garden: everything that stands on the grass. Roofs and other tops are wide and flat enough for snow. */
import type { Shade } from '../furniture'
import { bloom, LEAF, row, WATER } from './decor'
import type { Drawing, Drawings, Pen } from './pen'

const DARK = '#2a1c1e'
const FIRE: Shade = ['#f08a2c', '#ffd45c', '#b8402a']
const PANE: Shade = ['#a9cfdc', '#e4f6fb', '#6f98a8']
const EARTH: Shade = ['#6b4630', '#8a5f42', '#472c1e']

/** The colours of the roof and the walls: some styles are known by their roof, others by their walls. */
export const house = (p: Pen): [Shade, Shade] =>
  ['toadstool', 'retro', 'nautical', 'royal', 'nordic', 'zen', 'candy', 'bamboo', 'mosaic', 'deco', 'diner'].includes(p.id) ? [p.main, p.second] : [p.second, p.main]

/** A roof seen from the front and above, `w` wide at the eaves, in the shape of the style's edge. */
export function roof(p: Pen, x: number, y: number, w: number, h: number, m: Shade): void {
  const cut = { square: 0.12, round: 0.42, bevel: 0.6, band: 0.24 }[p.style.edge] * w
  const widths = Array.from({ length: h }, (_, j) => {
    const k = 1 - j / (h - 1)
    return Math.max(6, 2 * Math.round((w - cut * (p.style.edge === 'round' ? k ** 2.2 : k)) / 2))
  })
  p.body(x + (w >> 1), y, widths, m, true)
  p.px(x + (w >> 1) - (widths[0] >> 1), y, widths[0], 2, m[1])
  // The eaves
  p.px(x, y + h, w, 2, p.trim[0]); p.px(x, y + h, w, 1, p.trim[1])
}
/** A post with its light side. */
const post = (p: Pen, x: number, y: number, h: number, w = 3, m: Shade = p.trim) => { p.px(x, y, w, h, m[0]); p.px(x, y, 1, h, m[1]); p.px(x + w - 1, y, 1, h, m[2]) }
/** Two panes with light behind them. */
const lit = (p: Pen, x: number, y: number, w: number, h: number) => {
  p.px(x - 1, y - 1, w + 2, h + 2, p.trim[0]); p.px(x, y, w, h, '#ffdf8e'); p.px(x, y, w, 1, '#e8a84a'); p.px(x + (w >> 1), y, 1, h, p.trim[0]); p.px(x, y + (h >> 1), w, 1, p.trim[0])
}
const fire = (p: Pen, x: number, y: number, w: number) => {
  p.px(x, y - 3, w, 3, FIRE[2]); for (let i = 0; i < w; i += 2) { const h = 4 + ((i * 5) % 7); p.px(x + i, y - h, 2, h, FIRE[0]); p.px(x + i, y - Math.ceil(h / 2), 2, Math.ceil(h / 2), i % 4 ? FIRE[0] : FIRE[1]) }
}
/** Flowers in a row, for boxes and beds. */
const flowers = (p: Pen, x: number, y: number, w: number) => {
  for (let i = 0; i < w - 1; i += 2) { const h = 3 + ((i * 7) % 4); p.px(x + i, y - h, 2, h, i % 4 ? LEAF[0] : LEAF[2]); p.px(x + i, y - h, 1, 1, LEAF[1]) }
  for (let i = 2; i < w - 2; i += 5) bloom(p, x + i, y - 5 - ((i * 3) % 3))
}

/** What the top of a fence's post or paling looks like. */
const tip = (p: Pen, x: number, y: number, w: number, m: Shade) => {
  if (p.style.edge === 'bevel' || p.id === 'royal' || p.id === 'farmhouse') { p.px(x + (w >> 1), y - 2, 1, 1, m[1]); p.px(x + (w >> 1) - 1, y - 1, Math.min(3, w), 1, m[0]) }
  else if (p.style.edge === 'round') p.px(x + 1, y - 1, w - 2, 1, m[1])
  else if (p.style.edge === 'band') { p.px(x, y - 1, w, 1, p.trim[1]); p.px(x, y, w, 1, p.trim[0]) }
}

const flowerbox: Drawing = {
  w: 30, h: 18, up: 1,
  draw: (p) => { p.g.translate(0, -3); flowers(p, 1, 9, 28); p.legs(1, 18, 28, 3); p.box(0, 8, 30, 11, p.main, true); p.px(2, 8, 26, 1, EARTH[0]); p.ornament(2, 13, 26) },
  side: {
    w: 14, h: 34, up: 1,
    draw: (p) => {
      p.g.translate(0, -3)
      p.legs(1, 34, 12, 3)
      p.box(0, 4, 14, 31, p.main, true); p.px(2, 6, 10, 20, EARTH[0])
      for (let y = 9; y < 28; y += 5) flowers(p, 2, y, 11)
      p.box(0, 26, 14, 9, p.main, true); p.ornament(1, 30, 12)
    }
  }
}

/** Hats, beards and tools: the gnomes with a name of their own. */
function gnome(p: Pen): void {
  const { main: m, second: s, trim: t, accent: a, id } = p
  const skin = id === 'gothic' ? '#dcd6e6' : '#f0bf96'
  // Boots, coat, belt, arms
  p.px(3, 23, 4, 3, t[0]); p.px(9, 23, 4, 3, t[2]); p.px(3, 23, 4, 1, t[1])
  p.body(8, 13, [8, 10, 12, 12, 12, 12, 12, 12, 11, 10], s, true)
  p.px(2, 19, 12, 2, t[2]); p.px(7, 19, 2, 2, a[1])
  p.px(1, 15, 2, 5, s[2]); p.px(13, 15, 2, 5, s[2]); p.px(1, 20, 2, 2, skin); p.px(13, 20, 2, 2, skin)
  // Face and beard
  p.px(4, 9, 8, 5, skin); p.px(5, 10, 1, 1, DARK); p.px(10, 10, 1, 1, DARK)
  if (id !== 'gothic' && id !== 'space') { p.px(3, 12, 10, 4, '#f4f1ea'); p.px(5, 16, 6, 2, '#f4f1ea'); p.px(7, 18, 2, 1, '#dcd6ca'); p.px(4, 15, 8, 1, '#dcd6ca') }
  p.px(7, 11, 2, 2, '#e09a78')
  if (id === 'space') {
    p.px(2, 4, 12, 11, '#f4f5f8'); p.px(4, 2, 8, 2, '#f4f5f8'); p.px(4, 2, 7, 1, '#ffffff'); p.px(13, 5, 1, 10, '#aab4c4'); p.px(3, 6, 10, 7, '#3a5878'); p.px(4, 8, 8, 5, skin); p.px(5, 9, 1, 1, DARK); p.px(10, 9, 1, 1, DARK); p.px(5, 11, 6, 2, '#f4f1ea'); p.px(4, 6, 3, 1, '#d8f4ff'); p.px(12, 0, 1, 3, t[0]); p.px(12, 0, 1, 1, '#e8584a')
    return
  }
  if (id === 'castle') {
    p.px(3, 5, 10, 8, '#9aa0ab'); p.px(4, 3, 8, 2, '#c8ced8'); p.px(12, 5, 1, 8, '#646a76'); p.px(4, 8, 8, 2, DARK); p.px(5, 8, 1, 1, '#ffffff'); p.px(10, 8, 1, 1, '#ffffff'); p.px(7, 5, 2, 8, '#c8ced8'); p.px(8, 0, 4, 2, s[0]); p.px(7, 1, 2, 3, s[1]); p.px(11, 1, 2, 3, s[0])
    p.px(14, 8, 1, 15, '#c8ced8'); p.px(13, 17, 3, 1, a[0]); return
  }
  if (id === 'royal') { p.px(3, 5, 10, 4, a[0]); p.px(3, 5, 10, 1, t[1]); p.px(3, 7, 10, 2, t[0]); for (const x of [3, 7, 11]) { p.px(x, 2, 2, 4, t[0]); p.px(x, 2, 1, 3, t[1]) } p.px(7, 7, 2, 1, '#e8506e'); return }
  if (id === 'gothic') { p.px(3, 5, 10, 4, '#1d1a22'); p.px(7, 8, 2, 2, '#1d1a22'); p.px(4, 4, 8, 1, '#3a3446'); p.px(6, 13, 1, 2, '#ffffff'); p.px(9, 13, 1, 2, '#ffffff'); p.px(5, 12, 6, 1, '#a83f4e'); p.px(1, 11, 3, 8, m[2]); p.px(12, 11, 3, 8, m[2]); p.px(1, 10, 2, 3, a[0]); p.px(13, 10, 2, 3, a[0]); return }
  if (id === 'nautical') { p.px(3, 6, 10, 3, '#ffffff'); p.px(5, 4, 7, 2, '#ffffff'); p.px(3, 8, 10, 1, m[0]); p.px(11, 9, 2, 3, m[0]); p.px(0, 17, 1, 6, '#c9a05a'); return }
  if (id === 'zen') { for (const [y, w] of [[4, 2], [5, 6], [6, 10], [7, 14], [8, 16]]) { p.px(8 - w / 2, y, w, 1, y === 8 ? '#a8854a' : '#dcbc7c') } p.px(4, 19, 8, 3, skin); p.px(4, 19, 8, 1, '#ffd9b4'); return }
  if (id === 'farmhouse') { p.px(1, 7, 14, 2, '#dcb85c'); p.px(1, 7, 14, 1, '#f3dc92'); p.px(4, 4, 8, 3, '#dcb85c'); p.px(4, 6, 8, 1, a[0]); p.px(4, 4, 8, 1, '#f3dc92'); p.px(14, 8, 1, 17, '#8a5a34'); p.px(13, 5, 1, 4, '#9aa3ad'); p.px(15, 5, 1, 4, '#9aa3ad'); return }
  // A pointed hat, with something on it
  p.body(8, 0, [2, 3, 4, 5, 6, 8, 9, 11, 12], m, true)
  p.px(2, 8, 12, 2, m[2]); p.px(2, 8, 12, 1, m[0])
  if (id === 'steampunk') { p.px(3, 9, 4, 3, t[0]); p.px(9, 9, 4, 3, t[0]); p.px(4, 10, 2, 1, a[1]); p.px(10, 10, 2, 1, a[1]) }
  else if (id === 'cyber') { p.px(3, 9, 10, 3, DARK); p.px(4, 10, 8, 1, a[1]); p.px(3, 19, 10, 5, '#30384c'); p.px(4, 20, 8, 3, a[0]) }
  else if (id === 'candy') { p.px(14, 12, 1, 12, '#ffffff'); p.px(13, 8, 3, 4, a[0]); p.px(14, 9, 1, 2, '#ffffff') }
  else { p.px(13, 13, 1, 11, '#8a5a34'); p.px(12, 11, 3, 2, a[0]); p.px(12, 11, 3, 1, a[1]) }
}

export const GARDEN: Drawings = {
  // Slats, where the one indoors has a cushion
  gardenbench: {
    w: 32, h: 27,
    draw: (p) => {
      const slats = (x: number, y: number, w: number, n: number, m: Shade) => { for (let i = 0; i < n; i++) { p.px(x, y + i * 4, w, 3, m[0]); p.px(x, y + i * 4, w, 1, m[1]); p.px(x, y + i * 4 + 3, w, 1, m[2]) } }
      p.legs(1, 19, 30, 8)
      for (const x of [1, 28]) post(p, x, 1, 20)
      slats(2, 1, 28, 3, p.main)
      const back = p.turn === 1
      // A panel in the middle carries the ornament. Without one, and from behind, the slats go all the way: only the top one rises a little
      if (!back && p.style.ornament !== 'none') { p.box(9, 0, 14, 13, p.main, true); p.ornament(9, 6, 14) }
      else { p.px(9, 1, 14, 1, p.main[0]); p.px(9, 0, 14, 1, p.main[1]) }
      if (back) {
        // The posts and a brace that hold them
        for (const x of [1, 28]) post(p, x, 1, 19)
        post(p, 15, 2, 14, 2, [p.main[2], p.main[0], p.main[2]])
        p.box(2, 16, 28, 4, p.main); return
      }
      slats(2, 14, 28, 2, p.second)
      p.box(1, 21, 30, 2, p.main, false, 'square')
      for (const x of [0, 28]) { p.box(x, 9, 4, 3, p.trim, false, 'square'); p.px(x + 1, 12, 2, 8, p.trim[x ? 2 : 0]) }
    },
    side: {
      w: 17, h: 40,
      draw: (p) => {
        p.legs(1, 31, 15, 9)
        for (let i = 0; i < 3; i++) { p.px(1 + i * 4, 9, 3, 23, p.second[0]); p.px(1 + i * 4, 9, 1, 23, p.second[1]); p.px(4 + i * 4, 9, 1, 23, p.second[2]) }
        p.px(1, 31, 12, 2, p.main[2])
        p.box(12, 0, 5, 34, p.main, true)
        for (const y of [5, 24]) { p.box(0, y, 13, 3, p.trim, false, 'square'); p.px(1, y + 3, 2, 7, p.trim[0]) }
      }
    }
  },
  // A bench on each side of it, and lunch
  gardentable: {
    w: 47, h: 38, up: 1,
    draw: (p) => {
      p.box(4, 0, 39, 5, p.second, true); p.px(6, 5, 3, 5, p.trim[2]); p.px(38, 5, 3, 5, p.trim[2])
      p.legs(6, 20, 35, 14)
      p.top(0, 5, 47, 15, p.main, 3)
      for (const y of [9, 14]) p.px(1, y, 45, 1, p.main[2])
      p.box(17, 5, 13, 15, p.second, true, 'square'); p.ornament(17, 11, 13)
      p.px(4, 9, 8, 5, '#fffaf0'); p.px(5, 10, 6, 3, '#e8a05a'); p.px(6, 10, 2, 1, '#7fbf5e'); p.px(35, 9, 8, 5, '#fffaf0'); p.px(36, 9, 6, 4, '#e0566a'); p.px(36, 12, 6, 1, '#5fa04e')
      p.px(13, 5, 3, 6, '#dff2f8'); p.px(13, 7, 3, 4, '#f7e06a'); p.px(31, 6, 3, 5, '#dff2f8'); p.px(31, 8, 3, 3, '#e8687e')
      p.legs(3, 30, 41, 8)
      p.box(1, 26, 45, 6, p.second, true)
    }
  },
  parasol: {
    w: 40, h: 48, up: 1,
    draw: (p) => {
      p.legs(13, 43, 14, 5, p.style.legs === 'none' ? 'straight' : undefined); p.box(13, 41, 14, 4, p.main)
      post(p, 19, 12, 30, 2)
      const widths = [4, 10, 16, 20, 24, 28, 30, 32, 34, 36, 38, 38, 40, 40, 40, 40]
      p.body(20, 2, widths, p.main, true)
      // Every other piece in the second colour
      for (let j = 0; j < 16; j++) { const w = widths[j]; for (const k of [-0.36, 0.36]) p.px(Math.round(20 + k * w - w * 0.09), 2 + j, Math.max(1, Math.round(w * 0.18)), 1, p.second[j < 3 ? 1 : 0]) }
      p.hem(0, 17, 40, p.main)
      p.px(19, 0, 2, 3, p.trim[1])
      p.ornament(13, 12, 14)
    }
  },
  gardenswing: {
    w: 50, h: 46, up: 1,
    draw: (p) => {
      const [c, l, d] = p.trim
      for (const [x, k] of [[3, -1], [46, 1]]) { p.line(x, 8, x + k * 3, 45, k < 0 ? c : d, 2); p.line(x, 8, x - k * 3, 40, d, 1) }
      for (const x of [11, 38]) for (let y = 11; y < 34; y += 2) p.px(x, y, 1, 1, y % 4 === 3 ? l : c)
      p.box(8, 19, 34, 13, p.main, true); p.ornament(10, 23, 30)
      p.cushion(9, 28, 16, 7); p.cushion(25, 28, 16, 7)
      p.box(7, 34, 36, 4, p.main)
      for (const x of [7, 40]) p.box(x, 25, 3, 11, p.main)
      p.px(12, 24, 6, 6, p.accent[0]); p.px(12, 24, 6, 1, p.accent[1])
      p.box(1, 1, 48, 9, p.second, true, 'square'); p.px(1, 0, 48, 2, p.second[1])
      p.hem(1, 10, 48, p.second)
    }
  },
  // People sit and walk under these two: `over` is what's in front of them.
  gazebo: {
    w: 64, h: 82, up: 0,
    draw: (p) => {
      // The floor, the back posts and the rail between them
      p.body(32, 38, [44, 50, 54, 58, 60, 62, ...row(26, 64), 62, 60, 58, 54, 50, 46], p.main)
      for (let y = 47; y < 74; y += 5) { p.px(3, y, 58, 1, p.main[2]); p.px(3, y + 1, 58, 1, p.main[1]); for (let x = 8 + ((y * 7) % 17); x < 60; x += 19) p.px(x, y - 4, 1, 4, p.main[2]) }
      p.px(9, 76, 46, 3, p.main[2]); p.px(9, 76, 46, 1, p.main[1])
      for (const x of [12, 49]) post(p, x, 14, 28)
      p.px(14, 32, 36, 2, p.trim[0]); p.px(14, 32, 36, 1, p.trim[1]); for (let x = 17; x < 48; x += 4) p.px(x, 34, 1, 7, p.trim[2])
      p.box(16, 38, 32, 5, p.second); p.px(18, 43, 3, 4, p.trim[2]); p.px(43, 43, 3, 4, p.trim[2])
      p.emblem(32, 60, 2)
    },
    over: (p) => {
      const [top] = house(p)
      for (const x of [1, 60]) { post(p, x, 24, 54); p.box(x - 1, 77, 5, 5, p.trim, false, 'square') }
      for (const x of [1, 50]) { p.px(x + 2, 60, 9, 2, p.trim[0]); p.px(x + 2, 60, 9, 1, p.trim[1]); for (let i = 0; i < 9; i += 3) p.px(x + 3 + i, 62, 1, 14, p.trim[2]) }
      roof(p, 0, 5, 64, 22, top)
      p.body(32, 1, [4, 6, 8, 10, 12], p.trim); p.px(31, 0, 2, 2, p.accent[1])
      p.hem(1, 29, 62, p.second)
      p.ornament(18, 18, 28)
    }
  },
  pergola: {
    w: 64, h: 66, up: 0,
    draw: (p) => {
      for (const x of [3, 58]) post(p, x, 14, 24)
    },
    over: (p) => {
      for (const x of [2, 58]) { post(p, x, 24, 41, 4); p.box(x - 1, 61, 6, 5, p.trim, false, 'square') }
      // Rafters, with a climber on them
      for (let x = 2; x < 62; x += 7) { p.px(x, 0, 4, 24, p.main[0]); p.px(x, 0, 1, 24, p.main[1]); p.px(x + 3, 0, 1, 24, p.main[2]) }
      p.box(0, 4, 64, 4, p.second)
      p.box(0, 20, 64, 7, p.main, true); p.ornament(2, 23, 60)
      for (const [x, y, w] of [[0, 1, 16], [12, 7, 14], [40, 2, 18], [52, 9, 12], [27, 5, 10]]) { p.px(x, y + 1, w, 5, LEAF[0]); p.px(x + 2, y, w - 4, 7, LEAF[0]); p.px(x + 2, y, w - 6, 1, LEAF[1]); p.px(x + 3, y + 6, w - 5, 1, LEAF[2]); bloom(p, x + 5, y + 3) }
      for (const [x, h] of [[3, 13], [59, 9], [8, 6], [54, 5]]) { p.px(x, 25, 2, h, LEAF[0]); p.px(x - 1, 27 + (h >> 1), 4, 2, LEAF[1]) }
    }
  },
  gardenarch: {
    w: 34, h: 52, up: 1,
    draw: (p) => {
      // The two sides are lattice; the way through is free
      for (const x of [0, 26]) {
        post(p, x, 9, 42, 2, p.main); post(p, x + 6, 9, 42, 2, p.main)
        for (let y = 14; y < 48; y += 5) { p.px(x + 2, y, 4, 1, p.main[1]); p.px(x + 2, y + 1, 4, 1, p.main[2]) }
        p.box(x, 47, 8, 5, p.trim, false, 'square')
      }
      if (p.style.edge === 'round' || p.style.edge === 'bevel') { const top = p.style.edge === 'round' ? [14, 20, 24, 28, 30, 32, 34, 34, 34, 34] : [8, 12, 16, 20, 24, 28, 32, 34, 34, 34]; p.body(17, 0, top, p.main, true); p.g.clearRect(8, 9, 18, 1) }
      else p.box(0, 0, 34, 9, p.main, true)
      p.ornament(6, 5, 22)
      for (const [x, y] of [[0, 9], [26, 8], [2, 18], [27, 24], [0, 31], [28, 38]]) { p.px(x, y, 6, 5, LEAF[0]); p.px(x + 1, y, 4, 1, LEAF[1]); p.px(x + 1, y + 4, 5, 1, LEAF[2]); bloom(p, x + 3, y + 2) }
      p.px(0, 0, 9, 4, LEAF[0]); p.px(1, 0, 6, 1, LEAF[1]); bloom(p, 5, 2); p.px(25, 0, 9, 3, LEAF[0]); bloom(p, 28, 1)
    }
  },
  // As wide as its tiles, so that a row of them is one fence
  fence: {
    w: 32, h: 23, up: 4,
    draw: (p) => {
      p.g.translate(0, -1)
      if (p.id === 'castle') { p.box(0, 7, 32, 17, p.main, true, 'square'); for (const x of [1, 12, 23]) p.box(x, 1, 7, 8, p.main, true, 'square'); p.ornament(2, 13, 28); return }
      const thin = ['royal', 'industrial', 'victorian', 'gothic', 'minimal'].includes(p.id)
      const m = p.id === 'royal' ? p.trim : p.main
      for (const y of [8, 17]) { p.px(0, y, 32, 3, p.second[0]); p.px(0, y, 32, 1, p.second[1]); p.px(0, y + 2, 32, 1, p.second[2]) }
      if (p.style.edge === 'band' && p.id !== 'royal') { p.box(4, 5, 24, 16, p.main, true); p.ornament(4, 12, 24) }
      else for (let x = thin ? 5 : 6; x < 27; x += thin ? 4 : 5) { post(p, x, 5, 18, thin ? 2 : 4, m); tip(p, x, 5, thin ? 2 : 4, m) }
      for (const x of [0, 28]) { post(p, x, 3, 21, 4); tip(p, x, 3, 4, p.trim) }
      if (thin) p.ornament(4, 13, 24)
    },
    side: {
      w: 6, h: 53, up: 1,
      draw: (p) => {
        const m = p.id === 'castle' ? p.main : p.trim
        p.box(1, 6, 4, 43, p.second)
        for (const y of [2, 32]) { post(p, 0, y, 21, 6, m); tip(p, 0, y, 6, m); p.px(0, y, 6, 2, m[1]) }
        for (let y = 12; y < 30; y += 6) { p.box(1, y, 4, 4, p.main) }
      }
    }
  },
  gardenlantern: {
    w: 15, h: 34, up: 1,
    draw: (p) => {
      p.legs(2, 30, 11, 4)
      p.box(2, 28, 11, 3, p.main)
      p.body(7, 20, row(9, 6), p.main, true)
      p.box(1, 18, 13, 3, p.main)
      p.px(3, 9, 9, 9, '#ffd77a'); p.px(4, 11, 7, 7, '#ffeeb0'); if (p.style.ornament === 'glow') p.glow(3, 9, 9, 9); p.px(7, 13, 1, 4, FIRE[0]); p.px(6, 14, 3, 3, FIRE[1])
      for (const x of [3, 11]) p.px(x, 9, 1, 9, p.trim[0]); if (p.style.pattern !== 'plain') { p.px(7, 9, 1, 3, p.trim[0]); p.px(4, 12, 7, 1, p.trim[0]) }
      roof(p, 0, 1, 15, 7, p.main); p.px(6, 0, 3, 2, p.trim[1])
      p.ornament(1, 24, 13)
    }
  },
  streetlamp: {
    w: 20, h: 56, up: 1,
    draw: (p) => {
      p.legs(5, 51, 10, 5); p.box(5, 44, 10, 8, p.main, true); p.ornament(4, 47, 12)
      post(p, 9, 14, 31, 3, p.main); p.px(8, 34, 5, 2, p.trim[0]); p.px(8, 20, 5, 2, p.trim[0]); p.px(8, 20, 5, 1, p.trim[1])
      const lamp = (x: number, y: number) => { p.body(x, y + 4, [8, 8, 8, 6, 6, 4], ['#ffe08a', '#fff6cc', '#e8b04a']); p.body(x, y, [4, 6, 8, 10], p.trim); p.px(x - 1, y + 10, 2, 1, p.trim[2]) }
      // Two arms for some, a lamp on top for the others
      if (p.style.edge === 'square' || p.style.edge === 'band') { p.px(3, 14, 14, 2, p.trim[0]); p.px(3, 14, 14, 1, p.trim[1]); p.px(9, 9, 3, 6, p.trim[0]); p.emblem(10, 6); lamp(5, 16); lamp(15, 16) }
      else { p.body(10, 6, [10, 12, 12, 12, 10, 8, 8], ['#ffe08a', '#fff6cc', '#e8b04a']); p.px(9, 7, 2, 6, '#fffdf0'); if (p.style.ornament === 'glow') p.glow(4, 6, 12, 7); p.body(10, 0, [4, 6, 10, 14, 16, 16], p.trim); p.body(10, 13, [10, 6], p.trim) }
    }
  },
  gardenfountain: {
    w: 48, h: 62, up: 0,
    draw: (p) => {
      p.g.translate(0, -1)
      const [c, l, d] = WATER
      p.oval(24, 49, 24, 14, [p.main[2], p.main[2], p.main[2]]); p.oval(24, 44, 24, 14, p.main)
      p.inOval(24, 49, 24, 14, () => { p.px(0, 48, 48, 16, p.main[0]); p.pattern(0, 49, 48, 14, p.main); p.px(0, 62, 48, 2, p.main[2]) })
      p.oval(24, 43, 24, 13, [p.main[1], p.main[1], p.main[1]]); p.oval(24, 43, 21, 11, [c, d, l])
      for (const [x, y] of [[8, 42], [34, 46], [14, 49], [30, 39]]) p.px(x, y, 6, 1, l)
      p.ornament(12, 58, 24)
      // Two bowls above each other, and water from both
      p.body(24, 28, [8, 8, 8, 8, 8, 8, 10, 10, 12, 14, 16, 16], p.second)
      for (const x of [9, 13, 34, 38]) { p.px(x, 25, 1, 18, l); p.px(x + 1, 26, 1, 17, c) } p.px(8, 43, 7, 1, '#ffffff'); p.px(33, 43, 7, 1, '#ffffff')
      p.body(24, 21, [34, 36, 36, 32, 26, 18, 12], p.main); p.oval(24, 21, 16, 2, [c, l, c])
      p.body(24, 12, [6, 6, 6, 6, 6, 8, 8, 10], p.second); for (const x of [16, 31]) p.px(x, 11, 1, 10, l)
      p.body(24, 8, [18, 20, 18, 12, 8], p.main); p.px(16, 8, 16, 1, l)
      p.emblem(24, 4); p.px(23, 7, 2, 2, l)
    }
  },
  birdbath: {
    w: 20, h: 27, up: 1,
    draw: (p) => {
      p.legs(4, 23, 12, 4); p.box(4, 21, 12, 4)
      p.body(10, 12, [10, 8, 6, 6, 6, 6, 6, 8, 8], p.main, true)
      p.body(10, 5, [18, 20, 20, 20, 18, 14, 10], p.main); p.px(2, 5, 16, 2, WATER[0]); p.px(4, 5, 6, 1, WATER[1])
      p.ornament(3, 9, 14)
      // A visitor
      p.px(12, 1, 4, 4, p.accent[0]); p.px(14, 0, 3, 3, p.accent[0]); p.px(12, 1, 3, 1, p.accent[1]); p.px(17, 1, 1, 1, '#e8a03c'); p.px(15, 1, 1, 1, DARK); p.px(10, 2, 2, 2, p.accent[2])
    }
  },
  birdhouse: {
    w: 20, h: 45, up: 1,
    draw: (p) => {
      const [top, wall] = house(p)
      p.legs(5, 41, 10, 4); post(p, 9, 22, 20)
      if (p.id === 'space') { p.body(10, 6, [10, 14, 16, 18, 18, 18, 18, 18, 18, 16, 14, 10], p.main); p.px(0, 12, 20, 3, p.accent[0]); p.px(0, 12, 20, 1, p.accent[1]); p.px(9, 0, 2, 6, p.trim[0]); p.px(8, 0, 4, 2, p.second[0]) }
      else {
        p.box(3, 9, 14, 14, wall, true, 'square')
        if (p.id === 'castle') { for (const x of [1, 8, 15]) p.box(x, 1, 4, 9, wall, false, 'square'); p.box(1, 6, 18, 5, wall, true, 'square'); p.px(10, 0, 1, 3, p.trim[2]) }
        else { roof(p, 0, 1, 20, 9, top); p.px(8, 0, 4, 1, top[1]) }
      }
      p.box(1, 22, 18, 3, p.trim, false, 'square')
      p.body(10, 13, [4, 6, 6, 6, 4], [DARK, DARK, DARK]); p.px(9, 19, 2, 1, p.trim[1])
      p.ornament(3, 28, 14)
    }
  },
  gardenstatue: {
    w: 22, h: 50, up: 1,
    draw: (p) => {
      const [c, l, d] = p.second
      p.box(3, 36, 16, 11, p.main, true, 'square'); p.box(1, 34, 20, 3); p.box(1, 46, 20, 4); p.ornament(3, 41, 16)
      // A figure in a long robe that holds up a sign of its style
      p.body(11, 14, [8, 10, 10, 10, 8, 8, 8, 10, 10, 10, 12, 12, 12, 12, 14, 14, 14, 14, 14, 14], p.second)
      for (const [x, y] of [[8, 21], [11, 23], [14, 22]]) p.px(x, y, 1, 12, d)
      p.px(8, 5, 6, 8, c); p.px(8, 5, 1, 8, l); p.px(7, 4, 8, 3, d); p.px(8, 3, 6, 2, c); p.px(9, 13, 4, 1, d); p.px(9, 8, 1, 1, d); p.px(12, 8, 1, 1, d)
      p.line(15, 15, 18, 8, c, 3); p.px(18, 7, 2, 2, l); p.px(5, 15, 3, 8, c); p.px(5, 15, 1, 8, l); p.px(6, 22, 4, 2, l)
      p.emblem(18, 3)
    }
  },
  gnome: { w: 16, h: 26, up: 1, draw: gnome },
  flowerbox,
  raisedbed: {
    w: 47, h: 37, up: 1,
    draw: (p) => {
      p.box(0, 5, 47, 28, p.main, false, 'square'); p.px(3, 8, 41, 20, EARTH[0])
      for (const y of [13, 20, 27]) p.px(3, y, 41, 1, EARTH[2])
      // Lettuce, tomatoes on sticks, carrots
      for (let x = 5; x < 42; x += 8) { p.px(x, 21, 6, 5, '#8fce5e'); p.px(x + 1, 20, 4, 1, '#c4ec92'); p.px(x + 2, 23, 2, 2, '#5f9a3a') }
      for (let x = 6; x < 42; x += 9) { p.px(x + 2, 0, 1, 13, '#b98a54'); p.px(x, 3, 5, 9, LEAF[0]); p.px(x, 3, 3, 1, LEAF[1]); p.px(x, 6, 2, 2, '#d8433f'); p.px(x + 3, 9, 2, 2, '#e8584a') }
      for (let x = 4; x < 44; x += 5) { p.px(x, 15, 3, 3, LEAF[1]); p.px(x + 1, 18, 1, 1, '#f0803c') }
      p.box(0, 27, 47, 9, p.main, true); p.ornament(3, 31, 41)
      for (const x of [0, 43]) p.box(x, 3, 4, 34, p.trim, false, 'square')
    }
  },
  gardenpond: {
    w: 48, h: 32, up: 0,
    draw: (p) => {
      p.g.translate(0, -1)
      const [c, l, d] = WATER
      // Stones all around it
      p.oval(24, 18, 24, 15, p.main)
      p.inOval(24, 18, 24, 15, () => { p.pattern(0, 3, 48, 31, p.main); for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2; p.px(24 + 22 * Math.cos(a), 18 + 13 * Math.sin(a), 1, 4, p.main[2]) } })
      p.oval(24, 18, 20, 11, [d, d, d]); p.oval(24, 19, 19, 10, [c, d, c])
      for (const [x, y] of [[12, 14], [26, 24], [32, 13], [18, 20]]) p.px(x, y, 6, 1, l)
      const koi = (x: number, y: number, k: string) => { p.px(x, y, 6, 2, k); p.px(x + 2, y, 2, 2, '#fff6ea'); p.px(x + 6, y - 1, 2, 1, k); p.px(x + 6, y + 2, 2, 1, k) }
      koi(17, 16, '#f0803c'); koi(27, 21, p.id === 'zen' ? '#e8483c' : '#f0b04c'); if (p.id === 'zen') koi(22, 25, '#fff6ea')
      for (const [x, y] of [[9, 20], [33, 16], [36, 19]]) { p.px(x, y, 5, 3, '#5fae4e'); p.px(x + 1, y, 3, 1, '#94d474'); p.px(x + 2, y + 2, 1, 1, c) } bloom(p, 36, 15)
      for (const [x, h] of [[4, 12], [6, 15], [8, 10]]) { p.px(x, 16 - h, 1, h, LEAF[0]); p.px(x, 16 - h, 1, 4, '#8a5a34') }
      p.ornament(14, 31, 20)
    }
  },
  firepit: {
    w: 32, h: 29, up: 1,
    draw: (p) => {
      p.oval(16, 20, 16, 9, p.main); p.inOval(16, 20, 16, 9, () => { p.px(0, 21, 32, 9, p.main[0]); p.pattern(0, 21, 32, 9, p.main); p.px(0, 28, 32, 2, p.main[2]) })
      p.oval(16, 17, 16, 7, [p.main[1], p.main[1], p.main[0]]); p.oval(16, 17, 13, 5, [DARK, DARK, '#4a2a20'])
      p.line(7, 19, 22, 15, '#8a5a34', 3); p.line(10, 15, 23, 19, '#6b3a22', 3)
      fire(p, 11, 18, 10); p.px(14, 3, 3, 6, FIRE[0]); p.px(15, 6, 2, 8, FIRE[1]); p.px(12, 1, 1, 2, FIRE[1]); p.px(19, 0, 1, 2, FIRE[0])
      p.ornament(6, 26, 20)
    }
  },
  grill: {
    w: 31, h: 34, up: 1,
    draw: (p) => {
      const [c, l] = p.trim
      p.legs(2, 23, 27, 11); p.box(2, 27, 27, 3, p.main)
      // The lid is open, the food is on
      p.body(12, 0, [14, 18, 20, 22, 22, 22, 22, 22], p.main, true); p.px(9, 4, 6, 1, l)
      p.px(1, 8, 22, 6, DARK); p.px(2, 11, 20, 2, FIRE[0]); p.px(4, 11, 4, 1, FIRE[1]); p.px(14, 11, 5, 1, FIRE[1])
      p.px(1, 13, 22, 1, '#d5dce3'); for (const [x, k] of [[3, '#a84a34'], [9, '#7a3a26'], [15, '#a84a34']] as const) { p.px(x, 10, 5, 3, k); p.px(x, 10, 5, 1, '#d8785a') }
      p.box(0, 14, 24, 10, p.main, true); p.ornament(1, 19, 22)
      p.box(23, 13, 8, 3, p.second); p.box(24, 16, 6, 8, p.second); p.px(25, 9, 2, 4, '#d8433f'); p.px(28, 9, 2, 4, '#e8b83a'); p.px(25, 8, 1, 1, c); p.px(28, 8, 1, 1, c)
    }
  },
  hottub: {
    w: 32, h: 30, up: 0,
    draw: (p) => {
      p.g.translate(0, -6)
      const [c, l, d] = WATER
      if (p.style.edge === 'round' || p.style.edge === 'band') {
        p.body(16, 16, [...row(12, 32), 32, 30, 28, 24, 20, 14], p.main, true)
        p.oval(16, 15, 16, 9, [p.main[1], p.main[1], p.main[1]]); p.oval(16, 15, 14, 7, [c, d, c])
      } else { p.box(0, 14, 32, 20, p.main, true); p.box(0, 6, 32, 17, p.main); p.px(3, 9, 26, 12, c); p.px(3, 9, 26, 2, d) }
      p.px(0, 25, 32, 2, p.trim[0]); p.px(0, 25, 32, 1, p.trim[1])
      for (const [x, y] of [[7, 13], [13, 16], [20, 12], [23, 16], [10, 18], [17, 19]]) { p.px(x, y, 3, 2, '#ffffff'); p.px(x, y + 2, 4, 1, l) }
      p.px(24, 10, 4, 3, '#f7d94a'); p.px(26, 8, 2, 2, '#f7d94a'); p.px(28, 9, 1, 1, '#f0803c')
      p.ornament(5, 30, 22)
      p.box(9, 32, 14, 4, p.second)
    }
  },
  mailbox: {
    w: 18, h: 33, up: 1,
    draw: (p) => {
      p.g.translate(0, -1)
      p.legs(4, 30, 10, 4); post(p, 7, 17, 14)
      p.body(8, 2, p.style.edge === 'round' || p.style.edge === 'band' ? [10, 14, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16] : row(14, 16), p.main, true)
      p.px(0, 15, 16, 3, p.main[2]); p.px(0, 15, 16, 1, p.trim[1])
      // A letter, and the flag that says so
      p.px(3, 5, 10, 2, DARK); p.px(4, 1, 8, 5, '#fffaf0'); p.px(4, 1, 8, 1, '#ffffff'); p.px(7, 3, 2, 1, '#d8433f')
      p.px(15, 4, 2, 9, p.accent[2]); p.px(14, 3, 4, 4, p.accent[0]); p.px(14, 3, 4, 1, p.accent[1])
      p.ornament(2, 11, 12)
    }
  },
  flagpole: {
    w: 48, h: 72, up: 1,
    draw: (p) => {
      // The pole is in the middle, over its own tile
      p.g.translate(18, 0)
      p.legs(0, 68, 12, 4); p.box(0, 63, 12, 6, p.main, true)
      post(p, 5, 3, 61, 2); p.px(4, 0, 4, 3, p.trim[1]); p.px(5, 1, 3, 2, p.trim[0])
      // The flag flutters a little
      for (let x = 0; x < 22; x++) { const y = 5 + Math.round(1.6 * Math.sin(x / 3.4)); const m = Math.floor(x / 5) % 2 ? 0 : 1; p.px(7 + x, y, 1, 16, p.main[0]); p.px(7 + x, y, 1, 4, p.second[0]); p.px(7 + x, y + 12, 1, 4, p.second[0]); if (m) p.px(7 + x, y + 15, 1, 1, p.second[2]); p.px(7 + x, y, 1, 1, p.second[1]) }
      p.emblem(18, 13)
    }
  },
  kiosk: {
    w: 48, h: 60, up: 1,
    draw: (p) => {
      p.g.translate(0, -2)
      const [top, wall] = house(p)
      p.legs(1, 58, 46, 4)
      p.box(2, 18, 44, 41, wall, false, 'square')
      // Inside: shelves, a menu, warm light
      p.px(5, 26, 38, 16, '#5a3a28'); p.px(5, 26, 38, 3, '#ffdf8e'); p.px(5, 34, 24, 1, '#b98452')
      for (let i = 0; i < 6; i++) p.px(6 + i * 4, 30, 3, 4, ['#d8433f', '#f7d94a', '#7fbf5e'][i % 3])
      p.px(31, 30, 11, 9, '#26352c'); for (const y of [32, 34, 36]) p.px(33, y, 6 - (y % 3), 1, '#f4f1ea')
      p.box(1, 41, 46, 4, p.trim, false, 'square'); p.box(3, 45, 42, 13, wall, true, 'square'); p.ornament(4, 51, 40)
      // Hot dog, drink, an ice cream
      p.px(8, 38, 8, 3, '#e5b064'); p.px(7, 37, 10, 2, '#b8503a'); p.px(9, 37, 5, 1, '#f7d94a'); p.px(20, 35, 4, 6, '#fffaf0'); p.px(20, 37, 4, 2, '#d8433f'); p.px(22, 33, 1, 2, '#d8433f'); p.px(26, 38, 3, 3, '#dca45a'); p.px(26, 35, 3, 3, '#f7a9c6')
      // The roof, an awning and what they sell
      roof(p, 0, 7, 48, 11, top)
      for (let i = 0; i < 12; i++) { const m = i % 2 ? p.second : p.accent; p.px(i * 4, 19, 4, 7, m[0]); p.px(i * 4, 19, 4, 1, m[1]); p.px(i * 4 + 1, 26, 2, 1, m[0]) }
      p.px(15, 6, 18, 5, '#e5b064'); p.px(16, 5, 16, 1, '#f7d89a'); p.px(12, 3, 24, 4, '#b8503a'); p.px(13, 2, 22, 1, '#e08468'); for (let x = 15; x < 33; x += 4) { p.px(x, 3, 2, 1, '#f7d94a'); p.px(x + 2, 4, 2, 1, '#f7d94a') } p.px(15, 10, 18, 1, '#b97a34')
    }
  },
  treehouse: {
    w: 54, h: 97, up: 1,
    draw: (p) => {
      const [top, wall] = house(p)
      const crown = (x: number, y: number, rx: number, ry: number) => { p.oval(x, y, rx, ry, [LEAF[2], LEAF[2], LEAF[2]]); p.oval(x - 1, y - 2, rx - 1, ry - 2, [LEAF[0], LEAF[1], LEAF[0]]); for (let i = 0; i < rx; i++) p.px(x - rx * 0.7 + ((i * 13) % (rx * 1.4)), y - ry * 0.6 + ((i * 7) % (ry * 1.1)), 3, 1, i % 2 ? LEAF[1] : LEAF[2]) }
      crown(27, 17, 25, 17); crown(11, 30, 11, 13); crown(43, 30, 11, 13)
      // The trunk with its roots
      p.body(27, 54, [...row(32, 14), 16, 16, 18, 20, 24, 28], ['#7a4e30', '#a06c44', '#50301e']); for (const [x, y] of [[24, 66], [30, 74], [25, 82]]) p.px(x, y, 1, 7, '#50301e')
      // The hut on its deck
      p.box(11, 30, 32, 26, wall, true, 'square')
      lit(p, 15, 38, 7, 7)
      p.px(29, 38, 9, 18, p.trim[0]); p.px(30, 39, 7, 17, DARK); p.px(30, 39, 7, 1, p.trim[2])
      if (p.id === 'castle') { p.box(8, 24, 38, 9, wall, true, 'square'); for (const x of [8, 17, 26, 35, 41]) p.box(x, 19, 5, 7, wall, false, 'square') }
      else if (p.id === 'nautical') { p.box(9, 26, 36, 6, p.main, true); post(p, 26, 0, 27); p.px(29, 3, 14, 9, '#fffaf0'); p.px(29, 3, 14, 1, '#ffffff'); p.px(33, 5, 5, 4, DARK); p.px(34, 9, 3, 1, DARK); p.px(34, 6, 1, 1, '#ffffff'); p.px(36, 6, 1, 1, '#ffffff') }
      else roof(p, 6, 19, 42, 12, top)
      p.box(4, 55, 46, 6, p.main, true, 'square')
      for (const x of [4, 13, 22, 47]) post(p, x, 47, 9, 2); p.px(4, 47, 20, 2, p.trim[0]); p.px(4, 47, 20, 1, p.trim[1]); p.ornament(6, 58, 42)
      p.line(8, 61, 20, 70, p.trim[2], 2); p.line(45, 61, 34, 70, p.trim[2], 2)
      // The ladder up to the door
      post(p, 38, 53, 44, 2); post(p, 47, 53, 44, 2); for (let y = 58; y < 95; y += 5) { p.px(40, y, 7, 2, p.main[1]); p.px(40, y + 1, 7, 1, p.main[2]) }
      // A tyre to swing in
      p.line(9, 61, 9, 76, '#c9a05a'); p.oval(9, 81, 6, 6, ['#3a3a44', '#5a5a66', '#26262e']); p.g.clearRect(6, 78, 6, 7)
    }
  },
  greenhouse: {
    w: 63, h: 71, up: 1,
    draw: (p) => {
      const glass = (x: number, y: number, w: number, h: number) => { p.px(x, y, w, h, PANE[0]); for (let i = 0; i < w; i += 13) for (let j = 0; j < Math.min(8, h - 2); j++) if (i + 10 - j <= w) p.px(x + i + 8 - j, y + 1 + j, 2, 1, PANE[1]) }
      const frame = p.id === 'steampunk' || p.id === 'deco' ? p.trim : p.main
      // The roof in panes, with a ridge for the snow
      for (let j = 0; j < 27; j++) { const k = p.style.edge === 'round' ? Math.round(15 * (1 - j / 26) ** 2.4) : p.style.edge === 'square' ? 2 : Math.round(10 * (1 - j / 26)); p.px(k, 5 + j, 63 - k * 2, 1, PANE[0]); p.px(k, 5 + j, 2, 1, frame[1]); p.px(61 - k, 5 + j, 2, 1, frame[2]); for (const x of [0.25, 0.5, 0.75]) p.px(Math.round(k + (63 - k * 2) * x), 5 + j, 2, 1, frame[0]); for (const x of [6, 21, 37, 52]) if (j > 3 && j < 13 && x + 11 - j > k + 1 && x + 13 - j < 61 - k) p.px(x + 8 - j + 3, 5 + j, 2, 1, PANE[1]) }
      const in0 = p.style.edge === 'round' ? 14 : p.style.edge === 'square' ? 0 : 8
      p.box(in0, 2, 63 - in0 * 2, 4, frame); p.emblem(31, 2); p.px(1, 18, 61, 1, frame[0])
      p.box(0, 31, 63, 4, frame, false, 'square')
      // Behind the glass everything grows
      glass(1, 35, 61, 34); p.px(1, 35, 61, 3, PANE[2])
      for (const [x, h] of [[4, 20], [12, 14], [44, 16], [52, 22]]) { p.px(x + 3, 60 - h, 1, h, LEAF[2]); p.px(x, 60 - h + 2, 8, 6, LEAF[0]); p.px(x + 1, 60 - h, 5, 3, LEAF[1]); p.px(x + 1, 60 - h + 9, 7, 5, LEAF[0]); p.px(x + 5, 60 - h + 4, 2, 2, '#e8584a'); p.px(x + 1, 60 - h + 11, 2, 2, '#f0a03c') }
      p.box(0, 58, 22, 13, p.second, true, 'square'); p.box(41, 58, 22, 13, p.second, true, 'square'); p.ornament(1, 64, 20); p.ornament(42, 64, 20)
      for (const x of [0, 11, 20, 41, 50, 60]) post(p, x, 34, 25, 2, frame)
      // The door
      p.box(22, 37, 19, 34, frame, false, 'square'); glass(25, 40, 6, 17); glass(33, 40, 5, 17); p.box(24, 59, 15, 10, p.second, false, 'square'); p.px(36, 54, 2, 4, p.trim[2])
    }
  },
  shed: {
    w: 48, h: 61, up: 1,
    draw: (p) => {
      const [top, wall] = house(p)
      p.box(2, 22, 44, 39, wall, true, 'square'); p.px(2, 58, 44, 3, p.trim[2])
      p.box(7, 31, 17, 28, p.trim, false, 'square'); p.px(9, 33, 13, 26, wall[1]); p.px(15, 33, 1, 26, wall[2]); p.px(9, 41, 13, 2, p.trim[0]); p.px(9, 52, 13, 2, p.trim[0]); p.px(19, 46, 2, 3, p.accent[0])
      lit(p, 30, 33, 11, 9); p.box(28, 43, 15, 4, p.accent); flowers(p, 29, 44, 13)
      if (p.id === 'castle') { p.box(0, 8, 48, 18, wall, true, 'square'); for (const x of [0, 10, 20, 30, 40]) p.box(x, 2, 8, 8, wall, false, 'square') }
      else roof(p, 0, 2, 48, 23, top)
      p.ornament(14, 28, 20)
      if (p.id === 'nautical') { p.oval(35, 52, 5, 5, ['#fffaf0', '#ffffff', '#d8d0c0']); p.oval(35, 52, 2, 2, [wall[2], wall[2], wall[2]]); p.px(34, 47, 2, 3, p.accent[0]); p.px(34, 55, 2, 3, p.accent[0]); p.px(30, 51, 3, 2, p.accent[0]); p.px(37, 51, 3, 2, p.accent[0]) }
      else { p.px(32, 46, 1, 13, '#8a5a34'); p.px(30, 56, 5, 4, '#9aa3ad'); p.px(38, 47, 1, 12, '#a87848'); p.px(36, 56, 5, 1, '#6b737d'); for (const x of [36, 38, 40]) p.px(x, 57, 1, 3, '#6b737d') }
      p.px(36, 0, 5, 9, p.trim[0]); p.px(36, 0, 5, 2, p.trim[1]); p.px(40, 2, 1, 7, p.trim[2])
    }
  },
  pethouse: {
    w: 31, h: 33, up: 1,
    draw: (p) => {
      const [top, wall] = house(p)
      p.box(3, 14, 25, 19, wall, true, 'square'); p.px(3, 31, 25, 2, p.trim[2])
      if (p.id === 'castle' || p.id === 'royal') { for (const x of [0, 24]) { p.box(x, 8, 7, 25, wall, false, 'square'); if (p.id === 'castle') { p.box(x - 0, 5, 3, 5, wall, false, 'square'); p.box(x + 4, 5, 3, 5, wall, false, 'square') } else p.body(x + 3, 1, [2, 4, 4, 6, 6, 8, 8], p.trim) } p.box(6, 8, 19, 8, top, true, 'square'); p.px(15, 0, 1, 8, p.trim[2]); p.px(16, 0, 7, 4, p.accent[0]); p.px(16, 0, 7, 1, p.accent[1]) }
      else roof(p, 0, 1, 31, 14, top)
      p.body(15, 18, [8, 10, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12], [DARK, p.trim[0], DARK]); p.px(10, 29, 11, 3, p.accent[0]); p.px(10, 29, 11, 1, p.accent[1])
      // Over the door: a bone
      if (p.style.ornament === 'none') { p.px(12, 10, 7, 2, '#fffaf0'); p.px(11, 9, 2, 4, '#fffaf0'); p.px(18, 9, 2, 4, '#fffaf0') } else p.ornament(7, 11, 17)
    }
  },
  wishingwell: {
    w: 34, h: 51, up: 0,
    draw: (p) => {
      const [top] = house(p)
      p.oval(17, 34, 15, 7, p.main); p.oval(17, 34, 12, 5, [DARK, DARK, WATER[2]])
      for (const x of [3, 28]) post(p, x, 13, 24)
      p.px(3, 20, 28, 3, p.trim[0]); p.px(3, 20, 28, 1, p.trim[1]); p.px(12, 19, 10, 5, '#c9a05a'); for (let x = 13; x < 22; x += 3) p.px(x, 19, 1, 5, '#8a6a38'); p.px(31, 20, 2, 6, p.trim[2])
      p.px(17, 24, 1, 4, '#c9a05a'); p.box(13, 28, 8, 7, p.second); p.px(14, 28, 6, 1, WATER[1])
      // The wall in front of the bucket
      p.body(17, 36, [30, 32, 32, 32, 32, 32, 32, 32, 32, 32, 32, 30, 28, 24, 18], p.main, true)
      p.px(2, 36, 30, 2, p.main[1]); p.ornament(4, 43, 26)
      roof(p, 0, 1, 34, 13, top); p.px(12, 0, 10, 1, top[1])
      p.px(9, 48, 2, 1, '#f3d27a'); p.px(24, 49, 2, 1, '#f3d27a')
    }
  },
  // Flat: seen from above, and people walk over them
  steppingstones: {
    w: 32, h: 13, up: 1,
    draw: (p) => { stone(p, 0, 3, 10, 8); stone(p, 11, 0, 10, 8); stone(p, 22, 5, 10, 8) },
    side: { w: 14, h: 30, up: 1, draw: (p) => { stone(p, 0, 0, 11, 8); stone(p, 3, 11, 11, 8); stone(p, 0, 22, 11, 8) } }
  },
  // Exactly its tiles and without an outline, so that several become one
  deck: { w: 64, h: 48, up: 0, bare: true, draw: deck, side: { w: 48, h: 64, up: 0, bare: true, draw: deck } }
}

function stone(p: Pen, x: number, y: number, w: number, h: number): void {
  const m = p.main
  if (p.style.edge === 'square') { p.box(x, y, w, h, m, true); return }
  p.body(x + (w >> 1), y, [w - 4, w - 2, w, w, w, w - 1, w - 2, w - 4].slice(0, h), m, true)
  if (p.style.pattern === 'plain') p.px(x + 3, y + 3, 4, 1, m[1])
}

function deck(p: Pen): void {
  const { w, h } = p
  p.px(0, 0, w, h, p.main[0])
  for (let y = 0; y < h; y += 6) { p.px(0, y, w, 1, p.main[1]); p.px(0, y + 5, w, 1, p.main[2]); for (let x = (y * 5) % 21; x < w; x += 21) p.px(x, y, 1, 6, p.main[2]) }
  if (p.style.pattern !== 'plain') for (let y = 0; y < h; y += 12) p.pattern(0, y + 1, w, 4, p.main)
  // A border inside, and the style's sign in the corners
  p.px(3, 3, w - 6, 2, p.second[0]); p.px(3, h - 5, w - 6, 2, p.second[0]); p.px(3, 3, 2, h - 6, p.second[0]); p.px(w - 5, 3, 2, h - 6, p.second[0])
  p.px(3, 3, w - 6, 1, p.second[1]); p.px(3, h - 4, w - 6, 1, p.second[2])
  for (const x of [11, w - 12]) for (const y of [11, h - 12]) p.emblem(x, y)
}

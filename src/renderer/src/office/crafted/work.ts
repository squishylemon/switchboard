/** Cupboards, desks, shelves and machines for work. */
import { shade, type Drawings, type Pen } from './pen'

const PAPER = ['#fbf6e6', '#ffffff', '#cbbf9f'] as const
const LEAF = shade('#4f9a4a')

/** Books standing side by side on a shelf whose bottom is at `y`. */
const books = (p: Pen, x: number, y: number, w: number, h: number, seed: number): void => {
  const all = [p.second, p.accent, p.trim, shade('#c9b48a'), shade('#7a4a56'), shade('#4f7a96')]
  for (let i = 0, n = seed; i < w - 1; n++) {
    const bw = Math.min(w - i, 2 + ((n * 5) % 3))
    const bh = h - ((n * 7) % 3)
    if (n % 7 === 5) { i += 2; continue }
    const m = all[(n * 5 + seed) % all.length]
    p.px(x + i, y - bh, bw, bh, m[0]); p.px(x + i, y - bh, 1, bh, m[1]); p.px(x + i + bw - 1, y - bh, 1, bh, m[2])
    if (bw > 2) p.px(x + i, y - bh + 2, bw, 1, m[1])
    i += bw
  }
}
/** A drawer with two knobs, or with the style's ornament between them. */
const drawer = (p: Pen, x: number, y: number, w: number, h: number, sign = false): void => {
  p.px(x, y, w, h, p.second[0]); p.pattern(x + 1, y + 1, w - 2, h - 2, p.second)
  p.px(x, y, w, 1, p.second[1]); p.px(x, y + h - 1, w, 1, p.second[2]); p.px(x + w - 1, y, 1, h, p.second[2])
  for (const k of [x + 3, x + w - 5]) { p.px(k, y + (h >> 1) - 1, 2, 2, p.trim[0]); p.px(k, y + (h >> 1) - 1, 1, 1, p.trim[1]) }
  if (sign) p.ornament(x + 7, y + (h >> 1), w - 14)
}

export const WORK: Drawings = {
  bookcase: {
    w: 30, h: 46, up: 1,
    draw: (p) => {
      const { px } = p
      p.legs(1, 42, 28, 4)
      p.crown(0, 0, 30); p.box(0, 4, 30, 39)
      for (const [y, seed] of [[6, 2], [17, 9]]) { px(2, y, 26, 10, p.main[2]); px(2, y, 26, 1, '#24141c'); books(p, 3, y + 10, 24, 8, seed); px(1, y + 10, 28, 1, p.main[1]) }
      p.ornament(2, 30, 26)
      p.doors(2, 33, 27, 8, 2, p.second)
    }
  },
  drawers: {
    w: 30, h: 36, up: 1,
    draw: (p) => {
      const { px } = p
      p.legs(1, 31, 28, 5)
      p.box(0, 11, 30, 21)
      drawer(p, 2, 13, 13, 5); drawer(p, 15, 13, 13, 5); drawer(p, 2, 18, 26, 7, true); drawer(p, 2, 25, 26, 5)
      p.top(0, 7, 30, 4, p.main, 2)
      // A lamp and a picture in a frame
      px(5, 6, 3, 3, p.trim[0]); px(6, 4, 1, 2, p.trim[1]); px(4, 0, 5, 1, p.accent[1]); px(3, 1, 7, 3, p.accent[0]); px(3, 4, 7, 1, '#fff0b0')
      px(20, 2, 7, 7, p.trim[0]); px(21, 3, 5, 5, '#a8d8e8'); px(21, 6, 5, 2, LEAF[0]); px(23, 4, 2, 1, '#ffffff')
    }
  },
  sideboard: {
    w: 46, h: 30, up: 1,
    draw: (p) => {
      p.legs(1, 24, 44, 6)
      p.box(0, 8, 46, 17)
      p.doors(2, 10, 43, 10, 4, p.second)
      p.top(0, 3, 46, 5, p.main, 2)
      p.ornament(2, 22, 42)
      // A bowl and two books, so that it isn't empty
      p.oval(7, 3, 4, 3, p.accent)
      p.px(32, 2, 9, 2, p.trim[0]); p.px(33, 0, 7, 2, p.second[0]); p.px(32, 2, 9, 1, p.trim[1])
    }
  },
  lectern: {
    w: 14, h: 32, up: 1,
    draw: (p) => {
      const { px } = p
      p.legs(1, 27, 12, 5)
      p.box(2, 10, 10, 18, p.main, true)
      px(3, 16, 8, 7, p.second[0]); px(3, 16, 8, 1, p.second[1]); p.ornament(2, 19, 10)
      // The slanting top with an open book
      p.box(0, 1, 14, 10, p.main); px(0, 10, 14, 2, p.trim[0]); px(0, 10, 14, 1, p.trim[1])
      px(1, 1, 12, 8, PAPER[2]); px(1, 0, 6, 8, PAPER[0]); px(7, 0, 6, 8, PAPER[1]); px(6, 1, 1, 8, PAPER[2])
      for (const y of [2, 4, 6]) { px(2, y, 3, 1, '#8a7a6a'); px(8, y, 4, 1, '#8a7a6a') }
      px(10, 0, 1, 9, p.accent[0])
    }
  },
  letterrack: {
    w: 30, h: 40, up: 1,
    draw: (p) => {
      const { px } = p
      p.legs(1, 30, 28, 10)
      p.crown(1, 0, 28); p.box(1, 4, 28, 19)
      // Pigeonholes with post in most of them
      for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) {
        const [x, y] = [3 + i * 6, 6 + j * 8]
        px(x, y, 6, 7, p.main[2]); px(x, y, 5, 6, '#2e1c22')
        const n = (i * 3 + j * 5 + 1) % 4
        if (n) { px(x, y + 6 - n - 1, 5, n + 1, PAPER[0]); px(x, y + 6 - n - 1, 5, 1, PAPER[1]); if (n > 1) px(x, y + 4, 5, 1, PAPER[2]); px(x + 3, y + 5 - n, 2, 2, n === 2 ? '#d2483f' : p.accent[0]) }
      }
      p.box(0, 24, 30, 8, p.second, true); p.ornament(4, 28, 22)
      p.top(0, 21, 30, 3, p.main, 1)
      px(20, 19, 8, 3, PAPER[0]); px(20, 19, 8, 1, PAPER[1]); px(23, 20, 2, 1, '#d2483f')
    }
  },
  toolchest: {
    w: 14, h: 32, up: 1,
    draw: (p) => {
      const { px } = p
      p.legs(1, 28, 12, 4)
      // Tools stick out on top: a hammer, a screwdriver and a wrench
      px(1, 0, 5, 2, '#8a929c'); px(1, 0, 5, 1, '#c4ccd4'); px(3, 2, 1, 7, '#b98a56'); px(7, 1, 2, 4, '#e0703a'); px(7, 5, 1, 4, '#c4ccd4')
      px(10, 0, 1, 2, '#c4ccd4'); px(12, 0, 1, 2, '#c4ccd4'); px(10, 2, 3, 1, '#c4ccd4'); px(11, 3, 1, 6, '#8a929c')
      p.box(0, 8, 14, 20, p.main, true)
      p.ornament(1, 12, 12)
      for (const [y, h] of [[15, 3], [19, 3], [23, 4]]) { px(1, y, 12, h, p.second[0]); px(1, y, 12, 1, p.second[1]); px(1, y + h, 12, 1, p.main[2]); px(4, y + 1, 6, 1, p.trim[0]) }
    }
  },
  drawingtable: {
    w: 30, h: 40, up: 1,
    draw: (p) => {
      const { px } = p
      p.legs(3, 26, 24, 14)
      px(4, 33, 22, 2, p.trim[0]); px(4, 33, 22, 1, p.trim[1])
      // The board leans back; on it a plan, a ruler and a pencil
      p.box(0, 5, 30, 19, p.main, true)
      px(3, 7, 24, 14, '#2f6a9c'); px(3, 7, 24, 1, '#5a94c4'); px(26, 7, 1, 14, '#234e76')
      const ink = '#d8ecf8'
      px(6, 10, 9, 1, ink); px(6, 17, 9, 1, ink); px(6, 10, 1, 8, ink); px(14, 10, 1, 8, ink); px(9, 13, 3, 1, ink); px(9, 13, 1, 4, ink); px(12, 13, 1, 4, ink); p.oval(20, 13, 4, 4, shade(ink)); p.oval(20, 13, 3, 3, shade('#2f6a9c')); px(17, 18, 7, 1, ink)
      px(0, 23, 30, 6, p.second[0]); px(0, 23, 30, 1, p.second[1]); px(0, 28, 30, 1, p.second[2]); p.ornament(3, 25, 24)
      px(3, 20, 14, 2, '#e8cf6a'); for (let i = 4; i < 17; i += 2) px(i, 20, 1, 1, '#8a6a2a')
      // Its lamp
      p.line(27, 6, 23, 1, p.trim[0]); px(18, 0, 6, 2, p.accent[0]); px(18, 0, 6, 1, p.accent[1]); px(17, 2, 6, 1, '#fff0b0')
    }
  },
  roundtable: {
    w: 32, h: 34, up: 0,
    draw: (p) => {
      const { px } = p
      const e = p.style.edge
      if (p.style.legs === 'none') { px(13, 20, 6, 11, p.main[2]); px(13, 20, 2, 11, p.main[0]); p.oval(16, 32, 8, 2, p.main) } else p.legs(6, 20, 20, 14)
      const rim = e === 'band' ? p.trim : p.main
      p.oval(16, 15, 16.4, 10, [rim[2], rim[2], rim[2]]); if (e === 'band' || e === 'bevel') p.oval(16, 14, 16.4, 10, [rim[1], rim[1], rim[1]])
      p.oval(16, 12, 16.4, 10, [p.main[0], p.main[1], p.main[0]]); p.inOval(16, 12, 15, 9, () => p.pattern(0, 2, 32, 21, p.main))
      // The sign in the middle, flowers at the back, a plate and a cup
      p.oval(16, 13, 10, 7, [p.second[0], p.second[1], p.second[2]]); p.emblem(16, 14)
      px(8, 4, 4, 5, p.accent[0]); px(8, 4, 1, 5, p.accent[1]); px(11, 4, 1, 5, p.accent[2]); px(7, 1, 6, 3, LEAF[0]); px(6, 0, 3, 2, '#f4a6b4'); px(11, 0, 3, 2, '#fff2a8'); px(9, 1, 2, 2, '#e8604a')
      p.oval(26, 10, 4, 3, shade('#f7f3ea')); px(25, 9, 2, 1, '#e8a04a')
      px(6, 15, 3, 3, '#f7f3ea'); px(6, 15, 3, 1, '#7a4526'); px(9, 16, 1, 1, '#d8d0c0')
    }
  },
  magazines: {
    w: 14, h: 34, up: 1,
    draw: (p) => {
      const { px } = p
      p.legs(1, 30, 12, 4)
      p.box(0, 0, 14, 31, p.main, true)
      p.ornament(1, 3, 12)
      const covers = ['#e8604a', '#4a9fd0', '#f0c23c', '#7a5ab0', '#5fb07a', '#f29bbd']
      for (let j = 0; j < 3; j++) {
        const y = 7 + j * 8
        px(1, y, 12, 8, p.main[2])
        for (let i = 0; i < 2; i++) { const x = 2 + i * 5; const c = covers[j * 2 + i]; px(x, y, 5, 7, c); px(x, y, 5, 2, i ? '#ffffff' : '#fff0c0'); px(x + 1, y + 3, 2, 2, 'rgba(255,255,255,0.65)'); px(x + 4, y, 1, 7, 'rgba(30,12,28,0.3)') }
        px(0, y + 5, 14, 3, p.second[0]); px(0, y + 5, 14, 1, p.second[1]); px(0, y + 7, 14, 1, p.second[2])
      }
    }
  }
}

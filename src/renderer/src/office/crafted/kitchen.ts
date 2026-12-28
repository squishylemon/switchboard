/** Fridges, counters and everything to eat and drink. What there is to eat always looks the same, so that it's found at a glance. */
import type { Drawings, Pen } from './pen'

const STEEL = ['#9aa3ad', '#d5dce3', '#6b737d'] as const
const DARK = '#2a1c1e'
const WATER = ['#4fa8cc', '#a8e2f2'] as const

const bottle = (p: Pen, x: number, y: number, c: string, h = 9) => {
  p.px(x + 1, y - h, 1, 3, c); p.px(x, y - h + 3, 3, h - 3, c); p.px(x, y - h + 3, 1, h - 3, 'rgba(255,255,255,0.35)'); p.px(x, y - 4, 3, 2, '#fff6dc')
}
const cup = (p: Pen, x: number, y: number, c = '#f7f3ea') => { p.px(x, y - 3, 3, 3, c); p.px(x + 3, y - 3, 1, 2, c); p.px(x, y - 3, 3, 1, '#6b3a22') }
const drink = (p: Pen, x: number, y: number, c: string) => { p.px(x, y - 5, 4, 5, '#dff2f8'); p.px(x, y - 4, 4, 4, c); p.px(x, y - 5, 1, 5, '#ffffff'); p.px(x + 2, y - 7, 1, 3, '#e8506e') }
const plate = (p: Pen, x: number, y: number, m: readonly string[]) => { p.px(x + 1, y, 4, 6, '#fffaf0'); p.px(x, y + 1, 6, 4, '#fffaf0'); p.px(x + 1, y + 1, 4, 4, m[0]); p.px(x + 2, y + 2, 2, 2, '#fffaf0') }
const tap = (p: Pen, x: number, y: number) => { p.px(x, y - 8, 1, 8, STEEL[1]); p.px(x + 1, y - 8, 1, 8, STEEL[2]); p.px(x, y - 9, 5, 1, STEEL[1]); p.px(x + 1, y - 8, 4, 1, STEEL[0]); p.px(x + 4, y - 7, 1, 2, STEEL[2]) }

export const KITCHEN: Drawings = {
  barstool: {
    w: 14, h: 27, up: 1,
    draw: (p) => {
      p.legs(1, 11, 12, 16)
      // The ring for the feet
      p.px(2, 20, 10, 2, p.trim[0]); p.px(2, 20, 10, 1, p.trim[1])
      p.box(0, 0, 14, 5, p.main)
      p.box(1, 8, 12, 5, p.main)
      p.cushion(0, 4, 14, 6, p.second)
      p.ornament(1, 11, 12)
    }
  },
  bar: {
    w: 47, h: 44, up: 0,
    draw: (p) => {
      // Bottles on the shelf behind it
      p.box(2, 0, 43, 24, p.main)
      p.px(4, 3, 39, 18, p.main[2]); p.px(4, 3, 39, 1, DARK)
      p.px(4, 13, 39, 1, p.trim[1]); p.px(4, 14, 39, 1, p.trim[2])
      const wine = ['#4f8f4a', '#c0453c', '#d8a13c', '#6fb0d8', '#8a4f9c', '#e8dcc0', '#c96442']
      for (let i = 0; i < 9; i++) bottle(p, 6 + i * 4, 13, wine[(i * 3) % 7], 7 + ((i * 2) % 3))
      for (const x of [6, 10, 14]) { p.px(x, 16, 3, 3, '#dff2f8'); p.px(x + 1, 19, 1, 2, '#dff2f8') }
      // The bar itself, with its taps
      p.legs(1, 40, 45, 4)
      p.box(1, 25, 45, 16, p.main, true)
      p.box(15, 27, 17, 12, p.second, true)
      p.ornament(15, 33, 17)
      p.top(0, 20, 47, 4, p.main, 3)
      p.px(28, 13, 9, 3, STEEL[0]); p.px(28, 13, 9, 1, STEEL[1]); p.px(31, 16, 3, 6, STEEL[2]); p.px(31, 16, 1, 6, STEEL[1])
      for (const [x, c] of [[29, '#d8433f'], [32, p.accent[0]], [35, '#e8b84a']] as const) { p.px(x, 9, 1, 4, c); p.px(x, 16, 1, 1, STEEL[2]) }
      p.px(38, 17, 4, 5, '#e8a83a'); p.px(38, 16, 4, 2, '#fffaf0'); p.px(42, 18, 1, 3, '#dff2f8'); p.px(38, 18, 1, 4, '#ffd47a')
      p.px(21, 18, 5, 3, p.accent[0]); p.px(21, 18, 5, 1, p.accent[1]); p.px(22, 17, 1, 1, '#e8c98a'); p.px(24, 17, 1, 1, '#e8c98a')
    }
  },
  dresser: {
    w: 31, h: 47, up: 1,
    draw: (p) => {
      p.legs(1, 42, 29, 5)
      // Plates and cups on open shelves
      p.box(1, 1, 29, 25, p.main)
      p.box(0, 0, 31, 5, p.main)
      p.ornament(3, 2, 25)
      p.px(3, 6, 25, 18, p.main[2]); p.px(3, 6, 25, 1, DARK)
      for (let i = 0; i < 4; i++) plate(p, 4 + i * 6, 8, i % 2 ? p.accent : p.second)
      p.px(3, 14, 25, 1, p.main[1]); p.px(3, 15, 25, 1, p.main[0])
      for (let i = 0; i < 4; i++) { p.px(5 + i * 6, 16, 1, 1, p.trim[1]); p.px(4 + i * 6, 17, 3, 3, i % 2 ? '#fffaf0' : p.accent[1]); p.px(7 + i * 6, 17, 1, 2, i % 2 ? '#fffaf0' : p.accent[1]) }
      p.top(0, 23, 31, 3, p.main, 2)
      p.px(20, 18, 6, 5, '#fffaf0'); p.px(19, 19, 1, 2, '#fffaf0'); p.px(26, 19, 1, 3, '#fffaf0'); p.px(22, 17, 2, 1, p.accent[0]); p.px(20, 21, 6, 1, p.accent[0])
      p.box(1, 28, 29, 15, p.main, false, 'square')
      p.doors(3, 29, 26, 4, 2, p.main)
      p.doors(3, 34, 26, 8, 2, p.second)
    }
  },
  island: {
    w: 47, h: 41, up: 1,
    draw: (p) => {
      p.g.translate(0, -2)
      p.legs(2, 38, 43, 5)
      p.box(1, 24, 45, 15, p.main, true)
      p.doors(3, 26, 13, 11, 1, p.second); p.doors(32, 26, 13, 11, 1, p.second)
      p.ornament(17, 32, 14)
      p.top(0, 4, 47, 18, p.second, 3)
      // A hob with a pan, a board with bread, a bowl of fruit
      p.px(3, 7, 14, 12, '#2b2f38'); p.px(3, 7, 14, 1, '#59606e'); p.px(5, 15, 4, 2, '#8a3a2c'); p.px(11, 15, 4, 2, '#4a505c')
      p.px(5, 6, 8, 6, '#c0453c'); p.px(5, 6, 8, 2, '#f0a878'); p.px(5, 6, 8, 1, '#e5736a'); p.px(13, 8, 4, 1, DARK); p.px(4, 11, 10, 1, '#7a2a2a')
      p.px(20, 12, 11, 7, '#b98452'); p.px(20, 12, 11, 1, '#dcae78'); p.px(20, 18, 11, 1, '#8a5c34'); p.px(21, 13, 6, 4, '#e5b064'); p.px(21, 13, 6, 1, '#f7d89a'); p.px(23, 14, 1, 2, '#b97a34'); p.px(25, 14, 1, 2, '#b97a34'); p.px(29, 13, 1, 5, STEEL[1])
      p.px(35, 4, 4, 4, '#d8433f'); p.px(38, 3, 4, 4, '#f0a03c'); p.px(41, 5, 3, 3, '#7fbf5e'); p.px(35, 4, 2, 1, '#f7a49a'); p.px(36, 2, 1, 2, '#4f8f4a')
      p.body(39, 8, [12, 12, 10, 8, 6], p.accent)
    },
    side: {
      w: 31, h: 53, up: 1,
      draw: (p) => {
        p.g.translate(0, -4)
        p.legs(2, 52, 27, 5)
        p.box(1, 39, 29, 14, p.main, true)
        p.box(5, 41, 21, 10, p.second, true)
        p.ornament(6, 46, 19)
        p.top(0, 4, 31, 33, p.second, 3)
        p.px(5, 8, 9, 11, '#2b2f38'); p.px(5, 8, 9, 1, '#59606e'); p.px(7, 15, 4, 2, '#8a3a2c')
        p.px(6, 6, 8, 6, '#c0453c'); p.px(6, 6, 8, 2, '#f0a878'); p.px(6, 6, 8, 1, '#e5736a'); p.px(14, 8, 4, 1, DARK)
        p.px(7, 23, 13, 9, '#b98452'); p.px(7, 23, 13, 1, '#dcae78'); p.px(7, 31, 13, 1, '#8a5c34'); p.px(8, 25, 8, 4, '#e5b064'); p.px(8, 25, 8, 1, '#f7d89a'); p.px(10, 26, 1, 2, '#b97a34'); p.px(13, 26, 1, 2, '#b97a34'); p.px(18, 24, 1, 6, STEEL[1])
        p.px(20, 9, 4, 4, '#d8433f'); p.px(23, 8, 4, 4, '#f0a03c'); p.px(26, 10, 2, 3, '#7fbf5e'); p.px(20, 9, 2, 1, '#f7a49a'); p.px(21, 7, 1, 2, '#4f8f4a')
        p.body(24, 13, [10, 10, 8, 6], p.accent)
      }
    }
  },
  stove: {
    w: 18, h: 37, up: 1,
    draw: (p) => {
      const [c, l, d] = p.trim
      p.legs(1, 33, 16, 4)
      // The back, with a rail
      p.box(0, 3, 18, 10, p.main, true)
      p.px(2, 9, 14, 1, l)
      p.px(0, 11, 18, 4, '#2b2f38'); p.px(0, 11, 18, 1, '#59606e'); p.px(2, 13, 5, 1, '#f0803c'); p.px(11, 13, 5, 1, '#f0803c')
      p.px(2, 5, 8, 7, p.accent[0]); p.px(2, 5, 8, 1, p.accent[1]); p.px(9, 6, 1, 6, p.accent[2]); p.px(2, 4, 8, 1, STEEL[1]); p.px(5, 3, 2, 1, DARK); p.px(1, 7, 1, 2, DARK); p.px(10, 7, 1, 2, DARK)
      p.px(4, 0, 1, 2, '#ffffff'); p.px(7, 1, 1, 2, '#ffffff')
      p.px(12, 10, 5, 2, DARK); p.px(17, 10, 1, 1, DARK)
      // Knobs, and the oven with something in it
      p.box(0, 15, 18, 19, p.main)
      for (const x of [2, 6, 10, 14]) { p.px(x, 17, 2, 2, c); p.px(x, 17, 1, 1, l) }
      p.box(2, 20, 14, 10, p.second, false)
      p.px(3, 21, 12, 1, l); p.px(3, 22, 12, 1, d)
      p.px(4, 24, 10, 5, '#3a1c14'); p.px(5, 26, 8, 2, '#f0a03c'); p.px(6, 25, 6, 1, '#d8873a'); p.px(4, 28, 10, 1, '#f0803c')
      p.ornament(1, 31, 16)
    }
  },
  sink: {
    w: 31, h: 38, up: 1,
    draw: (p) => {
      p.legs(1, 34, 29, 4)
      // Tiles behind it
      p.box(1, 0, 29, 14, p.second, true)
      p.ornament(2, 3, 14)
      p.box(0, 18, 31, 17, p.main)
      p.doors(16, 21, 13, 12, 2, p.main)
      // A little curtain on the left
      p.px(3, 21, 11, 12, p.second[0]); p.pattern(3, 22, 11, 11, p.second); for (const x of [5, 9, 13]) p.px(x, 23, 1, 10, p.second[2]); p.px(2, 21, 13, 1, p.trim[1])
      p.top(0, 11, 31, 7, p.main, 3)
      p.px(3, 12, 15, 5, STEEL[1]); p.px(4, 13, 13, 4, STEEL[2]); p.px(5, 14, 11, 3, WATER[0]); p.px(6, 14, 4, 1, WATER[1]); p.px(12, 14, 2, 1, '#ffffff')
      tap(p, 8, 13); p.px(12, 7, 1, 7, WATER[1])
      p.px(5, 11, 2, 1, '#d8433f'); p.px(14, 11, 2, 1, '#3f6ea8')
      // Plates drying
      p.px(20, 14, 9, 2, STEEL[0]); for (const x of [20, 23, 26]) { p.px(x, 8, 2, 7, '#fffaf0'); p.px(x + 1, 9, 1, 6, p.accent[0]) } p.px(20, 14, 9, 1, STEEL[1])
    }
  },
  espresso: {
    w: 31, h: 41, up: 1,
    draw: (p) => {
      p.g.translate(0, -2)
      p.legs(1, 38, 29, 5)
      p.box(1, 24, 29, 15, p.main, true)
      p.ornament(2, 31, 27)
      p.top(0, 18, 31, 4, p.main, 3)
      // The machine: cups on top, two spouts, a gauge and steam
      p.box(1, 5, 21, 8, p.second)
      p.px(2, 13, 4, 5, p.second[2]); p.px(6, 13, 15, 5, DARK); p.px(1, 17, 21, 3, STEEL[0]); p.px(1, 17, 21, 1, STEEL[1]); p.px(1, 19, 21, 1, STEEL[2])
      p.px(1, 5, 21, 1, STEEL[1]); p.px(1, 11, 21, 1, STEEL[0])
      for (const x of [3, 7, 11, 15]) { p.px(x, 2, 3, 3, '#fffaf0'); p.px(x + 2, 3, 1, 2, '#cfc7b8') }
      p.px(3, 7, 3, 3, '#fffaf0'); p.px(4, 7, 1, 2, '#d8343f'); p.px(17, 8, 2, 1, '#6cc47a'); p.px(14, 8, 2, 1, '#e8584a')
      for (const x of [8, 15]) { p.px(x, 12, 4, 1, STEEL[1]); p.px(x + 1, 13, 1, 2, '#8a5a34'); cup(p, x, 18) }
      p.px(21, 11, 2, 1, STEEL[1]); p.px(22, 12, 1, 5, STEEL[1])
      // The grinder, full of beans
      p.px(24, 5, 6, 1, STEEL[2]); p.px(24, 6, 6, 5, '#7a4a2c'); p.px(24, 6, 1, 5, '#c99a6e'); p.px(26, 7, 1, 1, '#4b2517'); p.px(28, 9, 1, 1, '#4b2517'); p.px(25, 11, 4, 2, '#7a4a2c')
      p.box(24, 13, 6, 7, p.accent, false, 'square'); p.px(26, 15, 2, 2, DARK)
    }
  },
  cakestand: {
    w: 20, h: 40, up: 1,
    draw: (p) => {
      const [c, l] = p.trim
      p.legs(4, 36, 12, 4)
      p.box(4, 30, 12, 7, p.main, true)
      p.ornament(4, 33, 12)
      p.px(9, 1, 2, 27, c); p.px(9, 1, 1, 27, l); p.px(8, 0, 4, 2, l)
      const plate = (y: number, w: number) => { const x = 10 - (w >> 1); p.px(x, y, w, 2, p.second[1]); p.px(x + 1, y + 2, w - 2, 1, p.accent[0]) }
      p.px(8, 5, 4, 1, '#fff3da'); p.px(7, 6, 6, 2, '#f7a9c6'); p.px(7, 8, 6, 2, '#c98a4e'); p.px(9, 4, 2, 2, '#d8343f'); plate(10, 10)
      for (const [x, k] of [[3, '#fff3da'], [12, '#a8dcc0']] as const) { p.px(x + 1, 14, 3, 1, k); p.px(x, 15, 5, 2, k); p.px(x, 17, 5, 2, '#a8683a'); p.px(x + 2, 13, 1, 1, '#d8343f') }
      plate(19, 16)
      // The large one, with a slice out of it
      p.px(3, 23, 14, 2, '#e8687e'); p.px(3, 23, 14, 1, '#f7a5b0'); p.px(3, 25, 14, 3, '#f3d9a4'); p.px(3, 26, 14, 1, '#b8506a'); p.px(11, 23, 3, 5, '#7a3a2c')
      plate(28, 20)
    }
  },
  pantry: {
    w: 17, h: 46, up: 1,
    draw: (p) => {
      p.legs(1, 42, 15, 4)
      if (p.style.edge === 'square') p.px(0, 0, 17, 1, p.main[1])
      p.crown(0, 0, 17, p.main)
      p.box(0, 4, 17, 39, p.main)
      // Jars, a loaf and tins behind an open top half
      p.px(2, 7, 13, 21, DARK)
      const jar = (x: number, y: number, c: string, lid = p.accent[0]) => { p.px(x, y - 4, 3, 4, c); p.px(x, y - 4, 1, 4, 'rgba(255,255,255,0.4)'); p.px(x, y - 5, 3, 1, lid) }
      jar(3, 13, '#d8433f'); jar(7, 13, '#e8a83a'); jar(11, 13, '#7fbf5e')
      p.px(3, 16, 7, 4, '#d8954a'); p.px(3, 16, 7, 1, '#f3c884'); p.px(5, 17, 1, 2, '#a8662c'); p.px(7, 17, 1, 2, '#a8662c'); p.px(11, 16, 3, 4, STEEL[1]); p.px(11, 17, 3, 2, '#d8433f')
      jar(3, 27, '#f0d9a8'); p.px(7, 23, 3, 4, '#f7d94a'); p.px(7, 22, 3, 1, '#b98a2c'); jar(11, 27, '#8a4f9c')
      for (const y of [13, 20, 27]) { p.px(2, y, 13, 1, p.main[1]); p.px(2, y + 1, 13, 1, p.main[0]) }
      p.box(2, 30, 13, 11, p.second, true)
      p.ornament(2, 35, 13)
      p.px(12, 32, 1, 2, p.trim[1])
    }
  },
  lemonade: {
    w: 33, h: 47, up: 1,
    draw: (p) => {
      const [c, l, d] = p.trim
      for (const [x, k] of [[2, c], [29, d]] as const) { p.px(x, 8, 2, 24, k); p.px(x, 8, 1, 24, x < 9 ? l : c) }
      p.legs(1, 42, 31, 5)
      p.box(1, 28, 31, 15, p.main, true)
      // The sign: a lemon
      p.box(9, 29, 15, 12, p.second, false)
      p.px(12, 32, 9, 5, '#f7d94a'); p.px(13, 31, 7, 7, '#f7d94a'); p.px(11, 34, 11, 1, '#f7d94a'); p.px(13, 32, 3, 1, '#fff6b8'); p.px(14, 37, 6, 1, '#d8a828'); p.px(18, 30, 3, 1, '#4f8f4a'); p.px(19, 31, 2, 1, '#86c06a')
      p.ornament(1, 35, 8); p.ornament(24, 35, 8)
      p.top(0, 23, 33, 3, p.main, 3)
      // A jug, glasses and a heap of lemons
      p.px(5, 15, 7, 9, '#dff2f8'); p.px(5, 17, 7, 7, '#f7e06a'); p.px(5, 15, 1, 9, '#ffffff'); p.px(12, 17, 2, 1, '#dff2f8'); p.px(13, 18, 1, 3, '#dff2f8'); p.px(12, 21, 1, 1, '#dff2f8'); p.px(7, 18, 2, 2, '#ffffff'); p.px(9, 20, 2, 2, '#e8b83a')
      drink(p, 16, 24, '#f7e06a')
      for (const [x, y] of [[22, 21], [26, 21], [24, 18]]) { p.px(x, y, 4, 3, '#f7d94a'); p.px(x, y, 2, 1, '#fff6b8'); p.px(x + 1, y + 2, 3, 1, '#d8a828') }
      // The awning
      for (let i = 0; i < 8; i++) {
        const m = i % 2 ? p.second : p.accent
        const x = i * 4 + (i > 3 ? 1 : 0)
        const w = i === 3 ? 5 : 4
        p.px(x, 2, w, 9, m[0]); p.px(x, 2, w, 1, m[1]); p.px(x, 8, w, 1, m[2])
        if (p.style.edge === 'round' || p.style.edge === 'band') { p.px(x, 11, w, 1, m[0]); p.px(x + 1, 12, w - 2, 1, m[0]) } else if (i % 2 === 0) p.px(x, 11, w, 2, m[0])
      }
      p.px(1, 0, 31, 2, c); p.px(1, 0, 31, 1, l)
    }
  },
  // A small round table between two chairs
  bistro: {
    w: 32, h: 29, up: 1,
    draw: (p) => {
      p.g.translate(0, -1)
      const [c, l, d] = p.trim
      for (const x of [0, 23]) {
        p.legs(x, 23, 9, 7)
        // A back with a gap under it, so that it looks like a chair
        p.px(x, 2, 2, 18, c); p.px(x, 2, 1, 18, l); p.px(x + 7, 2, 2, 18, d)
        p.box(x, 2, 9, 9, p.main, true)
        p.cushion(x, 17, 9, 4, p.second)
        p.box(x, 20, 9, 4, p.main)
      }
      p.px(15, 17, 2, 11, c); p.px(15, 17, 1, 11, l)
      p.px(11, 28, 10, 2, c); p.px(11, 28, 10, 1, l)
      p.oval(16, 15, 9, 4, [p.main[2], p.main[2], p.main[2]]); p.oval(16, 13, 9, 4, p.main)
      p.inOval(16, 13, 8, 3, () => { p.px(7, 9, 18, 8, p.second[0]); p.pattern(7, 9, 18, 8, p.second) })
      p.ornament(10, 22, 12)
      cup(p, 10, 15); cup(p, 19, 15)
      p.px(15, 7, 3, 5, '#dff2f8'); p.px(15, 7, 1, 5, '#ffffff'); p.px(16, 2, 1, 5, '#4f8f4a'); p.px(15, 1, 3, 3, p.accent[0]); p.px(15, 1, 2, 1, p.accent[1])
    }
  },
  soda: {
    w: 19, h: 45, up: 1,
    draw: (p) => {
      p.legs(1, 40, 17, 5)
      p.box(1, 26, 17, 15, p.main, true)
      p.ornament(1, 33, 17)
      p.top(0, 23, 19, 2, p.main, 2)
      // The sign with a glass on it
      if (p.style.edge === 'square') p.px(1, 0, 17, 1, p.main[1])
      p.crown(1, 0, 17, p.main)
      p.box(1, 4, 17, 11, p.main)
      p.box(3, 5, 13, 8, p.second, false, 'square')
      p.px(8, 7, 4, 5, '#c0453c'); p.px(8, 7, 4, 1, '#ffffff'); p.px(8, 8, 1, 4, '#f09a8a'); p.px(10, 5, 1, 2, '#e8506e'); p.px(5, 7, 1, 1, p.accent[0]); p.px(13, 9, 1, 1, p.accent[0]); p.px(6, 10, 1, 1, p.accent[1]); p.px(13, 6, 1, 1, p.accent[1])
      // Three flavours
      p.px(2, 15, 15, 8, p.main[2]); p.px(2, 15, 15, 1, STEEL[1]); p.px(2, 16, 15, 1, STEEL[0])
      for (const [x, k] of [[3, '#d8433f'], [8, '#f0a03c'], [13, '#7fbf5e']] as const) { p.px(x, 16, 3, 2, k); p.px(x + 1, 18, 1, 2, STEEL[1]) }
      p.px(8, 20, 4, 4, '#fffaf0'); p.px(8, 20, 1, 4, '#ffffff'); p.px(9, 19, 1, 1, '#f0a03c'); p.px(8, 22, 4, 1, p.accent[0])
      p.px(2, 23, 15, 1, STEEL[1])
    }
  },
  // Two bowls on a low stand
  petbowls: {
    w: 26, h: 15, up: 1,
    draw: (p) => {
      p.legs(1, 12, 24, 3)
      p.top(0, 5, 26, 5, p.main, 3)
      for (const x of [7, 19]) {
        p.body(x, 1, [8, 10, 10, 10, 10, 10, 8, 8], p.accent)
        p.px(x - 4, 1, 8, 1, '#fffaf0'); p.px(x - 5, 2, 10, 2, '#fffaf0'); p.px(x - 4, 4, 8, 1, '#fffaf0')
        if (x < 9) { p.px(x - 4, 2, 8, 2, '#8a5230'); p.px(x - 3, 0, 6, 3, '#a8683a'); p.px(x - 2, 0, 2, 1, '#d89a62'); p.px(x + 1, 1, 2, 1, '#6b3a22') }
        else { p.px(x - 4, 2, 8, 2, WATER[0]); p.px(x - 3, 2, 3, 1, WATER[1]) }
      }
      p.ornament(1, 11, 24)
    }
  }
}

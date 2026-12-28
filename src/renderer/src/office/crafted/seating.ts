/** Benches, chairs, beds and what goes with them: tables, lamps and warmth. */
import type { Drawing, Drawings, Pen } from './pen'

/** Wood behind glass, the inside of something. */
const INSIDE = '#2a1c1e'
const FIRE = ['#f08a2c', '#ffd45c', '#b8402a']

/** A couch for `n`, four ways. `humps`: the back has one for each. */
function couch(w: number, n: number, deep: number, humps: boolean): Drawing {
  const each = (w - 8) / n
  const back = (p: Pen, x: number, wide: number, h: number) => {
    if (!humps) return p.box(x, 0, wide, h + 1, p.main, true)
    const half = wide >> 1
    p.box(x, 2, wide, h - 1, p.main, true)
    for (const at of [x, x + half]) { p.px(at + 2, 0, half - 4, 3, p.main[0]); p.px(at + 1, 1, half - 2, 2, p.main[0]); p.px(at + 2, 0, half - 4, 1, p.main[1]) }
  }
  return {
    w, h: 27, up: 0,
    draw: (p) => {
      p.legs(2, 21, w - 4, 6)
      if (p.turn === 1) {
        back(p, 1, w - 2, 22)
        for (const x of [0, w - 4]) p.box(x, 8, 4, 15)
        p.ornament(5, 11, w - 10)
        return
      }
      back(p, 2, w - 4, 15)
      p.ornament(5, 5, w - 10)
      for (let i = 0; i < n; i++) p.cushion(4 + Math.round(i * each), 11, Math.round((i + 1) * each) - Math.round(i * each), 8)
      p.box(4, 18, w - 8, 5)
      for (const x of [0, w - 5]) { p.box(x, 7, 5, 16); p.px(x + 1, 8, 3, 2, p.main[1]) }
      if (!humps) { p.px(6, 7, 7, 6, p.accent[0]); p.px(6, 7, 7, 1, p.accent[1]); p.px(12, 8, 1, 5, p.accent[2]) }
    },
    side: {
      w: 21, h: deep, up: 0,
      draw: (p) => {
        const end = deep - 21
        p.legs(1, deep - 7, 19, 7)
        p.box(12, 0, 9, deep - 6, p.main, true)
        p.box(0, 4, 15, 7)
        const long = (end - 9) / n
        for (let i = 0; i < n; i++) p.cushion(2, 10 + Math.round(i * long), 11, Math.round((i + 1) * long) - Math.round(i * long) + 1)
        p.px(1, 10, 1, end - 8, p.main[2])
        p.box(0, end, 16, 6); p.px(1, end + 1, 14, 3, p.main[1])
        p.box(0, end + 5, 21, 11, p.main, true)
        p.ornament(2, end + 10, 17)
      }
    }
  }
}

/** A flame, `y` at its foot. */
const flame = (p: Pen, x: number, y: number) => { p.px(x, y - 2, 1, 3, FIRE[0]); p.px(x, y - 1, 1, 1, FIRE[1]) }

export const SEATING: Drawings = {
  // Four ways: `draw` is the front and the back, `side` faces left.
  bench: {
    w: 30, h: 24,
    draw: (p) => {
      p.legs(1, 17, 28, 7)
      if (p.turn === 1) {
        // From behind, the back hides the seat.
        p.box(0, 0, 30, 17, p.main, true)
        p.ornament(3, 7, 24)
        return
      }
      p.box(0, 0, 30, 10, p.main, true)
      p.ornament(3, 4, 24)
      p.cushion(1, 9, 28, 7)
      p.box(0, 15, 30, 4)
    },
    side: {
      w: 15, h: 38,
      draw: (p) => {
        p.legs(1, 31, 13, 7)
        p.cushion(1, 8, 11, 22)
        p.box(0, 29, 12, 4)
        p.box(10, 0, 5, 33, p.main, true)
      }
    }
  },
  couch: couch(46, 3, 58, false),
  loveseat: couch(32, 2, 44, true),
  // High, with wings beside the head
  easychair: {
    w: 20, h: 31, up: 0,
    draw: (p) => {
      p.legs(2, 25, 16, 6)
      if (p.turn === 1) {
        p.box(2, 0, 16, 27, p.main, true)
        for (const x of [0, 17]) p.box(x, 13, 3, 14)
        p.ornament(3, 11, 14)
        return
      }
      p.box(2, 0, 16, 17, p.main, true)
      p.ornament(4, 5, 12)
      for (const x of [1, 16]) p.box(x, 2, 3, 12)
      p.cushion(4, 15, 12, 7)
      p.box(4, 21, 12, 6)
      for (const x of [0, 16]) { p.box(x, 12, 4, 15); p.px(x + 1, 13, 2, 2, p.main[1]) }
    },
    side: {
      w: 20, h: 35, up: 0,
      draw: (p) => {
        p.legs(1, 29, 18, 6)
        p.box(11, 0, 9, 31, p.main, true)
        p.box(8, 2, 5, 11)
        p.box(0, 9, 13, 4)
        p.cushion(1, 12, 11, 9)
        p.box(0, 19, 15, 5); p.px(1, 20, 13, 2, p.main[1])
        p.box(0, 23, 20, 8, p.main, true)
        p.ornament(2, 27, 15)
      }
    }
  },
  rocker: {
    w: 18, h: 32, up: 0,
    draw: (p) => {
      const [c, l, d] = p.trim
      // The runners, coming towards us
      for (const x of [1, 14]) { p.px(x, 26, 3, 5, d); p.px(x, 28, 3, 4, c); p.px(x, 28, 3, 1, l) }
      p.legs(2, 21, 14, 8)
      for (const x of [2, 14]) { p.px(x, 1, 2, 18, c); p.px(x, 1, 1, 18, l); p.px(x, 0, 2, 1, l) }
      for (let x = 5; x < 13; x += 3) { p.px(x, 6, 2, 13, p.main[0]); p.px(x + 1, 6, 1, 13, p.main[2]) }
      p.box(3, 1, 12, 7, p.main, true)
      p.ornament(4, 4, 10)
      if (p.turn === 1) { p.box(3, 17, 12, 5); return }
      p.cushion(3, 15, 12, 6)
      p.box(2, 20, 14, 4)
      for (const x of [0, 15]) { p.px(x, 13, 3, 3, p.main[0]); p.px(x, 13, 3, 1, p.main[1]); p.px(x + 1, 16, 1, 6, c) }
    },
    side: {
      w: 23, h: 33, up: 0,
      draw: (p) => {
        const [c, l, d] = p.trim
        p.legs(4, 21, 13, 9)
        // One runner along the whole chair, bent up at both ends
        for (let x = 0; x < 23; x++) { const y = 31 - Math.round(((x - 11) / 11) ** 2 * 4); p.px(x, y, 1, 2, x > 12 ? d : c); p.px(x, y, 1, 1, l) }
        for (let y = 0; y < 21; y++) { const x = 18 - (y >> 2); p.px(x, y, 4, 1, p.main[0]); p.px(x, y, 1, 1, p.main[1]); p.px(x + 3, y, 1, 1, p.main[2]) }
        p.box(15, 0, 7, 8, p.main, true)
        p.cushion(2, 16, 13, 5)
        p.box(1, 20, 16, 4, p.main)
        p.px(3, 14, 1, 7, c); p.px(1, 12, 14, 2, p.main[0]); p.px(1, 12, 14, 1, p.main[1])
      }
    }
  },
  daybed: {
    w: 46, h: 29, up: 0,
    draw: (p) => {
      p.legs(1, 22, 44, 7)
      p.box(3, 4, 40, 8, p.main, true)
      p.box(40, 6, 6, 18)
      p.cushion(5, 9, 36, 10)
      // A blanket over the foot of it, and a roll for the head
      p.px(30, 9, 7, 10, p.accent[0]); p.px(30, 9, 7, 1, p.accent[1]); p.px(32, 9, 1, 10, p.accent[1]); p.px(36, 9, 1, 10, p.accent[2])
      p.box(3, 18, 40, 6, p.main, true)
      p.box(0, 0, 6, 24); p.px(1, 1, 4, 2, p.main[1])
      p.cushion(6, 5, 7, 11, p.second); p.px(6, 7, 7, 1, p.accent[0]); p.px(6, 13, 7, 1, p.accent[0])
      p.ornament(7, 21, 32)
    }
  },
  footstool: {
    w: 16, h: 15, up: 1,
    draw: (p) => {
      p.legs(1, 9, 14, 6)
      p.box(1, 6, 14, 6)
      p.cushion(0, 0, 16, 8)
      p.ornament(1, 9, 14)
    }
  },
  sidetable: {
    w: 15, h: 28, up: 1,
    draw: (p) => {
      p.legs(1, 16, 13, 12)
      p.box(2, 23, 11, 2, p.main)
      p.box(1, 13, 13, 7, p.second, true)
      p.ornament(2, 16, 11)
      p.top(0, 8, 15, 5, p.main, 2)
      // A little plant
      p.body(7, 5, [6, 6, 6, 4], p.accent)
      p.px(4, 1, 6, 4, '#4f8f4a'); p.px(3, 2, 8, 2, '#4f8f4a'); p.px(6, 0, 3, 1, '#86c06a'); p.px(4, 1, 2, 1, '#86c06a'); p.px(8, 3, 3, 1, '#336b38')
    }
  },
  // A runner lies along it.
  lowtable: {
    w: 30, h: 17, up: 1,
    draw: (p) => {
      p.legs(1, 10, 28, 7)
      p.top(0, 0, 30, 10, p.main, 3)
      p.box(6, 2, 18, 7, p.second, true, 'square')
      p.ornament(6, 5, 18)
      p.px(2, 3, 4, 4, '#f7f3ea'); p.px(2, 3, 4, 1, '#8a5a34'); p.px(2, 6, 4, 1, '#d5cdbb')
    },
    side: {
      w: 16, h: 34, up: 1,
      draw: (p) => {
        p.legs(1, 26, 14, 8)
        p.top(0, 0, 16, 26, p.main, 3)
        // The cloth hangs over the end; that's what makes it a table
        p.box(4, 0, 8, 27, p.second, true, 'square')
        p.px(4, 26, 8, 6, p.second[2]); p.px(4, 26, 8, 1, p.second[1]); p.px(4, 31, 8, 1, p.accent[0])
        p.ornament(3, 16, 10)
        for (const [x, y] of [[1, 4], [10, 20]]) { p.px(x, y, 4, 4, '#f7f3ea'); p.px(x, y, 4, 1, '#8a5a34'); p.px(x, y + 3, 4, 1, '#d5cdbb') }
        p.px(8, 5, 6, 6, p.accent[0]); p.px(8, 5, 6, 1, p.accent[1]); p.px(8, 11, 6, 1, '#f4ead6'); p.px(10, 7, 2, 1, p.accent[1])
      }
    }
  },
  // The shade has the shape that goes with the edge.
  standinglamp: {
    w: 16, h: 43, up: 1,
    draw: (p) => {
      const [c, l, d] = p.trim
      p.legs(3, 38, 10, 5)
      p.px(4, 37, 8, 2, c); p.px(4, 37, 8, 1, l)
      p.px(7, 12, 2, 26, c); p.px(7, 12, 1, 26, l); p.px(6, 25, 4, 2, d); p.px(6, 25, 4, 1, l)
      const shade = {
        square: [7, 7, 8, 8, 10, 10, 11, 12, 12, 14, 14, 15, 16, 16],
        round: [6, 10, 12, 14, 14, 16, 16, 16, 16, 16, 16, 16, 14],
        bevel: [6, 8, 10, 12, 14, 16, 16, 16, 16, 14, 12, 10, 8],
        band: Array<number>(13).fill(14)
      }[p.style.edge]
      p.body(8, 1, shade, p.second, true)
      p.px(7, 0, 2, 1, l)
      if (p.style.edge === 'band') for (const y of [1, 12]) { p.px(1, y, 14, 2, c); p.px(1, y, 14, 1, l) }
      p.ornament(2, 8, 12)
      p.px(6, 1 + shade.length, 4, 1, '#ffe9a8')
    }
  },
  heater: {
    w: 17, h: 44, up: 1,
    draw: (p) => {
      const [c, l, d] = p.trim
      p.px(6, 0, 5, 17, c); p.px(6, 0, 1, 17, l); p.px(10, 0, 1, 17, d); p.px(5, 7, 7, 2, c); p.px(5, 7, 7, 1, l)
      p.legs(2, 38, 13, 6)
      p.box(1, 18, 15, 21, p.main, true)
      p.box(0, 15, 17, 4, p.main)
      // The door, with the fire behind it
      p.box(3, 21, 11, 10, p.trim, false, 'square')
      p.px(4, 22, 9, 8, INSIDE); p.px(5, 26, 7, 4, FIRE[2]); p.px(5, 25, 2, 4, FIRE[0]); p.px(8, 23, 2, 6, FIRE[0]); p.px(11, 25, 1, 4, FIRE[0]); p.px(8, 26, 2, 3, FIRE[1]); p.px(5, 27, 1, 2, FIRE[1])
      p.px(4, 29, 9, 1, '#6b3a22')
      p.ornament(2, 35, 13)
    }
  },
  nook: {
    w: 31, h: 46, up: 1,
    draw: (p) => {
      p.box(0, 4, 31, 41, p.main, true)
      p.px(4, 1, 23, 4, p.main[0]); p.px(8, 0, 15, 1, p.main[1]); p.px(4, 1, 4, 1, p.main[1]); p.px(23, 1, 4, 1, p.main[1])
      // The arch and the shelf in it
      p.px(4, 11, 23, 24, INSIDE); p.px(6, 9, 19, 2, INSIDE); p.px(8, 8, 15, 1, INSIDE)
      p.px(5, 18, 21, 1, p.trim[1]); p.px(5, 19, 21, 1, p.trim[2])
      const books = [p.accent[0], '#a83f39', p.second[0], '#3f6ea8', '#d8a13c', p.accent[1], '#4f8f4a', p.second[2]]
      books.forEach((b, i) => { const h = 5 + ((i * 5) % 3); p.px(6 + i * 2, 18 - h, 2, h, b); p.px(7 + i * 2, 18 - h, 1, h, 'rgba(0,0,0,0.2)') })
      p.px(23, 13, 2, 5, '#ffe9a8'); p.px(22, 13, 4, 2, '#fff6d6')
      // Pillows on a thick cushion
      p.cushion(5, 23, 9, 9, p.accent); p.cushion(17, 23, 9, 9, p.accent)
      p.cushion(3, 30, 25, 8, p.second)
      p.box(0, 36, 31, 10, p.main, true)
      p.ornament(3, 41, 25)
    }
  },
  canopybed: {
    w: 47, h: 56, up: 1,
    draw: (p) => {
      const [c, l, d] = p.trim
      p.legs(1, 50, 45, 6)
      p.px(4, 9, 39, 18, p.second[2])
      p.box(5, 16, 37, 13, p.main, true)
      p.ornament(10, 20, 27)
      for (const x of [7, 24]) { p.px(x, 23, 16, 7, '#f7f3ea'); p.px(x, 23, 16, 1, '#ffffff'); p.px(x, 28, 16, 1, '#b9b0a4'); p.px(x + 15, 24, 1, 4, '#d8d0c2') }
      p.px(23, 24, 1, 5, p.main[2])
      p.cushion(4, 29, 39, 17, p.second)
      p.px(5, 29, 37, 3, '#f7f3ea'); p.px(5, 31, 37, 1, '#cfc7b8')
      p.box(1, 43, 45, 9, p.main, true)
      // Curtains, tied to the posts
      for (const x of [2, 38]) {
        const at = x < 9 ? x : x + 3
        p.px(x, 10, 7, 12, p.accent[0]); p.px(x + 2, 10, 1, 12, p.accent[1]); p.px(x + 5, 10, 1, 12, p.accent[2])
        p.px(at, 22, 4, 21, p.accent[0]); p.px(at + 1, 24, 1, 19, p.accent[1]); p.px(at + 3, 24, 1, 19, p.accent[2]); p.px(at, 22, 4, 2, l)
      }
      for (const x of [0, 44]) { p.px(x, 8, 3, 46, c); p.px(x, 8, 1, 46, l); p.px(x + 2, 8, 1, 46, d) }
      p.box(0, 2, 47, 8, p.main, true)
      for (let x = 1; x < 46; x += 5) { p.px(x, 10, 5, 2, p.second[0]); p.px(x + 1, 12, 3, 1, p.second[0]); p.px(x + 4, 10, 1, 2, p.second[2]) }
      for (const x of [0, 44]) { p.px(x, 0, 3, 3, c); p.px(x, 0, 3, 1, l) }
      p.ornament(4, 6, 39)
    }
  },
  candles: {
    w: 16, h: 36, up: 1,
    draw: (p) => {
      const [c, l, d] = p.trim
      p.legs(2, 31, 12, 5)
      p.box(3, 28, 10, 4, p.main, true)
      p.px(7, 11, 2, 18, c); p.px(7, 11, 1, 18, l)
      // Both arms, straight or bent like the style's edge
      if (p.style.edge === 'round' || p.style.edge === 'bevel') { p.px(1, 15, 1, 3, c); p.px(14, 15, 1, 3, d); p.px(2, 18, 2, 1, c); p.px(12, 18, 2, 1, d); p.px(4, 19, 8, 1, c) }
      else { p.px(1, 15, 14, 2, c); p.px(1, 15, 14, 1, l) }
      p.ornament(2, 21, 12)
      for (const [x, y] of [[0, 14], [6, 10], [12, 14]]) {
        p.px(x, y, 4, 1, l); p.px(x, y + 1, 4, 1, d)
        p.px(x + 1, y - 7, 2, 7, '#fbf3df'); p.px(x + 2, y - 6, 1, 6, '#dccfb2')
        flame(p, x + 1, y - 8)
      }
    }
  },
  // Seen a little from above: the rim, what's soft inside, and the front with a low way in
  petbed: {
    w: 20, h: 16, up: 1,
    draw: (p) => {
      const soft = p.style.edge === 'round' || p.style.edge === 'band'
      const rim = soft ? [10, 14, 16, 18, 20, 20, 20, 20, 20, 20, 20] : Array<number>(11).fill(20)
      p.body(10, 0, rim, p.main)
      p.body(10, 2, soft ? [10, 14, 16, 16, 16, 16, 16, 16] : Array<number>(8).fill(16), [p.main[2], p.main[2], p.main[2]])
      p.body(10, 4, [12, 14, 16, 16, 16, 16, 16], p.second, true)
      p.px(5, 5, 8, 1, p.second[1]); p.px(12, 5, 4, 3, p.accent[0]); p.px(12, 5, 4, 1, p.accent[1])
      p.box(0, 9, 20, 7, p.main, true)
      p.px(6, 8, 8, 3, p.second[0]); p.px(6, 11, 8, 1, p.main[1]); p.px(5, 9, 1, 2, p.main[2])
      p.ornament(1, 13, 18)
    }
  },
  hutch: {
    w: 31, h: 33, up: 1,
    draw: (p) => {
      p.legs(2, 26, 27, 7)
      p.box(1, 9, 29, 18, p.main)
      // A run behind wire, with hay in it
      p.px(14, 12, 14, 12, INSIDE)
      p.px(14, 21, 14, 3, '#dcb24e'); p.px(16, 20, 5, 1, '#f0cf72'); p.px(24, 20, 3, 1, '#f0cf72'); p.px(17, 22, 3, 1, '#a87e2e')
      p.px(23, 19, 4, 2, '#e5813a'); p.px(26, 18, 2, 1, '#5fa04e')
      for (let x = 15; x < 28; x += 3) p.px(x, 12, 1, 12, 'rgba(214,220,226,0.6)')
      for (let y = 14; y < 24; y += 3) p.px(14, y, 14, 1, 'rgba(214,220,226,0.45)')
      p.px(13, 11, 16, 1, p.trim[1]); p.px(13, 24, 16, 1, p.trim[2]); p.px(13, 11, 1, 14, p.trim[0]); p.px(28, 11, 1, 14, p.trim[2])
      // The bedroom, with a way in
      p.px(3, 12, 8, 12, p.second[0]); p.px(3, 12, 8, 1, p.second[1])
      p.px(5, 16, 4, 8, INSIDE); p.px(4, 18, 6, 6, INSIDE)
      // The roof slopes to the front
      p.box(0, 0, 31, 10, p.second, true)
      p.px(0, 9, 31, 2, p.trim[0]); p.px(0, 9, 31, 1, p.trim[1])
      p.ornament(3, 5, 25)
    }
  }
}

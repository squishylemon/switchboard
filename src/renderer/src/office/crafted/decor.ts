/** Plants, lamps, statues and other things to look at. */
import type { Drawings, Pen } from './pen'

export const LEAF = ['#4f8f4a', '#86c06a', '#336b38']
const GLASS = ['#a9cfdc', '#e4f6fb', '#6f98a8']
export const WATER = ['#4fa8cc', '#a8e2f2', '#2f7a9c']
const DARK = '#2a1c1e'
const FLAME = '#f08a2c'
export const row = (n: number, w: number) => Array<number>(n).fill(w)

/** A ball of leaves. */
export const bush = (p: Pen, cx: number, y: number, widths: number[]) => {
  widths.forEach((w, j) => { const x = cx - (w >> 1); p.px(x, y + j, w, 1, LEAF[0]); p.px(x + w - 2, y + j, 2, 1, LEAF[2]); p.px(x + 1 + ((j * 5) % Math.max(1, w - 4)), y + j, 2, 1, j % 2 ? LEAF[2] : LEAF[1]) })
}
export const bloom = (p: Pen, x: number, y: number) => { p.px(x - 1, y, 3, 1, p.accent[0]); p.px(x, y - 1, 1, 3, p.accent[0]); p.px(x, y - 1, 1, 1, p.accent[1]); p.px(x, y, 1, 1, '#ffe08a') }
/** Glass in a mirror or a door, with its shine. */
const glass = (p: Pen, x: number, y: number, w: number, h: number) => {
  p.px(x, y, w, h, GLASS[0]); p.px(x, y, w, 1, GLASS[2])
  for (let i = 0; i < w - 1; i++) { p.px(x + i, y + Math.round(h * 0.55) - i, 2, 1, GLASS[1]); if (i < w - 2) p.px(x + i, y + Math.round(h * 0.75) - i, 1, 1, GLASS[1]) }
}
/** A plinth for a statue: `w` at its foot, `y` where it begins. */
const plinth = (p: Pen, y: number, w: number, h: number) => {
  p.box(1, y + 2, w - 2, h - 4, p.main, true, 'square')
  p.box(0, y, w, 3); p.box(0, y + h - 3, w, 3)
  p.ornament(1, y + (h >> 1), w - 2)
}

export const DECOR: Drawings = {
  flowerpot: {
    w: 16, h: 26, up: 1,
    draw: (p) => {
      p.g.translate(0, -2)
      bush(p, 8, 2, [6, 10, 12, 14, 16, 16, 16, 14, 14, 12, 8])
      for (const [x, y] of [[4, 5], [10, 3], [13, 8], [7, 9]]) bloom(p, x, y)
      p.legs(3, 25, 10, 3)
      const pot = { square: row(11, 12), round: [14, 14, 14, 14, 14, 14, 12, 12, 10, 10, 8], bevel: [14, 14, 13, 13, 12, 12, 11, 11, 10, 10, 9], band: [14, 14, 13, 13, 13, 12, 12, 12, 11, 11, 11] }[p.style.edge]
      p.body(8, 15, pot, p.main, true)
      p.box(0, 12, 16, 4, p.style.edge === 'band' ? p.trim : p.main, false, 'square')
      p.ornament(2, 20, 12)
    }
  },
  vase: {
    w: 16, h: 28, up: 1,
    draw: (p) => {
      const [c, l, d] = p.trim
      // The handles
      if (p.style.edge !== 'square') { p.px(1, 5, 5, 2, c); p.px(1, 5, 5, 1, l); p.px(1, 6, 2, 8, c); p.px(10, 5, 5, 2, d); p.px(10, 5, 4, 1, l); p.px(13, 6, 2, 8, d) }
      p.legs(4, 25, 8, 3)
      p.body(8, 3, p.style.edge === 'square' ? [6, 6, 8, 12, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 12, 10, 10, 10]
        : [6, 6, 6, 6, 6, 8, 10, 12, 14, 16, 16, 16, 16, 16, 16, 14, 14, 12, 10, 8, 6, 8, 10], p.main, true)
      p.px(3, 10, 2, 7, p.main[1])
      p.box(3, 0, 10, 3, p.trim, false, 'square'); p.px(5, 1, 6, 1, DARK)
      p.px(5, 7, 6, 1, p.second[0])
      p.ornament(2, 15, 12)
    }
  },
  bust: {
    w: 18, h: 39, up: 1,
    draw: (p) => {
      const [c, l, d] = p.second
      plinth(p, 23, 18, 16)
      // Shoulders, neck and a head with curls and a nose
      p.body(9, 15, [6, 10, 14, 16, 16, 14, 10, 8], p.second)
      p.px(7, 12, 5, 4, d); p.px(7, 12, 3, 4, c)
      p.px(5, 3, 8, 9, c); p.px(6, 12, 6, 1, c); p.px(5, 4, 1, 7, l); p.px(12, 4, 1, 8, d)
      p.px(4, 2, 10, 3, d); p.px(5, 0, 8, 3, c); p.px(5, 0, 7, 1, l); p.px(3, 3, 2, 5, c); p.px(13, 3, 2, 5, d); p.px(4, 1, 1, 2, c); p.px(13, 1, 1, 2, c); p.px(7, 1, 1, 2, d); p.px(10, 1, 1, 2, d)
      p.px(6, 6, 2, 1, d); p.px(10, 6, 2, 1, d); p.px(9, 6, 1, 3, l); p.px(9, 9, 1, 1, d); p.px(8, 10, 3, 1, d)
      p.px(5, 18, 8, 1, p.accent[0]); p.px(5, 18, 3, 1, p.accent[1])
    }
  },
  pillar: {
    w: 18, h: 47, up: 1,
    draw: (p) => {
      p.body(9, 7, row(34, 12), p.main, true)
      if (p.style.pattern === 'grain' || p.style.pattern === 'plain') for (const x of [6, 9, 12]) p.px(x, 9, 1, 31, p.main[2])
      // Capital and foot: scrolls for a round style, steps for the others
      p.box(0, 0, 18, 4)
      if (p.style.edge === 'round' || p.style.edge === 'band') { p.px(1, 4, 16, 3, p.main[0]); for (const x of [0, 13]) { p.px(x, 4, 5, 5, p.main[0]); p.px(x, 4, 5, 1, p.main[1]); p.px(x + 1, 6, 3, 2, p.main[2]); p.px(x + 2, 6, 1, 1, p.main[1]) } }
      else { p.box(2, 4, 14, 3); p.box(3, 7, 12, 2, p.trim, false, 'square') }
      p.box(2, 39, 14, 3); p.px(3, 38, 12, 1, p.trim[0]); p.px(3, 38, 12, 1, p.trim[1])
      p.box(0, 42, 18, 5)
      // A ribbon of the second colour around the middle
      p.box(2, 20, 14, 8, p.second, false, 'square')
      p.ornament(2, 24, 14)
    }
  },
  tallclock: {
    w: 17, h: 50, up: 1,
    draw: (p) => {
      const [c, l] = p.trim
      p.legs(1, 46, 15, 4)
      p.box(2, 18, 13, 22, p.main)
      p.box(0, 38, 17, 9, p.main, true)
      p.ornament(1, 42, 15)
      // The door, with the pendulum
      p.px(4, 20, 9, 17, DARK); p.px(4, 20, 9, 1, c); p.px(4, 20, 1, 17, c)
      p.px(8, 21, 1, 11, l); p.px(7, 31, 3, 4, '#e8b84a'); p.px(7, 31, 2, 2, '#fff0b0'); p.px(11, 21, 1, 6, l); p.px(10, 27, 2, 3, c)
      // The head and its crown
      p.box(0, 4, 17, 16, p.main, true)
      if (p.style.edge === 'round' || p.style.edge === 'band') { p.px(2, 2, 13, 3, p.main[0]); p.px(5, 0, 7, 2, p.main[0]); p.px(5, 0, 7, 1, p.main[1]); p.px(2, 2, 3, 1, p.main[1]); p.px(12, 2, 3, 1, p.main[1]) }
      else { p.box(0, 2, 17, 3); for (const x of [0, 7, 14]) { p.px(x, 0, 3, 2, c); p.px(x, 0, 3, 1, l) } }
      p.body(8, 6, [6, 10, 12, 12, 12, 12, 12, 12, 12, 12, 10, 6], p.trim)
      p.px(5, 7, 6, 10, '#fff8e4'); p.px(3, 9, 10, 6, '#fff8e4'); p.px(4, 8, 8, 8, '#fff8e4')
      p.px(8, 8, 1, 5, '#2a2430'); p.px(8, 12, 3, 1, '#2a2430'); for (const [x, y] of [[8, 7], [12, 12], [8, 16], [3, 12]]) p.px(x, y, 1, 1, p.accent[2])
    }
  },
  coatstand: {
    w: 20, h: 43, up: 1,
    draw: (p) => {
      const [c, l, d] = p.trim
      p.legs(3, 37, 14, 6)
      p.px(4, 36, 12, 2, c); p.px(4, 36, 12, 1, l)
      p.px(9, 3, 2, 34, p.main[0]); p.px(9, 3, 1, 34, p.main[1]); p.px(8, 1, 4, 3, c); p.px(8, 1, 4, 1, l)
      for (const [x, y] of [[2, 6], [16, 6]]) { p.px(x, y, 2, 3, c); p.px(x, y, 1, 1, l) }
      p.px(3, 8, 14, 2, c); p.px(3, 8, 14, 1, l)
      // A coat on the right, a scarf on the left and a hat on top
      p.body(14, 9, [4, 8, 10, 10, 11, 11, 11, 11, 11, 11, 11, 11, 12, 12, 12, 12, 12, 12, 12, 12, 12], p.second, true)
      p.px(14, 11, 1, 19, p.second[2]); p.px(12, 9, 4, 2, p.second[2])
      p.ornament(9, 19, 10)
      p.px(2, 9, 3, 16, p.accent[0]); p.px(2, 9, 1, 16, p.accent[1]); for (const y of [13, 17, 21]) p.px(2, y, 3, 1, p.accent[2]); p.px(2, 25, 1, 2, p.accent[0]); p.px(4, 25, 1, 2, p.accent[0])
      p.px(5, 4, 10, 2, d); p.px(5, 4, 10, 1, c); p.px(7, 0, 6, 4, c); p.px(7, 0, 6, 1, l); p.px(7, 3, 6, 1, p.accent[0])
    }
  },
  umbrellas: {
    w: 16, h: 32, up: 1,
    draw: (p) => {
      // Two of them, rolled up: hooks to both sides
      const rolled = (x: number, y: number, m: readonly string[], left: boolean) => {
        const hook = left ? x - 2 : x + 2
        p.px(x + 1, y + 1, 1, 7, '#8a5a34'); p.px(Math.min(hook, x) + 1, y, 3, 1, '#8a5a34'); p.px(left ? hook : hook + 2, y + 1, 1, 2, '#8a5a34')
        p.px(x + 1, y + 6, 1, 2, m[2]); p.px(x, y + 8, 3, 2, m[0]); p.px(x - 1, y + 10, 5, 8, m[0]); p.px(x - 1, y + 10, 1, 8, m[1]); p.px(x, y + 8, 1, 3, m[1]); p.px(x + 1, y + 11, 1, 7, m[2]); p.px(x + 3, y + 10, 1, 8, m[2])
      }
      rolled(3, 0, p.accent, true)
      rolled(10, 1, ['#3f5a8c', '#6d8bc0', '#2c4070'], false)
      p.legs(2, 28, 12, 4)
      if (p.style.edge === 'round' || p.style.edge === 'bevel') p.body(8, 16, [14, 14, 13, 13, 12, 12, 12, 12, 12, 13, 13, 14, 14], p.main, true)
      else p.box(1, 16, 14, 13, p.main, true)
      p.px(1, 15, 14, 2, p.trim[0]); p.px(1, 15, 14, 1, p.trim[1])
      p.ornament(2, 22, 12)
    }
  },
  mirror: {
    w: 19, h: 41, up: 1,
    draw: (p) => {
      const [c, l, d] = p.trim
      p.legs(1, 34, 17, 7)
      p.px(1, 15, 2, 21, c); p.px(1, 15, 1, 21, l); p.px(16, 15, 2, 21, d); p.px(0, 13, 3, 3, c); p.px(16, 13, 3, 3, c); p.px(0, 13, 3, 1, l); p.px(16, 13, 3, 1, l)
      p.px(1, 34, 17, 2, c); p.px(1, 34, 17, 1, l)
      if (p.style.edge === 'round' || p.style.edge === 'bevel') {
        const oval = p.style.edge === 'round' ? [6, 9, 11, 13, 13, ...row(22, 15), 13, 13, 11, 9, 6] : [7, 9, 11, 13, ...row(24, 15), 13, 11, 9, 7]
        p.body(9, 0, oval, p.main, true)
        const g = p.g
        g.save(); g.beginPath(); oval.slice(2, -4).forEach((w, j) => g.rect(9 - (w >> 1) + 2, 3 + j, w - 4, 1)); g.clip()
        glass(p, 3, 3, 12, 26); g.restore()
      } else { p.box(2, 0, 15, 33, p.main, true); glass(p, 4, 6, 11, 22) }
      p.ornament(3, 3, 13)
      if (p.style.edge === 'square' || p.style.edge === 'band') { p.px(4, 5, 11, 1, c); p.px(4, 27, 11, 1, l) }
    }
  },
  // Three panels; a quarter turn shows them one behind the other.
  partition: {
    w: 32, h: 39, up: 1,
    draw: (p) => {
      for (let i = 0; i < 3; i++) {
        const x = i ? i * 11 - 1 : 0
        const y = i % 2 ? 2 : 0
        p.legs(x, y + 32, 11, 5)
        p.box(x, y, 11, 34, p.main)
        p.px(x + 2, y + 3, 7, 27, p.second[i % 2 ? 2 : 0]); p.pattern(x + 2, y + 3, 7, 27, i % 2 ? [p.second[2], p.second[0], p.main[2]] : p.second)
        p.px(x + 2, y + 3, 7, 1, p.main[2]); p.px(x + 2, y + 20, 7, 2, p.main[0]); p.px(x + 2, y + 20, 7, 1, p.main[1])
        p.ornament(x + 1, y + 11, 9)
      }
    },
    side: {
      w: 14, h: 63, up: 1,
      draw: (p) => {
        for (let i = 0; i < 3; i++) {
          const x = i % 2 ? 4 : 0
          const y = i * 12
          p.legs(x, y + 33, 10, 6)
          p.box(x, y, 10, 35, p.main)
          p.px(x + 2, y + 3, 6, 28, p.second[i % 2 ? 2 : 0]); p.pattern(x + 2, y + 3, 6, 28, i % 2 ? [p.second[2], p.second[0], p.main[2]] : p.second)
          p.px(x + 2, y + 3, 6, 1, p.main[2]); p.px(x + 2, y + 21, 6, 2, p.main[0]); p.px(x + 2, y + 21, 6, 1, p.main[1])
        }
        p.ornament(1, 38, 9)
      }
    }
  },
  showcase: {
    w: 31, h: 43, up: 1,
    draw: (p) => {
      const [c, l] = p.trim
      p.legs(1, 38, 29, 5)
      p.box(0, 28, 31, 11, p.main, true)
      p.ornament(2, 33, 27)
      p.box(0, 0, 31, 29, p.main)
      p.px(2, 4, 27, 23, '#33454f'); p.px(2, 4, 27, 2, '#ffe9a8'); p.px(3, 6, 25, 2, '#5d6b66')
      p.px(2, 16, 27, 1, l); p.px(2, 26, 27, 1, l); p.px(2, 27, 27, 1, c)
      // A cup, a gem, a model ship; a shell, a mask, a coin
      p.px(4, 9, 6, 3, '#f0c04a'); p.px(5, 12, 4, 1, '#d09a2c'); p.px(6, 13, 2, 2, '#d09a2c'); p.px(5, 15, 4, 1, '#f0c04a'); p.px(4, 9, 2, 2, '#fff0b0'); p.px(3, 9, 1, 2, '#d09a2c'); p.px(10, 9, 1, 2, '#d09a2c')
      p.px(13, 11, 6, 2, '#e0566a'); p.px(14, 13, 4, 1, '#b83a54'); p.px(15, 14, 2, 2, '#b83a54'); p.px(13, 11, 2, 1, '#ffb0ba')
      p.px(21, 14, 7, 2, '#a3653a'); p.px(24, 8, 1, 6, '#e8d8b8'); p.px(22, 9, 2, 4, '#fff8e4'); p.px(25, 8, 3, 5, '#fff8e4')
      p.px(4, 22, 6, 4, '#e8c8a0'); p.px(5, 20, 4, 2, '#e8c8a0'); p.px(6, 21, 1, 5, '#b98a62'); p.px(8, 21, 1, 5, '#b98a62')
      p.px(13, 19, 6, 5, '#5fb08c'); p.px(14, 24, 4, 2, '#3f8068'); p.px(14, 21, 1, 1, DARK); p.px(17, 21, 1, 1, DARK); p.px(15, 23, 2, 1, DARK)
      p.px(22, 20, 5, 5, '#8fc7f0'); p.px(23, 19, 3, 7, '#8fc7f0'); p.px(23, 20, 2, 2, '#ffffff')
      // The panes and their shine
      p.px(15, 4, 1, 23, p.main[0])
      for (const x of [4, 18]) for (let i = 0; i < 7; i++) p.px(x + i, 14 - i, 2, 1, 'rgba(255,255,255,0.3)')
      p.px(14, 17, 1, 3, l); p.px(16, 17, 1, 3, l)
      if (p.style.edge !== 'square') { p.g.clearRect(0, 0, 2, 1); p.g.clearRect(29, 0, 2, 1); p.g.clearRect(0, 1, 1, 1); p.g.clearRect(30, 1, 1, 1) }
    }
  },
  plantstand: {
    w: 18, h: 42, up: 1,
    draw: (p) => {
      const pot = (x: number, y: number) => { p.body(x, y, [8, 8, 7, 7, 6], p.second, true); p.px(x - 4, y, 8, 1, p.second[1]) }
      p.legs(1, 20, 16, 22)
      p.box(1, 34, 16, 3, p.main)
      pot(9, 29); bush(p, 9, 24, [6, 10, 12, 12, 10])
      // The top one hangs over the edge
      p.box(0, 17, 18, 6, p.main, true)
      p.ornament(1, 20, 16)
      p.body(9, 10, [12, 12, 11, 11, 10, 10, 9], p.second, true)
      bush(p, 9, 0, [4, 8, 12, 14, 16, 16, 16, 14, 14, 12])
      p.px(1, 7, 2, 9, LEAF[0]); p.px(1, 7, 1, 9, LEAF[1]); p.px(15, 7, 2, 6, LEAF[2])
      bloom(p, 6, 4); bloom(p, 12, 6)
    }
  },
  floorlantern: {
    w: 16, h: 30, up: 1,
    draw: (p) => {
      const [c, l, d] = p.trim
      p.px(5, 0, 6, 1, l); p.px(4, 1, 1, 4, c); p.px(11, 1, 1, 4, d)
      p.legs(1, 27, 14, 3)
      const roof = { square: [12, 14, 16, 16], round: [6, 10, 12, 14, 16], bevel: [4, 8, 12, 14, 16], band: [8, 8, 14, 14, 16] }[p.style.edge]
      p.body(8, 9 - roof.length, roof, p.main)
      p.box(1, 9, 14, 13, p.main, false, 'square')
      // Light behind the panes
      p.px(3, 10, 10, 11, '#ffd77a'); p.px(4, 13, 8, 8, '#ffeeb0'); p.px(7, 16, 3, 5, '#fffdf0'); p.px(8, 13, 1, 3, FLAME)
      p.px(3, 20, 10, 1, '#e8a84a')
      if (['panels', 'grain', 'check'].includes(p.style.pattern)) { p.px(3, 14, 10, 1, c); p.px(6, 10, 1, 11, c) }
      else if (['stripes', 'weave', 'bricks'].includes(p.style.pattern)) for (const x of [5, 8, 11]) p.px(x, 10, 1, 11, c)
      else if (['diamonds', 'dots', 'tufted'].includes(p.style.pattern)) for (let i = 0; i < 10; i++) { p.px(3 + i, 10 + i, 1, 1, c); p.px(12 - i, 10 + i, 1, 1, c) }
      p.box(0, 21, 16, 7, p.main, true)
      p.ornament(1, 24, 14)
    }
  },
  orrery: {
    w: 24, h: 38, up: 1,
    draw: (p) => {
      p.g.translate(0, -1)
      const [c, l, d] = p.trim
      p.legs(5, 34, 14, 5)
      p.box(5, 28, 14, 7, p.main, true)
      p.ornament(6, 31, 12)
      p.px(11, 18, 2, 11, c); p.px(11, 18, 1, 11, l); p.px(9, 26, 6, 2, d); p.px(9, 26, 6, 1, l)
      // A ring around the sun, its front half in front of it
      const ring = (front: boolean) => { for (let i = 0; i <= 60; i++) { const a = (i / 60) * Math.PI; p.px(Math.round(11.5 + 11 * Math.cos(a)), Math.round(13 + (front ? 6 : -6) * Math.sin(a)), 1, 1, front ? l : d) } }
      ring(false)
      p.px(11, 3, 2, 6, c); p.px(11, 3, 1, 6, l); p.oval(12, 2, 2, 2, ['#cf5a48', '#f0927a', '#8f3630'])
      p.oval(12, 12, 6, 5, ['#f6b93c', '#ffe89a', '#d9822b'])
      ring(true)
      p.oval(3, 10, 3, 3, ['#5aa4d8', '#a8dcf4', '#34699c']); p.oval(20, 16, 3, 3, p.accent); p.oval(7, 18, 2, 2, ['#d8cfe8', '#ffffff', '#9a8fb4'])
    }
  },
  // Some have a trade: a knight, a butler, a waiter, one of tin.
  robot: {
    w: 24, h: 40, up: 1,
    draw: (p) => {
      const [c, l, d] = p.trim
      const kind = p.id
      if (p.style.legs === 'none') { p.body(12, 32, [10, 12, 14, 12, 10], p.trim); p.px(9, 37, 6, 3, p.accent[0]); p.px(10, 37, 4, 2, p.accent[1]) }
      else { p.legs(6, 32, 12, 6); p.box(4, 36, 7, 4, p.trim, false, 'square'); p.box(13, 36, 7, 4, p.trim, false, 'square') }
      // Arms, the right one waving
      p.px(2, 19, 3, 10, c); p.px(2, 19, 1, 10, l); p.px(1, 28, 5, 3, d); p.px(2, 30, 3, 2, d); p.px(3, 30, 1, 2, c)
      if (kind === 'diner' || kind === 'royal') { p.px(19, 19, 4, 3, c); p.px(20, 13, 3, 7, c); p.px(17, 11, 7, 2, '#d5dce3'); p.px(17, 11, 7, 1, '#ffffff'); p.px(19, 7, 4, 4, kind === 'diner' ? '#e5a14a' : '#8f3a4a'); p.px(19, 7, 4, 1, '#fff0c8') }
      else { p.px(19, 17, 3, 5, c); p.px(20, 11, 3, 8, c); p.px(20, 11, 1, 8, l); p.px(19, 8, 2, 3, d); p.px(22, 8, 2, 3, d); p.px(19, 10, 5, 2, d) }
      p.box(5, 17, 14, 16, p.main, true)
      p.box(7, 20, 10, 8, p.second, false)
      p.ornament(7, 24, 10)
      p.px(8, 30, 2, 1, '#e8584a'); p.px(11, 30, 2, 1, '#f3c64a'); p.px(14, 30, 2, 1, '#6cc47a')
      p.px(9, 15, 6, 3, d); p.px(9, 15, 6, 1, c)
      // The head
      p.px(3, 8, 2, 4, c); p.px(19, 8, 2, 4, d)
      if (p.style.edge === 'round') p.body(12, 4, [10, 12, 14, 16, 16, 16, 16, 16, 16, 14, 12], p.main); else p.box(4, 4, 16, 11, p.main)
      if (kind === 'castle') {
        p.px(5, 8, 14, 3, DARK); p.px(7, 9, 2, 1, p.accent[1]); p.px(15, 9, 2, 1, p.accent[1]); p.px(11, 6, 2, 9, p.main[1]); for (const x of [6, 8, 14, 16]) p.px(x, 12, 1, 2, DARK)
        p.px(11, 0, 3, 4, p.second[0]); p.px(8, 0, 4, 2, p.second[0]); p.px(6, 1, 3, 4, p.second[0]); p.px(8, 0, 5, 1, p.second[1])
        return
      }
      p.box(6, 6, 12, 7, ['#1c2230', '#39435a', '#10141e'], false, 'square')
      p.px(8, 8, 2, 3, p.accent[1]); p.px(14, 8, 2, 3, p.accent[1]); p.px(8, 10, 2, 1, p.accent[0]); p.px(14, 10, 2, 1, p.accent[0]); p.px(11, 11, 2, 1, p.accent[1])
      if (kind === 'royal') { p.px(8, 11, 8, 1, '#e8e2d4'); p.px(7, 0, 10, 5, '#1f1c28'); p.px(5, 4, 14, 1, '#1f1c28'); p.px(7, 3, 10, 1, p.accent[0]); p.px(9, 16, 2, 3, p.accent[0]); p.px(13, 16, 2, 3, p.accent[0]); p.px(11, 17, 2, 1, p.accent[1]) }
      else if (kind === 'diner') { p.px(6, 2, 12, 2, '#ffffff'); p.px(8, 0, 8, 2, '#ffffff'); p.px(6, 3, 12, 1, p.main[0]) }
      else if (kind === 'pallet') { p.px(7, 1, 1, 3, d); p.px(6, 0, 3, 1, l); p.px(14, 2, 3, 2, d); p.px(16, 5, 3, 1, '#d5dce3') }
      else if (kind === 'retro') { p.px(8, 2, 8, 2, c); p.px(10, 0, 4, 2, '#e8584a'); p.px(10, 0, 2, 1, '#ffb0a0'); p.px(0, 22, 2, 1, l); p.px(0, 20, 1, 5, l) }
      else { p.px(11, 2, 2, 2, c); p.px(10, 0, 4, 2, p.accent[0]); p.px(10, 0, 2, 1, p.accent[1]) }
    }
  },
  teddy: {
    w: 26, h: 29, up: 1,
    draw: (p) => {
      const { main: m, second: s } = p
      const dark = p.style.pattern === 'panels' && p.id === 'gothic' ? '#f0dcff' : DARK
      if (p.id === 'gothic') for (const k of [0, 1]) { const x = k ? 20 : 0; p.px(x, 11, 6, 7, s[0]); p.px(k ? 25 : 0, 9, 1, 8, s[1]); p.px(k ? 23 : 2, 18, 1, 2, s[0]); p.px(k ? 20 : 5, 18, 1, 2, s[0]); p.px(x, 11, 6, 1, s[1]) }
      // Ears, body, arms and the soles of the feet
      for (const x of [7, 19]) { p.oval(x, 2, 3, 3, m); p.px(x - 1, 1, 2, 2, s[0]) }
      p.body(13, 13, [12, 14, 16, 16, 18, 18, 18, 18, 18, 18, 18, 18, 16, 16, 14, 12], m, true)
      p.body(13, 16, [6, 8, 10, 10, 10, 10, 10, 8], s, false)
      for (const [x, k] of [[2, 0], [20, 1]]) { p.px(x + k, 16, 4, 7, m[k ? 2 : 0]); p.px(x + 1 - k, 15, 4, 4, m[0]); p.px(x + 1 - k, 15, 4, 1, m[1]) }
      for (const x of [6, 20]) { p.oval(x, 25, 4, 4, m); p.px(x - 2, 24, 4, 3, s[0]); p.px(x - 2, 24, 4, 1, s[1]); p.px(x - 2, 22, 1, 1, s[0]); p.px(x + 1, 22, 1, 1, s[0]) }
      // The head
      p.body(13, 2, [10, 12, 14, 16, 16, 16, 16, 16, 14, 12, 10], m)
      p.body(13, 7, [4, 6, 6, 6, 4], s); p.px(12, 7, 2, 2, dark === DARK ? DARK : '#1d1a22'); p.px(12, 10, 2, 1, DARK)
      p.px(8, 5, 2, 2, dark); p.px(16, 5, 2, 2, dark); p.px(8, 5, 1, 1, '#ffffff'); p.px(16, 5, 1, 1, '#ffffff')
      p.ornament(8, 20, 10)
      if (p.id === 'space') {
        p.px(4, 1, 1, 11, '#aab4c4'); p.px(21, 1, 1, 11, '#aab4c4'); p.px(7, 0, 12, 1, '#dce8f4'); p.px(5, 12, 16, 2, p.accent[0]); p.px(5, 12, 16, 1, p.accent[1])
        p.px(5, 1, 16, 11, 'rgba(160,220,250,0.25)'); p.px(17, 2, 2, 1, '#ffffff'); p.px(18, 3, 1, 2, '#ffffff')
        return
      }
      if (p.id === 'nautical') { p.px(8, 0, 10, 2, '#ffffff'); p.px(7, 2, 12, 2, '#f3efe2'); p.px(7, 3, 12, 1, p.accent[0]) }
      // A bow tie
      p.px(9, 12, 3, 4, p.accent[0]); p.px(14, 12, 3, 4, p.accent[0]); p.px(9, 12, 3, 1, p.accent[1]); p.px(14, 12, 3, 1, p.accent[1]); p.px(12, 13, 2, 2, p.accent[2])
    }
  },
  chest: {
    w: 22, h: 25, up: 1,
    draw: (p) => {
      const [c, l, d] = p.trim
      p.legs(1, 22, 20, 3)
      // The lid stands open
      if (p.style.edge === 'square' || p.style.edge === 'band') p.box(1, 0, 20, 10, p.main, true, 'square'); else p.body(11, 0, [12, 16, 18, 20, 20, 20, 20, 20, 20, 20], p.main, true)
      p.px(3, 4, 16, 6, DARK)
      for (const x of [4, 16]) { p.px(x, 0, 2, 4, c); p.px(x, 0, 1, 4, l) }
      // More than it can hold
      p.body(11, 6, [6, 10, 14, 18, 18, 18], ['#e8b02e', '#ffe27a', '#b87a1c'])
      for (const [x, y] of [[9, 7], [5, 9], [12, 8], [15, 10], [8, 10]]) { p.px(x, y, 2, 1, '#fff6c8'); p.px(x, y + 1, 2, 1, '#c98a22') }
      p.px(13, 6, 3, 3, '#e0566a'); p.px(13, 6, 1, 1, '#ffd0d6'); p.px(5, 7, 2, 2, '#58c0e0'); p.px(5, 7, 1, 1, '#ffffff'); p.px(17, 9, 1, 5, '#fff8f0')
      p.box(0, 11, 22, 12, p.main, true)
      p.px(0, 11, 22, 2, c); p.px(0, 11, 22, 1, l)
      for (const x of [3, 17]) { p.px(x, 11, 2, 12, c); p.px(x, 11, 1, 12, l); p.px(x + 1, 13, 1, 10, d) }
      p.ornament(5, 19, 12)
      p.px(9, 11, 4, 5, l); p.px(10, 13, 2, 2, DARK)
    }
  },
  throne: {
    w: 22, h: 45, up: 0,
    draw: (p) => {
      const [c, l, d] = p.trim
      p.legs(1, 39, 20, 6)
      // Posts with knobs, and a peak between them
      p.body(11, 0, [2, 4, 4, 6, 10, 14], p.main); p.px(10, 1, 2, 3, p.accent[0]); p.px(10, 1, 1, 1, p.accent[1])
      p.box(3, 5, 16, 24, p.main, true)
      for (const x of [1, 18]) { p.px(x, 6, 3, 34, c); p.px(x, 6, 1, 34, l); p.px(x + 2, 6, 1, 34, d); p.px(x, 2, 3, 3, c); p.px(x, 2, 2, 1, l); p.px(x + 1, 5, 1, 1, d) }
      if (p.turn === 1) { p.box(3, 28, 16, 13, p.main); p.ornament(4, 15, 14); return }
      p.cushion(6, 13, 10, 13, p.second)
      p.ornament(4, 9, 14)
      p.cushion(4, 25, 14, 8, p.second)
      p.box(3, 32, 16, 9, p.main, true)
      p.ornament(4, 36, 14)
      for (const x of [0, 17]) { p.box(x, 20, 5, 4, p.trim, false, 'square'); p.px(x + 1, 24, 3, 9, x ? d : c); p.px(x + 1, 21, 2, 1, l) }
    },
    side: {
      w: 21, h: 47, up: 0,
      draw: (p) => {
        const [c, l, d] = p.trim
        p.legs(1, 41, 19, 6)
        p.box(13, 4, 7, 38, p.main, true)
        p.px(12, 3, 2, 26, c); p.px(12, 3, 1, 26, l); p.px(12, 0, 3, 3, c); p.px(12, 0, 2, 1, l); p.px(18, 0, 3, 3, c); p.px(18, 0, 2, 1, l); p.px(18, 3, 2, 38, d); p.px(14, 2, 4, 3, p.main[0]); p.px(15, 1, 2, 2, p.accent[0])
        p.cushion(2, 23, 10, 8, p.second)
        p.box(0, 30, 19, 12, p.main, true)
        p.ornament(1, 36, 17)
        p.box(0, 19, 14, 4, p.trim, false, 'square'); p.px(1, 23, 2, 8, c); p.px(1, 23, 1, 8, l)
      }
    }
  },
  // Water runs over a slab into a basin.
  waterfeature: {
    w: 32, h: 42, up: 0,
    draw: (p) => {
      const [c, l, d] = WATER
      p.legs(2, 38, 28, 4)
      if (p.style.edge === 'round' || p.style.edge === 'bevel') p.body(16, 0, [14, 18, 20, 22, ...row(26, 24)], p.main, true); else p.box(4, 0, 24, 30, p.main, true)
      p.ornament(6, 5, 20)
      p.box(8, 9, 16, 3, p.trim, false, 'square')
      p.px(9, 12, 14, 17, c); for (let x = 9; x < 23; x += 3) { p.px(x, 12, 1, 17, l); p.px(x + 1, 14 + (x % 4), 1, 6, d) }
      p.px(9, 12, 14, 1, '#ffffff')
      p.box(1, 25, 30, 5, p.main, false)
      p.px(3, 26, 26, 5, c); p.px(3, 26, 26, 1, d); p.px(8, 27, 16, 2, l); p.px(10, 26, 12, 2, '#ffffff'); p.px(5, 29, 5, 1, l); p.px(22, 29, 5, 1, l)
      p.box(0, 30, 32, 10, p.main, true)
      p.ornament(2, 35, 28)
    }
  }
}

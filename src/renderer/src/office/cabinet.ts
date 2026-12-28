/**
 * The filing cabinet with its papers, in five steps from empty to overflowing. The same size as the cabinet in furniture.ts
 * (14 x 27, one tile wide against the wall), and (x, y) is the corner of the picture without its outline, as in LIVE.
 */
import { C } from '../room/art'

type G = CanvasRenderingContext2D
const r = (g: G, x: number, y: number, w: number, h: number, c: string): void => {
  g.fillStyle = c
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
}

const [BASE, LIGHT, DARK] = ['#9aa3ad', '#d5dce3', '#6b737d']
const SHEETS = [C.paperL, C.paperD, '#ffffff', C.paper]
/** For each fill, how full the drawers are from the bottom up: 0 shut, 1 a few sheets, 2 packed, 3 bursting. */
const DRAWERS = [[0, 0, 0], [1, 0, 0], [2, 1, 0], [2, 2, 2], [3, 3, 3]]
/** How far each of the six sheets in a drawer sticks out. */
const OUT = [[], [0, 1, 2, 0, 1, 0], [2, 1, 2, 2, 1, 2], [2, 3, 2, 3, 3, 2]]

/** A sheet lying about, with its outline and some writing. */
function sheet(g: G, x: number, y: number, w: number, h: number): void {
  r(g, x - 1, y, w + 2, h, C.line); r(g, x, y - 1, w, h + 2, C.line)
  r(g, x, y, w, h, C.paperL)
  for (let i = 1; i < h; i += 2) r(g, x + 1, y + i, w - 2 - (i % 4 === 3 ? 1 : 0), 1, '#b9a98c')
}

function drawer(g: G, x: number, y: number, full: number, row: number): void {
  // Pulled out, its front comes a little lower and shows the dark inside
  const down = full ? 1 : 0
  if (full) {
    r(g, x + 1, y - 1, 12, 3, C.line)
    OUT[full].forEach((_, i) => {
      const out = OUT[full][(i + row * 2) % 6]
      if (!out) return
      r(g, x + 1 + i * 2, y - out, 2, 1, C.line)
      r(g, x + 1 + i * 2, y + 1 - out, 2, out + 1, SHEETS[(i + row) % 4])
    })
  }
  const top = y + down * 2
  const h = 7 - down
  r(g, x + 1, top, 12, h, BASE); r(g, x + 1, top, 12, 1, LIGHT); r(g, x + 1, top + h - 1, 12, 1, DARK)
  r(g, x + 4, top + 2, 6, 2, C.paperL); r(g, x + 5, top + 3, 4, 1, '#b9a98c'); r(g, x + 4, top + 4, 6, 1, DARK)
}

export function drawCabinet(g: CanvasRenderingContext2D, x: number, y: number, fill: 0 | 1 | 2 | 3 | 4): void {
  r(g, x - 1, y, 16, 27, C.line); r(g, x, y - 1, 14, 29, C.line)
  r(g, x, y, 14, 27, BASE); r(g, x, y, 14, 1, LIGHT); r(g, x + 13, y + 1, 1, 26, DARK); r(g, x, y + 26, 14, 1, DARK)
  // From the top down, so that what sticks out of a drawer lies over the one above it
  for (let i = 2; i >= 0; i--) drawer(g, x, y + 19 - i * 8, DRAWERS[fill][i], i)
  if (fill < 3) return
  // Corners that stick out past the sides
  for (const [dx, dy, w] of [[-3, 18, 3], [14, 9, 3], [-2, 2, 2]]) {
    r(g, x + dx - (dx < 0 ? 1 : 0), y + dy, w + 1, 3, C.line); r(g, x + dx, y + dy - 1, w, 5, C.line)
    r(g, x + dx, y + dy, w, 3, C.paperL); r(g, x + dx, y + dy + 2, w, 1, C.paperD)
  }
  if (fill < 4) return
  // A leaning pile on top, a sheet hanging out, and more on the floor
  const lean = [0, 1, 0, 2, 1]
  lean.forEach((dx, i) => { r(g, x + dx, y - 2 - i * 2, 12, 2, C.line); r(g, x + 1 + dx, y - 2 - i * 2, 10, 1, i % 2 ? C.paperL : C.paperD) })
  r(g, x + 2, y - 11, 10, 1, C.line)
  sheet(g, x + 11, y + 14, 5, 6)
  sheet(g, x - 6, y + 23, 6, 5)
  sheet(g, x + 15, y + 24, 6, 5)
  sheet(g, x + 4, y + 27, 8, 5)
}

/** The programs on the player's own computer, as 16 x 16 icons with their outline inside. The light comes from above. */
import { C } from '../room/art'

export type Program = 'files' | 'chat' | 'requests' | 'studio' | 'jobs'
type R = (x: number, y: number, w: number, h: number, c: string) => void
type Shade = [string, string, string]

const GOLD: Shade = ['#d8a13c', '#f0c75e', '#a87820']
const TEAL: Shade = ['#3f8f8a', '#62b5ac', '#2b6765']
const METAL: Shade = ['#9aa3ad', '#d5dce3', '#6b737d']
const WOOD: Shade = [C.woodM, C.woodL, C.wood]
const PAPER: Shade = [C.paperL, '#ffffff', C.paperD]
const WRITING = '#b9a98c'

/** A box with an outline and softened corners; w and h include the outline. */
const box = (r: R, x: number, y: number, w: number, h: number, [c, l, d]: Shade): void => {
  r(x + 1, y, w - 2, h, C.line); r(x, y + 1, w, h - 2, C.line)
  r(x + 1, y + 1, w - 2, h - 2, c); r(x + 1, y + 1, w - 2, 1, l); r(x + 1, y + h - 2, w - 2, 1, d)
}

const ICONS: Record<Program, (r: R) => void> = {
  files: (r) => {
    box(r, 0, 1, 8, 6, GOLD); box(r, 0, 3, 15, 11, [GOLD[2], GOLD[0], GOLD[2]])
    box(r, 2, 4, 11, 7, PAPER); r(4, 6, 6, 1, WRITING)
    box(r, 0, 7, 16, 8, GOLD); r(6, 10, 4, 1, GOLD[2])
  },
  chat: (r) => {
    box(r, 0, 1, 13, 9, TEAL); r(2, 9, 4, 2, C.line); r(2, 11, 3, 1, C.line); r(3, 8, 2, 2, TEAL[2]); r(3, 10, 1, 1, TEAL[2])
    for (const x of [3, 6, 9]) r(x, 4, 2, 2, '#ffffff')
    box(r, 6, 7, 10, 7, PAPER); r(11, 13, 4, 2, C.line); r(12, 15, 3, 1, C.line); r(12, 12, 2, 2, C.paperD); r(13, 14, 1, 1, C.paperD)
    r(8, 9, 6, 1, WRITING); r(8, 11, 4, 1, WRITING)
  },
  requests: (r) => {
    box(r, 2, 1, 11, 11, PAPER); r(4, 4, 4, 1, WRITING); r(4, 6, 6, 1, WRITING)
    box(r, 0, 8, 16, 7, METAL); r(4, 8, 8, 3, C.line); r(5, 8, 6, 2, C.paperL)
  },
  studio: (r) => {
    box(r, 1, 3, 14, 13, [C.paper, C.paperL, C.paperD])
    box(r, 0, 0, 16, 5, [C.shirt, C.shirtH, C.shirtD])
    for (const x of [3, 7, 11]) { r(x, 6, 2, 3, '#5b79ae'); r(x, 6, 2, 1, '#9fd0ff') }
    r(6, 10, 4, 5, C.line); r(7, 11, 2, 4, C.woodM); r(8, 13, 1, 1, GOLD[1])
    for (const x of [3, 11]) { r(x, 11, 2, 2, GOLD[1]); r(x, 13, 2, 1, GOLD[2]) }
  },
  jobs: (r) => {
    box(r, 1, 1, 14, 15, WOOD); r(3, 3, 10, 11, C.paperL); r(3, 13, 10, 1, C.paperD)
    box(r, 5, 0, 6, 4, METAL)
    // Two done, one to go
    for (const y of [4, 8]) { r(4, y + 1, 1, 1, C.add); r(5, y + 2, 1, 1, C.add); r(6, y, 1, 2, C.add); r(8, y + 1, 4, 1, WRITING) }
    r(4, 12, 3, 1, C.shirt); r(8, 12, 4, 1, WRITING)
  }
}

export function drawProgram(g: CanvasRenderingContext2D, name: Program, x: number, y: number): void {
  ICONS[name]((a, b, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x) + a, Math.round(y) + b, w, h) })
}

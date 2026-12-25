/** Small things that stand about because of what people really do: a note on a desk, a printed figure, the device somebody works with. */
import { floorOf, sizeOf, type OfficeState, type Live } from '../../../shared/office'
import { C } from '../room/art'
import { deviceSize, drawDevice } from './devices'
import { T } from './world'

type G = CanvasRenderingContext2D
const r = (g: G, x: number, y: number, w: number, h: number, c: string): void => {
  g.fillStyle = c
  g.fillRect(Math.round(x), Math.round(y), w, h)
}

/** A folded sheet from a colleague. */
export function drawNote(g: G, x: number, y: number): void {
  r(g, x - 1, y - 1, 8, 7, C.line); r(g, x, y, 6, 5, '#ffe98a'); r(g, x, y, 6, 1, '#fff6c8'); r(g, x + 1, y + 2, 4, 1, '#b99a3c'); r(g, x + 1, y + 3 + 1, 2, 1, '#b99a3c')
}

/** Rows from the top: a boat, a cat, a tower, a tree, a vase. */
const MODELS = [
  ['..o...', '..oo..', '..ooo.', '..o...', 'oooooo', '.oooo.'], ['o...o.', 'ooooo.', 'ooooo.', '.oooo.', '.ooooo', '.o.o.o'], ['.o.o.o', '.ooooo', '..ooo.', '..ooo.', '..ooo.', '.ooooo'],
  ['..oo..', '.oooo.', '..oo..', '.oooo.', 'oooooo', '..oo..'], ['.oooo.', '..oo..', '.oooo.', 'oooooo', '.oooo.', '..oo..']
]
const PLASTIC = [['#ff9f5a', '#d9772e'], ['#6cc4e0', '#3f8fb0'], ['#8fd07a', '#5a9a4a'], ['#d8a0e0', '#a06cb0']]

/** A printed figure, 6 wide, standing on `y`. `done` from 0 to 1 is how much of it there is, from the bottom. */
export function drawModel(g: G, x: number, y: number, seed: number, done = 1, line = true): void {
  const art = MODELS[seed % MODELS.length]
  const [a, b] = PLASTIC[(seed >>> 4) % PLASTIC.length]
  const rows = Math.ceil(art.length * done)
  if (line && rows) { r(g, x - 1, y - rows, 8, rows, C.line); r(g, x, y - rows - 1, 6, rows + 2, C.line) }
  for (let j = art.length - rows; j < art.length; j++) for (let i = 0; i < 6; i++) if (art[j][i] === 'o') r(g, x + i, y - art.length + j, 1, 1, i > 3 || j % 2 ? b : a)
}

/** Where a device stands beside a desk: its left tile, how many, and for whom. */
export interface Stand { id: string; device: string; size: 'big' | 'small'; x: number; y: number; w: number; tv: boolean }

/** The devices people work with that find a place on the floor beside their desk. The others go on the desk. */
export function standsFor(state: OfficeState, live: Record<string, Live>, blocked: Uint8Array): Stand[] {
  const out: Stand[] = []
  const f = floorOf(state.tier)
  const used = new Set<number>()
  // Chairs don't block the way, but a stand can't be where somebody sits.
  const desks = state.items.filter((p) => p.item === 'desk' || p.item === 'manager')
  const taken = (x: number, y: number) => desks.some((p) => x >= p.x && x < p.x + sizeOf(p).w && y >= p.y && y < p.y + 2)
  for (const p of state.items) {
    const devices = p.item === 'desk' && p.worker ? live[p.worker]?.devices : undefined
    if (!devices?.length) continue
    const y = p.y + (p.turn ? 1 : 0)
    const free = (x: number) => x >= f.x && x < f.x + f.w && !blocked[y * 60 + x] && !used.has(x) && !taken(x, y)
    const right = p.x + sizeOf(p).w
    for (const device of devices) {
      const big = deviceSize(device, 'big')
      if (!big) continue
      used.clear()
      for (const s of out) if (s.y === y) for (let i = 0; i < s.w; i++) used.add(s.x + i)
      const tv = device === 'smarttv'
      const wide = Math.ceil((big.w - 2) / T)
      // Somebody has to get past, so a television only spreads out where there's room.
      const roomy = (x: number) => { for (let i = -1; i <= wide; i++) if (!free(x + i) && !(x + i >= p.x && x + i < right)) return false; return true }
      const large = tv ? [right, p.x - wide].find(roomy) : undefined
      // The gap between two desks is never closed: with no room beside it, the device goes on the desk.
      const x = large ?? (free(right) && free(right + 1) ? right : free(p.x - 1) && free(p.x - 2) ? p.x - 1 : undefined)
      if (x === undefined) continue
      out.push({ id: p.worker!, device, size: large !== undefined ? 'big' : 'small', x, y, w: large !== undefined ? wide : 1, tv })
    }
  }
  return out
}

/** A little table with the device on it, or a television on its stand. */
export function drawStand(g: G, s: Stand, t: number): void {
  const cx = (s.x + s.w / 2) * T
  const base = (s.y + 1) * T - 2
  if (s.tv && s.size === 'big') {
    r(g, cx - 2, base - 14, 4, 13, C.line); r(g, cx - 1, base - 14, 2, 13, '#6b737d'); r(g, cx - 9, base - 3, 18, 3, C.line); r(g, cx - 8, base - 3, 16, 1, '#6b737d')
    drawDevice(g, s.device, cx, base - 8, 'big', t)
    return
  }
  r(g, cx - 7, base - 9, 14, 5, C.line); r(g, cx - 6, base - 8, 12, 3, C.woodL); r(g, cx - 6, base - 8, 12, 1, C.woodH)
  for (const x of [-6, 3]) { r(g, cx + x, base - 5, 3, 5, C.line); r(g, cx + x + 1, base - 5, 1, 4, C.woodM) }
  drawDevice(g, s.device, cx, base - 6, 'small', t)
}

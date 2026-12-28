/**
 * The house from outside: the roof edge, the side walls and the low wall in front, in eight looks and for every building.
 *
 *   drawHouseEdge(g, id, tier)                 roof edge and sides. Paint it into the ground right after makeGround, before the season's trim
 *                                              (with the ground's origin moved by PAD, as makeGround itself does); it never covers the rooms.
 *   makeHouseFront(id, tier)                   the front wall, cut low; dressFront takes it as it is
 *   lamps.push(...houseLamps(id, tier, dark))  before drawNight
 *   drawHouseLights(g, id, tier, dark)         after drawNight: neon, warm windows, lanterns. It never flickers, so it needs no time.
 *
 * 'brick' is today's house, pixel for pixel. Roofs reach up to ROOF_UP pixels above today's top edge.
 */
import { BUILDINGS } from '../../../shared/office'
import type { HouseFront } from '../../../shared/plot'
import { C, paint, type Px } from '../room/art'
import { DOOR, floorOfTier, T, WALL_H, type Lamp } from './world'

type G = CanvasRenderingContext2D
export const HOUSE_FRONTS: { id: HouseFront; name: string }[] = [
  { id: 'brick', name: 'Brick' }, { id: 'white', name: 'White' }, { id: 'timber', name: 'Timber' }, { id: 'ivy', name: 'Ivy' },
  { id: 'stone', name: 'Stone' }, { id: 'neon', name: 'Neon trim' }, { id: 'glass', name: 'Glass' }, { id: 'gold', name: 'Gold' }
]
export const ROOF_UP = 6

const DARK = '#2b1410'
/** Its leaves, in the colours the seasons know how to change. */
const LEAF = { c: '#4f8f4a', l: '#93cc7c', m: '#86c06a', d: '#336b38' }
const NEON = ['#ff6ad0', '#4ce6dc']

/** The outside of the walls: 7 pixels around the rooms, as makeGround has it. */
function outside(tier: number): { x: number; y: number; w: number; h: number } {
  const f = floorOfTier(tier)
  return { x: f.x * T - 7, y: f.y * T - WALL_H - 7, w: f.w * T + 14, h: f.h * T + WALL_H + 15 }
}

/* ---------- Roof edge and sides ---------- */

/** [roof, its light, its shade], [wall, its light, its shade] */
const COLOURS: Record<Exclude<HouseFront, 'brick'>, [string[], string[]]> = {
  white: [['#5f7f98', '#8fb0c6', '#3f5a70'], ['#efe9dc', '#ffffff', '#c9bfae']],
  timber: [['#a3583a', '#cc7d54', '#743a28'], ['#f0e2c4', '#fff4da', '#cdb890']],
  ivy: [['#7a4a34', '#9c6444', '#5a3626'], ['#b0604a', '#cc8066', '#8f4a38']],
  stone: [['#8d8f94', '#b8babd', '#63656c'], ['#9c9a94', '#c2c0b8', '#74726e']],
  neon: [['#2c2a40', '#4a4766', '#1a1828'], ['#3a3752', '#565276', '#24223a']],
  glass: [['#dfe5ea', '#ffffff', '#a4b0ba'], ['#7fb8cc', '#c4e8f0', '#4c8098']],
  gold: [['#e0b23c', '#ffe68a', '#a87424'], ['#f3ead8', '#ffffff', '#cdbb98']]
}

function paintEdge(px: Px, id: HouseFront, w: number, h: number): void {
  const U = ROOF_UP
  if (id === 'brick') { px(2, U + 2, w - 4, 3, '#5a3626'); px(1, U + 1, w - 2, 1, '#7a4a34'); return }
  const [[r, rl, rd], [c, l, d]] = COLOURS[id]
  // The sides: a wall seen from above, with its light on the left
  const from = U + 7
  const len = h - 7
  for (const [x, right] of [[1, false], [w - 6, true]] as const) {
    px(x, from, 5, len, c); px(x, from, 1, len, right ? c : l); px(x + 4, from, 1, len, d)
    if (id === 'white') for (let y = from + 5; y < from + len; y += 6) px(x, y, 5, 1, d)
    if (id === 'timber') { px(x, from, 1, len, C.woodD); px(x + 4, from, 1, len, C.woodD); for (let y = from + 6; y < from + len; y += 14) { px(x, y, 5, 2, C.woodD); px(x, y, 5, 1, C.wood) } }
    if (id === 'ivy') {
      for (let y = from + 2; y < from + len; y += 3) px(x, y, 5, 1, d)
      for (let y = from; y < from + len - 3; y += 4) { const k = (y * 7) % 11; if (k < 8) { px(x + (k % 2), y, 4, 4, LEAF.c); px(x + (k % 3), y, 2, 1, LEAF.l); px(x + 1 + (k % 2), y + 3, 3, 1, LEAF.d) } }
    }
    if (id === 'stone') for (let y = from + 7, i = 0; y < from + len; y += 8, i++) { px(x, y, 5, 1, d); px(x + 1 + (i % 2) * 2, y - 5, 2, 1, l) }
    if (id === 'neon') px(x + 2, from, 1, len, '#6a5a80')
    if (id === 'glass') { px(x, from, 1, len, '#ffffff'); for (let y = from + 11; y < from + len; y += 12) { px(x, y, 5, 1, rd); px(x + 1, y - 8, 1, 4, '#eafaff'); px(x + 2, y - 6, 1, 3, '#eafaff') } }
    if (id === 'gold') { px(x + 1, from, 1, len, r); px(x + 3, from, 1, len, r); for (let y = from + 10; y < from + len; y += 16) { px(x, y, 5, 3, r); px(x, y, 5, 1, rl); px(x, y + 2, 5, 1, rd) } }
  }
  // The roof edge across the top
  const up = { white: 2, timber: 3, ivy: 0, stone: 0, neon: 0, glass: 1, gold: 1 }[id]
  const y = U - up
  px(0, y, w, 7 + up, DARK)
  px(1, y + 1, w - 2, 5 + up, r); px(1, y + 1, w - 2, 1, rl); px(1, U + 5, w - 2, 1, rd)
  if (id === 'white') { for (let x = 6; x < w - 2; x += 8) px(x, y + 2, 1, 3, rd); px(1, U + 4, w - 2, 2, '#ffffff'); px(1, U + 5, w - 2, 1, '#c9bfae') }
  if (id === 'timber') for (let j = 0; j < 2; j++) for (let x = 1 + j * 4; x < w - 2; x += 8) { px(x, y + 1 + j * 4, 1, 4, rd); px(x + 1, y + 4 + j * 3, Math.min(6, w - 3 - x), 1, rd); px(x + 2, y + 2 + j * 4, Math.min(3, w - 4 - x), 1, rl) }
  if (id === 'ivy') for (let x = 2, i = 0; x < w - 12; x += 7 + (i % 3) * 3, i++) {
    // Leaves climb over the edge
    const a = 7 + ((i * 5) % 5); const b = 4 + (i % 3)
    px(x, U + 6 - b, a, b + 1, LEAF.d); px(x, U + 6 - b, a - 1, b, LEAF.c); px(x + 1, U + 6 - b, a - 4, 1, LEAF.l); px(x + a - 4, U + 7 - b, 2, 1, LEAF.m)
    if (i % 4 === 1) { px(x + 2, U + 8 - b, 2, 2, '#fff6dc'); px(x + 2, U + 8 - b, 1, 1, '#ffffff') }
  }
  if (id === 'stone') for (let i = 0, n = Math.round(w / 14), s = w / n; i < n; i++) {
    // Battlements
    const x = Math.round(i * s + (s - 9) / 2)
    px(x, U - 5, 9, 6, DARK); px(x + 1, U - 4, 7, 5, r); px(x + 1, U - 4, 7, 1, rl); px(x + 7, U - 3, 1, 4, rd)
    px(x - 2, U + 2, 1, 3, rd); px(x + 4, U + 3, 3, 1, rl)
  }
  if (id === 'neon') for (const [k, c0] of [[2, NEON[0]], [4, NEON[1]]] as const) px(3, U + k, w - 6, 1, dull(c0))
  if (id === 'glass') { for (let x = 1; x < w - 4; x += 16) { px(x, y + 2, 15, 3, '#7fb8cc'); px(x, y + 2, 15, 1, '#c4e8f0'); px(x + 3, y + 3, 4, 1, '#eafaff'); px(x + 6, y + 4, 4, 1, '#eafaff'); px(x + 15, y + 2, 1, 4, rd) } px(w - 3, y + 2, 2, 4, r) }
  if (id === 'gold') {
    for (let x = 3; x < w - 4; x += 5) { px(x, U + 3, 2, 2, rd); px(x, U + 3, 1, 1, rl) }
    for (let i = 0, n = Math.max(3, Math.round(w / 48) | 1); i < n; i++) {
      // Knobs along the edge
      const x = Math.round(3 + (i * (w - 11)) / (n - 1))
      px(x, U - 5, 5, 5, DARK); px(x + 1, U - 6, 3, 1, DARK); px(x + 1, U - 5, 3, 5, r); px(x, U - 4, 5, 3, r); px(x + 1, U - 4, 2, 1, rl); px(x, U - 1, 5, 1, rd)
    }
  }
}
const dull = (hex: string): string => `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.55 + 70).toString(16).padStart(2, '0')).join('')}`

const edges = new Map<string, HTMLCanvasElement>()
export function drawHouseEdge(g: G, id: HouseFront, tier: number): void {
  const { x, y, w, h } = outside(tier)
  const key = `${id} ${tier}`
  let img = edges.get(key)
  if (!img) edges.set(key, (img = paint(w, h + ROOF_UP, (px, q) => {
    px(0, ROOF_UP, w, h, DARK)
    paintEdge(px, id, w, h)
    // The rooms, and the way in
    q.clearRect(7, ROOF_UP + 7, w - 14, h - 15)
    q.clearRect(DOOR.x - x - 16, ROOF_UP + h - 10, 32, 10)
  })))
  g.drawImage(img, x, y - ROOF_UP)
}

/* ---------- The low wall in front ---------- */

const FLOWERS = ['#e58a8a', '#f7d94a', '#fff6dc', '#b79cff', '#f7a9c6']

function bush(px: Px, x: number, i: number, flowers: string[] | null, low = 0): void {
  const h = 9 + (i % 3) - low
  px(x, 20 - h, 12, h, C.line); px(x + 1, 21 - h, 10, h - 2, LEAF.c); px(x + 2, 21 - h, 7, 1, LEAF.l); px(x + 2, 22 - h, 3, 1, LEAF.m); px(x + 1, 18, 10, 1, LEAF.d); px(x + 10, 22 - h, 1, h - 4, LEAF.d)
  if (!flowers) return
  const c = flowers[(i * 3) % flowers.length]
  for (const [fx, fy] of [[3, 3], [7, 2], [5, 5]]) { px(x + fx, 20 - h + fy, 2, 2, c); px(x + fx, 20 - h + fy, 1, 1, '#ffffff') }
}
/** A trough with something in it. */
function trough(px: Px, x: number, w: number, [c, l, d]: string[]): void {
  px(x, 14, w, 6, C.line); px(x + 1, 15, w - 2, 4, c); px(x + 1, 15, w - 2, 1, l); px(x + 1, 18, w - 2, 1, d); px(x + w - 2, 15, 1, 4, d)
}
/** A clipped ball of box in a pot. */
function ball(px: Px, x: number, pot: string[]): void {
  px(x + 1, 6, 8, 9, C.line); px(x, 7, 10, 7, C.line); px(x + 2, 7, 6, 7, LEAF.c); px(x + 1, 8, 8, 5, LEAF.c); px(x + 2, 7, 4, 1, LEAF.l); px(x + 1, 8, 3, 2, LEAF.m); px(x + 3, 13, 5, 1, LEAF.d); px(x + 8, 10, 1, 3, LEAF.d)
  px(x + 1, 14, 8, 7, C.line); px(x + 2, 15, 6, 5, pot[0]); px(x + 2, 15, 6, 1, pot[1]); px(x + 7, 16, 1, 4, pot[2])
}

/** Between a and b; 14 high, plants down to 20. */
function part(px: Px, id: HouseFront, a: number, b: number): void {
  const w = b - a - 2
  const x0 = a + 1
  const every = (step: number, wide: number, fn: (x: number, i: number) => void) => { const n = Math.max(1, Math.floor((w - 2) / step)); const s = (w - 2) / n; for (let i = 0; i < n; i++) fn(Math.round(x0 + 1 + i * s + (s - wide) / 2), i) }
  px(a, 0, b - a, 14, DARK)
  if (id === 'brick' || id === 'ivy') {
    px(x0, 1, w, 4, '#5a3626'); px(x0, 1, w, 1, '#7a4a34')
    px(x0, 6, w, 7, '#b0604a')
    for (let j = 0; j < 7; j += 3) { px(x0, 6 + j, w, 1, '#8f4a38'); for (let i = x0 + (j % 2 ? 4 : 0); i < b - 2; i += 8) px(i, 6 + j, 1, 3, '#8f4a38') }
    px(x0, 6, w, 1, 'rgba(255,210,180,0.3)')
    if (id === 'ivy') for (let x = x0, i = 0; x < b - 8; x += 6 + (i % 4), i++) {
      const top = (i * 5) % 4; const h = 10 - top + (i % 3)
      px(x, 1 + top, 7, h, LEAF.d); px(x, 1 + top, 6, h - 1, LEAF.c); px(x + 1, 1 + top, 3, 1, LEAF.l); px(x + 3, 4 + top, 2, 1, LEAF.m); px(x + 1, 7 + top, 2, 1, LEAF.m)
      if (i % 3 === 1) { px(x + 2, 5 + top, 2, 2, '#fff6dc'); px(x + 2, 5 + top, 1, 1, '#ffffff') }
    }
    for (let x = a + 3, i = 0; x < b - 13; x += 13, i++) bush(px, x, i, id === 'ivy' ? ['#fff6dc', '#b79cff'] : FLOWERS)
    return
  }
  const [[r, rl, rd], [c, l, d]] = COLOURS[id]
  px(x0, 1, w, 4, r); px(x0, 1, w, 1, rl); px(x0, 4, w, 1, rd)
  px(x0, 6, w, 7, c); px(x0, 6, w, 1, l); px(x0, 12, w, 1, d)
  if (id === 'white') {
    for (const y of [8, 10]) px(x0, y, w, 1, '#d9d0c0')
    every(38, 30, (x, i) => { trough(px, x, 30, ['#5f7f98', '#8fb0c6', '#3f5a70']); for (let k = 0; k < 9; k++) { const h = 5 + ((k + i) % 3); px(x + 2 + k * 3, 15 - h, 1, h, LEAF.c); px(x + 2 + k * 3, 14 - h, 1, 4, '#9a7ad8'); px(x + 3 + k * 3, 15 - h, 1, 2, '#c4aef0') } })
  }
  if (id === 'timber') {
    px(x0, 6, w, 1, C.woodD); px(x0, 12, w, 1, C.woodD)
    for (let x = x0, i = 0; x < b - 3; x += 12, i++) { px(x, 6, 2, 7, C.woodD); px(x, 6, 1, 7, C.wood); if (x + 12 < b) for (let k = 0; k < 5; k++) px(x + (i % 2 ? 9 - k * 1.6 : 3 + k * 1.6), 7 + k, 2, 1, C.woodD) }
    every(40, 28, (x) => { trough(px, x, 28, [C.wood, C.woodL, C.woodD]); for (let k = 0; k < 6; k++) { px(x + 1 + k * 4, 10 - (k % 2), 5, 6, C.line); px(x + 2 + k * 4, 11 - (k % 2), 3, 4, LEAF.c); px(x + 2 + k * 4, 11 - (k % 2), 3, 2, '#d8453c'); px(x + 2 + k * 4, 11 - (k % 2), 1, 1, '#ff9a8a') } })
  }
  if (id === 'stone') {
    for (let x = x0 + 4, i = 0; x < b - 3; x += 10 + (i % 3) * 2, i++) { px(x, 6, 1, 3, d); px(x + 5, 9, 1, 3, d); px(x + 2, 7, 3, 1, l) }
    px(x0, 9, w, 1, d)
    for (let x = x0 + 3; x < b - 3; x += 14) px(x, 1, 1, 4, rd)
    for (let x = a + 3, i = 0; x < b - 13; x += 13, i++) bush(px, x, i, i % 3 === 1 ? ['#fff6dc', '#f7a9c6'] : null, 2)
  }
  if (id === 'neon') {
    px(x0, 2, w, 1, dull(NEON[0])); px(x0, 9, w, 1, dull(NEON[1]))
    for (let x = x0 + 8; x < b - 3; x += 16) { px(x, 6, 1, 7, d); px(x + 1, 6, 1, 7, l) }
    every(32, 18, (x) => { trough(px, x, 18, ['#3a3752', '#6a6590', '#24223a']); for (let k = 0; k < 5; k++) { const h = 7 - Math.abs(k - 2); px(x + 2 + k * 3, 15 - h, 2, h, LEAF.d); px(x + 2 + k * 3, 15 - h, 1, h - 1, k % 2 ? LEAF.c : LEAF.m) } })
  }
  if (id === 'glass') {
    for (let x = x0; x < b - 2; x += 18) { const n = Math.min(17, b - 1 - x); px(x, 6, n, 7, '#7fb8cc'); px(x, 6, n, 1, '#c4e8f0'); for (let k = 0; k < 5 && n > 12; k++) { px(x + 8 - k, 7 + k, 2, 1, '#d8f4fa'); px(x + 12 - k, 7 + k, 1, 1, '#b4dfea') } px(x + 17, 5, 1, 8, rd) }
    px(b - 2, 5, 1, 8, rd)
    every(36, 24, (x) => { trough(px, x, 24, ['#dfe5ea', '#ffffff', '#a4b0ba']); for (let k = 0; k < 10; k++) { const h = 3 + ((k * 7) % 5); px(x + 2 + k * 2, 15 - h, 1, h, k % 3 ? LEAF.c : LEAF.d); if (k % 3 === 1) px(x + 2 + k * 2, 14 - h, 1, 1, LEAF.l) } })
  }
  if (id === 'gold') {
    for (let x = x0 + 2; x < b - 12; x += 14) { px(x, 7, 11, 5, r); px(x, 7, 11, 1, rl); px(x, 11, 11, 1, rd); px(x + 1, 8, 9, 3, c); px(x + 4, 8, 3, 3, r); px(x + 5, 8, 1, 1, rl) }
    for (let x = x0 + 1; x < b - 2; x += 4) { px(x, 3, 2, 1, rd) }
    every(26, 10, (x) => ball(px, x, [r, rl, rd]))
  }
}

const fronts = new Map<string, { img: HTMLCanvasElement; x: number; y: number }>()
export function makeHouseFront(id: HouseFront, tier: number): { img: HTMLCanvasElement; x: number; y: number } {
  const key = `${id} ${tier}`
  let f = fronts.get(key)
  if (!f) {
    const { x, w } = outside(tier)
    fronts.set(key, (f = { x, y: DOOR.y - 4, img: paint(w, 21, (px) => { part(px, id, 0, DOOR.x - x - 16); part(px, id, DOOR.x - x + 16, w) }) }))
  }
  return f
}

/* ---------- At night ---------- */

/** Pixels of the light, in the world; painted once, drawn weaker at dusk. */
const lights = new Map<string, HTMLCanvasElement | null>()
function lightsOf(id: HouseFront, tier: number): HTMLCanvasElement | null {
  const key = `${id} ${tier}`
  let img = lights.get(key)
  if (img !== undefined) return img
  const { x, w, h } = outside(tier)
  const low = 3 + h - 12
  const doorL = DOOR.x - x - 16 + 3
  const doorR = DOOR.x - x + 16 + 3
  img = !['neon', 'glass', 'timber', 'gold'].includes(id) ? null : paint(w + 6, h + 20, (px, g) => {
    const soft = (a: number, fn: () => void) => { g.globalAlpha = a; fn(); g.globalAlpha = 1 }
    const line = (a: number, b: number, len: number, c: string, down = false) => {
      const bar = (k: number) => (down ? px(a - k, b, 1 + k * 2, len, c) : px(a, b - k, len, 1 + k * 2, c))
      soft(0.18, () => bar(3)); soft(0.3, () => bar(1)); bar(0)
      soft(0.55, () => (down ? px(a, b, 1, len, '#ffffff') : px(a, b, len, 1, '#ffffff')))
    }
    if (id === 'neon') {
      line(6, 5, w - 6, NEON[0]); line(6, 7, w - 6, NEON[1])
      for (const a of [6, w - 1]) line(a, 10, h - 21, NEON[0], true)
      for (const [a, b] of [[4, doorL], [doorR + 1, w + 2]]) { line(a, low + 2, b - a - 1, NEON[0]); line(a, low + 9, b - a - 1, NEON[1]) }
    }
    if (id === 'glass') for (const [a, b] of [[4, doorL], [doorR + 1, w + 2]]) {
      soft(0.75, () => { for (let k = a; k < b - 2; k += 18) px(k, low + 6, Math.min(17, b - 1 - k), 7, '#ffdf94') })
      soft(0.6, () => { for (let k = a; k < b - 2; k += 18) px(k, low + 6, Math.min(17, b - 1 - k), 2, '#fff6d0') })
      soft(0.22, () => px(a, low + 13, b - a - 1, 6, '#ffdf94'))
    }
    // A lantern on both sides of the door
    if (id === 'timber' || id === 'gold') for (const a of [doorL - 7, doorR + 3]) {
      soft(0.25, () => { px(a - 3, low + 2, 10, 10, '#ffd070'); px(a - 1, low, 6, 14, '#ffd070') })
      px(a, low + 4, 4, 5, '#ffe49a'); px(a + 1, low + 5, 2, 3, '#ffffff')
    }
  })
  lights.set(key, img)
  return img
}

export function drawHouseLights(g: G, id: HouseFront, tier: number, dark: number): void {
  if (dark <= 0) return
  const img = lightsOf(id, tier)
  if (!img) return
  const { x, y } = outside(tier)
  g.save()
  g.globalAlpha = Math.min(1, dark) * 0.85
  g.drawImage(img, x - 3, y - 3)
  g.restore()
}

export function houseLamps(id: HouseFront, tier: number, dark: number): Lamp[] {
  if (dark <= 0 || !lightsOf(id, tier)) return []
  const { x, y, w, h } = outside(tier)
  if (id === 'timber' || id === 'gold') return [-22, 22].map((d) => ({ x: DOOR.x + d, y: DOOR.y + 4, r: 34, a: 0.6 }))
  const out: Lamp[] = []
  const n = Math.round(w / 64)
  for (let i = 0; i < n; i++) {
    const at = Math.round(x + ((i + 0.5) * w) / n)
    out.push({ x: at, y: DOOR.y + 6, r: 40, a: id === 'glass' ? 0.55 : 0.4 })
    if (id === 'neon') out.push({ x: at, y: y + 3, r: 40, a: 0.4 })
  }
  if (id === 'neon') for (let k = 40; k < h - 20; k += 56) for (const at of [x + 3, x + w - 3]) out.push({ x: at, y: y + k, r: 36, a: 0.35 })
  return out
}

/** Every look for every building, for tests and for the shop's pictures. */
export const HOUSE_TIERS = BUILDINGS.map((_, i) => i)

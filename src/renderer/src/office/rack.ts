/** The network rack: how large it is, what each port of its switches does, and how it looks in the office and up close. */
import type { Live, OfficeState, Placed } from '../../../shared/office'
import { C, paint, type Px } from '../room/art'

type G = CanvasRenderingContext2D

/** `at`: from how many connected people on, with you and Claude. `hubs`: its switches; the first rack's has five ports, the others' eight. */
export const RACKS = [
  { name: 'Router and small switch', at: 0, hubs: 1, grown: '' },
  { name: 'Half-height rack', at: 4, hubs: 1, grown: 'The network got a rack of its own' },
  { name: 'Full rack', at: 9, hubs: 2, grown: 'The network rack grew: a second switch and a patch panel' },
  { name: 'Large rack', at: 15, hubs: 3, grown: 'The network rack grew: three switches and a battery' }
] as const
export const portsIn = (step: number): number => (step ? 8 : 5)

/** How many desks are connected, and how many of those are somebody's. Claude's cable comes with the switch. */
export function connected(s: OfficeState): { cables: number; people: number } {
  const n = s.network
  const list = n.router && n.switch ? s.items.filter((p) => p.item === 'manager' || (p.item === 'desk' && n.wired.includes(p.id))) : []
  return { cables: list.length, people: list.filter(taken).length }
}
const taken = (p: Placed): boolean => p.item === 'manager' || !!p.worker

/** The most there were at once since the office was opened: a desk that's only being moved doesn't make the rack smaller. */
const most = new Map<string, { cables: number; people: number }>()

/** Which of RACKS the studio has: by the people who are connected, or more when empty desks need the ports. */
export function rackOf(s: OfficeState): number {
  const key = `${s.id} ${s.founded}`
  const now = connected(s)
  const had = most.get(key)
  const desks = s.items.filter((p) => p.item === 'desk' || p.item === 'manager')
  const cables = Math.max(now.cables, Math.min(had?.cables ?? 0, desks.length))
  const people = Math.max(now.people, Math.min(had?.people ?? 0, desks.filter(taken).length))
  most.set(key, { cables, people })
  const fits = RACKS.findIndex((r, i) => cables <= r.hubs * portsIn(i))
  return Math.max(RACKS.findLastIndex((r) => people >= r.at), fits < 0 ? RACKS.length - 1 : fits)
}

/* ---------- What the ports do ---------- */

/**
 * free: nothing plugged in. quiet: a desk nobody works at right now. work: at work, but nothing goes on that's known.
 * net: something goes over the network. machine: only the computer itself is used.
 */
export type Use = 'free' | 'quiet' | 'work' | 'net' | 'machine'

const LOCAL = new Set<Live['doing']>(['write', 'run', 'read', 'search', 'look', 'tool'])

/** `online`: the network is in use, also by the tokens to and from Claude. */
export function useOf(l: Live, online: boolean): Use {
  if (!l.working) return 'quiet'
  // Nothing runs before they have their answer.
  if (l.asking) return 'work'
  if (online) return 'net'
  return l.waiting && LOCAL.has(l.doing) ? 'machine' : 'work'
}

/** What the office's picture of the rack needs to know. */
export interface Net {
  router: boolean
  switch: boolean
  /** Which of RACKS. */
  step: number
  /** One for each cable, in the order of the ports. */
  ports: Use[]
}

/** The light of a port at a moment: its colour, or null for off. Without motion, all of them stay as they are. */
export function lightOf(u: Use, t: number, n: number, still: boolean): string | null {
  switch (u) {
    case 'free': return null
    case 'quiet': return '#3f7f62'
    case 'work': return '#6df0a8'
    // Quick and uneven, like packets
    case 'net': return still || Math.floor(t * 6 + n * 2.3) % 3 ? '#a8ffe0' : '#1f4a3c'
    // Slow and even
    case 'machine': return still || (t * 0.7 + n * 0.17) % 1 < 0.6 ? '#ffc94a' : '#6b5220'
  }
}

/* ---------- In the office ---------- */

const box = (px: Px, x: number, y: number, w: number, h: number, [c, l, d]: readonly [string, string, string]): void => {
  px(x, y, w, h, c); px(x, y, w, 1, l); px(x, y + h - 1, w, 1, d); px(x + w - 1, y + 1, 1, h - 2, d)
}
const FRAME = ['#3a3e4a', '#686e80', '#22252e'] as const
const HUB = ['#2f5f8a', '#5b8fbf', '#1f4364'] as const
const TIES = ['#3f6ea8', '#c9a23a', '#5a9a52', '#b0504a']
/** Where each switch is, from the top of the picture. The router stands on top of all of them. */
const HUB_AT = [[6], [9], [9, 18], [9, 18, 27]]

/** The rack in the office at each step, without its lights. It gets higher, and stays on its one tile. */
export const RACK_ART: { w: number; h: number; up: number; draw: (px: Px) => void }[] = [
  { w: 15, h: 24, up: 1, draw: (px) => {
    // A small table with everything on it
    px(2, 14, 2, 10, C.woodD); px(11, 14, 2, 10, C.woodD)
    box(px, 0, 12, 15, 4, [C.woodM, C.woodL, C.wood])
    box(px, 3, 19, 9, 3, [C.woodM, C.woodL, C.wood])
    // The switch in its box, until it's set up
    box(px, 1, 5, 13, 7, ['#c49a62', '#e0bd86', '#94703f']); px(6, 5, 3, 7, '#e8d3a4')
  } },
  { w: 15, h: 34, up: 1, draw: (px) => { cabinet(px, 34); ties(px, 20); drawer(px, 28) } },
  { w: 15, h: 46, up: 1, draw: (px) => { cabinet(px, 46); ties(px, 28); patch(px, 35); drawer(px, 40) } },
  { w: 15, h: 60, up: 1, draw: (px) => {
    cabinet(px, 60); ties(px, 37); patch(px, 44)
    // The battery
    box(px, 1, 48, 13, 10, ['#23262f', '#4a4f5e', '#15171f']); px(3, 50, 6, 4, '#0d1a16')
    for (let i = 0; i < 4; i++) px(3 + i * 2, 56, 1, 1, '#4a4f5e')
  } }
]
function cabinet(px: Px, h: number): void { box(px, 0, 5, 15, h - 5, FRAME); px(1, 8, 13, h - 10, '#15171f') }
/** Loose ends, neatly tied */
function ties(px: Px, y: number): void { for (const [i, c] of TIES.entries()) { px(3 + i * 3, y, 1, 4 + (i % 2), c); px(3, y + 2 + (i % 2), 10, 1, i % 2 ? c : '#565b6d') } }
function drawer(px: Px, y: number): void { px(1, y, 13, 4, '#2b2e38'); px(2, y + 1, 5, 1, '#565b6d'); px(2, y + 3, 5, 1, '#565b6d'); px(11, y + 1, 2, 2, '#4a4f5e') }
function patch(px: Px, y: number): void { px(1, y, 13, 3, '#565b6d'); for (let i = 0; i < 6; i++) px(2 + i * 2, y + 1, 1, 1, '#15171f') }

/** The router, the switches and their lights, over the picture whose corner is at (x, y). */
export function drawRack(g: G, x: number, y: number, net: Net, t: number, still: boolean): void {
  const r = (dx: number, dy: number, w: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(x + dx, y + dy, w, h) }
  const { router, step, ports } = net
  if (router) {
    for (const dx of [2, 11]) { r(dx, -6, 2, 7, C.line); r(dx, -6, 1, 6, '#5a5e6a') }
    r(1, 0, 13, 5, C.line); r(2, 1, 11, 3, '#e8ecf0'); r(2, 3, 11, 1, '#b7c0ca'); r(3, 2, 1, 1, '#4cb782')
    const c = lightOf(ports.includes('net') ? 'net' : 'work', t, 0, still)!
    for (let i = 0; i < 3; i++) r(5 + i * 2, 2, 1, 1, i ? c : '#5fe39a')
  }
  if (!net.switch) return
  if (!step) r(1, 5, 13, 7, '#2a2d37')
  HUB_AT[step].forEach((hy, h) => {
    r(2, hy, 11, step ? 8 : 6, HUB[0]); r(2, hy, 11, 1, HUB[1])
    for (let i = 0; i < portsIn(step); i++) {
      const u = ports[h * 8 + i] ?? 'free'
      const c = lightOf(u, t, h * 8 + i, still)
      // A light over each socket, and in the racks two rows of them
      const px = step ? 3 + (i % 4) * 3 - (i % 4 > 2 ? 1 : 0) : 3 + i * 2
      const py = hy + 2 + (step ? Math.floor(i / 4) * 3 : 0)
      r(px, py + 1, step ? 2 : 1, 1, '#10141c')
      if (c) r(px, py, 1, 1, c)
    }
  })
  if (step === 3) r(3, 51, 5, 1, '#5fe39a')
}

/* ---------- Up close ---------- */

/** One port of a switch in the close-up: whose cable is in it, and its place there. */
export interface Socket { color: string | null; use: Use }
export interface Cell { x: number; y: number; w: number; h: number }

export const CLOSE_W = 160
const CELL = 18
const CELL_H = 32
type Unit = { kind: 'router' | 'hub' | 'patch' | 'drawer' | 'power' | 'battery' | 'floor'; y: number; h: number }

/** What's in the rack from top to bottom, and where its ports are. There's a switch more when the ports don't suffice. */
export function planOf(step: number, used: number): { h: number; hubs: number; units: Unit[]; cells: Cell[]; router: Cell } {
  const per = portsIn(step)
  const hubs = Math.max(RACKS[step].hubs, Math.ceil(used / per))
  const kinds: [Unit['kind'], number][] = [['router', 40]]
  for (let i = 0; i < hubs; i++) {
    if (step > 1 && i % 2 === 0) kinds.push(['patch', 11])
    kinds.push(['hub', 50])
  }
  if (step === 1) kinds.push(['drawer', 17])
  if (step > 1) kinds.push(['power', 13])
  if (step === 3) kinds.push(['battery', 31])
  kinds.push(['floor', step ? 7 : 12])
  let y = 0
  const units = kinds.map(([kind, h]) => { const u = { kind, y, h }; y += h; return u })
  const left = (CLOSE_W - per * CELL) / 2
  const cells = units.filter((u) => u.kind === 'hub').flatMap((u) => Array.from({ length: per }, (_, i) => ({ x: left + i * CELL, y: u.y + 2, w: CELL, h: CELL_H })))
  return { h: y, hubs, units, cells, router: { x: 28, y: 12, w: 104, h: 26 } }
}

/** What a light means, as a shape as well: 5 by 7. */
const SIGNS: Record<Use, string[]> = {
  free: [],
  quiet: ['.....', '####.', '...#.', '..#..', '.#...', '####.', '.....'],
  work: ['.....', '.....', '.....', '#.#.#', '.....', '.....', '.....'],
  net: ['..#..', '.###.', '#.#.#', '..#..', '#.#.#', '.###.', '..#..'],
  machine: ['.....', '#####', '#...#', '#...#', '#####', '..#..', '.###.']
}
export const SIGN_COLOR: Record<Use, string> = { free: '#8aa0b8', quiet: '#9fb4c8', work: '#6df0a8', net: '#a8ffe0', machine: '#ffc94a' }
const sign = (px: Px, u: Use, x: number, y: number): void => SIGNS[u].forEach((row, j) => { for (let i = 0; i < 5; i++) if (row[i] === '#') px(x + i, y + j, 1, 1, SIGN_COLOR[u]) })
/** A sign with its light on a piece of the switch, for the explanation below the rack. */
export const signPic = (u: Use): HTMLCanvasElement => paint(16, 11, (px) => {
  box(px, 0, 0, 16, 11, HUB)
  light(px, 2, 4, lightOf(u, 0, 0, true))
  sign(px, u, 8, 2)
})

const light = (px: Px, x: number, y: number, c: string | null): void => { px(x - 1, y - 1, 5, 5, '#10202f'); px(x, y, 3, 3, c ?? '#24394d'); if (c) px(x, y, 1, 1, '#ffffff') }

const NUMBERS: string[][] = ['### #.# #.# #.# ###', '.#. ##. .#. .#. ###', '### ..# ### #.. ###', '### ..# ### ..# ###', '#.# #.# ### ..# ..#', '### #.. ### ..# ###', '### #.. ### #.# ###', '### ..# ..# .#. .#.', '### #.# ### #.# ###', '### #.# ### ..# ###'].map((d) => d.split(' '))
function number(px: Px, n: number, x: number, y: number, c: string): void {
  const s = String(n)
  ;[...s].forEach((d, k) => NUMBERS[+d].forEach((row, j) => { for (let i = 0; i < 3; i++) if (row[i] === '#') px(x - s.length * 2 + k * 4 + 1 + i, y + j, 1, 1, c) }))
}

const shade = (hex: string, k: number): string => `rgb(${[1, 3, 5].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k)))).join()})`

/** Everything that stands still. */
export function closeUp(step: number, net: Pick<Net, 'router' | 'switch'>, sockets: Socket[]): HTMLCanvasElement {
  const plan = planOf(step, sockets.length)
  const W = CLOSE_W
  return paint(W, plan.h, (px) => {
    if (step) {
      box(px, 0, 26, W, plan.h - 29, FRAME)
      px(8, 34, W - 16, plan.h - 41, '#15171f')
      // Rails with a hole for every screw
      for (const x of [2, W - 6]) { px(x, 34, 4, plan.h - 41, '#565b6d'); for (let y = 37; y < plan.h - 10; y += 5) px(x + 1, y, 2, 2, '#15171f') }
      for (const x of [10, W - 26]) px(x, plan.h - 3, 16, 3, '#15171f')
    } else {
      // A board on the wall
      box(px, 6, 28, W - 12, plan.h - 32, [C.woodM, C.woodL, C.woodD])
      for (let y = 38; y < plan.h - 14; y += 12) { px(10, y, W - 20, 1, C.wood); px(30 + ((y * 7) % 60), y + 5, 26, 1, C.woodL) }
      for (const x of [10, W - 13]) for (const y of [32, plan.h - 10]) { px(x, y, 3, 3, C.line); px(x, y, 2, 2, '#d5dce3') }
    }
    let hub = 0
    for (const u of plan.units) {
      const y = u.y
      if (u.kind === 'router') drawRouter(px, net.router, step)
      else if (u.kind === 'hub') { drawHub(px, y, hub, step, net.switch, plan.cells, sockets); hub++ }
      else if (u.kind === 'patch') {
        box(px, 8, y, W - 16, 9, ['#8a92a5', '#c4c9d4', '#5c6172'])
        for (let i = 0; i < 16; i++) { px(13 + i * 8 + (i > 7 ? 6 : 0), y + 2, 6, 5, '#23262f'); px(14 + i * 8 + (i > 7 ? 6 : 0), y + 5, 4, 1, '#c9a23a') }
      } else if (u.kind === 'drawer') {
        box(px, 8, y + 1, W - 16, 14, ['#4a4f5e', '#686e80', '#2b2e38'])
        px(W / 2 - 14, y + 6, 28, 3, '#22252e'); px(W / 2 - 14, y + 6, 28, 1, '#8a92a5')
      } else if (u.kind === 'power') {
        box(px, 8, y + 1, W - 16, 10, ['#e0dcd2', '#ffffff', '#a8a294'])
        for (let i = 0; i < 6; i++) { px(34 + i * 18, y + 3, 8, 6, '#6b665c'); px(36 + i * 18, y + 5, 1, 2, '#1c1e27'); px(39 + i * 18, y + 5, 1, 2, '#1c1e27') }
        px(14, y + 3, 9, 6, '#a3302a'); px(14, y + 3, 9, 2, '#e5534b')
      } else if (u.kind === 'battery') {
        box(px, 8, y + 1, W - 16, 28, ['#2b2e38', '#565b6d', '#15171f'])
        px(16, y + 6, 40, 17, '#0d1a16'); px(16, y + 6, 40, 1, '#050a09')
        // Plugged in, on its little screen
        px(21, y + 11, 13, 7, '#5fe39a'); px(22, y + 12, 11, 5, '#0d1a16'); px(34, y + 13, 1, 3, '#5fe39a'); px(23, y + 13, 9, 3, '#5fe39a')
        px(43, y + 9, 3, 5, '#5fe39a'); px(41, y + 13, 5, 1, '#5fe39a'); px(41, y + 13, 2, 6, '#5fe39a')
        for (let i = 0; i < 10; i++) px(72 + i * 7, y + 7, 3, 15, '#15171f')
      }
    }
  })
}

function drawRouter(px: Px, there: boolean, step: number): void {
  const y = 12
  if (!there) { if (step) return; for (const x of [40, 116]) px(x, 32, 4, 3, C.woodD); return }
  for (const x of [34, 122]) { px(x - 1, 0, 6, 18, C.line); px(x, 1, 4, 17, '#4a4e5a'); px(x, 1, 1, 17, '#7a8090') }
  px(27, y - 1, 106, 28, C.line)
  box(px, 28, y, 104, 26, ['#e8ecf0', '#ffffff', '#a9b3be'])
  px(28, y + 17, 104, 8, '#cbd3db'); px(36, y + 19, 30, 1, '#a9b3be'); px(36, y + 21, 30, 1, '#a9b3be'); px(36, y + 23, 30, 1, '#a9b3be')
  // The house with the world outside
  px(118, y + 5, 7, 7, '#5b79ae'); px(119, y + 4, 5, 9, '#5b79ae'); px(121, y + 4, 1, 9, '#e8ecf0'); px(118, y + 8, 7, 1, '#e8ecf0')
}

function drawHub(px: Px, y: number, hub: number, step: number, there: boolean, cells: Cell[], sockets: Socket[]): void {
  const per = portsIn(step)
  const x = cells[0].x - (step ? 0 : 6)
  const w = per * CELL + (step ? 0 : 12)
  if (!there) return
  if (!step) px(x - 1, y - 1, w + 2, 37, C.line)
  box(px, x, y, w, 35, HUB)
  if (step) {
    box(px, 8, y + 36, CLOSE_W - 16, 13, ['#23262f', '#3a3e4a', '#0f1016'])
    px(8, y + 38, 3, 9, '#0a0b0f'); px(CLOSE_W - 11, y + 38, 3, 9, '#0a0b0f')
  }
  for (let i = 0; i < per; i++) {
    const c = cells[hub * per + i]
    number(px, hub * per + i + 1, c.x + 9, c.y + 1, '#d8ebfb')
    // The socket, with its contacts
    px(c.x + 3, c.y + 17, 12, 12, '#17324a'); px(c.x + 3, c.y + 17, 12, 1, '#8fb8dc'); px(c.x + 4, c.y + 18, 10, 10, '#0b1016'); px(c.x + 6, c.y + 28, 6, 1, '#0b1016')
    for (let k = 0; k < 4; k++) px(c.x + 5 + k * 2 + (k > 1 ? 1 : 0), c.y + 18, 1, 2, '#c9a23a')
  }
  // The cables: those further out turn off higher up, so none of them cross
  const half = per / 2
  for (let i = 0; i < per; i++) {
    const c = cells[hub * per + i]
    const color = sockets[hub * per + i]?.color
    if (!color) continue
    const [lit, dark] = [shade(color, 1.3), shade(color, 0.6)]
    px(c.x + 5, c.y + 20, 8, 9, '#c8d4de'); px(c.x + 5, c.y + 20, 8, 1, '#ffffff'); px(c.x + 8, c.y + 21, 2, 4, '#8a98a6')
    const down = c.y + 27
    if (!step) {
      // Straight down to the skirting board, and behind it
      px(c.x + 7, down, 4, y + 54 - down, dark); px(c.x + 7, down, 3, y + 54 - down, color); px(c.x + 7, down, 1, y + 54 - down, lit)
      continue
    }
    const left = i < half
    const lane = y + 38 + (left ? i : per - 1 - i) * 2.5
    const at = Math.round(lane)
    px(c.x + 7, down, 4, at - down + 2, dark); px(c.x + 7, down, 3, at - down + 2, color); px(c.x + 7, down, 1, at - down + 2, lit)
    const from = left ? 9 : c.x + 7
    const to = left ? c.x + 10 : CLOSE_W - 9
    px(from, at + 2, to - from, 1, dark); px(from, at, to - from, 2, color); px(from, at, to - from, 1, lit)
  }
  if (step) for (const k of [2, 4, 6]) { px(8 + k * CELL - 1, y + 36, 3, 13, '#565b6d'); px(8 + k * CELL - 1, y + 36, 1, 13, '#8a92a5') }
}

/** What changes all the time: the lights. */
export function drawLights(g: G, step: number, net: Pick<Net, 'router' | 'switch'>, sockets: Socket[], t: number, still: boolean): void {
  const px: Px = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h) }
  const plan = planOf(step, sockets.length)
  if (net.router) {
    const busy = sockets.some((s) => s.use === 'net')
    for (let i = 0; i < 4; i++) light(px, 38 + i * 9, 18, i < 2 ? '#6df0a8' : lightOf(busy ? 'net' : 'quiet', t, i, still))
  }
  if (!net.switch) return
  plan.cells.forEach((c, i) => {
    const use = sockets[i]?.use ?? 'free'
    light(px, c.x + (use === 'free' ? 8 : 4), c.y + 11, lightOf(use, t, i, still))
    sign(px, use, c.x + 10, c.y + 9)
  })
}

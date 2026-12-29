/** The network rack: how large it is, what each port of its switches does, and how it looks in the office and up close. */
import type { Live, OfficeState, Placed } from '../../../shared/office'
import { NET_NAMES, type NetLevel, type NetworkState } from '../../../shared/network'
import type { Port as Listening, PortList } from '../../../shared/ports'
import { C, paint, type Px } from '../room/art'

type G = CanvasRenderingContext2D

/** `at`: from how many connected people on, with you and Claude. `hubs`: its switches; the first rack's has five ports, the others' eight. */
export const RACKS = [
  { name: 'Router and small switch', at: 0, hubs: 1, grown: '' },
  { name: 'Half-height rack', at: 4, hubs: 1, grown: 'The network got a rack of its own' },
  { name: 'Full rack', at: 9, hubs: 2, grown: 'The network rack grew: a second switch and a patch panel' },
  { name: 'Large rack', at: 15, hubs: 3, grown: 'The network rack grew: a third switch' }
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

/* ---------- The firewall, the router and the UPS ---------- */

/** The devices one can open, by the name a panel goes by. From the top of the rack to the bottom. */
export type Device = 'router' | 'firewall' | 'ups'
export const DEVICES: readonly Device[] = ['router', 'firewall', 'ups']
export const DEVICE_NAMES: Record<Device, string> = { router: 'Router', firewall: 'Firewall', ups: 'UPS' }

/**
 * Who gets in at a port. self: only this computer. closed: it listens to the network, and the firewall keeps others out.
 * unknown: that can't be told, which isn't "closed". open: other devices can reach it.
 */
export type Door = 'open' | 'unknown' | 'closed' | 'self'
/** In the order of the firewall's four fields. */
export const DOORS: readonly Door[] = ['open', 'unknown', 'closed', 'self']
export const DOOR_WORDS: Record<Door, string> = { open: 'Others can reach it', unknown: 'Can’t be told', closed: 'Kept out by the firewall', self: 'Only this computer' }
export const doorOf = (p: Listening): Door => (p.reach === 'self' ? 'self' : p.firewall?.verdict ?? 'unknown')
export const doorsOf = (l: PortList): Record<Door, number> => {
  const n = { open: 0, unknown: 0, closed: 0, self: 0 }
  for (const p of l.ports) n[doorOf(p)]++
  return n
}

/** What the devices show. Null: not looked yet, and then they show nothing rather than guess. */
export interface Known { ports: PortList | null; rule: Pick<NetworkState, 'level' | 'partly' | 'trouble'> | null }
/** The ports are this computer's, a rule is one studio's. Kept here for the office's picture as well. */
let ports: PortList | null = null
const rules = new Map<string, NetworkState>()
export const tellPorts = (l: PortList): void => { ports = l }
export const tellRule = (s: NetworkState): void => { rules.set(s.office, s) }
export const knownOf = (office: string): Known => ({ ports, rule: rules.get(office) ?? null })
/** For the office's picture: what was seen some time ago may not be true any more. */
export const lately = (k: Known): Known => (k.ports && Date.now() - k.ports.at > 600_000 ? { ...k, ports: null } : k)
/** The rule is set, but doesn't hold everywhere yet, or not at all. */
export const wavers = (r: Known['rule']): boolean => !!r && r.level !== 'all' && (!!r.trouble || r.partly.length > 0)

/** What a device shows, in one or two sentences. */
export function deviceSays(d: Device, { ports: l, rule }: Known): string {
  if (d === 'ups') return 'Only for the office. It shows nothing about your computer’s power and doesn’t protect it.'
  if (d === 'router') return !rule ? 'Not read yet.' : `The team may reach: ${NET_NAMES[rule.level]}.${!wavers(rule) ? '' : rule.trouble ? ' This rule has a problem right now.' : ' Only part of the rule counts yet.'}`
  if (!l) return 'Not looked yet.'
  const n = doorsOf(l)
  return l.ports.length ? `${DOORS.map((k) => `${DOOR_WORDS[k]}: ${n[k]}`).join('. ')}.` : 'Nothing listens on this computer.'
}

/** What the office's picture of the rack needs to know. */
export interface Net {
  router: boolean
  switch: boolean
  /** Which of RACKS. */
  step: number
  /** One for each cable, in the order of the ports. */
  ports: Use[]
  /** What the firewall and the router show. */
  known?: Known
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
const HUB_AT = [[10], [12], [12, 21], [12, 21, 30]]
/** The firewall's upper edge, under the router. The UPS stands at the very bottom. */
const WALL_AT = [6, 7, 7, 7]
const WALL = ['#8a4636', '#b8674f', '#5e2c22'] as const
const POWER = ['#23262f', '#4a4f5e', '#15171f'] as const

/** The rack in the office at each step, without its lights. It gets higher, and stays on its one tile. */
export const RACK_ART: { w: number; h: number; up: number; draw: (px: Px) => void }[] = [
  { w: 15, h: 31, up: 1, draw: (px) => {
    // A small table with everything on it, and the UPS below
    px(1, 18, 2, 13, C.woodD); px(12, 18, 2, 13, C.woodD)
    box(px, 0, 16, 15, 4, [C.woodM, C.woodL, C.wood])
    wall(px, 6)
    // The switch in its box, until it's set up
    box(px, 1, 10, 13, 6, ['#c49a62', '#e0bd86', '#94703f']); px(6, 10, 3, 6, '#e8d3a4')
    ups(px, 23)
  } },
  { w: 15, h: 37, up: 1, draw: (px) => { cabinet(px, 37); wall(px, 7); ties(px, 21); ups(px, 28) } },
  { w: 15, h: 50, up: 1, draw: (px) => { cabinet(px, 50); wall(px, 7); ties(px, 30); patch(px, 37); ups(px, 41) } },
  { w: 15, h: 60, up: 1, draw: (px) => { cabinet(px, 60); wall(px, 7); ties(px, 39); patch(px, 46); ups(px, 51) } }
]
/** The firewall, a course of bricks with a dark field for its lights */
function wall(px: Px, y: number): void { box(px, 1, y, 13, 4, WALL); px(1, y + 1, 13, 2, '#1a1216'); for (const x of [1, 13]) px(x, y + 1, 1, 2, WALL[0]) }
/** The UPS: a socket on its front and a button, but nothing that could be read as a charge */
function ups(px: Px, y: number): void { box(px, 2, y, 11, 7, POWER); px(4, y + 2, 4, 3, '#e8e2d4'); px(5, y + 3, 1, 1, '#1c1e27'); px(7, y + 3, 1, 1, '#1c1e27'); px(10, y + 2, 1, 1, '#d8ccff'); px(10, y + 4, 1, 1, '#4a4f5e') }
function cabinet(px: Px, h: number): void { box(px, 0, 5, 15, h - 5, FRAME); px(1, 8, 13, h - 10, '#15171f') }
/** Loose ends, neatly tied */
function ties(px: Px, y: number): void { for (const [i, c] of TIES.entries()) { px(3 + i * 3, y, 1, 4 + (i % 2), c); px(3, y + 2 + (i % 2), 10, 1, i % 2 ? c : '#565b6d') } }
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
  const { ports: list, rule } = net.known ?? {}
  if (router && rule && rule.level !== 'all') {
    // A barrier between the aerials: half across for the allowed sites, all the way for nobody
    const long = rule.level === 'none' ? 7 : 4
    for (let i = 0; i < long; i++) r(4 + i, -4, 1, 2, i % 2 ? '#fff6dc' : wavers(rule) ? '#8a7a72' : '#e5534b')
  }
  if (list) {
    // A light for each open door, then for each that can't be told, as far as there's room. Steady, whatever they are.
    const n = doorsOf(list)
    for (let i = 0; i < Math.min(5, n.open + n.unknown); i++) r(3 + i * 2, WALL_AT[step] + 1, 1, 2, DOOR_COLOR[i < n.open ? 'open' : 'unknown'])
    if (!(n.open + n.unknown)) r(3, WALL_AT[step] + 2, 9, 1, '#4f6f9a')
  }
  if (!net.switch) return
  if (!step) r(1, 10, 13, 6, '#2a2d37')
  HUB_AT[step].forEach((hy, h) => {
    r(2, hy, 11, step ? 8 : 5, HUB[0]); r(2, hy, 11, 1, HUB[1])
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
}

/* ---------- Up close ---------- */

/** One port of a switch in the close-up: whose cable is in it, and its place there. */
export interface Socket { color: string | null; use: Use }
export interface Cell { x: number; y: number; w: number; h: number }

export const CLOSE_W = 160
const CELL = 18
const CELL_H = 32
type Unit = { kind: 'router' | 'firewall' | 'hub' | 'patch' | 'drawer' | 'power' | 'ups' | 'floor'; y: number; h: number }

/** What's in the rack from top to bottom, and where its ports are. There's a switch more when the ports don't suffice. */
export function planOf(step: number, used: number): { h: number; hubs: number; units: Unit[]; cells: Cell[]; router: Cell; devices: Record<Device, Cell> } {
  const per = portsIn(step)
  const hubs = Math.max(RACKS[step].hubs, Math.ceil(used / per))
  const kinds: [Unit['kind'], number][] = [['router', 40], ['firewall', 30]]
  for (let i = 0; i < hubs; i++) {
    if (step > 1 && i % 2 === 0) kinds.push(['patch', 11])
    kinds.push(['hub', 50])
  }
  if (step === 1) kinds.push(['drawer', 17])
  if (step > 1) kinds.push(['power', 13])
  kinds.push(['ups', 36])
  kinds.push(['floor', step ? 7 : 12])
  let y = 0
  const units = kinds.map(([kind, h]) => { const u = { kind, y, h }; y += h; return u })
  const left = (CLOSE_W - per * CELL) / 2
  const cells = units.filter((u) => u.kind === 'hub').flatMap((u) => Array.from({ length: per }, (_, i) => ({ x: left + i * CELL, y: u.y + 2, w: CELL, h: CELL_H })))
  const router = { x: 28, y: 12, w: 104, h: 26 }
  const across = (kind: Unit['kind']): Cell => { const u = units.find((q) => q.kind === kind)!; return { x: 8, y: u.y + 1, w: CLOSE_W - 16, h: u.h - 3 } }
  return { h: y, hubs, units, cells, router, devices: { router, firewall: across('firewall'), ups: across('ups') } }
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

export const DOOR_COLOR: Record<Door, string> = { open: '#ffc94a', unknown: '#d3b8ff', closed: '#8ec2ff', self: '#6df0a8' }
/** Each state as a shape as well, 7 by 9: an open door with a way in, a question mark, a shut door in its frame, a house. */
const DOOR_SIGNS: Record<Door, string[]> = {
  open: ['#######', '#.....#', '#..#..#', '#.##...', '#######', '#.##...', '#..#..#', '#.....#', '#.....#'],
  unknown: ['.#####.', '##...##', '.....##', '....##.', '...##..', '...##..', '.......', '...##..', '...##..'],
  closed: ['#######', '#.....#', '#.###.#', '#.###.#', '#.###.#', '#.#.#.#', '#.###.#', '#.###.#', '#######'],
  self: ['...#...', '..###..', '.#####.', '#######', '.#####.', '.#...#.', '.#.#.#.', '.#.#.#.', '.#.#.#.']
}
/** The router's positions, 7 by 7: the globe, a list with ticks, and a circle with a line through it. */
const LEVEL_SIGNS: Record<NetLevel, string[]> = {
  all: ['..###..', '.#.#.#.', '#..#..#', '#######', '#..#..#', '.#.#.#.', '..###..'],
  sites: ['#.#####', '.......', '#.#####', '.......', '#.#####', '.......', '#.#####'],
  none: ['..###..', '.#...##', '#...#.#', '#..#..#', '#.#...#', '##...#.', '..###..']
}
const LEVEL_COLOR: Record<NetLevel, string> = { all: '#6df0a8', sites: '#ffc94a', none: '#ff8f86' }
const LEVELS: readonly NetLevel[] = ['all', 'sites', 'none']
const LEVEL_X = 84
const plot = (px: Px, rows: string[], x: number, y: number, c: string): void => rows.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === '#') px(x + i, y + j, 1, 1, c) })
/** For an explanation beside the firewall or the router. */
export const doorPic = (d: Door): HTMLCanvasElement => paint(11, 13, (px) => { px(0, 0, 11, 13, '#1a1216'); plot(px, DOOR_SIGNS[d], 2, 2, DOOR_COLOR[d]) })
export const levelPic = (l: NetLevel): HTMLCanvasElement => paint(11, 11, (px) => { px(0, 0, 11, 11, '#22252e'); plot(px, LEVEL_SIGNS[l], 2, 2, LEVEL_COLOR[l]) })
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
      } else if (u.kind === 'firewall') drawWall(px, y + 1)
      else if (u.kind === 'ups') drawUps(px, y + 1)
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
  // Three positions, what's on is lit in drawLights
  px(LEVEL_X - 2, y + 2, 43, 13, '#a9b3be'); px(LEVEL_X - 1, y + 3, 41, 11, '#22252e')
}

/** Each of the firewall's fields: where it begins. */
const FIELD_X = (i: number): number => 38 + i * 28
function drawWall(px: Px, y: number): void {
  box(px, 8, y, CLOSE_W - 16, 27, WALL)
  // Bricks, darker in the joints
  for (let j = 0; j < 5; j++) { px(9, y + 5 + j * 5, CLOSE_W - 18, 1, WALL[2]); for (let x = 16 + (j % 2) * 7; x < CLOSE_W - 10; x += 14) px(x, y + 1 + j * 5, 1, 4, WALL[2]) }
  for (let i = 0; i < 4; i++) { px(FIELD_X(i) - 1, y + 4, 26, 19, WALL[2]); px(FIELD_X(i), y + 5, 24, 17, '#1a1216') }
  px(12, y + 4, 22, 19, WALL[2]); px(13, y + 5, 20, 17, '#1a1216')
}

function drawUps(px: Px, y: number): void {
  box(px, 8, y, CLOSE_W - 16, 33, POWER)
  for (const x of [11, CLOSE_W - 13]) for (const dy of [3, 28]) px(x, y + dy, 2, 2, '#686e80')
  // Its name and a plug. No charge, no bar and no number: nothing here is measured.
  px(18, y + 7, 46, 19, '#0c0d12'); px(19, y + 8, 44, 17, '#2c2740')
  plot(px, ['.#..#.', '.#..#.', '######', '######', '.####.', '..##..', '..#...', '..####'], 24, y + 13, '#d8ccff')
  plot(px, ['#..#.###..###', '#..#.#..#.#..', '#..#.#..#.#..', '#..#.###..##.', '#..#.#......#', '#..#.#......#', '.##..#....##.'], 37, y + 13, '#d8ccff')
  // Slots for the air, and the button
  for (let i = 0; i < 8; i++) { px(73 + i * 6, y + 8, 3, 17, POWER[2]); px(73 + i * 6, y + 24, 3, 1, POWER[1]) }
  px(127, y + 10, 14, 13, POWER[2]); px(128, y + 11, 12, 11, '#3a3e4a'); px(128, y + 11, 12, 1, '#686e80')
  plot(px, ['..#..', '#.#.#', '#...#', '#...#', '.###.'], 132, y + 14, '#d8ccff')
}

/** The computer's own firewall as a piece of wall: whole when it's on, half when it's off in some networks, only its foot when it's off. */
function drawGuard(px: Px, y: number, state: PortList['firewall'] | null): void {
  if (!state) { px(21, y + 13, 4, 1, '#6a5a62'); return }
  if (state === 'unknown') { plot(px, DOOR_SIGNS.unknown, 19, y + 9, DOOR_COLOR.unknown); return }
  const all = state === 'on' ? 4 : state === 'partly' ? 2 : 0
  for (let j = 0; j < 4; j++) for (const x of j % 2 ? [15, 18, 25] : [15, 22, 29]) {
    const w = j % 2 ? (x === 15 ? 2 : 6) : x === 29 ? 2 : 6
    const up = 3 - j < all
    px(x, y + 7 + j * 3 + 1, w, 2, up ? '#ff9f78' : '#4a2a26')
  }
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
export function drawLights(g: G, step: number, net: Pick<Net, 'router' | 'switch'>, sockets: Socket[], t: number, still: boolean, known: Known = { ports: null, rule: null }): void {
  const px: Px = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h) }
  const plan = planOf(step, sockets.length)
  if (net.router) {
    const busy = sockets.some((s) => s.use === 'net')
    for (let i = 0; i < 4; i++) light(px, 38 + i * 9, 18, i < 2 ? '#6df0a8' : lightOf(busy ? 'net' : 'quiet', t, i, still))
    LEVELS.forEach((l, i) => {
      const x = LEVEL_X + i * 14
      const on = known.rule?.level === l
      const half = on && wavers(known.rule)
      // Filled when the rule counts, only framed as long as it doesn't count everywhere
      if (on) { px(x - 1, 15, 13, 11, LEVEL_COLOR[l]); if (half) px(x, 16, 11, 9, '#22252e') }
      plot(px, LEVEL_SIGNS[l], x + 2, 17, on ? (half ? LEVEL_COLOR[l] : '#22252e') : '#69707f')
    })
  }
  const y = plan.devices.firewall.y
  const n = known.ports && doorsOf(known.ports)
  drawGuard(px, y, known.ports?.firewall ?? null)
  DOORS.forEach((d, i) => {
    const x = FIELD_X(i)
    const c = n?.[d] ? DOOR_COLOR[d] : '#75666e'
    plot(px, DOOR_SIGNS[d], x + 2, y + 9, c)
    // A dash as long as nobody looked, which isn't "none"
    if (n) number(px, Math.min(999, n[d]), x + 17, y + 11, c); else px(x + 15, y + 13, 4, 1, c)
  })
  if (!net.switch) return
  plan.cells.forEach((c, i) => {
    const use = sockets[i]?.use ?? 'free'
    light(px, c.x + (use === 'free' ? 8 : 4), c.y + 11, lightOf(use, t, i, still))
    sign(px, use, c.x + 10, c.y + 9)
  })
}

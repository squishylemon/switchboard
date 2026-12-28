// "Auto decorate": a nice layout for whatever a studio owns, with some new décor. It only thinks:
// the main process checks the plan and applies it (Office.arrange), the view shows and acts it out.
//
// It tries a number of layouts and keeps the one that costs least. In each, the desks come first, in
// a block of straight rows; then Claude, the back wall, and the corners to eat, sit and play in; what
// is left over goes along the walls. Every step looks for the cheapest place, where a tile costs
// more the more it's needed for something else (walking, sitting down, a view).
import { CATALOG, partsOf } from './catalog/index.ts'
import { STYLES } from './catalog/styles.ts'
import { cantPlace, dice, DOOR_X, floorOf, ITEM, sideways, sizeOf, type Item, type ItemKind, type Placed } from './office.ts'
import { placeOf } from './plot.ts'

export interface Plan {
  /** Everything the studio owns, moved or turned. */
  items: Placed[]
  /** New décor. It gets its ids when it's bought. */
  add: Omit<Placed, 'id'>[]
  cost: number
  /** The layout it was made for (see stampOf): the plan is only good for that one. */
  from: string
}

/** The last plan that was applied, for as long as it can be undone. */
export interface Arranged {
  at: number
  /** The ids of what was bought for it, and what that cost. */
  added: string[]
  cost: number
}

/** What new décor may be: a plan never buys furniture people work with. */
export const DECOR: ItemKind[] = ['comfort', 'decor', 'wall', 'floor']

/** Tells one layout from another. */
export const stampOf = (items: Placed[], tier: number): string =>
  `${tier}|${items.map((p) => [p.id, p.item, p.x, p.y, p.turn, p.tint, p.worker ?? ''].join()).sort().join(';')}`

type Thing = Placed & { fresh?: true }
type Spot = [x: number, y: number]
const flat = (item: string): boolean => ITEM[item].kind === 'wall' || ITEM[item].kind === 'floor'
const isDesk = (item: string): boolean => item === 'desk' || item === 'manager'

/** Rows behind something that its picture covers. */
const COVERS: Record<string, number> = { desk: 2, manager: 2, coffeetable: 0, beanbag: 0, table: 0, palm: 2, books: 2, safe: 2, server: 2, board: 2, vending: 2, arcade: 2, fridge: 2, coffee: 2, phonebooth: 2, popcorn: 2, fireplace: 2, armour: 2, statue: 2, trophies: 2, lamp: 2, pinball: 2 }
/** How high the picture of something is, in pixels from the bottom of its tiles: `up` and `h` in office/furniture.ts. A rack grows, and coins pile up on the safe. */
const TOP: Record<string, number> = {
  desk: 62, manager: 62, safe: 99, network: 61, board: 48, books: 47, cabinet: 28, printer: 26, server: 43, meeting: 37, easel: 35, printer3d: 31, coffee: 41, cooler: 37, fridge: 41, vending: 43, counter: 31, table: 33, fruit: 26,
  arcade: 43, pingpong: 36, pool: 38, tv: 35, jukebox: 38, aquarium: 35, telescope: 37, piano: 35, cattree: 39, sofa: 28, armchair: 32, beanbag: 17, coffeetable: 18, lamp: 43, massage: 32, plant: 29, palm: 51, cactus: 27, planter: 27,
  glass: 52, screen: 39, globe: 29, trophies: 43, statue: 43, fountain: 42, phonebooth: 45, teatrolley: 31, popcorn: 43, foosball: 35, pinball: 55, hammock: 35, fireplace: 47, bonsai: 39, armour: 47,
  gong: 35, hologram: 46, gumball: 32, snackbar: 41, pizzaoven: 47, icecream: 44, recordplayer: 34, chess: 27, railway: 46, pouf: 14, paperlamp: 31, arclamp: 51, nappod: 37, balloons: 44, flag: 47, cubes: 41, tree: 68, dino: 61
}
/** Between which heights above the floor something hangs on the wall. */
const HANGS: Record<string, [number, number]> = {
  window: [8, 44], picture: [17, 39], poster: [17, 38], clock: [24, 39], neon: [13, 40], whiteboard: [13, 41], lights: [35, 47], dartboard: [20, 35], shelf: [18, 39], pennants: [28, 44],
  neonart: [17, 41], worldclocks: [21, 42], mosswall: [10, 44], worldmap: [15, 42]
}
/** The same two for the catalogue, whose pictures know it themselves: from where to where above the front of its tiles. Plain Node has no pictures and goes by the size. */
let look: ((item: string) => [number, number]) | null = null
const looked = new Map<string, [number, number]>()
export function measure(by: (item: string) => [number, number]): void { look = by }
function spanOf(item: string): [number, number] | undefined {
  if (!look || !item.includes('.')) return undefined
  let s = looked.get(item)
  if (!s) looked.set(item, (s = look(item)))
  return s
}
const topOf = (item: string): number | undefined => TOP[item] ?? spanOf(item)?.[1]
/** How much of something new on the wall may be hidden. */
const HIDDEN = 0.1

/** What stands at the back wall, most important first. */
const BACK = ['network', 'board', 'printer', 'cabinet', 'counter', 'fridge', 'coffee', 'cooler', 'server', 'books', 'vending', 'fruit', 'teatrolley', 'popcorn', 'fireplace', 'printer3d', 'arcade', 'jukebox', 'aquarium', 'piano', 'trophies', 'phonebooth', 'armour', 'snackbar', 'pizzaoven', 'icecream', 'gumball', 'gong']
/** The order along it, from the corner inwards. */
const KITCHEN = ['fridge', 'counter', 'coffee', 'cooler', 'vending', 'teatrolley', 'popcorn', 'pizzaoven', 'snackbar', 'icecream', 'gumball', 'fruit']
const OFFICE = ['network', 'server', 'board', 'printer', 'cabinet', 'books', 'printer3d', 'trophies', 'phonebooth', 'gong']
const GAMES = ['pingpong', 'pool', 'foosball']
const SMALL = ['plant', 'palm', 'cactus', 'bonsai', 'lamp', 'globe', 'statue', 'armour', 'easel', 'telescope', 'cattree', 'tree', 'flag', 'balloons', 'paperlamp', 'arclamp']
/** Big things in the room, to look at from the front. */
const SHOWN = ['fountain', 'hologram', 'railway', 'dino']
const SOFT = ['recordplayer', 'chess']
/** Everything that has a place of its own in furnish(). The rest goes by its kind and size. */
const KNOWN = new Set([...BACK, ...KITCHEN, ...OFFICE, ...GAMES, ...SMALL, ...SHOWN, ...SOFT, 'desk', 'manager', 'safe', 'tv', 'sofa', 'armchair', 'coffeetable', 'meeting', 'table', 'pinball', 'hammock', 'beanbag', 'massage', 'pouf', 'nappod', 'planter', 'glass', 'screen', 'cubes'])
/** The place of something in one of these lists; at the end when it isn't there. */
const rank = (list: string[], item: string): number => (list.includes(item) ? list.indexOf(item) : list.length)

/* ---------- The room ---------- */

/** The floor while it's being furnished. Tiles count from its top-left corner. */
class Room {
  readonly w: number
  readonly h: number
  /** The first of the two columns in front of the door. */
  readonly door: number
  /** Something stands there; nobody can walk there; and what it costs to put something there. */
  readonly solid: Uint8Array
  readonly shut: Uint8Array
  readonly price: Float32Array
  /** Has to stay free. */
  readonly keep: Uint8Array
  readonly things: Thing[] = []
  cost = 0
  private seen: Uint8Array
  private queue: Int16Array

  /** `effort` counts what trying took, so that a hopeless room doesn't take long. */
  constructor(readonly tier: number, readonly tight: boolean, private effort: { left: number }) {
    const f = floorOf(tier)
    this.w = f.w
    this.h = f.h
    this.door = DOOR_X - 1 - f.x
    const n = f.w * f.h
    this.solid = new Uint8Array(n)
    this.shut = new Uint8Array(n)
    this.price = new Float32Array(n)
    this.keep = new Uint8Array(n)
    this.seen = new Uint8Array(n)
    this.queue = new Int16Array(n)
    // The way from the door, and the one along the back wall
    this.charge(this.door, 1, 2, f.h - 1, 5)
    this.charge(0, 1, f.w, 1, 4)
    this.charge(this.door - 1, f.h - 2, 4, 2, 6)
  }

  charge(x: number, y: number, w: number, h: number, n: number): void {
    for (let j = Math.max(0, y); j < Math.min(this.h, y + h); j++) for (let i = Math.max(0, x); i < Math.min(this.w, x + w); i++) this.price[j * this.w + i] += n
  }

  /** Whether something of this size fits. */
  fits(x: number, y: number, w: number, h: number): boolean {
    if (x < 0 || y < 0 || x + w > this.w || y + h > this.h) return false
    if (y + h === this.h && x < this.door + 3 && x + w > this.door - 1) return false
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) { const k = j * this.w + i; if (this.solid[k] || (this.keep[k] && !this.tight)) return false }
    return true
  }

  /** Something this version doesn't know stays where it is, and nothing goes there. */
  block(p: Thing): void {
    const { w, h } = sizeOf(p)
    if (p.x >= 0 && p.y >= 0 && p.x + w <= this.w && p.y + h <= this.h) this.mark(p, 1)
  }

  private mark(p: Thing, v: 0 | 1): void {
    const { w, h } = sizeOf(p)
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const k = (p.y + j) * this.w + p.x + i
      this.solid[k] = v
      // The row with the chair can be walked on.
      this.shut[k] = isDesk(p.item) && j !== (p.turn ? 1 : 0) ? 0 : v
    }
  }

  /** Put things down together, if everything can still be reached then. */
  put(list: Thing[]): boolean {
    this.effort.left -= this.w * this.h + this.things.length * 8
    if (this.effort.left < 0) return false
    for (const [n, p] of list.entries()) {
      const { w, h } = sizeOf(p)
      if (!this.fits(p.x, p.y, w, h)) { for (const q of list.slice(0, n)) this.mark(q, 0); return false }
      this.mark(p, 1)
    }
    this.things.push(...list)
    if (this.reachable()) return true
    this.things.length -= list.length
    for (const p of list) this.mark(p, 0)
    return false
  }

  /** Every free tile can be reached from the door, and everything has one of them beside it. */
  private reachable(): boolean {
    const { w, h, shut, seen, queue } = this
    seen.fill(0)
    let end = 0
    const go = (k: number) => { if (!shut[k] && !seen[k]) { seen[k] = 1; queue[end++] = k } }
    go((h - 1) * w + this.door)
    for (let i = 0; i < end; i++) {
      const k = queue[i]
      const x = k % w
      if (x) go(k - 1)
      if (x < w - 1) go(k + 1)
      if (k >= w) go(k - w)
      if (k < w * (h - 1)) go(k + w)
    }
    if (!this.tight) for (let k = 0; k < w * h; k++) if (!shut[k] && !seen[k]) return false
    return this.things.every((p) => {
      if (isDesk(p.item)) return seen[(p.y + (p.turn ? 0 : 1)) * w + p.x + 1]
      // People go to the first of these that's free, so that's the one that counts.
      const at = besides(p).find(([x, y]) => x >= 0 && y >= 0 && x < w && y < h && !shut[y * w + x])
      return at && seen[at[1] * w + at[0]]
    })
  }

  /** How high above the floor line the wall is hidden, for each column. */
  hidden(more: Thing[] = []): Float32Array {
    const out = new Float32Array(this.w)
    for (const p of [...this.things, ...more]) {
      if (flat(p.item)) continue
      const { w, h } = sizeOf(p)
      const top = (topOf(p.item) ?? 32 + h * 16) - (p.y + h) * 16
      for (let x = p.x; x < p.x + w; x++) out[x] = Math.max(out[x], top)
    }
    return out
  }

  /** Whether standing here would hide something on the wall. */
  hides(p: Thing): boolean {
    if ((topOf(p.item) ?? 48) <= p.y * 16 + 24) return false
    const { w } = sizeOf(p)
    const behind = this.things.filter((o) => ITEM[o.item].kind === 'wall' && o.x < p.x + w && p.x < o.x + sizeOf(o).w)
    if (!behind.length) return false
    const after = this.hidden([p])
    return behind.some((o) => lost(o, o.x, after) > HIDDEN)
  }

  /** What it costs to stand here. */
  priceAt(p: Thing, margin: number): number {
    const { w, h } = sizeOf(p)
    const { w: W, solid, price } = this
    let n = 0
    for (let j = p.y; j < p.y + h; j++) for (let i = p.x; i < p.x + w; i++) n += price[j * W + i]
    if (margin) for (let j = Math.max(0, p.y - 1); j < Math.min(this.h, p.y + h + 1); j++) for (let i = Math.max(0, p.x - 1); i < Math.min(W, p.x + w + 1); i++) if (solid[j * W + i]) n += margin
    // What its picture would cover, and what would cover it
    const up = COVERS[p.item] ?? ((topOf(p.item) ?? 48) > 42 ? 2 : 1)
    for (let j = Math.max(0, p.y - up); j < p.y; j++) for (let i = p.x; i < p.x + w; i++) if (solid[j * W + i]) n += 1.5
    // Nobody's name plate, which hangs below their desk
    const top = (p.y + h) * 16 - (topOf(p.item) ?? 32 + h * 16)
    if (top < p.y * 16 - 6) for (const o of this.things) if (isDesk(o.item) && o.y + 2 <= p.y && top < o.y * 16 + 38 && o.x < p.x + w && p.x < o.x + sizeOf(o).w) n += 12
    return n
  }
}

/** How much of something on the wall can't be seen at this column, from 0 to 1. */
function lost(p: Thing, x: number, hidden: Float32Array): number {
  const [from, to] = HANGS[p.item] ?? spanOf(p.item) ?? [12, 44]
  const { w } = sizeOf(p)
  let n = 0
  for (let i = x; i < x + w; i++) n += Math.min(1, Math.max(0, (hidden[i] - from) / (to - from)))
  return n / w
}

/** Where people stand to use something, the best first: OfficeSim.beside() in the view does the same. */
function besides(p: Thing): Spot[] {
  const { w, h } = sizeOf(p)
  const it = ITEM[p.item]
  const mid = p.x + ((w - 1) >> 1)
  const cols = [mid, mid + 1, mid - 1].filter((x) => x >= p.x && x < p.x + w)
  const out: Spot[] = []
  if (sideways(p) && !it.quarter) for (const y of [p.y + (h >> 1), p.y + h - 1, p.y]) out.push([p.turn === 2 ? p.x - 1 : p.x + w, y])
  else if (!p.turn || it.quarter) for (const d of [0, 1]) for (const x of cols) out.push([x, p.y + h + d])
  out.push([p.x - 1, p.y + h - 1], [p.x + w, p.y + h - 1])
  for (const x of cols) out.push([x, p.y - 1], [x, p.y + h])
  return out
}

/* ---------- One layout ---------- */

interface Style {
  /** The kitchen is on the right. */
  right: boolean
  /** The rows of the desk block: how many desks stand side by side, with a gap between the numbers. */
  row: number[]
  /** The desks face the front, towards Claude. */
  facing: boolean
  /** Where the block stands: -1 left, 0 in the middle, 1 right. */
  side: number
}

/** Put one thing in the cheapest place. `like` says what a place costs besides its tiles. */
function place(r: Room, p: Thing, o: { margin?: number; turns?: number[]; most?: number; like: (p: Thing, w: number, h: number) => number }): boolean {
  const found: { x: number; y: number; turn: number; n: number }[] = []
  for (const turn of o.turns ?? [0]) {
    const { w, h } = sizeOf({ item: p.item, turn })
    for (let y = 0; y + h <= r.h; y++) for (let x = 0; x + w <= r.w; x++) {
      if (!r.fits(x, y, w, h)) continue
      const q = { ...p, x, y, turn }
      const n = r.priceAt(q, o.margin ?? 0) + o.like(q, w, h)
      if (n <= (o.most ?? Infinity)) found.push({ x, y, turn, n })
    }
  }
  found.sort((a, b) => a.n - b.n)
  for (const { n, ...at } of found.slice(0, r.tight ? 400 : 60)) if (r.put([Object.assign(p, at)])) { r.cost += n; return true }
  return false
}

/** A set of things that belong together, from its top-left corner. */
interface Group { w: number; h: number; parts: { p: Thing; x: number; y: number; turn: number }[]; rug?: Spot }

function placeSet(r: Room, s: Group, like: (x: number, y: number) => number, most = Infinity): Spot | null {
  const found: [number, number, number][] = []
  for (let y = 0; y + s.h <= r.h; y++) for (let x = 0; x + s.w <= r.w; x++) {
    let n = like(x, y)
    let ok = true
    for (const q of s.parts) {
      const at = { ...q.p, x: x + q.x, y: y + q.y, turn: q.turn }
      const { w, h } = sizeOf(at)
      if (!r.fits(at.x, at.y, w, h)) { ok = false; break }
      n += r.priceAt(at, 1.5)
    }
    // Nothing else may stand between its parts.
    if (ok) for (let j = y; j < y + s.h && ok; j++) for (let i = x; i < x + s.w; i++) if (r.solid[j * r.w + i]) { ok = false; break }
    if (ok && n <= most) found.push([n, x, y])
  }
  found.sort((a, b) => a[0] - b[0])
  for (const [n, x, y] of found.slice(0, 60)) {
    for (const q of s.parts) Object.assign(q.p, { x: x + q.x, y: y + q.y, turn: q.turn })
    if (!r.put(s.parts.map((q) => q.p))) continue
    r.cost += n
    r.charge(x, y, s.w, s.h, 6)
    r.charge(x - 1, y - 1, s.w + 2, s.h + 2, 4)
    return [x, y]
  }
  return null
}

const REACH = { sofa: [0, 1, 2, 3], armchair: [0, 1, 2, 3] } as Record<string, number[]>
const turnsOf = (item: string): number[] => REACH[item] ?? (ITEM[item].quarter ? [0, 1] : ITEM[item].turns === 4 ? [0, 1, 2, 3] : [0])

/** A block of desks that suits this many, or null when these rows are too long or too many. */
function deskSpots(r: Room, n: number, s: Style): { spots: Spot[]; box: [number, number, number, number] } | null {
  const per = s.row.reduce((a, b) => a + b, 0)
  const rows = Math.ceil(n / per)
  const gap = s.row.length === 2 ? Math.max(2, Math.min(4, r.w - per * 3)) : 0
  const w = per * 3 + gap
  // Below a desk two rows stay free, or the screens there cover the name plate.
  const pitch = r.tight ? 3 : 4
  const h = rows * pitch - (pitch - 2)
  const top = r.h >= 11 && 3 + h <= r.h - (r.h >= 14 ? 3 : 1) ? 3 : 2
  if (w > r.w || top + h > r.h - (r.tight ? 0 : 1)) return null
  const free = r.w - w
  const x0 = s.side === 0 ? free >> 1 : s.side < 0 ? Math.min(free, r.w > 20 ? 1 : 0) : free - Math.min(free, r.w > 20 ? 1 : 0)
  const spots: Spot[] = []
  for (let i = 0; i < n; i++) {
    const c = i % per
    const second = s.row.length === 2 && c >= s.row[0]
    spots.push([x0 + c * 3 + (second ? gap : 0), top + Math.floor(i / per) * pitch])
  }
  return { spots, box: [x0, top, w, h] }
}

/** Furnish an empty room with all of it, or give up: when it doesn't fit, or costs more than `most`. */
function furnish(all: Thing[], tier: number, tight: boolean, s: Style, d: ReturnType<typeof dice>, most: number, effort: { left: number }, strange: Thing[]): Room | null {
  const r = new Room(tier, tight, effort)
  for (const p of strange) r.block(p)
  const left = new Set(all.filter((p) => !flat(p.item)))
  const take = (...ids: string[]): Thing[] => { const out = [...left].filter((p) => ids.includes(p.item)).sort((a, b) => ids.indexOf(a.item) - ids.indexOf(b.item)); for (const p of out) left.delete(p); return out }
  /** Things this file has never heard of. */
  const others = (fits: (it: Item) => boolean): Thing[] => take(...[...left].map((p) => p.item).filter((id) => !KNOWN.has(id) && fits(ITEM[id])))
  const mid = r.w / 2
  /** The kitchen's corner and the one to play in. */
  const kx = s.right ? r.w - 1 : 0
  const gx = r.w - 1 - kx
  const far = (a: number, b: number, k: number) => Math.abs(a - b) * k

  // Desks: people who sit near each other stay near each other, and free desks come last.
  const desks = take('desk').sort((a, b) => +!a.worker - +!b.worker || a.y - b.y || a.x - b.x)
  const block = desks.length ? deskSpots(r, desks.length, s) : null
  if (desks.length && !block) return null
  const [bx, by, bw, bh] = block?.box ?? [mid - 4, 2, 8, 0]
  for (const [i, p] of desks.entries()) {
    const [x, y] = block!.spots[i]
    Object.assign(p, { x, y, turn: s.facing ? 1 : 0 })
    if (!r.put([p])) return null
    // Nobody should have to walk around a desk right behind the door.
    if (y + 2 > r.h - 4 && x < r.door + 2 && x + 3 > r.door) r.cost += 25
    r.charge(x - 1, y - 1, 5, 1, 3)
    r.charge(x, y + 2, 3, 1, 5)
    r.charge(x - 1, y, 5, 2, 3)
  }

  // Claude looks up from the desk, so the team has to be above it.
  for (const p of take('manager')) {
    const like = (q: Thing) => {
      const above = desks.filter((o) => o.y + 2 < q.y && Math.abs(o.x + 1 - q.x) < 8).length
      const below = desks.some((o) => o.y >= q.y + 2 && Math.abs(o.x + 1 - q.x) < 5)
      return (desks.length && !above ? 14 : 0) - Math.min(4, above) + (below ? 6 : 0) + (q.y < 2 ? 6 : 0) + far(q.x + 2, bx + bw / 2, 0.5) + Math.max(0, q.y - by - bh - 2) * 1.5 + (q.y + 2 === r.h ? 5 : 0) + (q.x % 3 === bx % 3 ? 0 : 0.4)
    }
    if (!place(r, p, { margin: 2, like })) return null
    r.charge(p.x - 1, p.y - 1, 6, 5, 4)
  }

  // The safe, where people can get at it even with coins in front of it.
  const cx = desks.length && s.side ? mid - s.side * r.w / 4 : mid
  for (const p of take('safe')) {
    if (!place(r, p, { like: (q) => (q.y ? 25 + q.y : 0) + far(q.x + 1.5, cx, 0.35) + [0, 1, 2].reduce((n, i) => n + (r.solid[(q.y + 2) * r.w + q.x + i] ? 5 : 0), 0) })) return null
    r.charge(p.x, p.y + 1, 3, 2, 8)
    if (!tight) for (let i = 0; i < 3; i++) if (p.y + 1 < r.h) r.keep[(p.y + 1) * r.w + p.x + i] = 1
  }

  // The back wall: kitchen in its corner, the office next to the safe, games in the other corner.
  const back = [...take(...BACK), ...others((it) => it.h === 1 && !it.turns && ['work', 'kitchen', 'fun'].includes(it.kind))]
  const lists = { kitchen: [] as Thing[], office: [] as Thing[], games: [] as Thing[] }
  let room = 0
  for (let x = 0; x < r.w; x++) if (!r.solid[x]) room++
  // A tile in each corner for a plant, when there's enough of it
  const total = back.reduce((n, p) => n + sizeOf(p).w, 0)
  const edge = total + 4 <= room ? 1 : 0
  const loose: Thing[] = []
  for (const p of back) {
    const stranger = KNOWN.has(p.item) ? '' : ITEM[p.item].kind
    const list = KITCHEN.includes(p.item) || stranger === 'kitchen' ? lists.kitchen : OFFICE.includes(p.item) || stranger === 'work' ? lists.office : lists.games
    if (sizeOf(p).w <= room - edge * 2) { room -= sizeOf(p).w; list.push(p) } else loose.push(p)
  }
  const line = (list: Thing[], order: string[], from: number, step: 1 | -1) => {
    let x = from
    for (const p of list.sort((a, b) => rank(order, a.item) - rank(order, b.item))) {
      const { w } = sizeOf(p)
      let done = false
      for (const way of [step, -step]) {
        for (let at = way === step ? x : from; at >= 0 && at < r.w && !done; at += way) {
          const px = step > 0 ? at : at - w + 1
          if (!r.fits(px, 0, w, 1)) continue
          Object.assign(p, { x: px, y: 0, turn: 0 })
          if (!r.put([p])) continue
          done = true
          if (way === step) x = step > 0 ? px + w : px - 1
          r.charge(px, 1, w, 1, 3)
        }
        if (done) break
      }
      if (!done) loose.push(p)
    }
  }
  const safe = r.things.find((p) => p.item === 'safe')
  const into = s.right ? -1 : 1
  line(lists.kitchen, KITCHEN, kx + into * edge, into)
  // On the side of the safe away from the kitchen, starting next to it
  const start = safe && !safe.y ? (s.right ? safe.x - 1 : safe.x + 3) : Math.round(mid)
  line(lists.office, OFFICE, Math.max(0, Math.min(r.w - 1, start)), into)
  line(lists.games, BACK, gx - into * edge, into === 1 ? -1 : 1)

  if (r.cost > most) return null

  // The corners to sit in. A set that finds no place comes apart.
  const tvs = take('tv')
  const sofas = take('sofa')
  const chairs = take('armchair')
  const low = take('coffeetable')
  const singles: Thing[] = []
  const sets: { rug: Spot; w: number; h: number }[] = []
  const claude = r.things.find((p) => p.item === 'manager')
  const loungeAt = claude && claude.y > r.h / 2 ? (claude.x + 2 < mid ? r.w - 1 : 0) : d.chance(0.6) ? gx : kx
  while (tvs.length || sofas.length) {
    const tv = tvs.shift()
    const sofa = sofas.shift()
    if (!sofa) { singles.push(tv!); continue }
    const second = !tv && r.h > 11 ? sofas.shift() : undefined
    const table = low.shift()
    const [a, b] = [chairs.shift(), chairs.shift()]
    const x = a ? 1 : 0
    const parts: Group['parts'] = [{ p: sofa, x, y: tv ? 3 : 0, turn: tv ? 1 : 0 }]
    if (tv) parts.push({ p: tv, x, y: 0, turn: 0 })
    if (second) parts.push({ p: second, x, y: 4, turn: 1 })
    if (table) parts.push({ p: table, x, y: 2, turn: 0 })
    if (a) parts.push({ p: a, x: 0, y: 2, turn: 3 })
    if (b) parts.push({ p: b, x: x + 3, y: 2, turn: 2 })
    const set: Group = { w: 3 + (a ? 1 : 0) + (b ? 1 : 0), h: tv ? 4 : second ? 5 : 3, parts }
    const at = placeSet(r, set, (px, py) => far(px + set.w / 2, loungeAt, 0.7) + far(py + set.h, r.h, 0.8) + (px && px + set.w < r.w ? 1 : 0), tight ? Infinity : 45)
    if (at) sets.push({ rug: [at[0], at[1] + (tv ? 1 : second ? 1 : 0)], w: set.w, h: 3 })
    else singles.push(...parts.map((q) => q.p))
  }

  // Tables, each with room around it
  const wide = (p: Thing, x: number, y: number) => {
    const isGame = GAMES.includes(p.item)
    const margin = isGame ? 3 : 2.5
    const ok = place(r, p, {
      margin, turns: turnsOf(p.item),
      like: (q, w, h) => far(q.x + w / 2, x, 0.5) + far(q.y + h / 2, y, 0.5) + (isGame ? ends(r, q, w, h) * 6 : 0)
    })
    if (ok) { const { w, h } = sizeOf(p); r.charge(p.x - 1, p.y - 1, w + 2, h + 2, 3); sets.push({ rug: [p.x, p.y], w, h }) }
    return ok
  }
  const beside = s.side ? mid - (s.side * r.w) / 4 : claude && claude.x + 2 < mid ? r.w - 5 : 5
  for (const p of take('meeting')) if (!wide(p, beside, by + bh / 2)) return null
  for (const p of [...take(...GAMES, ...SHOWN), ...others((it) => it.w > 1 && it.h > 1)]) if (!wide(p, GAMES.includes(p.item) ? gx : beside, r.h * 0.65)) return null
  for (const p of take('table')) if (!wide(p, kx ? r.w - 3 : 3, 4)) return null
  for (const p of take('pinball', 'hammock')) singles.unshift(p)

  if (r.cost > most) return null

  // Whatever is left: soft things near the others, machines along the walls, small things in corners.
  const lounge = sets[0]
  const wall = (q: Thing, w: number, h: number) => Math.min(q.x, r.w - q.x - w, q.y, r.h - q.y - h)
  const facing = (q: Thing, w: number, h: number) => (q.turn === 0 ? 0 : q.turn === 1 ? (q.y + h === r.h ? 0 : 3) : q.turn === 2 ? (q.x + w === r.w ? 0 : 3) : q.x ? 3 : 0)
  singles.push(...chairs, ...low, ...take('beanbag', 'pouf', 'massage', 'nappod', ...SOFT), ...others((it) => it.kind === 'comfort'))
  for (const p of [...loose, ...singles]) {
    const soft = ITEM[p.item].kind === 'comfort' || SOFT.includes(p.item)
    const tx = soft ? (lounge ? lounge.rug[0] + lounge.w / 2 : loungeAt) : ITEM[p.item].kind === 'kitchen' ? kx : gx
    const ty = soft ? (lounge ? lounge.rug[1] + 1 : r.h) : r.h / 2
    if (!place(r, p, { margin: 1, turns: turnsOf(p.item), like: (q, w, h) => far(q.x, tx, 0.25) + far(q.y, ty, 0.25) + Math.min(3, wall(q, w, h)) * 2 + (turnsOf(p.item).length === 4 ? facing(q, w, h) : 0) })) return null
    const { w, h } = sizeOf(p)
    r.charge(p.x, p.y + h, w, 1, 3)
  }
  if (r.cost > most) return null
  const last = [...take('planter', 'glass', 'screen', 'cubes'), ...take(...SMALL), ...left]
  for (const p of last) if (!place(r, p, { margin: 0.5, turns: turnsOf(p.item), like: (q, w, h) => cosy(r, q, w, h) + (['lamp', 'arclamp'].includes(p.item) && lounge ? far(q.x, lounge.rug[0] + lounge.w / 2, 0.6) + far(q.y, lounge.rug[1] + 1, 0.6) : 0) })) return null

  // Rugs, the big ones first. They may lie under anything but each other.
  const rugs = all.filter((p) => ITEM[p.item].kind === 'floor').sort((a, b) => ITEM[b.item].w * ITEM[b.item].h - ITEM[a.item].w * ITEM[a.item].h)
  const laid: Thing[] = []
  for (const p of rugs) if (!layRug(r, laid, p, sets, claude)) return null
  r.things.push(...laid)
  return r
}

/** How many ends of a table have no room for a player. */
function ends(r: Room, p: Thing, w: number, h: number): number {
  const along = (w > h) !== (p.item === 'foosball')
  const free = (x: number, y: number) => x >= 0 && y >= 0 && x < r.w && y < r.h && !r.solid[y * r.w + x]
  const side = (a: boolean) => { for (let i = 0; i < (along ? h : w); i++) if (along ? free(a ? p.x - 1 : p.x + w, p.y + i) : free(p.x + i, a ? p.y - 1 : p.y + h)) return 0; return 1 }
  return side(true) + side(false)
}

/** Small things look good in corners, then along a wall or at the end of a row. */
function cosy(r: Room, p: Thing, w: number, h: number): number {
  const x = p.x === 0 || p.x + w === r.w
  const y = p.y === 0 || p.y + h === r.h
  const at = (i: number, j: number) => i >= 0 && j >= 0 && i < r.w && j < r.h && r.solid[j * r.w + i]
  const ending = at(p.x - 1, p.y) || at(p.x + w, p.y)
  // Two of a kind next to each other are one too many.
  const twin = r.things.some((o) => SMALL.includes(o.item) && Math.abs(o.x - p.x) + Math.abs(o.y - p.y) < 4)
  return (x && y ? 0 : x || y ? 3 : ending ? 4 : 9) + (twin ? 5 : 0) + (r.hides(p) ? 50 : 0)
}

const meets = (a: Thing, b: Thing): boolean => {
  const s = sizeOf(a)
  const t = sizeOf(b)
  return a.x < b.x + t.w && b.x < a.x + s.w && a.y < b.y + t.h && b.y < a.y + s.h
}

/** A rug under a set, at the door or in front of Claude, or wherever there's floor left. */
function layRug(r: Room, laid: Thing[], p: Thing, sets: { rug: Spot; w: number; h: number }[], claude: Thing | undefined, only = false): boolean {
  const tries: { x: number; y: number; turn: number }[] = []
  const centre = (x: number, y: number, w: number, h: number) => { for (const turn of turnsOf(p.item)) { const s = sizeOf({ item: p.item, turn }); if ((s.w - w) % 2 === 0 && s.h >= h && (s.w > w || s.h === h)) tries.push({ turn, x: Math.round(x + (w - s.w) / 2), y: Math.round(y + (h - s.h) / 2) }) } }
  if (p.item === 'mat') tries.push({ turn: 0, x: r.door, y: r.h - 2 }, { turn: 0, x: r.door - 1, y: r.h - 2 })
  else {
    for (const s of sets) centre(s.rug[0], s.rug[1], s.w, s.h)
    if (claude && !only) centre(claude.x, claude.y, 4, 2)
  }
  const ok = (at: { x: number; y: number; turn: number }): boolean => {
    const q = { ...p, ...at }
    const { w, h } = sizeOf(q)
    return at.x >= 0 && at.y >= 0 && at.x + w <= r.w && at.y + h <= r.h && !laid.some((o) => meets(q, o))
  }
  let best = tries.find(ok)
  if (!best && !only) {
    // The place where most of it can be seen
    let least = Infinity
    for (const turn of turnsOf(p.item)) for (let y = 1; y < r.h; y++) for (let x = 0; x < r.w; x++) {
      if (!ok({ x, y, turn })) continue
      const { w, h } = sizeOf({ item: p.item, turn })
      let n = Math.abs(x + w / 2 - r.w / 2) * 0.1 + Math.abs(y + h / 2 - r.h / 2) * 0.05
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) n += r.solid[j * r.w + i]
      if (n < least) { least = n; best = { x, y, turn } }
    }
  }
  if (!best) return false
  laid.push(Object.assign(p, best))
  return true
}

/* ---------- The wall ---------- */

/** Spread things evenly along the back wall, where they can be seen. `more`: something new, which nobody should pay for if they can't. */
function hang(r: Room, list: Thing[], more = false): boolean {
  const hung = r.things.filter((p) => ITEM[p.item].kind === 'wall')
  const taken = new Uint8Array(r.w)
  const hidden = r.hidden()
  for (const p of hung) taken.fill(1, p.x, p.x + sizeOf(p).w)
  const game = r.things.find((p) => GAMES.includes(p.item) || p.item === 'arcade')
  const order = ['window', 'neon', 'whiteboard', 'lights', 'pennants', 'picture', 'shelf', 'clock', 'dartboard', 'poster']
  // What isn't in the list goes before the small ones.
  const nth = (p: Thing) => (order.includes(p.item) ? order.indexOf(p.item) : ITEM[p.item].w > 2 ? 4.5 : 5.5)
  const sorted = [...list].sort((a, b) => nth(a) - nth(b))
  const windows = sorted.filter((p) => p.item === 'window').length
  let window = 0
  const done: Thing[] = []
  for (const p of sorted) {
    const w = sizeOf(p).w
    const ideal = p.item === 'window' && !more ? ((window++ + 0.5) * r.w) / windows : p.item === 'dartboard' && game ? game.x + 1 : -1
    let best = -1
    let least = more ? 7 : Infinity
    for (let x = 0; x + w <= r.w; x++) {
      let n = 0
      for (let i = x; i < x + w; i++) n += taken[i] ? 1e6 : 0
      if (n) continue
      const gone = lost(p, x, hidden)
      if (more && gone > HIDDEN) continue
      n += gone * w * 6 + (gone > 0.4 ? 30 : 0)
      let a = x
      while (a > 0 && !taken[a - 1]) a--
      let b = x + w
      while (b < r.w && !taken[b]) b++
      // In the middle of the widest gap
      n += ideal >= 0 ? Math.abs(x + w / 2 - ideal) : Math.abs(x - a - (b - x - w)) * 0.5 + Math.max(0, 6 - (b - a - w)) * 0.8
      if (x - a === 0) n += 2.5
      if (b - x - w === 0) n += 2.5
      if (p.item === 'window' && [...hung, ...done].some((o) => o.item === 'window' && o.x < x + w + 3 && x < o.x + 6)) n += 5
      if (p.item === 'dartboard' && r.solid[2 * r.w + x]) n += 6
      if (n < least) { least = n; best = x }
    }
    if (best < 0) {
      if (more) return false
      return pack(r, sorted)
    }
    Object.assign(p, { x: best, y: 0, turn: 0 })
    taken.fill(1, best, best + w)
    r.cost += least * 0.3
    done.push(p)
  }
  r.things.push(...done)
  return true
}

/** So much on the wall that it only fits in one row. */
function pack(r: Room, list: Thing[]): boolean {
  const spare = r.w - list.reduce((n, p) => n + sizeOf(p).w, 0)
  if (spare < 0) return false
  let x = 0
  const hidden = r.hidden()
  // Big and small take turns.
  const mixed = list.map((p, i) => ({ p, k: i < list.length / 2 ? i * 2 : (list.length - 1 - i) * 2 + 1 })).sort((a, b) => a.k - b.k).map((o) => o.p)
  for (const [i, p] of mixed.entries()) {
    Object.assign(p, { x: x + Math.round(((i + 0.5) * spare) / list.length), y: 0, turn: 0 })
    x += sizeOf(p).w
    if (lost(p, p.x, hidden) > 0.4) r.cost += 9
  }
  r.things.push(...mixed)
  return true
}

/* ---------- New décor ---------- */

/** Styles that go together. The first pair a style is in counts for it. */
const PAIRS = ['nordic minimal', 'rustic farmhouse', 'wicker bamboo', 'zen bamboo', 'industrial pallet', 'midcentury retro', 'diner candy', 'victorian deco', 'gothic castle', 'cyber space', 'steampunk nautical', 'mosaic wicker', 'toadstool rustic', 'pixel cyber', 'royal deco'].map((p) => p.split(' '))
/** Things that are only special when there are few of them. */
const FEW: Record<string, number> = { throne: 1, robot: 1, bust: 1, teddy: 1, orrery: 1, pillar: 2 }
const familyOf = (item: string): string => item.split('.')[0]

/** The style of the catalogue that suits a studio, and one that goes with it: what it has five or more of, or else always the same one for the same studio. */
function tasteOf(items: Placed[], chosen?: string): string[] {
  const n = new Map<string, number>()
  for (const p of items) { const { style } = partsOf(p.item); if (style) n.set(style.id, (n.get(style.id) ?? 0) + 1) }
  const [most] = [...n].sort((a, b) => b[1] - a[1])
  // The safe is there from the first day and can't be sold.
  let seed = 7
  for (const c of items.find((p) => p.item === 'safe')?.id ?? '') seed = (seed * 31 + c.charCodeAt(0)) % 1e6
  const main = chosen ?? (most?.[1] >= 5 ? most[0] : dice(seed).pick(STYLES.filter((s) => s.factor <= 2)).id)
  const pair = PAIRS.find((p) => p.includes(main))
  return pair ? [main, pair.find((s) => s !== main)!] : [main]
}

/** A few things in those styles, mostly the first, for each use decorate() has for them. */
function choiceOf(taste: string[], budget: number, d: ReturnType<typeof dice>): { wall: string[]; small: string[]; rugs: string[] } {
  const all = taste.map((style) => CATALOG.filter((i) => i.price * 15 <= budget && DECOR.includes(i.kind) && partsOf(i.id).style!.id === style))
  const some = (most: number, fits: (i: Item) => boolean) => {
    const lists = all.map((l) => l.filter(fits).map((i) => i.id))
    const out: string[] = []
    while (out.length < most) {
      const l = [lists[d.chance(0.7) ? 0 : 1], ...lists].find((q) => q?.length)
      if (!l) break
      out.push(...l.splice(d.int(l.length), 1))
    }
    return out
  }
  return { wall: some(3, (i) => i.kind === 'wall' && i.w <= 3), small: some(3, (i) => i.kind === 'decor' && i.w === 1 && i.h === 1), rugs: some(1, (i) => i.kind === 'floor' && i.w % 2 === 1 && i.h === 3) }
}

/** Buy what's missing, as long as there's money and it doesn't get cramped. */
function decorate(r: Room, budget: number, d: ReturnType<typeof dice>, taste: string[], chosen?: string): number {
  const made = choiceOf(taste, budget, d)
  let cost = 0
  const make = (item: string): Thing => ({ id: '', item, x: 0, y: 0, turn: 0, tint: d.int(ITEM[item].tints ?? 1), fresh: true })
  const buy = (item: string, put: (p: Thing) => boolean, tint?: number): boolean => {
    const { price } = ITEM[item]
    if (cost + price > budget) return false
    const p = make(item)
    if (tint !== undefined) p.tint = tint
    if (!put(p)) return false
    cost += price
    return true
  }
  /** What the studio has of the catalogue counts too, or it would get more with every plan. */
  const crafted = (kind: ItemKind) => r.things.filter((p) => p.item.includes('.') && ITEM[p.item].kind === kind && ITEM[p.item].w <= 3).length
  const families = (id: string) => r.things.filter((p) => familyOf(p.item) === familyOf(id)).length
  const count = (...ids: string[]) => r.things.filter((p) => ids.includes(p.item)).length
  /** Cheap enough not to be noticed. */
  const rich = (item: string) => ITEM[item].price * 15 <= budget
  const area = r.w * r.h
  let used = 0
  for (let k = 0; k < area; k++) used += r.solid[k]
  const roomy = 1 - used / area

  // Whoever asks for a style gets something in it, before the money is gone: best on the wall or in a corner, else whatever is cheapest.
  if (chosen) {
    const own = (list: string[]) => list.filter((id) => partsOf(id).style!.id === chosen).map((id) => ({ id, n: d.next() })).sort((a, b) => a.n - b.n).map((o) => o.id)
    const rest = CATALOG.filter((i) => DECOR.includes(i.kind) && partsOf(i.id).style!.id === chosen).sort((a, b) => +(a.kind === 'floor') - +(b.kind === 'floor') || a.price - b.price).map((i) => i.id)
    const put = (p: Thing): boolean => {
      const { kind } = ITEM[p.item]
      if (kind === 'wall') return hang(r, [p], true)
      if (kind !== 'floor') return place(r, p, { margin: 0.5, turns: turnsOf(p.item), most: 7.5, like: (q, w, h) => cosy(r, q, w, h) })
      if (!layRug(r, r.things.filter((q) => ITEM[q.item].kind === 'floor'), p, [], undefined)) return false
      r.things.push(p)
      return true
    }
    for (const id of [...own(made.wall), ...own(made.small), ...rest]) if (families(id) < (FEW[familyOf(id)] ?? Infinity) && buy(id, put)) break
  }

  // Somewhere to sit, if there's nowhere yet
  if (!r.tight && !count('sofa') && roomy > 0.6 && cost + ITEM.sofa.price + ITEM.coffeetable.price + ITEM.carpet.price <= budget) {
    const cloth = d.int(ITEM.sofa.tints ?? 1)
    const parts = [{ p: make('sofa'), x: 0, y: 0, turn: 0 }, { p: make('coffeetable'), x: 0, y: 2, turn: 0 }]
    parts[0].p.tint = cloth
    const side = d.chance(0.5) ? 0 : r.w - 1
    const price = ITEM.sofa.price + ITEM.coffeetable.price
    const at = placeSet(r, { w: 3, h: 3, parts }, (x, y) => Math.abs(x + 1.5 - side) * 0.7 + Math.abs(y + 3 - r.h) * 0.8, 12)
    if (at) {
      cost += price
      const laid = r.things.filter((p) => ITEM[p.item].kind === 'floor')
      buy('carpet', (p) => { const n = laid.length; const ok = layRug(r, laid, p, [{ rug: at, w: 3, h: 3 }], undefined, true); if (ok) r.things.push(laid[n]); return ok }, cloth)
    }
  }

  // Rugs under the sets that have none
  const rugs = r.things.filter((p) => ITEM[p.item].kind === 'floor')
  for (const p of r.things.filter((q) => ['sofa', 'table'].includes(q.item) && !sideways(q))) {
    const { w, h } = sizeOf(p)
    if (rugs.length >= 1 + area / 90 || rugs.some((o) => meets(o, p))) continue
    const soft = p.item === 'sofa'
    const kind = soft ? d.pick(['carpet', 'carpet', 'starrug', ...made.rugs]) : 'rug'
    const box = soft ? { rug: [p.x, p.turn ? p.y - 2 : p.y] as Spot, w: 3, h: 3 } : { rug: [p.x, p.y] as Spot, w, h }
    buy(kind, (q) => { if (!layRug(r, rugs, q, [box], undefined, true)) return false; r.things.push(q); return true })
  }
  if (!r.things.some((p) => p.item === 'mat')) buy('mat', (q) => { if (!layRug(r, rugs, q, [], undefined, true)) return false; r.things.push(q); return true })

  // Windows and pictures
  const wall = (item: string, tint?: number) => buy(item, (p) => hang(r, [p], true), tint)
  const glass = r.things.find((p) => p.item === 'window')?.tint ?? d.int(4)
  for (let i = count('window'); i < Math.floor(r.w / 9); i++) if (!wall('window', glass)) break
  const art = ['picture', 'picture', 'shelf', 'poster', 'pennants', ...['neonart', 'worldmap', 'mosswall'].filter(rich), ...made.wall]
  for (let i = count('picture', 'shelf', 'poster', 'pennants', 'neonart', 'worldmap', 'mosswall') + crafted('wall'); i < Math.floor(r.w / 7); i++) if (!wall(d.pick(art.filter((id) => !id.includes('.') || !count(id)))) && !wall('poster')) break
  if (!count('clock', 'worldclocks') && !(rich('worldclocks') && d.chance(0.4) && wall('worldclocks'))) wall('clock')

  // Green in the corners, then at the ends of rows
  const green = Math.round(area / 60) + 2
  const corner = (item: string) => buy(item, (p) => place(r, p, { margin: 0.5, most: 7.5, like: (q, w, h) => cosy(r, q, w, h) }))
  if (!r.tight && roomy > 0.65 && rich('tree') && !count('tree')) corner('tree')
  for (let i = count('plant', 'palm', 'cactus', 'bonsai', 'planter', 'tree') + crafted('decor'); i < green; i++) {
    const item = d.pick(['plant', 'plant', 'palm', 'cactus', budget > 5e6 ? 'bonsai' : 'plant', ...made.small.filter((id) => !count(id) && families(id) < (FEW[familyOf(id)] ?? Infinity))])
    if (!corner(item)) break
  }
  if (rich('flag') && !count('flag') && d.chance(0.4)) corner('flag')
  const seat = r.things.find((p) => p.item === 'sofa')
  const near = (item: string, most: number) => seat && buy(item, (p) => place(r, p, { most, like: (q) => (Math.abs(q.x - seat.x - 1) + Math.abs(q.y - seat.y)) * 0.8 + (q.y ? 0 : 3) + (r.hides(q) ? 50 : 0) }))
  if (!count('lamp', 'paperlamp', 'arclamp')) near(d.chance(0.3) ? 'paperlamp' : 'lamp', 9)
  if (roomy > 0.6 && !count('pouf', 'beanbag', 'armchair')) near('pouf', 7)
  // A soft spot in front of the fire or the bed
  const warm = r.things.find((p) => p.item === 'fireplace' || p.item === 'nappod')
  if (warm && !count('sheepskin')) buy('sheepskin', (q) => { if (!layRug(r, rugs, q, [{ rug: [warm.x, warm.y + 1], w: 2, h: 1 }], undefined, true)) return false; r.things.push(q); return true })
  return cost
}

/* ---------- The best of them ---------- */

/** How many tiles it may look at for each kind of try: about a tenth of a second. */
const EFFORT = 6e6

/** Rows of desks worth trying, for this many of them. */
function rowsFor(n: number, w: number): number[][] {
  const most = Math.min(n, Math.floor(w / 3))
  const out: number[][] = []
  for (let a = 1; a <= most; a++) {
    if (Math.ceil(n / a) <= 5 && a <= 6 && (a > 1 || n < 3)) out.push([a])
    if (a % 2 === 0 && a * 3 + 2 <= w) out.push([a / 2, a / 2])
  }
  return out.length ? out : [[Math.max(1, most)]]
}

/**
 * A nice layout for everything a studio owns, with new décor for at most `budget`. The same seed gives
 * the same one. `style`: the catalogue's style for what's new, if the player wants a certain one. When there's no better way to fit it all in, things stay where they are.
 */
export function arrange(o: { items: Placed[]; tier: number; budget: number; seed: number; style?: string }): Plan {
  const f = floorOf(o.tier)
  // What a newer version put there stays as it is, and so does everything outside.
  const known = o.items.filter((p) => Object.hasOwn(ITEM, p.item) && !placeOf(p.item))
  const strange = o.items.filter((p) => !Object.hasOwn(ITEM, p.item) && !placeOf(p.item) && ITEM[p.item].kind !== 'wall').map((p) => ({ ...p, x: p.x - f.x, y: p.y - f.y }))
  const d = dice(o.seed)
  const from = stampOf(o.items, o.tier)
  const n = known.filter((p) => p.item === 'desk').length
  const styles: { s: Style; bias: number }[] = []
  const mirror = d.chance(0.5)
  const front = d.chance(0.25)
  const lean = d.int(3) - 1
  for (const row of rowsFor(n, f.w)) for (const side of row.length === 2 ? [0] : [-1, 0, 1]) for (const right of [false, true]) for (const facing of [false, true]) {
    styles.push({ s: { row, side, right, facing }, bias: (right === mirror ? 0 : 12) + (facing === front ? 0 : 7) + (row.length === 2 || side === lean ? 0 : 3) + (side && f.w >= 30 ? 5 : 0) + d.next() * 8 })
  }
  styles.sort((a, b) => a.bias - b.bias)

  let best: { r: Room; score: number } | null = null
  /** Layouts that fit, and how many are enough to choose from. */
  let good = 0
  const enough = known.length > 80 ? 2 : 5
  let effort = { left: EFFORT }
  const attempt = (s: Style, bias: number, tight: boolean) => {
    const all = known.map((p) => ({ ...p }))
    const r = furnish(all, o.tier, tight, s, dice(o.seed ^ 0x51ab3), best ? best.score - bias : Infinity, effort, strange)
    if (!r || !hang(r, all.filter((p) => ITEM[p.item].kind === 'wall'))) return
    good++
    const score = r.cost + bias
    if (!best || score < best.score) best = { r, score }
  }
  for (const { s, bias } of styles.slice(0, 30)) if (good < enough) attempt(s, bias, false)
  if (!best) effort = { left: EFFORT }
  if (!best) for (const { s, bias } of styles.slice(0, 16)) if (good < Math.min(3, enough)) attempt(s, bias, true)
  if (!best) return { items: o.items.map((p) => ({ ...p })), add: [], cost: 0, from }

  const { r } = best as { r: Room }
  effort.left = EFFORT
  const cost = decorate(r, o.budget, d, tasteOf(o.items, o.style), o.style)
  const real = ({ fresh: _, ...p }: Thing): Placed => ({ ...p, x: p.x + f.x, y: ITEM[p.item].kind === 'wall' ? 0 : p.y + f.y })
  const moved = new Map(r.things.filter((p) => !p.fresh).map((p) => [p.id, real(p)]))
  const items = o.items.map((p) => moved.get(p.id) ?? { ...p })
  const add = r.things.filter((p) => p.fresh).map((p) => { const { id: _, ...q } = real(p); return q })
  // Better the old layout than one that breaks a rule.
  const whole = [...items, ...add.map((p, i) => ({ ...p, id: `new-${i}` }))].filter((p) => Object.hasOwn(ITEM, p.item) && !placeOf(p.item))
  if (whole.some((p) => cantPlace(p, whole, o.tier, p.id))) return { items: o.items.map((p) => ({ ...p })), add: [], cost: 0, from }
  return { items, add, cost, from }
}

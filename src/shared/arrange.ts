// "Auto decorate": a room worth looking at from whatever a studio owns, with some new things. It only thinks: the main
// process checks the plan and applies it (Office.arrange), the view shows and acts it out.
//
// It tries a number of layouts and keeps the one with the best score (score.ts). In each, the desks come first, in rows or
// islands; then Claude, the safe and the back wall; then groups of things that belong together (rooms.ts), around what the
// studio has and then new ones; then light, the wall, rugs and plants. Every step looks for the cheapest place, where a
// tile costs more the more it's needed for something else (walking, sitting down, a view).
import { partsOf } from './catalog/index.ts'
import { FAMILY } from './catalog/families.ts'
import { gardening } from './gardening.ts'
import { cantPlace, dice, DOOR_X, floorOf, FLOORS, ITEM, sideways, sizeOf, WALLS, type Item, type Placed } from './office.ts'
import { actOf, placeOf, type Signs } from './plot.ts'
import { MIXES, PAPERS, RECIPES, SHAPE, type Shape, type ShapeId, type Slot, type Tone } from './rooms.ts'
import { behindDesk, COVER, COVERS, hiddenBy, inStyle, isDesk, isFlatInside, isLamp, isPlant, largestEmpty, lost, mostOf, related, scoreOf, topOf, ZONES } from './score.ts'

export { measure } from './score.ts'

export interface Plan {
  /** Everything the studio owns, moved or turned. */
  items: Placed[]
  /** New things, inside and in the garden. They get their ids when they're bought. */
  add: Omit<Placed, 'id'>[]
  cost: number
  /** The layout it was made for (see stampOf): the plan is only good for that one. */
  from: string
  /** How good the room looks with it, and how good it was, from 0 to 100 (score.ts). */
  score: number
  was: number
  /** Another wallpaper and floor: places in WALLS and FLOORS. */
  wall?: number
  floor?: number
}

/** The last plan that was applied, for as long as it can be undone. */
export interface Arranged {
  at: number
  /** The ids of what was bought for it, and what that cost. */
  added: string[]
  cost: number
}

/** Furniture of the kind "Work" that's only for looks and comfort. */
const FURNITURE = new Set(['bookcase', 'books', 'sideboard', 'drawers', 'drawingtable', 'roundtable', 'magazines', 'lectern', 'easel', 'meeting'])
/** What a plan may buy: never what people work with, nor anything for the car park. */
export function buyable(item: string): boolean {
  const it = ITEM[item]
  if (it.fixed || placeOf(item) === 'parking') return false
  return placeOf(item) === 'out' || ['comfort', 'decor', 'wall', 'floor', 'kitchen', 'fun'].includes(it.kind) || FURNITURE.has(familyOf(item))
}

/** Tells one layout from another. */
export const stampOf = (items: Placed[], tier: number): string =>
  `${tier}|${items.map((p) => [p.id, p.item, p.x, p.y, p.turn, p.tint, p.worker ?? ''].join()).sort().join(';')}`

/** Something that's done in steps. */
type Work<T> = Generator<undefined, T, undefined>
const familyOf = (item: string): string => item.split('.')[0]
type Thing = Placed & { fresh?: true }
type Spot = [x: number, y: number]
const flat = isFlatInside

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
/** Small things of the kitchen and the like, which stand with something and not along the wall. */
const LOOSE = new Set(['barstool', 'cakestand', 'petbowls', 'pettoys', 'scratcher', 'toybox', 'guitar', 'musicbox', 'radio', 'magazines', 'bistro', 'swing', 'bar'])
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
  /** The kitchen is on the right. */
  right = false
  /** The groups that stand there, and where a rug would lie under them. */
  readonly zones: { x: number; y: number; w: number; h: number; tone: Tone; id: ShapeId }[] = []
  readonly sets: { rug: Spot; w: number; h: number }[] = []
  /** What couldn't be reached before anything was changed, and how many tiles. */
  private lax: { tiles: number; things: Set<Thing> } | null = null
  private changes = 0
  private near = { n: -1, item: '', kin: [] as { x: number; y: number; w: number; h: number }[], twins: [] as Thing[] }
  private desks = { n: -1, list: [] as Thing[] }
  private veil: { n: number; up: Float32Array } = { n: -1, up: new Float32Array(0) }
  private seen: Uint8Array
  private queue: Int16Array

  /** `effort` counts what trying took, so that a hopeless room doesn't take long. */
  constructor(readonly tier: number, readonly tight: boolean, readonly effort: { left: number }) {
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

  /** All of this stays exactly where it is, whether or not it's well placed. */
  settle(list: Thing[], strange: Thing[]): void {
    for (const p of [...list, ...strange]) if (!flat(p.item) && !strange.includes(p)) this.mark(p, 1); else if (strange.includes(p)) this.block(p)
    this.things.push(...list)
    this.reachable()
    let tiles = 0
    for (let k = 0; k < this.w * this.h; k++) if (!this.shut[k] && !this.seen[k]) tiles++
    this.lax = { tiles, things: new Set(this.things.filter((p) => !flat(p.item) && !this.gets(p))) }
  }

  private mark(p: Thing, v: 0 | 1): void {
    this.changes++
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
    let cut = this.tight ? Infinity : this.lax?.tiles ?? 0
    for (let k = 0; k < w * h; k++) if (!shut[k] && !seen[k] && --cut < 0) return false
    return this.things.every((p) => flat(p.item) || this.gets(p) || this.lax?.things.has(p))
  }
  /** Somebody can get to it, going by what `seen` says. */
  private gets(p: Thing): boolean {
    const { w, h, shut, seen } = this
    if (isDesk(p.item)) return !!seen[(p.y + (p.turn ? 0 : 1)) * w + p.x + 1]
    // People go to the first of these that's free, so that's the one that counts.
    const at = besides(p).find(([x, y]) => x >= 0 && y >= 0 && x < w && y < h && !shut[y * w + x])
    return !!at && !!seen[at[1] * w + at[0]]
  }

  /** How high above the floor line the wall is hidden, for each column. */
  hidden(more: Thing[] = []): Float32Array { return hiddenBy([...this.things, ...more], this.w) }

  /** Whether standing here would hide something on the wall. */
  hides(p: Thing): boolean {
    if ((topOf(p.item) ?? 48) <= p.y * 16 + 24) return false
    const { w } = sizeOf(p)
    const behind = this.things.filter((o) => ITEM[o.item].kind === 'wall' && o.x < p.x + w && p.x < o.x + sizeOf(o).w)
    if (!behind.length) return false
    // Looked up for every place that's tried, so what's hidden already is only worked out once.
    if (this.veil.n !== this.changes) this.veil = { n: this.changes, up: this.hidden() }
    const after = this.veil.up.slice()
    const top = (topOf(p.item) ?? 32 + sizeOf(p).h * 16) - (p.y + sizeOf(p).h) * 16
    for (let x = p.x; x < p.x + w; x++) after[x] = Math.max(after[x], top)
    return behind.some((o) => lost(o, o.x, after) > HIDDEN)
  }

  /** What stands there that goes with an item, and what's too much like it. */
  around(item: string): { kin: { x: number; y: number; w: number; h: number }[]; twins: Thing[] } {
    if (this.near.n !== this.changes || this.near.item !== item) {
      const all = this.things.filter((o) => !flat(o.item) && !isDesk(o.item))
      const small = (o: Thing) => SMALL.includes(o.item) || o.item === item || (isPlant(o.item) && isPlant(item))
      this.near = { n: this.changes, item, kin: all.filter((o) => related(o.item, item)).map((o) => ({ x: o.x, y: o.y, ...sizeOf(o) })), twins: all.filter(small) }
    }
    return this.near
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
    if (this.desks.n !== this.changes) this.desks = { n: this.changes, list: this.things.filter((o) => isDesk(o.item)) }
    if (top < p.y * 16 - 6) for (const o of this.desks.list) if (o.y + 2 <= p.y && top < o.y * 16 + 38 && o.x < p.x + w && p.x < o.x + sizeOf(o).w) n += 12
    return n
  }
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
  /** The rows of the desks: how many stand side by side in each island. */
  row: number[]
  /** The desks face the front, towards Claude. */
  facing: boolean
  /** Where the block stands: -1 left, 0 in the middle, 1 right. */
  side: number
  /** Rows more between the back wall and the desks, for a place to sit there. */
  low: number
}

/** Put one thing in the cheapest place. `like` says what a place costs besides its tiles. */
function place(r: Room, p: Thing, o: { margin?: number; turns?: number[]; most?: number; like: (p: Thing, w: number, h: number) => number }): boolean {
  const found: { x: number; y: number; turn: number; n: number }[] = []
  r.effort.left -= r.w * r.h * 2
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
  const desks = r.things.filter((o) => isDesk(o.item))
  const beside = (x: number, y: number) => desks.some((o) => o.y < y + s.h && y < o.y + 2 && o.x < x && x <= o.x + 4) && desks.some((o) => o.y < y + s.h && y < o.y + 2 && o.x > x && o.x <= x + s.w + 1)
  for (let y = 0; y + s.h <= r.h; y++) for (let x = 0; x + s.w <= r.w; x++) {
    // The way between two blocks of desks is for walking.
    let n = like(x, y) + (beside(x, y) ? 14 : 0)
    let ok = true
    for (const q of s.parts) {
      const at = { ...q.p, x: x + q.x, y: y + q.y, turn: q.turn }
      const { w, h } = sizeOf(at)
      if (!r.fits(at.x, at.y, w, h)) { ok = false; break }
      n += r.priceAt(at, 1.5) + (y < 2 && r.hides(at) ? 15 : 0) + (behindDesk(r.things, at) ? 9 : 0)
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

const turnsOf = (item: string): number[] => (ITEM[item].quarter ? [0, 1] : ITEM[item].turns === 4 ? [0, 1, 2, 3] : [0])

/** The frame of the front door would cover the name plate below a desk here: it's two tiles high and a little wider than the door. */
const hidesPlate = (r: Room, x: number, y: number): boolean => y + 2 >= r.h - 2 && x < r.door + 3 && x + 3 > r.door - 1

/** A block of desks that suits this many, or null when these rows are too long or too many. */
function deskSpots(r: Room, n: number, s: Style): { spots: Spot[]; box: [number, number, number, number] } | null {
  const per = s.row.reduce((a, b) => a + b, 0)
  const rows = Math.ceil(n / per)
  const ways = s.row.length - 1
  const gap = ways ? Math.max(2, Math.min(ways > 1 ? 3 : 4, Math.floor((r.w - per * 3) / ways))) : 0
  const w = per * 3 + gap * ways
  // Below a desk two rows stay free, or the screens there cover the name plate.
  const pitch = r.tight ? 3 : 4
  const h = rows * pitch - (pitch - 2)
  const top = (r.h >= 11 && 3 + h <= r.h - (r.h >= 14 ? 3 : 1) ? 3 : 2) + (s.low && 3 + s.low + h <= r.h - 4 ? s.low : 0)
  if (w > r.w || top + h > r.h - (r.tight ? 0 : 1)) return null
  const free = r.w - w
  const x0 = s.side === 0 ? free >> 1 : s.side < 0 ? Math.min(free, r.w > 20 ? 1 : 0) : free - Math.min(free, r.w > 20 ? 1 : 0)
  const spots: Spot[] = []
  for (let i = 0; i < rows * per && spots.length < n; i++) {
    const c = i % per
    let island = 0
    for (let before = s.row[0]; c >= before; before += s.row[++island]);
    const at: Spot = [x0 + c * 3 + island * gap, top + Math.floor(i / per) * pitch]
    if (r.tight || !hidesPlate(r, ...at)) spots.push(at)
  }
  if (spots.length < n) return null
  return { spots, box: [x0, top, w, h] }
}

/** Furnish an empty room with all of it, or give up: when it doesn't fit, or costs more than `most`. */
function* furnish(all: Thing[], tier: number, tight: boolean, s: Style, d: ReturnType<typeof dice>, most: number, effort: { left: number }, strange: Thing[], shop: Shop, zones: ShapeId[]): Work<Room | null> {
  const r = new Room(tier, tight, effort)
  r.right = s.right
  for (const p of strange) r.block(p)
  const left = new Set(all.filter((p) => !flat(p.item)))
  const take = (...ids: string[]): Thing[] => { const out = [...left].filter((p) => ids.includes(p.item)).sort((a, b) => ids.indexOf(a.item) - ids.indexOf(b.item)); for (const p of out) left.delete(p); return out }
  /** Things this file has never heard of. */
  const others = (fits: (it: Item) => boolean): Thing[] => take(...[...left].map((p) => p.item).filter((id) => !KNOWN.has(id) && !LOOSE.has(familyOf(id)) && fits(ITEM[id])))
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

  yield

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

  yield

  // The safe, where people can get at it even with coins in front of it.
  const cx = desks.length && s.side ? mid - s.side * r.w / 4 : mid
  for (const p of take('safe')) {
    if (!place(r, p, { like: (q) => (q.y ? 25 + q.y : 0) + far(q.x + 1.5, cx, 0.35) + [0, 1, 2].reduce((n, i) => n + (r.solid[(q.y + 2) * r.w + q.x + i] ? 5 : 0), 0) })) return null
    r.charge(p.x, p.y + 1, 3, 2, 8)
    if (!tight) for (let i = 0; i < 3; i++) if (p.y + 1 < r.h) r.keep[(p.y + 1) * r.w + p.x + i] = 1
  }

  yield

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
  const line = function* (list: Thing[], order: string[], from: number, step: 1 | -1): Work<void> {
    let x = from
    for (const p of list.sort((a, b) => rank(order, a.item) - rank(order, b.item))) {
      yield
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
  yield* line(lists.kitchen, KITCHEN, kx + into * edge, into)
  // On the side of the safe away from the kitchen, starting next to it
  const start = safe && !safe.y ? (s.right ? safe.x - 1 : safe.x + 3) : Math.round(mid)
  yield* line(lists.office, OFFICE, Math.max(0, Math.min(r.w - 1, start)), into)
  yield* line(lists.games, BACK, gx - into * edge, into === 1 ? -1 : 1)

  yield
  if (r.cost > most || !hang(r, all.filter((p) => ITEM[p.item].kind === 'wall'))) return null
  yield

  // Groups around what the studio has. What's missing in them may be bought, as long as it isn't what they're about.
  const claude = r.things.find((p) => p.item === 'manager')
  // The same purse for all of it
  const o = Object.assign(shop, { kx, gx })
  for (const id of ['tv', 'sofas', 'lounge', 'meeting', 'games', 'cards', 'dining', 'music', 'green', 'nook'] as ShapeId[]) {
    const shape = SHAPE[id]
    const about = shape.slots.filter((q) => q.must)
    for (;;) {
      const owns = about.filter((q) => [...left].some((p) => fillsSlot(p.item, q)))
      if (!owns.length || (['sofas', 'music'].includes(id) && owns.length < about.length) || (id === 'sofas' && [...left].filter((p) => fillsSlot(p.item, about[0])).length < 2)) break
      if (['dining', 'meeting', 'green', 'nook'].includes(id) && !owns.includes(about[0])) break
      if (id === 'games' && ![...left].some((p) => fillsSlot(p.item, about[0]))) break
      const n = left.size
      const ok = yield* group(r, shape, o, d, left)
      if (!ok || left.size === n) break
    }
  }
  // A lonely chair gets a couch or a bookcase for company.
  const chair = [...left].find((p) => actOf(p.item) === 'armchair')
  if (chair && !tight) for (const id of zones) {
    if (!['lounge', 'reading', 'fireside', 'sofas', 'study', 'tv'].includes(id) || r.zones.some((z) => z.id === id)) continue
    if (yield* group(r, SHAPE[id], o, d, left)) break
  }
  if (r.cost > most) return null

  // Big things that found no group get a place with room around it.
  const wide = (p: Thing, x: number, y: number) => {
    const isGame = GAMES.includes(actOf(p.item))
    const ok = place(r, p, {
      margin: isGame ? 3 : 2.5, turns: turnsOf(p.item),
      like: (q, w, h) => far(q.x + w / 2, x, 0.5) + far(q.y + h / 2, y, 0.5) + (isGame ? ends(r, q, w, h) * 6 : 0)
    })
    if (ok) { const { w, h } = sizeOf(p); r.charge(p.x - 1, p.y - 1, w + 2, h + 2, 3) }
    return ok
  }
  const beside = s.side ? mid - (s.side * r.w) / 4 : claude && claude.x + 2 < mid ? r.w - 5 : 5
  for (const p of [...left].filter((q) => ITEM[q.item].w > 1 && ITEM[q.item].h > 1).sort((a, b) => ITEM[b.item].w * ITEM[b.item].h - ITEM[a.item].w * ITEM[a.item].h)) {
    left.delete(p)
    yield
    if (!wide(p, GAMES.includes(actOf(p.item)) ? gx : beside, r.h * 0.65)) return null
  }
  if (r.cost > most) return null

  // Whatever is left: soft things near the others, machines along the walls, small things in corners.
  const lounge = r.things.find((p) => actOf(p.item) === 'sofa')
  const wall = (q: Thing, w: number, h: number) => Math.min(q.x, r.w - q.x - w, q.y, r.h - q.y - h)
  const facing = (q: Thing, w: number, h: number) => (q.turn === 0 ? 0 : q.turn === 1 ? (q.y + h === r.h ? 0 : 3) : q.turn === 2 ? (q.x + w === r.w ? 0 : 3) : q.x ? 3 : 0)
  const small = (p: Thing) => ITEM[p.item].kind === 'decor' || isPlant(p.item) || (isLamp(p.item) && ITEM[p.item].w === 1)
  const singles = [...loose, ...[...left].filter((p) => !small(p)).sort((a, b) => ITEM[b.item].w - ITEM[a.item].w)]
  for (const p of singles) {
    left.delete(p)
    yield
    const soft = ITEM[p.item].kind === 'comfort' || SOFT.includes(p.item)
    const tx = soft ? (lounge ? lounge.x + 1 : gx) : ITEM[p.item].kind === 'kitchen' ? kx : gx
    const ty = soft ? (lounge ? lounge.y + 1 : r.h) : r.h / 2
    if (!place(r, p, { margin: 1, turns: turnsOf(p.item), like: (q, w, h) => far(q.x, tx, 0.25) + far(q.y, ty, 0.25) + Math.min(3, wall(q, w, h)) * 2 + (turnsOf(p.item).length === 4 ? facing(q, w, h) : 0) - company(r, q, w, h) })) return null
    const { w, h } = sizeOf(p)
    r.charge(p.x, p.y + h, w, 1, 3)
  }
  if (r.cost > most) return null
  for (const p of [...left].sort((a, b) => ITEM[b.item].w - ITEM[a.item].w)) {
    yield
    if (!place(r, p, { margin: 0.5, turns: turnsOf(p.item), like: (q, w, h) => cosy(r, q, w, h) - company(r, q, w, h) * 0.5 })) return null
  }

  // Rugs, the big ones first. They may lie under anything but each other.
  const laid = r.things.filter((p) => ITEM[p.item].kind === 'floor')
  const n = laid.length
  const rugs = all.filter((p) => ITEM[p.item].kind === 'floor' && !laid.includes(p)).sort((a, b) => ITEM[b.item].w * ITEM[b.item].h - ITEM[a.item].w * ITEM[a.item].h)
  for (const p of rugs) if (!layRug(r, laid, p, r.sets, claude)) return null
  r.things.push(...laid.slice(n))
  return r
}

/** Whether something can stand in this place of a group. */
const fillsSlot = (item: string, q: Slot): boolean => {
  if (!q.uses.includes(familyOf(item)) && !q.uses.includes(actOf(item))) return false
  const s = sizeOf({ item, turn: q.turn ?? 0 })
  return s.w === q.size[0] && s.h === q.size[1]
}

/** How much nicer it is here for what's around: things of the same kind of corner within two tiles. */
function company(r: Room, p: Thing, w: number, h: number): number {
  let n = 0
  for (const { x, y, w: a, h: b } of r.around(p.item).kin) if (x < p.x + w + 2 && p.x < x + a + 2 && y < p.y + h + 2 && p.y < y + b + 2 && (n += 2) > 3) break
  return n
}

/** What can be spent, on what. */
interface Shop {
  /** For the whole plan, and for one group. */
  left: number
  budget: number
  taste: string[]
  /** Little money for such a room. */
  frugal: boolean
  /** How many there are of each item, to stop before it's too many. */
  has: Map<string, number>
}

/** Something for one of these uses in the studio's styles; else the plain one, if that's among them. */
function choose(shop: Shop, uses: string[], most: number, d: ReturnType<typeof dice>, size?: [number, number], turn = 0): string | null {
  const ok = (id: string | null): id is string => {
    if (!id || !Object.hasOwn(ITEM, id) || !buyable(id) || ITEM[id].price > Math.min(most, shop.left) || (shop.has.get(id) ?? 0) >= mostOf(id)) return false
    if (!size) return true
    const s = sizeOf({ item: id, turn })
    return s.w === size[0] && s.h === size[1]
  }
  const [main, second] = shop.taste
  for (const style of second && d.chance(0.25) ? [second, main] : [main, second]) {
    if (!style) continue
    const fits = uses.map((u) => inStyle(u, style)).filter(ok)
    // With little money, whatever costs least
    if (fits.length && shop.frugal) return [...fits, ...uses.filter((u) => !(u in FAMILY)).filter(ok)].sort((a, b) => ITEM[a].price - ITEM[b].price)[0]
    // Mostly the first that comes in this style, now and then the next
    if (fits.length) return fits[fits.length > 1 && d.chance(0.3) ? 1 : 0]
  }
  return uses.filter((u) => !(u in FAMILY)).find(ok) ?? null
}

/** Put a group somewhere: with what there is in `stock`, and new things for the rest. False when it can't be had or has no place. */
function* group(r: Room, shape: Shape, o: Shop & { kx: number; gx: number }, d: ReturnType<typeof dice>, stock?: Set<Thing>, spot?: { x: number; y: number }, most = o.budget / 3): Work<boolean> {
  const shop = o
  if (shape.w > r.w || shape.h > r.h) return false
  const cap = Math.min(most, shop.left)
  let cost = 0
  const parts: { q: Slot; p: Thing }[] = []
  const used = new Set<Thing>()
  const chosen = new Map<string, string>()
  // The musts first, so that the money isn't gone when it comes to them.
  for (const q of [...shape.slots].sort((a, b) => +!!b.must - +!!a.must)) {
    const own = stock && [...stock].filter((p) => !used.has(p) && fillsSlot(p.item, q)).sort((a, b) => rank(q.uses, familyOf(a.item)) - rank(q.uses, familyOf(b.item)))[0]
    if (own) { used.add(own); parts.push({ q, p: own }); continue }
    if (r.tight) { if (q.must) return false; continue }
    // Two chairs of one group are the same.
    const key = q.uses.join()
    const twin = stock && [...used].find((p) => fillsSlot(p.item, q))
    const same = chosen.get(key)
    const id: string | null = twin && buyable(twin.item) && ITEM[twin.item].price <= cap - cost ? twin.item : same && ITEM[same].price <= cap - cost ? same : choose(shop, q.uses, cap - cost, d, q.size, q.turn)
    if (!id) { if (q.must) return false; continue }
    chosen.set(key, id)
    cost += ITEM[id].price
    parts.push({ q, p: { ...fresh(id, d), tint: twin?.item === id ? twin.tint : d.int(ITEM[id].tints ?? 1) } })
  }
  // In pairs, or the same colour at least
  const tint = new Map<string, number>()
  for (const { p } of parts) if (p.fresh) { if (!tint.has(p.item)) tint.set(p.item, p.tint); p.tint = tint.get(p.item)! }
  const { kx, gx } = o
  const towards = shape.tone === 'loud' ? gx : shape.id === 'kitchen' || shape.id === 'bar' ? kx : r.w - 1 - gx
  const jitter = d.int(1e6)
  for (const list of [parts, parts.filter((q) => q.q.must || !q.p.fresh), parts.filter((q) => !q.p.fresh)]) {
    if (list !== parts && list.length === parts.length) continue
    if (!list.length || (stock && !list.some((q) => !q.p.fresh))) return false
    for (const flip of d.chance(0.5) ? [true, false] : [false, true]) {
      yield
      const set: Group = { w: shape.w, h: shape.h, parts: list.map(({ q, p }) => ({ p, x: flip ? shape.w - q.x - q.size[0] : q.x, y: q.y, turn: flip && ITEM[p.item].turns === 4 && (q.turn ?? 0) > 1 ? 5 - q.turn! : q.turn ?? 0 })) }
      const at = placeSet(r, set, (x, y) => {
        if (shape.wall && y && !stock) return Infinity
        if (spot) return Math.abs(x + shape.w / 2 - spot.x) + Math.abs(y + shape.h / 2 - spot.y)
        const edge = Math.min(x, r.w - x - shape.w, shape.wall ? y : 99, r.h - y - shape.h)
        // Noise and quiet keep apart.
        let clash = 0
        for (const z of r.zones) if (z.tone !== 'any' && shape.tone !== 'any' && z.tone !== shape.tone && x < z.x + z.w + 2 && z.x < x + shape.w + 2 && y < z.y + z.h + 2 && z.y < y + shape.h + 2) clash += 7
        // And every group keeps a way around it.
        if (!stock || !r.tight) for (const z of r.zones) if (x < z.x + z.w + 1 && z.x < x + shape.w + 1 && y < z.y + z.h + 1 && z.y < y + shape.h + 1) clash += 8
        return edge * 1.2 + Math.abs(x + shape.w / 2 - towards) * (shape.wall ? 0.25 : 0.12) + clash + (((x * 31 + y * 17 + jitter) * 7919) % 100) / 40
      }, r.tight ? Infinity : stock ? 60 : 34)
      if (!at) continue
      const box = { x: at[0], y: at[1], w: shape.w, h: shape.h }
      r.zones.push({ ...box, tone: shape.tone, id: shape.id })
      for (const { p } of list) {
        stock?.delete(p)
        if (p.fresh) { shop.left -= ITEM[p.item].price; shop.has.set(p.item, (shop.has.get(p.item) ?? 0) + 1) }
      }
      if (shape.rug) {
        const g = shape.rug
        const under = { x: at[0] + (flip ? shape.w - g.x - g.w : g.x), y: at[1] + g.y, w: g.w, h: g.h }
        r.sets.push({ rug: [under.x, under.y], w: g.w, h: g.h })
        if (!stock) carpet(r, shop, g.uses, under, d)
      }
      return true
    }
  }
  return false
}

const fresh = (item: string, d: ReturnType<typeof dice>): Thing => ({ id: '', item, x: 0, y: 0, turn: 0, tint: d.int(ITEM[item].tints ?? 1), fresh: true })

/** Buy a rug for under a group, in the middle of it. */
function carpet(r: Room, shop: Shop, uses: string[], under: { x: number; y: number; w: number; h: number }, d: ReturnType<typeof dice>): boolean {
  const laid = r.things.filter((p) => ITEM[p.item].kind === 'floor')
  for (const use of uses) {
    const id = choose(shop, [use], shop.budget / 8, d)
    if (!id) continue
    const p = fresh(id, d)
    for (const turn of ITEM[id].quarter ? [0, 1] : [0]) {
      const { w, h } = sizeOf({ item: id, turn })
      if (w > under.w + 1 || h > under.h + 1 || w * h < under.w * under.h * 0.45) continue
      Object.assign(p, { turn, x: Math.max(0, Math.min(r.w - w, under.x + ((under.w - w) >> 1))), y: Math.max(0, Math.min(r.h - h, under.y + ((under.h - h) >> 1))) })
      if (laid.some((q) => meets(p, q))) continue
      r.things.push(p)
      shop.left -= ITEM[id].price
      shop.has.set(id, (shop.has.get(id) ?? 0) + 1)
      return true
    }
  }
  return false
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
  const twin = r.around(p.item).twins.some((o) => Math.abs(o.x - p.x) + Math.abs(o.y - p.y) < 4)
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
/** Something to smile about: one in a room. */
const ODD = ['teddy', 'chest', 'orrery', 'bust', 'robot', 'globe', 'balloons', 'flag', 'telescope']

/** The style of the catalogue that a studio has most of, if that's five things or more. */
function styleOf(items: Placed[]): string | undefined {
  const n = new Map<string, number>()
  for (const p of items) { const { style } = partsOf(p.item); if (style) n.set(style.id, (n.get(style.id) ?? 0) + 1) }
  const [most] = [...n].sort((a, b) => b[1] - a[1])
  return most?.[1] >= 5 ? most[0] : undefined
}

/** Groups that are the same kind of corner: one of each is enough, but for two in the largest building. */
const KIND: Partial<Record<ShapeId, string>> = { tv: 'lounge', sofas: 'lounge', study: 'reading', nook: 'reading', bistro: 'dining', cards: 'dining', water: 'green', plants: 'green', kitchen: 'kitchen' }
const kindOf = (id: ShapeId): string => KIND[id] ?? id

/** Furnish what's still bare, as long as there's money and it doesn't get cramped. */
function* decorate(r: Room, shop: Shop, zones: ShapeId[], cover: [number, number], tier: number, d: ReturnType<typeof dice>): Work<void> {
  const area = r.w * r.h
  const o = Object.assign(shop, { kx: r.right ? r.w - 1 : 0, gx: r.right ? 0 : r.w - 1 })
  const covered = () => { let n = 0; for (const p of r.things) if (!flat(p.item) && !isDesk(p.item)) { const s = sizeOf(p); n += s.w * s.h } return n / area }
  const buy = (id: string | null, put: (p: Thing) => boolean): boolean => {
    if (!id || ITEM[id].price > shop.left) return false
    const p = fresh(id, d)
    const like = r.things.find((q) => q.item === id)
    if (like) p.tint = like.tint
    if (!put(p)) return false
    shop.left -= ITEM[id].price
    shop.has.set(id, (shop.has.get(id) ?? 0) + 1)
    return true
  }
  /** Dear things only in a group: single ones stay small against the budget. */
  const single = Math.max(shop.budget / 8, Math.min(30e3, shop.budget / 4))

  // A place for each purpose
  const most = tier > 2 ? 2 : 1
  const many = (id: ShapeId) => r.zones.filter((z) => kindOf(z.id) === kindOf(id)).length
  const wanted = ZONES[tier] + 1
  // Light, the wall and plants make more of a room than a second couch.
  const later = shop.budget * 0.4
  shop.left -= later
  for (const id of zones) {
    if (r.zones.length >= wanted || covered() > cover[1] - 0.02) break
    if (r.zones.some((z) => z.id === id) || many(id) >= most) continue
    yield* group(r, SHAPE[id], o, d, undefined, undefined, shop.budget / Math.min(4, 1 + ZONES[tier]))
  }
  shop.left += later
  yield

  // Light where there is none
  const lit = new Uint8Array(area)
  const light = (p: Thing) => {
    const { w, h } = sizeOf(p)
    const y0 = ITEM[p.item].kind === 'wall' ? 0 : p.y
    let n = 0
    const at: number[] = []
    for (let y = Math.max(0, y0 - 5); y < Math.min(r.h, y0 + h + 5); y++) for (let x = Math.max(0, p.x - 5); x < Math.min(r.w, p.x + w + 5); x++) {
      if (Math.hypot(Math.max(p.x - x, x - p.x - w + 1, 0), Math.max(y0 - y, y - y0 - h + 1, 0)) > 5) continue
      const k = y * r.w + x
      if (!lit[k]) { n++; at.push(k) }
    }
    return { n, at }
  }
  for (const p of r.things) if (isLamp(p.item)) for (const k of light(p).at) lit[k] = 1
  const windows = r.things.filter((p) => p.item === 'window').length
  for (let i = windows; i < Math.floor(r.w / 9); i++) {
    yield
    if (ITEM.window.price > single || !buy('window', (p) => hang(r, [p], true) && (light(p).at.forEach((k) => (lit[k] = 1)), true))) break
  }
  const dark = () => lit.reduce((n, v) => n - v, area)
  const lamp = choose(shop, ['standinglamp', 'floorlantern', 'lamp', 'paperlamp'], single, d)
  const other = choose(shop, ['floorlantern', 'candles', 'paperlamp', 'lamp'], single, d) ?? lamp
  for (let i = 0; i < (shop.budget < 3e5 ? 2 : 12) && dark() > area * 0.12; i++) {
    yield
    const id = [lamp, other][i % 2]
    if (id && (shop.has.get(id) ?? 0) >= mostOf(id)) continue
    if (!buy(id, (p) => place(r, p, { margin: 0.5, most: 6, like: (q, w, h) => { const c = cosy(r, q, w, h); return c > 8 ? 99 : c * 0.6 + 6 - light(q).n * 0.12 } }) && (light(p).at.forEach((k) => (lit[k] = 1)), true))) { if (i % 2) break }
  }

  // The wall: something large in the middle of each gap, something small beside it
  const large = ['triptych', 'tapestry', 'roundwindow', 'curtains', 'plates', 'wallcase', 'wallpanel', 'menuboard', 'worldmap', 'picture', 'shelf', 'pennants']
  const little = ['sconce', 'wallplanter', 'crest', 'wallmirror', 'banner', 'cuckoo', 'barometer', 'calendar', 'poster', 'clock']
  const gaps = () => {
    const full = new Uint8Array(r.w)
    const hidden = r.hidden()
    for (const p of r.things) if (ITEM[p.item].kind === 'wall') full.fill(1, p.x, p.x + sizeOf(p).w)
    let used = 0
    let gap = 0
    let run = 0
    for (let x = 0; x < r.w; x++) if (full[x] || hidden[x] > 20) { used++; run = 0 } else gap = Math.max(gap, ++run)
    return { used: used / r.w, gap }
  }
  let bad = 0
  for (let i = 0; i < 24 && bad < 5; i++) {
    const { used, gap } = gaps()
    if (gap < 3 || (used > 0.8 && gap < 5)) break
    yield
    const list = gap >= 5 && i % 3 !== 2 ? large : little
    // A few in turn, not always the first one that comes in the style
    const from = d.int(list.length)
    const id = choose(shop, [...list.slice(from), ...list.slice(0, from)], single, d)
    const twice = id && r.things.filter((p) => p.item === id).length >= (['poster', 'picture', 'sconce'].includes(familyOf(id)) ? 3 : 2)
    if (!id || twice || !buy(id, (p) => hang(r, [p], true))) bad++
  }

  // At the door
  const way = (q: Thing, w: number) => Math.min(Math.abs(q.x + w - r.door + 1), Math.abs(q.x - r.door - 3)) * 1.5 + (r.h - q.y - 1) * 2
  if (!r.tight) for (const uses of area < 200 ? [['coatstand']] : [['coatstand'], ['umbrellas', 'mirror']]) {
    yield
    if (r.things.some((p) => uses.includes(familyOf(p.item)))) continue
    buy(choose(shop, uses, single, d), (p) => place(r, p, { margin: 0, most: 14, like: way }))
  }
  const laid = () => r.things.filter((p) => ITEM[p.item].kind === 'floor')
  const lay = (p: Thing, x: number, y: number, turn = 0): boolean => {
    Object.assign(p, { x, y, turn })
    const { w, h } = sizeOf(p)
    if (x < 0 || y < 0 || x + w > r.w || y + h > r.h || laid().some((q) => meets(p, q))) return false
    r.things.push(p)
    return true
  }
  buy(choose(shop, ['doormat', 'mat'], single, d), (p) => lay(p, p.item === 'mat' ? r.door - 1 : r.door, r.h - 1) || lay(p, r.door, r.h - 2))

  // Groups that stand there without a rug, and the ways between the desks
  const rugs = () => laid().reduce((n, p) => { const { w, h } = sizeOf(p); return n + w * h }, 0) / area
  for (const z of r.sets) if (rugs() < 0.24 && !laid().some((p) => meets(p, { ...p, item: 'mat', x: z.rug[0], y: z.rug[1], turn: 0 }))) carpet(r, shop, z.w > 5 ? ['grandrug', 'ovalrug', 'carpet'] : z.w > 4 ? ['ovalrug', 'arearug', 'carpet'] : z.w > 3 ? ['arearug', 'rug', 'smallrug'] : ['smallrug', 'squarerug', 'starrug'], { x: z.rug[0], y: z.rug[1], w: z.w, h: z.h }, d)
  const rows = new Map<number, number[]>()
  for (const p of r.things) if (p.item === 'desk') rows.set(p.y, [...(rows.get(p.y) ?? []), p.x])
  const runner = choose(shop, ['longrunner', 'mat'], single, d)
  if (runner && rows.size > 1) for (const [y, xs] of [...rows].sort((a, b) => a[0] - b[0]).slice(-1)) {
    if (rugs() > 0.24) break
    const at = [Math.min(...xs), Math.max(...xs)]
    buy(runner, (p) => { const { w } = sizeOf(p); return lay(p, at[0] + ((at[1] + 3 - at[0] - w) >> 1), y + 3) })
  }

  // The largest bare spot gets the group that fits it, until there's none left
  const extra: ShapeId[] = [...zones, 'dining', 'green', 'lounge', 'cards', 'bistro', 'water', 'reading', 'music', 'plants', 'bar']
  const tried = new Set<string>()
  for (let i = 0; i < 14; i++) {
    yield
    const spot = largestEmpty(r.solid, r.w, r.h)
    if (!spot || spot.w * spot.h <= area * 0.04 + 9 || covered() > cover[1]) break
    let done = false
    const fits = [...new Set(extra)].map((id) => SHAPE[id]).filter((q) => q.w <= spot.w && q.h <= spot.h && !tried.has(`${q.id}`) && many(q.id) < most + (kindOf(q.id) === 'green' ? 1 : 0) && !(r.zones.some((z) => z.id === q.id) && q.id !== 'plants'))
    for (const q of fits.sort((a, b) => b.w * b.h - a.w * a.h + d.int(9) - 4).slice(0, 4)) {
      if (yield* group(r, q, o, d, undefined, { x: spot.x + spot.w / 2, y: spot.y + spot.h / 2 }, shop.budget / 4)) { done = true; break }
      tried.add(q.id)
    }
    if (!done) break
  }

  // Something odd, and plants: in corners, then at the ends of groups and rows
  buy(choose(shop, [...ODD].sort(() => d.next() - 0.5), single, d), (p) => place(r, p, { margin: 0.5, most: 8, like: (q, w, h) => cosy(r, q, w, h) }))
  const green = () => r.things.reduce((n, p) => n + (isPlant(p.item) ? (familyOf(p.item) === 'tree' ? 2 : 1) : 0), 0)
  bad = 0
  for (let i = 0; i < 30 && bad < 4 && green() < (area / 25) * 0.8 && covered() < cover[1] + 0.01; i++) {
    yield
    const list = [['flowerpot', 'plantstand'], ['plant'], ['plantstand', 'palm'], ['palm', 'cactus'], ['bonsai', 'cactus'], ['cactus', 'plant']][i % 6]
    if (!buy(choose(shop, list, single, d), (p) => place(r, p, { margin: 0.5, most: 8.5, like: (q, w, h) => cosy(r, q, w, h) - company(r, q, w, h) * 0.3 }))) bad++
  }
}

/* ---------- The best of them ---------- */

/** How many tiles it may look at for one layout. */
const EFFORT = 4e6

/** Rows of desks worth trying, for this many of them: one block, or two or three islands with a way between them. */
function rowsFor(n: number, w: number): number[][] {
  const most = Math.min(n, Math.floor(w / 3))
  const out: number[][] = []
  for (let a = 1; a <= most; a++) {
    if (Math.ceil(n / a) > 5) continue
    if (a <= (n > 8 ? 4 : 6) && (a > 1 || n < 3)) out.push([a])
    if (a % 2 === 0 && a * 3 + 2 <= w) out.push([a / 2, a / 2])
    if (a % 2 && a > 3 && a * 3 + 2 <= w) out.push([(a + 1) / 2, (a - 1) / 2])
    if (a >= 6 && a % 3 === 0 && a * 3 + 4 <= w) out.push([a / 3, a / 3, a / 3])
  }
  return out.length ? out : [[Math.max(1, most)]]
}

export interface Wish {
  items: Placed[]
  tier: number
  /** The most it may cost. */
  budget: number
  /** The same seed gives the same plan. */
  seed: number
  /** The style for what's new, if the player wants a certain one. */
  style?: string
  /** One of RECIPES. */
  recipe?: string
  /** What stands there stays: there's only something added. */
  keep?: boolean
  /** The garden too. */
  garden?: boolean
  signs?: Signs
  /** Wallpaper and floor to go with it. What's paid for is free; `buy`: others too. */
  papers?: { wall: number; floor: number; ownWalls: number[]; ownFloors: number[]; buy: boolean }
}
/** Better by this much, or it isn't worth the movers. */
export const WORTH = 5

/**
 * A better room for everything a studio owns, with new décor for at most `budget`. Tries a number of layouts and keeps the
 * one with the best score (score.ts). When none is better than how it is, everything stays. In steps, so that whoever runs
 * it can do something else in between; each takes a few milliseconds.
 */
export function* arranging(o: Wish): Work<Plan> {
  const { tier } = o
  const f = floorOf(tier)
  // What a newer version put there stays as it is, and so does everything outside.
  const known = o.items.filter((p) => Object.hasOwn(ITEM, p.item) && !placeOf(p.item))
  const strange = o.items.filter((p) => !Object.hasOwn(ITEM, p.item) && !placeOf(p.item) && ITEM[p.item].kind !== 'wall').map((p) => ({ ...p, x: p.x - f.x, y: p.y - f.y }))
  const d = dice(o.seed)
  const from = stampOf(o.items, tier)
  const n = known.filter((p) => p.item === 'desk').length

  const like = o.style ?? (o.recipe ? undefined : styleOf(known))
  const recipe = RECIPES.find((x) => x.id === o.recipe) ?? (like ? RECIPES.find((x) => x.styles[0] === like) : d.pick(RECIPES.filter((x) => x.id !== 'grand' && x.id !== 'tea')))
  const main = like ?? recipe!.styles[0]
  const taste = recipe?.styles[0] === main ? [...recipe.styles] : [main, PAIRS.find((p) => p.includes(main))?.find((s) => s !== main) ?? main]
  const cover = recipe?.cover ?? COVER

  const papers: { wall?: number; floor?: number } = {}
  let cost = 0
  if (o.papers && PAPERS[main]) {
    const [wall, floor] = PAPERS[main]
    for (const [what, k, now, own, all] of [['wall', wall, o.papers.wall, o.papers.ownWalls, WALLS], ['floor', floor, o.papers.floor, o.papers.ownFloors, FLOORS]] as const) {
      const price = own.includes(k) ? 0 : all[k].price
      if (k === now || (price && (!o.papers.buy || price > o.budget / 5))) continue
      papers[what] = k
      cost += price
    }
  }
  const inside = o.garden ? Math.round((o.budget - cost) * 0.7) : o.budget - cost
  const newShop = (): Shop => { const has = new Map<string, number>(); for (const p of known) has.set(p.item, (has.get(p.item) ?? 0) + 1); return { left: inside, budget: inside, taste, has, frugal: inside < f.w * f.h * 5000 } }

  const styles: { s: Style; bias: number }[] = []
  for (const row of rowsFor(n, f.w)) for (const side of [-1, 0, 1]) for (const right of [false, true]) for (const facing of [false, true]) {
    styles.push({ s: { row, side, right, facing, low: f.h > 12 && d.chance(0.6) ? 2 : 0 }, bias: (facing ? 5 : 0) + (n > 8 && row.length < 2 ? 5 : 0) + (side && row.length > 2 ? 3 : 0) + d.next() * 14 })
  }
  styles.sort((a, b) => a.bias - b.bias)

  const real = ({ fresh: _, ...p }: Thing): Placed => ({ ...p, x: p.x + f.x, y: ITEM[p.item].kind === 'wall' ? 0 : p.y + f.y })
  const was = scoreOf(known, tier, cover).total
  let best: { things: Thing[]; score: number; left: number } | null = null
  let good = 0
  function* finish(r: Room, shop: Shop, seed: number): Work<void> {
    const zones = recipe?.zones ?? MIXES[o.seed % MIXES.length]
    // The first two make it what it is; the others take turns.
    const rest = zones.slice(2)
    const turn = seed % Math.max(1, rest.length)
    yield* decorate(r, shop, [...zones.slice(0, 2), ...rest.slice(turn), ...rest.slice(0, turn)], cover, tier, dice(seed))
    const score = scoreOf(r.things.map(real), tier, cover).total
    if (!best || score > best.score) best = { things: r.things, score, left: shop.left }
    yield
  }
  if (!o.keep) {
    for (const tight of [false, true]) {
      if (best) break
      let left = EFFORT * 2.5
      for (const [i, { s }] of styles.slice(0, tight ? 20 : 48).entries()) {
        if (left < 0 || good >= (known.length > 90 ? 6 : 14)) break
        const seed = (o.seed * 31 + i * 7919) % 2147483647
        const shop = newShop()
        const effort = { left: EFFORT }
        const r = yield* furnish(known.map((p) => ({ ...p })), tier, tight, s, dice(seed), tight ? Infinity : 900, effort, strange, shop, recipe?.zones ?? MIXES[o.seed % MIXES.length])
        yield
        left -= EFFORT - effort.left
        if (!r) continue
        good++
        yield* finish(r, shop, seed)
      }
    }
  }
  // Everything as it is, and something new between it
  if (o.keep || !best || (best as { score: number }).score < was + WORTH) for (let i = 0; i < 3; i++) {
    const r = new Room(tier, false, { left: EFFORT })
    r.settle(known.map((p) => ({ ...p, x: p.x - f.x, y: ITEM[p.item].kind === 'wall' ? 0 : p.y - f.y })), strange)
    r.right = d.chance(0.5)
    yield* finish(r, newShop(), (o.seed * 17 + i * 104729) % 2147483647)
  }

  const nothing = (): Plan => ({ items: o.items.map((p) => ({ ...p })), add: [], cost: 0, from, score: was, was })
  let plan = nothing()
  const b = best as { things: Thing[]; score: number; left: number } | null
  if (b && b.score >= was + (o.keep || o.style || o.recipe ? 1 : WORTH)) {
    const moved = new Map(b.things.filter((p) => !p.fresh).map((p) => [p.id, real(p)]))
    const items = o.items.map((p) => moved.get(p.id) ?? { ...p })
    const add = b.things.filter((p) => p.fresh).map((p) => { const { id: _, ...q } = real(p); return q })
    const whole = [...items, ...add.map((p, i) => ({ ...p, id: `new-${i}` }))].filter((p) => Object.hasOwn(ITEM, p.item) && !placeOf(p.item))
    // Better the old layout than one that breaks a rule.
    if (!whole.some((p) => cantPlace(p, whole, tier, p.id))) plan = { items, add, cost: cost + add.reduce((sum, p) => sum + ITEM[p.item].price, 0), from, score: b.score, was, ...papers }
  }
  yield
  if (o.garden) {
    const more = yield* gardening({ items: plan.items, tier, budget: o.budget - plan.cost, seed: o.seed, taste, signs: o.signs })
    plan.add.push(...more)
    plan.cost += more.reduce((sum, p) => sum + ITEM[p.item].price, 0)
  }
  return plan
}

/** The whole plan in one go. */
export function arrange(o: Wish): Plan {
  const work = arranging(o)
  for (;;) { const r = work.next(); if (r.done) return r.value }
}

/** The plan, without holding up whatever else goes on: `slice` milliseconds at a time. Null when `stopped` says it isn't needed any more. */
export async function arrangeSoon(o: Wish, stopped: () => boolean, slice = 10): Promise<Plan | null> {
  const work = arranging(o)
  for (;;) {
    const until = performance.now() + slice
    do { const r = work.next(); if (r.done) return stopped() ? null : r.value } while (performance.now() < until)
    await new Promise((ok) => setTimeout(ok, 0))
    if (stopped()) return null
  }
}

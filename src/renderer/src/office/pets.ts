/**
 * What the studio's pets do all day: where each kind likes to be, by day and at night, in rain and in winter, and whom they follow.
 * Adopting them, what they wear and how fond they are of whom is kept by the main process (shared/pets.ts), their pictures are in petArt.ts.
 *
 * They're never in the way: people walk through them, and those that are awake step aside. Nothing stands or falls with them.
 */
import { floorOf, ITEM, MANAGER, sideways, sizeOf, YOU, type Placed } from '../../../shared/office'
import { favouriteOf, HEARTS, heartsOf, petsOf, PETS, STUDIO_CAT, type Pet } from '../../../shared/pets'
import { actOf, familyOf as family } from '../../../shared/plot'
import { C } from '../room/art'
import { drawText, fontText, textWidth, wrap } from '../room/font'
import { pick, rand } from './chance'
import { sprite } from './furniture'
import { fallingAt, type Yard } from './outdoors'
import { drawIcon } from './overlay'
import { HAIR, SKIN } from './people'
import { drawDuckling, drawPet, PET_COATS, petSize, type PetLook, type PetPose } from './petArt'
import { PET_LINES } from './petLines'
import type { Actor, Car, Hit, OfficeSim, Script } from './sim'
import { DOOR, OUT, PAD, route, spot, T, tileOf, type Point } from './world'

export interface Critter {
  id: string
  pet: Pet
  look: PetLook
  x: number
  y: number
  dir: 'left' | 'right'
  moving: boolean
  pose: PetPose
  asleep: boolean
  /** What it's fond of right now, as the end of a sentence about it. */
  likes: string
  /** What counts as its feet for what's in front of what; null for its real ones. */
  z: number | null
  /** What it's on, and where that stood. */
  seat: { id: string; x: number; y: number; turn: number } | null
  /** On the pond, or between the car park and the road: places it can't walk to. */
  free: boolean
  /** On its way over the car park. */
  crossing: boolean
  /** Being patted until then, and by whom. */
  love: number
  by: string | null
  /** Somebody is on their way to pat it, so it stays until then. */
  wait: number
  /** What it likes, shown above it until then. */
  tag: number
  /** Whom it goes after for a while, and until when. */
  after: { id: string; until: number } | null
  /** Somebody at the door whom it meets. */
  greet: string | null
  /** It moves out. */
  going: boolean
  /** Put where it would be by now, without the way there. */
  now: boolean
  asideAt: number
  chargeAt: number
  last: string
  /** Where a duck went, for the little ones behind it: the newest first, 2 pixels apart. */
  trail: Point[]
  seed: number
  script: Script | null
}

type G = CanvasRenderingContext2D
const SPEED: Record<Pet['kind'], number> = { cat: 38, rabbit: 42, tortoise: 11, dog: 50, duck: 20, robot: 34 }
const POND = { x: 88, y: 330, rx: 40, ry: 18 }
/** The tortoise's way over the car park: beside the middle of the zebra crossing, which never has anything on it. */
const CROSS = { tile: { x: 30, y: 30 }, x: 488, in: OUT.lane - 10, out: OUT.hedge + 6, end: OUT.walk + 11 }

export const petName = (p: Pet): string => p.name || 'The studio’s cat'
const nameOf = (s: OfficeSim, id: string): string => (id === YOU ? 'you' : id === MANAGER ? 'Claude' : s.workerOf(id)?.name ?? 'somebody')

/* ---------- Where they can be ---------- */

interface Ground { version: number; yard: Yard | null; /** Blocked for them: also the car park, and below the crowns of the trees. */ map: Uint8Array; /** What can be walked to from the door. */ reach: Uint8Array }
const grounds = new WeakMap<OfficeSim, Ground>()
function groundOf(s: OfficeSim): Ground {
  let w = grounds.get(s)
  if (w && w.version === s.version && w.yard === s.yard) return w
  const map = s.blocked.slice()
  for (const t of s.yard?.trees ?? []) for (let y = Math.floor((t.y - 34) / T); y <= Math.floor(t.y / T); y++) for (let x = Math.floor((t.x - 13) / T); x <= Math.floor((t.x + 12) / T); x++) if (x >= 0 && x < 60 && y >= 0 && y < 31) map[y * 60 + x] = 1
  map.fill(1, 31 * 60)
  const reach = new Uint8Array(map.length)
  const todo = [29 * 60 + 29, 29 * 60 + 30].filter((n) => !map[n])
  for (const n of todo) reach[n] = 1
  while (todo.length) {
    const n = todo.pop()!
    const x = n % 60
    for (const m of [x ? n - 1 : -1, x < 59 ? n + 1 : -1, n - 60, n + 60]) if (m >= 0 && m < map.length && !map[m] && !reach[m]) { reach[m] = 1; todo.push(m) }
  }
  grounds.set(s, (w = { version: s.version, yard: s.yard, map, reach }))
  return w
}

interface Sky { at: number; rain: boolean; winter: boolean; night: boolean; spring: boolean; /** Nice enough for the garden. */ out: boolean }
const skies = new WeakMap<OfficeSim, Sky>()
function skyOf(s: OfficeSim): Sky {
  let k = skies.get(s)
  if (k && s.t < k.at + 1) return k
  const month = new Date().getMonth()
  const winter = s.season === 'christmas' || month === 11 || month < 2
  const rain = s.season !== 'christmas' && fallingAt(s.season) > 0.15
  skies.set(s, (k = { at: s.t, rain, winter, night: s.scene.dark > 0.7, spring: month > 1 && month < 5, out: !rain && !winter && s.scene.dark < 0.5 }))
  return k
}

const inside = (s: OfficeSim, t: Point): boolean => { const f = floorOf(s.state.tier); return t.x >= f.x && t.x < f.x + f.w && t.y >= f.y && t.y < f.y + f.h }
const can = (s: OfficeSim, x: number, y: number): boolean => x >= 0 && y >= 0 && x < 60 && y < 31 && !!groundOf(s).reach[y * 60 + x]
const inPond = (p: Point, k = 1): boolean => Math.hypot((p.x - POND.x) / (POND.rx * k), (p.y - POND.y) / (POND.ry * k)) < 1

/** A good place to stay: nobody has to stand there, go through the door there or sit at a desk there. */
function clear(s: OfficeSim, c: Critter, x: number, y: number): boolean {
  const f = floorOf(s.state.tier)
  if (!can(s, x, y) || s.taken.has(`@${x},${y}`) || (Math.abs(x - 29.5) < 3 && y >= f.y + f.h - 1)) return false
  if (s.state.items.some((p) => (p.item === 'desk' || p.item === 'manager') && x >= p.x && x < p.x + sizeOf(p).w && y >= p.y && y < p.y + 2)) return false
  return !s.pets.some((o) => o !== c && !o.moving && Math.abs(o.x - (x * T + 8)) < 14 && Math.abs(o.y - (y * T + 13)) < 10)
}
function some(s: OfficeSim, c: Critter, x: number, y: number, w: number, h: number, ok: (t: Point) => boolean = () => true): Point | null {
  for (let i = 0; i < 50; i++) {
    const t = { x: Math.floor(x + Math.random() * w), y: Math.floor(y + Math.random() * h) }
    if (ok(t) && clear(s, c, t.x, t.y)) return t
  }
  return null
}
const indoors = (s: OfficeSim, c: Critter): Point | null => { const f = floorOf(s.state.tier); return some(s, c, f.x, f.y, f.w, f.h) }
/** In the garden, not too far off. */
function garden(s: OfficeSim, c: Critter): Point | null {
  const f = floorOf(s.state.tier)
  const x = Math.max(1, f.x - 13)
  const y = Math.max(1, f.y - 8)
  return some(s, c, x, y, Math.min(59, f.x + f.w + 13) - x, 29 - y, (t) => !inside(s, t))
}
const shore = (s: OfficeSim, c: Critter): Point | null => some(s, c, 0, 15, 13, 12, (t) => Math.hypot((t.x * T + 8 - POND.x) / 74, (t.y * T + 13 - POND.y) / 50) < 1)
/** In a corner, or at least along something. */
function corner(s: OfficeSim, c: Critter): Point | null {
  const { map } = groundOf(s)
  let best: Point | null = null
  let most = -1
  for (let i = 0; i < 12; i++) {
    const t = indoors(s, c)
    if (!t) break
    const n = [1, -1, 60, -60].filter((d) => map[t.y * 60 + t.x + d]).length
    if (n > most) { most = n; best = t }
  }
  return best
}
/** Beside something, in front of it if there's room. */
function besideIt(s: OfficeSim, c: Critter, p: Placed): Point | null {
  const { w, h } = sizeOf(p)
  const top = ITEM[p.item].kind === 'wall' ? floorOf(s.state.tier).y - 1 : p.y
  const low = ITEM[p.item].kind === 'wall' ? 1 : h
  const mid = p.x + ((w - 1) >> 1)
  return [[mid, top + low], [mid + 1, top + low], [mid - 1, top + low], [p.x - 1, top + low - 1], [p.x + w, top + low - 1], [mid, top + low + 1], [mid, top - 1]].map(([x, y]) => ({ x, y })).find((t) => clear(s, c, t.x, t.y)) ?? null
}
/** The nearest place to walk on from, for a pet whose own is gone. */
function nearest(s: OfficeSim, at: Point): Point {
  const t = tileOf(at)
  for (let r = 0; r < 60; r++) for (let y = t.y - r; y <= t.y + r; y++) for (let x = t.x - r; x <= t.x + r; x++) if (Math.max(Math.abs(x - t.x), Math.abs(y - t.y)) === r && can(s, x, y)) return { x, y }
  return { x: 29, y: 29 }
}

/* ---------- Moving ---------- */

function face(c: Critter, x: number): void {
  if (Math.abs(x - c.x) > 1) c.dir = x < c.x ? 'left' : 'right'
}

/** Being patted, or somebody comes to do that: it stops for them. */
function patient(s: OfficeSim, c: Critter): boolean {
  if (c.love > s.t) { c.pose = 'pat'; if (Math.random() < 0.06) s.puff(c, 'heart', 1, 12); return true }
  if (c.wait > s.t) { c.pose = 'sit'; return true }
  return false
}

/** Straight there, also where nothing can walk. `gate` holds it up. */
function* line(s: OfficeSim, c: Critter, x: number, y: number, speed: number, gate?: () => boolean): Script {
  face(c, x)
  while (!s.still && !c.now) {
    const dt: number = yield
    if (gate?.()) { c.moving = false; continue }
    const d = Math.hypot(x - c.x, y - c.y)
    const m = Math.min(d, speed * dt)
    if (d <= m || d < 0.05) break
    c.moving = true
    c.x += ((x - c.x) / d) * m
    c.y += ((y - c.y) / d) * m
  }
  Object.assign(c, { x, y, moving: false })
}

const called = (c: Critter): boolean => c.going || !!c.greet

/** Walks to a tile. False when it can't, or when `stop` (by default: something more important) comes up on the way. */
function* go(s: OfficeSim, c: Critter, to: Point | null, speed = SPEED[c.pet.kind], stop: () => boolean = () => called(c)): Script<boolean> {
  if (!to) return false
  if (c.free) yield* ashore(s, c)
  for (let tries = 0; tries < 8; tries++) {
    const { map } = groundOf(s)
    if (map[to.y * 60 + to.x]) return false
    const path = route(map, tileOf(c), to)
    if (!path) return false
    const end = spot(to.x, to.y)
    if (s.still || c.now) { Object.assign(c, end); if (s.still) yield; return true }
    path.push(end)
    const seen = s.version
    let i = 0
    while (i < path.length && seen === s.version) {
      const dt: number = yield
      if (stop()) { c.moving = false; return false }
      if (patient(s, c)) { c.moving = false; continue }
      let left = speed * dt
      while (left > 0 && i < path.length) {
        const p = path[i]
        const d = Math.hypot(p.x - c.x, p.y - c.y)
        face(c, p.x)
        if (d <= left) { c.x = p.x; c.y = p.y; i++ } else { c.x += ((p.x - c.x) / d) * left; c.y += ((p.y - c.y) / d) * left }
        left -= Math.max(0.01, Math.min(d, left))
      }
      c.moving = i < path.length
    }
    c.moving = false
    if (i >= path.length) return true
  }
  return false
}

/** Somebody comes along: out of their way. */
function aside(s: OfficeSim, c: Critter): Point | null {
  if (s.t < c.asideAt) return null
  c.asideAt = s.t + 0.2
  for (const a of s.actors.values()) {
    if (a.where !== 'here') continue
    const dx = c.x - a.x
    const dy = c.y - a.y
    const d = Math.hypot(dx, dy)
    const way = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[a.dir]
    if (a.moving ? d > 26 || dx * way[0] + dy * way[1] < 0 || Math.abs(dx * way[1] - dy * way[0]) > 11 : d > 6 || a.sitting) continue
    const t = tileOf(c)
    const side = Math.sign(dx * way[1] - dy * way[0]) || 1
    const to = [[way[1] * side, -way[0] * side], [-way[1] * side, way[0] * side], way].map(([x, y]) => ({ x: t.x + x, y: t.y + y })).find((q) => clear(s, c, q.x, q.y))
    c.asideAt = s.t + (to ? 1.2 : 0.6)
    if (to) return to
  }
  return null
}

/** Stays where it is for a while: patted, stepping aside when it's awake, and up again when `until` says so. */
function* stay(s: OfficeSim, c: Critter, secs: number, pose: PetPose, until?: () => boolean): Script {
  const end = s.t + secs
  c.now = false
  while ((s.t < end || c.wait > s.t || c.love > s.t) && !c.going) {
    if (c.asleep) {
      c.pose = pose
      if (Math.random() < 0.004) s.puff(c, 'zzz', 1, 10)
    } else if (!patient(s, c)) {
      if (c.greet || c.after || until?.()) return
      c.pose = pose
      const to = !c.seat && !c.free && aside(s, c)
      if (to) { yield* go(s, c, to, 60); continue }
    }
    if (c.asleep && until?.()) return
    yield
  }
}

/* ---------- On things ---------- */

function sitOn(c: Critter, p: Placed, x: number, y: number, z: number): void {
  Object.assign(c, { x, y, z, seat: { id: p.id, x: p.x, y: p.y, turn: p.turn } })
}
/** Down on the floor next to it. One that sleeps goes on sleeping there. */
function putDown(s: OfficeSim, c: Critter): void {
  Object.assign(c, spot0(nearest(s, c)), { z: null, seat: null })
}
const spot0 = (t: Point): Point => spot(t.x, t.y)

/** What it stands on is gone, moved, or somewhere else by now. */
function settled(s: OfficeSim, c: Critter): void {
  if (c.seat) {
    const p = s.item(c.seat.id)
    if (!p || p.x !== c.seat.x || p.y !== c.seat.y || p.turn !== c.seat.turn || s.acting?.moving.has(p.id)) putDown(s, c)
    return
  }
  if (c.free) return
  const t = tileOf(c)
  // Through a corner of something is fine on the way; the door's own tiles belong to the way in.
  if (t.y > 30 || t.x < 0 || t.y < 0 || t.x > 59 || (s.blocked[t.y * 60 + t.x] && !c.moving)) Object.assign(c, spot0(nearest(s, c)))
}

const SOFT = ['cattree', 'sofa', 'beanbag', 'armchair', 'petbed']
const RUGS = ['rug', 'carpet', 'persian', 'smallrug', 'squarerug', 'arearug', 'ovalrug', 'grandrug']
const familyOf = (p: Placed): string => family(p.item)
/** The old thing it's used like, or its own family. */
const isLike = (p: Placed, ids: string[]): boolean => ids.includes(familyOf(p)) || ids.includes(actOf(p.item))
const things = (s: OfficeSim, ...ids: string[]): Placed[] => s.state.items.filter((p) => isLike(p, ids))
const unused = (s: OfficeSim, c: Critter, p: Placed): boolean => !s.taken.has(`${p.id}:0`) && !s.pets.some((o) => o !== c && o.seat?.id === p.id) && !s.acting?.moving.has(p.id)

function wake(c: Critter): void {
  c.asleep = false
  c.likes = 'is stretching'
}

/** Asleep on something soft, on a rug, in the hutch or in a corner. */
function* nap(s: OfficeSim, c: Critter, secs = rand(16, 45)): Script<boolean> {
  const { kind } = c.pet
  const soft = things(s, ...(kind === 'cat' ? [...SOFT, ...RUGS] : kind === 'rabbit' ? ['hutch', 'hutch', 'petbed', ...RUGS] : kind === 'dog' ? ['petbed', 'petbed', ...RUGS] : ['petbed', 'hutch', ...RUGS])).filter((p) => !sideways(p) && unused(s, c, p) && (kind !== 'robot' || familyOf(p) !== 'hutch'))
  const p = soft.length && Math.random() < 0.85 ? pick(soft) : null
  const fam = p ? familyOf(p) : ''
  if (p && isLike(p, RUGS)) {
    const { w, h } = sizeOf(p)
    if (!(yield* go(s, c, some(s, c, p.x, p.y, w, h)))) return false
  } else if (p) {
    if (!(yield* go(s, c, besideIt(s, c, p))) || !unused(s, c, p)) return false
    const { w, h } = sizeOf(p)
    const base = (p.y + h) * T
    const up = isLike(p, ['cattree']) ? -12 : isLike(p, ['beanbag']) ? 6 : fam === 'petbed' ? 11 : fam === 'hutch' ? 7 : 8
    sitOn(c, p, p.x * T + w * 8 + (fam === 'hutch' ? 6 : 0), p.y * T + up, base + 0.4)
  } else if (!(yield* go(s, c, corner(s, c)))) return false
  if (!c.now) yield* stay(s, c, 1.5, 'sit')
  if (called(c) || c.after) return true
  c.asleep = true
  c.likes = pick(DREAMS[kind])
  const { x } = c
  const sleep = stay(s, c, secs, 'sleep')
  while (!sleep.next(0).done) {
    // Whoever sits down finds it at the other end, or puts it on the floor. It hardly notices.
    if (p && c.seat && fam !== 'hutch') {
      const [a, b] = [s.taken.has(`${p.id}:0`), s.taken.has(`${p.id}:1`)]
      if (a && (b || sizeOf(p).w < 3)) putDown(s, c)
      else c.x = a ? x + 11 : b ? x - 11 : x
    }
    yield
  }
  wake(c)
  yield* stay(s, c, 1, 'sit')
  return true
}

/** In the pet house in the garden, looking out of its door. */
function* den(s: OfficeSim, c: Critter, p: Placed): Script<boolean> {
  if (!(yield* go(s, c, besideIt(s, c, p))) || !unused(s, c, p)) return false
  yield* stay(s, c, 1, 'sit')
  if (called(c) || c.after || !unused(s, c, p)) return true
  sitOn(c, p, p.x * T + 16, p.y * T + 13, (p.y + 1) * T + 0.4)
  c.likes = 'is at home in the pet house'
  const bad = () => !skyOf(s).out
  yield* stay(s, c, rand(8, 16), 'sit', bad)
  if (called(c) || c.after || bad()) return true
  c.asleep = true
  c.likes = pick(DREAMS[c.pet.kind])
  yield* stay(s, c, rand(20, 45), 'sleep', bad)
  wake(c)
  return true
}

/** On a warm rack, at its best up there. */
function* warm(s: OfficeSim, c: Critter, p: Placed): Script<boolean> {
  if (!(yield* go(s, c, besideIt(s, c, p)))) return false
  const q = sprite(p, s.scene.net.step)
  if (!q || !unused(s, c, p)) return false
  sitOn(c, p, p.x * T + q.dx + (q.img.width >> 1), p.y * T + q.dy + 2, (p.y + sizeOf(p).h) * T + 0.4)
  c.likes = 'likes the warm rack'
  yield* stay(s, c, rand(8, 16), 'own')
  if (called(c) || c.after) return true
  c.asleep = true
  yield* stay(s, c, rand(20, 45), 'sleep')
  wake(c)
  return true
}

/** On the keyboard, for as long as nobody needs it. */
function* keyboard(s: OfficeSim, c: Critter, p: Placed, id: string): Script<boolean> {
  const tile = s.chair(p).tile
  if (!(yield* go(s, c, can(s, tile.x, tile.y) ? tile : null))) return false
  const needed = () => { const a = s.actors.get(id); return !a || a.working || (a.where === 'here' && Math.hypot(a.x - c.x, a.y - c.y) < 44) }
  if (needed()) return false
  sitOn(c, p, p.x * T + sizeOf(p).w * 8, p.y * T + (p.turn ? 19 : 8), p.y * T + (p.turn ? 31.5 : 15.5))
  c.likes = `likes ${id === YOU ? 'your' : `${nameOf(s, id)}’s`} keyboard`
  yield* stay(s, c, rand(12, 30), 'own', needed)
  return true
}

function* sill(s: OfficeSim, c: Critter, p: Placed): Script<boolean> {
  // It jumps over what stands below the window.
  const f = floorOf(s.state.tier)
  const mid = p.x + ((sizeOf(p).w - 1) >> 1)
  const from = [0, 1, 2, 3].flatMap((y) => [0, 1, -1, 2, -2].map((x) => ({ x: mid + x, y: f.y + y }))).find((t) => can(s, t.x, t.y))
  if (!(yield* go(s, c, from ?? null))) return false
  const q = sprite(p)
  if (!q || !unused(s, c, p)) return false
  const fy = floorOf(s.state.tier).y * T
  sitOn(c, p, p.x * T + q.dx + (q.img.width >> 1), fy + q.dy + q.img.height - 3, fy + 1)
  const k = skyOf(s)
  c.likes = k.rain ? 'is watching the rain' : k.night ? 'is counting the stars' : s.season === 'christmas' && s.snow ? 'is watching the snow' : pick(['is watching the birds', 'is watching the garden'])
  yield* stay(s, c, rand(12, 30), 'sit')
  return true
}

/* ---------- What they like ---------- */

const DREAMS: Record<Pet['kind'], string[]> = {
  cat: ['is asleep', 'dreams of a warm rack', 'dreams of a bigger box'], rabbit: ['is asleep', 'dreams of clover'], tortoise: ['is asleep', 'dreams of overtaking'],
  dog: ['is asleep', 'dreams of a long walk'], duck: ['is asleep', 'dreams of the pond'], robot: ['is on standby', 'dreams of electric sheep']
}
const ABOUT: Record<Pet['kind'], string[]> = {
  cat: ['is in charge of everything', 'likes this exact spot', 'keeps an eye on the team'], rabbit: ['likes the quiet here', 'is all ears', 'twitches its nose'], tortoise: ['is in no hurry', 'likes it here', 'thinks it over'],
  dog: ['likes everybody', 'smells somebody’s lunch', 'is ready when you are'], duck: ['is having a look around', 'likes the echo in here'], robot: ['is counting the tiles', 'is looking for Wi-Fi', 'likes tidy cables']
}
const OUTDOORS: Record<Pet['kind'], string[]> = {
  cat: ['is watching a butterfly', 'is guarding the garden', 'likes the sun'], rabbit: ['likes the clover', 'likes the long grass'], tortoise: ['is having a dandelion', 'likes the sun', 'is having some lettuce'],
  dog: ['is smelling the flowers', 'likes the fresh air', 'has found a good stick'], duck: ['likes the grass'], robot: ['is counting the daisies', 'is charging in the sun']
}
/** Things they stop at, by family, and what they like about them. */
const WATCH: Record<string, string> = {
  aquarium: 'is watching the fish', terrarium: 'is watching the terrarium', fireplace: 'is warming up by the fire', heater: 'is warming up', railway: 'is watching the trains', tv: 'is watching television', server: 'likes the blinking lights',
  printer3d: 'is watching the printer', jukebox: 'likes this song', recordplayer: 'likes this record', petbowls: 'is having a snack', pettoys: 'is choosing a toy', pettunnel: 'likes the tunnel', robot: 'has made friends with a robot', teddy: 'likes the teddy bear',
  fountain: 'is listening to the water', tree: 'is looking up at the tree',
  birdbath: 'is watching the birdbath', birdhouse: 'is watching the birdhouse', gnome: 'is staring at the gnome', gardenfountain: 'is listening to the water', flowerbox: 'is smelling the flowers', raisedbed: 'is inspecting the vegetables', gardenpond: 'is watching the pond', firepit: 'likes the fire pit'
}
const isOut = (s: OfficeSim, p: Placed): boolean => !inside(s, p)

type Act = [weight: number, name: string, go: () => Script<boolean>]

/** Goes to a place and sits there. */
function* sitAt(s: OfficeSim, c: Critter, to: Point | null, likes: string, secs: number, o: { look?: number; until?: () => boolean; speed?: number; pose?: PetPose } = {}): Script<boolean> {
  if (!(yield* go(s, c, to, o.speed))) return false
  if (o.look !== undefined) face(c, o.look)
  c.likes = likes
  yield* stay(s, c, secs, o.pose ?? 'sit', o.until)
  return true
}

/** The people it likes best who sit at their desks right now. */
const seatedPals = (s: OfficeSim, c: Critter, hearts: number): string[] => [...s.actors.keys()].filter((id) => heartsOf(c.pet, id) >= hearts && s.seated(id))

/** Asleep next to somebody's chair. */
function* atDesk(s: OfficeSim, c: Critter, id: string): Script<boolean> {
  const at = s.deskTile(id)
  const to = at && [-1, 1].map((d) => ({ x: at.x + d, y: at.y })).find((t) => can(s, t.x, t.y) && !s.pets.some((o) => o !== c && !o.moving && Math.hypot(o.x - t.x * T - 8, o.y - t.y * T - 13) < 10))
  if (!to || !(yield* go(s, c, to))) return false
  face(c, spot(at.x, at.y).x)
  yield* stay(s, c, 1.5, 'sit')
  if (called(c)) return true
  c.asleep = true
  c.likes = `naps at ${id === YOU ? 'your' : `${nameOf(s, id)}’s`} desk`
  const a = s.actors.get(id)
  if (a && s.seated(id) && !a.say && Math.random() < 0.4) s.say(a, pick(PET_LINES.nap), 3)
  yield* stay(s, c, rand(25, 60), 'sleep')
  wake(c)
  return true
}

/** Whom a dog has chosen: the one it likes best, or somebody who's there. */
function favourite(s: OfficeSim, c: Critter): Actor | null {
  const best = favouriteOf(c.pet)
  const here = [...s.actors.values()].filter((a) => a.kind !== 'courier' && a.where === 'here' && !a.gone)
  return here.find((a) => a.id === best) ?? here[c.seed % (here.length || 1)] ?? null
}

/** After somebody, until they sit down for longer or the time is up. */
function* follow(s: OfficeSim, c: Critter, id: string, until: number): Script<boolean> {
  let went = false
  while (s.t < until && !called(c)) {
    const a = s.actors.get(id)
    if (a?.where !== 'here' || a.gone) break
    c.likes = `is following ${nameOf(s, id)}`
    const at = tileOf(a.stand ?? a)
    if (Math.hypot(a.x - c.x, a.y - c.y) > 40) {
      const back = { left: [1, 0], right: [-1, 0], up: [0, 1], down: [0, -1] }[a.dir]
      const to = [[back[0] * 2, back[1] * 2], back, [1, 1], [-1, 1], [2, 0], [-2, 0], [0, 2], [1, -1], [-1, -1], [3, 1], [-3, 1]].map(([x, y]) => ({ x: at.x + x, y: at.y + y })).find((t) => clear(s, c, t.x, t.y))
      const again = s.t + 1.2
      if (!to) break
      if (!(yield* go(s, c, to, Math.max(SPEED[c.pet.kind], c.pet.kind === 'tortoise' ? 0 : 46), () => called(c) || (s.t > again && Math.hypot(a.x - to.x * T, a.y - to.y * T) > 60))) && s.t < again) break
      went = true
    } else {
      face(c, a.x)
      if (s.seated(id) && heartsOf(c.pet, id) >= 3 && !called(c)) return yield* atDesk(s, c, id)
      yield* stay(s, c, 1.5, 'sit')
    }
    yield
  }
  return went
}

/** The day a dog last greeted somebody. */
const greeted = new WeakMap<Critter, string>()
const today = (): string => new Date().toDateString()

/** At the door for somebody who comes in, or after them when they were quicker. */
function* meet(s: OfficeSim, c: Critter): Script {
  const a = s.actors.get(c.greet!)
  const f = floorOf(s.state.tier)
  const busy = () => c.going || a?.where !== 'here' || a.gone
  const near = () => !!a && Math.hypot(a.x - c.x, a.y - c.y) <= 46
  const past = () => !!a && a.y < DOOR.y - 8
  const late = s.t + 40
  if (a && !past()) {
    c.likes = `is waiting for ${nameOf(s, a.id)}`
    const to = [27, 32, 26, 33].map((x) => ({ x, y: f.y + f.h - 1 })).find((t) => can(s, t.x, t.y))
    if (to) yield* go(s, c, to, 92, () => busy() || past())
    face(c, DOOR.x)
    while (s.t < late && !busy() && !near() && !past()) { c.pose = 'sit'; yield }
  }
  while (a && s.t < late && !busy() && !near()) {
    c.likes = `is running after ${nameOf(s, a.id)}`
    const at = tileOf(a.stand ?? a)
    const to = [[1, 0], [-1, 0], [0, 1], [1, 1], [-1, 1], [0, -1], [2, 0], [-2, 0], [0, 2]].map(([x, y]) => ({ x: at.x + x, y: at.y + y })).find((t) => can(s, t.x, t.y))
    const again = s.t + 0.8
    if (!to || (!(yield* go(s, c, to, 92, () => busy() || near() || s.t > again)) && s.t <= again && !near())) break
    yield
  }
  if (a && !busy() && near()) {
    greeted.set(c, today())
    c.likes = `is happy to see ${nameOf(s, a.id)}`
    s.puff(c, 'heart', 2, 14)
    const end = s.t + 2.6
    while (s.t < end && !c.going) { face(c, a.x); c.pose = 'own'; yield }
  }
  c.greet = null
}

/* ---------- The tortoise and the car park ---------- */

/** Nothing drives or stands where it wants to cross. */
const laneFree = (s: OfficeSim): boolean => !s.cars.some((o) => o.y > OUT.park + 20 && o.y < OUT.walk + 4 && Math.abs(o.x - CROSS.x) < (o.moving ? 130 : o.y > OUT.lane ? 52 : 30))

/** Over the car park to the road, a look at the traffic, and back. Cars that come wait for it (petAhead). */
function* cross(s: OfficeSim, c: Critter): Script<boolean> {
  if (!(yield* go(s, c, CROSS.tile))) return false
  c.likes = 'is looking left and right'
  yield* stay(s, c, 2, 'stand')
  if (c.going || c.after) return true
  let late = s.t + 25
  while (!laneFree(s)) { if (s.t > late || s.acting || c.going) return false; c.pose = 'stand'; yield }
  for (const [from, to] of [[c.y, CROSS.end], [CROSS.end, spot(30, 30).y]]) {
    Object.assign(c, { free: true, crossing: true, likes: 'is crossing the car park' })
    let said = false
    const inLane = () => c.y > CROSS.in && c.y < CROSS.out
    // Once it's on the lane it goes on, whatever happens
    const gate = () => {
      if (inLane()) {
        if (!said && s.cars.some((o) => o.moving && petAhead(s, o, o.dir === 'right' ? 400 : o.dir === 'left' ? -400 : 0, 0))) { said = true; crowd(s, c) }
        return false
      }
      const ahead = to > from ? c.y > CROSS.in - 5 && c.y <= CROSS.in : c.y < CROSS.out + 5 && c.y >= CROSS.out
      return (ahead && !laneFree(s)) || patient(s, c)
    }
    if (Math.abs(CROSS.x - c.x) > 1) yield* line(s, c, CROSS.x, c.y, SPEED.tortoise)
    c.dir = to > from ? 'right' : 'left'
    yield* line(s, c, CROSS.x, to, SPEED.tortoise, gate)
    c.crossing = false
    if (to > from) { c.likes = 'is watching the traffic'; yield* stay(s, c, rand(6, 12), 'sit') } else c.free = false
  }
  c.likes = 'is proud of itself'
  yield* stay(s, c, 4, 'sit')
  return true
}

/** Somebody who sees it says something. */
function crowd(s: OfficeSim, c: Critter): void {
  const near = [...s.actors.values()].filter((a) => (a.where === 'here' || a.where === 'street') && !a.say && !a.working && !a.crew && !a.costume && Math.hypot(a.x - c.x, a.y - c.y) < 260).sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))[0]
  if (near) s.say(near, pick(PET_LINES.crossing), 3)
}

/** The tortoise is on the lane right in front of a car that goes on by `dx`, `dy`. */
export function petAhead(s: OfficeSim, o: Car, dx: number, dy: number): boolean {
  if (Math.abs(dx) <= Math.abs(dy) || o.y < CROSS.in || o.y > CROSS.out + 14) return false
  return s.pets.some((c) => {
    if (!c.crossing || c.y <= CROSS.in || c.y >= CROSS.out) return false
    const ax = c.x - o.x
    return Math.sign(ax) === Math.sign(dx) && Math.abs(ax) < 84 && Math.abs(dx) > Math.abs(ax) - 40
  })
}

/* ---------- The duck and the pond ---------- */

function* swim(s: OfficeSim, c: Critter): Script<boolean> {
  if (!c.free) {
    if (!(yield* go(s, c, shore(s, c)))) return false
    c.free = true
  }
  const k = skyOf(s)
  c.likes = k.rain ? 'likes the rain' : k.spring ? 'is showing the little ones around' : pick(['likes the pond', 'is counting the lily pads', 'has seen a fish'])
  const water = () => { const a = rand(0, Math.PI * 2); const r = Math.sqrt(Math.random()) * 0.8; return { x: POND.x + Math.cos(a) * r * POND.rx, y: POND.y + 2 + Math.sin(a) * r * POND.ry } }
  for (let i = 0; i < 4 && !c.going; i++) {
    const to = water()
    yield* line(s, c, to.x, to.y, c.pet.kind === 'duck' ? 12 : 9, () => patient(s, c))
    yield* stay(s, c, rand(2, 7), 'swim')
  }
  return true
}
/** Back to where it can walk. */
function* ashore(s: OfficeSim, c: Critter): Script {
  const t = nearest(s, c)
  const to = spot(t.x, t.y)
  yield* line(s, c, to.x, to.y, 20)
  c.free = false
}
/** Along the path in front of the building, and back. */
function* parade(s: OfficeSim, c: Critter): Script<boolean> {
  c.likes = skyOf(s).spring ? 'is taking the little ones for a walk' : 'is out for a walk'
  for (const x of [Math.floor(rand(9, 14)), Math.floor(rand(17, 25)), Math.floor(rand(7, 11))]) {
    const to = [29, 30].map((y) => ({ x, y })).find((t) => can(s, t.x, t.y))
    if (!to || !(yield* go(s, c, to))) return false
    yield* stay(s, c, rand(1.5, 4), 'stand')
    if (called(c) || c.after) return true
  }
  return true
}

/* ---------- The robot ---------- */

/** The sockets are along the back wall. */
function* charge(s: OfficeSim, c: Critter): Script<boolean> {
  const f = floorOf(s.state.tier)
  const free = Array.from({ length: f.w - 1 }, (_, i) => f.x + i + 1).filter((x) => clear(s, c, x, f.y) && !groundOf(s).map[f.y * 60 + x - 1] && !s.pets.some((o) => o !== c && !o.moving && Math.abs(o.x - x * T - 8) < 30 && o.y < (f.y + 1) * T))
  if (!free.length || !(yield* go(s, c, { x: pick(free), y: f.y }))) return false
  c.dir = 'right'
  c.likes = 'is charging'
  c.chargeAt = s.t + rand(150, 260)
  yield* stay(s, c, skyOf(s).night ? rand(50, 110) : rand(20, 34), 'own')
  return true
}

/* ---------- Its day ---------- */

function acts(s: OfficeSim, c: Critter): Act[] {
  const { kind } = c.pet
  const k = skyOf(s)
  const list: Act[] = []
  const add = (weight: number, name: string, fn: () => Script<boolean>) => { if (weight > 0) list.push([name === c.last ? weight * 0.35 : weight, name, fn]) }
  const bad = () => !skyOf(s).out
  const sleepy = { cat: 3, rabbit: 1.8, tortoise: k.winter ? 5 : 1.4, dog: 1.6, duck: 0.8, robot: 0.6 }[kind]
  if (kind !== 'robot') add(k.night ? 12 : sleepy, 'nap', () => nap(s, c, k.night ? rand(50, 120) : undefined))
  add(2, 'about', () => sitAt(s, c, indoors(s, c), pick(ABOUT[kind]), rand(4, 12)))
  const seen = s.state.items.filter((p) => (WATCH[familyOf(p)] ?? WATCH[actOf(p.item)]) && (!isOut(s, p) || k.out) && !s.acting?.moving.has(p.id))
  if (seen.length) {
    const p = pick(seen)
    add(k.night ? 0.8 : 2, 'watch', () => sitAt(s, c, besideIt(s, c, p), WATCH[familyOf(p)] ?? WATCH[actOf(p.item)], rand(5, 13), { look: p.x * T + sizeOf(p).w * 8, pose: kind === 'rabbit' ? 'stand' : undefined }))
  }
  if (k.out) {
    add({ cat: 1.6, rabbit: 4, tortoise: 8, dog: 1.8, duck: 0.6, robot: 1.4 }[kind], 'garden', function* () {
      const n = kind === 'rabbit' ? 4 : 1
      for (let i = 0; i < n; i++) if (!(yield* sitAt(s, c, garden(s, c), pick(OUTDOORS[kind]), rand(4, 12), { until: bad, speed: kind === 'rabbit' ? 54 : undefined, pose: kind === 'rabbit' || kind === 'tortoise' ? 'stand' : undefined }))) return i > 0
      return true
    })
    if (kind !== 'duck') add(kind === 'tortoise' ? 1.5 : 0.7, 'pond', () => sitAt(s, c, shore(s, c), 'is watching the pond', rand(8, 18), { look: POND.x, until: bad }))
  }
  if (k.out && (kind === 'cat' || kind === 'dog')) {
    const homes = s.state.items.filter((p) => familyOf(p) === 'pethouse' && unused(s, c, p) && besideIt(s, c, p))
    if (homes.length) add(1.6, 'den', () => den(s, c, pick(homes)))
  }
  const pals = seatedPals(s, c, 3)
  if (pals.length) add(k.night ? 6 : 3, 'desk', () => atDesk(s, c, pick(pals)))
  if (kind === 'cat') {
    const racks = things(s, 'network', 'server').filter((p) => unused(s, c, p) && !sideways(p))
    if (racks.length) add(k.winter || k.rain ? 2.6 : 1.8, 'rack', () => warm(s, c, pick(racks)))
    const views = s.items('window').filter((p) => unused(s, c, p))
    if (views.length) add(k.rain || k.winter ? 2.6 : 1.4, 'window', () => sill(s, c, pick(views)))
    const desks = s.state.items.filter((p) => { const id = p.item === 'manager' ? MANAGER : p.item === 'desk' ? p.worker : null; const a = id && s.actors.get(id); return a && !a.working && !s.seated(a.id) && unused(s, c, p) })
    if (desks.length) add(1.2, 'keys', () => { const p = pick(desks); return keyboard(s, c, p, p.item === 'manager' ? MANAGER : p.worker!) })
  }
  if (kind === 'dog' && !k.night) { const a = favourite(s, c); if (a) add(5, 'follow', () => follow(s, c, a.id, s.t + rand(20, 45))) }
  if (kind === 'tortoise' && k.out && !s.acting && !s.firm && !s.still) add(1.8, 'cross', () => cross(s, c))
  if (kind === 'duck') {
    add(k.night ? 0 : k.rain ? 14 : k.winter ? 1.5 : 8, 'swim', () => swim(s, c))
    if (k.out) add(3, 'parade', () => parade(s, c))
    if (k.night && !k.winter) add(20, 'shore', function* () {
      if (!(yield* go(s, c, shore(s, c)))) return false
      c.asleep = true
      c.likes = pick(DREAMS.duck)
      yield* stay(s, c, rand(60, 120), 'sleep')
      wake(c)
      return true
    })
  }
  if (kind === 'robot') add(k.night ? 12 : s.t > c.chargeAt ? 6 : 0.4, 'charge', () => charge(s, c))
  return list
}

/** Back on its feet, whatever it did. */
function getUp(s: OfficeSim, c: Critter): void {
  if (c.seat) putDown(s, c)
  Object.assign(c, { z: null, asleep: false, moving: false, crossing: false })
}

function* life(s: OfficeSim, c: Critter, fresh: boolean): Script {
  if (fresh) {
    c.likes = 'likes it here already'
    const f = floorOf(s.state.tier)
    yield* go(s, c, some(s, c, 25, f.y + f.h - 6, 10, 6) ?? indoors(s, c), Math.max(30, SPEED[c.pet.kind]))
    yield* stay(s, c, 5, 'sit')
  }
  for (;;) {
    yield
    getUp(s, c)
    if (c.going) {
      yield* go(s, c, { x: 0, y: 29 }, Math.max(46, SPEED[c.pet.kind]), () => !c.going)
      if (!c.going) continue
      s.pets = s.pets.filter((x) => x !== c)
      return
    }
    if (c.greet) { yield* meet(s, c); continue }
    if (c.after) { const { id, until } = c.after; c.after = null; yield* follow(s, c, id, until); continue }
    const list = acts(s, c)
    let r = Math.random() * list.reduce((n, a) => n + a[0], 0)
    const act = list.find((a) => (r -= a[0]) <= 0) ?? list[0]
    c.last = act[1]
    if (!(yield* act[2]()) && !called(c) && !c.after) { getUp(s, c); if (!c.free) yield* stay(s, c, 2, 'sit') }
    c.now = false
  }
}

/* ---------- For the simulation ---------- */

const lookOf = ({ kind, coat, neck, head, back }: Pet): PetLook => ({ kind, coat, neck, head, back })

/** The pets as they are in the studio by now. `quiet`: when the office opens they're just there. */
export function syncPets(s: OfficeSim, quiet = false): void {
  const all = petsOf(s.state).filter((p) => !p.away && Object.hasOwn(PETS, p.kind))
  for (const c of s.pets) {
    const p = all.find((x) => x.id === c.id)
    c.going = !p
    if (p && p !== c.pet) { c.pet = p; c.look = lookOf(p) }
  }
  for (const pet of all) {
    if (s.pets.some((c) => c.id === pet.id)) continue
    const seed = [...pet.id].reduce((n, q) => (n * 31 + q.charCodeAt(0)) % 9973, 7)
    const c: Critter = {
      id: pet.id, pet, look: lookOf(pet), ...spot(25 + (seed % 3), 30), dir: 'right', moving: false, pose: 'sit', asleep: false, likes: '', z: null, seat: null, free: false, crossing: false, love: 0, by: null, wait: 0, tag: 0, after: null, greet: null,
      going: false, now: quiet, asideAt: 0, chargeAt: s.t + rand(20, 90), last: '', trail: [], seed, script: null
    }
    c.script = life(s, c, !quiet)
    s.pets.push(c)
    // Just adopted, not back from somebody's home
    if (quiet || Date.now() - pet.at > 60_000) continue
    const at = s.t + 2.5
    s.street((function* (): Script {
      while (s.t < at) yield
      const a = [...s.actors.values()].filter((x) => x.where === 'here' && x.kind !== 'courier' && x.id !== YOU && !x.say && !x.working).sort((x, y) => Math.hypot(x.x - DOOR.x, x.y - DOOR.y) - Math.hypot(y.x - DOOR.x, y.y - DOOR.y))[0]
      if (a) s.say(a, pick(PET_LINES.arrive), 3.5)
    })())
  }
}

const met = new WeakMap<Actor, number>()
let looked = 0
export function stepPets(s: OfficeSim, dt: number): void {
  // A dog hears who comes in. Until it has greeted somebody that day, that wakes it, too.
  if (Math.abs(s.t - looked) > 0.5) {
    looked = s.t
    for (const a of s.actors.values()) {
      if ((a.kind !== 'worker' && a.kind !== 'you') || a.where !== 'here' || a.up !== 'Coming in' || s.t < (met.get(a) ?? 0)) continue
      const c = s.pets.find((x) => x.pet.kind === 'dog' && (!x.asleep || (!skyOf(s).night && greeted.get(x) !== today())) && !x.greet && !x.going && !x.free && x.love < s.t)
      if (!c) break
      met.set(a, s.t + 120)
      c.greet = a.id
      c.asleep = false
    }
  }
  for (const c of [...s.pets]) {
    settled(s, c)
    const loved = c.love > s.t - dt && c.love <= s.t
    // Somebody it knows patted it: it goes along for a while.
    if (loved && c.by && !c.asleep && !c.free && heartsOf(c.pet, c.by) >= 1) c.after = { id: c.by, until: s.t + rand(20, 40) }
    c.script?.next(dt)
    if (c.pet.kind === 'duck') leave(c)
  }
}

/** Where it was, for those who walk behind it. */
function leave(c: Critter): void {
  const last = c.trail[0]
  if (last && Math.hypot(last.x - c.x, last.y - c.y) < 2) return
  if (!last || Math.hypot(last.x - c.x, last.y - c.y) > 30) {
    // Put somewhere else: they stand behind it, towards the middle of the pond when it swims.
    const way = inPond(c) ? { x: POND.x - c.x, y: POND.y - c.y } : { x: c.dir === 'left' ? 1 : -1, y: 0 }
    const d = Math.hypot(way.x, way.y) || 1
    c.trail = Array.from({ length: 30 }, (_, i) => ({ x: c.x + (way.x / d) * i * 2, y: c.y + (way.y / d) * i * 2 }))
    return
  }
  c.trail.unshift({ x: c.x, y: c.y })
  c.trail.length = Math.min(c.trail.length, 30)
}

/** Whether one moves so that it shows. The slow ones look the same with fewer pictures. */
export const petsMove = (s: OfficeSim): boolean => s.pets.some((c) => c.moving && c.pet.kind !== 'tortoise' && c.pet.kind !== 'duck')

/** Somebody pats one. The main process says what it's worth; one that sleeps goes on sleeping. */
export function patted(s: OfficeSim, id: string, who: string, secs = 3.5): void {
  const c = s.pets.find((x) => x.id === id)
  if (!c) return
  if (who === YOU) { for (const o of s.pets) o.tag = 0; c.tag = s.t + 6 }
  // The same hand is still at it
  if (c.love > s.t && c.by === who) return
  Object.assign(c, { love: s.t + secs, by: who, wait: 0 })
  s.puff(c, 'heart', 1, 14)
  s.host.pat(id, who)
}

/** Goes to a pet that's awake and pats it: the one with this id, or one close by. */
export function* stroke(s: OfficeSim, a: Actor, id?: string): Script<boolean> {
  const far = (c: Critter) => Math.hypot(c.x - a.x, c.y - a.y) - heartsOf(c.pet, a.id) * 60
  const awake = s.pets.filter((c) => (id ? c.id === id : inside(s, tileOf(c)) || skyOf(s).out) && !c.asleep && !c.free && !c.going && (id || (c.wait < s.t && c.love < s.t)))
  const c = awake.sort((x, y) => far(x) - far(y))[id || Math.random() < 0.7 ? 0 : Math.floor(Math.random() * awake.length)]
  if (!c) return false
  const t = tileOf(c)
  const at = [[1, 0], [-1, 0], [2, 0], [-2, 0], [0, 1], [1, 1], [-1, 1], [0, -1], [0, 2], [2, 1], [-2, 1]].map(([x, y]) => ({ x: t.x + x, y: t.y + y })).find((q) => can(s, q.x, q.y) && !s.taken.has(`@${q.x},${q.y}`))
  if (!at) return false
  const name = c.pet.name || 'the cat'
  a.up = `Going to see ${name}`
  c.wait = s.t + 14
  const there = (yield* s.walk(a, at, !!id)) && Math.hypot(c.x - a.x, c.y - a.y) < 42 && !c.asleep
  c.wait = 0
  if (!there) return false
  a.dir = c.x < a.x ? 'left' : 'right'
  a.up = `Patting ${name}`
  face(c, a.x)
  patted(s, c.id, a.id)
  if (Math.random() < 0.6) s.say(a, pick(PET_LINES.pat[c.pet.kind]), 2.6)
  yield* s.hold(a, 3, ['one', 'type0'], 2)
  return true
}

/** What's said about it at the mouse; nothing while it's shown above it. */
export function petText(s: OfficeSim, id: string): { title: string; text: string } | null {
  const c = s.pets.find((x) => x.id === id)
  if (!c || c.tag > s.t) return null
  const name = PETS[c.pet.kind].name.toLowerCase()
  return { title: c.id === STUDIO_CAT && !c.pet.name ? petName(c.pet) : `${c.pet.name} the ${name}`, text: c.asleep ? 'Asleep' : 'Click to pat' }
}

/* ---------- Drawing ---------- */

const boxOf = (c: Critter): { x: number; y: number; w: number; h: number } => { const { w, h } = petSize(c.pet.kind, c.moving ? 'walk' : c.pose); return { x: Math.round(c.x - w / 2), y: Math.round(c.y - h + 1), w, h } }

/** Into the list of what's drawn from back to front. `hide`: whoever is indoors would be in the way. */
export function addPets(g: G, s: OfficeSim, list: { z: number; draw: () => void }[], areas: { hit: Hit; x: number; y: number; w: number; h: number; z: number }[], seen: (x: number, y: number) => boolean, hide: (p: Point) => boolean): void {
  for (const c of s.pets) {
    if (!seen(c.x, c.y) || hide(c)) continue
    const z = c.z ?? c.y
    const t = s.still ? 0 : s.t + (c.seed % 7) * 0.31
    const wet = c.free && !c.crossing && inPond(c, 1.12)
    if (c.pet.kind === 'duck' && skyOf(s).spring && !c.seat && !hide(c)) for (let i = 0; i < 4; i++) {
      const p = c.trail[7 + i * 5]
      const q = c.trail[5 + i * 5]
      if (!p || !q) break
      const left = Math.abs(q.x - p.x) > 0.5 ? q.x < p.x : c.dir === 'left'
      list.push({ z: p.y, draw: () => drawDuckling(g, p.x, p.y, left, c.moving ? t + i * 0.1 : 0, inPond(p, 1.12)) })
    }
    // The rabbit leaps through the garden.
    const leaps = c.pet.kind === 'rabbit' && c.moving && !inside(s, tileOf(c))
    const pose: PetPose = wet ? (c.love > s.t ? 'pat' : 'swim') : c.crossing ? 'own' : leaps ? 'own' : c.moving ? 'walk' : c.pose
    const at = pose === 'own' && c.crossing && !c.moving ? 0 : t
    list.push({ z, draw: () => {
      const p = c.seat && s.item(c.seat.id)
      if (p && familyOf(p) === 'hutch') { inHutch(g, c, p, at); return }
      if (p && familyOf(p) === 'pethouse') { inHouse(g, c, p, at); return }
      drawPet(g, c.x, c.y, c.look, pose, c.dir, at)
      // Under the hedge
      const ground = s.yard?.shown ?? s.ground
      if (c.crossing && ground && c.y > OUT.hedge && c.y < OUT.walk + 12) g.drawImage(ground, CROSS.x - 24 + PAD.x, OUT.hedge + 1 + PAD.y, 48, 14, CROSS.x - 24, OUT.hedge + 1, 48, 14)
    } })
    areas.push({ hit: { kind: 'pet', id: c.id }, ...boxOf(c), z })
  }
}

/** Behind the wire, where the hay is (crafted/seating.ts). */
function inHutch(g: G, c: Critter, p: Placed, t: number): void {
  const q = sprite(p)
  if (!q) return
  const [x, y] = [p.x * T + q.dx + 15, p.y * T + q.dy + 13]
  g.save()
  g.beginPath()
  g.rect(x, y, 14, 12)
  g.clip()
  drawPet(g, x + 7, y + 11, c.look, c.pose, c.dir, t)
  g.fillStyle = 'rgba(214,220,226,0.6)'
  for (let i = 1; i < 14; i += 3) g.fillRect(x + i, y, 1, 12)
  g.restore()
}

/** In the doorway of the pet house, on its cushion (crafted/garden.ts). */
function inHouse(g: G, c: Critter, p: Placed, t: number): void {
  const q = sprite(p)
  if (!q) return
  const [x, y] = [p.x * T + q.dx + 11, p.y * T + q.dy + 19]
  g.save()
  g.beginPath()
  g.rect(x, y, 11, 13)
  g.clip()
  // The head is at one end: that's what fits in the door.
  drawPet(g, x + (c.dir === 'left' ? 10 : 0), y + 12, c.look, c.pose, c.dir, t)
  g.restore()
}

/** What the player's pet likes, and how fond it is of them. */
export function drawPetTag(g: G, s: OfficeSim, sight: { x: number; y: number; w: number; h: number }): void {
  const c = s.pets.find((x) => x.tag > s.t)
  if (!c) return
  const lines = wrap(fontText(`${petName(c.pet)} ${c.likes || 'likes it here'}`), 112, 3)
  const w = Math.max(48, ...lines.map(textWidth)) + 10
  const h = lines.length * 9 + 15
  const b = boxOf(c)
  const lim = (v: number, lo: number, hi: number) => (hi < lo ? v : Math.max(lo, Math.min(hi, v)))
  const x = Math.round(lim(c.x - w / 2, sight.x + 2, sight.x + sight.w - w - 2))
  const y = Math.round(lim(b.y - h - 6, sight.y + 2, sight.y + sight.h - h - 2))
  const r = (dx: number, dy: number, rw: number, rh: number, k: string) => { g.fillStyle = k; g.fillRect(x + dx, y + dy, rw, rh) }
  r(1, 0, w - 2, h, C.line); r(0, 1, w, h - 2, C.line); r(1, 1, w - 2, h - 2, C.paperL)
  lines.forEach((l, i) => drawText(g, l, x + 5, y + 4 + i * 9, C.ink))
  const n = heartsOf(c.pet, YOU)
  for (let i = 0; i < HEARTS; i++) {
    g.globalAlpha = i < n ? 1 : 0.22
    drawIcon(g, 'heart', x + 5 + i * 9, y + h - 10)
  }
  g.globalAlpha = 1
}

/** A photo of the two, on the desk of somebody a pet couldn't like more. (x, y) is the desk's corner. */
export function drawPhoto(g: G, s: OfficeSim, id: string, x: number, y: number): void {
  const c = s.pets.find((p) => heartsOf(p.pet, id) >= HEARTS)
  const look = s.actors.get(id)?.look
  if (!c || !look) return
  const r = (dx: number, dy: number, w: number, h: number, k: string) => { g.fillStyle = k; g.fillRect(x + dx, y + dy, w, h) }
  const coat = PET_COATS[c.pet.kind][c.pet.coat] ?? PET_COATS[c.pet.kind][0]
  const [skin] = SKIN[look.skin % SKIN.length].split(' ')
  const [hair] = HAIR[look.hair % HAIR.length].split(' ')
  r(0, 0, 11, 10, C.line); r(1, 1, 9, 8, '#e0b04a'); r(2, 2, 7, 6, '#bfe3ee')
  // Somebody, and next to them somebody smaller
  r(2, 3, 3, 1, hair); r(2, 4, 3, 2, skin); r(2, 6, 3, 2, '#5b79ae')
  const fur = coat.o ?? '#c0b0a0'
  const top = coat.H ?? coat.M ?? fur
  r(5, 5, 3, 3, fur); r(6, 4, 1, 1, top); r(8, 4, 1, 1, top); r(6, 5, 3, 1, top)
}

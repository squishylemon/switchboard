/** The seasons in the life of the office: which one it is, what stands around indoors, who admires it, and the children at the door. The pictures are in seasons.ts. */
import { PRESENT, type Gift } from '../../../shared/gifts'
import { DOOR_X, floorOf, ITEM, MANAGER, sideways, sizeOf } from '../../../shared/office'
import { seasonOf, type Season } from '../../../shared/season'
import { api } from '../api'
import { pick, rand } from './chance'
import { give } from './errands'
import { wrapOf } from './giftPics'
import { lifeOf } from './life'
import { fill, GIFT, SEASON, TREAT } from './lines'
import { drawPiece, drawPresent, PRESENT_SLOTS, presentBox, pieceBox, TREATERS, TREE_UP, type Moment, type PieceName } from './seasons'
import type { Actor, OfficeSim, Script } from './sim'
import { stroll, WAY } from './street'
import { readFor } from './talk'
import { DOOR, spot, T, YOU, type Point } from './world'

/* ---------- Which one it is ---------- */

// Kept on this computer only, for all studios.
const KEY = 'office-seasons'
export const seasonsOn = (): boolean => localStorage.getItem(KEY) !== 'off'
/** An open office follows within a second. */
export const setSeasons = (on: boolean): void => { if (on) localStorage.removeItem(KEY); else localStorage.setItem(KEY, 'off') }
export const seasonNow = (): Season | null => (seasonsOn() ? seasonOf(new Date()) : null)

/* ---------- What stands around indoors ---------- */

/** Something that's only there for the season, on `size`×`size` tiles from (x, y). It isn't furniture: nobody pays for it, nothing is saved, and it gives way. */
export interface Decor { name: PieceName; x: number; y: number; size: 1 | 2 }

/** A Christmas tree, big or small. */
export const isTree = (d: Decor): boolean => d.name === 'tree' || d.name === 'pottedfir'
const footOf = (d: Decor): Point => (d.size === 2 ? { x: (d.x + 1) * T, y: (d.y + 2) * T - TREE_UP } : { x: d.x * T + 8, y: d.y * T + 14 })

/** What there should be, and how many tiles from the door it looks best. */
function wanted(season: Season, tier: number): [PieceName, number][] {
  if (season === 'christmas') return [['tree', 6]]
  if (season === 'halloween') return [['bowl', 4], ...[7, 11, 15].slice(0, tier + 1).map((d): [PieceName, number] => ['lantern', d])]
  return [['basket', 4], ...[7, 12].slice(0, tier + 1).map((d): [PieceName, number] => ['branches', d])]
}

/**
 * Find places for all of it, and mark them in `s.blocked`, which knows the furniture already. Everything stays where it
 * was as long as nothing else needs the room; what fits nowhere isn't there.
 */
export function decorate(s: OfficeSim): void {
  const { season, blocked } = s
  const before = s.decor
  s.decor = []
  if (!season) return
  const { tier, items } = s.state
  const f = floorOf(tier)
  const inside = (x: number, y: number) => x >= f.x && y >= f.y && x < f.x + f.w && y < f.y + f.h
  const at = (x: number, y: number) => y * 60 + x

  // Tiles somebody needs: in front of the door, at desks, around games, and wherever people stand to use something
  const needed = new Set<number>()
  const keep = (x0: number, y0: number, w: number, h: number) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) needed.add(at(x, y)) }
  keep(DOOR_X - 3, f.y + f.h - 3, 6, 3)
  const taken = s.taken
  // Whoever stands somewhere right now doesn't count
  s.taken = new Map()
  const nobody = s.actors.get(YOU) ?? ({ id: '' } as Actor)
  for (const p of items) {
    const it = ITEM[p.item]
    if (!it || it.kind === 'floor') continue
    const { w, h } = sizeOf(p)
    if (p.item === 'desk' || p.item === 'manager') keep(p.x, p.y, w, h)
    else if (it.kind === 'fun' && it.id !== 'dartboard') keep(p.x - 1, p.y - 1, w + 2, h + 2)
    else if (it.kind === 'wall' && it.gives) keep(p.x, f.y, w, 4)
    for (const far of p.item === 'safe' ? [0, 1] : [0]) { const to = s.beside(p, nobody, far); if (to) needed.add(at(to.x, to.y)) }
    if (sideways(p) && it.kind !== 'wall') keep(p.turn === 2 ? p.x - 1 : p.x + w, p.y, 1, h)
  }
  // Where the movers put something in a moment
  if (s.acting) for (const p of s.acting.todo.values()) { const { w, h } = sizeOf(p); if (ITEM[p.item].kind !== 'wall' && ITEM[p.item].kind !== 'floor') keep(p.x, p.y, w, h) }
  s.taken = taken

  /** How many free tiles one can get to from the door. */
  const reached = (): number => {
    const seen = new Set<number>()
    const todo = [at(DOOR_X, f.y + f.h - 1), at(DOOR_X - 1, f.y + f.h - 1)].filter((n) => !blocked[n])
    for (const n of todo) seen.add(n)
    for (let n = todo.pop(); n !== undefined; n = todo.pop()) for (const d of [1, -1, 60, -60]) {
      const m = n + d
      if (!seen.has(m) && inside(m % 60, Math.floor(m / 60)) && !blocked[m]) { seen.add(m); todo.push(m) }
    }
    return seen.size
  }
  const tiles = (x: number, y: number, size: number) => Array.from({ length: size * size }, (_, i) => at(x + (i % size), y + Math.floor(i / size)))
  let open = reached()
  /** Put it there, unless that's in somebody's way or closes one off. */
  const put = (name: PieceName, x: number, y: number, size: 1 | 2): boolean => {
    const on = tiles(x, y, size)
    if (!inside(x, y) || !inside(x + size - 1, y + size - 1) || on.some((n) => blocked[n] || needed.has(n))) return false
    for (const n of on) blocked[n] = 1
    const left = reached()
    if (left !== open - on.length) { for (const n of on) blocked[n] = 0; return false }
    open = left
    s.decor.push({ name, x, y, size })
    return true
  }
  /** How bad a place is: too far from where it should be, hiding something, or close to desks and to its like. */
  const cost = (x: number, y: number, size: number, far: number): number => {
    let c = Math.abs(Math.hypot(x + size / 2 - DOOR_X, y + size / 2 - f.y - f.h) - far) * 0.6
    const tall = size === 2 ? 2 : 1
    for (const p of items) {
      const it = ITEM[p.item]
      if (!it || it.kind === 'floor') continue
      const { w, h } = sizeOf(p)
      const across = x < p.x + w && x + size > p.x
      if (it.kind === 'wall') { if (across && y - tall < f.y) c += 6 } else {
        if (across && p.y + h > y - tall && p.y < y) c += 5
        // Something right in front hides the presents
        if (across && size === 2 && p.y === y + size) c += 4
        if (p.item === 'desk' && x <= p.x + w && x + size >= p.x && y <= p.y + h && y + size >= p.y) c += 3
      }
    }
    for (const d of s.decor) c += Math.max(0, 7 - Math.hypot(d.x - x, d.y - y)) * 2
    // With a wall at its side it's out of the way
    if (x !== f.x && x + size !== f.x + f.w && y !== f.y) c += 1.5
    return c
  }
  const place = (name: PieceName, size: 1 | 2, far: number, was: Decor | undefined): boolean => {
    if (was && put(name, was.x, was.y, size)) return true
    const all: [number, number, number][] = []
    for (let y = f.y; y <= f.y + f.h - size; y++) for (let x = f.x; x <= f.x + f.w - size; x++) if (!tiles(x, y, size).some((n) => blocked[n] || needed.has(n))) all.push([cost(x, y, size, far), x, y])
    return all.sort((a, b) => a[0] - b[0]).some(([, x, y]) => put(name, x, y, size))
  }
  const old = [...before]
  const same = (name: PieceName) => { const i = old.findIndex((d) => d.name === name); return i < 0 ? undefined : old.splice(i, 1)[0] }
  for (const [name, far] of wanted(season, tier)) {
    if (name !== 'tree') place(name, 1, far, same(name))
    else if (!place(name, 2, far, same(name))) place('pottedfir', 1, far, same('pottedfir'))
  }
}

/** Around the small tree, where there's less room. */
const SMALL_SLOTS: [number, number][] = [[-6, 1], [6, 1], [0, 3]]
/** How many lie on top of each other in one place. More than that wait until there's room again. */
const LAYERS = 3

/** What lies under the tree, from the back to the front: the player's own, then the others as they came. */
export function underTree(s: OfficeSim): { gift: Gift; x: number; y: number; seed: number }[] {
  const d = s.decor.find(isTree)
  if (!d || s.state.gifts.year === null) return []
  const foot = footOf(d)
  const slots = d.size === 2 ? PRESENT_SLOTS : SMALL_SLOTS
  const all = s.state.gifts.list.filter((g) => !g.given && g.id !== s.gift?.id).sort((a, b) => +(b.to === YOU) - +(a.to === YOU) || a.at - b.at)
  // The front ones are the easiest to see and to click on, so they come first.
  return slots.flatMap(([dx, dy], i) => Array.from({ length: LAYERS }, (_, k) => ({ gift: all[k * slots.length + slots.length - 1 - i], x: foot.x + dx + (k % 2) * 2, y: foot.y + dy - k * 7 })))
    .filter((p) => p.gift).map((p) => ({ ...p, seed: wrapOf(p.gift.id) }))
}
export const giftBox = (p: { x: number; y: number; seed: number }) => presentBox(p.x, p.y, p.seed)

/** Draw one of them, with the presents if it's the tree. */
export function drawDecor(g: CanvasRenderingContext2D, d: Decor, m: Moment, under: ReturnType<typeof underTree>): void {
  const p = footOf(d)
  drawPiece(g, d.name, p.x, p.y, m)
  if (isTree(d)) for (const u of under) drawPresent(g, u.x, u.y, u.seed)
}
export const decorBox = (d: Decor) => { const p = footOf(d); return { ...pieceBox(d.name, p.x, p.y), z: p.y } }
export const decorFoot = footOf

const NAMES: Partial<Record<PieceName, string>> = { tree: 'The Christmas tree', pottedfir: 'A small Christmas tree', bowl: 'Sweets for the children', lantern: 'A pumpkin lantern', basket: 'A basket of eggs', branches: 'Easter branches' }
export const nameOf = (d: Decor): string => NAMES[d.name] ?? ''

/* ---------- What people make of it ---------- */

function admiring(s: OfficeSim, season: Season): string {
  const all = SEASON[season].admire
  return pick(s.decor.some(isTree) ? all : all.filter((l) => !/tree|pine/i.test(l)))
}

/** Go and have a look at it. */
export function* admireSeason(s: OfficeSim, a: Actor, which?: Decor): Script<boolean> {
  const { season } = s
  const d = which ?? (s.decor.length ? pick(s.decor) : null)
  if (!season || !d) return false
  const find = () => { const to = s.next(spot(d.x, d.y + d.size - 1), a); if (to) s.claim(a, `@${to.x},${to.y}`); return to }
  if (!(yield* s.walkUp(a, find, !!which))) return false
  a.up = isTree(d) ? 'Admiring the tree' : 'Admiring the decorations'
  a.open = true
  yield* s.hold(a, rand(0.6, 1.6), 'chin')
  const line = admiring(s, season)
  s.say(a, line, readFor(line))
  yield* s.hold(a, rand(3, 5), ['down', 'chin'], 0.4)
  return true
}

/** Now and then somebody mentions it; the more people there are, the less often each of them. */
export function mention(s: OfficeSim, a: Actor): void {
  const glad = s.glad.get(a.id)
  if (glad && s.t > glad && !a.say) {
    s.glad.delete(a.id)
    const line = pick(GIFT.after)
    s.say(a, line, readFor(line))
  }
  if (!s.season || a.say || s.t < s.mentionAt) return
  s.mentionAt = s.t + rand(30, 80)
  const line = pick(SEASON[s.season].chat)
  s.say(a, line, readFor(line))
}

/* ---------- Presents ---------- */

const receiver = (s: OfficeSim, g: Gift): string => (g.to === MANAGER ? 'Claude' : s.workerOf(g.to)?.name ?? 'somebody')
/** What the player can do with a present, for a sign or a tip. */
export const giftText = (s: OfficeSim, id: string): string => {
  const g = s.state.gifts.list.find((x) => x.id === id)
  return !g ? '' : g.to === YOU ? `Open the present from ${g.by}` : `Give ${receiver(s, g)} a present`
}

/** How somebody takes it, and a word about it later. */
function thank(s: OfficeSim, a: Actor, g: Gift): void {
  const line = pick(g.loved ? GIFT.love : GIFT.okay)
  s.say(a, line, readFor(line) + 0.4)
  if (!a.sitting) a.face = 'happy'
  s.puff(a, g.loved ? 'heart' : 'star', g.loved ? 5 : 2)
  s.glad.set(a.id, s.t + rand(60, 200))
}

/** Presents handed over in a panel are noticed, too. Once a second; the first time, everything is old. */
export function tendGifts(s: OfficeSim): void {
  const first = !s.unwrapped
  const known = (s.unwrapped ??= new Set())
  for (const g of s.state.gifts.list) {
    if (!g.given || known.has(g.id)) continue
    known.add(g.id)
    const a = s.actors.get(g.to)
    // After Christmas the main process hands out what's left, all at once.
    if (!first && s.state.gifts.year === g.year && a?.where === 'here') thank(s, a, g)
  }
}

/** The player takes a present from under the tree and opens it, or takes it to whoever it's for. */
export function* bringGift(s: OfficeSim, a: Actor, id: string): Script {
  const g = s.state.gifts.list.find((x) => x.id === id)
  const tree = () => s.decor.find(isTree)
  if (!g || g.given || s.gift) return
  if (!(yield* s.walkUp(a, () => { const d = tree(); return d ? s.next(spot(d.x, d.y + d.size - 1), a) : null }, true)) || !tree()) return
  a.up = g.to === YOU ? 'Opening a present' : `Getting ${receiver(s, g)}’s present`
  a.low = true
  yield* s.hold(a, 0.7, ['one', 'type0'])
  a.low = false
  s.gift = { id, seed: wrapOf(id) }
  a.carry = 'present'
  try {
    let to = a
    if (g.to !== YOU) {
      const m = s.actors.get(g.to)
      const here = () => m?.where === 'here'
      const at = yield* s.walkUp(a, () => { if (m && here()) return s.next(m.stand ?? m, a); const d = s.deskTile(g.to); return d && s.next(spot(d.x, d.y), a) }, true)
      if (!m || !at) return
      if (!here()) {
        // It waits on their desk.
        yield* s.hold(a, 0.6, 'type0')
        if (yield* handed(s, id)) a.carry = null
        return
      }
      const line = fill(pick(GIFT.give), { other: m.name })
      s.say(a, line, readFor(line))
      yield* s.hold(a, readFor(line) * 0.8, 'one')
      a.carry = null
      to = m
    }
    const open = pick(GIFT.open)
    s.say(to, open, readFor(open))
    yield* s.hold(a, readFor(open), to === a ? ['type0', 'type1'] : 'down', 3)
    const got = yield* handed(s, id)
    if (!got) return
    a.carry = null
    const what = PRESENT[got.present]?.name
    if (what) s.note({ x: to.x, y: to.y - (to.sitting ? 52 : 59) }, what[0].toUpperCase() + what.slice(1))
    if (to.where === 'here') thank(s, to, got)
    yield* s.hold(a, 2.2)
  } finally { s.gift = null }
}

/** Ask the main process, which alone says what's in it and how they like it. Null: it can't be given any more. */
function* handed(s: OfficeSim, id: string): Script<Gift | null> {
  let got: Gift | null | undefined
  api.office.giveGift(s.state.id, id).then((g) => { got = g }, () => { got = null })
  // Whoever gave it says thank you here, not when the news comes in.
  s.unwrapped?.add(id)
  while (got === undefined) yield
  if (!got) s.unwrapped?.delete(id)
  return got
}

/* ---------- Trick or treat ---------- */

/** Children on their way to the door, at it, or on their way back. */
export interface Visit {
  /** How many are on their way or at the door, and how many are at it. */
  n: number
  there: number
  /** Since when all of them wait. */
  since: number | null
  /** Who's bringing the sweets. */
  by: string | null
  /** They turn to go, with sweets or without. */
  over: 'sweets' | 'nothing' | null
  /** When to ring, to say something, and to look for somebody else to open. */
  ringAt: number
  sayAt: number
  /** Who says something next: they take turns. */
  turn: number
  helpAt: number
}

/** Halloween days on which they've been here right after the office was opened. */
const greeted = new Set<string>()
/** Where they stand: in front of the door, and leaving room for sacks. */
const PLACES = [29, 30, 28]
/** Evenings, while it's getting dark. */
const evening = (): boolean => { const h = new Date().getHours(); return h >= 17 && h < 21 }

export const waiting = (s: OfficeSim): boolean => !!s.visit && s.visit.since !== null && !s.visit.by && !s.visit.over

/** Once a second. */
export function tendVisit(s: OfficeSim): void {
  const v = s.visit
  if (!v) {
    if (s.season !== 'halloween') return
    const day = `${s.state.id} ${new Date().toDateString()}`
    if (!greeted.has(day)) { if (s.t > 15) { greeted.add(day); s.visitAt = s.t + rand(240, 480); arrive(s) } } else if (s.t > s.visitAt) { s.visitAt = s.t + rand(240, 480); if (evening()) arrive(s) }
    return
  }
  if (v.since === null || v.over) return
  const you = s.actors.get(YOU)!
  if (!v.by && s.t > v.ringAt) {
    const first = !v.ringAt
    v.ringAt = s.t + 12
    s.note({ x: DOOR.x, y: DOOR.y - 36 }, pick(['Ding-dong!', 'Knock, knock!']))
    if (first) s.say(you, '', 2, 'bang')
  }
  // On auto the player goes as soon as they have time.
  if (!v.by && s.auto && you.open && !you.carry && !you.mate) s.run(you, lifeOf(s, you))
  const waits = s.t - v.since
  if (!v.by && waits > 32 && s.t > v.helpAt) {
    v.helpAt = s.t + 8
    const far = (a: Actor) => Math.hypot(a.x - DOOR.x, a.y - DOOR.y)
    const [a] = [...s.actors.values()].filter((m) => (m.kind === 'worker' || m.kind === 'manager') && m.where === 'here' && m.open && !m.working && !m.mate && !m.carry && !m.gone).sort((x, y) => far(x) - far(y))
    if (a?.kind === 'worker') give(s, { who: a.id, until: Date.now() + 8000, atWork: false, go: () => giveSweets(s, a) })
    else if (a) s.run(a, giveSweets(s, a))
  }
  // Nobody waits for ever, not even for somebody who's on the way.
  if (waits > (v.by ? 100 : 70)) v.over = 'nothing'
}

function arrive(s: OfficeSim): void {
  const n = Math.random() < 0.5 ? 2 : 3
  const v: Visit = (s.visit = { n, there: 0, since: null, by: null, over: null, ringAt: 0, sayAt: 0, turn: 0, helpAt: 0 })
  const first = Math.floor(rand(0, TREATERS.length))
  for (let i = 0; i < n; i++) { const a = s.child(i, TREATERS[(first + i) % TREATERS.length]); s.run(a, child(s, a, v, i)) }
}

/** One of them: along the pavement to the door, waiting, and back. */
function* child(s: OfficeSim, a: Actor, v: Visit, i: number): Script {
  try {
    const from = spot(WAY.x, WAY.y)
    Object.assign(a, { x: s.edge(-1) - i * 17, y: from.y, where: 'street' })
    yield* stroll(s, a, from.x)
    a.where = 'here'
    yield* s.walk(a, { x: PLACES[i], y: 29 })
    a.dir = 'up'
    if (++v.there === v.n) v.since = s.t
    while (!v.over) {
      if (v.since !== null && !v.by && s.t > v.sayAt && v.turn % v.there === i) {
        v.turn++
        v.sayAt = s.t + rand(5, 8)
        const line = s.t - v.since < 2 ? TREAT.child[0] : pick(TREAT.child)
        s.say(a, line, readFor(line))
      }
      yield
    }
    if (v.over === 'sweets') {
      yield* s.hold(a, 0.4 + i * 1.1)
      s.puff(a, 'heart', 1, 24)
      const line = pick(TREAT.thanks)
      s.say(a, line, readFor(line))
      yield* s.hold(a, 1.5)
    }
    yield* s.walk(a, WAY)
    a.where = 'street'
    yield* stroll(s, a, s.edge(-1))
  } finally { if (--v.n <= 0 && s.visit === v) s.visit = null }
}

/** To the door with sweets for all of them. */
export function* giveSweets(s: OfficeSim, a: Actor, run = false): Script {
  const v = s.visit
  if (!v || !waiting(s)) return
  v.by = a.id
  try {
    a.up = 'Fetching sweets'
    const bowl = s.decor.find((d) => d.name === 'bowl')
    if (bowl && (yield* s.walkUp(a, () => s.next(spot(bowl.x, bowl.y), a), run))) yield* s.hold(a, 0.5, 'one')
    a.up = 'Opening the door'
    if (!(yield* s.walk(a, { x: DOOR_X - 1, y: 28 }, run))) return
    a.dir = 'down'
    if (v.over) return
    a.up = 'Giving out sweets'
    const line = pick(TREAT.player)
    s.say(a, line, readFor(line))
    yield* s.hold(a, 0.8)
    const kids = [...s.actors.values()].filter((m) => m.costume)
    for (let i = 0; i < kids.length * 2; i++) { const to = kids[i % kids.length]; s.sweet({ x: a.x, y: a.y - 14 }, { x: to.x + 4, y: to.y - 9 }, i + a.seed); yield* s.hold(a, 0.28, 'one') }
    yield* s.hold(a, 0.3)
    v.over ??= 'sweets'
    yield* s.hold(a, 2.6)
  } finally { if (!v.over) v.by = null }
}


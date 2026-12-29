/**
 * Small things that make a day in the office: birthdays, rain that's carried in, lights that follow people, a high five
 * after a big job, and the post. Only pictures; none of it is saved, costs anything or asks for anything.
 */
import { birthdayOf, dayOf, floorOf, isWorkTime, type LookSpec, type OfficeState, YOU } from '../../../shared/office'
import { pick, rand } from './chance'
import { DAYS, fill } from './lines'
import { clear } from './mess'
import { fallingAt } from './outdoors'
import { pals } from './play'
import type { Actor, OfficeSim, Script } from './sim'
import { pause, stroll } from './street'
import { converse } from './talk'
import { DOOR, spot, T, tileOf, type Point } from './world'

const on = (s: OfficeSim): boolean => s.state.life !== 'off'
type G = CanvasRenderingContext2D
interface Drawn { z: number; draw: () => void }

/* ---------- Birthdays ---------- */

export interface Party { who: string; at: Point; guests: string[]; since: number; blown: number; until: number; over: boolean }
const DAY = 86_400_000

/** Whether it's celebrated today: on the day itself, or on the next working day. */
export function birthdayToday(id: string, s: Pick<OfficeState, 'hours'>, now = Date.now()): boolean {
  const { days } = s.hours
  if (!days.includes(new Date(now).getDay())) return false
  const date = birthdayOf(id)
  for (let k = 0; k < 7; k++) {
    const d = now - k * DAY
    if (k && days.includes(new Date(d).getDay())) return false
    if (dayOf(d).slice(5) === date) return true
  }
  return false
}
const cakeKey = (s: OfficeSim, id: string) => `office-cake ${s.state.id} ${id}`
const had = (s: OfficeSim, id: string): boolean => localStorage.getItem(cakeKey(s, id)) === String(new Date().getFullYear())
const free = (m: Actor): boolean => m.where === 'here' && m.open && !m.working && !m.mate && !m.gone && !m.carry

const AROUND: [number, number, Actor['dir']][] = [[-1, 0, 'right'], [1, 0, 'left'], [-1, 1, 'right'], [1, 1, 'left'], [-2, 0, 'right'], [2, 0, 'left']]

/** A cake, once two others have a moment. */
function celebrate(s: OfficeSim): void {
  if (s.party || !isWorkTime(s.state, Date.now())) return
  for (const w of s.state.workers) {
    const a = s.actors.get(w.id)
    if (!a || !free(a) || !birthdayToday(w.id, s.state) || had(s, w.id)) continue
    const guests = [...s.actors.values()].filter((m) => m !== a && (m.kind === 'worker' || m.kind === 'manager' || (m.kind === 'you' && s.auto)) && free(m)).slice(0, 5)
    if (guests.length < 2) return
    // The cake needs room, with somebody behind it and people on both sides.
    for (let i = 0; i < 60; i++) {
      const t = s.anywhere()
      if (!t || !clear(s, t) || !clear(s, { x: t.x, y: t.y - 1 }) || !s.isFree(t.x, t.y - 1)) continue
      const spots = AROUND.map(([x, y, dir]) => ({ x: t.x + x, y: t.y + y, dir })).filter((p) => s.isFree(p.x, p.y))
      if (spots.length < 2) continue
      const come = guests.slice(0, spots.length)
      const p: Party = (s.party = { who: a.id, at: t, guests: come.map((m) => m.id), since: s.t, blown: 0, until: s.t + 45, over: false })
      s.taken.set(`@${t.x},${t.y}`, 'cake')
      localStorage.setItem(cakeKey(s, w.id), String(new Date().getFullYear()))
      s.run(a, attend(s, a, p, { x: t.x, y: t.y - 1, dir: 'down' }))
      come.forEach((m, k) => s.run(m, attend(s, m, p, spots[k])))
      return
    }
    return
  }
}

function* attend(s: OfficeSim, a: Actor, p: Party, at: { x: number; y: number; dir: Actor['dir'] }): Script {
  a.up = p.who === a.id ? 'Celebrating a birthday' : `At ${s.workerOf(p.who)?.name ?? 'somebody'}’s birthday`
  s.claim(a, `@${at.x},${at.y}`)
  if (!(yield* s.walk(a, at))) return
  a.dir = at.dir
  const mine = p.who === a.id
  const name = s.workerOf(p.who)?.name ?? ''
  const place = p.guests.indexOf(a.id)
  while (s.t < p.since + 8 && !p.over) yield
  if (mine) {
    yield* s.hold(a, 6, 'down')
    s.say(a, pick(DAYS.born), 2.6)
    yield* s.hold(a, 3.5, 'chin')
    a.face = 'happy'
    p.blown = s.t
    s.puff({ x: (p.at.x + 0.5) * T, y: p.at.y * T }, 'cloud', 2, 16)
    s.puff(a, 'star', 5, 36)
    s.say(a, pick(DAYS.blown), 2.6)
  } else {
    if (place < DAYS.birthday.length) { yield* s.hold(a, place * 1.7, 'down'); s.say(a, fill(DAYS.birthday[place], { name }), 2.6) }
    while (!p.blown && !p.over) { a.arms = Math.floor(s.t * 3 + place) % 2 ? 'up' : 'one'; a.face = 'happy'; yield }
    s.puff(a, 'clap', 1, 36)
  }
  yield* s.hold(a, 2, 'up')
  while (!p.over) { yield* s.hold(a, 1.5, 'food'); yield* s.hold(a, 0.8, 'bite') }
}

function tendParty(s: OfficeSim): void {
  const p = s.party
  if (!p) return
  const a = s.actors.get(p.who)
  // The cake goes on without them for a moment, when a job calls them away.
  const gone = !a || a.working || !a.up.startsWith('Celebrating')
  if (s.t < p.until && !(gone && s.t > p.since + 4)) return
  p.over = true
  s.party = null
  s.taken.delete(`@${p.at.x},${p.at.y}`)
}
/** Who wears a paper hat: whose day it is, and whoever is at the cake. */
export function partyHat(s: OfficeSim, a: Actor): boolean {
  if (s.party && !a.working && (s.party.who === a.id || s.party.guests.includes(a.id))) return true
  return a.kind === 'worker' && on(s) && s.born.has(a.id)
}

function drawCake(g: G, p: Party, t: number, still: boolean): void {
  const x = p.at.x * T
  const y = (p.at.y + 1) * T
  const r = (dx: number, dy: number, w: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(x + dx, y + dy, w, h) }
  r(1, -2, 14, 2, 'rgba(50,20,10,0.28)')
  r(0, -11, 16, 3, '#3a1c14'); r(1, -10, 14, 1, '#cf8f54'); r(3, -8, 2, 7, '#6b3a22'); r(11, -8, 2, 7, '#6b3a22')
  const eaten = p.blown && t > p.blown + 6 ? Math.min(8, Math.floor((t - p.blown - 6) / 3)) : 0
  const w = 12 - eaten
  r(1, -20, w + 2, 10, '#3a1c14'); r(2, -19, w, 8, '#fff6dc'); r(2, -19, w, 3, '#e58aa8'); r(2, -14, w, 1, '#c96442')
  for (let i = 0; i < w; i += 3) r(2 + i, -16, 1, 1, '#e58aa8')
  if (eaten < 5) for (let i = 0; i < 3; i++) { r(3 + i * 3, -23, 1, 4, ['#3f8fd0', '#f6c945', '#5aa85a'][i]); if (!p.blown) { r(3 + i * 3, -25 - (still ? 0 : Math.floor(t * 6 + i) % 2), 1, 2, '#ffb35c') } }
}

/* ---------- A big job is done ---------- */

/** Something they needed ten minutes for, or eight files. */
export function proudOf(s: OfficeSim, a: Actor): boolean {
  const j = s.state.jobs.findLast((x) => x.worker === a.id)
  return on(s) && !!j && j.status === 'done' && ((j.endedAt ?? 0) - j.startedAt > 10 * 60_000 || j.files.length >= 8)
}
/** On their first break after it, somebody with time gives them a high five. */
export function* highFive(s: OfficeSim, a: Actor): Script<boolean> {
  a.proud = 0
  const m = pals(s, a).find((x) => x.kind !== 'you' && Math.hypot(x.x - a.x, x.y - a.y) < 260)
  if (!m || !(yield* converse(s, a, m, [[1, pick(DAYS.proud)], [0, pick(DAYS.humble)]], { name: a.name, other: a.name }, 'Sharing good news'))) return false
  if (m.where !== 'here' || m.working || m.mate) return false
  s.run(m, (function* (): Script { m.up = 'Sharing good news'; m.dir = m.x < a.x ? 'right' : 'left'; yield* s.hold(m, 1.2, 'up') })())
  a.dir = m.x < a.x ? 'left' : 'right'
  s.puff({ x: (a.x + m.x) / 2, y: Math.max(a.y, m.y) }, 'clap', 3, 30)
  a.face = 'happy'
  yield* s.hold(a, 1.2, 'up')
  return true
}

/* ---------- The post ---------- */

export interface Parcel { x: number; y: number; at: number; who: string; taken: boolean }
const POST: LookSpec = { hair: 1, style: 'ponytail', skin: 1, outfit: 'tee', top: 2, pants: 4, hat: 'cap', hatColor: 0, glasses: false, beard: false }

/** Whoever just bought something: a new thing on their desk, or something for the rooms ('you'). */
export function noticePost(s: OfficeSim, first: boolean): void {
  const goods = new Map<string, number>([[YOU, s.state.items.length + s.state.mine.bought.length], ...s.state.workers.map((w): [string, number] => [w.id, w.bought.length])])
  const was = s.goods
  s.goods = goods
  if (first || !on(s) || s.acting || s.t < s.postAt || s.parcel) return
  const who = [...goods].find(([id, n]) => was.has(id) && n > was.get(id)!)?.[0]
  if (!who) return
  s.postAt = s.t + 30 * 60
  const hour = new Date().getHours()
  if (hour >= 8 && hour < 20) s.street(rider(s, who))
}

/** Half a minute later or more: on foot along the path, up to the door, and off again. */
export function* rider(s: OfficeSim, who: string, wait = rand(40, 120)): Script {
  yield* pause(s, wait)
  const a = s.outsider('post', POST)
  a.name = 'The post'
  const at = spot(28, 29)
  Object.assign(a, { x: s.edge(1), y: at.y, where: 'street', carry: 'box', up: 'Bringing the post' })
  yield* stroll(s, a, at.x, 82)
  a.dir = 'up'
  yield* s.hold(a, 0.5, 'type0')
  a.carry = null
  s.parcel = { x: DOOR.x - 28, y: DOOR.y + 17, at: s.t, who, taken: false }
  s.say(a, pick(DAYS.post), 2.2)
  yield* s.hold(a, 1.2, 'one')
  yield* stroll(s, a, s.edge(1), 82)
  s.actors.delete(a.id)
}

/** The parcel by the door, for whoever it's for. When they're busy or out, somebody else brings it in after a minute. */
export const parcelFor = (s: OfficeSim, a: Actor): boolean => !!s.parcel && !s.parcel.taken && a.kind !== 'manager' && (s.parcel.who === a.id || s.t > s.parcel.at + 60)
export function* fetchParcel(s: OfficeSim, a: Actor): Script<boolean> {
  const p = s.parcel!
  const mine = p.who === a.id
  p.taken = true
  let done = false
  try {
    a.up = 'Getting the post'
    if (!(yield* s.walk(a, { x: 28, y: 29 }))) return false
    a.dir = 'up'
    yield* s.hold(a, 0.5, 'type0')
    a.carry = 'box'
    s.parcel = null
    const to = mine && a.kind === 'worker' ? s.deskTile(a.id) : s.anywhere()
    if (!to || !(yield* s.walk(a, to))) return false
    a.dir = 'down'
    if (mine) s.say(a, pick(DAYS.parcel), 2.4)
    a.up = 'Opening a parcel'
    yield* s.hold(a, 1.6, 'type0')
    done = true
    a.carry = null
    s.puff(a, 'star', 4)
    yield* s.hold(a, 1.2, 'up')
    return true
  } finally {
    // Called away: it's by the door again.
    p.taken = false
    if (!done) s.parcel = p
  }
}

/* ---------- Rain ---------- */

export interface Track { x: number; y: number; at: number; left: boolean }
const DRIES = 45
const raining = (s: OfficeSim): boolean => s.season !== 'christmas' && fallingAt(s.season) > 0.15

/** Every frame, for everybody who's about: from the rain onto the floor. */
function walkWet(s: OfficeSim, a: Actor): void {
  if (a.where !== 'here') return
  if (a.y > DOOR.y + 6) { if (s.rains) a.wet = 9; return }
  if (!a.wet || a.y > DOOR.y - 8 || a.stride - a.printed < 10) return
  a.printed = a.stride
  a.wet--
  s.tracks.push({ x: a.x + (a.wet % 2 ? 3 : -3), y: a.y - 2, at: s.t, left: a.dir === 'left' || a.dir === 'right' })
  if (s.tracks.length > 90) s.tracks.shift()
}

/** Where wet umbrellas stand: beside the door, unless something else does. */
function umbrellaTile(s: OfficeSim): Point | null {
  const y = DOOR.y / T - 1
  return [{ x: 27, y }, { x: 32, y }, { x: 26, y }, { x: 33, y }].find((t) => !s.blocked[t.y * 60 + t.x]) ?? null
}

/* ---------- Lights ---------- */

const ZONE = 6
const DARK_AFTER = 60
export interface Light { x: number; y: number; w: number; h: number; seen: number; k: number }
function zones(s: OfficeSim): Light[] {
  const f = floorOf(s.state.tier)
  const [nx, ny] = [Math.round(f.w / ZONE), Math.max(1, Math.round(f.h / ZONE))]
  const out: Light[] = []
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const [x, y] = [Math.round((i * f.w) / nx), Math.round((j * f.h) / ny)]
    out.push({ x: f.x + x, y: f.y + y, w: Math.round(((i + 1) * f.w) / nx) - x, h: Math.round(((j + 1) * f.h) / ny) - y, seen: -Infinity, k: -1 })
  }
  return out
}
/** Once a second: a part of the floor stays lit for a minute after the last one was near. */
function tendLights(s: OfficeSim): void {
  const key = `${s.state.tier}`
  if (s.lightKey !== key) { s.lightKey = key; s.lights = zones(s) }
  for (const a of s.actors.values()) {
    if (a.where !== 'here' || a.y > DOOR.y) continue
    const t = tileOf(a)
    for (const z of s.lights) if (t.x >= z.x - 1 && t.x < z.x + z.w + 1 && t.y >= z.y - 1 && t.y < z.y + z.h + 1) z.seen = s.t
  }
  for (const z of s.lights) { const to = !on(s) || s.t - z.seen < DARK_AFTER ? 1 : 0; z.k = z.k < 0 || s.still ? to : z.k + Math.max(-0.34, Math.min(0.5, to - z.k)) }
}

/* ---------- All of it ---------- */

/** Every frame. */
export function stepDays(s: OfficeSim): void {
  if (on(s) && (s.rains || s.tracks.length)) for (const a of s.actors.values()) if (a.kind === 'worker' || a.kind === 'you' || a.kind === 'helper') walkWet(s, a)
}
/** Once a second. */
export function tendDays(s: OfficeSim): void {
  s.rains = on(s) && raining(s)
  if (s.tracks.length) s.tracks = s.tracks.filter((p) => s.t - p.at < DRIES)
  tendLights(s)
  tendParty(s)
  s.born = new Set(on(s) ? s.state.workers.filter((w) => birthdayToday(w.id, s.state)).map((w) => w.id) : [])
  if (s.born.size) celebrate(s)
  if (s.parcel && (!on(s) || s.t > s.parcel.at + 30 * 60)) s.parcel = null
}

/** What lies flat on the floor. */
export function drawTracks(g: G, s: OfficeSim): void {
  for (const p of s.tracks) {
    g.fillStyle = `rgba(60,90,120,${(0.34 * (1 - (s.t - p.at) / DRIES)).toFixed(2)})`
    g.fillRect(Math.round(p.x), Math.round(p.y), p.left ? 5 : 3, p.left ? 2 : 4)
  }
}
export function addDays(g: G, s: OfficeSim, list: Drawn[]): void {
  const { party, parcel } = s
  if (party) list.push({ z: (party.at.y + 1) * T - 1, draw: () => drawCake(g, party, s.t, s.still) })
  if (parcel) list.push({ z: parcel.y, draw: () => {
    const r = (x: number, y: number, w: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(parcel.x + x, parcel.y + y, w, h) }
    r(-8, -11, 16, 11, '#3a1c14'); r(-7, -10, 14, 9, '#c49a62'); r(-7, -10, 14, 2, '#eab878'); r(-1, -10, 3, 9, '#e0c48c'); r(-5, -5, 3, 2, '#fff6dc')
  } })
  const t = s.rains ? umbrellaTile(s) : null
  if (!t) return
  let n = 0
  for (const a of s.actors.values()) if (a.kind === 'worker' && a.where === 'here') n++
  n = Math.min(4, Math.ceil(n / 2))
  if (n) list.push({ z: (t.y + 1) * T - 2, draw: () => {
    const [x, y] = [t.x * T, (t.y + 1) * T - 2]
    const r = (dx: number, dy: number, w: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(x + dx, y + dy, w, h) }
    r(0, -1, 16, 3, 'rgba(60,90,120,0.3)')
    for (let i = 0; i < n; i++) { const c = ['#a83f39', '#3f6ea8', '#4f8f4a', '#7d4f94'][i]; r(2 + i * 3, -19, 3, 12, '#3a1c14'); r(3 + i * 3, -18, 1, 11, c); r(2 + i * 3, -22, 1, 3, '#6b3a22'); r(3 + i * 3, -23, 2, 1, '#6b3a22') }
    r(1, -9, 14, 9, '#3a1c14'); r(2, -8, 12, 7, '#9aa3ad'); r(2, -8, 12, 1, '#d5dce3')
  } })
}

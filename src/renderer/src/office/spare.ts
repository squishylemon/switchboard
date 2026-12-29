/**
 * Breaks at a screen: short videos (Blip), streams (Lantern), long videos (Longplay) and a voice channel (Cabin).
 * On a phone or on their own computer, and always in the app's own frame, so nobody takes it for work.
 * It's over the moment somebody has a job: OfficeSim.release puts the screen away.
 */
import type { Placed } from '../../../shared/office'
import { pick, rand } from './chance'
import { SPARE, TALKS } from './lines'
import { TOPS, type Arms } from './people'
import { pals } from './play'
import type { Actor, OfficeSim, Script } from './sim'
import { drawFramed, type SpareApp, type SpareView } from './spareScreens'
import { readFor } from './talk'
import { settleOn, use } from './use'
import { DRINKS } from './work'

export interface Spare { app: SpareApp; on: 'phone' | 'pc' | 'tv'; seed: number; since: number }
/** The voice channel: one for the whole office. */
export interface Cabin { name: string; in: string[]; until: number; alone: number; lines: { who: string; text: string; secs: number }[]; next: number; talks: string | null; close: boolean }

const UP: Record<SpareApp, string> = { shorts: 'On a break: short videos on Blip', stream: 'On a break: a stream on Lantern', video: 'On a break: a video on Longplay', voice: 'On a break: in the voice channel' }
/** Seconds. */
const LONG: Record<SpareApp, [number, number]> = { shorts: [15, 35], stream: [30, 70], video: [30, 75], voice: [40, 100] }

/** How likely a break is one at a screen, among the other things in idle(). No more than a third of those who are free. */
export function spareWeight(s: OfficeSim, a: Actor): number {
  const life = s.state.life ?? 'lively'
  if (life === 'off' || a.kind === 'helper') return 0
  let free = 0
  let on = 0
  for (const m of s.actors.values()) if (m.where === 'here' && !m.working && (m.kind === 'worker' || m.kind === 'manager' || m.kind === 'you')) { free++; if (m.spare) on++ }
  if (on >= Math.max(1, Math.round(free / (life === 'calm' ? 6 : 3)))) return 0
  const t = s.workerOf(a.id)?.traits ?? []
  return (t.includes('gamer') || t.includes('night') ? 2.4 : t.includes('quiet') ? 0.4 : 1.2) * (life === 'calm' ? 0.5 : 1)
}

/** Sit down somewhere with it. False: there's no way. */
function* settle(s: OfficeSim, a: Actor, app: SpareApp, pc: number): Script<Spare['on'] | null> {
  const desk = a.kind === 'worker' ? s.deskOf(a.id) : undefined
  if (desk && app !== 'shorts' && Math.random() < (desk.turn ? pc * 0.5 : pc)) {
    if (!s.seated(a.id)) {
      if (!(yield* s.walk(a, () => s.deskTile(a.id)))) return null
      const p = s.deskOf(a.id)
      if (!p) return null
      s.sitAt(a, p)
    }
    return 'pc'
  }
  const free = (...ids: string[]): Placed[] => s.items(...ids).filter((p) => !s.taken.has(`${p.id}:0`))
  const tv = app === 'video' ? free('tv')[0] : undefined
  const watch = tv && free('sofa', 'armchair', 'beanbag').find((q) => Math.abs(q.x - tv.x) < 5 && q.y > tv.y && q.y - tv.y < 6)
  if (tv && watch && s.claim(a, `${tv.id}:0`) && (yield* settleOn(s, a, watch))) { a.near = tv.id; return 'tv' }
  const soft = free('sofa', 'armchair', 'beanbag', 'pouf')
  if (soft.length && Math.random() < 0.75 && (yield* settleOn(s, a, pick(soft)))) return 'phone'
  const at = s.anywhere()
  if (!at || !(yield* s.walk(a, at))) return null
  a.dir = 'down'
  return 'phone'
}

const POSE: Record<Spare['on'], [Arms, Arms]> = { phone: ['scroll0', 'scroll1'], pc: ['mouse0', 'chin'], tv: ['down', 'chin'] }

export function* spareTime(s: OfficeSim, a: Actor): Script<boolean> {
  const others = pals(s, a).filter((m) => m.kind === 'worker')
  const app: SpareApp = others.length && Math.random() < 0.28 ? 'voice' : pick(['shorts', 'shorts', 'stream', 'video'] as const)
  if (app === 'voice') return yield* inCabin(s, a, others)
  a.up = UP[app]
  const on = yield* settle(s, a, app, 0.6)
  if (!on) return false
  a.spare = { app, on, seed: Math.floor(Math.random() * 1e6), since: s.t }
  a.up = UP[app]
  // Somebody who comes over to talk is worth more than any video.
  a.open = true
  const end = s.t + rand(...LONG[app])
  let remark = s.t + rand(5, 20)
  while (s.t < end) {
    if (s.t > remark) { remark = s.t + rand(16, 40); if (!a.say && Math.random() < 0.5) { s.say(a, pick(SPARE[app]), 2.4); a.face = 'happy' } }
    yield* s.hold(a, 0.5, POSE[on], app === 'shorts' ? 0.6 : 0.3)
  }
  if (app === 'video') s.puff(a, 'heart', 1, 34)
  a.spare = null
  return true
}

/* ---------- The voice channel ---------- */

function* inCabin(s: OfficeSim, a: Actor, others: Actor[]): Script<boolean> {
  let c = s.cabin
  if (!c || c.close) {
    c = s.cabin = { name: pick(SPARE.channels), in: [], until: s.t + rand(...LONG.voice), alone: s.t + 25, lines: [], next: 0, talks: null, close: false }
    // Their phones ring wherever they are.
    for (const m of others.slice(0, pick([1, 2, 2, 3]))) { s.puff(m, 'note', 1, 36); s.run(m, join(s, m, c)) }
  }
  return yield* sit(s, a, c)
}
function* join(s: OfficeSim, m: Actor, c: Cabin): Script { yield* s.hold(m, rand(0.5, 2)); yield* sit(s, m, c) }

function* sit(s: OfficeSim, a: Actor, c: Cabin): Script<boolean> {
  if (c.in.length >= 4) return false
  c.in.push(a.id)
  try {
    a.up = UP.voice
    const on = yield* settle(s, a, 'voice', 0.6)
    if (!on || c.close) return false
    a.spare = { app: 'voice', on, seed: c.name.length, since: s.t }
    a.up = `On a break: in the voice channel “${c.name}”`
    if (Math.random() < 0.4) s.say(a, pick(SPARE.join), 1.8)
    while (!c.close) { a.arms = c.talks === a.id && Math.floor(s.t * 2.6) % 3 === 0 ? 'one' : POSE[on][Math.floor(s.t * 0.4) % 2]; yield }
    a.spare = null
    return true
  } finally { c.in = c.in.filter((id) => id !== a.id) }
}

const PLAIN_TALKS = TALKS.filter((t) => !t.needs && t.turns.every(([, text]) => !/\{/.test(text)))

/** Every frame: whose turn it is to say something, and when it's over. */
export function tendCabin(s: OfficeSim): void {
  const c = s.cabin
  if (!c) return
  const here = c.in.map((id) => s.actors.get(id)!).filter((a) => a?.spare?.app === 'voice')
  if (here.length > 1) c.alone = s.t + 6
  if (s.t > c.alone || s.t > c.until + 30 || (s.t > c.until && !c.lines.length)) {
    c.close = true
    s.cabin = null
    // One call in five goes on without screens.
    if (here.length > 1 && Math.random() < 0.2) { const [a] = here; s.run(a, meetUp(s, a)) }
    return
  }
  if (here.length < 2 || s.t < c.next) return
  const l = c.lines.shift()
  c.talks = null
  if (l) {
    const a = here.find((x) => x.id === l.who)
    if (!a) { c.lines = []; return }
    c.talks = a.id
    s.say(a, l.text, l.secs)
    c.next = s.t + l.secs + 0.3
    return
  }
  c.next = s.t + rand(2, 5)
  if (s.t > c.until || (s.state.life === 'calm' && Math.random() < 0.5)) return
  const a = pick(here)
  const b = pick(here.filter((x) => x !== a))
  c.lines = pick(PLAIN_TALKS).turns.map(([who, text]) => ({ who: (who ? b : a).id, text, secs: readFor(text) }))
}

function* meetUp(s: OfficeSim, a: Actor): Script {
  const free = (...ids: string[]) => s.items(...ids).filter((p) => !s.taken.has(`${p.id}:0`))
  const game = free('pingpong', 'foosball', 'pool')
  const drink = free(...DRINKS)
  const p = game.length ? pick(game) : drink.length ? pick(drink) : null
  if (!p) return
  s.say(a, pick(game.length ? SPARE.game : SPARE.drink), 2.2)
  yield* s.hold(a, 1.4)
  yield* use(s, a, p)
}

/* ---------- How it looks ---------- */

/** What's on it right now. In stillness the picture changes now and then, but nothing moves. */
export function spareView(s: OfficeSim, a: Actor): (SpareView & { app: SpareApp }) | null {
  const { spare } = a
  if (!spare || a.working || s.liveOf(a.id).working) return null
  const age = Math.max(0, s.t - spare.since)
  const view = { app: spare.app, seed: spare.seed + (s.still ? Math.floor(age / 9) : 0), age: age * 1000, still: s.still }
  if (spare.app !== 'voice' || !s.cabin) return view
  const list = s.cabin.in
  return { ...view, people: list.map((id) => TOPS[(s.actors.get(id)?.look.top ?? 0) % TOPS.length].split(' ')[0]), talks: list.indexOf(s.cabin.talks ?? '') }
}

type G = CanvasRenderingContext2D
/** The phone in their hands, held up so that it can be seen. */
export function drawPhone(g: G, s: OfficeSim, a: Actor): void {
  const v = a.spare?.on === 'phone' ? spareView(s, a) : null
  if (!v) return
  const x = Math.round(a.x) + 11
  const y = Math.round(a.y) - (a.sitting ? 35 : 42)
  g.fillStyle = '#3a1c14'; g.fillRect(x + 1, y, 13, 22); g.fillRect(x, y + 1, 15, 20)
  // Two dots lead to their hands
  g.fillRect(x - 2, y + 22, 3, 3); g.fillRect(x - 5, y + 26, 2, 2)
  drawFramed(g, x + 1, y + 1, 13, 20, v.app, v)
}

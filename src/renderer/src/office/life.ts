/** What people do with their day. Each script is moved on frame by frame by the simulation. */
import { isWorkTime, type Placed, type Trait } from '../../../shared/office'
import { admire, mope, starOf } from './awards'
import { bossLife } from './boss'
import { pick, rand } from './chance'
import { AWARDS, BREAK, DAY, OVERTIME } from './lines'
import { nextErrand } from './errands'
import { gardenSpot, useOutside } from './garden'
import { admireSeason, mention } from './festive'
import { stroke } from './pets'
import { invite, pals } from './play'
import type { Actor, OfficeSim, Script } from './sim'
import { driveIn, driveOff } from './street'
import { chat } from './talk'
import { fetchParcel, highFive, parcelFor } from './days'
import { helperLife } from './janitor'
import { notMine, tidyUp } from './mess'
import { spareTime, spareWeight } from './spare'
import { call, filePapers, freeTables, freshAir, leftPapers, refresh, TIRED, use, wander } from './use'
import { familyOf } from '../../../shared/plot'
import { atDesk, DRINKS, FOOD, needOf, sourceOf, work } from './work'

/** Hours that start in the evening have no morning. */
const nightly = (s: OfficeSim): boolean => s.state.hours.from >= 17 * 60 || s.state.hours.from < 4 * 60

/** What somebody says who just came in. */
function hello(s: OfficeSim, overtime: boolean): string {
  if (overtime) return pick(OVERTIME.start)
  const d = new Date()
  const since = (d.getHours() * 60 + d.getMinutes() - s.state.hours.from + 1440) % 1440
  return pick(since > 15 ? DAY.late : nightly(s) ? DAY.arriveLate : DAY.arrive)
}

export function* workerLife(s: OfficeSim, a: Actor): Script {
  if (a.where !== 'here') {
    // In the morning they don't all turn up at once.
    let from = 0
    while (!a.fresh && !a.working) {
      if (a.gone) return
      if (!isWorkTime(s.state, Date.now())) from = 0
      else if (s.t > (from ||= s.t + rand(0, 40))) break
      yield
    }
    const w = s.workerOf(a.id)
    if (!w) return
    yield* driveIn(s, a, w.car)
    if (a.fresh) {
      a.carry = 'box'
      s.say(a, `Hi, I’m ${a.name}!`, 3)
      a.up = 'Moving in'
      if (yield* s.walk(a, () => s.deskTile(a.id))) { a.dir = s.deskOf(a.id)?.turn ? 'down' : 'up'; yield* s.hold(a, 1, 'type0') }
      a.carry = null
      a.fresh = false
      s.puff(a, 'star', 3)
    } else if (!a.working || Math.random() < 0.5) s.say(a, hello(s, !isWorkTime(s.state, Date.now())), 2.8)
  }
  for (;;) {
    yield
    if (a.gone) {
      a.up = 'Leaving'
      a.carry = 'box'
      s.say(a, 'Goodbye!', 3)
      yield* driveOff(s, a)
      return
    }
    if (a.working) { yield* work(s, a); continue }
    const w = s.workerOf(a.id)
    if (!w) continue
    const errand = nextErrand(s, a)
    if (errand) { yield* errand.go(s, a); s.release(a); continue }
    if (leftPapers(s, a)) { yield* filePapers(s, a); s.release(a); continue }
    const late = Date.now() - w.lastWorkAt
    // After a job outside their hours they wait a moment, in case there's another one.
    if (!isWorkTime(s.state, Date.now()) && late > 20_000) {
      a.up = 'Going home'
      s.say(a, pick(late < 180_000 ? OVERTIME.end : DAY.leave), 2.8)
      yield* driveOff(s, a)
      return
    }
    yield* idle(s, a)
  }
}

/** Claude runs the place: at the desk most of the time, and never goes home. */
export function* managerLife(s: OfficeSim, a: Actor): Script {
  for (;;) {
    yield
    if (a.working) { yield* work(s, a); continue }
    // Not while the others are still at what Claude gave them.
    if (!s.scene.busy && leftPapers(s, a)) { yield* filePapers(s, a); s.release(a); continue }
    if (Math.random() < 0.72) { yield* atDesk(s, a, rand(14, 36)); s.release(a) } else yield* idle(s, a)
  }
}

/** What people do when nobody tells them anything else. */
export const lifeOf = (s: OfficeSim, a: Actor): Script | null => (a.kind === 'manager' ? managerLife(s, a) : a.kind === 'worker' ? workerLife(s, a) : a.kind === 'helper' ? helperLife(s, a) : a.kind === 'you' && s.auto ? bossLife(s, a) : null)

/* ---------- Free time ---------- */

interface Feels { hunger: number; thirst: number; energy: number; fun: number; traits: Trait[] }

function feelsOf(s: OfficeSim, a: Actor): Feels {
  const w = s.workerOf(a.id)
  // The boss and the manager never tire, but they like a break too.
  return w ?? { hunger: rand(20, 70), thirst: rand(20, 80), energy: rand(35, 90), fun: rand(30, 90), traits: [] }
}

/** To the kitchen when they can't wait any longer, sometimes with company. */
function* toKitchen(s: OfficeSim, a: Actor): Script<boolean> {
  const need = needOf(s, a)
  if (!need || !sourceOf(s, a, need.what)) return false
  const other = Math.random() < 0.4 ? pals(s, a).find((m) => m.kind === 'worker') : null
  if (other) {
    if (yield* invite(s, a, other, BREAK.invite, ['Sure!', 'Good idea', 'I’ll come along'], 0.8)) s.run(other, along(s, other, need.what))
  } else if (Math.random() < 0.6) s.say(a, pick(need.what === 'cup' ? BREAK.drink : BREAK.eat), 2.2)
  const p = sourceOf(s, a, need.what)
  return !!p && (yield* refresh(s, a, p, need.what))
}

/** Along with somebody to the kitchen: whatever is free there. */
function* along(s: OfficeSim, a: Actor, what: 'food' | 'cup'): Script {
  yield* s.hold(a, 0.8)
  const p = sourceOf(s, a, what) ?? sourceOf(s, a, what === 'cup' ? 'food' : 'cup')
  if (p) yield* refresh(s, a, p, what)
}

/** Pick something to do that fits how they feel and what the office has, and do it. */
export function* idle(s: OfficeSim, a: Actor): Script {
  // What just happened comes first: good news, the post, and something on the floor.
  if (a.proud > s.t && a.kind === 'worker') { yield* highFive(s, a); s.release(a); return }
  if (parcelFor(s, a)) { yield* fetchParcel(s, a); s.release(a); return }
  const mess = notMine(s, a)
  if (mess) { yield* tidyUp(s, a, mess); s.release(a); return }
  const n = feelsOf(s, a)
  const has = (t: Trait) => n.traits.includes(t)
  // Working hours, and nobody has anything to do
  const bored = a.kind === 'worker' && !s.scene.busy
  const options: [number, () => Script<boolean>][] = []
  const add = (weight: number, go: () => Script<boolean>) => { if (weight > 0) options.push([weight, go]) }
  const free = (...ids: string[]) => { const l = s.items(...ids).filter((p) => !s.taken.has(`${p.id}:0`)); return l.length ? pick(l) : null }
  const offer = (weight: number, p: Placed | null) => { if (p) add(weight, () => use(s, a, p)) }
  const need = needOf(s, a)
  if (need) add(need.level > 78 ? 40 : 12, () => toKitchen(s, a))
  offer((n.thirst - 25) / 9, free(...(has('coffee') ? ['coffee', 'coffee'] : has('tea') ? [s.items('teatrolley').length ? 'teatrolley' : 'cooler'] : DRINKS)) ?? free(...DRINKS))
  offer((n.hunger - 40) / 9, free(...FOOD))
  const tables = freeTables(s)
  if (tables.length) offer((n.hunger - 30) / 12, pick(tables))
  offer((72 - n.energy) / 12, free('sofa', 'armchair', 'beanbag', 'massage', 'hammock', 'hammock', 'pouf', 'nappod'))
  if (n.energy < TIRED) { const beds = s.items('hammock').filter((p) => familyOf(p.item) === 'daybed' && !s.taken.has(`${p.id}:0`)); if (beds.length) offer((72 - n.energy) / 6, pick(beds)) }
  offer((85 - n.fun) / 11 + (has('gamer') ? 1 : 0) + (bored ? 1.5 : 0), free('arcade', 'tv', 'jukebox', 'dartboard', 'piano', 'telescope', 'pinball', 'recordplayer', 'railway', 'chess', 'gumball'))
  offer((85 - n.fun) / 14 + (has('sporty') ? 1.5 : 0) + (bored ? 3 : 0), free('pingpong', 'pool', 'foosball'))
  offer(0.9, free('window', 'picture', 'poster', 'whiteboard', 'board', 'aquarium', 'trophies', 'statue', 'globe', 'server', 'fountain', 'printer3d', 'easel', 'fireplace', 'fireplace', 'armour', 'shelf', 'pennants', 'hologram', 'gong', 'tree', 'dino', 'flag', 'balloons', 'worldmap', 'neonart', 'worldclocks', 'mosswall'))
  offer(has('plants') ? 2.4 : 0.6, free('plant', 'palm', 'cactus', 'planter', 'bonsai'))
  offer(has('books') ? 2.4 : 0.6, free('books'))
  add(has('cats') ? 1.8 : 0.5, () => stroke(s, a))
  const pal = pals(s, a)
  if (pal.length) add((has('social') ? 3.4 : has('quiet') ? 0.7 : 1.9) * (n.fun < 50 ? 1.4 : 1), () => chat(s, a, Math.random() < 0.6 ? pal[0] : pick(pal)))
  if (a.kind !== 'you') add(1.4, () => atDesk(s, a, rand(9, 22)))
  add(bored ? 1.6 : 1, () => wander(s, a))
  const booth = free('phonebooth')
  if (booth) offer(0.8, booth)
  else add(0.45, () => call(s, a))
  if (s.scene.dark < 0.5) add(0.5, () => freshAir(s, a))
  if (a.kind === 'worker' && s.items('board').length) {
    const star = starOf(s)
    if (star?.id === a.id) {
      add(0.9, () => admire(s, a))
      if (Math.random() < 0.14) s.say(a, pick(AWARDS.proud), 3)
    } else if (star && !s.workerOf(a.id)?.won && s.t > a.weptAt) add(has('joker') ? 0.4 : 1.2, () => mope(s, a))
  }
  if (s.decor.length) add(1.1, () => admireSeason(s, a))
  add(spareWeight(s, a), () => spareTime(s, a))
  mention(s, a)
  const own = s.smallTalk(a.id)
  if (own && !a.say && Math.random() < 0.12) s.say(a, pick(own.idle), 3)
  if (bored && !a.say && Math.random() < 0.16) s.say(a, pick(DAY.bored), 2.8)
  // One break in four, whatever else there is
  const garden = need && need.level > 78 ? null : gardenSpot(s)
  if (garden) add(options.reduce((sum, o) => sum + o[0], 0) / 3, () => useOutside(s, a, garden))
  let r = Math.random() * options.reduce((sum, o) => sum + o[0], 0)
  const go = options.find((o) => (r -= o[0]) <= 0)?.[1] ?? (() => wander(s, a))
  const ok = yield* go()
  s.release(a)
  a.open = true
  a.up = ''
  yield* s.hold(a, ok ? rand(0.6, 2.4) : 1.2)
}

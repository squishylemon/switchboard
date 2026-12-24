/** What people do with their day. Each script is moved on frame by frame by the simulation. */
import { HOME_MS, ITEM, owed, sizeOf, type CarSpec, type Item, type LookSpec, type Placed, type Trait } from '../../../shared/office'
import type { Doing } from '../../../shared/tools'
import type { Dir } from '../room/art'
import { amountText } from '../room/safe'
import type { Actor, Car, Hit, OfficeSim, Script } from './sim'
import type { Arms } from './people'
import { DOOR, floorOfTier, OUT, RAMP_IN, RAMP_OUT, spot, T, tileOf, WW, type Point } from './world'

type Stand = { x: number; y: number; dir: Dir }
const rand = (a: number, b: number) => a + Math.random() * (b - a)
const pick = <T>(l: readonly T[]): T => l[Math.floor(Math.random() * l.length)]

/* ---------- Coming and going ---------- */

/** Where wheels go: the two sides of the road, the lane in the car park, and a parked car. */
const UPPER = OUT.road + 27
const LOWER = OUT.road + 59
const LANE = OUT.lane + 23
const PARKED = OUT.park + 46

const ride = (id: string, spec: CarSpec, x: number, y: number, dir: Dir): Car => ({ id, spec, x, y, dir, v: 0, moving: false, seq: 0, flash: 0 })
const drop = (s: OfficeSim, c: Car) => { s.cars = s.cars.filter((x) => x !== c) }

function* pause(s: OfficeSim, secs: number): Script {
  const end = s.t + secs
  while (s.t < end) yield
}

function* driveIn(s: OfficeSim, a: Actor, spec: CarSpec): Script {
  a.where = 'car'
  a.up = 'Driving in'
  const x = s.spaceOf(a.id)
  const c = ride(a.id, spec, s.edge(1), UPPER, 'left')
  c.v = 120
  s.cars.push(c)
  yield* s.drive(c, [{ x: RAMP_IN, dir: 'left', max: 170 }, { y: LANE + 8, dir: 'up', max: 75 }, { x, dir: 'right', max: 100 }, { y: PARKED, dir: 'up', max: 45 }])
  c.flash = 0.7
  yield* pause(s, 0.5)
  a.where = 'here'
  a.up = 'Coming in'
  Object.assign(a, spot(Math.floor(x / T), 30))
}

function* driveOff(s: OfficeSim, a: Actor): Script {
  yield* s.walk(a, { x: Math.floor(s.spaceOf(a.id) / T), y: 30 })
  a.where = 'car'
  a.carry = null
  const c = s.cars.find((x) => x.id === a.id)
  if (c) {
    c.flash = 0.7
    a.up = 'Driving home'
    yield* pause(s, 0.6)
    yield* s.drive(c, [{ y: LANE + 8, dir: 'up', max: 32 }, { x: RAMP_OUT, dir: 'right', max: 100 }, { y: LOWER + 8, dir: 'down', max: 70 }, { x: s.edge(1), dir: 'right', max: 170 }])
    drop(s, c)
  }
  a.where = 'home'
}

export function* workerLife(s: OfficeSim, a: Actor): Script {
  if (a.where !== 'here') {
    while (!a.fresh && !a.working) {
      if (a.gone) return
      yield
    }
    const w = s.workerOf(a.id)
    if (!w) return
    yield* driveIn(s, a, w.car)
    if (a.fresh) {
      a.carry = 'box'
      s.say(a, `Hi, I’m ${a.name}!`, 3)
      const p = s.deskOf(a.id)
      a.up = 'Moving in'
      if (p && (yield* s.walk(a, s.chair(p).tile))) { a.dir = p.turn ? 'down' : 'up'; yield* s.hold(a, 1, 'type0') }
      a.carry = null
      a.fresh = false
      s.puff(a, 'star', 3)
    }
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
    if (Date.now() - w.lastWorkAt > HOME_MS) {
      a.up = 'Going home'
      s.say(a, pick(['See you!', 'Bye!', 'Call me if you need me']), 2.6)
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
    if (Math.random() < 0.72) { yield* atDesk(s, a, rand(14, 36)); s.release(a) } else yield* idle(s, a)
  }
}

/** What people do when nobody tells them anything else. */
export const lifeOf = (s: OfficeSim, a: Actor): Script | null => (a.kind === 'manager' ? managerLife(s, a) : a.kind === 'worker' ? workerLife(s, a) : a.kind === 'you' && s.auto ? bossLife(s, a) : null)

/* ---------- Work ---------- */

/** Hands for each kind of work, with little breaks. */
function handsFor(doing: Doing, t: number, seed: number): Arms {
  const k = t + seed * 0.61
  const beat = (rate: number) => Math.floor(k * rate) % 2
  if (doing === 'think') return k % 7 < 5.4 ? (beat(5) ? 'write1' : 'write0') : 'chin'
  if (doing === 'call') return 'phone'
  if (doing === 'read' || doing === 'search' || doing === 'web' || doing === 'look') return k % 9 < 6.5 ? (beat(1.6) ? 'mouse1' : 'mouse0') : 'chin'
  return k % 6 < 5.2 ? (beat(8) ? 'type1' : 'type0') : 'type0'
}

function* work(s: OfficeSim, a: Actor): Script {
  let p = s.deskOf(a.id)
  if (p) {
    const c = s.chair(p)
    if (!a.sitting || Math.abs(a.x - c.x) > 2 || Math.abs(a.y - c.y) > 2) {
      s.standUp(a)
      a.up = 'Hurrying to the desk'
      if (!(yield* s.walk(a, c.tile, true))) Object.assign(a, spot(c.tile.x, c.tile.y))
      if (!a.working) return
      s.sitAt(a, p)
    }
  }
  a.up = ''
  while (a.working) {
    const l = s.liveOf(a.id)
    // Somebody may move the desk while they're at it.
    const q = s.deskOf(a.id)
    if (q && p && a.sitting && (q.x !== p.x || q.y !== p.y || q.turn !== p.turn)) s.sitAt(a, q)
    p = q
    if (l.asking) {
      if (a.sitting) {
        s.standUp(a)
        a.x += 17
        a.stand = null
      }
      a.dir = 'down'
      a.arms = 'one'
      if (!a.say) s.say(a, '', 1.4, 'bang')
    } else {
      if (!a.sitting && p) s.sitAt(a, p)
      a.arms = handsFor(l.doing, s.t, a.seed)
      a.face = 'plain'
    }
    yield
  }
  a.arms = 'down'
  const job = a.kind === 'worker' ? s.state.jobs.findLast((j) => j.worker === a.id) : null
  if (job?.status === 'failed') s.say(a, 'Hmm…', 2.4, 'cross')
  else if (job?.status === 'stopped') s.say(a, 'Okay, stopping', 2)
  else { s.say(a, a.kind === 'manager' ? '' : 'Done!', 2.4, 'check'); yield* s.hold(a, 1.1, 'up') }
  yield* s.hold(a, 1.2)
  s.release(a)
}

/** At their own desk, with nothing to do. */
function* atDesk(s: OfficeSim, a: Actor, secs: number): Script<boolean> {
  const p = s.deskOf(a.id)
  if (!p) return false
  const c = s.chair(p)
  if (!a.sitting) {
    if (!(yield* s.walk(a, c.tile))) return false
    s.sitAt(a, p)
  }
  a.up = pick(['Tidying up the desk', 'Checking the mail', 'Watching a tutorial', 'Doodling', 'Reading the news'])
  a.open = true
  const pose = pick<[Arms, Arms]>([['mouse0', 'mouse1'], ['chin', 'chin'], ['mouse0', 'chin'], ['write0', 'write1']])
  yield* s.hold(a, secs, pose, 0.8)
  return true
}

/* ---------- Free time ---------- */

interface Needs { hunger: number; thirst: number; energy: number; fun: number; traits: Trait[] }

function needsOf(s: OfficeSim, a: Actor): Needs {
  const w = s.workerOf(a.id)
  // The boss and the manager never tire, but they like a break too.
  return w ?? { hunger: rand(20, 70), thirst: rand(20, 80), energy: rand(35, 90), fun: rand(30, 90), traits: [] }
}

const LINES: Partial<Record<Trait, string[]>> = {
  coffee: ['This roast is new!', 'My fourth cup', 'Decaf? No thanks'], tea: ['Kettle’s on!', 'Earl Grey, please'], gamer: ['New high score!', 'One more round?', 'I main support'],
  books: ['Read anything good?', 'The sequel is better'], neat: ['I sorted the cables', 'Who moved my pen?'], messy: ['It’s a system!', 'I’ll tidy up… soon'], plants: ['The fern grew a leaf!', 'Did you water it?'],
  cats: ['The cat sat on my keys', 'Best colleague? The cat'], music: ['I love this song', 'Headphones on, world off'], sporty: ['Race you to the door!', 'I ran here today'], night: ['Mornings are a myth', 'I work best at 2 am'],
  joker: ['It’s not a bug…', 'Knock knock. Race condition', 'I know a UDP joke…'], quiet: ['…', 'Mm-hm'], retro: ['Tapes never lag', 'They don’t build CRTs like that'], minimal: ['I own three things now', 'Less desk, more air'],
  collector: ['I found the rare one!', 'Don’t open the box!'], foodie: ['What’s for lunch?', 'Taco day is the best day'], social: ['How was your weekend?', 'Did you hear?']
}
const ANY = ['How’s the project?', 'Nice weather today', 'Did you try the coffee?', 'Busy day!', 'Is it Friday yet?', 'I like your mousepad', 'What are you working on?']
const REPLY = ['Ha!', 'Really?', 'Same here', 'Tell me more!', 'No way!', 'True', 'Good point', 'I know, right?']
const line = (a: Actor, s: OfficeSim): string => {
  const t = s.workerOf(a.id)?.traits ?? []
  const own = t.flatMap((x) => LINES[x] ?? [])
  return own.length && Math.random() < 0.65 ? pick(own) : pick(ANY)
}

/** Pick something to do that fits how they feel and what the office has, and do it. */
function* idle(s: OfficeSim, a: Actor): Script {
  const n = needsOf(s, a)
  const has = (t: Trait) => n.traits.includes(t)
  const options: [number, () => Script<boolean>][] = []
  const add = (weight: number, go: () => Script<boolean>) => { if (weight > 0) options.push([weight, go]) }
  const free = (...ids: string[]) => { const l = s.items(...ids).filter((p) => !s.taken.has(`${p.id}:0`)); return l.length ? pick(l) : null }
  const offer = (weight: number, p: Placed | null) => { if (p) add(weight, () => use(s, a, p)) }
  offer((n.thirst - 25) / 9, free(...(has('coffee') ? ['coffee', 'coffee'] : has('tea') ? ['cooler'] : ['coffee', 'cooler', 'vending'])) ?? free('coffee', 'cooler', 'vending'))
  offer((n.hunger - 40) / 9, free('fridge', 'vending', 'counter', 'fruit'))
  offer((72 - n.energy) / 12, free('sofa', 'armchair', 'beanbag', 'massage'))
  offer((85 - n.fun) / 11 + (has('gamer') ? 1 : 0), free('arcade', 'tv', 'jukebox', 'dartboard', 'piano', 'telescope'))
  offer((85 - n.fun) / 14 + (has('sporty') ? 1.5 : 0), free('pingpong', 'pool'))
  offer(0.9, free('window', 'picture', 'poster', 'whiteboard', 'board', 'aquarium', 'trophies', 'statue', 'globe', 'server', 'fountain', 'printer3d', 'easel'))
  offer(has('plants') ? 2.4 : 0.6, free('plant', 'palm', 'cactus', 'planter'))
  offer(has('books') ? 2.4 : 0.6, free('books'))
  const papers = s.papersOf(a.id)
  const cabinet = free('cabinet')
  if (cabinet && papers > (has('messy') ? 30 : has('neat') ? 4 : 12) && a.kind !== 'you') add(2.5, () => filePapers(s, a, cabinet))
  add(has('cats') ? 1.8 : 0.5, () => stroke(s, a))
  const pal = [...s.actors.values()].filter((m) => m !== a && m.where === 'here' && m.open && !m.working && !m.mate && (m.kind !== 'you' || s.auto))
  if (pal.length) add((has('social') ? 4 : has('quiet') ? 0.6 : 2) * (n.fun < 50 ? 1.4 : 1), () => chat(s, a, pick(pal)))
  if (a.kind !== 'you') add(1.4, () => atDesk(s, a, rand(9, 22)))
  add(1, () => wander(s, a))
  add(0.45, () => call(s, a))
  if (s.scene.dark < 0.5) add(0.5, () => freshAir(s, a))
  let r = Math.random() * options.reduce((sum, o) => sum + o[0], 0)
  const go = options.find((o) => (r -= o[0]) <= 0)?.[1] ?? (() => wander(s, a))
  const ok = yield* go()
  s.release(a)
  a.open = true
  a.up = ''
  const w = s.workerOf(a.id)
  if (w && Math.random() < 0.25) {
    const moan = w.hunger > 78 ? 'I’m starving' : w.thirst > 80 ? 'So thirsty…' : w.energy < 22 ? 'I need a break' : w.fun < 18 ? 'I’m bored' : ''
    if (moan) s.say(a, moan, 2.2)
  }
  yield* s.hold(a, ok ? rand(0.6, 2.4) : 1.2)
}

/** Walk up to something and face it. */
function* goTo(s: OfficeSim, a: Actor, p: Placed, far = 0): Script<Stand | null> {
  const at = s.beside(p, a, far)
  if (!at || !s.claim(a, `${p.id}:0`) || !s.claim(a, `@${at.x},${at.y}`)) return null
  if (!(yield* s.walk(a, at))) return null
  a.dir = at.dir
  return at
}

const gives = (s: OfficeSim, a: Actor, p: Placed) => { const g = ITEM[p.item].gives; if (g && a.kind === 'worker') s.host.did(a.id, g as NonNullable<Item['gives']>) }

const LOOK: Record<string, [string, string[]]> = {
  window: ['Looking out of the window', ['Nice out there', 'Is that a bird?']], picture: ['Looking at the painting', ['I like the colours', 'Is that a hill?']], poster: ['Looking at the poster', []], whiteboard: ['Thinking at the whiteboard', ['What if…', 'This arrow goes there']],
  board: ['Looking at the job board', ['Who has what?', 'Looks good']], aquarium: ['Watching the fish', ['Hello, fish', 'So calm…']], trophies: ['Admiring the trophies', ['We won that!']], statue: ['Admiring the statue', ['So shiny', 'Is that me?']],
  globe: ['Spinning the globe', ['Where to next?']], server: ['Watching the lights blink', ['Beep boop']], fountain: ['Listening to the water', ['Ahh…']], printer3d: ['Watching the 3D printer', ['Layer by layer…']], telescope: ['Looking through the telescope', ['I see something!']]
}

/** Use whatever it is, the way it's meant to be used. */
export function* use(s: OfficeSim, a: Actor, p: Placed): Script<boolean> {
  switch (p.item) {
    case 'coffee': case 'cooler': return yield* refresh(s, a, p, 'cup')
    case 'vending': return yield* refresh(s, a, p, Math.random() < 0.5 ? 'cup' : 'food')
    case 'fridge': case 'counter': case 'fruit': case 'table': return yield* refresh(s, a, p, 'food')
    case 'sofa': case 'armchair': case 'beanbag': case 'massage': return yield* rest(s, a, p)
    case 'pingpong': case 'pool': return yield* match(s, a, p)
    case 'plant': case 'palm': case 'cactus': case 'planter': {
      if (!(yield* goTo(s, a, p))) return false
      a.up = 'Watering the plants'
      const end = s.t + 3.4
      while (s.t < end) { a.arms = 'pour'; if (Math.random() < 0.3) s.drops({ x: a.x + (a.dir === 'left' ? -13 : a.dir === 'right' ? 13 : 4), y: a.y - 12 }); yield }
      if (a.kind === 'worker') s.host.did(a.id, { calm: 12 })
      return true
    }
    case 'arcade': {
      if (!(yield* goTo(s, a, p))) return false
      a.up = 'Playing at the arcade'
      yield* s.hold(a, rand(9, 18), ['type0', 'type1'], 7)
      if (Math.random() < 0.4) { s.say(a, 'New high score!', 2.2); yield* s.hold(a, 1.2, 'up') } else s.say(a, pick(['Argh!', 'So close…', 'One more?']), 1.8)
      gives(s, a, p)
      return true
    }
    case 'dartboard': {
      if (!(yield* goTo(s, a, p, 2))) return false
      a.up = 'Playing darts'
      const f = floorOfTier(s.state.tier).y * T
      for (let i = 0; i < 5; i++) {
        yield* s.hold(a, 0.8, 'one')
        s.throwAt({ x: a.x + 5, y: a.y - 22 }, { x: p.x * T + 8 + rand(-5, 5), y: f - 27 + rand(-5, 5) }, '#f0c75e')
        yield* s.hold(a, 0.6, 'up')
      }
      s.say(a, pick(['Bullseye!', 'Almost', 'Twenty!']), 1.8)
      gives(s, a, p)
      return true
    }
    case 'jukebox': {
      if (!(yield* goTo(s, a, p))) return false
      a.up = 'Dancing'
      yield* s.hold(a, 1, 'one')
      const end = s.t + rand(8, 14)
      while (s.t < end) {
        const k = Math.floor(s.t * 3.5)
        a.dir = (['down', 'left', 'down', 'right'] as Dir[])[k % 4]
        a.arms = k % 2 ? 'up' : 'one'
        a.face = 'happy'
        if (Math.random() < 0.05) s.puff({ x: p.x * T + 8, y: p.y * T + 8 }, 'note')
        yield
      }
      gives(s, a, p)
      return true
    }
    case 'piano': {
      if (!(yield* goTo(s, a, p))) return false
      a.up = 'Playing the piano'
      const end = s.t + rand(9, 16)
      while (s.t < end) { a.arms = Math.floor(s.t * 5) % 2 ? 'type0' : 'type1'; if (Math.random() < 0.05) s.puff({ x: p.x * T + 16, y: p.y * T + 6 }, 'note'); yield }
      gives(s, a, p)
      return true
    }
    case 'tv': {
      // On something soft in front of it, if there is one
      const seat = s.items('sofa', 'armchair', 'beanbag').filter((q) => Math.abs(q.x - p.x) < 5 && q.y > p.y && q.y - p.y < 6 && !s.taken.has(`${q.id}:0`))[0]
      if (!s.claim(a, `${p.id}:0`)) return false
      if (seat) return yield* rest(s, a, seat, 'Playing on the console', ['type0', 'type1'])
      const at = s.beside(p, a, 1)
      if (!at || !(yield* s.walk(a, at))) return false
      a.dir = at.dir
      a.up = 'Playing on the console'
      yield* s.hold(a, rand(9, 16), ['type0', 'type1'], 5)
      gives(s, a, p)
      return true
    }
    case 'books': {
      if (!(yield* goTo(s, a, p))) return false
      a.up = 'Choosing a book'
      yield* s.hold(a, 1.8, ['one', 'down'], 1)
      s.taken.delete(`${p.id}:0`)
      const seat = s.items('armchair', 'sofa', 'beanbag').find((q) => !s.taken.has(`${q.id}:0`))
      a.arms = 'book'
      if (seat && Math.random() < 0.7) return yield* rest(s, a, seat, 'Reading a book', 'book')
      a.dir = 'down'
      a.up = 'Reading a book'
      a.open = true
      yield* s.hold(a, rand(8, 16), 'book')
      gives(s, a, p)
      return true
    }
    case 'easel': {
      if (!(yield* goTo(s, a, p))) return false
      a.up = 'Painting'
      yield* s.hold(a, rand(7, 13), ['one', 'write1'], 1.6)
      gives(s, a, p)
      return true
    }
    case 'printer': {
      if (!(yield* goTo(s, a, p))) return false
      a.up = 'Printing'
      yield* s.hold(a, 3.4)
      return true
    }
    case 'cattree': return yield* stroke(s, a)
  }
  const [up, lines] = LOOK[p.item] ?? [`Looking at the ${ITEM[p.item].name.toLowerCase()}`, []]
  if (!(yield* goTo(s, a, p))) return false
  a.up = up
  a.open = true
  if (lines.length && Math.random() < 0.6) s.say(a, pick(lines), 2.2)
  yield* s.hold(a, rand(4, 8), p.item === 'whiteboard' ? ['chin', 'one'] : p.item === 'telescope' ? 'one' : ['down', 'chin'], 0.4)
  gives(s, a, p)
  return true
}

/** Get something to eat or drink, find a place, and have it. */
function* refresh(s: OfficeSim, a: Actor, p: Placed, what: 'cup' | 'food'): Script<boolean> {
  if (!(yield* goTo(s, a, p))) return false
  const [up, secs, then] = ({
    coffee: ['Making a coffee', 3.2, 'Having a coffee'], cooler: ['Getting some water', 1.8, 'Having some water'], vending: ['At the vending machine', 1.8, what === 'cup' ? 'Having a soda' : 'Having a snack'],
    fridge: ['Raiding the fridge', 1.6, 'Having a snack'], counter: ['Making a sandwich', 4.2, 'Having a sandwich'], fruit: ['Picking an apple', 1, 'Eating an apple'], table: ['Sitting down to lunch', 0.6, 'Having lunch']
  } as Record<string, [string, number, string]>)[p.item]
  a.up = up
  yield* s.hold(a, secs, p.item === 'counter' ? ['type0', 'type1'] : ['one', 'type0'], p.item === 'counter' ? 5 : 1.4)
  for (const k of [...s.taken.keys()]) if (s.taken.get(k) === a.id) s.taken.delete(k)
  a.arms = what
  a.up = then
  // Somewhere nice: a table, a sofa, or just out of the way
  const seat = s.items('table', 'sofa', 'armchair').filter((q) => !s.taken.has(`${q.id}:0`))
  const go = seat.length && Math.random() < 0.6 ? pick(seat) : null
  let seated = false
  if (go && go.item !== 'table') {
    seated = yield* settleOn(s, a, go)
  } else if (go) {
    const at = s.beside(go, a)
    if (at && s.claim(a, `@${at.x},${at.y}`) && (yield* s.walk(a, at))) a.dir = at.dir
  }
  if (!go || (!seated && go.item !== 'table')) {
    const at = s.anywhere()
    if (at) yield* s.walk(a, at)
    a.dir = 'down'
  }
  a.open = true
  const bite: Arms = what === 'cup' ? 'sip' : 'bite'
  for (let i = 0; i < 4; i++) {
    yield* s.hold(a, rand(1.2, 2.4), what)
    yield* s.hold(a, 0.8, bite)
  }
  gives(s, a, p)
  return true
}

/** Where people sit on soft things: [x, y] from the top-left corner of the tiles, for their feet. */
const SEATS: Record<string, [number, number][]> = { sofa: [[12, 10], [35, 10]], armchair: [[8, 10]], beanbag: [[8, 13]], massage: [[8, 9]] }

function* settleOn(s: OfficeSim, a: Actor, p: Placed): Script<boolean> {
  const seats = SEATS[p.item]
  const slot = seats?.findIndex((_, i) => !s.taken.has(`${p.id}:${i}`)) ?? -1
  if (slot < 0 || !s.claim(a, `${p.id}:${slot}`)) return false
  const at = s.beside(p, a)
  if (!at || !(yield* s.walk(a, at))) return false
  const base = (p.y + sizeOf(p).h) * T
  a.stand = { x: a.x, y: a.y }
  Object.assign(a, { x: p.x * T + seats[slot][0], y: p.y * T + seats[slot][1], z: p.turn ? base - 3 : base + 0.5, dir: p.turn ? 'up' : 'down', sitting: true })
  return true
}

function* rest(s: OfficeSim, a: Actor, p: Placed, up = '', arms: Arms | [Arms, Arms] | null = null): Script<boolean> {
  if (!(yield* settleOn(s, a, p))) return false
  a.up = up || (p.item === 'massage' ? 'Getting a massage' : 'Taking it easy')
  a.open = !up
  const pose = arms ?? pick<Arms | [Arms, Arms]>(['down', 'phone', 'book', ['down', 'chin'], 'cup'])
  // The player stays until they move.
  const secs = a.kind === 'you' && !s.auto ? 1e9 : rand(12, 26)
  const end = s.t + secs
  let snooze = s.t + 6
  while (s.t < end) {
    if (!up && pose === 'down' && s.t > snooze) { s.puff(a, 'zzz', 1, 26); snooze = s.t + 3; a.face = 'blink' }
    yield* s.hold(a, Math.min(1, end - s.t), pose, up ? 5 : 0.6)
  }
  a.face = 'plain'
  gives(s, a, p)
  return true
}

function* wander(s: OfficeSim, a: Actor): Script<boolean> {
  const at = s.anywhere()
  if (!at) return false
  a.up = 'Wandering about'
  if (!(yield* s.walk(a, at))) return false
  a.open = true
  for (const d of [pick<Dir>(['left', 'right', 'down']), 'down'] as Dir[]) { a.dir = d; yield* s.hold(a, rand(1, 2.6), pick<Arms>(['down', 'down', 'chin'])) }
  return true
}

function* call(s: OfficeSim, a: Actor): Script<boolean> {
  a.up = 'On the phone'
  a.dir = 'down'
  s.say(a, pick(['Hello?', 'Hi Mum', 'Yes… yes… no', 'I’ll call you back']), 2.4)
  for (let i = 0; i < 3; i++) { a.dir = pick<Dir>(['left', 'right', 'down']); yield* s.hold(a, rand(1.5, 3), 'phone') }
  return true
}

function* freshAir(s: OfficeSim, a: Actor): Script<boolean> {
  a.up = 'Getting some fresh air'
  const at = pick([{ x: 25, y: 30 }, { x: 34, y: 30 }, { x: 53, y: 26 }, { x: 57, y: 24 }, { x: 10, y: 22 }, { x: 37, y: 30 }])
  if (!(yield* s.walk(a, at))) return false
  a.dir = pick<Dir>(['down', 'left', 'right'])
  a.open = true
  yield* s.hold(a, rand(4, 9), ['down', 'chin'], 0.3)
  if (a.kind === 'worker') s.host.did(a.id, { calm: 20, rest: 10 })
  return true
}

/** Papers from the desk into the filing cabinet. The report keeps them. */
function* filePapers(s: OfficeSim, a: Actor, cabinet: Placed): Script<boolean> {
  const p = s.deskOf(a.id)
  if (!p || !(yield* s.walk(a, s.chair(p).tile))) return false
  a.up = 'Filing the papers'
  a.dir = p.turn ? 'down' : 'up'
  yield* s.hold(a, 1, 'type0')
  a.carry = 'papers'
  if (!(yield* goTo(s, a, cabinet))) return false
  yield* s.hold(a, 1.4, 'one')
  a.carry = null
  s.host.file(a.id)
  return true
}

function* stroke(s: OfficeSim, a: Actor): Script<boolean> {
  const c = s.cat
  const at = s.next(c, a)
  if (!at) return false
  a.up = 'Going to see the cat'
  if (!(yield* s.walk(a, at)) || Math.hypot(c.x - a.x, c.y - a.y) > 30) return false
  a.dir = c.x < a.x ? 'left' : 'right'
  a.up = 'Petting the cat'
  c.love = s.t + 3.5
  if (Math.random() < 0.6) s.say(a, pick(['Who’s a good cat?', 'Hello, you', 'Prrr!']), 2.2)
  yield* s.hold(a, 3, ['one', 'type0'], 2)
  if (a.kind === 'worker') s.host.did(a.id, { fun: 14, calm: 8 })
  return true
}

/* ---------- Together ---------- */

/** The other one walks to their place and stays until the first one is through. */
function* join(s: OfficeSim, m: Actor, a: Actor, at: Stand, up: string): Script {
  if (!(yield* s.walk(m, at))) return
  m.dir = at.dir
  m.up = up
  while (m.mate === a.id && a.mate === m.id) yield
}

/** Do something with somebody for a while; false when it didn't come to it. */
function* together(s: OfficeSim, a: Actor, m: Actor, A: Stand, B: Stand, up: string, secs: number, act: (t: number) => void): Script<boolean> {
  s.claim(a, `@${A.x},${A.y}`)
  s.run(m, join(s, m, a, B, up))
  m.mate = a.id
  a.mate = m.id
  a.up = up
  if (!(yield* s.walk(a, A))) return false
  a.dir = A.dir
  const b = spot(B.x, B.y)
  const late = s.t + 14
  while (Math.hypot(m.x - b.x, m.y - b.y) > 1 || m.moving) {
    if (m.mate !== a.id || s.t > late) return false
    yield
  }
  const from = s.t
  while (s.t < from + secs && m.mate === a.id) { act(s.t - from); yield }
  return s.t - from > secs / 2
}

function* chat(s: OfficeSim, a: Actor, m: Actor): Script<boolean> {
  // Somebody at a desk gets up and stands next to the chair.
  const here = (m.sitting && s.next(m.stand ?? m, m)) || tileOf(m.stand ?? m)
  const at = s.next(spot(here.x, here.y), a)
  if (!at) return false
  const flip: Record<Dir, Dir> = { left: 'right', right: 'left', up: 'down', down: 'up' }
  let turn = -1
  const n = 4 + Math.floor(Math.random() * 3)
  const ok = yield* together(s, a, m, at, { ...here, dir: flip[at.dir] }, 'Chatting', n * 2.3, (t) => {
    const k = Math.floor(t / 2.3)
    if (k !== turn) {
      turn = k
      const who = k % 2 ? m : a
      s.say(who, k === 0 || (k > 1 && Math.random() < 0.4) ? line(who, s) : pick(REPLY), 2.1)
      if (Math.random() < 0.3) (k % 2 ? a : m).face = 'happy'
    }
    const speaker = turn % 2 ? m : a
    speaker.arms = Math.floor(t * 2.6) % 3 ? 'down' : 'one'
    ;(speaker === a ? m : a).arms = 'down'
  })
  if (ok) for (const x of [a, m]) if (x.kind === 'worker') s.host.did(x.id, { chat: 32 })
  return ok
}

/** Ping-pong or pool, against somebody if anybody has time. */
function* match(s: OfficeSim, a: Actor, p: Placed): Script<boolean> {
  if (!s.claim(a, `${p.id}:0`)) return false
  const side = (x: number, dir: Dir): Stand | null => [0, 1].map((dy) => ({ x, y: p.y + dy, dir })).find((q) => s.isFree(q.x, q.y)) ?? null
  const A = side(p.x - 1, 'right')
  const B = side(p.x + 4, 'left')
  const m = [...s.actors.values()].find((x) => x !== a && x.where === 'here' && x.open && !x.working && !x.mate && x.kind !== 'manager' && (x.kind !== 'you' || s.auto))
  const pong = p.item === 'pingpong'
  const up = pong ? 'Playing ping-pong' : 'Playing pool'
  const y = p.y * T + 8
  if (A && B && m) {
    let hit = -1
    const ok = yield* together(s, a, m, A, B, up, rand(12, 20), (t) => {
      const k = Math.floor(t / 0.62)
      for (const [who, mine] of [[a, 0], [m, 1]] as const) who.arms = pong ? (k % 2 === mine ? 'hit1' : 'hit0') : k % 6 < 3 === (mine === 0) ? (Math.floor(t * 3) % 2 ? 'mouse1' : 'mouse0') : 'chin'
      if (k === hit) return
      hit = k
      const l = { x: p.x * T - 1, y }
      const r = { x: (p.x + 4) * T + 1, y }
      if (pong) s.throwAt(k % 2 ? r : l, k % 2 ? l : r, '#ffffff', 0.6, 13)
    })
    if (!ok) return false
    const win = Math.random() < 0.5 ? a : m
    s.say(win, pick(['I win!', 'Good game!', 'Eleven to nine!']), 2)
    win.face = 'happy'
    for (const x of [a, m]) if (x.kind === 'worker') s.host.did(x.id, ITEM[p.item].gives as NonNullable<Item['gives']>)
    yield* s.hold(a, 1.2, win === a ? 'up' : 'down')
    return true
  }
  const at = A ?? B
  if (!at || !(yield* s.walk(a, at))) return false
  a.dir = at.dir
  a.up = up
  yield* s.hold(a, rand(7, 12), pong ? ['hit0', 'hit1'] : ['mouse0', 'mouse1'], 1.6)
  if (a.kind === 'worker') s.host.did(a.id, { fun: 25 })
  return true
}

/* ---------- The player ---------- */

const due = (s: OfficeSim): boolean => Date.now() >= s.state.payday.next && owed(s.state) - s.state.loan > 1000

/** On auto: carries in deliveries, hands out the pay, and wanders about in between. */
export function* bossLife(s: OfficeSim, a: Actor): Script {
  for (;;) {
    yield
    if (s.atDoor > 0) { yield* bringIn(s, a); s.release(a); continue }
    if (due(s)) { yield* payRound(s, a); s.release(a); continue }
    const busy = [...s.actors.values()].filter((m) => (m.kind === 'worker' || m.kind === 'manager') && m.where === 'here' && m.working && m.sitting)
    if (busy.length && Math.random() < 0.35) { yield* visit(s, a, pick(busy)); s.release(a); continue }
    yield* idle(s, a)
  }
}

/** Look over somebody's shoulder. */
function* visit(s: OfficeSim, a: Actor, m: Actor): Script {
  const at = s.next(m.stand ?? m, a)
  if (!at || !(yield* s.walk(a, at))) return
  a.dir = m.x < a.x ? 'left' : 'right'
  a.up = `Watching ${m.name} work`
  if (Math.random() < 0.7) s.say(a, pick(['How’s it going?', 'Interesting…', 'Oh, what’s that?', 'Hm!', 'Don’t mind me']), 2.2)
  yield* s.hold(a, rand(4, 8), ['down', 'chin'], 0.4)
}

/** Sacks from the door into the safe. */
function* bringIn(s: OfficeSim, a: Actor): Script {
  a.up = 'Carrying in the tokens'
  if (!(yield* s.walk(a, { x: 31, y: 29 }))) { s.atDoor = 0; s.host.collect(); return }
  a.dir = 'up'
  yield* s.hold(a, 0.5, 'type0')
  a.carry = 'sack'
  s.atDoor = 0
  yield* putAway(s, a)
}

function* putAway(s: OfficeSim, a: Actor): Script {
  const safe = s.safe()
  const at = safe && s.beside(safe.p, a, s.pile)
  if (!safe || !at || !(yield* s.walk(a, at))) { a.carry = null; s.host.collect(); return }
  a.dir = 'up'
  s.safeDoor = 2
  yield* s.hold(a, 0.4, 'type0')
  a.carry = null
  s.coins({ x: a.x, y: a.y - 14 }, safe.mouth, 12)
  s.host.collect()
  yield* s.hold(a, 1.2, 'one')
  s.safeDoor = 0
}

/** Bills first, then an envelope for everybody. Whoever is at home finds theirs on the desk. */
export function* payRound(s: OfficeSim, a: Actor): Script {
  a.up = 'Payday'
  const safe = s.safe()
  const at = safe && s.beside(safe.p, a, s.pile)
  if (safe && at) yield* s.walk(a, at)
  a.dir = 'up'
  s.safeDoor = 2
  yield* s.hold(a, 0.7, 'one')
  const bills = s.state.overhead + s.state.rent
  if (safe && bills > 1000) { s.coins(safe.mouth, { x: safe.mouth.x + 30, y: safe.mouth.y - 60 }, 8); s.note({ x: safe.mouth.x + 26, y: safe.mouth.y - 30 }, `Bills ${amountText(-bills)}`, '#ffb0a0') }
  s.host.bills()
  a.carry = 'wages'
  yield* s.hold(a, 0.8)
  s.safeDoor = 0
  const left = s.state.workers.filter((w) => w.owed > 0).map((w) => w.id)
  while (left.length) {
    // Whoever is closest comes next.
    const place = (id: string): Point => { const m = s.actors.get(id); const d = s.deskOf(id); return m?.where === 'here' ? m.stand ?? m : d ? spot(d.x + 1, d.y + 1) : a }
    left.sort((x, y) => Math.hypot(place(x).x - a.x, place(x).y - a.y) - Math.hypot(place(y).x - a.x, place(y).y - a.y))
    const id = left.shift()!
    for (let tries = 0; tries < 3; tries++) {
      const to = place(id)
      const next = to === a ? null : s.next(to, a)
      if (!next || !(yield* s.walk(a, next))) break
      if (Math.hypot(place(id).x - a.x, place(id).y - a.y) < 44) { a.dir = next.dir; break }
    }
    const w = s.workerOf(id)
    if (!w || w.owed <= 0) continue
    a.up = `Paying ${w.name}`
    yield* s.hold(a, 0.35, 'one')
    s.handPay(a, w)
    yield* s.hold(a, 0.9, 'one')
  }
  a.carry = null
  a.up = ''
}

/** Who has it to themselves right now. Some things have more than one seat. */
const holder = (s: OfficeSim, a: Actor, p: Placed): Actor | undefined => {
  const by = (SEATS[p.item] ?? [0]).map((_, i) => s.taken.get(`${p.id}:${i}`))
  return by.every((id) => id && id !== a.id) ? s.actors.get(by[0]!) : undefined
}

/** The player uses something. Whoever is only on their way to it does something else; whoever is at it may finish. */
function* myTurn(s: OfficeSim, a: Actor, p: Placed): Script {
  let until = 0
  for (let m = holder(s, a, p); m; m = holder(s, a, p)) {
    if (m.moving) { s.run(m, lifeOf(s, m)); break }
    if (!until) {
      const at = s.next(m.stand ?? m, a)
      if (at && (yield* s.walk(a, at, true))) a.dir = at.dir
      until = s.t + 40
      if (holder(s, a, p) !== m) continue
      s.say(a, pick(['After you!', 'No rush', 'I’ll wait']), 2)
    }
    if (s.t > until) { s.say(a, 'I’ll come back later', 2.4); return }
    a.up = `Waiting for ${m.name}`
    yield* s.hold(a, 0.3)
  }
  if (!(yield* use(s, a, p)) && !['pingpong', 'pool', 'cattree'].includes(p.item)) s.say(a, 'I can’t get there', 2.4)
}

/** The player was told to use something. `had`: what they carried when they were told. */
export function* orderTo(s: OfficeSim, a: Actor, hit: Hit, had: Actor['carry'] = null): Script {
  if (hit.kind === 'sacks') {
    if (!(yield* s.walk(a, { x: 31, y: 29 }, true))) return
    a.dir = 'up'
    if (s.atDoor <= 0) return
    yield* s.hold(a, 0.35, 'type0')
    a.carry = 'sack'
    s.atDoor = 0
    s.say(a, 'To the safe!', 1.6)
    return
  }
  if (hit.kind === 'cat') { yield* stroke(s, a); return }
  if (hit.kind === 'car') { yield* s.walk(a, { x: Math.floor(s.spaceOf(hit.id) / T), y: 30 }, true); a.dir = 'down'; return }
  if (hit.kind === 'person' || hit.kind === 'papers') {
    const m = s.actors.get(hit.id)
    if (m?.where !== 'here' || m === a) return
    const at = s.next(m.stand ?? m, a)
    if (!at) return
    yield* s.walk(a, at, true)
    a.dir = m.x < a.x - 4 ? 'left' : m.x > a.x + 4 ? 'right' : m.y < a.y ? 'up' : 'down'
    const w = s.workerOf(m.id)
    if (had === 'wages' && w && w.owed > 0) s.handPay(a, w)
    return
  }
  const p = s.state.items.find((x) => x.id === hit.id)
  if (!p) return
  if (p.item === 'safe') {
    if (had === 'sack') { yield* putAway(s, a); return }
    const at = s.beside(p, a, s.pile)
    if (!at || !(yield* s.walk(a, at, true))) return
    a.dir = 'up'
    s.safeDoor = 2
    yield* s.hold(a, 0.6, 'one')
    if (had === 'wages') a.carry = null
    else if (owed(s.state) - s.state.loan > 1000) { s.host.bills(); a.carry = 'wages'; s.say(a, 'Payday!', 1.8) }
    yield* s.hold(a, 0.6)
    s.safeDoor = 0
    return
  }
  if (p.item === 'desk' || p.item === 'manager' || p.item === 'board' || p.item === 'cabinet') {
    const at = p.item === 'board' || p.item === 'cabinet' ? s.beside(p, a) : s.next(spot(p.x + 1, p.y + 1), a)
    if (at && (yield* s.walk(a, at, true))) a.dir = at.dir
    return
  }
  yield* myTurn(s, a, p)
}

/* ---------- The street ---------- */

const COURIER: LookSpec = { hair: 4, style: 'short', skin: 3, outfit: 'overalls', top: 5, pants: 4, hat: 'cap', hatColor: 2, glasses: false, beard: true }

/** The plan's tokens arrive by van: the courier leaves them by the door. */
export function* courierRun(s: OfficeSim): Script {
  if (s.still) { s.atDoor = s.state.delivery; return }
  const c = ride('van', { kind: 'van', color: 2, extra: 'stripes' }, s.edge(1), UPPER, 'left')
  c.v = 120
  s.cars.push(c)
  yield* s.drive(c, [{ x: RAMP_IN, dir: 'left', max: 160 }, { y: LANE + 16, dir: 'up', max: 70 }, { x: DOOR.x - 58, dir: 'right', max: 95 }])
  yield* pause(s, 0.6)
  const a = s.visitor(COURIER)
  Object.assign(a, spot(28, 34), { where: 'here', carry: 'sack', up: 'Delivering tokens' })
  yield* s.walk(a, { x: 31, y: 29 })
  a.dir = 'up'
  yield* s.hold(a, 0.5, 'type0')
  a.carry = null
  const n = s.state.delivery
  s.note({ x: DOOR.x + 34, y: DOOR.y - 6 }, `+${amountText(n)}`)
  s.atDoor = n
  if (Math.random() < 0.6) s.say(a, pick(['Delivery!', 'Sign here… kidding', 'Heavy ones today']), 2.2)
  yield* s.hold(a, 0.8, 'one')
  yield* s.walk(a, { x: 28, y: 34 })
  s.actors.delete(a.id)
  yield* pause(s, 0.6)
  yield* s.drive(c, [{ x: RAMP_OUT, dir: 'right', max: 100 }, { y: LOWER + 8, dir: 'down', max: 70 }, { x: s.edge(1), dir: 'right', max: 170 }])
  drop(s, c)
}

function* passing(s: OfficeSim): Script {
  const left = Math.random() < 0.5
  const kinds = ['hatch', 'sedan', 'van', 'pickup', 'sport', 'beetle'] as const
  const c = ride(`street${++s.seq}`, { kind: pick(kinds), color: Math.floor(rand(0, 9)), extra: pick(['none', 'none', 'none', 'stripes', 'rack', 'taxi'] as const) }, s.edge(left ? 1 : -1), left ? UPPER : LOWER, left ? 'left' : 'right')
  c.v = 140
  s.cars.push(c)
  yield* s.drive(c, [{ x: left ? -(s.edge(1) - WW) : s.edge(1), dir: c.dir, max: rand(140, 190) }])
  drop(s, c)
}

/** Cars passing by, and a delivery every few minutes. */
export function* traffic(s: OfficeSim): Script {
  let next = s.t + 5
  let van = s.t + 24
  for (;;) {
    yield
    if (s.t > next) {
      next = s.t + rand(9, 34)
      if (!s.still) s.street(passing(s))
    }
    if (s.t > van) {
      van = s.t + rand(170, 260)
      if (s.state.delivery > 1000 && !s.atDoor) s.street(courierRun(s))
    }
  }
}

/* ---------- The cat ---------- */

export function* catLife(s: OfficeSim): Script {
  const c = s.cat
  const sit = function* (secs: number): Script {
    const end = s.t + secs
    while (s.t < end) {
      if (c.love > s.t) { if (Math.random() < 0.06) s.puff(c, 'heart', 1, 12); c.pose = 'sit' }
      yield
    }
  }
  for (;;) {
    yield
    c.z = null
    const nap = Math.random() < 0.35 ? s.items('cattree', 'sofa', 'rug', 'carpet', 'beanbag', 'armchair').filter((p) => !s.taken.has(`${p.id}:0`)) : []
    const p = nap.length ? pick(nap) : null
    if (p) {
      const flat = p.item === 'rug' || p.item === 'carpet'
      const at = flat ? { x: p.x + 2, y: p.y + 1 } : { x: p.x, y: p.y + 1 }
      if (!s.isFree(at.x, at.y) || !(yield* s.walk(c, at))) continue
      const from = { x: c.x, y: c.y }
      if (!flat) {
        const base = (p.y + 1) * T
        Object.assign(c, { x: p.x * T + (p.item === 'sofa' ? 24 : 8), y: p.y * T + (p.item === 'cattree' ? -12 : p.item === 'beanbag' ? 6 : 8), z: base + 0.4 })
      }
      yield* sit(1.5)
      c.pose = 'sleep'
      const end = s.t + rand(16, 45)
      while (s.t < end && c.love < s.t && !s.taken.has(`${p.id}:0`)) { if (Math.random() < 0.004) s.puff(c, 'zzz', 1, 10); yield }
      c.pose = 'sit'
      yield* sit(1)
      if (!flat) Object.assign(c, from, { z: null })
      continue
    }
    const at = s.anywhere()
    if (at) yield* s.walk(c, at)
    c.pose = 'sit'
    yield* sit(rand(3, 11))
  }
}

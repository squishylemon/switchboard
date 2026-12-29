/** Using what stands in the office, the way it's meant to be used. */
import { DRAWER_FULL, drawerHas, ITEM, NOTES, type Item, type Placed } from '../../../shared/office'
import { actOf, familyOf, placeOf } from '../../../shared/plot'
import type { Dir } from '../room/art'
import { turnTo } from './board'
import { pick, rand, type Stand } from './chance'
import { useOutside } from './garden'
import { BOARD } from './lines'
import { windowLine } from './outdoors'
import type { Arms } from './people'
import { stroke } from './pets'
import { leftovers, slips, spill } from './mess'
import { match } from './play'
import type { Actor, OfficeSim, Script } from './sim'
import { floorOfTier, seatsOf, T } from './world'

/** Walk up to something and face it. */
export function* goTo(s: OfficeSim, a: Actor, p: Placed, far = 0, run = false): Script<Stand | null> {
  if (!s.claim(a, `${p.id}:0`)) return null
  const at = yield* s.walkUp(a, placeAt(s, a, p, far), run)
  if (at) a.near = p.id
  return at
}

/** The place to stand at something, wherever it is by then. The tile is theirs until they walk to another. */
export function placeAt(s: OfficeSim, a: Actor, p: Placed, far = 0): () => Stand | null {
  let key = ''
  return () => {
    if (key) s.taken.delete(key)
    const q = s.item(p.id)
    const at = q ? s.beside(q, a, far) : null
    key = at ? `@${at.x},${at.y}` : ''
    return at && s.claim(a, key) ? at : null
  }
}

/** They're through with whatever they had to themselves. */
export function letGo(s: OfficeSim, a: Actor): void {
  for (const [k, who] of s.taken) if (who === a.id) s.taken.delete(k)
}

export const gives = (s: OfficeSim, a: Actor, p: Placed) => { const g = ITEM[p.item].gives; if (g && a.kind === 'worker') s.host.did(a.id, g as NonNullable<Item['gives']>) }

const LOOK: Record<string, [string, string[]]> = {
  // From the catalogue, where they're used like something else but aren't it
  terrarium: ['Looking into the terrarium', ['Is something moving in there?', 'So green…']], orrery: ['Watching the planets turn', ['Which one is ours?', 'Round and round…']], heater: ['Warming up', ['So cosy…', 'I could stay here all day']],
  puppets: ['Watching the puppets', ['He’s behind you!', 'Encore!']], boardgames: ['Looking through the board games', ['One quick round?', 'Who has the dice?']], cardtable: ['Playing cards', ['Any sevens?', 'I’m out!']],
  toybox: ['Rummaging in the toy box', ['I had one of these!', 'Finders keepers']],
  roundtable: ['Sitting something out at the round table', []],
  window: ['Looking out of the window', ['Nice out there', 'Is that a bird?']], picture: ['Looking at the painting', ['I like the colours', 'Is that a hill?']], poster: ['Looking at the poster', []], whiteboard: ['Thinking at the whiteboard', ['What if…', 'This arrow goes there']],
  aquarium: ['Watching the fish', ['Hello, fish', 'So calm…']], trophies: ['Admiring the trophies', ['We won that!']], statue: ['Admiring the statue', ['So shiny', 'Is that me?']],
  globe: ['Spinning the globe', ['Where to next?']], server: ['Watching the lights blink', ['Beep boop']], fountain: ['Listening to the water', ['Ahh…']], fireplace: ['Warming up at the fire', ['So cosy…', 'Who put another log on?', 'I could stay here all day']], armour: ['Looking at the suit of armour', ['At ease!', 'Is somebody in there?', 'He never blinks']], shelf: ['Looking at the shelf', []], pennants: ['Looking at the pennants', ['Is it somebody’s birthday?']],
  hologram: ['Studying the hologram', ['What does it do?', 'It’s so blue']], gong: ['Ringing the gong', ['Gooong!', 'Job done!']], chess: ['Thinking about a chess move', ['Knight to… hm', 'Check!']],
  railway: ['Watching the trains', ['All aboard!', 'Mind the gap!']], tree: ['Looking up at the tree', ['It has grown!', 'Who waters all this?']], dino: ['Admiring the dinosaur', ['Those teeth!', 'Rawr!']], flag: ['Looking at the flag', ['Whose flag is it?']], balloons: ['Looking at the balloons', ['Is it a party?', 'What are we celebrating?']],
  worldmap: ['Looking at the map', ['I’ve been there!', 'It’s a big place']], neonart: ['Looking at the neon shape', ['So bright…', 'Is it humming?']], worldclocks: ['Checking the world clocks', ['Is anybody up over there?', 'It’s lunchtime somewhere']], mosswall: ['Looking at the moss wall', ['So soft…', 'Is it real?']],
  printer3d: ['Looking at the 3D printer', ['What could I print?', 'It smells of toast']], telescope: ['Looking through the telescope', ['I see something!']]
}

/** Use whatever it is, the way it's meant to be used. */
export function* use(s: OfficeSim, a: Actor, p: Placed): Script<boolean> {
  if (placeOf(p.item)) return yield* useOutside(s, a, p)
  // Nothing in a toy box can be eaten.
  switch (familyOf(p.item) === 'toybox' ? '' : actOf(p.item)) {
    case 'coffee': case 'cooler': case 'teatrolley': return yield* refresh(s, a, p, 'cup')
    case 'vending': return yield* refresh(s, a, p, Math.random() < 0.5 ? 'cup' : 'food')
    case 'fridge': case 'counter': case 'fruit': case 'table': case 'popcorn': case 'snackbar': case 'pizzaoven': case 'icecream': case 'gumball': return yield* refresh(s, a, p, 'food')
    case 'sofa': case 'armchair': case 'beanbag': case 'massage': case 'hammock': case 'pouf': case 'nappod':
      return yield* familyOf(p.item) === 'daybed' && (a.kind === 'you' || (s.workerOf(a.id)?.energy ?? 100) < TIRED) ? lieDown(s, a, p) : rest(s, a, p)
    case 'pingpong': case 'pool': case 'foosball': return yield* match(s, a, p)
    case 'plant': case 'palm': case 'cactus': case 'planter': case 'bonsai': {
      if (!(yield* goTo(s, a, p))) return false
      a.up = 'Watering the plants'
      const end = s.t + 3.4
      while (s.t < end) { a.arms = 'pour'; if (Math.random() < 0.3) s.drops({ x: a.x + (a.dir === 'left' ? -13 : a.dir === 'right' ? 13 : 4), y: a.y - 12 }); yield }
      if (a.kind === 'worker') s.host.did(a.id, { calm: 12 })
      return true
    }
    case 'phonebooth': return yield* inBooth(s, a, p)
    case 'arcade': case 'pinball': {
      if (!(yield* goTo(s, a, p))) return false
      a.up = p.item === 'arcade' ? 'Playing at the arcade' : 'Playing pinball'
      yield* s.hold(a, rand(9, 18), ['type0', 'type1'], 7)
      if (Math.random() < 0.4) { s.say(a, 'New high score!', 2.2); yield* s.hold(a, 1.2, 'up') } else s.say(a, pick(['Argh!', 'So close…', 'One more?']), 1.8)
      gives(s, a, p)
      return true
    }
    case 'dartboard': {
      if (!(yield* goTo(s, a, p, 2))) return false
      a.up = 'Playing darts'
      const f = floorOfTier(s.state.tier).y * T
      const x = (s.item(p.id) ?? p).x * T
      for (let i = 0; i < 5; i++) {
        yield* s.hold(a, 0.8, 'one')
        s.throwAt({ x: a.x + 5, y: a.y - 22 }, { x: x + 8 + rand(-5, 5), y: f - 27 + rand(-5, 5) }, '#f0c75e')
        yield* s.hold(a, 0.6, 'up')
      }
      s.say(a, pick(['Bullseye!', 'Almost', 'Twenty!']), 1.8)
      gives(s, a, p)
      return true
    }
    case 'jukebox': case 'recordplayer': {
      const drums = familyOf(p.item) === 'drums'
      if (!(yield* (drums ? settleOn(s, a, p) : goTo(s, a, p)))) return false
      p = s.item(p.id) ?? p
      const plays = ({ drums: 'Playing the drums', guitar: 'Playing the guitar' } as Record<string, string>)[familyOf(p.item)]
      a.up = plays ?? 'Dancing'
      yield* s.hold(a, 1, 'one')
      if (plays && !drums) { a.carry = 'guitar'; a.dir = 'down' }
      const end = s.t + rand(8, 14)
      while (s.t < end) {
        const k = Math.floor(s.t * 3.5)
        if (!plays) a.dir = (['down', 'left', 'down', 'right'] as Dir[])[k % 4]
        a.arms = drums ? (k % 2 ? 'one' : 'type0') : plays ? (k % 2 ? 'type0' : 'type1') : k % 2 ? 'up' : 'one'
        a.face = 'happy'
        if (Math.random() < 0.05) s.puff({ x: p.x * T + 8, y: p.y * T + 8 }, 'note')
        yield
      }
      if (a.carry === 'guitar') a.carry = null
      gives(s, a, p)
      return true
    }
    case 'piano': {
      if (!(yield* goTo(s, a, p))) return false
      p = s.item(p.id) ?? p
      a.up = p.item === 'piano' ? 'Playing the piano' : 'Playing the organ'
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
      if (!(yield* s.walkUp(a, placeAt(s, a, p, 1)))) return false
      a.near = p.id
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
      a.up = p.item === 'easel' ? 'Painting' : 'Drawing'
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
    case 'board': {
      if (!(yield* goTo(s, a, p))) return false
      const awards = !!s.board.pinned && Math.random() < 0.4
      a.up = awards ? 'Looking at the awards' : 'Looking at the job board'
      if (p.id === s.items('board')[0]?.id) yield* turnTo(s, a, awards ? 'awards' : 'jobs')
      a.open = true
      if (!awards && !a.say && Math.random() < 0.6) s.say(a, s.scene.busy ? pick(['Who has what?', 'Looks good']) : pick(BOARD.empty), 2.2)
      yield* s.hold(a, rand(4, 8), ['down', 'chin'], 0.4)
      return true
    }
  }
  const [up, some] = LOOK[familyOf(p.item)] ?? LOOK[actOf(p.item)] ?? [`Looking at the ${ITEM[p.item].name.toLowerCase()}`, []]
  const lines = p.item === 'window' ? [windowLine(s)] : some
  if (!(yield* goTo(s, a, p))) return false
  a.up = up
  a.open = true
  if (lines.length && Math.random() < 0.6) s.say(a, pick(lines), 2.2)
  yield* s.hold(a, rand(4, 8), p.item === 'whiteboard' ? ['chin', 'one'] : p.item === 'telescope' ? 'one' : ['down', 'chin'], 0.4)
  gives(s, a, p)
  return true
}

const withChairs = (p: Placed): boolean => actOf(p.item) === 'table' && !!seatsOf(p.item)
/** Tables with a free chair. */
export const freeTables = (s: OfficeSim): Placed[] => s.items('table').filter((p) => seatsOf(p.item)?.some((_, i) => !s.taken.has(`${p.id}:${i}`)))

/** Get something to eat or drink, find a place, and have it. */
export function* refresh(s: OfficeSim, a: Actor, p: Placed, what: 'cup' | 'food'): Script<boolean> {
  // At a table with chairs they sit down first.
  const chairs = withChairs(p)
  if (!(yield* (chairs ? settleOn(s, a, p) : goTo(s, a, p)))) return false
  const at: Record<string, [string, number, string]> = {
    coffee: ['Making a coffee', 3.2, 'Having a coffee'], cooler: ['Getting some water', 1.8, 'Having some water'], vending: ['At the vending machine', 1.8, what === 'cup' ? 'Having a soda' : 'Having a snack'],
    fridge: ['Raiding the fridge', 1.6, 'Having a snack'], counter: ['Making a sandwich', 4.2, 'Having a sandwich'], fruit: ['Picking an apple', 1, 'Eating an apple'], teatrolley: ['Pouring a cup of tea', 2.6, 'Having a cup of tea'], popcorn: ['Getting some popcorn', 2.2, 'Having popcorn'], table: ['Sitting down to lunch', 0.6, 'Having lunch'],
    snackbar: ['Ordering at the snack bar', 2.4, 'Having a snack'], pizzaoven: ['Baking a pizza', 4.6, 'Having pizza'], icecream: ['Choosing a flavour', 2.4, 'Having ice cream'], gumball: ['Getting some gum', 1.4, 'Chewing gum'],
    // From the catalogue
    bar: ['Ordering at the bar', 2.4, 'Having a drink'], stove: ['Cooking something', 4.6, 'Having something warm'], pantry: ['Raiding the pantry', 1.6, 'Having a snack'], cakestand: ['Choosing a cake', 1.4, 'Having cake'],
    lemonade: ['Pouring a lemonade', 2.2, 'Having a lemonade'], soda: ['Tapping a soda', 2, 'Having a soda'], espresso: ['Making an espresso', 3.2, 'Having an espresso']
  }
  const act = actOf(p.item)
  const [up, secs, then] = at[familyOf(p.item)] ?? at[act]
  a.up = up
  yield* s.hold(a, secs, act === 'counter' ? ['type0', 'type1'] : ['one', 'type0'], act === 'counter' ? 5 : 1.4)
  if (!chairs) letGo(s, a)
  // Somebody may come over to talk before the cup is empty.
  gives(s, a, p)
  a.arms = what
  a.up = then
  if (what === 'cup' && !chairs && slips(s, a) && (yield* spill(s, a, p))) return true
  // Somewhere nice: a table, a sofa, or just out of the way
  const seat = chairs ? [] : [...s.items('table', 'sofa', 'armchair').filter((q) => !s.taken.has(`${q.id}:0`) && !withChairs(q)), ...freeTables(s)]
  const go = seat.length && Math.random() < 0.6 ? pick(seat) : null
  let seated = chairs
  const table = !!go && actOf(go.item) === 'table' && !withChairs(go)
  if (go && !table) {
    seated = yield* settleOn(s, a, go)
  } else if (go) {
    if (yield* s.walkUp(a, placeAt(s, a, go))) a.near = go.id
  }
  if (!seated && !table) {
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
  a.open = false
  yield* leftovers(s, a, chairs ? p : table || (go && withChairs(go) && seated) ? go : null)
  return true
}

export function* settleOn(s: OfficeSim, a: Actor, p: Placed): Script<boolean> {
  const seats = seatsOf(p.item)
  const slot = seats?.findIndex((_, i) => !s.taken.has(`${p.id}:${i}`)) ?? -1
  if (slot < 0 || !s.claim(a, `${p.id}:${slot}`)) return false
  if (!(yield* s.walkUp(a, () => { const q = s.item(p.id); return q ? s.beside(q, a) : null }))) return false
  const q = s.item(p.id)
  if (q) s.sitOn(a, q, slot)
  return !!q
}

const RESTING: Record<string, string> = { massage: 'Getting a massage', hammock: 'Hanging in the hammock', nappod: 'Napping in the pod', swing: 'On the swing', daybed: 'Sitting on the daybed', canopybed: 'Sitting on the canopy bed', rocker: 'Rocking to and fro', nook: 'In the reading nook', throne: 'On the throne' }

/** So tired that they'd rather lie down. */
export const TIRED = 45
/** On their back on a daybed: somebody tired, or the player. They don't chat, but a job gets them up at once. */
function* lieDown(s: OfficeSim, a: Actor, p: Placed): Script<boolean> {
  if (!(yield* settleOn(s, a, p))) return false
  a.lying = true
  a.up = 'Lying on the daybed'
  const end = s.t + (a.kind === 'you' && !s.auto ? 1e9 : rand(25, 50))
  yield* s.hold(a, 2.5, 'down')
  a.up = 'Napping on the daybed'
  while (s.t < end) { a.face = 'blink'; s.puff({ x: a.x - 14, y: a.y }, 'zzz', 1, 12); yield* s.hold(a, Math.min(3, end - s.t), 'down') }
  a.face = 'plain'
  gives(s, a, p)
  return true
}

function* rest(s: OfficeSim, a: Actor, p: Placed, up = '', arms: Arms | [Arms, Arms] | null = null): Script<boolean> {
  if (!(yield* settleOn(s, a, p))) return false
  a.up = up || ((RESTING[familyOf(p.item)] ?? RESTING[actOf(p.item)]) || 'Taking it easy')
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

export function* wander(s: OfficeSim, a: Actor): Script<boolean> {
  const at = s.anywhere()
  if (!at) return false
  a.up = 'Wandering about'
  if (!(yield* s.walk(a, at))) return false
  a.open = true
  for (const d of [pick<Dir>(['left', 'right', 'down']), 'down'] as Dir[]) { a.dir = d; yield* s.hold(a, rand(1, 2.6), pick<Arms>(['down', 'down', 'chin'])) }
  return true
}

export function* call(s: OfficeSim, a: Actor): Script<boolean> {
  a.up = 'On the phone'
  a.dir = 'down'
  s.say(a, pick(['Hello?', 'Hi Mum', 'Yes… yes… no', 'I’ll call you back']), 2.4)
  for (let i = 0; i < 3; i++) { a.dir = pick<Dir>(['left', 'right', 'down']); yield* s.hold(a, rand(1.5, 3), 'phone') }
  return true
}

/** Into the phone booth, where nobody hears it. */
function* inBooth(s: OfficeSim, a: Actor, p: Placed): Script<boolean> {
  if (!(yield* goTo(s, a, p))) return false
  const q = s.item(p.id) ?? p
  a.up = 'On the phone'
  a.stand = { x: a.x, y: a.y }
  Object.assign(a, { x: q.x * T + 8, y: q.y * T + 11, z: (q.y + 1) * T - 2, dir: 'down' })
  const end = s.t + rand(7, 14)
  while (s.t < end) { yield* s.hold(a, rand(1.5, 3), 'phone'); if (!a.say && Math.random() < 0.4) s.puff(a, 'dots', 1, 38) }
  s.standUp(a)
  gives(s, a, p)
  return true
}

export function* freshAir(s: OfficeSim, a: Actor): Script<boolean> {
  a.up = 'Getting some fresh air'
  // The bigger the building, the less garden
  const f = floorOfTier(s.state.tier)
  const at = pick([{ x: 25, y: 30 }, { x: 34, y: 30 }, { x: 53, y: 26 }, { x: 57, y: 24 }, { x: 10, y: 22 }, { x: 37, y: 30 }].filter((p) => p.y > f.y + f.h || p.x < f.x - 1 || p.x > f.x + f.w).filter((p) => !s.blocked[p.y * 60 + p.x]))
  if (!at || !(yield* s.walk(a, at))) return false
  a.dir = pick<Dir>(['down', 'left', 'right'])
  a.open = true
  yield* s.hold(a, rand(4, 9), ['down', 'chin'], 0.3)
  if (a.kind === 'worker') s.host.did(a.id, { calm: 20, rest: 10 })
  return true
}

/** The cabinet with everybody's notes, while something still goes in. */
export const drawerWithRoom = (s: OfficeSim): Placed | undefined => (drawerHas(s.state) < DRAWER_FULL ? s.item(NOTES) : undefined)

/** Whether their job left papers on their desk that can go in the drawer now. */
export const leftPapers = (s: OfficeSim, a: Actor): boolean => s.papersOf(a.id) > 0 && s.t >= a.fileAt && !s.taken.has(`${NOTES}:0`) && !!s.deskOf(a.id) && !!drawerWithRoom(s)

/** Papers from the desk into the drawer with everybody's notes. Their report keeps them. */
export function* filePapers(s: OfficeSim, a: Actor): Script<boolean> {
  // When something comes up, or there's no way through, they lie on the desk again until next time.
  a.fileAt = s.t + 20
  const p = s.deskOf(a.id)
  if (!p || !(yield* s.walk(a, () => s.deskTile(a.id)))) return false
  a.up = 'Filing the papers'
  a.dir = p.turn ? 'down' : 'up'
  yield* s.hold(a, 1, 'type0')
  a.carry = 'papers'
  // Somebody else may have been faster.
  for (const end = s.t + 15; s.taken.has(`${NOTES}:0`) && s.t < end;) yield
  const cabinet = drawerWithRoom(s)
  if (!cabinet || !(yield* goTo(s, a, cabinet))) return false
  yield* s.hold(a, 1.4, 'one')
  s.host.file(a.id)
  // Until the news is back, the desk stays empty.
  yield* s.hold(a, 0.4, 'one')
  a.carry = null
  return true
}

/** Breaks in the garden: on a bench, on the swing, at the grill, or just looking at the water. */
import { ITEM, type Placed } from '../../../shared/office'
import { familyOf, isFlat, placeOf } from '../../../shared/plot'
import { pick, rand } from './chance'
import { fallingAt } from './outdoors'
import type { Arms } from './people'
import type { Actor, OfficeSim, Script } from './sim'
import { gives, goTo } from './use'
import { seatsOf } from './world'

/** What they do there and say about it. Whatever has seats is sat on. `eat`: they get something and have it there. */
const HERE: Record<string, { up: string; lines: string[]; eat?: 'food' | 'cup'; arms?: Arms | [Arms, Arms] }> = {
  gardenbench: { up: 'Sitting in the garden', lines: ['Nice out here', 'Listen, a bird'] },
  gardenswing: { up: 'On the garden swing', lines: ['Wheee!', 'Higher!'] },
  hottub: { up: 'In the hot tub', lines: ['Ahhh…', 'Five more minutes', 'I’m never going back in'] },
  gardentable: { up: 'Having lunch outside', lines: ['Pass the salad?', 'Everything tastes better out here'], eat: 'food' },
  grill: { up: 'At the grill', lines: ['Who wants one?', 'Smells good!', 'Nearly done'], eat: 'food', arms: ['one', 'type0'] },
  kiosk: { up: 'Ordering at the kiosk', lines: ['One of those, please', 'Keep the change'], eat: 'food' },
  gazebo: { up: 'In the gazebo', lines: ['We should hold meetings here', 'So quiet…'] },
  gardenfountain: { up: 'Listening to the fountain', lines: ['I threw in a coin', 'Ahh…'] },
  gardenpond: { up: 'Watching the pond', lines: ['Was that a fish?', 'Hello, frog'] },
  firepit: { up: 'Warming up at the fire', lines: ['Who has marshmallows?', 'So cosy…'] },
  treehouse: { up: 'Looking up at the treehouse', lines: ['What’s the password?', 'I call the top bunk!'] },
  greenhouse: { up: 'Looking after the plants', lines: ['The tomatoes are coming along', 'It’s warm in here'], arms: 'one' }
}

/** Something in the garden for a break, when it's light and dry; or null. */
export function gardenSpot(s: OfficeSim): Placed | null {
  if (s.scene.dark > 0.3 || fallingAt(s.season) > 0.1) return null
  const free = s.state.items.filter((p) => placeOf(p.item) === 'out' && ITEM[p.item].gives && (seatsOf(p.item) ?? [0]).some((_, i) => !s.taken.has(`${p.id}:${i}`)))
  return free.length ? pick(free) : null
}

/** Something in the garden or the car park, the way it's meant to be used. */
export function* useOutside(s: OfficeSim, a: Actor, p: Placed): Script<boolean> {
  const f = familyOf(p.item)
  if (isFlat(p.item)) return yield* s.walk(a, { x: p.x, y: p.y })
  const here = HERE[f] ?? { up: `Looking at the ${ITEM[p.item].name.toLowerCase()}`, lines: [] }
  const seats = seatsOf(p.item)
  if (seats) {
    const slot = seats.findIndex((_, i) => !s.taken.has(`${p.id}:${i}`))
    if (slot < 0 || !s.claim(a, `${p.id}:${slot}`)) return false
    if (!(yield* s.walkUp(a, () => { const q = s.item(p.id); return q ? s.beside(q, a) : null }))) return false
    const q = s.item(p.id)
    if (!q) return false
    s.sitOn(a, q, slot)
  } else if (f === 'gazebo') {
    // Under its roof
    if (!s.claim(a, `${p.id}:0`) || !(yield* s.walk(a, () => { const q = s.item(p.id); return q ? { x: q.x + 1 + (a.seed % 2), y: q.y + 2 } : null }))) return false
    a.dir = 'down'
  } else if (!(yield* goTo(s, a, p))) return false
  a.up = here.up
  a.open = true
  if (here.lines.length && Math.random() < 0.6) s.say(a, pick(here.lines), 2.4)
  if (here.eat) {
    yield* s.hold(a, 2.4, here.arms ?? ['one', 'type0'], 1.4)
    for (let i = 0; i < 4; i++) { yield* s.hold(a, rand(1.2, 2.4), here.eat); yield* s.hold(a, 0.8, here.eat === 'cup' ? 'sip' : 'bite') }
  // The player stays seated until they move.
  } else yield* s.hold(a, seats ? (a.kind === 'you' && !s.auto ? 1e9 : rand(12, 26)) : rand(5, 11), here.arms ?? (seats ? pick<Arms>(['down', 'phone', 'book']) : ['down', 'chin']), 0.5)
  gives(s, a, p)
  return true
}

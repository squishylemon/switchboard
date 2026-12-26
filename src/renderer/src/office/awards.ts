/** Employee of the hour: whoever wins is proud, whoever never does is sad about it, and the others take part in both. */
import type { Worker } from '../../../shared/office'
import { turnTo } from './board'
import { pick, rand } from './chance'
import { AWARDS, fill } from './lines'
import { pals } from './play'
import type { Actor, OfficeSim, Script } from './sim'
import { readFor, remember, stageBetween } from './talk'
import { goTo } from './use'

/** Whoever has more awards than anybody else. */
export function starOf(s: OfficeSim): Worker | null {
  let best: Worker | null = null
  let tie = false
  for (const w of s.state.workers) {
    if (!w.won || (best && w.won < best.won)) continue
    tie = !!best && w.won === best.won
    best = w
  }
  return tie ? null : best
}

/** The one who won last. */
export function winnerOf(workers: Worker[]): Worker | null {
  let best: Worker | null = null
  for (const w of workers) if (w.awards.length && (!best || w.awards[w.awards.length - 1].at > best.awards[best.awards.length - 1].at)) best = w
  return best
}

/** Somebody just won: they say so, and one or two others come over. */
export function celebrate(s: OfficeSim, a: Actor): void {
  const text = pick(starOf(s)?.id === a.id && (s.workerOf(a.id)?.won ?? 0) > 1 ? AWARDS.winProud : AWARDS.win)
  s.say(a, text, readFor(text) + 0.6)
  s.puff(a, 'star', 6)
  if (!a.sitting) a.face = 'happy'
  const free = pals(s, a).filter((m) => m.kind === 'worker')
  // With nobody idle right now, somebody lets go of what they're doing.
  if (!free.length) free.push(...[...s.actors.values()].filter((m) => m !== a && m.kind === 'worker' && m.where === 'here' && !m.working && !m.mate && !m.carry && !m.gone).slice(0, 1))
  free.slice(0, 2).forEach((m, i) => s.run(m, congratulate(s, m, a, i * 2.4)))
}

function* congratulate(s: OfficeSim, a: Actor, m: Actor, wait: number): Script {
  yield* s.hold(a, wait + 0.6)
  a.up = `Congratulating ${m.name}`
  if (!(yield* s.walkUp(a, () => s.next(m.stand ?? m, a)))) return
  const rival = stageBetween(s, a, m) === 'rivals'
  const text = fill(pick(rival ? AWARDS.congratulateRival : AWARDS.congratulate), { name: a.name, other: m.name })
  s.say(a, text, readFor(text))
  if (!rival) s.puff(a, 'clap', 3)
  yield* s.hold(a, readFor(text), ['up', 'one'], 2.4)
  remember(s, a, m, rival ? 1 : 3)
}

/** The star at the board, looking at the star. */
export function* admire(s: OfficeSim, a: Actor): Script<boolean> {
  const board = s.items('board')[0]
  if (!board) return false
  if (!(yield* goTo(s, a, board))) return false
  yield* turnTo(s, a, 'awards')
  a.up = 'Admiring their awards'
  a.open = true
  const text = fill(pick(AWARDS.proudBoard), { n: s.workerOf(a.id)?.won ?? 1 })
  s.say(a, text, readFor(text))
  yield* s.hold(a, rand(5, 7), ['chin', 'one'], 0.5)
  return true
}

/** At the board without an award to their name. Somebody kind comes along, if there is anybody. */
export function* mope(s: OfficeSim, a: Actor): Script<boolean> {
  const board = s.items('board')[0]
  if (!board) return false
  a.weptAt = s.t + rand(300, 600)
  if (!(yield* goTo(s, a, board))) return false
  yield* turnTo(s, a, 'awards')
  a.up = 'Sad about the awards'
  const first = pick(AWARDS.sad)
  s.say(a, first, readFor(first))
  yield* s.hold(a, readFor(first) + 0.6, ['down', 'chin'], 0.5)
  const kind = pals(s, a).find((m) => m.kind === 'worker' && stageBetween(s, a, m) !== 'rivals')
  if (kind) s.run(kind, comfort(s, kind, a))
  a.dir = 'down'
  s.say(a, pick(AWARDS.cry), 2.6)
  const end = s.t + (kind ? 14 : 6)
  a.cheered = false
  while (s.t < end && !a.cheered) {
    a.face = 'sad'
    a.arms = Math.floor(s.t * 1.6) % 2 ? 'chin' : 'down'
    if (Math.random() < 0.14) s.drops({ x: a.x + (Math.random() < 0.5 ? -3 : 3), y: a.y - 17 })
    yield
  }
  a.face = a.cheered ? 'happy' : 'plain'
  yield* s.hold(a, a.cheered ? 2.2 : 0.8)
  a.face = 'plain'
  return true
}

function* comfort(s: OfficeSim, a: Actor, m: Actor): Script {
  a.up = `Cheering up ${m.name}`
  if (!(yield* s.walkUp(a, () => s.next(m, a), true)) || m.where !== 'here') return
  m.dir = a.x < m.x - 4 ? 'left' : a.x > m.x + 4 ? 'right' : 'down'
  const text = fill(pick(AWARDS.comfort), { name: a.name, other: m.name })
  s.say(a, text, readFor(text))
  yield* s.hold(a, readFor(text), ['one', 'down'], 1)
  m.cheered = true
  s.puff(m, 'heart', 2)
  s.say(m, pick(['Thanks…', 'You’re kind', 'Okay. Better now']), 2)
  remember(s, a, m, 5)
  yield* s.hold(a, 1.8)
}

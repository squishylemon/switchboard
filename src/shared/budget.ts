// How much a studio may use: six levels by hand, or Automatic, which goes by how much of a usage limit is
// used against how much of its time is gone. What each level tells the manager and the team is in officeTeam.ts.
import type { RoleId } from './office'
import type { AccountUsage, RateWindow } from './types'

export type Level = 'bare' | 'thrifty' | 'balanced' | 'thorough' | 'generous' | 'nolimit'
/** From as little as possible to no matter how much. */
export const LEVELS: Level[] = ['bare', 'thrifty', 'balanced', 'thorough', 'generous', 'nolimit']

export interface LevelRule {
  name: string
  /** What the player gets, in a sentence or two. */
  says: string
  /** At work at once in a conversation, at most. */
  people: number | null
  /** What the effort of everybody in the team is lowered to. It's never raised. */
  effort: 'low' | 'medium' | null
  /** Designers who look at one request, and how often a day in one conversation. */
  designers: number
  looks: number | null
}

export const LEVEL: Record<Level, LevelRule> = {
  bare: { name: 'Bare minimum', says: 'One person at a time, at low effort. Everybody tests their own change once, and nobody checks it a second time.', people: 1, effort: 'low', designers: 0, looks: 0 },
  thrifty: { name: 'Thrifty', says: 'Up to two people at once, at medium effort at most. Everybody tests their own change, and a second person looks at risky things.', people: 2, effort: 'medium', designers: 0, looks: 0 },
  balanced: { name: 'Balanced', says: 'As many people at once as there is separate work for. Everybody tests their own change, and a second person looks at risky things.', people: null, effort: null, designers: 1, looks: 3 },
  thorough: { name: 'Thorough', says: 'Tests cover what’s near a change, too. A second person checks everything that’s more than small.', people: null, effort: null, designers: 2, looks: 3 },
  generous: { name: 'Generous', says: 'A second person checks every change, and everything gets a full test at the end.', people: null, effort: null, designers: 2, looks: 3 },
  nolimit: { name: 'No limit', says: 'A full test after each part. Every change is checked by a second person, and hard ones by two.', people: null, effort: null, designers: 2, looks: null }
}

/** What Automatic may go up to. "No limit" is only ever chosen by hand. */
export const MOST: Level[] = ['thrifty', 'balanced', 'thorough', 'generous']

export interface Budget {
  choice: 'auto' | Level
  /** Automatic never goes above it. */
  most: Level
}
export const BUDGET: Budget = { choice: 'balanced', most: 'thorough' }

/** Whether designers look over a request before the work starts, and whether the player is asked about what they suggest. */
export type IdeasMode = 'off' | 'ask' | 'auto'
/** Whose main skill it is to say how something should be. */
export const DESIGNERS: RoleId[] = ['ui', 'gamedesigner', 'artist2d', 'artist3d', 'sound', 'writer']
export const IDEAS_MODES: IdeasMode[] = ['ask', 'auto', 'off']

/** What Automatic went by: a level, and the numbers behind it. */
export interface Paced {
  level: Level
  why: string
}

const MIN = 60_000
const HOUR = 60 * MIN
/** A reading from before that says nothing about now. */
const OLD = 30 * MIN
/** A limit that's about to reset only counts when it's nearly used up. */
const SOON = 20 * MIN
const TIGHT = 90
/** The first tenth of a window counts as a whole tenth, or the first message would look like a rush. */
const FIRST = 0.1
/** Up to this pace, from the most generous level down. Above the last one it's the bare minimum. */
const BORDERS: [Level, number][] = [['generous', 0.6], ['thorough', 0.9], ['balanced', 1.1], ['thrifty', 1.5]]
/** So far past a border it has to be before it goes up again, so that it doesn't flutter. */
const CALM = 0.1

interface Pace { pace: number; used: number; gone: number; of: string; tight: boolean }

function paceOf(w: RateWindow | null, length: number, of: string, now: number): Pace | null {
  if (!w || w.utilization === null) return null
  const ends = w.resetsAt === null ? NaN : Date.parse(w.resetsAt)
  // It has reset since, or hasn't begun: nothing of it is used.
  if (!(ends > now)) return { pace: 0, used: 0, gone: 0, of, tight: false }
  const used = w.utilization
  const gone = Math.min(1, Math.max(0, 1 - (ends - now) / length))
  const tight = used > TIGHT
  return { pace: !tight && ends - now <= SOON ? 0 : used / 100 / Math.max(FIRST, gone), used, gone: gone * 100, of, tight }
}

/** The limit that fills up fastest, or null when nothing recent is known about the account. */
export function readPace(u: AccountUsage | null | undefined, now: number): Pace | null {
  if (!u?.available || now - u.fetchedAt > OLD) return null
  const all = [paceOf(u.fiveHour, 5 * HOUR, 'the five hours', now), paceOf(u.sevenDay, 7 * 24 * HOUR, 'the week', now)].filter((p) => p !== null)
  return all.sort((a, b) => +b.tight - +a.tight || b.pace - a.pace)[0] ?? null
}

const least = (a: Level, b: Level): Level => (LEVELS.indexOf(a) < LEVELS.indexOf(b) ? a : b)

/**
 * The level for the next piece of work. `before`: the one it had. From there it goes one step at a time,
 * but straight down when a limit is nearly used up.
 */
export function paced(u: AccountUsage | null | undefined, before: Level | null, most: Level, now: number): Paced {
  const p = readPace(u, now)
  if (!p) return { level: least('balanced', most), why: 'Nothing recent is known about the account’s limits.' }
  const why = `${Math.round(p.used)}% of ${p.of} used, ${Math.round(p.gone)}% of ${p.of === 'the week' ? 'it' : 'them'} gone.`
  if (p.tight) return { level: 'bare', why }
  const goal = least(BORDERS.find(([, to]) => p.pace < to)?.[0] ?? 'bare', most)
  if (!before || goal === before) return { level: goal, why }
  const at = LEVELS.indexOf(before)
  if (LEVELS.indexOf(goal) < at) return { level: LEVELS[at - 1], why }
  const next = LEVELS[at + 1]
  return { level: p.pace <= BORDERS.find(([l]) => l === next)![1] - CALM ? next : before, why }
}

const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max']
/** The effort somebody works at on this level; undefined when it stays as it is. */
export function effortAt(level: Level, own: string | undefined): string | undefined {
  const cap = LEVEL[level].effort
  return cap && !(own && EFFORTS.includes(own) && EFFORTS.indexOf(own) <= EFFORTS.indexOf(cap)) ? cap : undefined
}

// Christmas presents: what there is to give, and what lies under the tree. Office in the main process
// keeps them, and it alone says whether it's the season; the view shows the tree and hands them over.
import type { Toy, Trait } from './office'
import { seasonOf } from './season.ts'

export interface Present {
  id: string
  /** In the middle of a sentence: "You gave Mia a box of chocolates". */
  name: string
  price: number
  note: string
  /** It's just the thing for somebody with one of these. */
  loves: Trait[]
  /** It goes on their desk, next to the toys they have. */
  toy?: Toy
}

const K = 1e3
export const PRESENTS: Present[] = [
  { id: 'duck', name: 'a rubber duck in a Santa hat', price: 10 * K, note: 'Listens to every bug. Says nothing.', loves: ['joker'], toy: 'duck' },
  { id: 'chocolates', name: 'a box of chocolates', price: 15 * K, note: 'Meant for sharing. We’ll see.', loves: ['foodie', 'social'] },
  { id: 'seeds', name: 'a grow-your-own garden', price: 20 * K, note: 'Seeds, soil and a very small spade.', loves: ['plants'] },
  { id: 'mug', name: 'an enormous mug', price: 25 * K, note: 'Holds a whole morning.', loves: ['coffee', 'tea'] },
  { id: 'novel', name: 'a thick novel', price: 30 * K, note: 'Long enough for the whole holiday.', loves: ['books', 'quiet'] },
  { id: 'plush', name: 'a plush cat', price: 35 * K, note: 'The studio’s cat has mixed feelings about it.', loves: ['cats'], toy: 'plush' },
  { id: 'ball', name: 'a signed football', price: 40 * K, note: 'Not for indoors. Probably.', loves: ['sporty'] },
  { id: 'organiser', name: 'a drawer organiser', price: 45 * K, note: 'A place for everything, for once.', loves: ['neat', 'minimal', 'messy'] },
  { id: 'speaker', name: 'a little speaker', price: 70 * K, note: 'Small box, big sound. Sorry, neighbours.', loves: ['music'], toy: 'speaker' },
  { id: 'figure', name: 'a rare figure', price: 90 * K, note: 'Limited edition, still in its box.', loves: ['collector'], toy: 'figure' },
  { id: 'stars', name: 'a star projector', price: 110 * K, note: 'The night sky, on any ceiling.', loves: ['night'] },
  { id: 'console', name: 'an old games console', price: 150 * K, note: 'You have to blow into the cartridge.', loves: ['gamer', 'retro'] }
]
export const PRESENT: Record<string, Present> = Object.fromEntries(PRESENTS.map((p) => [p.id, p]))

/** A present, from when it's under the tree. Once it's `given`, it's a keepsake of whoever it's for. */
export interface Gift {
  id: string
  /** A key of PRESENT. '' for one of the player's that they haven't opened: that would give it away. */
  present: string
  /** Who gets it and who it's from: a worker, MANAGER or YOU. */
  to: string
  from: string
  /** The name of whoever it's from, who may have left since. */
  by: string
  /** The Christmas it's for: January belongs to the year before. */
  year: number
  /** When it was put under the tree, and when it was handed over or opened. */
  at: number
  given: number | null
  /** It suits them. Known once it's given. */
  loved?: true
}

/** What the view hears about them. */
export interface GiftState {
  /** This Christmas, or null when it isn't. */
  year: number | null
  list: Gift[]
}

/** Different presents one person can get in one Christmas. */
export const MAX_EACH = 3
/** How many the team gives the player each Christmas. */
export const FROM_TEAM = 3

/** Which Christmas a moment belongs to, by the PC's calendar, whatever season the player has chosen. */
export function christmasOf(d: Date): number | null {
  return seasonOf(d) === 'christmas' ? d.getFullYear() - (d.getMonth() === 11 ? 0 : 1) : null
}

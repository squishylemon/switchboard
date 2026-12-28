// The studio's pets: what adopting one costs, what they wear and how fond they are of whom. Office in the main
// process keeps them. How they look is in renderer/src/office/petArt.ts, what they do is up to the view.
const K = 1e3
const M = 1e6

export type PetKind = 'cat' | 'rabbit' | 'tortoise' | 'dog' | 'duck' | 'robot'
export type PetNeck = 'collar' | 'bandana' | 'bow' | 'bell'
export type PetHead = 'party' | 'crown'
export type PetBack = 'jumper' | 'wings' | 'cape'
export type PetSlot = 'neck' | 'head' | 'back'

/** How somebody and a pet get on. `n`: pats that counted, PATS_A_HEART for each heart. `at`: the last one that did. */
export interface PetBond { n: number; at: number }

export interface Pet {
  /** STUDIO_CAT for the one that was always there. */
  id: string
  kind: PetKind
  /** A place in PET_COATS[kind] (petArt.ts). */
  coat: number
  /** '' only for a studio cat that nobody has named. */
  name: string
  /** When it came. */
  at: number
  neck?: PetNeck
  head?: PetHead
  back?: PetBack
  /** Everything it has to wear. */
  own: string[]
  /** It lives at a colleague's home for now. */
  away?: true
  /** By person: a worker's id, YOU or MANAGER. */
  bonds: Record<string, PetBond>
}

export const PETS: Record<PetKind, { name: string; fee: number; coats: number; names: string[]; note: string }> = {
  cat: { name: 'Cat', fee: 150 * K, coats: 8, names: ['Biscuit', 'Miso', 'Pepper', 'Olive', 'Waffle', 'Socks'], note: 'Sleeps on warm racks and keyboards.' },
  rabbit: { name: 'Rabbit', fee: 200 * K, coats: 5, names: ['Clover', 'Hazel', 'Pip', 'Thistle', 'Button'], note: 'Hops about, and naps in its house.' },
  tortoise: { name: 'Tortoise', fee: 250 * K, coats: 4, names: ['Turbo', 'Sheldon', 'Pebbles', 'Flash', 'Mossy'], note: 'Crosses the car park slowly. Cars wait.' },
  dog: { name: 'Dog', fee: 400 * K, coats: 6, names: ['Banjo', 'Maple', 'Scout', 'Noodle', 'Rusty'], note: 'Meets everybody at the door.' },
  duck: { name: 'Duck', fee: 300 * K, coats: 5, names: ['Puddle', 'Quackers', 'Sir Paddles', 'Bubbles', 'Nugget'], note: 'Leads a line of ducklings in spring.' },
  robot: { name: 'Robot pup', fee: 8 * M, coats: 5, names: ['Pixel', 'Bolt', 'Beep', 'Sprocket', 'Null'], note: 'Charges at a socket, and blinks.' }
}
export const PET_NAME = 16
/** With the studio's cat, by building. The ones at a colleague's home don't count. */
export const PET_ROOM = [2, 3, 5, 8]
export const STUDIO_CAT = 'cat'

export const WEAR: { slot: PetSlot; id: PetNeck | PetHead | PetBack; name: string; price: number }[] = [
  { slot: 'neck', id: 'collar', name: 'Collar', price: 10 * K }, { slot: 'neck', id: 'bandana', name: 'Bandana', price: 15 * K }, { slot: 'neck', id: 'bow', name: 'Bow', price: 15 * K }, { slot: 'neck', id: 'bell', name: 'Bell', price: 20 * K },
  { slot: 'head', id: 'party', name: 'Party hat', price: 25 * K }, { slot: 'head', id: 'crown', name: 'Tiny crown', price: 900 * K },
  { slot: 'back', id: 'jumper', name: 'Jumper', price: 40 * K }, { slot: 'back', id: 'cape', name: 'Cape', price: 90 * K }, { slot: 'back', id: 'wings', name: 'Wings', price: 120 * K }
]
/** Ducks and tortoises have nothing to put a collar on. */
export const hasNeck = (kind: PetKind): boolean => kind !== 'duck' && kind !== 'tortoise'

export const HEARTS = 5
export const PATS_A_HEART = 10
/** A pat counts once an hour for each pet and person, and cheers a worker up (PAT_FUN) once in half an hour. */
export const PAT_EVERY = 3_600_000
export const PAT_FUN = { fun: 8, every: 1_800_000 }
export const heartsOf = (pet: Pick<Pet, 'bonds'>, who: string): number => Math.min(HEARTS, Math.floor((pet.bonds[who]?.n ?? 0) / PATS_A_HEART))
/** Whom it likes best, or null before anybody has a heart. */
export function favouriteOf(pet: Pick<Pet, 'bonds'>): string | null {
  const [best] = Object.entries(pet.bonds).sort((a, b) => b[1].n - a[1].n)
  return best && best[1].n >= PATS_A_HEART ? best[0] : null
}

/** All of them, with the studio's cat first, also in a studio that has no other. */
export function petsOf(s: { founded: number; pets?: Pet[] }): Pet[] {
  const pets = s.pets ?? []
  return pets.some((p) => p.id === STUDIO_CAT) ? pets : [{ id: STUDIO_CAT, kind: 'cat', coat: 0, name: '', at: s.founded, own: [], bonds: {} }, ...pets]
}

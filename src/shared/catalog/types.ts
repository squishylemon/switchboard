/**
 * What the catalogue is made of. An item is a family (one drawn shape) in a style (materials and details); its id is `family.style`.
 * families.ts exports `FAMILIES: Family[]`, styles.ts exports `STYLES: Style[]` (both `import type { … } from './types.ts'`), and their pictures are in
 * renderer/src/office/crafted/.
 *
 * Where things can go and what else can be bought outside: shared/plot.ts (rules, prices, NO_LOT, FREE_SIGN) and shared/pets.ts.
 * Saved in OfficeState, all optional:
 *   sign { text, path?, roof?, road? }   front { id, own }   lot { level, surface, surfaces, marking, markings, paint, bays, show }
 *   pets Pet[] (read them with petsOf)   favourites itemId[]   plaques styleId[]
 * Calls, api.office.<name>(office, …); main/officeExtras.ts checks money and limits:
 *   buy, move, sell                      also for the garden and the car park; cantPlace(…, lot.level) and noRoomFor() say why not
 *   sign(place, Sign | null)             signText(text)            front(id)              restyle(placedId, style)
 *   lotLevel()                           lotLook({ surface?, marking?, paint? })          lotShow({ model, color } | null)
 *   bay(baySignId, who | null)           plaque(style)             favourite(itemId, on)
 *   adopt({ kind, coat, name })          pet(id, { name?, coat?, neck?, head?, back?, away? })   pat(id, who)   sellPet(id): robots only
 *
 * Saves keep item ids: a family or style that was once released keeps its id for good.
 */
import type { Item, ItemKind } from '../office.ts'

/** in: stands in the office. wall and floor: hangs on the wall, lies on the floor. out and parking: in the garden and the car park. */
export type Place = 'in' | 'wall' | 'floor' | 'out' | 'parking'

export interface Family {
  /** Small letters and digits, no dot. Not an id that ITEMS in office.ts already has. */
  id: string
  /** As in “Oak bench”: the style’s name goes in front of it, so without a capital: 'bench'. */
  name: string
  /** The shop’s tab for place 'in'. All other places have their own (Item.kind). */
  kind: ItemKind
  place: Place
  /** For a style with factor 1. */
  price: number
  /** In tiles, as shown in the shop. On the wall h is 1. */
  w: number
  h: number
  /** 2: front and back, or a quarter turn when `quarter` is set. 4: front, back, left, right (w and h swap for the sides). */
  turns?: 2 | 4
  quarter?: true
  gives?: Item['gives']
  note?: string
  /** Ids of the styles it comes in. */
  styles: string[]
}

export type Legs = 'straight' | 'tapered' | 'hairpin' | 'block' | 'turned' | 'sled' | 'none'
export type Edge = 'square' | 'round' | 'bevel' | 'band'
export type Pattern = 'plain' | 'grain' | 'stripes' | 'check' | 'dots' | 'weave' | 'diamonds' | 'marble' | 'flowers' | 'tufted' | 'panels' | 'bricks'
export type Ornament = 'none' | 'studs' | 'stitch' | 'carving' | 'inlay' | 'star' | 'leaf' | 'heart' | 'bolts' | 'glow'

/** Hex, '#rrggbb'. The drawing makes the light and the shade out of them. */
export interface Materials {
  /** The big parts: the frame, the wood. */
  main: string
  /** What is in or on it: cushions, doors, cloth. */
  second: string
  /** Legs, edges and handles. */
  trim: string
  /** Small and bright: ornaments, lights, a stripe. */
  accent: string
}

export interface Style {
  /** Small letters and digits, no dot. */
  id: string
  /** With a capital, it starts the item’s name: 'Oak' makes “Oak bench”. */
  name: string
  /** Times the family’s price. */
  factor: number
  /** Goes to the item when its family has no note. */
  note?: string
  materials: Materials
  /** Left out: straight legs, a square edge, plain, no ornament. */
  details: { legs?: Legs; edge?: Edge; pattern?: Pattern; ornament?: Ornament }
}

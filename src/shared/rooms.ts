// What "Auto decorate" (arrange.ts) builds rooms from: groups of things that belong together, and recipes that say which of
// them make a room, in which styles.

export type Tone = 'loud' | 'quiet' | 'any'
/** A place in a group. `uses`: what can stand there, the best first: families of the catalogue and old items. */
export interface Slot {
  uses: string[]
  /** Tiles it takes up as it stands there. */
  size: [number, number]
  x: number
  y: number
  turn?: number
  /** Without it, it isn't this group. */
  must?: true
}
export interface Shape {
  id: ShapeId
  tone: Tone
  w: number
  h: number
  slots: Slot[]
  /** What a rug lies under, and the ones that suit it. */
  rug?: { x: number; y: number; w: number; h: number; uses: string[] }
  /** Its first row stands at the back wall. */
  wall?: true
}
export type ShapeId = 'tv' | 'lounge' | 'sofas' | 'bar' | 'kitchen' | 'reading' | 'fireside' | 'dining' | 'bistro' | 'meeting' | 'games' | 'arcade' | 'cards' | 'music' | 'green' | 'water' | 'study' | 'plants' | 'nook'

const COUCH = ['couch', 'sofa']
const CHAIR = ['easychair', 'rocker', 'armchair']
const LOW = ['lowtable', 'coffeetable']
const LAMP = ['standinglamp', 'floorlantern', 'lamp', 'paperlamp']
const SMALL_PLANT = ['flowerpot', 'plantstand', 'plant', 'cactus']
const TALL_PLANT = ['plantstand', 'palm', 'bonsai', 'flowerpot']
const SIDE = ['sidetable', 'plantstand', 'flowerpot', 'plant']
const BIG_RUG = ['ovalrug', 'arearug', 'carpet', 'rug']

const one: [number, number] = [1, 1]
const two: [number, number] = [2, 1]
export const SHAPES: Shape[] = [
  // The couch is seen from behind, and everybody looks at the TV.
  { id: 'tv', tone: 'loud', w: 5, h: 4, rug: { x: 0, y: 1, w: 5, h: 3, uses: BIG_RUG }, slots: [
    { uses: ['tv'], size: two, x: 1, y: 0, must: true }, { uses: COUCH, size: [3, 1], x: 1, y: 3, turn: 1, must: true }, { uses: LOW, size: two, x: 1, y: 2 },
    { uses: CHAIR, size: one, x: 0, y: 2, turn: 3 }, { uses: CHAIR, size: one, x: 4, y: 2, turn: 2 }, { uses: LAMP, size: one, x: 0, y: 0 }, { uses: SIDE, size: one, x: 4, y: 0 }
  ] },
  { id: 'sofas', tone: 'any', w: 5, h: 5, rug: { x: 0, y: 1, w: 5, h: 3, uses: BIG_RUG }, slots: [
    { uses: COUCH, size: [3, 1], x: 1, y: 0, must: true }, { uses: COUCH, size: [3, 1], x: 1, y: 4, turn: 1, must: true }, { uses: LOW, size: two, x: 1, y: 2, must: true },
    { uses: CHAIR, size: one, x: 0, y: 2, turn: 3 }, { uses: CHAIR, size: one, x: 4, y: 2, turn: 2 }, { uses: LAMP, size: one, x: 0, y: 0 }, { uses: SIDE, size: one, x: 4, y: 0 }
  ] },
  { id: 'lounge', tone: 'any', w: 5, h: 3, rug: { x: 0, y: 0, w: 5, h: 3, uses: BIG_RUG }, slots: [
    { uses: COUCH, size: [3, 1], x: 1, y: 0, must: true }, { uses: LOW, size: two, x: 1, y: 2 },
    { uses: CHAIR, size: one, x: 0, y: 2, turn: 3 }, { uses: CHAIR, size: one, x: 4, y: 2, turn: 2 }, { uses: LAMP, size: one, x: 0, y: 0 }, { uses: SIDE, size: one, x: 4, y: 0 }
  ] },
  { id: 'reading', tone: 'quiet', w: 4, h: 3, wall: true, rug: { x: 0, y: 1, w: 4, h: 2, uses: ['smallrug', 'squarerug', 'arearug', 'starrug'] }, slots: [
    { uses: ['bookcase', 'books'], size: two, x: 0, y: 0, must: true }, { uses: LAMP, size: one, x: 2, y: 0 }, { uses: TALL_PLANT, size: one, x: 3, y: 0 },
    { uses: CHAIR, size: one, x: 3, y: 2, turn: 2, must: true }, { uses: CHAIR, size: one, x: 0, y: 2, turn: 3 }, { uses: ['footstool', 'sidetable', 'pouf'], size: one, x: 2, y: 2 }
  ] },
  { id: 'study', tone: 'quiet', w: 6, h: 3, wall: true, rug: { x: 1, y: 1, w: 4, h: 2, uses: ['arearug', 'smallrug', 'squarerug'] }, slots: [
    { uses: ['bookcase', 'books'], size: two, x: 0, y: 0, must: true }, { uses: ['tallclock', 'globe', 'orrery', 'plantstand', 'plant'], size: one, x: 2, y: 0 }, { uses: ['bookcase', 'books'], size: two, x: 3, y: 0, must: true }, { uses: LAMP, size: one, x: 5, y: 0 },
    { uses: ['loveseat'], size: two, x: 2, y: 2, turn: 1 }, { uses: CHAIR, size: one, x: 0, y: 2, turn: 3 }, { uses: CHAIR, size: one, x: 5, y: 2, turn: 2 }
  ] },
  { id: 'nook', tone: 'quiet', w: 3, h: 2, slots: [
    { uses: ['nook'], size: [2, 2], x: 0, y: 0, must: true }, { uses: LAMP, size: one, x: 2, y: 0 }, { uses: SIDE, size: one, x: 2, y: 1 }
  ] },
  { id: 'fireside', tone: 'quiet', w: 4, h: 3, wall: true, rug: { x: 0, y: 1, w: 4, h: 2, uses: ['arearug', 'smallrug', 'sheepskin', 'squarerug'] }, slots: [
    { uses: ['fireplace'], size: two, x: 1, y: 0, must: true }, { uses: ['candles', 'floorlantern', 'plantstand', 'plant'], size: one, x: 0, y: 0 }, { uses: ['candles', 'floorlantern', 'plantstand', 'plant'], size: one, x: 3, y: 0 },
    { uses: ['rocker', 'easychair', 'armchair'], size: one, x: 0, y: 2, turn: 3, must: true }, { uses: ['rocker', 'easychair', 'armchair'], size: one, x: 3, y: 2, turn: 2 }
  ] },
  { id: 'kitchen', tone: 'loud', w: 6, h: 1, wall: true, slots: [
    { uses: ['pantry', 'stove', 'fridge'], size: one, x: 0, y: 0, must: true }, { uses: ['sink', 'dresser'], size: two, x: 1, y: 0 }, { uses: ['espresso'], size: two, x: 3, y: 0, must: true }, { uses: ['soda', 'pantry', 'stove', 'cooler', 'plant'], size: one, x: 5, y: 0 }
  ] },
  { id: 'bar', tone: 'loud', w: 5, h: 2, slots: [
    { uses: ['bar'], size: [3, 1], x: 1, y: 0, must: true }, { uses: ['barstool'], size: one, x: 1, y: 1 }, { uses: ['barstool'], size: one, x: 2, y: 1 }, { uses: ['barstool'], size: one, x: 3, y: 1 },
    { uses: ['soda', 'cakestand', 'flowerpot', 'plant'], size: one, x: 0, y: 0 }, { uses: ['cakestand', 'flowerpot', 'plant'], size: one, x: 4, y: 0 }
  ] },
  { id: 'dining', tone: 'any', w: 4, h: 4, rug: { x: 0, y: 1, w: 4, h: 2, uses: ['arearug', 'inlay', 'rug'] }, slots: [
    { uses: ['roundtable', 'table'], size: [2, 2], x: 1, y: 1, must: true }, { uses: TALL_PLANT, size: one, x: 0, y: 0, must: true }, { uses: [...LAMP], size: one, x: 3, y: 0 }
  ] },
  { id: 'bistro', tone: 'any', w: 3, h: 2, rug: { x: 0, y: 0, w: 3, h: 2, uses: ['smallrug', 'squarerug'] }, slots: [
    { uses: ['bistro'], size: two, x: 0, y: 1, must: true }, { uses: SMALL_PLANT, size: one, x: 2, y: 1, must: true }, { uses: ['cakestand', 'flowerpot', 'plant'], size: one, x: 2, y: 0 }
  ] },
  { id: 'meeting', tone: 'any', w: 6, h: 4, rug: { x: 0, y: 0, w: 6, h: 4, uses: ['grandrug', 'ovalrug', 'arearug', 'rug'] }, slots: [
    { uses: ['meeting'], size: [4, 2], x: 1, y: 1, must: true }, { uses: ['easel', 'lectern', 'plant'], size: one, x: 0, y: 0, must: true }, { uses: TALL_PLANT, size: one, x: 5, y: 0 }
  ] },
  { id: 'games', tone: 'loud', w: 6, h: 4, rug: { x: 1, y: 0, w: 4, h: 4, uses: ['inlay', 'grandrug'] }, slots: [
    { uses: ['airhockey', 'pingpong', 'pool'], size: [4, 2], x: 1, y: 1, must: true }, { uses: ['jukebox', 'arcade'], size: one, x: 0, y: 0 }, { uses: ['toybox', 'boardgames', 'gumball', 'radio'], size: one, x: 5, y: 0 }, { uses: LAMP, size: one, x: 5, y: 3 }
  ] },
  { id: 'arcade', tone: 'loud', w: 5, h: 2, wall: true, rug: { x: 0, y: 1, w: 5, h: 1, uses: ['longrunner'] }, slots: [
    { uses: ['arcade'], size: one, x: 0, y: 0, must: true }, { uses: ['arcade'], size: one, x: 1, y: 0, must: true }, { uses: ['jukebox'], size: one, x: 2, y: 0 }, { uses: ['arcade', 'soda'], size: one, x: 3, y: 0 }, { uses: ['popcorn', 'gumball', 'soda'], size: one, x: 4, y: 0 }
  ] },
  { id: 'cards', tone: 'any', w: 4, h: 3, rug: { x: 0, y: 0, w: 4, h: 3, uses: ['arearug', 'rug'] }, slots: [
    { uses: ['cardtable'], size: [2, 2], x: 1, y: 1, must: true }, { uses: ['boardgames', 'toybox'], size: one, x: 0, y: 0, must: true }, { uses: LAMP, size: one, x: 3, y: 0 }
  ] },
  { id: 'music', tone: 'loud', w: 5, h: 3, rug: { x: 0, y: 0, w: 5, h: 3, uses: BIG_RUG }, slots: [
    { uses: ['organ', 'piano'], size: two, x: 0, y: 0, must: true }, { uses: ['guitar', 'radio', 'musicbox'], size: one, x: 2, y: 0, must: true }, { uses: ['drums'], size: [2, 2], x: 3, y: 0 }, { uses: ['footstool', 'pouf'], size: one, x: 2, y: 2 }
  ] },
  { id: 'green', tone: 'quiet', w: 4, h: 3, rug: { x: 0, y: 1, w: 4, h: 2, uses: ['smallrug', 'sheepskin'] }, slots: [
    { uses: ['tree'], size: [2, 2], x: 0, y: 0, must: true }, { uses: TALL_PLANT, size: one, x: 2, y: 0, must: true }, { uses: SMALL_PLANT, size: one, x: 3, y: 0 }, { uses: ['bench', 'loveseat'], size: two, x: 2, y: 2, turn: 1 }
  ] },
  { id: 'water', tone: 'quiet', w: 4, h: 3, rug: { x: 0, y: 1, w: 4, h: 2, uses: ['smallrug', 'arearug'] }, slots: [
    { uses: ['waterfeature', 'terrarium', 'aquarium'], size: two, x: 1, y: 0, must: true }, { uses: TALL_PLANT, size: one, x: 0, y: 0, must: true }, { uses: TALL_PLANT, size: one, x: 3, y: 0 }, { uses: ['bench', 'loveseat'], size: two, x: 1, y: 2, turn: 1 }
  ] },
  { id: 'plants', tone: 'any', w: 3, h: 1, slots: [
    { uses: TALL_PLANT, size: one, x: 0, y: 0, must: true }, { uses: ['bench', 'terrarium', 'showcase', 'planter'], size: two, x: 1, y: 0, must: true }
  ] }
]
export const SHAPE = Object.fromEntries(SHAPES.map((s) => [s.id, s])) as Record<ShapeId, Shape>

export interface Recipe {
  id: string
  name: string
  about: string
  /** The main style and the one that goes with it. */
  styles: [string, string]
  /** In the order they get a place. */
  zones: ShapeId[]
  /** How much of the floor should be covered besides desks, when it isn't as usual. */
  cover?: [number, number]
}
export const RECIPES: Recipe[] = [
  { id: 'scandi', name: 'Scandi studio', about: 'Light wood, a lounge and a corner to read', styles: ['nordic', 'minimal'], zones: ['lounge', 'kitchen', 'reading', 'green', 'dining', 'sofas', 'bar', 'nook'] },
  { id: 'library', name: 'Old library', about: 'Bookcases, dark wood and a fire', styles: ['victorian', 'deco'], zones: ['fireside', 'study', 'sofas', 'dining', 'kitchen', 'reading', 'cards', 'music'] },
  { id: 'arcade', name: 'Arcade', about: 'Machines, neon and a big table to play at', styles: ['pixel', 'cyber'], zones: ['arcade', 'games', 'tv', 'kitchen', 'bar', 'cards', 'music', 'lounge'] },
  { id: 'greenhouse', name: 'Greenhouse', about: 'Plants everywhere, and benches between them', styles: ['wicker', 'bamboo'], zones: ['green', 'lounge', 'dining', 'water', 'kitchen', 'reading', 'green', 'bistro'] },
  { id: 'diner', name: 'Roadside diner', about: 'A bar with stools, and music from the jukebox', styles: ['diner', 'candy'], zones: ['bar', 'dining', 'arcade', 'kitchen', 'music', 'lounge', 'cards', 'bistro'] },
  { id: 'workshop', name: 'Workshop', about: 'Metal, planks and a long table', styles: ['industrial', 'pallet'], zones: ['lounge', 'kitchen', 'meeting', 'bar', 'reading', 'dining', 'green', 'games'] },
  { id: 'tea', name: 'Tea house', about: 'Water, a few plants and much free floor', styles: ['zen', 'bamboo'], zones: ['water', 'lounge', 'green', 'reading', 'dining', 'kitchen'], cover: [0.09, 0.17] },
  { id: 'grand', name: 'Grand hall', about: 'Marble, gold and a fire for guests', styles: ['royal', 'deco'], zones: ['fireside', 'sofas', 'dining', 'study', 'bar', 'water', 'music', 'kitchen'] }
]
/** For a style that has no recipe of its own. */
export const MIXES: ShapeId[][] = [
  ['lounge', 'kitchen', 'reading', 'dining', 'green', 'games', 'bar', 'cards'],
  ['sofas', 'bar', 'dining', 'study', 'music', 'green', 'kitchen', 'tv'],
  ['tv', 'kitchen', 'games', 'lounge', 'reading', 'bistro', 'water', 'cards']
]

/** The wallpaper and the floor that go with a style: places in WALLS and FLOORS of office.ts. */
export const PAPERS: Record<string, [number, number]> = {
  pallet: [2, 18], rustic: [5, 0], minimal: [1, 8], nordic: [1, 8], farmhouse: [9, 0], wicker: [11, 11], retro: [18, 16], bamboo: [11, 13], pixel: [3, 15], industrial: [2, 4], nautical: [8, 8], mosaic: [19, 20],
  candy: [16, 8], midcentury: [18, 5], zen: [9, 13], diner: [19, 3], toadstool: [11, 19], cyber: [3, 15], victorian: [5, 1], gothic: [3, 1], castle: [2, 18], steampunk: [5, 9], deco: [13, 14], space: [21, 21], royal: [15, 6]
}

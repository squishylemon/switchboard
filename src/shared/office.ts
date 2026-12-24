// The studio in the office view: what the main process keeps (money, people, jobs) and the view shows.
import type { Doing } from './tools'
import type { Effort } from './types'

/* ---------- The building ---------- */

/** The office is a grid of 16-pixel tiles. The building grows up and to the sides from its front door. */
export const TILE = 16
export const WORLD = { w: 60, h: 46 }
/** The column of the front door, and the row below the last row of floor. */
export const DOOR_X = 30
export const FRONT = 28

export interface Building {
  name: string
  w: number
  h: number
  price: number
  /** Rent and power, a day. */
  upkeep: number
  staff: number
}

export const BUILDINGS: Building[] = [
  { name: 'Garage', w: 16, h: 9, price: 0, upkeep: 2e6, staff: 4 },
  { name: 'Studio', w: 22, h: 11, price: 120e6, upkeep: 5e6, staff: 8 },
  { name: 'Office floor', w: 30, h: 14, price: 400e6, upkeep: 12e6, staff: 12 },
  { name: 'Headquarters', w: 40, h: 18, price: 1200e6, upkeep: 30e6, staff: 18 }
]

/** The floor of a building, in tiles. */
export function floorOf(tier: number): { x: number; y: number; w: number; h: number } {
  const b = BUILDINGS[tier]
  return { x: DOOR_X - b.w / 2, y: FRONT - b.h, w: b.w, h: b.h }
}

/* ---------- Things to buy ---------- */

export type ItemKind = 'work' | 'kitchen' | 'fun' | 'comfort' | 'decor' | 'wall' | 'floor'

export interface Item {
  id: string
  name: string
  kind: ItemKind
  price: number
  /** Tiles it takes up. */
  w: number
  h: number
  /** Ways it can face: 1 (it can't be turned), 2 or 4. */
  turns?: 2 | 4
  /** Colours it comes in. */
  tints?: number
  /** What people get out of it. */
  gives?: Partial<Record<'drink' | 'food' | 'fun' | 'rest' | 'chat' | 'calm', number>>
  /** The studio can only have one, and it can't be sold. */
  fixed?: true
  note?: string
}

const M = 1e6

export const ITEMS: Item[] = [
  // Work
  { id: 'desk', name: 'Desk and chair', kind: 'work', price: 6 * M, w: 3, h: 2, turns: 2, tints: 5, note: 'One worker’s place. They fill it with their own things.' },
  { id: 'safe', name: 'Safe', kind: 'work', price: 0, w: 3, h: 1, fixed: true, note: 'Where the studio’s tokens are.' },
  { id: 'manager', name: 'Manager’s desk', kind: 'work', price: 0, w: 4, h: 2, fixed: true, note: 'Claude plans here and hands out the jobs.' },
  { id: 'board', name: 'Job board', kind: 'work', price: 4 * M, w: 3, h: 1, note: 'Shows who has which job.' },
  { id: 'books', name: 'Bookshelf', kind: 'work', price: 5 * M, w: 2, h: 1, tints: 3, gives: { calm: 25 } },
  { id: 'cabinet', name: 'Filing cabinet', kind: 'work', price: 3 * M, w: 1, h: 1, tints: 3, note: 'Finished papers go in here.' },
  { id: 'printer', name: 'Printer', kind: 'work', price: 4 * M, w: 1, h: 1 },
  { id: 'server', name: 'Server rack', kind: 'work', price: 30 * M, w: 1, h: 1, note: 'Blinks faster the more tokens go through.' },
  { id: 'meeting', name: 'Meeting table', kind: 'work', price: 18 * M, w: 4, h: 2, tints: 3, gives: { chat: 30 } },
  { id: 'easel', name: 'Easel', kind: 'work', price: 3 * M, w: 1, h: 1, gives: { calm: 20 } },
  { id: 'printer3d', name: '3D printer', kind: 'work', price: 14 * M, w: 1, h: 1 },
  // Kitchen
  { id: 'coffee', name: 'Coffee machine', kind: 'kitchen', price: 5 * M, w: 1, h: 1, gives: { drink: 70, rest: 10 } },
  { id: 'cooler', name: 'Water cooler', kind: 'kitchen', price: 2 * M, w: 1, h: 1, gives: { drink: 80, chat: 10 } },
  { id: 'fridge', name: 'Fridge', kind: 'kitchen', price: 7 * M, w: 1, h: 1, tints: 4, gives: { food: 80 } },
  { id: 'vending', name: 'Vending machine', kind: 'kitchen', price: 9 * M, w: 1, h: 1, tints: 3, gives: { food: 45, drink: 45 } },
  { id: 'counter', name: 'Kitchen counter', kind: 'kitchen', price: 8 * M, w: 3, h: 1, tints: 3, gives: { food: 60 } },
  { id: 'table', name: 'Lunch table', kind: 'kitchen', price: 6 * M, w: 2, h: 2, tints: 3, gives: { food: 25, chat: 25 } },
  { id: 'fruit', name: 'Fruit stand', kind: 'kitchen', price: 1.5 * M, w: 1, h: 1, gives: { food: 35 } },
  // Fun
  { id: 'arcade', name: 'Arcade machine', kind: 'fun', price: 25 * M, w: 1, h: 1, tints: 4, gives: { fun: 60 } },
  { id: 'pingpong', name: 'Ping-pong table', kind: 'fun', price: 22 * M, w: 4, h: 2, tints: 3, gives: { fun: 70, chat: 20 } },
  { id: 'pool', name: 'Pool table', kind: 'fun', price: 45 * M, w: 4, h: 2, tints: 3, gives: { fun: 65, chat: 20 } },
  { id: 'tv', name: 'TV and console', kind: 'fun', price: 20 * M, w: 2, h: 1, gives: { fun: 55, rest: 15 } },
  { id: 'jukebox', name: 'Jukebox', kind: 'fun', price: 35 * M, w: 1, h: 1, gives: { fun: 45 } },
  { id: 'aquarium', name: 'Aquarium', kind: 'fun', price: 28 * M, w: 2, h: 1, gives: { calm: 45, fun: 20 } },
  { id: 'telescope', name: 'Telescope', kind: 'fun', price: 12 * M, w: 1, h: 1, gives: { calm: 25, fun: 15 } },
  { id: 'piano', name: 'Piano', kind: 'fun', price: 60 * M, w: 2, h: 1, tints: 2, gives: { fun: 40, calm: 30 } },
  { id: 'cattree', name: 'Cat tree', kind: 'fun', price: 4 * M, w: 1, h: 1, tints: 3, gives: { fun: 15 }, note: 'For the studio’s cat.' },
  // Comfort
  { id: 'sofa', name: 'Sofa', kind: 'comfort', price: 10 * M, w: 3, h: 1, turns: 2, tints: 6, gives: { rest: 50, chat: 15 } },
  { id: 'armchair', name: 'Armchair', kind: 'comfort', price: 5 * M, w: 1, h: 1, turns: 2, tints: 6, gives: { rest: 35 } },
  { id: 'beanbag', name: 'Beanbag', kind: 'comfort', price: 2 * M, w: 1, h: 1, tints: 6, gives: { rest: 30, fun: 10 } },
  { id: 'coffeetable', name: 'Coffee table', kind: 'comfort', price: 3 * M, w: 2, h: 1, tints: 3 },
  { id: 'lamp', name: 'Floor lamp', kind: 'comfort', price: 1.5 * M, w: 1, h: 1, tints: 4 },
  { id: 'massage', name: 'Massage chair', kind: 'comfort', price: 40 * M, w: 1, h: 1, tints: 3, gives: { rest: 80 } },
  // Decor
  { id: 'plant', name: 'Potted plant', kind: 'decor', price: 0.8 * M, w: 1, h: 1, tints: 4 },
  { id: 'palm', name: 'Palm', kind: 'decor', price: 3 * M, w: 1, h: 1, tints: 3 },
  { id: 'cactus', name: 'Cactus', kind: 'decor', price: 1 * M, w: 1, h: 1, tints: 3 },
  { id: 'planter', name: 'Planter', kind: 'decor', price: 2.5 * M, w: 2, h: 1, tints: 3, note: 'Good for separating corners.' },
  { id: 'glass', name: 'Glass wall', kind: 'decor', price: 2 * M, w: 1, h: 1, note: 'Put several side by side.' },
  { id: 'screen', name: 'Folding screen', kind: 'decor', price: 2 * M, w: 2, h: 1, tints: 4 },
  { id: 'globe', name: 'Globe', kind: 'decor', price: 4 * M, w: 1, h: 1 },
  { id: 'trophies', name: 'Trophy case', kind: 'decor', price: 15 * M, w: 2, h: 1, note: 'Shows a cup for every ten jobs you applauded.' },
  { id: 'statue', name: 'Golden statue', kind: 'decor', price: 500 * M, w: 1, h: 1, note: 'Because you can.' },
  { id: 'fountain', name: 'Indoor fountain', kind: 'decor', price: 180 * M, w: 2, h: 2, gives: { calm: 60 } },
  // On the wall
  { id: 'window', name: 'Window', kind: 'wall', price: 6 * M, w: 3, h: 1, tints: 4 },
  { id: 'picture', name: 'Painting', kind: 'wall', price: 2 * M, w: 2, h: 1, tints: 6 },
  { id: 'poster', name: 'Poster', kind: 'wall', price: 0.5 * M, w: 1, h: 1, tints: 6 },
  { id: 'clock', name: 'Wall clock', kind: 'wall', price: 1 * M, w: 1, h: 1, tints: 3 },
  { id: 'neon', name: 'Neon sign', kind: 'wall', price: 16 * M, w: 4, h: 1, tints: 5, note: 'Your studio’s name in lights.' },
  { id: 'whiteboard', name: 'Whiteboard', kind: 'wall', price: 3 * M, w: 3, h: 1, gives: { calm: 10 } },
  { id: 'lights', name: 'String lights', kind: 'wall', price: 2 * M, w: 4, h: 1, tints: 3 },
  { id: 'dartboard', name: 'Dartboard', kind: 'wall', price: 2 * M, w: 1, h: 1, gives: { fun: 30 } },
  // On the floor
  { id: 'rug', name: 'Round rug', kind: 'floor', price: 2 * M, w: 4, h: 3, tints: 6 },
  { id: 'carpet', name: 'Carpet', kind: 'floor', price: 3 * M, w: 5, h: 3, tints: 6 },
  { id: 'mat', name: 'Runner', kind: 'floor', price: 1 * M, w: 3, h: 1, tints: 6 }
]

export const ITEM: Record<string, Item> = Object.fromEntries(ITEMS.map((i) => [i.id, i]))
export const KINDS: [ItemKind, string][] = [['work', 'Work'], ['kitchen', 'Kitchen'], ['fun', 'Fun'], ['comfort', 'Comfort'], ['decor', 'Decor'], ['wall', 'Walls'], ['floor', 'Rugs']]

/** Wallpapers and floors; the first of each is free. */
export const WALLS = [
  { name: 'Mint sprig', price: 0 }, { name: 'Plain cream', price: 4 * M }, { name: 'Brick', price: 12 * M }, { name: 'Night blue', price: 8 * M },
  { name: 'Terracotta', price: 8 * M }, { name: 'Wood panels', price: 20 * M }, { name: 'Concrete', price: 14 * M }, { name: 'Sakura', price: 25 * M }
]
export const FLOORS = [
  { name: 'Oak boards', price: 0 }, { name: 'Dark walnut', price: 10 * M }, { name: 'Grey carpet tiles', price: 8 * M }, { name: 'Checkered tiles', price: 14 * M },
  { name: 'Polished concrete', price: 12 * M }, { name: 'Parquet', price: 24 * M }, { name: 'Marble', price: 60 * M }, { name: 'Green carpet', price: 8 * M }
]

/** What selling something brings back. */
export const SELL = 0.7

/** Something standing in the office. */
export interface Placed {
  id: string
  item: string
  /** Its top-left tile. Things on the wall only have a column. */
  x: number
  y: number
  /** 0 as shown in the shop, then turned clockwise. */
  turn: number
  tint: number
  /** A desk's owner. */
  worker?: string
}

/** Tiles something takes up as it stands. */
export function sizeOf(p: Pick<Placed, 'item' | 'turn'>): { w: number; h: number } {
  const i = ITEM[p.item]
  return i.turns === 4 && p.turn % 2 ? { w: i.h, h: i.w } : { w: i.w, h: i.h }
}

/** Why something can't stand here, or null when it can. */
export function cantPlace(p: Omit<Placed, 'id'>, items: Placed[], tier: number, self?: string): string | null {
  const it = ITEM[p.item]
  const f = floorOf(tier)
  const { w, h } = sizeOf(p)
  if (p.x < f.x || p.x + w > f.x + f.w) return 'That’s outside the building.'
  if (it.kind === 'wall') {
    const hit = items.find((o) => o.id !== self && ITEM[o.item]?.kind === 'wall' && p.x < o.x + ITEM[o.item].w && o.x < p.x + w)
    return hit ? `The ${ITEM[hit.item].name.toLowerCase()} is in the way.` : null
  }
  if (p.y < f.y || p.y + h > f.y + f.h) return 'That’s outside the building.'
  if (it.kind === 'floor') {
    const hit = items.find((o) => o.id !== self && ITEM[o.item]?.kind === 'floor' && overlap(p, o))
    return hit ? 'There’s a rug here already.' : null
  }
  if (p.y + h > f.y + f.h - 1 && p.x < DOOR_X + 2 && p.x + w > DOOR_X - 2) return 'Keep the way to the door free.'
  const hit = items.find((o) => o.id !== self && !['wall', 'floor'].includes(ITEM[o.item]?.kind) && overlap(p, o))
  return hit ? `The ${ITEM[hit.item].name.toLowerCase()} is in the way.` : null
}

function overlap(a: Omit<Placed, 'id'>, b: Placed): boolean {
  const s = sizeOf(a)
  const t = sizeOf(b)
  return a.x < b.x + t.w && b.x < a.x + s.w && a.y < b.y + t.h && b.y < a.y + s.h
}

/** A place where it fits: against the back wall if it's tall, else the first free spot with room around it. */
export function findSpot(item: string, items: Placed[], tier: number, turn = 0): { x: number; y: number } | null {
  const f = floorOf(tier)
  const { w, h } = sizeOf({ item, turn })
  const kind = ITEM[item].kind
  const free = (x: number, y: number) => !cantPlace({ item, x, y, turn, tint: 0 }, items, tier)
  if (kind === 'wall') {
    for (let x = f.x + 1; x + w <= f.x + f.w; x++) if (free(x, 0)) return { x, y: 0 }
    return null
  }
  // Leave a tile on each side so people can walk around it.
  const roomy = (x: number, y: number) => free(x, y) && !items.some((o) => {
    if (['wall', 'floor'].includes(ITEM[o.item]?.kind)) return false
    const t = sizeOf(o)
    return x - 1 < o.x + t.w && o.x < x + w + 1 && y - 1 < o.y + t.h && o.y < y + h + 1
  })
  const back = item !== 'desk' && !['comfort', 'floor'].includes(kind) && h === 1
  if (back) for (let x = f.x + f.w - w; x >= f.x; x--) if (free(x, f.y)) return { x, y: f.y }
  for (const ok of [roomy, free]) for (let y = f.y + 2; y + h <= f.y + f.h; y++) for (let x = f.x + 1; x + w <= f.x + f.w; x++) if (ok(x, y)) return { x, y }
  return null
}

/** What the studio starts with. */
export const STARTER: Omit<Placed, 'id'>[] = [
  { item: 'manager', x: 23, y: 19, turn: 0, tint: 0 },
  { item: 'board', x: 27, y: 19, turn: 0, tint: 0 },
  { item: 'cooler', x: 31, y: 19, turn: 0, tint: 0 },
  { item: 'coffee', x: 32, y: 19, turn: 0, tint: 0 },
  { item: 'safe', x: 34, y: 19, turn: 0, tint: 0 },
  { item: 'desk', x: 23, y: 23, turn: 0, tint: 0 },
  { item: 'desk', x: 28, y: 23, turn: 0, tint: 0 },
  { item: 'desk', x: 33, y: 23, turn: 0, tint: 0 },
  { item: 'plant', x: 22, y: 26, turn: 0, tint: 0 },
  { item: 'plant', x: 37, y: 26, turn: 0, tint: 1 },
  { item: 'armchair', x: 35, y: 26, turn: 0, tint: 0 },
  { item: 'window', x: 23, y: 0, turn: 0, tint: 0 },
  { item: 'clock', x: 30, y: 0, turn: 0, tint: 0 },
  { item: 'mat', x: 28, y: 26, turn: 0, tint: 1 }
]

/* ---------- People ---------- */

export type RoleId = 'programmer' | 'ui' | 'artist2d' | 'artist3d' | 'gamedesigner' | 'writer' | 'sound' | 'tester' | 'researcher' | 'devops' | 'data' | 'security'

export interface Role {
  id: RoleId
  title: string
  /** Which jobs go to them; the manager reads this. */
  skill: string
  /** How they go about it, in their own instructions. */
  craft: string
}

export const ROLES: Role[] = [
  { id: 'programmer', title: 'Programmer', skill: 'writing and fixing code: features, game scripts, logic, APIs, bugs, refactoring and performance', craft: 'Read the code around a change before you make it, and write new code the way that code is written. Prefer the smallest change that solves the problem properly. Find the cause of a bug before you fix it. Run what you wrote.' },
  { id: 'ui', title: 'UI designer', skill: 'interfaces: layout, styling, menus, HUDs, forms, motion, responsive and accessible screens', craft: 'Decide what the person using the screen needs first, then lay it out: clear hierarchy, consistent spacing, few colours, readable text, visible focus and hover states. Reuse the project’s own components and tokens. Look at the result, not only at the code.' },
  { id: 'artist2d', title: '2D artist', skill: '2D art: sprites, pixel art, textures, icons, logos, illustrations, SVG and tile sets', craft: 'Settle on size, palette and light direction before you draw, and keep them the same across a set. You make art with code: SVG, canvas or image scripts. Render what you made, look at it at the size it will be used, and improve it at least once.' },
  { id: 'artist3d', title: '3D artist', skill: '3D work: models, meshes, materials, scenes, lighting, rigs, Blender scripts and shaders', craft: 'Block out shape and proportions first, then add detail where the eye goes. Watch polygon counts, scale, pivots, UVs and naming, so the work drops into the engine. Script what you can repeat, and render the result to check it.' },
  { id: 'gamedesigner', title: 'Game designer', skill: 'game design: mechanics, levels, balance, progression, economy, quests and tuning values', craft: 'Say what the player should feel and what they decide, then design for that. Give concrete numbers and explain them. Work out how a change plays after a minute, an hour and a week, and look for exploits. Leave tables and values others can build from.' },
  { id: 'writer', title: 'Writer', skill: 'writing: documentation, READMEs, interface text, stories, dialogue, release notes and translations', craft: 'Work out who reads it and what they need, and put that first. Use plain words and short sentences, one idea in each. Match the voice that’s already there. Check facts, names and commands against the project before you state them.' },
  { id: 'sound', title: 'Sound designer', skill: 'audio: sound effects, music, synthesis, mixing and audio code', craft: 'Fit each sound to what happens on screen and to the other sounds around it. Keep loudness even, loops seamless and files small. Make sound with code or synthesis when there are no recordings, and check length, peaks and format of what you export.' },
  { id: 'tester', title: 'Tester', skill: 'checking work: running and writing tests, reproducing bugs, reviewing changes and trying edge cases', craft: 'Try to break it. Run the real thing before you trust the code, then cover the edges: empty, huge, missing, twice, out of order. Report each problem with the steps, what you expected and what happened. Say plainly what you didn’t test.' },
  { id: 'researcher', title: 'Researcher', skill: 'finding things out: reading docs and the web, comparing libraries and options, exploring unfamiliar code', craft: 'Start from the question that has to be answered. Prefer primary sources, check dates and versions, and give the source for each claim. Separate what you found from what you conclude, and finish with a recommendation.' },
  { id: 'devops', title: 'Build engineer', skill: 'builds, CI, releases, scripts, dependencies, git, environments and deployment', craft: 'Make it repeatable: scripted, idempotent, and the same on every machine. Read the logs before you change things. Never push, publish, deploy or delete anything unless the job says so in so many words.' },
  { id: 'data', title: 'Data analyst', skill: 'data: databases, queries, cleaning, spreadsheets, statistics, charts and machine learning', craft: 'Look at the raw data first: types, gaps, duplicates and units. Check totals after each step. Pick the plainest chart or number that answers the question, and say how sure the answer is.' },
  { id: 'security', title: 'Security engineer', skill: 'security: finding weaknesses, logins and permissions, secrets, input checking and safe defaults', craft: 'Follow untrusted input from where it comes in to where it does something. Rank what you find by what an attacker gains and how easily. Show the exact place and a fix. Never print secrets you come across.' }
]

export const ROLE = Object.fromEntries(ROLES.map((r) => [r.id, r])) as Record<RoleId, Role>
/** A main skill in the middle of a sentence: "programmer", but "UI designer". */
export const roleName = (r: RoleId): string => ROLE[r].title.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())

export type HairStyle = 'short' | 'long' | 'bun' | 'curly' | 'spiky' | 'bald' | 'ponytail' | 'bob'
export type Outfit = 'overalls' | 'tee' | 'hoodie' | 'blazer' | 'dress' | 'stripes'
export type Hat = 'none' | 'straw' | 'cap' | 'beanie' | 'beret'

/** Numbers pick a colour from the view's palettes. */
export interface LookSpec {
  hair: number
  style: HairStyle
  skin: number
  outfit: Outfit
  top: number
  pants: number
  hat: Hat
  hatColor: number
  glasses: boolean
  beard: boolean
}

export type CarKind = 'hatch' | 'sedan' | 'van' | 'pickup' | 'sport' | 'beetle'
export interface CarSpec {
  kind: CarKind
  color: number
  /** Two wide stripes, a roof rack… */
  extra: 'none' | 'stripes' | 'rack' | 'taxi' | 'flowers'
}

export const TRAITS = {
  coffee: 'runs on coffee', tea: 'drinks tea', gamer: 'plays games', books: 'reads a lot', neat: 'keeps a tidy desk', messy: 'works in a mess', plants: 'grows plants',
  cats: 'loves the cat', music: 'always has music on', sporty: 'can’t sit still', night: 'is a night owl', joker: 'tells bad jokes', quiet: 'likes it quiet', retro: 'collects old tech',
  minimal: 'owns three things', collector: 'collects figures', foodie: 'thinks about lunch', social: 'talks to everybody'
} as const
export type Trait = keyof typeof TRAITS

/** What a worker's place looks like. They choose it themselves, and buy it piece by piece from their pay. */
export interface Workspace {
  monitors: 'single' | 'dual' | 'stacked' | 'ultrawide' | 'portrait' | 'triple' | 'laptop' | 'crt'
  bezel: string
  /** Colours of their editor: background, text, and three for code. */
  editor: [string, string, string, string, string]
  keyboard: { size: 'full' | 'compact' | 'split' | 'tiny'; case: string; keys: string; accent: string; glow: string | null }
  mouse: { shape: 'classic' | 'gaming' | 'ball' | 'vertical'; color: string; accent: string }
  pad: { wide: boolean; pattern: 'plain' | 'stripes' | 'checker' | 'waves' | 'dots' | 'sunset' | 'art'; colors: [string, string, string]; /** Their own drawing: 8 rows of 16, digits pick from `colors` */ art: string[] | null }
  mug: string
  lamp: 'none' | 'arm' | 'lava' | 'moon' | 'banker'
  plant: 'none' | 'cactus' | 'succulent' | 'bonsai' | 'flower'
  toys: Toy[]
  /** A light strip behind the desk. */
  strip: string | null
  /** On a sticky note, in their own words. */
  motto: string
}
export type Toy = 'duck' | 'robot' | 'dino' | 'cube' | 'plush' | 'photo' | 'headphones' | 'globe' | 'rocket' | 'camera' | 'figure' | 'speaker'
export const TOYS: Toy[] = ['duck', 'robot', 'dino', 'cube', 'plush', 'photo', 'headphones', 'globe', 'rocket', 'camera', 'figure', 'speaker']

/** The pieces of a workspace, in the order they're bought, with what each costs a worker. */
export const PIECES = ['mug', 'pad', 'keyboard', 'mouse', 'plant', 'toys', 'lamp', 'monitors', 'strip'] as const
export type Piece = (typeof PIECES)[number]
export const PIECE_PRICE: Record<Piece, number> = { mug: 0.2 * M, pad: 0.6 * M, keyboard: 2 * M, mouse: 1.2 * M, plant: 0.5 * M, toys: 1 * M, lamp: 1.5 * M, monitors: 8 * M, strip: 3 * M }

export interface Feedback {
  id: string
  at: number
  kind: 'applause' | 'criticism'
  /** What the player said (always there for criticism). */
  text: string
  /** The job it was about. */
  job: string
  jobId: string | null
  /** What they were doing just then. */
  doing: string
  /** How it reached them. */
  reached: 'waiting' | 'now' | 'redo' | 'next'
}

export interface Worker {
  id: string
  name: string
  role: RoleId
  look: LookSpec
  car: CarSpec
  traits: Trait[]
  /** Empty: whatever the message box says. */
  model: string
  effort: Effort
  hiredAt: number
  /** The workspace they'd like, and the pieces of it they've bought. */
  wish: Workspace
  /** Claude thought it up, instead of the dice. */
  ownDesign: boolean
  bought: Piece[]
  savings: number
  /** Wages: tokens used since the last payday, and all that was ever paid. */
  owed: number
  paid: number
  /** Everything they ever did. */
  tokens: number
  jobs: number
  failed: number
  tools: number
  errors: number
  files: number
  added: number
  removed: number
  thoughts: number
  workMs: number
  /** Papers on the desk that haven't been filed. */
  papers: number
  lastWorkAt: number
  /** 0 to 100. Hunger and thirst grow; energy and fun go down. */
  hunger: number
  thirst: number
  energy: number
  fun: number
  feedback: Feedback[]
  /** Names Claude Code knew them by. */
  agents: string[]
}

export type JobStatus = 'running' | 'done' | 'failed' | 'stopped'

export interface Job {
  /** The Agent tool call that started it. */
  id: string
  worker: string
  /** Their name, which outlasts them. */
  who: string
  sessionId: string
  /** Claude Code's id for the agent, to give it follow-ups. */
  agentId: string | null
  title: string
  brief: string
  status: JobStatus
  startedAt: number
  endedAt: number | null
  tokens: number
  tools: number
  errors: number
  /** Times it was picked up again. */
  rounds: number
  files: { path: string; added: number; removed: number; edits: number }[]
  report: string
  verdict: 'applause' | 'criticism' | null
  /** Share of the context window it had used at the end. */
  context: number | null
}

export interface Thought {
  at: number
  text: string
  jobId: string
  job: string
  /** What they did right after. */
  then: string
}

/** Something open on a monitor. */
export interface Screen {
  kind: Doing
  title: string
  /** Lines of text; in 'write' they start with + or -, or a space. */
  lines: string[]
  image: string | null
  at: number
}

/** What somebody is doing right now. */
export interface Live {
  working: boolean
  jobId: string | null
  job: string
  sessionId: string | null
  since: number
  doing: Doing
  /** In words: "Editing main.lua". */
  label: string
  /** Newest first, one for each monitor. */
  screens: Screen[]
  thought: string
  thoughtAt: number
  /** Share of their context window in use, once known. */
  context: number | null
  /** Waits for the user's permission. */
  asking: boolean
  tokens: number
}

export const NOBODY: Live = { working: false, jobId: null, job: '', sessionId: null, since: 0, doing: 'idle', label: '', screens: [], thought: '', thoughtAt: 0, context: null, asking: false, tokens: 0 }

/* ---------- Money ---------- */

/** Tokens a safe holds. Any more pile up outside it. */
export const SAFE_FULL = 600 * M

/** Tokens a plan allows in a week, roughly, until Switchboard has measured it. Cache reads count. */
export const PLAN_WEEK: Record<string, number> = { free: 30 * M, pro: 400 * M, team: 600 * M, enterprise: 900 * M, max: 2500 * M }
export const PLAN_WEEK_UNKNOWN = 300 * M

/** What clients pay for a finished job, as a share of the tokens it took, and what applause adds. */
export const JOB_PAY = 0.1
export const APPLAUSE_PAY = 0.2
/** What a new hire costs. */
export const HIRE_FEE = 2 * M

/** They go home after this long without work. */
export const HOME_MS = 8 * 60_000

export interface Day {
  income: number
  clients: number
  wages: number
  overhead: number
  upkeep: number
  shop: number
}
/** The day a moment belongs to in the books, where the computer is: "2026-12-24". */
export const dayOf = (t: number): string => new Date(t - new Date(t).getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
export const NO_DAY: Day = { income: 0, clients: 0, wages: 0, overhead: 0, upkeep: 0, shop: 0 }

/** Something that happened in the studio. */
export interface News {
  id: string
  at: number
  kind: 'hire' | 'leave' | 'job' | 'shop' | 'desk' | 'pay' | 'praise' | 'criticism' | 'money'
  text: string
  worker: string | null
}

/** What an account brings in. */
export interface Income {
  accountId: string
  label: string
  week: number
  /** Measured from recorded tokens and the plan's own percentage, or the plan's usual allowance. */
  measured: boolean
}

export interface OfficeState {
  /** When the studio was founded; 0 until then. */
  founded: number
  name: string
  /** Tokens in the safe, and the ones delivered to the door. */
  funds: number
  delivery: number
  /** Tokens the manager and every other session used since the last payday, and rent. */
  overhead: number
  rent: number
  /** What the safe couldn't pay on paydays. */
  loan: number
  payday: { every: number; next: number }
  /** Who moves the player: they do, or the game. */
  control: 'auto' | 'manual'
  tier: number
  wall: number
  floor: number
  /** Wallpapers and floors already paid for. */
  ownWalls: number[]
  ownFloors: number[]
  items: Placed[]
  workers: Worker[]
  /** The player's looks. */
  you: LookSpec
  /** The manager's record. */
  manager: Pick<Worker, 'feedback' | 'papers' | 'thoughts' | 'tokens' | 'jobs'>
  /** Oldest first. In events their briefs and reports are cut short. */
  jobs: Job[]
  news: News[]
  days: Record<string, Day>
  incomes: Income[]
  /** Workers think up their desks with Claude (a little of the plan) instead of rolling dice. */
  ownDesks: boolean
  /** Sessions whose messages go to the team, whichever way they're looked at. */
  sessions: string[]
}

export const MANAGER = 'manager'

export const owed = (s: Pick<OfficeState, 'workers' | 'overhead' | 'rent' | 'loan'>): number => s.loan + s.overhead + s.rent + s.workers.reduce((n, w) => n + w.owed, 0)
export const incomeAnHour = (s: Pick<OfficeState, 'incomes'>): number => s.incomes.reduce((n, i) => n + i.week, 0) / 168

const clamp = (v: number, a = 0, b = 100) => Math.max(a, Math.min(b, v))

/** How they feel about working here, 0 to 100, and why. */
export function moodOf(w: Worker, s: Pick<OfficeState, 'items' | 'payday'>, now: number): { mood: number; why: string[] } {
  let mood = 62
  const why: string[] = []
  const add = (n: number, text: string) => {
    mood += n
    if (Math.abs(n) >= 4) why.push(`${n > 0 ? '+' : ''}${Math.round(n)} ${text}`)
  }
  const recent = w.feedback.filter((f) => now - f.at < 3 * 86_400_000)
  const praise = recent.filter((f) => f.kind === 'applause').length
  if (praise) add(Math.min(24, praise * 9), 'applause')
  if (recent.length > praise) add(-Math.min(18, (recent.length - praise) * 6), 'criticism')
  if (now > s.payday.next + 10 * 60_000 && w.owed > 0) add(-15, 'waiting for pay')
  if (w.hunger > 75) add(-8, 'hungry')
  if (w.thirst > 80) add(-5, 'thirsty')
  if (w.energy < 25) add(-14, 'overworked')
  if (w.fun < 20) add(-6, 'bored')
  add(Math.min(14, s.items.filter((p) => ['fun', 'comfort', 'kitchen', 'decor'].includes(ITEM[p.item]?.kind)).length * 1.2), 'a nice office')
  add(Math.min(8, w.bought.length), 'their own desk')
  return { mood: clamp(mood), why }
}

export function levelOf(w: Pick<Worker, 'jobs' | 'failed' | 'feedback'>): number {
  const xp = w.jobs * 10 + w.feedback.filter((f) => f.kind === 'applause').length * 15 - w.failed * 4
  return 1 + Math.floor(Math.sqrt(Math.max(0, xp) / 20))
}

/* ---------- Rolling dice ---------- */

/** Repeatable random numbers from a seed. */
export function dice(seed: number): { next: () => number; int: (n: number) => number; pick: <T>(list: readonly T[]) => T; chance: (p: number) => boolean } {
  let s = seed >>> 0 || 1
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return { next, int: (n) => Math.floor(next() * n), pick: (list) => list[Math.floor(next() * list.length)], chance: (p) => next() < p }
}

const NAMES = ['Mia', 'Noah', 'Aiko', 'Omar', 'Zoe', 'Luca', 'Priya', 'Felix', 'Nia', 'Theo', 'Ines', 'Kofi', 'Hana', 'Milo', 'Sana', 'Otto', 'Lena', 'Ravi', 'Juno', 'Emil', 'Tara', 'Hugo', 'Yuki', 'Amir', 'Cleo', 'Finn', 'Rosa', 'Sven', 'Dina', 'Kai', 'Vera', 'Bruno', 'Ayla', 'Jonas', 'Mei', 'Rafa', 'Ivy', 'Tomas', 'Zara', 'Leo', 'Nora', 'Dev', 'Elsa', 'Marlon', 'Gwen', 'Idris', 'Paz', 'Rune', 'Suki', 'Vito', 'Wren', 'Xavi', 'Asha', 'Bodhi', 'Coco', 'Dante', 'Esme', 'Gus', 'Kira', 'Lars']
const STYLES: HairStyle[] = ['short', 'long', 'bun', 'curly', 'spiky', 'bald', 'ponytail', 'bob', 'short', 'long']
const OUTFITS: Outfit[] = ['overalls', 'tee', 'hoodie', 'blazer', 'dress', 'stripes', 'tee', 'hoodie']
const CARS: CarKind[] = ['hatch', 'sedan', 'van', 'pickup', 'sport', 'beetle']

/** Somebody who applied for a job. */
export interface Candidate {
  name: string
  role: RoleId
  look: LookSpec
  car: CarSpec
  traits: Trait[]
  seed: number
}

export function rollLook(d: ReturnType<typeof dice>): LookSpec {
  const style = d.pick(STYLES)
  return {
    hair: d.int(9), style, skin: d.int(5), outfit: d.pick(OUTFITS), top: d.int(10), pants: d.int(6),
    hat: d.chance(0.22) ? d.pick(['straw', 'cap', 'beanie', 'beret'] as const) : 'none', hatColor: d.int(6), glasses: d.chance(0.3), beard: ['short', 'bald', 'spiky', 'curly'].includes(style) && d.chance(0.25)
  }
}

export function rollCandidate(seed: number, role: RoleId, taken: string[] = []): Candidate {
  const d = dice(seed)
  const free = NAMES.filter((n) => !taken.includes(n))
  const traits = new Set<Trait>()
  while (traits.size < 3) traits.add(d.pick(Object.keys(TRAITS) as Trait[]))
  if (traits.has('neat')) traits.delete('messy')
  return {
    name: d.pick(free.length ? free : NAMES), role, look: rollLook(d),
    car: { kind: d.pick(CARS), color: d.int(9), extra: d.pick(['none', 'none', 'none', 'stripes', 'rack', 'flowers'] as const) }, traits: [...traits], seed
  }
}

/** Colour sets that go together: dark, mid, light, accent. */
const SETS = [
  ['#2b2d42', '#5c6484', '#dfe3f0', '#ef6f6c'], ['#1f3a3a', '#3f8f8a', '#d5f0e6', '#f6c945'], ['#4a2545', '#9b5d8f', '#f3d9ec', '#7ad3c0'], ['#3a2a1f', '#a9693f', '#f4e3c8', '#5fa04e'],
  ['#1d2b53', '#3f6ea8', '#d8e8ff', '#ff9f5a'], ['#22252b', '#4a4f5c', '#e8e8ec', '#6cf0c0'], ['#5a2230', '#c0566a', '#ffe0e0', '#ffd166'], ['#24371f', '#5f8f4a', '#e4f0d0', '#e58a8a'],
  ['#2d1f4a', '#7d5fd0', '#e6dcff', '#ff7ab8'], ['#30303a', '#c96442', '#f7e6bd', '#4f8f8a']
]
const MOTTOS: Record<RoleId, string[]> = {
  programmer: ['It works. Why?', 'Ship it', 'Read the error', 'One bug at a time'], ui: ['Less, but better', 'Two pixels left', 'Align it', 'Is it obvious?'], artist2d: ['Squint at it', 'Fewer colours', 'Draw every day'],
  artist3d: ['Mind the topology', 'Apply scale!', 'Low poly, high hopes'], gamedesigner: ['Find the fun', 'Nerf it', 'One more level'], writer: ['Cut a third', 'Show, don’t tell', 'Say it plainly'],
  sound: ['Listen first', 'Mind the peaks', 'Silence counts'], tester: ['Try it twice', 'But what if…', 'It’s never fixed'], researcher: ['Source?', 'Ask why again', 'Read the docs'],
  devops: ['Automate it', 'Not on a Friday', 'Check the logs'], data: ['Plot it first', 'Mean or median?', 'Garbage in…'], security: ['Trust no input', 'Rotate the keys', 'Locked?']
}

/** A workspace that suits somebody, from the dice. */
export function rollWorkspace(seed: number, role: RoleId, traits: Trait[]): Workspace {
  const d = dice(seed ^ 0x5bd1e995)
  const has = (t: Trait) => traits.includes(t)
  const [dark, mid, light, accent] = d.pick(SETS)
  const other = d.pick(SETS)
  const toys = new Set<Toy>()
  if (has('gamer')) toys.add('figure')
  if (has('retro')) toys.add('robot')
  if (has('cats')) toys.add('plush')
  if (has('music')) toys.add('headphones').add('speaker')
  if (has('collector')) toys.add('dino').add('rocket').add('figure')
  if (has('social')) toys.add('photo')
  if (role === 'programmer') toys.add('duck')
  if (role === 'artist2d' || role === 'artist3d') toys.add('camera')
  const want = has('minimal') ? 1 : has('collector') || has('messy') ? 5 : 3
  while (toys.size < want) toys.add(d.pick(TOYS))
  return {
    monitors: has('retro') ? 'crt' : has('minimal') ? d.pick(['laptop', 'ultrawide'] as const) : role === 'programmer' ? d.pick(['dual', 'portrait', 'stacked', 'triple'] as const) : role === 'writer' ? d.pick(['single', 'portrait', 'laptop'] as const) : d.pick(['single', 'dual', 'ultrawide', 'stacked', 'portrait', 'triple'] as const),
    bezel: d.pick(['#22252b', '#e8e2d4', '#4a4f5c', dark]),
    editor: d.pick([['#12231f', '#c8e6d4', '#5fd38a', '#8fd3ff', '#f0c75e'], ['#1b1d2b', '#cdd3f0', '#ff7ab8', '#7ad3ff', '#ffd166'], ['#fbf3dd', '#5b3320', '#3f8f3a', '#3f6ea8', '#c0392b'], ['#101418', '#d5dce3', '#ff9f5a', '#6cf0c0', '#b79cff'], ['#0d1b2a', '#d8e8ff', '#7cc4ea', '#f6c945', '#ef6f6c']] as Workspace['editor'][]),
    keyboard: { size: has('minimal') ? 'tiny' : d.pick(['full', 'compact', 'split', 'tiny', 'compact'] as const), case: d.pick([dark, light, mid]), keys: d.pick([light, dark, other[2]]), accent, glow: has('gamer') || d.chance(0.25) ? accent : null },
    mouse: { shape: has('gamer') ? 'gaming' : d.pick(['classic', 'gaming', 'ball', 'vertical'] as const), color: d.pick([dark, light, mid]), accent },
    pad: { wide: has('gamer') || d.chance(0.4), pattern: d.pick(['plain', 'stripes', 'checker', 'waves', 'dots', 'sunset'] as const), colors: [dark, mid, accent], art: null },
    mug: d.pick([accent, mid, other[1], light]),
    lamp: has('retro') ? 'lava' : has('books') ? 'banker' : has('night') ? 'moon' : d.pick(['arm', 'none', 'arm', 'moon'] as const),
    plant: has('plants') ? d.pick(['bonsai', 'flower', 'succulent'] as const) : has('minimal') ? 'none' : d.pick(['none', 'cactus', 'succulent', 'flower'] as const),
    toys: [...toys].slice(0, want + 1),
    strip: has('gamer') || d.chance(0.2) ? accent : null,
    motto: d.pick(MOTTOS[role])
  }
}

/** What a new desk has before its owner has bought anything. */
export const PLAIN: Workspace = {
  monitors: 'single', bezel: '#d9cfb8', editor: ['#12231f', '#c8e6d4', '#5fd38a', '#8fd3ff', '#f0c75e'], keyboard: { size: 'full', case: '#e6dfcc', keys: '#c4bba4', accent: '#a9a08a', glow: null },
  mouse: { shape: 'classic', color: '#e6dfcc', accent: '#a9a08a' }, pad: { wide: false, pattern: 'plain', colors: ['#5d5b66', '#5d5b66', '#5d5b66'], art: null }, mug: '#f7f3ea', lamp: 'none', plant: 'none', toys: [], strip: null, motto: ''
}

/** A worker's desk as it is today: the pieces they've bought, the rest plain. */
export function workspaceOf(w: Pick<Worker, 'wish' | 'bought'>): Workspace {
  const has = (p: Piece) => w.bought.includes(p)
  const { wish } = w
  return {
    monitors: has('monitors') ? wish.monitors : 'single',
    bezel: has('monitors') ? wish.bezel : PLAIN.bezel,
    editor: wish.editor,
    keyboard: has('keyboard') ? wish.keyboard : PLAIN.keyboard,
    mouse: has('mouse') ? wish.mouse : PLAIN.mouse,
    pad: has('pad') ? wish.pad : PLAIN.pad,
    mug: has('mug') ? wish.mug : PLAIN.mug,
    lamp: has('lamp') ? wish.lamp : 'none',
    plant: has('plant') ? wish.plant : 'none',
    toys: has('toys') ? wish.toys : [],
    strip: has('strip') ? wish.strip : null,
    motto: wish.motto
  }
}

/** What each piece is called in "Mia bought …". */
export function pieceName(p: Piece, w: Workspace): string {
  switch (p) {
    case 'mug': return 'a mug of their own'
    case 'pad': return w.pad.art ? 'a mousepad they drew themselves' : `a ${w.pad.pattern === 'plain' ? 'new' : w.pad.pattern} mousepad`
    case 'keyboard': return `a ${w.keyboard.size === 'split' ? 'split' : w.keyboard.size === 'tiny' ? 'tiny' : w.keyboard.size === 'compact' ? 'compact' : 'full-size'} keyboard${w.keyboard.glow ? ' that glows' : ''}`
    case 'mouse': return w.mouse.shape === 'ball' ? 'a trackball' : w.mouse.shape === 'vertical' ? 'an upright mouse' : w.mouse.shape === 'gaming' ? 'a gaming mouse' : 'a new mouse'
    case 'plant': return w.plant === 'none' ? 'nothing green after all' : `a ${w.plant}`
    case 'toys': return w.toys.length === 1 ? `a ${w.toys[0]}` : 'things for the desk'
    case 'lamp': return w.lamp === 'none' ? 'no lamp after all' : `a ${w.lamp === 'arm' ? 'desk' : w.lamp} lamp`
    case 'monitors': return { single: 'a better monitor', dual: 'a second monitor', stacked: 'a monitor to put on top', ultrawide: 'an ultrawide monitor', portrait: 'an upright monitor', triple: 'two more monitors', laptop: 'a laptop', crt: 'an old tube monitor' }[w.monitors]
    case 'strip': return w.strip ? 'a light strip' : 'curtains'
  }
}

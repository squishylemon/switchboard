// The catalogue's families: one drawn shape each, in the styles that suit it.
// Saves keep `family.style`. Never rename a family, change its size or take a style away; adding is fine.
import type { Item } from '../office.ts'
import type { Family } from './types.ts'

const K = 1e3

/** Styles that go together: things of wood and board, cushions, metal, pottery, cloth, the garden and the car park. */
const HARD = 'pallet rustic farmhouse nordic minimal midcentury industrial retro bamboo zen pixel victorian gothic castle steampunk deco cyber space royal'
const SOFT = 'nordic minimal midcentury retro diner wicker candy victorian gothic deco cyber space royal'
const METAL = 'minimal industrial retro diner pixel nautical victorian gothic steampunk deco cyber space'
const CLAY = 'minimal nordic zen mosaic candy retro castle victorian deco royal'
const CLOTH = 'nordic farmhouse retro nautical mosaic zen pixel candy toadstool victorian castle deco cyber royal'
const GARDEN = 'pallet rustic farmhouse nordic industrial bamboo zen nautical mosaic victorian gothic castle toadstool'
const LOT = 'minimal industrial retro diner pixel nautical candy steampunk deco cyber space'

/** A set with some more and some fewer: of(HARD, '+candy -zen'). */
const of = (set: string, but = ''): string[] => {
  const all = new Set(set.split(' '))
  for (const s of but.split(' ').filter(Boolean)) if (s[0] === '-') all.delete(s.slice(1)); else all.add(s.slice(1))
  return [...all]
}

type More = Pick<Family, 'turns' | 'quarter' | 'note'>
const T4: More = { turns: 4 }
const TQ: More = { turns: 2, quarter: true }
const make = (place: Family['place']) =>
  (id: string, name: string, kind: Family['kind'], price: number, w: number, h: number, styles: string[], gives?: Item['gives'] | null, more?: More): Family =>
    ({ id, name, kind, place, price: price * K, w, h, ...more, ...(gives && { gives }), styles })
const inside = make('in')
const wall = (id: string, name: string, price: number, w: number, styles: string[], note?: string): Family => make('wall')(id, name, 'wall', price, w, 1, styles, null, note ? { note } : undefined)
const floor = (id: string, name: string, price: number, w: number, h: number, styles: string[], more?: More): Family => make('floor')(id, name, 'floor', price, w, h, styles, null, more)
const out = make('out')
const park = make('parking')

export const FAMILIES: Family[] = [
  /* ---------- Work ---------- */
  inside('bookcase', 'bookcase', 'work', 120, 2, 1, of(HARD, '+candy +toadstool'), { calm: 25 }),
  inside('drawers', 'chest of drawers', 'work', 90, 2, 1, of(HARD, '+candy +nautical +wicker')),
  inside('sideboard', 'sideboard', 'work', 140, 3, 1, of(HARD, '-pallet -castle +mosaic +diner')),
  inside('lectern', 'lectern', 'work', 70, 1, 1, of(HARD, '-pallet -bamboo -retro +nautical')),
  inside('letterrack', 'letter rack', 'work', 80, 2, 1, of(HARD, '-castle -royal +nautical')),
  inside('toolchest', 'tool chest', 'work', 90, 1, 1, of('pallet industrial retro diner pixel candy castle steampunk cyber space')),
  inside('drawingtable', 'drawing table', 'work', 160, 2, 1, of(HARD, '-castle -gothic -royal -pixel'), { calm: 20 }),
  inside('roundtable', 'round table', 'work', 280, 2, 2, of(HARD, '-pallet +mosaic +diner +toadstool'), { chat: 25 }),
  inside('magazines', 'magazine rack', 'work', 40, 1, 1, of('pallet nordic minimal midcentury industrial retro wicker bamboo diner victorian deco cyber')),
  /* ---------- Kitchen ---------- */
  inside('barstool', 'bar stool', 'kitchen', 25, 1, 1, of(SOFT, '-gothic +industrial +rustic +bamboo +toadstool +nautical'), { rest: 10 }),
  inside('bar', 'bar', 'kitchen', 260, 3, 1, of(HARD, '-minimal -zen +nautical +diner +mosaic'), { drink: 60, chat: 20 }),
  inside('dresser', 'crockery dresser', 'kitchen', 150, 2, 1, of('rustic farmhouse nordic minimal midcentury retro bamboo mosaic victorian gothic deco royal')),
  inside('island', 'kitchen island', 'kitchen', 340, 3, 2, of(HARD, '-gothic -bamboo +mosaic +diner'), { food: 60, chat: 20 }, TQ),
  inside('stove', 'stove', 'kitchen', 280, 1, 1, of('rustic farmhouse minimal retro diner candy pixel industrial victorian castle steampunk mosaic space'), { food: 70 }),
  inside('sink', 'kitchen sink', 'kitchen', 110, 2, 1, of('pallet farmhouse nordic minimal midcentury industrial retro diner mosaic victorian deco space'), { drink: 50 }),
  inside('espresso', 'espresso bar', 'kitchen', 240, 2, 1, of('pallet nordic minimal midcentury industrial retro diner victorian steampunk deco cyber space'), { drink: 75, rest: 10 }),
  inside('cakestand', 'cake stand', 'kitchen', 45, 1, 1, of(CLAY, '-castle -zen +farmhouse +diner +toadstool'), { food: 30 }),
  inside('pantry', 'pantry cupboard', 'kitchen', 130, 1, 1, of('pallet rustic farmhouse nordic minimal midcentury industrial retro bamboo candy victorian castle'), { food: 50 }),
  inside('lemonade', 'lemonade stand', 'kitchen', 120, 2, 1, of('pallet rustic farmhouse nautical candy retro bamboo diner pixel'), { drink: 55 }),
  inside('bistro', 'bistro table', 'kitchen', 90, 2, 1, of('rustic nordic minimal midcentury industrial retro wicker bamboo mosaic diner candy victorian deco'), { food: 15, chat: 20 }),
  inside('soda', 'soda fountain', 'kitchen', 210, 1, 1, of('retro diner candy pixel industrial steampunk deco cyber space'), { drink: 65 }),
  /* ---------- Fun ---------- */
  inside('boardgames', 'board game cabinet', 'fun', 160, 1, 1, of('rustic farmhouse nordic minimal midcentury retro pixel candy toadstool victorian gothic castle'), { fun: 30, chat: 10 }),
  inside('radio', 'radio', 'fun', 60, 1, 1, of(METAL, '-gothic +nordic +midcentury +candy'), { fun: 20 }),
  inside('guitar', 'guitar on a stand', 'fun', 90, 1, 1, of('rustic nordic retro bamboo pixel candy diner nautical gothic steampunk cyber space'), { fun: 25 }),
  inside('drums', 'drum kit', 'fun', 340, 2, 2, of('retro diner pixel candy nautical industrial gothic steampunk cyber space'), { fun: 50 }),
  inside('organ', 'organ', 'fun', 900, 2, 1, of('retro diner pixel victorian gothic steampunk deco cyber space royal'), { fun: 35, calm: 30 }),
  inside('airhockey', 'air hockey table', 'fun', 480, 4, 2, of('minimal retro diner pixel candy nautical industrial cyber space'), { fun: 65, chat: 20 }, TQ),
  inside('cardtable', 'card table', 'fun', 180, 2, 2, of('pallet rustic nordic midcentury retro diner nautical pixel victorian gothic castle steampunk deco royal'), { fun: 40, chat: 30 }),
  inside('toybox', 'toy box', 'fun', 50, 1, 1, of('pallet farmhouse nordic wicker retro pixel candy nautical toadstool castle space'), { fun: 15 }),
  inside('puppets', 'puppet theatre', 'fun', 160, 2, 1, of('farmhouse retro pixel candy toadstool victorian gothic castle deco royal'), { fun: 25 }),
  inside('musicbox', 'music box', 'fun', 70, 1, 1, of('farmhouse zen mosaic candy toadstool victorian gothic steampunk deco royal'), { calm: 20 }),
  inside('swing', 'indoor swing', 'fun', 220, 2, 1, of('pallet rustic nordic minimal retro wicker bamboo candy toadstool nautical space'), { fun: 35, rest: 15 }),
  inside('terrarium', 'terrarium', 'fun', 170, 2, 1, of('rustic nordic minimal midcentury industrial bamboo zen toadstool victorian gothic steampunk deco cyber'), { calm: 30 }),
  /* ---------- Comfort ---------- */
  inside('couch', 'couch', 'comfort', 220, 3, 1, of(SOFT, '+pallet +rustic +farmhouse +industrial +bamboo +pixel +castle +steampunk +nautical +toadstool'), { rest: 50, chat: 15 }, T4),
  inside('loveseat', 'loveseat', 'comfort', 150, 2, 1, of(SOFT, '+farmhouse +bamboo +pixel +nautical +toadstool'), { rest: 40, chat: 10 }, T4),
  inside('easychair', 'easy chair', 'comfort', 110, 1, 1, of(SOFT, '+rustic +farmhouse +industrial +pixel +castle +steampunk +nautical +toadstool'), { rest: 35 }, T4),
  inside('rocker', 'rocking chair', 'comfort', 95, 1, 1, of('rustic farmhouse nordic midcentury wicker bamboo retro nautical candy victorian gothic steampunk'), { rest: 30, calm: 10 }, T4),
  inside('daybed', 'daybed', 'comfort', 280, 3, 1, of('pallet nordic minimal midcentury wicker bamboo zen mosaic retro victorian deco space royal'), { rest: 60 }),
  inside('bench', 'bench', 'comfort', 70, 2, 1, of(HARD, '+wicker +mosaic +nautical +candy'), { rest: 20, chat: 10 }, T4),
  inside('footstool', 'footstool', 'comfort', 20, 1, 1, of(SOFT, '+rustic +pixel +nautical +toadstool'), { rest: 15 }),
  inside('sidetable', 'side table', 'comfort', 35, 1, 1, of(HARD, '+wicker +mosaic +diner +candy +nautical +toadstool')),
  inside('lowtable', 'low table', 'comfort', 70, 2, 1, of(HARD, '+wicker +mosaic +candy'), null, TQ),
  inside('standinglamp', 'standing lamp', 'comfort', 45, 1, 1, of(METAL, '+rustic +nordic +midcentury +bamboo +zen +candy +toadstool +royal')),
  inside('heater', 'heater', 'comfort', 380, 1, 1, of('rustic farmhouse nordic minimal midcentury industrial retro mosaic victorian castle steampunk deco cyber'), { calm: 30, rest: 15 }),
  inside('nook', 'reading nook', 'comfort', 420, 2, 2, of('pallet nordic midcentury wicker bamboo zen candy toadstool victorian gothic castle nautical space'), { rest: 45, calm: 30 }),
  inside('canopybed', 'canopy bed', 'comfort', 850, 3, 2, of('rustic farmhouse bamboo zen candy toadstool victorian gothic castle deco royal'), { rest: 85, calm: 10 }),
  inside('candles', 'candle stand', 'comfort', 40, 1, 1, of('rustic nordic minimal industrial zen mosaic nautical victorian gothic castle deco royal'), { calm: 10 }),
  /* ---------- Decor ---------- */
  inside('flowerpot', 'flower pot', 'decor', 20, 1, 1, of(CLAY, '+pallet +wicker +farmhouse +pixel +toadstool +industrial +space')),
  inside('vase', 'vase', 'decor', 30, 1, 1, of(CLAY, '+midcentury +pixel +nautical +gothic +space')),
  inside('bust', 'bust', 'decor', 180, 1, 1, of('minimal pixel mosaic candy gothic castle steampunk deco cyber royal'), null, { note: 'Nobody remembers who it was.' }),
  inside('pillar', 'pillar', 'decor', 110, 1, 1, of('rustic bamboo zen mosaic candy pixel victorian gothic castle steampunk deco cyber royal')),
  inside('tallclock', 'grandfather clock', 'decor', 260, 1, 1, of('rustic farmhouse nordic midcentury retro pixel candy nautical victorian gothic castle steampunk deco royal')),
  inside('coatstand', 'coat stand', 'decor', 35, 1, 1, of(HARD, '-castle -royal +diner +candy')),
  inside('umbrellas', 'umbrella stand', 'decor', 25, 1, 1, of('nordic minimal industrial wicker bamboo zen mosaic nautical candy toadstool victorian steampunk deco')),
  inside('mirror', 'standing mirror', 'decor', 90, 1, 1, of(HARD, '-pallet +wicker +mosaic +nautical +candy')),
  inside('partition', 'partition', 'decor', 60, 2, 1, of(HARD, '-space +wicker +mosaic +candy'), null, TQ),
  inside('showcase', 'display case', 'decor', 240, 2, 1, of('rustic nordic minimal midcentury industrial retro pixel nautical victorian gothic castle steampunk deco cyber space royal')),
  inside('plantstand', 'plant stand', 'decor', 60, 1, 1, of('pallet rustic farmhouse nordic minimal midcentury industrial retro wicker bamboo mosaic victorian deco')),
  inside('floorlantern', 'floor lantern', 'decor', 40, 1, 1, of('rustic farmhouse nordic minimal wicker bamboo zen mosaic nautical toadstool gothic castle cyber')),
  inside('orrery', 'orrery', 'decor', 450, 1, 1, of('midcentury pixel zen nautical victorian gothic steampunk deco cyber space royal'), { calm: 20 }, { note: 'All the planets, and one screw left over.' }),
  inside('robot', 'robot', 'decor', 950, 1, 1, of('pallet minimal retro diner pixel candy castle steampunk deco cyber space royal'), null, { note: 'Says hello. Does nothing else, very well.' }),
  inside('teddy', 'giant teddy bear', 'decor', 75, 1, 1, of('farmhouse nordic wicker retro pixel candy nautical toadstool victorian gothic space'), { rest: 10 }),
  inside('chest', 'treasure chest', 'decor', 110, 1, 1, of('pallet rustic bamboo pixel nautical candy mosaic gothic castle steampunk space royal')),
  inside('throne', 'throne', 'decor', 1800, 1, 1, of('rustic pixel candy toadstool gothic castle steampunk deco cyber royal'), { rest: 40 }, { turns: 4, note: 'For whoever fixed the build.' }),
  inside('waterfeature', 'water feature', 'decor', 800, 2, 1, of('rustic minimal bamboo zen mosaic castle steampunk deco cyber space'), { calm: 45 }),
  /* ---------- For the pets ---------- */
  inside('petbed', 'pet bed', 'comfort', 30, 1, 1, of('pallet farmhouse nordic minimal wicker retro candy nautical toadstool victorian castle space royal'), null, { note: 'Whether they use it is up to them.' }),
  inside('petbowls', 'pet bowls', 'kitchen', 15, 1, 1, of(CLAY, '-zen +rustic +pixel +diner +nautical +space'), null, { note: 'Fills itself. Nobody here goes hungry.' }),
  inside('scratcher', 'scratching post', 'fun', 35, 1, 1, of('rustic nordic minimal wicker retro bamboo pixel candy toadstool nautical castle'), null, { note: 'Saves the couch.' }),
  inside('pettunnel', 'pet tunnel', 'fun', 45, 2, 1, of('nordic retro wicker pixel candy toadstool nautical industrial castle cyber space'), null, { turns: 2, quarter: true, note: 'In at one end, out at the other, again.' }),
  inside('pettoys', 'pet toy basket', 'fun', 20, 1, 1, of('pallet farmhouse nordic wicker retro bamboo pixel candy nautical'), null, { note: 'Everything in it squeaks.' }),
  inside('hutch', 'hutch', 'comfort', 120, 2, 1, of('pallet rustic farmhouse nordic candy toadstool bamboo castle victorian'), null, { note: 'For the smallest colleagues.' }),

  /* ---------- On the wall ---------- */
  wall('wallmirror', 'wall mirror', 60, 1, of(HARD, '-pallet +mosaic +candy +nautical')),
  wall('sconce', 'wall lamp', 35, 1, of(METAL, '+rustic +mosaic +candy +castle +toadstool +royal')),
  wall('tapestry', 'tapestry', 120, 2, of('rustic nordic retro mosaic zen pixel nautical toadstool victorian gothic castle deco royal')),
  wall('curtains', 'curtains', 90, 3, of('farmhouse nordic minimal retro bamboo nautical candy diner victorian gothic castle deco royal')),
  wall('wallplanter', 'wall planter', 30, 1, of('pallet rustic nordic minimal midcentury industrial wicker bamboo mosaic retro')),
  wall('banner', 'banner', 25, 1, of('pixel nautical candy toadstool zen gothic castle deco cyber space royal')),
  wall('coathooks', 'row of coat hooks', 30, 2, of('pallet rustic farmhouse nordic minimal midcentury industrial retro nautical candy victorian castle steampunk')),
  wall('corkboard', 'corkboard', 35, 2, of('pallet farmhouse nordic minimal midcentury industrial retro pixel candy bamboo')),
  wall('menuboard', 'menu board', 45, 2, of('pallet rustic farmhouse diner retro nautical candy industrial deco cyber')),
  wall('cuckoo', 'cuckoo clock', 80, 1, of('rustic farmhouse nordic retro pixel candy toadstool victorian gothic castle steampunk space'), 'On the hour, mostly.'),
  wall('plates', 'plate rack', 55, 2, of('rustic farmhouse nordic minimal midcentury mosaic retro diner victorian royal')),
  wall('roundwindow', 'round window', 140, 2, of('rustic nordic minimal mosaic zen nautical pixel candy toadstool gothic castle steampunk deco space')),
  wall('wallpanel', 'wall panel', 50, 2, of('pallet rustic nordic minimal midcentury industrial bamboo mosaic zen gothic castle deco cyber')),
  wall('barometer', 'barometer', 55, 1, of('rustic midcentury industrial nautical victorian gothic steampunk deco space'), 'Today: indoors.'),
  wall('wallcase', 'wall cabinet', 70, 2, of(HARD, '-castle -royal +mosaic +diner')),
  wall('calendar', 'calendar', 15, 1, of('farmhouse nordic minimal retro pixel candy nautical zen cyber')),
  wall('triptych', 'triptych', 130, 3, of('nordic minimal midcentury retro mosaic zen pixel nautical gothic castle deco cyber')),
  wall('garland', 'garland', 35, 4, of('farmhouse retro pixel candy nautical toadstool wicker victorian castle space')),
  wall('crest', 'crest', 90, 1, of('rustic pixel nautical candy toadstool gothic castle steampunk deco space royal'), 'The studio’s own, as of today.'),

  /* ---------- On the floor ---------- */
  floor('doormat', 'doormat', 20, 2, 1, of(CLOTH, '-royal +wicker +industrial +diner')),
  floor('smallrug', 'small rug', 45, 3, 2, of(CLOTH, '+minimal +midcentury +wicker +space'), TQ),
  floor('squarerug', 'square rug', 60, 3, 3, of(CLOTH, '+minimal +midcentury +diner +gothic')),
  floor('arearug', 'area rug', 70, 4, 3, of(CLOTH, '+minimal +midcentury +wicker +gothic +space'), TQ),
  floor('ovalrug', 'oval rug', 85, 5, 3, of(CLOTH, '-castle +minimal +midcentury +wicker +space'), TQ),
  floor('longrunner', 'long runner', 55, 5, 1, of(CLOTH, '+minimal +wicker +gothic +diner'), TQ),
  floor('grandrug', 'grand rug', 240, 6, 4, of(CLOTH, '-farmhouse +midcentury +gothic +space'), TQ),
  floor('inlay', 'floor inlay', 320, 4, 4, of('minimal nautical mosaic zen pixel diner candy gothic castle steampunk deco cyber space royal')),

  /* ---------- In the garden ---------- */
  out('gardenbench', 'garden bench', 'comfort', 90, 2, 1, of(GARDEN, '+minimal +candy +deco'), { rest: 20, chat: 10 }, T4),
  out('gardentable', 'garden table', 'comfort', 160, 3, 2, of(GARDEN, '-gothic -castle +minimal +wicker +candy'), { food: 20, chat: 25 }),
  out('parasol', 'parasol', 'comfort', 70, 1, 1, of('nordic minimal retro wicker bamboo nautical mosaic candy diner toadstool')),
  out('gardenswing', 'garden swing', 'fun', 240, 3, 1, of('pallet rustic farmhouse nordic wicker bamboo nautical candy victorian'), { fun: 20, rest: 25 }),
  out('gazebo', 'gazebo', 'comfort', 1600, 4, 4, of('rustic farmhouse nordic bamboo zen nautical mosaic candy victorian gothic castle deco royal'), { calm: 40, chat: 20 }),
  out('pergola', 'pergola', 'decor', 620, 4, 2, of('pallet rustic farmhouse nordic minimal industrial bamboo zen mosaic victorian')),
  out('gardenarch', 'garden arch', 'decor', 180, 2, 1, of(GARDEN, '-pallet -industrial +candy +royal')),
  out('fence', 'fence', 'decor', 15, 2, 1, of(GARDEN, '-mosaic +minimal +pixel +candy +royal'), null, TQ),
  out('gardenlantern', 'garden lantern', 'decor', 45, 1, 1, of(GARDEN, '-pallet +minimal +steampunk +cyber')),
  out('streetlamp', 'street lamp', 'decor', 120, 1, 1, of('rustic minimal industrial retro nautical candy toadstool victorian gothic steampunk deco cyber space')),
  out('gardenfountain', 'garden fountain', 'decor', 1400, 3, 3, of('minimal zen mosaic candy victorian gothic castle steampunk deco royal'), { calm: 40 }),
  out('birdbath', 'birdbath', 'decor', 60, 1, 1, of('rustic minimal zen mosaic candy toadstool victorian gothic castle deco')),
  out('birdhouse', 'birdhouse', 'decor', 40, 1, 1, of('pallet rustic farmhouse nordic bamboo pixel nautical candy toadstool victorian castle space')),
  out('gardenstatue', 'garden statue', 'decor', 350, 1, 1, of('rustic minimal zen pixel mosaic gothic castle steampunk deco royal')),
  out('gnome', 'gnome', 'decor', 25, 1, 1, of('rustic farmhouse retro pixel nautical candy toadstool zen gothic castle steampunk cyber space royal'), null, { note: 'Wasn’t he over there yesterday?' }),
  out('flowerbox', 'flower box', 'decor', 40, 2, 1, of(GARDEN, '-gothic +minimal +wicker +candy +royal'), null, TQ),
  out('raisedbed', 'raised bed', 'decor', 80, 3, 2, of('pallet rustic farmhouse nordic minimal industrial bamboo zen castle')),
  out('gardenpond', 'garden pond', 'decor', 480, 3, 2, of('rustic minimal zen mosaic toadstool castle deco'), { calm: 30 }),
  out('firepit', 'fire pit', 'comfort', 190, 2, 2, of('rustic minimal industrial zen mosaic nautical castle steampunk space'), { calm: 20, chat: 25 }),
  out('grill', 'grill', 'kitchen', 150, 2, 1, of('pallet rustic minimal industrial retro diner mosaic castle steampunk space'), { food: 50, chat: 15 }),
  out('hottub', 'hot tub', 'comfort', 1100, 2, 2, of('rustic nordic minimal bamboo zen mosaic candy deco cyber space royal'), { rest: 60, chat: 15 }),
  out('mailbox', 'mailbox', 'decor', 35, 1, 1, of('pallet rustic farmhouse minimal industrial retro diner pixel nautical candy toadstool victorian castle steampunk space')),
  out('flagpole', 'flagpole', 'decor', 110, 1, 1, of('rustic minimal nautical bamboo pixel candy castle deco space royal')),
  out('kiosk', 'food kiosk', 'kitchen', 900, 3, 2, of('pallet farmhouse minimal retro bamboo diner nautical candy pixel zen cyber'), { food: 60, drink: 40 }),
  out('treehouse', 'treehouse', 'fun', 2600, 3, 3, of('pallet rustic nordic bamboo nautical pixel candy toadstool castle steampunk'), { fun: 50, calm: 20 }),
  out('greenhouse', 'greenhouse', 'decor', 1900, 4, 3, of('pallet farmhouse nordic minimal industrial victorian steampunk deco space'), { calm: 35 }),
  out('shed', 'garden shed', 'decor', 700, 3, 2, of('pallet rustic farmhouse nordic minimal bamboo nautical candy toadstool castle')),
  out('pethouse', 'pet house', 'comfort', 130, 2, 1, of('pallet rustic farmhouse nordic minimal pixel nautical candy toadstool castle space royal')),
  out('wishingwell', 'wishing well', 'decor', 420, 2, 2, of('rustic farmhouse bamboo zen mosaic pixel candy toadstool gothic castle')),
  out('steppingstones', 'stepping stones', 'decor', 25, 2, 1, of('rustic minimal zen mosaic pixel candy toadstool castle space'), null, TQ),
  out('deck', 'deck', 'decor', 220, 4, 3, of('pallet rustic nordic minimal bamboo zen nautical mosaic diner'), null, TQ),

  /* ---------- In the car park ---------- */
  park('charger', 'charging point', 'work', 350, 1, 1, of(LOT)),
  park('carport', 'carport', 'decor', 780, 2, 3, of('pallet rustic nordic minimal industrial bamboo retro diner deco cyber space')),
  park('wheelstop', 'wheel stop', 'decor', 15, 2, 1, of('minimal industrial rustic diner pixel candy nautical castle')),
  park('bollard', 'bollard', 'decor', 20, 1, 1, of(LOT, '+rustic +castle +royal')),
  park('baysign', 'bay sign', 'decor', 40, 1, 1, of(LOT, '+rustic +farmhouse +victorian +royal')),
  park('baypaint', 'bay paint', 'decor', 120, 2, 3, of('minimal retro diner pixel candy nautical mosaic deco cyber royal')),
  park('bikeshelter', 'bike shelter', 'decor', 420, 3, 1, of('pallet rustic nordic minimal industrial bamboo retro nautical deco')),
  park('kerbplanter', 'kerb planter', 'decor', 60, 2, 1, of('pallet rustic nordic minimal industrial mosaic zen castle deco')),
  park('carwash', 'car wash', 'fun', 2400, 2, 3, of('minimal industrial retro diner candy pixel steampunk cyber space')),
  park('airpump', 'air pump', 'work', 90, 1, 1, of('industrial retro diner pixel nautical steampunk cyber space'))
]

export const FAMILY: Record<string, Family> = Object.fromEntries(FAMILIES.map((f) => [f.id, f]))

/** Better names than “<Style> <family>”, by item id. */
export const NAMES: Record<string, string> = {
  'gnome.space': 'Astronaut gnome', 'gnome.nautical': 'Sailor gnome', 'gnome.castle': 'Knight gnome', 'gnome.gothic': 'Vampire gnome', 'gnome.royal': 'King gnome',
  'gnome.zen': 'Meditating gnome', 'gnome.farmhouse': 'Farmer gnome', 'gnome.steampunk': 'Inventor gnome', 'gnome.cyber': 'Hacker gnome', 'gnome.candy': 'Sweet-toothed gnome',
  'robot.pallet': 'Scrap robot', 'robot.castle': 'Knight robot', 'robot.royal': 'Butler robot', 'robot.diner': 'Waiter robot', 'robot.retro': 'Tin robot',
  'teddy.space': 'Astronaut teddy bear', 'teddy.nautical': 'Sailor teddy bear', 'teddy.gothic': 'Bat-winged teddy bear',
  'roundwindow.nautical': 'Porthole', 'roundwindow.gothic': 'Rose window', 'roundwindow.zen': 'Moon window',
  'chest.nautical': 'Pirate chest', 'birdhouse.castle': 'Bird castle', 'birdhouse.space': 'Bird space station', 'pethouse.castle': 'Pet castle', 'pethouse.royal': 'Pet palace',
  'puppets.gothic': 'Haunted puppet theatre', 'treehouse.nautical': 'Crow’s nest treehouse', 'treehouse.castle': 'Treetop fort', 'shed.nautical': 'Boathouse shed',
  'gardenpond.zen': 'Koi pond', 'fence.castle': 'Battlement', 'fence.royal': 'Golden railing', 'fence.farmhouse': 'Picket fence', 'bookcase.toadstool': 'Hollow-tree bookcase'
}

/** Which old item people use a family like: they sit, eat and play there the same way. Without one it's only looked at. */
export const ACTS: Record<string, string> = {
  bookcase: 'books', drawingtable: 'easel', roundtable: 'meeting', bar: 'snackbar', island: 'counter', stove: 'pizzaoven', sink: 'cooler', espresso: 'coffee', pantry: 'fridge', cakestand: 'fruit',
  lemonade: 'teatrolley', bistro: 'table', soda: 'cooler', barstool: 'pouf', boardgames: 'chess', radio: 'jukebox', guitar: 'recordplayer', drums: 'recordplayer', organ: 'piano', airhockey: 'pingpong',
  cardtable: 'chess', toybox: 'gumball', puppets: 'railway', musicbox: 'recordplayer', swing: 'hammock', terrarium: 'aquarium', couch: 'sofa', loveseat: 'sofa', easychair: 'armchair', rocker: 'armchair',
  daybed: 'hammock', bench: 'sofa', footstool: 'pouf', heater: 'fireplace', nook: 'beanbag', canopybed: 'nappod', orrery: 'telescope', throne: 'armchair', waterfeature: 'fountain'
}

/** Outside, people and cars go over these. */
export const FLAT: string[] = ['steppingstones', 'deck', 'wheelstop', 'baypaint']
/** And under these: only their posts are in the way. */
export const ROOFED: string[] = ['gazebo', 'pergola', 'gardenarch', 'carport', 'carwash', 'parasol']

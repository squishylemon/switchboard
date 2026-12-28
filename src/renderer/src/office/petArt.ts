/**
 * The office's pets, in the same pixels as the studio's cat (room/art.ts): seen from the side, a dark outline, feet at (x, y).
 *
 *   drawPet(g, x, y, look, pose, dir, t)     t in seconds. With reduced motion pass t = 0 all the time: every pose has a good first frame.
 *   petSize(kind, pose)                      how wide and high it is, for clicks and hearts above it
 *   PET_POSES, PET_COATS, ACCESSORIES        what there is, with names for the shop
 *
 * They only look left and right, like the cat. While one walks up or down, keep the last of the two; 'up' and 'down' count as right.
 * 'own' is what only this kind does: the cat kneads something warm (its tail hangs below the edge, so y is the top of the thing),
 * the rabbit leaps, the tortoise crosses with a flag, the dog greets, the duck leads ducklings, the robot charges.
 * 'swim' is for the duck on the pond; for all others it's 'stand'.
 */
import { C, outline, paint, type Dir, type Px } from '../room/art'

export type PetKind = 'cat' | 'rabbit' | 'tortoise' | 'dog' | 'duck' | 'robot'
export type PetPose = 'stand' | 'walk' | 'sit' | 'sleep' | 'pat' | 'own' | 'swim'
export type PetNeck = 'collar' | 'bandana' | 'bow' | 'bell'
export type PetHead = 'party' | 'crown'
export type PetBack = 'jumper' | 'wings' | 'cape'
export interface PetLook {
  kind: PetKind
  /** Index into PET_COATS[kind]; anything else is the first. */
  coat: number
  /** Not on ducks and tortoises: it's left out there. */
  neck?: PetNeck
  head?: PetHead
  back?: PetBack
}

export const PET_KINDS: PetKind[] = ['cat', 'rabbit', 'tortoise', 'dog', 'duck', 'robot']
export const PET_POSES: PetPose[] = ['stand', 'walk', 'sit', 'sleep', 'pat', 'own', 'swim']
export const ACCESSORIES: { neck: PetNeck[]; head: PetHead[]; back: PetBack[] } = { neck: ['collar', 'bandana', 'bow', 'bell'], head: ['party', 'crown'], back: ['jumper', 'wings', 'cape'] }
export const hasNeck = (kind: PetKind): boolean => kind !== 'duck' && kind !== 'tortoise'

/* ---------- Coats ---------- */

/** Colours by the letters in the drawings. A letter that's missing takes the one after the arrow in FALL. */
type Coat = { name: string } & Record<string, string>
const FALL: Record<string, string> = { H: 'o', P: 'o', D: 'o', e: 'H', t: 'P', f: 'o', q: 'D', w: 'o', n: 'H', k: 'g', I: 'p', T: 'w', W: 'P', V: 'W', S: 's', d: 's', r: 'd', m: 'M', j: 'm', z: 'x', B: 'b', c: 'j' }
const coat = (name: string, colours: string): Coat => {
  const c: Coat = { name }
  for (const part of colours.split(' ')) c[part[0]] = `#${part.slice(1)}`
  return c
}

export const PET_COATS: Record<PetKind, Coat[]> = {
  // o fur, H head, e ears, t tail, f feet, P haunch, D stripes, w belly, g eyes, k shut eyes, p nose
  cat: [
    coat('Ginger', 'oe3964a Db9662b wfff0d8 g3d5c2c pe58a8a k7a3d1c'),
    coat('Black', 'o4a4350 D3a3440 w5d5563 gf2c94c pc98a92 kd9c9b0'),
    coat('Snow', 'of6efe2 Ddcd0c0 wffffff g4a86b8 pe58a8a k8a7468'),
    coat('Grey tabby', 'o9a9ba6 D6c6d7c we9e8ea g5a7a3a pd98a8a k45424e'),
    coat('Siamese', 'oefdcbc De0c6a0 e6b4a3c t6b4a3c f6b4a3c Hb58c6c wf8ecd6 g3f7fc0 p4a3028 k3f2a20'),
    coat('Tuxedo', 'o45404c D45404c wffffff fffffff g8fc25a pe58a8a kd9c9b0'),
    coat('Calico', 'of8efe0 P3f3a44 DE0903f e3f3a44 He0903f tE0903f wffffff g5a7a3a pe58a8a k6a3a1c'),
    coat('Chocolate', 'o7d5138 D5e3a28 wb98a66 ge0a93a p3f2519 ke8cfa8')
  ],
  rabbit: [
    coat('Hazel', 'ob98a5e Dfff0d8 Ie5a49a wf4e6cc g3a2418 pd98a8a k5a3423'),
    coat('Snow', 'of6f0e6 Id98f96 wffffff ga83f49 pe58a8a k9a7468 De0d6c8'),
    coat('Slate', 'o7c8496 I b wdfe2ea g23202c pd98a8a k2f3040 D5c6374'.replace(' I b', ' Ic99aa4')),
    coat('Patches', 'offf6ea P5a4a48 e5a4a48 Ic99aa4 wffffff g2c2020 pe58a8a k5a4a48 Dd8ccc0'),
    coat('Dutch', 'oa8623a Hc07a4a wfff6ea ffff6ea Pa8623a Ie5a49a g2c1a14 pe58a8a k4a2818 D86492a')
  ],
  // s shell, S its light, d its lines, r the rim, H skin
  tortoise: [
    coat('Moss', 's7f8f42 Saebb62 d56632c r8a6a3a H9fae62 o9fae62 f7f8d4c wd8c890 g2c2a1c k4a4a28'),
    coat('Amber', 'sb87a32 Se6b45a d7a4a24 r6e4422 Hb8a070 ob8a070 f94804e we4cf98 g2c2018 k5a3f28'),
    coat('Slate', 's6f7f8c Sa3b3bc d4a5866 r5a5148 H93a596 o93a596 f6f8274 wccd2c0 g20262c k3a464a'),
    coat('Rose', 'sb86f76 Se6a8a2 d85464f r7a4a44 Hc9ad84 oc9ad84 fa78a64 wecdcb8 g2c1c20 k6a4a3c')
  ],
  // n nose, l tongue, q the legs on the far side
  dog: [
    coat('Golden', 'oe0ab5a ec08338 tecc27c wf8e2b0 qb87f3c D b n33241f g2c1a14 k7a4a22 le8788a'.replace(' D b', ' Dc08338')),
    coat('Black and tan', 'o4d444c e38313a w c89058'.replace('w c', 'wc') + ' q352e36 fc89058 n1e1a20 g f0c878 kc89058 le8788a'.replace('g f', 'gf')),
    coat('Chocolate', 'o85573a e5e3a28 wa87850 q5e3a28 n2c1a18 g1e1210 k3f2418 le8788a'),
    coat('Spots', 'of8f2e6 P4a4348 e4a4348 wffffff qcfc6b8 tf8f2e6 n2a2226 g2a2226 k6a5a54 le8788a'),
    coat('Red and white', 'oc9683a H d c9683a ea84f2a wfff2e0 ffff2e0 tfff2e0 q98481f n33211f g2c1814 k6e3418 le8788a'.replace(' H d c', ' Hc')),
    coat('Grey', 'o9298a2 e6c7280 we2e4e6 q6c7280 n26262e g3f7fc0 k4a4e5a le8788a')
  ],
  // n the ring, W wing, V its patch, b bill and feet, B its shade
  duck: [
    coat('Mallard', 'H2f7a52 nffffff o8a4f36 Pb9b4ac W9a948e V3f6fc0 wd8d4cc t3f3a40 bf0b030 Bc98420 gf8f0d8 kbfe0c8'),
    coat('Brown', 'Ha87a4a n8a5f38 ob48552 P9a6c40 W7a5230 V3f6fc0 wd6b484 te0c498 be08a3a Bb8682a g2c1a14 k5a3820'),
    coat('Farmyard white', 'offffff Heeeeee nffffff Pf4f1ea We0dccf Vd2cdc0 wffffff tffffff bf29a35 Bc87420 g2c2a30 k8a7a70'.replace('Heeeeee', 'Hffffff')),
    coat('Tufted', 'H3a3448 n3a3448 o3f3a4c Pf4f1ea We4e0d8 V3f3a4c wffffff t3f3a4c b8fa6b8 B6c8296 gf2c94c k9a92b0'),
    coat('Blue', 'H6a86a0 nffffff o8ba4ba P7c96ae W5f7a94 Vffffff wc4d2de t9fb6c8 be8a83c Bbf8228 g1f2630 k3a4c60')
  ],
  // M metal, m its shade, j joints, o the coloured panel, v visor, x eyes, z eyes at rest, a light, c cable
  robot: [
    coat('Pearl', 'Mf0f1f4 mb4bccb j565e70 of0803c v1f2637 x5fe0f0 z3a7a90 a5fe08a c3f4656'),
    coat('Graphite', 'M69707f m484e5c j2b2f3a oe05a4a v14161f xff8a5a z8a4a3a aff6a5a c2b2f3a'),
    coat('Mint', 'Ma9dcc4 m76b096 j45685c offf2d0 v1d2f30 xb8ff9a z5a8a5a af7d94a c45685c'),
    coat('Brass', 'Md9a84c ma87428 j5e3d24 o7a3f2c v2a1c18 xffd97a z946a34 a7fe0c8 c5e3d24'),
    coat('Berry', 'Md58ab8 ma45c8c j5c3458 ofbe4f0 v2a1a34 xffa8e0 z8a4a7c a8fd8ff c5c3458')
  ]
}

/* ---------- Drawings ---------- */

interface Frame {
  /** Without the head, if that's put on at `at`. The last row stands on the ground, except for `drop` rows. */
  body: string[]
  at?: [number, number]
  shut?: boolean
  /** Rows of it that hang below y, or that it's off the ground when negative. */
  drop?: number
  /** For frames without a separate head: the middle of the top of the head, and the back end of the collar. */
  top?: [number, number]
  neck?: [number, number]
  /** Columns the jumper and the cape cover. */
  back: [number, number]
}
interface Drawn {
  head: string[]
  shut: string[]
  /** Within the head: where a hat's lowest row sits, and where the collar starts. */
  top: [number, number]
  neck: [number, number]
  collar: number
  shadow: number
  poses: Record<Exclude<PetPose, 'swim'>, { fps: number; frames: Frame[] }> & { swim?: { fps: number; frames: Frame[] } }
}
const gap = (n: number): string[] => Array<string>(n).fill('')
const anim = (fps: number, ...frames: Frame[]) => ({ fps, frames })
/** The same with other rows from `at` on. */
const legs = (rows: string[], ...low: string[]): string[] => [...rows.slice(0, rows.length - low.length), ...low]

const CAT_UP = ['', 't', 't', 'tt', '.tPPPDooDo', '..PDPoDooooo', '..PPooooooww', '..owwwwwwoo', '...f.f..f.f', '...f.f..f.f']
const CAT_SIT = [...gap(4), 't', 'tt.....oooow', '.t....ooDooow', '.tt..oDPoooow', '..ttPPPoDooow', '....PPPooowfw']
const CAT_SIT2 = [...gap(4), '', '.t.....oooow', 'tt....ooDooow', 't....oDPoooow', 'ttttPPPoDooow', '....PPPooowfw']
const CAT_NAP = ['....ooDoo', '..PPDooDooo', '.PDPPooooDoo', '.PPPoowwoHHHe', 'PPDPooooHHHkkH', '.tttttttowwww']
const CAT_WARM = [...gap(3), '', '...PPPoo', '.PPPDooDooo', 'tPPPPooooooo', 't.PPwwwwwwoff', 't', 'tt']

const RAB = [...gap(5), '...ooooo', '..PPoooooo', '.PPPPooooo', 'TPPPPooooo', 'TTPPPowwoo', '..PPPwwwoo', '..ffff..ff']
const RAB_SIT = [...gap(6), '....oooo', '..PPooooo', '.PPPPooow', '.PPPPPoow', 'TPPPPPoow', 'TffffPfff']

const SHELL = ['....SSSSS', '..SSsdsssds', '.SssdsdsdsdS', '.Ssdsssdsssd', '.sdsssdsdsss', 'rrrrrrrrrrrrr', '.wwwwwwwwwww']
const TORT = [...SHELL, '.fff.....fff', '.ff......ff']

const DOG_UP = ['', 't', 'tt', '.tt', '..t.......oo', '..PPPoooooooo', '..PPPPoooooooo', '..PPPPoooooowww', '..PPPoooooowww', '..PPPwwwwwwwo', '..PP.qq..q.oo', '..oo.qq..q.oo', '..ff.qq..q.ff']
const DOG_SIT = [...gap(5), '........oooo', '.......oooooo', '......ooooowww', '....PPPoooowww', '...PPPPPoooww', '...PPPPPPooww', 'tt.PPPPPPoooo', '.tttffffffoff']
const DOG_HI = [...gap(6), '......ooooo', '......oooowwoff', '.....ooooowwwff', '.....oooowww', '....PPooowww', 't..PPPPoooo', 'tt.PPPPPoo', '.ttPPPPP', '...PP.PP', '...fff.fff']

const DUCK = [...gap(5), 'tt.....oooo', '.ttPPPPoooo', '.PPWWWWPooo', '.PWWWWWWooo', '..PPVVVPoo', '...wwwwww', '....b..b', '....bb.bb']
const DUCK_LOW = ['', '', ...DUCK.slice(0, 11)].slice(2)

const BOT = ['', '', 'a', 'c', '.c', '.c.MMMMMMM', '..MMMMMMMMMj', '..MooooooMMj', '..MoooooaMMm', '..mmmmmmmmm', '..jj.qq.q.jj', '..MM.qq.q.MM', '..mmm...mmmm']
const BOT_SIT = [...gap(6), '.......MMMMj', 'a....MMMMMMj', 'c...MMooooMm', '.c.MMoooooMm', '.ccMMMooaMMm', '...jjMMMmjj', '...mmmmmmmmm']

const ART: Record<PetKind, Drawn> = {
  cat: {
    head: ['.e.e.', '.HHH.', 'HHgHg', 'HHHpH', '.www.'], shut: ['.e.e.', '.HHH.', 'HHkHk', 'HHHpH', '.www.'],
    top: [1, 0], neck: [-1, 5], collar: 4, shadow: 12,
    poses: {
      stand: anim(1, { body: CAT_UP, at: [9, 0], back: [3, 9] }),
      walk: anim(6, { body: legs(CAT_UP, '..f..f.f..f', '.f...f.f...f'), at: [9, 0], back: [3, 9] }, { body: ['', '.t', 't', 'tt', ...CAT_UP.slice(4, 8), '...ff...ff', '...ff...ff'], at: [9, 0], back: [3, 9] }),
      sit: anim(0.7, { body: CAT_SIT, at: [9, 0], back: [5, 10] }, { body: CAT_SIT2, at: [9, 0], back: [5, 10] }),
      sleep: anim(0.6, { body: [...gap(4), ...CAT_NAP], top: [10, 6], neck: [7, 8], back: [2, 8] }, { body: [...gap(5), ...CAT_NAP.slice(1)], top: [10, 6], neck: [7, 8], back: [2, 8] }),
      pat: anim(1.6, { body: CAT_SIT, at: [9, 0], shut: true, back: [5, 10] }, { body: CAT_SIT2, at: [8, 0], shut: true, back: [5, 10] }),
      own: anim(1.4, { body: CAT_WARM, at: [9, 1], shut: true, drop: 2, back: [2, 8] }, { body: [...CAT_WARM.slice(0, 6), 'tPPPPoooooooff', 't.PPwwwwwwoo', 't', '.t'], at: [9, 1], shut: true, drop: 2, back: [2, 8] })
    }
  },
  rabbit: {
    head: ['.e.e..', '.eIeI.', '.eIeI.', '.HHHH.', 'HHHgHH', 'HHHHHp', '.wwww.'], shut: ['.e.e..', '.eIeI.', '.eIeI.', '.HHHH.', 'HHHkkH', 'HHHHHp', '.wwww.'],
    top: [2, 2], neck: [0, 7], collar: 4, shadow: 11,
    poses: {
      stand: anim(1, { body: RAB, at: [6, 0], back: [3, 8] }),
      walk: anim(5, { body: RAB, at: [6, 0], back: [3, 8] }, { body: [...gap(5), '..ooooooo', '.PPPoooooo', 'TPPPPooooo', 'TPPPoowwooff', 'ffPP......f', 'ff'], at: [7, 0], drop: -2, back: [3, 8] }),
      sit: anim(1, { body: RAB_SIT, at: [4, 0], back: [3, 7] }),
      sleep: anim(1, { body: ['..eeeee', '..PPeeeeHHH', '.PPPPooHHHHH', 'TPPPPooHHkkHp', 'TPPPPPwwwwww'], top: [9, 0], neck: [6, 3], back: [2, 5] }),
      pat: anim(1.6, { body: RAB_SIT, at: [4, 0], shut: true, back: [3, 7] }, { body: RAB_SIT, at: [4, 1], shut: true, back: [3, 7] }),
      own: anim(2, { body: RAB, at: [6, 0], back: [3, 8] }, { body: [...gap(4), 'ff', '.fffo', '..PPPooo', '.TPPPooooo', '.TTPPoooooo', '....oowwoooff', '.........ffo'], at: [7, 0], drop: -6, back: [3, 8] })
    }
  },
  tortoise: {
    head: ['.HHH.', 'HHHgH', 'HHHHH', 'HH...'], shut: ['.HHH.', 'HHHkk', 'HHHHH', 'HH...'],
    top: [2, 0], neck: [0, 3], collar: 0, shadow: 15,
    poses: {
      stand: anim(1, { body: TORT, at: [12, 2], back: [1, 11] }),
      walk: anim(2, { body: TORT, at: [12, 2], back: [1, 11] }, { body: legs(TORT, '..fff...fff', '...ff....ff'), at: [13, 2], back: [1, 11] }),
      sit: anim(1, { body: SHELL, at: [12, 2], back: [1, 11] }),
      sleep: anim(1, { body: legs(SHELL, '.sdsssdsdsssHHH', 'rrrrrrrrrrrrHkk', '.wwwwwwwwwwwHH'), top: [13, 4], back: [1, 11] }),
      pat: anim(1.4, { body: SHELL, at: [12, 0], shut: true, back: [1, 11] }, { body: SHELL, at: [12, 1], shut: true, back: [1, 11] }),
      own: anim(2, { body: TORT, at: [13, 1], back: [1, 11] }, { body: legs(TORT, '..fff...fff', '...ff....ff'), at: [13, 2], back: [1, 11] })
    }
  },
  dog: {
    head: ['..HHHH..', '.eHHHHH.', 'eeHHHgH.', 'eeHHHHHn', 'eewwwwww', '.e.wwww.'], shut: ['..HHHH..', '.eHHHHH.', 'eeHHkkH.', 'eeHHHHHn', 'eewwwwww', '.e.wlll.'],
    top: [3, 0], neck: [1, 6], collar: 5, shadow: 15,
    poses: {
      stand: anim(1, { body: DOG_UP, at: [9, 0], back: [3, 10] }),
      walk: anim(6, { body: legs(DOG_UP, '..PP.qq..q.oo', '.oo...qq.q..oo', '.ff...qq.q..ff'), at: [9, 0], back: [3, 10] }, { body: ['', '.t', '.t', '.tt', ...legs(DOG_UP, '..PPqq..qqoo', '...ooq..qoo', '...ffq..qff').slice(4)], at: [9, 0], back: [3, 10] }),
      sit: anim(1, { body: DOG_SIT, at: [7, 0], back: [5, 11] }),
      sleep: anim(0.6, { body: ['....oooooo', '..PPPooooooo', '.PPPPPooooeHHHH', '.PPPPPoooeeHkkHH', 'tPPPPPoooeewwwwwn', '.ttttffffffwwwww'], top: [12, 1], neck: [8, 5], back: [2, 7] }, { body: ['..PPPooooooo', '.PPPPPooooeHHHH', '.PPPPPoooeeHkkHH', 'tPPPPPoooeewwwwwn', '.ttttffffffwwwww'], top: [12, 0], neck: [8, 4], back: [2, 7] }),
      pat: anim(2, { body: DOG_SIT, at: [7, 0], shut: true, back: [5, 11] }, { body: [...DOG_SIT.slice(0, 9), 't..PPPPPoooww', 'tt.PPPPPPooww', '.ttPPPPPPoooo', '....ffffffoff'], at: [7, 1], shut: true, back: [5, 11] }),
      own: anim(3, { body: DOG_HI, at: [6, 0], shut: true, back: [5, 11] }, { body: [...DOG_HI.slice(0, 10), 't...PPooowww', 't..PPPPoooo', '.ttPPPPPoo', '...PPPPP', '...PP.PP', '...fff.fff'], at: [6, 0], shut: true, drop: -1, back: [5, 11] })
    }
  },
  duck: {
    head: ['.HHHH..', 'HHHgHbb', 'HHHHHBb', '.HHHH..', '.nnnn..'], shut: ['.HHHH..', 'HHkkHbb', 'HHHHHBb', '.HHHH..', '.nnnn..'],
    top: [2, 0], neck: [0, 5], collar: 0, shadow: 9,
    poses: {
      stand: anim(1, { body: DUCK, at: [6, 0], back: [2, 8] }),
      walk: anim(5, { body: legs(DUCK, '...b....b', '...bb...bb'), at: [6, 0], back: [2, 8] }, { body: legs(DUCK, '.....bb', '.....bbb'), at: [7, 0], back: [2, 8] }),
      sit: anim(1, { body: DUCK_LOW, at: [6, 0], back: [2, 8] }),
      sleep: anim(1, { body: ['....HHHH', '...HHkkHH', 'tt.HHHHHHoo', '.ttPbbHHoooo', '.PPWWWWPoooo', '.PWWWWWWooo', '..PPVVVPoo', '...wwwwww'], top: [5, 0], back: [1, 8] }),
      pat: anim(1.6, { body: DUCK_LOW, at: [6, 0], shut: true, back: [2, 8] }, { body: ['', '', '', '', 'tt', '.tt....oooo', '..tPPPPoooo', ...DUCK_LOW.slice(7)], at: [6, 1], shut: true, back: [2, 8] }),
      own: anim(5, { body: legs(DUCK, '...b....b', '...bb...bb'), at: [6, 0], back: [2, 8] }, { body: legs(DUCK, '.....bb', '.....bbb'), at: [7, 0], back: [2, 8] }),
      swim: anim(1, { body: DUCK_LOW.slice(0, 10), at: [6, 0], back: [2, 8] })
    }
  },
  robot: {
    head: ['..a....', '..j....', '.MMMMMM', 'MMvvvvv', 'MMvxvxv', 'MMvvvvv', '.mmmmmm'], shut: ['..a....', '..j....', '.MMMMMM', 'MMvxvxv', 'MMxvxvx', 'MMvvvvv', '.mmmmmm'],
    top: [4, 1], neck: [1, 7], collar: 5, shadow: 13,
    poses: {
      stand: anim(1, { body: BOT, at: [8, -1], back: [2, 9] }),
      walk: anim(5, { body: legs(BOT, '..jj.qq.q.jj', '.MM...qqq..MM', '.mmm..q.q..mmm'), at: [8, -1], back: [2, 9] }, { body: legs(BOT, '..jjqq.qqjj', '...MMq.qMM', '...mmm.mmm'), at: [8, 0], back: [2, 9] }),
      sit: anim(1, { body: BOT_SIT, at: [6, -1], back: [4, 10] }),
      sleep: anim(1, { body: ['..........MMMMMM', '.........MMvvvvv', '...MMMMMMMMvzvzv', '..MMoooooMMvvvvv', 'ccMMoooaoMMmmmmm', '..mmmmmmmmjjjj'], top: [12, 0], neck: [8, 4], back: [2, 8] }),
      pat: anim(1.6, { body: BOT_SIT, at: [6, -1], shut: true, back: [4, 10] }, { body: BOT_SIT, at: [6, 0], shut: true, back: [4, 10] }),
      own: anim(1, { body: BOT_SIT, at: [6, -1], back: [4, 10] })
    }
  }
}

const DUCKLING = [['..yyy', '..ykyb', 'y.yyy', 'yyyyy', '.yyy', '..b'], ['..yyy', '..ykyb', '..yyy', 'yyyyy', '.yyy', '.b.b']]
const LINE = 9

/* ---------- Putting it together ---------- */

/** Room around a frame, for hats, wings and what hangs out behind. */
const SIDE = 7
const UP = 10
const TORSO = 'oPDwsSdWVMm'

type Dot = (x: number, y: number, c: string) => void
const stamp = (dot: Dot, rows: string[], x: number, y: number, key: Record<string, string>): void => rows.forEach((r, j) => [...r].forEach((q, i) => { if (key[q]) dot(x + i, y + j, key[q]) }))

const GOLD = { G: '#f0c040', g: '#c98a24', L: '#fff0a8', J: '#d8453c', K: '#4a8fd0' }
const HATS: Record<PetHead, [string[], Record<string, string>]> = {
  party: [['..Y..', '..R..', '..RB.', '.BRR.', '.RRB.', 'RBRRR'], { R: '#d64f7e', B: '#7fd0d8', Y: '#ffe07a' }],
  crown: [['L.G.G', 'LGGGg', 'GJGKg'], GOLD]
}
/** With ears it's a flat one, and they come up through it. */
const FLAT_CROWN = ['L.G.G', 'GJGKg']
const WINGS = [['.LL', 'LWWL', '.VWWL', 'LWVWWL', '.VWVWW', '..VVWW'], ['', 'LLL', 'VWWWL', 'LWVWWL', '.VWVWW', '..VVWW']]
const WING = { L: '#ffffff', W: '#e4eefb', V: '#86a8d6' }

/** One frame, dressed and outlined, facing right. */
function make(look: PetLook, pose: PetPose, n: number, light: boolean): HTMLCanvasElement {
  const art = ART[look.kind]
  const f = (art.poses[pose] ?? art.poses.stand).frames[n]
  const colours = PET_COATS[look.kind][look.coat] ?? PET_COATS[look.kind][0]
  const key: Record<string, string> = {}
  for (const q of 'oHPDetfqwgkpnITWVsSdrMmjovxzabBlc') { let k = q; while (k && !colours[k]) k = FALL[k]; if (k) key[q] = colours[k] }
  if (look.kind === 'dog' || look.kind === 'robot') key.q ??= colours.m
  if (look.kind === 'robot') { key.q = colours.j; if (!light) key.a = colours.j }
  const head = f.shut ? art.shut : art.head
  const w = Math.max(...f.body.map((r) => r.length), f.at ? f.at[0] + head[0].length : 0)
  return outline(paint(w + SIDE * 2, f.body.length + UP, (px: Px) => {
    const dot: Dot = (x, y, c) => px(x + SIDE, y + UP, 1, 1, c)
    const torso = (x: number, y: number) => TORSO.includes(f.body[y]?.[x] || '?')
    const topOf = (x: number) => f.body.findIndex((_, y) => torso(x, y))
    const [a, b] = f.back
    const mid = (a + b) >> 1
    stamp(dot, f.body, 0, 0, key)
    if (look.back === 'jumper') f.body.forEach((r, y) => [...r].forEach((_, x) => {
      if (x < a || x > b || !torso(x, y)) return
      const k = x - a
      dot(x, y, x === a || x === b ? '#f4e2c0' : k % 4 === 2 ? '#f4e2c0' : (k + y) % 2 ? '#b83f46' : '#cf555a')
    }))
    if (look.back === 'cape') {
      const deep = f.body.length > 9 ? 5 : 4
      for (let x = a - 2; x <= b; x++) {
        const from = topOf(Math.max(a, x)) + Math.max(0, a - x)
        const len = x < a ? deep : Math.max(2, deep - Math.max(0, x - mid))
        for (let i = 0; i < len; i++) dot(x, from + i, i === len - 1 ? '#f0c040' : i === 0 ? '#9a78d8' : (x + 40) % 3 === 0 ? '#59399a' : '#7452b8')
      }
    }
    if (look.back === 'wings') stamp(dot, WINGS[n % 2], a - 2, topOf(a + 2) - 4, WING)
    if (f.at) stamp(dot, head, f.at[0], f.at[1], key)
    if (look.neck && hasNeck(look.kind)) {
      const [x, y] = f.neck ?? [f.at![0] + art.neck[0], f.at![1] + art.neck[1]]
      const wide = art.collar
      const front = x + wide - 1
      const [c, d] = { collar: ['#3f7fd0', '#2c5a9c'], bandana: ['#d8453c', '#a83030'], bow: ['#e0588c', '#a83a66'], bell: ['#c0392b', '#8f2a22'] }[look.neck]
      for (let i = 0; i < wide; i++) dot(x + i, y, i ? c : d)
      if (look.neck === 'collar') { dot(front - 1, y + 1, '#ffe07a'); dot(front, y + 1, '#d9a13a') }
      if (look.neck === 'bandana') { for (let i = 0; i < wide; i++) dot(x + i, y + 1, i === 1 ? '#fff0d8' : c); for (let i = 1; i < wide; i++) dot(x + i, y + 2, i === 3 ? '#fff0d8' : c); dot(front - 1, y + 3, d) }
      if (look.neck === 'bow') stamp(dot, ['R...R', 'RRdRR', 'R...R'], front - 3, y, { R: c, d })
      if (look.neck === 'bell') stamp(dot, ['LGG', 'GGg', '.k.'], front - 2, y + 1, { ...GOLD, k: C.line })
    }
    if (look.head) {
      const eared = look.head === 'crown' && (look.kind === 'cat' || look.kind === 'rabbit')
      const [all, k] = HATS[look.head]
      const rows = eared ? FLAT_CROWN : all
      const [x, y] = f.top ?? [f.at![0] + art.top[0], f.at![1] + art.top[1]]
      stamp(dot, rows, x - 2 + (eared && f.at && look.kind === 'cat' ? 1 : 0), y - rows.length + 1 + (eared && f.at && look.kind === 'rabbit' ? 1 : 0), k)
    }
    if (look.kind === 'tortoise' && pose === 'own') { for (let y = -8; y < 2; y++) dot(3, y, y < -7 ? '#fff0d8' : '#8a6238'); stamp(dot, n ? ['OOO', 'OOOOO', 'oWWWW', 'OOO'] : ['OOOOO', 'OOOO', 'WWWWo', '..OOO'], -2, -8, { O: '#f0803c', W: '#fff0d8', o: '#c85a24' }) }
  }))
}

const cache = new Map<string, HTMLCanvasElement>()
function kept(key: string, fn: () => HTMLCanvasElement): HTMLCanvasElement {
  let c = cache.get(key)
  if (!c) {
    if (cache.size > 600) cache.clear()
    cache.set(key, (c = fn()))
  }
  return c
}
const mirrored = (o: HTMLCanvasElement): HTMLCanvasElement => paint(o.width, o.height, (_p, g) => { g.translate(o.width, 0); g.scale(-1, 1); g.drawImage(o, 0, 0) })

export function petSize(kind: PetKind, pose: PetPose): { w: number; h: number } {
  const art = ART[kind]
  const f = (art.poses[pose] ?? art.poses.stand).frames[0]
  const empty = f.at ? 0 : f.body.findIndex((r) => r)
  return { w: Math.max(...f.body.map((r) => r.length), f.at ? f.at[0] + art.head[0].length : 0) + 2, h: f.body.length - empty - (f.drop ?? 0) + 2 }
}

export function drawPet(g: CanvasRenderingContext2D, x: number, y: number, look: PetLook, pose: PetPose, dir: Dir, t: number): void {
  const art = ART[look.kind]
  const { fps, frames } = art.poses[pose] ?? art.poses.stand
  const n = Math.floor(Math.max(0, t) * fps) % frames.length
  const f = frames[n]
  const left = dir === 'left'
  const s = left ? -1 : 1
  x = Math.round(x)
  y = Math.round(y)
  const box = (a: number, b: number, w: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(left ? x - a - w : x + a, y + b, w, h) }
  // The robot's light: two seconds on, one off
  const light = look.kind !== 'robot' || t % 3 < 2
  const id = `${look.kind} ${look.coat} ${pose} ${n} ${light} ${look.neck} ${look.head} ${look.back}`
  const img = kept(id + left, () => (left ? mirrored(kept(id, () => make(look, pose, n, light))) : make(look, pose, n, light)))
  const wide = art.shadow
  if (pose === 'swim' && look.kind === 'duck') {
    const k = Math.floor(t) % 2
    box(-9 - k, 0, 18 + k * 2, 1, '#a8e0f0')
    box(-6, 1, 11, 1, '#3f86aa')
  } else if (!(look.kind === 'cat' && pose === 'own')) box(-(wide >> 1), -1, wide, 2, 'rgba(50,20,10,0.22)')
  if (look.kind === 'robot' && pose === 'own') {
    // The cable runs along the floor to a plug
    box(-17, -1, 13, 1, C.line)
    box(-17, -5, 1, 4, C.line)
    box(-19, -9, 5, 5, C.line); box(-18, -8, 3, 3, '#f0f1f4'); box(-18, -11, 1, 2, '#b4bccb'); box(-16, -11, 1, 2, '#b4bccb')
  }
  // The middle of the drawing without its margin goes to x, as with the cat
  const w = img.width - 2 - SIDE * 2
  const from = (w >> 1) + SIDE + 1
  g.drawImage(img, left ? x - (img.width - from) : x - from, y - img.height + 1 + (f.drop ?? 0))
  if (look.kind === 'robot' && pose === 'own') {
    // A battery that fills up, a bar a second
    const bars = t ? Math.floor(t) % 4 : 2
    box(-12, -20, 11, 7, C.line); box(-1, -18, 1, 3, C.line); box(-11, -19, 9, 5, '#2c3a34')
    for (let i = 0; i <= bars && i < 3; i++) box(-10 + i * 3, -18, 2, 3, '#7fe08a')
  }
  if (look.kind === 'duck' && pose === 'own') for (let i = 0; i < 4; i++) drawDuckling(g, x - s * (14 + i * LINE), y, left, t + i * 0.1)
}

/** One of the little ones behind a duck. On the water its feet don't show. */
export function drawDuckling(g: CanvasRenderingContext2D, x: number, y: number, left: boolean, t: number, wet = false): void {
  const k = Math.floor(t * 5) % 2
  const baby = kept(`duckling ${k} ${left}`, () => { const o = outline(paint(6, 6, (px) => stamp((a, b, c) => px(a, b, 1, 1, c), DUCKLING[k], 0, 0, { y: '#f7d94a', k: '#3a2418', b: '#e88a2c' }))); return left ? mirrored(o) : o })
  x = Math.round(x)
  y = Math.round(y)
  g.fillStyle = wet ? '#a8e0f0' : 'rgba(50,20,10,0.22)'
  if (wet) { g.drawImage(baby, 0, 0, baby.width, 6, x - 4, y - 5, baby.width, 6); g.fillRect(x - 5, y + 1, 10, 1); return }
  g.fillRect(x - 3, y - 1, 6, 2)
  g.drawImage(baby, x - 4, y - 7)
}

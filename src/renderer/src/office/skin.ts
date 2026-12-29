/** Frames, buttons and icons for the office's panels, painted in the same pixels as the office itself. */
import { C, outline, paint, type Px } from '../room/art'

type Shade = [string, string, string]
const GREEN: Shade = ['#4f8f4a', '#7fbd6c', '#37693a']
const RED: Shade = ['#b04a44', '#d9776a', '#7f2f30']
const PAPER: Shade = [C.paper, C.paperL, C.paperD]

/** A dark outline with cut corners. */
const edge = (px: Px, w: number, h: number, c = C.line): void => { px(1, 0, w - 2, h, c); px(0, 1, w, h - 2, c) }

/** Parchment in a wooden frame. Slices of 7. */
const panel = (): HTMLCanvasElement => paint(24, 24, (px) => {
  edge(px, 24, 24)
  px(1, 1, 22, 22, C.woodM); px(1, 1, 22, 1, C.woodH); px(1, 2, 1, 20, C.woodL); px(1, 22, 22, 1, C.woodD); px(22, 2, 1, 20, C.wood)
  px(4, 4, 16, 16, C.line)
  px(5, 5, 14, 14, C.paper); px(5, 5, 14, 1, C.paperD); px(5, 6, 1, 13, C.paperD)
  for (const [x, y] of [[2, 2], [21, 2], [2, 21], [21, 21]]) px(x, y, 1, 1, '#f3d27a')
})
/** A board to write on. Slices of 4. */
const sign = (): HTMLCanvasElement => paint(16, 16, (px) => { edge(px, 16, 16); px(1, 1, 14, 14, C.woodM); px(1, 1, 14, 1, C.woodH); px(1, 14, 14, 1, C.woodD); px(2, 2, 12, 12, C.line); px(3, 3, 10, 10, C.paper); px(3, 3, 10, 1, C.paperD) })
/** Raised, or pushed in. Slices of 3. */
const button = ([c, l, d]: Shade, down = false, line = C.line): HTMLCanvasElement => paint(12, 12, (px) => {
  edge(px, 12, 12, line)
  px(1, 1, 10, 10, c)
  px(1, 1, 10, 1, down ? d : l)
  px(1, down ? 10 : 9, 10, down ? 1 : 2, down ? c : d)
  if (!down) px(1, 2, 1, 7, l)
})
/** A hollow in the parchment. Slices of 3. */
const slot = (line: string, fill: string, shade: string): HTMLCanvasElement => paint(12, 12, (px) => { edge(px, 12, 12, line); px(1, 1, 10, 10, fill); px(1, 1, 10, 1, shade); px(1, 2, 1, 9, shade) })

let vars: Record<string, string> | null = null
/** The frames as CSS variables, for `border-image`. */
export function skin(): Record<string, string> {
  if (vars) return vars
  const mix = ([c, l, d]: Shade): Shade => [l, '#ffffff', c === C.paper ? C.paperD : d]
  const list: Record<string, HTMLCanvasElement> = {
    panel: panel(), sign: sign(),
    wood: button([C.woodL, C.woodH, C.wood]), 'wood-hi': button([C.woodH, '#ffe0a8', C.woodM]), 'wood-in': button([C.woodH, '#ffe0a8', C.woodM], true),
    paper: button(PAPER, false, C.woodD), 'paper-hi': button(mix(PAPER), false, C.woodD), 'paper-in': button([C.paperD, C.paper, '#c9a866'], true, C.woodD),
    go: button(GREEN), 'go-hi': button(mix(GREEN)), bad: button(RED), 'bad-hi': button(mix(RED)),
    slot: slot(C.wood, C.paperL, C.paperD), 'slot-on': slot('#c96442', '#ffffff', '#f3d27a'), bar: slot(C.woodD, '#d9bf8c', '#bfa06a'), dark: slot(C.line, '#4b2517', '#2b1410')
  }
  vars = Object.fromEntries(Object.entries(list).map(([k, c]) => [`--f-${k}`, `url(${c.toDataURL()})`]))
  return vars
}

/* ---------- Icons ---------- */

const KEY: Record<string, string> = {
  m: '#9aa3ad', M: '#d5dce3', n: '#6b737d', w: '#ad6a3c', W: '#cf8f54', v: '#8f5330', g: '#4f8f4a', G: '#7fbd6c', p: '#fff6dc', P: '#e0c48c', i: '#5b3320', y: '#f6c945', Y: '#fff2a8', o: '#a96f1b',
  s: '#f3b98a', h: '#6d3b22', r: '#c0453c', R: '#e5736a', b: '#3f6ea8', B: '#6f9cd6', k: '#3a1c14', x: '#ffffff'
}
const ROWS = {
  build: ['...mmmmm...', '..mMMMMMm..', '.mMMMMMMMm.', '.nMMMMMMnn.', '..nn.Ww....', '.....Ww....', '....Ww.....', '....Ww.....', '...Ww......', '...Ww......', '..Ww.......', '..vv.......'],
  hire: ['...hhhh.....', '..hhhhhh....', '..hsssshh...', '..hsissi....', '...ssss..gg.', '...ssss..gg.', '.rrrrrrgggggg', '.rRrrrrgggggg', 'rrRrrrrr.gg.', 'rrRrrrrr.gg.', 'rrRrrrrr....'],
  jobs: ['...nnnn....', '.wwnMMnwww.', '.wppppppPw.', '.wpiiiipPw.', '.wppppppPw.', '.wpiiiipPw.', '.wppppppPw.', '.wpgipppPw.', '.wggppppPw.', '.wPPPPPPPw.', '.wwwwwwwww.'],
  books: ['.gggggggg....', '.gGgggggg....', '.gGgyyygg....', '.gGgyggyyyy..', '.gGgyyyYyyyo.', '.gGgggyyyyyo.', '.gGgggyYyyyo.', '.gGggg.oooo..', '.gpppppppp...', '.gggggggg....'],
  settings: ['....mm.mm...', '..m.mMmMm.m.', '.mMmMMMMMmMm', '..mMMnnnMMm.', '.mMMn...nMMm', '.mMMn...nMMm', '.mMMn...nMMm', '..mMMnnnMMm.', '.mMmMMMMMmMm', '..m.mMmMm.m.', '....mm.mm...'],
  chat: ['.pppppppp.', 'pppppppppp', 'ppiippiipp', 'pppppppppp', 'ppiiiiiipp', 'pppppppppp', '.pppppppp.', '..pp......', '.pp.......'],
  talk: ['.bbbbbbb...', 'bbbbbbbbb..', 'bbibibibb..', 'bbbbbbbbb..', '.bbbppppppp', '..bbppppppp', '..b.ppipipp', '....ppppppp', '....ppppppp', '........pp.', '.........p.'],
  coin: ['..yyyy..', '.yYYyyy.', 'yYyyyyyo', 'yYyyoyyo', 'yyyyoyyo', 'yyyyyyyo', '.yyyyyo.', '..oooo..'],
  horn: ['.......rr..', '.....rrRr.y', '..rrrRRRr..', 'pprrRRRRr.y', 'pprrrrrrr.y', '..rrrrrrr..', '..ii.rrrr.y', '..ii...rr..', '...ii......'],
  close: ['ii...ii', 'iii.iii', '.iiiii.', '..iii..', '.iiiii.', 'iii.iii', 'ii...ii'],
  plus: ['..ii..', '..ii..', 'iiiiii', 'iiiiii', '..ii..', '..ii..'],
  minus: ['......', '......', 'iiiiii', 'iiiiii', '......', '......'],
  fit: ['iii.iii', 'i.....i', 'i.....i', '.......', 'i.....i', 'i.....i', 'iii.iii'],
  dice: ['iiiiiiiii', 'ixxxxxxxi', 'ixixxxixi', 'ixxxxxxxi', 'ixxxixxxi', 'ixxxxxxxi', 'ixixxxixi', 'ixxxxxxxi', 'iiiiiiiii'],
  turn: ['..iiii.i', '.ii..iii', 'ii...iii', 'i.......', 'i......i', 'ii....ii', '.iiiiii.', '..iiii..'],
  left: ['...i', '..ii', '.iii', 'iiii', '.iii', '..ii', '...i'],
  right: ['i...', 'ii..', 'iii.', 'iiii', 'iii.', 'ii..', 'i...'],
  papers: ['..ppppppp', '.ppppppPp', 'ppppppPPp', 'piiiipPPp', 'pppppppPp', 'piiiiipPp', 'pppppppPp', 'piiipppP.', 'ppppppp..'],
  thumb: ['.....ss...', '....sss...', '....ss....', '.bsssssss.', '.bssssssss', '.bsssssss.', '.bssssssss', '.bsssssss.', '.bssssss..'],
  storm: ['..nnnn...', '.nMMMMnn.', 'nMMMMMMMn', 'nnnnnnnnn', '...yy....', '..yy.....', '.yyyy....', '...yy....', '..yy.....', '..y......'],
  home: ['....rr....', '...rrrr...', '..rrrrrr..', '.rrrrrrrr.', 'rrrrrrrrrr', '.pppppppp.', '.ppwwpbbp.', '.ppwwpbbp.', '.ppwwpppp.'],
  zoomin: ['..mmmm...', '.mxxxxm..', 'mxxiixxm.', 'mxiiiixm.', 'mxxiixxm.', '.mxxxxmm.', '..mmmmwww', '......www'],
  eye: ['...iiiii...', '.iixxxxxii.', 'ixxxbbbxxxi', 'ixxxbkbxxxi', '.iixbbbxii.', '...iiiii...'],
  cake: ['....yy....', '....pp....', '....pp....', '.RRRRRRRR.', '.RxRRxRRx.', '.pxppxppx.', '.pppppppp.', '.wwwwwwww.', '.pppppppp.', 'PPPPPPPPPP'],
  mop: ['.......ww.', '......ww..', '......ww..', '.....ww...', '....ww....', '....ww....', '..bbbb....', '.MMMMMM...', '.MxMxMxM..', '.xMxMxMx..'],
  heart: ['.rr..rr.', 'rRRrrrrr', 'rRrrrrrr', 'rrrrrrrr', '.rrrrrr.', '..rrrr..', '...rr...'],
  noheart: ['.PP..PP.', 'PppPPppP', 'PppppppP', 'PppppppP', '.PppppP.', '..PppP..', '...PP...'],
  check: ['......gg', '.....ggg', 'gg..ggg.', 'gggggg..', '.gggg...', '..gg....']
} satisfies Record<string, string[]>
export type IconName = keyof typeof ROWS
/** Small signs are drawn without an outline. */
const BARE = new Set<IconName>(['close', 'plus', 'minus', 'fit', 'dice', 'turn', 'left', 'right', 'eye', 'check'])

const icons = new Map<string, HTMLCanvasElement>()
export function icon(name: IconName): HTMLCanvasElement {
  let c = icons.get(name)
  if (!c) {
    const rows: string[] = ROWS[name]
    const img = paint(Math.max(...rows.map((r) => r.length)), rows.length, (px) => rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') px(i, j, 1, 1, KEY[ch]) })))
    icons.set(name, (c = BARE.has(name) ? img : outline(img)))
  }
  return c
}

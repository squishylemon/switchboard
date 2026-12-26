/**
 * Lock screens: what's on the monitors of somebody who isn't using them. Everybody has a few they like, from who they are,
 * and changes over to the next one every one to two weeks. Nothing is saved: it all follows from the date and their id.
 *
 *   setOwner(ws, { id, role, traits, legend, studio: () => name })   // whose desk it is, once, when the workspace is made
 *   drawTinyLock(g, x, y, w, h, ws, n, t, now)                       // in the office; `n` counts the monitors, 0 is the main one
 *   drawLock(g, x, y, w, h, ws, n, t, now, away)                     // up close, with the time; a status while they're away
 *
 * `t` is in seconds; up close the caller stops it for reduced motion, in the office drawTinyLock does. In the office each monitor is painted again only a few times a
 * second, so a whole team costs next to nothing.
 */
import { LEGENDS } from '../../../shared/legends'
import { CLAUDES_DESK, MANAGER, YOU, type RoleId, type Trait, type Workspace } from '../../../shared/office'
import { seasonOf, type Season } from '../../../shared/season'
import { drawText, fit, fontText, textWidth, wrap } from '../room/font'
import { LOCK } from './lines'

type G = CanvasRenderingContext2D
type Px = (x: number, y: number, w: number, h: number, c: string) => void
/** Dark, middle, accent. */
type Own = [string, string, string]

export interface Owner { id: string; role?: RoleId; traits?: readonly Trait[]; /** From LEGENDS. */ legend?: string; studio?: () => string }

/** What a design gets to paint with. */
interface Pen {
  g: G
  px: Px
  w: number
  h: number
  t: number
  now: Date
  own: Own
  /** Theirs, for everything that differs from one person to the next. */
  n: number
  /** At the size of a monitor in the office. */
  tiny: boolean
  season: Season | null
  studio: string
  legend: string
  /** What the note says. */
  words: string
  /** They've left for a moment, and it says so at the bottom. */
  away: boolean
}
interface Design {
  /** What doesn't move, painted once. */
  back?: (p: Pen) => void
  /** Another picture of it is needed when this changes. */
  key?: (p: Pen) => string
  live?: (p: Pen) => void
  /** Where the time goes up close; 'own' when it's in the picture. */
  time: 'top' | 'corner' | 'own'
  /** Goes on over several monitors. */
  wide?: boolean
}

const R = Math.round
const F = Math.floor
const TAU = Math.PI * 2
/** A number from a text, well mixed. */
function hash(s: string, more = 0): number {
  let n = 2166136261 ^ more
  for (let i = 0; i < s.length; i++) n = Math.imul(n ^ s.charCodeAt(i), 16777619)
  n = Math.imul(n ^ (n >>> 15), 2246822507)
  n = Math.imul(n ^ (n >>> 13), 3266489909)
  return (n ^ (n >>> 16)) >>> 0
}
/** From 0 to 1, always the same for the same place. */
const chance = (a: number, b = 0): number => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - F(v) }
const mod = (a: number, b: number): number => ((a % b) + b) % b
/** Back and forth between 0 and `b`. */
const bounce = (a: number, b: number): number => (b <= 0 ? 0 : Math.abs(mod(a, b * 2) - b))
const disc = (px: Px, cx: number, cy: number, r: number, c: string): void => { for (let y = -F(r); y <= r; y++) { const k = R(Math.sqrt(r * r - y * y + r * 0.5)); px(R(cx) - k, R(cy) + y, k * 2 + 1, 1, c) } }
/** Bands of colour with a dithered edge. */
function sky(px: Px, w: number, h: number, colors: string[]): void {
  colors.forEach((c, i) => {
    const y = R((h * i) / colors.length)
    px(0, y, w, R((h * (i + 1)) / colors.length) - y + 1, c)
    if (i && h > 30) for (let x = 0; x < w; x += 2) { px(x, y, 1, 1, colors[i - 1]); px(x + 1, y + 1, 1, 1, colors[i - 1]) }
  })
}
const hills = (px: Px, w: number, h: number, y: number, amp: number, len: number, at: number, c: string): void => { for (let x = 0; x < w; x++) { const v = R(y - amp * (Math.sin((x + at) / len) + 0.5 * Math.sin((x + at * 2) / (len * 0.43)))); px(x, v, 1, h - v, c) } }
/** Small art from rows of letters. */
function art(px: Px, x: number, y: number, rows: string[], key: Record<string, string>, k = 1): void {
  rows.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (key[row[i]]) px(R(x) + i * k, R(y) + j * k, k, k, key[row[i]]) })
}

/* ---------- The time ---------- */

const DIGIT = ['####.##.##.####', '.#.##..#..#.###', '###..#####..###', '###..####..####', '#.##.####..#..#', '####..###..####', '####..####.####', '###..#..#..#..#', '####.#####.####', '####.####..####']
function digits(px: Px, s: string, x: number, y: number, k: number, c: string): void {
  for (const ch of s) {
    if (ch === ':') { px(x, y + k, k, k, c); px(x, y + 3 * k, k, k, c); x += 2 * k; continue }
    const d = DIGIT[Number(ch)]
    for (let i = 0; i < 15; i++) if (d[i] === '#') px(x + (i % 3) * k, y + F(i / 3) * k, k, k, c)
    x += 4 * k
  }
}
const two = (n: number): string => String(n).padStart(2, '0')
const clock = (d: Date): string => `${two(d.getHours())}:${two(d.getMinutes())}`
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const dateOf = (d: Date, w: number): string => { const long = `${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`; return textWidth(long) < w - 8 ? long : `${DAYS[d.getDay()].slice(0, 3)}, ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}` }
/** Text that can be read on any picture. */
function clear(g: G, s: string, x: number, y: number, c = '#ffffff'): void {
  drawText(g, s, x + 1, y + 1, 'rgba(8,10,24,0.7)')
  drawText(g, s, x, y, c)
}

/* ---------- Pets and emblems, at most 11 by 9: readable in the office, and big up close ---------- */

type Art = [rows: string[], key: Record<string, string>]
/** `e` are the eyes, `f` the fur around them. */
const PETS: { art: Art; back: Own }[] = [
  { art: [['.f.....f.', '.ff...ff.', '.fffffff.', 'fffffffff', 'ffeffffef', 'fffwnwfff', 'ffwwwwwff', '.fffffff.', '..ccbcc..'], { f: '#e8964a', w: '#fff0dc', e: '#2b2030', n: '#d8566a', c: '#3f8fd0', b: '#ffd75a' }], back: ['#6fb3b8', '#a8d8d4', '#4f8f98'] },
  { art: [['.f.....f.', '.ff...ff.', '.fffffff.', 'fffffffff', 'ffeffffef', 'ffffnffff', 'fffffffff', '.fffffff.', '..ccbcc..'], { f: '#3d3a4c', e: '#ffd75a', n: '#e08a9a', c: '#e5534b', b: '#ffffff' }], back: ['#d88a9a', '#f4c0c4', '#b0607a'] },
  { art: [['..fffff..', 'dfffffffd', 'dfefffefd', 'dffwwwffd', 'ddwwnwwdd', '.dwwwwwd.', '..wwtww..', '..cctcc..', '..ccbcc..'], { f: '#c88a4c', d: '#7a4a2c', w: '#fff0dc', e: '#2b2030', n: '#2b2030', t: '#f07a8a', c: '#e5534b', b: '#ffd75a' }], back: ['#7fb45a', '#b8dc8c', '#4f8f4a'] },
  { art: [['..ff.ff..', '..fp.pf..', '..fp.pf..', '..fffff..', '.fffffff.', '.feffffe.', '.ffpnpff.', '.ffwwwff.', '..fffff..'], { f: '#f0ece4', p: '#f0a8b8', w: '#ffffff', e: '#40303c', n: '#d8566a' }], back: ['#8a7ab8', '#b8a8dc', '#5e4f90'] },
  { art: [['...gggg..', '..gggggg.', '..gwegggg', '.yygggggg', 'yyyggggg.', '.yyrrggg.', '..rrrrgg.', '..rrrrbg.', '..rrrrbb.'], { g: '#4cb05a', w: '#ffffff', e: '#20242c', y: '#f0c040', r: '#e8584a', b: '#3f7fd0' }], back: ['#f0c87a', '#fbe4ae', '#c08a40'] },
  { art: [['.p.....p.', '.fffffff.', 'fffffffff', 'ffeffffef', 'fwwwnwwwf', 'wwpwwwpww', 'wwwwwwwww', '.wwyyyww.', '..wwyww..'], { f: '#d8a060', p: '#f0a0a0', w: '#fff4e4', e: '#2b2030', n: '#c05a5a', y: '#f0c040' }], back: ['#5f8fc0', '#9cc4e4', '#3f6494'] }
]
const PIC: Record<string, { art: Art; back: Own }> = {
  // A rubber duck with a crown
  'james-podesta': { art: [['..o.o.o..', '..ooooo..', '..yyyy...', '..yeyyrr.', 'y.yyyy...', 'yyyyyyyy.', 'yyyzzyyy.', '.yyyyyy..', 'bbbbbbbbb'], { o: '#ffb02e', y: '#ffe05a', z: '#e0b030', e: '#20242c', r: '#f0803c', b: '#5fb8e0' }], back: ['#1d2c4c', '#2c4470', '#ffe05a'] },
  // A punched card
  'ada-lovelace': { art: [['wwwwwwwww.', 'wwwwwwwwww', 'wkwwkwkwww', 'wwkwwwwkww', 'wkwkwkwwkw', 'wwwkwwkwww', 'wkwwkwwkkw', 'wwwwwwwwww', 'vvvvvvvvvv'], { w: '#f7e6bc', k: '#5a2f6a', v: '#d0b27a' }], back: ['#4a2f5c', '#6c4684', '#f0c0e0'] },
  // The moth from the relay
  'grace-hopper': { art: [['...k...k...', '....k.k....', 'bb...k...bb', 'bcbb.k.bbcb', 'bccbbkbbccb', '.bbcbkbcbb.', '..bbbkbbb..', '.bcb.k.bcb.', '.bb..k..bb.'], { k: '#30242c', b: '#d8b486', c: '#8a5a3c' }], back: ['#23405e', '#34608a', '#ffe6b0'] },
  // Somebody running, in as few lines as can be
  'otl-aicher': { art: [['.....ww..', '.....ww..', '..wwww...', '.w.www.w.', 'w..ww.w..', '...www...', '..ww.ww..', '.ww...w..', 'ww....ww.'], { w: '#ffffff' }], back: ['#2f8fc4', '#58b0dc', '#a8e05a'] },
  'baroness-bezel': { art: [['..ppppppp..', '.pwwwwwwwp.', 'pwwwwwwwwwp', 'pwwaaaaawwp', 'pwwwwwwwwwp', 'pwwbbbwwwwp', 'pwwwwwwwwwp', '.pwwwwwwwp.', '..ppppppp..'], { p: '#ff8ab8', w: '#fff4fa', a: '#b06ad8', b: '#8fd0f0' }], back: ['#5c2f6c', '#884a98', '#ffb8d8'] },
  // A wave with a mountain behind it
  hokusai: { art: [['..www......', '.wwbbw.....', 'wwbbbbw....', 'w.wbbbw....', '...wbbb..s.', '..wbbbb.sss', '.wbbdbbmmmm', 'bbbddbbbbbb', 'bddddddbbdd'], { w: '#ffffff', b: '#3f7fb4', d: '#1f4a7c', s: '#ffffff', m: '#7a8fa8' }], back: ['#e8dcb8', '#f4ecd0', '#c8b888'] },
  // A head of marble
  michelangelo: { art: [['..sssss..', '.sdsdsds.', '.sswwwss.', '.swewewd.', '..wwwwd..', '..wwswd..', '...wwd...', '..wwwwd..', '.wwwwwwd.'], { s: '#d8d4cc', d: '#a8a49c', w: '#f8f4ec', e: '#8c8880' }], back: ['#8a4438', '#b0644c', '#ffe0b0'] },
  // A house, a die and a coin
  'lizzie-magie': { art: [['...r.......', '..rrr......', '.rrrrr.....', 'rrrrrrr....', '.wwwww.kkkk', '.wdwbw.kekk', '.wdwww.kkkk', '.wdwww.kkek', 'ggggggggggg'], { r: '#e5534b', w: '#fff4dc', d: '#8a5a3c', b: '#7ac0f0', k: '#ffffff', e: '#20242c', g: '#4f9f5a' }], back: ['#24604c', '#38866a', '#ffd75a'] },
  'gunpei-yokoi': { art: [['.ggggggggg.', 'ggssssssagg', 'gkgsllssgag', 'kkksllssagg', 'gkgsssssgag', 'gggslslsggg', 'ggssssssggg', '.ggggggggg.', '...........'], { g: '#c4564c', s: '#a8c070', l: '#3c5030', k: '#30242c', a: '#ffd75a' }], back: ['#30405c', '#486088', '#a8c070'] },
  // Lightning over a tower
  'mary-shelley': { art: [['.....y.....', '....yy.....', '...yy......', '..yyyy.k.k.', '....y..kkk.', '...y...kyk.', '..k....kkk.', '.kkk..kkkkk', 'kkkkkkkkkkk'], { y: '#ffe86a', k: '#141222' }], back: ['#3c2f5c', '#5a4884', '#9adc7a'] },
  // Two reels of tape
  'delia-derbyshire': { art: [['.sss...sss.', 's.o.s.s.o.s', 'sooos.sooos', 's.o.s.s.o.s', '.sss...sss.', '..bbbbbbb..', '.bbbhhhbbb.', '.bgbhhhbrb.', '.bbbbbbbbb.'], { s: '#d8dce4', o: '#a8603c', b: '#5a4238', h: '#e8c890', g: '#6cf0a0', r: '#ff6a5a' }], back: ['#1f4c54', '#2f7078', '#ffb35c'] },
  // A capsule going round the Earth
  'katherine-johnson': { art: [['........w..', '...bbb.w...', '..bggbb....', '.bgggbbb...', '.bbggbbb...', '.bbbbggb...', '..bbbgb....', 'w..bbb.....', '.w.........'], { b: '#3f8fe0', g: '#5fc06a', w: '#e8f0ff' }], back: ['#0e1230', '#1a2150', '#ffe06a'] },
  // Knitting, with somebody in it
  'nana-null': { art: [['n.......n..', '.n.....n...', '..nppppn...', '..pqppqpp..', '.ppqpqppp..', '.pqppqpqp..', '.pppqppqp..', '..pqppqp.p.', '...pppp.pp.'], { n: '#e8ecf4', p: '#f08aa8', q: '#c0587c' }], back: ['#4c6a4a', '#6c9468', '#ffe0ea'] },
  'marie-curie': { art: [['...www...', '...w.w...', '...w.w...', '..w...w..', '..wgggw..', '.wgglggw.', 'wggglgggw', 'wglggggGw', '.wwwwwww.'], { w: '#dff0f4', g: '#7af08a', l: '#e0ffd8', G: '#4cc06a' }], back: ['#16302c', '#22504a', '#a8ffb0'] },
  // Valves
  'tommy-flowers': { art: [['.ww..ww..ww', 'wggwwggwwgg', 'wogwwogwwog', 'wogwwogwwog', 'wggwwggwwgg', 'wwwwwwwwwww', '.kk..kk..kk', '.ss..ss..ss', '.ss..ss..ss'], { w: '#c8dce4', g: '#6a5a50', o: '#ffa040', k: '#30343c', s: '#8a92a0' }], back: ['#26282f', '#40444f', '#ffb060'] },
  // The pump on the map
  'john-snow': { art: [['....kkk....', '..kkkkk....', '.k..kkk....', 'k...kkkkk..', 'k...kkk.k..', '....kkk.b..', '....kkk....', '....kkk.b..', '...kkkkk...'], { k: '#30343c', b: '#4fa8e0' }], back: ['#d8cca8', '#ece2c4', '#c0453c'] },
  // A rotor
  'alan-turing': { art: [['...b.b.b...', '..bbbbbbb..', '.bbddddddb.', 'bbdkkkkkdbb', '.bdkooRkdb.', 'bbdkkkkkdbb', '.bbddddddb.', '..bbbbbbb..', '...b.b.b...'], { b: '#d8b050', d: '#8a6a2c', k: '#1c2028', o: '#5a6070', R: '#ffe06a' }], back: ['#203a34', '#31584e', '#ffe6a0'] },
  // A star on every channel
  'hedy-lamarr': { art: [['.....y.....', '....yyy....', 'yyyyyyyyyyy', '.yyyyyyyyy.', '..yyyyyyy..', '..yyyyyyy..', '.yyyyyyyyy.', '.yyy...yyy.', '.y.......y.'], { y: '#ffd75a' }], back: ['#6a2440', '#943a5c', '#ffe6a0'] }
}
/** As big as fits, in the middle of what the time leaves free. */
function big(p: Pen, [rows, key]: Art, dy = 0): { x: number; y: number; k: number } {
  const aw = Math.max(...rows.map((r) => r.length))
  // Up close, between the date and the words at the bottom
  const foot = p.away ? 15 : 4
  const k = p.tiny ? 1 : Math.max(2, F(Math.min((p.w - 6) / aw, (p.h - 25 - foot) / rows.length)))
  const x = R((p.w - aw * k) / 2)
  const y = p.tiny ? R((p.h - rows.length) / 2) + dy : p.h - foot - rows.length * k + R(dy * k)
  art(p.px, x, y, rows, key, k)
  return { x, y, k }
}

/* ---------- The designs ---------- */

const PALETTES: Own[] = [
  ['#232a4a', '#4a6fb0', '#ffd166'], ['#3a1f3c', '#a8487c', '#ffb0c8'], ['#17342f', '#2f8f74', '#c8f08a'], ['#3c2418', '#b8623c', '#ffd9a0'], ['#1c2430', '#5a7894', '#7af0e0'],
  ['#2c2350', '#7a5ac8', '#ff9ad0'], ['#401c20', '#c04c48', '#ffe6b0'], ['#12303e', '#2f84a0', '#ffb35c']
]
const NIGHT = ['#0d1230', '#161d46', '#252c5c']
const hourOf = (d: Date): number => d.getHours() + d.getMinutes() / 60
/** Life, worked out ahead: `gens` pictures of `w` by `h` cells. */
const lives = new Map<string, Uint8Array[]>()
function life(w: number, h: number, n: number): Uint8Array[] {
  const key = `${w} ${h} ${n % 8}`
  let all = lives.get(key)
  if (!all) {
    if (lives.size > 24) lives.clear()
    let now = Uint8Array.from({ length: w * h }, (_, i) => +(chance(i, n % 8) < 0.34))
    all = []
    for (let k = 0; k < 90; k++) {
      all.push(now)
      const next = new Uint8Array(w * h)
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let c = 0
        for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) if (i || j) c += now[mod(y + j, h) * w + mod(x + i, w)]
        next[y * w + x] = +(c === 3 || (c === 2 && !!now[y * w + x]))
      }
      now = next
    }
    lives.set(key, all)
  }
  return all
}
/** Where the pipes go: a cell and its colour, piece by piece. */
const plumbing = new Map<string, [number, number, number, boolean][]>()
function pipes(w: number, h: number, n: number): [number, number, number, boolean][] {
  const key = `${w} ${h} ${n % 16}`
  let all = plumbing.get(key)
  if (!all) {
    if (plumbing.size > 24) plumbing.clear()
    all = []
    const used = new Set<number>()
    let s = n % 16
    const dice = () => chance(++s, n % 16)
    for (let k = 0; k < 6; k++) {
      let [x, y, d] = [F(dice() * w), F(dice() * h), F(dice() * 4)]
      for (let i = 0; i < (w * h) / 7 && !used.has(y * w + x); i++) {
        used.add(y * w + x)
        const turn = dice() < 0.3
        if (turn) d = (d + (dice() < 0.5 ? 1 : 3)) % 4
        all.push([x, y, k, turn || i === 0])
        for (let q = 0; q < 4; q++) {
          const e = (d + q) % 4
          const [nx, ny] = [x + [1, 0, -1, 0][e], y + [0, 1, 0, -1][e]]
          if (nx >= 0 && ny >= 0 && nx < w && ny < h && !used.has(ny * w + nx)) { if (q) all[all.length - 1][3] = true; x = nx; y = ny; d = e; break }
        }
      }
    }
    plumbing.set(key, all)
  }
  return all
}
/** The digits of the falling code, in one row per brightness. */
let rain: HTMLCanvasElement | null = null
const RAIN = ['#e8fff0', '#6cf0a0', '#2fae68', '#17603c']
function glyphs(): HTMLCanvasElement {
  if (!rain) {
    rain = document.createElement('canvas')
    rain.width = 40
    rain.height = 24
    const g = rain.getContext('2d')!
    RAIN.forEach((c, j) => { for (let i = 0; i < 10; i++) digits((x, y, w, h, q) => { g.fillStyle = q; g.fillRect(x, y, w, h) }, String(i), i * 4, j * 6, 1, c) })
  }
  return rain
}

const SUNSET = ['#3a2a5e', '#7c3f72', '#c85a68', '#f08c5a', '#fbc46c']
const DESIGNS = {
  /** The little square that has always wandered about. */
  square: {
    time: 'corner',
    live: ({ px, w, h, t, own, tiny }) => {
      px(0, 0, w, h, own[0])
      const s = tiny ? 4 : 16
      const at = (q: number): [number, number] => [F(bounce(q * (tiny ? 5 : 16), w - s)), F(bounce(q * (tiny ? 3.4 : 11) + 3, h - s))]
      if (!tiny) for (let i = 4; i > 0; i--) { const [x, y] = at(t - i * 0.22); px(x + i, y + i, s - i * 2, s - i * 2, own[1] + ['', '88', '55', '33', '1c'][i]) }
      const [x, y] = at(t)
      const q = s / 4
      px(x, y, s, s, own[2]); px(x + q, y + q, s - q * 2, s - q * 2, own[1])
      if (!tiny) { px(x, y, s, 1, '#ffffff88'); px(x, y + s - 1, s, 1, '#00000033') }
    }
  },
  /** The time, as big as it goes. */
  clock: {
    time: 'own',
    live: ({ g, px, w, h, own, now, tiny, away }) => {
      px(0, 0, w, h, own[0])
      const s = clock(now)
      if (w < 17 || (!tiny && w < h)) {
        const k = tiny ? 1 : F(Math.min((w - 12) / 7, (h - (away ? 34 : 18)) / 11))
        const y = R((h - 11 * k) / 2) - (tiny ? 0 : away ? 13 : 6)
        digits(px, s.slice(0, 2), R((w - 7 * k) / 2), y, k, '#ffffff')
        digits(px, s.slice(3), R((w - 7 * k) / 2), y + 6 * k, k, own[2])
        if (!tiny) { const d = dateOf(now, w); drawText(g, d, (w - textWidth(d)) / 2, y + 11 * k + 5, own[2]) }
        return
      }
      const k = tiny ? Math.max(1, F(Math.min((w - 2) / 17, (h - 2) / 5))) : F(Math.min((w - 12) / 17, (h - (away ? 38 : 26)) / 5))
      const [x, y] = [R((w - 17 * k) / 2), R((h - 5 * k) / 2) - (tiny ? (h > 9 && k < 2 ? 1 : 0) : away ? 14 : 7)]
      digits(px, s, x, y, k, '#ffffff')
      // The seconds go along below
      const sec = now.getSeconds()
      if (tiny) { if (y + 5 * k + 1 < h) { px(x, y + 5 * k + 1, 17 * k, 1, own[1]); px(x, y + 5 * k + 1, R((17 * k * sec) / 60), 1, own[2]) } }
      else { px(x, y + 5 * k + 4, 17 * k, 2, own[1]); px(x, y + 5 * k + 4, R((17 * k * sec) / 60), 2, own[2]); const d = dateOf(now, w); if (!away || h > 50) drawText(g, d, (w - textWidth(d)) / 2, y + 5 * k + 9, own[2]) }
    }
  },
  /** A photo of whoever waits at home. */
  pet: {
    time: 'top',
    key: ({ n }) => String(n % PETS.length),
    back: ({ px, w, h, n, tiny }) => { const [a, b, c] = PETS[n % PETS.length].back; px(0, 0, w, h, a); if (tiny) { px(0, h - 3, w, 3, c); return } for (let y = 0; y < h; y += 12) for (let x = (y / 12) % 2 ? 6 : 0; x < w; x += 24) { px(x + 1, y + 2, 4, 3, b); px(x, y, 1, 1, b); px(x + 2, y, 1, 1, b); px(x + 4, y, 1, 1, b) } disc(px, w / 2, h * 0.72, h * 0.4, b); px(0, h - 5, w, 5, c) },
    live: (p) => {
      const { art: [rows, key] } = PETS[p.n % PETS.length]
      const blink = p.t % 4.3 < 0.25
      const at = big(p, [rows, blink ? { ...key, e: key.f ?? key.g } : key], p.t % 9 < 0.9 && p.t % 9 > 0.3 ? (p.tiny ? 0 : 0.34) : 0)
      if (p.season === 'christmas') { const { x, y, k } = at; const u = p.tiny ? -1 : -2; for (const [a, b, c, d] of [[5, u - 1, 1, '#ffffff'], [4, u, 2, '#e5534b'], [3, u + 1, 4, '#e5534b'], [2, u + 2, 6, '#ffffff']] as const) p.px(x + a * k, y + b * k, c * k, k, d) }
    }
  },
  stars: {
    time: 'top', wide: true,
    back: ({ px, w, h }) => { sky(px, w, h, ['#080a1e', '#0e1130', '#171642']); if (h > 30) for (let i = 0; i < 26; i++) px(i * (w / 26) - 6, h * 0.75 - i * (h / 42) + chance(i) * 7, 18, 5, 'rgba(130,90,190,0.10)') },
    live: ({ px, w, h, t, tiny, n }) => {
      for (let i = 0, m = tiny ? 12 : R((w * h) / 170); i < m; i++) {
        const near = i % 5 === 0 ? 2 : i % 2
        const x = mod(chance(i, n % 9) * w - t * (tiny ? 0.5 + near * 0.8 : 1.5 + near * 3), w)
        const y = chance(i, 7 + (n % 9)) * h
        const lit = Math.sin(t * 1.7 + i * 2.1) > -0.6
        px(F(x), F(y), 1, 1, near === 2 ? '#ffffff' : lit ? '#a8b4e8' : '#59639c')
        if (!tiny && near === 2 && i % 15 === 0 && lit) { px(F(x) - 1, F(y), 3, 1, '#cdd8ff'); px(F(x), F(y) - 1, 1, 3, '#cdd8ff') }
      }
      // One falls now and then
      const k = (t % 9) / 0.8
      if (k < 1) for (let i = 0; i < (tiny ? 3 : 9); i++) px(w * 0.85 - k * w * 0.5 + i, h * 0.12 + k * h * 0.4 - i * 0.5, 1, 1, i < 2 ? '#ffffff' : '#7f8cd0')
    }
  },
  /** Code that rains. */
  code: {
    time: 'corner', wide: true,
    live: ({ g, px, w, h, t, tiny, n }) => {
      px(0, 0, w, h, '#06120c')
      if (tiny) { for (let x = 0; x < w; x += 2) { const len = 4 + chance(x, n % 7) * 4; const y = mod(t * (3 + chance(x, 3) * 5) + chance(x, 5) * 40, h + len); for (let i = 0; i < len; i++) { const q = F(y) - i; if (q >= 0 && q < h) px(x, q, 1, 1, RAIN[i ? Math.min(3, 1 + F((i / len) * 3)) : 0]) } } return }
      const img = glyphs()
      for (let c = 0; c * 5 < w; c++) {
        const len = 5 + F(chance(c, n % 7) * 7)
        const y = F(mod(t * (3 + chance(c, 3) * 5) + chance(c, 5) * 60, h / 6 + len))
        for (let i = 0; i < len; i++) if (y - i >= 0) g.drawImage(img, F(chance(c, y - i + (i ? 0 : F(t * 9))) * 10) * 4, (i ? Math.min(3, 1 + F((i / len) * 3)) : 0) * 6, 3, 5, c * 5 + 1, (y - i) * 6, 3, 5)
      }
    }
  },
  /** A valley where it's as late as it is. */
  valley: {
    time: 'top', wide: true,
    key: ({ now, season }) => `${F(hourOf(now) * 4)} ${season}`,
    back: ({ px, w, h, now, tiny, season }) => {
      const o = hourOf(now)
      const [colors, a, b, c, lit] = o < 5.5 || o >= 21 ? [NIGHT, '#1a2444', '#141b36', '#0e142a', true] as const
        : o < 8 ? [['#5f6cae', '#c88aa8', '#f4b88a', '#fbe0a8'], '#7f7aa0', '#5a7a6c', '#3f5c4c', false] as const
          : o < 17.5 ? [['#5aa8dc', '#88c6ea', '#c4e4f0'], '#8fb0c0', '#6fae5c', '#4a8a48', false] as const
            : [['#3c2f64', '#8a4a78', '#e07a5c', '#f8b868'], '#5c4a78', '#46506a', '#2c3850', true] as const
      sky(px, w, h * 0.75, colors as unknown as string[])
      const night = o < 5.5 || o >= 21
      if (night) for (let i = 0; i < (tiny ? 6 : 40); i++) px(F(chance(i) * w), F(chance(i, 2) * h * 0.5), 1, 1, i % 3 ? '#8f9cd8' : '#ffffff')
      // Sun and moon go over from left to right
      const k = night ? mod(o - 21, 24) / 8.5 : (o - 5.5) / 15.5
      disc(px, w * (0.1 + k * 0.8), h * (0.55 - Math.sin(k * Math.PI) * 0.4), tiny ? 1.5 : 6, night ? '#f4ecd0' : '#fff0a8')
      const snow = season === 'christmas'
      hills(px, w, h, h * 0.62, h * 0.09, w / 9, 4, a)
      hills(px, w, h, h * 0.76, h * 0.06, w / 7, 40, snow ? (night ? '#8f9cc4' : '#dfe8f4') : b)
      if (!tiny) for (let i = 0; i < w / 9; i++) { const x = F(chance(i, 9) * w); const y = R(h * 0.8 + chance(i, 4) * 6); for (let j = 0; j < 8; j++) px(x - (j >> 1), y - 8 + j, (j >> 1) * 2 + 1, 1, snow && j < 3 ? '#ffffff' : c) }
      hills(px, w, h, h * 0.92, h * 0.04, w / 5, 12, snow ? (night ? '#b4c0e0' : '#ffffff') : c)
      // Somebody lives there
      const [x, y, q] = tiny ? [R(w * 0.7), R(h * 0.9) - 2, 1] : [R(w * 0.7), R(h * 0.9) - 9, 3]
      px(x, y, 3 * q, 2 * q + (tiny ? 1 : 3), '#7a4a38'); px(x - (tiny ? 0 : 2), y - q, 3 * q + (tiny ? 0 : 4), q, snow ? '#ffffff' : '#a8483c'); px(x + q, y + (tiny ? 1 : 2), q, q, lit ? '#ffe07a' : '#c8e0ec')
    },
    live: ({ px, w, h, t, tiny, now, season }) => {
      const o = hourOf(now)
      if (season === 'christmas') { for (let i = 0; i < (tiny ? 7 : 46); i++) px(F(mod(chance(i) * w + Math.sin(t + i) * 2, w)), F(mod(chance(i, 3) * h + t * (tiny ? 2 : 7 + (i % 3) * 3), h)), 1, 1, '#ffffff'); return }
      if (o >= 5.5 && o < 21) for (let i = 0; i < 2; i++) { const [cw, x] = [tiny ? 4 : 18, mod(t * (tiny ? 0.4 : 1.6) * (1 + i * 0.4) + i * w * 0.55, w + 20) - 14]; const y = h * (0.16 + i * 0.16); px(F(x), F(y), cw, tiny ? 1 : 3, 'rgba(255,255,255,0.8)'); if (!tiny) px(F(x) + 4, F(y) - 2, 9, 2, 'rgba(255,255,255,0.8)') }
      else if (!tiny) for (let i = 0; i < 5; i++) if (Math.sin(t * 1.4 + i * 2) > 0.2) px(F(w * (0.15 + i * 0.13) + Math.sin(t * 0.5 + i) * 5), F(h * 0.86 + Math.cos(t * 0.7 + i) * 3), 1, 1, '#d8f07a')
    }
  },
  aquarium: {
    time: 'top', wide: true,
    back: ({ px, w, h, tiny }) => {
      sky(px, w, h, ['#3fb0d0', '#2788b8', '#1c649c', '#164c80']); px(0, h - (tiny ? 2 : 7), w, 9, '#e0c88c')
      if (!tiny) { for (let i = 0; i < 5; i++) for (let y = 0; y < h * 0.7; y++) px(R(w * (0.05 + i * 0.22) + y * 0.4), y, 6, 1, 'rgba(255,255,255,0.05)'); for (let i = 0; i < w / 6; i++) px(chance(i) * w, h - 6 + chance(i, 2) * 5, 2, 1, i % 2 ? '#c0a468' : '#f4e4b4'); const x = R(w * 0.72); px(x, h - 19, 14, 13, '#8a92a8'); for (let i = 0; i < 3; i++) px(x + i * 5, h - 22, 4, 3, '#8a92a8'); px(x, h - 19, 14, 1, '#b4bccc'); px(x + 5, h - 13, 4, 7, '#1c3c60') }
    },
    live: ({ px, w, h, t, tiny, n }) => {
      for (const [i, f] of (tiny ? [0.15, 0.85] : [0.08, 0.14, 0.2, 0.55, 0.61, 0.93]).entries()) for (let j = 0, k = tiny ? 5 : 16 + (i % 3) * 6; j < k; j++) px(R(w * f + Math.sin(t * 1.3 + j * (tiny ? 0.9 : 0.35) + i) * (tiny ? 0.6 : 1.6)), h - (tiny ? 2 : 6) - j, tiny ? 1 : 2, 1, i % 2 ? '#3f9a5c' : '#5fc06a')
      const C = ['#ff9a3c', '#ffe05a', '#f4f0e8', '#ff7a9a']
      for (let i = 0; i < (tiny ? 2 : w > 180 ? 7 : 4); i++) {
        const left = (i + n) % 2 === 1
        const s = tiny ? 1 : 2 + (i % 2)
        const x = mod(t * (tiny ? 2.2 + i : 7 + i * 2) + chance(i, n % 5) * w, w + 12 * s) - 6 * s
        const X = F(left ? w - x : x)
        const y = F(h * (tiny ? 0.25 + i * 0.32 : 0.36 + ((i * 0.37) % 0.42)) + Math.sin(t * 1.2 + i * 2) * s)
        const c = C[(i + n) % 4]
        if (tiny) { px(X, y, 3, 2, c); px(left ? X + 3 : X - 1, y + (F(t * 3) % 2), 1, 1, c); continue }
        art(px, X, y, left ? ['..ff..', '.ffff.f', 'feffwff', '.ffff.f', '..ff..'] : ['..ff..', 'f.ffff.', 'ffwffef', 'f.ffff.', '...ff.'], { f: c, w: i % 2 ? '#ffffff' : '#30303a', e: '#20242c' }, s)
      }
      for (let i = 0; i < (tiny ? 2 : 8); i++) { const k = mod(t * (tiny ? 0.25 : 0.16) + chance(i), 1); px(F(w * (0.3 + (i % 3) * 0.24) + Math.sin(t * 2 + i) * 1.5), F(h * (1 - k)), tiny || i % 2 ? 1 : 2, tiny || i % 2 ? 1 : 2, '#c8f0fa') }
    }
  },
  /** The studio's name, which never quite hits the corner. */
  logo: {
    time: 'corner',
    live: ({ g, px, w, h, t, studio, tiny }) => {
      px(0, 0, w, h, '#0c0e18')
      const C = ['#ff7a6c', '#ffd166', '#6cf0a0', '#7ac0ff', '#c89aff', '#ff9ad0']
      const name = fontText(studio) || 'Studio'
      const text = tiny ? '' : fit(name, w - 30)
      const [bw, bh] = tiny ? [7, 9] : [textWidth(text) + 12, 17]
      const [vx, vy] = tiny ? [3.2, 2.1] : [13, 9]
      const [mw, mh] = [Math.max(1, w - bw), Math.max(1, h - bh)]
      const c = C[(F((t * vx) / mw) + F((t * vy) / mh)) % C.length]
      const [x, y] = [F(bounce(t * vx, mw)), F(bounce(t * vy, mh))]
      if (tiny) { px(x, y, 7, 9, c); const s = name[0].toUpperCase(); drawText(g, s, x + F((8 - textWidth(s)) / 2), y + 1, '#0c0e18'); return }
      px(x + 2, y, bw - 4, bh, c); px(x, y + 2, bw, bh - 4, c); px(x + 1, y + 1, bw - 2, bh - 2, c); px(x + 2, y + 1, bw - 4, 1, '#ffffff88')
      drawText(g, text, x + 6, y + 5, '#0c0e18')
    }
  },
  /** Holiday pictures, one after the other. */
  slides: {
    time: 'corner',
    live: (p) => {
      const each: LockId[] = ['sunset', 'pet', 'valley', 'cup', 'aquarium']
      const at = p.t / 7 + (p.n % 5)
      const k = Math.min(1, (at % 1) * 7)
      const show = (i: number, dx: number): void => { p.g.save(); p.g.translate(dx, 0); paintOne(each[mod(i, 5)], { ...p, season: null }); p.g.restore() }
      if (k < 1) show(F(at) - 1, -R(k * p.w))
      show(F(at), R((1 - k) * p.w))
      if (!p.tiny) for (let i = 0; i < 5; i++) p.px(R(p.w / 2) - 12 + i * 5, p.h - 5, 3, 3, i === F(at) % 5 ? '#ffffff' : 'rgba(255,255,255,0.4)')
    }
  },
  /** A sheet stuck on the screen. */
  note: {
    time: 'corner',
    live: ({ g, px, w, h, t, own, words, tiny }) => {
      px(0, 0, w, h, own[1])
      if (tiny) {
        const s = Math.min(w - 2, h - 1, 11)
        const [x, y] = [R((w - s) / 2), R((h - s) / 2)]
        px(x + 1, y + 1, s, s, own[0]); px(x, y, s, s, '#ffe98a'); px(x, y, s, 2, '#e8c84c'); for (const [j, k] of [[4, s - 3], [6, s - 5], [8, s - 4]]) if (j < s - 1) px(x + 1, y + j, k, 1, '#6b4a2c')
        return
      }
      for (let y = 4; y < h; y += 9) for (let x = (y % 2) * 5 + 3; x < w; x += 12) px(x, y, 2, 2, own[0] + '44')
      const nw = Math.min(w - 14, 92)
      const lines = wrap(words, nw - 14, 3)
      const nh = 21 + lines.length * 11
      const [x, y] = [R((w - nw) / 2), R((h - nh) / 2) - 2]
      const lift = Math.sin(t * 0.9) > 0.3 ? 1 : 0
      px(x + 3, y + 3, nw, nh, 'rgba(10,8,20,0.35)'); px(x, y, nw, nh, '#ffe98a'); px(x, y, nw, 6, '#f0d45c'); px(R(w / 2) - 11, y - 4, 22, 8, 'rgba(255,255,255,0.6)')
      px(x + nw - 8, y + nh - 5 - lift, 8, 5 + lift, own[1]); px(x + nw - 8, y + nh - 5 - lift, 7, 4, '#d8b848'); px(x + nw - 8, y + nh - 1, 8, 1, own[1])
      lines.forEach((s, i) => drawText(g, s, x + (nw - textWidth(s)) / 2, y + 12 + i * 11, '#5b3320'))
    }
  },
  pipes: {
    time: 'corner',
    live: ({ px, w, h, t, tiny, n }) => {
      px(0, 0, w, h, '#0b0c14')
      const s = tiny ? 2 : 7
      const all = pipes(Math.ceil(w / s), Math.ceil(h / s), n + F(t / 24))
      const show = Math.ceil(all.length * Math.min(1, 0.25 + (t % 24) / 24))
      const C = [['#e5534b', '#ff9a8a', '#8f2c30'], ['#4cb782', '#94ecb8', '#24704c'], ['#f0c040', '#ffec9a', '#9a7420'], ['#4f94e0', '#a4d0ff', '#28548f'], ['#b06ad8', '#e0b0ff', '#683888'], ['#f08a3c', '#ffc890', '#94501c']]
      for (let i = 0; i < show; i++) {
        const [cx, cy, k, joint] = all[i]
        const [a, l, d] = C[k]
        const [x, y] = [cx * s, cy * s]
        if (tiny) { px(x, y, 2, 2, a); px(x, y, 1, 1, l); continue }
        const last = i && all[i - 1][2] === k ? all[i - 1] : null
        // Back to the piece before
        if (last && last[0] !== cx) { const x0 = Math.min(cx, last[0]) * s + 3; px(x0, y + 1, s, 5, a); px(x0, y + 2, s, 1, l); px(x0, y + 5, s, 1, d) }
        if (last && last[1] !== cy) { const y0 = Math.min(cy, last[1]) * s + 3; px(x + 1, y0, 5, s, a); px(x + 2, y0, 1, s, l); px(x + 5, y0, 1, s, d) }
        if (joint) { px(x + 1, y, 5, 7, a); px(x, y + 1, 7, 5, a); px(x + 1, y + 1, 3, 1, l); px(x + 1, y + 2, 1, 2, l); px(x + 2, y + 6, 4, 1, d); px(x + 6, y + 2, 1, 4, d) }
      }
    }
  },
  sunset: {
    time: 'top', wide: true,
    back: ({ px, w, h, tiny }) => {
      const sea = R(h * 0.64)
      sky(px, w, sea, SUNSET)
      const [cx, r] = [w * 0.5, tiny ? 3 : h * 0.2]
      for (let y = -F(r); y <= 1; y++) { const k = R(Math.sqrt(Math.max(0, r * r - y * y + r * 0.5))); px(R(cx) - k, sea + y - 1, k * 2 + 1, 1, y < -r * 0.5 ? '#fff4b8' : '#ffe08a') }
      px(0, sea, w, h - sea, '#5c3a70'); px(0, R(h * 0.84), w, h, '#442c5c')
      if (!tiny) { for (const [x, y, k] of [[0.12, 0.38, 22], [0.7, 0.3, 28], [0.82, 0.44, 16]]) { px(w * x, h * y, k, 2, '#ffb08a'); px(w * x + 4, h * y - 1, k - 10, 1, '#ffd0a0') } const x = R(w * 0.9); for (let i = 0; i < 26; i++) px(x + R(Math.sin(i / 14) * 3), h - i, 2, 1, '#241a34'); for (const d of [-1, 1]) for (let i = 0; i < 12; i++) { px(x + 3 + d * i, h - 27 + R((i * i) / 22), 2, 2, '#241a34'); px(x + 3 + d * R(i * 0.7), h - 28 + R((i * i) / 9), 2, 1, '#241a34') } px(x - 12, h - 2, 26, 2, '#241a34') }
    },
    live: ({ px, w, h, t, tiny }) => {
      const sea = R(h * 0.64)
      for (let j = tiny ? 0 : 1; j < h - sea; j += tiny ? 1 : 2) { const k = Math.max(1, R((tiny ? 3 : h * 0.17) * (1 - j / (h - sea) * 0.6) + Math.sin(t * 2 + j * 1.7) * (tiny ? 1 : 3))); px(R(w / 2) - k + R(Math.sin(t + j) * (tiny ? 0.6 : 1.5)), sea + j, k * 2 + 1, 1, j % 4 < 2 ? '#ffc070' : '#f08c6a') }
      if (tiny) return
      const x = R(mod(t * 1.5, w + 30)) - 15
      px(x, sea - 1, 11, 2, '#2c1e3c'); for (let i = 0; i < 9; i++) px(x + 5, sea - 11 + i, 1 + (i >> 1), 1, '#f8ecd8'); px(x + 4, sea - 12, 1, 11, '#2c1e3c')
    }
  },
  /** A cup of something hot. */
  cup: {
    time: 'top',
    back: ({ px, w, h, own, tiny }) => {
      px(0, 0, w, h, '#4a3028')
      if (!tiny) for (let y = 0; y < h; y += 6) for (let x = (y / 6) % 2 ? -6 : 0; x < w; x += 12) px(x, y, 11, 5, '#54382e')
      const table = h - (tiny ? 3 : 12)
      px(0, table, w, h, '#8a5a38'); px(0, table, w, 1, '#c08a58')
      const k = tiny ? 1 : 4
      const [x, y] = [R(w / 2) - 4 * k, table - 6 * k + (tiny ? 1 : 3)]
      px(x - k, y + 6 * k, 9 * k, k, '#d8cdb8'); px(x, y, 7 * k, 5 * k, own[2]); px(x + k, y + 5 * k, 5 * k, k, own[2]); px(x, y, 7 * k, k, '#3a2018'); px(x + k * 7, y + k, k * 2, k, own[2]); px(x + k * 8, y + k, k, k * 3, own[2]); px(x + k * 7, y + k * 3, k, k, own[2])
      if (!tiny) { px(x, y, 28, 1, '#ffffff'); px(x + 2, y + 6, 2, 12, '#ffffff88'); px(x + 24, y + 5, 4, 15, '#0000001c'); for (const [i, j] of [[-22, 0], [-16, 1], [-19, -3], [40, 0]]) { px(x + i, table + 1 + j, 6, 4, '#3a2018'); px(x + i + 1, table + 2 + j, 4, 1, '#6b4030') } }
    },
    live: ({ px, w, h, t, tiny }) => { const y0 = tiny ? h - 9 : h - 36; for (const o of tiny ? [-2, 1] : [-9, -1, 7]) for (let i = 0, m = tiny ? 4 : 17; i < m; i++) { const k = i / m; px(R(w / 2) + o + R(Math.sin(i * (tiny ? 1.2 : 0.42) - t * 2 + o) * (tiny ? 0.8 : 2)), y0 - i, tiny ? 1 : 2, 1, `rgba(255,244,228,${(0.75 * (1 - k)).toFixed(2)})`) } }
  },
  fire: {
    time: 'top',
    back: ({ px, w, h, tiny }) => { px(0, 0, w, h, '#1a100e'); if (tiny) { px(0, h - 1, w, 1, '#4a2c1c'); return } for (let y = 0; y < h; y += 7) for (let x = (y / 7) % 2 ? -8 : 0; x < w; x += 16) px(x, y, 15, 6, '#281814'); px(0, h - 5, w, 5, '#3a2820') },
    live: ({ px, w, h, t, tiny }) => {
      const s = tiny ? 1 : 3
      const n = tiny ? w - 4 : F(Math.min(w * 0.5, 90) / s)
      const x0 = R((w - n * s) / 2)
      const floor = h - (tiny ? 2 : 11)
      for (let i = 0; i < n; i++) {
        const mid = Math.sin(((i + 0.5) / n) * Math.PI)
        const v = 0.55 + 0.25 * Math.sin(t * 5.1 + i * 1.3) + 0.2 * Math.sin(t * 8.3 + i * 2.9)
        const top = mid * v * (tiny ? h - 3 : h * 0.62)
        for (const [k, c] of [[1, '#c8381c'], [0.72, '#f07a24'], [0.45, '#ffc040'], [0.2, '#fff0a0']] as const) { const q = Math.ceil((top * k) / s) * s; if (q > 0) px(x0 + i * s, floor - q, s, q, c) }
      }
      for (let i = 0; i < (tiny ? 2 : 9); i++) { const k = mod(t * 0.5 + chance(i), 1); px(w / 2 + (chance(i, 2) - 0.5) * n * s * 0.7 + Math.sin(t * 3 + i) * 2, floor - k * h * 0.85, 1, 1, k < 0.6 ? '#ffc040' : '#a04a24') }
      if (tiny) px(3, floor, w - 6, 1, '#7a4a2c')
      else { const [a, b] = [x0 - 5, n * s + 10]; px(a, floor - 1, b, 6, '#6b3c24'); px(a, floor - 1, b, 1, '#a8663c'); px(a, floor + 1, 4, 3, '#d8a468'); px(a + b - 4, floor + 1, 4, 3, '#d8a468'); px(a + 14, floor - 5, b - 28, 5, '#57301c'); px(a + 14, floor - 5, b - 28, 1, '#ffa040') }
    }
  },
  /** Out of the window of a night train. */
  train: {
    time: 'top', wide: true,
    back: ({ px, w, h, tiny }) => { sky(px, w, h, ['#1a2048', '#33336c', '#6a4c88', '#c4788c']); disc(px, w * 0.76, h * 0.26, tiny ? 1.5 : 6, '#fff0c8') },
    live: ({ px, w, h, t, tiny }) => {
      const v = tiny ? 1 : 5
      hills(px, w, h, h * 0.66, h * 0.09, tiny ? 4 : 19, t * v * 0.6, '#4a4078')
      hills(px, w, h, h * 0.8, h * 0.05, tiny ? 3 : 12, t * v * 1.6, '#2f2c58')
      px(0, R(h * 0.86), w, h, '#1c1c3c')
      const gap = tiny ? 9 : 46
      for (let i = -1; i < w / gap + 1; i++) { const x = F(i * gap - mod(t * v * 5, gap) + gap); px(x, h * 0.34, tiny ? 1 : 2, h, '#12132c'); if (!tiny) { px(x - 4, R(h * 0.34) + 3, 10, 2, '#12132c'); for (let j = 0; j < gap; j += 2) px(x + j, R(h * 0.4 + Math.sin((j / gap) * Math.PI) * 5), 2, 1, '#12132c') } }
      for (let i = 0; i < (tiny ? 2 : 6); i++) px(F(mod(chance(i) * w * 2 - t * v * 1.6, w * 1.2)), F(h * (0.82 + chance(i, 1) * 0.06)), tiny ? 1 : 2, tiny ? 1 : 2, '#ffd97a')
    }
  },
  /** The city through a wet window. */
  rain: {
    time: 'top', wide: true,
    back: ({ px, w, h, tiny, n }) => {
      sky(px, w, h, ['#1c2438', '#28334e', '#3a4666'])
      for (let i = 0, x = -2; x < w; i++) { const bw = tiny ? 3 + (i % 2) : 13 + F(chance(i, n % 5) * 10); const bh = R(h * (0.3 + chance(i, 3) * 0.32)); px(x, h - bh, bw - 1, bh, i % 2 ? '#141a2c' : '#1b2338'); for (let y = h - bh + 1; y < h; y += tiny ? 2 : 5) for (let q = tiny ? 0 : 2; q < bw - 3; q += tiny ? 2 : 4) if (chance(x + q, y) > 0.55) px(x + q, y, tiny ? 1 : 2, tiny ? 1 : 2, ['#ffd27a', '#ff9f6a', '#8fd0e8'][F(chance(y, x + q) * 3)]); x += bw }
    },
    live: ({ px, w, h, t, tiny }) => {
      for (let i = 0; i < (tiny ? 7 : R(w * 0.28)); i++) { const v = 0.35 + chance(i, 1) * 0.6; const y = mod(chance(i, 2) + t * v, 1) * (h + 8) - 6; px(F(chance(i) * w), F(y), 1, tiny ? 2 : 4 + (i % 3), i % 3 ? 'rgba(170,200,230,0.55)' : 'rgba(220,238,255,0.8)') }
      if (!tiny) for (let i = 0; i < 14; i++) { const y = mod(chance(i, 5) * h + Math.max(0, Math.sin(t * 0.4 + i)) * 9, h); px(F(chance(i, 6) * w), F(y), 2, 3, 'rgba(210,232,250,0.75)'); px(F(chance(i, 6) * w), F(y) - 5, 1, 5, 'rgba(210,232,250,0.2)') }
    }
  },
  /** Cells that live and die by simple rules. */
  life: {
    time: 'corner',
    live: ({ px, w, h, t, tiny, n, own }) => {
      px(0, 0, w, h, '#0e121c')
      const s = tiny ? 1 : 4
      const [cw, ch] = [Math.ceil(w / s), Math.ceil(h / s)]
      const all = life(cw, ch, n)
      const k = F(t * 3) % all.length
      for (let i = 0; i < cw * ch; i++) if (all[k][i]) px((i % cw) * s, F(i / cw) * s, tiny ? 1 : 3, tiny ? 1 : 3, all[Math.max(0, k - 3)][i] ? own[1] : own[2])
    }
  },
  /** A game that plays by itself. */
  pong: {
    time: 'own',
    live: ({ px, w, h, t, tiny, own, now, season }) => {
      px(0, 0, w, h, tiny ? own[0] : '#10131f')
      const [b, pw, ph] = tiny ? [1, 1, 4] : [4, 4, 17]
      for (let y = 0; y < h; y += tiny ? 3 : 8) px(F(w / 2), y, tiny ? 1 : 2, tiny ? 1 : 4, tiny ? own[1] : '#3a4260')
      if (!tiny) { const top = season === 'christmas' ? 11 : 7; digits(px, two(now.getHours()), w / 2 - 28, top, 3, '#d8def0'); digits(px, two(now.getMinutes()), w / 2 + 9, top, 3, '#d8def0') }
      const [bw, bh] = [w - pw * 2 - b - (tiny ? 0 : 8), h - b]
      const edge = tiny ? pw : pw + 4
      const x = edge + bounce(t * (tiny ? 9 : 52), bw)
      const at = (q: number) => bounce(q * (tiny ? 5.3 : 31), bh)
      const y = at(t)
      const pad = (k: number) => F(Math.max(0, Math.min(h - ph, y + b / 2 - ph / 2 + Math.sin(t * 2.3 + k) * (tiny ? 1 : ph * 0.3))))
      px(tiny ? 0 : 4, pad(0), pw, ph, own[2]); px(w - pw - (tiny ? 0 : 4), pad(2), pw, ph, own[1])
      px(F(x), F(y), b, b, '#ffffff')
    }
  },
  /** For somebody who hears everything. */
  beats: {
    time: 'top',
    back: ({ px, w, h, tiny }) => { px(0, 0, w, h, '#15121f'); if (!tiny) px(0, h - 6, w, 6, '#1f1a2e') },
    live: ({ px, w, h, t, tiny, n }) => {
      const s = tiny ? 2 : 7
      for (let i = 0; i * s < w; i++) {
        const v = Math.abs(Math.sin(t * (1.6 + (i % 5) * 0.45) + i * 0.9 + n)) * (0.55 + 0.45 * Math.sin(((i * s) / w) * Math.PI))
        const top = Math.max(1, R(v * h * (tiny ? 0.95 : 0.6)))
        for (let y = 0; y < top; y += tiny ? 1 : 3) { const k = y / (h * (tiny ? 0.9 : 0.58)); px(i * s + (tiny ? 0 : 1), h - (tiny ? 1 : 8) - y, tiny ? 1 : 5, tiny ? 1 : 2, k > 0.7 ? '#ff7ab8' : k > 0.4 ? '#c88aff' : '#6ac8ff') }
      }
    }
  },
  lava: {
    time: 'corner',
    back: ({ px, w, h }) => sky(px, w, h, ['#2c1450', '#431a62', '#5c2070']),
    live: ({ px, w, h, t, tiny, n }) => {
      const C = [['#ff6a8a', '#ff9ab0'], ['#ff9a4a', '#ffc88a']][n % 2]
      px(0, h - (tiny ? 1 : 5), w, 5, C[0])
      for (let i = 0; i < (tiny ? 3 : w > 180 ? 9 : 6); i++) {
        const r = (tiny ? 1.4 : 5) + chance(i, n % 7) * (tiny ? 1.4 : 7)
        const y = h / 2 + Math.sin(t * (0.22 + chance(i, 2) * 0.2) * (tiny ? 1.6 : 1) + i * 2.4) * h * 0.5
        const x = w * (0.12 + (tiny ? i * 0.34 : mod(i * 0.31 + chance(i, 4) * 0.1, 0.8))) + Math.sin(t * 0.5 + i) * (tiny ? 0.6 : 3)
        disc(px, x, y, r, C[0])
        if (!tiny) { disc(px, x - r * 0.25, y - r * 0.25, r * 0.55, C[1]); px(x - r * 0.45, y - r * 0.5, 2, 2, '#ffffffaa') } else px(F(x) - 1, F(y) - 1, 1, 1, C[1])
      }
    }
  },
  /** Something grows, flowers, and starts again. */
  plant: {
    time: 'top',
    back: ({ px, w, h, tiny }) => { px(0, 0, w, h, '#d8e8c8'); if (!tiny) { for (let x = 0; x < w; x += 16) px(x, 0, 8, h, '#cfe2bc'); px(0, h - 6, w, 6, '#b08a5c'); px(0, h - 6, w, 1, '#d4b080') } else px(0, h - 1, w, 1, '#b08a5c') },
    live: ({ px, w, h, t, tiny, own, n }) => {
      const k = Math.min(1, 0.35 + ((t % 40) / 40) * 0.9)
      const [x, y] = [R(w / 2), h - (tiny ? 1 : 6)]
      const tall = F((tiny ? h - 5 : h * 0.27) * k)
      const sway = (j: number) => R(Math.sin(t * 0.9 + j * 0.05) * (j / 26) * (tiny ? 0 : 2))
      const pot = tiny ? 3 : 11
      for (let j = 0; j < tall; j++) { const X = x + sway(j); px(X, y - pot - j, tiny ? 1 : 2, 1, '#3f8f4a'); if (j > 2 && j % (tiny ? 3 : 7) === (tiny ? 0 : 6) && j < tall - 1) { const d = F(j / (tiny ? 3 : 7)) % 2 ? 1 : -1; const l = tiny ? 2 : 9; if (tiny) px(d > 0 ? X + 1 : X - 2, y - pot - j, l, 1, '#5fb85a'); else for (let i = 0; i < l; i++) { const q = i < 2 || i > 6 ? 1 : 3; px(X + d * (i + 1), y - pot - j - (i >> 1) - (q >> 1), 1, q, i % 3 ? '#5fb85a' : '#4a9f4c') } } }
      if (k > 0.7) { const [X, Y] = [x + sway(tall), y - pot - tall]; const c = ['#ff8ab0', '#ffb04a', '#a888f0', own[2]][n % 4]; if (tiny) { px(X - 1, Y - 1, 3, 1, c); px(X, Y - 2, 1, 3, c); px(X, Y - 1, 1, 1, '#ffe66a') } else { for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { px(X - 1 + a * 4, Y - 3 + b * 4, 4, 4, c); px(X - 1 + a * 4, Y - 3 + b * 4, 4, 1, '#ffffff55') } px(X - 1, Y - 3, 4, 4, '#ffe66a') } }
      if (tiny) px(x - 2, y - 3, 5, 3, '#c0603c')
      else { px(x - 8, y - 11, 18, 4, '#d87850'); px(x - 6, y - 7, 14, 7, '#c0603c'); px(x + 5, y - 7, 3, 7, '#9a4a2e'); px(x - 8, y - 11, 18, 1, '#f0a078') }
    }
  },
  /** Only for legends: what they're known for. */
  emblem: {
    time: 'top',
    key: ({ legend }) => legend,
    back: ({ px, w, h, legend, tiny }) => { const [a, b] = PIC[legend].back; px(0, 0, w, h, a); if (tiny) { px(0, h - 2, w, 2, b); return } for (let i = 0; i < 24; i++) { const q = (i / 24) * TAU; if (i % 2) for (let r = 0; r < w * 0.7; r += 2) px(w / 2 + Math.cos(q) * r, h * 0.64 + Math.sin(q) * r, 2, 2, b + '66') } disc(px, w / 2, h * 0.64, h * 0.34, b) },
    live: (p) => {
      const { px, w, h, t, tiny, legend } = p
      const { art: a, back } = PIC[legend]
      big(p, a, Math.sin(t * 1.6) > 0.55 && !tiny ? -0.34 : 0)
      for (let i = 0; i < (tiny ? 2 : 6); i++) { const k = mod(t * 0.45 + i / (tiny ? 2 : 6), 1); if (k > 0.45) continue; const [x, y] = [F((i % 2 ? 0.84 : 0.08) * w + chance(i, F(t * 0.45 + i / 6)) * w * 0.1), F(h * (0.2 + chance(i, 4) * 0.6))]; px(x, y, 1, 1, back[2]); if (!tiny && k > 0.1 && k < 0.35) { px(x - 2, y, 5, 1, back[2]); px(x, y - 2, 1, 5, back[2]) } }
    }
  }
} satisfies Record<string, Design>
export type LockId = keyof typeof DESIGNS
export const LOCKS = Object.keys(DESIGNS) as LockId[]

const backs = new Map<string, HTMLCanvasElement>()
function paintOne(id: LockId, p: Pen): void {
  const d: Design = DESIGNS[id]
  if (d.back) {
    const key = `${id} ${p.w} ${p.h} ${p.own} ${p.n % 60} ${d.key?.(p) ?? ''}`
    let c = backs.get(key)
    if (!c) {
      if (backs.size > 160) backs.clear()
      c = document.createElement('canvas')
      c.width = p.w
      c.height = p.h
      const g = c.getContext('2d')!
      d.back({ ...p, g, px: brush(g) })
      backs.set(key, c)
    }
    p.g.drawImage(c, 0, 0)
  }
  d.live?.(p)
}
const brush = (g: G): Px => (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(R(x), R(y), R(w), R(h)) }

/* ---------- Whose is it ---------- */

const SUITS: Record<Trait, LockId[]> = {
  coffee: ['cup', 'clock'], tea: ['cup', 'plant'], gamer: ['pong', 'logo'], books: ['fire', 'note'], neat: ['clock', 'square'], messy: ['slides', 'life'], plants: ['plant', 'valley'], cats: ['pet', 'slides'], music: ['beats', 'lava'],
  sporty: ['valley', 'train'], night: ['stars', 'rain'], joker: ['note', 'pet'], quiet: ['aquarium', 'rain'], retro: ['pipes', 'square'], minimal: ['square', 'clock'], collector: ['slides', 'aquarium'], foodie: ['cup', 'fire'], social: ['logo', 'slides']
}
const JOB: Record<RoleId, LockId[]> = {
  programmer: ['code', 'life'], ui: ['clock', 'lava'], artist2d: ['sunset', 'slides'], artist3d: ['pipes', 'lava'], gamedesigner: ['pong', 'square'], writer: ['note', 'fire'], sound: ['beats', 'train'], tester: ['life', 'pong'],
  researcher: ['stars', 'aquarium'], devops: ['code', 'pipes'], data: ['beats', 'life'], security: ['code', 'stars'], marketing: ['sunset', 'slides'], support: ['cup', 'aquarium']
}
/** The player and Claude. */
const CHIEFS: Record<string, LockId[]> = { [YOU]: ['logo', 'valley', 'clock', 'sunset', 'pet'], [MANAGER]: ['fire', 'train', 'stars', 'logo', 'cup'] }

/** Their lock screens, in the order they come round. Never two the same in a row. */
function likes(o: Owner): LockId[] {
  const own = new Set<LockId>([...(CHIEFS[o.id] ?? []), ...(o.traits ?? []).flatMap((t) => SUITS[t] ?? []), ...(o.role ? JOB[o.role] : [])])
  // And a few that nobody would have guessed
  const rest = LOCKS.filter((x) => x !== 'emblem' && !own.has(x)).sort((a, b) => hash(o.id + a) - hash(o.id + b))
  const n = own.size
  for (const x of rest.slice(0, n ? 3 : 8)) own.add(x)
  return [...own].sort((a, b) => hash(a + o.id, 5) - hash(b + o.id, 5))
}
/** Which of their turns it is: each lasts 7 to 14 days, and not everybody changes on the same day. */
function turnOf(o: Owner, now: Date): number {
  const day = F(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000)
  const n = hash(o.id, 11)
  return F((day + (n % 97)) / (7 + ((n >>> 8) % 8)))
}
/** The lock screen somebody has on one of their monitors today. */
export function lockOf(o: Owner, n: number, now: Date): LockId {
  const all = likes(o)
  const turn = turnOf(o, now)
  // Legends show what they're known for every other time.
  const main: LockId = o.legend && PIC[o.legend] && turn % 2 === 0 ? 'emblem' : all[turn % all.length]
  if (!n) return main
  const d: Design = DESIGNS[main]
  if (d.wide && hash(o.id, turn) % 3) return main
  const others = all.filter((x) => x !== main && x !== 'clock' && x !== 'note')
  return others[(turn + n) % others.length] ?? main
}

const owners = new WeakMap<Workspace, Owner>()
/** Says whose desk a workspace is. It has to be the object that drawDesk and drawCam get. */
export function setOwner(ws: Workspace, o: Owner): void {
  owners.set(ws, o)
}
/** What they do, when somebody said whose it is. */
export const roleOf = (ws: Workspace): RoleId | undefined => owners.get(ws)?.role
/** Whose it is. Nobody said: then their motto tells, and the colours of their editor, which both stay when they buy something. The player has no motto. */
function ownerOf(ws: Workspace): Owner {
  let o = owners.get(ws)
  if (!o) owners.set(ws, (o = { id: !ws.motto ? YOU : ws.motto === CLAUDES_DESK.motto ? MANAGER : `${ws.motto} ${ws.editor.join()}`, legend: LEGENDS.find((l) => l.motto === ws.motto)?.id }))
  return o
}

/* ---------- On the monitor ---------- */

/** A little something for the season, on some of them. */
function dress({ px, w, h, t, tiny, season }: Pen): void {
  const C = ['#ff6a5a', '#ffd75a', '#6cf0a0', '#7ac0ff']
  if (season === 'christmas') {
    if (tiny) for (let x = 1, i = 0; x < w; x += 3, i++) px(x, i % 2, 1, 1, (i + F(t * 1.2)) % 3 ? C[i % 4] : '#ffffff')
    else for (let x = 0, i = 0; x < w; x++) { const y = 1 + R(Math.sin(((x % 26) / 26) * Math.PI) * 3); px(x, y, 1, 1, '#2f6a48'); if (x % 9 === 4) { px(x - 1, y + 1, 3, 3, (i + F(t * 1.2)) % 3 ? C[i % 4] : '#fff8d8'); i++ } }
  } else if (season === 'halloween') {
    if (tiny) { px(w - 4, h - 3, 4, 3, '#f08a2c'); px(w - 3, h - 4, 1, 1, '#4f8f4a'); px(w - 3, h - 2, 1, 1, '#30201c') }
    else { art(px, w - 22, h - 17, ['....g....', '..ooooo..', '.odooodo.', 'odddododo', 'ooooooooo', 'odododdoo', '.oddddoo.'], { g: '#4f8f4a', o: '#f08a2c', d: Math.sin(t * 7) > -0.7 ? '#ffe06a' : '#c8701c' }, 2); for (let i = 0; i < 2; i++) { const f = F(t * 5 + i) % 2; art(px, mod(t * 9 + i * 60, w + 20) - 12, h * 0.3 + Math.sin(t * 2 + i) * 6 + i * 9, f ? ['k.....k', 'kk.k.kk', '.kkkkk.', '...k...'] : ['...k...', '.kkkkk.', 'kk...kk', 'k.....k'], { k: '#8f6cc8' }) } }
  } else if (season === 'easter') {
    const E = ['#ff9ac0', '#ffe27a', '#9ad8f4', '#b4e88a']
    if (tiny) for (let i = 0; i * 5 + 3 < w; i++) { px(1 + i * 5, h - 3, 2, 3, E[i % 4]) }
    else for (let i = 0; i < 3; i++) { const [x, y] = [w - 32 + i * 10, h - 12 + (i % 2)]; px(x + 3, y, 2, 11, E[i]); px(x + 2, y + 1, 4, 9, E[i]); px(x + 1, y + 2, 6, 8, E[i]); px(x, y + 4, 8, 4, E[i]); px(x, y + 5, 8, 1, '#ffffff'); px(x + 2, y + 1, 2, 1, '#ffffffaa') }
  }
}

/** The pen for somebody's monitor. The time is theirs: nobody's square is where the next one's is. */
function penFor(g: G, w: number, h: number, o: Owner, n: number, t: number, now: Date, words: string, away = false): Pen {
  const id = hash(o.id, 3)
  return {
    g, px: brush(g), w, h, t: t + 20 + (id % 300) + n * 31, now, own: PALETTES[(id >>> 5) % PALETTES.length], n: (id % 5040) + n, tiny: w < 50,
    season: hash(o.id, 900 + now.getFullYear()) % 5 < 3 ? seasonOf(now) : null, studio: o.studio?.() ?? 'Studio', legend: o.legend ?? '', words, away
  }
}

interface Tiny { c: HTMLCanvasElement; at: string }
const tinies = new WeakMap<Workspace, Map<string, Tiny>>()
/** Pictures a second in the office. */
const RATE = 6
/** The office's clock goes on for people who don't want things to move, so this asks for itself. */
const calm = window.matchMedia('(prefers-reduced-motion: reduce)')

/** A monitor in the office, clipped and all. Painted a few times a second and copied in between. */
export function drawTinyLock(g: G, x: number, y: number, w: number, h: number, ws: Workspace, n: number, t: number, now: number): void {
  let all = tinies.get(ws)
  if (!all) tinies.set(ws, (all = new Map()))
  const key = `${n} ${w} ${h}`
  let s = all.get(key)
  if (!s) { const c = document.createElement('canvas'); c.width = w; c.height = h; all.set(key, (s = { c, at: '' })) }
  if (calm.matches) t = 0
  const o = ownerOf(ws)
  // Everybody at another moment, so they never all come in one frame
  const tick = F(t * RATE + (hash(o.id) % 60) / 60 + n * 0.37)
  const at = `${tick} ${F(now / 60_000)}`
  if (s.at !== at) {
    s.at = at
    const c = s.c.getContext('2d')!
    c.clearRect(0, 0, w, h)
    const d = new Date(now)
    const pen = penFor(c, w, h, o, n, tick / RATE, d, '')
    paintOne(lockOf(o, n, d), pen)
    dress(pen)
  }
  g.drawImage(s.c, x, y)
}

/** A monitor up close; the caller clips. `away`: they've left the desk for a moment, and it says so. */
export function drawLock(g: G, x: number, y: number, w: number, h: number, ws: Workspace, n: number, t: number, now: number, away: boolean, only?: LockId): void {
  const o = ownerOf(ws)
  const d = new Date(now)
  const id = only ?? lockOf(o, n, d)
  const { time } = DESIGNS[id] as Design
  const season = seasonOf(d)
  // One that fits, and another one for the next break
  const room = w - (season === 'halloween' || season === 'easter' ? (time === 'corner' ? 40 : season === 'easter' ? 72 : 52) : 14)
  const fits = LOCK.status.map(fontText).filter((s) => textWidth(s) + 8 <= room)
  const status = fits[hash(o.id, F(now / 1_800_000)) % fits.length] ?? ''
  g.save()
  g.translate(x, y)
  const said = away && !n && !!status
  const pen = penFor(g, w, h, o, n, t, d, away ? status : fontText(ws.motto) || clock(d), said && id !== 'note')
  paintOne(id, pen)
  dress(pen)
  if (!n) {
    const xmas = pen.season === 'christmas'
    if (time === 'top') {
      const light = id === 'plant' || (id === 'emblem' && PALE.includes(pen.legend))
      const left = R((w - 34) / 2)
      const top = xmas ? 9 : 5
      if (!light) digits(pen.px, clock(d), left + 1, top + 1, 2, 'rgba(8,10,24,0.6)')
      digits(pen.px, clock(d), left, top, 2, light ? INK : '#ffffff')
      const s = dateOf(d, w)
      // A pet's hat, or a low monitor, needs the room
      if (h > 50 && !(xmas && id === 'pet')) light ? drawText(g, s, (w - textWidth(s)) / 2, top + 13, INK) : clear(g, s, (w - textWidth(s)) / 2, top + 13)
    } else if (time === 'corner') label(pen, clock(d), w - textWidth(clock(d)) - 11, xmas ? 8 : 3)
    if (said && id !== 'note') label(pen, status, time === 'corner' ? 3 : R((w - textWidth(status) - 8) / 2), h - 14)
  }
  g.restore()
}
const INK = '#4a3430'
/** Legends whose picture is too light for white letters. */
const PALE = ['hokusai', 'john-snow']
/** Words on a dark strip, for the pictures with a lot going on. */
function label({ g, px }: Pen, s: string, x: number, y: number): void {
  px(x, y, textWidth(s) + 8, 12, 'rgba(12,14,28,0.72)')
  drawText(g, s, x + 4, y + 2, '#ffffff')
}

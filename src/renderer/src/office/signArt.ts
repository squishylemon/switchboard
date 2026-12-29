/**
 * The studio's sign outside: eight shapes in every style of the catalogue, five letterings, five kinds of light.
 *
 *   const at = signSpot(spec)                                  where its foot goes: the middle of its bottom edge
 *   drawOutdoorSign(g, at.x, at.y, spec, t, darkness, still)   in the list; on the path and by the road sort it by at.y
 *   lamps.push(...signLamps(spec, at.x, at.y, darkness))       with the other lamps, before drawNight
 *   drawSignGlow(g, at.x, at.y, spec, t, darkness, still)      after drawNight, so that neon and bulbs shine through the dark
 *
 *   signSize(spec)   its width and height with the outline. In front of x it has Math.floor(w / 2) pixels.
 *   signText(spec)   what can be read on it: smaller letters when it's too long, then an ellipsis. For the editor.
 *   SIGN_PLACES      (shared/plot.ts) where a shape can stand. In any other place it's drawn as if it stood in its first one.
 *
 * `style: null` is the free board that was there before 0.4.4. All other shapes need a style; without one they're Rustic.
 */
import { STYLE } from '../../../shared/catalog/styles'
import { floorOf } from '../../../shared/office'
import { SIGN_PLACES, type SignLettering, type SignLight, type SignPlace, type SignShape } from '../../../shared/plot'
import { C, outline, paint, type Px } from '../room/art'
import { fit, fontText, G as FONT, SPACE, textWidth } from '../room/font'
import { Pen } from './crafted/pen'
import type { Shade } from './furniture'
import { DOOR, OUT, T, WALL_H, type Lamp } from './world'

type G = CanvasRenderingContext2D
export interface SignSpec {
  /** One line, up to 24 characters. Emoji and other scripts are left out, as everywhere in the office. */
  text: string
  shape: SignShape
  place: SignPlace
  /** Id of a style in shared/catalog/styles.ts, or null for the free board. */
  style: string | null
  lettering: SignLettering
  light: SignLight
  /** Index into SIGN_GLOWS. */
  glow: number
  /** The building, 0 to 3: how much room there is on the roof. Left out: the Garage. */
  tier?: number
}

export const SIGN_GLOWS = [
  { name: 'Warm white', color: '#ffeeb0' }, { name: 'Amber', color: '#ffb040' }, { name: 'Red', color: '#ff5c50' }, { name: 'Pink', color: '#ff7cc8' },
  { name: 'Violet', color: '#b890ff' }, { name: 'Blue', color: '#5cb0ff' }, { name: 'Turquoise', color: '#4ce6dc' }, { name: 'Green', color: '#80ee78' }
]

const LIMIT = 24
const isFree = (s: SignSpec): boolean => s.shape === 'board' && !(s.style && STYLE[s.style])
const placeOf = (s: SignSpec): SignPlace => (SIGN_PLACES[s.shape].includes(s.place) ? s.place : SIGN_PLACES[s.shape][0])
/** The widest it may be, without the outline. */
const roomOf = (s: SignSpec): number => ({ path: 108, road: 54, roof: (floorOf(s.tier ?? 0).w - 4) * T - 2 })[placeOf(s)]

/* ---------- Colours ---------- */

const rgb = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const mix = (a: string, b: string, k: number): string => { const [p, q] = [rgb(a), rgb(b)]; return `#${p.map((v, i) => Math.round(v + (q[i] - v) * k).toString(16).padStart(2, '0')).join('')}` }
const lum = (hex: string): number => { const [r, g, b] = rgb(hex).map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
const contrast = (a: string, b: string): number => { const [p, q] = [lum(a), lum(b)]; return (Math.max(p, q) + 0.05) / (Math.min(p, q) + 0.05) }
/** A colour in the dark, without a lamp near it (drawNight in world.ts). */
const atNight = (c: string): string => mix(c, '#121040', 0.62)
/** How well two colours stand apart by day and at night: from 1 on it reads well in both. */
const apart = (a: string, b: string): number => Math.min(contrast(a, b) / 4.5, contrast(atNight(a), atNight(b)) / 2.5)
/** The first of these that reads well on this ground, or the one that reads best. */
const readable = (ground: string, ...from: string[]): string => {
  const all = [...from, C.ink, C.paperL, '#1d1420']
  return all.find((c) => apart(c, ground) >= 1) ?? all.sort((a, b) => apart(b, ground) - apart(a, ground))[0]
}
/** This ground, or as little lighter or darker as it takes for something to read well on it. */
const quiet = (ground: string): string => {
  for (let k = 0; k < 1; k += 0.08) for (const to of lum(ground) > 0.18 ? ['#fff6dc', '#120e20'] : ['#120e20', '#fff6dc']) {
    const c = mix(ground, to, k)
    if (apart(readable(c), c) >= 1) return c
  }
  return ground
}
/** A material for loose letters: the first that stands out from their dark edges, or the first one made lighter until it does. */
const bright = (...from: Shade[]): Shade => {
  const good = from.find((m) => apart(m[0], C.line) >= 1)
  if (good) return good
  let k = 0.08
  while (k < 1 && apart(mix(from[0][0], '#ffffff', k), C.line) < 1) k += 0.08
  return [mix(from[0][0], '#ffffff', k), mix(from[0][0], '#ffffff', (k + 1) / 2), from[0][0]]
}

/* ---------- Letters ---------- */

/** Capitals of 3×5 for long names. */
const TINY: Record<string, string> = {
  A: '.#.#.#####.##.#', B: '##.#.###.#.###.', C: '.###..#..#...##', D: '##.#.##.##.###.', E: '####..##.#..###', F: '####..##.#..#..', G: '.###..#.##.#.##', H: '#.##.#####.##.#',
  I: '###.#..#..#.###', J: '..#..#..##.#.#.', K: '#.##.###.#.##.#', L: '#..#..#..#..###', M: '#.#####.##.##.#', N: '##.#.##.##.##.#', O: '.#.#.##.##.#.#.', P: '##.#.###.#..#..',
  Q: '.#.#.##.###..##', R: '##.#.###.#.##.#', S: '.###...#...###.', T: '###.#..#..#..#.', U: '#.##.##.##.####', V: '#.##.##.##.#.#.', W: '#.##.##.#####.#', X: '#.##.#.#.#.##.#', Y: '#.##.#.#..#..#.', Z: '###..#.#.#..###',
  0: '####.##.##.####', 1: '.#.##..#..#.###', 2: '##...#.#.#..###', 3: '##...#.#...###.', 4: '#.##.####..#..#', 5: '####..##...###.', 6: '.###..####.####', 7: '###..#.#..#..#.', 8: '####.#####.####', 9: '####.####..###.',
  '.': '............#..', ',': '..........#.#..', ':': '...#.....#.....', ';': '....#.....#.#..', '!': '.#..#..#.....#.', '?': '##...#.#.....#.', "'": '.#..#..........', '"': '#.##.#.........', '`': '#...#..........',
  '-': '......###......', _: '............###', '+': '....#.###.#....', '/': '..#..#.#.#..#..', '\\': '#..#...#...#..#', '(': '.#.#..#..#...#.', ')': '.#...#..#..#.#.', '[': '##.#..#..#..##.', ']': '.##..#..#..#.##',
  '{': '.##.#.##..#..##', '}': '##..#..##.#.##.', '<': '..#.#.#...#...#', '>': '#...#...#.#.#..', '=': '...###...###...', '*': '#.#.#.#.#......', '#': '#.#####.#####.#', '@': '.#.#.##.##...##', $: '.####..#..####.',
  '%': '#.#..#.#.#..#.#', '&': '.#.#.#.#.#.#.##', '|': '.#..#..#..#..#.', '~': '......##..##...', '^': '.#.#.#.........', '•': '....#.###.#....'
}
export const tiny = (c: string): string[] => {
  if (c === '…') return ['.....', '.....', '.....', '.....', '#.#.#']
  const s = TINY[c] ?? TINY[c.toUpperCase()] ?? TINY[c.normalize('NFD')[0].toUpperCase()] ?? TINY['?']
  return [0, 3, 6, 9, 12].map((i) => s.slice(i, i + 3)).map((r, _, all) => (all.every((q) => q[1] === '.' && q[2] === '.') ? r[0] : r))
}

type Size = 'big' | 'normal' | 'small'
/** Letters as rows of '#'. `base`: the row under the line they stand on. */
interface Mask { w: number; h: number; base: number; rows: string[] }

function lettersOf(text: string, kind: SignLettering, size: Size): Mask {
  const small = size === 'small'
  const high = small ? 5 : 9
  const base = small ? 5 : 7
  const rows = Array<string>(high).fill('')
  const s = kind === 'stencil' ? text.toUpperCase() : text
  const chars = [...s]
  chars.forEach((ch, n) => {
    if (ch === ' ') { for (let j = 0; j < high; j++) rows[j] += '.'.repeat(SPACE + 1); return }
    let q = small ? tiny(ch) : (FONT[ch] ?? FONT['?']).split('/')
    const w = Math.max(...q.map((r) => r.length))
    q = Array.from({ length: high }, (_, j) => (q[j] ?? '').padEnd(w, '.'))
    // Bold: every upright stroke twice as wide, so that no letter closes up
    if (!small && (kind === 'bold' || kind === 'stencil')) {
      const stem = (i: number) => q.filter((r) => r[i] === '#').length >= 4
      const any = Array.from({ length: w }, (_, i) => i).some(stem)
      if (any) q = q.map((r) => [...r].map((c, i) => (stem(i) ? c + c : c)).join(''))
      else if (w > 1) q = q.map((r) => Array.from({ length: w + 1 }, (_, i) => (r[i] === '#' || r[i - 1] === '#' ? '#' : '.')).join(''))
      else q = q.map((r) => r + r)
    }
    // Stencil: a bridge right through, below the middle bar
    if (kind === 'stencil' && size !== 'big' && (small ? /[A-GLO-S0689]/ : /[\p{L}\p{N}]/u).test(ch)) q[small ? 3 : 4] = small ? `.${q[3].slice(1)}` : '.'.repeat(q[0].length)
    // Script: joined at the foot, as if written in one go
    const next = chars[n + 1]
    const joined = kind === 'script' && !small && next && /\p{Ll}/u.test(ch) && /\p{Ll}/u.test(next)
    for (let j = 0; j < high; j++) rows[j] += q[j] + (n === chars.length - 1 ? '' : joined && j === 6 ? '#' : small && kind === 'outlined' ? '..' : '.')
  })
  let out = rows
  if (kind === 'script') { const lean = (j: number) => (small ? (j < 2 ? 1 : 0) : j < 2 ? 3 : j < 4 ? 2 : j < 7 ? 1 : 0); out = rows.map((r, j) => '.'.repeat(lean(j)) + r + '.'.repeat((small ? 1 : 3) - lean(j))) }
  const used = out.map((r) => r.includes('#'))
  const last = Math.max(base, used.lastIndexOf(true) + 1)
  out = out.slice(0, last)
  if (size === 'big') {
    // Twice as large with the stairs smoothed
    const at = (x: number, y: number) => out[y]?.[x] === '#'
    const big: string[] = []
    for (let y = 0; y < out.length; y++) {
      let [a, b] = ['', '']
      for (let x = 0; x < out[0].length; x++) {
        const [e, up, dn, l, r] = [at(x, y), at(x, y - 1), at(x, y + 1), at(x - 1, y), at(x + 1, y)]
        const pick = (p: boolean, q: boolean, no1: boolean, no2: boolean) => (p === q && p !== no1 && p !== no2 ? p : e) ? '#' : '.'
        a += pick(l, up, r, dn) + pick(up, r, dn, l)
        b += pick(l, dn, r, up) + pick(dn, r, up, l)
      }
      big.push(a, b)
    }
    if (kind === 'stencil') big[9] = '.'.repeat(big[9].length)
    return { w: big[0].length, h: big.length, base: base * 2, rows: big }
  }
  return { w: out[0].length, h: out.length, base, rows: out }
}

/** The largest letters that fit, and what's left of the text. */
function setText(spec: SignSpec, max: number, sizes: Size[]): { mask: Mask; text: string; size: Size; cut: boolean } {
  const text = ([...fontText(spec.text)].slice(0, LIMIT).join('').trim()) || '-'
  for (const size of sizes) { const mask = lettersOf(text, spec.lettering, size); if (mask.w <= max) return { mask, text, size, cut: false } }
  for (let n = text.length - 1; n > 0; n--) { const s = text.slice(0, n).trimEnd() + '…'; const mask = lettersOf(s, spec.lettering, 'small'); if (mask.w <= max) return { mask, text: s, size: 'small', cut: true } }
  return { mask: lettersOf('…', 'pixel', 'small'), text: '…', size: 'small', cut: true }
}

const eachDot = (m: Mask, fn: (x: number, y: number) => void): void => m.rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (r[x] === '#') fn(x, y) })
const AROUND = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]

/* ---------- Shapes ---------- */

type Rect = [number, number, number, number]
/** A sign before it's lit. All positions from its top left corner, without the outline. */
interface Plan {
  w: number
  h: number
  set: ReturnType<typeof setText>
  /** Top left corner of the letters. */
  at: [number, number]
  /** What bulbs and neon go around, and what the spots shine on. */
  panel: Rect
  /** The ground behind the letters, or none for loose ones. */
  face: string | null
  ink: string
  draw: (p: Pen) => void
  /** Loose letters: thick, in this material. */
  solid?: Shade
  /** Bulbs are part of the shape. */
  bulbs?: true
  /** Where the letters of a display can be seen, and whether they move. */
  screen?: Rect
  scroll?: true
  /** From here down it hangs and sways a little. */
  sways?: true
}

const NIGHT = '#120e20'
const GRASS = ['#4f8f4a', '#86c06a', '#336b38']
const tufts = (p: Pen, y: number, w: number, from = 0): void => { for (let i = from; i < w - 2; i += i % 3 ? 5 : 8) { p.px(i, y - 2, 1, 2, GRASS[0]); p.px(i + 1, y - 3, 1, 3, GRASS[1]); p.px(i + 2, y - 2, 1, 2, GRASS[2]) } }

function planOf(spec: SignSpec): Plan {
  const place = placeOf(spec)
  const room = roomOf(spec)
  const style = STYLE[spec.style ?? ''] ?? STYLE.rustic
  const p0 = new Pen(() => {}, null as unknown as G, style, 0, 0, 0, 0)
  const { main, second, trim, accent } = p0
  const dim = spec.light === 'glow'
  /** The quiet ground the letters are on: dark when they glow. */
  const face = dim ? mix(main[0], NIGHT, 0.9) : quiet(second[0])
  const ink = readable(face, trim[2], main[2], accent[2], trim[0], main[0], accent[0])
  const plate = (p: Pen, x: number, y: number, w: number, h: number) => {
    const round = p.style.edge === 'round' ? 1 : 0
    p.px(x + round, y, w - round * 2, h, face); p.px(x, y + round, w, h - round * 2, face)
    p.px(x + round, y, w - round * 2, 1, mix(face, NIGHT, 0.3)); p.px(x + round, y + h - 1, w - round * 2, 1, mix(face, '#fff6dc', 0.35))
  }
  /** A small plate with the style's ornament on top, 9 high. Without an ornament it shows the pattern, or steps like a gable. */
  const crest = (p: Pen, cx: number, y: number) => {
    const { edge, ornament, pattern } = p.style
    const w = 17
    const x = cx - (w >> 1)
    if (edge === 'round') { p.px(x + 4, y, w - 8, 1, main[1]); p.px(x + 2, y + 1, w - 4, 1, main[0]); p.px(x + 1, y + 2, w - 2, 2, main[0]); p.px(x, y + 4, w, 5, main[0]) }
    else if (edge === 'bevel') for (let j = 0; j < 9; j++) { const k = Math.max(0, 5 - j); p.px(x + k, y + j, w - k * 2, 1, j ? main[0] : main[1]); p.px(x + k, y + j, 1, 1, main[1]); p.px(x + w - k - 1, y + j, 1, 1, main[2]) }
    else if (edge === 'band') { p.px(x + 2, y, w - 4, 9, main[0]); p.px(x, y, w, 2, trim[0]); p.px(x, y, w, 1, trim[1]) }
    else { p.px(x, y, w, 9, main[0]); p.px(x, y, w, 1, main[1]); p.px(x + w - 1, y, 1, 9, main[2]) }
    if (ornament !== 'none') p.ornament(x + 2, y + 5, w - 4)
    else if (pattern !== 'plain') p.pattern(x + 3, y + 3, w - 6, 5, main)
    else p.px(x + 5, y + 4, w - 10, 2, accent[0])
  }

  if (spec.shape === 'board' || spec.shape === 'hanging') {
    const hangs = spec.shape === 'hanging'
    const side = 7
    const set = setText(spec, room - side * 2 - 8 - (hangs ? 7 : 0), ['normal', 'small'])
    const bw = Math.max(40, set.mask.w + side * 2 + 8)
    const x = hangs ? 7 : 0
    const y = hangs ? 10 : 8
    const at: Plan['at'] = [x + ((bw - set.mask.w) >> 1), y + 9 - Math.ceil(set.mask.base / 2)]
    const board = (p: Pen) => {
      p.box(x, y, bw, 18, main, true)
      plate(p, x + side, y + 2, bw - side * 2, p.style.edge === 'band' ? 12 : 14)
    }
    if (!hangs) return { w: bw, h: 38, set, at, panel: [x, y, bw, 18], face, ink, draw: (p) => {
      p.legs(4, 25, bw - 8, 13, p.style.legs === 'none' || p.style.legs === 'sled' ? 'block' : p.style.legs)
      crest(p, bw >> 1, 0)
      board(p)
    } }
    return { w: bw + 7, h: 40, set, at, panel: [x, y, bw, 18], face, ink, sways: true, draw: (p) => {
      // Two chains, the board and a small thing below it
      for (const a of [x + 5, x + bw - 7]) for (let j = 4; j < y; j++) p.px(a + (j % 2), j, 1, 1, j % 2 ? trim[1] : trim[0])
      const cx = x + (bw >> 1)
      p.px(cx - 6, y + 17, 13, 8, p.style.edge === 'band' ? trim[0] : main[2]); p.px(cx - 5, y + 18, 11, 6, main[0])
      if (p.style.edge === 'round' || p.style.edge === 'bevel') { p.g.clearRect(cx - 6, y + 24, 2, 1); p.g.clearRect(cx + 5, y + 24, 2, 1) }
      if (p.style.ornament === 'none') p.px(cx - 2, y + 19, 5, 3, accent[0])
      else p.ornament(cx - 5, y + 21, 11)
      board(p)
    } }
  }

  if (spec.shape === 'letters') {
    const roof = place === 'roof'
    const set = setText(spec, room - (roof ? 30 : 6), ['big', 'normal', 'small'])
    const cap = roof ? 12 : 0
    const w = Math.max(40, set.mask.w + 6 + cap * 2)
    // On the grass they stand higher
    const h = set.mask.base + (roof ? 7 : 13)
    // Bright enough to stand out from their dark edges, also at night
    const m = bright(main, second, accent, trim)
    return { w, h, set, at: [(w - set.mask.w) >> 1, 0], panel: [0, -2, w, set.mask.base + 5], face: null, ink: m[0], solid: m, draw: (p) => {
      // A dark line between the letters and what they stand on
      const y = set.mask.base + 1
      if (roof) {
        p.box(0, y, w, 4, trim)
        // A block with the ornament at each end
        const top = Math.max(0, y - 7)
        for (const a of [0, w - 12]) { p.box(a, top, 12, y + 4 - top, main, true); p.px(a + 1, top + 2, 10, Math.min(7, y - top), main[2]); if (p.style.ornament !== 'none') p.ornament(a + 1, top + 5, 10); else p.px(a + 4, top + 4, 4, 2, accent[0]) }
        p.legs(2, y + 4, w - 4, 2, 'block')
        p.px(w >> 1, y + 4, 2, 2, trim[2])
      } else {
        p.legs(3, y + 6, w - 6, 6, p.style.legs === 'none' ? 'block' : p.style.legs)
        p.box(0, y, w, 7, main, true)
        const o = Math.min(13, w >> 2)
        for (const a of [2, w - 2 - o]) { p.px(a, y + 1, o, 5, main[2]); p.ornament(a, y + 3, o) }
      }
    } }
  }

  if (spec.shape === 'slab') {
    const road = place === 'road'
    const set = setText(spec, room - (road ? 10 : 14), ['normal', 'small'])
    const w = road ? 54 : Math.max(44, set.mask.w + 14)
    const h = road ? 48 : 34
    const ty = road ? 21 : 14
    const stone = dim ? face : quiet(main[0])
    const cut = readable(stone, main[2], accent[0], accent[1], main[1], trim[1])
    return { w, h, set, at: [(w - set.mask.w) >> 1, ty + 5 - Math.ceil(set.mask.base / 2)], panel: [1, 1, w - 2, h - 5], face: stone, ink: cut, draw: (p) => {
      const { edge } = p.style
      const cornr = edge === 'round' ? 9 : edge === 'bevel' ? 7 : edge === 'band' ? 3 : 0
      for (let j = 0; j < h - 4; j++) {
        const k = j >= cornr ? 0 : edge === 'round' ? Math.round(cornr - Math.sqrt(cornr ** 2 - (cornr - j - 0.5) ** 2)) : edge === 'bevel' ? cornr - j : cornr - (j >> 0 > 1 ? cornr : 0)
        p.px(k, j, w - k * 2, 1, main[0]); p.px(k, j, 2, 1, main[1]); p.px(w - k - 3, j, 3, 1, main[2]); if (!j) p.px(k, j, w - k * 2, 1, main[1])
      }
      p.pattern(4, cornr > 4 ? 6 : 4, w - 9, h - 11, main)
      // Smooth where the letters are cut in
      p.px(3, ty - 2, w - 7, 13, stone); p.px(3, ty - 2, w - 7, 1, main[2]); p.px(3, ty + 10, w - 7, 1, main[1])
      const cx = w >> 1
      if (p.style.ornament !== 'none') { p.px(cx - 8, 3, 17, 8, main[2]); p.ornament(cx - 7, 7, 15) } else p.px(cx - 6, 6, 13, 2, accent[0])
      if (road) { p.px(3, 35, w - 7, 1, main[2]); p.px(3, 36, w - 7, 1, main[1]); p.box(cx - 9, 38, 19, 5, second, true, 'square') }
      p.px(0, h - 5, w, 5, trim[0]); p.px(0, h - 5, w, 1, trim[1]); p.px(0, h - 1, w, 1, trim[2])
      tufts(p, h, w)
    } }
  }

  if (spec.shape === 'arch') {
    const set = setText(spec, room - 12, ['normal', 'small'])
    const w = Math.max(64, set.mask.w + 12)
    const a = (w - 48) >> 1
    const h = 48
    return { w, h, set, at: [(w - set.mask.w) >> 1, 14 - Math.ceil(set.mask.base / 2)], panel: [0, 7, w, 14], face, ink, draw: (p) => {
      // Posts on both sides of the path, which stays 48 wide
      for (const x of [a - 7, a + 48]) { p.box(x, 18, 7, h - 18, main, false, 'square'); p.pattern(x + 1, 22, 5, h - 27, main); p.px(x - 1, h - 4, 9, 4, trim[0]); p.px(x - 1, h - 4, 9, 1, trim[1]) }
      // Brackets in the corners
      for (let j = 0; j < 5; j++) { p.px(a, 21 + j, 5 - j, 1, trim[2]); p.px(a + 43 + j, 21 + j, 5 - j, 1, trim[2]) }
      // The beam with a bow on top
      const r = Math.min(w, 60) >> 1
      for (let j = 0; j < 8; j++) { const k = p.style.edge === 'square' ? (j < 3 ? r >> 1 : r) : p.style.edge === 'bevel' ? Math.round(r * (0.3 + j / 11)) : Math.round(r * Math.sqrt(1 - ((8 - j - 0.5) / 8.5) ** 2)); p.px((w >> 1) - k, j, k * 2, 1, j ? main[0] : main[1]); p.px((w >> 1) - k, j, 2, 1, main[1]); p.px((w >> 1) + k - 2, j, 2, 1, main[2]) }
      p.box(0, 7, w, 15, main, true)
      plate(p, 3, 8, w - 6, 12)
      if (p.style.ornament !== 'none') p.ornament((w >> 1) - 8, 4, 17); else p.px((w >> 1) - 7, 4, 15, 2, accent[0])
    } }
  }

  if (spec.shape === 'marquee') {
    const road = place === 'road'
    const end = road ? 0 : 13
    const set = setText(spec, room - 12 - end * 2, road ? ['normal', 'small'] : ['big', 'normal', 'small'])
    const w = road ? 54 : Math.max(80, set.mask.w + 14 + end * 2)
    // Bulbs don't show on something pale
    const frame = lum(main[0]) > 0.5 ? trim : main
    const y = road ? 11 : 0
    const ph = road ? 26 : 20
    return { w, h: road ? 62 : 22, set, bulbs: true, panel: [end, y, w - end * 2, ph], face, ink, at: [(w - set.mask.w) >> 1, y + Math.max(set.mask.h > 14 ? 1 : 3, (ph >> 1) - Math.ceil(set.mask.base / 2))], draw: (p) => {
      p.legs(road ? 9 : 4, y + ph - 1, w - (road ? 18 : 8), road ? 62 - y - ph + 1 : 3, p.style.legs === 'none' || p.style.legs === 'sled' || !road ? 'block' : p.style.legs)
      if (road) { crest(p, w >> 1, 3); p.box(13, 44, w - 26, 7, second, true); p.px(13, 47, w - 26, 1, trim[0]) }
      if (!road) for (const a of [0, w - end - 1]) {
        p.box(a, 2, end + 1, 17, main, true)
        p.px(a + 2, 6, end - 3, 9, main[2])
        if (p.style.ornament !== 'none') p.ornament(a + 2, 10, end - 3); else p.px(a + 5, 8, 4, 5, accent[0])
      }
      p.box(end, y, w - end * 2, ph, frame)
      plate(p, end + 4, y + (road ? 4 : 2), w - end * 2 - 8, ph - (road ? 8 : 4))
      if (road) { p.pattern(5, y + 5, w - 10, 3, [face, mix(face, '#fff6dc', 0.4), mix(face, NIGHT, 0.25)]); p.pattern(5, y + ph - 8, w - 10, 3, [face, mix(face, '#fff6dc', 0.4), mix(face, NIGHT, 0.25)]) }
    } }
  }

  if (spec.shape === 'pylon') {
    const set = setText(spec, room - 6, ['normal', 'small'])
    const w = 54
    return { w, h: 78, set, panel: [0, 24, w, 18], face, ink, at: [(w - set.mask.w) >> 1, 33 - Math.ceil(set.mask.base / 2)], draw: (p) => {
      const { edge, ornament } = p.style
      // Two fins, the tower between them and a base
      p.px(8, 8, 4, 66, trim[0]); p.px(8, 8, 1, 66, trim[1]); p.px(w - 12, 8, 4, 66, trim[2])
      for (let j = 0; j < 20; j++) { const k = edge === 'round' ? Math.round(15 - 15 * Math.sqrt(1 - Math.max(0, (9.5 - j) / 10) ** 2)) : edge === 'bevel' ? Math.max(0, 9 - j) : edge === 'band' ? (j < 4 ? 6 : j < 8 ? 3 : 0) : 0; p.px(12 + k, j, 30 - k * 2, 1, main[0]); p.px(12 + k, j, 2, 1, main[1]); p.px(40 - k, j, 2, 1, main[2]); if (!j) p.px(12 + k, 0, 30 - k * 2, 1, main[1]) }
      p.box(12, 20, 30, 54, main, false, 'square')
      p.pattern(14, 44, 26, 28, main)
      p.px(18, 8, 18, 11, main[2]); p.px(19, 9, 16, 9, second[0]); p.px(19, 9, 16, 1, second[2])
      if (ornament !== 'none') p.ornament(20, 13, 14); else p.px(22, 12, 10, 3, accent[0])
      for (const y of [48, 53]) { p.px(12, y, 30, 2, accent[0]); p.px(12, y, 30, 1, accent[1]) }
      p.box(0, 24, w, 18, main); plate(p, 2, 26, w - 4, edge === 'band' ? 12 : 14)
      p.px(4, 73, 46, 5, trim[0]); p.px(4, 73, 46, 1, trim[1]); p.px(4, 77, 46, 1, trim[2])
      tufts(p, 78, 50, 5)
    } }
  }

  // The display: dots on black
  const road = place === 'road'
  const end = road ? 4 : 12
  const inner = room - end * 2 - 2
  const once = setText(spec, inner - 2, road ? ['normal'] : ['big', 'normal'])
  const long = once.cut || once.size === 'small'
  const full = long ? setText(spec, 1e4, ['normal']) : once
  const w = road ? 54 : Math.min(room, Math.max(70, (long ? inner : once.mask.w + 6) + end * 2))
  const ph = road ? 28 : 20
  const y = road ? 6 : 0
  const screen: Rect = [end, y + 2, w - end * 2, ph - (road ? 8 : 4)]
  return { w, h: road ? 64 : 22, set: full, scroll: long || undefined, screen, panel: [0, y, w, ph], face: '#15121f', ink: SIGN_GLOWS[spec.glow]?.color ?? SIGN_GLOWS[0].color,
    at: [Math.round(screen[0] + (screen[2] - full.mask.w) / 2), Math.round(screen[1] + (screen[3] - full.mask.h) / 2)], draw: (p) => {
      if (road) {
        p.legs(11, y + ph - 1, 32, 64 - y - ph + 1, p.style.legs === 'none' || p.style.legs === 'sled' ? 'block' : p.style.legs)
        p.box(8, 42, 38, 11, second, true); p.px(18, 43, 18, 8, main[2]); if (p.style.ornament !== 'none') p.ornament(19, 47, 16); else p.px(22, 46, 10, 2, accent[0])
        for (const [i, k] of [[12, 0], [26, 1], [40, 0]]) { p.px(i, y - 4 - k, 2, 5 + k, trim[0]); p.px(i, y - 5 - k, 2, 2, accent[0]) }
      } else p.legs(4, y + ph - 1, w - 8, 3, 'block')
      p.box(0, y, w, ph, main, true)
      if (!road) for (const a of [1, w - 11]) { p.px(a, 4, 10, 12, main[2]); if (p.style.ornament !== 'none') p.ornament(a, 10, 10); else p.px(a + 3, 7, 4, 6, accent[0]) }
      p.px(screen[0] - 1, screen[1] - 1, screen[2] + 2, screen[3] + 2, trim[2])
      p.px(...screen, '#15121f')
      for (let j = 1; j < screen[3]; j += 2) for (let i = 1; i < screen[2]; i += 2) p.px(screen[0] + i, screen[1] + j, 1, 1, '#262236')
    } }
}

/* ---------- Painting and lighting ---------- */

/** Room for the light around a picture. */
const HALO = 6
interface Painted { base: HTMLCanvasElement; light: HTMLCanvasElement | null }
const lit = (dark: number): boolean => dark > 0.4
const glowOf = (s: SignSpec): string => (SIGN_GLOWS[s.glow] ?? SIGN_GLOWS[0]).color

/** Places for bulbs: evenly along the edge of a rectangle, `d` pixels inside. */
function bulbs([x, y, w, h]: Rect, d: number): [number, number][] {
  const [a, b, W, H] = [x + d, y + d, w - d * 2 - 2, h - d * 2 - 2]
  const across = Math.max(2, Math.round(W / 6))
  const down = Math.max(1, Math.round(H / 6))
  const out: [number, number][] = []
  for (let i = 0; i < across; i++) out.push([a + Math.round((i * W) / across), b])
  for (let i = 0; i < down; i++) out.push([a + W, b + Math.round((i * H) / down)])
  for (let i = across; i > 0; i--) out.push([a + Math.round((i * W) / across), b + H])
  for (let i = down; i > 0; i--) out.push([a, b + Math.round((i * H) / down)])
  return out
}

/** What lies in, between and right around the letters, down to their beam. Between words it's as high as a small letter. */
function plateOf(m: Mask): [number, number][] {
  const has = (x: number, y: number) => m.rows[y]?.[x] === '#'
  const low = Math.round(m.base * 0.3)
  const out: [number, number][] = []
  for (let x = 0; x < m.w; x++) {
    let top = 0
    while (top < low && ![-1, 0, 1].some((i) => has(x + i, top))) top++
    for (let y = top; y <= m.base; y++) if (!has(x, y)) out.push([x, y])
  }
  return out
}

/** `phase`: which of the bulbs are bright, 0 or 1; 2 for all of them. */
function paintSign(spec: SignSpec, plan: Plan, on: boolean, phase: number): Painted {
  const { w, h, set: { mask, size }, at: [tx, ty], panel, face } = plan
  const glow = glowOf(spec)
  const style = STYLE[spec.style ?? ''] ?? STYLE.rustic
  const letters = spec.light === 'glow'
  const tall = Math.max(h, ty + mask.h + (plan.solid ? 1 : 0))
  const has = (x: number, y: number) => mask.rows[y]?.[x] === '#'
  const body = outline(paint(w, tall, (px, g) => {
    plan.draw(new Pen(px, g, style, w, h, 0, 0))
    if (plan.screen) return
    // Loose letters stand in front of flowers and bricks: a dark plate cut along them keeps those out of the letters
    if (plan.solid) for (const [x, y] of plateOf(mask)) px(tx + x, ty + y, 1, 1, C.line)
    const ink = letters ? (on ? mix(glow, '#ffffff', 0.35) : mix(glow, isFree(spec) ? '#8a8494' : '#e4dfe8', 0.35)) : plan.ink
    if (plan.solid) {
      // Thick letters: light on top, shade to the right and below
      const m = plan.solid
      const [c, l, d] = letters ? [ink, mix(ink, '#ffffff', 0.5), mix(glow, NIGHT, 0.5)] : m
      const edge = spec.lettering === 'outlined' ? (letters ? mix(glow, NIGHT, 0.85) : readable(c, ...[style.materials.trim, style.materials.accent])) : null
      if (edge) eachDot(mask, (x, y) => { for (const [i, j] of AROUND) if (!has(x + i, y + j)) px(tx + x + i, ty + y + j, 1, 1, edge) })
      else {
        // The outline goes around the sign as a whole. In front of the beam they need an edge of their own
        eachDot(mask, (x, y) => { for (const [i, j] of AROUND.slice(0, 4)) if (y + j >= mask.base && !has(x + i, y + j)) px(tx + x + i, ty + y + j, 1, 1, C.line) })
        if (size === 'big') eachDot(mask, (x, y) => { if (y < mask.base) px(tx + x + 1, ty + y, 1, 1, has(x + 2, y) ? C.line : d); if (y + 1 < mask.base) px(tx + x, ty + y + 1, 1, 1, has(x, y + 2) ? C.line : d) })
      }
      eachDot(mask, (x, y) => px(tx + x, ty + y, 1, 1, !has(x, y - 1) ? l : c))
      if (size === 'small' && spec.lettering === 'bold') eachDot(mask, (x, y) => px(tx + x, ty + y, 1, 1, l))
      return
    }
    const ground = face!
    if (spec.lettering === 'outlined') {
      // Bright inside with a dark edge, or the other way round
      const [fill, edge] = letters ? [ink, mix(glow, NIGHT, isFree(spec) ? 0.65 : 0.92)] : lum(ink) < lum(ground) ? [mix(ground, '#ffffff', 0.8), ink] : [ink, mix(ground, NIGHT, 0.75)]
      eachDot(mask, (x, y) => { for (const [i, j] of size === 'small' ? AROUND.slice(0, 4) : AROUND) if (!has(x + i, y + j)) px(tx + x + i, ty + y + j, 1, 1, edge) })
      eachDot(mask, (x, y) => px(tx + x, ty + y, 1, 1, fill))
      return
    }
    // Cut into stone, or bold at the smallest size: a second edge below
    if (spec.shape === 'slab') eachDot(mask, (x, y) => { if (!has(x, y + 1)) px(tx + x, ty + y + 1, 1, 1, mix(ground, lum(ink) > lum(ground) ? NIGHT : '#fff6dc', 0.4)) })
    else if (size === 'small' && spec.lettering === 'bold') eachDot(mask, (x, y) => { if (!has(x, y + 1)) px(tx + x, ty + y + 1, 1, 1, mix(ground, ink, 0.55)) })
    eachDot(mask, (x, y) => px(tx + x, ty + y, 1, 1, ink))
  }))

  // Everything that shines goes on a second picture, so that it can be laid over the night again
  let shines = false
  const layer = paint(body.width + HALO * 2, body.height + HALO * 2, (px0, g) => {
    const px: Px = (x, y, a, b, c) => { shines = true; px0(x + HALO + 1, y + HALO + 1, a, b, c) }
    const soft = (k: number, fn: () => void) => { g.globalAlpha = k; fn(); g.globalAlpha = 1 }
    const [x, y, pw, ph] = panel
    if (letters && on && !plan.screen) {
      const far = new Set<string>()
      eachDot(mask, (a, b) => { for (const [i, j] of AROUND) if (!has(a + i, b + j)) far.add(`${a + i} ${b + j}`) })
      soft(0.42, () => { for (const k of far) { const [a, b] = k.split(' ').map(Number); px(tx + a, ty + b, 1, 1, glow) } })
      const c = mix(glow, '#ffffff', 0.35)
      eachDot(mask, (a, b) => px(tx + a, ty + b, 1, 1, c))
    }
    if (spec.light === 'neon') {
      const tube = on ? mix(glow, '#ffffff', 0.45) : mix(glow, '#a8a0a8', 0.45)
      const ring = (d: number, c: string) => { if (d < 2) for (const [i, j] of [[x - d, y - d], [x + pw + d - 1, y - d], [x - d, y + ph + d - 1], [x + pw + d - 1, y + ph + d - 1]]) px(i, j, 1, 1, c); px(x - d + 1, y - d, pw + d * 2 - 2, 1, c); px(x - d + 1, y + ph + d - 1, pw + d * 2 - 2, 1, c); px(x - d, y - d + 1, 1, ph + d * 2 - 2, c); px(x + pw + d - 1, y - d + 1, 1, ph + d * 2 - 2, c) }
      if (on) { soft(0.5, () => { ring(1, glow); ring(3, glow) }); soft(0.22, () => { ring(0, glow); ring(4, glow) }); soft(0.1, () => ring(5, glow)) }
      ring(2, tube)
    }
    if (spec.light === 'bulbs' || plan.bulbs) {
      const own = spec.light === 'bulbs' ? glow : SIGN_GLOWS[0].color
      bulbs(panel, plan.bulbs ? 1 : -1).forEach(([a, b], i) => {
        const bright = on && (phase === 2 || i % 2 === phase)
        if (bright) { soft(0.4, () => { px(a - 1, b, 4, 2, own); px(a, b - 1, 2, 4, own) }) }
        px(a, b, 2, 2, bright ? mix(own, '#ffffff', 0.4) : on ? mix(own, '#7a5a3a', 0.5) : mix(own, '#b8ac94', 0.45))
        px(a, b, 1, 1, bright ? '#ffffff' : mix(own, '#ffffff', on ? 0.1 : 0.45))
      })
    }
    if (spec.light === 'spots') {
      const n = spec.shape === 'arch' ? 2 : pw > 200 ? 4 : pw > 70 ? 3 : 2
      for (let i = 0; i < n; i++) {
        // In front of the posts of an arch: people walk between them
        const cx = spec.shape === 'arch' ? (w >> 1) + (i ? 27 : -28) : Math.round(x + ((i + 0.5) * pw) / n)
        if (on) {
          // A cone that gets wider and weaker upwards, only on what is there
          const reach = tall - 3 - y
          for (let j = 0; j < reach; j++) {
            const half = 2 + (j * Math.min(16, pw / n / 1.7)) / reach
            soft(0.42 * (1 - j / reach) + 0.1, () => px(Math.round(cx - half), tall - 4 - j, Math.round(half * 2), 1, glow))
          }
        }
        px(cx - 3, tall - 4, 6, 4, C.line); px(cx - 2, tall - 3, 4, 2, '#6b737d'); px(cx - 2, tall - 4, 4, 1, on ? mix(glow, '#ffffff', 0.6) : '#c4c9b0')
      }
    }
  })
  if (shines && spec.light === 'spots' && on) {
    // Keep the light on the sign: beside it there is nothing to shine on
    const g = layer.getContext('2d')!
    g.globalCompositeOperation = 'destination-in'
    g.drawImage(body, HALO, HALO)
  }
  return { base: body, light: shines ? layer : null }
}

/* ---------- Kept pictures ---------- */

const plans = new Map<string, Plan>()
const pictures = new Map<string, Painted>()
function kept<V>(map: Map<string, V>, key: string, most: number, make: () => V): V {
  let v = map.get(key)
  if (!v) {
    if (map.size > most) map.clear()
    map.set(key, (v = make()))
  }
  return v
}
const keyOf = (s: SignSpec): string => `${s.shape} ${placeOf(s)} ${s.style} ${s.lettering} ${s.light} ${s.glow} ${placeOf(s) === 'roof' ? s.tier ?? 0 : ''} ${s.text}`

/** The free board, as wide as today's. */
function freePlan(spec: SignSpec): Plan {
  const plain = spec.lettering === 'pixel'
  const words = fontText(spec.text)
  const set = plain ? { mask: lettersOf(fit(words, 110) || ' ', 'pixel', 'normal'), text: fit(words, 110), size: 'normal' as const, cut: textWidth(words) > 110 } : setText(spec, 110, ['normal', 'small'])
  const w = Math.max(40, set.mask.w + 14)
  const glows = spec.light === 'glow'
  const face = glows ? '#33202a' : C.paper
  return { w, h: 28, set, at: [Math.round((w - set.mask.w) / 2), set.size === 'small' ? 6 : 5], panel: [0, 0, w, 16], face, ink: glows ? C.paper : C.ink, draw: ({ px }) => {
    for (const a of [6, w - 9]) { px(a, 14, 3, 14, C.line); px(a + 1, 14, 1, 13, C.woodL) }
    px(0, 0, w, 16, C.woodM); px(0, 0, w, 1, C.woodH); px(0, 15, w, 1, C.woodD); px(2, 2, w - 4, 12, face)
  } }
}
const getPlan = (s: SignSpec): Plan => kept(plans, keyOf(s), 200, () => (isFree(s) ? freePlan(s) : planOf(s)))

/** The free board has posts without an outline and corners that aren't cut. */
function paintFree(spec: SignSpec, plan: Plan, on: boolean, phase: number): Painted {
  const out = paintSign(spec, plan, on, phase)
  const { w } = plan
  const base = paint(w + 2, 30, (px, g) => {
    for (const a of [7, w - 8]) { px(a, 15, 3, 14, C.line); px(a + 1, 15, 1, 13, C.woodL) }
    px(0, 0, w + 2, 18, C.line)
    g.drawImage(out.base, 1, 1, w, 16, 1, 1, w, 16)
  })
  return { base, light: out.light }
}

/* ---------- For the office ---------- */

export function signSize(spec: SignSpec): { w: number; h: number } {
  const { w, h } = getPlan(spec)
  return { w: w + 2, h: h + 2 }
}

export function signText(spec: SignSpec): { text: string; size: Size; cut: boolean; scrolls: boolean } {
  const { set, scroll } = getPlan(spec)
  return { text: set.text, size: set.size, cut: set.cut, scrolls: !!scroll }
}

/** Left of the door with its right edge where today's board has it, over the path, on the roof, or by the road. */
export function signSpot(spec: SignSpec): { x: number; y: number } {
  const place = placeOf(spec)
  if (place === 'road') return { x: 40, y: 590 }
  if (place === 'roof') return { x: DOOR.x, y: floorOf(spec.tier ?? 0).y * T - WALL_H - 7 }
  if (spec.shape === 'arch') return { x: DOOR.x, y: OUT.path + 26 }
  const { w } = getPlan(spec)
  return { x: DOOR.x - 34 - w + (w >> 1), y: OUT.path + 12 }
}

const paintedOf = (spec: SignSpec, plan: Plan, on: boolean, phase: number): Painted => kept(pictures, `${keyOf(spec)} ${on} ${phase}`, 160, () => (isFree(spec) ? paintFree : paintSign)(spec, plan, on, phase))
/** Bulbs take turns, a second and a half each. */
const phaseOf = (spec: SignSpec, plan: Plan, t: number, dark: number, still: boolean): number => ((spec.light === 'bulbs' || plan.bulbs) && lit(dark) && !still ? Math.floor(t / 1.5) % 2 : 2)
const swayOf = (plan: Plan, t: number, still: boolean): number => (plan.sways && !still ? Math.round(Math.sin(t * 0.9) * 0.8) : 0)

const screens = new Map<string, HTMLCanvasElement>()
function drawScreen(g: G, left: number, top: number, spec: SignSpec, plan: Plan, t: number, still: boolean): void {
  const [x, y, w, h] = plan.screen!
  const glow = glowOf(spec)
  const { set } = plan
  // Kept still, a long text gets smaller instead of moving
  const now = plan.scroll && still ? setText(spec, w - 2, ['small']) : set
  const img = kept(screens, `${keyOf(spec)} ${now.size} ${now.text}`, 40, () => {
    const { mask } = now
    const has = (a: number, b: number) => mask.rows[b]?.[a] === '#'
    return paint(mask.w + 2, mask.h + 2, (px, q) => {
      q.globalAlpha = 0.16
      const seen = new Set<string>()
      eachDot(mask, (a, b) => { for (const [i, j] of AROUND.slice(0, 4)) if (!has(a + i, b + j) && !seen.has(`${a + i} ${b + j}`)) { seen.add(`${a + i} ${b + j}`); px(a + i + 1, b + j + 1, 1, 1, glow) } })
      q.globalAlpha = 1
      const [c, l] = [glow, mix(glow, '#ffffff', 0.55)]
      eachDot(mask, (a, b) => px(a + 1, b + 1, 1, 1, spec.lettering === 'outlined' ? (has(a - 1, b) && has(a + 1, b) ? c : l) : (a + b) % 2 ? c : l))
    })
  })
  const cy = top + y + ((h - now.mask.h) >> 1) - 1
  if (!plan.scroll || still) { g.drawImage(img, left + x + ((w - now.mask.w) >> 1) - 1, cy); return }
  // In on the right, out on the left
  const shift = Math.floor(t * 12) % (img.width + w)
  const from = Math.max(0, shift - w)
  const at = Math.max(0, w - shift)
  const n = Math.min(img.width - from, w - at)
  if (n > 0) g.drawImage(img, from, 0, n, img.height, left + x + at, cy, n, img.height)
}

export function drawOutdoorSign(g: G, x: number, y: number, spec: SignSpec, t: number, darkness: number, still: boolean): void {
  const plan = getPlan(spec)
  const { base, light } = paintedOf(spec, plan, lit(darkness), phaseOf(spec, plan, t, darkness, still))
  const sway = swayOf(plan, t, still)
  const left = Math.round(x) - (plan.w >> 1)
  const top = Math.round(y) - plan.h
  if (placeOf(spec) !== 'roof' && !isFree(spec)) { g.fillStyle = 'rgba(30,50,20,0.25)'; g.fillRect(left + 1, top + plan.h - 1, plan.w + 2, 3) }
  if (plan.sways) {
    // The post and its arm stand still, the board below moves
    const post = kept(pictures, `post ${spec.style} ${plan.w}`, 160, () => ({ light: null, base: outline(paint(plan.w, plan.h, (px, q) => {
      const p = new Pen(px, q, STYLE[spec.style ?? ''] ?? STYLE.rustic, plan.w, plan.h, 0, 0)
      p.box(1, 0, 4, plan.h, p.main, false, 'square'); p.px(0, plan.h - 4, 6, 4, p.trim[0]); p.px(0, plan.h - 4, 6, 1, p.trim[1])
      p.px(0, 0, 6, 2, p.trim[1])
      p.px(5, 2, plan.w - 8, 2, p.trim[0]); p.px(5, 2, plan.w - 8, 1, p.trim[1])
      for (let i = 0; i < 6; i++) p.px(5 + i, 9 - i, 1, 2, p.trim[2])
    })) }))
    g.drawImage(base, left - 1 + sway, top - 1)
    g.drawImage(post.base, left - 1, top - 1)
  } else g.drawImage(base, left - 1, top - 1)
  if (light) g.drawImage(light, left - 1 - HALO + sway, top - 1 - HALO)
  if (plan.screen) drawScreen(g, left, top, spec, plan, t, still)
}

/** The light once more, over the night. */
export function drawSignGlow(g: G, x: number, y: number, spec: SignSpec, t: number, darkness: number, still: boolean): void {
  if (!lit(darkness)) return
  const plan = getPlan(spec)
  if (spec.light === 'spots' && !plan.bulbs && !plan.screen) return
  const { light } = paintedOf(spec, plan, true, phaseOf(spec, plan, t, darkness, still))
  const left = Math.round(x) - (plan.w >> 1)
  const top = Math.round(y) - plan.h
  g.save()
  g.globalAlpha = Math.min(1, darkness) * 0.8
  if (light && spec.light !== 'spots') g.drawImage(light, left - 1 - HALO + swayOf(plan, t, still), top - 1 - HALO)
  if (plan.screen) drawScreen(g, left, top, spec, plan, t, still)
  g.restore()
}

/** One lamp, or a row of them along a wide sign on the roof. */
export function signLamps(spec: SignSpec, x: number, y: number, darkness: number): Lamp[] {
  const plan = getPlan(spec)
  if (!lit(darkness) || (spec.light === 'none' && !plan.bulbs && !plan.screen)) return []
  const { w, h, panel } = plan
  const r = Math.max(40, Math.min(70, Math.round(w / 2) + 14))
  const n = Math.max(1, Math.ceil(w / 110))
  return Array.from({ length: n }, (_, i) => ({ x: Math.round(x - w / 2 + ((i + 0.5) * w) / n), y: Math.round(y - h + panel[1] + panel[3] / 2), r, a: 0.75 }))
}

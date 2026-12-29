/** Everybody's car, seen from the side, from behind and from the front: the models people buy, and the plain shapes of traffic. */
import { NO_MODS, plateText, type CarKind, type CarMods, type CarSpec } from '../../../shared/office'
import { outline, paint, type Dir, type Px } from '../room/art'
import { tiny } from './signArt'
import { darkness } from './world'

/** Normal, light, dark. */
export const CAR_COLORS = ['#c0453c #e5736a #8a2c2a', '#3f6ea8 #6f9cd6 #2a4a78', '#e0b23c #f7d97a #a87c1f', '#4f8f4a #79b86a #33632f', '#e8e6de #ffffff #b5b1a4', '#3a3d4a #636879 #22242e', '#d77fa1 #f3aec6 #a05576', '#58b0ab #8ad6cf #357a77', '#d9793c #f0a066 #a05224']
const LINE = '#2a1a1a'
const TYRE = '#26262e'

interface Shape {
  /** Length and heights from the side, and width from the front. */
  len: number; roof: number; cabin: [number, number]; hood: number; wide: number
}
const SHAPES: Record<CarKind, Shape> = {
  hatch: { len: 38, roof: 8, cabin: [6, 27], hood: 8, wide: 24 },
  sedan: { len: 46, roof: 7, cabin: [11, 33], hood: 8, wide: 25 },
  van: { len: 48, roof: 12, cabin: [1, 40], hood: 9, wide: 26 },
  pickup: { len: 48, roof: 8, cabin: [21, 36], hood: 9, wide: 26 },
  sport: { len: 46, roof: 5, cabin: [13, 32], hood: 7, wide: 26 },
  beetle: { len: 36, roof: 8, cabin: [6, 27], hood: 8, wide: 24 }
}

type Way = 'side' | 'up' | 'down'

function sideView(px: Px, k: CarSpec, c: string, l: string, d: string): void {
  const s = SHAPES[k.kind]
  const { len, roof, hood } = s
  const [a, b] = s.cabin
  const y = 18 - roof - hood
  const glass = '#a8d8e8'
  // Body
  px(1, y + roof, len - 2, hood, c)
  px(0, y + roof + 2, len, hood - 3, c)
  px(1, y + roof, len - 2, 1, l)
  px(0, y + roof + hood - 2, len, 2, d)
  // Cabin
  if (k.kind === 'van') {
    px(a, y, b - a, roof + 1, c); px(a, y, b - a, 1, l); px(b, y + 3, 3, roof - 3, c); px(b + 3, y + 7, 2, roof - 7, c)
    px(b - 9, y + 3, 9, 6, glass); px(b, y + 5, 2, 4, glass); px(b - 9, y + 3, 9, 1, '#d8f0f8'); px(b - 12, y + 2, 1, roof + hood - 4, d)
    for (const x of [6, 17]) { px(x, y + 3, 9, 6, k.extra === 'flowers' ? glass : d); if (k.extra === 'flowers') px(x, y + 3, 9, 1, '#d8f0f8') }
  } else {
    const slope = k.kind === 'sport' ? 5 : k.kind === 'beetle' ? 4 : 3
    for (let i = 0; i < roof; i++) {
      const cut = k.kind === 'beetle' ? Math.round(slope * Math.pow(1 - i / roof, 2)) : Math.round(slope * (1 - i / roof))
      px(a + (k.kind === 'pickup' ? 0 : cut), y + i, b - a - cut * (k.kind === 'pickup' ? 1 : 2), 1, i === 0 ? l : c)
    }
    const m = Math.round((a + b) / 2)
    for (let i = 2; i < roof; i++) {
      const cut = Math.round(slope * (1 - i / roof)) + 2
      px(a + (k.kind === 'pickup' ? 2 : cut), y + i, m - a - (k.kind === 'pickup' ? 2 : cut), 1, i === 2 ? '#d8f0f8' : glass)
      px(m + 2, y + i, b - m - cut - 1, 1, i === 2 ? '#d8f0f8' : glass)
    }
    px(m, y + roof, 1, hood - 2, d)
    px(m + 4, y + roof + 2, 3, 1, d)
    if (k.kind === 'pickup') { px(2, y + roof, a - 3, 3, d); px(1, y + roof - 1, a - 1, 1, l) }
    if (k.kind === 'sport') { px(0, y + roof - 3, 6, 1, d); px(3, y + roof - 2, 1, 2, d) }
    if (k.kind === 'beetle') { px(1, y + roof, 2, 2, c); px(len - 6, y + roof - 1, 5, 1, l) }
  }
  // Lights, bumper, wheels
  px(len - 2, y + roof + 2, 2, 3, '#fff2a8')
  px(0, y + roof + 2, 2, 3, '#e5534b')
  for (const x of [Math.round(len * 0.13), Math.round(len * 0.7)]) {
    px(x, 14, 8, 8, TYRE); px(x - 1, 15, 10, 6, TYRE); px(x + 2, 16, 4, 4, '#b7bcc8'); px(x + 3, 17, 2, 2, '#6b6f7c')
  }
  if (k.extra === 'stripes') px(2, y + roof + 3, len - 4, 2, l)
  if (k.extra === 'taxi') { px(Math.round((a + b) / 2) - 3, y - 3, 8, 3, '#fff2a8'); for (let x = 2; x < len - 2; x += 4) { px(x, y + roof + 3, 2, 1, LINE); px(x + 2, y + roof + 4, 2, 1, LINE) } }
  if (k.extra === 'rack') { px(a + 3, y - 2, b - a - 6, 1, '#6b6f7c'); px(a + 5, y - 5, 9, 3, '#8f5330'); px(a + 15, y - 4, 5, 2, '#c49a62'); px(a + 4, y - 1, 1, 1, '#6b6f7c'); px(b - 5, y - 1, 1, 1, '#6b6f7c') }
  if (k.extra === 'flowers') for (const [x, f] of [[5, '#ffd1e0'], [14, '#fff2a8'], [Math.round(len * 0.55), '#ffd1e0']] as const) { px(x, y + roof + 3, 3, 1, f); px(x + 1, y + roof + 2, 1, 3, f); px(x + 1, y + roof + 3, 1, 1, '#d98a2c') }
}

/** From behind (nose up) or from the front, looking down on the roof a little. */
function endView(px: Px, k: CarSpec, c: string, l: string, d: string, front: boolean): void {
  const s = SHAPES[k.kind]
  const w = s.wide
  const glass = '#a8d8e8'
  const tall = k.kind === 'van' ? 4 : 0
  // Tyres peek out at the sides
  for (const y of [9, 27]) { px(-0, y, 2, 8, TYRE); px(w, y, 2, 8, TYRE) }
  px(0, 36, 4, 4, TYRE)
  px(w - 2, 36, 4, 4, TYRE)
  // The far end, foreshortened
  px(3, 1, w - 4, 8, c)
  px(4, 0, w - 6, 1, l)
  px(3, 5, w - 4, 1, d)
  // Roof
  px(1, 9 - tall, w, 18 + tall, c)
  px(2, 9 - tall, w - 2, 1, l)
  px(1, 9 - tall, 1, 18 + tall, l)
  px(w, 9 - tall, 1, 18 + tall, d)
  if (k.kind === 'pickup' && !front) { px(3, 14, w - 4, 14, d); px(4, 15, w - 6, 12, '#4a4550'); px(3, 13, w - 4, 1, l) }
  else if (k.kind !== 'van') px(3, 7, w - 4, 3, front ? '#7fb2c4' : glass)
  if (k.extra === 'stripes') { px(8, 1, 3, 27, l); px(w - 9, 1, 3, 27, l) }
  // The near window
  if (!(k.kind === 'pickup' && !front)) {
    px(3, 22, w - 4, 6, glass)
    px(3, 22, w - 4, 1, '#d8f0f8')
    px(5, 24, 3, 3, '#d8f0f8')
    px(2, 21, w - 2, 1, d)
  } else px(4, 8, w - 6, 5, glass)
  // The near end
  px(1, 28, w, 9, c)
  px(1, 28, w, 1, l)
  px(1, 35, w, 3, d)
  px(3, 36, w - 4, 1, '#b7bcc8')
  if (front) {
    for (const x of [2, w - 4]) { px(x, 30, 5, 4, '#fff2a8'); px(x + 1, 30, 2, 1, '#ffffff') }
    px(9, 31, w - 16, 3, '#30303a'); px(9, 32, w - 16, 1, '#6b6f7c')
  } else {
    for (const x of [2, w - 3]) { px(x, 30, 4, 4, '#e5534b'); px(x, 30, 4, 1, '#ff9a8a') }
    px(9, 31, w - 16, 4, '#f7f3ea'); px(10, 32, w - 18, 1, '#5b6070'); px(10, 33, w - 20, 1, '#5b6070')
  }
  if (k.kind === 'sport' && !front) { px(1, 27, w, 2, d); px(1, 27, w, 1, l) }
  if (k.extra === 'taxi') px(w / 2 - 3, 12, 8, 4, '#fff2a8')
  if (k.extra === 'rack') { px(4, 12, 1, 9, '#6b6f7c'); px(w - 3, 12, 1, 9, '#6b6f7c'); px(6, 12, w - 10, 5, '#8f5330'); px(6, 12, w - 10, 1, '#cf8f54'); px(7, 18, 8, 3, '#c49a62') }
  if (k.extra === 'flowers') for (const [x, y] of [[6, 3], [w - 7, 12], [5, 16]]) { px(x, y + 1, 3, 1, '#ffd1e0'); px(x + 1, y, 1, 3, '#ffd1e0'); px(x + 1, y + 1, 1, 1, '#d98a2c') }
}

/* ---------- The models ----------
 * From the side a car is an outline: the height of its body along its length, nose to the right, with
 * the road at y 22. From the front and behind it's a stack of parts seen a little from above. */

type P = [number, number]
type Paint3 = [string, string, string]
type Lamp = 'round' | 'square' | 'slit' | 'bar' | 'y' | 'eyes' | 'fins' | 'twin' | 'tall' | 'close' | 'dots' | 'none'

/** Lengths of the parts from above: bonnet, windscreen, roof, boot; and the height of the end that's near. */
interface Ends { hood: number; win: number; roof: number; boot: number; face: number; inset: number; lamp: Lamp; tail: Lamp }
interface Geo { w: number; top: number; far: number; roof: number; win: number; deck: number; face: number; inset: number; front: boolean }

/** `closed`: the hood is up. `driven`: somebody sits in it, which shows in an open car. */
interface Now { closed: boolean; driven: boolean }

interface Body {
  len: number
  wide: number
  hull: P[]
  glass: P[][]
  /** Middles of the wheels, rear first. */
  wheels: [number, number]
  /** How far down the body goes. */
  low?: number
  /** Its own look, whatever the colour. */
  paint?: (p: Paint3) => Paint3
  under?: (px: Px, p: Paint3) => void
  over: (px: Px, p: Paint3, s: Now) => void
  ends: Ends
  end?: (px: Px, p: Paint3, q: Geo, s: Now) => void
  /** One wheel in front. */
  tri?: true
  /** The rear wheels are covered. */
  spat?: true
  /** No body: `end` draws all there is. */
  bare?: true
}

const CHROME = '#d5dce3'
const DARK = '#22242e'
const LAMP = '#fff2a8'
const TAIL = '#e5534b'
const mix = (a: string, b: string, k: number): string => {
  const [x, y] = [a, b].map((c) => parseInt(c.slice(1), 16))
  return `#${[16, 8, 0].map((s) => Math.round(((x >> s) & 255) * (1 - k) + ((y >> s) & 255) * k).toString(16).padStart(2, '0')).join('')}`
}
const disc = (px: Px, cx: number, cy: number, r: number, c: string): void => { for (let i = -r; i <= r; i++) { const k = Math.round(Math.sqrt(r * r + r * 0.6 - i * i)); px(cx - k, cy + i, k * 2 + 1, 1, c) } }
const lineTo = (px: Px, a: P, b: P, c: string, t = 1): void => { const n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), 1); for (let i = 0; i <= n; i++) px(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n, 1, t, c) }

const MODELS: Record<string, Body> = {
  // Small, round and white on top
  pebble: {
    len: 34, wide: 23, hull: [[0, 13], [1, 9], [3, 5], [7, 1], [11, -1], [21, -1], [25, 2], [28, 8], [32, 10], [33, 14]], glass: [[[5, 7], [8, 2], [15, 1], [15, 7]], [[17, 1], [21, 1], [25, 7], [17, 7]]], wheels: [7, 26],
    over: (px, [, l, d]) => { px(9, -1, 13, 1, '#ffffff'); px(7, 0, 17, 1, '#f7f3ea'); px(16, 8, 1, 9, d); px(18, 10, 3, 1, d); disc(px, 30, 11, 1, LAMP); px(0, 10, 2, 3, TAIL); px(1, 8, 27, 1, l) },
    ends: { hood: 5, win: 6, roof: 13, boot: 2, face: 9, inset: 2, lamp: 'round', tail: 'square' },
    end: (px, _, q) => px(1 + q.inset, q.roof, q.w - q.inset * 2, q.win - q.roof, '#f7f3ea')
  },
  // A jelly bean between four round wings
  bean: {
    len: 38, wide: 24, hull: [[0, 14], [2, 11], [5, 6], [9, 2], [14, 0], [21, 0], [26, 3], [29, 7], [34, 9], [37, 14]], glass: [[[8, 7], [11, 3], [16, 2], [16, 7]], [[18, 2], [22, 2], [26, 7], [18, 7]]], wheels: [8, 30],
    over: (px, [c, l, d]) => { for (const x of [8, 30]) { disc(px, x, 15, 5, c); for (let i = -4; i <= 4; i++) px(x + i, 15 - Math.round(Math.sqrt(30 - i * i)), 1, 1, l) } px(14, 17, 11, 2, d); px(17, 8, 1, 8, d); px(19, 10, 3, 1, d); disc(px, 35, 11, 1, LAMP); px(0, 12, 2, 3, TAIL); for (const x of [3, 5]) px(x, 8 - (x - 3), 1, 2, d) },
    ends: { hood: 7, win: 5, roof: 9, boot: 5, face: 9, inset: 4, lamp: 'round', tail: 'round' },
    end: (px, [c, l, d], q) => { for (const x of [1, q.w - 4]) { px(x, q.face - 5, 5, 8, c); px(x, q.face - 6, 5, 1, l); px(x === 1 ? 6 : x - 1, q.face - 4, 1, 6, d) } if (!q.front) for (const x of [9, 12, 15]) px(x, q.deck, 1, 3, d) }
  },
  // Three boxes and a strip of chrome
  metro: {
    len: 44, wide: 25, hull: [[0, 9], [1, 7], [9, 7], [12, 0], [28, 0], [32, 7], [42, 8], [43, 10]], glass: [[[12, 6], [14, 2], [19, 2], [19, 6]], [[21, 2], [27, 2], [29, 6], [21, 6]]], wheels: [9, 35],
    over: (px, [, , d]) => { px(1, 12, 42, 1, CHROME); px(20, 7, 1, 10, d); px(22, 9, 3, 1, CHROME); px(16, 9, 3, 1, CHROME); px(0, 14, 4, 3, DARK); px(40, 14, 4, 3, DARK); px(41, 9, 3, 3, LAMP); px(0, 9, 2, 3, TAIL) },
    ends: { hood: 7, win: 5, roof: 9, boot: 5, face: 9, inset: 2, lamp: 'square', tail: 'square' },
    end: (px, _, q) => { px(1, 34, q.w, 2, DARK); px(2, 33, q.w - 2, 1, CHROME) }
  },
  // A tall white-sided box with a parcel on it
  parcel: {
    len: 46, wide: 26, hull: [[0, -5], [1, -6], [33, -6], [35, -4], [36, 0], [40, 1], [44, 8], [45, 11]], glass: [[[37, 2], [39, 2], [43, 8], [37, 8]], [[29, 0], [34, 0], [34, 7], [29, 7]]], wheels: [9, 37],
    over: (px, [, l, d]) => { px(2, -3, 24, 15, '#f1e6d0'); px(2, -3, 24, 1, '#ffffff'); px(2, 11, 24, 1, '#c9b48c'); px(9, 0, 10, 9, '#a9733a'); px(9, 0, 10, 1, '#d9a464'); px(13, 0, 2, 9, '#e8c890'); px(9, 8, 10, 1, '#7d5226'); px(27, -4, 1, 21, d); px(35, 0, 1, 17, d); px(1, 13, 44, 1, l); px(31, 9, 3, 1, d); px(43, 11, 2, 3, LAMP); px(0, 8, 1, 4, TAIL) },
    ends: { hood: 2, win: 7, roof: 20, boot: 0, face: 12, inset: 0, lamp: 'square', tail: 'tall' },
    end: (px, [, l, d], q) => { if (q.front) { px(3, q.top + 2, q.w - 4, 9, '#f1e6d0'); return } px(2, q.win - 3, q.w - 2, q.face - q.win + 3, '#f1e6d0'); px(q.w / 2, q.win - 3, 1, 14, '#a08c66'); px(q.w / 2 - 5, q.win, 10, 7, '#a9733a'); px(q.w / 2 - 1, q.win, 2, 7, '#e8c890'); px(2, q.face - 1, q.w - 2, 1, l); px(2, 34, q.w - 2, 1, d) }
  },
  // High up, with lights on the roof and an open bed
  hauler: {
    len: 48, wide: 27, low: 17, hull: [[0, 5], [19, 5], [20, -3], [31, -3], [35, 4], [45, 5], [47, 8]], glass: [[[22, 4], [22, -1], [25, -1], [25, 4]], [[27, -1], [30, -1], [33, 4], [27, 4]]], wheels: [10, 38],
    over: (px, [, l, d]) => { px(1, 5, 18, 3, d); px(1, 4, 19, 1, l); px(17, -1, 2, 6, DARK); px(26, 5, 1, 10, d); px(28, 7, 3, 1, d); for (const x of [21, 24, 27]) { px(x, -5, 2, 2, LAMP) } px(0, 7, 2, 4, TAIL); px(45, 7, 2, 3, LAMP); px(46, 10, 2, 6, CHROME); px(16, 16, 16, 1, DARK); for (const x of [10, 38]) px(x - 6, 11, 12, 2, d) },
    ends: { hood: 7, win: 5, roof: 6, boot: 13, face: 11, inset: 1, lamp: 'square', tail: 'tall' },
    end: (px, [, l, d], q) => {
      for (const x of [6, 11, 16, 20]) px(x, q.roof - 2, 3, 2, LAMP)
      if (q.front) { px(8, q.face + 2, q.w - 14, 6, DARK); for (let x = 9; x < q.w - 7; x += 3) px(x, q.face + 2, 1, 6, CHROME); px(2, 35, q.w - 2, 2, CHROME) } else { px(3, q.deck, q.w - 4, 12, d); px(4, q.deck + 1, q.w - 6, 10, '#4a4550'); for (let y = 3; y < 10; y += 3) px(4, q.deck + y, q.w - 6, 1, '#5b5664'); px(3, q.face - 1, q.w - 4, 1, l); px(2, 35, q.w - 2, 1, CHROME) }
    }
  },
  // A two-tone bus with its house on its back
  camper: {
    len: 45, wide: 26, hull: [[0, 10], [0, 0], [2, -3], [36, -3], [40, 0], [43, 7], [44, 11]], glass: [[[19, -1], [25, -1], [25, 5], [19, 5]], [[27, -1], [32, -1], [32, 5], [27, 5]], [[35, 0], [38, 0], [41, 6], [35, 6]]], wheels: [9, 35],
    under: (px) => { for (let y = -3; y < 6; y++) px(1, y, y < 0 ? 38 : 40 + y * 0.4, 1, '#f7f3ea') },
    over: (px, [, l, d]) => {
      px(13, -6, 20, 3, '#e8b04a'); for (let x = 15; x < 33; x += 4) px(x, -6, 2, 3, '#f7e0a8'); px(1, 6, 41, 1, l); px(19, -1, 1, 6, '#e58a8a'); px(24, -1, 1, 6, '#e58a8a'); px(33, 6, 1, 11, d)
      disc(px, 9, 4, 6, '#a9693f'); disc(px, 9, 4, 5, '#e8b86a'); disc(px, 10, 5, 3, '#a9693f'); disc(px, 10, 5, 2, '#f3d29a'); px(10, 5, 2, 1, '#a9693f'); disc(px, 41, 10, 1, LAMP); px(0, 9, 1, 3, TAIL)
    },
    ends: { hood: 1, win: 7, roof: 20, boot: 1, face: 12, inset: 0, lamp: 'round', tail: 'round' },
    end: (px, [c, l], q) => {
      px(1, q.roof, q.w, q.win - q.roof, '#f7f3ea'); px(4, q.roof + 3, q.w - 6, 11, '#e8b04a'); for (let x = 6; x < q.w - 4; x += 5) px(x, q.roof + 3, 2, 11, '#f7e0a8')
      if (q.front) { px(1, q.face, q.w, 2, '#f7f3ea'); for (let i = 0; i < 5; i++) px(6 + i, q.face + 2 + i, q.w - 10 - i * 2, 1, '#f7f3ea'); disc(px, q.w / 2 + 0.5, q.face + 4, 2, c) } else { disc(px, q.w / 2 + 0.5, q.win + 3, 6, '#a9693f'); disc(px, q.w / 2 + 0.5, q.win + 3, 5, '#e8b86a'); disc(px, q.w / 2 + 1, q.win + 4, 2, '#a9693f'); px(q.w / 2, q.win + 4, 2, 1, '#f3d29a') }
      px(1, q.face + (q.front ? 7 : 0), q.w, 1, l)
    }
  },
  // Fins, chrome and a comet along the side
  comet: {
    len: 49, wide: 26, hull: [[0, 3], [2, 3], [13, 8], [15, 7], [19, 0], [30, 0], [35, 7], [46, 8], [48, 11]], glass: [[[17, 7], [20, 2], [24, 2], [24, 7]], [[26, 2], [30, 2], [34, 7], [26, 7]]], wheels: [10, 39],
    over: (px, [, l, d]) => { lineTo(px, [0, 3], [13, 8], l); px(0, 5, 3, 2, TAIL); px(0, 7, 2, 1, '#ffb35c'); px(25, 8, 1, 9, d); for (let i = 0; i < 24; i++) px(8 + i, 12, 1, i > 16 ? 2 : 1, i > 10 ? '#fff2a8' : '#f7c96a'); px(33, 10, 2, 6, '#ffffff'); px(31, 12, 6, 2, '#ffffff'); px(33, 12, 2, 2, LAMP); px(0, 15, 6, 2, CHROME); px(43, 14, 6, 2, CHROME); px(45, 9, 3, 3, LAMP) },
    ends: { hood: 8, win: 5, roof: 8, boot: 6, face: 9, inset: 3, lamp: 'twin', tail: 'fins' },
    end: (px, [, l, d], q) => { px(1, 34, q.w, 2, CHROME); const y = q.front ? q.top : q.deck - 3; for (const x of [1, q.w - 1]) { px(x, y, 2, q.front ? 6 : 10, l); px(x, y + (q.front ? 6 : 10), 2, 1, d) } if (q.front) { px(8, q.face + 5, q.w - 14, 2, CHROME) } }
  },
  // A long bonnet with a scoop, and stripes
  dash: {
    len: 47, wide: 26, hull: [[0, 10], [1, 7], [6, 6], [13, 1], [21, 1], [27, 7], [44, 9], [46, 12]], glass: [[[9, 6], [14, 2], [17, 2], [17, 6]], [[19, 2], [21, 2], [25, 6], [19, 6]]], wheels: [10, 38],
    over: (px, [, l, d]) => { px(32, 6, 6, 2, DARK); px(18, 7, 1, 10, d); px(20, 9, 3, 1, d); for (const x of [28, 30, 32]) px(x, 11, 1, 3, d); px(1, 15, 45, 1, l); px(44, 10, 3, 2, LAMP); px(0, 8, 2, 3, TAIL); px(0, 17, 4, 1, CHROME) },
    ends: { hood: 11, win: 5, roof: 6, boot: 4, face: 8, inset: 3, lamp: 'twin', tail: 'tall' },
    end: (px, [c, l], q) => { const s = c === '#e8e6de' ? '#3f6ea8' : '#f7f3ea'; for (const x of [q.w / 2 - 4, q.w / 2 + 2]) { px(x, q.top, 3, q.far - q.top, s); px(x, q.roof, 3, q.win - q.roof, s); px(x, q.deck, 3, q.face - q.deck, s) } if (q.front) { px(q.w / 2 - 3, q.deck + 3, 8, 3, DARK); px(q.w / 2 - 3, q.deck + 3, 8, 1, l) } }
  },
  // One smooth line, glass from end to end
  voltra: {
    len: 46, wide: 25, hull: [[0, 11], [1, 7], [8, 3], [16, 0], [26, 0], [34, 4], [40, 8], [44, 10], [45, 13]], glass: [[[6, 6], [11, 3], [17, 1], [27, 1], [33, 4], [38, 8], [30, 7]]], wheels: [9, 36],
    over: (px, [, l, d]) => { lineTo(px, [16, 0], [26, 0], DARK); px(21, 2, 1, 5, DARK); px(21, 7, 1, 10, d); px(23, 9, 3, 1, l); px(14, 9, 3, 1, l); px(40, 10, 5, 1, '#eaffff'); px(0, 9, 4, 1, '#ff5a50'); px(33, 9, 2, 2, '#f7d94a'); px(32, 11, 3, 1, '#f7d94a'); px(32, 12, 2, 2, '#f7d94a'); px(2, 16, 42, 1, DARK) },
    ends: { hood: 6, win: 7, roof: 9, boot: 4, face: 8, inset: 3, lamp: 'bar', tail: 'bar' },
    end: (px, _, q) => { px(2 + q.inset, q.roof + 1, q.w - 2 - q.inset * 2, q.win - q.roof - 1, '#1f2a3a'); px(3 + q.inset, q.roof + 1, 4, 1, '#6f98ac'); if (q.front) { const m = q.w / 2; px(m + 1, q.deck + 1, 2, 2, '#f7d94a'); px(m - 1, q.deck + 3, 3, 1, '#f7d94a'); px(m - 1, q.deck + 4, 2, 2, '#f7d94a') } }
  },
  // Bare steel, drawn with a ruler
  wedge: {
    len: 48, wide: 27, low: 18, paint: ([c]) => { const s = mix('#b9c2cc', c, 0.28); return [s, mix(s, '#ffffff', 0.45), mix(s, '#22242e', 0.4)] }, hull: [[0, 5], [18, -3], [20, -3], [46, 9], [47, 11]], glass: [[[7, 5], [18, 0], [20, 0], [32, 6]]], wheels: [9, 38],
    over: (px, [, l, d]) => { lineTo(px, [0, 6], [46, 11], d); lineTo(px, [21, -2], [45, 9], l); px(20, 1, 1, 15, d); px(30, 7, 1, 9, d); px(40, 10, 7, 1, '#ffffff'); px(0, 7, 5, 1, '#ff3a30'); for (const x of [9, 38]) { px(x - 5, 12, 10, 1, DARK); px(x - 6, 13, 12, 5, DARK) } px(15, 16, 17, 2, DARK) },
    ends: { hood: 6, win: 7, roof: 3, boot: 13, face: 9, inset: 2, lamp: 'bar', tail: 'bar' },
    end: (px, [, l, d], q) => { if (q.front) { px(5, q.face + 3, q.w - 8, 3, d); px(1, 34, q.w, 3, DARK) } else { px(4, q.deck, q.w - 6, 11, DARK); for (let y = 1; y < 11; y += 2) px(4, q.deck + y, q.w - 6, 1, '#4a4f5c'); px(1, 34, q.w, 3, DARK) } px(q.w / 2, q.front ? q.deck : q.face, 1, 3, l) }
  },
  // Frog eyes in front, the engine behind
  porchetta: {
    len: 42, wide: 25, hull: [[0, 12], [1, 9], [6, 7], [12, 3], [17, 0], [23, 0], [29, 6], [33, 8], [38, 9], [41, 13]], glass: [[[12, 6], [17, 2], [19, 2], [19, 6]], [[21, 2], [23, 2], [27, 6], [21, 6]]], wheels: [9, 33],
    over: (px, [c, l, d]) => { px(1, 7, 6, 1, DARK); px(0, 8, 4, 1, DARK); for (const x of [8, 10]) lineTo(px, [x, 7], [x + 2, 5], d); px(20, 7, 1, 10, d); px(22, 9, 3, 1, d); px(35, 7, 4, 5, c); px(36, 7, 3, 1, l); disc(px, 38, 9, 1, LAMP); px(0, 11, 4, 1, TAIL); px(14, 15, 15, 1, '#ffffff'); px(0, 16, 3, 1, CHROME) },
    ends: { hood: 8, win: 5, roof: 6, boot: 9, face: 8, inset: 4, lamp: 'round', tail: 'bar' },
    end: (px, [c, l], q) => { if (q.front) for (const x of [2, q.w - 5]) { px(x, q.deck, 5, q.face - q.deck + 1, c); px(x, q.deck, 5, 1, l); px(x, q.deck + 1, 1, 6, l) } else { for (let y = 0; y < 4; y++) px(8, q.deck + y * 2 - 1, q.w - 14, 1, DARK); px(3, q.face - 2, q.w - 4, 2, DARK); px(q.w / 2 - 3, 36, 2, 1, CHROME); px(q.w / 2 + 2, 36, 2, 1, CHROME) } }
  },
  // A big tick down each side
  swoosh: {
    len: 47, wide: 26, hull: [[0, 8], [2, 6], [11, 5], [18, 2], [24, 1], [29, 2], [40, 9], [45, 12], [46, 14]], glass: [[[18, 7], [22, 3], [29, 3], [37, 9], [28, 9]]], wheels: [9, 37],
    over: (px, [, , d]) => { px(8, 4, 7, 2, DARK); for (let i = 0; i < 24; i++) { const y = 15 - 5.5 * Math.pow(i / 23, 0.65); px(12 + i, Math.round(y) - 1, 1, i < 3 ? 1 : Math.round(3 - i / 12), DARK) } px(12, 13, 3, 2, DARK); lineTo(px, [23, 3], [22, 16], d); px(40, 10, 1, 1, LAMP); px(41, 11, 4, 1, LAMP); px(0, 8, 4, 1, TAIL); px(0, 10, 3, 4, DARK); px(3, 17, 40, 1, '#ff9a3c') },
    ends: { hood: 8, win: 7, roof: 4, boot: 9, face: 8, inset: 4, lamp: 'slit', tail: 'slit' },
    end: (px, [, , d], q) => { for (const s of [0, 1]) for (let i = 0; i < 6; i++) px(s ? q.w - 2 - i : 2 + i, (q.front ? q.deck : q.deck + 2) + 5 - i * 0.8, 2, 1, DARK); if (!q.front) { px(7, q.deck, q.w - 12, 5, DARK); px(9, q.deck + 1, q.w - 16, 1, '#5b6070'); px(6, q.face + 3, q.w - 10, 4, DARK); px(q.w / 2 - 1, q.face + 4, 3, 2, CHROME) } else px(6, q.face + 4, q.w - 10, 2, d) }
  },
  // Ears, whiskers and slats down the side
  gatto: {
    len: 47, wide: 26, hull: [[0, 9], [2, 6], [13, 5], [18, 1], [26, 1], [32, 7], [44, 10], [46, 13]], glass: [[[17, 6], [20, 3], [25, 3], [30, 7], [22, 7]]], wheels: [10, 38],
    over: (px, [c, l, d]) => { for (let i = 0; i < 4; i++) px(15 + i, 9 + i * 2, 15 - i, 1, DARK); px(33, 10, 2, 3, '#f7d94a'); px(33, 11, 1, 1, DARK); px(22, 0, 3, 1, c); px(23, -2, 1, 2, c); px(23, -2, 1, 1, l); px(18, 0, 3, 1, c); px(19, -2, 1, 2, c); px(19, -2, 1, 1, l); px(41, 9, 4, 2, '#d8f07a'); px(43, 9, 1, 2, DARK); px(2, 4, 1, 2, DARK); px(1, 1, 1, 3, DARK); px(2, 0, 2, 1, DARK); px(0, 8, 5, 1, d); px(0, 9, 3, 2, TAIL); px(0, 16, 4, 1, CHROME) },
    ends: { hood: 9, win: 6, roof: 5, boot: 8, face: 8, inset: 4, lamp: 'eyes', tail: 'round' },
    end: (px, [c, l], q) => {
      for (const x of [q.inset + 2, q.w - q.inset - 3]) { px(x, q.roof - 1, 4, 1, c); px(x + 1, q.roof - 3, 2, 2, c); px(x + 1, q.roof - 3, 1, 1, l) }
      if (q.front) { px(q.w / 2, q.face + 3, 2, 1, '#ff9aa8'); for (const s of [-1, 1]) for (const y of [0, 2]) px(s < 0 ? 4 : q.w - 7, q.face + 5 + y - 1, 6, 1, '#ffffff'); px(q.w / 2, q.deck + 2, 2, 3, '#f7d94a') } else for (let y = 0; y < 4; y++) px(5, q.deck + y * 2 - 1, q.w - 8, 1, DARK)
    }
  },
  // One straight edge from nose to roof, and corners everywhere
  lambada: {
    len: 47, wide: 27, hull: [[0, 7], [3, 4], [14, 3], [19, 1], [25, 1], [45, 12], [46, 14]], glass: [[[18, 7], [20, 3], [25, 3], [33, 8]]], wheels: [9, 37],
    over: (px, [, l, d]) => { lineTo(px, [25, 1], [44, 12], l); px(10, 2, 6, 3, DARK); px(11, 1, 5, 1, d); for (let i = 0; i < 6; i++) px(12 + i, 9 + Math.max(0, 3 - i), 1, 6 - Math.max(0, 3 - i), DARK); lineTo(px, [18, 14], [44, 13], d); lineTo(px, [24, 9], [19, 16], d); for (const x of [9, 37]) { px(x - 4, 12, 8, 1, DARK); px(x - 5, 13, 10, 1, DARK); px(x - 6, 14, 12, 3, DARK) } px(41, 11, 3, 1, LAMP); px(40, 12, 2, 1, LAMP); px(0, 8, 4, 1, TAIL); px(0, 9, 2, 1, TAIL); px(0, 13, 3, 4, DARK) },
    ends: { hood: 9, win: 8, roof: 3, boot: 8, face: 7, inset: 5, lamp: 'y', tail: 'y' },
    end: (px, [, l, d], q) => { if (q.front) { lineTo(px, [2, q.face - 1], [8, q.deck], d); lineTo(px, [q.w - 1, q.face - 1], [q.w - 7, q.deck], d); for (const x of [2, q.w - 8]) { px(x, 34, 8, 3, DARK) } px(q.w / 2 - 1, q.face, 4, 2, '#f7d94a') } else { for (let y = 0; y < 4; y++) { px(6 + y, q.deck - 2 + y * 2, q.w - 10 - y * 2, 1, DARK) } px(2, q.deck, 3, 5, DARK); px(q.w - 3, q.deck, 3, 5, DARK); px(4, 34, q.w - 6, 3, DARK); px(q.w / 2, 34, 2, 2, CHROME) } px(1, q.face, q.w, 1, l) }
  },
  // A temple on wheels
  phantasm: {
    len: 50, wide: 27, hull: [[0, 9], [2, 5], [10, 4], [13, -3], [29, -3], [33, 4], [46, 4], [48, 5], [49, 8]], glass: [[[16, 3], [16, -1], [20, -1], [20, 3]], [[22, -1], [28, -1], [31, 3], [22, 3]]], wheels: [10, 40],
    over: (px, [, l, d]) => { px(33, 5, 14, 3, CHROME); px(33, 5, 14, 1, '#ffffff'); px(47, 3, 3, 12, CHROME); px(48, 4, 1, 10, '#8a94a4'); px(47, 1, 1, 2, '#ffffff'); px(46, 0, 2, 1, '#ffffff'); px(1, 8, 46, 1, l); px(21, 4, 1, 13, d); px(31, 5, 1, 12, d); px(19, 9, 2, 1, CHROME); px(22, 9, 2, 1, CHROME); px(24, 11, 1, 5, '#6d3b22'); px(25, 11, 1, 1, '#6d3b22'); px(23, 8, 1, 1, CHROME); px(44, 9, 3, 3, LAMP); px(0, 7, 2, 4, TAIL); px(0, 15, 4, 2, CHROME); px(45, 15, 5, 2, CHROME) },
    ends: { hood: 9, win: 5, roof: 9, boot: 5, face: 11, inset: 2, lamp: 'square', tail: 'tall' },
    end: (px, _, q) => {
      if (q.front) { px(6, q.deck, q.w - 10, q.face - q.deck, CHROME); px(6, q.deck, q.w - 10, 1, '#ffffff'); px(8, q.face - 1, q.w - 14, 10, '#8a94a4'); px(8, q.face - 2, q.w - 14, 2, '#ffffff'); for (let x = 9; x < q.w - 7; x += 2) px(x, q.face, 1, 9, '#ffffff'); px(q.w / 2, q.face - 5, 2, 3, '#ffffff'); px(q.w / 2 - 1, q.face - 4, 4, 1, '#ffffff') } else { px(5, q.face + 6, q.w - 8, 1, CHROME); px(q.w / 2, q.deck, 1, q.face - q.deck, CHROME) }
      px(1, 36, q.w, 1, CHROME)
    }
  },
  // Two colours, and a big C around the door
  boogatti: {
    len: 46, wide: 27, hull: [[0, 9], [2, 6], [10, 3], [18, 0], [25, 1], [32, 6], [42, 9], [45, 13]], glass: [[[19, 6], [21, 2], [25, 3], [31, 7]]], wheels: [9, 36],
    under: (px, [c]) => { const k = mix(c, '#14161f', 0.72); for (let x = 0; x < 25; x++) for (let y = Math.round(heightAt(MODELS.boogatti.hull, x)); y < 19; y++) if (x < 24 - Math.sqrt(Math.max(0, 64 - (y - 9) ** 2))) px(x, y, 1, 1, k) },
    over: (px, [, l]) => { for (let a = 0.75; a < 5.55; a += 0.06) px(24 + Math.cos(a) * 8, 9 + Math.sin(a) * 8, 1, 1, '#ffffff'); px(11, 5, 4, 1, CHROME); px(26, 10, 3, 1, l); for (const x of [38, 40, 42]) px(x, 10, 1, 2, LAMP); px(0, 8, 5, 1, '#ff3a30'); px(44, 11, 2, 5, CHROME); px(0, 16, 4, 1, CHROME) },
    ends: { hood: 8, win: 6, roof: 6, boot: 9, face: 9, inset: 4, lamp: 'twin', tail: 'bar' },
    end: (px, [c], q) => {
      const k = mix(c, '#14161f', 0.72)
      if (q.front) { px(2, q.top, q.w - 2, q.far - q.top, k); px(q.w / 2 - 2, q.face, 6, 8, CHROME); px(q.w / 2 - 1, q.face + 1, 4, 7, DARK); px(q.w / 2, q.face, 2, 1, TAIL); px(q.w / 2, q.deck, 2, q.face - q.deck, k) } else { px(1, q.deck, q.w, q.face - q.deck, k); px(q.w / 2, q.deck - 1, 2, q.face - q.deck, CHROME); for (const x of [5, 8, q.w - 9, q.w - 6]) { px(x, q.deck + 1, 2, 5, DARK) } px(q.w / 2 - 3, 34, 8, 2, CHROME) }
    }
  },
  // Hardly longer than it's high, with a black shell around the doors
  crumb: {
    len: 27, wide: 20, hull: [[0, 14], [0, 3], [2, -2], [5, -4], [15, -4], [19, 0], [22, 7], [25, 9], [26, 14]], glass: [[[7, 6], [7, -1], [14, -1], [18, 5], [18, 6]]], wheels: [5, 21],
    over: (px, [c, l, d]) => { for (let i = 0; i < 9; i++) px(1 + (i > 6 ? i - 6 : 0), 6 - i, i > 6 ? 4 : 5 - (i > 4 ? 1 : 0), 1, DARK); px(4, -4, 11, 1, DARK); px(4, 6, 2, 11, DARK); px(19, 8, 1, 6, d); px(15, 9, 3, 1, d); px(7, 7, 12, 1, l); disc(px, 24, 11, 1, LAMP); px(0, 9, 2, 3, TAIL); px(1, 4, 2, 1, c) },
    ends: { hood: 3, win: 8, roof: 8, boot: 1, face: 11, inset: 1, lamp: 'round', tail: 'round' },
    end: (px, _, q) => { px(2, q.roof, 2, q.deck - q.roof, DARK); px(q.w - 2, q.roof, 2, q.deck - q.roof, DARK); px(2, q.roof, q.w - 2, 1, DARK); if (q.front) { px(8, q.face + 5, q.w - 14, 1, DARK); px(7, q.face + 4, 1, 1, DARK); px(q.w - 6, q.face + 4, 1, 1, DARK) } }
  },
  // A tin with a lid, and the biscuit from the label on the back
  biscuit: {
    len: 33, wide: 24, hull: [[0, 14], [0, -4], [23, -4], [24, 4], [31, 4], [32, 6], [32, 14]], glass: [[[3, 5], [3, 0], [10, 0], [10, 5]], [[13, 0], [20, 0], [20, 5], [13, 5]]], wheels: [7, 26],
    over: (px, [, l, d]) => { px(0, -4, 25, 2, l); px(0, -2, 25, 1, d); for (let x = 2; x < 24; x += 3) px(x, -4, 1, 1, d); px(11, 0, 1, 16, d); px(22, 0, 1, 16, d); px(13, 8, 3, 1, CHROME); px(2, 7, 8, 7, d); px(3, 8, 6, 5, l); px(4, 9, 4, 3, '#d9a464'); px(5, 10, 1, 1, '#7d4a22'); px(7, 11, 1, 1, '#7d4a22'); px(24, 7, 8, 1, d); px(30, 8, 3, 4, LAMP); px(0, 8, 2, 4, TAIL); px(0, 15, 33, 2, DARK) },
    ends: { hood: 6, win: 5, roof: 13, boot: 0, face: 12, inset: 0, lamp: 'square', tail: 'tall' },
    end: (px, [, l, d], q) => { for (let y = q.roof + 2; y < q.win - 1; y += 3) { px(3, y, q.w - 4, 1, l); px(3, y + 1, q.w - 4, 1, d) } px(1, q.win - 1, q.w, 1, d); if (q.front) { for (let y = 2; y < 7; y += 2) px(8, q.face + y, q.w - 14, 1, DARK) } else { const m = q.w / 2 + 0.5; disc(px, m, q.face - 1, 4, '#8a5a2c'); disc(px, m, q.face - 1, 3, '#d9a464'); for (const [x, y] of [[-1, -2], [2, 0], [-2, 1]]) px(m + x, q.face - 1 + y, 1, 1, '#7d4a22') } px(1, 35, q.w, 2, DARK) }
  },
  // A saloon whose roof goes on to the very end. There's a couch in the back
  trundle: {
    len: 48, wide: 25, hull: [[0, 11], [1, 5], [4, 0], [6, -1], [29, -1], [35, 6], [46, 8], [47, 11]], glass: [[[4, 5], [6, 1], [13, 1], [13, 5]], [[15, 1], [21, 1], [21, 5], [15, 5]], [[23, 1], [28, 1], [32, 5], [23, 5]]], wheels: [9, 38],
    over: (px, [, l, d]) => { px(6, -3, 22, 1, CHROME); for (const x of [7, 16, 26]) px(x, -2, 1, 1, '#8a94a4'); px(5, 3, 8, 3, '#b5533c'); px(5, 2, 2, 3, '#d9735a'); px(11, 2, 2, 3, '#d9735a'); px(14, 6, 1, 11, d); px(22, 6, 1, 11, d); px(16, 8, 3, 1, CHROME); px(24, 8, 3, 1, CHROME); px(1, 6, 34, 1, l); px(1, 12, 45, 1, d); px(44, 8, 3, 3, LAMP); px(0, 6, 2, 5, TAIL); px(0, 15, 4, 1, CHROME); px(44, 15, 4, 1, CHROME) },
    ends: { hood: 7, win: 5, roof: 15, boot: 0, face: 10, inset: 2, lamp: 'square', tail: 'tall' },
    end: (px, [, , d], q) => { for (const x of [q.inset + 2, q.w - q.inset - 1]) px(x, q.roof + 1, 1, q.win - q.roof - 2, CHROME); for (let y = q.roof + 4; y < q.win - 1; y += 4) px(q.inset + 4, y, q.w - 2 * q.inset - 6, 1, d); if (q.front) { px(8, q.face + 2, q.w - 14, 4, DARK); px(8, q.face + 3, q.w - 14, 1, CHROME) } else { px(q.inset + 3, q.win + 2, q.w - 2 * q.inset - 4, 3, '#b5533c'); px(q.inset + 3, q.win + 2, q.w - 2 * q.inset - 4, 1, '#d9735a') } px(2, 35, q.w - 2, 1, CHROME) }
  },
  // The hatch is open, the soup is on, and the sign is a bowl
  noodle: {
    len: 46, wide: 26, hull: [[0, 12], [0, -5], [1, -6], [31, -6], [33, -4], [34, 0], [39, 1], [43, 8], [45, 12]], glass: [[[35, 1], [38, 1], [42, 7], [35, 7]]], wheels: [9, 37],
    over: (px, [, l, d]) => {
      px(5, -3, 22, 10, '#4a2a20'); px(5, -3, 22, 2, '#ffcf7a'); px(6, -1, 20, 1, '#a8643a'); px(9, 1, 3, 5, '#e8b48c'); px(8, 3, 5, 4, '#f7f3ea'); px(8, -1, 5, 2, '#ffffff'); px(17, 4, 5, 3, '#9aa3ad'); px(17, 4, 5, 1, CHROME); px(18, 1, 1, 2, '#e8ecf4'); px(20, 0, 1, 2, '#e8ecf4')
      px(4, 7, 24, 1, '#f3d29a'); px(4, 8, 24, 1, '#8f5330'); for (let x = 4; x < 28; x++) { const c = (x >> 2) % 2 ? '#f7f3ea' : '#d2453c'; px(x, -5, 1, 3, c); if (x % 4 < 3) px(x, -2, 1, 1, c) }
      px(10, -11, 13, 1, '#d2453c'); px(11, -10, 11, 2, '#f7f3ea'); px(12, -8, 9, 1, '#d2453c'); px(13, -7, 7, 1, '#b5b1a4'); px(12, -12, 9, 1, '#ffd98a'); lineTo(px, [16, -11], [23, -14], '#8f5330')
      px(29, -3, 1, 19, d); px(33, 1, 1, 15, d); px(1, 13, 43, 1, l); px(42, 10, 3, 3, LAMP); px(0, 7, 1, 4, TAIL)
    },
    ends: { hood: 2, win: 7, roof: 19, boot: 0, face: 12, inset: 0, lamp: 'round', tail: 'tall' },
    end: (px, [, l, d], q) => {
      for (const x of [1, q.w - 2]) for (let y = q.roof + 2; y < q.win - 2; y++) px(x, y, 3, 1, (y >> 1) % 2 ? '#f7f3ea' : '#d2453c')
      const m = q.w / 2 + 0.5; const y = q.roof + 9; disc(px, m, y, 6, '#d2453c'); disc(px, m, y, 5, '#f7f3ea'); disc(px, m, y, 4, '#ffd98a'); for (const i of [-2, 0, 2]) px(m - 3, y + i, 6, 1, '#e0a040'); px(m + 1, y - 2, 2, 2, '#ffffff'); px(m + 1, y - 1, 1, 1, '#ff9a2e'); px(m - 3, y + 1, 2, 2, '#4f8f4a'); lineTo(px, [m + 2, y + 1], [m + 7, y - 6], '#8f5330')
      if (!q.front) { px(2, q.win - 3, q.w - 2, q.face - q.win + 6, d); px(3, q.win - 2, q.w - 4, q.face - q.win + 4, '#f1e6d0'); px(q.w / 2, q.win - 2, 1, 13, d); px(6, q.win, 5, 5, '#a8d8e8'); px(q.w - 9, q.win, 5, 5, '#a8d8e8') } else px(8, q.face + 3, q.w - 14, 1, l)
    }
  },
  // Built for the mountains, washed on Saturdays
  mudlark: {
    len: 46, wide: 27, low: 16, hull: [[0, 9], [0, -4], [1, -5], [30, -5], [33, 2], [43, 2], [45, 4], [45, 10]], glass: [[[3, 2], [3, -2], [11, -2], [11, 2]], [[14, -2], [20, -2], [20, 2], [14, 2]], [[23, -2], [29, -2], [31, 2], [23, 2]]], wheels: [10, 36],
    over: (px, [, l, d]) => { px(1, -5, 30, 1, '#f7f3ea'); px(1, -4, 30, 1, '#d5cfc0'); px(12, -3, 1, 18, d); px(22, -3, 1, 18, d); px(14, 5, 3, 1, DARK); px(24, 5, 3, 1, DARK); px(1, 3, 43, 1, l); for (const x of [10, 36]) { px(x - 6, 10, 12, 2, DARK); px(x - 6, 12, 2, 3, DARK); px(x + 4, 12, 2, 3, DARK) } px(16, 14, 14, 2, DARK); px(33, -7, 2, 10, DARK); px(33, -8, 4, 2, DARK); px(43, 4, 2, 4, LAMP); px(44, 9, 2, 4, DARK); px(0, 5, 1, 4, TAIL); for (const [x, y] of [[17, 9], [18, 8], [19, 7], [19, 9]]) px(x, y, 1, 1, '#ffffff') },
    ends: { hood: 8, win: 4, roof: 14, boot: 0, face: 13, inset: 1, lamp: 'round', tail: 'square' },
    end: (px, [, l, d], q) => { px(2, q.roof, q.w - 2, q.win - q.roof, '#f7f3ea'); px(2, q.win - 1, q.w - 2, 1, '#d5cfc0'); for (let x = 6; x < q.w - 3; x += 5) px(x, q.roof + 2, 1, q.win - q.roof - 4, '#d5cfc0'); if (q.front) { px(9, q.face + 2, q.w - 16, 5, DARK); for (let x = 10; x < q.w - 8; x += 2) px(x, q.face + 3, 1, 3, '#8a94a4'); px(4, q.deck + 2, q.w - 6, 1, d); px(q.w - 1, q.roof + 4, 2, 13, DARK) } else { const m = q.w / 2 + 0.5; disc(px, m, q.face + 2, 6, TYRE); disc(px, m, q.face + 2, 4, '#4a4f5c'); disc(px, m, q.face + 2, 2, l) } px(1, 34, q.w, 3, DARK); px(4, 35, 3, 1, CHROME); px(q.w - 5, 35, 3, 1, CHROME) }
  },
  // A drop of glass on three wheels
  bubble: {
    len: 31, wide: 22, tri: true, hull: [[0, 14], [1, 8], [4, 2], [8, -2], [12, -4], [17, -4], [22, -1], [26, 5], [29, 10], [30, 14]], glass: [[[5, 5], [8, 0], [12, -2], [13, -2], [13, 5]], [[15, -2], [17, -2], [21, 0], [25, 6], [25, 7], [15, 7]]], wheels: [7, 25],
    over: (px, [, l, d]) => { px(1, 8, 28, 1, CHROME); px(14, -3, 1, 18, d); px(16, 10, 3, 1, d); for (const y of [10, 12]) px(2, y, 4, 1, d); disc(px, 28, 11, 1, LAMP); px(0, 10, 2, 2, TAIL); px(21, 9, 1, 6, d); px(9, -3, 6, 1, l) },
    ends: { hood: 4, win: 10, roof: 5, boot: 6, face: 9, inset: 3, lamp: 'close', tail: 'round' },
    end: (px, [c, l, d], q) => {
      if (q.front) { px(q.w / 2, q.deck, 1, 11, d); px(q.w - 7, q.face + 1, 3, 1, CHROME); px(q.w / 2 - 3, 36, 8, 4, TYRE); px(q.w / 2 - 2, 35, 6, 1, d) } else { for (let y = 0; y < 3; y++) px(7, q.deck + 1 + y * 2, q.w - 12, 1, d); px(1, q.deck, 3, 2, l); px(1, q.face - 1, 1, 6, c) }
      px(2, 34, q.w - 2, 1, CHROME)
    }
  },
  // Two seats, a strap over the bonnet and the sky. The hood goes up when it rains
  sunday: {
    len: 44, wide: 25, hull: [[0, 12], [1, 8], [6, 6], [22, 7], [27, 7], [40, 8], [43, 12]], glass: [], wheels: [9, 35],
    over: (px, [, l, d], s) => {
      if (s.closed) { area(px, [[9, 7], [12, 2], [15, 0], [22, 0], [27, 7]], '#c9b48c', '#e8d8b4'); area(px, [[18, 6], [18, 3], [22, 3], [24, 6]], '#a8d8e8', '#d8f0f8'); px(14, 1, 1, 6, '#a08c66'); px(9, 6, 18, 1, '#a08c66') } else {
        px(10, 6, 16, 2, '#3a2418'); px(11, 2, 4, 5, '#a9693f'); px(11, 2, 4, 1, '#cf8f54'); px(18, 4, 3, 3, '#a9693f'); px(6, 5, 5, 2, '#c9b48c'); px(6, 5, 5, 1, '#e8d8b4')
        if (s.driven) { px(16, 4, 4, 4, '#3f6ea8'); px(16, 0, 4, 4, '#e8b48c'); px(15, -1, 5, 2, '#8f5330'); px(20, 0, 1, 1, '#8f5330'); px(18, 1, 2, 1, DARK); px(12, 4, 4, 1, '#e5534b'); px(9, 3, 4, 1, '#e5534b') }
        lineTo(px, [24, 1], [27, 7], CHROME); lineTo(px, [23, 2], [25, 6], '#a8d8e8'); px(22, 4, 1, 3, DARK)
      }
      px(15, 8, 1, 8, d); px(23, 8, 1, 8, d); px(17, 10, 3, 1, CHROME); px(33, 7, 2, 9, '#8f5330'); px(33, 11, 2, 1, '#f7d94a'); px(1, 14, 41, 1, CHROME); px(1, 8, 8, 1, l); disc(px, 40, 10, 1, LAMP); px(0, 10, 2, 2, TAIL); px(0, 16, 3, 1, CHROME)
    },
    ends: { hood: 11, win: 4, roof: 7, boot: 7, face: 8, inset: 3, lamp: 'round', tail: 'round' },
    end: (px, [c, l, d], q, s) => {
      const x = 2 + q.inset; const w = q.w - 2 - q.inset * 2
      if (s.closed) { px(x - 1, q.roof, w + 2, q.win - q.roof, '#c9b48c'); px(x - 1, q.roof, w + 2, 1, '#e8d8b4'); px(x, q.roof + 3, w, 1, '#a08c66') } else {
        const y = q.far; const h = q.deck - y
        px(x - 1, y, w + 2, h, c); px(x, y, w, h, '#3a2418')
        const seat = q.front ? y + 2 : q.deck - 6
        for (const at of [x + 1, x + w - 7]) { px(at, seat, 6, 5, '#a9693f'); px(at, seat, 6, 1, '#cf8f54') }
        if (s.driven) { const at = q.front ? x + w - 6 : x + 2; px(at, seat - 3, 4, 5, q.front ? '#e8b48c' : '#8f5330'); px(at, seat - 4, 4, 2, '#8f5330'); if (q.front) px(at, seat - 1, 4, 1, DARK); px(at - 1, seat + 2, 6, 2, '#e5534b') }
        if (q.front) { px(x - 1, q.win + 1, w + 2, 3, '#a8d8e8'); px(x - 1, q.win, w + 2, 1, CHROME); px(x - 1, q.win, 1, 4, CHROME); px(x + w, q.win, 1, 4, CHROME) } else { px(x - 1, y, w + 2, 1, CHROME); px(x, y + 1, w, 1, '#a8d8e8'); px(x, q.deck - 1, w, 3, '#c9b48c'); px(x, q.deck - 1, w, 1, '#e8d8b4') }
      }
      if (q.front) { for (const at of [6, q.w - 6]) px(at, q.deck + 1, 2, q.face - q.deck, '#8f5330'); px(9, q.face + 2, q.w - 16, 4, CHROME); for (let at = 10; at < q.w - 8; at += 2) px(at, q.face + 3, 1, 3, DARK) } else px(q.w / 2, q.deck + 2, 1, q.face - q.deck - 2, d)
      px(2, 35, q.w - 2, 1, CHROME); px(1, q.face, q.w, 1, l)
    }
  },
  // A sailplane that stayed on the ground: covered wheels, sun on the roof, one tail fin
  glider: {
    len: 47, wide: 25, hull: [[0, 9], [1, 6], [9, 3], [18, -2], [29, -2], [39, 6], [44, 9], [46, 13]], glass: [[[19, 5], [21, 0], [29, 0], [36, 6], [19, 6]]], wheels: [9, 37], spat: true,
    over: (px, [, l, d]) => { px(0, -3, 3, 1, l); px(0, -2, 4, 2, l); px(1, 0, 4, 2, l); px(2, 2, 5, 3, l); px(4, -2, 1, 2, d); px(5, 0, 1, 2, d); lineTo(px, [9, 3], [17, -1], '#2a3f6a'); lineTo(px, [10, 4], [17, 0], '#4a6fb0'); px(27, 0, 1, 16, d); px(20, 8, 4, 1, l); px(1, 13, 44, 1, '#8ff0e0'); px(41, 9, 2, 1, '#eaffff'); px(43, 10, 2, 1, '#eaffff'); px(0, 7, 3, 1, TAIL); px(0, 9, 2, 1, TAIL) },
    ends: { hood: 6, win: 9, roof: 6, boot: 8, face: 8, inset: 4, lamp: 'dots', tail: 'dots' },
    end: (px, [, l, d], q) => {
      const x = 3 + q.inset; const w = q.w - 4 - q.inset * 2; const m = q.w / 2
      const [y, h] = q.front ? [q.roof + 1, q.win - q.roof - 1] : [q.roof + 1, q.deck - q.roof - 1]
      px(x, y, w, h, '#2a3f6a'); for (let i = 0; i < h; i += 3) px(x, y + i, w, 1, '#4a6fb0'); for (let i = 3; i < w; i += 4) px(x + i, y, 1, h, '#4a6fb0')
      if (q.front) { px(m, q.top - 5, 2, 6, l); px(2, q.face + 6, q.w - 2, 1, '#8ff0e0') } else { px(m, q.deck - 6, 2, 13, l); px(m + 2, q.deck - 5, 1, 12, d); px(2, q.face + 6, q.w - 2, 1, '#8ff0e0') }
    }
  },
  // Fins like a rocket's, and a boot you could park in
  finback: {
    len: 52, wide: 27, hull: [[0, -3], [4, -3], [19, 6], [21, 6], [25, -1], [36, -1], [40, 6], [50, 7], [51, 11]], glass: [[[23, 5], [26, 1], [30, 1], [30, 5]], [[32, 1], [35, 1], [39, 5], [32, 5]]], wheels: [11, 42],
    over: (px, [, l, d]) => { px(24, -1, 13, 1, '#ffffff'); px(24, 0, 13, 1, '#f7f3ea'); lineTo(px, [0, -3], [19, 6], '#ffffff'); px(0, -4, 5, 1, CHROME); disc(px, 1, 1, 1, TAIL); disc(px, 1, 5, 1, TAIL); px(1, 1, 1, 1, '#ffd0c8'); px(1, 5, 1, 1, '#ffd0c8'); for (let i = 0; i < 26; i++) px(2 + i, 9 - i * 0.05, 1, Math.max(1, 4 - (i >> 3)), '#f7f3ea'); px(2, 13, 48, 1, CHROME); px(31, 7, 1, 9, d); px(33, 9, 3, 1, CHROME); px(46, 8, 3, 3, LAMP); px(50, 8, 2, 3, LAMP); px(0, 15, 7, 2, CHROME); px(45, 14, 7, 3, CHROME); px(46, 14, 5, 1, '#ffffff'); px(41, 6, 9, 1, l) },
    ends: { hood: 8, win: 5, roof: 6, boot: 12, face: 9, inset: 3, lamp: 'twin', tail: 'none' },
    end: (px, [, l, d], q) => {
      px(1 + q.inset, q.roof, q.w - q.inset * 2, q.win - q.roof, '#f7f3ea'); px(1 + q.inset, q.roof, q.w - q.inset * 2, 1, '#ffffff')
      px(1, 34, q.w, 3, CHROME); px(1, 34, q.w, 1, '#ffffff')
      if (q.front) { px(9, q.face + 2, q.w - 16, 4, '#8a94a4'); for (let x = 9; x < q.w - 7; x += 2) px(x, q.face + 2, 1, 4, '#ffffff'); for (const x of [1, q.w - 2]) { px(x, q.top - 5, 3, 9, d); px(x, q.top - 6, 3, 1, '#ffffff') } px(q.w / 2, q.deck, 2, 6, CHROME) } else {
        for (const x of [0, q.w - 2]) { px(x, q.deck - 6, 4, 15, l); px(x + (x ? 0 : 3), q.deck - 5, 1, 14, d); px(x, q.deck - 7, 4, 1, '#ffffff'); disc(px, x + 1.5, q.face - 1, 2, TAIL); disc(px, x + 1.5, q.face + 4, 1, TAIL); px(x + 1, q.face - 2, 1, 1, '#ffd0c8') }
        px(7, q.face + 1, q.w - 12, 1, CHROME); px(q.w / 2, q.deck + 1, 1, q.face - q.deck, d)
      }
    }
  },
  // Gold foil, wire wheels and no doors
  lunar: {
    len: 42, wide: 27, low: 17, bare: true, hull: [[0, 11], [41, 11]], glass: [], wheels: [7, 35],
    under: (px) => { for (let y = 11; y < 17; y++) for (let x = 1; x < 41; x++) { const n = noise(x >> 1, y); px(x, y, 1, 1, n > 0.72 ? '#fff0a8' : n > 0.3 ? '#e8b43a' : '#a9741c') } px(0, 11, 42, 1, '#ffe48a') },
    over: (px, [c, l, d], s) => {
      px(2, 5, 9, 6, '#d5dce3'); px(2, 5, 9, 1, '#ffffff'); px(2, 7, 9, 2, '#3f6ea8'); px(6, 6, 1, 4, '#8a94a4')
      px(13, 1, 2, 10, '#8a94a4'); px(13, 9, 8, 2, '#8a94a4'); px(14, 1, 2, 7, c); px(15, 8, 7, 1, l); px(26, 4, 1, 7, '#8a94a4'); px(24, 4, 4, 2, DARK)
      if (s.driven) { px(16, 3, 5, 6, '#e8ecf4'); px(19, 8, 6, 2, '#d5dce3'); px(16, -4, 6, 6, '#ffffff'); px(18, -3, 4, 4, '#e0a040'); px(18, -3, 2, 1, '#fff0a8'); px(20, 4, 5, 2, '#d5dce3') }
      px(34, -7, 1, 18, '#8a94a4'); for (let i = 0; i < 5; i++) { px(30 + i, -7 - (4 - i), 10 - i * 2, 1, i ? '#e8b43a' : '#fff0a8') } px(35, -13, 1, 2, CHROME)
      for (const x of [7, 35]) { px(x - 6, 12, 12, 1, l); px(x - 7, 13, 14, 2, c); px(x - 7, 15, 1, 1, d); px(x + 6, 15, 1, 1, d) } px(40, 12, 2, 2, LAMP); px(0, 12, 1, 3, TAIL)
    },
    ends: { hood: 8, win: 0, roof: 10, boot: 8, face: 8, inset: 0, lamp: 'square', tail: 'square' },
    end: (px, [c, l, d], q, s) => {
      for (let y = q.top + 2; y < 35; y++) for (let x = 5; x < q.w - 3; x++) { const n = noise(x >> 1, y); px(x, y, 1, 1, n > 0.72 ? '#fff0a8' : n > 0.3 ? '#e8b43a' : '#a9741c') }
      px(5, q.top + 1, q.w - 8, 1, '#ffe48a'); px(5, 34, q.w - 8, 2, '#8a94a4')
      const back = q.front ? q.top + 3 : 25; px(7, back, q.w - 12, 7, '#d5dce3'); px(7, back, q.w - 12, 1, '#ffffff'); px(7, back + 3, q.w - 12, 2, '#3f6ea8'); px(q.w / 2, back + 2, 1, 4, '#8a94a4')
      const seat = q.front ? 15 : 14; for (const x of [6, q.w - 11]) { px(x, seat, 8, 7, c); px(x, seat, 8, 1, l); px(x, seat + 6, 8, 1, d) }
      if (s.driven) { const x = q.front ? q.w - 10 : 7; px(x, seat - 5, 6, 6, '#ffffff'); if (q.front) { px(x + 1, seat - 4, 4, 4, '#e0a040'); px(x + 1, seat - 4, 2, 1, '#fff0a8') } else px(x + 1, seat + 1, 4, 5, '#d5dce3'); px(x - 1, seat + 1, 1, 4, '#e8ecf4'); px(x + 6, seat + 1, 1, 4, '#e8ecf4') }
      const dish = q.front ? 27 : 4; const m = q.w / 2 + 0.5; px(m, dish, 1, 6, '#8a94a4'); disc(px, m, dish, 4, '#a9741c'); disc(px, m, dish, 3, '#e8b43a'); px(m - 1, dish - 2, 2, 1, '#fff0a8'); px(m, dish, 1, 1, '#ffffff')
      for (const x of [0, q.w - 4]) for (const y of [3, 26]) { px(x, y, 6, 4, c); px(x, y, 6, 1, l); px(x, y + 4, 6, 1, d) }
    }
  }
}

/* ---------- Finishes and liveries ---------- */

/** What stands on the doors of a car with the studio's name on it: see `nameDoors`. */
let studio = ''
/** The studio's name for the doors, as much of it as fits: seven small letters, or the first letters of its words. */
export function nameDoors(name: string): void {
  const all = plateWords(name)
  const words = all.split(' ')
  studio = all.length <= 7 ? all : words[0].length > 2 && words[0].length <= 7 ? words[0] : words.length > 1 ? words.map((w) => w[0]).join('').slice(0, 7) : all.slice(0, 7)
}
const plateWords = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase().replace(/[^A-Z0-9 ]+/g, ' ').replace(/ +/g, ' ').trim()
/** What the pictures of a car depend on besides the car. */
export const doorName = (k: CarSpec): string => (k.mods?.livery === 'name' ? studio : '')

type Cover = (x: number, y: number, k: number) => string | null
/** Light and dark follow the bodywork: `k` is 0 for the paint, 1 for its light and 2 for its dark edges. */
const shade = (c: string, k: number): string => (k === 1 ? mix(c, '#ffffff', 0.4) : k === 2 ? mix(c, '#1c1626', 0.4) : c)
const fade = (all: string[], at: number): string => { const n = Math.max(0, Math.min(all.length - 1.001, at * (all.length - 1))); const i = Math.floor(n); return mix(all[i], all[i + 1], Math.round((n - i) * 4) / 4) }
const SHIFT = ['#2fb8a6', '#3f7fd0', '#7a4fd0', '#c84aa8', '#e8934a', '#8fc04a', '#2fb8a6']
const SUNSET = ['#5a3a8c', '#b0407c', '#e8604a', '#ff9a3c', '#ffd166']

/** The liveries that look the same from every side. */
function pattern(kind: CarMods['livery'], [c, , d]: Paint3, ink: string, top: number, bottom: number): Cover | null {
  if (kind === 'dots') return (x, y) => { const row = Math.floor((y + 40) / 4); return (y + 40) % 4 < 2 && (x + (row % 2) * 3 + 60) % 6 < 2 ? ink : null }
  if (kind === 'sunset') return (_, y, k) => shade(fade(SUNSET, (y - top) / (bottom - top)), k)
  if (kind === 'camo') { const all = [mix(c, d, 0.75), mix(c, '#f7f3ea', 0.45), mix(c, '#5b6040', 0.6), c]; return (x, y, k) => (k ? null : all[Math.floor(noise(Math.floor(x / 3) + 7, Math.floor((y + 40) / 2)) * 4)]) }
  return null
}
/** What the finish makes of the paint that's still to be seen. `turn` moves the colours when the car turns. */
function finish(m: CarMods, p: Paint3, turn: number, second: (x: number, y: number) => boolean): Cover | null {
  if (m.finish === 'metallic') return (x, y, k) => { const n = (x + y + 60 + turn * 5) % 15; return k === 0 ? (n < 2 ? mix(p[0], '#ffffff', 0.5) : n < 4 ? mix(p[0], '#ffffff', 0.24) : n > 10 ? mix(p[0], p[2], 0.35) : null) : k === 1 ? mix(p[1], '#ffffff', 0.55) : null }
  if (m.finish === 'twotone') { const q = CAR_COLORS[m.second % CAR_COLORS.length].split(' '); return (x, y, k) => (second(x, y) ? q[k] : null) }
  if (m.finish === 'chameleon') return (x, y, k) => shade(mix(fade(SHIFT, (((x + y * 1.4 + turn * 15 + 90) / 44) % 1)), p[0], 0.2), k)
  return null
}
/** Matt paint has hardly any light on its edges. White and black move a little out of the way of chrome and rubber, so that only the bodywork is painted over. */
function paintOf(p: Paint3, m: CarMods): Paint3 {
  if (m.finish === 'gloss' && NO_REPAINT.includes(m.livery)) return p
  const q = m.finish === 'matt' ? [mix(p[0], '#77757c', 0.22), mix(p[0], '#8d8b92', 0.4), mix(p[0], p[2], 0.6)] : p
  return q.map((c) => ({ '#ffffff': '#fefefd', '#22242e': '#23252f' })[c] ?? c) as Paint3
}
const NO_REPAINT: CarMods['livery'][] = ['none', 'racing', 'checker', 'bolts', 'flames', 'galaxy']

const BEAM: Record<CarMods['lights'], [string, string]> = { warm: [LAMP, '#ffffff'], white: ['#c4e2ff', '#ffffff'], yellow: ['#ffc62e', '#fff0a0'], lashes: [LAMP, '#ffffff'] }
const LASH = '#120c14'
/** The rings of light in the wheels. */
const RING = '#7df0ff'

/** Something small on a string behind the windscreen. */
function hang(px: Px, kind: CarMods['mirror'], x: number, y: number): void {
  if (kind === 'dice') { px(x - 1, y, 2, 2, '#ffffff'); px(x + 1, y + 1, 2, 2, '#ff5b6a'); px(x - 1, y, 1, 1, '#d2453c') }
  if (kind === 'tree') { px(x, y, 1, 1, '#2f8f4a'); px(x - 1, y + 1, 3, 1, '#2f8f4a'); px(x - 1, y + 2, 3, 1, '#49b866'); px(x, y + 3, 1, 1, '#8f5330') }
  if (kind === 'duck') { px(x, y, 2, 2, '#ffd93a'); px(x + 2, y + 1, 1, 1, '#ff8a2e'); px(x - 1, y + 2, 3, 1, '#ffd93a') }
  if (kind === 'disco') { px(x - 1, y, 3, 3, '#c8d4e4'); px(x - 1, y, 1, 1, '#ffffff'); px(x + 1, y + 1, 1, 1, '#ff9ad8'); px(x, y + 2, 1, 1, '#7d8ea6') }
}

/** Something on the roof, from the side: around `x`, on a roof at `y` that's `w` long. */
function loadSide(px: Px, kind: CarMods['roof'], x: number, y: number, w: number): void {
  const feet = (at: number) => { for (const s of [-at, at - 1]) px(x + s, y - 2, 1, 2, '#6b6f7c') }
  if (kind === 'rack') { const h = Math.max(4, Math.min(10, w >> 1)); feet(h - 1); px(x - h, y - 3, h * 2, 1, CHROME); px(x - h, y - 4, 1, 1, CHROME); px(x + h - 1, y - 4, 1, 1, CHROME); px(x - h, y - 2, h * 2, 1, DARK) }
  if (kind === 'surf') { feet(4); px(x - 13, y - 4, 26, 2, '#ff8a6a'); px(x - 12, y - 4, 24, 1, '#ffd9b0'); px(x + 13, y - 5, 2, 1, '#ffd9b0'); px(x - 6, y - 4, 3, 2, '#3fb0a8'); px(x + 3, y - 4, 2, 2, '#ffffff'); px(x - 12, y - 2, 2, 2, '#3fb0a8') }
  if (kind === 'ski') { feet(4); for (const [i, c, hi] of [[0, '#d2453c', '#ff9a8a'], [2, '#3f6ea8', '#8ab8f0']] as const) { px(x - 12, y - 3 - i, 24, 1, c); px(x + 12, y - 4 - i, 1, 1, c); px(x + 13, y - 5 - i, 1, 1, c); px(x - 3, y - 3 - i, 4, 1, hi) } }
  if (kind === 'box') { feet(4); px(x - 9, y - 6, 18, 4, '#3a3f4e'); px(x - 8, y - 7, 15, 1, '#7d8598'); px(x + 9, y - 5, 2, 3, '#3a3f4e'); px(x - 9, y - 4, 20, 1, '#22242e'); px(x - 1, y - 4, 2, 1, CHROME) }
  if (kind === 'taxi') { px(x - 5, y - 5, 10, 5, '#ffd24a'); px(x - 5, y - 5, 10, 1, '#fff2b0'); for (let i = 0; i < 8; i++) px(x - 4 + i, y - 3 + (i % 2), 1, 1, DARK); px(x - 5, y - 1, 10, 1, '#a87c1f') }
  if (kind === 'bike') {
    for (const s of [-6, 5]) for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const q = i * i + j * j; if (q > 5 && q < 12) px(x + s + i, y - 4 + j, 1, 1, '#aeb6c4') }
    lineTo(px, [x - 6, y - 4], [x - 2, y - 7], '#ff6a3c'); lineTo(px, [x - 2, y - 7], [x + 3, y - 7], '#ff6a3c'); lineTo(px, [x - 6, y - 4], [x, y - 4], '#ff6a3c'); lineTo(px, [x, y - 4], [x + 3, y - 7], '#ff6a3c'); lineTo(px, [x + 3, y - 7], [x + 5, y - 4], '#ff6a3c'); px(x - 4, y - 8, 4, 1, '#8f5330'); px(x + 3, y - 8, 3, 1, '#ffffff')
  }
}
/** The same from above, on a roof from `y0` to `y1` around `m`. `front`: its nose points down. */
function loadEnd(px: Px, kind: CarMods['roof'], m: number, y0: number, y1: number, cw: number, front: boolean): void {
  const h = y1 - y0
  if (kind === 'rack') { const w = cw - 6; const n = Math.max(4, h); for (const x of [m - w / 2, m + w / 2 - 1]) px(x, y0 - 1, 1, n + 1, CHROME); for (let y = 0; y <= n; y += 3) { px(m - w / 2, y0 - 1 + y, w, 1, CHROME); px(m - w / 2 + 1, y0 + y, w - 2, 1, DARK) } }
  if (kind === 'surf') { const a = y0 - 5; const n = h + 12; for (let i = 0; i < n; i++) { const t = front ? i : n - 1 - i; const w = t < 2 ? 4 : t > n - 3 ? (t > n - 2 ? 2 : 4) : 6; px(m - w / 2, a + i, w, 1, '#ffd9b0'); if (w === 6) px(m - 3, a + i, 1, 1, '#ff8a6a') } px(m - 3, a + (n >> 1), 6, 2, '#3fb0a8'); px(m - 0.5, a + 2, 1, n - 4, '#ff8a6a') }
  if (kind === 'ski') for (const [x, c, hi] of [[-4, '#d2453c', '#ff9a8a'], [2, '#3f6ea8', '#8ab8f0']] as const) { px(m + x, y0 - 5, 2, h + 11, c); px(m + x, y0 - 5, 1, h + 11, hi); px(m + x - 0.5, y0 + (h >> 1), 3, 3, DARK) }
  if (kind === 'box') { const n = Math.max(9, h + 1); px(m - 5, y0 - 1, 10, n, '#3a3f4e'); px(m - 4, y0 - 2, 8, 1, '#7d8598'); px(m - 5, y0 - 1, 1, n, '#7d8598'); px(m - 5, y0 + n - 4, 10, 3, '#22242e'); px(m - 1, y0 + n - 3, 2, 1, CHROME) }
  if (kind === 'taxi') { const y = y0 + (h >> 1) - 3; px(m - 6, y, 12, 6, '#ffd24a'); px(m - 6, y, 12, 1, '#fff2b0'); for (let i = 0; i < 10; i++) px(m - 5 + i, y + 2 + (i % 2), 1, 1, DARK); px(m - 6, y + 5, 12, 1, '#a87c1f') }
  if (kind === 'bike') { px(m - 1, y0 - 5, 2, 7, '#1c1a22'); px(m - 1, y1 - 2, 2, 7, '#1c1a22'); px(m - 1, y0 + 1, 2, h - 1, '#ff6a3c'); const bar = front ? y1 - 2 : y0; px(m - 5, bar, 10, 1, CHROME); px(m - 5, bar, 2, 1, '#1c1a22'); px(m + 3, bar, 2, 1, '#1c1a22'); px(m - 1.5, front ? y0 : y1 - 3, 3, 3, '#1c1a22'); px(m - 3, y0 + (h >> 1), 6, 1, '#6b6f7c') }
}

/** A number plate too small to read, but a different one for each text. */
function plate(px: Px, m: number, y: number, text: string): void {
  const all = [...plateText(text)]
  const w = Math.max(9, all.length * 2 + 3)
  const x = Math.round(m - w / 2)
  px(x, y, w, 4, '#fdfbf2'); px(x, y, 1, 4, '#3f6ea8')
  all.forEach((c, i) => { const n = c.codePointAt(0)! % 3; if (c !== ' ') px(x + 2 + Math.floor((w - 2 - all.length * 2) / 2) + i * 2, y + (n === 1 ? 2 : 1), 1, n ? 1 : 2, '#2a2c38') })
}

const GLASS: Record<CarMods['tint'], [string, string]> = { none: ['#a8d8e8', '#d8f0f8'], light: ['#6a93a8', '#9cc0d0'], dark: ['#2a3140', '#5a6880'] }

function heightAt(hull: P[], x: number): number {
  for (let i = 1; i < hull.length; i++) if (x <= hull[i][0]) { const [a, b] = [hull[i - 1], hull[i]]; return a[1] + ((b[1] - a[1]) * (x - a[0])) / Math.max(1, b[0] - a[0]) }
  return hull[hull.length - 1][1]
}
/** Fill a shape row by row. */
function area(px: Px, pts: P[], c: string, top: string): void {
  const y0 = Math.min(...pts.map((p) => p[1]))
  const y1 = Math.max(...pts.map((p) => p[1]))
  for (let y = y0; y <= y1; y++) {
    const xs = pts.flatMap((a, i) => { const b = pts[(i + 1) % pts.length]; return a[1] === b[1] ? (a[1] === y ? [a[0], b[0]] : []) : (y - a[1]) * (y - b[1]) <= 0 ? [a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1])] : [] })
    if (xs.length) { const x = Math.round(Math.min(...xs)); px(x, y, Math.max(1, Math.round(Math.max(...xs)) - x), 1, y === y0 ? top : c) }
  }
}

/** Wheels of 8 pixels, standing on the road at y 22. */
function wheel(px: Px, cx: number, kind: CarMods['wheels'], c0: string): void {
  const x = cx - 4
  px(x + 1, 14, 6, 8, TYRE); px(x, 15, 8, 6, TYRE)
  if (kind === 'steel') { px(x + 2, 16, 4, 4, '#b7bcc8'); px(x + 3, 17, 2, 2, '#6b6f7c'); return }
  if (kind === 'white') { px(x + 2, 15, 4, 6, '#fdfbf2'); px(x + 1, 16, 6, 4, '#fdfbf2'); px(x + 2, 16, 4, 4, c0); px(x + 3, 17, 2, 2, CHROME); return }
  if (kind === 'spokes') { px(x + 2, 15, 4, 6, '#3a3d4a'); px(x + 1, 16, 6, 4, '#3a3d4a'); for (let i = 0; i < 6; i++) { px(x + 1 + i, 15 + i, 1, 1, CHROME); px(x + 6 - i, 15 + i, 1, 1, CHROME) } px(x + 3, 15, 2, 1, '#8a94a4'); px(x + 3, 20, 2, 1, '#8a94a4'); px(x + 3, 17, 2, 2, '#ffffff'); return }
  if (kind === 'retro') { px(x + 2, 15, 4, 6, '#c3ccd8'); px(x + 1, 16, 6, 4, '#c3ccd8'); px(x + 2, 15, 3, 1, '#ffffff'); px(x + 1, 16, 1, 2, '#ffffff'); px(x + 3, 17, 2, 2, c0); px(x + 3, 20, 3, 1, '#7d8ea6'); return }
  if (kind === 'rings') { px(x + 2, 15, 4, 6, RING); px(x + 1, 16, 6, 4, RING); px(x + 2, 16, 4, 4, '#22242e'); px(x + 3, 17, 2, 2, '#4a4f5c'); px(x + 2, 15, 2, 1, '#eaffff'); return }
  const [c, l, d] = kind === 'gold' ? ['#f6c945', '#fff6c4', '#a96f1b'] : kind === 'chrome' ? ['#dfe9f4', '#ffffff', '#7d8ea6'] : ['#4a4f5c', '#e8ecf4', '#30333f']
  px(x + 2, 15, 4, 6, c); px(x + 1, 16, 6, 4, c)
  if (kind === 'sport') { px(x + 3, 15, 2, 6, l); px(x + 1, 17, 6, 1, l); px(x + 2, 19, 1, 1, l); px(x + 5, 19, 1, 1, l); px(x + 3, 17, 2, 1, d); return }
  px(x + 2, 15, 3, 1, l); px(x + 1, 16, 1, 2, l); px(x + 3, 20, 3, 1, d); px(x + 6, 18, 1, 2, d); px(x + 3, 17, 2, 2, d); px(x + 3, 17, 1, 1, l)
}

/** Paint over the bodywork only: `f` says what each of its pixels becomes. */
function repaint(g: CanvasRenderingContext2D, w: number, h: number, dy: number, p: Paint3, f: (x: number, y: number, k: number) => string | null): void {
  const own = p.map((c) => parseInt(c.slice(1), 16))
  const d = g.getImageData(0, 0, w, h).data
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4
    if (d[i + 3] < 255) continue
    const k = own.indexOf((d[i] << 16) | (d[i + 1] << 8) | d[i + 2])
    const c = k < 0 ? null : f(x, y - dy, k)
    if (c) { g.fillStyle = c; g.fillRect(x, y - dy, 1, 1) }
  }
}
const noise = (x: number, y: number): number => { const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return n - Math.floor(n) }
function galaxy(x: number, y: number, k: number): string {
  if (noise(x, y) > 0.94) return '#ffffff'
  const c = Math.sin(x / 5 + y / 3) + Math.sin(x / 9 - y / 4)
  return c > 1 ? '#d0569e' : c > 0.2 ? '#7a3aa8' : k === 1 ? '#5a4a9a' : k === 2 ? '#1c1440' : '#33226a'
}

function sideOf(px: Px, g: CanvasRenderingContext2D, k: CarSpec, m: Body, p: Paint3, size: [number, number, number], s: Now): void {
  const [c, l, d] = p
  const mods = { ...NO_MODS, ...k.mods }
  const low = m.low ?? 19
  if (!m.bare) { for (let x = 0; x < m.len; x++) { const y = Math.round(heightAt(m.hull, x)); px(x, y, 1, low - y, c); px(x, y, 1, 1, l) } px(1, low - 2, m.len - 2, 2, d) }
  m.under?.(px, p)
  const [a, b] = GLASS[mods.tint]
  for (const pane of m.glass) area(px, pane, a, b)
  const ink = CAR_COLORS[k.color % CAR_COLORS.length].startsWith('#e8e6de') ? '#3f6ea8' : '#ffffff'
  const cover = (f: Cover) => repaint(g, size[0], size[1], size[2], p, f)
  if (k.extra === 'stripes') cover((_, y, q) => (q === 0 && (y === 11 || y === 12) ? l : null))
  if (mods.livery === 'racing') { cover((_, y) => (y === 10 || y === 11 || y === 13 ? ink : null)) }
  else if (mods.livery === 'checker') cover((x, y) => (y >= 10 && y < 16 ? (((x >> 1) + (y >> 1)) % 2 ? '#22242e' : '#ffffff') : null))
  else if (mods.livery === 'bolts') cover((x, y) => { const z = 12 + Math.abs(((x + 2) % 12) - 6) * 0.9 - 3; return y >= z && y < z + 2 ? '#f7d94a' : y >= z + 2 && y < z + 3 ? '#a87c1f' : null })
  else if (mods.livery === 'flames') cover((x, y) => { const end = m.len * [0.62, 0.34, 0.5, 0.22, 0.44, 0.3, 0.55][Math.max(0, y - 9) % 7]; return y < 9 || x < end ? null : x < end + 4 ? (k.color % 9 === 0 ? '#ff9a2e' : '#e5432e') : x < end + 9 ? '#ff9a2e' : '#ffe06a' })
  const peak = Math.min(...m.hull.map((q) => q[1]))
  const paper = pattern(mods.livery, p, ink, peak, 18)
  if (paper) cover(paper)
  else if (mods.livery === 'wood') cover((x, y) => (y < 8 || y > 15 || x < 3 || x > m.len - 7 ? null : y === 8 || y === 15 || x === 3 || x === m.len - 7 ? '#e0bd86' : noise(x >> 3, y) > 0.6 ? '#7a4526' : '#96582f'))
  m.over(px, p, s)
  if (mods.livery === 'roofcheck') for (let x = 0; x < m.len; x++) { const y = Math.round(heightAt(m.hull, x)); if (y <= peak + 2) for (let i = 0; i < 3; i++) px(x, y + i, 1, 1, ((x >> 1) + i) % 2 ? '#22242e' : '#ffffff') }
  if (mods.livery === 'name' && studio) {
    const all = [...studio].map(tiny)
    const w = all.reduce((n, q) => n + q[0].length + 1, 1)
    const x0 = Math.round((m.wheels[0] + m.wheels[1]) / 2 - w / 2)
    px(x0, 8, w, 7, ink === '#ffffff' ? '#f7f3ea' : '#3f6ea8')
    let at = x0 + 1
    for (const q of all) { q.forEach((row, i) => [...row].forEach((dot, j) => { if (dot === '#') px(at + j, 9 + i, 1, 1, ink === '#ffffff' ? '#30303a' : '#ffffff') })); at += q[0].length + 1 }
  }
  const coat = finish(mods, p, 0, (_, y) => y < Math.min(peak + 5, 5) || y >= 13)
  if (coat) cover(coat)
  if (mods.livery === 'galaxy') cover(galaxy)
  if (mods.livery === 'racing') { const x = Math.round(m.len / 2) - 3; disc(px, x, 12, 3, '#ffffff'); px(x, 10, 1, 5, '#22242e'); px(x - 1, 11, 1, 1, '#22242e') }
  if (k.extra === 'flowers') for (const [x, f] of [[14, '#ffd1e0'], [Math.round(m.len * 0.62), '#fff2a8']] as const) { px(x, 11, 3, 1, f); px(x + 1, 10, 1, 3, f); px(x + 1, 11, 1, 1, '#d98a2c') }
  if (k.extra === 'rack' && mods.roof === 'none') { const on = m.hull.filter((q) => q[1] <= peak + 1); const x = Math.max(4, on[0][0]); const w = Math.min(18, on[on.length - 1][0] - x); px(x, peak - 2, w, 1, '#6b6f7c'); px(x + 1, peak - 1, 1, 1, '#6b6f7c'); px(x + w - 2, peak - 1, 1, 1, '#6b6f7c'); px(x + 1, peak - 5, Math.min(7, w - 2), 3, '#8f5330'); px(x + 1, peak - 5, Math.min(7, w - 2), 1, '#cf8f54') }
  if (mods.roof !== 'none') { const on = Array.from({ length: m.len }, (_, x) => x).filter((x) => heightAt(m.hull, x) <= peak + 1.4); loadSide(px, mods.roof, Math.round((on[0] + on[on.length - 1]) / 2), peak, on.length) }
  if (mods.mirror !== 'none' && m.glass.length) { const top = m.glass.flat().reduce((a, q) => (q[1] < a[1] || (q[1] === a[1] && q[0] > a[0]) ? q : a)); hang(px, mods.mirror, top[0] - 1, top[1] + 1) } else if (mods.mirror !== 'none') hang(px, mods.mirror, s.closed ? 21 : 22, 3)
  if (mods.lights !== 'warm') {
    // Its lamps are the bright spots at the nose.
    const [w, h, dy] = size
    const q = g.getImageData(0, 0, w, h).data
    const spots: P[] = []
    for (let y = 0; y < h; y++) for (let x = m.len - 9; x < w; x++) { const i = (y * w + x) * 4; if (['255,242,168', '216,240,122', '234,255,255'].includes(`${q[i]},${q[i + 1]},${q[i + 2]}`)) spots.push([x, y - dy]) }
    if (!spots.length) spots.push([m.len - 4, 10], [m.len - 3, 10])
    if (mods.lights === 'lashes') { const x = Math.round((Math.min(...spots.map((q) => q[0])) + Math.max(...spots.map((q) => q[0]))) / 2); const y = Math.min(...spots.map((q) => q[1])); for (const i of [-2, 0, 2]) px(x + i, y - 3 + (i < 0 ? 1 : 0), 1, 2, LASH); px(x - 2, y - 1, 5, 1, LASH) } else for (const [x, y] of spots) px(x, y, 1, 1, BEAM[mods.lights][0])
  }
  for (const [i, x] of m.wheels.entries()) { if (!m.bare) px(x - 5, 14, 10, low - 14, d); wheel(px, x, mods.wheels, c); if (m.spat && !i) { px(x - 5, 13, 10, 5, c); px(x - 5, 17, 10, 1, l); if (mods.finish === 'twotone') px(x - 5, 13, 10, 4, CAR_COLORS[mods.second % CAR_COLORS.length].split(' ')[0]) } }
  const back = Math.round(heightAt(m.hull, 3))
  if (mods.spoiler === 'lip') { px(0, back - 1, 6, 1, DARK); px(0, back - 2, 3, 1, DARK) }
  if (mods.spoiler === 'wing') { px(2, back - 3, 1, 3, DARK); px(5, back - 3, 1, 4, DARK); px(0, back - 5, 9, 2, c); px(0, back - 5, 9, 1, l); px(0, back - 6, 1, 4, d) }
}

function lamps(px: Px, kind: Lamp, w: number, y: number, front: boolean, light: CarMods['lights']): void {
  const [c, hi] = front ? BEAM[light] : [TAIL, '#ff9a8a']
  const both = (f: (x: (n: number, wide: number) => number) => void) => { f((n) => 1 + n); f((n, wide) => w + 1 - n - wide) }
  both((x) => {
    if (kind === 'round') { px(x(1, 4), y + 2, 4, 4, c); px(x(2, 2), y + 1, 2, 6, c); px(x(0, 6), y + 3, 6, 2, c); px(x(2, 2), y + 2, 2, 1, hi) }
    else if (kind === 'square') { px(x(1, 5), y + 2, 5, 3, c); px(x(1, 5), y + 2, 5, 1, hi) }
    else if (kind === 'twin') { px(x(1, 3), y + 2, 3, 3, c); px(x(5, 3), y + 2, 3, 3, c); px(x(1, 3), y + 2, 3, 1, hi); px(x(5, 3), y + 2, 3, 1, hi) }
    else if (kind === 'tall') { px(x(1, 3), y + 1, 3, 6, c); px(x(1, 3), y + 1, 3, 1, hi); px(x(1, 3), y + 5, 3, 1, front ? hi : '#ffb35c') }
    else if (kind === 'slit') { px(x(1, 6), y + 2, 6, 1, c); px(x(1, 2), y + 3, 2, 2, c) }
    else if (kind === 'close') { px(x(5, 4), y + 2, 4, 4, c); px(x(6, 2), y + 1, 2, 6, c); px(x(6, 2), y + 2, 2, 1, hi) }
    else if (kind === 'dots') for (const [i, at] of [1, 4, 7].entries()) { px(x(at, 2), y + 2, 2, 2, c); if (!i) px(x(at, 2), y + 2, 2, 1, hi) }
    else if (kind === 'eyes' && light !== 'warm' && light !== 'lashes') { px(x(1, 6), y + 1, 6, 3, c); px(x(2, 4), y, 4, 1, hi); px(x(3, 1), y, 1, 4, DARK) }
    else if (kind === 'eyes') { px(x(1, 6), y + 1, 6, 3, '#d8f07a'); px(x(2, 4), y, 4, 1, '#d8f07a'); px(x(3, 1), y, 1, 4, DARK) }
    else if (kind === 'fins') { px(x(0, 3), y - 1, 3, 6, c); px(x(0, 3), y - 2, 3, 1, hi); px(x(1, 1), y + 1, 1, 2, '#ffb35c') }
    else if (kind === 'y') { px(x(1, 2), y + 1, 2, 1, c); px(x(1, 2), y + 4, 2, 1, c); px(x(2, 2), y + 2, 2, 2, c); px(x(4, 3), y + 2, 3, 1, c) }
  })
  if (kind === 'bar') { px(2, y + 2, w - 2, 1, front ? (light === 'yellow' ? c : '#ffffff') : '#ff3a30'); px(2, y + 3, 3, 1, c); px(w - 2, y + 3, 3, 1, c) }
  if (front && light === 'lashes') { const [a, b] = kind === 'close' ? [5, 8] : [1, 6]; both((x) => { px(x(a, b - a + 1), y + 1, b - a + 1, 1, LASH); for (const i of [a - 1, a + 2, a + 5]) px(x(i, 1), y - (i === a + 2 ? 2 : 1), 1, 2, LASH) }) }
}

function endOf(px: Px, g: CanvasRenderingContext2D, k: CarSpec, m: Body, p: Paint3, front: boolean, size: [number, number, number], s: Now): void {
  const [c, l, d] = p
  const mods = { ...NO_MODS, ...k.mods }
  const e = m.ends
  const w = m.wide
  const face = 38 - e.face
  const deck = face - (front ? e.hood : e.boot)
  const win = deck - e.win
  const roof = win - e.roof
  const far = roof - 3
  const top = far - Math.round((front ? e.boot : e.hood) * 0.8)
  const q: Geo = { w, top, far, roof, win, deck, face, inset: e.inset, front }
  // One wheel in front: far away and out of sight, or in the middle.
  const axles = [Math.max(top + 3, 4), 26].filter((_, i) => !m.tri || front !== !!i)
  for (const y of axles) { px(0, y, 2, 8, TYRE); px(w, y, 2, 8, TYRE) }
  if (!m.tri || !front) { px(0, 36, 4, 4, TYRE); px(w - 2, 36, 4, 4, TYRE) }
  if (mods.wheels !== 'steel') { const r = { sport: '#e8ecf4', chrome: '#ffffff', gold: '#f6c945', white: '#fdfbf2', spokes: '#8a94a4', retro: '#c3ccd8', rings: RING }[mods.wheels]; for (const x of [0, w + 1]) for (const y of axles) px(x, y + 2, 1, 3, r) }
  const x0 = 1 + e.inset
  const cw = w - e.inset * 2
  if (m.bare) { m.end?.(px, p, q, s) } else {
  // The body, narrower at the far end
  px(3, top, w - 4, 2, l); px(2, top + 1, w - 2, 3, c); px(1, top + 3, w, face - top - 3, c); px(1, top + 3, 1, face - top - 3, l); px(w, top + 3, 1, face - top - 3, d)
  // The cabin stands on it
  const [a, b] = GLASS[mods.tint]
  if (e.inset) px(x0, roof, cw, deck - roof + 1, d)
  px(x0 + 1, far, cw - 2, 3, a)
  px(x0, roof, cw, win - roof, c); px(x0, roof, cw, 1, l); px(x0, roof, 1, win - roof, l); px(x0 + cw - 1, roof, 1, win - roof, d)
  px(x0 + 1, win, cw - 2, e.win, a); px(x0 + 1, win, cw - 2, 1, b); px(x0 + 3, win + 2, 2, 2, b)
  px(1, deck, w, 1, l)
  px(1, face, w, 9, c); px(1, face, w, 1, l); px(1, 35, w, 3, d); px(3, 37, w - 4, 1, DARK)
  }
  const ink = CAR_COLORS[k.color % CAR_COLORS.length].startsWith('#e8e6de') ? '#3f6ea8' : '#ffffff'
  const mid = (w + 1) / 2
  const cover = (f: Cover) => repaint(g, size[0], size[1], size[2], p, f)
  if (k.extra === 'stripes') cover((x, y, n) => (n === 0 && y < face + 1 && Math.abs(x - mid) > 3 && Math.abs(x - mid) < 6 ? l : null))
  if (mods.livery === 'racing') cover((x, y) => (y < face + 2 && Math.abs(x - mid) > 1 && Math.abs(x - mid) < 5 ? ink : null))
  else if (mods.livery === 'checker') cover((x, y) => ((y >= roof && y < win) || (y >= face && y < face + 2) ? (((x >> 1) + (y >> 1)) % 2 ? '#22242e' : '#ffffff') : null))
  else if (mods.livery === 'bolts') cover((x, y) => { const z = mid - 2 + (Math.floor((y + 40) / 5) % 2 ? 1 : -1) * (((y + 40) % 5) - 2); return y < face && x >= z && x < z + 4 ? '#f7d94a' : null })
  else if (mods.livery === 'flames') cover((x, y) => { const h = [4, 9, 6, 11, 5, 8][Math.floor(x / 2) % 6]; const y1 = front ? face + 3 - y : y - top; return y1 < 0 || y1 > h || (!front && y > far) ? null : y1 > h - 2 ? (k.color % 9 === 0 ? '#ff9a2e' : '#e5432e') : y1 > h - 5 ? '#ff9a2e' : '#ffe06a' })
  const paper = pattern(mods.livery, p, ink, top, 38)
  if (paper) cover(paper)
  else if (mods.livery === 'wood') cover((x, y) => ((x <= 2 || x >= w - 1) && y > top + 4 ? '#96582f' : !front && y > face && y < face + 7 ? (y === face + 1 || y === face + 6 ? '#e0bd86' : '#96582f') : null))
  if (m.bare) { /* It has drawn itself. */ } else if (front) { px(9, face + 3, w - 16, 2, DARK) } else { px(9, face + 3, w - 16, 3, '#f7f3ea'); px(11, face + 4, w - 20, 1, '#5b6070') }
  if (!m.bare) m.end?.(px, p, q, s)
  if (mods.livery === 'roofcheck') for (let y = roof; y < win; y++) for (let x = x0; x < x0 + cw; x++) px(x, y, 1, 1, ((x - x0) >> 1) + ((y - roof) >> 1) & 1 ? '#22242e' : '#ffffff')
  const coat = finish(mods, p, front ? 2 : 1, (_, y) => (y >= roof && y < deck) || y >= face + 5)
  if (coat) cover(coat)
  if (mods.livery === 'galaxy') cover(galaxy)
  lamps(px, front ? e.lamp : e.tail, w, face, front, mods.lights)
  if (mods.plate) plate(px, mid, 33, mods.plate)
  // The windscreen is near when the front is, and seen through the car from behind.
  if (mods.mirror !== 'none' && !m.bare) { if (front) hang(px, mods.mirror, Math.round(mid) - 1, win + 1); else px(Math.round(mid) - 1, far + 1, 2, 2, { dice: '#ff5b6a', tree: '#2f8f4a', duck: '#ffd93a', disco: '#e8f0fa' }[mods.mirror]) }
  if (mods.roof !== 'none') loadEnd(px, mods.roof, mid, roof + 1, win, cw, front)
  if (k.extra === 'rack' && mods.roof === 'none') { px(5, roof + 1, w - 8, 5, '#8f5330'); px(5, roof + 1, w - 8, 1, '#cf8f54'); px(4, roof + 1, 1, 7, '#6b6f7c'); px(w - 3, roof + 1, 1, 7, '#6b6f7c') }
  if (k.extra === 'flowers') for (const [x, y] of [[6, roof + 1], [w - 8, top + 3]]) { px(x, y + 1, 3, 1, '#ffd1e0'); px(x + 1, y, 1, 3, '#ffd1e0'); px(x + 1, y + 1, 1, 1, '#d98a2c') }
  if (mods.spoiler !== 'none') {
    // At the back, which is far away when the front is near; on the roof when there's no boot.
    const y = front ? top : e.boot < 2 ? win : face
    if (mods.spoiler === 'lip') px(3, y - 1, w - 4, 2, DARK)
    else { px(5, y - 3, 2, 4, DARK); px(w - 5, y - 3, 2, 4, DARK); px(0, y - 5, w + 2, 3, c); px(0, y - 5, w + 2, 1, l); px(0, y - 5, 1, 4, d); px(w + 1, y - 5, 1, 4, d) }
  }
}

/** Room above and beside a model for wings and racks. */
const HEAD = 14
const cache = new Map<string, HTMLCanvasElement>()
function sprite(k: CarSpec, way: Way, now: Now): HTMLCanvasElement {
  const m = MODELS[k.model ?? '']
  const mods = { ...NO_MODS, ...k.mods }
  // Only an open car looks different with somebody in it, or in the rain.
  const open = k.model === 'sunday' || k.model === 'lunar'
  const s: Now = { closed: k.model === 'sunday' && now.closed, driven: open && now.driven }
  const { underglow: _light, electric: _motor, ...seen } = mods
  const key = `${m ? k.model : k.kind} ${k.color} ${k.extra} ${way} ${m ? Object.values(seen).join('|') : ''} ${s.closed} ${s.driven} ${doorName(k)}`
  let c = cache.get(key)
  if (!c) {
    if (cache.size > 400) cache.clear()
    const p = CAR_COLORS[k.color % CAR_COLORS.length].split(' ') as Paint3
    if (m) {
      const own = paintOf(m.paint?.(p) ?? p, mods)
      const [w, h] = way === 'side' ? [m.len, 22 + HEAD] : [m.wide + 2, 40 + HEAD]
      c = outline(paint(w, h, (px, g) => {
        g.translate(0, HEAD)
        if (way === 'side') sideOf(px, g, k, m, own, [w, h, HEAD], s)
        else endOf(px, g, k, m, own, way === 'down', [w, h, HEAD], s)
      }), LINE)
    } else {
      const f = SHAPES[k.kind]
      c = way === 'side'
        ? outline(paint(f.len, 28, (px, g) => { g.translate(0, 6); sideView(px, k, p[0], p[1], p[2]) }), LINE)
        : outline(paint(f.wide + 2, 45, (px, g) => { g.translate(0, 5); endView(px, k, p[0], p[1], p[2], way === 'down') }), LINE)
    }
    cache.set(key, c)
  }
  return c
}

/** How dark it is outside, looked up now and then. */
let night = { at: 0, dark: 0 }
function darkNow(): number {
  const now = Date.now()
  if (Math.abs(now - night.at) > 20_000) night = { at: now, dark: darkness(new Date(now)) }
  return night.dark
}

/**
 * The light under a car. `drawCar` draws it too; when the night is laid over the picture afterwards,
 * draw it once more on top of that, so it really glows. 0 to 1: how strong.
 */
export function drawUnderglow(g: CanvasRenderingContext2D, x: number, y: number, dir: Dir, k: CarSpec, strength = 1): void {
  const c = k.mods?.underglow
  if (!c || strength <= 0) return
  const long = dir === 'left' || dir === 'right'
  const [w, h] = long ? [carLength(k) / 2, 3] : [(MODELS[k.model ?? '']?.wide ?? SHAPES[k.kind].wide) / 2, 21]
  const cy = y - (long ? 0 : 19)
  g.save()
  g.fillStyle = c
  for (let i = 6; i >= 0; i--) {
    g.globalAlpha = Math.min(1, strength * (i > 4 ? 0.1 : i > 2 ? 0.16 : i > 0 ? 0.24 : 0.4))
    g.fillRect(Math.round(x - w - i), Math.round(cy - h - i * 0.6 + 1), Math.round(w * 2 + i * 2), Math.round(h * 2 + i * 1.2))
  }
  g.restore()
}

/** Whether something about a car shines at night besides its lamps. */
export const glows = (k: CarSpec): boolean => !!k.mods?.underglow || k.mods?.wheels === 'rings' || k.mods?.roof === 'taxi' || k.model === 'noodle' || k.model === 'glider'

/** What shines about a car itself: light rings, a taxi sign, the kitchen of the noodle truck. Drawn over the night. */
export function drawCarLights(g: CanvasRenderingContext2D, x: number, y: number, dir: Dir, k: CarSpec, strength = 1): void {
  const m = MODELS[k.model ?? '']
  if (!m || strength <= 0) return
  const long = dir === 'left' || dir === 'right'
  const side = dir === 'left' ? -1 : 1
  x = Math.round(x); y = Math.round(y)
  g.save()
  /** In the sprite's own places: (0, 0) is its left edge 22 (or 40) above the road. */
  const dot = (sx: number, sy: number, w: number, h: number, c: string, a: number) => {
    const left = long ? (side > 0 ? x - ((m.len + 2) >> 1) + 1 + sx : x + ((m.len + 2) >> 1) - 1 - sx - w) : x - ((m.wide + 4) >> 1) + 1 + sx
    g.globalAlpha = Math.min(1, strength * a); g.fillStyle = c
    g.fillRect(Math.round(left), Math.round(y + 1 - (long ? 22 : 40) + sy), w, h)
  }
  if (k.mods?.wheels === 'rings') {
    if (long) for (const [i, cx] of m.wheels.entries()) { if (m.spat && !i) continue; dot(cx - 5, 12, 10, 12, RING, 0.09); dot(cx - 6, 13, 12, 10, RING, 0.09); dot(cx - 2, 15, 4, 1, RING, 1); dot(cx - 2, 20, 4, 1, RING, 1); dot(cx - 3, 16, 1, 4, RING, 1); dot(cx + 2, 16, 1, 4, RING, 1) }
    else for (const sx of [0, m.wide + 1]) for (const sy of m.tri ? [dir === 'up' ? 28 : 6] : [6, 28]) { dot(sx - 1, sy - 1, 3, 5, RING, 0.3); dot(sx, sy, 1, 3, RING, 1) }
  }
  if (k.mods?.roof === 'taxi') {
    if (long) { const peak = Math.min(...m.hull.map((q) => q[1])); const on = Array.from({ length: m.len }, (_, i) => i).filter((i) => heightAt(m.hull, i) <= peak + 1.4); const at = Math.round((on[0] + on[on.length - 1]) / 2); dot(at - 6, peak - 7, 12, 8, '#ffd24a', 0.1); dot(at - 7, peak - 6, 14, 6, '#ffd24a', 0.1); dot(at - 5, peak - 5, 10, 4, '#ffe48a', 0.7) } else { const e = m.ends; const win = 38 - e.face - (dir === 'down' ? e.hood : e.boot) - e.win; const at = win - e.roof + 1 + ((e.roof - 1) >> 1) - 3; const mid = (m.wide + 1) / 2; dot(mid - 7, at - 2, 14, 10, '#ffd24a', 0.1); dot(mid - 8, at - 1, 16, 8, '#ffd24a', 0.1); dot(mid - 6, at, 12, 5, '#ffe48a', 0.7) }
  }
  if (k.model === 'noodle' && long) { dot(5, -1, 22, 8, '#ffb84a', 0.42); dot(3, 8, 26, 5, '#ffb84a', 0.14) }
  if (k.model === 'glider') { if (long) dot(14, 13, 31, 1, '#8ff0e0', 0.9); else dot(2, 36, m.wide - 2, 1, '#8ff0e0', 0.9) }
  g.restore()
}

/** A car with its wheels on (x, y): x is its middle, y the lowest point. `wet`: it rains or snows. */
export function drawCar(g: CanvasRenderingContext2D, x: number, y: number, dir: Dir, k: CarSpec, moving = false, t = 0, wet = false): void {
  const c = sprite(k, dir === 'up' ? 'up' : dir === 'down' ? 'down' : 'side', { closed: wet, driven: moving })
  x = Math.round(x)
  y = Math.round(y)
  const long = dir === 'left' || dir === 'right'
  g.fillStyle = 'rgba(20,14,30,0.3)'
  // A short car has a short shadow.
  const e = long ? undefined : MODELS[k.model ?? '']?.ends
  const cut = e ? Math.max(0, 33 - e.face - e.win - e.roof - e.hood - e.boot) : 0
  g.fillRect(x - (c.width >> 1) + 1, y - (long ? 4 : 40 - cut), c.width - 1, long ? 6 : 42 - cut)
  if (k.mods?.underglow) drawUnderglow(g, x, y, dir, k, 0.45 + 0.55 * darkNow())
  const bump = moving && Math.floor(t * 12) % 4 === 0 ? 1 : 0
  if (dir === 'left') {
    g.save()
    g.translate(x, 0)
    g.scale(-1, 1)
    g.drawImage(c, -(c.width >> 1), y - c.height + 2 - bump)
    g.restore()
  } else g.drawImage(c, x - (c.width >> 1), y - c.height + 2 - bump)
}

/** How long a car is on screen, for its lights and for people getting in. */
export const carLength = (k: CarSpec): number => MODELS[k.model ?? '']?.len ?? SHAPES[k.kind].len

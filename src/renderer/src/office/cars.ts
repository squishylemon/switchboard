/** Everybody's car: six kinds, nine colours, seen from the side, from behind and from the front. */
import type { CarKind, CarSpec } from '../../../shared/office'
import { outline, paint, type Dir, type Px } from '../room/art'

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

const cache = new Map<string, HTMLCanvasElement>()
function sprite(k: CarSpec, way: Way): HTMLCanvasElement {
  const key = `${k.kind}${k.color}${k.extra}${way}`
  let c = cache.get(key)
  if (!c) {
    const [a, l, d] = CAR_COLORS[k.color % CAR_COLORS.length].split(' ')
    const s = SHAPES[k.kind]
    c = way === 'side'
      ? outline(paint(s.len, 28, (px, g) => { g.translate(0, 6); sideView(px, k, a, l, d) }), LINE)
      : outline(paint(s.wide + 2, 45, (px, g) => { g.translate(0, 5); endView(px, k, a, l, d, way === 'down') }), LINE)
    cache.set(key, c)
  }
  return c
}

/** A car with its wheels on (x, y): x is its middle, y the lowest point. */
export function drawCar(g: CanvasRenderingContext2D, x: number, y: number, dir: Dir, k: CarSpec, moving = false, t = 0): void {
  const c = sprite(k, dir === 'up' ? 'up' : dir === 'down' ? 'down' : 'side')
  x = Math.round(x)
  y = Math.round(y)
  const long = dir === 'left' || dir === 'right'
  g.fillStyle = 'rgba(20,14,30,0.3)'
  g.fillRect(x - (c.width >> 1) + 1, y - (long ? 4 : 40), c.width - 1, long ? 6 : 42)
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
export const carLength = (k: CarSpec): number => SHAPES[k.kind].len

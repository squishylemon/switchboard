/**
 * The car park's look: nine surfaces, four kinds of markings in eight colours, and what comes with its levels.
 *
 *   paintLot(px, lot)                      on the ground, over the plain car park makeGround has painted (at the world's origin)
 *   addLot(g, list, lot, t, still)         the arch over the way in and the turntable, among what stands around
 *   drawLotGlow(g, lot, dark)              after drawNight: lights in the kerb
 *   drawPlug(g, charger, car, t, still)    the cable from a charging point to a car in the space below it
 *   drawBayName(g, space, name, paint)     who has a space, on the ground at its foot
 */
import { LOT_PAINTS, NO_LOT, SHOWROOM, spacesOf, TURNTABLE, type Lot, type Marking, type Surface } from '../../../shared/plot'
import { modelOf, type CarSpec } from '../../../shared/office'
import { C, outline, paint, type Dir, type Px } from '../room/art'
import { drawText, fit, fontText, textWidth } from '../room/font'
import { drawCar } from './cars'
import { oval } from './furniture'
import { DOOR, LOT, OUT, RAMP_IN, RAMP_OUT, T } from './world'

type G = CanvasRenderingContext2D
const X = LOT.x
const Y = OUT.park
const W = LOT.w
const H = OUT.hedge - OUT.park

const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647

/** Rows of stones, every other one shifted by half. */
function stones(px: Px, w: number, h: number, tones: string[], gap: string, light: string): void {
  const rnd = dice(41)
  px(X, Y, W, H, gap)
  for (let j = 0; j * h < H; j++) for (let x = X - (j % 2 ? w >> 1 : 0); x < X + W; x += w) {
    const a = Math.max(X, x)
    const b = Math.min(X + W, x + w - 1)
    const y = Y + j * h
    const deep = Math.min(h - 1, Y + H - y)
    if (b <= a) continue
    px(a, y, b - a, deep, tones[Math.floor(rnd() * tones.length)])
    px(a, y, b - a, 1, light)
  }
}
/** One colour with grains of a lighter and a darker one. */
function grains(px: Px, c: string, light: string, dark: string, every: number, size = 2): void {
  const rnd = dice(77)
  px(X, Y, W, H, c)
  for (let i = 0; i < (W * H) / every; i++) px(X + Math.floor(rnd() * (W - size)), Y + Math.floor(rnd() * H), 1 + Math.floor(rnd() * size), 1, i % 2 ? light : dark)
}

const SURFACE: Record<Exclude<Surface, 'tarmac'>, (px: Px) => void> = {
  gravel: (px) => { grains(px, '#b3a890', '#d2c9b2', '#8f8570', 9); grains2(px, '#7d7462', 60) },
  concrete: (px) => {
    grains(px, '#a4a7ac', '#b2b5ba', '#969a9f', 40)
    for (let x = X + 40; x < X + W; x += 64) { px(x, Y, 1, H, '#7f8389'); px(x + 1, Y, 1, H, '#bcbfc3') }
    px(X, OUT.lane - 1, W, 1, '#7f8389'); px(X, OUT.lane, W, 1, '#bcbfc3')
  },
  redtarmac: (px) => grains(px, '#9c5148', '#ad6157', '#86423b', 45),
  paving: (px) => stones(px, 14, 10, ['#b9b2a2', '#b1a998', '#c2bbab', '#aaa392'], '#8d8676', '#cdc7b8'),
  grassgrid: (px) => {
    // Stone lattice with grass in its holes; the lane is stone
    px(X, Y, W, H, '#a5a598')
    for (let y = Y; y < OUT.lane; y += 8) for (let x = X; x < X + W; x += 8) { px(x + 1, y + 1, 6, 6, '#6fa050'); px(x + 2, y + 2, 2, 1, '#98cc70'); px(x + 1, y + 6, 6, 1, '#5f9440'); px(x, y, 8, 1, '#bdbdb0') }
    for (let y = OUT.lane; y < Y + H; y += 8) for (let x = X; x < X + W; x += 16) { px(x + ((y >> 3) % 2) * 8, y, 1, 8, '#878779'); px(x, y, 16, 1, '#bdbdb0') }
  },
  brick: (px) => stones(px, 10, 5, ['#ad6048', '#a35640', '#b96b50', '#9a4f3c'], '#7c4234', '#c47c60'),
  pixeltiles: (px) => {
    const tones = ['#5a6fd6', '#4c5fc0', '#7487e4', '#3f4fa6', '#8fd3f0']
    const rnd = dice(9)
    for (let y = Y; y < Y + H; y += 8) for (let x = X; x < X + W; x += 8) { const c = tones[Math.floor(rnd() * (rnd() < 0.12 ? 5 : 4))]; px(x, y, 8, 8, c); px(x, y, 8, 1, 'rgba(255,255,255,0.22)'); px(x, y + 7, 8, 1, 'rgba(20,20,60,0.3)'); px(x + 7, y, 1, 8, 'rgba(20,20,60,0.2)') }
  },
  marble: (px) => {
    const rnd = dice(23)
    for (let y = Y, j = 0; y < Y + H; y += 16, j++) for (let x = X, i = 0; x < X + W; x += 16, i++) {
      const w = Math.min(16, X + W - x)
      px(x, y, w, 16, (i + j) % 2 ? '#ece8e2' : '#ddd7ce')
      for (let k = 0, a = Math.floor(rnd() * 10); k < 9 && a + k < w; k++) if (rnd() < 0.7) px(x + a + k, y + 3 + k, 1, 1, '#b9b2aa')
      px(x, y, w, 1, '#ffffff'); px(x, y + 15, w, 1, '#c4bdb2'); if (w === 16) px(x + 15, y, 1, 16, '#cfc8be')
    }
  }
}
function grains2(px: Px, c: string, every: number): void {
  const rnd = dice(5)
  for (let i = 0; i < (W * H) / every; i++) { const x = X + Math.floor(rnd() * (W - 3)); const y = Y + Math.floor(rnd() * (H - 2)); px(x, y, 2, 2, c); px(x, y, 1, 1, '#e4dcc8') }
}

/** On bright ground, a dark edge keeps the markings in sight. */
const BRIGHT: Surface[] = ['gravel', 'concrete', 'paving', 'marble', 'grassgrid']

function mark(px: Px, x: number, kind: Marking, c: string, shade: string | null): void {
  const y = Y + 2
  const bar = (a: number, b: number, w: number, h: number) => { if (shade) px(a + 1, b + 1, w, h, shade); px(a, b, w, h, c) }
  const [l, r] = [x - 16, x + 15]
  if (kind === 'lines') { bar(l, y, 2, 44); bar(r, y, 2, 44) }
  if (kind === 'dashes') for (let i = 0; i < 44; i += 12) { bar(l, y + i, 2, 7); bar(r, y + i, 2, 7) }
  if (kind === 'boxes') { bar(l, y, 2, 44); bar(r, y, 2, 44); bar(l, y, 32, 2); bar(l, y + 42, 32, 2) }
  if (kind === 'corners') for (const a of [y, y + 36]) { bar(l, a, 2, 8); bar(r, a, 2, 8); const b = a === y ? y : y + 42; bar(l, b, 8, 2); bar(r - 6, b, 8, 2) }
}

export function paintLot(px: Px, lot: Lot = NO_LOT): void {
  const plain = lot.surface === 'tarmac'
  const c = LOT_PAINTS[lot.paint]?.color ?? LOT_PAINTS[0].color
  if (!plain || lot.marking !== 'lines' || lot.paint || lot.level >= SHOWROOM) {
    if (plain) grains(px, '#6b6d78', '#72747f', '#61636d', 90)
    else SURFACE[lot.surface as Exclude<Surface, 'tarmac'>]?.(px)
    const shade = BRIGHT.includes(lot.surface) ? 'rgba(40,35,30,0.45)' : null
    for (const x of spacesOf(lot.level)) mark(px, x, lot.marking, c, shade)
    const white = BRIGHT.includes(lot.surface) ? 'rgba(70,72,82,0.75)' : 'rgba(255,255,255,0.75)'
    for (let i = 0; i < 7; i++) px(DOOR.x - 28 + i * 8, Y + 4, 5, 40, white)
    const arrow = BRIGHT.includes(lot.surface) ? 'rgba(70,72,82,0.5)' : 'rgba(255,255,255,0.45)'
    for (const x of [DOOR.x - 190, DOOR.x + 170]) { px(x, OUT.lane + 15, 14, 2, arrow); for (let i = 0; i < 4; i++) px(x + 14 + i, OUT.lane + 12 + i, 1, 8 - i * 2, arrow) }
  }
  if (lot.level < 1) return
  // Clean kerbs all round, stone by stone, except where cars come and go
  const kerb = (x: number, y: number, w: number, h: number) => { px(x, y, w, h, '#d9d4c8'); if (w > h) { px(x, y, w, 1, '#f2eee4'); for (let i = x + 11; i < x + w; i += 12) px(i, y, 1, h, '#a39c8d') } else { px(x, y, 1, h, '#f2eee4'); for (let j = y + 11; j < y + h; j += 12) px(x, j, w, 1, '#a39c8d') } }
  kerb(X - 3, Y - 3, W + 6, 3)
  kerb(X - 3, Y, 3, H)
  kerb(X + W, Y, 3, H)
  let from = X - 3
  for (const r of [RAMP_IN, RAMP_OUT, X + W + 27]) { const to = Math.min(X + W + 3, r - 24); if (to > from) kerb(from, OUT.hedge - 1, to - from, 3); from = r + 24 }
  // A green island at each end
  for (const x of [X + 1, X + W - 22]) {
    px(x, Y + 1, 21, 45, '#8f8778'); px(x, Y + 1, 21, 44, '#d9d4c8'); px(x + 1, Y + 2, 19, 41, '#6fa050')
    for (let i = 0; i < 26; i++) px(x + 2 + ((i * 7) % 17), Y + 4 + ((i * 11) % 38), 1, 2, i % 2 ? '#98cc70' : '#5f9440')
    for (const [y, f] of [[Y + 5, '#f7a9c6'], [Y + 19, '#f7d94a'], [Y + 32, '#fff6dc']] as const) {
      px(x + 3, y, 15, 10, C.line); px(x + 4, y + 1, 13, 8, '#4f8f4a'); px(x + 5, y + 1, 10, 1, '#93cc7c'); px(x + 4, y + 8, 13, 1, '#336b38')
      for (const [a, b] of [[6, 3], [11, 2], [14, 5], [8, 6]]) { px(x + a, y + b, 2, 2, f); px(x + a, y + b, 1, 1, '#ffffff') }
    }
  }
  if (lot.level < SHOWROOM) return
  // A floor so clean that the light lies on it in streaks
  for (let x = X + 24; x < X + W - 60; x += 58) for (let j = 0; j < H - 4; j++) { const a = x + 34 - (j >> 1); px(a, Y + 2 + j, 9, 1, 'rgba(255,255,255,0.13)'); px(a + 13, Y + 2 + j, 3, 1, 'rgba(255,255,255,0.10)') }
}

/** Where the turntable is: its middle. */
const TURN = { x: ((TURNTABLE[0] + TURNTABLE[1]) / 2) * T, y: Y + 27 }
let discArt: HTMLCanvasElement | null = null
const disc = (): HTMLCanvasElement => (discArt ??= paint(62, 48, (px) => {
  oval(px, 31, 25, 30, 22, '#2b2d36'); oval(px, 31, 23, 30, 22, '#8f949e'); oval(px, 31, 22, 29, 21, '#d5dae0'); oval(px, 31, 22, 25, 18, '#aab1ba'); oval(px, 31, 22, 24, 17, '#e4e8ec')
  for (const [x, y] of [[31, 2], [31, 41], [3, 21], [57, 21], [11, 8], [50, 8], [11, 35], [50, 35]]) { px(x, y, 2, 2, '#f0c75e'); px(x, y, 1, 1, '#fff2c4') }
}))
let archArt: HTMLCanvasElement | null = null
/** Over the way in: wide enough for the ramp, high enough for a van. */
const arch = (): HTMLCanvasElement => (archArt ??= outline(paint(66, 78, (px) => {
  for (const x of [0, 58]) { px(x, 14, 8, 64, '#4a5a78'); px(x, 14, 2, 64, '#7088b0'); px(x + 6, 14, 2, 64, '#33405a'); px(x - 0, 72, 8, 6, '#33405a'); px(x + 2, 40, 4, 2, '#f0c75e') }
  px(0, 0, 66, 18, '#4a5a78'); px(0, 0, 66, 2, '#7088b0'); px(0, 16, 66, 2, '#33405a'); px(4, 4, 58, 10, '#f3efe2')
})))

/** Where the lights in the kerb are. */
const KERB_LIGHTS: number[] = Array.from({ length: 26 }, (_, i) => X + 8 + i * 32).filter((x) => Math.abs(x - DOOR.x) > 28)
const FACING: Dir[] = ['left', 'up', 'right', 'down']

export function addLot(g: G, list: { z: number; draw: () => void }[], lot: Lot | undefined, t: number, still: boolean): void {
  if (!lot || lot.level < 2) return
  list.push({ z: OUT.hedge + 14, draw: () => {
    const img = arch()
    g.drawImage(img, RAMP_IN - (img.width >> 1), OUT.hedge + 15 - img.height)
    drawText(g, 'PARKING', RAMP_IN - (textWidth('PARKING') >> 1) + 4, OUT.hedge + 15 - img.height + 7, '#33405a')
  } })
  if (lot.level < SHOWROOM) return
  g.drawImage(disc(), TURN.x - 31, TURN.y - 23)
  if (!lot.show) return
  const spec: CarSpec = { ...lot.show, kind: modelOf({ ...lot.show, kind: 'hatch', extra: 'none' }).kind, extra: 'none' }
  // It turns a quarter at a time.
  const dir = still ? 'left' : FACING[Math.floor(t / 3) % 4]
  const long = dir === 'left' || dir === 'right'
  list.push({ z: TURN.y + 14, draw: () => drawCar(g, TURN.x, TURN.y + (long ? 9 : 18), dir, spec, false, t) })
}

export function drawLotGlow(g: G, lot: Lot | undefined, dark: number): void {
  if (!lot || lot.level < 2 || dark <= 0) return
  g.save()
  for (const x of KERB_LIGHTS) {
    g.globalAlpha = dark * 0.25
    g.fillStyle = '#ffe9a8'
    g.fillRect(x - 5, Y - 5, 12, 7)
    g.globalAlpha = dark
    g.fillStyle = '#fff6dc'
    g.fillRect(x, Y - 3, 2, 2)
  }
  g.restore()
}

/** `x`, `y`: the front edge of the charging point, in the middle. */
export function drawPlug(g: G, x: number, y: number, car: { x: number; y: number }, t: number, still: boolean): void {
  const r = (a: number, b: number, w: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(Math.round(a), Math.round(b), w, h) }
  const [tx, ty] = [car.x + 5, car.y - 36]
  // It hangs through between the two.
  for (let i = 0; i <= 10; i++) { const k = i / 10; r(x + (tx - x) * k, y - 8 + (ty - y + 8) * k + Math.sin(k * Math.PI) * 5, 2, 2, C.line) }
  r(tx - 1, ty - 1, 4, 4, C.line)
  r(tx, ty, 2, 2, still || Math.floor(t / 1.2) % 2 ? '#7cf08a' : '#2f9a4a')
}

export function drawBayName(g: G, space: number, name: string, color: string): void {
  const s = fit(fontText(name), 28)
  drawText(g, s, space - (textWidth(s) >> 1), OUT.lane - 9, color)
}

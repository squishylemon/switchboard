/** Pixel art for the room, all original and drawn in code at 1:1 on small canvases. */

export const W = 352
export const H = 216
export const FLOOR_Y = 66

export const C = {
  line: '#3a1c14', woodD: '#6b3a22', wood: '#8f5330', woodM: '#ad6a3c', woodL: '#cf8f54', woodH: '#eab878',
  paper: '#f7e6bd', paperD: '#e0c48c', paperL: '#fff6dc', ink: '#5b3320', add: '#3f8f3a', del: '#c0392b',
  hair: '#6d3b22', hairH: '#96582f', hairD: '#4b2517', skin: '#f3b98a', skinD: '#d68f63', skinH: '#ffd2a6',
  shirt: '#c96442', shirtD: '#9d4530', shirtH: '#e58660', pants: '#3f5a8c', pantsD: '#2c4070', pantsH: '#5b79ae', boot: '#5a3423'
}

type Px = (x: number, y: number, w: number, h: number, c: string) => void

export function paint(w: number, h: number, fn: (px: Px, g: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d', { willReadFrequently: true })!
  fn((x, y, pw, ph, col) => {
    g.fillStyle = col
    g.fillRect(Math.round(x), Math.round(y), pw, ph)
  }, g)
  return c
}

/** Add a one-pixel dark outline around a sprite. The result is 2 pixels larger each way. */
function outline(src: HTMLCanvasElement, color = C.line): HTMLCanvasElement {
  const { width: w, height: h } = src
  const d = src.getContext('2d')!.getImageData(0, 0, w, h).data
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] > 0
  return paint(w + 2, h + 2, (px, g) => {
    for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) {
      if (!solid(x, y) && (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) px(x + 1, y + 1, 1, 1, color)
    }
    g.drawImage(src, 1, 1)
  })
}

/** What someone looks like. The first is Claude; the rest are the helpers. */
export interface Look {
  hair: string; hairH: string; hairD: string
  skin: string; skinD: string; skinH: string
  shirt: string; shirtD: string; shirtH: string
  pants: string; pantsD: string; pantsH: string
  /** Long hair falls to the shoulders. */
  long?: boolean
  hat?: [string, string]
}

const look = (hair: string, skin: string, shirt: string, pants: string, more: Partial<Look> = {}): Look => {
  const [h, hh, hd] = hair.split(' ')
  const [k, kd, kh] = skin.split(' ')
  const [t, td, th] = shirt.split(' ')
  const [p, pd, ph] = pants.split(' ')
  return { hair: h, hairH: hh, hairD: hd, skin: k, skinD: kd, skinH: kh, shirt: t, shirtD: td, shirtH: th, pants: p, pantsD: pd, pantsH: ph, ...more }
}
const SKIN = { a: '#f3b98a #d68f63 #ffd2a6', b: '#a9693f #86502d #c3834f', c: '#7a4a2e #5e3620 #94603c', d: '#e0a071 #bd7c50 #f2bb8c' }

export const LOOKS: Look[] = [
  look(`${C.hair} ${C.hairH} ${C.hairD}`, SKIN.a, `${C.shirt} ${C.shirtD} ${C.shirtH}`, `${C.pants} ${C.pantsD} ${C.pantsH}`),
  look('#d8a13c #f0c75e #a87820', SKIN.a, '#4f8f4a #37693a #74b364', '#6b4a7d #4d3460 #8a669c', { long: true }),
  look('#2b2430 #4a4052 #191420', SKIN.c, '#e0b23c #b0841f #f3d27a', '#3f6b6a #2b4e50 #5b908c'),
  look('#a83f39 #cf6a58 #7a2a2a', SKIN.a, '#3f8f8a #2b6765 #62b5ac', '#7a5236 #5a3a26 #9c6e4a', { long: true }),
  look('#3a2a22 #5b4334 #241812', SKIN.b, '#7d4f94 #5b3670 #a072b6', '#4a4f5c #343844 #686e7e', { hat: ['#d8b25a', '#a87f34'] }),
  look('#e0dcd2 #ffffff #b3ada2', SKIN.d, '#3f6ea8 #2c4f7e #6494cc', '#5b3a2c #40271d #7c5340'),
  look('#5b3a6b #7f5692 #3e2549', SKIN.b, '#d9776a #ab5048 #f0a090', '#38456b #262f4c #52628e', { long: true }),
  look('#4b2517 #6d3b22 #2f160d', SKIN.d, '#dfe3e6 #aab2ba #ffffff', '#8c4a3f #68332c #ad655a', { hat: ['#b8463e', '#842e2c'] })
]

const keyFor = (C2: Look): Record<string, string> => ({
  H: C2.hair, h: C2.hairH, d: C2.hairD, S: C2.skin, s: C2.skinD, l: C2.skinH, E: '#2a1a1a', m: '#b5654a'
})

function rows(px: Px, x: number, y: number, art: string[], key: Record<string, string>): void {
  art.forEach((r, j) => {
    for (let i = 0; i < r.length; i++) if (key[r[i]]) px(x + i, y + j, 1, 1, key[r[i]])
  })
}

const HEAD = {
  down: [
    '....hhhhh...', '..hhHHHhhhh.', '.hHHHHHHHHhH', 'hHHHhHHHHHHH', 'HHHhHHHhHHHH', 'HHSSHHSSHHSH', 'HSSSSSSSSSSH', 'HSSESSSSESSH', 'sSSESSSSESSs', 'sSlSSSSSSlSs', '.SSSSmmSSSS.', '..sSSSSSSs..'
  ],
  up: [
    '....hhhhh...', '..hhHHHhhhh.', '.hHHHHHHHHhH', 'hHHHhHHHhHHH', 'HHHhHHHHHhHH', 'HHHHHHHHHHHH', 'HHhHHHhHHHHH', 'HHHHHHHHHHdH', 'sHHHHHHHHdHs', 'sHdHHHHHdHHs', '.HHdHdHHdHH.', '..ddddddddd.'
  ],
  side: [
    '...hhhhhh...', '.hhHHHhhhhh.', 'hHHHHHHHHHhh', 'HHHHhHHHHHHH', 'HHHhHHHhHHHH', 'HHHHHHSSHHS.', 'HHHHHSSSSSS.', 'HHHsSSSSESS.', 'dHHSsSSSESSS', '.dHSSSSSSSS.', '..dSSSSSSm..', '...sSSSSSs..'
  ]
}
const BLINK = ['HSSSSSSSSSSH', 'sSSEESSEESSs']

export type Dir = 'down' | 'up' | 'left' | 'right'
export type Pose = 'stand' | 'blink' | 'walk0' | 'walk1' | 'walk2' | 'walk3' | 'type0' | 'type1' | 'read' | 'swing0' | 'swing1' | 'cheer' | 'talk' | 'phone' | 'sit'

/** Sprite size before the outline; the feet are at the bottom centre. */
const MW = 22
const MH = 32

function man(dir: Dir, pose: Pose, L: Look): HTMLCanvasElement {
  const side = dir === 'left' || dir === 'right'
  const walk = pose.startsWith('walk') ? Number(pose[4]) : -1
  const step = walk < 0 ? 0 : [1, 0, -1, 0][walk]
  const bob = walk === 1 || walk === 3 ? 1 : 0
  const base = paint(MW, MH, (px) => {
    const top = 5 - bob + (pose === 'sit' ? 5 : 0)
    const body = top + 12
    // Legs
    if (pose === 'sit') {
      px(5, body + 7, 12, 3, L.pants)
      px(5, body + 9, 12, 1, L.pantsD)
      px(4, body + 8, 3, 3, C.boot)
      px(15, body + 8, 3, 3, C.boot)
    } else if (side) {
      const leg = (off: number, lift: number, pc: string, kc: string) => {
        px(8 + off, body + 7, 5, 5 - lift + bob, pc)
        px(8 + off, body + 12 - lift + bob, 6, 3, kc)
      }
      leg(-step * 3, step === 1 ? 1 : 0, L.pantsD, '#3d2217')
      leg(step * 3, step === -1 ? 1 : 0, L.pants, C.boot)
    } else {
      const leg = (x: number, lift: number) => {
        px(x, body + 7, 4, 5 - lift + bob, L.pants)
        px(x + 3, body + 7, 1, 5 - lift + bob, L.pantsD)
        px(x, body + 12 - lift + bob, 4, 3, C.boot)
        px(x, body + 14 - lift + bob, 4, 1, '#3d2217')
      }
      leg(6, step === 1 ? 2 : 0)
      leg(12, step === -1 ? 2 : 0)
      px(10, body + 7, 2, 2, L.pantsD)
    }
    // Body: shirt with overalls
    if (side) {
      px(7, body, 8, 8, L.shirt)
      px(7, body, 2, 8, L.shirtD)
      px(8, body + 3, 7, 5, L.pants)
      px(9, body, 2, 3, L.pantsD)
      px(13, body + 3, 1, 5, L.pantsH)
    } else {
      px(6, body, 10, 8, L.shirt)
      px(6, body, 10, 1, L.shirtH)
      px(7, body + 3, 8, 5, L.pants)
      px(7, body, 2, 4, L.pants)
      px(13, body, 2, 4, L.pants)
      px(14, body + 3, 1, 5, L.pantsD)
      if (dir === 'down') {
        px(7, body + 3, 1, 1, '#f0c75e')
        px(14, body + 3, 1, 1, '#f0c75e')
        px(9, body + 4, 4, 2, L.pantsH)
      } else px(9, body + 1, 4, 3, L.shirtD)
    }
    // Arms: [x, y, height] of each sleeve, with the hand at the end
    const arm = (x: number, y: number, h: number, up = false) => {
      px(x, y, 3, h, L.shirt)
      px(x, y, 1, h, L.shirtD)
      px(x, up ? y - 2 : y + h, 3, 2, L.skin)
    }
    const front = () => {
      if (pose === 'cheer') { arm(3, top + 5, 8, true); arm(16, top + 5, 8, true) }
      else if (pose === 'phone') { arm(3, body + 1, 5); arm(16, top + 9, 5, true); px(16, top + 4, 3, 6, '#30303a') }
      else if (pose === 'talk') { arm(3, body + 1, 5); arm(16, body - 1, 4, true) }
      else if (pose === 'read') {
        arm(3, body + 1, 4)
        arm(16, body + 1, 4)
        if (dir === 'down') { px(5, body + 2, 12, 7, '#7a2f3a'); px(6, body + 3, 10, 5, C.paperL); px(11, body + 3, 1, 5, C.paperD) }
      } else if (pose === 'type0' || pose === 'type1') {
        const a = pose === 'type0' ? 0 : 1
        arm(3, body + a, 4)
        arm(16, body + 1 - a, 4)
      } else {
        arm(3, body + 1 + (step > 0 ? -1 : 0), 5)
        arm(16, body + 1 + (step < 0 ? -1 : 0), 5)
      }
    }
    const sideArm = () => {
      if (pose === 'swing0') { px(11, body - 5, 3, 7, L.shirt); px(11, body - 7, 3, 2, L.skin); px(12, body - 14, 2, 8, C.woodL); px(9, body - 17, 8, 4, '#9aa3ad'); px(9, body - 17, 8, 1, '#d5dce3') }
      else if (pose === 'swing1') { px(11, body + 2, 6, 3, L.shirt); px(17, body + 2, 2, 3, L.skin); px(18, body + 3, 4, 2, C.woodL); px(19, body + 4, 3, 6, '#9aa3ad') }
      else if (pose === 'phone') { px(11, body - 1, 3, 4, L.shirt); px(12, body - 3, 3, 2, L.skin); px(13, body - 8, 3, 7, '#30303a') }
      else if (pose === 'read' || pose === 'type0' || pose === 'type1') { px(11, body + 2, 5, 3, L.shirt); px(16, body + (pose === 'type1' ? 1 : 2), 2, 3, L.skin) }
      else { px(9 + step * 2, body + 1, 4, 5, L.shirt); px(9 + step * 2, body + 1, 1, 5, L.shirtD); px(9 + step * 3, body + 6, 3, 2, L.skin) }
    }
    if (side) sideArm()
    else front()
    // Head
    const key = keyFor(L)
    const art = side ? HEAD.side : HEAD[dir as 'up' | 'down']
    rows(px, 5, top, art, key)
    if (pose === 'blink' && dir === 'down') rows(px, 5, top + 7, BLINK, key)
    if (pose === 'talk') px(10, top + 10, 2, 2, '#7a2f2a')
    if (pose === 'cheer') { rows(px, 5, top + 7, BLINK, key); px(9, top + 10, 4, 1, '#7a2f2a') }
    if (L.long) {
      if (side) { px(5, top + 9, 4, 6, L.hair); px(5, top + 14, 4, 1, L.hairD) }
      else if (dir === 'up') { px(6, top + 11, 10, 5, L.hair); px(6, top + 15, 10, 1, L.hairD); px(9, top + 11, 1, 4, L.hairH) }
      else { px(4, top + 6, 2, 9, L.hair); px(16, top + 6, 2, 9, L.hair); px(4, top + 14, 2, 1, L.hairD); px(16, top + 14, 2, 1, L.hairD) }
    }
    if (L.hat) {
      px(6, top - 2, 10, 5, L.hat[0])
      px(6, top + 1, 10, 1, L.hat[1])
      px(side ? 5 : 3, top + 3, side ? 15 : 16, 1, L.hat[0])
      px(side ? 5 : 3, top + 4, side ? 15 : 16, 1, L.hat[1])
    }
  })
  const o = outline(base)
  if (dir !== 'left') return o
  return paint(o.width, o.height, (_px, g) => {
    g.translate(o.width, 0)
    g.scale(-1, 1)
    g.drawImage(o, 0, 0)
  })
}

const manCache = new Map<string, HTMLCanvasElement>()
export function drawMan(ctx: CanvasRenderingContext2D, x: number, y: number, dir: Dir, pose: Pose, who = 0): void {
  const key = dir + pose + who
  let c = manCache.get(key)
  if (!c) manCache.set(key, (c = man(dir, pose, LOOKS[who])))
  ctx.fillStyle = 'rgba(50,20,10,0.28)'
  ctx.fillRect(Math.round(x) - 7, Math.round(y) - 2, 14, 3)
  ctx.fillRect(Math.round(x) - 5, Math.round(y) - 3, 10, 5)
  ctx.drawImage(c, Math.round(x) - c.width / 2, Math.round(y) - c.height + 1)
}

/* ---------- Cat ---------- */

export type CatPose = 'sit' | 'walk0' | 'walk1' | 'sleep'
const CAT: Record<CatPose, string[]> = {
  sit: ['..........o.o.', '..........ooo.', '.........oogog', '.........ooopo', 'o.........www.', 'oo.....oooow..', '.o....ooDooow.', '.oo..oDooooow.', '..ooooooDooow.', '....oooooowow.'],
  walk0: ['..........o.o.', 'o.........ooo.', 'o........oogog', 'oo.......ooopo', '.ooooDooDowww.', '..oDooDooooo..', '..ooooooooww..', '..owwwwwwoo...', '..o..o.o..o...', '.o...o.o...o..'],
  walk1: ['..........o.o.', '.o........ooo.', 'o........oogog', 'oo.......ooopo', '.ooooDooDowww.', '..oDooDooooo..', '..ooooooooww..', '..owwwwwwoo...', '...oo...oo....', '...oo...oo....'],
  sleep: ['..............', '..............', '..............', '..............', '....ooDoo.....', '..ooDooDooo...', '.oDooooooDoo..', '.ooooowwooooo.', 'ooDooooooookko', '.oooooooowwww.']
}
const CATKEY: Record<string, string> = { o: '#e3964a', D: '#b9662b', w: '#fff0d8', g: '#3d5c2c', p: '#e58a8a', k: '#7a3d1c' }
const catCache = new Map<string, HTMLCanvasElement>()
export function drawCat(ctx: CanvasRenderingContext2D, x: number, y: number, pose: CatPose, flip: boolean): void {
  const key = pose + flip
  let c = catCache.get(key)
  if (!c) {
    const o = outline(paint(14, 10, (px) => CAT[pose].forEach((r, j) => [...r].forEach((ch, i) => CATKEY[ch] && px(i, j, 1, 1, CATKEY[ch])))))
    c = flip ? paint(o.width, o.height, (_p, g) => { g.translate(o.width, 0); g.scale(-1, 1); g.drawImage(o, 0, 0) }) : o
    catCache.set(key, c)
  }
  ctx.fillStyle = 'rgba(50,20,10,0.22)'
  ctx.fillRect(Math.round(x) - 6, Math.round(y) - 1, 12, 2)
  ctx.drawImage(c, Math.round(x) - 8, Math.round(y) - 11)
}

/* ---------- Furniture ---------- */

/** Something standing in the room; drawn in order of `base`, so people pass in front and behind. */
export interface Prop {
  img: HTMLCanvasElement
  x: number
  y: number
  base: number
}

const prop = (x: number, y: number, w: number, h: number, fn: (px: Px, g: CanvasRenderingContext2D) => void): Prop => {
  const img = outline(paint(w, h, fn))
  return { img, x: x - 1, y: y - 1, base: y + h }
}

/** A wooden panel with a lit top edge and a grain. */
function panel(px: Px, x: number, y: number, w: number, h: number, c = C.wood): void {
  px(x, y, w, h, c)
  px(x, y, w, 1, C.woodL)
  px(x, y + h - 1, w, 1, C.woodD)
  px(x + w - 1, y, 1, h, C.woodD)
  for (let i = 0; i < w * h / 60; i++) px(x + 2 + ((i * 17) % Math.max(1, w - 8)), y + 2 + ((i * 7) % Math.max(1, h - 4)), 5, 1, i % 2 ? C.woodD : C.woodM)
}

const BOOKS = ['#a83f39', '#3f6ea8', '#4f8f4a', '#d8a13c', '#7d4f94', '#c96442', '#3f8f8a', '#e0d3b0', '#5b3a6b']

export function makeProps(): Prop[] {
  const shelf = prop(14, 20, 44, 58, (px) => {
    panel(px, 0, 0, 44, 58)
    px(0, 0, 44, 3, C.woodL)
    px(0, 0, 44, 1, C.woodH)
    for (let r = 0; r < 3; r++) {
      const y = 5 + r * 16
      px(3, y, 38, 14, '#472317')
      px(3, y, 38, 2, '#351810')
      let x = 4
      let n = r * 4
      while (x < 38) {
        const w = 2 + ((n * 5 + r) % 3)
        const h = 8 + ((n * 7) % 4)
        if ((n + r * 2) % 9 !== 7) {
          const c = BOOKS[(n * 4 + r) % BOOKS.length]
          px(x, y + 14 - h, w, h, c)
          px(x, y + 14 - h, 1, h, 'rgba(255,255,255,0.28)')
          px(x, y + 16 - h, w, 1, 'rgba(255,235,170,0.65)')
          px(x + w - 1, y + 14 - h, 1, h, 'rgba(0,0,0,0.22)')
        }
        x += w
        n++
      }
      px(3, y + 14, 38, 2, C.woodL)
    }
    px(3, 53, 38, 4, C.woodD)
    px(20, 54, 4, 1, C.woodH)
  })
  const desk = prop(70, 58, 72, 25, (px) => {
    px(2, 10, 5, 15, C.woodD)
    px(65, 10, 5, 15, C.woodD)
    px(7, 10, 36, 9, '#4d2818')
    panel(px, 42, 10, 26, 14)
    px(44, 12, 22, 5, C.woodM)
    px(44, 18, 22, 5, C.woodM)
    px(53, 14, 4, 1, C.woodH)
    px(53, 20, 4, 1, C.woodH)
    px(0, 0, 72, 9, C.woodM)
    px(0, 0, 72, 1, C.woodH)
    px(0, 1, 72, 1, C.woodL)
    px(0, 9, 72, 2, C.woodD)
    px(4, 4, 20, 1, C.wood)
    px(32, 6, 30, 1, C.wood)
    px(46, 3, 18, 1, C.wood)
    // Keyboard, mouse and a mug
    px(8, 5, 20, 4, '#e6dfcc')
    px(9, 6, 18, 1, '#a9a08a')
    px(9, 7, 18, 1, '#c4bba4')
    px(31, 6, 3, 3, '#e6dfcc')
    px(37, 2, 5, 6, '#4f8f8a')
    px(38, 2, 3, 1, '#3b2115')
    px(42, 4, 1, 2, '#4f8f8a')
  })
  const monitor = prop(74, 34, 32, 27, (px) => {
    px(0, 0, 32, 22, '#d9cfb8')
    px(0, 0, 32, 1, '#f5eed9')
    px(31, 1, 1, 21, '#aca184')
    px(0, 21, 32, 1, '#aca184')
    px(3, 3, 26, 15, '#12231f')
    px(27, 19, 2, 1, '#5fd38a')
    px(12, 22, 8, 3, '#b3a88c')
    px(8, 25, 16, 2, '#c9bfa6')
  })
  monitor.base = 83
  const printer = prop(113, 49, 24, 13, (px) => {
    px(3, 0, 18, 3, C.paperL)
    px(0, 3, 24, 10, '#cfc8bb')
    px(0, 3, 24, 1, '#f0ebdf')
    px(0, 11, 24, 2, '#9d9587')
    px(3, 8, 18, 2, '#3a3636')
    px(20, 5, 2, 1, '#5fd38a')
    px(3, 5, 6, 1, '#8c8577')
  })
  printer.base = 83.1
  const telescope = prop(158, 52, 22, 32, (px) => {
    px(10, 14, 2, 18, C.woodL)
    for (let i = 0; i < 12; i++) { px(10 - Math.floor(i / 2), 18 + i, 2, 2, C.wood); px(11 + Math.floor(i / 2), 18 + i, 2, 2, C.woodD) }
    for (let i = 0; i < 16; i++) { px(2 + i, 2 + Math.floor(i * 0.7), 4, 5, '#c79a3e'); px(2 + i, 2 + Math.floor(i * 0.7), 4, 1, '#f3d27a') }
    px(0, 0, 5, 7, '#8d6420')
    px(1, 1, 3, 5, '#a8d8e8')
    px(9, 9, 3, 5, '#8d6420')
  })
  const fireplace = prop(240, 18, 46, 63, (px) => {
    const stone = ['#8c8a92', '#9c9aa1', '#7d7b85', '#a8a6ab']
    px(4, 0, 38, 63, '#5d5b66')
    for (let y = 0; y < 63; y += 6) for (let x = -(y % 12 ? 5 : 0); x < 38; x += 10) {
      const x0 = Math.max(0, x)
      const w = Math.min(38, x + 9) - x0
      if (w <= 0) continue
      px(4 + x0, y, w, 5, stone[(x + y * 3 + 40) % 4])
      px(4 + x0, y, w, 1, 'rgba(255,255,255,0.22)')
    }
    px(9, 34, 28, 27, '#2a1613')
    px(9, 34, 28, 2, '#5d5b66')
    px(9, 36, 2, 2, '#5d5b66')
    px(35, 36, 2, 2, '#5d5b66')
    px(0, 25, 46, 5, C.woodM)
    px(0, 25, 46, 1, C.woodH)
    px(0, 29, 46, 1, C.woodD)
    px(3, 59, 40, 4, '#8c8a92')
    px(3, 59, 40, 1, '#c0bec4')
    // On the mantel: a clock and a candle
    px(18, 15, 10, 10, C.wood)
    px(20, 17, 6, 6, C.paperL)
    px(23, 18, 1, 3, C.ink)
    px(23, 20, 2, 1, C.ink)
    px(6, 19, 3, 6, '#fff2cf')
    px(35, 18, 5, 7, '#4f8f8a')
    px(36, 14, 1, 4, '#4f8f4a')
    px(38, 13, 1, 5, '#4f8f4a')
    px(35, 12, 3, 3, '#e58a8a')
    px(37, 11, 3, 3, '#f0c75e')
  })
  const nightstand = prop(290, 58, 13, 26, (px) => {
    px(3, 0, 7, 6, '#f4d58a')
    px(2, 4, 9, 3, '#e8b95c')
    px(6, 7, 1, 4, C.woodD)
    panel(px, 0, 11, 13, 15)
    px(2, 14, 9, 5, C.woodM)
    px(6, 16, 1, 1, C.woodH)
  })
  const bench = prop(12, 118, 40, 28, (px) => {
    px(2, 12, 5, 16, C.woodD)
    px(33, 12, 5, 16, C.woodD)
    px(7, 20, 26, 3, C.wood)
    px(0, 4, 40, 9, C.woodM)
    px(0, 4, 40, 1, C.woodH)
    px(0, 12, 40, 2, C.woodD)
    // Vice, anvil and a glowing bar
    px(4, 0, 8, 6, '#6f7884')
    px(4, 0, 8, 1, '#b7c0ca')
    px(20, 5, 16, 3, '#59616c')
    px(20, 5, 16, 1, '#aab4bf')
    px(24, 8, 8, 3, '#454c56')
    px(26, 4, 9, 1, '#ff9a3d')
  })
  const chest = prop(12, 166, 24, 18, (px) => {
    panel(px, 0, 0, 24, 18)
    px(0, 0, 24, 7, C.woodM)
    px(1, 0, 22, 1, C.woodH)
    px(0, 7, 24, 1, C.line)
    for (const x of [3, 18]) { px(x, 0, 3, 18, '#c79a3e'); px(x, 0, 1, 18, '#f3d27a') }
    px(10, 5, 4, 5, '#f3d27a')
    px(11, 7, 2, 2, C.line)
  })
  const tripod = prop(188, 122, 18, 32, (px) => {
    for (let i = 0; i < 18; i++) { px(8 - Math.floor(i / 3), 13 + i, 2, 2, '#4a4652'); px(9 + Math.floor(i / 3), 13 + i, 2, 2, '#35323c') }
    px(8, 12, 2, 18, '#5d5968')
    px(2, 2, 15, 11, '#4a4652')
    px(2, 2, 15, 1, '#7d788c')
    px(4, 0, 5, 3, '#4a4652')
    px(0, 5, 4, 6, '#2e2b35')
    px(0, 6, 2, 4, '#8fc4dc')
    px(13, 4, 2, 2, '#e5534b')
  })
  const phone = prop(316, 154, 20, 28, (px) => {
    px(2, 14, 3, 14, C.woodD)
    px(15, 14, 3, 14, C.woodD)
    px(0, 10, 20, 6, C.woodM)
    px(0, 10, 20, 1, C.woodH)
    px(0, 15, 20, 1, C.woodD)
    px(4, 3, 12, 8, '#a83f39')
    px(3, 1, 14, 3, '#7d2a2a')
    px(3, 1, 14, 1, '#d0645a')
    px(8, 5, 4, 4, C.paperL)
    px(9, 6, 2, 2, '#7d2a2a')
  })
  const plant = (x: number, y: number) => prop(x, y, 16, 24, (px) => {
    const leaf = (lx: number, ly: number, w: number, h: number) => { px(lx, ly, w, h, '#4f8f4a'); px(lx, ly, w, 1, '#86c06a'); px(lx + w - 1, ly + 1, 1, h - 1, '#336b38') }
    px(7, 8, 2, 9, '#336b38')
    leaf(0, 5, 6, 4); leaf(10, 4, 6, 4); leaf(5, 0, 6, 6); leaf(2, 9, 6, 4); leaf(9, 9, 6, 4)
    px(3, 15, 10, 9, '#b9603c')
    px(2, 14, 12, 3, '#d6804f')
    px(2, 14, 12, 1, '#eea874')
    px(11, 17, 2, 7, '#8d4329')
  })
  return [shelf, desk, monitor, printer, telescope, fireplace, nightstand, bench, chest, tripod, phone, plant(14, 188), plant(326, 188)]
}

/** The bed, drawn on its own so the blanket can cover whoever is asleep. */
export function makeBed(): { frame: Prop; blanket: Prop } {
  const frame = prop(306, 58, 32, 62, (px) => {
    panel(px, 0, 0, 32, 14)
    px(0, 0, 32, 2, C.woodH)
    px(1, 12, 30, 46, '#efe6d2')
    px(1, 12, 30, 2, '#cdbf9f')
    px(5, 15, 22, 11, '#ffffff')
    px(5, 24, 22, 2, '#d5d9e4')
    px(5, 15, 22, 1, '#f3f5fb')
    panel(px, 0, 56, 32, 6)
  })
  frame.base = 92
  const blanket = prop(306, 86, 32, 34, (px) => {
    px(0, 0, 32, 28, '#4f6fa8')
    px(0, 0, 32, 4, '#dfe6f5')
    px(0, 4, 32, 1, '#3a5488')
    for (let y = 5; y < 28; y += 8) for (let x = 0; x < 32; x += 8) if ((x + y - 5) % 16 === 0) { px(x, y, 8, 8, '#c96442'); px(x + 2, y + 2, 4, 4, '#e8a13c') }
    px(31, 0, 1, 28, '#2f4675')
    px(0, 26, 32, 2, '#2f4675')
    panel(px, 0, 28, 32, 6)
  })
  return { frame, blanket }
}

/** Walls, floor and everything flat, painted once. */
export function makeBackground(): HTMLCanvasElement {
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  return paint(W, H, (px) => {
    px(0, 0, W, H, C.line)
    // Wallpaper with a small sprig pattern
    px(6, 6, W - 12, FLOOR_Y - 6, '#7fa99b')
    for (let x = 6; x < W - 6; x += 12) px(x, 6, 6, FLOOR_Y - 6, '#78a294')
    for (let y = 12; y < FLOOR_Y - 14; y += 10) for (let x = 9 + ((y / 10) % 2 | 0) * 6; x < W - 10; x += 12) {
      px(x, y, 1, 3, '#a9cdb4')
      px(x - 1, y, 3, 1, '#c5e0c0')
    }
    px(6, 6, W - 12, 3, C.woodD)
    px(6, 9, W - 12, 1, 'rgba(0,0,0,0.25)')
    // Wainscot
    px(6, FLOOR_Y - 14, W - 12, 14, C.woodM)
    for (let x = 6; x < W - 6; x += 9) { px(x, FLOOR_Y - 12, 1, 10, C.wood); px(x + 1, FLOOR_Y - 12, 1, 10, C.woodL) }
    px(6, FLOOR_Y - 14, W - 12, 1, C.woodH)
    px(6, FLOOR_Y - 13, W - 12, 1, C.woodD)
    px(6, FLOOR_Y - 2, W - 12, 2, C.woodD)
    // Floorboards
    const tones = ['#cf9257', '#c98b51', '#d4995f', '#c5864b']
    for (let y = FLOOR_Y; y < H - 8; y += 8) {
      let x = 6 - Math.floor(rnd() * 30)
      while (x < W - 6) {
        const w = 34 + Math.floor(rnd() * 30)
        const x0 = Math.max(6, x)
        const x1 = Math.min(W - 6, x + w)
        if (x1 > x0) {
          px(x0, y, x1 - x0, 8, tones[Math.floor(rnd() * 4)])
          px(x0, y, x1 - x0, 1, 'rgba(255,225,170,0.28)')
          px(x0, y + 7, x1 - x0, 1, '#a0653a')
          px(x1 - 1, y, 1, 8, '#a0653a')
          for (let i = 0; i < 3; i++) if (x1 - x0 > 16) px(x0 + 3 + Math.floor(rnd() * (x1 - x0 - 14)), y + 2 + Math.floor(rnd() * 4), 4 + Math.floor(rnd() * 7), 1, 'rgba(120,65,30,0.28)')
        }
        x += w
      }
    }
    px(6, FLOOR_Y, W - 12, 3, 'rgba(60,25,10,0.30)')
    px(6, FLOOR_Y + 3, W - 12, 2, 'rgba(60,25,10,0.14)')
    // Soft shadows under the furniture
    const sh = (x: number, y: number, w: number, h: number) => px(x, y, w, h, 'rgba(60,25,10,0.24)')
    sh(14, 78, 46, 4); sh(70, 82, 74, 4); sh(238, 80, 52, 4); sh(289, 83, 17, 3); sh(158, 82, 24, 3)
    sh(11, 145, 44, 4); sh(11, 183, 28, 3); sh(186, 151, 23, 4); sh(315, 181, 24, 3); sh(303, 118, 38, 5); sh(14, 211, 18, 1); sh(326, 211, 18, 1)
    // Round rug in front of the fire
    const oval = (cx: number, cy: number, rx: number, ry: number, c: string) => {
      for (let y = -ry; y <= ry; y++) {
        const w = Math.floor(rx * Math.sqrt(1 - (y * y) / (ry * ry)))
        if (w > 0) px(cx - w, cy + y, w * 2, 1, c)
      }
    }
    oval(262, 118, 40, 24, 'rgba(60,25,10,0.25)')
    oval(262, 116, 40, 24, '#7a2f3a')
    oval(262, 116, 37, 21, '#e8cf96')
    oval(262, 116, 34, 19, '#a8434a')
    oval(262, 116, 25, 13, '#e8cf96')
    oval(262, 116, 23, 12, '#7a2f3a')
    oval(262, 116, 12, 6, '#d6804f')
    // Doormat and doorway
    px(160, H - 24, 34, 13, '#6d7a3e')
    px(161, H - 23, 32, 11, '#8c9a52')
    for (let x = 163; x < 192; x += 4) px(x, H - 21, 2, 7, '#a7b46a')
    // Window frame (the view is drawn live)
    px(154, 13, 40, 36, C.line)
    px(155, 14, 38, 34, C.woodL)
    px(155, 14, 38, 1, C.woodH)
    px(155, 45, 38, 3, C.woodM)
    // Noticeboard
    px(201, 17, 32, 27, C.line)
    px(202, 18, 30, 25, C.woodL)
    px(204, 20, 26, 21, '#c49a62')
    // Outer walls
    px(0, 0, 6, H, '#2b1410'); px(W - 6, 0, 6, H, '#2b1410'); px(0, 0, W, 6, '#2b1410')
    px(0, H - 8, 160, 8, '#2b1410'); px(194, H - 8, W - 194, 8, '#2b1410')
    px(5, 5, 1, H - 13, C.woodD); px(W - 6, 5, 1, H - 13, C.woodD); px(5, 5, W - 10, 1, C.woodD)
    px(5, H - 8, 155, 1, C.woodD); px(194, H - 8, W - 199, 1, C.woodD)
    px(160, H - 8, 34, 8, '#a0653a')
  })
}

/** Wood-framed parchment, used for labels, the clock and the message box. */
export function drawFrame(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  const r = (dx: number, dy: number, rw: number, rh: number, c: string) => {
    ctx.fillStyle = c
    ctx.fillRect(x + dx, y + dy, rw, rh)
  }
  r(1, 0, w - 2, h, C.line)
  r(0, 1, w, h - 2, C.line)
  r(1, 1, w - 2, h - 2, C.woodM)
  r(1, 1, w - 2, 1, C.woodH)
  r(1, h - 2, w - 2, 1, C.woodD)
  r(3, 3, w - 6, h - 6, C.paperD)
  r(4, 4, w - 7, h - 7, C.paper)
}

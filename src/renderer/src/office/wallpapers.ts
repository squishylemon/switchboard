/** Desktop backgrounds in pixel art, painted for the monitor they're on. Everybody keeps the one that suits them. */
import type { Trait, Workspace } from '../../../shared/office'
import { paint, type Px } from '../room/art'

type G = CanvasRenderingContext2D
/** Their colours: dark, middle, accent. */
type Own = [string, string, string]
interface Scene {
  paint: (px: Px, w: number, h: number, own: Own) => void
  /** What moves in it, drawn over the picture. */
  live?: (px: Px, w: number, h: number, t: number, own: Own) => void
}

const R = Math.round
/** Bands of colour from top to bottom, with a row of checks between them. */
function sky(px: Px, w: number, h: number, colors: string[]): void {
  const n = colors.length
  colors.forEach((c, i) => {
    const y = R((h * i) / n)
    px(0, y, w, R((h * (i + 1)) / n) - y + 1, c)
    if (i) for (let x = 0; x < w; x += 2) { px(x, y, 1, 1, colors[i - 1]); px(x + 1, y + 1, 1, 1, colors[i - 1]) }
  })
}
/** Hills: `y` is their middle line. */
function hills(px: Px, w: number, h: number, y: number, amp: number, len: number, at: number, c: string, top?: string): void {
  for (let x = 0; x < w; x++) {
    const v = R(y - amp * (Math.sin((x + at) / len) + 0.5 * Math.sin((x + at * 2) / (len * 0.43))))
    px(x, v, 1, h - v, c)
    if (top) px(x, v, 1, 1, top)
  }
}
function disc(px: Px, cx: number, cy: number, r: number, c: string): void {
  for (let y = -r; y <= r; y++) { const k = R(Math.sqrt(r * r - y * y + r * 0.6)); px(R(cx) - k, R(cy) + y, k * 2 + 1, 1, c) }
}
/** Small art from rows of letters. */
function art(px: Px, x: number, y: number, rows: string[], key: Record<string, string>, k = 1): void {
  rows.forEach((r, j) => [...r].forEach((c, i) => key[c] && px(R(x) + i * k, R(y) + j * k, k, k, key[c])))
}
const stars = (px: Px, w: number, h: number, n: number, c = '#dfe8ff') => { for (let i = 0; i < n; i++) px((i * 47 + 11) % w, (i * 29 + 5) % Math.max(1, R(h)), 1, 1, i % 4 ? c : '#ffffff') }
const twinkle = (px: Px, w: number, h: number, t: number) => { for (let i = 0; i < 5; i++) if ((t * 0.7 + i * 1.3) % 5 < 0.8) { const x = (i * 71 + 23) % w; const y = (i * 37 + 7) % Math.max(1, R(h)); px(x - 1, y, 3, 1, '#ffffff'); px(x, y - 1, 1, 3, '#ffffff') } }
const cloud = (px: Px, x: number, y: number, c: string) => { px(x, y, 16, 3, c); px(x + 3, y - 2, 8, 2, c); px(x + 5, y - 3, 4, 1, c) }

export const SCENES = {
  dunes: {
    paint: (px, w, h) => { sky(px, w, h, ['#43325f', '#7d4470', '#c0566a', '#ee8a5a', '#f8bd68']); disc(px, w * 0.7, h * 0.46, h * 0.13, '#fff0b8'); hills(px, w, h, h * 0.66, h * 0.05, 21, 9, '#b85f45', '#dd8a5a'); hills(px, w, h, h * 0.8, h * 0.06, 31, 60, '#8a4038', '#b0603f'); hills(px, w, h, h * 0.94, h * 0.04, 17, 30, '#5a2a30') }
  },
  lake: {
    paint: (px, w, h) => {
      sky(px, w, h, ['#6fa8cf', '#93c4dc', '#c2e0e4', '#e8eed8'])
      for (const [cx, k, c, s] of [[0.28, 0.5, '#5b7590', '#f2f6f8'], [0.55, 0.62, '#4b6480', '#ffffff'], [0.83, 0.42, '#5b7590', '#f2f6f8']] as const) for (let y = 0; y < h * k; y++) { const half = R(y * 0.85); const top = R(h * 0.62 - h * k); px(R(w * cx) - half, top + y, half * 2 + 1, 1, y < h * k * 0.3 + (y % 3) ? s : c); if (y > 3) px(R(w * cx) + R(half * 0.3), top + y, R(half * 0.7), 1, 'rgba(20,30,60,0.18)') }
      px(0, R(h * 0.62), w, h, '#4f86a4'); for (let i = 0; i < 26; i++) px((i * 41) % w, R(h * 0.66) + ((i * 7) % R(h * 0.3)), 5 + (i % 7), 1, i % 2 ? '#6fa5bd' : '#3f7391')
      for (let x = 0; x < w; x += 5) if (x < w * 0.24 || x > w * 0.72) { const k = 7 + ((x * 7) % 6); for (let y = 0; y < k; y++) px(x - (y >> 1), R(h * 0.63) - k + y, (y >> 1) * 2 + 1, 1, '#234a40') }
    },
    live: (px, w, h, t) => { for (let i = 0; i < 4; i++) px((i * 43 + R(t * 2)) % w, R(h * 0.72) + i * 4, 6, 1, '#a9d2dd') }
  },
  city: {
    paint: (px, w, h) => {
      sky(px, w, h, ['#10153a', '#1b2150', '#33306c', '#5a3f7c']); stars(px, w, h * 0.45, 22); disc(px, w * 0.82, h * 0.2, h * 0.09, '#f6ecc8'); disc(px, w * 0.82 + h * 0.05, h * 0.18, h * 0.08, '#10153a')
      for (let x = 0, i = 0; x < w; i++) { const bw = 9 + ((i * 7) % 8); const bh = R(h * (0.28 + ((i * 37) % 30) / 100)); px(x, h - bh, bw, bh, i % 2 ? '#171b3c' : '#0d1130'); for (let yy = h - bh + 3; yy < h - 3; yy += 4) for (let xx = x + 2; xx < x + bw - 2; xx += 3) if ((xx * 7 + yy * 3) % 5 < 2) px(xx, yy, 1, 2, (xx + yy) % 3 ? '#ffd76a' : '#ff9f5a'); x += bw + 1 }
    },
    live: (px, w, h, t) => { twinkle(px, w, h * 0.35, t); px((R(t * 5) % (w + 20)) - 10, R(h * 0.24), 2, 1, t % 1 < 0.5 ? '#ff6a5a' : '#ffffff') }
  },
  planet: {
    paint: (px, w, h, own) => {
      px(0, 0, w, h, '#0b0d1f'); for (let i = 0; i < 40; i++) px((i * 61) % w, (i * 23) % h, 12, 2, 'rgba(110,70,160,0.10)'); stars(px, w, h, 44)
      const [x, y, r] = [w * 0.62, h * 0.5, R(h * 0.27)]
      // The ring: its far half first, the near one over the planet
      const ring = (from: number) => { for (let a = from; a < from + Math.PI; a += 0.008) { const [u, v] = [Math.cos(a) * r * 1.85, Math.sin(a) * r * 0.42]; for (const [k, c] of [[1, own[2]], [0.86, 'rgba(255,255,255,0.45)']] as const) px(R(x + u * k * 0.95 + v * k * 0.31), R(y - u * k * 0.31 + v * k * 0.95), k === 1 ? 2 : 1, 1, c) } }
      ring(Math.PI)
      disc(px, x, y, r, own[1]); for (let i = -r + 2; i < r - 1; i += 5) { const k = R(Math.sqrt(r * r - i * i)); px(R(x) - k + 2, R(y) + i, k * 2 - 5, 2, 'rgba(255,255,255,0.16)') }
      for (let i = -r; i <= r; i++) { const k = R(Math.sqrt(r * r - i * i)); px(R(x) + R(k * 0.4), R(y) + i, R(k * 0.6), 1, 'rgba(5,8,30,0.4)') }
      ring(0)
      disc(px, w * 0.2, h * 0.28, R(h * 0.06), '#d6d2c4')
    },
    live: (px, w, h, t) => twinkle(px, w, h, t)
  },
  forest: {
    paint: (px, w, h) => {
      sky(px, w, h, ['#c8d8cc', '#a9c4b6', '#8aae9e'])
      for (const [y, c, k, step] of [[0.62, '#7a9f8f', 0.34, 7], [0.76, '#4f7a6b', 0.4, 10], [1, '#25473f', 0.52, 14]] as const) for (let x = -4, i = 0; x < w + 8; x += step, i++) { const th = R(h * k * (0.75 + ((i * 13) % 5) / 12)); for (let j = 0; j < th; j++) { const half = R(((j % R(th / 3 + 1)) + j * 0.35) * 0.42 * (step / 14)); px(x - half, R(h * y) - th + j, half * 2 + 1, 1, c) } px(x - step, R(h * y), step * 2, h, c) }
    },
    live: (px, w, h, t) => { const x = R(w * 0.3 + Math.sin(t / 3) * w * 0.25); const f = Math.floor(t * 4) % 2; px(x, R(h * 0.2), 2, 1, '#2f4a44'); px(x - 2, R(h * 0.2) - f, 2, 1, '#2f4a44'); px(x + 2, R(h * 0.2) - f, 2, 1, '#2f4a44') }
  },
  reef: {
    paint: (px, w, h) => {
      sky(px, w, h, ['#2f9ab8', '#1f7fa6', '#176490', '#124a74']); for (let i = 0; i < 5; i++) for (let y = 0; y < h * 0.7; y++) px(R(w * (0.1 + i * 0.2) + y * 0.4), y, 5, 1, 'rgba(255,255,255,0.05)')
      hills(px, w, h, h * 0.92, 2, 19, 4, '#d8c48a', '#efe0ae')
      for (let i = 0; i < 9; i++) { const x = (i * 37 + 8) % w; const k = 8 + ((i * 5) % 9); const c = ['#e5686a', '#f08a3c', '#b56ac0', '#5fa86a'][i % 4]; for (let j = 0; j < k; j++) px(x + (j % 4 < 2 ? 0 : 1), R(h * 0.92) - j, 2, 1, c); if (i % 2) { px(x - 3, R(h * 0.92) - k + 3, 8, 2, c); px(x - 3, R(h * 0.92) - k, 2, 4, c); px(x + 4, R(h * 0.92) - k, 2, 4, c) } }
    },
    live: (px, w, h, t) => { for (let i = 0; i < 4; i++) { const d = i % 2 ? 1 : -1; const x = ((t * (5 + i * 2) + i * 50) % (w + 20)) - 10; const X = R(d > 0 ? x : w - x); const y = R(h * (0.22 + i * 0.15) + Math.sin(t + i)); const c = ['#ffb02e', '#f4f0e0', '#ff7a6a', '#8fe0d0'][i]; px(X, y, 6, 3, c); px(X + 1, y - 1, 3, 1, c); px(X - (d > 0 ? 2 : -6), y - 1, 2, 5, c); px(X + (d > 0 ? 4 : 1), y, 1, 1, '#16222e') } for (let i = 0; i < 4; i++) px(R(w * 0.8) + (i % 2), R(h - ((t * 9 + i * 14) % h)), 1, 1, '#bfe8f2') }
  },
  synth: {
    paint: (px, w, h, own) => {
      sky(px, w, h * 0.62, ['#190b38', '#371357', '#6a1c6e', '#b8326f']); stars(px, w, h * 0.3, 16); const [x, y, r] = [w * 0.5, h * 0.6, R(h * 0.3)]
      for (let i = -r; i < 0; i++) if (i < -r * 0.5 || i % 4) { const k = R(Math.sqrt(r * r - i * i)); px(R(x) - k, R(y) + i, k * 2, 1, i < -r * 0.55 ? '#ffe06a' : i < -r * 0.25 ? '#ff9a5a' : '#ff5a86') }
      px(0, R(h * 0.6), w, h, '#130a2c'); px(0, R(h * 0.6), w, 1, own[2]); for (let i = -14; i <= 14; i++) for (let j = 0; j < h * 0.4; j++) px(R(x + i * (3 + j * 0.55)), R(h * 0.6) + j, 1, 1, '#8a3ac8')
    },
    live: (px, w, h, t) => { for (let i = 0; i < 5; i++) { const k = ((i + (t * 0.4) % 1) / 5) ** 2; px(0, R(h * 0.61 + k * h * 0.4), w, 1, '#d05ae8') } }
  },
  cat: {
    paint: (px, w, h, own) => {
      sky(px, w, h, ['#f2b880', '#f5cf98', '#f8e3b8']); disc(px, w * 0.36, h * 0.4, h * 0.17, '#fff3cc'); hills(px, w, h, h * 0.72, h * 0.04, 15, 3, '#d08a5c'); px(0, R(h * 0.84), w, h, own[0]); px(0, R(h * 0.84), w, 2, own[1])
      px(R(w * 0.5) - 1, 0, 3, R(h * 0.84), own[0]); px(0, 0, w, 3, own[0])
      const k = h > 60 ? 2 : 1
      art(px, w * 0.68, h * 0.85 - 13 * k, ['.x...x..', '.xx.xx..', '.xxxxx..', '.xexex..', '.xxxxx..', '..xxxx..', '..xxxxx.', '.xxxxxx.', '.xxxxxxx', '.xxxxxxx', '.xxxxxxx', '.xx.xxxx', '.xx.xxxx'], { x: '#3a2a35', e: '#ffd75a' }, k)
      px(R(w * 0.14), R(h * 0.84) - 7, 8, 7, '#b9603c'); px(R(w * 0.14) + 1, R(h * 0.84) - 13, 2, 6, '#5f9a52'); px(R(w * 0.14) + 4, R(h * 0.84) - 16, 2, 9, '#5f9a52')
    },
    live: (px, w, h, t) => { const k = h > 60 ? 2 : 1; const s = Math.sin(t * 1.6); for (let i = 0; i < 7 * k; i++) px(R(w * 0.68) + 8 * k + R(s * i * 0.35), R(h * 0.85) - 2 * k + i, k, 1, '#3a2a35'); if (t % 4 < 0.2) px(R(w * 0.68) + 2 * k, R(h * 0.85) - 10 * k, 3 * k, k, '#3a2a35') }
  },
  cafe: {
    paint: (px, w, h, own) => {
      px(0, 0, w, h, '#3b2620'); for (let y = 0; y < h; y += 6) for (let x = (y / 6) % 2 ? 0 : 6; x < w; x += 12) px(x, y, 11, 5, '#452d25')
      px(0, R(h * 0.82), w, h, '#7a4c30'); px(0, R(h * 0.82), w, 1, '#a9693f'); const [x, y] = [R(w * 0.58), R(h * 0.82)]
      px(x - 16, y - 2, 32, 3, '#e8dfcf'); px(x - 11, y - 18, 22, 16, own[2]); px(x - 11, y - 18, 4, 16, 'rgba(255,255,255,0.25)'); px(x + 11, y - 14, 5, 2, own[2]); px(x + 14, y - 14, 2, 9, own[2]); px(x + 11, y - 6, 5, 2, own[2]); px(x - 10, y - 18, 20, 2, '#2a140c')
      for (let i = 0; i < 6; i++) { px(R(w * 0.2) + i * 5 - (i % 2) * 2, y - 2 - (i % 3), 4, 3, '#59331f'); px(R(w * 0.2) + i * 5 - (i % 2) * 2 + 1, y - 1 - (i % 3), 2, 1, '#2f190f') }
    },
    live: (px, w, h, t) => { for (let i = 0; i < 14; i++) for (const o of [-5, 2]) { const k = (i + t * 5) % 14; px(R(w * 0.58) + o + R(Math.sin(k / 2.2 + o) * 2), R(h * 0.82) - 20 - R(k), 1, 1, `rgba(255,245,230,${(0.6 * (1 - k / 14)).toFixed(2)})`) } }
  },
  sakura: {
    paint: (px, w, h) => {
      sky(px, w, h, ['#a8d0e6', '#c4dcea', '#e4e2ea', '#f6dfe4']); for (let y = 0; y < h * 0.45; y++) { const k = R(y * 1.25); px(R(w * 0.34) - k, R(h * 0.5) + y, k * 2, 1, y < h * 0.12 + (y % 2) * 2 ? '#ffffff' : '#7f93b8') } px(0, R(h * 0.9), w, h, '#86a878')
      for (let i = 0; i < w * 0.62; i++) px(w - i, R(h * 0.12 + Math.sin(i / 14) * 3 + i * 0.09), 1, i < 24 ? 4 : i < 50 ? 3 : 2, '#5d3a34')
      for (let i = 0; i < 46; i++) { const k = (i * 29) % R(w * 0.62); px(w - k - 2, R(h * 0.12 + Math.sin(k / 14) * 3 + k * 0.09) + ((i * 11) % 13) - 6, 4, 3, ['#f4a6c0', '#ffc4d6', '#ffe0ea'][i % 3]) }
    },
    live: (px, w, h, t) => { for (let i = 0; i < 6; i++) { const k = (t * 0.09 + i / 6) % 1; px(R(w * (1 - k * 0.8) - i * 6 + Math.sin(t + i) * 3 + w) % w, R(k * h), 2, 1, '#ffb0c8') } }
  },
  circuit: {
    paint: (px, w, h, own) => {
      px(0, 0, w, h, '#0c2a26'); const c = '#1c5a4c'
      for (let i = 0; i < 16; i++) { const x = (i * 31) % w; const y = (i * 17) % h; const l = 14 + ((i * 7) % 26); px(x, y, l, 1, c); px(x + l, y, 1, 9, c); px(x + l - 1, y + 9, 3, 3, '#c8a548'); px(x - 1, y - 1, 3, 3, '#c8a548') }
      const [x, y] = [R(w / 2) - 13, R(h / 2) - 11]; for (let i = 0; i < 6; i++) { px(x + 3 + i * 4, y - 3, 1, 28, '#c8a548'); px(x - 3, y + 2 + i * 3, 32, 1, '#c8a548') } px(x, y, 26, 22, '#14181c'); px(x, y, 26, 1, '#3a4450'); px(x + 3, y + 3, 3, 3, own[2]); px(x + 8, y + 9, 11, 1, '#5a6674'); px(x + 8, y + 12, 8, 1, '#5a6674')
    },
    live: (px, w, h, t, own) => { for (let i = 0; i < 6; i++) { const n = i * 2 + 1; const l = 14 + ((n * 7) % 26); px((n * 31) % w + R((t * 14 + i * 9) % l), (n * 17) % h, 2, 1, own[2]) } }
  },
  library: {
    paint: (px, w, h, own) => {
      px(0, 0, w, h, '#4a2e20'); const rows = h > 60 ? 4 : 3; const rh = Math.floor(h / rows)
      for (let r = 0; r < rows; r++) { px(0, r * rh, w, rh - 3, '#2f1c14'); for (let x = 2, i = r * 5; x < w - 4; i++) { const bw = 3 + ((i * 5) % 3); const bh = rh - 6 - ((i * 7) % 5); if (i % 9 === 8) { x += 7; continue } const c = ['#a8483c', '#3f6ea8', '#d8a848', '#4f8f6a', own[1], '#e4d8bc', own[2]][i % 7]; px(x, r * rh + rh - 3 - bh, bw, bh, c); px(x, r * rh + rh - 1 - bh, bw, 1, 'rgba(255,255,255,0.3)'); px(x + bw - 1, r * rh + rh - 3 - bh, 1, bh, 'rgba(0,0,0,0.25)'); x += bw + 1 } px(0, (r + 1) * rh - 3, w, 3, '#7a4c30'); px(0, (r + 1) * rh - 3, w, 1, '#a9693f') }
    }
  },
  invaders: {
    paint: (px, w, h, own) => {
      px(0, 0, w, h, '#0a0c18'); stars(px, w, h, 18, '#3c4668'); for (let i = 0; i < 3; i++) { const x = R(w * (0.2 + i * 0.3)) - 6; px(x, R(h * 0.74), 12, 5, own[1]); px(x + 1, R(h * 0.74) - 1, 10, 1, own[1]); px(x + 4, R(h * 0.74) + 3, 4, 2, '#0a0c18') }
    },
    live: (px, w, h, t, own) => {
      const s = R(Math.sin(t * 0.5) * 8); const f = Math.floor(t * 1.5) % 2
      for (let j = 0; j < 3; j++) for (let i = 0; i < Math.floor(w / 18) - 2; i++) art(px, 18 + i * 16 + s, 7 + j * 11, f ? ['..x..x..', '...xx...', '.xxxxxx.', 'xx.xx.xx', 'xxxxxxxx', 'x.x..x.x', '..x..x..'] : ['..x..x..', 'x..xx..x', 'xxxxxxxx', 'xx.xx.xx', '.xxxxxx.', '..x..x..', '.x....x.'], { x: [own[2], '#6cf0c0', '#ff7ab8'][j] })
      const x = R(w / 2 + Math.sin(t * 0.8) * w * 0.3); px(x - 4, R(h * 0.9), 9, 3, '#e8f0ff'); px(x - 1, R(h * 0.9) - 2, 3, 2, '#e8f0ff'); px(x, R(h * 0.86 - ((t * 40) % (h * 0.5))), 1, 3, '#ffe06a')
    }
  },
  equalizer: {
    paint: (px, w, h, own) => { sky(px, w, h, ['#171425', '#1f1a33', '#2a2142']); disc(px, w * 0.5, h * 0.4, h * 0.26, '#100e1a'); for (const k of [0.22, 0.17, 0.12]) disc(px, w * 0.5, h * 0.4, h * k, k === 0.17 ? '#100e1a' : '#1d1a2c'); disc(px, w * 0.5, h * 0.4, h * 0.08, own[2]); px(R(w * 0.5), R(h * 0.4), 1, 1, '#ffffff') },
    live: (px, w, h, t, own) => { const n = Math.floor(w / 6); for (let i = 0; i < n; i++) { const k = R(h * 0.22 * (0.35 + 0.65 * Math.abs(Math.sin(t * (1.3 + (i % 5) * 0.4) + i)))); for (let y = 0; y < k; y += 3) px(i * 6 + 1, h - 3 - y, 4, 2, y > h * 0.14 ? '#ff7ab8' : own[2]) } }
  },
  jungle: {
    paint: (px, w, h) => {
      sky(px, w, h, ['#d8ecc0', '#b8dc9c', '#8cc27c']); disc(px, w * 0.5, h * 0.35, h * 0.16, '#fbf8d0')
      const leaf = (x: number, y: number, len: number, up: number, d: number, c: string, l: string) => { for (let i = 0; i < len; i++) { const yy = R(y - Math.sin((i / len) * 2.4) * up); const k = R(Math.sin((i / len) * Math.PI) * 5); px(R(x + i * d), yy - k, 1, k * 2 + 1, i % 5 === 4 ? l : c); px(R(x + i * d), yy, 1, 1, l) } }
      for (let i = 0; i < 9; i++) { const [c, l] = i < 4 ? ['#4f9458', '#7dbb6c'] : ['#256b48', '#4f9458']; const right = i % 2; leaf(right ? w : 0, R(h * (0.35 + i * 0.085)), R(w * (0.24 + ((i * 7) % 5) / 40)), 7 + (i % 4) * 3, right ? -1 : 1, c, l) } hills(px, w, h, h * 0.95, 2, 9, 2, '#1c5038')
    },
    live: (px, w, h, t) => { const x = R(w * 0.5 + Math.sin(t * 0.7) * 18); const y = R(h * 0.6 + Math.sin(t * 1.9) * 6); const f = Math.floor(t * 6) % 2; px(x, y, 1, 3, '#30303a'); px(x - 2 + f, y - 1, 2 - f, 3, '#ff9f5a'); px(x + 1, y - 1, 2 - f, 3, '#ff9f5a') }
  },
  pond: {
    paint: (px, w, h) => {
      sky(px, w, h * 0.4, ['#9cd4ee', '#c8ecf2']); hills(px, w, h, h * 0.36, 3, 14, 5, '#7fbf5e', '#a4d87c'); px(0, R(h * 0.46), w, h, '#4fa3b8'); for (let i = 0; i < 24; i++) px((i * 37) % w, R(h * 0.5) + ((i * 13) % R(h * 0.48)), 7, 1, i % 2 ? '#6fbccc' : '#4290a6')
      for (let i = 0; i < 7; i++) { const x = [3, 7, 12, w - 5, w - 10, w - 15, w - 19][i]; const k = 12 + ((i * 5) % 8); px(x, R(h * 0.62) - k, 1, k, '#3f7a44'); px(x - 1, R(h * 0.62) - k, 3, 5, '#7a4c30') }
    },
    live: (px, w, h, t) => { [0, 1, 2].forEach((i) => { const x = R(((t * 3 + (2 - i) * 15) % (w + 40)) - 14); const y = R(h * 0.68 + Math.sin(t * 2 + i)); const k = i === 0 ? 2 : 1; art(px, x, y - 7 * k + 3, ['...yy.', '...yko', 'y..yy.', 'yyyyy.', 'yyyyy.', '.yyy..'], { y: '#ffd84a', k: '#30303a', o: '#f08a3c' }, k); px(x - 3, y + 2, 9 * k, 1, '#a8dce4') }) }
  },
  ramen: {
    paint: (px, w, h, own) => {
      px(0, 0, w, h, '#b8392e'); for (let i = 0; i < w; i += 14) for (let j = 0; j < h; j += 7) { const o = (j / 7) % 2 ? 7 : 0; px(i + o, j + 3, 7, 1, '#cc5140'); px(i + o + 2, j + 1, 3, 1, '#cc5140') }
      const [x, y] = [R(w * 0.55), R(h * 0.86)]; for (let j = 0; j < 17; j++) { const k = R(25 - (j * j) / 14); px(x - k, y - 17 + j, k * 2, 1, j < 3 ? '#fff6e4' : own[0]) } px(x - 11, y, 22, 2, own[0]); for (let i = 0; i < 6; i++) px(x - 20 + i * 7, y - 12, 4, 2, '#fff6e4')
      px(x - 23, y - 20, 46, 4, '#e8b45a'); for (let i = 0; i < 9; i++) px(x - 16 + i * 3, y - 21 + (i % 2), 4, 2, '#ffe6a0'); disc(px, x + 13, y - 20, 4, '#fffaf0'); disc(px, x + 13, y - 20, 2, '#ff9f3a'); px(x - 22, y - 27, 6, 9, '#2b4a38'); px(x - 9, y - 21, 7, 3, '#c0705a'); for (let i = 0; i < 26; i++) { px(x + 2 + i, y - 21 - R(i * 0.6), 2, 1, '#6b3a22'); px(x + 5 + i, y - 20 - R(i * 0.5), 2, 1, '#8f5330') }
    },
    live: (px, w, h, t) => { for (let i = 0; i < 16; i++) { const k = (i + t * 5) % 16; px(R(w * 0.55) - 5 + (i % 3) * 5 + R(Math.sin(k / 2 + i) * 2), R(h * 0.86) - 24 - R(k), 1, 1, `rgba(255,245,230,${(0.6 * (1 - k / 16)).toFixed(2)})`) } }
  },
  peaks: {
    paint: (px, w, h) => {
      sky(px, w, h, ['#2c4a80', '#4a74a8', '#8ab0cc', '#f0cfa8'])
      for (const [cx, top, k, c, d] of [[0.2, 0.34, 0.95, '#7a8fb0', '#64789a'], [0.8, 0.28, 0.9, '#7a8fb0', '#64789a'], [0.5, 0.14, 0.8, '#4c5f84', '#3a4a6c']] as const) for (let y = R(h * top); y < h; y++) { const n = y - R(h * top); const half = R(n * k); const jag = (n * 7) % 5; px(R(w * cx) - half, y, half, 1, n < h * 0.18 + jag ? '#ffffff' : c); px(R(w * cx), y, half, 1, n < h * 0.13 + jag ? '#d4e0ee' : d) }
      const fx = R(w * 0.5); px(fx, R(h * 0.14) - 8, 1, 8, '#30303a'); hills(px, w, h, h * 0.94, 2, 13, 5, '#2b4a44')
    },
    live: (px, w, h, t) => { const x = R(w * 0.5); const y = R(h * 0.14) - 8; for (let i = 0; i < 6; i++) px(x + 1 + i, y + R(Math.sin(t * 4 - i * 0.8) * 0.8), 1, 3, '#e5534b'); cloud(px, R((t * 2) % (w + 30)) - 20, R(h * 0.5), 'rgba(255,255,255,0.75)') }
  },
  moon: {
    paint: (px, w, h, own) => { px(0, 0, w, h, own[0]); px(0, R(h * 0.76), w, h, 'rgba(0,0,0,0.22)'); disc(px, w * 0.62, h * 0.42, h * 0.2, own[2]); disc(px, w * 0.62 - h * 0.05, h * 0.38, h * 0.13, 'rgba(255,255,255,0.18)') },
    live: (px, w, h, t, own) => { for (let i = 0; i < 5; i++) { const k = R(h * 0.17 - i * 3 + Math.sin(t * 1.4 + i) * 2); if (k > 0) px(R(w * 0.62) - k, R(h * 0.79) + i * 3, k * 2, 1, own[2]) } }
  },
  balloons: {
    paint: (px, w, h) => { sky(px, w, h, ['#6cb4e4', '#96cdee', '#c4e4f2', '#f2ecd4']); cloud(px, R(w * 0.7), R(h * 0.3), '#ffffff'); cloud(px, R(w * 0.15), R(h * 0.5), '#ffffff'); hills(px, w, h, h * 0.84, h * 0.04, 18, 4, '#8cc06a', '#aedb86'); hills(px, w, h, h * 0.94, h * 0.03, 12, 20, '#5fa04e') },
    live: (px, w, h, t, own) => { [[0.24, 0.3, 8, '#e5534b', '#ffd75a'], [0.55, 0.46, 6, own[1], '#f4f0e0'], [0.82, 0.24, 7, '#4fae8a', own[2]]].forEach(([fx, fy, r, a, b], i) => { const x = R(w * (fx as number) + Math.sin(t * 0.25 + i * 2) * 5); const y = R(h * (fy as number) + Math.sin(t * 0.5 + i) * 3); disc(px, x, y, r as number, a as string); px(x - 1, y - (r as number), 3, (r as number) * 2 + 1, b as string); px(x - 2, y + (r as number) + 4, 5, 3, '#8f5330'); px(x - 3, y + (r as number) + 1, 1, 3, '#5a3a26'); px(x + 3, y + (r as number) + 1, 1, 3, '#5a3a26') }) }
  }
} satisfies Record<string, Scene>
export type SceneId = keyof typeof SCENES

const SUITS: Record<Trait, SceneId> = {
  coffee: 'cafe', tea: 'sakura', gamer: 'invaders', books: 'library', neat: 'lake', messy: 'reef', plants: 'jungle', cats: 'cat', music: 'equalizer', sporty: 'peaks', night: 'city', joker: 'pond', quiet: 'forest', retro: 'synth',
  minimal: 'moon', collector: 'planet', foodie: 'ramen', social: 'balloons'
}
const OTHERS: SceneId[] = ['dunes', 'circuit', 'planet', 'lake']

/** The background somebody chose: always the same one for the same person. */
export function sceneFor(id: string, traits: readonly Trait[]): SceneId {
  let n = 7
  for (const c of id) n = (n * 31 + c.charCodeAt(0)) >>> 0
  const list = [...traits.map((t) => SUITS[t]).filter(Boolean), OTHERS[n % OTHERS.length]]
  return traits.includes('minimal') ? 'moon' : list[n % list.length]
}

const painted = new Map<string, HTMLCanvasElement>()
export function drawWallpaper(g: G, id: SceneId, x: number, y: number, w: number, h: number, ws: Workspace, t: number): void {
  const own: Own = [ws.pad.colors[0], ws.pad.colors[1], ws.mouse.accent]
  const key = `${id} ${w} ${h} ${own}`
  let c = painted.get(key)
  const s: Scene = SCENES[id]
  if (!c) {
    if (painted.size > 40) painted.clear()
    painted.set(key, (c = paint(w, h, (px) => s.paint(px, w, h, own))))
  }
  g.drawImage(c, x, y)
  s.live?.((a, b, pw, ph, col) => { g.fillStyle = col; g.fillRect(x + R(a), y + R(b), pw, ph) }, w, h, t, own)
}

// Pictures of the Christmas presents: what's inside (keys of PRESENT in shared/gifts), and how they're wrapped.
import { outline, paint, type Px } from '../room/art'
import { drawPresent, PRESENTS } from './seasons'

const made = new Map<string, HTMLCanvasElement>()
const keep = (key: string, make: () => HTMLCanvasElement): HTMLCanvasElement => {
  const c = made.get(key) ?? make()
  made.set(key, c)
  return c
}

/** Rows of a round thing, each as [left, width]. */
const round = (px: Px, x: number, y: number, rows: [number, number][], c: string) => rows.forEach(([l, w], i) => px(x + l, y + i, w, 1, c))
const BALL: [number, number][] = [[5, 7], [3, 11], [2, 13], [1, 15], [1, 15], [0, 17], [0, 17], [0, 17], [0, 17], [0, 17], [0, 17], [0, 17], [1, 15], [1, 15], [2, 13], [3, 11], [5, 7]]

const ART: Record<string, [number, number, (px: Px) => void]> = {
  duck: [22, 22, (px) => {
    px(7, 8, 9, 8, '#ffd23f'); px(8, 7, 7, 1, '#ffd23f'); px(3, 14, 16, 6, '#ffd23f'); px(5, 20, 12, 1, '#dd9f2c'); px(1, 13, 3, 3, '#ffd23f'); px(3, 18, 16, 2, '#f0b429')
    px(7, 15, 7, 3, '#f0b429'); px(7, 15, 6, 1, '#fff0a8'); px(16, 11, 4, 2, '#f08a3c'); px(16, 12, 4, 1, '#c9642a'); px(12, 9, 2, 2, '#3a1c14'); px(12, 9, 1, 1, '#fff')
    px(7, 5, 9, 2, '#fff6dc'); px(8, 2, 7, 3, '#c0453c'); px(6, 1, 6, 2, '#c0453c'); px(8, 2, 5, 1, '#e5736a'); px(4, 2, 3, 3, '#fff6dc')
  }],
  chocolates: [24, 18, (px) => {
    px(0, 0, 24, 18, '#8a2c2a'); px(0, 0, 24, 1, '#c0453c'); px(1, 1, 22, 16, '#f7e6bd'); px(0, 16, 24, 2, '#6b1f1e')
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
      const [x, y, c, l] = [2 + i * 5 + (i > 1 ? 1 : 0), 2 + j * 5, ['#6b3a22', '#8f5330', '#4b2517'][(i + j * 2) % 3], ['#ad6a3c', '#cf8f54', '#8f5330'][(i + j * 2) % 3]]
      px(x, y, 4, 4, c); px(x, y, 3, 1, l); if ((i + j) % 3 === 0) px(x + 1, y + 1, 2, 2, '#fff6dc'); if ((i + j) % 3 === 1) px(x + 1, y + 2, 2, 1, '#e5736a')
    }
  }],
  seeds: [22, 22, (px) => {
    px(3, 12, 16, 3, '#cf7a4c'); px(3, 12, 16, 1, '#e8a27a'); px(4, 15, 14, 6, '#b85f38'); px(5, 21, 12, 1, '#94482a'); px(15, 15, 3, 6, '#94482a'); px(4, 11, 14, 1, '#5a3423')
    px(10, 4, 2, 7, '#4f8f4a'); px(4, 4, 6, 3, '#6fbf5e'); px(5, 3, 4, 1, '#8fd87a'); px(6, 7, 4, 1, '#4f8f4a'); px(12, 2, 6, 3, '#6fbf5e'); px(13, 1, 5, 1, '#8fd87a'); px(12, 5, 4, 1, '#4f8f4a')
    px(8, 16, 6, 4, '#fff6dc'); px(9, 17, 4, 1, '#4f8f4a'); px(9, 18, 3, 1, '#b9b19c')
  }],
  mug: [24, 22, (px) => {
    px(1, 5, 17, 16, '#3f7f52'); px(1, 5, 3, 16, '#6fae78'); px(15, 5, 3, 16, '#2c5e3e'); px(2, 21, 15, 1, '#2c5e3e'); px(1, 4, 17, 2, '#fff6dc'); px(3, 5, 13, 1, '#5a3423')
    px(18, 8, 5, 2, '#3f7f52'); px(21, 9, 2, 8, '#2c5e3e'); px(18, 16, 5, 2, '#2c5e3e')
    px(9, 9, 1, 8, '#fff6dc'); px(5, 13, 9, 1, '#fff6dc'); px(7, 11, 1, 1, '#fff6dc'); px(11, 11, 1, 1, '#fff6dc'); px(7, 15, 1, 1, '#fff6dc'); px(11, 15, 1, 1, '#fff6dc')
    px(6, 1, 1, 2, '#ded5c2'); px(7, 0, 1, 1, '#ded5c2'); px(12, 0, 1, 2, '#ded5c2'); px(11, 2, 1, 1, '#ded5c2')
  }],
  novel: [20, 22, (px) => {
    px(1, 0, 16, 21, '#2f5688'); px(1, 0, 3, 21, '#22406a'); px(4, 0, 13, 1, '#6f9cd6'); px(17, 1, 2, 20, '#fff6dc'); px(18, 2, 1, 18, '#d9cba6'); px(1, 20, 17, 2, '#d9cba6'); px(1, 21, 18, 1, '#22406a')
    px(6, 4, 9, 1, '#ffd166'); px(7, 6, 7, 1, '#ffd166'); px(9, 10, 3, 5, '#fff0a8'); px(8, 11, 5, 3, '#fff0a8'); px(11, 10, 2, 3, '#2f5688'); px(6, 17, 9, 1, '#6f9cd6')
  }],
  plush: [22, 22, (px) => {
    px(3, 1, 3, 4, '#e8a25c'); px(13, 1, 3, 4, '#e8a25c'); px(4, 3, 1, 2, '#ffb3a0'); px(14, 3, 1, 2, '#ffb3a0'); px(2, 4, 15, 8, '#e8a25c'); px(3, 12, 13, 1, '#c97f3e'); px(8, 4, 1, 2, '#b8692c'); px(10, 4, 1, 2, '#b8692c')
    px(5, 7, 2, 2, '#3a1c14'); px(12, 7, 2, 2, '#3a1c14'); px(5, 7, 1, 1, '#fff'); px(12, 7, 1, 1, '#fff'); px(9, 9, 1, 1, '#d9625a'); px(8, 10, 1, 1, '#8f4c22'); px(10, 10, 1, 1, '#8f4c22')
    px(4, 13, 11, 8, '#e8a25c'); px(7, 14, 5, 6, '#ffe3bd'); px(2, 18, 4, 3, '#f3bd80'); px(13, 18, 4, 3, '#f3bd80'); px(4, 12, 11, 2, '#c0453c'); px(9, 13, 2, 2, '#ffd166')
    px(17, 13, 2, 7, '#c97f3e'); px(18, 10, 2, 4, '#c97f3e')
  }],
  ball: [19, 19, (px) => {
    round(px, 1, 1, BALL, '#fffaf0'); px(4, 14, 11, 3, '#ded5c2'); px(6, 17, 7, 1, '#ded5c2'); px(14, 6, 3, 8, '#ded5c2')
    px(7, 7, 5, 4, '#3a3f4c'); px(8, 6, 3, 1, '#3a3f4c'); px(8, 11, 3, 1, '#3a3f4c'); px(8, 1, 4, 2, '#3a3f4c'); px(1, 7, 2, 4, '#3a3f4c'); px(16, 7, 2, 4, '#3a3f4c'); px(4, 15, 3, 2, '#3a3f4c'); px(12, 15, 3, 2, '#3a3f4c')
    px(4, 4, 4, 1, '#3f6ea8'); px(5, 5, 1, 1, '#3f6ea8'); px(13, 12, 3, 1, '#c0453c'); px(12, 13, 2, 1, '#c0453c')
  }],
  organiser: [24, 18, (px) => {
    px(0, 0, 24, 18, '#ad6a3c'); px(0, 0, 24, 1, '#eab878'); px(1, 1, 22, 15, '#6b3a22'); px(0, 16, 24, 2, '#8f5330'); px(9, 1, 1, 15, '#cf8f54'); px(1, 9, 8, 1, '#cf8f54'); px(17, 1, 1, 15, '#cf8f54'); px(18, 7, 5, 1, '#cf8f54')
    px(2, 3, 5, 1, '#ffd166'); px(3, 5, 5, 1, '#e5534b'); px(2, 7, 5, 1, '#5fc08a'); px(2, 11, 3, 3, '#ff9f5a'); px(5, 12, 3, 3, '#6f9cd6'); px(11, 3, 4, 11, '#fff6dc'); px(12, 5, 2, 1, '#b9b19c'); px(12, 7, 2, 1, '#b9b19c'); px(12, 9, 2, 1, '#b9b19c'); px(19, 2, 3, 4, '#c9ccd6'); px(20, 9, 1, 6, '#c9ccd6')
  }],
  speaker: [16, 22, (px) => {
    px(0, 0, 16, 21, '#4a4f63'); px(0, 0, 16, 1, '#7d839b'); px(0, 0, 1, 21, '#7d839b'); px(14, 1, 2, 20, '#343848'); px(2, 21, 12, 1, '#23262f')
    px(6, 2, 4, 4, '#23262f'); px(7, 3, 2, 2, '#a9acb6'); px(4, 9, 8, 8, '#23262f'); px(3, 10, 10, 6, '#23262f'); px(5, 10, 6, 6, '#6c7188'); px(6, 11, 4, 4, '#343848'); px(7, 12, 1, 1, '#c9ccd6'); px(11, 18, 2, 1, '#6cf0c0')
  }],
  figure: [20, 24, (px) => {
    px(0, 0, 20, 24, '#7d4f94'); px(0, 0, 20, 1, '#b98acd'); px(18, 1, 2, 23, '#5b3670'); px(2, 4, 15, 16, '#dff1f6'); px(2, 4, 15, 1, '#a9cbd6'); px(3, 1, 9, 2, '#ffd166')
    px(8, 5, 4, 4, '#f3b98a'); px(7, 5, 6, 1, '#6cc6f0'); px(6, 6, 2, 3, '#6cc6f0'); px(12, 6, 2, 2, '#6cc6f0'); px(9, 7, 1, 1, '#3a1c14'); px(11, 7, 1, 1, '#3a1c14'); px(7, 9, 6, 5, '#c0453c'); px(9, 9, 2, 5, '#ffd166'); px(5, 9, 2, 3, '#f3b98a'); px(13, 7, 2, 3, '#f3b98a'); px(14, 5, 1, 2, '#c9ccd6'); px(8, 14, 2, 4, '#3f5a8c'); px(11, 14, 2, 4, '#3f5a8c'); px(6, 18, 8, 1, '#3a3f4c')
    px(13, 5, 3, 1, '#fff'); px(3, 6, 1, 6, '#fff'); px(2, 21, 8, 2, '#ffb3c9'); px(13, 21, 3, 2, '#fff6dc')
  }],
  stars: [24, 22, (px) => {
    round(px, 4, 6, [[5, 5], [3, 9], [2, 11], [1, 13], [1, 13], [1, 13], [1, 13], [1, 13], [2, 11], [3, 9]], '#3b3f7a'); px(8, 7, 5, 1, '#6a70b8'); px(6, 9, 1, 3, '#6a70b8')
    px(9, 9, 1, 1, '#fff0a8'); px(13, 8, 1, 1, '#fff'); px(11, 12, 2, 2, '#fff0a8'); px(15, 11, 1, 1, '#fff0a8'); px(8, 13, 1, 1, '#fff')
    px(4, 16, 15, 2, '#c9ccd6'); px(6, 18, 11, 3, '#8f94a8'); px(4, 21, 15, 1, '#6c7188')
    for (const [x, y] of [[2, 6], [21, 5], [11, 1]]) { px(x, y - 1, 1, 3, '#ffd166'); px(x - 1, y, 3, 1, '#ffd166') }
  }],
  console: [26, 20, (px) => {
    px(3, 0, 16, 8, '#5b6076'); px(3, 0, 16, 1, '#8f94a8'); px(5, 2, 12, 5, '#e8b23c'); px(6, 3, 6, 1, '#fff0a8'); px(13, 3, 3, 3, '#c0453c')
    px(0, 7, 22, 9, '#d9d3c4'); px(0, 7, 22, 1, '#fffaf0'); px(3, 7, 16, 2, '#3a3f4c'); px(0, 13, 22, 3, '#a8a293'); px(2, 10, 3, 2, '#c0453c'); px(6, 10, 3, 2, '#7d8194'); px(17, 10, 2, 2, '#5fc08a')
    px(22, 14, 2, 1, '#3a3f4c'); px(24, 14, 1, 3, '#3a3f4c'); px(13, 15, 13, 5, '#5b6076'); px(13, 15, 13, 1, '#8f94a8'); px(15, 17, 3, 1, '#fffaf0'); px(16, 16, 1, 3, '#fffaf0'); px(21, 17, 1, 1, '#e5534b'); px(23, 17, 1, 1, '#e5534b')
  }]
}

/** What's inside. An unknown one stays in its paper. */
export const giftPic = (present: string): HTMLCanvasElement => {
  const art = Object.hasOwn(ART, present) ? ART[present] : null
  return art ? keep(present, () => outline(paint(art[0], art[1], art[2]))) : wrapPic(0)
}

/** The paper of a present: always the same for the same one, here and under the tree. A seed for drawPresent. */
export const wrapOf = (giftId: string): number => [...giftId].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7) % PRESENTS
export const wrapPic = (seed: number): HTMLCanvasElement => keep(`wrap${seed}`, () => paint(18, 17, (_, g) => drawPresent(g, 9, 16, seed)))

/** Next to what somebody loves. */
export const heartPic = (): HTMLCanvasElement => keep('heart', () => outline(paint(9, 8, (px) => { round(px, 0, 0, [[1, 3], [0, 9], [0, 9], [0, 9], [1, 7], [2, 5], [3, 3], [4, 1]], '#e5534b'); px(5, 0, 3, 1, '#e5534b'); px(4, 1, 1, 1, '#c0453c'); px(1, 1, 2, 2, '#ffb3a0') })))

/** Consoles and other devices they're working with, switched on: up close on the desk, and a tile high in the office. Shapes only, no logos. */
import { outline, paint, type Px } from '../room/art'

type G = CanvasRenderingContext2D
type Size = 'big' | 'small'
interface Look {
  w: number
  h: number
  art: (px: Px) => void
  /** A light that's on: x, y, colour, and whether it flickers. */
  light?: [number, number, string, boolean?]
  /** Screens with something moving on them. */
  screens?: [number, number, number, number, string][]
}
const look = (w: number, h: number, art: Look['art'], light?: Look['light'], screens?: Look['screens']): Look => ({ w, h, art, light, screens })

const K = '#24262e'
const G1 = '#c9c6c0'
const G2 = '#9a978f'
const round = (px: Px, x: number, y: number, w: number, h: number, c: string) => { px(x + 1, y, w - 2, h, c); px(x, y + 1, w, h - 2, c) }
/** A clamshell with two screens. */
const clam = (c: string, l: string, d: string): Look => look(30, 28, (px) => { round(px, 1, 0, 28, 14, c); px(2, 0, 26, 1, l); px(1, 13, 28, 2, d); round(px, 0, 15, 30, 13, c); px(1, 26, 28, 2, d); px(2, 19, 2, 5, K); px(1, 20, 4, 3, K); px(26, 18, 2, 2, K); px(26, 22, 2, 2, K); px(24, 20, 1, 2, K); px(28, 20, 1, 2, K) }, [27, 13, '#6cf0a0'], [[7, 2, 16, 10, '#8fd8f0'], [8, 17, 14, 9, '#e8f0d8']])
const clamS = (c: string): Look => look(9, 9, (px) => { px(0, 0, 9, 4, c); px(0, 5, 9, 4, c); px(1, 4, 7, 1, K); px(1, 6, 1, 1, K) }, [8, 4, '#6cf0a0'], [[2, 1, 5, 2, '#8fd8f0'], [3, 6, 4, 2, '#e8f0d8']])

const DEVICES: Record<string, { big: Look; small: Look }> = {
  nes: {
    big: look(42, 18, (px) => { px(0, 0, 42, 16, G1); px(0, 0, 42, 2, '#e4e2dc'); px(0, 7, 42, 9, G2); px(2, 3, 24, 6, '#55524e'); px(3, 4, 22, 3, '#6b6862'); px(29, 2, 11, 5, '#2b2a2c'); px(3, 11, 4, 3, G1); px(9, 11, 4, 3, G1); px(20, 11, 4, 3, K); px(27, 11, 4, 3, K); px(2, 16, 5, 2, K); px(35, 16, 5, 2, K) }, [15, 12, '#ff4a3a']),
    small: look(14, 6, (px) => { px(0, 0, 14, 3, G1); px(0, 3, 14, 3, G2); px(1, 1, 8, 2, '#55524e'); px(10, 0, 3, 3, K) }, [2, 4, '#ff4a3a'])
  },
  snes: {
    big: look(40, 18, (px) => { round(px, 0, 3, 40, 13, '#c4c2cc'); px(1, 3, 38, 1, '#e4e2ea'); round(px, 11, 0, 18, 7, '#d6d4dc'); px(13, 1, 14, 3, '#6b6878'); px(5, 6, 4, 4, '#7a68b0'); px(31, 6, 4, 4, '#7a68b0'); px(18, 7, 4, 2, '#8d8a98'); px(2, 11, 36, 4, '#a5a2b0'); px(6, 12, 9, 2, K); px(25, 12, 9, 2, K); px(3, 16, 4, 2, K); px(33, 16, 4, 2, K) }, [20, 13, '#ff4a3a']),
    small: look(13, 7, (px) => { px(0, 1, 13, 5, '#c4c2cc'); px(4, 0, 5, 3, '#6b6878'); px(1, 2, 2, 2, '#7a68b0'); px(10, 2, 2, 2, '#7a68b0'); px(0, 5, 13, 2, '#a5a2b0') }, [6, 5, '#ff4a3a'])
  },
  n64: {
    big: look(42, 21, (px) => { px(14, 0, 14, 6, '#8d9096'); px(16, 1, 10, 3, '#d8d4c4'); px(4, 5, 34, 9, '#3c4048'); px(1, 8, 40, 7, '#3c4048'); px(5, 5, 32, 1, '#666c78'); px(10, 7, 3, 3, '#5a606a'); px(29, 7, 3, 3, '#c0453c'); px(0, 13, 8, 6, '#2a2d34'); px(34, 13, 8, 6, '#2a2d34'); px(11, 13, 8, 7, '#2a2d34'); px(23, 13, 8, 7, '#2a2d34'); for (const x of [2, 13, 25, 36]) px(x, 15, 4, 2, '#8d9096') }, [21, 9, '#ff4a3a']),
    small: look(14, 8, (px) => { px(5, 0, 4, 3, '#d8d4c4'); px(1, 2, 12, 4, '#3c4048'); px(0, 4, 3, 4, '#2a2d34'); px(4, 5, 2, 3, '#2a2d34'); px(8, 5, 2, 3, '#2a2d34'); px(11, 4, 3, 4, '#2a2d34'); px(10, 3, 1, 1, '#c0453c') }, [7, 4, '#ff4a3a'])
  },
  gamecube: {
    big: look(28, 25, (px) => { px(9, 0, 10, 2, '#4a4288'); px(9, 0, 2, 4, '#4a4288'); px(17, 0, 2, 4, '#4a4288'); round(px, 0, 3, 28, 20, '#6a5fb8'); px(1, 3, 26, 1, '#9a90e0'); round(px, 6, 5, 16, 8, '#564ca0'); round(px, 9, 6, 10, 6, '#c4c6d4'); px(0, 14, 28, 2, '#463c86'); for (const x of [3, 9, 16, 22]) px(x, 18, 3, 3, K); px(2, 23, 4, 2, K); px(22, 23, 4, 2, K) }, [14, 8, '#ffa63a']),
    small: look(10, 10, (px) => { px(3, 0, 4, 1, '#4a4288'); px(0, 1, 10, 8, '#6a5fb8'); px(0, 1, 10, 1, '#9a90e0'); px(3, 2, 4, 3, '#c4c6d4'); px(1, 7, 1, 1, K); px(4, 7, 2, 1, K); px(8, 7, 1, 1, K); px(1, 9, 8, 1, '#463c86') }, [5, 3, '#ffa63a'])
  },
  wii: {
    big: look(20, 28, (px) => { px(5, 0, 11, 24, '#f2f3f5'); px(5, 0, 2, 24, '#ffffff'); px(14, 0, 2, 24, '#c4c8d0'); px(9, 4, 2, 12, '#8ad4ff'); px(8, 3, 4, 14, 'rgba(110,200,255,0.4)'); px(9, 19, 2, 2, '#c4c8d0'); px(2, 24, 17, 4, '#8a8f9a'); px(2, 24, 17, 1, '#b4b9c4') }, [12, 21, '#6cf07a']),
    small: look(7, 11, (px) => { px(1, 0, 5, 9, '#f2f3f5'); px(5, 0, 1, 9, '#c4c8d0'); px(3, 2, 1, 4, '#6ac4ff'); px(0, 9, 7, 2, '#8a8f9a') }, [4, 7, '#6cf07a'])
  },
  switch: {
    big: look(40, 23, (px) => { round(px, 0, 0, 7, 19, '#3aa8c8'); round(px, 33, 0, 7, 19, '#e8564a'); px(6, 0, 28, 19, K); px(2, 4, 3, 3, K); px(3, 11, 1, 4, K); px(2, 12, 3, 1, K); px(35, 4, 1, 1, K); px(37, 4, 1, 1, K); px(36, 3, 1, 1, K); px(36, 5, 1, 1, K); px(35, 12, 3, 3, K); px(8, 17, 24, 6, '#34373f'); px(8, 17, 24, 1, '#565a64') }, [29, 20, '#6cf07a'], [[8, 2, 24, 14, '#8fd8a0']]),
    small: look(14, 8, (px) => { px(0, 0, 3, 7, '#3aa8c8'); px(11, 0, 3, 7, '#e8564a'); px(3, 0, 8, 7, K); px(3, 6, 8, 2, '#34373f') }, [10, 7, '#6cf07a'], [[4, 1, 6, 4, '#8fd8a0']])
  },
  gameboy: {
    big: look(18, 28, (px) => { round(px, 0, 0, 18, 28, '#cfccc4'); px(1, 0, 16, 1, '#efece4'); px(16, 2, 2, 24, '#a5a29a'); round(px, 2, 2, 14, 12, '#6b6a78'); px(3, 19, 5, 1, K); px(5, 17, 1, 5, K); px(3, 18, 5, 2, K); px(11, 19, 2, 2, '#a83a68'); px(14, 17, 2, 2, '#a83a68'); px(6, 24, 2, 1, G2); px(9, 24, 2, 1, G2); px(13, 23, 1, 3, G2); px(15, 23, 1, 3, G2) }, [3, 7, '#ff4a3a'], [[5, 4, 9, 8, '#a8b83a']]),
    small: look(7, 10, (px) => { px(0, 0, 7, 10, '#cfccc4'); px(1, 1, 5, 4, '#6b6a78'); px(1, 7, 2, 1, K); px(4, 7, 1, 1, '#a83a68'); px(5, 6, 1, 1, '#a83a68') }, [1, 5, '#ff4a3a'], [[2, 2, 3, 2, '#a8b83a']])
  },
  gba: {
    big: look(34, 18, (px) => { round(px, 0, 2, 34, 14, '#5a50a8'); px(2, 0, 30, 18, '#5a50a8'); px(3, 0, 28, 1, '#8a80d8'); px(3, 17, 28, 1, '#3f3680'); round(px, 8, 2, 18, 13, K); px(2, 7, 5, 2, '#c8c4dc'); px(3, 6, 2, 4, '#c8c4dc'); px(28, 8, 2, 2, '#c8c4dc'); px(31, 6, 2, 2, '#c8c4dc') }, [29, 13, '#6cf07a'], [[10, 4, 14, 9, '#a8e0f0']]),
    small: look(12, 7, (px) => { px(0, 1, 12, 5, '#5a50a8'); px(1, 0, 10, 7, '#5a50a8'); px(3, 1, 6, 5, K); px(1, 3, 1, 1, '#c8c4dc'); px(10, 3, 1, 1, '#c8c4dc') }, [10, 5, '#6cf07a'], [[4, 2, 4, 3, '#a8e0f0']])
  },
  ds: { big: clam('#c8ccd4', '#eceef2', '#9a9ea8'), small: clamS('#c8ccd4') },
  '3ds': { big: { ...clam('#2f9aa8', '#5cc4d0', '#1f6f7c'), screens: [[4, 2, 22, 10, '#8fd8f0'], [8, 17, 14, 9, '#f0d8a0']] }, small: { ...clamS('#2f9aa8'), screens: [[1, 1, 7, 2, '#8fd8f0'], [3, 6, 4, 2, '#f0d8a0']] } },
  ps1: {
    big: look(40, 17, (px) => { round(px, 0, 4, 40, 12, '#b8b9bd'); px(1, 4, 38, 1, '#dcdde0'); round(px, 10, 0, 20, 8, '#c6c7cb'); round(px, 13, 1, 14, 5, '#a4a5aa'); px(3, 6, 5, 2, '#8a8b90'); px(32, 6, 5, 2, '#8a8b90'); px(0, 11, 40, 4, '#96979c'); px(6, 12, 9, 2, K); px(25, 12, 9, 2, K); px(3, 15, 4, 2, K); px(33, 15, 4, 2, K) }, [5, 9, '#6cf07a']),
    small: look(13, 6, (px) => { px(0, 1, 13, 5, '#b8b9bd'); px(4, 0, 5, 3, '#a4a5aa'); px(0, 4, 13, 2, '#96979c'); px(2, 4, 3, 1, K); px(8, 4, 3, 1, K) }, [1, 3, '#6cf07a'])
  },
  ps2: {
    big: look(20, 28, (px) => { px(4, 0, 13, 25, '#1b1d25'); px(4, 0, 1, 25, '#3c404e'); px(12, 0, 5, 25, '#12141a'); for (let y = 2; y < 23; y += 3) px(5, y, 7, 1, '#30343f'); px(13, 4, 2, 9, '#2c4f9c'); px(2, 25, 17, 3, '#2a3a6c') }, [14, 17, '#6cf07a']),
    small: look(7, 11, (px) => { px(1, 0, 5, 10, '#1b1d25'); px(4, 1, 1, 4, '#2c4f9c'); px(1, 0, 1, 10, '#3c404e'); px(0, 10, 7, 1, '#2a3a6c') }, [4, 7, '#6cf07a'])
  },
  ps3: {
    big: look(42, 15, (px) => { px(3, 0, 36, 1, '#5a5e6a'); px(1, 1, 40, 5, '#16181e'); px(0, 5, 42, 8, '#1f222a'); px(0, 6, 42, 1, '#b8bcc8'); px(6, 2, 26, 1, '#3a3e4a'); px(7, 9, 20, 1, '#0a0b0e'); px(32, 9, 3, 2, K); px(37, 9, 2, 2, K); px(3, 13, 5, 2, K); px(34, 13, 5, 2, K) }, [30, 9, '#5ab4ff']),
    small: look(14, 5, (px) => { px(1, 0, 12, 1, '#5a5e6a'); px(0, 1, 14, 4, '#1b1d24'); px(0, 2, 14, 1, '#8a8f9c') }, [11, 3, '#5ab4ff'])
  },
  psp: {
    big: look(38, 17, (px) => { round(px, 0, 1, 38, 15, K); px(3, 0, 32, 17, K); px(4, 0, 30, 1, '#5a5e6a'); px(2, 6, 4, 1, G2); px(3, 5, 2, 3, G2); px(3, 11, 2, 2, G2); px(33, 5, 1, 1, '#ff8a9a'); px(35, 5, 1, 1, '#8ac4ff'); px(34, 4, 1, 1, '#8af0c0'); px(34, 6, 1, 1, '#d0a0ff') }, [34, 12, '#6cf07a'], [[7, 2, 24, 13, '#9ac0f0']]),
    small: look(13, 6, (px) => { px(0, 1, 13, 4, K); px(1, 0, 11, 6, K); px(1, 2, 1, 1, G2); px(11, 2, 1, 1, G2) }, [11, 4, '#6cf07a'], [[3, 1, 7, 4, '#9ac0f0']])
  },
  genesis: {
    big: look(42, 17, (px) => { round(px, 0, 2, 42, 13, '#1c1d22'); px(1, 2, 40, 1, '#4a4c56'); for (let i = -9; i <= 9; i++) { const k = Math.round(Math.sqrt(81 - i * i) * 0.45); px(20 + i, 5 - k + 1, 1, k * 2, '#30323a') } px(14, 4, 12, 2, '#0a0b0e'); px(13, 0, 14, 4, '#2a2c34'); px(3, 5, 5, 2, '#d8d8dc'); px(33, 5, 4, 3, '#c0392b'); px(0, 11, 42, 3, '#101116'); px(5, 12, 7, 1, G2); px(15, 12, 7, 1, G2); px(3, 15, 4, 2, K); px(35, 15, 4, 2, K) }, [31, 9, '#ff4a3a']),
    small: look(14, 6, (px) => { px(0, 1, 14, 5, '#1c1d22'); px(4, 0, 6, 3, '#3c3f4a'); px(5, 1, 4, 1, '#0a0b0e'); px(1, 2, 2, 1, '#d8d8dc'); px(11, 2, 2, 1, '#c0392b') }, [11, 4, '#ff4a3a'])
  },
  saturn: {
    big: look(40, 17, (px) => { round(px, 0, 3, 40, 12, '#4a4c56'); px(1, 3, 38, 1, '#767a88'); round(px, 9, 0, 22, 8, '#5a5d68'); round(px, 13, 2, 14, 4, '#41434c'); px(3, 6, 4, 3, '#3f6ea8'); px(33, 6, 4, 3, '#8a8d98'); px(0, 11, 40, 3, '#33353d'); px(7, 12, 8, 1, G2); px(25, 12, 8, 1, G2); px(3, 15, 4, 2, K); px(33, 15, 4, 2, K) }, [20, 9, '#6cf07a']),
    small: look(13, 6, (px) => { px(0, 1, 13, 5, '#4a4c56'); px(4, 0, 5, 3, '#6a6d78'); px(1, 2, 2, 1, '#3f6ea8'); px(0, 4, 13, 1, '#33353d') }, [6, 3, '#6cf07a'])
  },
  dreamcast: {
    big: look(32, 18, (px) => { round(px, 0, 2, 32, 14, '#eceae4'); px(1, 2, 30, 1, '#ffffff'); round(px, 7, 0, 18, 9, '#f8f7f2'); for (let i = 0; i < 4; i++) px(15 - i, 2 + i, 2 + i * 2, 1, '#cfccc4'); px(0, 11, 32, 4, '#c4c1b8'); for (const x of [4, 11, 18, 25]) px(x, 12, 4, 2, G2); px(2, 16, 4, 2, G2); px(26, 16, 4, 2, G2) }, [16, 8, '#ff9a3a']),
    small: look(11, 7, (px) => { px(0, 1, 11, 6, '#eceae4'); px(3, 0, 5, 3, '#ffffff'); px(0, 5, 11, 2, '#c4c1b8'); px(2, 5, 1, 1, G2); px(5, 5, 1, 1, G2); px(8, 5, 1, 1, G2) }, [5, 3, '#ff9a3a'])
  },
  xbox: {
    big: look(42, 20, (px) => { px(0, 0, 42, 17, '#1d1f22'); px(0, 0, 42, 1, '#484c52'); for (let i = 0; i < 8; i++) { px(4 + i * 2, i, 4, 1, '#34383e'); px(34 - i * 2, i, 4, 1, '#34383e') } for (let y = -5; y <= 5; y++) { const k = Math.round(Math.sqrt(27 - y * y)); px(21 - k, 7 + y, k * 2, 1, y < -1 ? '#8ae04a' : '#5ab82a') } px(3, 13, 12, 2, '#0c0d0f'); for (const x of [19, 24, 29, 34]) px(x, 13, 3, 2, '#5a5e66'); px(2, 17, 5, 3, K); px(35, 17, 5, 3, K) }, [17, 14, '#6cf07a']),
    small: look(14, 7, (px) => { px(0, 0, 14, 7, '#1d1f22'); px(0, 0, 14, 1, '#484c52'); px(5, 1, 4, 3, '#5ab82a'); px(6, 1, 2, 1, '#8ae04a'); px(1, 5, 4, 1, '#0c0d0f') }, [12, 5, '#6cf07a'])
  },
  xbox360: {
    big: look(20, 28, (px) => { for (let y = 0; y < 28; y++) { const k = Math.round(Math.abs(y - 14) / 7); px(5 - k, y, 11 + k * 2, 1, '#e8e9ea') } px(5, 1, 1, 26, '#ffffff'); px(14, 2, 2, 24, '#c0c3c8'); px(7, 3, 6, 9, '#c8ccd2'); px(8, 4, 1, 7, '#9a9ea6'); round(px, 7, 16, 6, 6, '#a4a8b0'); px(9, 18, 2, 2, '#f8f8f8') }, [8, 16, '#7af04a']),
    small: look(7, 11, (px) => { px(1, 0, 5, 11, '#e8e9ea'); px(0, 0, 7, 2, '#e8e9ea'); px(0, 9, 7, 2, '#e8e9ea'); px(2, 2, 2, 3, '#a8acb4'); px(2, 6, 3, 2, '#a4a8b0') }, [2, 6, '#7af04a'])
  },
  smarttv: {
    big: look(44, 28, (px) => { px(0, 0, 44, 25, '#1a1c22'); px(0, 0, 44, 1, '#4a4e5a'); px(8, 25, 4, 3, K); px(32, 25, 4, 3, K) }, [40, 23, '#ff4a3a'], [[2, 2, 40, 20, '#24406c']]),
    small: look(14, 10, (px) => { px(0, 0, 14, 9, '#1a1c22'); px(3, 9, 2, 1, K); px(9, 9, 2, 1, K) }, [12, 8, '#ff4a3a'], [[1, 1, 12, 7, '#24406c']])
  },
  phone: {
    big: look(14, 26, (px) => { round(px, 0, 0, 14, 26, '#1d1f26'); px(0, 2, 1, 22, '#5a5e6a'); px(5, 1, 4, 1, '#3a3e48') }, undefined, [[1, 3, 12, 20, '#7ac4f0']]),
    small: look(6, 10, (px) => { px(0, 0, 6, 10, '#1d1f26') }, undefined, [[1, 1, 4, 8, '#7ac4f0']])
  },
  tablet: {
    big: look(36, 26, (px) => { round(px, 0, 0, 36, 26, '#b8bcc6'); px(1, 1, 34, 24, '#1d1f26') }, [18, 1, '#6cf07a'], [[3, 3, 30, 20, '#f0d8a8']]),
    small: look(12, 9, (px) => { px(0, 0, 12, 9, '#1d1f26') }, undefined, [[1, 1, 10, 7, '#f0d8a8']])
  },
  watch: {
    big: look(14, 28, (px) => { px(3, 0, 8, 28, '#c0566a'); px(4, 1, 1, 26, '#e07a8a'); for (const y of [2, 4, 23, 25]) px(6, y, 2, 1, '#7a2a3a'); round(px, 0, 7, 14, 14, '#1d1f26'); px(13, 12, 1, 4, '#8a8f9c') }, undefined, [[2, 9, 10, 10, '#101420']]),
    small: look(6, 10, (px) => { px(1, 0, 4, 10, '#c0566a'); px(0, 2, 6, 6, '#1d1f26') }, undefined, [[1, 3, 4, 4, '#3a6ab0']])
  },
  raspberrypi: {
    big: look(36, 20, (px) => { px(0, 0, 36, 20, '#2f8a4a'); px(0, 0, 36, 1, '#5fb870'); for (let x = 3; x < 24; x += 2) { px(x, 1, 1, 1, '#f0d060'); px(x, 3, 1, 1, '#f0d060') } px(10, 7, 9, 8, K); px(11, 8, 7, 1, '#4a4e58'); px(22, 8, 5, 5, '#1c1e24'); px(30, 1, 6, 6, '#c4c8d0'); px(30, 8, 6, 5, '#c4c8d0'); px(30, 14, 6, 5, '#d8dce4'); px(4, 17, 5, 3, '#c4c8d0'); px(12, 17, 6, 3, '#c4c8d0') }, [3, 13, '#6cf07a', true]),
    small: look(12, 7, (px) => { px(0, 0, 12, 7, '#2f8a4a'); px(1, 0, 6, 1, '#f0d060'); px(3, 2, 3, 3, K); px(10, 1, 2, 2, '#c4c8d0'); px(10, 4, 2, 2, '#c4c8d0') }, [1, 5, '#6cf07a', true])
  },
  arduino: {
    big: look(36, 21, (px) => { px(0, 1, 34, 19, '#16808a'); px(34, 4, 2, 12, '#16808a'); px(0, 1, 34, 1, '#3aa8b0'); px(12, 2, 20, 2, K); px(14, 17, 18, 2, K); for (let x = 13; x < 32; x += 2) { px(x, 2, 1, 1, '#8a8f9c'); px(x, 18, 1, 1, '#8a8f9c') } px(0, 4, 8, 6, '#c4c8d0'); px(0, 14, 6, 5, K); px(17, 11, 14, 4, '#1c1e24'); px(18, 10, 12, 1, '#c4c8d0'); px(18, 15, 12, 1, '#c4c8d0'); px(11, 7, 3, 3, '#c0453c') }, [25, 7, '#ffb03a', true]),
    small: look(12, 7, (px) => { px(0, 0, 12, 7, '#16808a'); px(4, 0, 7, 1, K); px(5, 6, 6, 1, K); px(0, 1, 3, 2, '#c4c8d0'); px(6, 3, 4, 2, K) }, [4, 3, '#ffb03a', true])
  },
  vr: {
    big: look(38, 23, (px) => { px(5, 0, 28, 4, '#4a4e5a'); px(3, 2, 4, 10, '#4a4e5a'); px(31, 2, 4, 10, '#4a4e5a'); round(px, 0, 7, 38, 15, '#ecedf0'); px(2, 7, 34, 1, '#ffffff'); round(px, 3, 10, 32, 10, '#24262e'); px(5, 11, 12, 1, '#565a66'); px(17, 20, 4, 2, '#c4c8d0'); px(2, 21, 34, 1, '#b4b8c0') }, [32, 12, '#5ab4ff']),
    small: look(12, 8, (px) => { px(2, 0, 8, 1, '#4a4e5a'); px(1, 1, 1, 2, '#4a4e5a'); px(10, 1, 1, 2, '#4a4e5a'); px(0, 3, 12, 5, '#ecedf0'); px(1, 4, 10, 3, K) }, [9, 5, '#5ab4ff'])
  },
  router: {
    big: look(40, 26, (px) => { for (const x of [3, 19, 35]) { px(x, 0, 2, 17, '#2a2d36'); px(x, 0, 2, 1, '#5a5e6a') } round(px, 0, 16, 40, 9, '#343842'); px(1, 16, 38, 1, '#626876'); px(2, 25, 4, 1, K); px(34, 25, 4, 1, K) }, [6, 21, '#6cf07a', true]),
    small: look(13, 9, (px) => { px(1, 0, 1, 6, K); px(6, 0, 1, 6, K); px(11, 0, 1, 6, K); px(0, 5, 13, 4, '#343842'); px(0, 5, 13, 1, '#626876') }, [2, 7, '#6cf07a', true])
  }
}

export const DEVICE_IDS = Object.keys(DEVICES)
/** With its outline; null for a device we have no picture of. */
export const deviceSize = (id: string, size: Size): { w: number; h: number } | null => {
  const d = DEVICES[id]?.[size]
  return d ? { w: d.w + 2, h: d.h + 2 } : null
}

const drawn = new Map<string, HTMLCanvasElement>()

/** Draw a device that's switched on, standing on `y` with its middle at `cx`. `small` fits a 16-pixel tile. False if there's no such device. */
export function drawDevice(g: G, id: string, cx: number, y: number, size: Size, t: number): boolean {
  const d = DEVICES[id]?.[size]
  if (!d) return false
  const key = `${id} ${size}`
  let img = drawn.get(key)
  if (!img) drawn.set(key, (img = outline(paint(d.w, d.h, d.art))))
  const x0 = Math.round(cx - img.width / 2)
  const y0 = Math.round(y) - img.height
  const big = size === 'big'
  const r = (x: number, yy: number, w: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(x0 + 1 + x, y0 + 1 + yy, w, h) }
  if (big) { g.fillStyle = 'rgba(40,20,10,0.3)'; g.fillRect(x0 + 1, y0 + img.height - 1, img.width, 2) }
  g.drawImage(img, x0, y0)
  d.screens?.forEach(([x, yy, w, h, c], n) => {
    r(x, yy, w, h, c)
    if (id === 'watch' && big) { r(x + 4, yy + 2, 1, 4, '#ffffff'); r(x + 5, yy + 5, 3, 1, '#ff8a6a'); return }
    if (w < 6 || h < 4) { r(x + (Math.floor(t * 2 + n) % w), yy + h - 1, 1, 1, '#ffffff'); return }
    if (id === 'smarttv' || id === 'tablet' || id === 'phone') {
      // Tiles, one of them chosen
      const [a, b] = big ? [7, 5] : [3, 2]
      const cols = Math.floor((w - 1) / (a + 1))
      const rows = Math.floor((h - 1) / (b + 1))
      const at = Math.floor(t * 0.8) % (cols * rows)
      for (let i = 0; i < cols * rows; i++) { const [tx, ty] = [x + 1 + (i % cols) * (a + 1), yy + 1 + Math.floor(i / cols) * (b + 1)]; if (i === at) r(tx - 1, ty - 1, a + 2, b + 2, '#ffffff'); r(tx, ty, a, b, ['#e5534b', '#4cb782', '#3f8fd0', '#e0a83c', '#9a6ac8'][(i * 3) % 5]) }
      return
    }
    // A game: ground going by, somebody jumping
    r(x, yy + h - 2, w, 2, 'rgba(20,40,30,0.55)')
    const step = Math.floor(t * 6)
    for (let i = 0; i < w; i += 6) { const k = x + ((((i - step) % w) + w) % w); r(k, yy + h - 4, Math.min(2, x + w - k), 2, 'rgba(20,30,50,0.6)') }
    r(x + Math.floor(w / 3), yy + h - 4 - Math.round(Math.abs(Math.sin(t * 3)) * (h - 6)), 2, 2, '#c0392b')
  })
  if (d.light) {
    const [x, yy, c, flicker] = d.light
    if (big) { g.globalAlpha = 0.35; r(x - 1, yy - 1, 4, 4, c); g.globalAlpha = 1 }
    if (!flicker || (Math.sin(t * 9) + Math.sin(t * 23)) > -0.7) r(x, yy, big ? 2 : 1, big ? 2 : 1, c)
    if (id === 'router' && big) for (let i = 1; i < 6; i++) if ((t * (3 + i) + i) % 2 < 1.4) r(x + i * 5, yy, 2, 2, i === 5 ? '#ffb03a' : c)
  }
  return true
}

/** The people of the office: any mix of hair, clothes and hats. */
import type { LookSpec } from '../../../shared/office'
import { C, outline, paint, type Dir, type Px } from '../room/art'

/** Three shades each: normal, light, dark. */
export const HAIR = ['#6d3b22 #96582f #4b2517', '#d8a13c #f0c75e #a87820', '#2b2430 #4a4052 #191420', '#a83f39 #cf6a58 #7a2a2a', '#3a2a22 #5b4334 #241812', '#e0dcd2 #ffffff #b3ada2', '#5b3a6b #7f5692 #3e2549', '#3f8f8a #62b5ac #2b6765', '#e58aa8 #ffb3c9 #b85f80']
export const SKIN = ['#f3b98a #ffd2a6 #d68f63', '#a9693f #c3834f #86502d', '#7a4a2e #94603c #5e3620', '#e0a071 #f2bb8c #bd7c50', '#ffd9bd #ffeada #e3ab86']
export const TOPS = ['#c96442 #e58660 #9d4530', '#4f8f4a #74b364 #37693a', '#e0b23c #f3d27a #b0841f', '#3f8f8a #62b5ac #2b6765', '#7d4f94 #a072b6 #5b3670', '#3f6ea8 #6494cc #2c4f7e', '#d9776a #f0a090 #ab5048', '#dfe3e6 #ffffff #aab2ba', '#3a3d4a #5c6172 #262833', '#e07fa6 #f7a9c6 #b05a80']
export const PANTS = ['#3f5a8c #5b79ae #2c4070', '#6b4a7d #8a669c #4d3460', '#3f6b6a #5b908c #2b4e50', '#7a5236 #9c6e4a #5a3a26', '#4a4f5c #686e7e #343844', '#8c4a3f #ad655a #68332c']
export const HATS = ['#d8b25a #a87f34', '#b8463e #842e2c', '#3f6ea8 #2c4f7e', '#4f8f4a #37693a', '#3a3d4a #262833', '#e8e2d4 #b9b19c']

const three = (s: string) => s.split(' ') as [string, string, string]

export type Legs = 'stand' | 'sit' | 'kneel' | 0 | 1 | 2 | 3
export type Arms =
  | 'down' | 'type0' | 'type1' | 'write0' | 'write1' | 'mouse0' | 'mouse1' | 'chin' | 'up' | 'one' | 'phone' | 'book'
  | 'cup' | 'sip' | 'food' | 'bite' | 'box' | 'hit0' | 'hit1' | 'pour' | 'crimp0' | 'crimp1'
  /** With both hands on a mop, on their knees with a cloth, and with a phone in front of them. */
  | 'mop0' | 'mop1' | 'wipe0' | 'wipe1' | 'scroll0' | 'scroll1'
export type Face = 'plain' | 'blink' | 'talk' | 'happy' | 'sad'
export interface Pose { legs: Legs; arms: Arms; face: Face; /** The colour of their own mug, when that's what they drink from. */ mug?: string }

type Key = Record<string, string>
const HEAD = {
  down: ['....hhhhh...', '..hhHHHhhhh.', '.hHHHHHHHHhH', 'hHHHhHHHHHHH', 'HHHhHHHhHHHH', 'HHSSHHSSHHSH', 'HSSSSSSSSSSH', 'HSSESSSSESSH', 'sSSESSSSESSs', 'sSlSSSSSSlSs', '.SSSSmmSSSS.', '..sSSSSSSs..'],
  up: ['....hhhhh...', '..hhHHHhhhh.', '.hHHHHHHHHhH', 'hHHHhHHHhHHH', 'HHHhHHHHHhHH', 'HHHHHHHHHHHH', 'HHhHHHhHHHHH', 'HHHHHHHHHHdH', 'sHHHHHHHHdHs', 'sHdHHHHHdHHs', '.HHdHdHHdHH.', '..ddddddddd.'],
  side: ['...hhhhhh...', '.hhHHhhhhhh.', 'hHHHHHHHHHhh', 'HHHHhHHHHHHH', 'HHHhHHHhHHHH', 'HHHHHHSSHHS.', 'HHHHHSSSSSS.', 'HHHsSSSSESS.', 'dHHSsSSSESSS', '.dHSSSSSSSS.', '..dSSSSSSm..', '...sSSSSSs..']
}
const BALD = {
  down: ['....llSSS...', '..llSSSSSSS.', '.lSSSSSSSSSs', 'lSSSSSSSSSSs', 'SSSSSSSSSSSs', 'HSSSSSSSSSSH', 'HSSSSSSSSSSH', 'HSSESSSSESSH', 'sSSESSSSESSs', 'sSlSSSSSSlSs', '.SSSSmmSSSS.', '..sSSSSSSs..'],
  up: ['....llSSS...', '..llSSSSSSS.', '.lSSSSSSSSSs', 'lSSSSSSSSSSs', 'SSSSSSSSSSSs', 'HSSSSSSSSSSH', 'HHSSSSSSSSHH', 'HHHHHHHHHHHH', 'sHHHHHHHHdHs', 'sHdHHHHHdHHs', '.HHdHdHHdHH.', '..ssssssss..'],
  side: ['...llSSSS...', '.llSSSSSSSS.', 'lSSSSSSSSSSS', 'SSSSSSSSSSSS', 'SSSSSSSSSSSS', 'HHSSSSSSSSS.', 'HHHSSSSSSSS.', 'HHHsSSSSESS.', 'dHHSsSSSESSS', '.dHSSSSSSSS.', '..dSSSSSSm..', '...sSSSSSs..']
}

function rows(px: Px, x: number, y: number, art: string[], key: Key): void {
  art.forEach((r, j) => {
    for (let i = 0; i < r.length; i++) if (key[r[i]]) px(x + i, y + j, 1, 1, key[r[i]])
  })
}

const W = 22
const H = 34

function figure(dir: Dir, pose: Pose, k: LookSpec): HTMLCanvasElement {
  const side = dir === 'left' || dir === 'right'
  const back = dir === 'up'
  const [hc, hl, hd] = three(HAIR[k.hair % HAIR.length])
  const [sc, sl, sd] = three(SKIN[k.skin % SKIN.length])
  const [tc, tl, td] = three(TOPS[k.top % TOPS.length])
  const [pc, pl, pd] = three(PANTS[k.pants % PANTS.length])
  const { legs, arms, face } = pose
  const walk = typeof legs === 'number' ? legs : -1
  const step = walk < 0 ? 0 : [1, 0, -1, 0][walk]
  const bob = walk === 1 || walk === 3 ? 1 : 0
  const seated = legs === 'sit'
  const kneel = legs === 'kneel'
  const base = paint(W, H, (px) => {
    const top = 7 - bob + (seated ? 5 : kneel ? 6 : 0)
    const body = top + 12
    const skirt = k.outfit === 'dress'

    /* Legs */
    if (seated) {
      if (!back) {
        px(5, body + 7, 12, 3, skirt ? tc : pc)
        px(5, body + 9, 12, 1, skirt ? td : pd)
        px(5, body + 10, 4, 3, C.boot)
        px(13, body + 10, 4, 3, C.boot)
      }
    } else if (kneel) {
      if (side) { px(7, body + 6, 8, 3, skirt ? sc : pc); px(7, body + 8, 8, 1, skirt ? sd : pd); px(4, body + 7, 4, 2, C.boot) }
      else { px(5, body + 6, 5, 3, skirt ? sc : pc); px(12, body + 6, 5, 3, skirt ? sc : pc); px(5, body + 8, 12, 1, skirt ? sd : pd); if (back) { px(6, body + 8, 3, 1, C.boot); px(13, body + 8, 3, 1, C.boot) } }
    } else if (side) {
      const leg = (off: number, lift: number, c: string, boot: string) => {
        px(8 + off, body + 7, 5, 5 - lift + bob, c)
        px(8 + off, body + 12 - lift + bob, 6, 3, boot)
      }
      leg(-step * 3, step === 1 ? 1 : 0, skirt ? sd : pd, '#3d2217')
      leg(step * 3, step === -1 ? 1 : 0, skirt ? sc : pc, C.boot)
    } else {
      const leg = (x: number, lift: number) => {
        px(x, body + 7, 4, 5 - lift + bob, skirt ? sc : pc)
        px(x + 3, body + 7, 1, 5 - lift + bob, skirt ? sd : pd)
        px(x, body + 12 - lift + bob, 4, 3, C.boot)
        px(x, body + 14 - lift + bob, 4, 1, '#3d2217')
      }
      leg(6, step === 1 ? 2 : 0)
      leg(12, step === -1 ? 2 : 0)
      if (!skirt) px(10, body + 7, 2, 2, pd)
    }

    /* Clothes */
    const bx = side ? 7 : 6
    const bw = side ? 8 : 10
    px(bx, body, bw, 8, tc)
    if (side) px(bx, body, 2, 8, td)
    else px(bx, body, bw, 1, tl)
    if (k.outfit === 'overalls') {
      if (side) { px(8, body + 3, 7, 5, pc); px(9, body, 2, 3, pd); px(13, body + 3, 1, 5, pl) }
      else {
        px(7, body + 3, 8, 5, pc); px(7, body, 2, 4, pc); px(13, body, 2, 4, pc); px(14, body + 3, 1, 5, pd)
        if (back) px(9, body + 1, 4, 3, td)
        else { px(7, body + 3, 1, 1, '#f0c75e'); px(14, body + 3, 1, 1, '#f0c75e'); px(9, body + 4, 4, 2, pl) }
      }
    } else if (k.outfit === 'tee') {
      px(bx, body + 7, bw, 1, td)
      if (!side && !back) { px(9, body, 4, 1, sd); px(9, body + 3, 4, 2, tl) }
    } else if (k.outfit === 'hoodie') {
      px(bx, body + 6, bw, 2, td)
      if (back) { px(7, body, 8, 3, td); px(8, body, 6, 2, tl) }
      else if (side) px(6, body - 1, 4, 3, td)
      else { px(8, body, 6, 2, td); px(9, body + 2, 1, 2, '#fff6dc'); px(12, body + 2, 1, 2, '#fff6dc'); px(8, body + 5, 6, 2, tl) }
    } else if (k.outfit === 'blazer') {
      px(bx, body + 7, bw, 1, td)
      if (!side && !back) { px(9, body, 4, 5, '#fff6dc'); px(10, body + 1, 2, 5, k.top === 0 ? '#3f5a8c' : '#a83f39'); px(8, body, 1, 5, td); px(13, body, 1, 5, td) }
      else if (side) { px(13, body, 2, 5, '#fff6dc'); px(12, body, 1, 6, td) }
      else px(10, body + 5, 2, 3, td)
    } else if (skirt) {
      px(bx, body + 4, bw, 1, td)
      px(bx - 1, body + 6, bw + 2, 3, tc)
      px(bx - 1, body + 8, bw + 2, 1, td)
      if (!seated) px(bx - 1, body + 9, bw + 2, 1, tl)
      if (!side && !back) px(9, body, 4, 1, sc)
    } else {
      for (const y of [1, 3, 5, 7]) px(bx, body + y, bw, 1, k.top === 7 ? '#3f6ea8' : '#fff6dc')
      if (side) for (const y of [1, 3, 5, 7]) px(bx, body + y, 2, 1, '#d8cfb4')
    }
    const sleeve = k.outfit === 'overalls' || k.outfit === 'hoodie' || k.outfit === 'blazer'

    /* Arms. From the front: [x, y, height] of each sleeve, with the hand below it or on top. */
    const arm = (x: number, y: number, h: number, up = false) => {
      const cloth = sleeve ? h : Math.min(h, 3)
      px(x, y, 3, h, sc)
      px(x, up ? y + h - cloth : y, 3, cloth, tc)
      px(x, up ? y + h - cloth : y, 1, cloth, td)
      px(x, up ? y - 2 : y + h, 3, 2, sc)
    }
    const thing = (x: number, y: number) => {
      if (arms === 'cup' || arms === 'sip') { px(x, y, 4, 4, pose.mug ?? '#f7f3ea'); px(x, y, 4, 1, '#6b3a22'); px(x + 4, y + 1, 1, 2, pose.mug ?? '#d5cdbb') }
      else if (arms === 'food' || arms === 'bite') { px(x, y, 5, 3, '#eab878'); px(x, y + 1, 5, 1, '#5fa04e'); px(x, y + 2, 5, 1, '#cf8f54') }
    }
    if (side) {
      const s = (x: number, y: number, w: number, h: number, hx: number, hy: number) => { px(x, y, w, h, tc); px(x, y, 1, h, td); px(hx, hy, 2, 3, sc) }
      if (arms === 'type0' || arms === 'type1') s(11, body + 2, 5, 3, 16, body + (arms === 'type1' ? 1 : 2))
      else if (arms === 'cup' || arms === 'food') { s(11, body + 2, 4, 3, 15, body + 2); thing(16, body) }
      else if (arms === 'sip' || arms === 'bite') { s(11, body, 4, 3, 14, body - 2); thing(14, body - 4) }
      else if (arms === 'book') { s(11, body + 2, 4, 3, 15, body + 2); px(15, body - 2, 2, 7, '#7a2f3a'); px(17, body - 1, 3, 5, C.paperL) }
      else if (arms === 'box') { s(11, body + 2, 4, 3, 15, body + 3); px(14, body - 2, 7, 7, '#c49a62'); px(14, body - 2, 7, 1, '#eab878'); px(17, body - 2, 1, 7, '#e0c48c') }
      else if (arms === 'hit0') { px(11, body - 3, 3, 5, tc); px(11, body - 5, 3, 2, sc); px(10, body - 11, 5, 6, '#b8463e'); px(10, body - 11, 5, 1, '#e5736a'); px(12, body - 5, 1, 2, C.woodL) }
      else if (arms === 'hit1') { px(11, body + 1, 5, 3, tc); px(16, body + 1, 2, 3, sc); px(17, body - 3, 5, 6, '#b8463e'); px(17, body - 3, 5, 1, '#e5736a') }
      else if (arms === 'pour') { s(11, body + 1, 4, 3, 15, body + 1); px(16, body - 1, 5, 5, '#4f8f8a'); px(20, body, 2, 1, '#4f8f8a') }
      else if (arms === 'crimp0' || arms === 'crimp1') { const a = arms === 'crimp0' ? 0 : 1; s(11, body + 2, 4, 3, 15, body + 2 + a); px(17, body + 2, 2, 2, '#e8ecf0'); px(19, body + 3, 2, 1, '#3f6ea8'); px(20, body + 4, 1, 4, '#3f6ea8') }
      else if (arms === 'mop0' || arms === 'mop1') { const a = arms === 'mop0' ? 0 : 2; s(11, body + 1, 4, 3, 15, body + 1); for (let i = 0; i < 14; i++) px(15 + a + Math.floor(i / 5), body - 5 + i, 1, 1, C.woodL); px(15 + a, body + 9, 6, 2, '#d5dce3'); px(15 + a, body + 11, 6, 2, '#aab2ba') }
      else if (arms === 'wipe0' || arms === 'wipe1') { const a = arms === 'wipe0' ? 0 : 2; s(11, body + 2, 4, 3, 14 + a, body + 5); px(14 + a, body + 7, 5, 2, '#e5736a') }
      else if (arms === 'scroll0' || arms === 'scroll1') { s(11, body + 2, 4, 3, 15, body + 1); px(16, body - 3, 2, 5, '#30303a'); px(16, body - 2, 1, arms === 'scroll0' ? 3 : 2, '#a8d8ff') }
      else if (arms === 'up') { px(10, body - 6, 3, 7, tc); px(10, body - 8, 3, 2, sc) }
      else if (arms === 'one' || arms === 'phone' || arms === 'chin') { px(11, body - 1, 3, 4, tc); px(13, body - 3, 3, 2, sc); if (arms === 'phone') px(13, body - 8, 3, 7, '#30303a') }
      else { px(9 + step * 2, body + 1, 4, sleeve ? 5 : 3, tc); px(9 + step * 2, body + 1, 1, sleeve ? 5 : 3, td); if (!sleeve) px(9 + step * 2, body + 4, 4, 2, sc); px(9 + step * 3, body + 6, 3, 2, sc) }
    } else if (arms === 'up') { arm(3, top + 5, 8, true); arm(16, top + 5, 8, true) }
    else if (arms === 'phone') { arm(3, body + 1, 5); arm(16, top + 9, 5, true); px(16, top + 4, 3, 6, '#30303a') }
    else if (arms === 'one') { arm(3, body + 1, 5); arm(16, body - 2, 5, true) }
    else if (arms === 'chin') { arm(3, body + 1, 5); px(13, body - 1, 5, 3, tc); px(back ? 14 : 11, body - 3, 3, 2, sc) }
    else if (arms === 'book') {
      arm(3, body + 1, 4); arm(16, body + 1, 4)
      if (!back) { px(5, body + 2, 12, 7, '#7a2f3a'); px(6, body + 3, 10, 5, C.paperL); px(11, body + 3, 1, 5, C.paperD) }
    } else if (arms === 'type0' || arms === 'type1') {
      const a = arms === 'type0' ? 0 : 1
      if (back) {
        // Reaching for the keyboard: elbows out, hands in front
        px(3, body + a, 3, 5, tc); px(3, body + a, 1, 5, td); px(16, body + 1 - a, 3, 5, tc)
        if (!sleeve) { px(3, body + a, 3, 2, sc); px(16, body + 1 - a, 3, 2, sc) }
      } else { arm(3, body + a, 4); arm(16, body + 1 - a, 4) }
    } else if (arms === 'crimp0' || arms === 'crimp1') {
      const a = arms === 'crimp0' ? 0 : 1
      if (back) { px(3, body + 1 + a, 3, 5, tc); px(3, body + 1 + a, 1, 5, td); px(16, body + 2 - a, 3, 5, tc) }
      else { px(4, body + 2, 4, 3, tc); px(14, body + 2, 4, 3, tc); px(7, body + 3 + a, 2, 2, sc); px(13, body + 4 - a, 2, 2, sc); px(9, body + 4, 2, 2, '#e8ecf0'); px(11, body + 4, 2, 1, '#3f6ea8') }
    } else if (arms === 'mop0' || arms === 'mop1') {
      const a = arms === 'mop0' ? 0 : 4
      if (!back) { arm(3, body + 1, 3); arm(16, body + 1, 3); px(6, body + 3, 2, 2, sc) }
      else { px(3, body + 1, 3, 4, tc); px(16, body + 1, 3, 4, tc) }
      if (!back) { px(6 + a, body - 1, 1, 14, C.woodL); px(4 + a, body + 11, 6, 2, '#d5dce3'); px(4 + a, body + 13, 6, 1, '#aab2ba') }
    } else if (arms === 'wipe0' || arms === 'wipe1') {
      const a = arms === 'wipe0' ? 0 : 3
      arm(3, body + 1, 5)
      if (back) px(16, body, 3, 4, tc)
      else { px(14, body + 1, 4, 4, tc); px(12 + a, body + 5, 3, 2, sc); px(11 + a, body + 7, 6, 2, '#e5736a') }
    } else if (arms === 'scroll0' || arms === 'scroll1') {
      if (back) { px(3, body + 1, 3, 4, tc); px(16, body + 1, 3, 4, tc) }
      else { arm(3, body + 1, 3); arm(16, body + 1, 3); px(6, body + 3, 3, 2, sc); px(13, body + 3, 3, 2, sc); px(9, body, 4, 6, '#30303a'); px(10, body + 1, 1, 1, '#6b737d'); if (arms === 'scroll1') px(13, body + 2, 1, 2, sc) }
    } else if (arms === 'write0' || arms === 'write1') {
      const a = arms === 'write0' ? 0 : 1
      if (back) { px(3, body + 1, 3, 5, tc); px(3, body + 1, 1, 5, td); px(16, body, 4, 3, tc); px(18 + a, body - 2, 2, 3, sc); px(20 + a, body - 5, 1, 4, '#3f6ea8') }
      else { arm(3, body + 1, 4); arm(15 - a, body + 1, 3); px(14 - a, body + 5, 1, 3, '#3f6ea8') }
    } else if (arms === 'mouse0' || arms === 'mouse1') {
      const a = arms === 'mouse0' ? 0 : 1
      if (back) { px(3, body + 1, 3, 5, tc); px(3, body + 1, 1, 5, td); px(16, body + 1, 5, 3, tc); px(19 + a, body - 1, 3, 2, sc) }
      else { arm(3, body + 1, 4); arm(16 + a, body + 1, 4) }
    } else if (arms === 'cup' || arms === 'food') { arm(3, body + 1, 5); arm(15, body + 1, 3); thing(back ? 17 : 14, back ? body - 1 : body + 2) }
    else if (arms === 'sip' || arms === 'bite') { arm(3, body + 1, 5); arm(14, body - 1, 4, true); thing(back ? 16 : 10, top + 9) }
    else if (arms === 'box') {
      arm(3, body + 1, 4); arm(16, body + 1, 4)
      if (!back) { px(5, body, 12, 7, '#c49a62'); px(5, body, 12, 1, '#eab878'); px(10, body, 2, 7, '#e0c48c'); px(5, body + 6, 12, 1, '#8f6a34') }
    } else {
      const n = sleeve ? 5 : 5
      arm(3, body + 1 + (step > 0 ? -1 : 0), n)
      arm(16, body + 1 + (step < 0 ? -1 : 0), n)
    }

    /* Head */
    const key: Key = { H: hc, h: hl, d: hd, S: sc, s: sd, l: sl, E: '#2a1a1a', m: '#b5654a' }
    const set = k.style === 'bald' ? BALD : HEAD
    if (k.style === 'curly') {
      // A cloud of curls behind the face
      for (const [x, y, w, h] of side ? [[2, 0, 13, 9], [1, 2, 4, 9], [4, -2, 9, 3]] : [[3, 0, 16, 10], [2, 2, 18, 6], [6, -2, 10, 3]]) { px(x, top + y, w, h, hc); px(x, top + y, w, 1, hl) }
      if (side) px(1, top + 9, 4, 3, hd)
      else for (const x of [3, 16]) px(x, top + 9, 3, 2, hd)
    }
    if (k.style === 'long' && !back) {
      if (side) { px(4, top + 6, 5, 11, hc); px(4, top + 16, 5, 1, hd) }
      else { px(4, top + 6, 2, 10, hc); px(16, top + 6, 2, 10, hc); px(4, top + 15, 2, 1, hd); px(16, top + 15, 2, 1, hd) }
    }
    if (k.style === 'bob' && !back) {
      if (side) { px(4, top + 5, 5, 7, hc); px(4, top + 11, 5, 1, hd) }
      else { px(4, top + 4, 2, 8, hc); px(16, top + 4, 2, 8, hc); px(4, top + 11, 2, 1, hd); px(16, top + 11, 2, 1, hd) }
    }
    rows(px, 5, top, side ? set.side : set[dir as 'up' | 'down'], key)
    if (back) {
      if (k.style === 'long') { px(6, top + 11, 10, 6, hc); px(6, top + 16, 10, 1, hd); px(9, top + 11, 1, 5, hl) }
      if (k.style === 'bob') { px(4, top + 4, 2, 8, hc); px(16, top + 4, 2, 8, hc); px(5, top + 11, 12, 1, hd) }
      if (k.style === 'ponytail') { px(10, top + 5, 3, 2, tl); px(9, top + 7, 5, 9, hc); px(10, top + 7, 1, 8, hl); px(10, top + 16, 3, 1, hd) }
      if (k.style === 'curly') for (const [x, y] of [[6, 3], [11, 2], [14, 6], [8, 7], [5, 9], [12, 9]]) px(x, top + y, 3, 1, hl)
    } else if (k.style === 'ponytail') {
      if (side) { px(3, top + 4, 3, 3, tl); px(1, top + 6, 4, 9, hc); px(2, top + 6, 1, 8, hl); px(2, top + 15, 2, 1, hd) }
      else px(17, top + 7, 2, 8, hc)
    }
    if (k.style === 'bun') { const bx2 = side ? 3 : 9; px(bx2, top - 3, 5, 4, hc); px(bx2 + 1, top - 3, 3, 1, hl); px(bx2, top, 5, 1, hd) }
    if (k.style === 'spiky') for (const [x, h] of [[5, 2], [8, 3], [11, 4], [14, 3]] as const) { px(x, top - h + 1, 2, h, hc); px(x, top - h + 1, 1, h, hl) }
    if (k.beard && !back) {
      if (side) { px(9, top + 9, 7, 3, hc); px(9, top + 11, 6, 1, hd); px(14, top + 10, 1, 1, '#b5654a') }
      else { px(6, top + 9, 10, 3, hc); px(7, top + 11, 8, 1, hd); px(10, top + 10, 2, 1, '#b5654a'); px(8, top + 9, 6, 1, sc) }
    }

    /* Faces */
    if (!back) {
      const eyes = side ? [13] : [8, 13]
      if (face === 'blink' || face === 'happy') for (const x of eyes) { px(x, top + 7, 1, 1, sc); px(side ? x : x === 8 ? 7 : 13, top + 8, 2, 1, '#2a1a1a'); if (face === 'happy') { px(side ? x : x === 8 ? 7 : 13, top + 8, 2, 1, sc); px(side ? x : x === 8 ? 7 : 13, top + 7, 2, 1, '#2a1a1a') } }
      if (face === 'talk') px(side ? 13 : 10, top + 10, 2, 2, '#7a2f2a')
      if (face === 'happy') px(side ? 12 : 9, top + 10, side ? 3 : 4, 1, '#7a2f2a')
      if (face === 'sad') { px(side ? 12 : 9, top + 11, side ? 3 : 4, 1, '#7a2f2a'); if (!side) { px(7, top + 6, 2, 1, hd); px(13, top + 6, 2, 1, hd) } }
      if (k.glasses) {
        if (side) { px(12, top + 6, 3, 1, '#2f2a36'); px(12, top + 9, 3, 1, '#2f2a36'); px(15, top + 7, 1, 2, '#2f2a36'); px(8, top + 7, 4, 1, '#2f2a36') }
        else { for (const x of [6, 12]) { px(x, top + 6, 4, 1, '#2f2a36'); px(x, top + 9, 4, 1, '#2f2a36'); px(x, top + 7, 1, 2, '#2f2a36'); px(x + 3, top + 7, 1, 2, '#2f2a36') } px(10, top + 7, 2, 1, '#2f2a36') }
      }
    }

    // In front of the face; and at a desk that hides their hands, held up where it can be seen
    if (!side && !back) {
      if (arms === 'sip') { px(14, top + 11, 3, 2, sc); thing(10, top + 9) }
      else if (arms === 'cup' && pose.mug && seated) { px(17, body, 2, 3, sc); thing(14, body - 1) }
    }

    /* Hats */
    const [c1, c2] = HATS[k.hatColor % HATS.length].split(' ')
    if (k.hat === 'straw') {
      px(6, top - 2, 10, 5, c1); px(6, top + 1, 10, 1, c2); px(side ? 5 : 3, top + 3, side ? 15 : 16, 1, c1); px(side ? 5 : 3, top + 4, side ? 15 : 16, 1, c2)
    } else if (k.hat === 'cap') {
      px(6, top - 1, 10, 4, c1); px(5, top + 1, 12, 3, c1); px(7, top - 1, 7, 1, 'rgba(255,255,255,0.35)')
      if (side) px(13, top + 3, 7, 1, c2)
      else if (back) px(9, top + 3, 4, 1, c2)
      else { px(5, top + 3, 12, 2, c2); px(6, top + 3, 10, 1, c1) }
    } else if (k.hat === 'beanie') {
      px(6, top - 2, 10, 4, c1); px(5, top, 12, 3, c1); px(5, top + 2, 12, 2, c2); px(10, top - 4, 3, 3, '#fff6dc'); for (let x = 6; x < 16; x += 2) px(x, top + 2, 1, 2, c1)
    } else if (k.hat === 'beret') {
      px(4, top, 14, 3, c1); px(6, top - 2, 11, 2, c1); px(7, top - 2, 7, 1, 'rgba(255,255,255,0.3)'); px(4, top + 2, 14, 1, c2); px(11, top - 4, 1, 2, c2)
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

const cache = new Map<string, HTMLCanvasElement>()
const keyOf = (k: LookSpec) => `${k.hair}${k.style}${k.skin}${k.outfit}${k.top}${k.pants}${k.hat}${k.hatColor}${+k.glasses}${+k.beard}`
const keys = new WeakMap<LookSpec, string>()

/** Somebody with their feet at (x, y). `shadow` off for people on chairs. */
export function drawPerson(g: CanvasRenderingContext2D, x: number, y: number, dir: Dir, pose: Pose, look: LookSpec, shadow = true): void {
  let k = keys.get(look)
  if (!k) keys.set(look, (k = keyOf(look)))
  const key = `${k}${dir}${pose.legs}${pose.arms}${pose.face}${pose.mug ?? ''}`
  let c = cache.get(key)
  if (!c) {
    // Enough for every pose of a full office
    if (cache.size > 2500) cache.clear()
    cache.set(key, (c = figure(dir, pose, look)))
  }
  if (shadow) {
    g.fillStyle = 'rgba(50,20,10,0.28)'
    g.fillRect(Math.round(x) - 7, Math.round(y) - 2, 14, 3)
    g.fillRect(Math.round(x) - 5, Math.round(y) - 3, 10, 5)
  }
  g.drawImage(c, Math.round(x) - c.width / 2, Math.round(y) - c.height + 1)
}

/** Head and shoulders, for cards. */
export function portrait(look: LookSpec, face: Face = 'plain'): HTMLCanvasElement {
  return paint(26, 26, (px, g) => {
    px(0, 0, 26, 26, '#8fb8a8')
    px(0, 0, 26, 9, '#9cc4b2')
    for (let y = 3; y < 24; y += 7) for (let x = 2 + (y % 2) * 4; x < 26; x += 8) px(x, y, 1, 3, '#b4d6c0')
    const f = figure('down', { legs: 'stand', arms: 'down', face }, look)
    g.drawImage(f, 1, 0, 24, 26, 1, 0, 24, 26)
  })
}

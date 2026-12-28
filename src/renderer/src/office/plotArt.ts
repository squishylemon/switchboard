/** Things in the garden and the car park as they stand there: with snow on them, their lights at night, and the studio's signs. */
import { sizeOf, TILE, type OfficeState, type Placed } from '../../../shared/office'
import { familyOf, FREE_SIGN, SIGN_PLACES, type Lot, type SignPlace, type Signs } from '../../../shared/plot'
import { partsOf } from '../../../shared/catalog'
import { paint } from '../room/art'
import { SIGN_GLOWS, signSize, signSpot, type SignSpec } from './signArt'
import type { Lamp } from './world'

const capped = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>()
/** The same picture with snow on top of everything that sticks out of it. */
export function snowOn(img: HTMLCanvasElement): HTMLCanvasElement {
  let s = capped.get(img)
  if (s) return s
  const { width: w, height: h } = img
  const { data } = img.getContext('2d')!.getImageData(0, 0, w, h)
  s = paint(w, h + 2, (px, g) => {
    g.drawImage(img, 0, 2)
    for (let x = 0; x < w; x++) {
      let y = 0
      while (y < h && data[(y * w + x) * 4 + 3] < 200) y++
      // Only what looks up: nothing at the foot of it
      if (y > h - 5) continue
      px(x, y, 1, 3, '#f4f8ff'); px(x, y + 3, 1, 1, '#cddcf0')
    }
  })
  capped.set(img, s)
  return s
}

/** What gives light: where, how wide, and whether it's a fire. Outside from the middle of its tiles and above their front edge, inside from the top of the picture. */
const OUTSIDE: Record<string, { at: [number, number][]; r: number; fire?: true }> = {
  gardenlantern: { at: [[0, 22]], r: 44 }, firepit: { at: [[0, 16]], r: 58, fire: true }, kiosk: { at: [[0, 35]], r: 46 }, treehouse: { at: [[-9, 57]], r: 34 }, shed: { at: [[11, 25]], r: 30 }, charger: { at: [[0, 29]], r: 20 }, carwash: { at: [[0, 46]], r: 44 }
}
const INSIDE: Record<string, { down: number; r: number; fire?: true }> = {
  standinglamp: { down: 8, r: 66 }, floorlantern: { down: 12, r: 44 }, candles: { down: 8, r: 40, fire: true }, sconce: { down: 6, r: 44 }, heater: { down: 16, r: 46, fire: true }, stove: { down: 18, r: 26, fire: true }
}
const flicker = (r: number, seed: number, t: number, still: boolean): number => (still ? r : r + 2 * Math.sin(t * 6 + seed))

export function outsideLamps(p: Placed, t: number, still: boolean): Lamp[] {
  const { family, style } = partsOf(p.item)
  if (!family) return []
  const { w, h } = sizeOf(p)
  const [x, y] = [p.x * TILE + (w * TILE) / 2, (p.y + h) * TILE]
  if (family.id === 'streetlamp') return (['round', 'bevel'].includes(style?.details.edge ?? '') ? [[0, 48]] : [[-5, 35], [5, 35]]).map(([dx, up]) => ({ x: x + dx, y: y - up, r: 66, a: 0.8 }))
  const l = OUTSIDE[family.id]
  return l ? l.at.map(([dx, up]) => ({ x: x + dx, y: y - up, r: l.fire ? flicker(l.r, p.x, t, still) : l.r, a: 0.8 })) : []
}
/** (x, y): the top-left corner of its picture, `w` wide. */
export function craftedLamp(p: Placed, x: number, y: number, w: number, t: number, still: boolean): Lamp | null {
  const l = INSIDE[familyOf(p.item)]
  return l ? { x: x + (w >> 1), y: y + l.down, r: l.fire ? flicker(l.r, p.x, t, still) : l.r, a: 0.8 } : null
}

/** All signs there are, ready to be drawn. */
export function signsOf(state: Pick<OfficeState, 'sign' | 'name' | 'tier'>): SignSpec[] {
  const s: Signs = state.sign ?? { text: '' }
  return (['path', 'roof', 'road'] as SignPlace[]).flatMap((place) => {
    const is = s[place] ?? (place === 'path' ? FREE_SIGN : null)
    return is && SIGN_PLACES[is.shape].includes(place) ? [{ ...is, glow: SIGN_GLOWS[is.glow] ? is.glow : 0, place, text: s.text || state.name, tier: state.tier }] : []
  })
}
/** Its picture: the top-left corner and the size, without the outline. */
export function signBox(spec: SignSpec): { x: number; y: number; w: number; h: number } {
  const at = signSpot(spec)
  const { w, h } = signSize(spec)
  return { x: at.x - ((w - 2) >> 1), y: at.y - (h - 2), w: w - 2, h: h - 2 }
}

/** What of the car park is painted on the ground, as a key. */
export const lotKey = (lot: Lot | undefined): string => (lot ? `${lot.level >= 3 ? 3 : lot.level} ${lot.surface} ${lot.marking} ${lot.paint}` : '')

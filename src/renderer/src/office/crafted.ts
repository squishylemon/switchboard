/**
 * The pictures of the catalogue (shared/catalog): one drawing for each family, which every style fills with its own materials and details.
 *
 * How to draw a family
 * 1. Pick the file in crafted/ for it and add an entry under the family's id. A new file goes into DRAWINGS below, once.
 * 2. Give its size in pixels. A tile is 16: something 2 wide is about 30, and as high as it looks (a bench 24, a cupboard 28 to 46).
 *    `up` is the gap below it: 1 for most, 0 for what stands at the front. On the wall it's the height above the floor line (wall: 48).
 * 3. Draw from the back to the front with the pen `p`; [0, 0] is the top left:
 *      p.legs(x, y, w, h)       p.box(x, y, w, h, material, pattern?)   p.top(x, y, w, depth)   p.cushion(x, y, w, h)
 *      p.doors(x, y, w, h, n)   p.oval(cx, cy, rx, ry, material)        p.ornament(x, y, w)     p.pattern(x, y, w, h, material)
 *      p.glow(x, y, w, h)       p.px(x, y, w, h, colour)
 *    Materials are p.main, p.second, p.trim and p.accent, each [normal, light, dark]. Take colours from there; fixed ones only for
 *    what is always the same (glass, leaves, food). Then use legs, pattern and ornament at least once each: they make a style more than a colour.
 * 4. Turning: with `turns: 2` or 4, p.turn === 1 is the back. For the sides (turns: 4) and a quarter turn (quarter) add `side`, facing left;
 *    facing right is made from it.
 * 5. The outline and the mirror image come by themselves. Nothing is drawn before somebody sees it, so just draw, without keeping anything.
 * Examples: `sideboard` in work.ts (stands), `wallmirror` in walls.ts (hangs), `bench` in seating.ts (four ways).
 * A family without a drawing gets a plain stand-in, and so does an item from a later version.
 */
import { measure } from '../../../shared/arrange'
import { partsOf, PLAIN_STYLE } from '../../../shared/catalog'
import type { Style } from '../../../shared/catalog/types'
import { ITEM } from '../../../shared/office'
import { DECOR } from './crafted/decor'
import { FUN } from './crafted/fun'
import { GARDEN } from './crafted/garden'
import { KITCHEN } from './crafted/kitchen'
import { PARKING } from './crafted/parking'
import { Pen, type Drawing, type Drawings } from './crafted/pen'
import { RUGS } from './crafted/rugs'
import { SEATING } from './crafted/seating'
import { WALLS } from './crafted/walls'
import { WORK } from './crafted/work'
import type { Art } from './furniture'

const DRAWINGS: Drawings = { ...SEATING, ...WORK, ...KITCHEN, ...FUN, ...DECOR, ...WALLS, ...RUGS, ...GARDEN, ...PARKING }

/** Plain, but in the materials of its style and as large as its tiles. */
function standIn(kind: string, w: number, h: number): Drawing {
  if (kind === 'floor') return { w: w * 16 - 2, h: h * 16 - 2, up: 1, bare: true, draw: (p) => { p.box(0, 0, p.w, p.h, p.trim, false, 'round'); p.box(2, 2, p.w - 4, p.h - 4, p.main, true, 'square'); p.ornament(4, p.h >> 1, p.w - 8) } }
  if (kind === 'wall') return { w: w * 16 - 4, h: 20, up: 18, draw: (p) => { p.box(0, 0, p.w, 20); p.box(2, 2, p.w - 4, 16, p.second, true, 'square'); p.ornament(3, 10, p.w - 6) } }
  return { w: w * 16 - 2, h: h * 16 + 8, up: 1, draw: (p) => {
    const d = h * 16 - 9
    p.legs(1, p.h - 5, p.w - 2, 5)
    p.box(0, d, p.w, p.h - d - 4, p.second, true)
    p.top(0, 0, p.w, d)
    p.ornament(2, p.h - 8, p.w - 4)
  } }
}

function drawingOf(id: string): Drawing {
  const own = DRAWINGS[id.slice(0, id.indexOf('.'))]
  if (own && partsOf(id).family) return own
  const { kind, w, h } = ITEM[id]
  return { ...standIn(kind, w, h), side: standIn(kind, h, w) }
}

/** The picture of something from the catalogue or from a later version; null for what draws itself. */
export function craftedArt(id: string): Art | null {
  if (!id.includes('.') && Object.hasOwn(ITEM, id)) return null
  const style: Style = partsOf(id).style ?? PLAIN_STYLE
  const art = ({ draw, over, ...v }: Drawing | NonNullable<Drawing['side']>): Art => ({ ...v, draw: (px, tint, turn, g) => { const p = new Pen(px, g, style, v.w, v.h, turn, tint); draw(p); over?.(p) }, side: undefined })
  const d = drawingOf(id)
  return { ...art(d), side: d.side && art(d.side) }
}

/** For what people or cars go under: the part behind them and the part in front, both as large as the whole picture. Null for everything else. */
export function craftedParts(id: string): { under: Art; over: Art } | null {
  const { draw, over, side: _, ...v } = drawingOf(id)
  if (!over) return null
  const style: Style = partsOf(id).style ?? PLAIN_STYLE
  const part = (f: Drawing['draw']): Art => ({ ...v, draw: (px, tint, turn, g) => f(new Pen(px, g, style, v.w, v.h, turn, tint)) })
  return { under: part(draw), over: part(over) }
}

// "Auto decorate" has to know what hides what.
measure((id) => { const { up = 0, h } = drawingOf(id); return [up, up + h] })

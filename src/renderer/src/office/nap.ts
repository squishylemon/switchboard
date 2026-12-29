/** Lying on a daybed: the person on their back, their head on its roll at the left, and the bed's own blanket over their legs. */
import type { Placed } from '../../../shared/office'
import { sprite } from './furniture'
import { drawPerson, type Face } from './people'
import { bareHead } from './seasons'
import type { Actor } from './sim'

type G = CanvasRenderingContext2D

/** A daybed only stands one way; (a.x, a.y) is the seat in its middle. */
export function drawLying(g: G, a: Actor, p: Placed, face: Face, still: boolean, t: number): void {
  const x = Math.round(a.x)
  const y = Math.round(a.y) - 9
  g.save()
  g.translate(x + 14, y)
  g.rotate(-Math.PI / 2)
  g.imageSmoothingEnabled = false
  drawPerson(g, 0, 0, 'down', { legs: 'stand', arms: 'down', face }, bareHead(a.look), false)
  g.restore()
  // The strip of blanket on the bed, stretched from their waist to their feet. It goes up and down a little as they breathe.
  const img = sprite(p)?.img
  if (!img) return
  const up = still || Math.sin(t * 1.6) < 0 ? 0 : 1
  g.fillStyle = '#3a1c14'
  g.fillRect(x - 1, y - 8 - up, 18, 16 + up)
  g.imageSmoothingEnabled = false
  g.drawImage(img, 31, 10, 7, 10, x, y - 7 - up, 16, 15 + up)
}

/** What the office's pixel art is drawn with: original pictures, made in code at 1:1 on small canvases. */

export const C = {
  line: '#3a1c14', woodD: '#6b3a22', wood: '#8f5330', woodM: '#ad6a3c', woodL: '#cf8f54', woodH: '#eab878',
  paper: '#f7e6bd', paperD: '#e0c48c', paperL: '#fff6dc', ink: '#5b3320', add: '#3f8f3a', del: '#c0392b',
  hair: '#6d3b22', hairH: '#96582f', hairD: '#4b2517', skin: '#f3b98a', skinD: '#d68f63', skinH: '#ffd2a6',
  shirt: '#c96442', shirtD: '#9d4530', shirtH: '#e58660', pants: '#3f5a8c', pantsD: '#2c4070', pantsH: '#5b79ae', boot: '#5a3423'
}

export type Px = (x: number, y: number, w: number, h: number, c: string) => void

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
export function outline(src: HTMLCanvasElement, color = C.line): HTMLCanvasElement {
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

export type Dir = 'down' | 'up' | 'left' | 'right'

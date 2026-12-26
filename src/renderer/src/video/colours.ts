/** Colours: reading them from the project's own pictures, and keeping everything readable. */
import type { PictureRef } from '../../../shared/storyboard'

type Hsl = [h: number, s: number, l: number]
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
export const rgb = (c: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as [number, number, number]
const hex = (c: number[]) => `#${c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('')}`
export const alpha = (c: string, a: number) => `rgba(${rgb(c).join()},${a})`
export const mix = (a: string, b: string, k: number) => { const [x, y] = [rgb(a), rgb(b)]; return hex(x.map((v, i) => v + (y[i] - v) * k)) }
function toHsl(r: number, g: number, b: number): Hsl {
  ;[r, g, b] = [r / 255, g / 255, b / 255]
  const [hi, lo] = [Math.max(r, g, b), Math.min(r, g, b)]
  const d = hi - lo
  const l = (hi + lo) / 2
  if (!d) return [0, 0, l]
  const h = hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h * 60, d / (1 - Math.abs(2 * l - 1)), l]
}
export function hsl(h: number, s: number, l: number): string {
  const f = (n: number) => { const k = (n + h / 30 + 1200) % 12; return (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255 }
  return hex([f(0), f(8), f(4)])
}
const light = (c: string) => { const [r, g, b] = rgb(c).map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4 }); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
/** 1 to 21, as in the rules for accessible text. */
export const contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
/** Nearly black or white, whichever can be read on a colour. */
export const inkOn = (c: string): string => (contrast(c, '#15151b') >= contrast(c, '#ffffff') ? '#15151b' : '#ffffff')
/** A colour that can be told from what's behind it: lighter or darker until it can. */
export function clear(c: string, behind: string, least = 3): string {
  const to = light(behind) < 0.2 ? '#ffffff' : '#000000'
  for (let k = 0; k < 1; k += 0.08) { const x = mix(c, to, k); if (contrast(x, behind) >= least) return x }
  return to
}

/** The colours of a video: its accent, and two more and a mood that come from its pictures. */
export interface Palette { accent: string; second: string; third: string; /** The colour there's most of: backgrounds are tinted with it. */ mood: number; /** How colourful the pictures are, 0 to 1. */ rich: number }

const away = (a: number, b: number) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d) }

/** A first look at some of the pictures, before any scene is drawn. It keeps them small, for backgrounds and the last scene. */
export class Glance {
  /** Pictures looked at. More of them wouldn't change much, and each has to be read. */
  static readonly MOST = 4
  readonly small = new Map<PictureRef, OffscreenCanvas>()
  /** How much there is of each hue, in steps of 15 degrees, and its colour. */
  private hues = Array.from({ length: 24 }, () => ({ n: 0, s: 0, l: 0 }))
  private seen = 0

  add(ref: PictureRef, p: ImageBitmap): void {
    if (this.small.has(ref)) return
    const k = Math.min(1, 720 / Math.max(p.width, p.height))
    const c = new OffscreenCanvas(Math.max(1, Math.round(p.width * k)), Math.max(1, Math.round(p.height * k)))
    const g = c.getContext('2d', { willReadFrequently: true })!
    g.imageSmoothingQuality = 'high'
    g.drawImage(p, 0, 0, c.width, c.height)
    this.small.set(ref, c)
    const d = g.getImageData(0, 0, c.width, c.height).data
    const step = Math.max(1, Math.floor(d.length / 4 / 6000)) * 4
    for (let i = 0; i < d.length; i += step) {
      if (d[i + 3] < 128) continue
      this.seen++
      const [h, s, l] = toHsl(d[i], d[i + 1], d[i + 2])
      const w = s * (1 - Math.abs(2 * l - 1))
      if (w < 0.08) continue
      const b = this.hues[Math.floor(h / 15) % 24]
      b.n += w; b.s += s * w; b.l += l * w
    }
  }

  /** The ones that have a usual shape and aren't tiny. */
  get views(): OffscreenCanvas[] {
    return [...this.small.values()].filter((c) => c.width / c.height > 0.45 && c.width / c.height < 2.6 && Math.max(c.width, c.height) >= 200)
  }

  palette(accent: string): Palette {
    const own = toHsl(...rgb(accent))
    const all = this.hues.map((b, i) => ({ h: i * 15 + 7.5, n: b.n, s: b.n ? b.s / b.n : 0, l: b.n ? b.l / b.n : 0 })).filter((b) => b.n > this.seen * 0.002).sort((a, b) => b.n - a.n)
    const grey = own[1] < 0.12
    const mood = all[0]?.h ?? (grey ? 225 : own[0])
    const from = (b: { h: number; s: number; l: number }) => hsl(b.h, clamp(b.s, 0.5, 0.85), clamp(b.l, 0.5, 0.64))
    const one = all.find((b) => grey || away(b.h, own[0]) >= 40) ?? { h: (own[0] + 155) % 360, s: 0.62, l: 0.58 }
    const two = all.find((b) => away(b.h, one.h) >= 40 && (grey || away(b.h, own[0]) >= 40)) ?? { h: (own[0] + (away(own[0] + 60, one.h) > 40 ? 60 : 300)) % 360, s: 0.7, l: 0.6 }
    return { accent, second: from(one), third: from(two), mood, rich: clamp(all.reduce((n, b) => n + b.n, 0) / Math.max(1, this.seen) * 2.5) }
  }
}

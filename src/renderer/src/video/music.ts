/** Music made in code, so that it's nobody else's: a chord progression, a bass, a tune and, in the brighter one, a beat. */
import type { Music } from '../../../shared/storyboard'

export const RATE = 48_000

interface Track { bpm: number; /** Semitones from A, four chords of a bar each. */ chords: number[][]; /** Which note of the chord on each eighth; -1 for none. */ tune: number[][]; pad: number; beat: number; tone: number }
const TRACKS: Record<Exclude<Music, 'none'>, Track> = {
  // F, C, G, Am: slow and warm
  calm: { bpm: 76, chords: [[-4, 0, 3], [-9, -5, -2], [-2, 2, 5], [0, 3, 7]], tune: [[0, -1, 2, -1, 1, -1, 3, -1], [2, -1, 1, -1, 0, -1, -1, -1], [0, -1, 1, 2, -1, -1, 3, -1], [2, -1, -1, 1, 0, -1, -1, -1]], pad: 0.5, beat: 0, tone: 0.35 },
  // C, G, Am, F: quicker, plucked
  bright: { bpm: 108, chords: [[-9, -5, -2], [-2, 2, 5], [0, 3, 7], [-4, 0, 3]], tune: [[0, 1, 2, 3, 2, -1, 1, -1], [2, -1, 3, 2, 1, -1, 0, 1], [0, 2, 1, 2, 3, -1, 2, -1], [3, 2, -1, 1, 0, -1, 2, 1]], pad: 0.28, beat: 1, tone: 0.8 }
}

/** The whole track: left, then right. */
export function compose(music: Music, seconds: number): [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] {
  const n = Math.round(seconds * RATE)
  const left = new Float32Array(n)
  const right = new Float32Array(n)
  if (music === 'none') return [left, right]
  const t = TRACKS[music]
  const hz = (semi: number) => 220 * 2 ** (semi / 12)
  const eighth = 30 / t.bpm
  /** One voice. `soft`: seconds it takes to come up; `fall`: seconds until it's down to a third. */
  const note = (from: number, long: number, f: number, vol: number, soft: number, fall: number, tone: number, side: number) => {
    const a = Math.round(from * RATE)
    const len = Math.min(n - a, Math.round(long * RATE))
    const [l, r] = [vol * (1 - Math.max(0, side)), vol * (1 + Math.min(0, side))]
    const w = (2 * Math.PI * f) / RATE
    for (let i = 0; i < len; i++) {
      const s = i / RATE
      const env = Math.min(1, s / soft) * Math.exp(-s / fall) * Math.min(1, (len - i) / (0.03 * RATE))
      // Higher parts of the sound die away first, like on a string.
      const v = env * (Math.sin(w * i) + tone * Math.exp(-s * 4) * Math.sin(2 * w * i) * 0.6 + tone * Math.exp(-s * 8) * Math.sin(3 * w * i) * 0.35)
      left[a + i] += v * l
      right[a + i] += v * r
    }
  }
  const bar = eighth * 8
  let noise = 1
  for (let b = 0; b * bar < seconds; b++) {
    const at = b * bar
    const chord = t.chords[b % 4]
    for (const [i, c] of chord.entries()) {
      note(at, bar + 0.4, hz(c) * 1.002, 0.09 * t.pad, 0.5, 6, 0.1, -0.5 + i * 0.5)
      note(at, bar + 0.4, hz(c) * 0.998, 0.09 * t.pad, 0.5, 6, 0.1, 0.5 - i * 0.5)
    }
    for (const e of t.beat ? [0, 3, 6] : [0, 4]) if (at + e * eighth < seconds) note(at + e * eighth, eighth * 3, hz(chord[0] - 24), 0.17, 0.01, 0.7, 0.4, 0)
    // The tune rests for the first two bars, and every eighth one after that.
    if (b >= 2 && b % 8 !== 7) for (const [e, k] of t.tune[(b + (b >> 3)) % 4].entries()) {
      const s = at + e * eighth
      if (k >= 0 && s < seconds) note(s, 1.6, hz(chord[k % 3] + 12 + (k === 3 ? 12 : 0)), 0.085, 0.004, 0.42, t.tone, e % 2 ? 0.35 : -0.35)
    }
    if (t.beat && b >= 1) for (let e = 0; e < 8; e++) {
      const a = Math.round((at + e * eighth) * RATE)
      const loud = e % 2 ? 0.022 : 0.01
      let before = 0
      for (let i = 0; i < 2400 && a + i < n; i++) {
        noise = (noise * 48271) % 2147483647
        const white = noise / 1073741823.5 - 1
        const v = (white - before) * loud * Math.exp(-i / 420)
        before = white
        left[a + i] += v
        right[a + i] += v
      }
    }
  }
  // In within a second, out within two and a half
  for (let i = 0; i < n; i++) {
    const k = Math.min(1, i / RATE) * Math.min(1, (n - i) / (2.5 * RATE)) * 0.9
    left[i] = Math.tanh(left[i] * k * 1.4)
    right[i] = Math.tanh(right[i] * k * 1.4)
  }
  return [left, right]
}

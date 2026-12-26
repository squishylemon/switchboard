/** Words on a canvas: the styles' type, breaking lines, finding the size that fits, and colours for code. */
import type { Language } from '../../../shared/storyboard'
import { fontText, G as GLYPHS, textWidth } from '../room/font'

export type G = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D
export const MONO = '"Cascadia Code", "Cascadia Mono", Consolas, "SF Mono", Menlo, "DejaVu Sans Mono", monospace'

/** A kind of type. Every Windows since 10 has these fonts; the ones after them are for other systems. The pixel one is our own (room/font.ts). */
export interface Face {
  css: string
  weight: number
  italic?: boolean
  upper?: boolean
  /** Between letters, in parts of the size. */
  spacing?: number
  leading: number
  pixel?: boolean
}
const face = (css: string, weight: number, leading: number, o: Partial<Face> = {}): Face => ({ css, weight, leading, ...o })
const SEGOE = '"Segoe UI Variable Display", "Segoe UI", system-ui, -apple-system, "Helvetica Neue", "Noto Sans", sans-serif'
const NARROW = '"Bahnschrift SemiBold Condensed", "Bahnschrift", "DIN Condensed", "Arial Narrow", "Noto Sans", sans-serif'
const DIN = 'Bahnschrift, "DIN Alternate", "Segoe UI", "Noto Sans", sans-serif'
const SERIF = 'Georgia, "Times New Roman", "Noto Serif", serif'
const HEAVY = 'Impact, "Haettenschweiler", "Arial Black", "Noto Sans", sans-serif'
const TREB = '"Trebuchet MS", "Segoe UI", "Noto Sans", sans-serif'
const PIXEL = '"Cascadia Mono", Consolas, "Segoe UI", monospace'

/** big: titles and thumbnails. head: above a scene. body: points and small text. note: captions. */
export interface Faces { big: Face; head: Face; body: Face; note: Face }
export const FACES: Record<'clean' | 'adventure' | 'pixel' | 'paper' | 'loud', Faces> = {
  clean: { big: face(SEGOE, 700, 1.08, { spacing: -0.02 }), head: face(SEGOE, 700, 1.15, { spacing: -0.01 }), body: face(SEGOE, 500, 1.25), note: face(SEGOE, 600, 1.28) },
  adventure: { big: face(NARROW, 700, 1.02, { upper: true, spacing: 0.02 }), head: face(NARROW, 700, 1.08, { upper: true, spacing: 0.04 }), body: face(DIN, 500, 1.22), note: face(DIN, 600, 1.25) },
  pixel: { big: face(PIXEL, 700, 1.15, { pixel: true }), head: face(PIXEL, 700, 1.2, { pixel: true }), body: face(PIXEL, 700, 1.3, { pixel: true }), note: face(PIXEL, 700, 1.3, { pixel: true }) },
  paper: { big: face(SERIF, 400, 1.14, { spacing: -0.01 }), head: face(SERIF, 400, 1.2), body: face(SERIF, 400, 1.35), note: face(SERIF, 400, 1.35, { italic: true }) },
  loud: { big: face(HEAVY, 400, 1.04, { upper: true, spacing: 0.01 }), head: face(HEAVY, 400, 1.08, { upper: true, spacing: 0.01 }), body: face(TREB, 700, 1.18), note: face(TREB, 700, 1.22) }
}

const letters = (s: string) => [...new Intl.Segmenter().segment(s)].map((x) => x.segment)

/** Our pixels only have Latin letters. A text with anything else is written in a font that has it. */
function resolved(f: Face, text: string): Face {
  if (!f.pixel) return f
  const plain = (s: string) => s.replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[–—−]/g, '-').replace(/·/g, '•').replace(/→/g, '>')
  return [...plain(text)].every((c) => c === ' ' || GLYPHS[c]) ? f : { ...f, pixel: false }
}
const shown = (f: Face, text: string): string => (f.pixel ? fontText(text) : f.upper ? text.toLocaleUpperCase('en') : text)
/** Pixels are whole: their size goes in steps of ten, the height of a line of them. */
const cell = (size: number) => Math.max(1, Math.round(size / 10))
export function setFace(g: G, f: Face, size: number): void {
  g.font = `${f.italic ? 'italic ' : ''}${f.weight} ${size}px ${f.css}`
  g.letterSpacing = `${(f.spacing ?? 0) * size}px`
}
const measure = (g: G, f: Face, size: number): ((s: string) => number) => {
  if (f.pixel) return (s) => textWidth(s) * cell(size)
  setFace(g, f, size)
  return (s) => g.measureText(s).width
}

/** Break a text into lines no wider than `max`, inside a word only when it's too long for a line of its own. */
function wrap(m: (s: string) => number, text: string, max: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.trim().split(/\s+/)) {
    const next = line ? `${line} ${word}` : word
    if (m(next) <= max) { line = next; continue }
    if (line) lines.push(line)
    line = ''
    if (m(word) <= max) { line = word; continue }
    for (const c of letters(word)) {
      if (line && m(line + c) > max) { lines.push(line); line = '' }
      line += c
    }
  }
  if (line) lines.push(line)
  return lines
}

/** The same number of lines, but about as long as each other, so that no word stands alone at the end. */
function evened(m: (s: string) => number, text: string, lines: string[], max: number): string[] {
  const word = Math.max(...text.trim().split(/\s+/).map(m))
  for (let w = max * 0.96; lines.length > 1 && w >= word; w -= max * 0.04) {
    const next = wrap(m, text, w)
    if (next.length > lines.length) break
    lines = next
  }
  return lines
}

export interface Fitted { face: Face; size: number; lines: string[]; widths: number[]; /** Of the longest line. */ width: number; height: number; /** From one line to the next. */ lead: number; letters: number }
/** The largest size between `most` and `least` at which a text fits. If none does, it ends with an ellipsis. `even`: lines of the same length. `whole`: rather smaller than breaking a word. */
export function fit(g: G, face: Face, text: string, o: { w: number; h: number; most: number; least: number; lines?: number; even?: boolean; whole?: boolean }): Fitted {
  const f = resolved(face, text)
  text = shown(f, text)
  const step = f.pixel ? 10 : 2
  const [most, least] = f.pixel ? [Math.max(10, Math.floor(o.most / 10) * 10), Math.max(10, Math.round(o.least / 10) * 10)] : [o.most, o.least]
  const done = (size: number, lines: string[]): Fitted => {
    const m = measure(g, f, size)
    const widths = lines.map(m)
    return { face: f, size, lines, widths, width: Math.max(0, ...widths), height: lines.length * size * f.leading, lead: size * f.leading, letters: lines.reduce((n, l) => n + l.length, 0) }
  }
  for (let size = Math.max(most, least); size >= least; size -= step) {
    const m = measure(g, f, size)
    if (o.whole && size > least && text.split(/\s+/).some((x) => m(x) > o.w)) continue
    const lines = wrap(m, text, o.w)
    if (lines.length * size * f.leading <= o.h && lines.length <= (o.lines ?? 99)) return done(size, o.even ? evened(m, text, lines, o.w) : lines)
  }
  const m = measure(g, f, least)
  const room = Math.max(1, Math.min(o.lines ?? 99, Math.floor(o.h / (least * f.leading))))
  const lines = wrap(m, text, o.w)
  if (lines.length > room) {
    lines.length = room
    let last = letters(lines[room - 1])
    while (last.length && m(last.join('') + '…') > o.w) last = last.slice(0, -1)
    lines[room - 1] = last.join('').trimEnd() + '…'
  }
  return done(least, lines)
}

const stamps = new Map<string, OffscreenCanvas>()
/** A line of pixel letters, one pixel each, to be blown up. */
function stamp(text: string, color: string): OffscreenCanvas {
  const key = `${color} ${text}`
  let c = stamps.get(key)
  if (!c) {
    if (stamps.size > 400) stamps.clear()
    stamps.set(key, (c = new OffscreenCanvas(Math.max(1, textWidth(text)), 10)))
    const g = c.getContext('2d')!
    g.fillStyle = color
    let x = 0
    for (const ch of text) {
      GLYPHS[ch]?.split('/').forEach((row, j) => [...row].forEach((p, i) => p === '#' && g.fillRect(x + i, j, 1, 1)))
      x += textWidth(ch + ch) - textWidth(ch)
    }
  }
  return c
}

/** Lines of text; `y` is the top of the first. `letters`: only this many of them, for typing. `stroke`: an outline this wide, behind the letters. */
export function write(g: G, f: Fitted, x: number, y: number, o: { color: string; align?: 'left' | 'center' | 'right'; letters?: number; stroke?: [number, string]; from?: number; to?: number }): void {
  let left = o.letters ?? Infinity
  const k = cell(f.size)
  if (!f.face.pixel) setFace(g, f.face, f.size)
  g.textAlign = 'left'
  g.textBaseline = 'alphabetic'
  for (let i = o.from ?? 0; i < Math.min(o.to ?? Infinity, f.lines.length) && left > 0; i++) {
    const line = left < f.lines[i].length ? f.lines[i].slice(0, Math.floor(left)) : f.lines[i]
    left -= f.lines[i].length
    if (!line) continue
    const at = x - (o.align === 'center' ? f.widths[i] / 2 : o.align === 'right' ? f.widths[i] : 0)
    const base = y + (i - (o.from ?? 0)) * f.lead + f.lead * 0.5 + f.size * 0.35
    if (f.face.pixel) {
      const [sx, sy] = [Math.round(at), Math.round(base - 7 * k)]
      const smooth = g.imageSmoothingEnabled
      g.imageSmoothingEnabled = false
      const put = (color: string, dx: number, dy: number) => { const s = stamp(line, color); g.drawImage(s, sx + dx, sy + dy, s.width * k, s.height * k) }
      if (o.stroke) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1], [0, 2], [1, 2], [-1, 1], [-1, -1], [1, -1]]) put(o.stroke[1], dx * k, dy * k)
      put(o.color, 0, 0)
      g.imageSmoothingEnabled = smooth
      continue
    }
    if (o.stroke) { g.strokeStyle = o.stroke[1]; g.lineWidth = o.stroke[0]; g.lineJoin = 'round'; g.strokeText(line, at, base) }
    g.fillStyle = o.color
    g.fillText(line, at, base)
  }
}

/* ---------- Code ---------- */

export type Shade = 'plain' | 'word' | 'text' | 'number' | 'note' | 'call'
const WORDS: Partial<Record<Language, string>> = {
  javascript: 'async await break case catch class const continue default delete do else export extends false finally for from function if import in instanceof let new null of return static super switch this throw true try typeof undefined var void while yield',
  csharp: 'abstract as async await base bool break case catch class const continue default do double else enum event false finally float for foreach get if in int interface internal is long namespace new null object out override private protected public readonly ref return sealed set static string struct switch this throw true try typeof using var virtual void while',
  cpp: 'auto bool break case catch char class const constexpr continue default delete do double else enum explicit extern false float for friend if include inline int long namespace new nullptr operator override private protected public return short signed sizeof static struct switch template this throw true try typedef typename union unsigned using virtual void while',
  python: 'and as assert async await break class continue def del elif else except False finally for from global if import in is lambda None nonlocal not or pass raise return self True try while with yield',
  gdscript: 'and as await break class class_name const continue elif else enum export extends false for func if in is match not null onready or pass return self signal static true var void while',
  lua: 'and break continue do else elseif end export false for function goto if in local nil not or repeat return self then true type until while',
  rust: 'as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while',
  go: 'break case chan const continue default defer else fallthrough false for func go goto if import interface map nil package range return select struct switch true type var',
  java: 'abstract boolean break case catch class const continue default do double else enum extends false final finally float for if implements import instanceof int interface long new null package private protected public return static super switch this throw throws true try var void while',
  json: 'true false null',
  shell: 'case do done echo elif else esac exit export fi for function if in local return set then until while'
}
WORDS.typescript = `${WORDS.javascript} abstract as any boolean declare enum implements interface is keyof namespace never number private protected public readonly string type unknown`

/** A rough guess at what each part of the code is. A string or comment over several lines isn't followed. */
export function shades(line: string, language: Language): [string, Shade][] {
  if (language === 'text') return [[line, 'plain']]
  const words = new Set(WORDS[language]?.split(' '))
  const note = ['python', 'gdscript', 'shell'].includes(language) ? '#.*' : language === 'lua' ? '--.*' : language === 'json' ? '(?!)' : '\\/\\/.*|\\/\\*.*?(?:\\*\\/|$)'
  const re = new RegExp(`(?<note>${note})|(?<text>"(?:[^"\\\\]|\\\\.)*"?|'(?:[^'\\\\]|\\\\.)*'?|\`(?:[^\`\\\\]|\\\\.)*\`?)|(?<number>\\b\\d[\\w.]*)|(?<name>[A-Za-z_$][\\w$]*)`, 'g')
  const out: [string, Shade][] = []
  let at = 0
  for (const m of line.matchAll(re)) {
    if (m.index > at) out.push([line.slice(at, m.index), 'plain'])
    at = m.index + m[0].length
    const { note: n, text, number } = m.groups!
    out.push([m[0], n !== undefined ? 'note' : text !== undefined ? 'text' : number !== undefined ? 'number' : words.has(m[0]) ? 'word' : /^\s*\(/.test(line.slice(at)) ? 'call' : 'plain'])
  }
  if (at < line.length) out.push([line.slice(at), 'plain'])
  return out
}

/** Colours for code on the page: asks the worker, remembers the answers, and fits the colours to the theme. */
import { useEffect, useState } from 'react'

/** One line: lengths and styles in turn. A style is a pair of colours, plus 256 × Shiki's font style. */
export type Line = number[]
export interface Ask { id: number; lang: string; code: string }
export interface Reply { id: number; from: number; lines: Line[]; /** Characters covered. */ length: number; end: boolean; /** Dark and light colour of each style. */ pairs: [string, string][] }

interface Entry { id: number; lang: string; code: string; lines: Line[]; /** Characters with colours. */ length: number; done: boolean; asked: boolean; subs: Set<() => void> }

/** Longer code stays plain. */
const MAX_CODE = 400_000
/** Characters to remember, over all entries. */
const MAX_KEPT = 4_000_000

const entries = new Map<string, Entry>()
const byId = new Map<number, Entry>()
let kept = 0
let nextId = 1
const keyOf = (lang: string, code: string) => `${lang}\n${code}`

function forget(e: Entry): void {
  entries.delete(keyOf(e.lang, e.code))
  byId.delete(e.id)
  kept -= e.code.length
}

let worker: Worker | null | undefined
function ask(e: Entry): void {
  if (worker === undefined) {
    try {
      worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = (m: MessageEvent<Reply>) => answer(m.data)
      worker.onerror = () => { worker = null } // code stays plain
    } catch {
      worker = null
    }
  }
  e.asked = true
  try {
    worker?.postMessage({ id: e.id, lang: e.lang, code: e.code } satisfies Ask)
  } catch { /* this code stays plain */ }
}

function answer(r: Reply): void {
  const e = byId.get(r.id)
  if (!e) return
  e.lines = [...e.lines.slice(0, r.from), ...r.lines]
  e.length = r.length
  e.done = r.end
  try {
    colours(r.pairs)
  } catch {
    e.lines = []
  }
  for (const f of [...e.subs]) f()
}

/** What's known about this code, or about how it began. */
function find(lang: string, code: string): Entry | null {
  const e = entries.get(keyOf(lang, code))
  if (e) return e
  // The newest few: code that's streaming in is one of them.
  let n = 0
  for (const old of [...byId.values()].reverse()) {
    if (++n > 12) break
    if (old.lang === lang && old.code.length < code.length && old.length && code.startsWith(old.code)) return old
  }
  return null
}

function open(lang: string, code: string): Entry {
  const known = find(lang, code)
  if (known?.code === code) {
    // Used again: the last to be forgotten.
    byId.delete(known.id)
    byId.set(known.id, known)
    return known
  }
  // Code that has grown keeps its id, so the worker goes on where it was.
  const grown = known && !known.subs.size ? known : null
  const e: Entry = { id: grown?.id ?? nextId++, lang, code, lines: known?.lines ?? [], length: known?.length ?? 0, done: false, asked: false, subs: new Set() }
  if (grown) forget(grown)
  entries.set(keyOf(lang, code), e)
  byId.set(e.id, e)
  kept += code.length
  for (const old of byId.values()) {
    if (kept <= MAX_KEPT) break
    if (!old.subs.size && old !== e) forget(old)
  }
  return e
}

/** The colours of each line, as far as they're known: null for none yet. Asks for them once `wanted`. */
export function useColours(lang: string | null, code: string, wanted: boolean): Line[] | null {
  const [, again] = useState(0)
  const on = !!lang && typeof lang === 'string' && code.length > 0 && code.length <= MAX_CODE
  useEffect(() => {
    if (!on || !wanted) return
    const e = open(lang!, code)
    const tell = () => again((n) => n + 1)
    e.subs.add(tell)
    if (!e.asked) ask(e)
    return () => { e.subs.delete(tell) }
  }, [lang, code, on, wanted])
  const e = on ? find(lang!, code) : null
  return e?.lines.length ? e.lines : null
}

/* ---------- Colours that fit the theme ---------- */

type RGB = [number, number, number]
let dot: CanvasRenderingContext2D | null = null
/** CSS colours laid over each other, as the screen shows them. */
function mixed(...layers: string[]): RGB {
  dot ??= Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })!
  dot.clearRect(0, 0, 1, 1)
  for (const l of layers) { dot.fillStyle = '#000'; dot.fillStyle = l; dot.fillRect(0, 0, 1, 1) }
  const d = dot.getImageData(0, 0, 1, 1).data
  return [d[0], d[1], d[2]]
}
const light = ([r, g, b]: RGB): number => {
  const f = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}
const contrast = (a: number, b: number): number => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)

let known: [string, string][] = []
let sheet: HTMLStyleElement | null = null
let lastKey = ''

function colours(pairs: [string, string][]): void {
  if (known.length === pairs.length) return
  known = pairs
  if (!sheet) {
    // Before the theme's own CSS, so that wins.
    sheet = document.createElement('style')
    sheet.id = 'code-colours'
    document.head.prepend(sheet)
    new MutationObserver(fitColours).observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'data-theme'] })
  }
  fitColours()
}

/** VS Code's Dark+ or Light+, whichever suits the theme's code background, moved towards white or black until it reads well on it. */
export function fitColours(): void {
  if (!sheet) return
  // The office keeps its parchment in every theme, so code in there has colours of its own.
  const office = document.createElement('div')
  office.className = 'office'
  office.hidden = true
  document.documentElement.append(office)
  const places = [['', getComputedStyle(document.documentElement)], ['.office ', getComputedStyle(office)]] as const
  const vars = places.map(([, css]) => ['--code-bg', '--diff-add-bg', '--diff-del-bg', '--code-text'].map((v) => css.getPropertyValue(v).trim() || '#000'))
  office.remove()
  const key = `${vars} ${known.length}`
  if (key === lastKey) return
  lastKey = key
  sheet.textContent = places.map(([where], i) => rulesFor(where, vars[i])).join('')
}

function rulesFor(where: string, [bg, add, del, text]: string[]): string {
  const grounds = [mixed(bg), mixed(bg, add), mixed(bg, del)].map(light)
  const isDark = grounds[0] < 0.2
  // Themes with the strongest contrast get it here too.
  const want = contrast(light(mixed(text)), grounds[0]) > 17 ? 7 : 4.5
  const end = isDark ? 255 : 0
  return known.map(([d, l], i) => {
    const c = isDark ? d : l
    if (!c) return ''
    let rgb = mixed(c)
    for (let k = 0.08; k <= 1 && Math.min(...grounds.map((g) => contrast(light(rgb), g))) < want; k += 0.08) rgb = mixed(c).map((v) => Math.round(v + (end - v) * k)) as RGB
    return `${where}.k${i}{color:rgb(${rgb.join(' ')})}`
  }).join('')
}

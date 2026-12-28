/** The shop's shelves: one ware for each family (or thing from before the catalogue), and finding one by words. */
import { ITEMS, KINDS, type Item, type ItemKind } from '../office.ts'
import { partsOf } from './index.ts'
import { STYLES } from './styles.ts'
import { SYNONYMS } from './words.ts'


/** Something on a card: a family in all of its styles, or one thing that comes as it is. */
export interface Ware {
  id: string
  name: string
  aisle: ItemKind
  /** One for each style, from cheap to dear. */
  items: Item[]
  /** What the cheapest costs. */
  from: number
}

const upper = (s: string): string => s[0].toUpperCase() + s.slice(1)
const rank = new Map(STYLES.map((s, i) => [s.id, i]))
export const styleOf = (item: string): string => partsOf(item).style?.id ?? ''

export const WARES: Ware[] = (() => {
  const families = new Map<string, Ware>()
  const aisles = new Map<ItemKind, { made: Ware[]; old: Ware[] }>(KINDS.map(([a]) => [a, { made: [], old: [] }]))
  for (const i of ITEMS) {
    if (i.fixed) continue
    const { family } = partsOf(i.id)
    if (!family) { aisles.get(i.kind)!.old.push({ id: i.id, name: i.name, aisle: i.kind, items: [i], from: i.price }); continue }
        let w = families.get(family.id)
    if (!w) {
      families.set(family.id, (w = { id: family.id, name: upper(family.name), aisle: i.kind, items: [], from: Infinity }))
      aisles.get(i.kind)!.made.push(w)
    }
    w.items.push(i)
    w.from = Math.min(w.from, i.price)
  }
  for (const w of families.values()) w.items.sort((a, b) => rank.get(styleOf(a.id))! - rank.get(styleOf(b.id))!)
  // The old things are spread evenly among the families.
  return [...aisles.values()].flatMap(({ made, old }) =>
    [...made.map((w, i) => [(i + 0.5) / made.length, w] as const), ...old.map((w, i) => [(i + 0.51) / old.length, w] as const)].sort((a, b) => a[0] - b[0]).map(([, w]) => w))
})()

export const WARE_OF: Record<string, Ware> = Object.fromEntries(WARES.flatMap((w) => w.items.map((i) => [i.id, w])))

/* ---------- Finding ---------- */

const NOISE = new Set(['a', 'an', 'the', 'of', 'in', 'for', 'with', 'and', 'style'])
const wordsOf = (s: string): string[] => s.toLowerCase().replace(/[’']/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean)
const single = (s: string): string => (s.length > 3 && s.endsWith('s') && !s.endsWith('ss') ? s.slice(0, -1) : s)

/** The words of each ware, and those that only one of its styles has. */
let index: { ware: Ware; words: string[]; own: string[][] }[] | null = null
const indexed = () => (index ??= WARES.map((ware) => {
  const { family } = partsOf(ware.items[0].id)
  return {
    ware,
    words: [...wordsOf(ware.name), ...wordsOf(KINDS.find(([a]) => a === ware.aisle)![1]), ...wordsOf(family?.kind ?? '')].map(single),
    own: ware.items.map((i) => [...wordsOf(partsOf(i.id).style?.name ?? ''), ...wordsOf(family ? i.name : '')].map(single))
  }
}))

let every: Set<string> | null = null
/** Every word there is in the shop. */
const known = (): Set<string> => (every ??= new Set(indexed().flatMap((x) => [...x.words, ...x.own.flat()])))

/** How well a word is among others: whole 4, its beginning 3, somewhere in it 2. */
const inWords = (t: string, all: string[]): number => {
  let best = 0
  for (const w of all) best = Math.max(best, w === t ? 4 : w.startsWith(t) ? 3 : t.length > 3 && w.includes(t) ? 2 : 0)
  return best
}
/** One word of the question, and what else it may be called. */
interface Term { word: string; also: string[][] }

const synonyms = new Map<string, string[][]>()
for (const [k, v] of Object.entries(SYNONYMS)) {
  const key = wordsOf(k).map(single).join(' ')
  synonyms.set(key, [...(synonyms.get(key) ?? []), ...v.map((s) => wordsOf(s).map(single))])
}

function termsOf(query: string): Term[] {
  const said = wordsOf(query)
  const words = said.filter((w) => !NOISE.has(w)).map(single)
  const out: Term[] = []
  for (let i = 0; i < words.length; i++) {
    // “Window box” and “arm chair” are also found as one word.
    const next = words[i + 1]
    const one = next && words[i] + next
    if (one && (synonyms.has(one) || known().has(one))) { out.push({ word: one, also: [[words[i], next], ...(synonyms.get(one) ?? [])] }); i++ } else out.push({ word: words[i], also: synonyms.get(words[i]) ?? [] })
  }
  return out
}

/** What has more of the other words comes first: for a window box, a flower box before a toy box. */
function score(t: Term, all: string[]): number {
  const n = t.also.filter((p) => p.every((w) => all.includes(w))).length
  return Math.max(inWords(t.word, all), n && Math.min(1.9, 1.3 + n * 0.2))
}

export interface Hit {
  ware: Ware
  /** The styles that were asked for; left out when all of them fit as well. */
  only?: Item[]
}
/** `near`: nothing is called that, and these are the closest. `all`: nothing is even close, so this is everything. */
export interface Found { hits: Hit[]; near: boolean; all?: true }

/** `need`: how many of the words have to match. */
function look(terms: Term[], need: number): Hit[] {
  const out: { hit: Hit; at: number }[] = []
  for (const { ware, words, own } of indexed()) {
    const base = terms.map((t) => score(t, words))
    let top = 0
    let best: Item[] = []
    ware.items.forEach((item, i) => {
      const each = terms.map((t, k) => Math.max(base[k], score(t, own[i])))
      if (each.filter(Boolean).length < need) return
      // The kind of thing counts for more than the style.
      const n = each.reduce((a, b) => a + b, 0) + base.reduce((a, b) => a + b, 0) / 2
      if (n > top) { top = n; best = [item] } else if (n === top) best.push(item)
    })
    if (best.length) out.push({ hit: { ware, ...(best.length < ware.items.length && { only: best }) }, at: top })
  }
  return out.sort((a, b) => b.at - a.at).map((x) => x.hit)
}

/** How many letters are different, swapped, missing or too many. */
function apart(a: string, b: string): number {
  let [two, one] = [[] as number[], Array.from({ length: b.length + 1 }, (_, i) => i)]
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(one[j] + 1, row[j - 1] + 1, one[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], two[j - 2] + 1)
    }
    two = one
    one = row
  }
  return one[b.length]
}

export function find(query: string): Found {
  const terms = termsOf(query)
  if (!terms.length) return { hits: WARES.map((ware) => ({ ware })), near: false }
  const hits = look(terms, terms.length)
  if (hits.length) return { hits, near: false }
  // Perhaps it was mistyped.
  const all = [...new Set([...known(), ...synonyms.keys()])].filter((w) => w.length > 2)
  const meant = terms.map((t): Term => {
    if (t.also.length || all.some((w) => w.startsWith(t.word))) return t
    let word = t.word
    let least = t.word.length < 5 ? 1.9 : t.word.length < 8 ? 2.9 : 3.9
    for (const w of all) {
      const n = apart(t.word, w) + Math.abs(w.length - t.word.length) / 10
      if (n < least) { least = n; word = w }
    }
    return { word, also: synonyms.get(word) ?? [] }
  })
  for (let need = meant.length; need; need--) {
    const near = look(meant, need)
    if (near.length) return { hits: near, near: true }
  }
  return { hits: WARES.map((ware) => ({ ware })), near: true, all: true }
}

// A storyboard: a devlog video as plain data. Marketing writes it, the user changes it, and the
// renderer (src/renderer/src/video) turns it into a video. It stands alone on purpose: no paths, no
// addresses, nothing of Electron. Whoever renders it needs this file, the storyboard as JSON, and
// the pictures it names.
//
// checkStoryboard() is the only way in. It takes anything, and gives back either a storyboard with
// exactly the fields below, or what's wrong with it in words that say where.
//
// An example:
//   {
//     "version": 1, "title": "Devlog 4: a day in the life", "description": "What’s new this week.",
//     "project": "Tiny Farm", "shape": "wide", "theme": "dark", "style": "clean", "accent": "#6cc070", "music": "calm",
//     "thumbnail": { "picture": "3f9a0c5be1d27748", "text": "Day and night!" },
//     "scenes": [
//       { "kind": "title", "seconds": 3, "heading": "Day and night", "text": "Devlog 4", "picture": null, "caption": "" },
//       { "kind": "picture", "seconds": 6, "picture": "3f9a0c5be1d27748", "heading": "", "move": "in", "focus": "top-left", "caption": "The sun now goes down over the farm." },
//       { "kind": "end", "seconds": 4, "heading": "Try it", "text": "Free on itch.io", "caption": "" }
//     ]
//   }
//
// Rules for every text: one line, unless it says otherwise; no HTML tags and no invisible characters.
// Every field but "style" has to be there. A text nobody wants is "", a picture nobody wants is null.

/** Goes up when an older renderer couldn't draw a storyboard any more. */
export const STORYBOARD_VERSION = 1

/** wide: 16:9, 1920×1080. short: 9:16, 1080×1920, for Shorts and the like. */
export type Shape = 'wide' | 'short'
export const SIZE: Record<Shape, { w: number; h: number }> = { wide: { w: 1920, h: 1080 }, short: { w: 1080, h: 1920 } }
export const FPS = 30
/** The longest video, in seconds. */
export const LONGEST: Record<Shape, number> = { wide: 180, short: 60 }

/** none: a silent track. The others are made in code (renderer/src/video/music.ts), so they're nobody else's. */
export const MUSIC = ['none', 'calm', 'bright'] as const
export type Music = (typeof MUSIC)[number]
export const THEMES = ['dark', 'light'] as const
/** The look of the whole video, drawn by renderer/src/video/draw.ts. */
export const STYLES = ['clean', 'adventure', 'pixel', 'paper', 'loud'] as const
export type Style = (typeof STYLES)[number]
/** What the picture moves towards, or stays on when it's cropped. */
export const FOCUS = ['center', 'top', 'bottom', 'left', 'right', 'top-left', 'top-right', 'bottom-left', 'bottom-right'] as const
export type Focus = (typeof FOCUS)[number]
export const LANGUAGES = ['text', 'javascript', 'typescript', 'csharp', 'cpp', 'python', 'gdscript', 'lua', 'rust', 'go', 'java', 'json', 'shell'] as const
export type Language = (typeof LANGUAGES)[number]

/**
 * A picture that was accepted before: 16 hex digits, the start of the SHA-256 of its file. 64 bits are
 * enough for a user's own pictures on their own computer. A server that takes pictures from strangers
 * has to compare the whole hash: two pictures with the same reference can be made on purpose.
 */
export type PictureRef = string
export const isPictureRef = (v: unknown): v is PictureRef => typeof v === 'string' && /^[0-9a-f]{16}$/.test(v)

interface Common {
  /** How long it's on screen, in steps of a tenth. Scenes fade into each other within that time. */
  seconds: number
  /** What a narrator would say. It's written at the bottom, a long one in several parts, and goes into the caption file. */
  caption: string
}
/** A big heading with a line under it. The first scene, or the start of a new part. */
export interface TitleScene extends Common { kind: 'title'; heading: string; text: string; /** Behind the text, or next to it: that depends on the style. */ picture: PictureRef | null }
/** A screenshot, all of it in view, with a slow zoom. */
export interface PictureScene extends Common { kind: 'picture'; picture: PictureRef; /** Above it. */ heading: string; move: 'in' | 'out' | 'none'; focus: Focus }
/** Two pictures of the same thing: one after the other, or side by side, depending on the style. */
export interface CompareScene extends Common { kind: 'compare'; heading: string; before: PictureRef; after: PictureRef; beforeLabel: string; afterLabel: string }
/** Points that appear one after the other. */
export interface ListScene extends Common { kind: 'list'; heading: string; items: string[] }
/** A few lines of code. `marked`: the first and last line to stress, counted from 1. */
export interface CodeScene extends Common { kind: 'code'; heading: string; code: string; language: Language; marked: [number, number] | null }
/** Where to go from here. */
export interface EndScene extends Common { kind: 'end'; heading: string; text: string }
export type Scene = TitleScene | PictureScene | CompareScene | ListScene | CodeScene | EndScene
export type SceneKind = Scene['kind']

export interface Storyboard {
  version: typeof STORYBOARD_VERSION
  /** The video's title and description where it's published. Several lines are fine in the description. */
  title: string
  description: string
  /** The project's name, small on title and end cards. */
  project: string
  shape: Shape
  theme: (typeof THEMES)[number]
  /** The only field that can be left out: it's 'clean' then. */
  style: Style
  /** The colour of lines and marks: "#rrggbb". */
  accent: string
  music: Music
  /** The picture people see before they click: 1280×720, whatever the shape. */
  thumbnail: { picture: PictureRef | null; text: string }
  scenes: Scene[]
}

/** The most of everything. Texts are counted in characters. */
export const MAX = {
  title: 100, description: 5000, project: 40, thumbnail: 40, scenes: 40,
  heading: 60, text: 120, caption: 200, label: 20,
  items: 6, item: 90, codeLines: 14, codeLine: 80,
  /** Seconds of one scene. */
  least: 1.5, most: 20
}

/* ---------- The check ---------- */

/** Something to put right, and the field it's about: ['scenes', 2, 'heading']. */
export interface Problem { text: string; path: (string | number)[] }
type Wrong = (text: string, path?: Problem['path']) => void
/** Reads one value and gives it back clean, or says what's wrong. */
type Read<T> = (v: unknown, at: string, wrong: Wrong) => T
/** The same, one step further down. */
const under = (wrong: Wrong, k: string | number): Wrong => (text, path = []) => wrong(text, [k, ...path])

// Control characters, and ones nobody sees: zero-width, direction marks, tags.
const UNSEEN = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u00ad\u061c\u180e\u200b\u200e\u200f\u2028-\u202e\u2060-\u206f\ufeff\ufff9-\ufffb]|[\u{e0000}-\u{e007f}]|[\ud800-\udfff]/u

const str = (max: number, o: { empty?: boolean; lines?: boolean; angle?: 'none' | 'code' } = {}): Read<string> => (v, at, wrong) => {
  if (typeof v !== 'string') return wrong(`${at} has to be a text.`), ''
  const s = v.replace(/\r\n?/g, '\n')
  const n = [...s].length
  if (!o.empty && !s.trim()) wrong(`${at} is empty.`)
  else if (n > max) wrong(`${at} is ${n} characters long; ${max} is the most.`)
  else if (!o.lines && /[\n\t]/.test(s)) wrong(`${at} has to be one line.`)
  else if (UNSEEN.test(s)) wrong(`${at} has invisible or broken characters in it.`)
  else if (o.angle === 'none' && /[<>]/.test(s)) wrong(`${at} can’t have < or > in it.`)
  else if (o.angle !== 'code' && /<[a-z/!?]/i.test(s)) wrong(`${at} can’t have HTML in it.`)
  return s
}
const one = <T extends string>(of: readonly T[]): Read<T> => (v, at, wrong) => {
  if (!of.includes(v as T)) wrong(`${at} has to be one of: ${of.join(', ')}.`)
  return v as T
}
const ref: Read<PictureRef> = (v, at, wrong) => {
  if (!isPictureRef(v)) wrong(`${at} has to be the reference of an accepted picture, 16 hex digits. Not a path and not an address.`)
  return v as string
}
const or = <T>(read: Read<T>): Read<T | null> => (v, at, wrong) => (v === null ? null : read(v, at, wrong))
const seconds: Read<number> = (v, at, wrong) => {
  if (typeof v !== 'number' || !(v >= MAX.least && v <= MAX.most)) return wrong(`${at} has to be a number from ${MAX.least} to ${MAX.most}.`), 0
  return Math.round(v * 10) / 10
}
const list = <T>(read: Read<T>, max: number): Read<T[]> => (v, at, wrong) => {
  if (!Array.isArray(v) || !v.length) return wrong(`${at} has to be a list with something in it.`), []
  if (v.length > max) return wrong(`${at} has ${v.length} entries; ${max} is the most.`), []
  return Array.from(v, (x, i) => read(x, `${at} ${i + 1}`, under(wrong, i)))
}
/** Exactly these fields, none missing and none more. */
const obj = <T extends object>(fields: { [K in keyof T]: Read<T[K]> }): Read<T> => (v, at, wrong) => {
  const out = {} as T
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return wrong(`${at} has to be an object.`), out
  const where = (k: string) => (at === 'The storyboard' ? `“${k}”` : `${at}, “${k}”`)
  for (const k of Object.keys(v)) if (!Object.hasOwn(fields, k)) wrong(`${where(k.slice(0, 40))} isn’t a field there.`, [k])
  for (const k of Object.keys(fields) as (keyof T & string)[]) {
    if (!Object.hasOwn(v, k)) wrong(`${where(k)} is missing.`, [k])
    else out[k] = fields[k]((v as T)[k], where(k), under(wrong, k))
  }
  return out
}

const maybe = (max: number) => str(max, { empty: true })
const code: Read<string> = (v, at, wrong) => {
  const s = str(MAX.codeLines * (MAX.codeLine + 1), { lines: true, angle: 'code' })(v, at, wrong).replace(/\t/g, '  ').replace(/\s+$/, '')
  const lines = s.split('\n')
  if (lines.length > MAX.codeLines) wrong(`${at} has ${lines.length} lines; ${MAX.codeLines} is the most.`)
  const long = lines.findIndex((l) => [...l].length > MAX.codeLine)
  if (long >= 0) wrong(`${at}: line ${long + 1} is longer than ${MAX.codeLine} characters.`)
  return s
}
const marked: Read<[number, number]> = (v, at, wrong) => {
  const ok = Array.isArray(v) && v.length === 2 && v.every((n) => Number.isInteger(n) && n >= 1 && n <= MAX.codeLines) && v[0] <= v[1]
  if (!ok) wrong(`${at} has to be null or two line numbers, like [2, 4].`)
  return ok ? [v[0], v[1]] : [1, 1]
}

// Made in a function that's marked, so that Switchboard Lite can be built without all of this.
const SCENES: { [K in SceneKind]: Read<Extract<Scene, { kind: K }>> } = /* @__PURE__ */ (() => {
  const heading = str(MAX.heading)
  const common = { seconds, caption: maybe(MAX.caption) }
  return {
    title: obj<TitleScene>({ kind: one(['title']), ...common, heading, text: maybe(MAX.text), picture: or(ref) }),
    picture: obj<PictureScene>({ kind: one(['picture']), ...common, picture: ref, heading: maybe(MAX.heading), move: one(['in', 'out', 'none']), focus: one(FOCUS) }),
    compare: obj<CompareScene>({ kind: one(['compare']), ...common, heading: maybe(MAX.heading), before: ref, after: ref, beforeLabel: maybe(MAX.label), afterLabel: maybe(MAX.label) }),
    list: obj<ListScene>({ kind: one(['list']), ...common, heading: maybe(MAX.heading), items: list(str(MAX.item), MAX.items) }),
    code: obj<CodeScene>({ kind: one(['code']), ...common, heading: maybe(MAX.heading), code, language: one(LANGUAGES), marked: or(marked) }),
    end: obj<EndScene>({ kind: one(['end']), ...common, heading, text: maybe(MAX.text) })
  }
})()
export const SCENE_KINDS = /* @__PURE__ */ Object.keys(SCENES) as SceneKind[]

const scene: Read<Scene> = (v, at, wrong) => {
  const kind = typeof v === 'object' && v !== null && Object.hasOwn(v, 'kind') ? (v as Scene).kind : null
  if (typeof kind !== 'string' || !Object.hasOwn(SCENES, kind)) return wrong(`${at} needs a “kind”: ${SCENE_KINDS.join(', ')}.`), {} as Scene
  const s = SCENES[kind](v, at, wrong)
  if (s.kind === 'code' && s.marked && s.marked[1] > s.code.split('\n').length) wrong(`${at}, “marked” goes past the last line.`, ['marked'])
  return s
}

const storyboard = /* @__PURE__ */ (() => obj<Storyboard>({
  version: (v, _at, wrong) => {
    if (v !== STORYBOARD_VERSION) wrong(typeof v === 'number' && v > STORYBOARD_VERSION ? 'This storyboard is for a newer version of Switchboard.' : `“version” has to be ${STORYBOARD_VERSION}.`)
    return STORYBOARD_VERSION
  },
  // YouTube takes no < or > in these two.
  title: str(MAX.title, { angle: 'none' }),
  description: str(MAX.description, { empty: true, lines: true, angle: 'none' }),
  project: maybe(MAX.project),
  shape: one(['wide', 'short']),
  theme: one(THEMES),
  style: one(STYLES),
  accent: (v, at, wrong) => {
    if (typeof v !== 'string' || !/^#[0-9a-f]{6}$/i.test(v)) wrong(`${at} has to be a colour like “#c96442”.`)
    return String(v).toLowerCase()
  },
  music: one(MUSIC),
  thumbnail: obj({ picture: or(ref), text: maybe(MAX.thumbnail) }),
  scenes: (v, _at, wrong) => list(scene, MAX.scenes)(v, 'Scene', wrong)
}))()

/** The only way in: a clean storyboard, or up to 20 things to put right. */
export function checkStoryboard(raw: unknown): { storyboard: Storyboard } | { problems: Problem[] } {
  const problems: Problem[] = []
  const whole = raw && typeof raw === 'object' && !Array.isArray(raw) && !Object.hasOwn(raw, 'style') ? { ...raw, style: 'clean' } : raw
  const s = storyboard(whole, 'The storyboard', (text, path = []) => { if (problems.length < 20) problems.push({ text, path }) })
  if (!problems.length && secondsOf(s) > LONGEST[s.shape]) problems.push({ text: `The scenes take ${secondsOf(s)} seconds together; ${LONGEST[s.shape]} is the most for this shape.`, path: ['scenes'] })
  return problems.length ? { problems } : { storyboard: s }
}

/* ---------- What follows from one ---------- */

export const secondsOf = (s: Pick<Storyboard, 'scenes'>): number => Math.round(s.scenes.reduce((n, x) => n + x.seconds, 0) * 10) / 10

/** Every picture it needs, each once. */
export function picturesOf(s: Storyboard): PictureRef[] {
  const all = [s.thumbnail.picture, ...s.scenes.flatMap((x) => (x.kind === 'compare' ? [x.before, x.after] : x.kind === 'title' || x.kind === 'picture' ? [x.picture] : []))]
  return [...new Set(all.filter((p): p is string => p !== null))]
}

/** Where a picture is used first, for messages. */
export function placeOf(s: Storyboard, ref: PictureRef): string {
  const i = s.scenes.findIndex((x) => (x.kind === 'compare' ? x.before === ref || x.after === ref : 'picture' in x && x.picture === ref))
  return i < 0 ? 'the thumbnail' : `scene ${i + 1}`
}

/** Everything people read in the video, a scene per line. */
export const shownIn = (s: Storyboard): string => [s.thumbnail.text, s.project, ...s.scenes.map((x) => [
  x.heading, ...(x.kind === 'title' || x.kind === 'end' ? [x.text] : x.kind === 'list' ? x.items : x.kind === 'compare' ? [x.beforeLabel, x.afterLabel] : x.kind === 'code' ? [x.code] : []), x.caption
].filter(Boolean).join(' · '))].filter(Boolean).join('\n')

export interface Cue { from: number; to: number; text: string }
/** Characters of a caption that are on screen at once: two lines. */
const PART = 84

/** One scene's caption in parts that can be read at once, in seconds from the start of the scene. */
export function cuesOf(s: Pick<Scene, 'caption' | 'seconds'>): Cue[] {
  const parts: string[] = []
  for (const word of s.caption.trim().split(/\s+/).filter(Boolean)) {
    const last = parts.at(-1)
    if (last !== undefined && last.length + word.length < PART) parts[parts.length - 1] = `${last} ${word}`
    else parts.push(word)
  }
  const total = parts.reduce((n, p) => n + p.length, 0)
  let at = 0
  return parts.map((text) => ({ text, from: at, to: (at += (s.seconds * text.length) / total) }))
}

/** The captions as an .srt file; '' when there are none. */
export function srtOf(s: Storyboard): string {
  const time = (t: number) => {
    const ms = Math.round(t * 1000)
    const two = (n: number) => String(Math.floor(n)).padStart(2, '0')
    return `${two(ms / 3_600_000)}:${two((ms / 60_000) % 60)}:${two((ms / 1000) % 60)},${String(ms % 1000).padStart(3, '0')}`
  }
  const cues: Cue[] = []
  let start = 0
  for (const x of s.scenes) {
    cues.push(...cuesOf(x).map((c) => ({ ...c, from: c.from + start, to: c.to + start })))
    start += x.seconds
  }
  return cues.map((c, i) => `${i + 1}\n${time(c.from)} --> ${time(c.to)}\n${c.text}\n`).join('\n')
}

/** Scenes with more text than people can read in the time. A video can be made anyway. */
export function tooFast(s: Storyboard): string[] {
  const words = (...t: string[]) => t.join(' ').split(/\s+/).filter(Boolean).length
  return s.scenes.flatMap((x, i) => {
    const shown = x.kind === 'list' ? words(x.heading, ...x.items) : x.kind === 'code' ? words(x.heading) + x.code.split('\n').length * 2 : x.kind === 'title' || x.kind === 'end' ? words(x.heading, x.text) : words(x.heading)
    const needs = Math.ceil(1 + (shown + words(x.caption)) / 3.5)
    return x.seconds < needs ? [`Scene ${i + 1} has text for about ${needs} seconds, but is shown for ${x.seconds}.`] : []
  })
}

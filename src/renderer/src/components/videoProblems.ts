// What's wrong with a storyboard, by field. checkStoryboard() says it for whoever writes the JSON; this says it for whoever fills in the fields.
import {
  checkStoryboard, FOCUS, LANGUAGES, LONGEST, MUSIC, secondsOf, STORYBOARD_VERSION, STYLES, THEMES, tooFast,
  type PictureRef, type Problem, type Scene, type SceneKind, type Storyboard
} from '../../../shared/storyboard'

/** "scenes.2.heading", "scenes.0.items.1", "thumbnail.text", "title"; '' for what's about all of it. */
export type Problems = Map<string, string>

const PICTURES = new Set(['picture', 'before', 'after'])
const EMPTY = 'Write something here.'
const NO_PICTURE = 'Choose a picture.'
const NO_POINT = 'Add a point.'
const NO_SCENE = 'Add a scene first.'
/** Things that just aren't filled in yet. A new video starts with those, so they aren't held against anybody at once. */
export const isMissing = (text: string): boolean => [EMPTY, NO_PICTURE, NO_POINT, NO_SCENE].includes(text)

function say({ text, path }: Problem, s: Storyboard): string {
  if (path[0] === 'scenes' && path.length === 1) return !s.scenes.length ? NO_SCENE : text.startsWith('The scenes take') ? `The video is ${clock(secondsOf(s))} long. ${clock(LONGEST[s.shape])} is the most for this shape.` : text
  const field = path.at(-1)!
  if (PICTURES.has(String(field))) return NO_PICTURE
  if (/ is empty\.$/.test(text)) return EMPTY
  if (field === 'items') return NO_POINT
  if (field === 'marked') return 'These lines aren’t in the code.'
  const rest = text.replace(/^.*“\w+”(?: \d+)?:? /s, '')
  return rest === text ? text : rest.startsWith('line') ? rest.replace('line', 'Line') : `This ${rest}`
}

/** `gone`: whether a picture that was chosen isn't there any more. */
export function problemsOf(s: Storyboard, gone: (ref: PictureRef) => boolean): Problems {
  const out: Problems = new Map()
  const put = (key: string, text: string) => { if (!out.has(key)) out.set(key, text) }
  const r = checkStoryboard(s)
  for (const p of 'problems' in r ? r.problems : []) put(p.path.length === 1 && p.path[0] === 'scenes' ? '' : p.path.join('.'), say(p, s))
  const look = (at: string, ref: PictureRef | null) => { if (ref && gone(ref)) put(at, 'This picture isn’t there any more. Choose it again.') }
  look('thumbnail.picture', s.thumbnail.picture)
  s.scenes.forEach((x, i) => {
    if (x.kind === 'title' || x.kind === 'picture') look(`scenes.${i}.picture`, x.picture)
    if (x.kind === 'compare') { look(`scenes.${i}.before`, x.before); look(`scenes.${i}.after`, x.after) }
  })
  return out
}

/** Scenes that are too short for their text: how long they should be, by number from 0. */
export function hurried(s: Storyboard): Map<number, number> {
  return new Map(tooFast(s).flatMap((t) => { const m = /^Scene (\d+) .*?about (\d+)/.exec(t); return m ? [[Number(m[1]) - 1, Number(m[2])] as const] : [] }))
}

/** 75.4 → "1:15". */
export const clock = (seconds: number): string => `${Math.floor(Math.round(seconds) / 60)}:${String(Math.round(seconds) % 60).padStart(2, '0')}`

/* ---------- New ones, and ones with holes ---------- */

export function newScene(kind: SceneKind): Scene {
  const all = { seconds: 5, caption: '', heading: '' }
  switch (kind) {
    case 'title': return { kind, ...all, seconds: 4, text: '', picture: null }
    case 'picture': return { kind, ...all, picture: '', move: 'in', focus: 'center' }
    case 'compare': return { kind, ...all, seconds: 6, before: '', after: '', beforeLabel: 'Before', afterLabel: 'After' }
    case 'list': return { kind, ...all, seconds: 6, items: [''] }
    case 'code': return { kind, ...all, seconds: 8, code: '', language: 'text', marked: null }
    case 'end': return { kind, ...all, seconds: 4, text: '' }
  }
}
const KINDS: SceneKind[] = ['title', 'picture', 'compare', 'list', 'code', 'end']

export const newStoryboard = (project: string): Storyboard => ({
  version: STORYBOARD_VERSION, title: '', description: '', project: [...project].slice(0, 40).join('').replace(/[<>]/g, ''), shape: 'wide', theme: 'dark', style: 'clean', accent: '#c96442', music: 'calm',
  thumbnail: { picture: null, text: '' }, scenes: [newScene('title'), newScene('picture'), newScene('end')]
})

/** What was saved can have holes. This fills them, so that every field can be shown and put right. */
export function whole(raw: unknown): Storyboard {
  const get = (v: unknown, k: string): unknown => (v && typeof v === 'object' ? (v as Record<string, unknown>)[k] : undefined)
  const str = (v: unknown, or = '') => (typeof v === 'string' ? v : or)
  const one = <T extends string>(v: unknown, of: readonly T[]): T => (of.includes(v as T) ? (v as T) : of[0])
  const scenes = get(raw, 'scenes')
  return {
    version: STORYBOARD_VERSION, title: str(get(raw, 'title')), description: str(get(raw, 'description')), project: str(get(raw, 'project')),
    shape: one(get(raw, 'shape'), ['wide', 'short']), theme: one(get(raw, 'theme'), THEMES), style: one(get(raw, 'style'), STYLES), accent: str(get(raw, 'accent'), '#c96442'), music: one(get(raw, 'music'), MUSIC),
    thumbnail: { picture: str(get(get(raw, 'thumbnail'), 'picture')) || null, text: str(get(get(raw, 'thumbnail'), 'text')) },
    scenes: (Array.isArray(scenes) ? scenes : []).filter((x) => KINDS.includes(get(x, 'kind') as SceneKind)).map((x): Scene => {
      const blank = newScene(get(x, 'kind') as SceneKind)
      const out: Record<string, unknown> = { ...blank }
      for (const [k, v] of Object.entries(blank)) if (typeof get(x, k) === typeof v && v !== null) out[k] = get(x, k)
      if (blank.kind === 'title') out.picture = str(get(x, 'picture')) || null
      if (blank.kind === 'picture') { out.move = one(get(x, 'move'), ['in', 'out', 'none']); out.focus = one(get(x, 'focus'), FOCUS) }
      if (blank.kind === 'list') { const items = get(x, 'items'); out.items = Array.isArray(items) ? items.map((t) => str(t)) : [''] }
      if (blank.kind === 'code') {
        out.language = one(get(x, 'language'), LANGUAGES)
        const m = get(x, 'marked')
        out.marked = Array.isArray(m) && m.length === 2 && m.every((n) => Number.isInteger(n)) ? m : null
      }
      return out as unknown as Scene
    })
  }
}

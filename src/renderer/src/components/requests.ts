// What a permission card has to say about a request: nothing may be hidden, or look like something else.
import { fmtDuration } from '../turns'
import { asText } from './Guard'

/** Characters nobody can see, or that turn the text around them. A joiner between two emoji is fine. */
const UNSEEN = /(?<![\p{Extended_Pictographic}\p{Emoji_Modifier}\uFE0F])\u200D|\u200D(?!\p{Extended_Pictographic})|[\0-\x08\x0B\x0C\x0E-\x1F\x7F-\x9F\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180F\u200B\u200C\u200E\u200F\u2028-\u202E\u2060-\u206F\u3164\uFEFF\uFFA0\uFFF9-\uFFFB\u{E0000}-\u{E0FFF}]|\r(?!\n)/gu
/** The text with codes such as \u202e in place of those. */
export const visible = (s: string): string => s.replace(UNSEEN, (c) => `\\u${c.codePointAt(0)!.toString(16).padStart(4, '0')}`)

/** The same for every text in a value. Only to look at: what's sent back is always the original. */
export function visibleIn<T>(v: T): T {
  if (typeof v === 'string') return visible(v) as T
  if (Array.isArray(v)) return v.map(visibleIn) as T
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [visible(k), visibleIn(x)])) as T
  return v
}

/** A whole value as JSON. */
export const jsonOf = (v: unknown): string => visible(asText(v))

const text = (v: unknown) => typeof v === 'string'
const plainEdits = (v: unknown) =>
  Array.isArray(v) && v.length > 0 && v.every((e) => e && typeof e === 'object' && text(e.old_string) && text(e.new_string) && Object.entries(e).every(([k, x]) => k === 'old_string' || k === 'new_string' || (k === 'replace_all' && x === false)))

/** The fields ToolInput draws for a tool, and what they have to be for that. */
const DRAWN = new Map<string, Record<string, (v: unknown) => boolean>>([
  ['Bash', { command: text }],
  ['PowerShell', { command: text }],
  ['Write', { file_path: text, content: text }],
  ['Edit', { file_path: text, old_string: text, new_string: text }],
  ['MultiEdit', { file_path: text, edits: plainEdits }],
  ['NotebookEdit', { notebook_path: text, new_source: text }],
  ['ExitPlanMode', { plan: text }]
])
/** Off is how these are anyway. */
const FLAGS = new Set(['dangerouslyDisableSandbox', 'run_in_background', 'replace_all'])

/** The fields a tool's own view leaves out; null when that view can't show this input, so it takes the JSON. */
export function leftOut(tool: string, input: unknown): [string, unknown][] | null {
  const drawn = DRAWN.get(tool)
  if (!drawn || !input || typeof input !== 'object' || Array.isArray(input)) return null
  const all = Object.entries(input)
  if (Object.entries(drawn).some(([k, ok]) => !Object.hasOwn(input, k) || !ok((input as any)[k]))) return null
  // The transcript's view takes `edits` over the two texts next to it.
  if (tool === 'Edit' && Object.hasOwn(input, 'edits')) return null
  return all.filter(([k, v]) => !Object.hasOwn(drawn, k) && !(v === false && FLAGS.has(k)))
}

/** One of those fields in words. */
export function fieldText(key: string, v: unknown): { text: string; warn?: boolean } {
  if (key === 'dangerouslyDisableSandbox' && v === true) return { text: 'Runs outside the sandbox', warn: true }
  if (key === 'run_in_background' && v === true) return { text: 'Runs in the background' }
  if (key === 'replace_all' && v === true) return { text: 'Replaces this text everywhere in the file' }
  if (key === 'timeout' && typeof v === 'number' && v >= 1000) return { text: `Time limit: ${fmtDuration(v)}` }
  return { text: `${visible(key)}: ${jsonOf(v)}` }
}

/** Whether a small pop-up can show all of it: a short command, with nothing else to know. */
export function fitsPopup(tool: string, input: unknown): boolean {
  if (tool !== 'Bash' && tool !== 'PowerShell') return false
  const rest = leftOut(tool, input)
  const command = (input as any)?.command
  return !!rest && rest.every(([k, v]) => k === 'description' && text(v)) && command.trim() !== '' && command.length <= 200 && command.split('\n').length <= 4 && visible(command) === command
}

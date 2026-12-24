// What Claude's tools do, in words: shared by the command log, the transcript, the room and the office.
// And when a limit resets, for the notices and the usage bars.
import { toolLabel } from './connectors'

export const EDIT_TOOLS = new Set(['Edit', 'MultiEdit', 'Write', 'NotebookEdit'])
export const AGENT_TOOLS = new Set(['Agent', 'Task'])
export const COMMAND_TOOLS = new Set(['Bash', 'PowerShell'])

export function basename(p: string): string {
  const parts = p.replace(/[\\/]+$/, '').split(/[\\/]/)
  return parts[parts.length - 1] || p
}

/** Short human description of a tool call: its file, command, address… */
export function toolSummary(name: string, input: any): string {
  if (!input || typeof input !== 'object') return ''
  switch (name) {
    case 'Bash':
    case 'PowerShell':
      return input.command ?? ''
    case 'Read':
    case 'Write':
    case 'Edit':
    case 'MultiEdit':
    case 'NotebookEdit':
      return input.file_path ?? input.notebook_path ?? ''
    case 'Glob':
    case 'Grep':
      return input.pattern ?? ''
    case 'WebFetch':
      return input.url ?? ''
    case 'WebSearch':
      return input.query ?? ''
    case 'Task':
    case 'Agent':
      return input.description ?? ''
    case 'TodoWrite':
      return `${(input.todos ?? []).length} items`
    case 'AskUserQuestion':
      return (Array.isArray(input.questions) ? input.questions : []).map((q: any) => q?.question ?? '').join(' ')
    case 'ExitPlanMode':
      return String(input.plan ?? '').trim().split('\n')[0].replace(/^#+\s*/, '')
    default:
      return input.description ?? input.command ?? input.file_path ?? input.path ?? input.url ?? ''
  }
}

const lines = (s: unknown) => (typeof s === 'string' && s ? s.replace(/\n$/, '').split('\n') : [])

/** The lines each part of an edit removes and adds, without the unchanged ones around them. */
export function editLines(name: string, input: any): { removed: string[]; added: string[] }[] {
  if (name === 'Write') return [{ removed: [], added: lines(input?.content) }]
  if (name === 'NotebookEdit') return [{ removed: [], added: lines(input?.new_source) }]
  return (Array.isArray(input?.edits) ? input.edits : [input]).map((e: any) => {
    const a = lines(e?.old_string)
    const b = lines(e?.new_string)
    let head = 0
    while (head < a.length && head < b.length && a[head] === b[head]) head++
    let tail = 0
    while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++
    return { removed: a.slice(head, a.length - tail), added: b.slice(head, b.length - tail) }
  })
}

/** Lines an edit added and removed. */
export function editDelta(name: string, input: any): { added: number; removed: number } {
  let added = 0
  let removed = 0
  for (const e of editLines(name, input)) {
    added += e.added.length
    removed += e.removed.length
  }
  return { added, removed }
}

/** What somebody is up to. */
export type Doing = 'idle' | 'think' | 'write' | 'run' | 'read' | 'search' | 'web' | 'look' | 'plan' | 'call' | 'tool' | 'talk'

/** What a tool call looks like from the outside: "Editing main.lua". */
export function doingOf(name: string, input: any): { doing: Doing; label: string } {
  const file = basename(String(input?.file_path ?? input?.notebook_path ?? ''))
  if (name === 'Write') return { doing: 'write', label: `Writing ${file}` }
  if (EDIT_TOOLS.has(name)) return { doing: 'write', label: `Editing ${file}` }
  if (name === 'Read') return { doing: 'read', label: `Reading ${file}` }
  if (name === 'Grep' || name === 'Glob') return { doing: 'search', label: `Looking for ${input?.pattern ?? 'files'}` }
  if (name === 'TodoWrite' || /^Task(Create|Update|List|Get)$/.test(name)) return { doing: 'plan', label: 'Updating the plan' }
  if (name === 'ExitPlanMode') return { doing: 'plan', label: 'Showing you the plan' }
  if (name === 'AskUserQuestion') return { doing: 'tool', label: 'Asking you something' }
  if (AGENT_TOOLS.has(name)) return { doing: 'call', label: `Calling a helper: ${input?.description ?? ''}` }
  if (name === 'SendMessage') return { doing: 'call', label: `Following up: ${input?.summary ?? ''}` }
  if (/screenshot|screen_?capture|record/i.test(name) || input?.action === 'screenshot') return { doing: 'look', label: 'Taking a screenshot' }
  if (COMMAND_TOOLS.has(name)) return { doing: 'run', label: String(input?.description || input?.command || 'Running a command').split('\n')[0] }
  if (name === 'WebFetch' || name === 'WebSearch' || /browser|navigate|chrome/i.test(name)) return { doing: 'web', label: toolSummary(name, input) || 'Looking something up' }
  return { doing: 'tool', label: `Using ${toolLabel(name)}` }
}

/** When a limit resets: the time, with the weekday when it isn't today. */
export function fmtReset(v: string | number | null | undefined): string {
  if (v == null) return ''
  const t = typeof v === 'number' ? v : Date.parse(v)
  if (!Number.isFinite(t)) return ''
  const d = new Date(t)
  const sameDay = d.toDateString() === new Date().toDateString()
  const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
  return sameDay ? time : `${d.toLocaleDateString(undefined, { weekday: 'short' })} ${time}`
}

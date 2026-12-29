// What Claude's tools do, in words: shared by the command log, the transcript and the office.
// And when a limit resets, for the notices and the usage bars.
import { toolLabel } from './connectors.ts'
import { fmtTime, fmtWeekday } from './format.ts'

/** The target of links in texts Claude wrote, or others: these ask before they open (see openPage in main/index.ts). */
export const OUTSIDE = 'outside'

export const EDIT_TOOLS = new Set(['Edit', 'MultiEdit', 'Write', 'NotebookEdit'])
export const AGENT_TOOLS = new Set(['Agent', 'Task'])
export const COMMAND_TOOLS = new Set(['Bash', 'PowerShell'])

/** An agent's job without the mark that says which skill it needs: that's for the studio (main/officeStaff.ts). */
export const jobName = (description: unknown): string => String(description ?? '').replace(NEEDS_MARK, '')
export const NEEDS_MARK = /(?<!\s)\s*\[needs:\s*([a-z0-9]+)\]\s*$/i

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
      return jobName(input.description)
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

/**
 * The places where two texts differ, in order: the same rows the transcript's diff shows
 * (renderer/src/code/lines.ts), without the lines they share.
 */
function changes(a: string[], b: string[]): { removed: string[]; added: string[] }[] {
  let head = 0
  while (head < a.length && head < b.length && a[head] === b[head]) head++
  let tail = 0
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++
  const x = a.slice(head, a.length - tail)
  const y = b.slice(head, b.length - tail)
  const [n, m] = [x.length, y.length]
  // Two long texts with little in common aren't worth the time.
  if (!n || !m || n * m > 1_000_000) return n || m ? [{ removed: x, added: y }] : []
  // Longest common subsequence, from the end
  const w = m + 1
  const len = new Uint16Array((n + 1) * w)
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) len[i * w + j] = x[i] === y[j] ? len[(i + 1) * w + j + 1] + 1 : Math.max(len[(i + 1) * w + j], len[i * w + j + 1])
  const out: { removed: string[]; added: string[] }[] = []
  let part: { removed: string[]; added: string[] } | null = null
  const open = () => { if (!part) out.push((part = { removed: [], added: [] })); return part }
  let i = 0
  let j = 0
  while (i < n || j < m) {
    if (i < n && j < m && x[i] === y[j]) { part = null; i++; j++ }
    else if (j >= m || (i < n && len[(i + 1) * w + j] >= len[i * w + j + 1])) open().removed.push(x[i++])
    else open().added.push(y[j++])
  }
  return out
}

/** The lines each part of an edit really removes and adds. */
export function editLines(name: string, input: any): { removed: string[]; added: string[] }[] {
  if (name === 'Write') return [{ removed: [], added: lines(input?.content) }]
  if (name === 'NotebookEdit') return [{ removed: [], added: lines(input?.new_source) }]
  return (Array.isArray(input?.edits) ? input.edits : [input]).flatMap((e: any) => changes(lines(e?.old_string), lines(e?.new_string)))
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
/** What Marketing and Support do with their own tools. The names of the tools are in main/outreach/agents.ts. */
const OUTREACH_DOING: Record<string, string> = {
  messages: 'Looking through the messages', message: 'Reading a message', reply: 'Writing a reply', post: 'Writing a post', report: 'Filing a report',
  channels: 'Looking at the channels', draft: 'Writing a draft', drafts: 'Looking through the drafts'
}

export function doingOf(name: string, input: any): { doing: Doing; label: string } {
  const file = basename(String(input?.file_path ?? input?.notebook_path ?? ''))
  if (name === 'Write') return { doing: 'write', label: `Writing ${file}` }
  if (EDIT_TOOLS.has(name)) return { doing: 'write', label: `Editing ${file}` }
  if (name === 'Read') return { doing: 'read', label: `Reading ${file}` }
  if (name === 'Grep' || name === 'Glob') return { doing: 'search', label: `Looking for ${input?.pattern ?? 'files'}` }
  if (name === 'TodoWrite' || /^Task(Create|Update|List|Get)$/.test(name)) return { doing: 'plan', label: 'Updating the plan' }
  if (name === 'ExitPlanMode') return { doing: 'plan', label: 'Showing you the plan' }
  if (name === 'AskUserQuestion') return { doing: 'tool', label: 'Asking you something' }
  if (AGENT_TOOLS.has(name)) return { doing: 'call', label: `Calling a helper: ${jobName(input?.description)}` }
  if (name === 'SendMessage') return { doing: 'call', label: `Following up: ${input?.summary ?? ''}` }
  if (/screenshot|screen_?capture|record/i.test(name) || input?.action === 'screenshot') return { doing: 'look', label: 'Taking a screenshot' }
  if (COMMAND_TOOLS.has(name)) return { doing: 'run', label: String(input?.description || input?.command || 'Running a command').split('\n')[0] }
  if (name === 'WebFetch' || name === 'WebSearch' || /browser|navigate|chrome/i.test(name)) return { doing: 'web', label: toolSummary(name, input) || 'Looking something up' }
  const outreach = /^mcp__switchboard-outreach__(\w+)$/.exec(name)?.[1] ?? ''
  return { doing: 'tool', label: Object.hasOwn(OUTREACH_DOING, outreach) ? OUTREACH_DOING[outreach] : `Using ${toolLabel(name)}` }
}

/** When a limit resets: the time, with the weekday when it isn't today. */
export function fmtReset(v: string | number | null | undefined): string {
  if (v == null) return ''
  const t = typeof v === 'number' ? v : Date.parse(v)
  if (!Number.isFinite(t)) return ''
  const d = new Date(t)
  return d.toDateString() === new Date().toDateString() ? fmtTime(d) : `${fmtWeekday(d, 'short')} ${fmtTime(d)}`
}

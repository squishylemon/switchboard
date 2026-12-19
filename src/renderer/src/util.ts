import type { AccountUsage, AccountView, DayStats, TokenUsage, TranscriptItem } from '../../shared/types'

export const emptyUsage = (): TokenUsage => ({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0 })

/**
 * One API message can arrive as several transcript entries (one per content block), each
 * repeating the message's usage with counts that only grow. Keep the largest of each.
 */
export function maxUsage(a: TokenUsage | undefined, b: TokenUsage | undefined): TokenUsage | undefined {
  if (!a) return b
  if (!b) return a
  return { input: Math.max(a.input, b.input), output: Math.max(a.output, b.output), cacheRead: Math.max(a.cacheRead, b.cacheRead), cacheWrite: Math.max(a.cacheWrite, b.cacheWrite) }
}

export function addUsage(a: TokenUsage, b: TokenUsage): TokenUsage {
  return { input: a.input + b.input, output: a.output + b.output, cacheRead: a.cacheRead + b.cacheRead, cacheWrite: a.cacheWrite + b.cacheWrite }
}

export const usageTotal = (u: TokenUsage) => u.input + u.output + u.cacheRead + u.cacheWrite
/** Tokens the model read for a message: its whole context at that point. */
export const usageContext = (u: TokenUsage) => u.input + u.cacheRead + u.cacheWrite

/** Usage per API message for a transcript, counting each message id once. */
export function usageByMessage(items: TranscriptItem[]): Map<string, TokenUsage> {
  const m = new Map<string, TokenUsage>()
  for (const it of items) {
    if (it.role !== 'assistant' || !it.usage) continue
    m.set(it.id, maxUsage(m.get(it.id), it.usage)!)
  }
  return m
}

/** A token breakdown for a tooltip. */
export function usageTitle(u: TokenUsage, heading: string): string {
  const f = (n: number) => n.toLocaleString()
  return [
    heading,
    `Input: ${f(u.input)}`,
    `Cache read: ${f(u.cacheRead)}`,
    `Cache write: ${f(u.cacheWrite)}`,
    `Output: ${f(u.output)}`,
    `Total: ${f(usageTotal(u))}`
  ].join('\n')
}

export function accountColor(id: string | null | undefined): string {
  if (!id) return 'var(--faint)'
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
  const hues = [205, 150, 35, 280, 330, 95, 15, 250, 180, 55]
  return `hsl(${hues[h % hues.length]} 70% 62%)`
}

export function fmtPct(n: number | null | undefined): string {
  return n == null ? '–' : `${Math.round(n)}%`
}

export function fmtTokens(n: number): string {
  if (n >= 1e9) return (n / 1e9).toFixed(1) + 'B'
  if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M'
  if (n >= 1e3) return (n / 1e3).toFixed(1) + 'k'
  return String(n)
}

export function fmtUsd(n: number): string {
  return n >= 100 ? `$${n.toFixed(0)}` : `$${n.toFixed(2)}`
}

export function fmtRel(ts: number): string {
  const d = Date.now() - ts
  if (d < 60_000) return 'now'
  if (d < 3_600_000) return `${Math.floor(d / 60_000)}m`
  if (d < 86_400_000) return `${Math.floor(d / 3_600_000)}h`
  if (d < 7 * 86_400_000) return `${Math.floor(d / 86_400_000)}d`
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export function fmtReset(v: string | number | null | undefined): string {
  if (v == null) return ''
  const t = typeof v === 'number' ? v : Date.parse(v)
  if (!Number.isFinite(t)) return ''
  const d = new Date(t)
  const sameDay = d.toDateString() === new Date().toDateString()
  const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
  return sameDay ? time : `${d.toLocaleDateString(undefined, { weekday: 'short' })} ${time}`
}

export function basename(p: string): string {
  const parts = p.replace(/[\\/]+$/, '').split(/[\\/]/)
  return parts[parts.length - 1] || p
}

export function planName(t: string | null | undefined): string {
  if (!t) return ''
  const map: Record<string, string> = { pro: 'Pro', max: 'Max', team: 'Team', enterprise: 'Enterprise', free: 'Free' }
  return map[t.toLowerCase()] ?? t
}

export const emptyStats = (): DayStats => ({ turns: 0, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, estCostUsd: 0 })

export function sumStats(stats: Record<string, DayStats>, days: number): DayStats {
  const out = emptyStats()
  const cutoff = new Date(Date.now() - (days - 1) * 86_400_000).toISOString().slice(0, 10)
  for (const [day, s] of Object.entries(stats)) {
    if (day < cutoff) continue
    out.turns += s.turns
    out.inputTokens += s.inputTokens
    out.outputTokens += s.outputTokens
    out.cacheReadTokens += s.cacheReadTokens
    out.cacheWriteTokens += s.cacheWriteTokens
    out.estCostUsd += s.estCostUsd
  }
  return out
}

export function addStats(a: DayStats, b: DayStats): DayStats {
  return {
    turns: a.turns + b.turns,
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    cacheReadTokens: a.cacheReadTokens + b.cacheReadTokens,
    cacheWriteTokens: a.cacheWriteTokens + b.cacheWriteTokens,
    estCostUsd: a.estCostUsd + b.estCostUsd
  }
}

export const totalTokens = (s: DayStats) => s.inputTokens + s.outputTokens + s.cacheReadTokens + s.cacheWriteTokens

export function usageScore(u: AccountUsage | null | undefined): number | null {
  if (!u || !u.available) return null
  return Math.max(u.fiveHour?.utilization ?? 0, u.sevenDay?.utilization ?? 0)
}

/** Average utilization across signed-in, enabled accounts that report plan limits. */
export function combinedUsage(accounts: AccountView[]): { fiveHour: number | null; sevenDay: number | null; counted: number } {
  const xs = accounts.filter((a) => a.loggedIn && a.enabled && a.usage?.available)
  const avg = (f: (u: AccountUsage) => number | null | undefined) => {
    const vals = xs.map((a) => f(a.usage!)).filter((v): v is number => v != null)
    return vals.length ? vals.reduce((p, c) => p + c, 0) / vals.length : null
  }
  return { fiveHour: avg((u) => u.fiveHour?.utilization), sevenDay: avg((u) => u.sevenDay?.utilization), counted: xs.length }
}

export function isLimited(a: AccountView): boolean {
  return !!a.limitedUntil && a.limitedUntil > Date.now()
}

/** Merge consecutive assistant items that belong to the same API message. */
export function mergeItems(items: TranscriptItem[]): TranscriptItem[] {
  const out: TranscriptItem[] = []
  for (const it of items) {
    const last = out[out.length - 1]
    if (last && it.role === 'assistant' && last.role === 'assistant' && last.id === it.id) {
      const seen = new Set(last.blocks.map((b) => JSON.stringify(b)))
      out[out.length - 1] = { ...last, blocks: [...last.blocks, ...it.blocks.filter((b) => !seen.has(JSON.stringify(b)))], usage: maxUsage(last.usage, it.usage) }
    } else {
      out.push(it)
    }
  }
  return out
}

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
    default:
      return input.description ?? input.command ?? input.file_path ?? input.path ?? input.url ?? ''
  }
}

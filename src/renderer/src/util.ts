import type { AccountUsage, AccountView, DayStats, TokenUsage, TranscriptItem } from '../../shared/types'

import { fmtDate, fmtNumber } from '../../shared/format.ts'

export { fmtTokens, fmtTokensFine, fmtUsd } from '../../shared/format.ts'
export { basename, fmtReset, toolSummary } from '../../shared/tools.ts'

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
  const f = (n: number) => fmtNumber(n)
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

export function fmtRel(ts: number): string {
  const d = Date.now() - ts
  if (d < 60_000) return 'now'
  if (d < 3_600_000) return `${Math.floor(d / 60_000)}m`
  if (d < 86_400_000) return `${Math.floor(d / 3_600_000)}h`
  if (d < 7 * 86_400_000) return `${Math.floor(d / 86_400_000)}d`
  return fmtDate(ts)
}

/** Looks up a name that comes from a text. A plain `list[name]` also finds what every object has, such as `constructor`. */
export const own = <T,>(list: Readonly<Record<string, T>>, name: string): T | undefined => (Object.hasOwn(list, name) ? list[name] : undefined)

export function planName(t: string | null | undefined): string {
  if (!t) return ''
  const map: Record<string, string> = { pro: 'Pro', max: 'Max', team: 'Team', enterprise: 'Enterprise', free: 'Free' }
  return own(map, t.toLowerCase()) ?? t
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

/** Whether the account's weekly limit is used up, so that it can't work whatever is left of the five hours, and when it resets if that's known. */
export function weekUsedUp(a: AccountView): { resetsAt: number | null } | null {
  const now = Date.now()
  const week = a.usage?.available ? a.usage.sevenDay : null
  const resets = week?.resetsAt ? Date.parse(week.resetsAt) || null : null
  // Opus and Sonnet have weekly limits of their own (seven_day_opus…): the account can still work with the other models.
  const refused = a.limitedReason === 'seven_day' && isLimited(a)
  // A reading from before the reset says nothing about the new week.
  const full = (week?.utilization ?? 0) >= 100 && !(resets && resets <= now)
  if (!refused && !full) return null
  return { resetsAt: resets && resets > now ? resets : refused ? a.limitedUntil : null }
}

export interface CombinedUsage {
  fiveHour: number | null
  sevenDay: number | null
  counted: number
  /** Accounts whose week is used up: they don't count in `fiveHour`. `all`: no other one is left. `resetsAt`: the earliest reset. */
  usedUp: { count: number; all: boolean; resetsAt: number | null }
}

/** Average utilization across signed-in, enabled accounts that report plan limits. */
export function combinedUsage(accounts: AccountView[]): CombinedUsage {
  const active = accounts.filter((a) => a.loggedIn && a.enabled)
  const xs = active.filter((a) => a.usage?.available)
  const weeks = active.map(weekUsedUp).filter((w) => w !== null)
  const resets = weeks.map((w) => w.resetsAt).filter((t) => t !== null)
  const avg = (of: AccountView[], f: (u: AccountUsage) => number | null | undefined) => {
    const vals = of.map((a) => f(a.usage!)).filter((v): v is number => v != null)
    return vals.length ? vals.reduce((p, c) => p + c, 0) / vals.length : null
  }
  return {
    fiveHour: avg(xs.filter((a) => !weekUsedUp(a)), (u) => u.fiveHour?.utilization),
    sevenDay: avg(xs, (u) => u.sevenDay?.utilization),
    counted: xs.length,
    usedUp: { count: weeks.length, all: weeks.length > 0 && weeks.length === active.length, resetsAt: resets.length ? Math.min(...resets) : null }
  }
}

export function isLimited(a: AccountView): boolean {
  return !!a.limitedUntil && a.limitedUntil > Date.now()
}

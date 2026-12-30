// How many tokens an account used, and about how many its limits allow. Anthropic only says how many percent of a
// limit are used, so two readings of the same window are compared with the tokens used here between them.
//
// Limits don't count every kind of token the same, and cache reads are most of the raw number. So this works with a
// weight, the price at API rates, and turns the result into tokens at the account's usual mix.
import type { AccountUsage, DayStats, RateWindow } from './types'

const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR
export const FIVE = 5 * HOUR
export const WEEK = 7 * DAY

/** Input, output, cache reads, cache writes, and the weight of all of them. */
export type Sums = [number, number, number, number, number]
/** What was used in a minute, or in an hour once it's older, with the time of the last of it. */
type Row = [at: number, ...Sums]
/** One look at a limit, and everything used here until then. `rough`: that sum was worked out from daily ones. */
export interface Reading { at: number; pct: number; ends: number; sums: Sums; rough?: true }

export interface TokenLog {
  /** The first day that counts. */
  since: number
  /** From when on the time of every amount is known. Before that, only the day is. */
  timed: number
  total: Sums
  rows: Row[]
  five: Reading[]
  week: Reading[]
  plan: string | null
}

export interface TokenKinds { input: number; output: number; cacheRead: number; cacheWrite: number }

/** An allowance in tokens. `low` and `high` are far apart when it depends a lot on the kind of work. */
export interface Allowance { tokens: number; low: number; high: number }
export interface LimitUse {
  /** Used here in this window; null when none has begun. `from`: later than its start when that isn't known for all of it. */
  used: { tokens: number; from: number | null } | null
  allowance: Allowance | null
  left: number | null
  /** At the current pace: when it's used up, or that it lasts. Null when the pace isn't known. */
  lasts: { until: number } | 'reset' | null
  /** Hours of work like in the last hour that a full window is enough for. */
  hours: number | null
}
export interface TokenView { since: number; total: TokenKinds; five: LimitUse; week: LimitUse }

const KEEP_MINUTES = 6 * HOUR
const KEEP_ROWS = 8 * DAY
const KEEP_READINGS = 35 * DAY
/** Two times for the end of a window this close together mean the same one. */
const SAME = 5 * MIN
/** Percent between two readings to compare, or rounding to whole percent decides the result. */
const STEP = { five: 4, week: 3 }
/** Percent that have to be compared in all before there's an estimate. */
const ENOUGH = { five: 8, week: 5 }
/** A reading older than this says nothing about the pace. */
const OLD = 30 * MIN

const zero = (): Sums => [0, 0, 0, 0, 0]
const plus = (a: Sums, b: ArrayLike<number>, by = 1): Sums => a.map((v, i) => v + b[i] * by) as Sums
const minus = (a: Sums, b: Sums): Sums => plus(a, b, -1)
const tokensIn = (s: Sums): number => s[0] + s[1] + s[2] + s[3]
const sumsOf = (r: Row): Sums => r.slice(1) as Sums

/** The weight when the price isn't known: that of a middling model. */
const weigh = (s: DayStats | { inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number; estCostUsd?: number }): Sums => [
  s.inputTokens, s.outputTokens, s.cacheReadTokens, s.cacheWriteTokens,
  s.estCostUsd || (s.inputTokens * 4 + s.outputTokens * 20 + s.cacheReadTokens * 0.3 + s.cacheWriteTokens * 5) / 1e6
]

/** A new log. It starts with the daily sums there are, spread over their days. */
export function newLog(stats: Record<string, DayStats>, now: number): TokenLog {
  const days = Object.keys(stats).filter((d) => Date.parse(d) <= now).sort()
  const log: TokenLog = { since: days.length ? Date.parse(days[0]) : now, timed: now, total: zero(), rows: [], five: [], week: [], plan: null }
  for (const d of days) {
    const sums = weigh(stats[d]), from = Date.parse(d), to = Math.min(from + DAY, now)
    log.total = plus(log.total, sums)
    if (to <= now - KEEP_ROWS) continue
    const parts = Math.max(1, Math.ceil((to - from) / HOUR))
    for (let i = 0; i < parts; i++) log.rows.push([Math.min(from + (i + 0.5) * HOUR, now - 1), ...plus(zero(), sums, 1 / parts)])
  }
  return log
}

/** The clock was put back: what lies ahead of it now was a moment ago. The order stays, and that's what counts. */
function settle(log: TokenLog, now: number): void {
  if (Math.max(log.rows.at(-1)?.[0] ?? 0, log.five.at(-1)?.at ?? 0, log.week.at(-1)?.at ?? 0, log.timed) <= now) return
  for (const r of log.rows) if (r[0] > now) r[0] = now
  for (const r of [...log.five, ...log.week]) if (r.at > now) r.at = now
  log.timed = Math.min(log.timed, now)
  log.since = Math.min(log.since, now)
}

export function addTokens(log: TokenLog, delta: Partial<DayStats>, now: number): void {
  const sums = weigh({ inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, ...delta })
  if (!tokensIn(sums)) return
  settle(log, now)
  log.total = plus(log.total, sums)
  const last = log.rows.at(-1)
  if (last && last[0] >= log.timed && Math.floor(last[0] / MIN) === Math.floor(now / MIN)) return void log.rows.splice(-1, 1, [now, ...plus(sumsOf(last), sums)])
  log.rows.push([now, ...sums])
  const rows: Row[] = []
  for (const r of log.rows) {
    if (r[0] < now - KEEP_ROWS) continue
    const b = rows.at(-1)
    if (b && r[0] < now - KEEP_MINUTES && Math.floor(b[0] / HOUR) === Math.floor(r[0] / HOUR)) rows.splice(-1, 1, [r[0], ...plus(sumsOf(b), sumsOf(r))])
    else rows.push(r)
  }
  log.rows = rows
}

/** Everything used until then. */
function sumsAt(log: TokenLog, at: number): Sums {
  let s = log.total
  for (let i = log.rows.length - 1; i >= 0 && log.rows[i][0] > at; i--) s = minus(s, sumsOf(log.rows[i]))
  return s
}

/** The account has somebody else's limits now, so its readings say nothing any more. */
export function forgetReadings(log: TokenLog): void {
  log.five = []
  log.week = []
}

const endOf = (w: RateWindow | null): number => (w?.resetsAt ? Date.parse(w.resetsAt) || 0 : 0)

export function addReading(log: TokenLog, u: AccountUsage, now: number): void {
  if (!u.available) return
  settle(log, now)
  const at = Math.min(u.fetchedAt, now)
  if (u.subscriptionType && u.subscriptionType !== log.plan) {
    if (log.plan) forgetReadings(log)
    log.plan = u.subscriptionType
  }
  for (const [key, w, length] of [['five', u.fiveHour, FIVE], ['week', u.sevenDay, WEEK]] as const) {
    const ends = endOf(w)
    if (!w || w.utilization === null || ends <= at) continue
    const list = log[key].filter((r) => r.at > now - KEEP_READINGS), last = list.at(-1)
    log[key] = list
    if (last && at < last.at) continue
    const pct = w.utilization, same = !!last && Math.abs(last.ends - ends) < SAME && pct >= last.pct
    // Always the first look at a percentage, so that the time until the next one covers all of it.
    if (same && pct - last.pct < 1) continue
    const start = ends - length
    if (!same && last) log[key] = thin(list, STEP[key])
    const to = log[key]
    if (!same && (!last || last.ends <= start + SAME)) {
      // A window begins with nothing used. After a free reset, or in the middle of one, nobody knows when that was.
      if (start >= log.timed) to.push({ at: start, pct: 0, ends, sums: sumsAt(log, start) })
      else if (key === 'week' && !last && log.since + DAY <= start) {
        const sums = sumsAt(log, start), all = tokensIn(minus(sumsAt(log, at), sums))
        const day = Math.floor(start / DAY) * DAY, edge = tokensIn(minus(sumsAt(log, day + DAY), sumsAt(log, day)))
        // How much of the first day belongs to it is a guess.
        if (edge <= all * 0.4) to.push({ at: start, pct: 0, ends, sums, rough: true })
      }
    }
    to.push({ at, pct, ends, sums: sumsAt(log, at) })
  }
}

/** Of windows that are over, only the readings that pairs() goes by. */
function thin(readings: Reading[], step: number): Reading[] {
  let from: Reading | null = null
  return readings.filter((r) => {
    if (from && Math.abs(r.ends - from.ends) < SAME && r.pct >= from.pct && r.pct - from.pct < step) return false
    from = r
    return true
  })
}

interface Pair { pct: number; sums: Sums; at: number; rough: boolean }

/** Readings of the same window, far enough apart to compare. */
function pairs(readings: Reading[], step: number): Pair[] {
  const out: Pair[] = []
  let from: Reading | null = null, before: Reading | null = null
  for (const r of readings) {
    if (!from || !before || Math.abs(r.ends - from.ends) >= SAME || r.pct < before.pct) from = r
    // At 100% there's no telling how much came after it, with extra usage for example.
    else if (r.pct < 100 && r.pct - from.pct >= step) {
      out.push({ pct: r.pct - from.pct, sums: minus(r.sums, from.sums), at: r.at, rough: !!from.rough })
      from = r
    }
    before = r
  }
  return out
}

function quantile(xs: { v: number; by: number }[], q: number): number {
  const s = [...xs].sort((a, b) => a.v - b.v)
  let left = s.reduce((n, x) => n + x.by, 0) * q
  for (const x of s) if ((left -= x.by) <= 0) return x.v
  return s.at(-1)?.v ?? 0
}

/** What a full window allows, as a weight and in tokens. */
export function estimate(readings: Reading[], key: 'five' | 'week', now: number): (Allowance & { weight: number }) | null {
  // Newer ones count more: limits change.
  const all = pairs(readings, STEP[key]).map((p) => ({ ...p, by: p.pct * 0.5 ** ((now - p.at) / (14 * DAY)), each: p.sums[4] / p.pct }))
  // Use elsewhere raises the percentage without tokens here, so such pairs are too low, never too high. The higher ones say what's normal.
  const top = quantile(all.map((p) => ({ v: p.each, by: p.by })), 0.9)
  const some = all.filter((p) => p.each > top * 0.3)
  const usual = quantile(some.map((p) => ({ v: p.each, by: p.by })), 0.65)
  const good = some.filter((p) => p.each >= usual * 0.7 && p.each <= usual * 1.6)
  const pct = good.reduce((n, p) => n + p.pct, 0)
  if (pct < ENOUGH[key] || !usual || good.length * 4 < all.length) return null
  const share = good.reduce((n, p) => n + p.by, 0)
  const sums = good.reduce((s, p) => plus(s, p.sums, p.by / p.pct), zero())
  const tokens = (tokensIn(sums) / share) * 100
  // When many of the rest don't fit, limits count this work otherwise than by price: then the range covers them, too.
  const each = (pct < some.reduce((n, p) => n + p.pct, 0) * 0.75 ? some : good).map((p) => ({ v: (tokensIn(p.sums) / p.pct) * 100, by: p.by }))
  const rough = good.every((p) => p.rough)
  return {
    weight: (sums[4] / share) * 100, tokens,
    low: Math.min(rough ? tokens * 0.75 : tokens, quantile(each, 0.1)), high: Math.max(rough ? tokens * 1.35 : tokens, quantile(each, 0.9))
  }
}

/** Percent an hour that are used up now, for a window that's running. */
function paceOf(log: TokenLog, readings: Reading[], u: AccountUsage, w: RateWindow, key: 'five' | 'week', full: number | null, now: number): number | null {
  if (now - u.fetchedAt > OLD) return null
  const at = Math.min(u.fetchedAt, now), ends = endOf(w), start = ends - (key === 'five' ? FIVE : WEEK)
  const mine = readings.filter((r) => Math.abs(r.ends - ends) < SAME && r.at <= at)
  // The five hours by the last hour, the week by the last day: nights and breaks are part of it.
  const since = Math.max(start, at - (key === 'five' ? HOUR : DAY))
  if (at - since < (key === 'five' ? 10 * MIN : 6 * HOUR)) return null
  // The percentage knows about use elsewhere, too.
  const before = since === start ? 0 : mine.findLast((r) => r.at <= since)?.pct
  const risen = before === undefined ? null : w.utilization! - before
  if (risen !== null && risen >= 3) return (risen * HOUR) / (at - since)
  const from = Math.max(since, log.timed), span = now - from
  if (full && span >= (key === 'five' ? 10 * MIN : 6 * HOUR)) return ((minus(log.total, sumsAt(log, from))[4] / full) * 100 * HOUR) / span
  if (key === 'week' && w.utilization! >= 1) return (w.utilization! * HOUR) / (at - start)
  return risen === 0 ? 0 : null
}

function limitUse(log: TokenLog, key: 'five' | 'week', w: RateWindow | null, u: AccountUsage | null, now: number): LimitUse {
  const readings = log[key], full = estimate(readings, key, now), ends = endOf(w), start = ends - (key === 'five' ? FIVE : WEEK)
  const runs = !!u && !!w && w.utilization !== null && ends > now
  const pct = runs ? Math.min(100, w.utilization!) : 0
  // Daily sums say enough about a week, but nothing about five hours.
  const known = key === 'week' ? log.since : log.timed, from = Math.max(start, known)
  const hour = Math.max(log.timed, now - HOUR), lately = minus(log.total, sumsAt(log, hour))[4]
  const pace = runs && pct < 100 ? paceOf(log, readings, u, w, key, full?.weight ?? null, now) : null
  const until = pace ? now + ((100 - pct) / pace) * HOUR : Infinity
  return {
    used: runs ? { tokens: tokensIn(minus(log.total, sumsAt(log, from))), from: from > start ? from : null } : null,
    allowance: full && { tokens: full.tokens, low: full.low, high: full.high },
    left: full && full.tokens * (1 - pct / 100),
    lasts: pace === null ? null : until < ends ? { until } : 'reset',
    hours: full && lately > 0 && now - hour >= 20 * MIN ? full.weight / ((lately * HOUR) / (now - hour)) : null
  }
}

export function tokenView(log: TokenLog, usage: AccountUsage | null, now: number): TokenView {
  const u = usage?.available ? usage : null
  const [input, output, cacheRead, cacheWrite] = log.total
  return { since: log.since, total: { input, output, cacheRead, cacheWrite }, five: limitUse(log, 'five', u?.fiveHour ?? null, u, now), week: limitUse(log, 'week', u?.sevenDay ?? null, u, now) }
}

/** Rounded to two digits: more would look exact. */
export const roughly = (n: number): number => (n > 0 ? Number(n.toPrecision(2)) : 0)
/** Whether the kind of work makes so much of a difference that one number would mislead. */
export const isWide = (a: Allowance): boolean => a.high > a.low * 1.5

// Counts what a session's CLI uses, as it's reported and each token once. A message is reported several times with
// numbers that only grow: when it starts, for each of its blocks, and when it's done. Agents' messages never get
// their final numbers, and some requests aren't shown at all, so each result's sum for the whole session fills that up.
import type { DayStats } from '../shared/types'

// $ per million tokens (input, output, and cache reads where they aren't a tenth of input). An estimate of the API-equivalent cost only.
const PRICES: [RegExp, number, number, number?][] = [
  [/(fable|mythos)-5-2/, 8, 40, 0.2],
  [/fable|mythos/, 10, 50],
  [/opus-5-[56]/, 4, 20, 0.2],
  [/opus/, 5, 25],
  [/sonnet-5-6/, 2, 10, 0.1],
  [/sonnet-5/, 2, 10],
  [/sonnet/, 3, 15],
  [/haiku-5/, 0.1, 0.5],
  [/haiku/, 1, 5]
]

/** Input, output, cache reads, cache writes, and how many of those are kept for an hour. */
type Counts = [number, number, number, number, number]
const none = (): Counts => [0, 0, 0, 0, 0]
const each = (f: (i: number) => number): Counts => [f(0), f(1), f(2), f(3), f(4)]
const total = (c: Counts): number => c[0] + c[1] + c[2] + c[3]

function estimateCost(model: string, c: Counts): number {
  const p = PRICES.find(([re]) => re.test(model))
  if (!p) return 0
  const [, pin, pout, pread = pin * 0.1] = p
  return (c[0] * pin + (c[3] - c[4]) * pin * 1.25 + c[4] * pin * 2 + c[2] * pread + c[1] * pout) / 1e6
}

const n = (v: unknown): number => (Number.isFinite(v) ? Math.max(0, v as number) : 0)
const ofMessage = (u: any): Counts => [n(u?.input_tokens), n(u?.output_tokens), n(u?.cache_read_input_tokens), n(u?.cache_creation_input_tokens), n(u?.cache_creation?.ephemeral_1h_input_tokens)]
const ofModel = (u: any): Counts => [n(u?.inputTokens), n(u?.outputTokens), n(u?.cacheReadInputTokens), n(u?.cacheCreationInputTokens), n(u?.cacheCreationEphemeral1hInputTokens)]
/** "claude-opus-5-6[1m]" and "claude-opus-5-6" are the same. */
const plain = (model: string): string => model.replace(/\[.*\]$/, '')

/** A message of an agent can still be on its way when a result already counts it. */
const LATE = 5000
/** Messages remembered, to know them again. */
const MOST = 3000

export type Add = (accountId: string, delta: Partial<DayStats>) => void

export class TokenMeter {
  private seen = new Map<string, { counts: Counts; account: string }>()
  /** Counted since the last result, by model. */
  private since = new Map<string, Counts>()
  /** The session's sums in the last result, and whether this CLI goes on from them. */
  private last: Map<string, Counts> | null = null
  private known = true
  /** What the last result added, for messages that still come. */
  private ahead = { until: 0, counts: none() }
  /** Something was used since the last turn was counted. */
  private used = false

  private add: Add

  constructor(add: Add) {
    this.add = add
  }

  /** Another CLI process. One that resumes the session usually goes on from the sums of before. */
  started(resumes: boolean): void {
    this.known = !resumes || !!this.last
    if (!resumes) this.last = null
    this.since.clear()
  }

  message(account: string, id: string, model: string, usage: any): void {
    const now = ofMessage(usage), had = this.seen.get(id)
    const more = each((i) => Math.max(0, now[i] - (had?.counts[i] ?? 0)))
    if (!had) {
      this.seen.set(id, { counts: now, account })
      if (this.seen.size > MOST) this.seen.delete(this.seen.keys().next().value!)
    } else had.counts = each((i) => Math.max(now[i], had.counts[i]))
    const key = plain(model), sum = this.since.get(key) ?? none()
    if (Date.now() < this.ahead.until) {
      // The last result had it already.
      const { counts } = this.ahead
      for (const i of [0, 1, 2, 3, 4]) { const both = Math.min(more[i], counts[i]); more[i] -= both; counts[i] -= both }
    }
    this.since.set(key, each((i) => sum[i] + more[i]))
    // The account may have changed since it began.
    this.count(had?.account ?? account, key, more)
  }

  /** A turn is over. `models`: the result's modelUsage, everything the session used so far. */
  result(account: string, models: any): void {
    const sums = new Map<string, Counts>()
    for (const [k, v] of Object.entries(models && typeof models === 'object' ? models : {})) {
      const c = ofModel(v), had = sums.get(plain(k)) ?? none()
      sums.set(plain(k), each((i) => had[i] + c[i]))
    }
    if (sums.size) {
      const all = (m: Map<string, Counts> | null) => [...(m?.values() ?? [])].reduce((a, b) => each((i) => a[i] + b[i]), none())
      const before = all(this.last), now = all(sums)
      // Fewer than before: this CLI started again from nothing, or it's another one's count. Then there's nothing to compare.
      if (this.known && now.every((v, i) => v >= before[i])) {
        const counted = all(this.since), missing = each((i) => Math.max(0, now[i] - before[i] - counted[i]))
        const by = [...sums].map(([k, c]): [string, Counts] => [k, each((i) => Math.max(0, c[i] - (this.last?.get(k)?.[i] ?? 0) - (this.since.get(k)?.[i] ?? 0)))])
        const found = all(new Map(by))
        // A model can have two names, so no more than what's missing in all.
        for (const [k, c] of by) this.count(account, k, each((i) => (found[i] ? Math.round((c[i] * Math.min(missing[i], found[i])) / found[i]) : 0)))
        this.ahead = { until: Date.now() + LATE, counts: missing }
      }
      this.last = sums
      this.known = true
      this.since.clear()
    }
    this.turn(account)
  }

  /** The CLI ended in the middle of a turn. */
  turn(account: string): void {
    if (this.used) this.add(account, { turns: 1 })
    this.used = false
  }

  private count(account: string, model: string, c: Counts): void {
    if (!total(c)) return
    this.used = true
    this.add(account, { inputTokens: c[0], outputTokens: c[1], cacheReadTokens: c[2], cacheWriteTokens: c[3], estCostUsd: estimateCost(model, c) })
  }
}

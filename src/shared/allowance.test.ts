import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { AccountUsage, DayStats } from './types.ts'
import { addReading, addTokens, estimate, forgetReadings, isWide, newLog, tokenView, FIVE, WEEK, type TokenLog } from './allowance.ts'

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR
const T0 = Date.UTC(2026, 11, 1, 8)
/** Always the same dice. */
const dice = (seed: number) => () => ((seed = (seed * 48271) % 2147483647) / 2147483647)

/** Per message, at an API price: input, output, cache read, cache write. */
type Mix = [number, number, number, number]
const PLAIN: Mix = [2000, 900, 90_000, 4000]
const LONG: Mix = [500, 700, 400_000, 3000]
const WRITING: Mix = [3000, 6000, 30_000, 12_000]
const cost = (m: Mix) => (m[0] * 4 + m[1] * 20 + m[2] * 0.2 + m[3] * 5) / 1e6
const raw = (m: Mix) => m[0] + m[1] + m[2] + m[3]
const mostly = (parts: [Mix, number][]) => parts.reduce((n, [m, k]) => n + raw(m) * k, 0) / parts.reduce((n, [m, k]) => n + cost(m) * k, 0)

interface Plan { five: number; week: number; days: number; mix?: (t: number, r: number) => Mix; outside?: (t: number, r: number) => number; real?: (m: Mix) => number; seed?: number; perHour?: number; log?: TokenLog; start?: number }
/** Somebody who works 9 hours a day, with a look at the limits every 5 minutes, in whole percent as Anthropic says them. */
function live(p: Plan): { log: TokenLog; usage: AccountUsage; now: number } {
  const roll = dice(p.seed ?? 7), start = p.start ?? T0, log = p.log ?? newLog({}, start)
  const real = p.real ?? cost
  let five = 0, fiveEnds = 0, week = 0, weekEnds = start + WEEK, now = start, usage!: AccountUsage
  for (; now < start + p.days * DAY; now += MIN) {
    if (now >= weekEnds) { week = 0; weekEnds += WEEK }
    if (now >= fiveEnds) five = 0
    const use = (n: number) => { if (now >= fiveEnds) { five = 0; fiveEnds = now + FIVE } five += n; week += n }
    const works = (now - T0) % DAY < 9 * HOUR
    if (works && five < p.five && week < p.week && roll() < (p.perHour ?? 40) / 60) {
      const m = (p.mix?.(now, roll()) ?? PLAIN).map((v) => v * (0.5 + roll())) as Mix
      use(real(m))
      addTokens(log, { inputTokens: m[0], outputTokens: m[1], cacheReadTokens: m[2], cacheWriteTokens: m[3], estCostUsd: cost(m) }, now)
    }
    const other = p.outside?.(now, roll()) ?? 0
    if (other) use(other)
    if ((now - start) % (5 * MIN) === 0) {
      usage = reading(Math.min(100, Math.round((five / p.five) * 100)), Math.min(100, Math.round((week / p.week) * 100)), now, now < fiveEnds ? fiveEnds : 0, weekEnds)
      addReading(log, usage, now)
    }
  }
  return { log, usage, now: now - MIN }
}
const reading = (five: number, week: number, at: number, fiveEnds: number, weekEnds: number, plan = 'max'): AccountUsage => ({
  fetchedAt: at, subscriptionType: plan, available: true, sevenDayOpus: null, sevenDaySonnet: null, modelScoped: [], extra: null,
  fiveHour: { utilization: fiveEnds ? five : 0, resetsAt: fiveEnds ? new Date(fiveEnds).toISOString() : null }, sevenDay: { utilization: week, resetsAt: new Date(weekEnds).toISOString() }
})
/** How far off, in percent, against the truth at that mix. */
const off = (got: number | undefined, full: number, perCost: number) => { assert.ok(got, 'no estimate'); return Math.round((got / (full * perCost) - 1) * 100) }
const both = (r: { log: TokenLog; now: number }) => [estimate(r.log.five, 'five', r.now), estimate(r.log.week, 'week', r.now)] as const
const within = (what: string, got: number, most: number) => { console.log(`  ${what}: ${got > 0 ? '+' : ''}${got}%`); assert.ok(Math.abs(got) <= most, `${what}: ${got}%`) }

test('steady use: close after a day, and closer after two weeks', () => {
  for (const days of [1, 14]) for (const seed of [3, 11, 99]) {
    const r = live({ five: 8, week: 80, days, seed }), [f, w] = both(r), per = mostly([[PLAIN, 1]])
    within(`five hours after ${days} days`, off(f?.tokens, 8, per), 10)
    within(`week after ${days} days`, off(w?.tokens, 80, per), 10)
    assert.ok(!isWide(f!))
  }
})

test('a changed mix: a range instead of one number', () => {
  // Three days of one kind of work, then three of another.
  const r = live({ five: 8, week: 80, days: 6, mix: (t) => (t < T0 + 3 * DAY ? LONG : WRITING) }), [f] = both(r)
  const long = 8 * mostly([[LONG, 1]]), writing = 8 * mostly([[WRITING, 1]])
  console.log(`  true ${(writing / 1e6).toFixed(1)}M to ${(long / 1e6).toFixed(1)}M, said ${(f!.low / 1e6).toFixed(1)}M to ${(f!.high / 1e6).toFixed(1)}M, middle ${(f!.tokens / 1e6).toFixed(1)}M`)
  assert.ok(isWide(f!) && f!.low < writing * 1.25 && f!.high > long * 0.75)
  within('weight', Math.round((f!.weight / 8 - 1) * 100), 10)
  // Taking turns all day evens out.
  const m = live({ five: 8, week: 80, days: 6, mix: (_t, x) => (x < 0.5 ? LONG : WRITING) })
  within('both all day', off(both(m)[0]?.tokens, 8, mostly([[LONG, 1], [WRITING, 1]])), 12)
})

test('cache reads that count more for the limit than their price says', () => {
  const real = (m: Mix) => cost(m) + (m[2] * 0.2) / 1e6
  const same = live({ five: 8, week: 80, days: 6, real })
  within('same mix', Math.round((both(same)[0]!.tokens / ((8 * raw(PLAIN)) / real(PLAIN)) - 1) * 100), 10)
  const r = live({ five: 8, week: 80, days: 6, real, mix: (t) => (Math.floor((t - T0) / DAY) % 2 ? LONG : WRITING) }), f = both(r)[0]!
  console.log(`  mix changes daily: true ${((8 * raw(WRITING)) / real(WRITING) / 1e6).toFixed(1)}M to ${((8 * raw(LONG)) / real(LONG) / 1e6).toFixed(1)}M, said ${(f.low / 1e6).toFixed(1)}M to ${(f.high / 1e6).toFixed(1)}M`)
  assert.ok(isWide(f))
})

test('use elsewhere is left out', () => {
  // An hour on claude.ai every afternoon, without anything here.
  const alone = live({ five: 8, week: 80, days: 7, outside: (t) => ((t - T0) % DAY > 10 * HOUR && (t - T0) % DAY < 11 * HOUR ? 0.04 : 0) })
  within('at other times', off(both(alone)[0]?.tokens, 8, mostly([[PLAIN, 1]])), 12)
  // Now and then at the same time.
  const beside = live({ five: 8, week: 80, days: 7, outside: (t, x) => ((t - T0) % (4 * HOUR) < HOUR && x < 0.3 ? 0.08 : 0) })
  within('a quarter of the time beside it', off(both(beside)[0]?.tokens, 8, mostly([[PLAIN, 1]])), 15)
  // All the time as much as here: nothing can tell that apart. It's too low, never too high.
  const always = live({ five: 8, week: 80, days: 7, outside: (t, x) => ((t - T0) % DAY < 9 * HOUR && x < 0.5 ? 0.06 : 0) }), f = both(always)[0]
  console.log(`  all the time: ${f ? `${off(f.tokens, 8, mostly([[PLAIN, 1]]))}%` : 'none'}`)
  assert.ok(!f || f.tokens < 8 * mostly([[PLAIN, 1]]) * 1.05)
  // Only elsewhere.
  const none = live({ five: 8, week: 80, days: 3, perHour: 0, outside: () => 0.03 })
  assert.deepEqual(both(none), [null, null])
})

const at = (log: TokenLog, usd: number, now: number) => addTokens(log, { inputTokens: usd * 1e6, estCostUsd: usd }, now)

test('a reset, a free one, and a late reading start a new series', () => {
  const log = newLog({}, T0), ends = T0 + 3 * HOUR
  addReading(log, reading(40, 10, T0, ends, T0 + 5 * DAY), T0)
  at(log, 1, T0 + 10 * MIN)
  addReading(log, reading(50, 11, T0 + 11 * MIN, ends, T0 + 5 * DAY), T0 + 11 * MIN)
  // A free reset in the same window.
  addReading(log, reading(0, 11, T0 + 20 * MIN, ends, T0 + 5 * DAY), T0 + 20 * MIN)
  at(log, 1, T0 + 25 * MIN)
  addReading(log, reading(10, 12, T0 + 30 * MIN, ends, T0 + 5 * DAY), T0 + 30 * MIN)
  // Asked before that one, so it's no news.
  addReading(log, reading(4, 11, T0 + 22 * MIN, ends, T0 + 5 * DAY), T0 + 31 * MIN)
  const e = estimate(log.five, 'five', T0 + HOUR)!
  assert.ok(Math.abs(e.weight - 10) < 1e-6, String(e.weight))
  assert.equal(log.five.length, 4)
  // The next window begins on its own and counts from its start.
  at(log, 2, T0 + 4 * HOUR + MIN)
  addReading(log, reading(20, 14, T0 + 4 * HOUR + 2 * MIN, T0 + 9 * HOUR, T0 + 5 * DAY), T0 + 4 * HOUR + 2 * MIN)
  assert.deepEqual(log.five.slice(-2).map((r) => r.pct), [0, 20])
  assert.ok(Math.abs(estimate(log.five, 'five', T0 + 5 * HOUR)!.weight - 10) < 1e-6)
})

test('another plan or somebody else: the readings of before are gone, the total stays', () => {
  const { log, now } = live({ five: 8, week: 80, days: 2 }), total = [...log.total]
  assert.ok(estimate(log.five, 'five', now))
  addReading(log, reading(10, 10, now + MIN, now + HOUR, now + DAY, 'pro'), now + MIN)
  assert.equal(estimate(log.five, 'five', now), null)
  forgetReadings(log)
  assert.deepEqual([log.five, log.week, log.total], [[], [], total])
})

test('few data: no number', () => {
  const log = newLog({}, T0)
  let v = tokenView(log, null, T0)
  assert.deepEqual([v.five.allowance, v.five.used, v.five.lasts, v.week.allowance], [null, null, null, null])
  addReading(log, reading(30, 20, T0, T0 + 2 * HOUR, T0 + 3 * DAY), T0)
  at(log, 0.2, T0 + 5 * MIN)
  const u = reading(33, 20, T0 + 6 * MIN, T0 + 2 * HOUR, T0 + 3 * DAY)
  addReading(log, u, T0 + 6 * MIN)
  v = tokenView(log, u, T0 + 6 * MIN)
  assert.deepEqual([v.five.allowance, v.five.left, v.five.hours], [null, null, null])
  // Counting began in the middle of the window, and it says so.
  assert.deepEqual(v.five.used, { tokens: 200_000, from: T0 })
})

test('how long it lasts', () => {
  const log = newLog({}, T0), start = T0 + MIN, five = start + FIVE, week = start + WEEK
  let u!: AccountUsage
  // 20% an hour of work that a full window has 5 hours for.
  for (let m = 0; m <= 120; m++) { at(log, 0.02, start + m * MIN); if (m % 5 === 0) { u = reading(Math.round(m / 3), Math.round(m / 60), start + m * MIN, five, week); addReading(log, u, start + m * MIN) } }
  let now = start + 120 * MIN, v = tokenView(log, u, now)
  assert.ok(Math.abs(v.five.hours! - 5) < 0.3, String(v.five.hours))
  assert.equal(v.week.lasts, null) // two hours say nothing about a week
  // Twice as fast in the next hour.
  for (let m = 121; m <= 180; m++) { at(log, 0.04, start + m * MIN); if (m % 5 === 0) { u = reading(Math.round(40 + (m - 120) / 1.5), 5, start + m * MIN, five, week); addReading(log, u, start + m * MIN) } }
  now = start + 180 * MIN; v = tokenView(log, u, now)
  const left = v.five.lasts as { until: number }
  assert.ok(Math.abs((left.until - now) / MIN - 30) < 5, JSON.stringify(v.five))
  // After an hour's break it lasts.
  now += 70 * MIN; u = reading(80, 5, now, five, week); addReading(log, u, now); v = tokenView(log, u, now)
  assert.equal(v.five.lasts, 'reset')
  assert.equal(v.five.hours, null)
  // An old reading says nothing about now.
  assert.equal(tokenView(log, u, now + 40 * MIN).five.lasts, null)
})

const day = (usd: number): DayStats => ({ turns: 9, inputTokens: usd * 1e6, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, estCostUsd: usd })
test('right after the update: a first week from the daily sums, as a range', () => {
  const stats = Object.fromEntries([...Array(12)].map((_, i) => [new Date(T0 - (11 - i) * DAY).toISOString().slice(0, 10), day(i === 11 ? 4 : 12)]))
  const log = newLog(stats, T0), u = reading(35, 50, T0, T0 + 2 * HOUR, T0 + 3 * DAY)
  addReading(log, u, T0)
  const v = tokenView(log, u, T0)
  // Four days of 12 (one of them for two thirds) and 4 today are half of it.
  assert.ok(Math.abs(v.week.allowance!.tokens / 96e6 - 1) < 0.1, String(v.week.allowance!.tokens))
  assert.ok(isWide(v.week.allowance!) && v.week.lasts)
  assert.deepEqual([v.five.allowance, v.five.used!.tokens], [null, 0])
  assert.equal(new Date(v.since).toISOString().slice(0, 10), '2026-11-20')
  assert.equal(Math.round(v.total.input / 1e6), 136)
  // Used here for less than that window: nobody knows what came before.
  const young = newLog(Object.fromEntries(Object.entries(stats).slice(-3)), T0)
  addReading(young, u, T0)
  assert.equal(tokenView(young, u, T0).week.allowance, null)
})

test('the clock is put back, or ahead: nothing is lost or counted twice', () => {
  const r = live({ five: 8, week: 80, days: 3 }), before = estimate(r.log.five, 'five', r.now)!, total = r.log.total[4]
  const back = r.now - 5 * HOUR
  at(r.log, 1, back)
  addReading(r.log, reading(0, 40, back, back + 4 * HOUR, back + 2 * DAY), back)
  assert.ok(Math.abs(r.log.total[4] - total - 1) < 1e-9)
  assert.ok([...r.log.rows.map((x) => x[0]), ...r.log.five.map((x) => x.at)].every((t) => t <= back))
  assert.ok(Math.abs(estimate(r.log.five, 'five', back)!.tokens / before.tokens - 1) < 0.1)
  const v = tokenView(r.log, reading(0, 40, back, back + 4 * HOUR, back + 2 * DAY), back)
  assert.ok(v.week.used!.tokens >= 0 && Number.isFinite(v.week.allowance!.tokens))
  at(r.log, 1, back + 30 * DAY)
  assert.ok(Math.abs(r.log.total[4] - total - 2) < 1e-9)
})

test('it stays small', () => {
  const { log } = live({ five: 8, week: 80, days: 40 })
  const size = JSON.stringify(log).length
  console.log(`  ${Math.round(size / 1024)} KB after 40 days`)
  assert.ok(size < 400_000)
})

import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { AccountView } from '../../shared/types.ts'
import { combinedUsage, weekUsedUp } from './util.ts'

const HOUR = 3_600_000
const later = (h: number) => Date.now() + h * HOUR
const iso = (h: number) => new Date(later(h)).toISOString()
/** An account by what is used of its five hours and its week. `resets`: hours until the week starts again. */
const acc = (five: number | null, week: number | null, resets: number | null = 48, more: Partial<AccountView> = {}) => ({
  loggedIn: true, enabled: true, limitedUntil: null, limitedReason: null,
  usage: { available: true, fiveHour: { utilization: five, resetsAt: iso(2) }, sevenDay: week === null ? null : { utilization: week, resetsAt: resets === null ? null : iso(resets) } },
  ...more
}) as AccountView
const near = (a: number | null, h: number) => assert.ok(a !== null && Math.abs(a - later(h)) < 5000, String(a))

test('nobody’s week is used up: everybody counts', () => {
  const c = combinedUsage([acc(20, 50), acc(60, 99)])
  assert.deepEqual([c.fiveHour, c.sevenDay, c.counted, c.usedUp], [40, 74.5, 2, { count: 0, all: false, resetsAt: null }])
})

test('some are used up: they only count for the week', () => {
  const c = combinedUsage([acc(0, 100, 30), acc(60, 40), acc(10, 100, 20)])
  assert.deepEqual([c.fiveHour, c.sevenDay, c.counted, c.usedUp.count, c.usedUp.all], [60, 80, 3, 2, false])
  near(c.usedUp.resetsAt, 20)
})

test('all are used up: no average, and the earliest reset', () => {
  const c = combinedUsage([acc(0, 100, 30), acc(5, 104, 20)])
  assert.deepEqual([c.fiveHour, c.usedUp.count, c.usedUp.all], [null, 2, true])
  near(c.usedUp.resetsAt, 20)
})

test('after the reset, an old reading doesn’t count as used up', () => {
  const c = combinedUsage([acc(30, 100, -1)])
  assert.deepEqual([c.fiveHour, c.usedUp.count, c.usedUp.all], [30, 0, false])
})

test('no weekly value', () => {
  const c = combinedUsage([acc(30, null)])
  assert.deepEqual([c.fiveHour, c.sevenDay, c.usedUp.count], [30, null, 0])
  // Full without a time: nothing says that it has started again.
  assert.deepEqual(weekUsedUp(acc(30, 100, null)), { resetsAt: null })
})

test('refused for the week, whatever the reading says', () => {
  const refused = (h: number, reason = 'seven_day') => ({ limitedUntil: later(h), limitedReason: reason })
  near(weekUsedUp(acc(5, 97, 48, refused(1)))!.resetsAt, 48)
  near(weekUsedUp(acc(5, null, null, refused(9)))!.resetsAt, 9)
  near(weekUsedUp(acc(0, 0, 0, { ...refused(9), usage: null }))!.resetsAt, 9)
  assert.equal(weekUsedUp(acc(5, 97, 48, refused(-1))), null)
  for (const other of ['five_hour', 'seven_day_opus', 'seven_day_sonnet']) assert.equal(weekUsedUp(acc(5, 97, 48, refused(9, other))), null)
})

test('one account, and those that are off or signed out', () => {
  assert.equal(combinedUsage([acc(12, 100)]).usedUp.all, true)
  assert.equal(combinedUsage([acc(12, 30)]).fiveHour, 12)
  const off = combinedUsage([acc(12, 100), acc(1, 1, 48, { enabled: false }), acc(1, 1, 48, { loggedIn: false })])
  assert.deepEqual([off.usedUp.count, off.usedUp.all, off.counted], [1, true, 1])
  assert.deepEqual(combinedUsage([]).usedUp, { count: 0, all: false, resetsAt: null })
  // One that reports nothing isn't used up, as far as anybody knows.
  assert.equal(combinedUsage([acc(12, 100), acc(0, 0, 48, { usage: null })]).usedUp.all, false)
})

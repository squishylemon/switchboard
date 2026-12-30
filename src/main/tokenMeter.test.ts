import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { DayStats } from '../shared/types.ts'
import { TokenMeter } from './tokenMeter.ts'

const M = 'claude-opus-5-6'
const use = (out: number, input = 20) => ({ input_tokens: input, output_tokens: out, cache_read_input_tokens: 1000, cache_creation_input_tokens: 100 })
const sum = (messages: number, out: number) => ({ [M]: { inputTokens: 20 * messages, outputTokens: out, cacheReadInputTokens: 1000 * messages, cacheCreationInputTokens: 100 * messages } })
function meter() {
  const by: Record<string, Partial<DayStats>> = {}
  const m = new TokenMeter((id, d) => { const s = (by[id] ??= {}); for (const [k, v] of Object.entries(d) as [keyof DayStats, number][]) s[k] = (s[k] ?? 0) + v })
  m.started(false)
  return { m, by, got: (id = 'a') => [by[id]?.turns ?? 0, by[id]?.inputTokens ?? 0, by[id]?.outputTokens ?? 0, by[id]?.cacheReadTokens ?? 0] }
}

test('a message counts once, however often it’s reported', () => {
  const { m, by, got } = meter()
  for (const out of [1, 1, 700, 1]) m.message('a', 'x', M, use(out))
  assert.deepEqual(got(), [0, 20, 700, 1000])
  m.result('a', sum(1, 700))
  m.message('a', 'x', M, use(700))
  assert.deepEqual(got(), [1, 20, 700, 1000])
  assert.ok(Math.abs(by.a.estCostUsd! - (20 * 4 + 700 * 20 + 1000 * 0.2 + 100 * 5) / 1e6) < 1e-12)
})

test('what agents and hidden requests used comes with the result', () => {
  const { m, got } = meter()
  m.message('a', 'x', `${M}[1m]`, use(700))
  m.message('a', 'agent', M, use(1))
  m.result('a', sum(3, 1500)) // and one that nobody saw
  assert.deepEqual(got(), [1, 60, 1500, 3000])
  // The agent's message came after the result that counts it.
  m.result('a', sum(4, 2200))
  m.message('a', 'late', M, use(1))
  assert.deepEqual(got(), [2, 80, 2200, 4000])
  // The next one isn't in it.
  m.message('a', 'y', M, use(700))
  m.result('a', sum(5, 2900))
  assert.deepEqual(got(), [3, 100, 2900, 5000])
})

test('stopped, crashed, and agents that end between turns', () => {
  const { m, got } = meter()
  m.message('a', 'x', M, use(1))
  m.turn('a') // it ended without a result
  assert.deepEqual(got(), [1, 20, 1, 1000])
  m.message('a', 'agent', M, use(5))
  assert.deepEqual(got(), [1, 40, 6, 2000])
  m.turn('a')
  m.turn('a')
  assert.equal(got()[0], 2)
})

test('another account in the middle: each gets its own', () => {
  const { m, got } = meter()
  m.message('a', 'x', M, use(1))
  m.message('b', 'x', M, use(700)) // begun on a
  m.message('b', 'y', M, use(50))
  m.result('b', sum(2, 750))
  assert.deepEqual([got('a'), got('b')], [[0, 20, 700, 1000], [1, 20, 50, 1000]])
})

test('a session that goes on in another CLI doesn’t count its past again', () => {
  const { m, got } = meter()
  m.message('a', 'x', M, use(700))
  m.result('a', sum(1, 700))
  m.started(true)
  m.message('a', 'y', M, use(700))
  m.result('a', sum(2, 1400))
  assert.deepEqual(got(), [2, 40, 1400, 2000])
  // An older Claude Code starts again from nothing.
  m.started(true)
  m.message('a', 'z', M, use(100))
  m.result('a', sum(1, 100))
  assert.deepEqual(got(), [3, 60, 1500, 3000])
  // After a restart of Switchboard, nobody knows what the first result includes.
  const n = meter()
  n.m.started(true)
  n.m.message('a', 'y', M, use(700))
  n.m.result('a', sum(50, 90_000))
  assert.deepEqual(n.got(), [1, 20, 700, 1000])
  n.m.message('a', 'agent', M, use(1))
  n.m.result('a', sum(51, 90_700))
  assert.deepEqual(n.got(), [2, 40, 1400, 2000])
})

test('a model with two names, a result without sums, and numbers that aren’t any', () => {
  const { m, got } = meter()
  m.message('a', 'x', 'claude-opus-5-6-20261101', use(700))
  m.result('a', sum(1, 700))
  assert.deepEqual(got(), [1, 20, 700, 1000])
  m.message('a', 'y', M, { input_tokens: 'many', output_tokens: null })
  m.result('a', undefined)
  assert.deepEqual(got(), [1, 20, 700, 1000])
})

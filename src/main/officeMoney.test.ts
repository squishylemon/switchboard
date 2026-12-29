// node --test src/main/officeMoney.test.ts
// Debt and what may be spent, and when Claude buys something: the figures office.ts goes by.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CLAUDES_SHARE, claudesSpare, freeFunds, HELPER_RATE, hireCost, LOAN_DAYS, lent, upkeepOf, type OfficeState } from '../shared/office.ts'
import { RULE } from '../shared/staff.ts'

const K = 1e3
const M = 1e6
const studio = (loan: number, helpers: OfficeState['helpers'] = []) => ({ loan, tier: 0, helpers, workers: [{ rate: 100 * K }, { rate: 80 * K }], manager: { rate: 200 * K } })
/** 100K, 80K and 200K in pay, and 20K rent. */
const MOST = LOAN_DAYS * 400 * K

test('the debt comes first', () => {
  assert.equal(freeFunds({ funds: 5 * M, loan: 0 }), 5 * M)
  assert.equal(freeFunds({ funds: 5 * M, loan: 2 * M }), 3 * M)
  assert.equal(freeFunds({ funds: 1 * M, loan: 2 * M }), 0, 'never below nothing, so what’s free of charge still works')
})

test('the bank lends up to its limit', () => {
  assert.equal(lent(studio(0), 0), 0)
  assert.equal(lent(studio(1 * M), 50 * K), 1.05 * M)
  assert.equal(lent(studio(MOST - 10), 50 * K), MOST)
  assert.equal(lent(studio(MOST), 50 * K), MOST)
  assert.equal(lent(studio(0, [{ id: 'h' }] as OfficeState['helpers']), 100 * M), MOST + LOAN_DAYS * HELPER_RATE, 'the janitor counts')
})

test('a debt from before the limit stays as it is', () => {
  assert.equal(lent(studio(90 * M), 0), 90 * M)
  assert.equal(lent(studio(90 * M), 5 * M), 90 * M)
})

test('the rule for letting go when money is short can still apply', () => {
  assert.ok(LOAN_DAYS > RULE.debtPay)
  const s = studio(0)
  assert.ok(lent(s, 1e12) > RULE.debtPay * 380 * K && upkeepOf(s) > 0)
})

test('Claude keeps back half a day of what’s put aside', () => {
  const keeps = 200 * K * CLAUDES_SHARE * 0.5
  assert.equal(claudesSpare({ rate: 200 * K, savings: keeps }), 0)
  assert.equal(claudesSpare({ rate: 200 * K, savings: keeps + 25 * K }), 25 * K)
  assert.equal(claudesSpare({ rate: 200 * K, savings: 0 }), 0)
})

test('the first hire and their desk cost nothing', () => {
  assert.deepEqual(hireCost({ hired: 0, items: [] }), { fee: 0, desk: 0 })
})

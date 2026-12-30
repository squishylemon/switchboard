// node --test src/main/startLoan.test.ts
// The starting loan: who can have one, and how it's paid back.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { freeFunds, STARTER, type OfficeState } from '../shared/office.ts'
import { asStart, dueOf, partOf, startLoan, startOffers } from '../shared/startLoan.ts'

const K = 1e3
const desk = (worker?: string) => ({ item: 'desk' as const, worker })
const fresh = { tier: 0, hired: 0, funds: 0, loan: 0, workers: [], items: STARTER }
const loan = (left: number, due: number) => ({ at: 1, people: 3, got: 375 * K, back: 412.5 * K, left, due })

test('a new studio chooses between one, two and three more people', () => {
  assert.deepEqual(startOffers(fresh), [
    { people: 1, got: 75 * K, back: 82.5 * K },
    { people: 2, got: 150 * K, back: 165 * K },
    { people: 3, got: 375 * K, back: 412.5 * K }
  ])
})

test('an open studio is offered what it has room for and can’t pay itself', () => {
  const three = { ...fresh, hired: 3, workers: [1, 2, 3], items: [desk('a'), desk('b'), desk('c')] }
  assert.deepEqual(startOffers(three), [{ people: 1, got: 225 * K, back: 247.5 * K }], 'with a desk')
  assert.deepEqual(startOffers({ ...three, workers: [1, 2, 3, 4] }), [])
  assert.deepEqual(startOffers({ ...fresh, funds: 100 * K }).map((o) => o.people), [2, 3])
  assert.deepEqual(startOffers({ ...fresh, funds: 1e6 }), [])
  assert.deepEqual(startOffers({ ...fresh, tier: 1 }), [], 'only in the garage')
  assert.deepEqual(startOffers({ ...fresh, loan: 5 }), [], 'not while the bank covers wages')
  assert.deepEqual(startOffers({ ...fresh, start: loan(0, 0) }), [], 'once, also when it’s paid back')
})

test('it can be spent: only the overdraft comes first', () => {
  const s = { funds: 375 * K, loan: 0, start: loan(412.5 * K, 0) }
  assert.equal(freeFunds(s), 375 * K)
})

test('a tenth of the income goes back, and only of what’s left after wages and rent', () => {
  const s = { loan: 0, rent: 1 * K, manager: { owed: 4 * K }, workers: [{ owed: 5 * K }] } as unknown as OfficeState
  assert.equal(dueOf(s, 100 * K), 10 * K)
  assert.equal(dueOf(s, 10.5 * K), 0.5 * K)
  assert.equal(dueOf(s, 5 * K), 0)
  assert.equal(dueOf({ ...s, loan: 1e6 }, 100 * K), 10 * K, 'the overdraft isn’t wages')
})

test('a payday takes at most a tenth of the safe, and nothing in debt', () => {
  assert.equal(partOf({ funds: 1e6, loan: 0, start: loan(400 * K, 10 * K) }), 10 * K)
  assert.equal(partOf({ funds: 50 * K, loan: 0, start: loan(400 * K, 10 * K) }), 5 * K)
  assert.equal(partOf({ funds: 0, loan: 0, start: loan(400 * K, 10 * K) }), 0)
  assert.equal(partOf({ funds: 1e6, loan: 10, start: loan(400 * K, 10 * K) }), 0)
  assert.equal(partOf({ funds: 1e6, loan: 0, start: loan(400 * K, 0) }), 0, 'no income, nothing back')
  assert.equal(partOf({ funds: 1e6, loan: 0, start: loan(5 * K, 5 * K) }), 5 * K, 'to the end')
  assert.equal(partOf({ funds: 1e6, loan: 0 }), 0)
})

test('from a file', () => {
  const s = startLoan(startOffers(fresh)[1], 7)
  assert.deepEqual(asStart(JSON.parse(JSON.stringify(s))), s)
  assert.equal(asStart(undefined), undefined)
  assert.equal(asStart(7), undefined)
  assert.deepEqual(asStart({ back: 10, left: 1e9, due: -3, at: 'x' }), { at: 0, people: 0, got: 0, back: 10, left: 10, due: 0 })
})

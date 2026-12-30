// node --test src/main/officeClock.test.ts
// When a studio's pay runs, and that no time counts twice or for ever.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { AgentRun, SessionRuntime } from '../shared/types.ts'
import { activityOf, ALONE, GRACE, PayClock } from './officeClock.ts'

const MIN = 60_000
const T = new Date(2027, 2, 1, 10).getTime()
const agent = (n: number, more: Partial<AgentRun> = {}): AgentRun => ({ toolUseId: `call${n}`, taskId: `a${n}`, description: '', type: 'x', status: 'running', background: true, tokens: 0, toolUses: 0, startedAt: 0, endedAt: null, ...more })
const asks = (id: string | null) => ({ agent: id }) as SessionRuntime['pending'][number]
const waits = (limit: string) => ({ limit }) as SessionRuntime['continuing']
const is = (rt: Partial<SessionRuntime>) => activityOf({ status: 'idle', pending: [], agents: [], backgroundTasks: 0, continuing: null, ...rt })

test('what a session is up to', () => {
  assert.equal(is({}), null)
  assert.equal(is({ status: 'starting' }), 'work')
  assert.equal(is({ status: 'running' }), 'work')
  assert.equal(is({ status: 'error' }), null)
  assert.equal(is({ backgroundTasks: 1 }), 'background')
  assert.equal(is({ backgroundTasks: 1, agents: [agent(1)] }), 'work')
  assert.equal(is({ agents: [agent(1, { status: 'completed' })] }), null)
})

test('waiting for the user, unless somebody else works on', () => {
  assert.equal(is({ status: 'waiting', pending: [asks(null)] }), 'asks')
  assert.equal(is({ status: 'waiting', pending: [asks('unknown')] }), 'asks')
  assert.equal(is({ status: 'waiting', pending: [asks(null)], agents: [agent(1)], backgroundTasks: 1 }), 'work')
  assert.equal(is({ pending: [asks('a1')], agents: [agent(1)], backgroundTasks: 1 }), 'asks', 'an agent in the background, and Claude is idle')
  assert.equal(is({ status: 'waiting', pending: [asks('a1')], agents: [agent(1)], backgroundTasks: 1 }), 'work', 'Claude itself goes on')
  assert.equal(is({ status: 'waiting', pending: [asks('a1')], agents: [agent(1, { background: false })] }), 'asks', 'Claude waits for that agent')
  assert.equal(is({ status: 'waiting', pending: [asks('a1')], agents: [agent(1, { background: false }), agent(2, { background: false })] }), 'work')
  assert.equal(is({ status: 'waiting', pending: [asks('a2')], agents: [agent(1, { background: false }), agent(2, { background: false, by: 'call1' })] }), 'asks', 'an agent of an agent')
})

test('waiting for a limit, also with a server in the background', () => {
  assert.equal(is({ status: 'error', continuing: waits('five_hour') }), 'limit')
  assert.equal(is({ status: 'error', continuing: waits('seven_day'), backgroundTasks: 1 }), 'limit')
  assert.equal(is({ status: 'error', backgroundTasks: 1 }), null, 'going on by itself is switched off')
  assert.equal(is({ status: 'error', continuing: waits('five_hour'), backgroundTasks: 1, agents: [agent(1)] }), 'work', 'an agent that works on')
  assert.equal(is({ status: 'error', continuing: waits('busy') }), 'later')
  assert.equal(is({ status: 'error', continuing: waits('closed') }), 'later')
})

/** Counts every 15 seconds, like the studio does, and before every change. */
function clock() {
  const c = new PayClock()
  let now = T, to = T, sum = 0
  const count = () => { sum += c.since(to, now).ms; to = now }
  return {
    c, get min() { return sum / MIN },
    set(id: string, a: Parameters<PayClock['set']>[1]) { count(); c.set(id, a, now) },
    run(min: number) { for (const end = now + min * MIN; now < end;) { now = Math.min(end, now + 15_000); count() } },
    jump(min: number) { now += min * MIN; count() },
    why: () => c.state(now)
  }
}

test('nothing without work, and ten minutes after it', () => {
  const o = clock()
  o.run(300)
  assert.equal(o.min, 0)
  o.set('s', 'work'); o.run(3); o.set('s', null); o.run(4)
  assert.deepEqual(o.why(), { runs: true, why: 'pause' })
  o.set('s', 'work'); o.run(3); o.set('s', 'limit'); o.run(300)
  assert.equal(o.min, 20)
  assert.deepEqual(o.why(), { runs: false, why: 'limit' })
  o.set('s', 'work'); o.run(1)
  assert.equal(o.min, 21)
})

test('several sessions at once count once', () => {
  const o = clock()
  o.set('a', 'work'); o.set('b', 'background'); o.run(5); o.set('a', 'asks'); o.run(5)
  assert.equal(o.min, 10)
  assert.equal(o.why().why, 'background')
  o.set('b', null); o.run(60)
  assert.equal(o.min, 20)
  assert.equal(o.why().why, 'asks')
  o.set('a', null)
  assert.equal(o.why().why, 'idle')
})

test('a server that is left running is paid for half an hour after the last work', () => {
  const o = clock()
  o.set('s', 'work'); o.run(5); o.set('s', 'background'); o.run(20)
  assert.deepEqual(o.why(), { runs: true, why: 'background' })
  o.run(600)
  assert.equal(o.min, 5 + ALONE / MIN)
  assert.deepEqual(o.why(), { runs: false, why: 'command' })
  o.set('s', 'work'); o.run(1); o.set('s', 'background'); o.run(600)
  assert.equal(o.min, 66, 'work starts it again')
  o.set('s', null); o.run(60)
  assert.equal(o.min, 66, 'its end is no work')
})

test('a command that ends has its ten minutes, within the half hour', () => {
  const o = clock()
  o.set('s', 'work'); o.set('s', 'background'); o.run(2); o.set('s', null); o.run(60)
  assert.equal(o.min, 12)
  o.set('s', 'work'); o.set('s', 'background'); o.run(25); o.set('s', null); o.run(60)
  assert.equal(o.min, 42)
})

test('work in another session keeps it going, and a server alone starts nothing', () => {
  const o = clock()
  o.set('a', 'background'); o.run(60)
  assert.equal(o.min, 0)
  o.set('b', 'work'); o.run(60); o.set('b', null); o.run(60)
  assert.equal(o.min, 90)
  o.jump(-6000); o.run(600)
  assert.equal(o.min, 120, 'the clock was set back: half an hour at most')
})

test('messages that wait for a limit are a reason, and no work', () => {
  const o = clock()
  o.c.queue('q', true); o.run(60)
  assert.equal(o.min, 0)
  assert.deepEqual(o.why(), { runs: false, why: 'limit' })
  o.set('s', 'work')
  assert.equal(o.why().why, 'work')
  o.set('s', null); o.run(11); o.c.queue('q', false)
  assert.equal(o.why().why, 'idle')
})

test('the computer sleeps', () => {
  const o = clock()
  o.set('s', 'work'); o.run(5); o.jump(600); o.run(5)
  assert.equal(o.min, 10)
  o.set('s', null); o.run(5); o.jump(8); o.run(60)
  assert.equal(o.min, 15, 'the ten minutes passed meanwhile')
})

test('the clock is set back or ahead', () => {
  const o = clock()
  o.set('s', 'work'); o.run(5); o.jump(-600); o.run(5); o.jump(600); o.run(5)
  assert.equal(o.min, 15)
  o.set('s', null); o.run(5); o.jump(-600); o.run(600)
  assert.equal(o.min, 20 + GRACE / MIN, 'ten minutes at most, however far it went back')
})

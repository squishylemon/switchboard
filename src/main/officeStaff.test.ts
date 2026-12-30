// node --test src/main/officeStaff.test.ts
// Every rule and limit for raises, hiring and letting go, with a clock of our own and a studio in memory.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { askOf, BUILDINGS, dayOf, fairRate, hireCost, ITEM, NINE_TO_FIVE, upkeepOf, type OfficeState, type RoleId, type Worker } from '../shared/office.ts'
import { goWaits, lastDay, RULE, type StaffRules } from '../shared/staff.ts'
import { jobName, NEEDS_MARK } from '../shared/tools.ts'
import { asRules, asStaff, freshStaff, Staffing, type StaffData } from './officeStaff.ts'

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR
/** A Monday at ten. */
const START = new Date(2027, 2, 1, 10).getTime()

function studio(people: RoleId[], rules: Partial<StaffRules> = {}) {
  let n = 0
  let now = START
  const calls = { left: [] as string[], news: [] as string[], forgotten: [] as string[] }
  const busy = new Map<string, number>()
  const w = (role: RoleId, more: Partial<Worker> = {}): Worker => ({
    id: `w${++n}`, name: `${role}${n}`, role, model: '', effort: 'default', rate: 100_000, hiredAt: START - 400 * DAY, lastWorkAt: now, jobs: 0, failed: 0, feedback: [], errors: 0, tools: 0, range: [], owed: 0, awards: [], ...more
  }) as unknown as Worker
  const d = {
    founded: START, funds: 1e9, loan: 0, rent: 0, tier: BUILDINGS.length - 1, items: [], workers: people.map((r) => w(r)), manager: { rate: 200_000, owed: 0 }, hired: people.length, hours: NINE_TO_FIVE,
    staff: { ...freshStaff(), raises: 'auto', hiring: 'auto', leaving: 'auto', ...rules }
  } as unknown as StaffData
  let quiet = true
  let paid = true
  const s = new Staffing({
    data: () => d, quiet: () => quiet, paid: () => paid, busyFor: (id) => busy.get(id) ?? 0, changed: () => {}, forgotten: (f) => calls.forgotten.push(f.worker.id), news: (_k, t) => calls.news.push(t),
    hire: (c, why) => {
      const x = w(c.role, { name: c.name, hiredAt: now, rate: askOf(c), ruled: { at: now, ...hireCost(d as OfficeState), item: null, why } })
      assert.equal(c.legend, undefined)
      d.workers.push(x); d.hired++; s.write('hire', x, why, true, now); s.hired(c.role)
    },
    leave: (x, why) => { d.workers = d.workers.filter((o) => o !== x); s.write('leave', x, why, true, now); calls.left.push(x.id) }
  })
  return {
    d, s, calls, busy, w, st: d.staff as Record<string, any>,
    get now() { return now },
    set now(t: number) { now = t },
    quiet(v: boolean) { quiet = v },
    paid(v: boolean) { paid = v },
    tick() { s.tick(now) },
    /** Active days go by: a job a day by these people, or by nobody in particular. */
    days(count: number, by: Worker[] = []) { for (let i = 0; i < count; i++) { now += DAY; s.worked(now); for (const x of by) x.lastWorkAt = now } },
    need(role: string, times: number, to = d.workers[0], gap = 20 * MIN) { for (let i = 0; i < times; i++) { now += gap; s.needed(`call${++n}`, role, to, now) } },
    /** The studio is open for so long. */
    open(ms: number) { for (const x of d.workers) if (x.notice) x.notice.left -= ms }
  }
}

test('raises: within 10% of fair, once in 7 days, 14 days in the safe', () => {
  const o = studio(['programmer', 'writer'])
  const [w] = o.d.workers
  const fair = fairRate(w)
  w.rate = fair * 0.8
  assert.equal(o.s.raise(w, { wants: fair }, o.now)?.answer, 'yes')
  assert.equal(o.s.raise(w, { wants: fair * 1.1 }, o.now)?.answer, 'yes')
  assert.equal(o.s.raise(w, { wants: fair * 1.1 + 5000 }, o.now), null, 'the player decides')
  w.raisedAt = o.now - 7 * DAY + 1
  assert.equal(o.s.raise(w, { wants: fair }, o.now)?.answer, 'later')
  assert.equal(w.again, o.now + 1)
  w.raisedAt = o.now - 7 * DAY
  const day = fair + o.d.workers[1].rate + o.d.manager.rate + upkeepOf(o.d)
  for (const [funds, answer] of [[14 * day, 'yes'], [14 * day - 1, 'later'], [0, 'later']] as const) {
    o.d.funds = funds
    assert.equal(o.s.raise(w, { wants: fair }, o.now)?.answer, answer)
  }
  assert.equal(w.again, o.now + 7 * DAY)
  o.d.funds = 1e9
  o.d.loan = 1e9
  assert.equal(o.s.raise(w, { wants: fair }, o.now)?.answer, 'later', 'what is owed is not in the safe')
  o.st.raises = 'off'
  assert.equal(o.s.raise(w, { wants: fair }, o.now), null)
})

test('hiring: a missing skill takes 3 jobs in 14 days', () => {
  const o = studio(['programmer', 'writer'])
  o.need('sound', 2)
  o.tick()
  assert.equal(o.d.workers.length, 2)
  o.now += 14 * DAY
  o.need('sound', 2)
  o.tick()
  assert.equal(o.d.workers.length, 2, 'the first two are too old')
  o.need('sound', 1)
  o.tick()
  assert.deepEqual(o.d.workers.map((w) => w.role), ['programmer', 'writer', 'sound'])
  assert.equal(o.st.needs.length, 0)
  assert.match(o.st.log[0].why, /^3 jobs in the last 14 days needed a sound designer/)
  o.tick(); o.now += 3 * DAY; o.tick()
  assert.equal(o.d.workers.length, 3)
})

test('hiring: what doesn’t count', () => {
  const o = studio(['programmer', 'marketing', 'support'])
  for (const role of ['ui', 'devops', 'marketing', 'support', 'programmer', 'nonsense', 'constructor']) o.need(role, 5)
  assert.equal(o.st.needs.length, 0, 'near, outreach, there already, or no skill')
  // A marketer is near a writer, but can't write for the project.
  o.s.needed('a', 'writer', o.d.workers[0], o.now)
  o.s.needed('a', 'writer', o.d.workers[0], o.now)
  assert.equal(o.st.needs.length, 1, 'the same call counts once')
  o.st.hiring = 'off'
  o.need('sound', 3)
  assert.equal(o.st.needs.length, 1)
})

test('hiring: everybody busy, 5 times in 7 days', () => {
  const o = studio(['programmer', 'tester', 'tester'])
  const [p, a, b] = o.d.workers
  const needs = () => o.st.needs.length
  o.busy.set(a.id, 11 * MIN)
  o.need('tester', 1); assert.equal(needs(), 0, 'one is free')
  o.busy.set(b.id, 10 * MIN)
  o.need('tester', 1); assert.equal(needs(), 0, 'not over ten minutes')
  o.busy.set(b.id, 10 * MIN + 1)
  o.need('tester', 1, a); assert.equal(needs(), 0, 'a tester got it')
  o.need('tester', 3, p, MIN); assert.equal(needs(), 1, 'at once is one occasion')
  o.need('tester', 3, p); assert.equal(needs(), 4)
  o.tick(); assert.equal(o.d.workers.length, 3)
  o.need('tester', 1, p); o.tick()
  assert.equal(o.d.workers.length, 4)
  assert.match(o.st.log[0].why, /^5 times in the last 7 days/)
  // Spread over more than a week it's never enough.
  const x = studio(['programmer', 'tester'])
  x.busy.set(x.d.workers[1].id, HOUR)
  for (let i = 0; i < 12; i++) { x.need('tester', 1, x.d.workers[0], 2 * DAY); x.tick() }
  assert.equal(x.d.workers.length, 2)
})

test('hiring: one a day, two a week, and waiting for the team', () => {
  const o = studio(['programmer'])
  for (const r of ['sound', 'artist3d', 'gamedesigner', 'researcher']) o.need(r, 3)
  o.quiet(false); o.tick()
  assert.equal(o.d.workers.length, 1)
  assert.match(o.st.hire!.wait!, /at work/)
  o.quiet(true); o.tick(); o.tick()
  assert.equal(o.d.workers.length, 2)
  assert.match(o.st.hire!.wait!, /within the last day/)
  o.now += DAY - 1; o.tick(); assert.equal(o.d.workers.length, 2)
  o.now += 1; o.tick(); assert.equal(o.d.workers.length, 3)
  o.now += 5 * DAY; o.tick(); assert.equal(o.d.workers.length, 3)
  assert.match(o.st.hire!.wait!, /2 people/)
  o.now += DAY; o.tick(); assert.equal(o.d.workers.length, 4)
})

test('hiring: people, money, debt, room and somebody who just left', () => {
  const want = () => { const o = studio(['programmer', 'writer']); o.need('sound', 3); return o }
  const stays = (o: ReturnType<typeof studio>, why: RegExp) => { o.tick(); assert.equal(o.d.workers.length, 2); assert.match(o.st.hire!.wait!, why) }
  let o = want(); o.st.most = 2; stays(o, /limit at 2/); o.st.most = 3; o.tick(); assert.equal(o.d.workers.length, 3)
  o = want(); o.d.tier = 0; o.d.workers.length = 2; o.d.workers.push(...Array.from({ length: 20 }, () => o.w('writer'))); o.tick(); assert.match(o.st.hire!.wait!, /is full/)
  o = want(); o.d.loan = 2; stays(o, /in debt/)
  o = want(); o.d.funds = 0; stays(o, /14 days of pay and rent/)
  o = want(); o.s.write('leave', o.w('sound'), 'x', false, o.now); stays(o, /left less than 30 days ago/)
  o = want(); assert.equal(o.st.hiring, 'auto'); o.d.funds = 1e9; o.tick(); assert.equal(o.d.workers.length, 3)
})

test('hiring: exactly 14 days, after fee and desk', () => {
  for (const [more, people] of [[0, 3], [-1, 2]]) {
    const o = studio(['programmer', 'writer'])
    o.need('sound', 3)
    o.st.hiring = 'suggest'
    // Who comes is settled by the studio, so a first run says what they ask for.
    const twin = studio(['programmer', 'writer']); twin.need('sound', 3); twin.tick()
    const rate = twin.d.workers[2].rate
    o.d.funds = 14 * (100_000 * 2 + 200_000 + rate + upkeepOf(o.d)) + 50_000 + ITEM.desk.price + more
    o.st.hiring = 'auto'
    o.tick()
    assert.equal(o.d.workers.length, people)
  }
})

test('hiring: a suggestion hires nobody, and no lasts 30 days', () => {
  const o = studio(['programmer', 'writer'], { hiring: 'suggest' })
  o.need('sound', 3); o.tick()
  assert.equal(o.d.workers.length, 2)
  assert.equal((o.st as any).hire?.role, 'sound')
  o.s.no('hire', o.now)
  assert.ok(!o.st.hire)
  o.now += 29 * DAY; o.need('sound', 3); o.tick(); assert.ok(!o.st.hire)
  o.now += DAY; o.tick(); assert.equal((o.st as any).hire?.role, 'sound')
  o.d.funds = 0; o.tick(); assert.ok(!o.st.hire, 'nothing that can’t be paid')
})

/** Three testers and writers, of whom the last writer has nothing to do. */
function idle(days: number, rules: Partial<StaffRules> = {}) {
  const o = studio(['programmer', 'writer', 'writer'], rules)
  o.days(days, o.d.workers.slice(0, 2))
  return { o, w: o.d.workers[2] }
}

test('letting go: 20 active days, then 24 open hours', () => {
  const { o, w } = idle(19)
  o.tick(); assert.equal(w.notice, undefined)
  // A holiday: weeks without a job.
  o.now += 60 * DAY; o.tick(); assert.equal(w.notice, undefined)
  o.days(1, o.d.workers.slice(0, 2)); o.tick()
  assert.equal(o.d.workers[2].notice?.left, DAY)
  assert.ok(goWaits(o.d as OfficeState))
  assert.equal(o.calls.news.length, 1)
  o.tick(); o.now += 10 * DAY; o.tick()
  assert.equal(o.calls.news.length, 1, 'said once')
  assert.equal(o.d.workers.length, 3, 'only open hours count')
  o.open(DAY - 1); o.tick(); assert.equal(o.d.workers.length, 3)
  o.open(1); o.quiet(false); o.tick(); assert.equal(o.d.workers.length, 3, 'a session runs')
  o.quiet(true); o.tick(); assert.deepEqual(o.calls.left, [w.id])
})

test('letting go: who is safe', () => {
  const cases: [string, (o: ReturnType<typeof studio>, w: Worker) => void][] = [
    ['works', (o, w) => o.busy.set(w.id, 1)], ['new', (o, w) => { w.hiredAt = o.now - 10 * DAY }], ['pinned', (_o, w) => { w.stays = true }], ['pinned for a while', (o, w) => { w.stays = o.now + 5 * DAY }], ['a legend', (_o, w) => { w.legend = 'x' }],
    ['own model', (_o, w) => { w.model = 'opus' }], ['own effort', (_o, w) => { w.effort = 'high' }], ['marketer', (o, w) => { w.role = 'marketing'; o.d.workers[1].role = 'marketing' }], ['support', (o, w) => { w.role = 'support'; o.d.workers[1].role = 'support' }],
    ['the last with a skill', (_o, w) => { w.role = 'sound' }], ['the last two', (o) => { o.d.workers.shift() }], ['hired in that skill', (o) => { o.d.workers[1].hiredAt = o.now - 29 * DAY }], ['came back in that skill', (o) => o.s.write('back', o.w('writer'), 'x', false, o.now - 29 * DAY)]
  ]
  for (const [name, change] of cases) {
    const { o, w } = idle(25)
    change(o, w); o.tick()
    assert.equal(w.notice, undefined, name)
    // The same while the notice runs: it ends.
    const x = idle(25); x.o.tick(); assert.ok(x.w.notice, name); change(x.o, x.w); x.w.notice!.left = 0; x.o.tick()
    assert.equal(x.w.notice, undefined, name); assert.deepEqual(x.o.calls.left, [], name)
  }
})

test('letting go: failures, criticism, mood and pay are no reason', () => {
  const o = studio(['programmer', 'writer', 'writer'])
  Object.assign(o.d.workers[2], { failed: 50, errors: 900, rate: 1_000_000, fun: 0, feedback: Array.from({ length: 9 }, () => ({ kind: 'criticism' })) })
  o.days(60, o.d.workers); o.tick()
  assert.equal(o.d.workers[2].notice, undefined)
  assert.ok(!o.st.go)
})

test('letting go: one a week, the one without a job for longest', () => {
  const o = studio(['programmer', 'writer', 'writer', 'writer', 'tester'])
  const [p, a, b, c, t] = o.d.workers
  o.days(2, [p, a, b, t]); o.days(25, [p, a, t]); o.tick()
  assert.ok(c.notice); assert.equal(b.notice, undefined, 'one at a time')
  o.open(DAY); o.tick(); assert.deepEqual(o.calls.left, [c.id])
  o.tick(); assert.equal(b.notice, undefined)
  o.now += 7 * DAY - 1; o.tick(); assert.equal(b.notice, undefined)
  o.now += 1; o.tick(); assert.ok(b.notice)
})

test('letting go: Keep, the pin, and a job that comes', () => {
  const { o, w } = idle(20); o.tick()
  o.s.pin(w, true, true, o.now)
  assert.equal(w.notice, undefined); assert.equal(w.stays, o.now + 30 * DAY)
  o.now += 30 * DAY - 1; o.tick(); assert.equal(w.notice, undefined)
  o.now += 1; o.tick(); assert.ok(w.notice)
  o.s.stay(w, 'They got a job', true, o.now); w.lastWorkAt = o.now; o.tick()
  assert.equal(w.notice, undefined)
  o.days(20, o.d.workers.slice(0, 2)); o.s.pin(w, true, false, o.now); o.now += 300 * DAY; o.tick(); assert.equal(w.notice, undefined, 'for good')
  o.s.pin(w, false, false, o.now); assert.ok(w.notice)
  o.s.set({ leaving: 'off' }, o.now); assert.equal(w.notice, undefined)
})

test('letting go: suggestions, also for the last one with a skill', () => {
  const { o, w } = idle(20, { leaving: 'suggest' }); o.tick()
  assert.equal(w.notice, undefined); assert.equal((o.st as any).go?.who, w.id)
  o.s.no('go', o.now); assert.ok(!o.st.go)
  o.now += 30 * DAY; o.tick(); assert.equal((o.st as any).go?.who, w.id)
  for (const leaving of ['suggest', 'auto'] as const) {
    const x = studio(['programmer', 'writer', 'sound'], { leaving })
    x.days(44, x.d.workers.slice(1, 2)); x.tick(); assert.ok(!x.st.go)
    x.days(1, x.d.workers.slice(1, 2)); x.tick()
    assert.equal((x.st as any).go?.who, x.d.workers[2].id, 'not the programmer, who is as idle')
    assert.equal(x.d.workers.some((v) => v.notice), false, 'never by itself')
  }
  const off = idle(50, { leaving: 'off' }); off.o.tick(); assert.equal(off.o.st.go, null)
})

test('debt: 3 days in a row by name, whoever is needed least', () => {
  const o = studio(['programmer', 'writer', 'writer'])
  const w = o.d.workers[2]
  w.rate = 80_000; o.d.workers[1].rate = 900_000
  o.days(15, o.d.workers.slice(0, 2))
  const pay = o.d.workers.reduce((n, x) => n + x.rate, 200_000)
  o.d.loan = 7 * pay; o.tick(); assert.equal(o.st.debt.days, 0, 'not over 7 days')
  o.d.loan += 1
  for (let i = 0; i < 50; i++) o.tick()
  assert.equal(o.st.debt.days, 1)
  o.now += DAY; o.tick(); o.d.loan = 0; o.tick(); assert.equal(o.st.debt.days, 0, 'in a row')
  o.d.loan = 7 * pay + 1
  for (let i = 0; i < 2; i++) { o.now += DAY; o.tick() }
  assert.equal(w.notice, undefined)
  o.now += DAY; o.tick(); assert.equal(o.d.workers[2].notice?.rule, 'money')
  o.d.loan = 0; o.tick(); assert.equal(w.notice, undefined, 'the debt is gone')
  // Everybody is in use.
  const x = studio(['programmer', 'writer', 'writer']); x.d.loan = 1e9
  for (let i = 0; i < 4; i++) { x.days(1, x.d.workers); x.tick() }
  assert.equal(x.d.workers.some((v) => v.notice), false); assert.match(x.st.short!, /Everybody is needed/)
  x.s.no('short', x.now); assert.ok(!x.st.short)
})

test('clock: put back, far ahead, and a restart', () => {
  const o = studio(['programmer'])
  for (const r of ['sound', 'artist3d', 'gamedesigner']) o.need(r, 3)
  o.tick(); o.now += DAY; o.tick(); assert.equal(o.d.workers.length, 3)
  // Put back by a month: the limits hold, and what lies ahead is no reason to hire.
  o.now -= 30 * DAY; o.tick(); assert.equal(o.d.workers.length, 3); assert.equal(o.st.needs.length, 0)
  o.need('sound', 3); o.tick(); assert.equal(o.d.workers.length, 3); assert.match(o.st.hire!.wait!, /last day/)
  o.now += 2 * DAY; o.tick(); assert.match(o.st.hire!.wait!, /last week/)
  // Pins and waiting never last longer than they were meant to.
  const p = o.d.workers[0]; p.stays = o.now + 900 * DAY; p.again = o.now + 900 * DAY; o.tick()
  assert.equal(p.stays, o.now + 30 * DAY); assert.equal(p.again, o.now + 7 * DAY)
  // The same day again is the same day.
  const x = idle(19); const day = x.o.now
  for (let i = 0; i < 5; i++) { x.o.now = day - i * HOUR; x.o.s.worked(x.o.now); x.o.tick() }
  assert.equal(x.w.notice, undefined)
  // Far ahead for a moment: a skipped year is one day of debt, and no notice runs.
  const y = idle(25); y.o.tick(); y.o.d.loan = 1e9; y.o.tick(); y.o.now += 365 * DAY; y.o.tick()
  assert.equal(y.o.st.debt.days, 2); assert.equal(y.w.notice?.left, DAY)
  y.o.now -= 365 * DAY; y.o.tick(); y.o.tick(); assert.equal(y.o.st.debt.days, 2)
  // Read from a file it's the same as it was.
  const raw = JSON.parse(JSON.stringify({ workers: o.d.workers, staff: o.st }))
  assert.deepEqual(asStaff(raw, (w) => w), { ...JSON.parse(JSON.stringify(o.st)), hire: null, go: null, short: null })
})

test('former colleagues: 60 days', () => {
  const o = studio(['programmer'], { hiring: 'off', leaving: 'off' })
  const f = (at: number) => ({ worker: o.w('writer'), at, why: '', bonds: {}, gifts: [], bays: [], pets: {} })
  o.st.former = [f(o.now - 60 * DAY), f(o.now - 60 * DAY + 1), f(o.now + 90 * DAY)]
  o.tick()
  assert.deepEqual(o.calls.forgotten.length, 1); assert.equal(o.st.former[1].at, o.now)
})

test('settings and files', () => {
  assert.deepEqual(asRules({ raises: 'suggest', hiring: 'x', leaving: 1, most: 'a' }, { raises: 'off', hiring: 'auto', leaving: 'off', most: 4 }), { raises: 'off', hiring: 'auto', leaving: 'off', most: null })
  const o = studio(['programmer', 'writer'], { hiring: 'suggest', most: null })
  o.s.set({ hiring: 'auto' }, o.now); assert.equal(o.st.most, 4)
  const old = asStaff({ workers: [], jobs: [{ status: 'done', endedAt: START }, { status: 'done', endedAt: START + HOUR }, { status: 'failed', endedAt: START + DAY }] }, (w) => w)
  assert.deepEqual([old.raises, old.hiring, old.leaving, old.active], ['off', 'off', 'off', [dayOf(START)]])
  for (const staff of [null, 5, 'x', [], { log: 5, former: [null, {}], needs: [{}], active: [1], no: null, debt: null }]) assert.equal(asStaff({ staff }, (w) => w).leaving, 'off')
  assert.equal(new Date(lastDay({ hours: NINE_TO_FIVE }, START, RULE.notice)!).getDay(), 4, 'Monday at ten and 24 hours at eight a day: Thursday at ten')
})

test('the mark for a skill comes off a job, only at its end, and a long text doesn’t hold anything up', () => {
  assert.equal(jobName('Make a sound  [needs: sound] '), 'Make a sound')
  assert.equal(jobName('[needs: sound]'), '')
  assert.equal(NEEDS_MARK.exec('Write [Needs: Writer]')?.[1], 'Writer')
  for (const no of ['Read [needs: sound] first', 'x [needs: a b]', 'x [needs: ]']) assert.equal(jobName(no), no)
  const at = performance.now()
  jobName(' '.repeat(100_000) + 'x')
  assert.ok(performance.now() - at < 500)
})

test('while pay is paused, no notice, no hire and no day of debt', () => {
  const o = studio(['programmer', 'writer', 'writer'])
  const [p, a] = o.d.workers
  o.paid(false)
  o.days(RULE.idle + 1, [p, a])
  o.need('sound', RULE.missing)
  o.tick()
  assert.ok(!o.d.workers.some((w) => w.notice))
  assert.equal(o.d.workers.length, 3)
  assert.match(o.st.hire.wait, /paused/)
  o.d.loan = 1e8
  for (let i = 0; i < 5; i++) { o.now += DAY; o.tick() }
  assert.equal(o.st.debt.days, 0)
  o.paid(true)
  o.tick()
  assert.equal(o.st.debt.days, 1)
  o.d.loan = 0
  o.tick()
  assert.equal(o.d.workers.length, 4)
  assert.ok(o.d.workers[2].notice)
})

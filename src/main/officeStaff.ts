// The rules for raises, hiring and letting go (figures in shared/staff.ts). The same case always gets the same answer,
// and each one leaves a reason in the books. office.ts does what they decide; nothing here asks a model.
//
// Clocks can be wrong and computers sleep: a notice only runs while pay does (Office.count), days are counted by
// name, and moments that lie ahead of the clock are brought back to it (`settle`), so that no limit opens early.
// With .ts, so that plain Node can run its tests.
import { fmtDate, fmtMoney } from '../shared/format.ts'
import { LEGENDS } from '../shared/legends.ts'
import {
  askOf, BUILDINGS, dayOf, fairRate, findSpot, hireCost, LITTLE, near, outreachRole, owed, ROLE, roleName, ROLES, rollCandidate, upkeepOf,
  type Candidate, type News, type OfficeState, type Raise, type RoleId, type Worker
} from '../shared/office.ts'
import { lastDay, NEW_STUDIO, noKey, OLD_STUDIO, RULE, SAYS, staysNow, type Former, type Hint, type Staff, type StaffKind, type StaffRules } from '../shared/staff.ts'

const DAY = 86_400_000
const KEEP_LOG = 200
const KEEP_FORMER = 24
const amount = (n: number): string => fmtMoney(n, true)
const an = (role: RoleId): string => `${/^[aeiou]/.test(roleName(role)) ? 'an' : 'a'} ${roleName(role)}`

/** What the manager is told while hiring isn't off. The hook counts the mark and takes it out. */
export const NEEDS = `- If a job needs a main skill that nobody here has, or whose people are all busy, end its description with that skill, like [needs: sound]. Skills: ${ROLES.filter((r) => !outreachRole(r.id)).map((r) => r.id).join(', ')}.`

const known = (v: unknown): v is RoleId => typeof v === 'string' && Object.hasOwn(ROLE, v)

export const freshStaff = (rules: StaffRules = NEW_STUDIO): Staff => ({ ...rules, needs: [], active: [], debt: { days: 0, last: '' }, no: {}, hire: null, go: null, short: null, log: [], former: [] })

/** From a file. One from before 0.5.0 has none of it: everything is off, and its jobs say which days were active. */
export function asStaff(raw: any, whole: (w: Worker) => Worker): Staff {
  const s = raw.staff
  const list = (v: unknown): any[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : [])
  if (!s || typeof s !== 'object') {
    const days = list(raw.jobs).filter((j) => j.status === 'done' && j.endedAt > 0).map((j) => dayOf(j.endedAt))
    return { ...freshStaff(OLD_STUDIO), active: [...new Set(days)].sort().slice(-RULE.idleAlone - 15) }
  }
  const numbers = (v: unknown) => Object.fromEntries(Object.entries(v ?? {}).filter(([, n]) => Number.isFinite(n))) as Record<string, number>
  const here = new Set(list(raw.workers).map((w) => w.id))
  return {
    ...freshStaff(OLD_STUDIO), ...asRules(s, OLD_STUDIO),
    needs: list(s.needs).filter((n) => known(n.role) && Number.isFinite(n.at)),
    active: (Array.isArray(s.active) ? s.active : []).filter((d: unknown) => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d)),
    debt: { days: Number(s.debt?.days) || 0, last: String(s.debt?.last ?? '') },
    no: numbers(s.no),
    log: list(s.log).filter((e) => known(e.role) && Number.isFinite(e.at)),
    former: list(s.former).filter((f) => f.worker?.id && known(f.worker.role) && Number.isFinite(f.at) && !here.has(f.worker.id)).map((f) => ({ why: '', bonds: {}, gifts: [], bays: [], pets: {}, ...f, worker: whole(f.worker) }))
  }
}

/** The rows the player can switch, from the window or a file. What isn't one stays as it is in `or`. */
export function asRules(v: any, or: StaffRules): StaffRules {
  const say = <T extends string>(x: unknown, of: readonly T[], was: T): T => (of.includes(x as T) ? (x as T) : was)
  const most = v?.most === undefined ? or.most : v.most
  return {
    raises: say(v?.raises, ['off', 'auto'] as const, or.raises), hiring: say(v?.hiring, SAYS, or.hiring), leaving: say(v?.leaving, SAYS, or.leaving),
    most: Number.isInteger(most) ? Math.max(1, Math.min(BUILDINGS[BUILDINGS.length - 1].staff, most)) : null
  }
}

/** What a studio looks like to the rules: its file has more. */
export type StaffData = Pick<OfficeState, 'founded' | 'funds' | 'loan' | 'rent' | 'tier' | 'items' | 'workers' | 'manager' | 'hired' | 'hours' | 'helpers' | 'staff'>

/** What office.ts does for the rules. */
export interface StaffWorld {
  data: () => StaffData
  /** Nobody works in any of its sessions, so the team can change. */
  quiet: () => boolean
  /** Pay runs. While it doesn't, the rules start nothing: no notice, no hire and no day of debt. */
  paid: (now: number) => boolean
  /** How long somebody has been on a job, 0 if they aren't. */
  busyFor: (id: string, now: number) => number
  hire: (c: Candidate, why: string) => void
  leave: (w: Worker, why: string) => void
  news: (kind: News['kind'], text: string, worker: string | null) => void
  /** Their record is gone for good. */
  forgotten: (f: Former) => void
  changed: () => void
}

export class Staffing {
  private o: StaffWorld

  constructor(o: StaffWorld) {
    this.o = o
  }

  private get s(): Staff {
    return this.o.data().staff
  }

  tick(now: number): void {
    const s = this.s
    const shown = () => JSON.stringify([s.hire, s.go, s.short, s.former.length, this.o.data().workers.map((w) => [w.id, !!w.notice])])
    const before = shown()
    this.settle(now)
    this.debt(now)
    this.leaving(now)
    this.hiring(now)
    if (shown() !== before) this.o.changed()
  }

  /** Bring back what lies ahead of the clock, and drop what's too old to matter. */
  private settle(now: number): void {
    const s = this.s
    const today = dayOf(now)
    // Reasons to do something don't count when their time can't be right. Limits do.
    s.needs = s.needs.filter((n) => n.at <= now && now - n.at < RULE.missingDays * DAY)
    s.active = s.active.filter((d) => d <= today).slice(-RULE.idleAlone - 15)
    if (s.debt.last > today) s.debt.last = today
    for (const e of [...s.log, ...s.former]) e.at = Math.min(e.at, now)
    s.log = s.log.filter((e) => now - e.at < (RULE.skillDays + 1) * DAY).slice(-KEEP_LOG)
    for (const [k, at] of Object.entries(s.no)) if (now - at >= RULE.noDays * DAY) delete s.no[k]; else s.no[k] = Math.min(at, now)
    for (const f of s.former.filter((x, i, all) => now - x.at >= RULE.formerDays * DAY || i < all.length - KEEP_FORMER)) this.forget(f)
    for (const w of this.o.data().workers) {
      if (w.ruled) w.ruled.at = Math.min(w.ruled.at, now)
      if (w.raisedAt) w.raisedAt = Math.min(w.raisedAt, now)
      if (w.again) w.again = Math.min(w.again, now + RULE.raiseDays * DAY)
      if (typeof w.stays === 'number') { if (w.stays <= now) delete w.stays; else w.stays = Math.min(w.stays, now + RULE.keepDays * DAY) }
    }
  }

  forget(f: Former): void {
    this.s.former = this.s.former.filter((x) => x !== f)
    this.o.forgotten(f)
  }

  write(kind: StaffKind, w: Pick<Worker, 'id' | 'name' | 'role'>, why: string, own: boolean, now = Date.now()): void {
    this.s.log.push({ at: now, kind, who: w.id, name: w.name, role: w.role, why, own })
  }

  /** The studio finished a job. */
  worked(now: number): void {
    const s = this.s
    const day = dayOf(now)
    if (!s.active.includes(day)) s.active = [...s.active, day].sort()
  }

  /** Active days since a moment, without its own. */
  private since(at: number): number {
    const day = dayOf(at)
    return this.s.active.filter((d) => d > day).length
  }

  /* ---------- Money ---------- */

  private wages(): number {
    const d = this.o.data()
    return d.workers.reduce((n, w) => n + w.rate, d.manager.rate)
  }

  /** Whether the safe covers pay and rent for long enough, after `cost` and with `more` pay a day. What's owed already isn't there any more. */
  private covers(cost: number, more: number): boolean {
    const d = this.o.data()
    return d.funds - owed(d) - cost >= RULE.safeDays * (this.wages() + upkeepOf(d) + more)
  }

  /** Counts days on which pay ran, by name: a day is one however often Switchboard starts, and one that's skipped isn't any. */
  private debt(now: number): void {
    const s = this.s
    if (this.o.data().loan <= RULE.debtPay * this.wages()) s.debt = { days: 0, last: '' }
    else if (this.o.paid(now) && dayOf(now) > s.debt.last) s.debt = { days: s.debt.days + 1, last: dayOf(now) }
  }

  /** What happens with somebody's wish for more: 'ask' leaves it to the player. */
  raise(w: Worker, r: Pick<Raise, 'wants'>, now: number): { answer: 'yes' | 'later'; why: string } | null {
    if (this.s.raises !== 'auto' || r.wants > fairRate(w) * RULE.over + 1e-6) return null
    const next = (w.raisedAt ?? -Infinity) + RULE.raiseDays * DAY
    if (now < next) return this.later(w, `The last raise was less than ${RULE.raiseDays} days ago`, next, now)
    if (!this.covers(0, r.wants - w.rate)) return this.later(w, `${amount(r.wants)} a day would leave less than ${RULE.safeDays} days of pay and rent in the safe`, now + RULE.raiseDays * DAY, now)
    return { answer: 'yes', why: `From ${amount(w.rate)} to ${amount(r.wants)} a day, within ${Math.round((RULE.over - 1) * 100)}% of what’s fair` }
  }

  private later(w: Worker, why: string, again: number, now: number): { answer: 'later'; why: string } {
    w.again = again
    this.write('later', w, `${why}. ${w.name} can ask again from ${fmtDate(again)}`, true, now)
    return { answer: 'later', why }
  }

  /* ---------- Hiring ---------- */

  /** The manager marked a job as one for a skill, and gave it to `to`. */
  needed(id: string, role: string, to: Worker, now: number): void {
    const s = this.s
    if (s.hiring === 'off' || !known(role) || outreachRole(role) || s.needs.some((n) => n.id === id)) return
    const { workers } = this.o.data()
    const same = workers.filter((w) => w.role === role)
    if (!same.length) {
      if (!this.nobodyNear(role)) return
      s.needs.push({ id, at: now, role, kind: 'missing' })
    } else {
      if (to.role === role || same.some((w) => this.o.busyFor(w.id, now) <= RULE.busyMs)) return
      // Several jobs given out at once are one occasion.
      if (s.needs.some((n) => n.role === role && n.kind === 'busy' && Math.abs(now - n.at) < RULE.busyMs)) return
      s.needs.push({ id, at: now, role, kind: 'busy' })
    }
    this.o.changed()
  }

  /** Marketing and Support are near a writer, but can't do anything for the project. */
  private nobodyNear(role: RoleId): boolean {
    return !this.o.data().workers.some((w) => w.role === role || (!outreachRole(w.role) && near(w.role, role)))
  }

  /** Somebody with a skill joined, however that came about. */
  hired(role: RoleId): void {
    this.s.needs = this.s.needs.filter((n) => n.role !== role)
    if (this.s.hire?.role === role) this.s.hire = null
  }

  private wanted(now: number): Hint | null {
    const s = this.s
    const many = (role: RoleId, kind: 'missing' | 'busy', days: number) => s.needs.filter((n) => n.role === role && n.kind === kind && now - n.at < days * DAY).length
    const found = ROLES.filter((r) => !outreachRole(r.id) && s.no[noKey('hire', r.id)] === undefined).flatMap((r) => {
      const missing = this.nobodyNear(r.id) ? many(r.id, 'missing', RULE.missingDays) : 0
      if (missing >= RULE.missing) return [{ n: missing / RULE.missing, role: r.id, why: `${missing} jobs in the last ${RULE.missingDays} days needed ${an(r.id)}, and nobody here comes close` }]
      const busy = many(r.id, 'busy', RULE.busyDays)
      return busy >= RULE.busy ? [{ n: busy / RULE.busy, role: r.id, why: `${busy} times in the last ${RULE.busyDays} days a job for ${an(r.id)} went to somebody else, because they were all busy` }] : []
    })
    const best = found.sort((a, b) => b.n - a.n)[0]
    return best ? { role: best.role, who: null, why: best.why } : null
  }

  /** Nobody the rules bring in is a legend. The same studio in the same place gets the same person, also after a restart. */
  private applicant(role: RoleId): Candidate {
    const d = this.o.data()
    const seed = [...`${d.founded} ${d.hired} ${role}`].reduce((n, c) => (Math.imul(n, 31) + c.charCodeAt(0)) >>> 0, 7)
    return rollCandidate(seed, role, [...d.workers, ...d.staff.former.map((f) => f.worker)].map((w) => w.name), LEGENDS.map((l) => l.id))
  }

  /** Why nobody can be hired for this right now, or null. */
  private against(c: Candidate, now: number): string | null {
    const d = this.o.data()
    const s = d.staff
    const b = BUILDINGS[d.tier]
    const cost = hireCost(d)
    const own = s.log.filter((e) => e.kind === 'hire' && e.own)
    if (d.workers.length >= b.staff) return `the ${b.name.toLowerCase()} is full`
    if (s.most !== null && d.workers.length >= s.most) return `there are ${d.workers.length} people, and you set the limit at ${s.most}`
    if (s.log.some((e) => e.kind === 'leave' && e.role === c.role && now - e.at < RULE.skillDays * DAY)) return `${an(c.role)} left less than ${RULE.skillDays} days ago`
    if (d.loan > LITTLE) return 'the studio is in debt'
    if (!this.covers(cost.fee + cost.desk, askOf(c))) return `the safe wouldn’t cover ${RULE.safeDays} days of pay and rent after it`
    if (!d.items.some((i) => i.item === 'desk' && !i.worker) && !findSpot('desk', d.items, d.tier)) return 'there’s no room for another desk'
    if (s.hiring !== 'auto') return null
    if (own.filter((e) => now - e.at < DAY).length >= RULE.hiresADay) return 'somebody was hired within the last day'
    if (own.filter((e) => now - e.at < 7 * DAY).length >= RULE.hiresAWeek) return `${RULE.hiresAWeek} people were hired within the last week`
    return null
  }

  private hiring(now: number): void {
    const s = this.s
    s.hire = s.hiring === 'off' ? null : this.wanted(now)
    if (!s.hire) return
    const c = this.applicant(s.hire.role)
    const wait = this.against(c, now)
    if (wait) s.hire = s.hiring === 'auto' ? { ...s.hire, wait } : null
    else if (s.hiring === 'auto') {
      if (!this.o.quiet()) s.hire = { ...s.hire, wait: 'the team is at work, and it doesn’t change halfway' }
      else if (!this.o.paid(now)) s.hire = { ...s.hire, wait: 'pay is paused. It happens after the next work' }
      else this.o.hire(c, s.hire.why)
    }
  }

  /* ---------- Letting go ---------- */

  /** Whether the rules leave somebody alone, whatever their record says. */
  private safe(w: Worker, now: number): boolean {
    const d = this.o.data()
    return !!outreachRole(w.role) || !!w.legend || !!w.model || w.effort !== 'default' || staysNow(w, now) || this.since(w.hiredAt) < RULE.settling || d.workers.length <= 2 ||
      d.workers.some((o) => o.role === w.role && now - o.hiredAt < RULE.skillDays * DAY) || this.s.log.some((e) => (e.kind === 'hire' || e.kind === 'back') && e.role === w.role && now - e.at < RULE.skillDays * DAY)
  }

  private alone(w: Worker): boolean {
    return !this.o.data().workers.some((o) => o !== w && o.role === w.role)
  }

  /** Who the rules would let go, the one without a job for longest first. Never the last one with a skill. */
  private unused(days: number, now: number): Worker[] {
    return this.o.data().workers.filter((w) => !this.safe(w, now) && !this.alone(w) && this.since(w.lastWorkAt) >= days && !this.o.busyFor(w.id, now))
      .sort((a, b) => a.lastWorkAt - b.lastWorkAt || a.hiredAt - b.hiredAt || a.id.localeCompare(b.id))
  }

  private get poor(): boolean {
    return this.s.debt.days >= RULE.debtDays
  }

  private leaving(now: number): void {
    const s = this.s
    const { workers } = this.o.data()
    s.go = s.short = null
    if (s.leaving !== 'auto') for (const w of workers) delete w.notice
    if (s.leaving === 'off') return
    const idle = this.unused(RULE.idle, now)
    const spare = this.poor ? this.unused(RULE.unused, now) : []
    const asked = (w: Worker) => s.no[noKey('go', w.id)] !== undefined
    const days = (w: Worker) => `nothing to do for ${this.since(w.lastWorkAt)} working days`
    const next = [...idle.map((w) => ({ w, rule: 'idle' as const, why: `${w.name} has had ${days(w)}, and somebody else has the same main skill` })), ...spare.map((w) => ({ w, rule: 'money' as const, why: `The studio has owed more than ${RULE.debtPay} days of pay for ${s.debt.days} days, and ${w.name} has had ${days(w)}` }))].find((x) => !asked(x.w))
    const had = workers.find((w) => w.notice)
    if (had) {
      const n = had.notice!
      if (!(n.rule === 'idle' ? idle : spare).includes(had)) this.stay(had, n.rule === 'money' && !this.poor ? 'The debt is down again' : 'The reason for it is gone', true, now)
      else if (n.left <= 0 && this.o.quiet()) this.o.leave(had, n.why)
    } else if (next && s.leaving === 'suggest') s.go = { role: next.w.role, who: next.w.id, why: next.why }
    else if (next && this.o.paid(now) && !s.log.some((e) => e.kind === 'leave' && e.own && now - e.at < RULE.leaveDays * DAY)) this.notice(next.w, next.why, next.rule, now)
    // The last one with a skill only goes when the player says so, and never the last programmer.
    const alone = s.go || next ? null : workers.filter((w) => w.role !== 'programmer' && this.alone(w) && !this.safe(w, now) && !asked(w) && !this.o.busyFor(w.id, now) && this.since(w.lastWorkAt) >= RULE.idleAlone).sort((a, b) => a.lastWorkAt - b.lastWorkAt)[0]
    if (alone) s.go = { role: alone.role, who: alone.id, why: `${alone.name} has had ${days(alone)}. Nobody else has this main skill, so it’s up to you` }
    if (this.poor && !spare.length && s.no[noKey('short')] === undefined) s.short = `The studio has owed more than ${RULE.debtPay} days of pay for ${s.debt.days} days. Everybody is needed, so nobody goes by themselves. Lower Claude’s pay, or let somebody go yourself`
  }

  private notice(w: Worker, why: string, rule: 'idle' | 'money', now: number): void {
    w.notice = { at: now, why, left: RULE.notice, rule }
    this.write('notice', w, why, true, now)
    const last = lastDay(this.o.data(), now, RULE.notice)
    this.o.news('leave', `${why}. ${last ? `${fmtDate(last, { weekday: 'long' })} is ${w.name}’s last day at the earliest` : `${w.name} leaves after 24 more opening hours in which pay runs`}`, w.id)
  }

  /** The notice is over, and they stay. */
  stay(w: Worker, why: string, own: boolean, now = Date.now()): void {
    if (!w.notice) return
    delete w.notice
    this.write('kept', w, why, own, now)
    this.o.news('leave', `${w.name} stays. ${why}`, w.id)
    this.o.changed()
  }

  /* ---------- The player ---------- */

  set(patch: unknown, now = Date.now()): void {
    const d = this.o.data()
    const s = d.staff
    const was = s.hiring
    Object.assign(s, asRules(patch, s))
    if (s.hiring === 'auto' && was !== 'auto' && s.most === null) s.most = Math.min(BUILDINGS[BUILDINGS.length - 1].staff, d.workers.length + 2)
    if (s.hiring === 'off') s.needs = []
    this.tick(now)
  }

  /** No to a suggestion: it stays away for a while. */
  no(what: unknown, now = Date.now()): void {
    const s = this.s
    if (what === 'hire' && s.hire) s.no[noKey('hire', s.hire.role)] = now
    else if (what === 'go' && s.go?.who) s.no[noKey('go', s.go.who)] = now
    else if (what === 'short') s.no[noKey('short')] = now
    this.tick(now)
  }

  /** The pin on somebody's card; `keep`: only for a while, as an answer to a notice. */
  pin(w: Worker, on: boolean, keep = false, now = Date.now()): void {
    if (on) w.stays = keep ? now + RULE.keepDays * DAY : true
    else delete w.stays
    if (on) this.stay(w, 'You decided that', false, now)
    this.tick(now)
  }
}

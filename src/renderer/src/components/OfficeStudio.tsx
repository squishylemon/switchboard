// The office's panels about the studio itself: the books, the job board, settings, and
// opening the studio in the first place.
import { useEffect, useMemo, useState } from 'react'
import {
  canCompact, dayOf, dice, helperOf, HIRE_FEE, isWorkTime, ITEM, MAIN, NINE_TO_FIVE, NO_DAY, officeOf, owed, LITTLE, LOAN_DAYS, payFor, rollCandidate, rollLook, ROLE, ROLES, SAFE_LEVELS, safeFull, TRAITS, YOU,
  type Candidate, type Day, type Hours, type Job, type Liveliness, type LookSpec, type News, type OfficeState, type RoleId
} from '../../../shared/office'
import { DESIGNERS, LEVEL, LEVELS, MOST, type Budget, type IdeasMode, type Level } from '../../../shared/budget'
import { projectFinder } from '../../../shared/projects'
import type { SeasonChoice } from '../../../shared/season'
import { goWaits } from '../../../shared/staff'
import { fmtDate, fmtMinutes, fmtTokens, fmtWeekday, parseTime } from '../../../shared/format'
import { api } from '../api'
import { payrollOf } from '../office/backstage'
import type { Page } from '../office/board'
import { outsideOn, setOutside } from '../office/outdoors'
import type { IconName } from '../office/skin'
import { paint } from '../room/art'
import { amountText, drawPile, drawSafe } from '../room/safe'
import { useApp } from '../state'
import { ago, awardText, awardTime, EVERY, everyText, JobList, LookEditor, oops } from './OfficePeople'
import { hasGifts, waitingFor, YourGiftsTab } from './OfficeGifts'
import { FIRST_OFFERS, LoanBooks, LoanChoice } from './OfficeLoan'
import { CarShop, Cup, GearShop, Tabs } from './OfficeShops'
import '../office/screens.css'
import { useOffice } from './officePanels'
import { StaffLog, StaffTab } from './OfficeStaff'
import { Btn, Face, Figure, Ico, Meter, Pic, Pick, Stepper, Sure, useNow } from './OfficeUi'

/* ---------- The books ---------- */

const until = (ms: number): string => {
  const min = Math.round(ms / 60_000)
  return ms <= 0 ? 'now' : ms < 90_000 ? 'in a minute' : min < 60 ? `in ${min} min` : min < 48 * 60 ? `in ${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}` : `in ${Math.round(min / 1440)} days`
}

const PAY_WHY: Record<OfficeState['clock']['why'], string> = {
  work: 'Pay and rent are running, because somebody is working.',
  background: 'Pay and rent are running, because a command is running in the background. They pause 30 minutes after the last work.',
  pause: 'Pay and rent run for up to 10 minutes after the last work.',
  limit: 'Pay and rent are paused while everybody waits for a usage limit.',
  later: 'Pay and rent are paused until Claude goes on.',
  asks: 'Pay and rent are paused while Claude waits for your answer.',
  command: 'Pay and rent are paused, because only a background command is running.',
  idle: 'Pay and rent are paused, because nobody is working.'
}

function PayEvery({ state }: { state: OfficeState }) {
  const every = EVERY.some(([ms]) => ms === state.payday.every) ? EVERY : [...EVERY, [state.payday.every, everyText(state.payday.every)] as [number, string]]
  return (
    <label className="o-label">
      Payday
      <Pick value={state.payday.every} onChange={(e) => api.office.change(state.id, { payEvery: Number(e.target.value) }).catch(oops)}>
        {every.map(([ms, label]) => <option key={ms} value={ms}>{label}</option>)}
      </Pick>
    </label>
  )
}

const LEVEL_NAME = ['Cash', 'Silver', 'Gold', 'Diamonds']
/** The safe with its door open, how full it is, and pressing it all into something denser. */
function Safe({ state }: { state: OfficeState }) {
  const full = safeFull(state)
  const { level, funds } = state
  const next = SAFE_LEVELS[level + 1]
  const can = canCompact(state)
  const step = Math.round((funds / full) * 24)
  const img = useMemo(() => paint(96, 68, (_, g) => { drawSafe(g, 26, 6, funds, 2, full); drawPile(g, 48, 60, funds, full) }), [step, full])
  return (
    <section>
      <div className="o-safe">
        <Pic img={img} box={[192, 136]} />
        <div>
          <span className="o-dim">In the safe</span>
          <b className="o-text big">{amountText(funds)}</b>
          <span className={funds > full ? 'o-bad' : 'o-dim'}>{funds > full ? `Overfull: ${amountText(funds - full)} lie outside` : `It holds ${amountText(full)} in ${SAFE_LEVELS[level].name}`}</span>
        </div>
      </div>
      <Meter label="Filled" value={(funds / full) * 100} color={['#5fa04e', '#98a5b8', '#e0a83c', '#4fb4d8'][level]}>{Math.floor((funds / full) * 100)}%</Meter>
      <ol className="o-levels" aria-label="What the safe is filled with">
        {SAFE_LEVELS.map((l, i) => <li key={l.name} className={i < level ? 'past' : i === level ? 'now' : ''} aria-current={i === level ? 'step' : undefined}><b>{LEVEL_NAME[i]}</b><span>up to {amountText(l.full, true)}</span></li>)}
      </ol>
      {next ? (
        <>
          <Btn look="go" disabled={!can} onClick={() => api.office.compact(state.id).catch(oops)}>Press it into {next.name}</Btn>
          <p className="o-dim">{can ? `Nothing is lost. The same tokens take less room, and the safe then holds ${amountText(next.full)}.` : `Possible once the safe is full: ${amountText(full - funds)} to go. Then the same tokens take less room, and it holds ${amountText(next.full)}.`}</p>
        </>
      ) : <p className="o-dim">There’s nothing denser than diamonds. This is as good as a safe gets.</p>}
    </section>
  )
}
export const paydayText = (s: Pick<OfficeState, 'payday'>, now: number): string => until(s.payday.next - now)

export function BooksPanel({ state, onPay }: { state: OfficeState; onPay: () => void }) {
  const now = useNow(5000)
  const debt = owed(state)
  const wages = state.workers.reduce((n, w) => n + w.owed, 0)
  return (
    <div className="o-scroll">
      <Safe state={state} />
      <section className="o-sums">
        <div><span className="o-dim">Income since payday</span><b className="o-text big">{amountText(state.earned)}</b><span className="o-dim">Tokens used. They arrive {until(state.incomeAt - now)}</span></div>
        <div><span className="o-dim">Debt</span><b className={`o-text big ${debt > 1000 ? 'o-bad' : ''}`}>{amountText(debt)}</b>{state.loan > 0 && <span className="o-dim">{amountText(state.loan)} of it to the bank</span>}</div>
      </section>
      <section>
        <h3 className="o-text">Payroll</h3>
        <p className="o-dim">{PAY_WHY[state.clock.why]}</p>
        <Payroll state={state} now={now} />
      </section>
      <section>
        <h3 className="o-text">What the studio owes</h3>
        <dl className="o-facts">
          <div><dt>Wages</dt><dd>{wages < 1 ? 'nothing' : amountText(wages)}</dd></div>
          <div title="Claude’s own pay, for running the studio"><dt>Claude</dt><dd>{amountText(state.manager.owed)}</dd></div>
          <div><dt>{helperOf(state) ? 'Rent, power and janitor' : 'Rent and power'}</dt><dd>{amountText(state.rent)}</dd></div>
          {state.loan > 0 && <div><dt>The bank</dt><dd>{amountText(state.loan)}</dd></div>}
        </dl>
        <div className="o-row">
          <Btn look="go" icon="coin" disabled={debt < LITTLE} onClick={onPay}>Pay everybody now</Btn>
          <span className="o-dim">Payday is {paydayText(state, now)}</span>
        </div>
        <PayEvery state={state} />
      </section>
      <LoanBooks state={state} />
      <Days days={state.days} />
      <StaffLog state={state} />
      <details className="o-details">
        <summary className="o-text">How the money works</summary>
        <p>The studio earns the tokens its conversations use, Claude and the team together. They’re delivered on every payday: a van brings them, and somebody has to carry them into the safe.</p>
        <p>Pay and rent only run while somebody works: Claude or an agent in one of the studio’s conversations. They run on for 10 minutes after that, or for up to 30 while a command that Claude started is still running in the background. While everybody waits for a usage limit or for your answer, while nobody has anything to do, and while Switchboard is closed or the computer sleeps, nothing is added. What the studio already owes stays, and is paid on the next payday.</p>
        <p>A salary is for 24 hours of that time, and so is the rent. Each payday pays for what ran since the last one: {everyText(state.payday.every).toLowerCase()}, a salary of 100k comes to {amountText(payFor(100_000, state.payday.every))} at most. It’s the same day and night.</p>
        <p>Rent and Claude’s own pay are bills.</p>
        <p>What the safe can’t cover, the bank lends, up to {LOAN_DAYS} days of pay and rent. The debt is paid back before the studio buys anything. Being in debt never stops anybody from working.</p>
      </details>
    </div>
  )
}

/** Everybody's wages: the same numbers as in Paybook, on Claude's monitor. */
function Payroll({ state, now }: { state: OfficeState; now: number }) {
  const rows = payrollOf(state, now)
  if (!rows.length) return <p className="o-dim">Nobody works here yet, so there are no wages.</p>
  return (
    <table className="o-table">
      <thead><tr><th scope="col">Name</th><th scope="col">Per day (24 h)</th><th scope="col">Per payday</th><th scope="col">Owed</th><th scope="col">Paid</th></tr></thead>
      <tbody>
        {rows.map((p) => (
          <tr key={p.id}>
            <th scope="row" title={p.name}>{p.name}</th>
            <td>{amountText(p.rate)}</td>
            <td>{amountText(p.each)}</td>
            <td>{amountText(p.owed)}</td>
            <td>{p.paid ? <span role="img" aria-label="Paid"><Ico name="check" /></span> : <span className="o-dim">{p.owed < LITTLE ? '–' : 'not yet'}</span>}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

const OUT: (keyof Day)[] = ['wages', 'overhead', 'upkeep', 'shop', 'loan']
const LINES: [keyof Day, string][] = [['income', 'Tokens used'], ['clients', 'Finished jobs and applause'], ['wages', 'Wages'], ['overhead', 'Claude and other chats'], ['upkeep', 'Rent, power, janitor'], ['shop', 'Shop and moving'], ['loan', 'Starting loan']]

/** The last two weeks: in above the line, out below it. */
function Days({ days }: { days: Record<string, Day> }) {
  const [day, setDay] = useState<string | null>(null)
  const keys = useMemo(() => Array.from({ length: 14 }, (_, i) => dayOf(Date.now() - (13 - i) * 86_400_000)), [Object.keys(days).length])
  const of = (k: string) => days[k] ?? NO_DAY
  const income = (d: Day) => d.income + d.clients
  const spent = (d: Day) => OUT.reduce((n, k) => n + Math.max(0, d[k] ?? 0), 0)
  const top = Math.max(1, ...keys.map((k) => Math.max(income(of(k)), spent(of(k)))))
  const shown = day ?? keys[keys.length - 1]
  const d = of(shown)
  const label = (k: string) => (k === keys[13] ? 'Today' : fmtDate(k + 'T12:00', { weekday: 'long' }))
  return (
    <section>
      <h3 className="o-text">Day by day</h3>
      <div className="o-days" onPointerLeave={() => setDay(null)}>
        {keys.map((k) => (
          <button key={k} className={k === shown ? 'on' : ''} aria-label={`${label(k)}: ${amountText(income(of(k)))} in, ${amountText(spent(of(k)))} out`} onPointerEnter={() => setDay(k)} onFocus={() => setDay(k)} onClick={() => setDay(k)}>
            {income(of(k)) > 0 && <i className="in" style={{ height: `${(income(of(k)) / top) * 100}%` }} />}
            {spent(of(k)) > 0 && <i className="out" style={{ height: `${(spent(of(k)) / top) * 100}%` }} />}
          </button>
        ))}
      </div>
      <p className="o-row spread"><b>{label(shown)}</b><span><i className="o-key in" /> in <i className="o-key out" /> out</span></p>
      <dl className="o-facts">
        {LINES.map(([k, name]) => [k, name, d[k] ?? 0] as const).filter(([, , n]) => n).map(([k, name, n]) => <div key={k}><dt>{name}</dt><dd className={k === 'income' || k === 'clients' || n < 0 ? 'add' : 'del'}>{k === 'income' || k === 'clients' || n < 0 ? '+' : '−'}{amountText(Math.abs(n))}</dd></div>)}
        {!LINES.some(([k]) => d[k]) && <div><dt>Nothing happened</dt><dd /></div>}
      </dl>
    </section>
  )
}

/* ---------- The job board ---------- */

export const NEWS_ICON: Record<News['kind'], IconName> = { hire: 'hire', leave: 'home', job: 'check', shop: 'home', desk: 'build', pay: 'coin', praise: 'thumb', criticism: 'storm', money: 'coin', raise: 'coin', award: 'thumb', car: 'home' }

export function BoardPanel({ state, onJob }: { state: OfficeState; onJob: (id: string) => void }) {
  const { sim } = useOffice()
  const [tab, setTab] = useState<Page>(sim?.board.page ?? 'jobs')
  // A click on the board or its drawer turns to that page, also while this is open.
  useEffect(() => {
    if (!sim) return
    sim.board.page = 'jobs'
    sim.board.onPage = setTab
    return () => { sim.board.onPage = null }
  }, [sim])
  const show = (t: Page) => { setTab(t); if (t === 'jobs' || t === 'awards') sim?.seeBoard(t) }
  /** Back from a job, the page it was on is there again. */
  const open = (id: string) => { if (sim) sim.board.page = tab; onJob(id) }
  const going = state.jobs.filter((j) => j.status === 'running')
  const older = state.jobs.filter((j) => j.status !== 'running')
  return (
    <>
      <Tabs label="Job board" value={tab} all={[['jobs', `Jobs${going.length ? ` (${going.length})` : ''}`], ['drawer', 'Drawer'], ['news', 'News'], ['awards', 'Awards']]} onPick={show} />
      <div className="o-scroll" role="tabpanel" key={tab}>
        {tab === 'awards' ? <Awards state={state} /> : tab === 'drawer' ? <Drawer jobs={older} state={state} onJob={open} /> : tab === 'news' ? (
          <ul className="o-notes">
            {[...state.news].reverse().map((n) => <li key={n.id}><Ico name={NEWS_ICON[n.kind]} scale={0.75} /><div><div>{n.text}</div><div className="o-dim">{ago(n.at)}</div></div></li>)}
          </ul>
        ) : (
          <>
            {going.length ? <JobList jobs={going} state={state} onJob={open} /> : <p>{older.length ? 'Nobody is working on anything right now.' : 'Ask for something below. Claude, the manager, splits it into jobs and gives each one to whoever has the main skill for it.'}</p>}
            {older.length > 0 && <Btn className="o-drawer" icon="papers" onClick={() => show('drawer')}>{`Open the drawer: ${older.length} older ${older.length === 1 ? 'job' : 'jobs'}`}</Btn>}
          </>
        )}
      </div>
    </>
  )
}

const endOf = (j: Job): number => j.endedAt ?? j.startedAt
/** Jobs the drawer shows at a time. */
const HANDFUL = 40
/** What was looked for in the drawer, for when somebody comes back from a job. */
let looked = { office: '', find: '', most: HANDFUL }

/** The finished jobs, newest first and by day. */
function Drawer({ jobs, state, onJob }: { jobs: Job[]; state: OfficeState; onJob: (id: string) => void }) {
  const [{ find, most }, setLook] = useState(() => (looked.office === state.id ? looked : { find: '', most: HANDFUL }))
  useEffect(() => { looked = { office: state.id, find, most } }, [state.id, find, most])
  const words = find.toLowerCase().split(/\s+/).filter(Boolean)
  const found = jobs.filter((j) => { const text = `${j.title} ${j.who}`.toLowerCase(); return words.every((w) => text.includes(w)) }).sort((a, b) => endOf(b) - endOf(a))
  const days: { day: string; list: Job[] }[] = []
  for (const j of found.slice(0, most)) {
    const day = dateOf(endOf(j))
    if (days.at(-1)?.day === day) days.at(-1)!.list.push(j)
    else days.push({ day, list: [j] })
  }
  if (!jobs.length) return <p className="o-dim">The drawer is empty. Finished jobs go in here.</p>
  return (
    <>
      {(jobs.length > 8 || find) && <input className="o-field" type="search" value={find} placeholder="Find a job or a person" aria-label="Find a job or a person in the drawer" onChange={(e) => setLook({ find: e.target.value, most: HANDFUL })} />}
      <p className="o-dim" role="status">{words.length ? `${found.length} of ${jobs.length} jobs` : `${jobs.length} ${jobs.length === 1 ? 'job' : 'jobs'}, the newest first`}</p>
      {days.map(({ day, list }) => (
        <section key={day}>
          <h3 className="o-text">{day}</h3>
          <JobList jobs={[...list].reverse()} state={state} onJob={onJob} most={list.length} />
        </section>
      ))}
      {found.length > most && <Btn onClick={() => setLook({ find, most: most + HANDFUL })}>{`Show ${Math.min(HANDFUL, found.length - most)} more`}</Btn>}
    </>
  )
}

export function dateOf(at: number): string {
  const back = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86_400_000)
  return back <= 0 ? 'Today' : back === 1 ? 'Yesterday' : fmtDate(at, { weekday: 'long', month: 'long' })
}

/** Employee of the hour: who has it, and who had it most. */
function Awards({ state }: { state: OfficeState }) {
  const all = state.workers.flatMap((w) => w.awards.map((a) => ({ w, a }))).sort((x, y) => y.a.at - x.a.at)
  const best = [...state.workers].filter((w) => w.won > 0).sort((a, b) => b.won - a.won)
  const last = all[0]
  const [every, setEvery] = useState(false)
  if (!last) return (
    <div className="o-empty">
      <Cup scale={3} />
      <h3 className="o-text">No awards yet</h3>
      <p>Once an hour, whoever got the most done for the tokens becomes employee of the hour. Changed lines count, and so does your applause.</p>
    </div>
  )
  return (
    <>
      <section className="o-winner">
        <Figure look={last.w.look} box={[90, 126]} />
        <div>
          <Cup scale={2} />
          <span className="o-dim">Employee of the hour</span>
          <b className="o-text big">{last.w.name}</b>
          <span className="o-dim">{awardTime(last.a.at)}</span>
          <span>{awardText(last.a)}</span>
        </div>
      </section>
      <section>
        <h3 className="o-text">Most awards</h3>
        <ol className="o-ranks">
          {(every ? best : best.slice(0, 5)).map((w, i) => <li key={w.id}><span className="o-text">{i + 1}</span><Face look={w.look} /><b>{w.name}</b><span className="o-dim">{ROLE[w.role].title}</span><span className="o-price"><Cup /> {w.won}</span></li>)}
        </ol>
        {best.length > 5 && <Btn aria-expanded={every} onClick={() => setEvery(!every)}>{every ? 'Show the first five' : `Show all ${best.length}`}</Btn>}
      </section>
      <section>
        <h3 className="o-text">The last ones</h3>
        <ul className="o-awards">{all.slice(0, 10).map(({ w, a }) => <li key={`${w.id} ${a.at}`}><Face look={w.look} /><div><div><b>{w.name}</b>, {awardTime(a.at)}</div><div className="o-dim">{awardText(a)}</div></div></li>)}</ul>
        <p className="o-dim">Everybody’s last ten are kept.</p>
      </section>
    </>
  )
}

/* ---------- Settings ---------- */

const DAYS = [1, 2, 3, 4, 5, 6, 0]
const dayName = (d: number, style: 'short' | 'long'): string => fmtWeekday(new Date(2024, 0, 7 + d), style)
const PRESETS: [string, Hours][] = [['Nine to five', NINE_TO_FIVE], ['Evenings', { days: [0, 1, 2, 3, 4, 5, 6], from: 18 * 60, to: 23 * 60 }], ['Night shift', { days: [1, 2, 3, 4, 5], from: 22 * 60, to: 6 * 60 }], ['Always open', { days: [0, 1, 2, 3, 4, 5, 6], from: 0, to: 1440 }]]

/** A time of day to type, written the way it's chosen in Settings: the browser's own field always follows its language. */
function TimeField({ label, value, bad, onTime }: { label: string; value: number; bad: boolean; onTime: (min: number | null) => void }) {
  const shown = fmtMinutes(value)
  const [text, setText] = useState(shown)
  useEffect(() => setText(shown), [shown])
  const save = () => { if (text === shown) return; const min = parseTime(text); if (min === value % 1440) setText(shown); onTime(min) }
  return (
    <label>{label} <input className="o-field" value={text} aria-invalid={bad} spellCheck={false} autoComplete="off" onChange={(e) => setText(e.target.value)} onBlur={save} onKeyDown={(e) => {
      if (e.key === 'Enter') return save()
      const by = e.key === 'ArrowUp' ? 15 : e.key === 'ArrowDown' ? -15 : 0
      if (!by) return
      e.preventDefault()
      onTime(((parseTime(text) ?? value) + by + 1440) % 1440)
    }} /></label>
  )
}

/** When the studio is open, and how often it pays. */
function Open({ state }: { state: OfficeState }) {
  const now = useNow(20_000)
  const h = state.hours
  const [wrong, setWrong] = useState('')
  const [bad, setBad] = useState<'from' | 'to' | null>(null)
  useEffect(() => { setWrong(''); setBad(null) }, [h.from, h.to])
  const save = (patch: Partial<Hours>) => api.office.change(state.id, { hours: { ...h, ...patch } }).catch(oops)
  const time = (key: 'from' | 'to', min: number | null) => {
    const from = key === 'from' ? min : h.from
    // Midnight ends a day. From midnight to midnight is all of it.
    const to = key === 'to' && min !== null ? min || 1440 : h.to
    const problem = min === null ? `Write a time, such as ${fmtMinutes(9 * 60 + 30)}.` : from === to ? 'It has to close at another time than it opens.' : ''
    setWrong(problem)
    setBad(problem ? key : null)
    if (!problem && from !== null && (from !== h.from || to !== h.to)) void save({ from, to })
  }
  const overnight = h.to < h.from
  const same = (p: Hours) => p.from === h.from && p.to === h.to && [...p.days].sort().join() === [...h.days].sort().join()
  return (
    <>
      <section>
        <h3 className="o-text">Working hours</h3>
        <p role="status"><b>{isWorkTime(state, now) ? 'Open right now.' : 'Closed right now.'}</b> {isWorkTime(state, now) ? 'Whoever has no work is at the office anyway.' : 'Work goes on as always. Whoever has none is at home.'}</p>
        <div className="o-choice" role="group" aria-label="Quick choices">
          {PRESETS.map(([label, p]) => <button key={label} aria-pressed={same(p)} onClick={() => save(p)}>{label}</button>)}
        </div>
        <div className="o-week" role="group" aria-label="Working days">
          {DAYS.map((d) => {
            const on = h.days.includes(d)
            return <button key={d} aria-pressed={on} aria-label={dayName(d, 'long')} onClick={() => (on && h.days.length === 1 ? setWrong('At least one day has to stay.') : (setWrong(''), void save({ days: on ? h.days.filter((x) => x !== d) : [...h.days, d] })))}>{dayName(d, 'short')}</button>
          })}
        </div>
        <div className="o-times">
          <TimeField label="Opens at" value={h.from} bad={bad === 'from'} onTime={(min) => time('from', min)} />
          <TimeField label="Closes at" value={h.to} bad={bad === 'to'} onTime={(min) => time('to', min)} />
        </div>
        {wrong && <p className="o-bad" role="alert">{wrong}</p>}
        <p className="o-dim">{overnight ? 'The shift ends the next morning. ' : ''}The hours decide when people come in and go home. They don’t change anybody’s pay: that runs whenever somebody works, day and night.</p>
      </section>
      <section>
        <h3 className="o-text">Payday</h3>
        <PayEvery state={state} />
        <p className="o-dim">The next one is {paydayText(state, now)}. It pays for the time somebody worked since the last one, and the tokens your conversations used arrive with it.</p>
      </section>
    </>
  )
}

/** All the studios there are, when there's more than one. */
function Studios({ state }: { state: OfficeState }) {
  const list = useApp((s) => s.offices)
  const projects = useApp((s) => s.projects)
  const sessions = useApp((s) => s.sessions)
  const assigned = useApp((s) => s.sessionProjects)
  if (!list || list.offices.length < 2) return null
  const find = projectFinder(projects)
  const newest = [...sessions].sort((a, b) => b.updatedAt - a.updatedAt)
  /** How to get to a studio: the latest conversation that lives there, or else its project. Nothing when neither is left. */
  const way = (id: string): { text: string; title?: string; go: () => void } | null => {
    const s = useApp.getState()
    const session = newest.find((x) => officeOf(list, x.id, find(assigned[x.id], x.cwd)?.id) === id)
    if (session) return { text: 'Go there', title: session.title, go: () => void s.openSession(session.id) }
    const project = projects.find((p) => `p-${p.id}` === id)
    return project ? { text: 'Go there', go: () => { s.openProject(project.id); s.setView('office') } } : null
  }
  return (
    <section>
      <h3 className="o-text">Your studios</h3>
      <ul className="o-studios">
        {[...list.offices].sort((a, b) => b.working - a.working || a.name.localeCompare(b.name)).map((o) => ({ ...o, here: o.id === state.id, way: way(o.id) })).map((o) => (
          <li key={o.id}>
            <button aria-current={o.here ? 'true' : undefined} disabled={o.here || !o.way} onClick={() => o.way?.go()}>
              <Ico name="home" />
              <span><b>{o.name}</b><span className="o-dim">{o.id === MAIN ? 'Shared' : o.id.startsWith('p-') ? 'For a project' : o.way?.title ? `For “${o.way.title}”` : 'For one conversation'}, {o.people} {o.people === 1 ? 'person' : 'people'}{o.working ? `, ${o.working} working` : ''}</span>
                {!o.here && !o.way && <span className="o-dim">No conversation left to open it with</span>}
              </span>
              {(o.here || o.way) && <span className="o-stamp">{o.here ? 'You’re here' : o.way?.text}</span>}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

const IDEAS_HINT: Record<IdeasMode, string> = {
  ask: 'When a request leaves something open, a designer looks at it first and suggests changes with reasons. The work starts after you’ve chosen.',
  auto: 'When a request leaves something open, a designer looks at it first, and what they recommend goes in. You’re still asked about large changes, costs, accounts and anything beyond the request.',
  off: 'Your requests go to the team just as you write them.'
}
/** So many jobs at a level before it's worth saying what one takes. */
const ENOUGH_JOBS = 10

/** How much the team may use, and whether designers have a say first. */
function Work({ state }: { state: OfficeState }) {
  const { choice, most } = state.budget
  const auto = choice === 'auto'
  const save = (patch: Partial<Budget>) => api.office.change(state.id, { budget: { ...state.budget, ...patch } }).catch(oops)
  const level = auto ? state.paced?.level : choice
  const jobs = state.jobs.filter((j) => j.status === 'done' && !j.outreach && j.level === level)
  const quiet = !!level && !LEVEL[level].designers
  const designers = state.workers.some((w) => DESIGNERS.includes(w.role))
  return (
    <section>
      <h3 className="o-text">How the team works</h3>
      <label className="o-label">
        Token use
        <Pick value={choice} aria-describedby="use-hint" onChange={(e) => save({ choice: e.target.value as Budget['choice'] })}>
          <option value="auto">Automatic</option>
          {LEVELS.map((l) => <option key={l} value={l}>{LEVEL[l].name}</option>)}
        </Pick>
      </label>
      {auto && (
        <label className="o-label">
          At most
          <Pick value={most} onChange={(e) => save({ most: e.target.value as Level })}>
            {MOST.map((l) => <option key={l} value={l}>{LEVEL[l].name}</option>)}
          </Pick>
        </label>
      )}
      <div id="use-hint">
        {auto && <p className="o-dim">Goes by how much of your limit is used and how much of its time is gone. The aim: an update of a project within one to two five-hour limits.</p>}
        {auto && <p role="status"><b>{state.paced ? `Automatic: ${LEVEL[state.paced.level].name}.` : 'It chooses with your next message.'}</b> {state.paced?.why}</p>}
        {level && <p className="o-dim">{LEVEL[level].says}{jobs.length >= ENOUGH_JOBS ? ` Your jobs used about ${fmtTokens(jobs.reduce((n, j) => n + j.tokens, 0) / jobs.length)} tokens each here.` : ''}</p>}
      </div>
      <label className="o-label">
        Ideas from designers
        <Pick value={state.ideas} aria-describedby="ideas-hint" onChange={(e) => api.office.change(state.id, { ideas: e.target.value as IdeasMode }).catch(oops)}>
          <option value="ask">Ask me</option>
          <option value="auto">Automatic</option>
          <option value="off">Off</option>
        </Pick>
      </label>
      <p className="o-dim" id="ideas-hint">
        {IDEAS_HINT[state.ideas]}
        {state.ideas === 'off' ? '' : quiet ? ` Not at “${LEVEL[level!].name}”: that level leaves them out.` : !designers ? ' For that, hire a designer, an artist or a writer.' : ''}
      </p>
    </section>
  )
}

const LIFE_HINT: Record<Liveliness, string> = {
  lively: 'People spill things and clean up, watch videos on a break, and celebrate birthdays. All of it stops for a job.',
  calm: 'No spills, and fewer people at a screen on their break.',
  off: 'No spills, videos, birthdays or parcels.'
}
const SEASON_HINT: Record<SeasonChoice, string> = {
  auto: 'The office is decorated for Christmas, Halloween and Easter. It costs nothing, and the decorations make way for furniture.',
  christmas: 'The tree and the lights all year. Presents still go by the calendar: from 1 December to 6 January.',
  halloween: 'Children come to the door for sweets all year. There’s no tree at Christmas, but there are presents: you find them here, under Presents.',
  easter: 'Eggs and branches all year. There’s no tree at Christmas, but there are presents: you find them here, under Presents.',
  none: 'No decorations, no presents and no children at the door. What you’ve been given stays yours.'
}

type StudioTab = 'studio' | 'staff' | 'hours' | 'you' | 'desk' | 'car' | 'presents'
export function StudioPanel({ state }: { state: OfficeState }) {
  const [tab, setTab] = useState<StudioTab>('studio')
  const [name, setName] = useState(state.name)
  const [you, setYou] = useState(state.you)
  const season = useApp((s) => s.settings?.officeSeason ?? 'auto')
  const snow = useApp((s) => s.settings?.officeSnow !== false)
  const [outside, setOut] = useState(outsideOn)
  const toOpen = waitingFor(YOU, state)
  const look = (l: LookSpec) => { setYou(l); api.office.change(state.id, { you: l }).catch(oops) }
  return (
    <>
      <Tabs label="Your studio" value={tab} all={[['studio', 'Studio'], ['staff', goWaits(state) ? 'By itself (!)' : 'By itself'], ['hours', 'Hours'], ['you', 'You'], ['desk', 'Desk'], ['car', 'Car'], ...(tab === 'presents' || hasGifts(YOU, state) ? [['presents', toOpen ? `Presents (${toOpen})` : 'Presents'] as [StudioTab, string]] : [])]} onPick={setTab} />
      <div className="o-scroll" role="tabpanel" key={tab}>
        {tab === 'hours' ? <Open state={state} /> : tab === 'staff' ? <StaffTab state={state} /> : tab === 'presents' ? <YourGiftsTab state={state} /> : tab === 'desk' ? <GearShop state={state} /> : tab === 'car' ? <CarShop state={state} /> : tab === 'you' ? (
          <section>
            <h3 className="o-text">How you look</h3>
            <div className="o-row">
              <Figure look={you} box={[90, 126]} />
              <Btn icon="dice" onClick={() => look(rollLook(dice(Math.floor(Math.random() * 1e9))))}>Surprise me</Btn>
            </div>
            <LookEditor look={you} onChange={look} />
          </section>
        ) : (
          <>
            <section>
              <h3 className="o-text">Studio</h3>
              <label className="o-label">
                Name
                <input className="o-field" value={name} maxLength={24} onChange={(e) => setName(e.target.value)} onBlur={() => { if (name.trim() && name.trim() !== state.name) api.office.change(state.id, { name }).catch(oops); else setName(state.name) }} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
              </label>
              <label className="o-check">
                <input type="checkbox" checked={state.ownDesks} onChange={(e) => api.office.change(state.id, { ownDesks: e.target.checked }).catch(oops)} />
                Workers design their own desk with Claude. Each design costs a few thousand tokens of your plan; without it they roll dice.
              </label>
              <label className="o-label">
                Life in the office
                <Pick value={state.life ?? 'lively'} aria-describedby="life-hint" onChange={(e) => api.office.change(state.id, { life: e.target.value as Liveliness }).catch(oops)}>
                  <option value="lively">Lively</option>
                  <option value="calm">Calm</option>
                  <option value="off">Off</option>
                </Pick>
              </label>
              <p className="o-dim" id="life-hint">{LIFE_HINT[state.life ?? 'lively']}</p>
              <label className="o-label">
                Season, in all your studios
                <Pick value={season} aria-describedby="season-hint" onChange={(e) => api.setSettings({ officeSeason: e.target.value as SeasonChoice }).catch(oops)}>
                  <option value="auto">By the calendar</option>
                  <option value="christmas">Always Christmas</option>
                  <option value="halloween">Always Halloween</option>
                  <option value="easter">Always Easter</option>
                  <option value="none">No seasons</option>
                </Pick>
              </label>
              <p className="o-dim" id="season-hint">{SEASON_HINT[season]}</p>
              <label className="o-check">
                <input type="checkbox" checked={snow} onChange={(e) => api.setSettings({ officeSnow: e.target.checked }).catch(oops)} />
                Snow at Christmas
              </label>
              <label className="o-check">
                <input type="checkbox" checked={outside} onChange={(e) => { setOutside(e.target.checked); setOut(e.target.checked) }} />
                Life outside: people walk by, and firms come to mow the lawn, trim the trees and clear the snow. It costs nothing. Without it, the work still gets done, but you don’t see anybody.
              </label>
            </section>
            <Work state={state} />
            <Studios state={state} />
            <section>
              <h3 className="o-text">Getting about</h3>
              <dl className="o-facts">
                <div><dt>Walk</dt><dd>WASD, arrow keys or a click</dd></div>
                <div><dt>Run</dt><dd>Shift</dd></div>
                <div><dt>Use, talk, pay</dt><dd>E</dd></div>
                <div><dt>Look around</dt><dd>drag, mouse wheel to zoom</dd></div>
              </dl>
              <p className="o-dim">On Auto your character looks after things alone: carries in the tokens, hands out the pay and enjoys the office.</p>
            </section>
            <Sure ask="Close the studio for good? The team, their papers, the furniture and the money are gone. Your conversations stay." yes="Close the studio" onYes={() => api.office.reset(state.id).catch(oops)}>
              {(ask) => <Btn look="bad" onClick={ask}>Close the studio…</Btn>}
            </Sure>
          </>
        )}
      </div>
    </>
  )
}

/* ---------- Opening day ---------- */

const FIRST: RoleId[] = ['programmer', 'artist2d', 'ui', 'tester']

export function Founding({ office }: { office: string }) {
  const [name, setName] = useState('')
  const [seeds, setSeeds] = useState(() => FIRST.map(() => Math.floor(Math.random() * 1e9)))
  const [roles, setRoles] = useState<(RoleId | '')[]>(FIRST)
  const [busy, setBusy] = useState(false)
  const [loan, setLoan] = useState(0)
  // The largest loan is for one more than the three to begin with.
  const places = Math.max(3, loan + 1)
  const team = seeds.slice(0, places).reduce<Candidate[]>((out, seed, i) => [...out, rollCandidate(seed, roles[i] || FIRST[i], out.map((c) => c.name), out.flatMap((c) => c.legend ?? []))], [])
  const open = async () => {
    setBusy(true)
    try {
      await api.office.found(office, name.trim() || 'My studio', loan)
      const { funds, items, start } = await api.office.state(office)
      // The first one is free. The others need money in the safe, which a new conversation doesn't have yet.
      const come = team.filter((_, i) => roles[i])
      const desks = items.filter((i) => i.item === 'desk' && !i.worker).length
      const price = (n: number) => Math.max(0, n - 1) * HIRE_FEE + Math.max(0, n - Math.max(1, desks)) * ITEM.desk.price
      const able = come.filter((_, i) => price(i + 1) <= funds).length
      for (const c of come.slice(0, able)) await api.office.hire(office, c, { model: '', effort: 'default' })
      if (come.length > able) useApp.getState().showToast(`${come.slice(able).map((c) => c.name).join(' and ')} can join once there’s ${amountText(HIRE_FEE)} in the safe for each`, 'info')
      else if (loan && !start) useApp.getState().showToast('The safe had enough from earlier conversations, so nothing was borrowed', 'info')
    } catch (e) {
      oops(e)
      setBusy(false)
    }
  }
  const step = (i: number, by: number) => {
    const all: (RoleId | '')[] = [...ROLES.map((r) => r.id), '']
    setRoles(roles.map((r, k) => (k === i ? all[(all.indexOf(r) + by + all.length) % all.length] : r)))
  }
  const come = team.filter((_, i) => roles[i])
  const count = come.length
  const list = (all: Candidate[]) => all.map((c) => c.name).join(', ').replace(/, ([^,]*)$/, ' and $1')
  return (
    <div className="o-founding">
      <form className="o-card" onSubmit={(e) => { e.preventDefault(); void open() }}>
        <h1 className="o-text big">Open your own studio</h1>
        <p>Hire people who are each good at one thing. Ask for something, and Claude, your manager, splits it between them. You can watch them work, read their thoughts, and tell them what you think.</p>
        <label className="o-label">
          Name of the studio
          <input className="o-field" autoFocus value={name} maxLength={24} placeholder="My studio" onChange={(e) => setName(e.target.value)} />
        </label>
        <h2 className="o-text">Your first team</h2>
        <div className={`o-people ${places > 3 ? 'four' : ''}`}>
          {team.map((c, i) => (
            <div key={i} className={roles[i] ? '' : 'off'}>
              <Btn icon="dice" className="o-tint" aria-label={`Somebody else than ${c.name}`} title="Somebody else" onClick={() => setSeeds(seeds.map((s, k) => (k === i ? Math.floor(Math.random() * 1e9) : s)))} />
              <Figure look={c.look} box={[60, 84]} />
              <b className="o-text">{roles[i] ? c.name : 'Nobody'}</b>
              <Stepper label={`${c.name}’s main skill`} value={roles[i] ? ROLE[roles[i] as RoleId].title : 'Leave free'} onStep={(by) => step(i, by)} />
              <span className="o-dim">{roles[i] ? c.traits.map((t) => TRAITS[t]).join(', ') : ''}</span>
            </div>
          ))}
        </div>
        <p className="o-dim">The studio earns the tokens your conversations use, and pays everybody a salary. The first person joins for free, and each of the others for {amountText(HIRE_FEE)} from the safe. You can hire more people and change everything later.</p>
        <h2 className="o-text">A loan to start with?</h2>
        <LoanChoice offers={FIRST_OFFERS} value={loan} onPick={setLoan} />
        {count > 1 && <p role="status">{count > loan + 1 ? <>If the safe starts empty, <b>{list(come.slice(0, loan + 1))}</b> can start today. {list(come.slice(loan + 1))} can join once there’s enough in it.</> : <>{count === 2 ? 'Both' : `All ${count}`} can start today.</>}</p>}
        <Btn look="go" type="submit" disabled={busy}>{busy ? 'Opening…' : count ? 'Open the studio' : 'Open without a team'}</Btn>
      </form>
    </div>
  )
}

// The office's panels about people: what somebody is doing, thinking and has done, what you think of
// it, and hiring.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  applicantAnswer, askOf, birthdayOf, BUILDINGS, CAR, CLAUDES_SHARE, CLAUDES_THINGS, claudesSpare, claudesWants, fairRate, hireCost, levelOf, MANAGER, modelOf, moodOf, nextWant, NO_MODS, payFor, RATE_MAX, RATE_MIN, reserveOf, rollCandidate, ROLE, ROLES, TRAITS, workspaceOf,
  type Award, type Candidate, type Feedback, type HairStyle, type Hat, type Job, type Live, type LookSpec, type OfficeState, type Outfit, type Own, type RoleId, type Thought, type Trait, type Want, type Worker
} from '../../../shared/office'
import { LEGENDS, type Legend } from '../../../shared/legends'
import { RULE } from '../../../shared/staff'
import { EFFORT_LABEL, type Effort } from '../../../shared/types'
import { fmtAmount, fmtDate, fmtNumber, fmtTime, fmtWeekday } from '../../../shared/format'
import { api } from '../api'
import { drawPiece } from '../office/desk'
import { fill, HIRING, RAISE, type Manner } from '../office/lines'
import { HAIR, HATS, PANTS, SKIN, TOPS } from '../office/people'
import type { OfficeSim } from '../office/sim'
import { amountText } from '../room/safe'
import { useApp } from '../state'
import { fmtDuration } from '../turns'
import { fmtRel } from '../util'
import { Markdown } from './Markdown'
import { HireHelper } from './OfficeHelper'
import { LoanHiring } from './OfficeLoan'
import { GiftsTab, hasGifts, waitingFor } from './OfficeGifts'
import { useOffice } from './officePanels'
import { FormerList, HireHint, StaffNote, StaysPin } from './OfficeStaff'
import { CarStage, Cup, extrasOf, PieceGallery, Tabs } from './OfficeShops'
import { Btn, CarPic, DeskCam, Face, Figure, Ico, levelColor, lookOf, Meter, Pic, Pick, Stepper, Sure, titleOf, tooDear, useNow } from './OfficeUi'

export type PersonTab = 'now' | 'thoughts' | 'jobs' | 'pay' | 'about' | 'presents'

/** The office on screen. */
const here = (): string => useApp.getState().officeId ?? ''

export const oops = (e: unknown): void => useApp.getState().showToast((e as Error).message)
/** "5m ago", or a date without "ago". The day can come first ("17 Dec"), so only fmtRel's own units count. */
export const ago = (t: number): string => {
  const when = fmtRel(t)
  return when === 'now' ? 'just now' : /^\d+[mhd]$/.test(when) ? `${when} ago` : when
}
const clock = (t: number): string => fmtTime(t, true)
const say = (v: number, list: [number, string][]): string => (list.find(([max]) => v < max) ?? list[list.length - 1])[1]
export const nameOf = (id: string, s: OfficeState): string => (id === MANAGER ? 'Claude' : s.workers.find((w) => w.id === id)?.name ?? 'Somebody')

const STATUS: Record<Job['status'], string> = { running: 'Working on it', done: 'Done', failed: 'Failed', stopped: 'Stopped' }

/* ---------- Somebody ---------- */

interface PersonProps {
  id: string
  tab: PersonTab
  state: OfficeState
  live: Live
  doing: string
  sim: OfficeSim
  /** Room for pictures, in CSS pixels. */
  width: number
  onTab: (t: PersonTab) => void
  onJob: (id: string) => void
}

export function PersonPanel(p: PersonProps) {
  const { id, tab, state, onTab } = p
  const w = state.workers.find((x) => x.id === id)
  const boss = id === MANAGER
  const papers = boss ? state.manager.papers : w?.papers ?? 0
  const toGive = waitingFor(id, state)
  const tabs: [PersonTab, string][] = [['now', 'Now'], ['thoughts', 'Thoughts'], ['jobs', 'Jobs'], ['pay', w?.raise ? 'Pay (!)' : 'Pay'], ['about', boss ? 'Things' : 'About'], ...(tab === 'presents' || hasGifts(id, state) ? [['presents', toGive ? `Presents (${toGive})` : 'Presents'] as [PersonTab, string]] : [])]
  const legend = legendOf(w)
  const { open } = useOffice()
  return (
    <>
      <div className="o-id">
        <Face look={lookOf(id, state)} scale={1.5} />
        <div>
          <h2 className="o-text big">{nameOf(id, state)}</h2>
          <div>{boss ? 'Manager. Splits up what you ask for and hands out the jobs' : w && `${titleOf(id, state)}, level ${levelOf(w)}`}</div>
          {legend && <div className="o-legend-title">{legend.title}</div>}
          {w && <div className="o-dim">{w.traits.map((t) => TRAITS[t]).join(', ')}</div>}
          <button className="o-link" onClick={() => open({ kind: 'portfolio', id })}>{boss ? 'What Claude has made' : 'Open the portfolio'}</button>
          {w && <StaysPin w={w} state={state} />}
        </div>
      </div>
      <Tabs label={nameOf(id, state)} value={tab} all={tabs} onPick={onTab} />
      <div className="o-scroll" role="tabpanel">
        {w && <StaffNote w={w} state={state} />}
        {tab === 'now' ? <Now {...p} w={w} /> : tab === 'thoughts' ? <Thoughts id={id} name={nameOf(id, state)} at={p.live.thoughtAt} papers={papers} /> : tab === 'jobs' ? <PersonJobs {...p} /> : tab === 'presents' ? <GiftsTab key={id} state={state} id={id} name={nameOf(id, state)} /> : tab === 'pay' && boss ? <ClaudesPay state={state} /> : tab === 'about' && boss ? <ClaudesThings state={state} /> : tab === 'pay' && w ? <Pay w={w} state={state} /> : w ? <About w={w} state={state} working={p.live.working} /> : null}
      </div>
    </>
  )
}

function Now({ id, state, live, doing, sim, width, onJob, w }: PersonProps & { w: Worker | undefined }) {
  const now = useNow(1000)
  const name = nameOf(id, state)
  const job = state.jobs.find((j) => j.id === live.jobId)
  const last = w ? state.jobs.findLast((j) => j.worker === id) : undefined
  const about = live.working ? job : last
  const mood = w && moodOf(w, state, now)
  return (
    <>
      <DeskCam sim={sim} id={id} width={width} label={`${name}’s desk`} />
      {w && <RaiseTalk w={w} state={state} />}
      <section className="o-now">
        <h3 className="o-text">{live.asking ? 'Waits for your answer' : live.working ? live.label || 'Working' : doing || 'Taking a break'}</h3>
        {live.working ? (
          <p>
            {job ? <button className="o-link" onClick={() => onJob(job.id)}>{job.title}</button> : live.job || (id === MANAGER ? 'Your message' : '')}
            <span className="o-dim"> for {fmtDuration(now - live.since)}{live.tokens ? `, ${fmtAmount(live.tokens)} tokens` : ''}</span>
          </p>
        ) : last ? (
          <p>
            Last job: <button className="o-link" onClick={() => onJob(last.id)}>{last.title}</button>
            <span className="o-dim"> ({STATUS[last.status].toLowerCase()} {ago(last.endedAt ?? last.startedAt)})</span>
          </p>
        ) : (
          <p className="o-dim">{id === MANAGER ? 'Write below, and Claude hands out the jobs.' : 'Hasn’t had a job yet. Claude hands them out by main skill when you ask for something.'}</p>
        )}
        {live.thought && live.working && <blockquote className="o-thought">{live.thought.replace(/[*_`#]/g, '')}</blockquote>}
        {live.working && live.context !== null && (
          <Meter label="Memory" value={live.context * 100} color={levelColor(live.context * 100, 'bad')} title="How much of their context window this job has filled">{Math.round(live.context * 100)}% full</Meter>
        )}
      </section>
      <GiveFeedback key={id} id={id} name={name} job={about} working={live.working} free={!live.working} sim={sim} notes={w?.feedback ?? state.manager.feedback} />
      {w && mood && (
        <section>
          <h3 className="o-text">How {name} feels</h3>
          <Meter label="Hunger" value={w.hunger} color={levelColor(w.hunger, 'bad')}>{say(w.hunger, [[25, 'Full'], [50, 'Fine'], [75, 'Peckish'], [101, 'Starving']])}</Meter>
          <Meter label="Thirst" value={w.thirst} color={levelColor(w.thirst, 'bad')}>{say(w.thirst, [[25, 'Fine'], [55, 'Could drink'], [80, 'Thirsty'], [101, 'Parched']])}</Meter>
          <Meter label="Overwork" value={100 - w.energy} color={levelColor(100 - w.energy, 'bad')}>{say(100 - w.energy, [[25, 'Fresh'], [50, 'Fine'], [75, 'Tired'], [101, 'Overworked']])}</Meter>
          <Meter label="Fun" value={w.fun} color={levelColor(w.fun, 'good')}>{say(w.fun, [[25, 'Bored'], [50, 'So-so'], [75, 'Good'], [101, 'Great']])}</Meter>
          <Meter label="Mood" value={mood.mood} color={levelColor(mood.mood, 'good')}>{say(mood.mood, [[25, 'Miserable'], [45, 'Grumpy'], [65, 'Okay'], [85, 'Happy'], [101, 'Thrilled']])}</Meter>
          {mood.why.length > 0 && <p className="o-dim">{mood.why.join(', ')}</p>}
        </section>
      )}
    </>
  )
}

/* ---------- Pay ---------- */

const STEP = 5000
export const legendOf = (w: { legend?: string } | undefined): Legend | undefined => (w?.legend ? LEGENDS.find((l) => l.id === w.legend) : undefined)
const MODEST: Trait[] = ['quiet', 'minimal', 'plants', 'books']
const PROUD: Trait[] = ['collector', 'joker', 'retro']
/** How somebody talks about money. */
const mannerOf = (p: { traits: Trait[]; legend?: string }): Manner => (p.legend || p.traits.filter((t) => PROUD.includes(t)).length > 1 ? 'arrogant' : p.traits.some((t) => MODEST.includes(t)) ? 'modest' : 'confident')
/** Always the same line for the same talk. */
const lineOf = (list: string[], seed: number, n: number): string => fill(list[Math.abs(Math.floor(seed)) % list.length], { n: amountText(n) })
const withNumber = (list: string[]): string[] => list.filter((l) => l.includes('{n}'))

/** How often payday can be. */
export const EVERY: [number, string][] = [[60_000, 'Every minute'], [2 * 60_000, 'Every 2 minutes'], [5 * 60_000, 'Every 5 minutes'], [10 * 60_000, 'Every 10 minutes'], [15 * 60_000, 'Every 15 minutes'], [30 * 60_000, 'Every half hour'], [3_600_000, 'Every hour'], [4 * 3_600_000, 'Every 4 hours'], [12 * 3_600_000, 'Every 12 hours'], [24 * 3_600_000, 'Every day'], [7 * 24 * 3_600_000, 'Every week']]
export const everyText = (ms: number): string => EVERY.find(([n]) => n === ms)?.[1] ?? `Every ${Math.round(ms / 60_000)} minutes`
/** What an amount per day is on each payday: "347 every 5 minutes". */
export const eachText = (perDay: number, s: Pick<OfficeState, 'payday'>): string => `${amountText(payFor(perDay, s.payday.every))} ${everyText(s.payday.every).toLowerCase()}`

/** An amount per day, by dragging or with the arrow keys. */
function Offer({ value, min, max, onChange, label, marks, state }: { state: OfficeState; value: number; min: number; max: number; onChange: (n: number) => void; label: string; marks?: string }) {
  return (
    <div className="o-bid">
      <div className="o-row spread"><b>{label}</b><b className="o-text">{amountText(value)} a day</b></div>
      <span className="o-dim">For 24 hours in which pay runs. That’s {eachText(value, state)}.</span>
      <div className="o-row">
        <Btn icon="minus" aria-label={`${label}: less`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - STEP))} />
        <input type="range" min={min} max={max} step={STEP} value={value} aria-label={label} aria-valuetext={`${amountText(value)} a day`} onChange={(e) => onChange(Number(e.target.value))} />
        <Btn icon="plus" aria-label={`${label}: more`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + STEP))} />
      </div>
      {marks && <span className="o-dim">{marks}</span>}
    </div>
  )
}

/** They want more, and wait for an answer. It stays a moment with what they said to it. */
function RaiseTalk({ w, state }: { w: Worker; state: OfficeState }) {
  const office = state.id
  const r = w.raise
  const [said, setSaid] = useState<{ text: string; note: string; open: boolean } | null>(null)
  const [offer, setOffer] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => setOffer(null), [r?.wants])
  // A new request: the last talk is history.
  useEffect(() => { if (r && !r.rounds) setSaid(null) }, [r?.at])
  if (!r) return said && <section className="o-talk" role="status"><blockquote className="o-say">{said.text}</blockquote><p>{said.note}</p></section>
  const seed = r.at / 1000 + r.rounds
  const max = r.wants - STEP
  const min = Math.min(max, w.rate + STEP)
  const bid = Math.max(min, Math.min(max, offer ?? Math.round((w.rate + r.wants) / 2 / STEP) * STEP))
  const answer = async (kind: 'accept' | 'refuse' | 'counter') => {
    setBusy(true)
    try {
      const a = await api.office.raise(office, w.id, kind, kind === 'counter' ? bid : undefined)
      const s = kind === 'refuse' ? RAISE.refused : a.answer === 'yes' ? (kind === 'accept' ? RAISE.accepted : RAISE.counterYes) : RAISE.counterNo
      setSaid({
        // Coming down is another way of asking.
        text: a.answer === 'less' ? lineOf(withNumber(RAISE.ask[mannerOf(w)]), seed + 1, a.wants) : lineOf(s, seed, a.rate), open: a.answer === 'less' && kind === 'counter',
        note: kind === 'refuse' ? `${w.name} stays at ${amountText(a.rate)} a day, and isn’t happy about it.` : a.answer === 'yes' ? `${w.name} now gets ${amountText(a.rate)} a day.` : a.answer === 'less' ? `${w.name} comes down to ${amountText(a.wants)} a day.` : `The talk is over. ${w.name} stays at ${amountText(a.rate)} a day.`
      })
    } catch (e) { oops(e) } finally { setBusy(false) }
  }
  return (
    <section className="o-talk" aria-label={`${w.name} asks for a raise`}>
      <h3 className="o-text">{w.name} asks for a raise</h3>
      <blockquote className="o-say">{said?.open ? said.text : lineOf(withNumber(RAISE.ask[r.why === 'awards' ? 'arrogant' : mannerOf(w)]), seed, r.wants)}</blockquote>
      {said?.open && <p role="status">{said.note}</p>}
      <dl className="o-facts">
        <div><dt>Gets now (24 h)</dt><dd>{amountText(w.rate)} a day</dd></div>
        <div><dt>Wants</dt><dd>{amountText(r.wants)} a day</dd></div>
        <div><dt>Fair for this work</dt><dd>{amountText(fairRate(w))} a day</dd></div>
      </dl>
      <p className="o-dim">{r.why === 'awards' ? 'Nobody else has as many awards.' : 'The work has become worth more than the pay.'}</p>
      <Btn look="go" disabled={busy} onClick={() => answer('accept')}>Pay {amountText(r.wants)} a day</Btn>
      {max > w.rate && (
        <>
          <Offer state={state} label="Or offer" value={bid} min={min} max={max} onChange={setOffer} marks={min === max ? 'That’s the only step in between.' : undefined} />
          <Btn disabled={busy} onClick={() => answer('counter')}>Offer {amountText(bid)} a day</Btn>
        </>
      )}
      <Btn look="bad" disabled={busy} onClick={() => answer('refuse')}>Say no</Btn>
      {state.staff.raises === 'off' && <Btn disabled={busy} title="Pay this, and decide fair raises by themselves from now on. You can change it under Studio, By itself." onClick={() => void answer('accept').then(() => api.office.staff(office, 'rules', { raises: 'auto' })).catch(oops)}>Pay it, and always do this</Btn>}
    </section>
  )
}

/** What they're saving for. */
function WantPic({ w, want }: { w: Own; want: Want }) {
  if (want.kind === 'piece') return <Pic img={drawPiece(want.piece, workspaceOf({ wish: { ...w.wish, ...want.look, ...(want.look?.toys && { toys: want.look.toys.slice(-1) }) }, bought: [...w.bought, want.piece] }))} box={[92, 56]} />
  return <CarPic car={want.kind === 'car' ? { ...w.car, kind: CAR[want.model].kind, model: want.model, color: want.color ?? w.car.color, extra: 'none', mods: NO_MODS } : { ...w.car, mods: { ...(w.car.mods ?? NO_MODS), ...want.mods } }} box={[92, 60]} />
}

/** What somebody saves for, and how far they are. `spare`: the savings without what they keep back. */
function Saving({ w, want, spare, enough }: { w: Own; want: Want; spare: number; enough: string }) {
  return (
    <div className="o-want">
      <WantPic w={w} want={want} />
      <div>
        <b>{want.name[0].toUpperCase() + want.name.slice(1)}</b>
        <Meter label="Saved" value={(spare / want.price) * 100} color="#e0a83c">{amountText(Math.min(spare, want.price))} of {amountText(want.price)}</Meter>
        <span className="o-dim">{spare >= want.price ? enough : `${amountText(want.price - spare)} to go.`}</span>
      </div>
    </div>
  )
}

/** What Claude earns, and what Claude saves for. */
function ClaudesPay({ state }: { state: OfficeState }) {
  const m = state.manager
  const { next, car, settled } = claudesWants(m)
  const spare = claudesSpare(m)
  const set = (rate: number | null) => api.office.claudesPay(state.id, rate).catch(oops)
  return (
    <>
      <section>
        <h3 className="o-text">Pay</h3>
        <Stepper label="Salary per day (24 h)" value={amountText(m.rate)} onStep={(by) => { const to = Math.max(RATE_MIN, Math.min(RATE_MAX, m.rate + by * 20_000)); if (to !== m.rate) void set(to) }} />
        {m.pay === null ? <p className="o-dim">It grows a little with every message to Claude, until you set it yourself.</p> : <p className="o-dim">You set this. <button className="o-link" onClick={() => void set(null)}>Let it grow with the work again</button></p>}
        <dl className="o-facts">
          <div><dt>On each payday</dt><dd>{eachText(m.rate, state)}</dd></div>
          <div><dt>Earned since payday</dt><dd>{amountText(m.owed)}</dd></div>
          <div><dt>Paid so far</dt><dd>{amountText(m.paid)}</dd></div>
        </dl>
      </section>
      <section>
        <h3 className="o-text">Saving for</h3>
        <p className="o-dim">Claude puts aside {CLAUDES_SHARE * 100}% of the pay and has {amountText(m.savings)} saved. {amountText(m.savings - spare)} of it always stays there.</p>
        {next ? <Saving w={m} want={next} spare={spare} enough="Claude has enough, and takes a few days to think it over." /> : <p>Nothing small left to wish for.</p>}
      </section>
      {car && (
        <section>
          <h3 className="o-text">One day</h3>
          <Saving w={m} want={car} spare={spare} enough={settled ? 'Claude has enough. A new car needs a lot of thought.' : 'First the desk has to be complete.'} />
        </section>
      )}
    </>
  )
}

/** Everything Claude has. */
function ClaudesThings({ state }: { state: OfficeState }) {
  const m = state.manager
  const extras = extrasOf(m.car)
  const shelf = CLAUDES_THINGS.filter((t) => m.shelf.includes(t.id))
  return (
    <>
      <section>
        <h3 className="o-text">The desk</h3>
        <p>Claude chooses everything for it and pays for it, one piece at a time.{m.kept.some((k) => k !== 'car') ? ' What you bought before stays.' : ''}</p>
        <PieceGallery own={m} />
      </section>
      {shelf.length > 0 && (
        <section>
          <h3 className="o-text">On the shelf</h3>
          <p className="o-dim">What had to make room for something newer.</p>
          <ul className="o-pieces">{shelf.map((t) => <li key={t.id}><Pic img={drawPiece(t.piece, { ...m.wish, ...t.look })} box={[92, 56]} /><span>{t.name.replace(/^an? /, '').replace(/^./, (c) => c.toUpperCase())}</span></li>)}</ul>
        </section>
      )}
      <section>
        <h3 className="o-text">The car</h3>
        <CarStage car={m.car} night={false} />
        <p><b>{modelOf(m.car).name}</b>{extras.length ? ` with ${extras.join(', ')}` : ''}</p>
        {modelOf(m.car).note && <p className="o-dim">{modelOf(m.car).note}</p>}
      </section>
      {m.garage.length > 0 && (
        <section>
          <h3 className="o-text">In the garage</h3>
          <ul className="o-pieces">{m.garage.map((c, i) => <li key={i}><CarPic car={c} box={[92, 60]} /><span>{modelOf(c).name}</span></li>)}</ul>
        </section>
      )}
    </>
  )
}

export const awardText = (a: Award): string => [`${fmtNumber(a.changes)} ${a.changes === 1 ? 'line' : 'lines'}`, a.applause ? `${a.applause} × applause` : '', `${fmtAmount(a.tokens)} tokens`].filter(Boolean).join(', ')
export const awardTime = (at: number): string => `${fmtDate(at, { weekday: 'short' })}, ${fmtTime(at)}`

function Pay({ w, state }: { w: Worker; state: OfficeState }) {
  const fair = fairRate(w)
  const next = nextWant(w)
  const off = Math.round((w.rate / fair - 1) * 100)
  return (
    <>
      <RaiseTalk w={w} state={state} />
      <section>
        <h3 className="o-text">Pay</h3>
        <div className="o-rate">
          <div><span className="o-dim">Salary per day (24 h)</span><b className="o-text big">{amountText(w.rate)}</b></div>
          <div><span className="o-dim">Fair for them</span><b className="o-text big">{amountText(fair)}</b></div>
        </div>
        <div className="o-scale" role="img" aria-label={`On the scale from ${amountText(RATE_MIN)} to ${amountText(RATE_MAX)}: gets ${amountText(w.rate)}, fair would be ${amountText(fair)}`}>
          <i style={{ left: `${rateAt(fair)}%` }} className="fair" /><i style={{ left: `${rateAt(w.rate)}%` }} />
        </div>
        <p className={off <= -15 ? 'o-bad' : 'o-dim'}>{off <= -15 ? `${-off}% below what’s fair. ${w.name} notices, and may ask for a raise.` : off < -3 ? `${-off}% below what’s fair, and fine for now.` : off > 3 ? `${off}% above what’s fair. ${w.name} is lucky with you.` : 'That’s fair.'}</p>
        <p className="o-dim">Fair depends on level, finished jobs, and how many kinds of work they know. Applause raises it, failed jobs and criticism lower it.</p>
        <dl className="o-facts">
          <div><dt>On each payday</dt><dd>{eachText(w.rate, state)}</dd></div>
          <div><dt>Earned since payday</dt><dd>{amountText(w.owed)}</dd></div>
          <div><dt>Paid so far</dt><dd>{amountText(w.paid)}</dd></div>
        </dl>
        <p className="o-dim">It’s the same at any hour, with work or without.</p>
      </section>
      <section>
        <h3 className="o-text">Savings</h3>
        {next ? <Saving w={w} want={next} spare={Math.max(0, w.savings - reserveOf(w))} enough={`${w.name} can buy it on the next payday.`} /> : <p>{amountText(w.savings)} saved, and nothing left to wish for.</p>}
      </section>
      <section>
        <h3 className="o-text">Employee of the hour{w.won ? `, ${w.won} ${w.won === 1 ? 'time' : 'times'}` : ''}</h3>
        {w.awards.length ? <ul className="o-awards">{[...w.awards].sort((a, b) => b.at - a.at).map((a) => <li key={a.at}><Cup /><div><div>{awardTime(a.at)}</div><div className="o-dim">{awardText(a)}</div></div></li>)}</ul> : <p className="o-dim">Not yet. It goes to whoever got the most done for the tokens, once an hour.</p>}
      </section>
    </>
  )
}
const rateAt = (n: number): number => Math.max(0, Math.min(100, ((n - RATE_MIN) / (RATE_MAX - RATE_MIN)) * 100))

const REACHED = (f: Feedback, name: string): string =>
  ({ waiting: `${name} hears it at the next step`, now: `${name} has heard it`, redo: `Sent back to ${name}`, next: `${name} gets it with the next job` })[f.reached]

/** `working`: on this very job. `free`: on none at all, so it can be picked up again. */
function GiveFeedback({ id, name, job, working, free, sim, notes }: { id: string; name: string; job: Job | undefined; working: boolean; free: boolean; sim: OfficeSim; notes: Feedback[] }) {
  const [text, setText] = useState('')
  const [empty, setEmpty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [redo, setRedo] = useState(true)
  const field = useRef<HTMLTextAreaElement>(null)
  const known = useApp((s) => !!job && s.sessions.some((x) => x.id === job.sessionId))
  const canRedo = free && !!job?.agentId && known
  const give = async (kind: Feedback['kind']) => {
    const words = text.trim()
    if (kind === 'criticism' && !words) {
      setEmpty(true)
      field.current?.focus()
      return
    }
    setBusy(true)
    try {
      const again = kind === 'criticism' && canRedo && redo
      await api.office.feedback(here(), id, kind, words, working ? null : job?.id ?? null, again)
      sim.cheer(id, kind)
      setText('')
      if (again) {
        const s = useApp.getState()
        const status = s.runtimes[job!.sessionId]?.status
        await s.send(`About “${job!.title}” by ${name}: ${words}\n\nSend this back to ${name} to fix now.`, [], { sessionId: job!.sessionId, interject: status === 'running' || status === 'waiting', office: true }).catch(() => {})
      }
    } catch (e) {
      oops(e)
    } finally {
      setBusy(false)
    }
  }
  const recent = notes.slice(-3).reverse()
  return (
    <section>
      <h3 className="o-text">What do you think?</h3>
      <textarea
        ref={field}
        className="o-field"
        rows={2}
        value={text}
        aria-label={`Tell ${name}`}
        placeholder={job ? `Tell ${name} about “${job.title}”` : `Tell ${name} something`}
        onChange={(e) => { setText(e.target.value); setEmpty(false) }}
      />
      {empty && <p className="o-bad" role="alert">Say what should be better, so {name} knows how to improve.</p>}
      <div className="o-row">
        <Btn look="go" icon="thumb" disabled={busy} title="You’re on the right track: carry on like this" onClick={() => give('applause')}>Applaud</Btn>
        <Btn look="bad" icon="storm" disabled={busy} title="This has to change" onClick={() => give('criticism')}>Criticise</Btn>
      </div>
      {canRedo && (
        <label className="o-check">
          <input type="checkbox" checked={redo} onChange={(e) => setRedo(e.target.checked)} /> When I criticise, have {name} fix it right away
        </label>
      )}
      {recent.length > 0 ? (
        <ul className="o-notes">
          {recent.map((f) => <Note key={f.id} f={f} name={name} />)}
        </ul>
      ) : (
        <p className="o-dim">{name} remembers what you say, and works that way from then on.</p>
      )}
    </section>
  )
}

function Note({ f, name, onForget }: { f: Feedback; name: string; onForget?: () => void }) {
  return (
    <li className={f.kind}>
      <Ico name={f.kind === 'applause' ? 'thumb' : 'storm'} scale={0.75} />
      <div>
        <div>{f.text ? `“${f.text}”` : 'On the right track'}</div>
        <div className="o-dim">{[f.job, ago(f.at), REACHED(f, name)].filter(Boolean).join(', ')}</div>
      </div>
      {onForget && <Btn icon="close" aria-label="Take it back" title={`Take it back: ${name} won’t be told again`} onClick={onForget} />}
    </li>
  )
}

/* ---------- Their papers ---------- */

const SHOW = 25

/** One sheet: what they thought, and what they did next. */
export function Paper({ t, children }: { t: Thought; children?: ReactNode }) {
  return (
    <article className="o-paper">
      <time>{clock(t.at)}</time>
      {children}
      <Markdown text={t.text} />
      {t.then && <p className="o-then"><Ico name="right" /> {t.then}</p>}
    </article>
  )
}

/** Everything somebody thought, by job, with what they did next. */
function Thoughts({ id, name, at, papers }: { id: string; name: string; at: number; papers: number }) {
  const [list, setList] = useState<Thought[] | null>(null)
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const [more, setMore] = useState<Record<string, number>>({})
  const { open: show } = useOffice()
  useEffect(() => {
    let on = true
    const t = setTimeout(() => api.office.thoughts(here(), id).then((l) => on && setList(l)).catch(oops), list ? 400 : 0)
    return () => { on = false; clearTimeout(t) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, at])
  // Newest first, like the pile on the desk
  const groups = useMemo(() => {
    const out: { key: string; job: string; list: Thought[] }[] = []
    for (const t of [...(list ?? [])].reverse()) {
      const g = out.find((x) => x.key === t.jobId)
      if (g) g.list.push(t)
      else out.push({ key: t.jobId, job: t.job, list: [t] })
    }
    return out
  }, [list])
  if (!list) return <p className="o-dim">Picking up the papers…</p>
  if (!list.length) return <p className="o-dim">Nothing written down yet. While {name} thinks, the papers pile up here.</p>
  return (
    <>
      <div className="o-row spread">
        <span className="o-dim">{list.length === 1 ? 'One thought' : `${list.length} thoughts, newest first`}</span>
        {papers > 0 && <Btn icon="papers" title="Puts them in the drawer with everybody’s notes. They stay in this report" onClick={() => api.office.papers(here(), id).catch(oops)}>Tidy the pile</Btn>}
        <Btn onClick={() => show({ kind: 'notes' })}>Everybody’s notes</Btn>
      </div>
      {groups.map((g, i) => {
        const on = open[g.key] ?? i === 0
        const n = more[g.key] ?? SHOW
        return (
          <section key={g.key} className="o-pile">
            <button className="o-pile-head" aria-expanded={on} onClick={() => setOpen({ ...open, [g.key]: !on })}>
              <Ico name={on ? 'minus' : 'plus'} />
              <span className="o-text">{g.job}</span>
              <span className="o-dim">{g.list.length}, {ago(g.list[0].at)}</span>
            </button>
            {on && g.list.slice(0, n).map((t, k) => <Paper key={`${t.at} ${k}`} t={t} />)}
            {on && g.list.length > n && <Btn onClick={() => setMore({ ...more, [g.key]: n + SHOW })}>Show {Math.min(SHOW, g.list.length - n)} older</Btn>}
          </section>
        )
      })}
    </>
  )
}

/* ---------- Jobs ---------- */

function PersonJobs({ id, state, onJob }: PersonProps) {
  const running = useApp((s) => s.runtimes)
  if (id === MANAGER) {
    const busy = Object.values(running).filter((r) => ['starting', 'running', 'waiting'].includes(r.status))
    return (
      <>
        <p>{busy.length ? `Looking after ${busy.length} ${busy.length === 1 ? 'conversation' : 'conversations'} right now.` : 'Nothing on the desk right now.'}</p>
        <p className="o-dim">{fmtAmount(state.manager.tokens)} tokens and {state.manager.jobs} {state.manager.jobs === 1 ? 'message' : 'messages'} so far. The jobs Claude handed out are on the job board.</p>
        <JobList jobs={state.jobs} state={state} onJob={onJob} />
      </>
    )
  }
  return <JobList jobs={state.jobs.filter((j) => j.worker === id)} state={state} onJob={onJob} />
}

/** Newest first; `jobs` has them last. */
/** The job opened last: back in its list, the keyboard goes on there (see useHome in modal.ts). */
let opened = ''
export function JobList({ jobs, state, onJob, most = 80 }: { jobs: Job[]; state: OfficeState; onJob: (id: string) => void; most?: number }) {
  const [home] = useState(opened)
  useEffect(() => { opened = '' }, [])
  if (!jobs.length) return <p className="o-dim">No jobs yet.</p>
  return (
    <ul className="o-jobs">
      {[...jobs].reverse().slice(0, most).map((j) => (
        <li key={j.id}>
          <button data-home={j.id === home ? '' : undefined} onClick={() => { opened = j.id; onJob(j.id) }}>
            <Face look={lookOf(j.worker, state)} />
            <span className="o-job">
              <b>{j.title}</b>
              <span className="o-dim">{j.who}, {j.status === 'running' ? `for ${fmtDuration(Date.now() - j.startedAt)}` : ago(j.endedAt ?? j.startedAt)}, {fmtAmount(j.tokens)} tokens</span>
            </span>
            <span className={`o-stamp ${j.status}`}>{j.verdict === 'applause' ? 'Applauded' : STATUS[j.status]}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

/** One job from start to finish. */
export function JobPanel({ id, state, live, sim, onPerson }: { id: string; state: OfficeState; live: Record<string, Live>; sim: OfficeSim; onPerson: (id: string) => void }) {
  const short = state.jobs.find((j) => j.id === id)
  const [full, setFull] = useState<Job | null>(null)
  useEffect(() => {
    api.office.job(state.id, id).then(setFull).catch(oops)
  }, [id, short?.status])
  const known = useApp((s) => !!short && s.sessions.some((x) => x.id === short.sessionId))
  const j = short && { ...full, ...short, brief: full?.brief ?? '', report: full?.report ?? short.report }
  if (!j) return <p className="o-dim o-scroll">This job isn’t in the books any more.</p>
  const w = state.workers.find((x) => x.id === j.worker)
  const l = live[j.worker]
  const working = !!l?.working && l.jobId === j.id
  return (
    <div className="o-scroll">
      <h2 className="o-text big">{j.title}</h2>
      <p>
        {w ? <button className="o-link" onClick={() => onPerson(j.worker)}>{j.who}</button> : j.who}, <span className={`o-stamp ${j.status}`}>{STATUS[j.status]}</span>
      </p>
      <dl className="o-facts">
        <dt>Started</dt><dd>{fmtWeekday(j.startedAt, 'short')} {fmtTime(j.startedAt)}{j.rounds > 1 ? `, picked up ${j.rounds} times` : ''}</dd>
        <dt>{j.endedAt ? 'Took' : 'At it for'}</dt><dd>{fmtDuration((j.endedAt ?? Date.now()) - j.startedAt)}</dd>
        <dt>Wages</dt><dd>{fmtAmount(j.tokens)} tokens</dd>
        <dt>Steps</dt><dd>{j.tools}{j.errors ? `, ${j.errors} went wrong` : ''}</dd>
      </dl>
      {known && <Btn icon="chat" onClick={() => { useApp.getState().setView('chat'); void useApp.getState().openSession(j.sessionId) }}>Open the conversation</Btn>}
      {j.files.length > 0 && (
        <section>
          <h3 className="o-text">Files</h3>
          <ul className="o-files">
            {j.files.map((f) => (
              <li key={f.path} title={f.path}>
                <span>{f.path.split(/[\\/]/).pop()}</span>
                <span className="add">+{f.added}</span>
                <span className="del">−{f.removed}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {j.report && (
        <section>
          <h3 className="o-text">Report</h3>
          <div className="o-paper"><Markdown text={j.report} /></div>
        </section>
      )}
      {j.brief && (
        <details className="o-details">
          <summary className="o-text">What {j.who} was asked to do</summary>
          <div className="o-paper"><Markdown text={j.brief} /></div>
        </details>
      )}
      {w && <GiveFeedback key={id} id={w.id} name={w.name} job={short} working={working} free={!l?.working} sim={sim} notes={w.feedback.filter((f) => f.jobId === j.id)} />}
    </div>
  )
}

/* ---------- Their contract ---------- */

function ModelAndEffort({ model, effort, onChange }: { model: string; effort: Effort; onChange: (p: { model?: string; effort?: Effort }) => void }) {
  const models = useApp((s) => s.models)
  const m = models.find((x) => x.value === model)
  const efforts = (m?.efforts?.length ? m.efforts : ['low', 'medium', 'high', 'xhigh', 'max']) as Effort[]
  return (
    <>
      <label className="o-label">
        Model
        <Pick value={model} onChange={(e) => onChange({ model: e.target.value })}>
          <option value="">Same as the message box</option>
          {models.filter((x) => x.value !== 'default').map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
          {model && !m && <option value={model}>{model}</option>}
        </Pick>
      </label>
      <label className="o-label">
        Effort
        <Pick value={effort} onChange={(e) => onChange({ effort: e.target.value as Effort })}>
          <option value="default">Same as the message box</option>
          {efforts.map((x) => <option key={x} value={x}>{EFFORT_LABEL[x]}</option>)}
        </Pick>
      </label>
    </>
  )
}

function About({ w, state, working }: { w: Worker; state: OfficeState; working: boolean }) {
  const [name, setName] = useState(w.name)
  const [looks, setLooks] = useState(false)
  useEffect(() => setName(w.name), [w.name])
  const change = (patch: Parameters<typeof api.office.worker>[2]) => api.office.worker(state.id, w.id, patch).catch(oops)
  const facts: [string, string][] = [
    ['Jobs', `${w.jobs} done${w.failed ? `, ${w.failed} failed` : ''}`],
    ['Files', `${w.files} changed, +${fmtNumber(w.added)} −${fmtNumber(w.removed)} lines`],
    ['Steps', `${fmtNumber(w.tools)}${w.errors ? `, ${w.errors} went wrong` : ''}`],
    ['Thoughts', fmtNumber(w.thoughts)],
    ['At work', w.workMs ? fmtDuration(w.workMs) : 'not yet'],
    ['Used', `${fmtAmount(w.tokens)} tokens`],
    ['Hired', fmtDate(w.hiredAt, { month: 'long', year: true })],
    ['Birthday', fmtDate(new Date(`2028-${birthdayOf(w.id)}T12:00`).getTime(), { month: 'long' })]
  ]
  const legend = legendOf(w)
  const extras = extrasOf(w.car)
  return (
    <>
      {legend && <LegendCard legend={legend} />}
      <section>
        <h3 className="o-text">Contract</h3>
        <label className="o-label">
          Name
          <input className="o-field" value={name} maxLength={16} onChange={(e) => setName(e.target.value)} onBlur={() => { if (name.trim() && name.trim() !== w.name) void change({ name }); else setName(w.name) }} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
        </label>
        <label className="o-label">
          Main skill
          <Pick value={w.role} onChange={(e) => change({ role: e.target.value as RoleId })}>
            {ROLES.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}
          </Pick>
        </label>
        <p className="o-dim">Gets the jobs about {ROLE[w.role].skill}.</p>
        <ModelAndEffort model={w.model} effort={w.effort} onChange={(p) => change({ ...p, ...(p.model !== undefined ? { effort: 'default' as Effort } : {}) })} />
        <p className="o-dim">Changes count from the next job on.</p>
      </section>
      <section>
        <h3 className="o-text">The desk</h3>
        <p>
          {w.ownDesign ? `${w.name} designed this desk` : `${w.name} picked this desk`}, and pays for it piece by piece from their wages.
        </p>
        <PieceGallery own={w} />
      </section>
      <section>
        <h3 className="o-text">The car</h3>
        <CarStage car={w.car} night={false} />
        <p><b>{modelOf(w.car).name}</b>{extras.length ? ` with ${extras.join(', ')}` : ''}</p>
        {modelOf(w.car).note && <p className="o-dim">{modelOf(w.car).note}</p>}
      </section>
      <section>
        <h3 className="o-text">So far</h3>
        <dl className="o-facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      </section>
      <section>
        <h3 className="o-text">What {w.name} knows from you</h3>
        {w.feedback.length ? (
          <ul className="o-notes">{[...w.feedback].reverse().map((f) => <Note key={f.id} f={f} name={w.name} onForget={() => api.office.forget(state.id, w.id, f.id).catch(oops)} />)}</ul>
        ) : (
          <p className="o-dim">Nothing yet. Applaud or criticise what they do.</p>
        )}
      </section>
      <section>
        <h3 className="o-text">Looks</h3>
        <div className="o-row">
          <Figure look={w.look} box={[60, 84]} />
          <Btn onClick={() => setLooks(!looks)} aria-expanded={looks}>{looks ? 'Done' : 'Change'}</Btn>
        </div>
        {looks && <LookEditor look={w.look} onChange={(look) => change({ look })} />}
      </section>
      <Sure ask={`Let ${w.name} go? You can ask them back for ${RULE.formerDays} days, under Hire.`} yes={`Let ${w.name} go`} onYes={() => api.office.letGo(state.id, w.id).catch(oops)} disabled={working}>
        {(ask) => <Btn look="bad" disabled={working} title={working ? `${w.name} is in the middle of a job` : undefined} onClick={ask}>Let {w.name} go…</Btn>}
      </Sure>
      {state.workers.length === 1 && <p className="o-dim">{w.name} is the only one here. Without a team, Claude does the work alone.</p>}
    </>
  )
}

const STYLES: [HairStyle, string][] = [['short', 'Short'], ['long', 'Long'], ['bun', 'Bun'], ['curly', 'Curly'], ['spiky', 'Spiky'], ['bald', 'None'], ['ponytail', 'Ponytail'], ['bob', 'Bob']]
const OUTFITS: [Outfit, string][] = [['overalls', 'Overalls'], ['tee', 'T-shirt'], ['hoodie', 'Hoodie'], ['blazer', 'Blazer'], ['dress', 'Dress'], ['stripes', 'Stripes']]
const HAT: [Hat, string][] = [['none', 'None'], ['straw', 'Straw hat'], ['cap', 'Cap'], ['beanie', 'Beanie'], ['beret', 'Beret']]

/** Hair, clothes and so on, one step at a time. */
export function LookEditor({ look, onChange }: { look: LookSpec; onChange: (l: LookSpec) => void }) {
  const cycle = (n: number, by: number, of: number) => (n + by + of) % of
  const list = <T extends string>(label: string, key: keyof LookSpec, all: [T, string][]) => {
    const i = Math.max(0, all.findIndex(([v]) => v === look[key]))
    return <Stepper key={key} label={label} value={all[i][1]} onStep={(by) => onChange({ ...look, [key]: all[cycle(i, by, all.length)][0] })} />
  }
  const color = (label: string, key: 'hair' | 'skin' | 'top' | 'pants' | 'hatColor', all: string[]) => (
    <Stepper key={key} label={label} value={<span className="o-color" style={{ background: all[look[key] % all.length].split(' ')[0] }} aria-label={`${(look[key] % all.length) + 1} of ${all.length}`} />} onStep={(by) => onChange({ ...look, [key]: cycle(look[key], by, all.length) })} />
  )
  return (
    <div className="o-looks">
      {color('Skin', 'skin', SKIN)}
      {list('Hair', 'style', STYLES)}
      {look.style !== 'bald' && color('Hair colour', 'hair', HAIR)}
      {list('Clothes', 'outfit', OUTFITS)}
      {color('Top', 'top', TOPS)}
      {color('Trousers', 'pants', PANTS)}
      {list('Hat', 'hat', HAT)}
      {look.hat !== 'none' && color('Hat colour', 'hatColor', HATS)}
      <Stepper label="Glasses" value={look.glasses ? 'Yes' : 'No'} onStep={() => onChange({ ...look, glasses: !look.glasses })} />
      <Stepper label="Beard" value={look.beard ? 'Yes' : 'No'} onStep={() => onChange({ ...look, beard: !look.beard })} />
    </div>
  )
}

/* ---------- Hiring ---------- */

/** Somebody everybody has heard of. */
function LegendCard({ legend, hello }: { legend: Legend; hello?: boolean }) {
  return (
    <section className="o-legend" aria-label={`${legend.name}, a legend`}>
      <b className="o-text">{legend.title}</b>
      <p>{legend.bio}</p>
      {hello && <blockquote className="o-say">{legend.hello}</blockquote>}
    </section>
  )
}

/** Where the talk with an applicant is. */
interface Talk { wants: number; offer: number; said: string; note: string; gone: boolean }

export function HirePanel({ state, first, onHired, onShop }: { state: OfficeState; first?: RoleId; onHired: (id: string) => void; onShop: () => void }) {
  const missing = ROLES.find((r) => !state.workers.some((w) => w.role === r.id))?.id ?? 'programmer'
  const [role, setRole] = useState<RoleId>(first ?? missing)
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e9))
  const [which, setWhich] = useState(0)
  const [name, setName] = useState<string | null>(null)
  const [terms, setTerms] = useState<{ model: string; effort: Effort }>({ model: '', effort: 'default' })
  const [talks, setTalks] = useState<Record<number, Talk>>({})
  const [busy, setBusy] = useState(false)
  const names = state.workers.map((w) => w.name).join()
  // Legends only come once.
  const known = (state.legends ?? []).join()
  const candidates = useMemo<Candidate[]>(() => {
    const out: Candidate[] = []
    for (let i = 0; i < 3; i++) out.push(rollCandidate(seed + i * 7919 + ROLES.findIndex((r) => r.id === role) * 104729, role, [...names.split(','), ...out.map((c) => c.name)], [...known.split(','), ...out.flatMap((c) => c.legend ?? [])]))
    return out
  }, [seed, role, names, known])
  const c = candidates[which]
  const legend = legendOf(c)
  const b = BUILDINGS[state.tier]
  const full = state.workers.length >= b.staff
  const desk = state.items.some((i) => i.item === 'desk' && !i.worker)
  const cost = hireCost(state)
  const price = cost.fee + cost.desk
  // Whoever comes first can go on debt.
  const dear = tooDear(state, price, !state.workers.length)
  const ask = askOf(c)
  const talk = talks[c.seed] ?? { wants: ask, offer: ask, said: lineOf(withNumber(HIRING.ask[mannerOf(c)]), c.seed, ask), note: '', gone: false }
  const put = (patch: Partial<Talk>) => setTalks({ ...talks, [c.seed]: { ...talk, ...patch } })
  const others = (n: number) => { setSeed(Math.floor(Math.random() * 1e9)); setWhich(n); setName(null) }
  const offer = async () => {
    const a = applicantAnswer(c, talk.offer)
    if (a.answer === 'no') return put({ gone: true, said: lineOf(HIRING.counterNo, c.seed, talk.offer), note: `${c.name} has left. Ask somebody else.` })
    if (a.answer === 'less') return put({ wants: a.wants, offer: a.wants, said: lineOf(withNumber(HIRING.ask[mannerOf(c)]), c.seed + 1, a.wants), note: `${amountText(talk.offer)} is too little, but ${c.name} would come for ${amountText(a.wants)}.` })
    setBusy(true)
    try {
      const id = await api.office.hire(state.id, { ...c, name: name?.trim() || c.name }, { ...terms, pay: talk.offer })
      others(0)
      onHired(id)
    } catch (e) {
      oops(e)
    } finally {
      setBusy(false)
    }
  }
  if (full) {
    return (
      <div className="o-scroll">
        <p>The {b.name.toLowerCase()} is full: it has room for {b.staff} people.{state.tier < BUILDINGS.length - 1 ? ' Move to a bigger building to hire more.' : ' There’s no bigger one, so somebody would have to go first.'}</p>
        {state.tier < BUILDINGS.length - 1 && <Btn icon="home" onClick={onShop}>Look at bigger buildings</Btn>}
        <FormerList state={state} />
        {state.founded > 0 && <HireHelper state={state} />}
      </div>
    )
  }
  return (
    <div className="o-scroll">
      <HireHint state={state} onRole={(r) => { setRole(r); setWhich(0); setName(null) }} />
      <LoanHiring state={state} />
      {!state.hired && <p className="o-gift"><Ico name="hire" /> <span><b>Your first hire is free</b>, and so is their desk. You only pay the salary.</span></p>}
      <section>
        <h3 className="o-text">Main skill</h3>
        <div className="o-roles">
          {ROLES.map((r) => (
            <button key={r.id} aria-pressed={r.id === role} aria-label={state.workers.some((w) => w.role === r.id) ? `${r.title}, on the team already` : undefined} onClick={() => { setRole(r.id); setWhich(0); setName(null) }}>
              {r.title}
              {state.workers.some((w) => w.role === r.id) && <Ico name="check" scale={0.75} />}
            </button>
          ))}
        </div>
        <p className="o-dim">Gets every job about {ROLE[role].skill}.</p>
      </section>
      <section>
        <div className="o-row spread">
          <h3 className="o-text">Who applied</h3>
          <Btn icon="dice" onClick={() => others(0)}>Others</Btn>
        </div>
        <div className="o-people">
          {candidates.map((x, i) => {
            const t = talks[x.seed]
            return (
              <button key={x.seed} aria-pressed={i === which} className={`${x.legend ? 'legend' : ''} ${t?.gone ? 'off' : ''}`} onClick={() => { setWhich(i); setName(null) }}>
                {x.legend && <span className="o-badge">Legend</span>}
                <Figure look={x.look} box={[60, 84]} />
                {/* A long word is too wide in the pixel letters. */}
                {x.name.split(' ').some((p) => p.length > 9) ? <b style={{ maxWidth: '100%', fontSize: 14, lineHeight: '20px', overflowWrap: 'anywhere' }}>{x.name}</b> : <b className="o-text">{x.name}</b>}
                <span className="o-dim">{t?.gone ? 'Has left' : x.traits.map((tr) => TRAITS[tr]).join(', ')}</span>
                {!t?.gone && <span className="o-price">{amountText(t?.wants ?? askOf(x))} a day</span>}
              </button>
            )
          })}
        </div>
      </section>
      {legend && <LegendCard legend={legend} hello />}
      <section className="o-talk">
        <h3 className="o-text">What {c.name} wants to be paid</h3>
        <blockquote className="o-say">{talk.said}</blockquote>
        <p role="status">{talk.note}</p>
        {!talk.gone && <Offer state={state} label="Your offer" value={talk.offer} min={Math.floor((talk.wants * 0.5) / STEP) * STEP} max={talk.wants} onChange={(n) => put({ offer: n })} marks={talk.offer < talk.wants ? 'You can offer less. Too little, and they leave.' : 'That’s what they ask for.'} />}
      </section>
      {!talk.gone && (
        <section>
          <label className="o-label">
            Name
            <input className="o-field" value={name ?? c.name} maxLength={16} onChange={(e) => setName(e.target.value)} />
          </label>
          <ModelAndEffort {...terms} onChange={(p) => setTerms({ ...terms, ...p, ...(p.model !== undefined ? { effort: 'default' as Effort } : {}) })} />
        </section>
      )}
      <div className="o-foot">
        {talk.gone ? <Btn icon="dice" onClick={() => others(0)}>See others</Btn> : (
          <>
            <Btn look="go" icon="hire" disabled={busy || !!dear} onClick={offer}>{talk.offer < talk.wants ? `Offer ${amountText(talk.offer)} a day` : `Hire for ${amountText(talk.offer)} a day`}</Btn>
            {dear ? <span className="o-bad">Hiring costs {amountText(price)}. {dear}</span> : <span className="o-dim">{!price ? (state.hired ? 'No other costs.' : 'The hire itself is free.') : `Plus ${amountText(price)} once${cost.desk ? ', with a new desk' : desk ? '. A desk is free' : ''}.`}</span>}
          </>
        )}
      </div>
      <FormerList state={state} />
      <HireHelper state={state} />
    </div>
  )
}

// The office's panels about the studio itself: the shop, the books, the job board, settings, and
// opening the studio in the first place.
import { useEffect, useMemo, useState } from 'react'
import {
  BUILDINGS, canCompact, dayOf, dice, FLOORS, HIRE_FEE, isWorkTime, ITEM, ITEMS, KINDS, MAIN, NINE_TO_FIVE, NO_DAY, NOTES, officeOf, owed, OVERTIME, rollCandidate, rollLook, ROLE, ROLES, SAFE_LEVELS, safeFull, SELL, TRAITS, turned, WALLS, workdayMs, YOU,
  type Candidate, type Day, type Hours, type Item, type ItemKind, type Job, type LookSpec, type News, type OfficeState, type RoleId
} from '../../../shared/office'
import { projectFinder } from '../../../shared/projects'
import { api } from '../api'
import { payrollOf } from '../office/backstage'
import type { Page } from '../office/board'
import { seasonsOn, setSeasons } from '../office/festive'
import { outsideOn, setOutside } from '../office/outdoors'
import { DECORATE } from '../office/lines'
import type { IconName } from '../office/skin'
import { paint } from '../room/art'
import { amountText, drawPile, drawSafe } from '../room/safe'
import { useApp } from '../state'
import { ago, awardText, awardTime, JobList, LookEditor, oops } from './OfficePeople'
import { hasGifts, waitingFor, YourGiftsTab } from './OfficeGifts'
import { Decorate, DecorateEntry, onlyOnce, useMoving } from './OfficeDecorate'
import { CarShop, Cup, GearShop, Price, Tabs } from './OfficeShops'
import '../office/screens.css'
import { useOffice } from './officePanels'
import { Btn, Face, Figure, Ico, ItemPic, Meter, Pic, Pick, Stepper, Sure, Swatch, useNow } from './OfficeUi'

/** What the player holds while building; with an id it's something that already stood there. */
export interface Hand {
  item: string
  turn: number
  tint: number
  id?: string
}
export type ShopTab = ItemKind | 'house'

/* ---------- The shop ---------- */

/** Every colour or every side of something, as it will stand there. */
function Variants({ label, item, tint, turn, by, onPick }: { label: string; item: Item; tint: number; turn: number; by: 'tint' | 'turn'; onPick: (n: number) => void }) {
  const n = (by === 'tint' ? item.tints : item.turns) ?? 0
  if (n < 2) return null
  return (
    <div className="o-variants" role="group" aria-label={label}>
      {Array.from({ length: n }, (_, i) => (
        <button key={i} aria-pressed={i === (by === 'tint' ? tint : turn) % n} aria-label={`${label} ${i + 1} of ${n}`} title={`${label} ${i + 1}`} onClick={() => onPick(i)}>
          <ItemPic item={item} tint={by === 'tint' ? i : tint} turn={by === 'turn' ? i : turn} box={[46, 40]} />
        </button>
      ))}
    </div>
  )
}

/** What the player holds, and what can be done with it. */
export function HandCard({ state, hand, onHand }: { state: OfficeState; hand: Hand; onHand: (h: Hand | null) => void }) {
  const item = ITEM[hand.item]
  const whose = hand.id ? state.items.find((i) => i.id === hand.id)?.worker : undefined
  const owner = whose === YOU ? 'Your desk' : whose && `${state.workers.find((w) => w.id === whose)?.name ?? 'Somebody'}’s desk`
  const poor = !hand.id && item.price > state.funds
  const moving = useMoving()
  return (
    <div className="o-hand">
      <ItemPic item={item} tint={hand.tint} turn={hand.turn} box={[96, 84]} />
      <div>
        <div className="o-row spread"><h3 className="o-text">{owner || item.name}</h3>{!hand.id && <Price n={item.price} funds={state.funds} />}</div>
        {poor ? <p className="o-bad">There’s only {amountText(state.funds)} in the safe.</p> : <p className="o-dim">{moving ? `${DECORATE.wait.title}. ${DECORATE.wait.text}.` : hand.id ? 'Click where it should go.' : 'Click a free spot in the office to buy it. Hold Shift to place several.'}</p>}
        {hand.id !== NOTES && <Variants label="Colour" by="tint" item={item} tint={hand.tint} turn={hand.turn} onPick={(tint) => onHand({ ...hand, tint })} />}
        <Variants label="Side" by="turn" item={item} tint={hand.tint} turn={hand.turn} onPick={(turn) => onHand({ ...hand, turn })} />
        <div className="o-row">
          {item.turns && <Btn icon="turn" title="Turn it with < and > (or R)" onClick={() => onHand({ ...hand, turn: turned(hand.item, hand.turn, 1) })}>Turn</Btn>}
          {hand.id && !item.fixed && !owner && hand.id !== NOTES && <Btn icon="coin" onClick={() => void api.office.sell(state.id, hand.id!).then(() => onHand(null)).catch(oops)}>Sell for {amountText(item.price * SELL)}</Btn>}
          <Btn onClick={() => onHand(null)}>Put back</Btn>
        </div>
      </div>
    </div>
  )
}

export function ShopPanel({ state, tab, hand, onTab, onHand }: { state: OfficeState; tab: ShopTab; hand: Hand | null; onTab: (t: ShopTab) => void; onHand: (h: Hand | null) => void }) {
  const [tints, setTints] = useState<Record<string, number>>({})
  const [planning, setPlanning] = useState(false)
  const tabs: [ShopTab, string][] = [...KINDS, ['house', 'Building']]
  if (planning) return <Decorate state={state} onClose={() => { onlyOnce(); setPlanning(false) }} />
  return (
    <>
      <div className="o-tabs" role="tablist">
        {tabs.map(([t, label]) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => { onHand(null); onTab(t) }}>{label}</button>)}
      </div>
      <div className="o-scroll" role="tabpanel">
        {!hand && <DecorateEntry state={state} onOpen={() => setPlanning(true)} />}
        {hand ? <HandCard state={state} hand={hand} onHand={onHand} /> : (
          <p className="o-dim">{tab === 'house' ? 'Wallpaper, floor and the building itself.' : 'Pick something here, or click something in the office to move or sell it.'}</p>
        )}
        {tab === 'house' ? <House state={state} /> : (
          <div className="o-shop">
            {ITEMS.filter((i) => i.kind === tab && !i.fixed).map((i) => {
              const tint = tints[i.id] ?? 0
              const on = hand?.item === i.id && !hand.id
              return (
                <div key={i.id} className={`o-ware ${on ? 'on' : ''}`}>
                  <button title={i.note} aria-pressed={on} onClick={() => onHand(on ? null : { item: i.id, turn: 0, tint })}>
                    <ItemPic item={i} tint={tint} turn={0} box={[92, 56]} />
                    <b>{i.name}</b>
                    <Price n={i.price} funds={state.funds} />
                  </button>
                  {i.tints && (
                    <Btn icon="right" className="o-tint" aria-label={`${i.name}: another colour`} title="Another colour" onClick={() => { const n = (tint + 1) % i.tints!; setTints({ ...tints, [i.id]: n }); if (on) onHand({ ...hand, tint: n }) }} />
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </>
  )
}

function House({ state }: { state: OfficeState }) {
  const b = BUILDINGS[state.tier]
  const next = BUILDINGS[state.tier + 1]
  const { sim } = useOffice()
  /** What's being looked at in the office, and isn't there yet. */
  const [trial, setTrial] = useState<{ what: 'wall' | 'floor'; n: number } | null>(null)
  const pick = (what: 'wall' | 'floor', n: number) => setTrial(n === state[what] ? null : { what, n })
  useEffect(() => {
    if (!sim || !trial) return
    sim.tryOn(trial.what, trial.n)
    return () => sim.tryOn(trial.what, null)
  }, [sim, trial])
  // It's really there now.
  useEffect(() => setTrial((t) => (t && state[t.what] === t.n ? null : t)), [state.wall, state.floor])
  const tried = trial && { ...(trial.what === 'wall' ? WALLS : FLOORS)[trial.n], own: (trial.what === 'wall' ? state.ownWalls : state.ownFloors).includes(trial.n) }
  const poor = !!tried && !tried.own && tried.price > state.funds
  const list = (what: 'wall' | 'floor', all: { name: string; price: number }[], own: number[], now: number) => (
    <div className="o-shop">
      {all.map((x, n) => {
        const on = trial?.what === what ? trial.n === n : n === now
        return (
          <div key={x.name} className={`o-ware ${on ? 'on' : ''}`}>
            <button aria-pressed={on} onClick={() => pick(what, n)}>
              <Swatch what={what} n={n} box={[88, 80]} />
              <b>{x.name}</b>
              {own.includes(n) ? <span className="o-price o-dim">{n === now ? 'In use' : 'Yours'}</span> : <Price n={x.price} funds={state.funds} />}
            </button>
          </div>
        )
      })}
    </div>
  )
  return (
    <>
      <section>
        <h3 className="o-text">{b.name}</h3>
        <p>{b.w} by {b.h} tiles, room for {b.staff} people. Rent and power cost {amountText(b.upkeep)} a day.</p>
        {next ? (
          <div className="o-offer">
            <Ico name="home" scale={2} />
            <div>
              <b className="o-text">{next.name}</b>
              <p className="o-dim">{next.w} by {next.h} tiles, {next.staff} people, {amountText(next.upkeep)} a day. Everything you own moves with you.</p>
              <Sure ask={`Move to the ${next.name.toLowerCase()} for ${amountText(next.price)}?`} yes="Move" onYes={() => api.office.expand(state.id).catch(oops)}>
                {(ask) => <Btn look="go" disabled={state.funds < next.price} onClick={ask}>Move in for {amountText(next.price)}</Btn>}
              </Sure>
            </div>
          </div>
        ) : <p className="o-dim">This is the biggest building there is.</p>}
      </section>
      <section><h3 className="o-text">Wallpaper</h3>{list('wall', WALLS, state.ownWalls, state.wall)}</section>
      <section><h3 className="o-text">Floor</h3>{list('floor', FLOORS, state.ownFloors, state.floor)}</section>
      {trial && tried && (
        <div className="o-foot o-till">
          <Btn look="go" icon={tried.own ? undefined : 'coin'} disabled={poor} onClick={() => api.office.decorate(state.id, trial.what, trial.n).catch(oops)}>{tried.own ? 'Use it' : `Buy for ${amountText(tried.price)}`}</Btn>
          <Btn onClick={() => setTrial(null)}>Put back</Btn>
          <span className={poor ? 'o-bad' : 'o-dim'} role="status">{poor ? `There’s only ${amountText(state.funds)} in the safe.` : `${tried.name}: you’re only trying it. ${tried.own ? 'It’s yours already.' : 'Nothing is bought yet.'}`}</span>
        </div>
      )}
    </>
  )
}

/* ---------- The books ---------- */

const EVERY: [number, string][] = [[60_000, 'Every minute'], [2 * 60_000, 'Every 2 minutes'], [5 * 60_000, 'Every 5 minutes'], [10 * 60_000, 'Every 10 minutes'], [15 * 60_000, 'Every 15 minutes'], [30 * 60_000, 'Every half hour'], [3_600_000, 'Every hour'], [4 * 3_600_000, 'Every 4 hours'], [12 * 3_600_000, 'Every 12 hours'], [24 * 3_600_000, 'Every day'], [7 * 24 * 3_600_000, 'Every week']]
const until = (ms: number): string => {
  const min = Math.round(ms / 60_000)
  return ms <= 0 ? 'now' : ms < 90_000 ? 'in a minute' : min < 60 ? `in ${min} min` : min < 48 * 60 ? `in ${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}` : `in ${Math.round(min / 1440)} days`
}

function PayEvery({ state }: { state: OfficeState }) {
  const every = EVERY.some(([ms]) => ms === state.payday.every) ? EVERY : [...EVERY, [state.payday.every, `Every ${Math.round(state.payday.every / 60_000)} minutes`] as [number, string]]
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
        {SAFE_LEVELS.map((l, i) => <li key={l.name} className={i < level ? 'past' : i === level ? 'now' : ''} aria-current={i === level ? 'step' : undefined}><b>{LEVEL_NAME[i]}</b><span>up to {l.full >= 1e9 ? `${l.full / 1e9}B` : `${l.full / 1e6}M`}</span></li>)}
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
        <Payroll state={state} now={now} />
      </section>
      <section>
        <h3 className="o-text">What the studio owes</h3>
        <dl className="o-facts">
          <div><dt>Wages</dt><dd>{wages < 1 ? 'nothing' : amountText(wages)}</dd></div>
          <div title="Claude’s own pay, for running the studio"><dt>Claude</dt><dd>{amountText(state.manager.owed)}</dd></div>
          <div><dt>Rent and power</dt><dd>{amountText(state.rent)}</dd></div>
          {state.loan > 0 && <div><dt>The bank</dt><dd>{amountText(state.loan)}</dd></div>}
        </dl>
        <div className="o-row">
          <Btn look="go" icon="coin" disabled={debt < 1000} onClick={onPay}>Pay everybody now</Btn>
          <span className="o-dim">Payday is {paydayText(state, now)}</span>
        </div>
        <PayEvery state={state} />
      </section>
      <Days days={state.days} />
      <details className="o-details">
        <summary className="o-text">How the money works</summary>
        <p>The studio earns the tokens its conversations use, Claude and the team together. They’re delivered on every payday: a van brings them, and somebody has to carry them into the safe.</p>
        <p>Everybody has a day rate, spread over the working day. Work outside working hours pays one and a half times as much. Rent and Claude’s own pay are bills.</p>
        <p>What the safe can’t cover, the bank lends. Being in debt never stops anybody from working.</p>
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
      <thead><tr><th scope="col">Name</th><th scope="col">Day rate</th><th scope="col">Overtime day</th><th scope="col">Owed</th><th scope="col">Paid</th></tr></thead>
      <tbody>
        {rows.map((p) => (
          <tr key={p.id}>
            <th scope="row" title={p.name}>{p.name}</th>
            <td>{amountText(p.rate)}</td>
            <td>{amountText(p.overtime)}</td>
            <td>{amountText(p.owed)}</td>
            <td>{p.paid ? <span role="img" aria-label="Paid"><Ico name="check" /></span> : <span className="o-dim">{p.owed < 1000 ? '–' : 'not yet'}</span>}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

const OUT: (keyof Day)[] = ['wages', 'overhead', 'upkeep', 'shop']
const LINES: [keyof Day, string][] = [['income', 'Tokens used'], ['clients', 'Finished jobs and applause'], ['wages', 'Wages'], ['overhead', 'Claude and other chats'], ['upkeep', 'Rent and power'], ['shop', 'Shop and moving']]

/** The last two weeks: in above the line, out below it. */
function Days({ days }: { days: Record<string, Day> }) {
  const [day, setDay] = useState<string | null>(null)
  const keys = useMemo(() => Array.from({ length: 14 }, (_, i) => dayOf(Date.now() - (13 - i) * 86_400_000)), [Object.keys(days).length])
  const of = (k: string) => days[k] ?? NO_DAY
  const income = (d: Day) => d.income + d.clients
  const spent = (d: Day) => OUT.reduce((n, k) => n + Math.max(0, d[k]), 0)
  const top = Math.max(1, ...keys.map((k) => Math.max(income(of(k)), spent(of(k)))))
  const shown = day ?? keys[keys.length - 1]
  const d = of(shown)
  const label = (k: string) => (k === keys[13] ? 'Today' : new Date(k + 'T12:00').toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' }))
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
        {LINES.filter(([k]) => d[k]).map(([k, name]) => <div key={k}><dt>{name}</dt><dd className={k === 'income' || k === 'clients' || d[k] < 0 ? 'add' : 'del'}>{k === 'income' || k === 'clients' || d[k] < 0 ? '+' : '−'}{amountText(Math.abs(d[k]))}</dd></div>)}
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
  return back <= 0 ? 'Today' : back === 1 ? 'Yesterday' : new Date(at).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })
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
const dayName = (d: number, style: 'short' | 'long'): string => new Date(2024, 0, 7 + d).toLocaleDateString(undefined, { weekday: style })
const toTime = (min: number): string => `${String(Math.floor((min % 1440) / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
const PRESETS: [string, Hours][] = [['Nine to five', NINE_TO_FIVE], ['Evenings', { days: [0, 1, 2, 3, 4, 5, 6], from: 18 * 60, to: 23 * 60 }], ['Night shift', { days: [1, 2, 3, 4, 5], from: 22 * 60, to: 6 * 60 }], ['Always open', { days: [0, 1, 2, 3, 4, 5, 6], from: 0, to: 1440 }]]

/** When the studio is open, and how often it pays. */
function Open({ state }: { state: OfficeState }) {
  const now = useNow(20_000)
  const h = state.hours
  const [times, setTimes] = useState({ from: toTime(h.from), to: toTime(h.to) })
  const [wrong, setWrong] = useState('')
  useEffect(() => { setTimes({ from: toTime(h.from), to: toTime(h.to) }); setWrong('') }, [h.from, h.to])
  const save = (patch: Partial<Hours>) => api.office.change(state.id, { hours: { ...h, ...patch } }).catch(oops)
  const minutes = (t: string): number | null => (/^\d\d:\d\d$/.test(t) ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) : null)
  const time = (key: 'from' | 'to', value: string) => {
    const next = { ...times, [key]: value }
    setTimes(next)
    const from = minutes(next.from)
    const to = minutes(next.to)
    // Half a time isn't one yet.
    if (from === null || to === null) return
    // Midnight ends a day. From midnight to midnight is all of it.
    const end = to || 1440
    if (from === end) return setWrong('It has to close at another time than it opens.')
    setWrong('')
    if (from !== h.from || end !== h.to) void save({ from, to: end })
  }
  const overnight = h.to < h.from
  const same = (p: Hours) => p.from === h.from && p.to === h.to && [...p.days].sort().join() === [...h.days].sort().join()
  const long = workdayMs(h) / 3_600_000
  return (
    <>
      <section>
        <h3 className="o-text">Working hours</h3>
        <p role="status"><b>{isWorkTime(state, now) ? 'Open right now.' : 'Closed right now.'}</b> {isWorkTime(state, now) ? 'Everybody gets their normal rate.' : 'Work goes on as always, but counts as overtime.'}</p>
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
          <label>Opens at <input type="time" className="o-field" value={times.from} aria-invalid={times.from === times.to} onChange={(e) => time('from', e.target.value)} /></label>
          <label>Closes at <input type="time" className="o-field" value={times.to} aria-invalid={times.from === times.to} onChange={(e) => time('to', e.target.value)} /></label>
        </div>
        {wrong && <p className="o-bad" role="alert">{wrong}</p>}
        <p className="o-dim">{overnight ? 'The shift ends the next morning. ' : ''}A working day is {Number(long.toFixed(1)).toLocaleString()} {long === 1 ? 'hour' : 'hours'}, and a day rate pays for that much. Outside it, work costs {OVERTIME.toLocaleString()} times as much.</p>
      </section>
      <section>
        <h3 className="o-text">Payday</h3>
        <PayEvery state={state} />
        <p className="o-dim">The next one is {paydayText(state, now)}. The tokens your conversations used arrive with it.</p>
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
    return project ? { text: 'Open the project', go: () => s.openProject(project.id) } : null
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

type StudioTab = 'studio' | 'hours' | 'you' | 'desk' | 'car' | 'presents'
export function StudioPanel({ state }: { state: OfficeState }) {
  const [tab, setTab] = useState<StudioTab>('studio')
  const [name, setName] = useState(state.name)
  const [you, setYou] = useState(state.you)
  const [seasons, setOn] = useState(seasonsOn)
  const [outside, setOut] = useState(outsideOn)
  const toOpen = waitingFor(YOU, state)
  const look = (l: LookSpec) => { setYou(l); api.office.change(state.id, { you: l }).catch(oops) }
  return (
    <>
      <Tabs label="Your studio" value={tab} all={[['studio', 'Studio'], ['hours', 'Hours'], ['you', 'You'], ['desk', 'Desk'], ['car', 'Car'], ...(tab === 'presents' || hasGifts(YOU, state) ? [['presents', toOpen ? `Presents (${toOpen})` : 'Presents'] as [StudioTab, string]] : [])]} onPick={setTab} />
      <div className="o-scroll" role="tabpanel" key={tab}>
        {tab === 'hours' ? <Open state={state} /> : tab === 'presents' ? <YourGiftsTab state={state} /> : tab === 'desk' ? <GearShop state={state} /> : tab === 'car' ? <CarShop state={state} /> : tab === 'you' ? (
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
              <label className="o-check">
                <input type="checkbox" checked={seasons} onChange={(e) => { setSeasons(e.target.checked); setOn(e.target.checked) }} />
                Decorate for Christmas, Halloween and Easter. It costs nothing, and the decorations make way for furniture.
              </label>
              <label className="o-check">
                <input type="checkbox" checked={outside} onChange={(e) => { setOutside(e.target.checked); setOut(e.target.checked) }} />
                Life outside: people walk by, and firms come to mow the lawn, trim the trees and clear the snow. It costs nothing. Without it, the work still gets done, but you don’t see anybody.
              </label>
            </section>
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

const FIRST: RoleId[] = ['programmer', 'artist2d', 'ui']

export function Founding({ office }: { office: string }) {
  const [name, setName] = useState('')
  const [seeds, setSeeds] = useState(() => FIRST.map(() => Math.floor(Math.random() * 1e9)))
  const [roles, setRoles] = useState<(RoleId | '')[]>(FIRST)
  const [busy, setBusy] = useState(false)
  const team = seeds.reduce<Candidate[]>((out, seed, i) => [...out, rollCandidate(seed, roles[i] || FIRST[i], out.map((c) => c.name), out.flatMap((c) => c.legend ?? []))], [])
  const open = async () => {
    setBusy(true)
    try {
      await api.office.found(office, name.trim() || 'My studio')
      const { funds } = await api.office.state(office)
      // The first one is free. The others need money in the safe, which a new conversation doesn't have yet.
      const come = team.filter((_, i) => roles[i])
      const able = 1 + Math.floor(funds / HIRE_FEE)
      for (const c of come.slice(0, able)) await api.office.hire(office, c, { model: '', effort: 'default' })
      if (come.length > able) useApp.getState().showToast(`${come.slice(able).map((c) => c.name).join(' and ')} can join once there’s ${amountText(HIRE_FEE)} in the safe for each`, 'info')
    } catch (e) {
      oops(e)
      setBusy(false)
    }
  }
  const step = (i: number, by: number) => {
    const all: (RoleId | '')[] = [...ROLES.map((r) => r.id), '']
    setRoles(roles.map((r, k) => (k === i ? all[(all.indexOf(r) + by + all.length) % all.length] : r)))
  }
  const count = roles.filter(Boolean).length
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
        <div className="o-people">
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
        <p className="o-dim">The studio earns the tokens your conversations use, and pays everybody a day rate. The first person joins for free, and each of the others for {amountText(HIRE_FEE)} from the safe. You can hire more people and change everything later.</p>
        <Btn look="go" type="submit" disabled={busy}>{busy ? 'Opening…' : count ? 'Open the studio' : 'Open without a team'}</Btn>
      </form>
    </div>
  )
}

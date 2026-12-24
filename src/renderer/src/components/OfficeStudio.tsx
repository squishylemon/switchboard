// The office's panels about the studio itself: the shop, the books, the job board, settings, and
// opening the studio in the first place.
import { useMemo, useState } from 'react'
import {
  BUILDINGS, dayOf, dice, FLOORS, incomeAnHour, ITEM, ITEMS, KINDS, NO_DAY, owed, rollCandidate, rollLook, ROLE, ROLES, SAFE_FULL, SELL, TRAITS, WALLS,
  type Candidate, type Day, type ItemKind, type LookSpec, type News, type OfficeState, type RoleId
} from '../../../shared/office'
import { api } from '../api'
import type { IconName } from '../office/skin'
import { amountText } from '../room/safe'
import { ago, JobList, LookEditor, oops } from './OfficePeople'
import { Btn, Figure, Ico, ItemPic, Pick, Stepper, Sure, Swatch, useNow } from './OfficeUi'

/** What the player holds while building; with an id it's something that already stood there. */
export interface Hand {
  item: string
  turn: number
  tint: number
  id?: string
}
export type ShopTab = ItemKind | 'house'

const Price = ({ n, funds }: { n: number; funds: number }) => (
  <span className={`o-price ${n > funds ? 'o-bad' : ''}`}>{n ? <><Ico name="coin" scale={0.75} /> {amountText(n)}</> : 'Free'}</span>
)

/* ---------- The shop ---------- */

/** What the player holds, and what can be done with it. */
export function HandCard({ state, hand, onHand }: { state: OfficeState; hand: Hand; onHand: (h: Hand | null) => void }) {
  const item = ITEM[hand.item]
  const owner = hand.id && state.workers.find((w) => w.id === state.items.find((i) => i.id === hand.id)?.worker)
  return (
    <div className="o-hand">
      <ItemPic item={item} tint={hand.tint} turn={hand.turn} box={[96, 72]} />
      <div>
        <h3 className="o-text">{owner ? `${owner.name}’s desk` : item.name}</h3>
        <p className="o-dim">{hand.id ? 'Click where it should go.' : `Click a free spot in the office. ${amountText(item.price)} tokens. Hold Shift to place several.`}</p>
        <div className="o-row">
          {item.turns && <Btn icon="turn" title="Turn it (R)" onClick={() => onHand({ ...hand, turn: (hand.turn + 1) % item.turns! })}>Turn</Btn>}
          {item.tints && <Btn title="Another colour (C)" onClick={() => onHand({ ...hand, tint: (hand.tint + 1) % item.tints! })}>Colour</Btn>}
          {hand.id && !item.fixed && !owner && <Btn icon="coin" onClick={() => void api.office.sell(hand.id!).then(() => onHand(null)).catch(oops)}>Sell for {amountText(item.price * SELL)}</Btn>}
          <Btn onClick={() => onHand(null)}>Put back</Btn>
        </div>
      </div>
    </div>
  )
}

export function ShopPanel({ state, tab, hand, onTab, onHand }: { state: OfficeState; tab: ShopTab; hand: Hand | null; onTab: (t: ShopTab) => void; onHand: (h: Hand | null) => void }) {
  const [tints, setTints] = useState<Record<string, number>>({})
  const tabs: [ShopTab, string][] = [...KINDS, ['house', 'Building']]
  return (
    <>
      <div className="o-tabs wrap" role="tablist">
        {tabs.map(([t, label]) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => { onHand(null); onTab(t) }}>{label}</button>)}
      </div>
      <div className="o-scroll" role="tabpanel">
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
  const list = (what: 'wall' | 'floor', all: { name: string; price: number }[], own: number[], now: number) => (
    <div className="o-shop">
      {all.map((x, n) => (
        <div key={x.name} className={`o-ware ${n === now ? 'on' : ''}`}>
          <button aria-pressed={n === now} onClick={() => api.office.decorate(what, n).catch(oops)}>
            <Swatch what={what} n={n} box={[88, 80]} />
            <b>{x.name}</b>
            {own.includes(n) ? <span className="o-price o-dim">{n === now ? 'In use' : 'Yours'}</span> : <Price n={x.price} funds={state.funds} />}
          </button>
        </div>
      ))}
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
              <Sure ask={`Move to the ${next.name.toLowerCase()} for ${amountText(next.price)}?`} yes="Move" onYes={() => api.office.expand().catch(oops)}>
                {(ask) => <Btn look="go" disabled={state.funds < next.price} onClick={ask}>Move in for {amountText(next.price)}</Btn>}
              </Sure>
            </div>
          </div>
        ) : <p className="o-dim">This is the biggest building there is.</p>}
      </section>
      <section><h3 className="o-text">Wallpaper</h3>{list('wall', WALLS, state.ownWalls, state.wall)}</section>
      <section><h3 className="o-text">Floor</h3>{list('floor', FLOORS, state.ownFloors, state.floor)}</section>
    </>
  )
}

/* ---------- The books ---------- */

const EVERY: [number, string][] = [[15 * 60_000, 'Every 15 minutes'], [30 * 60_000, 'Every half hour'], [3_600_000, 'Every hour'], [4 * 3_600_000, 'Every 4 hours'], [12 * 3_600_000, 'Every 12 hours'], [24 * 3_600_000, 'Every day'], [7 * 24 * 3_600_000, 'Every week']]
const until = (ms: number): string => {
  const min = Math.round(ms / 60_000)
  return ms <= 0 ? 'now' : ms < 90_000 ? 'in a minute' : min < 60 ? `in ${min} min` : min < 48 * 60 ? `in ${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}` : `in ${Math.round(min / 1440)} days`
}
export const paydayText = (s: Pick<OfficeState, 'payday'>, now: number): string => until(s.payday.next - now)

export function BooksPanel({ state, onPay }: { state: OfficeState; onPay: () => void }) {
  const now = useNow(5000)
  const debt = owed(state)
  const wages = state.workers.reduce((n, w) => n + w.owed, 0)
  const hour = incomeAnHour(state)
  const every = EVERY.some(([ms]) => ms === state.payday.every) ? EVERY : [...EVERY, [state.payday.every, `Every ${Math.round(state.payday.every / 60_000)} minutes`] as [number, string]]
  return (
    <div className="o-scroll">
      <section className="o-sums">
        <div><span className="o-dim">In the safe</span><b className="o-text big">{amountText(state.funds)}</b>{state.funds > SAFE_FULL && <span className="o-dim">Overfull: it holds {amountText(SAFE_FULL)}</span>}</div>
        <div><span className="o-dim">Debt</span><b className={`o-text big ${debt > 1000 ? 'o-bad' : ''}`}>{amountText(debt)}</b>{state.loan > 0 && <span className="o-dim">{amountText(state.loan)} of it to the bank</span>}</div>
      </section>
      <section>
        <h3 className="o-text">What the studio owes</h3>
        <dl className="o-facts">
          {state.workers.filter((w) => w.owed > 0).sort((a, b) => b.owed - a.owed).map((w) => <div key={w.id}><dt>{w.name}</dt><dd>{amountText(w.owed)}</dd></div>)}
          {!wages && <div><dt>Wages</dt><dd>nothing</dd></div>}
          <div title="What Claude used as the manager, and every conversation the studio doesn’t work on"><dt>Claude and other chats</dt><dd>{amountText(state.overhead)}</dd></div>
          <div><dt>Rent and power</dt><dd>{amountText(state.rent)}</dd></div>
          {state.loan > 0 && <div><dt>The bank</dt><dd>{amountText(state.loan)}</dd></div>}
        </dl>
        <div className="o-row">
          <Btn look="go" icon="coin" disabled={debt < 1000} onClick={onPay}>Pay everybody now</Btn>
          <span className="o-dim">Payday is {paydayText(state, now)}</span>
        </div>
        <label className="o-label">
          Payday
          <Pick value={state.payday.every} onChange={(e) => api.office.change({ payEvery: Number(e.target.value) }).catch(oops)}>
            {every.map(([ms, label]) => <option key={ms} value={ms}>{label}</option>)}
          </Pick>
        </label>
      </section>
      <section>
        <h3 className="o-text">What comes in</h3>
        {state.incomes.length ? (
          <>
            <p>{amountText(hour)} tokens an hour from your {state.incomes.length === 1 ? 'plan' : `${state.incomes.length} plans`}:</p>
            <dl className="o-facts">
              {state.incomes.map((i) => <div key={i.accountId} title={i.measured ? 'Worked out from the tokens you used and the share of your weekly limit they took' : 'The usual allowance of this plan, until Switchboard has measured yours'}><dt>{i.label}</dt><dd>{amountText(i.week)} a week{i.measured ? '' : ' (estimate)'}</dd></div>)}
            </dl>
          </>
        ) : <p className="o-bad">Nothing: no account is signed in.</p>}
      </section>
      <Days days={state.days} />
      <details className="o-details">
        <summary className="o-text">How the money works</summary>
        <p>Your plans pay the studio: everything they allow in a week, spread evenly over its hours. A van brings it, and somebody has to carry it into the safe.</p>
        <p>Wages are real: every worker costs the tokens they used, and what Claude uses as the manager is a bill, like rent. A finished job earns back 10% of its wages, and your applause another 20%.</p>
        <p>What the safe can’t cover, the bank lends. Being in debt never stops anybody from working.</p>
      </details>
    </div>
  )
}

const OUT: (keyof Day)[] = ['wages', 'overhead', 'upkeep', 'shop']
const LINES: [keyof Day, string][] = [['income', 'Plans'], ['clients', 'Finished jobs and applause'], ['wages', 'Wages'], ['overhead', 'Claude and other chats'], ['upkeep', 'Rent and power'], ['shop', 'Shop and moving']]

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

export const NEWS_ICON: Record<News['kind'], IconName> = { hire: 'hire', leave: 'home', job: 'check', shop: 'home', desk: 'build', pay: 'coin', praise: 'thumb', criticism: 'storm', money: 'coin' }

export function BoardPanel({ state, onJob }: { state: OfficeState; onJob: (id: string) => void }) {
  const [news, setNews] = useState(false)
  const busy = state.jobs.filter((j) => j.status === 'running').length
  return (
    <>
      <div className="o-tabs" role="tablist">
        <button role="tab" aria-selected={!news} onClick={() => setNews(false)}>Jobs{busy ? ` (${busy} running)` : ''}</button>
        <button role="tab" aria-selected={news} onClick={() => setNews(true)}>News</button>
      </div>
      <div className="o-scroll" role="tabpanel">
        {news ? (
          <ul className="o-notes">
            {[...state.news].reverse().map((n) => <li key={n.id}><Ico name={NEWS_ICON[n.kind]} scale={0.75} /><div><div>{n.text}</div><div className="o-dim">{ago(n.at)}</div></div></li>)}
          </ul>
        ) : (
          <>
            {!state.jobs.length && <p>Ask for something below. Claude, the manager, splits it into jobs and gives each one to whoever has the main skill for it.</p>}
            <JobList jobs={state.jobs} state={state} onJob={onJob} />
          </>
        )}
      </div>
    </>
  )
}

/* ---------- Settings ---------- */

export function StudioPanel({ state }: { state: OfficeState }) {
  const [name, setName] = useState(state.name)
  const [you, setYou] = useState(state.you)
  const look = (l: LookSpec) => { setYou(l); api.office.change({ you: l }).catch(oops) }
  return (
    <div className="o-scroll">
      <section>
        <h3 className="o-text">You</h3>
        <div className="o-row">
          <Figure look={you} box={[90, 126]} />
          <Btn icon="dice" onClick={() => look(rollLook(dice(Math.floor(Math.random() * 1e9))))}>Surprise me</Btn>
        </div>
        <LookEditor look={you} onChange={look} />
      </section>
      <section>
        <h3 className="o-text">Studio</h3>
        <label className="o-label">
          Name
          <input className="o-field" value={name} maxLength={24} onChange={(e) => setName(e.target.value)} onBlur={() => { if (name.trim() && name.trim() !== state.name) api.office.change({ name }).catch(oops); else setName(state.name) }} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
        </label>
        <label className="o-check">
          <input type="checkbox" checked={state.ownDesks} onChange={(e) => api.office.change({ ownDesks: e.target.checked }).catch(oops)} />
          Workers design their own desk with Claude. Each design costs a few thousand tokens of your plan; without it they roll dice.
        </label>
      </section>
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
      <Sure ask="Close the studio for good? The team, their papers, the furniture and the money are gone. Your conversations stay." yes="Close the studio" onYes={() => api.office.reset().catch(oops)}>
        {(ask) => <Btn look="bad" onClick={ask}>Close the studio…</Btn>}
      </Sure>
    </div>
  )
}

/* ---------- Opening day ---------- */

const FIRST: RoleId[] = ['programmer', 'artist2d', 'ui']

export function Founding() {
  const [name, setName] = useState('')
  const [seeds, setSeeds] = useState(() => FIRST.map(() => Math.floor(Math.random() * 1e9)))
  const [roles, setRoles] = useState<(RoleId | '')[]>(FIRST)
  const [busy, setBusy] = useState(false)
  const team = seeds.reduce<Candidate[]>((out, seed, i) => [...out, rollCandidate(seed, roles[i] || FIRST[i], out.map((c) => c.name))], [])
  const open = async () => {
    setBusy(true)
    try {
      await api.office.found(name.trim() || 'My studio')
      for (const [i, c] of team.entries()) if (roles[i]) await api.office.hire(c, { model: '', effort: 'default' })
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
        <p className="o-dim">Workers are paid in the tokens they use, and your Claude plan is the income. You can hire more people and change everything later.</p>
        <Btn look="go" type="submit" disabled={busy}>{busy ? 'Opening…' : count ? `Open with ${count} ${count === 1 ? 'person' : 'people'}` : 'Open without a team'}</Btn>
      </form>
    </div>
  )
}

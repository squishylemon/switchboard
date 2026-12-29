// Christmas presents: choosing one for somebody, giving it, opening one's own, and what everybody kept from earlier years.
// `state.gifts.year` alone says whether it's Christmas. Nothing here says what somebody will love: that shows once it's given.
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { MAX_EACH, PRESENT, PRESENTS, type Gift } from '../../../shared/gifts'
import { freeFunds, MANAGER, YOU, type OfficeState } from '../../../shared/office'
import { api } from '../api'
import { giftPic, heartPic, wrapOf, wrapPic } from '../office/giftPics'
import { amountText } from '../room/safe'
import { useApp } from '../state'
import './OfficeGifts.css'
import { useOffice, type ExtraProps } from './officePanels'
import { Price, Till, Ware } from './OfficeShops'
import { Btn, Face, Ico, lookOf, Pic } from './OfficeUi'

const oops = (e: unknown): void => useApp.getState().showToast((e as Error).message)
/** "a box of chocolates" as the start of a line. */
const upper = (s: string): string => s[0].toUpperCase() + s.slice(1)
const called = (g: Gift): string => (g.present ? PRESENT[g.present]?.name ?? 'a present' : 'a surprise')
/** Without "a", under a picture. */
const short = (name: string): string => upper(name.replace(/^an? /, ''))
const season = (year: number): string => `Christmas ${year}`

/** Presents for somebody that still wait: for a number on a tab. */
export const waitingFor = (id: string, s: OfficeState): number => s.gifts.list.filter((g) => g.to === id && !g.given).length
/** Whether there's anything to show about presents and somebody. */
export const hasGifts = (id: string, s: OfficeState): boolean => s.gifts.year !== null || s.gifts.list.some((g) => g.to === id)

/** This Christmas's presents for somebody, in the order they came. Each keeps its line when it's given or opened. */
function Pile({ state, list, name }: { state: OfficeState; list: Gift[]; name: string }) {
  const [busy, setBusy] = useState('')
  const [fresh, setFresh] = useState<string[]>([])
  const box = useRef<HTMLUListElement>(null)
  const last = useRef('')
  const mine = name === ''
  // The keyboard stays on this present when its button goes away.
  useLayoutEffect(() => { if (document.activeElement === document.body) box.current?.querySelector<HTMLElement>(`[data-gift="${last.current}"]`)?.focus({ preventScroll: true }) }, [list])
  const hand = async (g: Gift) => {
    if (busy) return
    setBusy(g.id)
    last.current = g.id
    try {
      await api.office.giveGift(state.id, g.id)
      setFresh((f) => [...f, g.id])
    } catch (e) { oops(e) }
    setBusy('')
  }
  return (
    <ul className="o-pile" ref={box}>
      {list.map((g) => {
        const what = PRESENT[g.present]
        return (
          <li key={g.id} data-gift={g.id} tabIndex={-1} className={fresh.includes(g.id) ? 'fresh' : ''}>
            <Pic img={g.given ? giftPic(g.present) : wrapPic(wrapOf(g.id))} box={[56, 52]} />
            <div aria-live="polite">
              <b>{mine && !g.given ? `From ${g.by}` : upper(called(g))}</b>
              {mine ? <span className="o-dim">{g.given ? `From ${g.by}. ${what?.note ?? ''}` : 'What could it be?'}</span>
                : g.given ? (g.loved ? <span className="o-loved"><Pic img={heartPic()} scale={0.75} className="o-ico" /> {name} loves it</span> : <span className="o-dim">{name} likes it</span>)
                : <span className="o-dim">Wrapped and waiting</span>}
            </div>
            {!g.given && <Btn look="go" aria-disabled={!!busy} aria-label={mine ? `Open the present from ${g.by}` : `Give ${name} ${called(g)}`} onClick={() => void hand(g)}>{mine ? 'Open' : 'Give'}</Btn>}
          </li>
        )
      })}
    </ul>
  )
}

/** What somebody got in earlier years, the latest first. */
function Keepsakes({ list, mine }: { list: Gift[]; mine?: boolean }) {
  const years = [...new Set(list.map((g) => g.year))].sort((a, b) => b - a)
  return years.map((y) => (
    <section key={y}>
      <h3 className="o-text">{season(y)}</h3>
      <ul className="o-pieces">
        {list.filter((g) => g.year === y).map((g) => (
          <li key={g.id} title={PRESENT[g.present]?.note}>
            <Pic img={g.given ? giftPic(g.present) : wrapPic(wrapOf(g.id))} box={[92, 52]} />
            <span>{short(called(g))}</span>
            {mine ? <span className="o-dim">From {g.by}</span> : g.loved && <span className="o-loved"><Pic img={heartPic()} scale={0.75} className="o-ico" /> Loved it</span>}
          </li>
        ))}
      </ul>
    </section>
  ))
}

const Closed = () => <p className="o-dim">Presents are for sale at Christmas, from 1 December to 6 January.</p>
const Safe = ({ funds }: { funds: number }) => <span className="o-price"><Ico name="coin" scale={0.75} /> {amountText(Math.max(0, funds))} in the safe</span>

/* ---------- Somebody's ---------- */

export function GiftsTab({ state, id, name }: { state: OfficeState; id: string; name: string }) {
  const { year, list } = state.gifts
  const theirs = list.filter((g) => g.to === id)
  const now = theirs.filter((g) => g.year === year)
  const old = theirs.filter((g) => g.year !== year)
  const full = now.length >= MAX_EACH
  const pile = useRef<HTMLElement>(null)
  const [bought, setBought] = useState(0)
  // The shop closes after the last one, and the focus with it: on to handing them over.
  useLayoutEffect(() => { if (bought && full && document.activeElement === document.body) pile.current?.querySelector('button')?.focus() }, [bought, full])
  if (year === null) return <>{old.length > 0 ? <Keepsakes list={old} /> : <p>Nothing from earlier years yet.</p>}<Closed /></>
  return (
    <>
      {now.length > 0 && (
        <section ref={pile}>
          <div className="o-row spread"><h3 className="o-text">{season(year)}</h3><span className="o-dim">{now.length} of {MAX_EACH} presents</span></div>
          <Pile state={state} list={now} name={name} />
          {full && <p className="o-dim">That’s all for this Christmas: one person gets {MAX_EACH} presents at most.</p>}
        </section>
      )}
      {!full && <Shop state={state} id={id} name={name} had={now} onBought={() => setBought((n) => n + 1)} />}
      <Keepsakes list={old} />
    </>
  )
}

function Shop({ state, id, name, had, onBought }: { state: OfficeState; id: string; name: string; had: Gift[]; onBought: () => void }) {
  const [pick, setPick] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const p = pick ? PRESENT[pick] : null
  const has = (present: string) => had.some((g) => g.present === present)
  const funds = freeFunds(state)
  const cant = !p ? 'Pick one above first.' : has(p.id) ? `${upper(p.name)} for ${name} is bought already.` : null
  const blocked = busy || !!cant || p!.price > funds
  const buy = async () => {
    if (blocked) return
    setBusy(true)
    try {
      await api.office.buyGift(state.id, p!.id, id)
      onBought()
    } catch (e) { oops(e) }
    setBusy(false)
  }
  return (
    <>
      <section>
        <div className="o-row spread"><h3 className="o-text">A present for {name}</h3><Safe funds={state.funds} /></div>
        <p className="o-dim">
          {id === MANAGER ? 'Claude asks for nothing. But there’s often a book next to the tea.' : `What ${name} is like may help you choose.`}
          {had.length ? '' : ` Up to ${MAX_EACH} each Christmas.`}
        </p>
        <div className="o-shop">
          {PRESENTS.map((x) => (
            <Ware
              key={x.id} on={pick === x.id} name={short(x.name)} img={giftPic(x.id)} box={[92, 52]} onPick={() => setPick(x.id)}
              note={has(x.id) ? <span className="o-price o-dim">Bought</span> : <Price n={x.price} funds={funds} />}
            />
          ))}
        </div>
      </section>
      <Till cost={cant || !p ? 0 : p.price} state={state} note={cant && p ? <span className="o-text-plain">{cant}</span> : p ? p.note : cant}>
        {/* Not `disabled`: whoever buys with the keyboard stays where they are. */}
        <Btn look="go" icon="coin" aria-disabled={blocked} aria-label={p && !cant ? `Buy ${p.name} for ${name}, ${amountText(p.price)}` : undefined} onClick={() => void buy()}>{p && !cant ? `Buy for ${amountText(p.price)}` : 'Buy'}</Btn>
      </Till>
    </>
  )
}

/* ---------- The player's ---------- */

/** `children`: between this Christmas and the earlier ones. */
function YourGifts({ state, children }: { state: OfficeState; children: ReactNode }) {
  const { year, list } = state.gifts
  const mine = list.filter((g) => g.to === YOU)
  const now = mine.filter((g) => g.year === year)
  const left = now.filter((g) => !g.given).length
  return (
    <>
      {year !== null && (
        <section>
          <div className="o-row spread"><h3 className="o-text">For you</h3>{left > 0 && <span className="o-dim">{left} to open</span>}</div>
          {now.length ? <Pile state={state} list={now} name="" /> : <p className="o-dim">Nothing for you yet.</p>}
        </section>
      )}
      {year !== null && children}
      <Keepsakes list={mine.filter((g) => g.year !== year)} mine />
      {year === null && <>{!mine.length && <p>You haven’t had any presents yet.</p>}<Closed /></>}
    </>
  )
}

/** Everybody who can get a present, and what they have so far. */
function Team({ state, onPick }: { state: OfficeState; onPick: (id: string) => void }) {
  const { year, list } = state.gifts
  const all = useMemo(() => [{ id: MANAGER as string, name: 'Claude' }, ...state.workers], [state.workers])
  const say = (id: string): ReactNode => {
    const theirs = list.filter((g) => g.to === id && g.year === year)
    const wait = theirs.filter((g) => !g.given).length
    return wait ? <b>{wait} to give</b> : theirs.length ? `${theirs.length} of ${MAX_EACH} given` : 'Nothing yet'
  }
  return (
    <section>
      <div className="o-row spread"><h3 className="o-text">For the team</h3><Safe funds={state.funds} /></div>
      <ul className="o-pile team">
        {all.map((w) => (
          <li key={w.id}>
            <Face look={lookOf(w.id, state)} />
            <div><b>{w.name}</b><span className="o-dim">{say(w.id)}</span></div>
            <Btn aria-label={`Presents for ${w.name}`} onClick={() => onPick(w.id)}>Presents</Btn>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Everything under the tree. */
export function TreePanel({ state, onPerson }: ExtraProps<'presents'>) {
  return (
    <div className="o-scroll">
      <YourGifts state={state}><Team state={state} onPick={(id) => onPerson(id, 'presents')} /></YourGifts>
    </div>
  )
}

/** The player's, with the way to everybody else's. */
export function YourGiftsTab({ state }: { state: OfficeState }) {
  const { open } = useOffice()
  return <YourGifts state={state}><Btn onClick={() => open({ kind: 'presents' })}>Presents for the team</Btn></YourGifts>
}

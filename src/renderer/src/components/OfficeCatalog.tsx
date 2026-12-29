// The shop: one card for each family of the catalogue (shared/catalog), its styles to choose from, and what the player holds.
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { partsOf } from '../../../shared/catalog'
import { find, styleOf, WARE_OF, WARES, type Found, type Hit, type Ware } from '../../../shared/catalog/search'
import { STYLE, STYLES } from '../../../shared/catalog/styles'
import { findSpot, freeFunds, ITEM, KINDS, NOTES, SELL, turned, YOU, type Item, type ItemKind, type OfficeState } from '../../../shared/office'
import { findOutside, noRoomFor, placeOf, swapCost } from '../../../shared/plot'
import { useFormats } from '../state'
import { api } from '../api'
import { DECORATE } from '../office/lines'
import { Decorate, DecorateEntry, onlyOnce, useMoving } from './OfficeDecorate'
import { arrows, short, Strip, Thing } from './catalogUi'
import { FrontPicker, House, LotEditor, PhotoPage, Room, SignEditor } from './OfficeOutside'
import { oops } from './OfficePeople'
import { PetsTab } from './OfficePets'
import { SetLine, SetsTab } from './OfficeSets'
import { Price, Tabs } from './OfficeShops'
import { Btn, Ico, Pick, tooDear } from './OfficeUi'
import './catalog.css'

/** What the player holds while building; with an id it's something that already stood there. */
export interface Hand {
  item: string
  turn: number
  tint: number
  id?: string
}
export type ShopTab = 'all' | ItemKind | 'pets' | 'sets' | 'house'
/** Pages behind a button of the shop. */
type Behind = 'sign' | 'front' | 'lot' | 'photo'
type Sort = 'suggested' | 'price' | 'new'

const TABS: [ShopTab, string][] = [['all', 'All'], ...KINDS, ['pets', 'Pets'], ['sets', 'Styles'], ['house', 'Building']]
/* ---------- What fits, and what's there ---------- */

/** Whether there's a free spot, worked out once for each size until something moves. */
export function useFits(state: OfficeState): (item: string) => boolean {
  return useMemo(() => {
    const known = new Map<string, boolean>()
    return (id) => {
      const i = ITEM[id]
      // Outside, some kinds of things have rules of their own.
      const key = placeOf(id) ? partsOf(id).family!.id : `${i.kind === 'wall' || i.kind === 'floor' ? i.kind : ''} ${i.w} ${i.h} ${!!i.quarter || i.turns === 4}`
      let fits = known.get(key)
      if (fits === undefined) known.set(key, (fits = spotFor(id, 0, state) !== null))
      return fits
    }
  }, [state.items, state.tier, state.lot?.level])
}
/** A free spot, turned another way if it only fits like that. */
function spotFor(item: string, turn: number, state: OfficeState): { x: number; y: number; turn: number } | null {
  const i = ITEM[item]
  const place = placeOf(item)
  if (place) {
    if (noRoomFor(item, state.items, state.tier, state.lot)) return null
    // In the garden, somewhere beside the building; in the car park, near the door.
    const at = findOutside({ item, x: place === 'out' ? 14 : 33, y: place === 'out' ? 24 : 31, turn, tint: 0 }, state.items, state.tier, state.lot?.level)
    return at && { ...at, turn }
  }
  for (const t of i.quarter ? [turn, turn ? 0 : 1] : i.turns === 4 ? [turn, turn > 1 ? 0 : 2] : [turn]) {
    const at = findSpot(item, state.items, state.tier, t)
    if (at) return { ...at, turn: t }
  }
  return null
}

const AGAIN = 8
const againKey = (office: string): string => `office-again-${office}`
/** What was bought last, the newest first. */
function lastBought(office: string): Pick<Hand, 'item' | 'tint'>[] {
  try {
    const all: unknown = JSON.parse(localStorage.getItem(againKey(office)) ?? '[]')
    return Array.isArray(all) ? all.filter((x) => x && Object.hasOwn(ITEM, x.item)).slice(0, AGAIN) : []
  } catch { return [] }
}
export function bought(office: string, { item, tint }: Hand): void {
  localStorage.setItem(againKey(office), JSON.stringify([{ item, tint }, ...lastBought(office).filter((x) => x.item !== item)].slice(0, AGAIN)))
}

/* ---------- What the player holds ---------- */

function Colours({ item, hand, onHand }: { item: Item; hand: Hand; onHand: (h: Hand) => void }) {
  if ((item.tints ?? 0) < 2) return null
  const now = hand.tint % item.tints!
  return (
    <div className="c-strip" role="radiogroup" aria-label="Colour" onKeyDown={arrows}>
      {Array.from({ length: item.tints! }, (_, i) => (
        <button key={i} role="radio" aria-checked={i === now} tabIndex={i === now ? 0 : -1} aria-label={`Colour ${i + 1} of ${item.tints}`} title={`Colour ${i + 1}`} onClick={() => onHand({ ...hand, tint: i })}>
          <Thing item={item} tint={i} turn={hand.turn} box={[46, 38]} />
        </button>
      ))}
    </div>
  )
}

/** Every style of what's in hand, in one row. */
const Styles = ({ ware, hand, onHand }: { ware: Ware; hand: Hand; onHand: (h: Hand) => void }) => (ware.items.length < 2 ? null : (
  <Strip label="Style" value={hand.item} onPick={(item) => onHand({ ...hand, item })} all={ware.items.map((i) => ({ id: i.id, name: `${STYLE[styleOf(i.id)].name}, ${short(i.price)}`, pic: <Thing item={i} turn={hand.turn} box={[46, 38]} /> }))} />
))

const WHERE: Record<string, string> = { wall: ', on the wall', floor: ', on the floor', garden: ', in the garden', parking: ', in the car park' }
/** What the player holds, and what can be done with it. */
export function HandCard({ state, hand, onHand }: { state: OfficeState; hand: Hand; onHand: (h: Hand | null) => void }) {
  const item = ITEM[hand.item]
  const ware = WARE_OF[hand.item]
  const there = hand.id ? state.items.find((i) => i.id === hand.id) : undefined
  const owner = there?.worker === YOU ? 'Your desk' : there?.worker && `${state.workers.find((w) => w.id === there.worker)?.name ?? 'Somebody'}’s desk`
  /** Above zero it costs that much, below it brings that back. */
  const was = there ? ITEM[there.item] : null
  const change = was ? swapCost(was.price, item.price) : 0
  const cost = there ? change : item.price
  const poor = tooDear(state, cost)
  const moving = useMoving()
  const spot = useMemo(() => (there ? null : spotFor(hand.item, hand.turn, state)), [hand.item, hand.turn, !there, state.items, state.tier, state.lot?.level])
  const [busy, setBusy] = useState(false)
  const card = useRef<HTMLElement>(null)
  // Where the shop makes way for it, the keyboard goes along.
  useEffect(() => { left.held = true; if (!document.activeElement || document.activeElement === document.body) card.current?.focus({ preventScroll: true }) }, [])
  const act = async (job: () => Promise<unknown>) => { setBusy(true); try { await job() } catch (e) { oops(e) } finally { setBusy(false) } }
  const place = () => act(async () => {
    await api.office.buy(state.id, { item: hand.item, x: spot!.x, y: spot!.y, turn: spot!.turn, tint: hand.tint })
    bought(state.id, hand)
    onHand(null)
  })
  const says = moving ? `${DECORATE.wait.title}. ${DECORATE.wait.text}.`
    : poor ? `${poor} You can still try it out.`
    : there ? (item.id !== was!.id ? 'Restyle it where it stands, or click a new place for it: that restyles it too.' : 'Click where it should go.')
    : spot ? 'Click a free spot to buy it. Hold Shift to place several.' : noRoomFor(hand.item, state.items, state.tier, state.lot) ?? (placeOf(hand.item) ? 'There’s no free spot for it out there right now.' : 'There’s no free spot for it in here right now.')
  return (
    <section className="o-hand c-hand" ref={card} tabIndex={-1} aria-label={`In your hand: ${item.name}`}>
      <div className="c-hand-top">
        <Thing item={item} tint={hand.tint} turn={hand.turn} box={[96, 80]} />
        <div>
          <h3 className="o-text">{owner || item.name}</h3>
          <div className="o-row">
            {!there && <Price n={item.price} funds={freeFunds(state)} />}
            {hand.id !== NOTES && <span className="o-dim">{item.w} by {item.h}{WHERE[ware?.aisle ?? ''] ?? ''}</span>}
          </div>
          <p className={poor || (!there && !spot && !moving) ? 'o-bad' : 'o-dim'} role="status">{says}</p>
          {item.note && <p className="o-dim c-note">{item.note}</p>}
        </div>
      </div>
      {hand.id !== NOTES && ware && <Styles ware={ware} hand={hand} onHand={onHand} />}
      {hand.id !== NOTES && <Colours item={item} hand={hand} onHand={onHand} />}
      <div className="o-row">
        {!there && <Btn look="go" icon="coin" disabled={!!poor || !spot || busy || moving} title="Buys it and puts it in a free spot. You can move it later" onClick={() => void place()}>Place it for me</Btn>}
        {item.turns && <Btn icon="turn" aria-label="Turn" title="Turn it with < and > (or R)" onClick={() => onHand({ ...hand, turn: turned(hand.item, hand.turn, 1) })} />}
        {there && item.id !== was!.id && <Btn look="go" icon="coin" disabled={!!poor || busy || moving} onClick={() => void act(() => api.office.restyle(state.id, there.id, styleOf(item.id)))}>{change > 0 ? `Restyle for ${short(change)}` : change < 0 ? `Restyle, get ${short(-change)} back` : 'Restyle for free'}</Btn>}
        {there && was && item.id === was.id && !was.fixed && !owner && hand.id !== NOTES && <Btn icon="coin" disabled={busy} onClick={() => void act(() => api.office.sell(state.id, there.id).then(() => onHand(null)))}>Sell for {short(was.price * SELL)}</Btn>}
        <Btn onClick={() => onHand(null)}>Put back</Btn>
      </div>
    </section>
  )
}

/* ---------- The cards ---------- */

interface CardProps {
  ware: Ware
  item: Item
  tint: number
  /** The card is about this one style. */
  exact: boolean
  poor: boolean
  fits: boolean
  /** How many of them stand in the studio. */
  own: number
  on: boolean
  loved: boolean
  /** The one that Tab stops at. */
  stop: boolean
  n: number
  onPick: (w: Ware, i: Item) => void
  onLove: (item: string) => void
}
const Card = memo(function Card({ ware, item, tint, exact, poor, fits, own, on, loved, stop, n, onPick, onLove }: CardProps) {
  useFormats()
  const styles = ware.items.length
  const name = exact ? item.name : ware.name
  const dots = useMemo(() => {
    if (styles < 2) return undefined
    const all = ware.items.map((i, k) => `${STYLE[styleOf(i.id)].materials.main} ${k * 4}px ${k * 4 + 3}px, transparent ${k * 4 + 3}px ${k * 4 + 4}px`)
    return { width: styles * 4 - 1, backgroundImage: `linear-gradient(90deg, ${all.join(', ')})` }
  }, [ware])
  const price = `${exact || styles < 2 ? '' : 'from '}${short(exact ? item.price : ware.from)}`
  return (
    <div className={`c-card ${on ? 'on' : ''}`} role="listitem" data-n={n}>
      <button className="c-pick" aria-pressed={on} tabIndex={stop ? 0 : -1} title={item.note} aria-label={`${name}, ${price}${poor ? ', too dear right now' : ''}${fits ? '' : ', no room'}${styles > 1 ? `, ${styles} styles` : ''}${own ? `, you have ${own}` : ''}`} onClick={() => onPick(ware, item)}>
        <Thing item={item} tint={tint} box={[92, 60]} />
        <b>{name}</b>
        <span className={`o-price ${poor ? 'o-bad' : ''}`}><Ico name="coin" scale={0.75} />{price}</span>
        {dots ? <i className="c-dots" style={dots} /> : <span className="c-one">{item.tints ? `${item.tints} colours` : ''}</span>}
      </button>
      {(own > 0 || !fits) && <span className={`c-tag ${fits ? '' : 'full'}`} aria-hidden>{fits ? `${own}×` : 'No room'}</span>}
      <button className="c-love" tabIndex={stop ? 0 : -1} aria-pressed={loved} aria-label={`Favourite: ${item.name}`} title={loved ? 'Take it off your favourites' : 'Add to your favourites'} onClick={() => onLove(item.id)}><Ico name={loved ? 'heart' : 'noheart'} /></button>
    </div>
  )
})

const ROW = 150
const GAP = 6
/** Cards in rows, of which only those on show are there. The arrow keys walk through all of them. */
function Shelf<T>({ all, children, label }: { all: T[]; children: (x: T, n: number, stop: boolean) => ReactNode; label: string }) {
  const box = useRef<HTMLDivElement>(null)
  const [cols, setCols] = useState(3)
  const [[from, to], setRows] = useState<[number, number]>([0, 6])
  const [at, setAt] = useState(0)
  const go = useRef(false)
  const stop = Math.min(at, all.length - 1)
  useLayoutEffect(() => {
    // The page's own ref isn't there yet.
    const s = box.current!.closest<HTMLElement>('.c-scroll')!
    const look = () => {
      const b = box.current
      if (!b) return
      const top = s.getBoundingClientRect().top - b.getBoundingClientRect().top
      const a = Math.max(0, Math.floor(top / ROW) - 1)
      const z = Math.max(a + 1, Math.ceil((top + s.clientHeight) / ROW) + 1)
      setRows((r) => (r[0] === a && r[1] === z ? r : [a, z]))
      setCols(Math.max(1, Math.floor((b.clientWidth + GAP) / (100 + GAP))))
    }
    look()
    const o = new ResizeObserver(look)
    o.observe(s)
    o.observe(box.current!)
    s.addEventListener('scroll', look, { passive: true })
    return () => { o.disconnect(); s.removeEventListener('scroll', look) }
  }, [all])
  useLayoutEffect(() => {
    if (!go.current) return
    go.current = false
    const card = box.current!.querySelector<HTMLElement>(`[data-n="${stop}"]`)
    card?.querySelector<HTMLElement>('.c-pick')?.focus({ preventScroll: true })
    card?.scrollIntoView({ block: 'nearest' })
  }, [stop])
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return
    const page = Math.max(1, Math.floor(box.current!.closest('.c-scroll')!.clientHeight / ROW)) * cols
    const by = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols, PageDown: page, PageUp: -page, Home: -all.length, End: all.length }[e.key]
    if (!by) return
    e.preventDefault()
    const next = Math.max(0, Math.min(all.length - 1, stop + by))
    if (next !== stop) { go.current = true; setAt(next) }
  }
  const rows = Math.ceil(all.length / cols)
  const mine = Math.floor(stop / cols)
  const seen = Array.from({ length: Math.max(0, Math.min(rows, to) - from) }, (_, i) => from + i)
  // The one with the keyboard stays, or the keyboard would have nowhere to be.
  if (mine >= 0 && mine < rows && !seen.includes(mine)) seen.push(mine)
  return (
    <div ref={box} className="c-shelf" role="list" aria-label={label} style={{ height: Math.max(0, rows * ROW - GAP) }} onKeyDown={onKeyDown} onFocus={(e) => { const n = (e.target as HTMLElement).closest<HTMLElement>('[data-n]')?.dataset.n; if (n && Number(n) !== at) setAt(Number(n)) }}>
      {seen.map((r) => (
        <div key={r} role="none" className="c-row" style={{ top: r * ROW, height: ROW - GAP, gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {all.slice(r * cols, (r + 1) * cols).map((x, i) => children(x, r * cols + i, r * cols + i === stop))}
        </div>
      ))}
    </div>
  )
}

/* ---------- The shop ---------- */

type Filter = 'afford' | 'fits' | 'own' | 'love'
/** How the player left it: with little room, the shop goes away while something is placed. */
const left = { query: '', style: '', sort: 'suggested' as Sort, on: new Set<Filter>(), top: 0, tab: '' as ShopTab | '', held: false }
/** Where the shop opens: where the player was. */
export const shopTab = (): ShopTab => left.tab || 'all'
/** The style each family was looked at in last. */
const looked = new Map<string, string>()

/** Which of its styles a family shows when nobody asked for one: a different one from card to card. */
const first = new Map(WARES.map((w, n) => [w.id, w.items[(n * 7 + 3) % w.items.length]]))
const NOTHING: string[] = []

export function ShopPanel({ state, tab, hand, onTab, onHand }: { state: OfficeState; tab: ShopTab; hand: Hand | null; onTab: (t: ShopTab) => void; onHand: (h: Hand | null) => void }) {
  const [planning, setPlanning] = useState(false)
  const [behind, setBehind] = useState<Behind | null>(null)
  const [query, setQuery] = useState(left.query)
  const [style, setStyle] = useState(left.style)
  const [sort, setSort] = useState(left.sort)
  const [on, setOn] = useState(left.on)
  const scroller = useRef<HTMLDivElement>(null)
  const top = useRef(left.tab === tab ? left.top : 0)
  Object.assign(left, { query, style, sort, on, tab })
  const fits = useFits(state)
  const love = state.favourites ?? NOTHING
  const words = query.trim()
  const page = !words && (tab === 'house' || tab === 'pets' || tab === 'sets') ? tab : null

  const owned = useMemo(() => {
    const n = new Map<string, number>()
    for (const p of state.items) {
      n.set(p.item, (n.get(p.item) ?? 0) + 1)
      const w = WARE_OF[p.item]
      if (w && w.id !== p.item) n.set(w.id, (n.get(w.id) ?? 0) + 1)
    }
    return n
  }, [state.items])

  const { cards, near, hidden } = useMemo(() => {
    const found: Found = words ? find(words) : { hits: WARES.map((ware): Hit => ({ ware })), near: false }
    let hidden = 0
    const cards: { ware: Ware; item: Item; exact: boolean }[] = []
    for (const { ware, only } of found.hits) {
      if (!words && tab !== 'all' && ware.aisle !== tab) continue
      // A style in the search counts for more than the chosen one.
      let items = only ?? ware.items
      if (style && !(only && ware.items.length > 1)) items = items.filter((i) => styleOf(i.id) === style)
      if (!items.length) { if (words) hidden++; continue }
      const all = items.length
      if (on.has('afford')) items = items.filter((i) => i.price <= freeFunds(state))
      if (on.has('fits')) items = items.filter((i) => fits(i.id))
      if (on.has('own')) items = items.filter((i) => owned.has(i.id))
      if (on.has('love')) items = items.filter((i) => love.includes(i.id))
      if (!items.length) { if (all) hidden++; continue }
      if (on.has('love')) { for (const item of items) cards.push({ ware, item, exact: true }); continue }
      const last = looked.get(ware.id)
      cards.push({ ware, item: items.find((i) => i.id === last) ?? (items.includes(first.get(ware.id)!) ? first.get(ware.id)! : items[0]), exact: items.length === 1 && ware.items.length > 1 })
    }
    const price = (c: (typeof cards)[number]) => (c.exact ? c.item.price : c.ware.from)
    if (sort === 'price') cards.sort((a, b) => price(a) - price(b))
    if (sort === 'new') cards.sort((a, b) => Number(!!styleOf(b.item.id)) - Number(!!styleOf(a.item.id)))
    return { cards, near: found.near && (found.all ? 'Here’s everything there is:' : 'This comes closest:'), hidden }
    // `hand`: another style was looked at.
  }, [words, tab, style, sort, on, love, fits, owned, hand?.item, on.has('afford') && freeFunds(state)])

  // A new list starts at its beginning, but the one from before is where it was.
  useLayoutEffect(() => { if (scroller.current) scroller.current.scrollTop = top.current; top.current = 0 }, [words, tab, style, sort, on])
  const latest = useRef({ hand, onHand, love })
  latest.current = { hand, onHand, love }
  const pick = useCallback((ware: Ware, item: Item) => {
    const { hand: h, onHand: set } = latest.current
    looked.set(ware.id, item.id)
    set(h && !h.id && h.item === item.id ? null : { item: item.id, turn: 0, tint: h?.item === item.id ? h.tint : 0 })
  }, [])
  const adore = useCallback((item: string) => void api.office.favourite(state.id, item, !latest.current.love.includes(item)).catch(oops), [state.id])
  const hold = (h: Hand | null) => { const w = h && WARE_OF[h.item]; if (w && h) looked.set(w.id, h.item); onHand(h) }
  const flip = (f: Filter) => {
    const s = new Set(on)
    if (!s.delete(f)) s.add(f)
    setOn(s)
    // The wish list is one list, whatever department things are from.
    if (f === 'love' && s.has(f)) onTab('all')
  }
  // The card of what's in hand stays in sight when the row below it opens.
  useEffect(() => { if (hand) requestAnimationFrame(() => scroller.current?.querySelector('.c-card.on')?.scrollIntoView({ block: 'nearest' })) }, [!hand])

  // With what was in hand gone, or the shop back, the keyboard is on the card it was picked from.
  useEffect(() => {
    if (hand || !left.held) return
    left.held = false
    if (!document.activeElement || document.activeElement === document.body) scroller.current?.querySelector<HTMLElement>('.c-pick[tabindex="0"]')?.focus({ preventScroll: true })
  }, [!hand])

  if (planning) return <Decorate state={state} first={style} onClose={() => { onlyOnce(); setPlanning(false) }} />
  const back = () => setBehind(null)
  const search = (q: string) => { setQuery(q); setBehind(null) }
  if (behind === 'sign') return <SignEditor state={state} onBack={back} />
  if (behind === 'front') return <FrontPicker state={state} onBack={back} />
  if (behind === 'lot') return <LotEditor state={state} onBack={back} onFind={search} />
  if (behind === 'photo') return <PhotoPage state={state} onBack={back} />
  const again = !words && !on.size && !style && tab === 'all' ? lastBought(state.id) : []
  const chip = (f: Filter, text: ReactNode, title: string) => <button className="c-chip" aria-pressed={on.has(f)} title={title} onClick={() => flip(f)}>{text}</button>
  const sum = love.reduce((n, i) => n + ITEM[i].price, 0)
  return (
    <>
      <div className="c-head">
        <label className="c-search">
          <span className="visually-hidden">Search the shop</span>
          <input
            className="o-field" type="search" spellCheck={false} placeholder="Search, as in “gothic chair”" value={query}
            onChange={(e) => { onHand(null); setQuery(e.target.value) }}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && query) { e.stopPropagation(); setQuery('') }
              if (e.key === 'ArrowDown' || e.key === 'Enter') { e.preventDefault(); scroller.current?.querySelector<HTMLElement>('.c-pick')?.focus() }
            }}
          />
          {query && <button className="c-clear" aria-label="Clear the search" title="Clear" onClick={() => setQuery('')}><Ico name="close" /></button>}
        </label>
        <Pick aria-label="My style" title="Show everything in one style" value={style} onChange={(e) => { onHand(null); setStyle(e.target.value) }}>
          <option value="">Any style</option>
          {STYLES.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </Pick>
      </div>
      <div className="c-tabs"><Tabs label="Departments" value={words ? 'all' : tab} all={TABS} onPick={(t) => { onHand(null); setQuery(''); onTab(t) }} /></div>
      {!page && (
        <div className="c-filters" role="group" aria-label="Show only">
          {chip('afford', 'Can afford', 'What the safe has enough for')}
          {chip('fits', 'Fits here', 'What there is a free spot for')}
          {chip('own', 'Owned', 'What stands in the studio already')}
          {chip('love', <><Ico name="heart" />{love.length || ''}</>, 'Favourites')}
          <Pick aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="suggested">Suggested</option>
            <option value="price">Price</option>
            <option value="new">New first</option>
          </Pick>
        </div>
      )}
      <div className="o-scroll c-scroll" role="tabpanel" ref={scroller} onScroll={(e) => { left.top = e.currentTarget.scrollTop }}>
        {page === 'house' ? (
          <House state={state}>
            <section>
              <h3 className="o-text">From outside</h3>
              <div className="o-row">
                <Btn onClick={() => setBehind('sign')}>Sign</Btn>
                <Btn onClick={() => setBehind('front')}>House front</Btn>
                <Btn onClick={() => setBehind('lot')}>Car park</Btn>
                <Btn icon="eye" onClick={() => setBehind('photo')}>Photo</Btn>
              </div>
            </section>
          </House>
        ) : page === 'pets' ? <PetsTab state={state} /> : page === 'sets' ? <SetsTab state={state} onStyle={(id) => { setStyle(id); onTab('all') }} /> : (
          <>
            {tab === 'all' && !words && !on.size && <DecorateEntry state={state} onOpen={() => setPlanning(true)} />}
            {again.length > 0 && (
              <section className="c-again">
                <h3 className="o-text">Again</h3>
                <div className="c-strip">
                  {again.map((x) => <button key={x.item} aria-label={`${ITEM[x.item].name}, ${short(ITEM[x.item].price)}`} title={`${ITEM[x.item].name}, ${short(ITEM[x.item].price)}`} aria-pressed={hand?.item === x.item && !hand.id} onClick={() => hold({ ...x, turn: 0 })}><Thing item={ITEM[x.item]} tint={x.tint} box={[46, 38]} /></button>)}
                </div>
              </section>
            )}
            {!words && (tab === 'garden' || tab === 'parking') && <Room state={state} place={tab === 'garden' ? 'out' : tab}>{tab === 'parking' && <Btn onClick={() => setBehind('lot')}>Change the car park</Btn>}</Room>}
            {!words && style && <SetLine state={state} style={style} />}
            {near && cards.length > 0 && <p role="status">Nothing here is called “{words}”. {near}</p>}
            {on.has('love') && love.length > 0 && <p className="o-dim">All {love.length} together cost {short(sum)}. {tooDear(state, sum) ?? `There’s ${short(state.funds)} in the safe.`}</p>}
            {cards.length > 0 ? (
              <Shelf all={cards} label="Things to buy">
                {({ ware, item, exact }, n, stop) => (
                  <Card
                    key={exact ? item.id : ware.id} ware={ware} item={item} exact={exact} n={n} stop={stop} onPick={pick} onLove={adore}
                    tint={hand?.item === item.id && !hand.id ? hand.tint : 0} poor={(exact ? item.price : ware.from) > freeFunds(state)} fits={fits(item.id)}
                    own={owned.get(exact ? item.id : ware.id) ?? 0} on={!!hand && !hand.id && hand.item === item.id} loved={love.includes(item.id)}
                  />
                )}
              </Shelf>
            ) : (
              <div className="c-none">
                <p>{on.has('love') && !love.length ? 'No favourites yet. The heart on a card puts something on this list, and here you see what it all costs.' : `${hidden === 1 ? 'One thing is' : `${hidden} things are`} hidden by what you chose above.`}</p>
                <Btn onClick={() => { setOn(new Set()); setStyle('') }}>Show everything</Btn>
              </div>
            )}
          </>
        )}
      </div>
      {hand && <HandCard state={state} hand={hand} onHand={hold} />}
    </>
  )
}

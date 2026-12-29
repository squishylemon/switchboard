// Auto decorate, in the shop: a new layout for the office to look at first, and to undo. The planner is in
// shared/arrange.ts, the main process applies what it found, and the sim shows it (preview) and acts it out (movers.ts).
import { useEffect, useMemo, useRef, useState } from 'react'
import { arrangeSoon, stampOf, type Plan, type Wish } from '../../../shared/arrange'
import { STYLES } from '../../../shared/catalog/styles'
import { RECIPES } from '../../../shared/rooms'
import { freeFunds, type OfficeState } from '../../../shared/office'
import { placeOf } from '../../../shared/plot'
import { api } from '../api'
import { drawKey, type Sign } from '../office/contractor'
import { DECORATE, fill } from '../office/lines'
import { paint } from '../room/art'
import { amountText } from '../room/safe'
import { useApp } from '../state'
import { oops } from './OfficePeople'
import { useOffice } from './officePanels'
import { Btn, Pic, Pick, Stepper, Sure, tooDear } from './OfficeUi'

/** What can be spent on new décor, as far as the safe goes. */
const BUDGETS = [0, 0.1, 0.25, 0.5, 1, 2, 5, 10].map((n) => n * 1e6)
const SIGNS: Sign[] = ['old', 'moved', 'turned', 'new']
/** How many plans are tried to find another one than what's on show. */
const TRIES = 4
/** Round sums, so without what's behind the point. */
const round = (n: number): string => amountText(n, true)

const keys = new Map<Sign, HTMLCanvasElement>()
function keyOf(sign: Sign): HTMLCanvasElement {
  let c = keys.get(sign)
  if (!c) keys.set(sign, (c = paint(24, 16, (_, g) => { g.fillStyle = '#4a4660'; g.fillRect(0, 0, 24, 16); drawKey(g, 0, 0, sign) })))
  return c
}


/** The shop comes back under the mouse, so the second half of a double click would pick up what's there. */
export function onlyOnce(): void {
  const next = (e: MouseEvent) => {
    if (e.detail < 2) return window.removeEventListener('click', next, true)
    e.preventDefault()
    e.stopPropagation()
  }
  window.addEventListener('click', next, true)
}

/** Whether the movers are at it. The sim doesn't tell, so this has a look now and then. */
export function useMoving(at?: number): boolean {
  const { sim } = useOffice()
  const [moving, setMoving] = useState(!!sim?.acting)
  useEffect(() => {
    const look = () => setMoving(!!sim?.acting)
    look()
    const t = setInterval(look, 300)
    return () => clearInterval(t)
  }, [sim, at])
  return moving
}

/** The way in, and the way back. */
export function DecorateEntry({ state, onOpen }: { state: OfficeState; onOpen: () => void }) {
  const { arranged } = state
  const { sim } = useOffice()
  const moving = useMoving(arranged?.at)
  const undo = () => api.office.undoArrange(state.id).then((n) => useApp.getState().showToast(n ? fill(DECORATE.undo.done, { n: amountText(n) }) : DECORATE.undo.doneFree, 'info')).catch(oops)
  const ask = arranged && [DECORATE.undo.ask, arranged.cost ? fill(DECORATE.undo.refund, { n: amountText(arranged.cost) }) : DECORATE.undo.free, DECORATE.undo.rest].join(' ')
  return (
    <section className="o-decorate">
      {moving && (
        <div className="o-row spread">
          <span className="o-dim">Heave & Niece are at work.</span>
          <Btn onClick={() => sim?.finish()}>Finish now</Btn>
        </div>
      )}
      <div className="o-row">
        <Btn icon="dice" title={DECORATE.about} onClick={onOpen}>{DECORATE.button}</Btn>
        {ask && <Sure ask={ask} yes={DECORATE.undo.yes} no={DECORATE.undo.no} onYes={undo}>{(open) => <Btn title={DECORATE.undo.limit} onClick={open}>{DECORATE.undo.button}</Btn>}</Sure>}
      </div>
    </section>
  )
}

/** A layout, shown in the office itself; nothing happens until the player agrees. */
export function Decorate({ state, first = '', onClose }: { state: OfficeState; /** The style to begin with. */ first?: string; onClose: () => void }) {
  const { sim } = useOffice()
  const [step, setStep] = useState(() => Math.max(0, BUDGETS.filter((n) => n <= freeFunds(state) * 0.02).length - 1))
  /** Goes up for another layout. */
  const [seed, setSeed] = useState(() => 1 + Math.floor(Math.random() * 1e6))
  const [style, setStyle] = useState(first)
  const [recipe, setRecipe] = useState('')
  const [keep, setKeep] = useState(false)
  const [garden, setGarden] = useState(false)
  const [papers, setPapers] = useState(false)
  const [plan, setPlan] = useState<Plan | null>(null)
  const [looking, setLooking] = useState(true)
  const [busy, setBusy] = useState(false)
  const most = BUDGETS.filter((n) => n <= freeFunds(state)).length - 1
  const budget = BUDGETS[Math.min(step, Math.max(0, most))]
  const now = useRef(state)
  now.current = state
  const shown = useRef({ seed: 0, places: '' })
  const placesOf = (p: Plan): string => `${stampOf(p.items, state.tier)} ${p.add.map((q) => [q.item, q.x, q.y].join()).join(';')}`

  useEffect(() => {
    setLooking(true)
    let over = false
    const look = async () => {
      const { items, tier, sign, wall, floor, ownWalls, ownFloors } = now.current
      const wish: Wish = { items, tier, budget, seed, keep, ...(style ? { style } : {}), ...(recipe ? { recipe } : {}), ...(garden && budget ? { garden, signs: sign } : {}), ...(papers ? { papers: { wall, floor, ownWalls, ownFloors, buy: budget > 0 } } : {}) }
      let p = await arrangeSoon(wish, () => over)
      // Another seed can lead to the same plan. A new budget or style alone doesn't ask for others.
      for (let i = 1; p && i < TRIES && shown.current.seed !== seed && placesOf(p) === shown.current.places; i++) p = await arrangeSoon({ ...wish, seed: seed + i * 7919 }, () => over)
      if (!p) return
      shown.current = { seed, places: placesOf(p) }
      setPlan(p)
      setLooking(false)
    }
    // A moment later, so that the click shows first
    const t = setTimeout(() => void look().catch((e) => { if (!over) { oops(e); setLooking(false) } }), 40)
    return () => { over = true; clearTimeout(t) }
  }, [budget, seed, style, recipe, keep, garden, papers])

  const stamp = useMemo(() => stampOf(state.items, state.tier), [state.items, state.tier])
  const stale = !!plan && plan.from !== stamp
  const same = !!plan && !stale && !plan.add.length && plan.wall === undefined && plan.floor === undefined && stampOf(plan.items, state.tier) === plan.from
  const on = plan && !stale && !same ? plan : null
  useEffect(() => { sim?.preview(on) }, [sim, on])
  useEffect(() => { sim?.tryOn('wall', on?.wall ?? null); sim?.tryOn('floor', on?.floor ?? null) }, [sim, on])
  useEffect(() => () => { sim?.preview(null); sim?.tryOn('wall', null); sim?.tryOn('floor', null) }, [sim])
  const outside = on ? on.add.filter((p) => placeOf(p.item)).length : 0

  const poor = on && tooDear(state, on.cost)
  const signs = useMemo(() => {
    if (!on) return []
    const old = new Map(now.current.items.map((p) => [p.id, p]))
    const moved = on.items.map((p) => { const q = old.get(p.id)!; return q.x !== p.x || q.y !== p.y ? 'moved' : q.turn !== p.turn ? 'turned' : '' })
    const has: Record<Sign, boolean> = { old: moved.includes('moved'), moved: moved.includes('moved'), turned: moved.includes('turned'), new: on.add.length > 0 }
    return SIGNS.filter((s) => has[s])
  }, [on])

  const accept = async () => {
    if (!on || busy) return
    setBusy(true)
    try {
      await api.office.arrange(state.id, on)
      if (!sim?.still) useApp.getState().showToast(DECORATE.coming, 'info')
      onClose()
    } catch (e) {
      oops(e)
      setBusy(false)
    }
  }
  return (
    <div className="o-scroll o-decorate">
      <section>
        <h3 className="o-text">{DECORATE.title}</h3>
        <p>{DECORATE.about}</p>
      </section>
      <section>
        <Stepper label={DECORATE.budget.label} value={budget ? fill(DECORATE.budget.upTo, { n: round(budget) }) : DECORATE.budget.none} onStep={(by) => setStep(Math.max(0, Math.min(most, Math.min(step, most) + by)))} />
        <p className="o-dim">{DECORATE.budget.hint}</p>
        <label className="o-label">
          {DECORATE.recipe.label}
          <Pick value={recipe} onChange={(e) => { setRecipe(e.target.value); if (e.target.value) setStyle('') }}>
            <option value="">{DECORATE.recipe.any}</option>
            {RECIPES.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </Pick>
        </label>
        <p className="o-dim">{RECIPES.find((x) => x.id === recipe)?.about ?? DECORATE.recipe.about}.</p>
        {budget > 0 && (
          <label className="o-label">
            {DECORATE.style.label}
            <Pick value={style} onChange={(e) => setStyle(e.target.value)}>
              <option value="">{recipe ? RECIPES.find((x) => x.id === recipe)!.styles.map((id) => STYLES.find((s) => s.id === id)!.name).join(' and ') : DECORATE.style.any}</option>
              {STYLES.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Pick>
          </label>
        )}
        <label className="o-check"><input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} /><span>{DECORATE.keep}</span></label>
        <label className="o-check"><input type="checkbox" checked={papers} onChange={(e) => setPapers(e.target.checked)} /><span>{DECORATE.papers}</span></label>
        <label className="o-check"><input type="checkbox" checked={garden && budget > 0} disabled={!budget} onChange={(e) => setGarden(e.target.checked)} /><span>{DECORATE.garden} <span className="o-dim">{DECORATE.gardenHint}</span></span></label>
      </section>
      {signs.length > 0 && (
        <ul className="o-signs">
          {signs.map((s) => <li key={s}><Pic img={keyOf(s)} /><span>{DECORATE.key[s]}</span></li>)}
        </ul>
      )}
      {on && !looking && (
        <p>
          {fill(DECORATE.score, { n: on.score })} {fill(DECORATE.scoreNow, { n: on.was })}
          {on.add.length > 0 && ` ${fill(DECORATE.few.inside, { n: on.add.length })}${outside ? `, ${fill(DECORATE.few.garden, { n: outside })}` : ''}.`}
        </p>
      )}
      <p role="status" className={stale || poor ? 'o-bad' : ''}>
        {!plan || looking ? DECORATE.looking : stale ? DECORATE.refused.changed : same ? DECORATE.same : poor ? fill(DECORATE.refused.poor, { n: amountText(plan.cost), why: poor }) : plan.cost ? fill(DECORATE.cost, { n: amountText(plan.cost) }) : DECORATE.free}
      </p>
      <div className="o-foot o-till">
        <Btn look="go" icon={on?.cost ? 'coin' : undefined} disabled={!on || !!poor || looking || busy} onClick={() => void accept()}>{on?.cost ? fill(DECORATE.acceptFor, { n: amountText(on.cost) }) : DECORATE.accept}</Btn>
        <Btn icon="dice" disabled={busy} onClick={() => setSeed(seed + 1)}>{DECORATE.another}</Btn>
        <Btn disabled={busy} onClick={onClose}>{DECORATE.cancel}</Btn>
      </div>
    </div>
  )
}

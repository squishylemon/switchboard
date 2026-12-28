// Auto decorate, in the shop: a new layout for the office to look at first, and to undo. The planner is in
// shared/arrange.ts, the main process applies what it found, and the sim shows it (preview) and acts it out (movers.ts).
import { useEffect, useMemo, useRef, useState } from 'react'
import { arrange, stampOf, type Plan } from '../../../shared/arrange'
import { STYLES } from '../../../shared/catalog/styles'
import type { OfficeState } from '../../../shared/office'
import { api } from '../api'
import { drawKey, type Sign } from '../office/contractor'
import { DECORATE, fill } from '../office/lines'
import { paint } from '../room/art'
import { amountText } from '../room/safe'
import { useApp } from '../state'
import { oops } from './OfficePeople'
import { useOffice } from './officePanels'
import { Btn, Pic, Pick, Stepper, Sure } from './OfficeUi'

/** What can be spent on new décor, as far as the safe goes. */
const BUDGETS = [0, 0.1, 0.25, 0.5, 1, 2, 5, 10].map((n) => n * 1e6)
const SIGNS: Sign[] = ['old', 'moved', 'turned', 'new']
/** How many layouts are tried to find another one than what's on show. */
const TRIES = 6
/** Round sums, so without what's behind the point. */
const round = (n: number): string => amountText(n).replace(/\.?0+(?=[kM])/, '')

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
  const [step, setStep] = useState(() => Math.max(0, BUDGETS.filter((n) => n <= state.funds * 0.01).length - 1))
  /** Goes up for another layout. */
  const [seed, setSeed] = useState(() => 1 + Math.floor(Math.random() * 1e6))
  const [style, setStyle] = useState(first)
  const [plan, setPlan] = useState<Plan | null>(null)
  const [looking, setLooking] = useState(true)
  const [busy, setBusy] = useState(false)
  const most = BUDGETS.filter((n) => n <= state.funds).length - 1
  const budget = BUDGETS[Math.min(step, Math.max(0, most))]
  const now = useRef(state)
  now.current = state
  const shown = useRef({ seed: 0, places: '' })

  // A moment later, so that the click shows first
  useEffect(() => {
    setLooking(true)
    const t = setTimeout(() => {
      const { items, tier } = now.current
      const wish = style ? { style } : {}
      let p = arrange({ items, tier, budget, seed, ...wish })
      // Another seed can lead to the same places, or to how it is now. The budget alone doesn't ask for others.
      const known = (q: Plan) => { const places = stampOf(q.items, tier); return places === q.from || (shown.current.seed !== seed && places === shown.current.places) }
      for (let i = 1; i < TRIES && known(p); i++) p = arrange({ items, tier, budget, seed: seed + i * 7919, ...wish })
      shown.current = { seed, places: stampOf(p.items, tier) }
      setPlan(p)
      setLooking(false)
    }, 40)
    return () => clearTimeout(t)
  }, [budget, seed, style])

  const stamp = useMemo(() => stampOf(state.items, state.tier), [state.items, state.tier])
  const stale = !!plan && plan.from !== stamp
  const same = !!plan && !stale && !plan.add.length && stampOf(plan.items, state.tier) === plan.from
  const on = plan && !stale && !same ? plan : null
  useEffect(() => { sim?.preview(on) }, [sim, on])
  useEffect(() => () => sim?.preview(null), [sim])

  const poor = !!on && on.cost > state.funds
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
        {budget > 0 && (
          <label className="o-label">
            {DECORATE.style.label}
            <Pick value={style} onChange={(e) => setStyle(e.target.value)}>
              <option value="">{DECORATE.style.any}</option>
              {STYLES.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Pick>
          </label>
        )}
      </section>
      {signs.length > 0 && (
        <ul className="o-signs">
          {signs.map((s) => <li key={s}><Pic img={keyOf(s)} /><span>{DECORATE.key[s]}</span></li>)}
        </ul>
      )}
      <p role="status" className={stale || poor ? 'o-bad' : ''}>
        {!plan ? DECORATE.looking : stale ? DECORATE.refused.changed : same ? DECORATE.same : poor ? fill(DECORATE.refused.poor, { n: amountText(plan.cost) }) : plan.cost ? fill(DECORATE.cost, { n: amountText(plan.cost) }) : DECORATE.free}
      </p>
      <div className="o-foot o-till">
        <Btn look="go" icon={on?.cost ? 'coin' : undefined} disabled={!on || poor || looking || busy} onClick={() => void accept()}>{on?.cost ? fill(DECORATE.acceptFor, { n: amountText(on.cost) }) : DECORATE.accept}</Btn>
        <Btn icon="dice" disabled={busy} onClick={() => setSeed(seed + 1)}>{DECORATE.another}</Btn>
        <Btn disabled={busy} onClick={onClose}>{DECORATE.cancel}</Btn>
      </div>
    </div>
  )
}

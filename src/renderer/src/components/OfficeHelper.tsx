// The janitor: hiring one, and the panel about them. No jobs, no model and no thoughts, so neither is the workers' own.
import { useEffect, useState } from 'react'
import { HELPER_RATE, helperOf, rollHelper, type Helper, type HelperShift, type OfficeState } from '../../../shared/office'
import { fmtDate } from '../../../shared/format'
import { api } from '../api'
import { amountText } from '../room/safe'
import { oops } from './OfficePeople'
import { Btn, Figure, Pick, Sure } from './OfficeUi'

type Face = ReturnType<typeof rollHelper>
const SHIFTS: [HelperShift, string][] = [['team', 'With the team'], ['evening', 'Evenings, after work']]

function Hours({ value, onChange }: { value: HelperShift; onChange: (s: HelperShift) => void }) {
  return (
    <label className="o-label">
      Hours
      <Pick value={value} onChange={(e) => onChange(e.target.value as HelperShift)}>
        {SHIFTS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
      </Pick>
    </label>
  )
}

/** Below the applicants. It's there as well when the building is full: they need no desk. */
export function HireHelper({ state }: { state: OfficeState }) {
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e9))
  const [which, setWhich] = useState(0)
  const [name, setName] = useState<string | null>(null)
  const [shift, setShift] = useState<HelperShift>('team')
  const [busy, setBusy] = useState(false)
  const now = helperOf(state)
  const last = state.helpers?.[0]
  const taken = state.workers.map((w) => w.name)
  const faces: Face[] = []
  for (let i = 0; i < 3; i++) faces.push(rollHelper(seed + i * 7919, [...taken, ...faces.map((f) => f.name)]))
  const c = faces[which]
  const act = (what: Promise<void>) => { setBusy(true); what.catch(oops).finally(() => setBusy(false)) }
  if (now) return <section><h3 className="o-text">For the building</h3><p>{now.name} looks after the rooms.</p></section>
  return (
    <section aria-label="For the building">
      <div className="o-row spread">
        <h3 className="o-text">For the building</h3>
        <Btn icon="dice" aria-label="Other janitors" onClick={() => { setSeed(Math.floor(Math.random() * 1e9)); setWhich(0); setName(null) }}>Others</Btn>
      </div>
      <p>A janitor wipes up spills, empties the bins and waters the plants. They need no desk, never get jobs and use no tokens.</p>
      {last && <div className="o-row"><Btn disabled={busy} onClick={() => act(api.office.helper(state.id, 'back'))}>Ask {last.name} back</Btn></div>}
      <div className="o-people">
        {faces.map((x, i) => (
          <button key={x.name} aria-pressed={i === which} onClick={() => { setWhich(i); setName(null) }}>
            <Figure look={x.look} box={[60, 84]} />
            <b className="o-text">{x.name}</b>
          </button>
        ))}
      </div>
      <label className="o-label">
        Name
        <input className="o-field" value={name ?? c.name} maxLength={16} onChange={(e) => setName(e.target.value)} />
      </label>
      <Hours value={shift} onChange={setShift} />
      <div className="o-row">
        <Btn icon="mop" disabled={busy} onClick={() => act(api.office.helper(state.id, 'hire', { name: name?.trim() || c.name, look: c.look, shift }))}>Hire for {amountText(HELPER_RATE)} a day</Btn>
      </div>
      <p className="o-dim">Paid with rent and power. Nothing to pay up front.</p>
    </section>
  )
}

export function HelperPanel({ h, state, doing }: { h: Helper; state: OfficeState; doing: string }) {
  const [name, setName] = useState(h.name)
  useEffect(() => setName(h.name), [h.name])
  const change = (p: { name?: string; shift?: HelperShift }) => void api.office.helper(state.id, 'change', p).catch(oops)
  return (
    <div className="o-scroll">
      <section>
        <div className="o-row">
          <Figure look={h.look} box={[90, 126]} />
          <div>
            <h3 className="o-text">{h.name}</h3>
            <p>Janitor</p>
            <p className="o-dim" role="status">{doing || 'At home'}</p>
          </div>
        </div>
        <p>Looks after the rooms. Never gets jobs from you, and uses no tokens.</p>
      </section>
      <section>
        <h3 className="o-text">Contract</h3>
        <label className="o-label">
          Name
          <input className="o-field" value={name} maxLength={16} onChange={(e) => setName(e.target.value)} onBlur={() => { if (name.trim() && name.trim() !== h.name) change({ name }); else setName(h.name) }} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
        </label>
        <Hours value={h.shift} onChange={(shift) => change({ shift })} />
        <dl className="o-facts">
          <div><dt>Pay</dt><dd>{amountText(HELPER_RATE)} a day</dd></div>
          <div><dt>Hired</dt><dd>{fmtDate(h.hiredAt, { month: 'long', year: true })}</dd></div>
        </dl>
        <p className="o-dim">Paid with rent and power, around the clock like everybody’s wages.</p>
      </section>
      <Sure ask={`Let ${h.name} go? You can ask them back until you hire somebody else.`} yes={`Let ${h.name} go`} onYes={() => void api.office.helper(state.id, 'go').catch(oops)}>
        {(ask) => <Btn look="bad" onClick={ask}>Let {h.name} go…</Btn>}
      </Sure>
    </div>
  )
}

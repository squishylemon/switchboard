// Pay and staff by themselves: what may happen without the player, what's suggested, what happened, and who can be
// asked back. The rules are in main/officeStaff.ts.
import { useState } from 'react'
import { BUILDINGS, ITEM, ROLE, roleName, type OfficeState, type RoleId, type Worker } from '../../../shared/office'
import { backUntil, canUndo, lastDay, RULE, staysNow, type Former, type Say, type StaffEntry, type StaffKind, type StaffRules } from '../../../shared/staff'
import { fmtDate } from '../../../shared/format'
import { api } from '../api'
import type { IconName } from '../office/skin'
import { amountText } from '../room/safe'
import { ago, oops } from './OfficePeople'
import { Btn, Face, Ico, Pick, Sure, tooDear, useNow } from './OfficeUi'

const RAISES_HINT: Record<StaffRules['raises'], string> = {
  off: 'You answer everybody who asks for more.',
  auto: `Accepted when it’s at most ${Math.round((RULE.over - 1) * 100)}% above what’s fair, the first raise in ${RULE.raiseDays} days, and the safe still covers ${RULE.safeDays} days of pay and rent. If not, they ask again later, and nobody minds. Anything higher comes to you.`
}
const HIRING_HINT: Record<Say, string> = {
  off: 'Only you hire.',
  suggest: 'You find a suggestion under Hire when a skill is missing, or when everybody who has it is often busy.',
  auto: `When a skill is missing, or everybody who has it is often busy, somebody joins: at most one a day and two a week, and only if the safe still covers ${RULE.safeDays} days of pay and rent. Never a legend, a marketer or a support specialist.`
}
const LEAVING_HINT: Record<Say, string> = {
  off: 'Only you let people go.',
  suggest: `You get a suggestion on the card of anybody without a job for ${RULE.idle} working days, or when the studio is deep in debt.`,
  auto: `Whoever had no job for ${RULE.idle} working days gets notice, or whoever is needed least when the studio is deep in debt. They leave after 24 opening hours in which pay runs, one a week at most. Never the last one with a skill, a legend, a marketer or support specialist, or anybody with “Stays”, a model or an effort of their own.`
}

const act = (what: Promise<void>): void => void what.catch(oops)

function Choice({ label, value, all, hint, id, onChange }: { label: string; value: string; all: [string, string][]; hint: string; id: string; onChange: (v: string) => void }) {
  return (
    <>
      <label className="o-label">
        {label}
        <Pick value={value} aria-describedby={id} onChange={(e) => onChange(e.target.value)}>
          {all.map(([k, text]) => <option key={k} value={k}>{text}</option>)}
        </Pick>
      </label>
      <p className="o-dim" id={id}>{hint}</p>
    </>
  )
}
const SAY: [Say, string][] = [['off', 'Off'], ['suggest', 'Suggest'], ['auto', 'By itself']]

/** The page "By itself" in the studio's panel. */
export function StaffTab({ state }: { state: OfficeState }) {
  const s = state.staff
  const now = useNow(30_000)
  const set = (rules: Partial<StaffRules>) => act(api.office.staff(state.id, 'rules', rules))
  const going = state.workers.filter((w) => w.notice)
  const about = s.go && state.workers.find((w) => w.id === s.go!.who)
  const most = Array.from({ length: BUILDINGS[BUILDINGS.length - 1].staff }, (_, i) => i + 1)
  return (
    <>
      {(going.length > 0 || about || s.short || s.hire) && (
        <section>
          <h3 className="o-text">Right now</h3>
          {going.map((w) => <Notice key={w.id} w={w} state={state} now={now} />)}
          {about && <GoHint w={about} state={state} />}
          {s.short && <div className="o-talk" role="group" aria-label="Short of money"><p>{s.short}.</p><Btn onClick={() => act(api.office.staff(state.id, 'no', 'short'))}>Not now</Btn></div>}
          {s.hire && <p>{ROLE[s.hire.role].title} wanted: {s.hire.why}.{s.hire.wait ? ` Not yet, because ${s.hire.wait}.` : ' You find people under Hire.'}</p>}
        </section>
      )}
      <section>
        <h3 className="o-text">What happens by itself</h3>
        <p>Fixed rules decide, not Claude, so deciding uses no tokens. Every decision is in the books with its reason.</p>
        <Choice id="staff-raises" label="Raises" value={s.raises} all={[['off', 'Ask me'], ['auto', 'By itself']]} hint={RAISES_HINT[s.raises]} onChange={(v) => set({ raises: v as StaffRules['raises'] })} />
        <Choice id="staff-hiring" label="Hiring" value={s.hiring} all={SAY} hint={HIRING_HINT[s.hiring]} onChange={(v) => set({ hiring: v as Say })} />
        {s.hiring !== 'off' && (
          <label className="o-label">
            At most
            <Pick value={s.most ?? ''} onChange={(e) => set({ most: e.target.value ? Number(e.target.value) : null })}>
              <option value="">As many as fit</option>
              {most.map((n) => <option key={n} value={n}>{n === 1 ? '1 person' : `${n} people`}</option>)}
            </Pick>
          </label>
        )}
        <Choice id="staff-leaving" label="Letting go" value={s.leaving} all={SAY} hint={LEAVING_HINT[s.leaving]} onChange={(v) => set({ leaving: v as Say })} />
        <p className="o-dim">A working day here is one on which the studio finished a job, so a holiday costs nobody their place. Only you can change these three.</p>
      </section>
      <StaffLog state={state} />
    </>
  )
}

/* ---------- On somebody's card ---------- */

function Notice({ w, state, now }: { w: Worker; state: OfficeState; now: number }) {
  const last = lastDay(state, now, w.notice!.left)
  return (
    <div className="o-talk" role="group" aria-label={`${w.name} is leaving`}>
      <h3 className="o-text">{w.name} is leaving</h3>
      <p>{w.notice!.why}. {last ? `The last day is ${fmtDate(last, { weekday: 'long' })} at the earliest.` : `That’s after ${Math.ceil(Math.max(0, w.notice!.left) / 3_600_000)} more opening hours in which pay runs.`} A job ends the notice.</p>
      <Btn look="go" onClick={() => act(api.office.staff(state.id, 'keep', w.id))}>Keep {w.name}</Btn>
    </div>
  )
}

function GoHint({ w, state }: { w: Worker; state: OfficeState }) {
  return (
    <div className="o-talk" role="group" aria-label={`A suggestion about ${w.name}`}>
      <h3 className="o-text">Let {w.name} go?</h3>
      <p>{state.staff.go!.why}. You can ask them back for {RULE.formerDays} days.</p>
      <div className="o-row">
        <Btn onClick={() => act(api.office.staff(state.id, 'no', 'go'))}>No, {w.name} stays</Btn>
        <Btn look="bad" onClick={() => act(api.office.letGo(state.id, w.id))}>Let {w.name} go</Btn>
      </div>
    </div>
  )
}

/** Under somebody's name, on every page about them: a notice, a suggestion, or a hire that can be undone. */
export function StaffNote({ w, state }: { w: Worker; state: OfficeState }) {
  const now = useNow(30_000)
  if (w.notice) return <Notice w={w} state={state} now={now} />
  if (state.staff.go?.who === w.id) return <GoHint w={w} state={state} />
  if (!canUndo(w, now)) return null
  const { fee, desk, why, at } = w.ruled!
  return (
    <div className="o-talk" role="group" aria-label={`Why ${w.name} is here`}>
      <p>Hired by itself: {why}.</p>
      <UndoHire state={state} id={w.id} name={w.name} back={fee + desk} until={at + RULE.undoDays * 86_400_000} />
    </div>
  )
}

function UndoHire({ state, id, name, back, until }: { state: OfficeState; id: string; name: string; back: number; until: number }) {
  return (
    <Sure ask={`Undo hiring ${name}? ${back ? `What was paid for it comes back, up to ${amountText(back)}. ` : ''}${name} can’t be asked back then.`} yes="Undo it" onYes={() => act(api.office.staff(state.id, 'undo', id))}>
      {(ask) => <Btn icon="turn" onClick={ask} title={`Until ${fmtDate(until, { month: 'long' })}`}>Undo hiring {name}…</Btn>}
    </Sure>
  )
}

/** The pin: whoever has it is never let go by the rules. */
export function StaysPin({ w, state }: { w: Worker; state: OfficeState }) {
  const now = useNow(30_000)
  const on = staysNow(w, now)
  const until = typeof w.stays === 'number' && on ? w.stays : null
  return (
    <label className="o-check" title="Never let go by itself, whatever the rules say">
      <input type="checkbox" checked={on} onChange={(e) => act(api.office.staff(state.id, 'stays', w.id, e.target.checked))} />
      Stays{until ? ` until ${fmtDate(until)}` : ''}
    </label>
  )
}

/* ---------- Hiring ---------- */

export function HireHint({ state, onRole }: { state: OfficeState; onRole: (r: RoleId) => void }) {
  const h = state.staff.hire
  if (!h || h.wait) return null
  return (
    <section className="o-talk" aria-label="A suggestion">
      <h3 className="o-text">{ROLE[h.role].title} wanted</h3>
      <p>{h.why}.</p>
      <div className="o-row">
        <Btn look="go" onClick={() => onRole(h.role)}>See who applied</Btn>
        <Btn onClick={() => act(api.office.staff(state.id, 'no', 'hire'))}>No</Btn>
      </div>
    </section>
  )
}

export function FormerList({ state }: { state: OfficeState }) {
  const [busy, setBusy] = useState(false)
  const { former } = state.staff
  if (!former.length) return null
  const desk = state.items.some((i) => i.item === 'desk' && !i.worker) ? 0 : ITEM.desk.price
  const full = state.workers.length >= BUILDINGS[state.tier].staff
  const dear = tooDear(state, desk, !state.workers.length)
  const back = (f: Former) => { setBusy(true); void api.office.staff(state.id, 'back', f.worker.id).catch(oops).finally(() => setBusy(false)) }
  return (
    <section>
      <h3 className="o-text">Former colleagues</h3>
      <p className="o-dim">They come back at their old wage, with their record, friendships, desk design and car.{full ? ' There’s no room for them right now.' : desk ? ` There’s no free desk, so a new one is ${amountText(desk)}.` : ''}{!full && dear && <span className="o-bad"> {dear}</span>}</p>
      <ul className="o-former">
        {[...former].reverse().map((f) => (
          <li key={f.worker.id}>
            <Face look={f.worker.look} />
            <div>
              <b>{f.worker.name}</b>, {roleName(f.worker.role)}, {amountText(f.worker.rate)} a day
              <div className="o-dim">Left {ago(f.at)}. Until {fmtDate(backUntil(f), { month: 'long' })}.</div>
              <div className="o-row">
                <Btn disabled={busy || full || !!dear} onClick={() => back(f)}>Ask {f.worker.name} back</Btn>
                <Sure ask={`Delete everything about ${f.worker.name}? Only the portfolio stays.`} yes="Delete the record" onYes={() => act(api.office.staff(state.id, 'forget', f.worker.id))}>
                  {(ask) => <Btn aria-label={`Delete ${f.worker.name}’s record…`} onClick={ask}>Delete…</Btn>}
                </Sure>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

/* ---------- The books ---------- */

const KIND: Record<StaffKind, [IconName, string]> = {
  raise: ['coin', 'A raise'], later: ['coin', 'No raise yet'], hire: ['hire', 'Joined'], undo: ['home', 'Undone'], notice: ['home', 'Notice'], kept: ['check', 'Stays'], leave: ['home', 'Left'], back: ['hire', 'Is back']
}
const SHOWN = 8

/** What was decided about pay and staff in the last month, and why. */
export function StaffLog({ state }: { state: OfficeState }) {
  const [all, setAll] = useState(false)
  const now = useNow(30_000)
  const list = [...state.staff.log].reverse()
  const undo = (e: StaffEntry) => (e.kind === 'hire' ? state.workers.find((w) => w.id === e.who && canUndo(w, now)) : undefined)
  return (
    <section>
      <h3 className="o-text">Pay and staff</h3>
      {!list.length && <p className="o-dim">Nothing yet. What’s decided by itself shows up here, with the reason.</p>}
      <ul className="o-former">
        {(all ? list : list.slice(0, SHOWN)).map((e, i) => {
          const w = undo(e)
          return (
            <li key={`${e.at} ${e.who} ${e.kind} ${i}`}>
              <Ico name={KIND[e.kind][0]} />
              <div>
                <b>{e.name}</b>, {roleName(e.role)}: {KIND[e.kind][1]}
                <div>{e.why}.</div>
                <div className="o-dim">{ago(e.at)}{e.own ? ', by itself' : ', by you'}</div>
                {w && <UndoHire state={state} id={w.id} name={w.name} back={w.ruled!.fee + w.ruled!.desk} until={w.ruled!.at + RULE.undoDays * 86_400_000} />}
              </div>
            </li>
          )
        })}
      </ul>
      {list.length > SHOWN && <Btn aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show less' : `Show all ${list.length}`}</Btn>}
    </section>
  )
}

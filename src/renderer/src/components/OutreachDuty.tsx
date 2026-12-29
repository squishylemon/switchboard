// What the Marketer and the Support specialist begin by themselves: on or off, how often, what they did
// last and what comes next. And the one program the Marketer may take pictures of.
import { useId } from 'react'
import { DEVLOG_EVERY, ROLES_OUT, type OutreachState, type Role } from '../../../shared/outreach'
import { api } from '../api'
import { useApp } from '../state'
import { Problem, ROLE_NAME, useRun, when } from './outreachParts'

const DOES: Record<Role, string> = {
  marketing: 'Writes a devlog once there’s new work or something new to tell about the next version, and a post right away when a new version is tagged. Several changes go into one post. Without anything new, nothing is written.',
  support: 'Answers new comments and issues, at most every 15 minutes and several at once.'
}
const EVERY: Record<number, string> = { 1: 'At most one a day', 2: 'At most every 2 days', 3: 'At most every 3 days', 7: 'At most one a week' }

const open = (session: string) => {
  useApp.setState({ outreachPage: null })
  void useApp.getState().openSession(session)
}

export function DutyPage({ state }: { state: OutreachState }) {
  return (
    <div className="tab">
      <div className="tab-head"><h2>Working by themselves</h2></div>
      <p className="muted">Switchboard looks for new messages and changes without Claude. Only when there’s something to do does one of them start, and that uses tokens of your plan. They don’t start while your accounts are near a limit. What they write goes through “Approval” as always.</p>
      {ROLES_OUT.map((role) => <OnItsOwn key={role} role={role} state={state} />)}
      {state.duty.programs && <Program state={state} />}
    </div>
  )
}

function OnItsOwn({ role, state }: { role: Role; state: OutreachState }) {
  const id = useId()
  const { busy, error, run } = useRun()
  const { on, working, last, next } = state.duty[role]
  return (
    <section className="out-mode" aria-label={ROLE_NAME[role]}>
      <label className="check out-check">
        <input type="checkbox" checked={on} disabled={busy} aria-describedby={`${id}-d`} onChange={(e) => { const to = e.target.checked; void run(() => api.outreach.duty(state.project, { [role]: to })) }} />
        <span>{ROLE_NAME[role]} <span className="hint" id={`${id}-d`}>{DOES[role]}</span></span>
      </label>
      {role === 'marketing' && on && (
        <div className="out-every">
          <label htmlFor={`${id}-e`}>Devlogs</label>
          <select id={`${id}-e`} className="input" value={state.duty.every} disabled={busy} onChange={(e) => { const every = Number(e.target.value); void run(() => api.outreach.duty(state.project, { every })) }}>
            {DEVLOG_EVERY.map((d) => <option key={d} value={d}>{EVERY[d]}</option>)}
          </select>
        </div>
      )}
      {role === 'marketing' && on && (
        <label className="check out-check">
          <input type="checkbox" checked={state.duty.ahead} disabled={busy} aria-describedby={`${id}-a`} onChange={(e) => { const ahead = e.target.checked; void run(() => api.outreach.duty(state.project, { ahead })) }} />
          <span>Also about what’s coming in the next version <span className="hint" id={`${id}-a`}>A series from the part of your changelog that isn’t released, a few things at a time. Each says that it isn’t out yet and names no date. What’s about security stays out until it’s released. They count as devlogs, so they don’t come more often.</span></span>
        </label>
      )}
      <dl className="out-can">
        <div><dt>Last</dt><dd>{last ? <>{when(last.at)}: {last.title}. {last.result} <button className="link-btn" onClick={() => open(last.session)}>Open the conversation</button></> : 'Nothing yet.'}</dd></div>
        <div><dt>Next</dt><dd role="status">{working ? <>At work now. {next} <button className="link-btn" onClick={() => open(working)}>Open the conversation</button></> : next || 'Switchboard looks within a minute.'}</dd></div>
      </dl>
      <Problem text={error} />
    </section>
  )
}

function Program({ state }: { state: OutreachState }) {
  const { busy, error, run } = useRun()
  const { program } = state.duty
  return (
    <section className="out-mode" aria-label="Pictures of a program">
      <h3>Pictures of a program</h3>
      <p className="hint">The Marketer can take pictures of the project’s pages. If your project is a program, choose it here, and they can take pictures of its window too, never of anything else on your screen. A post with such a picture, or with one of a page from a server on this computer (localhost), always waits for you, also in automatic mode.</p>
      <div className="out-actions start">
        <button className="btn small" disabled={busy} onClick={() => run(() => api.outreach.program(state.project, true))}>{program ? 'Choose another…' : 'Choose a program…'}</button>
        {program && <><span className="hint">{program}</span><button className="btn small ghost" disabled={busy} onClick={() => run(() => api.outreach.program(state.project, false))}>Remove</button></>}
      </div>
      <Problem text={error} />
    </section>
  )
}

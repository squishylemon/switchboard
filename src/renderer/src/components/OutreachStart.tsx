// Has the Marketer or the Support specialist begin on something, says so when one of them is at work
// already, and shows the way to hiring one.
import { useEffect, useState } from 'react'
import { Play, UserPlus } from 'lucide-react'
import { officeOf, outreachRole, type OfficeState } from '../../../shared/office'
import { OUTREACH_TASKS, type OutreachTask, type Role } from '../../../shared/outreach'
import { api } from '../api'
import { useApp } from '../state'
import { ROLE_NAME } from './outreachParts'

/** The studio a new conversation of this project gets, or undefined while it isn't known. */
function useStudio(project: string): OfficeState | undefined {
  const id = useApp((s) => (s.offices ? officeOf(s.offices, null, project) : null))
  const here = useApp((s) => (s.officeId === id ? s.office : null))
  const [other, setOther] = useState<OfficeState>()
  // Only the studio on screen tells when something changes there.
  useEffect(() => {
    if (!id || here) return
    let live = true
    const ask = () => void api.office.state(id).then((o) => live && setOther(o)).catch(() => {})
    ask()
    const t = setInterval(ask, 5000)
    return () => { live = false; clearInterval(t) }
  }, [id, !here])
  return here ?? (other?.id === id ? other : undefined)
}

const TASKS = Object.entries(OUTREACH_TASKS) as [OutreachTask, (typeof OUTREACH_TASKS)[OutreachTask]][]

export function StartTasks({ project, role }: { project: string; role: Role }) {
  const studio = useStudio(project)
  const [busy, setBusy] = useState(false)
  if (!studio) return null
  const who = ROLE_NAME[role]
  if (!studio.founded || !studio.workers.some((w) => outreachRole(w.role) === role)) {
    return (
      <section className="out-begin" aria-label={who}>
        <p className="hint">{studio.founded ? `Nobody in this project’s studio is a ${who} yet.` : `This project has no studio yet. Open one, then hire a ${who}.`}</p>
        <button className="btn small" onClick={() => useApp.getState().hireFor(project, role)}><UserPlus size={13} /> {studio.founded ? `Hire a ${who}…` : 'Open a studio…'}</button>
      </section>
    )
  }
  const jobs = studio.jobs.filter((j) => j.status === 'running' && j.outreach === role)
  const start = async (task: OutreachTask) => {
    if (busy) return
    setBusy(true)
    try {
      await useApp.getState().startOutreach(project, task)
      useApp.setState({ outreachPage: null })
    } catch { /* it said so itself */ }
    setBusy(false)
  }
  return (
    <section className="out-begin" aria-label={who}>
      {jobs.map((j) => (
        <p key={j.id} className="out-at-work" role="status">
          <i aria-hidden /> <span><b>{j.who}</b> is at work: {j.title} <button className="link-btn" onClick={() => { useApp.setState({ outreachPage: null }); void useApp.getState().openSession(j.sessionId) }}>Open the conversation</button></span>
        </p>
      ))}
      <div className="out-begin-row">
        {TASKS.filter(([, t]) => t.role === role).map(([id, t]) => <button key={id} className="btn small" disabled={busy} title={`Starts a new conversation: ${t.text}`} onClick={() => void start(id)}><Play size={13} /> {t.label}</button>)}
      </div>
    </section>
  )
}

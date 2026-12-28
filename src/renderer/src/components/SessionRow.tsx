import { Hourglass } from 'lucide-react'
import type { SessionRuntime, SessionSummary } from '../../../shared/types'
import { useApp } from '../state'
import { accountColor, basename, fmtRel } from '../util'
import { waitsFor } from './Continuing'

/** A session in a list: what it's doing, its title and when it last changed. `details` adds its folder and failures. */
export function SessionRow({ session: s, runtime: rt, active, details }: { session: SessionSummary; runtime?: SessionRuntime; active?: boolean; details?: { folder: boolean } }) {
  const busy = rt && (rt.status === 'running' || rt.status === 'starting' || rt.status === 'waiting')
  const acc = rt?.accountId ?? s.accountId
  const queued = useApp((st) => (st.queueWaits[s.id] ? st.queues[s.id]?.length : 0))
  const limited = rt?.continuing ? waitsFor(rt.continuing) : queued ? `${queued} ${queued === 1 ? 'message goes' : 'messages go'} out when the usage limit has reset.` : ''
  return (
    <button className={`session-row ${active ? 'active' : ''}`} onClick={() => useApp.getState().openSession(s.id)} title={s.title}>
      <span className={`status-dot ${busy ? (rt.status === 'waiting' ? 'waiting' : 'busy') : ''}`} style={!busy && acc ? { background: accountColor(acc) } : undefined} />
      <span className="session-title">{s.title}</span>
      {details?.folder && <span className="session-folder">{basename(s.cwd)}</span>}
      {rt?.pending.length ? (
        <span className="needs-you" title={`${rt.pending.length} request${rt.pending.length === 1 ? '' : 's'} waiting for your approval`}>
          Needs you
        </span>
      ) : limited ? (
        <span className="session-limited" role="img" aria-label={limited} title={limited}>
          <Hourglass size={13} />
        </span>
      ) : details && rt?.status === 'error' ? (
        <span className="session-failed">Failed</span>
      ) : (
        <span className="session-time">{fmtRel(s.updatedAt)}</span>
      )}
    </button>
  )
}

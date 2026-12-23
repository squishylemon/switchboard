import { useMemo, useState } from 'react'
import { ArrowDownToLine, ChevronDown, ChevronRight, SquarePen, Search, Settings, Users } from 'lucide-react'
import { useApp } from '../state'
import { api } from '../api'
import { accountColor, basename, combinedUsage, fmtRel } from '../util'
import { UsageBar } from './UsageBar'
import { UsageEventsSummary } from './UsageEvents'
import type { SessionSummary } from '../../../shared/types'

const PER_GROUP = 6

export default function Sidebar() {
  const sessions = useApp((s) => s.sessions)
  const activeId = useApp((s) => s.activeId)
  const runtimes = useApp((s) => s.runtimes)
  const accounts = useApp((s) => s.accounts)
  const [query, setQuery] = useState('')
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase()
    const filtered = q ? sessions.filter((s) => s.title.toLowerCase().includes(q) || s.cwd.toLowerCase().includes(q)) : sessions
    const map = new Map<string, SessionSummary[]>()
    for (const s of filtered) {
      const key = s.cwd || '(unknown folder)'
      if (!map.has(key)) map.set(key, [])
      map.get(key)!.push(s)
    }
    return [...map.entries()]
  }, [sessions, query])

  const combined = combinedUsage(accounts)
  const signedIn = accounts.filter((a) => a.loggedIn).length

  return (
    <aside className="sidebar">
      <div className="sidebar-head">
        <button className={`new-session-btn ${activeId ? '' : 'on'}`} onClick={() => useApp.getState().openSession(null)} title="New session (Ctrl+N)">
          <SquarePen size={16} /> New session
        </button>
      </div>
      <div className="sidebar-search">
        <label className="search">
          <Search size={14} />
          <input placeholder="Search sessions" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search sessions" />
        </label>
      </div>

      <nav className="session-list" aria-label="Sessions">
        {groups.length === 0 && <div className="empty-hint">{query ? 'No sessions match.' : 'No sessions yet. Start one with New session.'}</div>}
        {groups.map(([cwd, list]) => {
          const isCollapsed = collapsed[cwd]
          const shown = expanded[cwd] ? list : list.slice(0, PER_GROUP)
          return (
            <div className="group" key={cwd}>
              <button className="group-head" title={cwd} onClick={() => setCollapsed((c) => ({ ...c, [cwd]: !c[cwd] }))}>
                {isCollapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
                <span className="group-name">{basename(cwd)}</span>
                <span className="group-count">{list.length}</span>
              </button>
              {!isCollapsed && (
                <>
                  {shown.map((s) => {
                    const rt = runtimes[s.id]
                    const busy = rt && (rt.status === 'running' || rt.status === 'starting' || rt.status === 'waiting')
                    const acc = rt?.accountId ?? s.accountId
                    return (
                      <button
                        key={s.id}
                        className={`session-row ${s.id === activeId ? 'active' : ''}`}
                        onClick={() => useApp.getState().openSession(s.id)}
                        title={s.title}
                      >
                        <span className={`status-dot ${busy ? (rt.status === 'waiting' ? 'waiting' : 'busy') : ''}`} style={!busy && acc ? { background: accountColor(acc) } : undefined} />
                        <span className="session-title">{s.title}</span>
                        {rt?.pending.length ? (
                          <span className="needs-you" title={`${rt.pending.length} request${rt.pending.length === 1 ? '' : 's'} waiting for your approval`}>
                            Needs you
                          </span>
                        ) : (
                          <span className="session-time">{fmtRel(s.updatedAt)}</span>
                        )}
                      </button>
                    )
                  })}
                  {list.length > PER_GROUP && (
                    <button className="show-more" onClick={() => setExpanded((x) => ({ ...x, [cwd]: !x[cwd] }))}>
                      {expanded[cwd] ? 'Show fewer' : `Show ${list.length - PER_GROUP} more`}
                    </button>
                  )}
                </>
              )}
            </div>
          )
        })}
      </nav>

      <div className="sidebar-bottom">
        <button className="usage-widget" onClick={() => useApp.getState().openSettings('usage')} title="Usage for each account">
          <div className="usage-widget-head">
            <Users size={13} />
            <span>
              {signedIn} of {accounts.length} account{accounts.length === 1 ? '' : 's'} signed in
            </span>
          </div>
          <UsageBar compact label="5-hour, average" value={combined.fiveHour} />
          <UsageBar compact label="Weekly, average" value={combined.sevenDay} />
          <UsageEventsSummary accounts={accounts} />
        </button>
        <UpdateRow />
        <button className="sidebar-row" onClick={() => useApp.getState().openSettings()} title="Settings (Ctrl+,)">
          <Settings size={16} /> Settings
        </button>
      </div>
    </aside>
  )
}

/** Shown when an update is ready to install, or available to download from its release page. */
function UpdateRow() {
  const u = useApp((s) => s.update)
  const busy = useApp((s) => Object.values(s.runtimes).some((r) => r.status === 'running' || r.status === 'starting' || r.status === 'waiting'))
  if (!u || (u.status !== 'ready' && !(u.status === 'available' && !u.canInstall))) return null
  const ready = u.status === 'ready'
  const go = () => {
    if (ready && busy && !confirm('A session is still working. Restarting to update stops it. Restart anyway?')) return
    api.installUpdate()
  }
  return (
    <button className="sidebar-row update-row" onClick={go} title={ready ? `Restart Switchboard to install ${u.latestVersion}` : `Open the release page for ${u.latestVersion}`}>
      <ArrowDownToLine size={16} /> {ready ? `Restart to update to ${u.latestVersion}` : `Download ${u.latestVersion}`}
    </button>
  )
}

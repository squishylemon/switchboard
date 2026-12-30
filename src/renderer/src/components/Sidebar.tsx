import { useMemo, useState } from 'react'
import { ArrowDownToLine, ChevronDown, ChevronRight, FolderKanban, LoaderCircle, Plus, SquarePen, Search, Settings, Users } from 'lucide-react'
import { APP_NAME } from '../../../shared/edition'
import { projectFinder } from '../../../shared/projects'
import { useApp, waitsIn } from '../state'
import { basename, combinedUsage } from '../util'
import { SessionRow } from './SessionRow'
import { FiveHourAverage, UsageBar } from './UsageBar'
import { UsageEventsSummary } from './UsageEvents'
import type { SessionSummary } from '../../../shared/types'

const PER_GROUP = 6

export default function Sidebar() {
  const sessions = useApp((s) => s.sessions)
  const projects = useApp((s) => s.projects)
  const assigned = useApp((s) => s.sessionProjects)
  const activeId = useApp((s) => s.activeId)
  const projectPage = useApp((s) => s.projectPage)
  const runtimes = useApp((s) => s.runtimes)
  const accounts = useApp((s) => s.accounts)
  const outreach = useApp((s) => s.outreach)
  const [query, setQuery] = useState('')
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})

  const { byProject, folders } = useMemo(() => {
    const q = query.trim().toLowerCase()
    const has = (text: string) => text.toLowerCase().includes(q)
    const find = projectFinder(projects)
    const byProject = new Map<string, SessionSummary[]>(projects.filter((p) => has(p.name)).map((p) => [p.id, []]))
    const byFolder = new Map<string, SessionSummary[]>()
    for (const s of sessions) {
      const p = find(assigned[s.id], s.cwd)
      if (!has(s.title) && !has(s.cwd) && !(p && has(p.name))) continue
      const map = p ? byProject : byFolder
      const key = p ? p.id : s.cwd || '(unknown folder)'
      if (!map.has(key)) map.set(key, [])
      map.get(key)!.push(s)
    }
    return { byProject, folders: [...byFolder.entries()] }
  }, [sessions, projects, assigned, query])

  const toggle = (key: string) => setCollapsed((c) => ({ ...c, [key]: !c[key] }))
  /** A group's sessions: the newest few, and a button for the rest. */
  const rows = (key: string, list: SessionSummary[]) =>
    !collapsed[key] && (
      <>
        {(expanded[key] ? list : list.slice(0, PER_GROUP)).map((s) => (
          <SessionRow key={s.id} session={s} runtime={runtimes[s.id]} active={s.id === activeId} />
        ))}
        {list.length > PER_GROUP && (
          <button className="show-more" onClick={() => setExpanded((x) => ({ ...x, [key]: !x[key] }))}>
            {expanded[key] ? 'Show fewer' : `Show ${list.length - PER_GROUP} more`}
          </button>
        )}
      </>
    )
  const newProject = () => useApp.setState({ projectDialog: { id: null } })

  const combined = combinedUsage(accounts)
  const signedIn = accounts.filter((a) => a.loggedIn).length

  return (
    <aside className="sidebar">
      <div className="sidebar-head">
        <button className={`new-session-btn ${activeId || projectPage ? '' : 'on'}`} onClick={() => useApp.getState().openSession(null)} title="New session (Ctrl+N)">
          <SquarePen size={16} /> New session
        </button>
      </div>
      <div className="sidebar-search">
        <label className="search">
          <Search size={14} />
          <input spellCheck={false} placeholder="Search sessions" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search sessions" />
        </label>
      </div>

      <nav className="session-list" aria-label="Sessions">
        <div className="section-head">
          <span>Projects</span>
          <button className="icon-btn" onClick={newProject} aria-label="New project" title="New project">
            <Plus size={15} />
          </button>
        </div>
        {projects.length === 0 && !query && (
          <button className="show-more" onClick={newProject}>
            Add your first project
          </button>
        )}
        {projects.map((p) => {
          const list = byProject.get(p.id)
          if (!list) return null
          const w = waitsIn(outreach[p.id])
          const waits = w.drafts + w.reports
          return (
            <div className="group project" key={p.id}>
              <div className={`project-row ${p.id === projectPage ? 'active' : ''}`}>
                <button className="project-toggle" onClick={() => toggle(p.id)} aria-expanded={!collapsed[p.id]} aria-label={`Sessions in ${p.name}`}>
                  {collapsed[p.id] ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
                </button>
                <button className="project-open" onClick={() => useApp.getState().openProject(p.id)} title={p.name}>
                  <FolderKanban size={15} />
                  <span className="group-name">{p.name}</span>
                  <span className="group-count">{list.length}</span>
                </button>
                {!__LITE__ && waits > 0 && (
                  <button className="project-waits" onClick={() => useApp.getState().openOutreach(p.id)} title={`Marketing & support: ${waits} waiting for you`} aria-label={`Marketing & support in ${p.name}: ${waits} waiting for you`}>
                    <span className="waits">{waits}</span>
                  </button>
                )}
              </div>
              {rows(p.id, list)}
            </div>
          )
        })}

        {projects.length > 0 && folders.length > 0 && <div className="section-head">Folders</div>}
        {folders.map(([cwd, list]) => (
          <div className="group" key={cwd}>
            <button className="group-head" title={cwd} onClick={() => toggle(cwd)} aria-expanded={!collapsed[cwd]}>
              {collapsed[cwd] ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
              <span className="group-name">{basename(cwd)}</span>
              <span className="group-count">{list.length}</span>
            </button>
            {rows(cwd, list)}
          </div>
        ))}
        {folders.length === 0 && (query ? !byProject.size : !sessions.length) && (
          <div className="empty-hint">{query ? 'No sessions match.' : 'No sessions yet. Start one with New session.'}</div>
        )}
      </nav>

      <div className="sidebar-bottom">
        <button className="usage-widget" onClick={() => useApp.getState().openSettings('usage')} title="Usage for each account">
          <div className="usage-widget-head">
            <Users size={13} />
            <span>
              {signedIn} of {accounts.length} account{accounts.length === 1 ? '' : 's'} signed in
            </span>
          </div>
          <FiveHourAverage compact label="5-hour, average" combined={combined} />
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
  if (!u) return null
  const installing = u.status === 'installing'
  const ready = installing || u.status === 'ready'
  if (!ready && !(u.status === 'available' && !u.canInstall)) return null
  return (
    <button
      className="sidebar-row update-row"
      disabled={installing}
      onClick={() => useApp.getState().installUpdate()}
      title={ready ? `Install ${u.latestVersion} and open ${APP_NAME} again. It takes a few seconds.` : `Open the release page for ${u.latestVersion}`}
    >
      {installing ? <LoaderCircle size={16} className="spin" /> : <ArrowDownToLine size={16} />}
      {ready ? 'Restart and update' : `Download ${u.latestVersion}`}
      {ready && <span className="update-version">{u.latestVersion}</span>}
    </button>
  )
}

// A project's page: what its sessions are told, which of them need you, and a message box that
// starts a new one.
import { lazy, Suspense, useMemo, useState } from 'react'
import { ExternalLink, Folder, Megaphone, Pencil } from 'lucide-react'
import { projectFinder } from '../../../shared/projects'
import type { Project, SessionRuntime } from '../../../shared/types'
import { api } from '../api'
import { newInProject, projectFolder, useApp, waitsIn } from '../state'
import { basename } from '../util'
import { Composer } from './Composer'
import { SessionRow } from './SessionRow'

const Board = __LITE__ ? null : lazy(() => import('./ProjectBoard'))
const SHOWN = 30
const noop = () => {}

/** The same groups claude.ai sorts a project's threads into. */
const GROUPS = [
  { label: 'Waiting on you', has: (rt?: SessionRuntime) => needsYou(rt) },
  { label: 'Working', has: (rt?: SessionRuntime) => !needsYou(rt) && works(rt) },
  { label: 'Waiting for the limit', has: (rt?: SessionRuntime) => !needsYou(rt) && !works(rt) && !!rt?.continuing },
  { label: 'Idle', has: (rt?: SessionRuntime) => !needsYou(rt) && !works(rt) && !rt?.continuing }
]
const needsYou = (rt?: SessionRuntime) => !!rt && (rt.pending.length > 0 || rt.status === 'waiting' || (rt.status === 'error' && !rt.continuing))
const works = (rt?: SessionRuntime) => !!rt && (rt.status === 'running' || rt.status === 'starting' || rt.backgroundTasks > 0)

export function ProjectView({ project }: { project: Project }) {
  const sessions = useApp((s) => s.sessions)
  const projects = useApp((s) => s.projects)
  const assigned = useApp((s) => s.sessionProjects)
  const runtimes = useApp((s) => s.runtimes)
  const cwd = useApp((s) => projectFolder(s, project.id))
  const waits = useApp((s) => { const w = waitsIn(s.outreach[project.id]); return w.drafts + w.reports })
  const [all, setAll] = useState(false)
  const edit = () => useApp.setState({ projectDialog: { id: project.id } })

  const { mine, folder } = useMemo(() => {
    const find = projectFinder(projects)
    const mine = sessions.filter((s) => find(assigned[s.id], s.cwd)?.id === project.id)
    return { mine, folder: new Set(mine.map((s) => s.cwd)).size > 1 }
  }, [sessions, projects, assigned, project.id])

  return (
    <main className="main">
      <div className="project-page">
        <div className="project-inner">
          <div className="project-title">
            <h1>{project.name}</h1>
            {project.url && (
              <a className="btn" href={project.url} target="_blank" rel="noreferrer">
                Open on claude.ai <ExternalLink size={14} />
              </a>
            )}
            {!__LITE__ && (
              <button className="btn" onClick={() => useApp.getState().openOutreach(project.id)} title="Channels, posts to approve and what people write">
                <Megaphone size={14} /> Marketing & support
                {waits > 0 && <span className="waits" aria-label={`, ${waits} waiting for you`}>{waits}</span>}
              </button>
            )}
            <button className="btn" onClick={edit}>
              <Pencil size={14} /> Edit
            </button>
          </div>
          {project.folders.length > 0 && (
            <div className="project-folders">
              {project.folders.map((f) => (
                <button key={f} className="chip-btn" title={`Open ${f}`} onClick={() => api.openPath(f)}>
                  <Folder size={14} />
                  <span>{basename(f)}</span>
                </button>
              ))}
            </div>
          )}
          {project.instructions && (
            <button className="project-instructions" onClick={edit} title="Edit the instructions">
              <span className="project-label">Instructions</span>
              <span className="project-instructions-text">{project.instructions}</span>
            </button>
          )}
          {Board && <Suspense><Board project={project.id} /></Suspense>}
          {mine.length === 0 && (
            <div className="empty-card">
              No sessions yet. Write a message below to start one.
              {!__LITE__ && <> You can also <button className="link-btn" onClick={() => useApp.getState().setView('office')}>open the project’s office</button> first.</>}
            </div>
          )}
          {GROUPS.map(({ label, has }) => {
            const list = mine.filter((s) => has(runtimes[s.id]))
            if (!list.length) return null
            return (
              <section key={label} className="project-group" aria-label={label}>
                <h2 className="project-label">
                  {label} <span className="group-count">{list.length}</span>
                </h2>
                {(all ? list : list.slice(0, SHOWN)).map((s) => (
                  <SessionRow key={s.id} session={s} runtime={runtimes[s.id]} details={{ folder }} />
                ))}
                {!all && list.length > SHOWN && (
                  <button className="show-more" onClick={() => setAll(true)}>
                    Show {list.length - SHOWN} more
                  </button>
                )}
              </section>
            )
          })}
          {project.url && <p className="hint">Only sessions on this computer are listed here. Claude Code doesn’t let other apps read a claude.ai project, so its cloud threads are on claude.ai.</p>}
        </div>
      </div>
      <Composer sessionKey={newInProject(project.id)} projectId={project.id} cwd={cwd} busy={false} onStop={noop} currentAccount={null} />
    </main>
  )
}

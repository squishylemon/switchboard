import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { Bot, Building2, FolderKanban, LoaderCircle, MessageSquareText, PanelRight, SquareTerminal, TriangleAlert, X } from 'lucide-react'
import { useApp, type View, useFormats } from './state'
import { api } from './api'
import { openTasks, useTasks } from './tasks'
import { activeThemeId, applyTheme, findTheme, resolveTheme } from './theme'
import Sidebar from './components/Sidebar'
import SessionView from './components/SessionView'
import CommandLog from './components/CommandLog'
import TaskPanel from './components/TaskPanel'
import SettingsModal from './components/Settings'
import ProjectDialog from './components/ProjectDialog'
import WhatsNew from './components/WhatsNew'
import { BypassAsk } from './components/BypassAsk'
import { FolderAsk } from './components/FolderAsk'
import { FieldMenus } from './components/FieldMenus'
import { PermissionAlerts } from './components/PermissionCard'
import { AnimatedNumber } from './components/AnimatedNumber'
import { LITE } from '../../shared/edition'
import { fmtNumber } from '../../shared/format'
import { addUsage, emptyUsage, fmtTokensFine, usageByMessage, usageContext, usageTitle, usageTotal } from './util'

// Switchboard Lite is built without it. (The constant itself, or the bundler puts it in after all.)
const Outreach = __LITE__ ? null : lazy(() => import('./components/Outreach'))

function usePrefersDark(): boolean {
  const [dark, setDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const on = () => setDark(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return dark
}

/** Keep the page in the chosen theme (or the one being edited, while the editor is open). */
function useTheme(): void {
  const settings = useApp((s) => s.settings)
  const themes = useApp((s) => s.themes)
  const preview = useApp((s) => s.themePreview)
  const prefersDark = usePrefersDark()
  useEffect(() => {
    const t = preview ? resolveTheme(preview.id, preview.data) : findTheme(activeThemeId(settings, prefersDark), themes)
    applyTheme(t, (c) => api.setWindowChrome(c).catch(() => {}))
  }, [settings?.theme, settings?.themeLight, settings?.themeDark, themes, preview, prefersDark])
}

function Elapsed({ since }: { since: number | null }) {
  const [, tick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 1000)
    return () => clearInterval(t)
  }, [])
  if (!since) return null
  const s = Math.floor((Date.now() - since) / 1000)
  return <span>{s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`}</span>
}

/** Tokens the whole session has used so far, with the current context size in the tooltip. */
function SessionTokens({ sessionId }: { sessionId: string }) {
  const items = useApp((s) => s.transcripts[sessionId])
  const info = useMemo(() => {
    const byMsg = usageByMessage(items ?? [])
    if (!byMsg.size) return null
    let total = emptyUsage()
    let last = null as ReturnType<typeof emptyUsage> | null
    for (const u of byMsg.values()) {
      total = addUsage(total, u)
      last = u
    }
    return { total, context: last ? usageContext(last) + last.output : 0 }
  }, [items])
  if (!info) return null
  return (
    <span
      className="topbar-tokens"
      title={`${usageTitle(info.total, 'Tokens this session has used (what the API reports, cache reads included)')}\n\nContext now: ${fmtNumber(info.context)} tokens`}
    >
      <AnimatedNumber value={usageTotal(info.total)} format={fmtTokensFine} /> tokens
    </span>
  )
}

const VIEWS: [View, typeof Bot, string, string][] = [
  ['chat', MessageSquareText, 'Conversation', 'The conversation'],
  ['office', Building2, 'Office', 'Office: run a studio whose people split up what you ask for']
]
const PROJECT_VIEWS: typeof VIEWS = [
  ['chat', FolderKanban, 'Project', 'The project and its sessions'],
  ['office', Building2, 'Office', 'Office: this project’s studio, also before its first session']
]

function ViewSwitch({ onProject }: { onProject: boolean }) {
  const view = useApp((s) => (onProject && !s.projectOffice ? 'chat' : s.view))
  return (
    <div className="seg view-switch" role="group" aria-label="View">
      {(onProject ? PROJECT_VIEWS : VIEWS).map(([v, Icon, label, title]) => (
        <button
          key={v}
          aria-pressed={view === v}
          aria-label={label}
          title={title}
          onClick={() => v !== view && useApp.getState().setView(v)}
        >
          <Icon size={15} />
        </button>
      ))}
    </div>
  )
}

function Topbar() {
  const activeId = useApp((s) => s.activeId)
  const title = useApp((s) => (s.activeId ? s.sessions.find((x) => x.id === s.activeId)?.title ?? 'Session' : s.projects.find((p) => p.id === s.projectPage)?.name ?? 'New session'))
  const runtime = useApp((s) => (s.activeId ? s.runtimes[s.activeId] : undefined))
  const tasksOpen = useTasks((s) => s.open)
  const logOpen = useApp((s) => s.logOpen) && !tasksOpen
  const onProject = useApp((s) => !s.activeId && !!s.projectPage)
  const busy = !!runtime && ['starting', 'running', 'waiting'].includes(runtime.status)
  const working = runtime?.agents.filter((a) => a.status === 'running') ?? []
  // Of every session, as in the panel. This session's agents are counted as agents, not again as tasks.
  const all = useTasks((s) => s.tasks)
  const tasks = all.filter((t) => t.status === 'running' && !(t.kind === 'agent' && t.sessionId === activeId)).length
  return (
    <header className="topbar">
      <div className="topbar-title">{title}</div>
      {busy && (
        <span className={`topbar-status ${runtime!.status}`} role="status">
          {runtime!.status === 'waiting' ? (
            'Waiting for you'
          ) : (
            <>
              <LoaderCircle size={13} className="spin" />
              {runtime!.status === 'starting' ? 'Starting' : 'Working'} <Elapsed since={runtime!.startedAt} />
            </>
          )}
        </span>
      )}
      {runtime?.status === 'error' && !runtime.continuing && <span className="topbar-status error">Last turn failed</span>}
      {working.length > 0 && (
        <button className="topbar-status" title={working.map((a) => a.description).join('\n')} aria-expanded={tasksOpen} onClick={() => openTasks(!tasksOpen)}>
          <Bot size={14} />
          {working.length} {working.length === 1 ? 'agent' : 'agents'}
        </button>
      )}
      {(tasks > 0 || (all.length > 0 && !working.length)) && (
        <button className="topbar-status" title="Everything that runs in the background, in all sessions: see its output, change or stop it" aria-expanded={tasksOpen} onClick={() => openTasks(!tasksOpen)}>
          {tasks > 0 ? <LoaderCircle size={13} className="spin" /> : <SquareTerminal size={14} />}
          {tasks > 0 ? `${tasks} background ${tasks === 1 ? 'task' : 'tasks'} running` : 'Background tasks'}
        </button>
      )}
      <div className="spacer" />
      {activeId && <SessionTokens key={activeId} sessionId={activeId} />}
      {!LITE && <ViewSwitch onProject={onProject} />}
      <button
        className={`icon-btn ${logOpen ? 'on' : ''}`}
        onClick={() => {
          // They share the side of the window.
          openTasks(false)
          if (!tasksOpen || !useApp.getState().logOpen) useApp.getState().toggleLog()
        }}
        aria-pressed={logOpen}
        aria-label="Command log"
        title={logOpen ? 'Hide the command log' : 'Show the command log: every claude command and message'}
      >
        <PanelRight size={16} />
      </button>
    </header>
  )
}

export default function App() {
  const ready = useApp((s) => s.ready)
  useFormats()
  const tasksOpen = useTasks((s) => s.open)
  const logOpen = useApp((s) => s.logOpen)
  const settingsOpen = useApp((s) => s.settingsOpen)
  const projectDialog = useApp((s) => !!s.projectDialog)
  const whatsNew = useApp((s) => !!s.whatsNew)
  const outreach = useApp((s) => s.outreachPage?.project)
  const toast = useApp((s) => s.toast)
  useTheme()

  useEffect(() => {
    document.documentElement.classList.add(`platform-${navigator.userAgent.includes('Windows') ? 'win32' : navigator.userAgent.includes('Mac') ? 'darwin' : 'linux'}`)
    useApp.getState().init().catch((e) => useApp.getState().showToast(String(e?.message ?? e)))
    const onKey = (e: KeyboardEvent) => {
      if (useApp.getState().projectDialog || useApp.getState().outreachPage) return
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'n') {
        e.preventDefault()
        useApp.getState().closeSettings()
        useApp.getState().openSession(null)
      }
      if ((e.ctrlKey || e.metaKey) && e.key === ',') {
        e.preventDefault()
        useApp.getState().openSettings()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  if (!ready) return <div className="boot" />

  return (
    <div className="app">
      <Sidebar />
      <div className={`workspace ${logOpen || tasksOpen ? 'with-log' : ''}`}>
        <Topbar />
        <div className="workspace-body">
          <SessionView />
          {tasksOpen ? <TaskPanel /> : logOpen && <CommandLog />}
        </div>
      </div>
      {settingsOpen ? <SettingsModal /> : <PermissionAlerts />}
      {Outreach && outreach && <Suspense><Outreach key={outreach} /></Suspense>}
      {projectDialog && <ProjectDialog />}
      {whatsNew && <WhatsNew />}
      <BypassAsk />
      <FolderAsk />
      <FieldMenus />
      {toast && (
        <div className={`toast ${toast.level}`} role="alert">
          <TriangleAlert size={16} />
          <span>{toast.text}</span>
          <button className="icon-btn" aria-label="Dismiss" onClick={() => useApp.setState({ toast: null })}>
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  )
}

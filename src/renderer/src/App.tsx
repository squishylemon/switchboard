import { useEffect, useMemo, useState } from 'react'
import { Bot, Gamepad2, LoaderCircle, PanelRight, TriangleAlert, X } from 'lucide-react'
import { useApp } from './state'
import { api } from './api'
import { activeThemeId, applyTheme, findTheme, resolveTheme } from './theme'
import Sidebar from './components/Sidebar'
import SessionView from './components/SessionView'
import CommandLog from './components/CommandLog'
import SettingsModal from './components/Settings'
import { PermissionAlerts } from './components/PermissionCard'
import { AnimatedNumber } from './components/AnimatedNumber'
import { addUsage, emptyUsage, fmtTokensFine, usageByMessage, usageContext, usageTitle, usageTotal } from './util'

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
      title={`${usageTitle(info.total, 'Tokens this session has used (what the API reports, cache reads included)')}\n\nContext now: ${info.context.toLocaleString()} tokens`}
    >
      <AnimatedNumber value={usageTotal(info.total)} format={fmtTokensFine} /> tokens
    </span>
  )
}

function Topbar() {
  const activeId = useApp((s) => s.activeId)
  const title = useApp((s) => s.sessions.find((x) => x.id === s.activeId)?.title)
  const runtime = useApp((s) => (s.activeId ? s.runtimes[s.activeId] : undefined))
  const logOpen = useApp((s) => s.logOpen)
  const roomOpen = useApp((s) => s.roomOpen)
  const busy = !!runtime && ['starting', 'running', 'waiting'].includes(runtime.status)
  const working = runtime?.agents.filter((a) => a.status === 'running') ?? []
  // Background agents are counted as agents, not again as tasks.
  const tasks = Math.max(0, (runtime?.backgroundTasks ?? 0) - working.filter((a) => a.background).length)
  return (
    <header className="topbar">
      <div className="topbar-title">{activeId ? title ?? 'Session' : 'New session'}</div>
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
      {runtime?.status === 'error' && <span className="topbar-status error">Last turn failed</span>}
      {working.length > 0 && (
        <span className="topbar-status" role="status" title={working.map((a) => a.description).join('\n')}>
          <Bot size={14} />
          {working.length} {working.length === 1 ? 'agent' : 'agents'}
        </span>
      )}
      {!busy && tasks > 0 && (
        <span className="topbar-status" role="status" title="Claude carries on when these finish">
          <LoaderCircle size={13} className="spin" />
          {tasks} background {tasks === 1 ? 'task' : 'tasks'} running
        </span>
      )}
      <div className="spacer" />
      {activeId && <SessionTokens key={activeId} sessionId={activeId} />}
      {activeId && (
        <button
          className={`icon-btn ${roomOpen ? 'on' : ''}`}
          onClick={() => useApp.getState().toggleRoom()}
          aria-pressed={roomOpen}
          aria-label="Room view"
          title={roomOpen ? 'Back to the conversation' : 'Watch Claude work in a pixel-art room'}
        >
          <Gamepad2 size={16} />
        </button>
      )}
      <button
        className={`icon-btn ${logOpen ? 'on' : ''}`}
        onClick={() => useApp.getState().toggleLog()}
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
  const logOpen = useApp((s) => s.logOpen)
  const settingsOpen = useApp((s) => s.settingsOpen)
  const toast = useApp((s) => s.toast)
  useTheme()

  useEffect(() => {
    document.documentElement.classList.add(`platform-${navigator.userAgent.includes('Windows') ? 'win32' : navigator.userAgent.includes('Mac') ? 'darwin' : 'linux'}`)
    useApp.getState().init().catch((e) => useApp.getState().showToast(String(e?.message ?? e)))
    const onKey = (e: KeyboardEvent) => {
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
      <div className={`workspace ${logOpen ? 'with-log' : ''}`}>
        <Topbar />
        <div className="workspace-body">
          <SessionView />
          {logOpen && <CommandLog />}
        </div>
      </div>
      {settingsOpen ? <SettingsModal /> : <PermissionAlerts />}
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

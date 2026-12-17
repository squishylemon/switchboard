import { useEffect } from 'react'
import { useApp } from './state'
import Sidebar from './components/Sidebar'
import SessionView from './components/SessionView'
import CommandLog from './components/CommandLog'
import SettingsModal from './components/Settings'
import { PermissionAlerts } from './components/PermissionCard'
import { TriangleAlert, X } from 'lucide-react'

export default function App() {
  const ready = useApp((s) => s.ready)
  const logOpen = useApp((s) => s.logOpen)
  const settingsOpen = useApp((s) => s.settingsOpen)
  const toast = useApp((s) => s.toast)

  useEffect(() => {
    useApp.getState().init().catch((e) => useApp.getState().showToast(String(e?.message ?? e)))
  }, [])

  if (!ready) return <div className="boot">Starting Switchboard…</div>

  return (
    <div className={`app ${logOpen ? 'with-log' : ''}`}>
      <Sidebar />
      <SessionView />
      {logOpen && <CommandLog />}
      {settingsOpen && <SettingsModal />}
      <PermissionAlerts />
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

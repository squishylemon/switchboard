import { api } from '../api'
import { useApp } from '../state'
import { Transcript } from './Transcript'
import { SetupCard } from './SetupCard'
import { PermissionDock } from './PermissionCard'
import { Composer } from './Composer'

export default function SessionView() {
  const activeId = useApp((s) => s.activeId)
  const session = useApp((s) => s.sessions.find((x) => x.id === s.activeId))
  const items = useApp((s) => (s.activeId ? s.transcripts[s.activeId] : undefined))
  const loading = useApp((s) => (s.activeId ? s.loading[s.activeId] : false))
  const runtime = useApp((s) => (s.activeId ? s.runtimes[s.activeId] : undefined))
  const draftCwd = useApp((s) => s.draftCwd)
  const hasCli = useApp((s) => !!s.info?.claudePath)
  const busy = !!runtime && ['starting', 'running', 'waiting'].includes(runtime.status)

  const stop = () => activeId && api.interrupt(activeId).catch((e) => useApp.getState().showToast(e.message))

  if (!hasCli) {
    return (
      <main className="main">
        <div className="setup-wrap">
          <SetupCard />
        </div>
      </main>
    )
  }

  if (!activeId) {
    return (
      <main className="main">
        <div className="new-session">
          <SetupCard compact />
          <h1>New session</h1>
          <Composer sessionKey="__new" cwd={draftCwd} busy={false} onStop={() => {}} currentAccount={null} />
        </div>
      </main>
    )
  }

  return (
    <main className="main">
      {loading && !items ? <div className="center muted">Loading…</div> : <Transcript sessionId={activeId} items={items ?? []} runtime={runtime} />}
      {runtime?.pending.length ? <PermissionDock pending={runtime.pending} /> : null}
      <Composer
        sessionKey={activeId}
        cwd={session?.cwd ?? draftCwd}
        busy={busy}
        onStop={stop}
        currentAccount={runtime?.accountId ?? session?.accountId ?? null}
      />
    </main>
  )
}

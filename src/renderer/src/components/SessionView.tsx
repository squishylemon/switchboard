import { lazy, Suspense, useCallback } from 'react'
import { api } from '../api'
import type { TranscriptItem } from '../../../shared/types'
import { NEW_SESSION, useApp } from '../state'
import { Transcript } from './Transcript'
import { SetupCard } from './SetupCard'
import { PermissionDock } from './PermissionCard'
import { Composer } from './Composer'
import { ProjectView } from './ProjectView'

// Switchboard Lite is built without the games. (The constant itself, because the bundler doesn't see
// through LITE here and would put them in after all.)
const RoomView = __LITE__ ? null : lazy(() => import('./RoomView'))
const OfficeView = __LITE__ ? null : lazy(() => import('./OfficeView'))
const NONE: TranscriptItem[] = []

export default function SessionView() {
  const activeId = useApp((s) => s.activeId)
  const session = useApp((s) => s.sessions.find((x) => x.id === s.activeId))
  const items = useApp((s) => (s.activeId ? s.transcripts[s.activeId] : undefined))
  const loading = useApp((s) => (s.activeId ? s.loading[s.activeId] : false))
  const runtime = useApp((s) => (s.activeId ? s.runtimes[s.activeId] : undefined))
  const draftCwd = useApp((s) => s.draftCwd)
  const project = useApp((s) => s.projects.find((p) => p.id === s.projectPage))
  const view = useApp((s) => s.view)
  const hasCli = useApp((s) => !!s.info?.claudePath)
  const studio = useApp((s) => (s.office?.founded ? s.office.name : null))
  const busy = !!runtime && ['starting', 'running', 'waiting'].includes(runtime.status)

  const stop = useCallback(() => {
    if (activeId) api.interrupt(activeId).catch((e) => useApp.getState().showToast(e.message))
  }, [activeId])

  if (!hasCli) {
    return (
      <main className="main">
        <div className="setup-wrap">
          <SetupCard />
        </div>
      </main>
    )
  }

  if (!activeId && project) return <ProjectView key={project.id} project={project} />

  // The office is about everything the studio does, so it stays as it is when another session is opened.
  if (view === 'office' && OfficeView) {
    return (
      <main className="main">
        <Suspense fallback={<div className="office" />}>
          <OfficeView sessionId={activeId} />
        </Suspense>
        {runtime?.pending.length ? <PermissionDock pending={runtime.pending} /> : null}
        <Composer
          sessionKey={activeId ?? NEW_SESSION}
          cwd={session?.cwd ?? draftCwd}
          busy={busy}
          onStop={stop}
          currentAccount={runtime?.accountId ?? session?.accountId ?? null}
          placeholder={studio ? `Tell ${studio} what to make` : undefined}
        />
      </main>
    )
  }

  if (!activeId) {
    return (
      <main className="main">
        <div className="new-session">
          <SetupCard compact />
          <h1>New session</h1>
          <Composer sessionKey={NEW_SESSION} cwd={draftCwd} busy={false} onStop={() => {}} currentAccount={null} />
        </div>
      </main>
    )
  }

  return (
    <main className="main">
      {loading && !items ? (
        <div className="center muted">Loading…</div>
      ) : view === 'room' && RoomView ? (
        <Suspense fallback={<div className="room" />}>
          <RoomView key={activeId} sessionId={activeId!} items={items ?? NONE} runtime={runtime} accountId={runtime?.accountId ?? session?.accountId ?? null} />
        </Suspense>
      ) : (
        <Transcript key={activeId} items={items ?? NONE} runtime={runtime} />
      )}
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

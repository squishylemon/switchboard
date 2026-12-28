import { lazy, Suspense, useCallback } from 'react'
import { api } from '../api'
import type { TranscriptItem } from '../../../shared/types'
import { NEW_SESSION, useApp } from '../state'
import { Transcript } from './Transcript'
import { SetupCard } from './SetupCard'
import { PermissionDock } from './PermissionCard'
import { atDesk, useOfficeDesk } from './answering'
import { Composer } from './Composer'
import { ProjectView } from './ProjectView'
import { Guard, plainOf, Unshown } from './Guard'
import { ShieldAlert } from 'lucide-react'

// Switchboard Lite is built without the games. (The constant itself, because the bundler doesn't see
// through LITE here and would put them in after all.)
const RoomView = __LITE__ ? null : lazy(() => import('./RoomView'))
const OfficeView = __LITE__ ? null : lazy(() => import('./OfficeView'))
const NONE: TranscriptItem[] = []

/** Instead of the office or the room when it can't be drawn. */
function Closed({ what, again }: { what: string; again: () => void }) {
  return (
    <div className="center unshown" role="status">
      <p>{what} can’t be shown right now. Your conversation isn’t affected.</p>
      <div className="unshown-actions">
        <button className="btn small" onClick={again}>Try again</button>
        <button className="btn small ghost" onClick={() => useApp.getState().setView('chat')}>Show the conversation</button>
      </div>
    </div>
  )
}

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
  const desk = useOfficeDesk((s) => s.sessions)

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
    // Permissions are given at the computer in there. Until it's there, or when it can't be drawn, their card is here.
    const pending = runtime?.pending.filter((r) => !atDesk(r, desk)) ?? []
    return (
      <main className="main">
        <Guard key="office" fallback={(again) => <Closed what="The office" again={again} />}>
          <Suspense fallback={<div className="office" />}>
            <OfficeView sessionId={activeId} />
          </Suspense>
        </Guard>
        {pending.length ? <PermissionDock pending={pending} /> : null}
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
      {(session?.outside || runtime?.outside) && (
        <div className="outside-note" role="note">
          <ShieldAlert size={16} aria-hidden />
          <p><strong>This conversation works on a stranger’s report.</strong> Claude asks you before every command, every change and every look at the web. That can’t be turned off here, because the report could try to mislead Claude.</p>
        </div>
      )}
      {loading && !items ? (
        <div className="center muted">Loading…</div>
      ) : view === 'room' && RoomView ? (
        <Guard key={`room ${activeId}`} fallback={(again) => <Closed what="The room" again={again} />}>
          <Suspense fallback={<div className="room" />}>
            <RoomView key={activeId} sessionId={activeId!} items={items ?? NONE} runtime={runtime} accountId={runtime?.accountId ?? session?.accountId ?? null} />
          </Suspense>
        </Guard>
      ) : (
        <Guard key={activeId} on={items} fallback={() => <div className="transcript"><div className="transcript-inner"><Unshown what="This conversation" text={() => (items ?? NONE).slice(-100).map((i) => plainOf(i)).join('\n\n')} /></div></div>}>
          <Transcript items={items ?? NONE} runtime={runtime} />
        </Guard>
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

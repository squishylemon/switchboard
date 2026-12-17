import { useEffect, useRef, useState } from 'react'
import { ArrowUp, Folder, FolderOpen, LoaderCircle, Square } from 'lucide-react'
import type { Effort, PermissionMode } from '../../../shared/types'
import { api } from '../api'
import { useApp } from '../state'
import { accountColor, basename, fmtPct, isLimited, planName, usageScore } from '../util'
import { Transcript } from './Transcript'
import { SetupCard } from './SetupCard'
import { PermissionDock } from './PermissionCard'

const EFFORTS: { value: Effort; label: string }[] = [
  { value: 'default', label: 'Effort: default' },
  { value: 'low', label: 'Effort: low' },
  { value: 'medium', label: 'Effort: medium' },
  { value: 'high', label: 'Effort: high' },
  { value: 'xhigh', label: 'Effort: extra high' },
  { value: 'max', label: 'Effort: max' }
]

export const MODES: { value: PermissionMode; label: string }[] = [
  { value: 'default', label: 'Ask before acting' },
  { value: 'auto', label: 'Auto mode' },
  { value: 'acceptEdits', label: 'Accept edits' },
  { value: 'plan', label: 'Plan mode' },
  { value: 'bypassPermissions', label: 'Bypass permissions' }
]

function Elapsed({ since }: { since: number | null }) {
  const [, tick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 1000)
    return () => clearInterval(t)
  }, [])
  if (!since) return null
  return <span>{Math.floor((Date.now() - since) / 1000)}s</span>
}

function Composer({ sessionKey, busy, onStop }: { sessionKey: string; busy: boolean; onStop: () => void }) {
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const ta = useRef<HTMLTextAreaElement>(null)
  const prefs = useApp((s) => s.prefs[sessionKey]) ?? useApp.getState().prefsFor(sessionKey)
  const models = useApp((s) => s.models)
  const accounts = useApp((s) => s.accounts)

  useEffect(() => {
    ta.current?.focus()
  }, [sessionKey])
  useEffect(() => {
    const el = ta.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 280) + 'px'
  }, [text])

  const submit = async () => {
    const t = text.trim()
    if (!t || busy || sending) return
    setSending(true)
    try {
      await useApp.getState().send(t)
      setText('')
    } catch {
      /* toast shown */
    } finally {
      setSending(false)
    }
  }
  const set = (patch: Parameters<ReturnType<typeof useApp.getState>['setPrefs']>[1]) => useApp.getState().setPrefs(sessionKey, patch)

  return (
    <div className="composer">
      <textarea
        ref={ta}
        value={text}
        rows={2}
        placeholder={busy ? 'Claude is working… you can type your next message' : 'Ask Claude to do something'}
        aria-label="Message"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault()
            submit()
          }
        }}
      />
      <div className="composer-bar">
        <select className="select" value={prefs.model} onChange={(e) => set({ model: e.target.value })} aria-label="Model" title="Model">
          {models.map((m) => (
            <option key={m.value} value={m.value} title={m.description}>
              {m.label}
            </option>
          ))}
        </select>
        <select className="select" value={prefs.effort} onChange={(e) => set({ effort: e.target.value as Effort })} aria-label="Effort" title="Effort">
          {EFFORTS.map((x) => (
            <option key={x.value} value={x.value}>
              {x.label}
            </option>
          ))}
        </select>
        <select className="select" value={prefs.permissionMode} onChange={(e) => set({ permissionMode: e.target.value as PermissionMode })} aria-label="Permission mode" title="Permission mode">
          {MODES.map((x) => (
            <option key={x.value} value={x.value}>
              {x.label}
            </option>
          ))}
        </select>
        <select
          className="select"
          value={prefs.accountId ?? ''}
          onChange={(e) => set({ accountId: e.target.value || null })}
          aria-label="Account"
          title="Which account answers. Automatic balances usage across accounts."
        >
          <option value="">Account: automatic</option>
          {accounts
            .filter((a) => a.loggedIn)
            .map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
                {usageScore(a.usage) != null ? ` · ${fmtPct(usageScore(a.usage))}` : ''}
                {isLimited(a) ? ' · limited' : ''}
              </option>
            ))}
        </select>
        <div className="spacer" />
        {busy ? (
          <button className="btn danger" onClick={onStop} aria-label="Stop">
            <Square size={13} /> Stop
          </button>
        ) : (
          <button className="send-btn" onClick={submit} disabled={!text.trim() || sending} aria-label="Send">
            {sending ? <LoaderCircle size={16} className="spin" /> : <ArrowUp size={16} />}
          </button>
        )}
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
  const account = useApp((s) => s.accounts.find((a) => a.id === (runtime?.accountId ?? session?.accountId)))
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
          <p className="muted">Claude works in the folder you pick. The account is chosen for you from whichever has the most headroom.</p>
          <button
            className="folder-pick"
            onClick={async () => {
              const p = await api.pickFolder(draftCwd)
              if (p) useApp.getState().setDraftCwd(p)
            }}
          >
            <FolderOpen size={16} />
            <span className="folder-path">{draftCwd || 'Choose a folder'}</span>
            <span className="muted">Change</span>
          </button>
        </div>
        <Composer sessionKey="__new" busy={false} onStop={() => {}} />
      </main>
    )
  }

  return (
    <main className="main">
      <header className="session-head">
        <div className="session-head-main">
          <div className="session-head-title">{session?.title ?? 'Session'}</div>
          {session?.cwd && (
            <button className="cwd-link" onClick={() => api.openPath(session.cwd)} title={`Open ${session.cwd}`}>
              <Folder size={12} /> {basename(session.cwd)}
            </button>
          )}
        </div>
        <div className="session-head-meta">
          {account && (
            <span className="acct-chip" title={account.email ?? undefined}>
              <span className="dot" style={{ background: accountColor(account.id) }} />
              {account.label}
              {account.subscriptionType && <span className="plan">{planName(account.subscriptionType)}</span>}
            </span>
          )}
          {runtime?.model && <span className="meta-pill">{runtime.model}</span>}
          {busy && (
            <span className={`meta-pill live ${runtime!.status}`}>
              <LoaderCircle size={12} className="spin" />
              {runtime!.status === 'waiting' ? 'Waiting for you' : runtime!.status === 'starting' ? 'Starting' : 'Working'} <Elapsed since={runtime!.startedAt} />
            </span>
          )}
        </div>
      </header>
      {loading && !items ? <div className="center muted">Loading transcript…</div> : <Transcript sessionId={activeId} items={items ?? []} runtime={runtime} />}
      {runtime?.pending.length ? <PermissionDock pending={runtime.pending} /> : null}
      <Composer sessionKey={activeId} busy={busy} onStop={stop} />
    </main>
  )
}

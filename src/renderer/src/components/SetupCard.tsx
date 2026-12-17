import { useEffect, useRef, useState } from 'react'
import { CircleCheck, Download, FolderOpen, LoaderCircle, RefreshCw, TriangleAlert } from 'lucide-react'
import { api } from '../api'
import { useApp } from '../state'

const DOCS = 'https://code.claude.com/docs/en/setup'

/** Shown when the Claude Code CLI can't be found: install it, point to it, or check again. */
export function SetupCard({ compact }: { compact?: boolean }) {
  const info = useApp((s) => s.info)
  const install = useApp((s) => s.install)
  const [checking, setChecking] = useState(false)
  const out = useRef<HTMLPreElement>(null)
  const running = install?.status === 'running'

  useEffect(() => {
    if (out.current) out.current.scrollTop = out.current.scrollHeight
  }, [install?.lines.length])

  const recheck = async () => {
    setChecking(true)
    try {
      const i = await api.detectClaude()
      useApp.setState({ info: i })
      if (!i.claudePath) useApp.getState().showToast('Still not found. Install it, or use “Locate claude…”.', 'info')
    } catch (e) {
      useApp.getState().showToast((e as Error).message)
    } finally {
      setChecking(false)
    }
  }

  const locate = async () => {
    const p = await api.pickFile()
    if (!p) return
    try {
      await api.setSettings({ claudePath: p })
      useApp.setState({ info: await api.info() })
    } catch (e) {
      useApp.getState().showToast((e as Error).message)
    }
  }

  if (info?.claudePath && install?.status !== 'done') return null

  return (
    <div className={`setup-card ${compact ? 'compact' : ''}`}>
      {install?.status === 'done' && info?.claudePath ? (
        <>
          <div className="setup-title ok">
            <CircleCheck size={18} /> Claude Code is installed
          </div>
          <p className="muted">
            {info.claudeVersion ?? 'Installed'} at <code>{info.claudePath}</code>. Next, add an account under Settings → Accounts.
          </p>
        </>
      ) : (
        <>
          <div className="setup-title">
            <Download size={18} /> Claude Code isn’t installed
          </div>
          <p className="muted">
            Switchboard runs the Claude Code CLI for every turn, so it needs <code>claude</code> on this computer. Install it from Anthropic, or point to a copy you already have.
          </p>
          <div className="setup-command">
            <div className="setup-command-label">Runs this command{info?.platform === 'win32' ? ' in PowerShell' : ''}, from {install?.source ?? 'claude.ai'}:</div>
            <code>{install?.command}</code>
          </div>
          <div className="setup-actions">
            <button className="btn primary" disabled={running} onClick={() => api.installClaude().catch((e) => useApp.getState().showToast(e.message))}>
              {running ? <LoaderCircle size={14} className="spin" /> : <Download size={14} />}
              {running ? 'Installing…' : install?.status === 'failed' ? 'Try again' : 'Install Claude Code'}
            </button>
            <button className="btn" disabled={running} onClick={locate}>
              <FolderOpen size={14} /> Locate claude…
            </button>
            <button className="btn" disabled={running || checking} onClick={recheck}>
              <RefreshCw size={14} className={checking ? 'spin' : ''} /> Check again
            </button>
          </div>
          <p className="hint">
            It installs for your user account only (no admin rights) into <code>~/.local/bin</code>. Other ways to install are in the{' '}
            <a href={DOCS} target="_blank" rel="noreferrer">
              setup guide
            </a>
            .
          </p>
          {install?.status === 'failed' && install.error && (
            <div className="acct-error setup-error">
              <TriangleAlert size={14} /> {install.error}
            </div>
          )}
        </>
      )}
      {install && install.lines.length > 0 && (
        <pre className="setup-output" ref={out} aria-label="Installer output" aria-live="polite">
          {install.lines.join('\n')}
        </pre>
      )}
    </div>
  )
}

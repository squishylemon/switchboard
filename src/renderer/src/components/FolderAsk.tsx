// The question about the programs a folder brings along: before the first message there, and from
// Settings → Plugins & connectors or a notice in a session.
import { useEffect, useRef, useState } from 'react'
import { create } from 'zustand'
import type { FolderLook, FolderProgram, PermissionMode } from '../../../shared/types'
import { api } from '../api'
import { basename } from '../util'

interface Asked { cwd: string; look: FolderLook; /** A message waits for the answer. */ sending: boolean; then: (go: boolean) => void }
const useAsk = create<{ now: Asked | null }>(() => ({ now: null }))

/** The user called it off: the message stays where it is, and there's nothing to say about it. */
export class CalledOff extends Error {}

const ask = (cwd: string, look: FolderLook, sending: boolean): Promise<boolean> => {
  useAsk.getState().now?.then(false)
  return new Promise((done) => useAsk.setState({ now: { cwd, look, sending, then: (go) => { useAsk.setState({ now: null }); done(go) } } }))
}

/** Before a message. Bypass never asks; the session says what runs instead (see leavesOut in main/runner.ts). */
export async function folderAsked(cwd: string, sessionId: string | null, mode: PermissionMode): Promise<void> {
  if (mode === 'bypassPermissions' || !cwd) return
  // If it can't be looked at, sending says why, and nothing of the folder starts without an answer.
  const look = await api.lookAtFolder(cwd, sessionId).catch(() => null)
  if (look?.state === 'ask' && !(await ask(cwd, look, true))) throw new CalledOff('Not sent.')
}

/** To look and change it. Whether something was decided. */
export async function openFolderAsk(cwd: string): Promise<boolean> {
  const look = await api.lookAtFolder(cwd).catch(() => null)
  return !!look && look.state !== 'none' && ask(cwd, look, false)
}

const KIND: Record<FolderProgram['kind'], string> = { hook: 'Hook', connector: 'Connector', plugin: 'Plugin', setting: 'Setting', text: 'Agent, command or skill', unread: 'Can’t be checked' }

export function FolderAsk() {
  const now = useAsk((s) => s.now)
  return now && <Ask key={`${now.cwd} ${now.look.print}`} {...now} />
}

function Ask({ cwd, look, sending, then }: Asked) {
  const dialog = useRef<HTMLDialogElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
    cancel.current?.focus()
  }, [])

  const decide = (ok: boolean) => api.decideFolder(cwd, ok, look.print).then(() => then(true), (e) => setError((e as Error).message))
  return (
    <dialog
      ref={dialog}
      className="dialog"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="folder-title"
      aria-describedby="folder-text"
      onClose={() => then(false)}
      onKeyDown={(e) => e.stopPropagation()} // Settings underneath stays open
    >
      <div className="dialog-head">
        <h2 id="folder-title">{look.changed ? `The programs in “${basename(cwd)}” changed` : `“${basename(cwd)}” brings its own programs`}</h2>
      </div>
      <div className="dialog-body">
        <div id="folder-text">
          Claude Code starts these by itself when it works in this folder. They can do everything you can do on this computer. Trust the folder only if you know who made it.
        </div>
        <ul className="folder-runs" tabIndex={0} aria-label="What would run">
          {look.items.map((p, i) => (
            <li key={i}>
              <div><strong>{KIND[p.kind]}: {p.name}</strong> <span className="faint">in {p.file}</span></div>
              {p.run && <code>{p.run}</code>}
            </li>
          ))}
        </ul>
        <p className="hint">Without them, Claude also doesn’t get the folder’s CLAUDE.md, skills and settings. {sending ? 'You can change this later under Settings → Plugins & connectors.' : 'What you choose counts from a session’s next message.'}</p>
        {error && <p className="field-error" role="alert">{error}</p>}
      </div>
      <div className="dialog-foot">
        <button ref={cancel} type="button" className="btn" onClick={() => dialog.current?.close()}>Cancel</button>
        <div className="spacer" />
        <button type="button" className="btn" onClick={() => void decide(false)}>Start without them</button>
        <button type="button" className="btn primary" onClick={() => void decide(true)}>Trust this folder</button>
      </div>
    </dialog>
  )
}

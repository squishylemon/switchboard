// The warning before "Bypass permissions" is turned on, wherever it's picked.
import { useEffect, useRef } from 'react'
import { create } from 'zustand'
import type { PermissionMode } from '../../../shared/types'

const useAsk = create<{ then: (() => void) | null }>(() => ({ then: null }))

/** Go on with `then`, after the user agreed if this turns bypass on. */
export function pickMode(mode: PermissionMode | undefined, now: PermissionMode, then: () => void): void {
  if (mode === 'bypassPermissions' && now !== mode) useAsk.setState({ then })
  else then()
}

export function BypassAsk() {
  const then = useAsk((s) => s.then)
  return then && <Ask then={then} />
}

function Ask({ then }: { then: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const close = () => dialog.current?.close()

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
    cancel.current?.focus()
  }, [])

  return (
    <dialog
      ref={dialog}
      className="dialog"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="bypass-title"
      aria-describedby="bypass-text"
      onClose={() => useAsk.setState({ then: null })}
      onClick={(e) => e.target === e.currentTarget && close()}
      onKeyDown={(e) => e.stopPropagation()} // Settings underneath stays open
    >
      <div className="dialog-head">
        <h2 id="bypass-title">Turn on Bypass permissions?</h2>
      </div>
      <div className="dialog-body" id="bypass-text">
        Claude will run commands and change or delete files anywhere on this computer without asking you. Only use it where nothing important can get lost.
      </div>
      <div className="dialog-foot">
        <div className="spacer" />
        <button ref={cancel} type="button" className="btn" onClick={close}>Cancel</button>
        <button type="button" className="btn danger" onClick={() => { close(); then() }}>Turn it on</button>
      </div>
    </dialog>
  )
}

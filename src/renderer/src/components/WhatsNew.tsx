// What changed. Opens by itself after an update, and from Settings → General → Updates.
import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { isNewer } from '../../../shared/changelog'
import { APP_NAME, LITE } from '../../../shared/edition'
import { allChanges, newChanges } from '../changelog'
import { useApp } from '../state'
import { Markdown } from './Markdown'

export default function WhatsNew() {
  const { from } = useApp((s) => s.whatsNew)!
  const version = useApp((s) => s.update?.currentVersion ?? '')
  const list = from === null ? allChanges() : newChanges(from, version)
  // This version has nothing for Lite, so the newest changes in the list are from an earlier one.
  const nothingNew = LITE && list.length > 0 && isNewer(version, list[0].version)
  const dialog = useRef<HTMLDialogElement>(null)
  const done = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
    done.current?.focus()
  }, [])

  return (
    <dialog
      ref={dialog}
      className="dialog whats-new"
      aria-labelledby="whats-new-title"
      onClose={() => useApp.setState({ whatsNew: null })}
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      onKeyDown={(e) => e.key === 'Escape' && e.stopPropagation()} // Settings underneath stays open
    >
      <div className="whats-new-box">
        <div className="dialog-head">
          <div>
            <h2 id="whats-new-title">{from === null ? `What’s new in ${APP_NAME}` : `${APP_NAME} ${version} is installed`}</h2>
            {from !== null && <p className="muted">{from ? `You had ${from}. Here’s what changed since.` : 'Here’s what changed.'}</p>}
            {from === null && nothingNew && <p className="muted">{`Nothing new for ${APP_NAME} in ${version}. These are the earlier changes.`}</p>}
          </div>
          <button type="button" className="icon-btn" aria-label="Close" onClick={() => dialog.current?.close()}>
            <X size={16} />
          </button>
        </div>
        <div className="dialog-body" tabIndex={0} role="region" aria-label="Changes">
          {list.map((v) => (
            <section key={v.version}>
              {(list.length > 1 || nothingNew) && <h3 className="whats-new-version">{v.version}</h3>}
              <Markdown text={v.text} />
            </section>
          ))}
        </div>
        <div className="dialog-foot">
          <a href="https://github.com/squishylemon/switchboard/releases" target="_blank" rel="noreferrer">
            All releases on GitHub
          </a>
          <button ref={done} type="button" className="btn primary" onClick={() => dialog.current?.close()}>
            Got it
          </button>
        </div>
      </div>
    </dialog>
  )
}

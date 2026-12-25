// What's left of the window when a bug takes all of it. It never reloads by itself: if the bug is still
// there afterwards, that would go round and round.
import { APP_NAME } from '../../../shared/edition'
import { useApp } from '../state'
import { asText, Plain } from './Guard'

/** What was typed but not sent. It's only in this window, so a reload loses it. */
function unsent(): string {
  try {
    const { drafts, queues } = useApp.getState()
    return [...Object.values(queues).flat(), ...Object.values(drafts)].map((m) => asText(m?.text ?? '').trim()).filter(Boolean).join('\n\n')
  } catch {
    return ''
  }
}

export function Crashed() {
  const text = unsent()
  return (
    <main className="crashed">
      <div className="crashed-bar" />
      <div className="crashed-body" role="alert">
        <h1>{APP_NAME} can’t show this window</h1>
        <p>Reloading only restarts the window. Sessions that are running carry on.</p>
        {text && (
          <>
            <p>These messages aren’t sent yet, and a reload loses them. Copy what you want to keep:</p>
            <Plain text={text} />
          </>
        )}
        <button className="btn primary" autoFocus onClick={() => location.reload()}>
          Reload
        </button>
      </div>
    </main>
  )
}

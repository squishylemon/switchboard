// Messages that wait above the message box: for Claude to finish, or for a usage limit to reset.
import { useEffect, useState } from 'react'
import { ArrowDown, ArrowUp, Pencil, X } from 'lucide-react'
import type { QueuedMessage } from '../../../shared/types'
import { api } from '../api'
import { useApp } from '../state'
import { atTime, busyText, nameOf, timeLeft, upper } from './Continuing'
import { displayModel, MODES } from './Composer'

const HELD: Record<NonNullable<QueuedMessage['held']>, string> = {
  stopped: 'Paused, so nothing goes out until you resume.',
  failed: 'Paused, because Claude didn’t finish what came before.',
  off: 'Paused at a usage limit, because “Continue by itself after a limit” is off in Settings.',
  late: 'Paused, because the usage limit reset more than a day ago.',
  closed: 'Paused, because Switchboard was closed while Claude was working.',
  unsure: 'Paused, because Switchboard ended unexpectedly. Check in the conversation whether the first one already went out.'
}

const act = (p: Promise<unknown>) => p.catch((e) => useApp.getState().showToast((e as Error).message))
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

export function MessageQueue({ sessionId, busy }: { sessionId: string; busy: boolean }) {
  const queue = useApp((s) => s.queues[sessionId])
  const waits = useApp((s) => s.queueWaits[sessionId])
  const continuing = useApp((s) => s.runtimes[sessionId]?.continuing)
  const agents = useApp((s) => !!s.runtimes[sessionId]?.agents.some((a) => a.background && a.status === 'running'))
  const account = useApp((s) => (waits && s.accounts.length > 1 ? s.accounts.find((a) => a.id === waits.accountId)?.label : undefined))
  const [now, setNow] = useState(Date.now)
  const [changing, setChanging] = useState<string | null>(null)
  const at = waits?.at ?? continuing?.at
  useEffect(() => {
    if (!at) return
    const tick = () => setNow(Date.now())
    tick()
    const t = setInterval(tick, 1000)
    return () => clearInterval(t)
  }, [at])
  if (!queue?.length) return null

  const next = queue.find((m) => !m.held)
  const held = queue.find((m) => m.held)?.held
  const status = !next ? HELD[held!]
    : next.state === 'sending' ? 'Sending…'
    : next.id === changing ? 'The next one goes out once you’ve finished changing it.'
    : next.problem ? 'The next message can’t go out yet.'
    : continuing?.limit === 'busy' ? `${busyText(continuing, now)}. Goes out after Claude has continued.`
    : continuing ? 'Goes out after Claude has continued.'
    : busy ? 'Goes out when Claude finishes.'
    : agents ? 'Goes out when Claude’s agents finish.'
    : waits ? `${upper(nameOf(waits.limit))} reached${account ? ` on ${account}` : ''}. The next message goes out ${waits.at > now ? `${atTime(waits.at, now)}, in ${timeLeft(waits.at - now)}` : 'in a moment'}.`
    : 'Goes out in a moment.'
  return (
    <section className="queue" aria-label="Queued messages">
      <div className="queue-head">
        <p><b>{plural(queue.length, 'message')} waiting.</b> {status}</p>
        {held && <button className="btn small" onClick={() => act(api.queue.resume(sessionId))}>Resume</button>}
        {next && <button className="btn small ghost" title="Nothing goes out until you resume" onClick={() => act(api.queue.pause(sessionId))}>Pause</button>}
      </div>
      <ol className="queue-list">
        {queue.map((m, i) => (
          <Queued key={m.id} sessionId={sessionId} m={m} first={i === 0} last={i === queue.length - 1} sendNow={continuing ? null : busy ? 'Send now' : 'Try now'} paused={!!m.held && !!next} onEditing={setChanging} />
        ))}
      </ol>
    </section>
  )
}

function Queued({ sessionId, m, first, last, sendNow, paused, onEditing }: { sessionId: string; m: QueuedMessage; first: boolean; last: boolean; sendNow: string | null; paused: boolean; onEditing: (id: string | null) => void }) {
  const [text, setText] = useState<string | null>(null)
  const [trying, setTrying] = useState(false)
  const models = useApp((s) => s.models)
  const prefs = useApp((s) => s.prefs[sessionId]) ?? useApp.getState().prefsFor(sessionId)
  const account = useApp((s) => s.accounts.find((a) => a.id === m.accountId)?.label)
  const editing = text !== null
  // It doesn't go out while it's being changed, and does again when this is left in any way.
  useEffect(() => {
    if (!editing) return
    onEditing(m.id)
    void act(api.queue.editing(m.id, true))
    return () => {
      onEditing(null)
      void act(api.queue.editing(m.id, false))
    }
  }, [editing, m.id, onEditing])

  const sending = m.state === 'sending'
  // What it goes out with, where that isn't what the message box shows now.
  const own = [
    m.model !== prefs.model && (displayModel(models, m.model)?.label ?? m.model),
    m.effort !== prefs.effort && `Effort: ${m.effort}`,
    m.permissionMode !== prefs.permissionMode && MODES.find((x) => x.value === m.permissionMode)?.label,
    m.accountId !== prefs.accountId && (m.accountId ? account : 'Any account'),
    m.fast !== prefs.fast && (m.fast ? 'Fast mode' : 'Without fast mode')
  ].filter(Boolean)
  const about = [paused && 'Paused', m.text && m.files.length > 0 && plural(m.files.length, 'attachment'), ...own].filter(Boolean)
  const save = async () => {
    try {
      await api.queue.edit(sessionId, m.id, text!)
      setText(null)
    } catch (e) {
      useApp.getState().showToast((e as Error).message)
    }
  }
  const name = (m.text || m.files[0] || '').slice(0, 60)

  if (editing) {
    return (
      <li className="queued">
        <div className="queued-body">
          <textarea
            className="input" rows={Math.min(8, text.split('\n').length + 1)} value={text} autoFocus aria-label="Edit queued message"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return
              if (e.key === 'Escape') setText(null)
              else if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void save() }
            }}
          />
          <div className="queued-edit">
            <button className="btn small" disabled={!text.trim() && !m.files.length} onClick={save}>Save</button>
            <button className="btn small ghost" onClick={() => setText(null)}>Cancel</button>
          </div>
        </div>
      </li>
    )
  }
  return (
    <li className="queued">
      <div className="queued-body">
        <div className="queued-text">{m.text || m.files.join(', ')}</div>
        {m.problem && <p className="queued-problem">{m.problem}</p>}
        <div className="queued-meta">
          {sending ? 'Sending…' : (
            <>
              {about.join(' · ')}{about.length > 0 && sendNow && ' · '}
              {sendNow && (
                <button
                  className="link-btn" disabled={trying}
                  title={sendNow === 'Send now' ? 'Give this to Claude now; it reads it at its next step' : 'Check the usage again and send this without waiting'}
                  onClick={() => { setTrying(true); void act(api.queue.send(sessionId, m.id)).finally(() => setTrying(false)) }}
                >
                  {sendNow}
                </button>
              )}
            </>
          )}
        </div>
      </div>
      <div className="queued-actions">
        {!(first && last) && (
          <>
            <button className="icon-btn" aria-label={`Move up: ${name}`} title="Move up" disabled={sending || first} onClick={() => act(api.queue.move(sessionId, m.id, -1))}><ArrowUp size={14} /></button>
            <button className="icon-btn" aria-label={`Move down: ${name}`} title="Move down" disabled={sending || last} onClick={() => act(api.queue.move(sessionId, m.id, 1))}><ArrowDown size={14} /></button>
          </>
        )}
        <button className="icon-btn" aria-label={`Edit: ${name}`} title="Edit" disabled={sending} onClick={() => setText(m.text)}><Pencil size={14} /></button>
        <button className="icon-btn" aria-label={`Remove: ${name}`} title="Remove" disabled={sending} onClick={() => act(api.queue.remove(sessionId, m.id))}><X size={14} /></button>
      </div>
    </li>
  )
}

// What came in: comments and issues, and the log. The reports made of them are in OutreachReports.tsx. What
// people outside wrote is only ever plain text here, and their links ask before they open.
import { useState } from 'react'
import { Check, RefreshCw, Reply, Undo2 } from 'lucide-react'
import { channelIn, channelVia } from '../../../shared/services'
import type { Item, OutreachEvent, OutreachState, Role } from '../../../shared/outreach'
import { fmtDate, fmtTime } from '../../../shared/format'
import { api } from '../api'
import { useApp } from '../state'
import { StartTasks } from './OutreachStart'
import { PageLink, Problem, ROLE_NAME, Said, SaidText, answer, connectionOf, isSetUp, nameOf, useRun, when, ago } from './outreachParts'
import { visible } from './requests'

const PAGE = 40
const KIND = { issue: 'Issue', comment: 'Comment' }

export function Who({ item }: { item: Item }) {
  return (
    <p className="out-by">
      <b><Said text={item.author} /></b> <span className="faint">{KIND[item.kind]} on {nameOf(item.channel)}, <time title={when(item.at)}>{ago(item.at)}</time></span>
    </p>
  )
}

export function InboxPage({ state }: { state: OutreachState }) {
  const [done, setDone] = useState(false)
  const [channel, setChannel] = useState('')
  const [shown, setShown] = useState(PAGE)
  const { busy, error, run } = useRun()
  const readable = state.connections.filter((c) => c.status === 'connected' && (channelVia(c.channel, c.via)?.can.issues.way === 'direct' || channelVia(c.channel, c.via)?.can.comments.way === 'direct'))
  const from = [...new Set(state.items.map((i) => i.channel))]
  const list = state.items.filter((i) => !!i.handledAt === done && (!channel || i.channel === channel))
  const read = Math.max(0, ...readable.map((c) => c.readAt ?? 0))
  return (
    <div className="modal-body">
      <div className="tab">
        <div className="tab-head">
          <h2>Inbox</h2>
          {readable.length > 0 && (
            <span className="out-line">
              <span className="hint">{read ? `Read ${ago(read)}` : 'Not read yet'}</span>
              <button className="btn small" disabled={busy} onClick={() => run(() => Promise.all(readable.map((c) => api.outreach.read(state.project, c.id))))}><RefreshCw size={13} className={busy ? 'spin' : ''} /> Read now</button>
            </span>
          )}
        </div>
        <p className="muted">What people write on your channels. Everything is shown as plain text. Links open only after you’ve seen the whole address.</p>
        <Problem text={error} />
        {readable.length > 0 && <StartTasks project={state.project} role="support" />}
        {state.items.length > 0 && (
          <div className="out-filter">
            <div className="seg" role="group" aria-label="Show">
              <button aria-pressed={!done} onClick={() => { setDone(false); setShown(PAGE) }}>To do <span className="group-count faint">{state.items.filter((i) => !i.handledAt).length}</span></button>
              <button aria-pressed={done} onClick={() => { setDone(true); setShown(PAGE) }}>Done</button>
            </div>
            {from.length > 1 && (
              <select className="select" aria-label="Channel" value={channel} onChange={(e) => setChannel(e.target.value)}>
                <option value="">All channels</option>
                {from.map((c) => <option key={c} value={c}>{nameOf(c)}</option>)}
              </select>
            )}
          </div>
        )}
        {list.slice(0, shown).map((i) => <Incoming key={i.id} i={i} state={state} />)}
        {list.length > shown && <button className="btn small out-start" onClick={() => setShown(shown + PAGE)}>Show {Math.min(PAGE, list.length - shown)} more</button>}
        {!list.length && (
          <div className="empty-card">
            {state.items.length ? (done ? 'Nothing is done yet.' : 'Nothing is left to do here.') : readable.length ? 'Nothing has come in yet. Switchboard looks every ten minutes while it’s open.' : (
              <>Connect a channel that can be read, for example GitHub or YouTube. <button className="link-btn" onClick={() => useApp.getState().openOutreach(state.project, 'channels')}>Go to Channels</button></>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function Incoming({ i, state }: { i: Item; state: OutreachState }) {
  const { busy, error, run } = useRun()
  const info = channelIn(state.connections, i.channel, 'support')
  const role: Role = 'support'
  const c = connectionOf(state, i.channel, role)
  const draft = state.drafts.find((d) => d.answers === i.id && d.status !== 'rejected')
  const can = info?.can.reply.way === 'hand' || (info?.can.reply.way === 'direct' && isSetUp(c) && c.able.includes('reply'))
  return (
    <article className="out-card">
      <Who item={i} />
      {i.title && <h4 dir="auto">{i.kind === 'comment' && <span className="faint">Under </span>}<Said text={i.title} /></h4>}
      <SaidText text={i.text} />
      <div className="out-actions start">
        {draft ? (
          <button className="btn small" onClick={() => useApp.getState().openOutreach(state.project, 'outbox', draft.id)}>{draft.status === 'sent' ? 'See the answer' : 'See the draft'}</button>
        ) : can && !i.handledAt && <button className="btn small" onClick={() => answer(state.project, i)}><Reply size={13} /> Write an answer</button>}
        <button className="btn small ghost" disabled={busy} onClick={() => run(() => api.outreach.handled(state.project, i.id, !i.handledAt))}>
          {i.handledAt ? <><Undo2 size={13} /> Mark as not done</> : <><Check size={13} /> Mark as done</>}
        </button>
        <PageLink url={i.url}>Open it on {nameOf(i.channel)}</PageLink>
      </div>
      <Problem text={error} />
    </article>
  )
}

/* ---------- The log ---------- */

const WHAT: Record<OutreachEvent['what'], [string, string]> = { sent: ['ok', 'Out'], failed: ['hot', 'Didn’t go out'], unknown: ['warn', 'Not clear'], blocked: ['warn', 'Held back'], paused: ['warn', 'Paused'], mode: ['muted', 'Setting'], report: ['info', 'Report'] }

export function LogPage({ state }: { state: OutreachState }) {
  const [out, setOut] = useState(true)
  const [shown, setShown] = useState(100)
  const list = state.log.filter((e) => !out || e.what === 'sent')
  const days = new Map<string, OutreachEvent[]>()
  for (const e of list.slice(0, shown)) {
    const day = fmtDate(e.at, { weekday: 'long', month: 'long', year: true })
    days.set(day, [...(days.get(day) ?? []), e])
  }
  return (
    <div className="modal-body">
      <div className="tab wide">
        <div className="tab-head"><h2>Log</h2></div>
        <div className="seg out-start" role="group" aria-label="Show">
          <button aria-pressed={out} onClick={() => setOut(true)}>What went out</button>
          <button aria-pressed={!out} onClick={() => setOut(false)}>Everything</button>
        </div>
        {[...days].map(([day, events]) => (
          <section key={day} aria-label={day}>
            <h3>{day}</h3>
            <ul className="out-log">
              {events.map((e, n) => (
                <li key={`${e.at} ${n}`}>
                  <time>{fmtTime(e.at)}</time>
                  <span className={`pill ${WHAT[e.what][0]}`}>{WHAT[e.what][1]}</span>
                  <div>
                    <p>{visible(e.text)}</p>
                    <p className="hint">{[
                      nameOf(e.channel), e.role && ROLE_NAME[e.role], e.by && `by ${e.by}`,
                      e.what === 'sent' && (e.approvedBy === 'consent' ? 'automatic, as you agreed' : e.approvedBy === 'you' && 'approved by you')
                    ].filter(Boolean).join(' · ')}</p>
                  </div>
                  {e.url && <PageLink url={e.url}>Open</PageLink>}
                </li>
              ))}
            </ul>
          </section>
        ))}
        {list.length > shown && <button className="btn small out-start" onClick={() => setShown(shown + 100)}>Show more</button>}
        {!list.length && <div className="empty-card">{out ? 'Nothing has gone out yet.' : 'Nothing has happened yet.'}</div>}
      </div>
    </div>
  )
}

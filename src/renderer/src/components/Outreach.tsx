// The Marketing & support window of a project: what waits for approval, what came in, what went out,
// and the channels it goes through. Everything in it comes from the main process as an OutreachState.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AlarmClock, CircleStop, Clapperboard, History, Inbox, MessageSquareWarning, Play, Plug, Send, SlidersHorizontal, X } from 'lucide-react'
import type { OutreachState } from '../../../shared/outreach'
import { api } from '../api'
import { useApp, waitsIn, type OutreachTab } from '../state'
import { Guard } from './Guard'
import { useHome, useModal } from './modal'
import { Channels } from './OutreachChannels'
import { DutyPage } from './OutreachDuty'
import { InboxPage, LogPage } from './OutreachInbox'
import { Modes } from './OutreachModes'
import { Outbox } from './OutreachOutbox'
import { ReportsPage } from './OutreachReports'
import { LinkAsk, Problem, useRun } from './outreachParts'
import { VideosPage } from './Videos'
import './Outreach.css'

const close = () => useApp.setState({ outreachPage: null })
const go = (tab: OutreachTab) => useApp.setState((s) => (s.outreachPage ? { outreachPage: { project: s.outreachPage.project, tab } } : {}))

export default function Outreach() {
  const page = useApp((s) => s.outreachPage)!
  const { project, tab } = page
  const name = useApp((s) => s.projects.find((p) => p.id === project)?.name ?? '')
  const state = useApp((s) => s.outreach[project])
  const box = useRef<HTMLDivElement>(null)
  const main = useRef<HTMLDivElement>(null)
  const { error, run } = useRun()
  const load = () => run(async () => {
    const o = await api.outreach.state(project)
    useApp.setState((s) => ({ outreach: { ...s.outreach, [project]: o } }))
  })

  useEffect(() => { void load() }, [project])
  useModal(box)
  useHome(box, () => main.current)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const waits = waitsIn(state)
  const fresh = state?.items.filter((i) => !i.handledAt).length ?? 0
  const tabs: [OutreachTab, string, ReactNode, number, boolean][] = [
    ['outbox', 'Outbox', <Send size={15} />, waits.drafts, true],
    ['videos', 'Videos', <Clapperboard size={15} />, 0, false],
    ['inbox', 'Inbox', <Inbox size={15} />, fresh, false],
    ['reports', 'Reports', <MessageSquareWarning size={15} />, waits.reports, true],
    ['log', 'Log', <History size={15} />, 0, false],
    ['duty', 'By themselves', <AlarmClock size={15} />, 0, false],
    ['modes', 'Approval', <SlidersHorizontal size={15} />, 0, false],
    ['channels', 'Channels', <Plug size={15} />, state?.connections.filter((c) => c.status === 'expired').length ?? 0, true]
  ]

  return (
    <div className="modal-backdrop out-back" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="modal out" role="dialog" aria-modal="true" aria-label={`Marketing & support: ${name}`} tabIndex={-1} ref={box}>
        <nav className="modal-nav" aria-label="Pages">
          <div className="modal-nav-title">Marketing & support<span className="out-project" title={name}>{name}</span></div>
          {tabs.map(([id, label, icon, n, loud]) => (
            <button key={id} className={`nav-item ${tab === id ? 'on' : ''}`} aria-current={tab === id ? 'page' : undefined} onClick={() => go(id)}>
              {icon} <span>{label}</span>
              {n > 0 && (loud ? <span className="waits" aria-label={`, ${n} waiting for you`}>{n}</span> : <span className="group-count faint">{n}</span>)}
            </button>
          ))}
          <div className="spacer" />
          {state && !state.blocked && !state.stopped && <StopAll />}
        </nav>
        <div className="out-main" tabIndex={-1} ref={main}>
          <button className="icon-btn modal-close" onClick={close} aria-label="Close"><X size={16} /></button>
          {state?.stopped && !state.blocked && <Stopped />}
          {!state ? (
            <div className="center">{error ? <div className="out-blocked"><Problem text={error} /><button className="btn" onClick={load}>Try again</button></div> : <p className="muted">Loading…</p>}</div>
          ) : state.blocked ? (
            <Blocked state={state} again={load} />
          ) : (
            <Guard on={tab} fallback={(again) => <div className="center"><div className="out-blocked"><p>This page can’t be shown right now. That doesn’t send or change anything.</p><button className="btn" onClick={again}>Try again</button></div></div>}>
              {tab === 'outbox' && <Outbox state={state} picked={page.draft} />}
              {tab === 'videos' && <VideosPage state={state} picked={page.video} />}
              {tab === 'inbox' && <InboxPage state={state} />}
              {tab === 'reports' && <ReportsPage state={state} />}
              {tab === 'log' && <LogPage state={state} />}
              {tab === 'duty' && <div className="modal-body"><DutyPage state={state} /></div>}
              {tab === 'modes' && <div className="modal-body"><Modes state={state} /></div>}
              {tab === 'channels' && <div className="modal-body"><Channels state={state} /></div>}
            </Guard>
          )}
        </div>
      </div>
      <LinkAsk />
    </div>
  )
}

/** It counts at once and can be taken back, so it doesn't ask. */
function StopAll() {
  const { busy, error, run } = useRun()
  return (
    <div className="out-stop">
      <button className="btn danger" disabled={busy} onClick={() => run(() => api.outreach.stop(true))} aria-describedby="out-stop-hint">
        <CircleStop size={15} /> Stop everything
      </button>
      <p className="hint" id="out-stop-hint">Nothing more goes out, in any project, until you allow it again.</p>
      <Problem text={error} />
    </div>
  )
}

function Stopped() {
  const { busy, error, run } = useRun()
  return (
    <div className="out-stopped" role="status">
      <CircleStop size={18} />
      <p><strong>Everything is stopped.</strong> Nothing goes out, in any project. Switchboard still reads what comes in. When you allow sending again, drafts that are still approved go out.</p>
      <button className="btn" disabled={busy} onClick={() => run(() => api.outreach.stop(false))}><Play size={14} /> Allow sending again</button>
      <Problem text={error} />
    </div>
  )
}

function Blocked({ state, again }: { state: OutreachState; again: () => void }) {
  const { busy, error, run } = useRun()
  const [sure, setSure] = useState(false)
  return (
    <div className="center">
      <div className="out-blocked">
        <h2>Nothing can go out right now</h2>
        <p>{state.blocked}</p>
        {state.unreadable && sure && <p>Starting over puts the old file aside and begins with nothing: no channels, drafts, comments, reports or log. You connect the channels again, and every draft waits for your approval until you agree to automatic again.</p>}
        <div className="out-actions">
          <button className="btn" onClick={again}>Try again</button>
          {state.unreadable && !sure && <button className="btn" onClick={() => setSure(true)}>Start over…</button>}
          {state.unreadable && sure && <button className="btn danger" disabled={busy} onClick={() => run(() => api.outreach.startOver(state.project))}>Start over</button>}
        </div>
        <Problem text={error} />
      </div>
    </div>
  )
}

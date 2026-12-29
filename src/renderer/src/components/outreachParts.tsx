// What the pages of the Marketing & support window share.
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { create } from 'zustand'
import { ChevronDown, ChevronRight, ExternalLink, Play } from 'lucide-react'
import { CHANNELS } from '../../../shared/channels'
import { SERVICES, channelVia } from '../../../shared/services'
import { LEVEL_LABEL, connectionId, type ChannelId, type Connection, type Draft, type DraftInput, type Item, type Level, type OutreachState, type Role, type Untrusted } from '../../../shared/outreach'
import { fmtWhen } from '../../../shared/format'
import { api } from '../api'
import { useApp } from '../state'
import { fmtRel } from '../util'
import { visible } from './requests'

export const ROLE_NAME: Record<Role, string> = { marketing: 'Marketer', support: 'Support specialist' }
export const nameOf = (id: ChannelId | null): string => (id && CHANNELS[id]?.name) || id || ''
export const connectionOf = (o: OutreachState, channel: ChannelId, role: Role): Connection | undefined =>
  CHANNELS[channel] && o.connections.find((c) => c.id === connectionId(CHANNELS[channel], role))
/** Whether Switchboard can work with a channel at all: by hand always, otherwise once there's code for it. */
export const isReady = (o: OutreachState, channel: ChannelId): boolean => CHANNELS[channel]?.signIn === 'none' || o.connectable.includes(channel) || o.connections.some((c) => c.channel === channel && !!c.via)
export const serviceName = (id: string | null): string => (id && SERVICES[id]?.name) || id || ''
/** One that has been set up, even if it needs a new sign-in. */
export const isSetUp = (c: Connection | undefined): c is Connection => !!c && (c.status === 'connected' || c.status === 'expired')
/** "5m ago"; an older one is a date. */
export const ago = (at: number): string => fmtRel(at).replace(/^\d+[mhd]$/, '$& ago').replace(/^now$/, 'just now')
export const when = (at: number): string => fmtWhen(at)

const COUNTED: Record<Draft['kind'], [string, string]> = { reply: ['reply', 'replies'], post: ['post', 'posts'], release: ['release', 'releases'], video: ['video', 'videos'] }
/** Why an approved draft doesn't go out yet. Null: nothing keeps it. */
export function whyWaits(state: OutreachState, d: Draft): string | null {
  if (d.status !== 'approved' || d.way !== 'direct') return null
  if (state.stopped) return 'It waits, because everything is stopped.'
  if (!d.waits) return null
  const { why, until } = d.waits
  const name = nameOf(d.channel)
  if (why === 'break') return `It waits, because ${name} asked for a break${until ? ` until ${when(until)}. It goes out after that` : ''}.`
  if (why === 'lost') {
    const error = d.reason ? null : connectionOf(state, d.channel, d.role)?.error
    return `It waits, because the last try to reach ${name} failed.${error ? ` ${visible(error)}` : ''}${until ? ` The next try is after ${when(until)}.` : ''}`
  }
  if (why === 'paused') return `It waits, because automatic is off on ${name} until you turn it on again.`
  const limit = channelVia(d.channel, d.via)?.auto?.[d.kind]
  const most = (why === 'hour' ? limit?.perHour : why === 'day' ? limit?.perDay : limit?.perThread) ?? 0
  const span = why === 'hour' ? 'an hour' : why === 'day' ? 'a day' : 'a day in the same conversation'
  return `It waits for the limit: at most ${most} automatic ${COUNTED[d.kind][most === 1 ? 0 : 1]} ${span} on ${name}.${until ? ` The next one can go out after ${when(until)}.` : ''}`
}
/** The draft's own reason, unless `whyWaits` says it better. */
export const reasonOf = (d: Draft): string | null => (d.status === 'approved' && d.waits && ['hour', 'day', 'thread'].includes(d.waits.why) ? null : d.reason)

/** Runs what a button asks for: busy while it does, and what went wrong, to show next to the button. */
export function useRun() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const run = async (what: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true)
    setError(null)
    try {
      await what()
      return true
    } catch (e) {
      setError((e as Error).message)
      return false
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, run, clear: () => setError(null) }
}
export const Problem = ({ text }: { text: string | null }) => (text ? <p className="acct-error" role="alert">{text}</p> : null)

/**
 * As on a permission card: a button marked `data-calm` does nothing until what it's about has been on
 * screen for half a second, and nothing on a double click. `what` changes with what would be approved.
 */
export function useCalm(what: string) {
  const since = useRef(Infinity)
  useLayoutEffect(() => {
    since.current = Infinity
    let t: ReturnType<typeof setTimeout>
    const f = requestAnimationFrame(() => { t = setTimeout(() => { since.current = performance.now() }) })
    return () => { cancelAnimationFrame(f); clearTimeout(t) }
  }, [what])
  return (e: MouseEvent) => {
    if (!(e.target as Element).closest('[data-calm]')) return
    if (e.timeStamp - since.current >= 500 && e.detail < 2) return
    e.preventDefault()
    e.stopPropagation()
  }
}

/* ---------- From outside ---------- */

/** The address the window asks about before it opens. */
export const useLink = create<{ url: string | null }>(() => ({ url: null }))
/** Asks first, with the whole address. */
export const askToOpen = (url: string) => useLink.setState({ url })
/** Null for anything that isn't a plain web page. A name before the host (https://github.com@…) is only there to mislead. */
export function webAddress(url: string): URL | null {
  try {
    const u = new URL(url)
    return (u.protocol === 'https:' || u.protocol === 'http:') && !u.username && !u.password ? u : null
  } catch {
    return null
  }
}
export const PageLink = ({ url, children }: { url: string; children: ReactNode }) => (
  <button type="button" className="link-btn out-link" title={visible(url)} onClick={() => askToOpen(url)}>
    {children} <ExternalLink size={12} aria-hidden />
  </button>
)

/** A page outside opens only after its whole address was on screen. */
export function LinkAsk() {
  const url = useLink((s) => s.url)
  return url === null ? null : <Ask key={url} url={url} />
}

function Ask({ url }: { url: string }) {
  const web = webAddress(url)
  const cancel = useRef<HTMLButtonElement>(null)
  const done = () => useLink.setState({ url: null })
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    // The window under it is out of reach until there's an answer.
    const under = document.querySelector<HTMLElement>('.modal.out')
    if (under) under.inert = true
    cancel.current?.focus()
    // Escape only closes this, not the window under it.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopImmediatePropagation()
      done()
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      useLink.setState({ url: null })
      if (under) under.inert = false
      before?.focus?.()
    }
  }, [])
  return (
    <div className="out-ask-back" onMouseDown={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) done() }}>
    <div className="out-ask" role="alertdialog" aria-modal="true" aria-labelledby="out-ask-title" aria-describedby="out-ask-url">
      <h3 id="out-ask-title">{web ? 'Open this page in your browser?' : 'This isn’t an ordinary web address, so it doesn’t open.'}</h3>
      <code id="out-ask-url">{web ? <>{web.protocol}//<b>{web.host}</b>{visible(web.href.slice(web.protocol.length + 2 + web.host.length))}</> : visible(url)}</code>
      <div className="out-actions">
        <button className="btn ghost" ref={cancel} onClick={done}>{web ? 'Don’t open' : 'Close'}</button>
        {web && <button className="btn primary" onClick={() => { window.open(web.href, '_blank', 'noreferrer'); done() }}><ExternalLink size={14} /> Open {web.host}</button>}
      </div>
    </div>
    </div>
  )
}

/** What somebody outside wrote: only ever as plain text. */
export const Said = ({ text }: { text: Untrusted | null }) => <>{text ? visible(text.untrusted) : ''}</>
const LONG = 600
export function SaidText({ text, whole }: { text: Untrusted; whole?: boolean }) {
  const [open, setOpen] = useState(false)
  const all = visible(text.untrusted)
  const long = !whole && (all.length > LONG || all.split('\n').length > 10)
  return (
    <>
      <div className={`out-said ${long && !open ? 'cut' : ''}`} dir="auto">{all || <span className="faint">(empty)</span>}</div>
      {long && <button className="link-btn out-more" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Show less' : 'Show all of it'}</button>}
    </>
  )
}

/* ---------- Small pieces ---------- */

const LEVEL_TONE: Record<Level, string> = { automatic: 'auto', approval: 'asks', hand: 'hand' }
export const LevelTag = ({ level }: { level: Level }) => <span className={`out-level ${LEVEL_TONE[level]}`}>{LEVEL_LABEL[level]}</span>

export function Row({ title, sub, side, open: start = false, children }: { title: ReactNode; sub: ReactNode; side?: ReactNode; open?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(start)
  return (
    <div className="ext-row">
      <div className="ext-head">
        <button className="ext-open" onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          <span className="ext-ident">
            <span className="ext-name">{title}</span>
            <span className="ext-sub">{sub}</span>
          </span>
        </button>
        {side}
      </div>
      {open && <div className="ext-body">{children}</div>}
    </div>
  )
}

/** "Automatic" stopped by itself on a channel, and what lets it go on. */
export function Paused({ project, c }: { project: string; c: Connection }) {
  const { busy, error, run } = useRun()
  if (!c.autoPaused) return null
  return (
    <div className="out-note warn">
      <p><strong>Nothing goes out automatically on {nameOf(c.channel)}{c.role ? ` for the ${ROLE_NAME[c.role]}` : ''} right now.</strong> {c.autoPaused} Drafts you approve yourself still go out. When you turn automatic on again, automatic drafts that wait here go out too.</p>
      <button className="btn small" disabled={busy} onClick={() => run(() => api.outreach.resume(project, c.id))}><Play size={13} /> Turn automatic on again</button>
      <Problem text={error} />
    </div>
  )
}

/* ---------- Changes that aren't saved ---------- */

/** A draft being written. `id`: the one it changes, as it was at `version`. Null: it's a new one. */
export interface Edit {
  id: string | null
  version: number
  input: DraftInput
}
/** By project and draft (`new…` for new ones). They outlive the window being closed, so nothing typed is lost by accident. */
export const useEdits = create<Record<string, Record<string, Edit>>>(() => ({}))
export const keepEdit = (project: string, key: string, edit: Edit) => useEdits.setState((s) => ({ [project]: { ...s[project], [key]: edit } }))
export const dropEdit = (project: string, key: string) =>
  useEdits.setState((s) => ({ [project]: Object.fromEntries(Object.entries(s[project] ?? {}).filter(([k]) => k !== key)) }))
/** An answer to something from the inbox. One that was begun goes on. */
export function answer(project: string, item: Item, role: Role = 'support'): void {
  const key = `new ${item.id}`
  if (!useEdits.getState()[project]?.[key]) keepEdit(project, key, { id: null, version: 0, input: { role, channel: item.channel, kind: 'reply', title: null, body: '', answers: item.id, options: {}, files: [] } })
  useApp.getState().openOutreach(project, 'outbox', key)
}
export const inputOf = ({ role, channel, kind, title, body, answers, options, files }: Draft): DraftInput => ({ role, channel, kind, title, body, answers, options: { ...options }, files: files.map((f) => ({ ...f })) })

// The outbox: every draft, what it will look like, and what lets it out. A draft goes out exactly as
// it was on screen when the user approved it: approving hands over the stamp of what's shown.
import { useMemo, useState, type FormEvent } from 'react'
import ReactMarkdown, { defaultUrlTransform, type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Check, ClipboardCopy, ExternalLink, Image as ImageIcon, LoaderCircle, Pencil, Plus, Trash2, TriangleAlert, X } from 'lucide-react'
import { CHANNELS } from '../../../shared/channels'
import {
  DRAFT_KINDS, DRAFT_LABEL, canApprove, canEdit, lengthOf,
  type ChannelFiles, type ChannelInfo, type Draft, type DraftFile, type DraftInput, type DraftKind, type OutreachState, type Role
} from '../../../shared/outreach'
import { api } from '../api'
import { useApp } from '../state'
import { basename } from '../util'
import { Guard } from './Guard'
import { tooMuch } from './Markdown'
import { CaptionsView, FILE_NAME, FileLine, FileView, useFiles, type FileUrls } from './outreachFiles'
import { StartTasks } from './OutreachStart'
import { PageLink, Paused, Problem, ROLE_NAME, Said, SaidText, askToOpen, connectionOf, dropEdit, inputOf, isReady, isSetUp, keepEdit, nameOf, useCalm, useEdits, useRun, when, type Edit, ago } from './outreachParts'
import { visible } from './requests'
import { ChangeVideo } from './Videos'

const NEW = 'new'
const pick = (project: string, draft?: string) => useApp.setState({ outreachPage: { project, tab: 'outbox', draft } })
const byYou = (by: string) => (by === 'you' ? 'you' : by)

const GROUPS: [string, (d: Draft) => boolean][] = [
  ['Did these go out?', (d) => d.status === 'unknown'],
  ['Waiting for you', (d) => d.status === 'draft' || d.status === 'failed'],
  ['For you to post', (d) => d.status === 'approved' && d.way === 'hand'],
  ['On the way', (d) => d.status === 'sending' || (d.status === 'approved' && d.way === 'direct')],
  ['Rejected', (d) => d.status === 'rejected'],
  ['Out', (d) => d.status === 'sent']
]
const SHOWN = 25

const STATUS: Record<Draft['status'], [string, string]> = {
  draft: ['info', 'Waiting for you'], approved: ['ok', 'Approved'], sending: ['info', 'Going out'], sent: ['ok', 'Out'], failed: ['hot', 'Didn’t go out'], unknown: ['warn', 'Not clear'], rejected: ['muted', 'Rejected']
}
const statusOf = (d: Draft): [string, string] => (d.status === 'draft' && d.missing.length ? ['warn', 'Not complete'] : d.status === 'approved' && d.way === 'hand' ? ['info', 'Ready to post'] : STATUS[d.status])

export function Outbox({ state, picked }: { state: OutreachState; picked?: string }) {
  const edits = useEdits((s) => s[state.project])
  const fresh = Object.entries(edits ?? {}).filter(([, e]) => !e.id)
  const groups = GROUPS.map(([label, has]) => [label, state.drafts.filter(has)] as const).filter(([, l]) => l.length)
  const id = picked ?? groups[0]?.[1][0]?.id
  const draft = state.drafts.find((d) => d.id === id)
  const edit = id ? edits?.[id] : undefined
  const [all, setAll] = useState<Record<string, boolean>>({})
  // Where to go on after this one: the next that waits.
  const next = state.drafts.find((d) => d.id !== id && (d.status === 'unknown' || d.status === 'failed' || d.status === 'draft' || (d.status === 'approved' && d.way === 'hand')))

  return (
    <div className="out-split">
      <div className="out-list">
        <div className="out-list-head">
          <h2>Outbox</h2>
          <button className="btn small" aria-pressed={id === NEW && !edit} onClick={() => pick(state.project, NEW)}><Plus size={13} /> Write a draft</button>
        </div>
        {state.connections.some(isSetUp) && <StartTasks project={state.project} role="marketing" />}
        <div className="out-list-body">
          {fresh.length > 0 && (
            <section aria-label="Not saved yet">
              <h3>Not saved yet</h3>
              {fresh.map(([key, e]) => <ListRow key={key} on={key === id} onPick={() => pick(state.project, key)} channel={nameOf(e.input.channel)} kind={e.input.kind} text={e.input.title || e.input.body} foot="By you" />)}
            </section>
          )}
          {groups.map(([label, list]) => (
            <section key={label} aria-label={label}>
              <h3>{label} <span className="group-count faint">{list.length}</span></h3>
              {(all[label] ? list : list.slice(0, SHOWN)).map((d) => (
                <ListRow
                  key={d.id} on={d.id === id} onPick={() => pick(state.project, d.id)} channel={nameOf(d.channel)} kind={d.kind} text={d.title || d.body}
                  foot={`By ${byYou(d.by)}, ${ago(d.sentAt ?? d.createdAt)}`}
                  flag={edits?.[d.id] ? 'Unsaved changes' : d.status === 'failed' ? 'Didn’t go out' : d.status === 'draft' && d.missing.length ? 'Not complete' : null}
                />
              ))}
              {!all[label] && list.length > SHOWN && <button className="show-more" onClick={() => setAll({ ...all, [label]: true })}>Show {list.length - SHOWN} more</button>}
            </section>
          ))}
        </div>
      </div>
      <div className="out-detail" key={id}>
        {edit ? <Editor state={state} id={id!} edit={edit} draft={draft} /> : id === NEW ? <NewDraft state={state} /> : draft ? <DraftView state={state} d={draft} next={next?.id} /> : <Empty state={state} />}
      </div>
    </div>
  )
}

function ListRow({ on, onPick, channel, kind, text, foot, flag }: { on: boolean; onPick(): void; channel: string; kind: DraftKind; text: string; foot: string; flag?: string | null }) {
  return (
    <button className={`out-item ${on ? 'on' : ''}`} aria-current={on ? 'true' : undefined} onClick={onPick}>
      <span className="out-item-top"><b>{channel}</b> <span>{DRAFT_LABEL[kind]}</span></span>
      <span className="out-item-text">{visible(text.split('\n').find((l) => l.trim()) ?? '') || 'No text yet'}</span>
      <span className="out-item-foot">{foot}{flag && <em>{flag}</em>}</span>
    </button>
  )
}

function Empty({ state }: { state: OutreachState }) {
  const some = state.connections.some(isSetUp)
  return (
    <div className="center">
      <div className="out-blocked">
        <h2>Nothing in the outbox</h2>
        <p>{some ? 'Drafts by the Marketer and the Support specialist appear here. They only go out once you approve them, or where you’ve agreed to automatic.' : 'Drafts by the Marketer and the Support specialist will appear here. First they need a channel to publish on.'}</p>
        <div className="out-actions">
          {!some && <button className="btn primary" onClick={() => useApp.getState().openOutreach(state.project, 'channels')}>Connect a channel</button>}
          <button className="btn" onClick={() => pick(state.project, NEW)}>Write a draft yourself</button>
        </div>
      </div>
    </div>
  )
}

/* ---------- Looking at one ---------- */

/** "2 pictures", "a video and a thumbnail": below the fold, nobody would know. */
const amountOf = (files: DraftFile[]): string =>
  ([['image', 'picture'], ['video', 'video'], ['thumbnail', 'thumbnail'], ['captions', 'captions']] as const).map(([role, name]) => [files.filter((f) => f.role === role).length, name] as const)
    .filter(([n]) => n).map(([n, name]) => (name === 'captions' ? name : n === 1 ? `a ${name}` : `${n} ${name}s`)).join(', ').replace(/, ([^,]*)$/, ' and $1')

function DraftView({ state, d, next }: { state: OutreachState; d: Draft; next?: string }) {
  const info = CHANNELS[d.channel] as ChannelInfo | undefined
  const c = connectionOf(state, d.channel, d.role)
  const item = d.answers ? state.items.find((i) => i.id === d.answers) : undefined
  const [asking, setAsking] = useState<'reject' | 'delete' | null>(null)
  const [reason, setReason] = useState('')
  const { busy, error, run } = useRun()
  const calm = useCalm(`${d.id} ${d.version} ${d.stamp} ${d.status}`)
  const { project } = state
  const [tone, status] = statusOf(d)
  const startEdit = () => keepEdit(project, d.id, { id: d.id, version: d.version, input: inputOf(d) })
  const approve = d.status === 'draft' || d.status === 'failed'
  const files = useFiles(project, d)
  const lost = !!files.urls?.includes(null)

  return (
    <>
      <div className="out-scroll">
        <header className="out-head">
          <h2>{DRAFT_LABEL[d.kind]} on {nameOf(d.channel)}</h2>
          <span className={`pill ${tone}`}>{status}</span>
          <p className="hint">Written by {byYou(d.by)}, {when(d.createdAt)}{d.edits > 0 && `. Changed ${d.edits} ${d.edits === 1 ? 'time' : 'times'}`}</p>
        </header>

        {d.status === 'unknown' && (
          <div className="out-note warn" onClickCapture={calm}>
            <p><strong>Did this go out?</strong> {d.reason} If you say it isn’t there, the draft waits for your approval again. Only say so if you’re sure: otherwise it could be published twice. Where to look: {c?.url ? <PageLink url={c.url}>{c.place ?? nameOf(d.channel)}</PageLink> : nameOf(d.channel)}.</p>
            <div className="out-actions">
              <button className="btn small" data-calm disabled={busy} onClick={() => run(() => api.outreach.settle(project, d.id, false))}>No, it isn’t there</button>
              <button className="btn small" data-calm disabled={busy} onClick={() => run(() => api.outreach.settle(project, d.id, true))}>Yes, it’s there</button>
            </div>
          </div>
        )}
        {d.status !== 'unknown' && d.reason && <div className={`out-note ${d.status === 'failed' ? 'bad' : ''}`}><p>{d.status === 'rejected' ? <><strong>Why:</strong> {visible(d.reason)}</> : visible(d.reason)}</p></div>}
        {c?.autoPaused && d.status !== 'sent' && state.modes[d.role] === 'auto' && <Paused project={project} c={c} />}
        {d.status === 'sent' && <p className="out-note">Out since {d.sentAt ? when(d.sentAt) : 'some time ago'}, {d.approvedBy === 'consent' ? 'automatically, as you agreed' : 'approved by you'}. {d.url && <PageLink url={d.url}>See it there</PageLink>}</p>}

        {d.status === 'approved' && d.way === 'hand' && <HandSteps d={d} info={info} project={project} />}
        {d.kind === 'reply' && (
          <section className="out-original" aria-label="What it answers">
            <h3>What it answers</h3>
            {item ? (
              <>
                <p className="hint"><b><Said text={item.author} /></b>{item.title && <>, “<Said text={item.title} />”</>}, {ago(item.at)} <PageLink url={item.url}>Open it</PageLink></p>
                <SaidText text={item.text} />
              </>
            ) : <p className="muted">The original is no longer here. Switchboard deletes what it read after 30 days, or when the channel is disconnected.</p>}
          </section>
        )}
        <Looks key={`${d.id} ${d.version}`} d={d} info={info} account={c?.account ?? null} place={d.way === 'hand' ? null : c?.place ?? null} urls={files.urls} />
        <Choices d={d} info={info} />
      </div>

      <footer className="out-foot" onClickCapture={calm}>
        {d.warnings.length > 0 && canEdit(d) && (
          <ul className="out-warnings" aria-label="Look at this first">{d.warnings.map((w) => <li key={w}><TriangleAlert size={14} /> {visible(w)}</li>)}</ul>
        )}
        {lost && ['draft', 'failed', 'approved'].includes(d.status) && (
          <div className="out-missing" role="alert"><b>{d.status === 'approved' ? 'This can’t go out as you approved it.' : 'You can’t approve this now.'}</b> A file is gone or was changed. Put the original back, or edit the draft and save it to use the file as it is now.</div>
        )}
        {files.error && approve && <Problem text={`Switchboard couldn’t check the files: ${files.error}`} />}
        {approve && d.missing.length > 0 && (
          <div className="out-missing"><b>Before you can approve it:</b><ul>{d.missing.map((m) => <li key={m}>{m}</li>)}</ul></div>
        )}
        {approve && info?.level === 'approval' && <p className="out-rule"><strong>{info.name} is never automatic.</strong> {info.why}</p>}
        {d.status !== 'sent' && d.status !== 'rejected' && <p className="out-to"><span>{d.way === 'hand' ? 'You post it on' : 'Goes to'}</span> <b>{d.to}</b>{d.files.length > 0 && <span>with {amountOf(d.files)}</span>}</p>}
        {approve && state.stopped && !d.missing.length && <p className="hint">Everything is stopped, so Switchboard sends nothing, even after you approve it.</p>}
        {!state.stopped && c?.pausedUntil && d.way === 'direct' && canEdit(d) && <p className="hint">{nameOf(d.channel)} asked for a break, so the draft goes out after {when(c.pausedUntil)} at the earliest.</p>}
        {d.status === 'approved' && (
          <p className="hint">
            {d.approvedBy === 'consent' ? 'Goes out automatically, as you agreed.' : 'You approved it.'} {d.way === 'direct' && (state.stopped ? 'It waits, because everything is stopped.' : 'It goes out as soon as it can.')} {d.approvedUntil && `This ends ${when(d.approvedUntil)}. After that, the draft waits for you.`}
          </p>
        )}
        {asking === 'reject' && (
          <div className="field">
            <label htmlFor="out-reason">What’s wrong with it? (optional, for whoever wrote it)</label>
            <textarea id="out-reason" className="input" rows={2} maxLength={1000} autoFocus value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
        )}
        {asking === 'delete' && <p>Delete this draft? {d.status === 'sent' ? 'It only goes from the outbox. What’s published stays published, and the log keeps its entry.' : 'It can’t be brought back.'}</p>}
        <Problem text={error} />
        <div className="out-actions">
          {asking ? (
            <>
              <button className="btn ghost" onClick={() => setAsking(null)}>Cancel</button>
              {asking === 'reject'
                ? <button className="btn danger" disabled={busy} onClick={() => run(() => api.outreach.reject(project, d.id, reason.trim())).then((ok) => ok && setAsking(null))}>Reject the draft</button>
                : <button className="btn danger" disabled={busy} onClick={() => run(() => api.outreach.remove(project, d.id)).then((ok) => ok && pick(project))}>Delete the draft</button>}
            </>
          ) : (
            <>
              {['draft', 'approved', 'failed'].includes(d.status) && <button className="btn danger" disabled={busy} onClick={() => setAsking('reject')}>Reject…</button>}
              {(d.status === 'rejected' || d.status === 'sent') && <button className="btn ghost" disabled={busy} onClick={() => setAsking('delete')}><Trash2 size={14} /> Delete…</button>}
              <div className="spacer" />
              {canEdit(d) && d.files.some((f) => f.role === 'video') && <ChangeVideo project={project} d={d} />}
              {canEdit(d) && <button className="btn" data-home disabled={busy} onClick={startEdit}><Pencil size={14} /> Edit</button>}
              {d.status === 'approved' && d.way === 'direct' && <button className="btn" disabled={busy} onClick={() => run(() => api.outreach.edit(project, d.id, inputOf(d)))}>Take back the approval</button>}
              {approve && (
                <button className="btn primary" data-calm disabled={busy || !canApprove(d) || !files.urls || lost} onClick={() => d.stamp && run(async () => {
                  if (!(await files.check())) throw new Error('A file is gone or was changed, so this isn’t approved.')
                  await api.outreach.approve(project, d.id, d.stamp!)
                })}>
                  <Check size={14} /> {d.way === 'hand' || state.stopped ? 'Approve' : d.status === 'failed' ? 'Approve and try again' : 'Approve and publish'}
                </button>
              )}
              {!approve && next && !(d.status === 'approved' && d.way === 'hand') && d.status !== 'unknown' && <button className="btn primary" onClick={() => pick(project, next)}>Go to the next one that waits</button>}
            </>
          )}
        </div>
      </footer>
    </>
  )
}

/** Things in a Markdown text that its preview leaves out: addresses defined on a line of their own, titles of links, comments. */
const UNSHOWN = /^ {0,3}\[[^\]]+\]:|\]\([^)\s]+\s+["'(]|<!--/m
const LINKS: Components = {
  a: ({ href, children }) => (href ? <span className="out-href"><button className="link-btn" onClick={() => askToOpen(href)}>{children}</button> <code>{visible(href)}</code></span> : <>{children}</>),
  // Nothing from outside is loaded.
  img: ({ src, alt }) => <span className="out-remote"><ImageIcon size={14} /> Picture{alt ? `: ${visible(alt)}` : ''} <code>{visible(String(src ?? ''))}</code></span>
}
const PLUGINS = [remarkGfm]
/** Whether the preview drops the address of a link or picture, such as javascript: or steam:, so that it looks like plain words. */
function dropsAddress(body: string): boolean {
  let drops = false
  try {
    // The same parser as the preview, so nothing is hidden from this that it finds.
    ReactMarkdown({ children: body, remarkPlugins: PLUGINS, urlTransform: (url) => { if (defaultUrlTransform(url) !== url) drops = true; return '' } })
  } catch {
    return true
  }
  return drops
}

/** How the post will look, or its text exactly as it goes out. */
function Looks({ d, info, account, place, urls }: { d: Draft; info?: ChannelInfo; account: string | null; place: string | null; urls: FileUrls }) {
  const markdown = info?.format === 'markdown' && !tooMuch(d.body)
  const hidden = visible(d.body) !== d.body || visible(d.title ?? '') !== (d.title ?? '')
  const unshown = useMemo(() => markdown && (UNSHOWN.test(d.body) || dropsAddress(d.body)), [markdown, d.body])
  const [exact, setExact] = useState(!markdown && info?.format !== 'plain' || hidden || unshown)
  const text = <div className="out-text" dir="auto">{visible(d.body)}</div>
  const video = d.files.find((f) => f.role === 'video')
  const thumb = d.files.find((f) => f.role === 'thumbnail')
  const captions = d.files.find((f) => f.role === 'captions')
  const images = d.files.filter((f) => f.role === 'image')
  const who = account ?? 'You'
  const view = (f: DraftFile) => <FileView key={f.path} f={f} url={urls?.[d.files.indexOf(f)]} out={d.status === 'sent'} />
  return (
    <section aria-label="How it looks">
      <div className="out-looks-head">
        <h3>{exact ? 'Exactly what goes out' : 'How it looks'}</h3>
        {info?.format !== 'plain' && (
          <div className="seg small" role="group" aria-label="Show">
            <button aria-pressed={!exact} disabled={!markdown} title={markdown ? undefined : 'This text can only be shown as it is'} onClick={() => setExact(false)}>Preview</button>
            <button aria-pressed={exact} onClick={() => setExact(true)}>Exact text</button>
          </div>
        )}
      </div>
      {hidden && <p className="field-warn"><TriangleAlert size={14} /> There are characters in it that nobody can see. They’re shown as codes, such as \u200b.</p>}
      {unshown && <p className="field-warn"><TriangleAlert size={14} /> The preview doesn’t show everything in this text. The exact text does.</p>}
      <article className="out-card">
        {d.kind === 'video' && video && view(video)}
        {d.kind !== 'video' && <div className="out-card-who"><span className="out-face" aria-hidden>{who.replace(/^[@u/]+/, '')[0]?.toUpperCase()}</span><b>{who}</b>{place && <span className="faint">{place}</span>}</div>}
        {d.title && <h4>{visible(d.title)}</h4>}
        {exact || !markdown ? text : <Guard on={d.body} fallback={() => text}><div className="md"><ReactMarkdown remarkPlugins={PLUGINS} components={LINKS}>{d.body}</ReactMarkdown></div></Guard>}
        {images.length > 0 && <div className="out-files">{images.map(view)}</div>}
      </article>
      {thumb && view(thumb)}
      {captions && <CaptionsView f={captions} url={urls?.[d.files.indexOf(captions)]} out={d.status === 'sent'} />}
      {d.shown && <><h3>Everything people read in the video</h3>{visible(d.shown) !== d.shown && <p className="field-warn"><TriangleAlert size={14} /> There are characters in it that nobody can see. They’re shown as codes, such as \u200b.</p>}<div className="out-card out-text" dir="auto">{visible(d.shown)}</div></>}
    </section>
  )
}

function Choices({ d, info }: { d: DraftInput; info?: ChannelInfo }) {
  const list = info?.options?.filter((o) => o.kinds.includes(d.kind)) ?? []
  if (!list.length) return null
  return (
    <dl className="out-facts" aria-label="Options">
      {list.map((o) => {
        const v = d.options[o.key]
        return <div key={o.key}><dt>{o.label}</dt><dd>{!v ? <span className={o.optional ? 'faint' : 'out-unset'}>Not set</span> : o.type === 'switch' ? (v === 'yes' ? 'Yes' : 'No') : o.choices?.find((c) => c.value === v)?.label ?? visible(v)}</dd></div>
      })}
    </dl>
  )
}

/** Approved, and the user posts it: one step after the other. */
function HandSteps({ d, info, project }: { d: Draft; info?: ChannelInfo; project: string }) {
  const [copied, setCopied] = useState<string | null>(null)
  const { busy, error, run } = useRun()
  // What isn't in the page's address already has to be set there.
  const set = info?.options?.filter((o) => o.kinds.includes(d.kind) && d.options[o.key] && !info.submitUrl?.includes(`{${o.key}}`)) ?? []
  const copy = (what: 'title' | 'text') => run(() => api.outreach.hand(project, d.id, what)).then((ok) => ok && setCopied(what))
  return (
    <section className="out-hand" aria-label="Post it yourself">
      <h3>Post it yourself</h3>
      <ol className="out-steps">
        {info?.submitUrl && <li><button className="btn small" disabled={busy} onClick={() => run(() => api.outreach.hand(project, d.id, 'page'))}><ExternalLink size={13} /> Open the page</button></li>}
        {set.length > 0 && <li>Set this there:<Choices d={d} info={{ ...info!, options: set }} /></li>}
        {d.title && <li><button className="btn small" disabled={busy} onClick={() => copy('title')}>{copied === 'title' ? <Check size={13} /> : <ClipboardCopy size={13} />} {copied === 'title' ? 'Title copied' : 'Copy the title'}</button></li>}
        <li><button className="btn small" disabled={busy} onClick={() => copy('text')}>{copied === 'text' ? <Check size={13} /> : <ClipboardCopy size={13} />} {copied === 'text' ? 'Text copied' : 'Copy the text'}</button></li>
        <li><button className="btn small primary" disabled={busy} onClick={() => run(() => api.outreach.posted(project, d.id))}>I posted it</button></li>
      </ol>
      {!!info?.checklist?.length && <details className="out-details"><summary>What to look out for on {info.name}</summary><ul className="out-steps">{info.checklist.map((s) => <li key={s}>{s}</li>)}</ul></details>}
      <span className="visually-hidden" role="status">{copied && `${copied === 'title' ? 'Title' : 'Text'} copied`}</span>
      <Problem text={error} />
    </section>
  )
}

/* ---------- Writing ---------- */

/** What can be written there without answering somebody. */
const kindsOf = (info: ChannelInfo) => DRAFT_KINDS.filter((k) => k !== 'reply' && info.max[k] && info.can[k].way !== 'no')

function NewDraft({ state }: { state: OutreachState }) {
  const all = Object.values(CHANNELS).filter((i) => kindsOf(i).length && isReady(state, i.id))
  const ready = all.filter((i) => i.signIn === 'none' || state.connections.some((c) => c.channel === i.id && isSetUp(c)))
  const [id, setId] = useState((ready[0] ?? all[0])?.id)
  const [kind, setKind] = useState<DraftKind | null>(null)
  const [role, setRole] = useState<Role>('marketing')
  const info = CHANNELS[id]
  if (!info) return <Empty state={state} />
  const kinds = kindsOf(info)
  const chosen = kind && kinds.includes(kind) ? kind : kinds[0]
  const begin = (e: FormEvent) => {
    e.preventDefault()
    const key = `${NEW} ${Date.now()}`
    const options = Object.fromEntries((info.options ?? []).filter((o) => o.kinds.includes(chosen) && o.preset).map((o) => [o.key, o.preset!]))
    keepEdit(state.project, key, { id: null, version: 0, input: { role: info.perRole ? role : 'marketing', channel: id, kind: chosen, title: info.max[chosen]?.title ? '' : null, body: '', answers: null, options, files: [] } })
    pick(state.project, key)
  }
  const options = (list: ChannelInfo[]) => list.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)
  return (
    <form className="out-scroll" onSubmit={begin}>
      <header className="out-head"><h2>Write a draft yourself</h2><p className="hint">To answer somebody, start from their comment in the inbox.</p></header>
      <div className="field narrow">
        <label htmlFor="out-new-channel">Channel</label>
        <select id="out-new-channel" className="select" autoFocus value={id} onChange={(e) => setId(e.target.value)}>
          {ready.length > 0 && <optgroup label="Ready">{options(ready)}</optgroup>}
          {ready.length < all.length && <optgroup label="Not connected yet">{options(all.filter((i) => !ready.includes(i)))}</optgroup>}
        </select>
      </div>
      {kinds.length > 1 && (
        <div className="seg out-start" role="group" aria-label="Kind of draft">{kinds.map((k) => <button type="button" key={k} aria-pressed={k === chosen} onClick={() => setKind(k)}>{DRAFT_LABEL[k]}</button>)}</div>
      )}
      {info.perRole && (
        <div className="seg out-start" role="group" aria-label="With whose connection">{(['marketing', 'support'] as Role[]).map((r) => <button type="button" key={r} aria-pressed={r === role} onClick={() => setRole(r)}>{ROLE_NAME[r]}’s</button>)}</div>
      )}
      {info.can[chosen].note && <p className="hint">{info.can[chosen].note}</p>}
      <div className="out-actions"><button className="btn primary">Start writing</button></div>
    </form>
  )
}

function Counter({ text, max, info, id, ours }: { text: string; max: number; info: ChannelInfo; id: string; ours?: boolean }) {
  const n = lengthOf(text, info)
  const left = max - n
  return (
    <span id={id} className={`out-count ${left < 0 ? 'over' : left <= max * 0.1 ? 'near' : ''}`}>
      {n.toLocaleString()} of {max.toLocaleString()}{info.counts === 'bytes' ? ' bytes' : ''}{ours && ' (Switchboard’s own limit)'}{left < 0 && `, ${(-left).toLocaleString()} too many`}
    </span>
  )
}

function Editor({ state, id, edit, draft }: { state: OutreachState; id: string; edit: Edit; draft?: Draft }) {
  const { project } = state
  const { input } = edit
  const info = CHANNELS[input.channel] as ChannelInfo | undefined
  const c = connectionOf(state, input.channel, input.role)
  const { busy, error, run } = useRun()
  const max = useMemo(() => ({ ...info?.max[input.kind], ...c?.max?.[input.kind] }), [info, c, input.kind])
  const change = (patch: Partial<DraftInput>) => keepEdit(project, id, { ...edit, input: { ...input, ...patch } })
  const item = input.answers ? state.items.find((i) => i.id === input.answers) : undefined
  const over = !!info && ((!!max.title && lengthOf(input.title ?? '', info) > max.title) || (!!max.body && lengthOf(input.body, info) > max.body))
  const gone = !!edit.id && !draft
  const changed = !!draft && draft.version !== edit.version
  const locked = !!draft && !canEdit(draft)
  const untouched = draft ? JSON.stringify(inputOf(draft)) === JSON.stringify(input) : !input.body && !input.title && !input.files.length

  const save = (e: FormEvent) => {
    e.preventDefault()
    if (busy || over || locked) return
    void run(async () => {
      const to = edit.id && !gone ? (await api.outreach.edit(project, edit.id, input), edit.id) : await api.outreach.add(project, input)
      dropEdit(project, id)
      pick(project, to)
    })
  }
  const leave = () => {
    if (!untouched && !confirm(edit.id ? 'Throw away your changes?' : 'Throw away this draft?')) return
    dropEdit(project, id)
    pick(project, edit.id && !gone ? edit.id : undefined)
  }
  if (!info) return <div className="center"><button className="btn" onClick={leave}>Switchboard no longer has this channel. Throw away this text</button></div>

  return (
    <form className="out-edit" onSubmit={save} noValidate>
      <div className="out-scroll">
        <header className="out-head">
          <h2>{edit.id ? 'Edit' : 'Write'}: {DRAFT_LABEL[input.kind].toLowerCase()} on {info.name}</h2>
          {info.perRole && <p className="hint">With the {ROLE_NAME[input.role]}’s connection</p>}
        </header>
        {gone && <p className="field-warn"><TriangleAlert size={14} /> This draft was deleted in the meantime. Saving makes a new one.</p>}
        {locked && <p className="field-warn"><TriangleAlert size={14} /> This draft is going out or may be out already, so it can’t be changed any more.</p>}
        {changed && !locked && <p className="field-warn"><TriangleAlert size={14} /> Somebody changed this draft since you began. Saving replaces their version.</p>}
        {draft?.status === 'approved' && <p className="hint">This draft is approved and can go out until you save. Saving takes back the approval.</p>}
        {item && <section className="out-original" aria-label="What it answers"><h3>What it answers</h3><p className="hint"><b><Said text={item.author} /></b>, {ago(item.at)}</p><SaidText text={item.text} /></section>}
        {info.rules && <p className="out-note"><strong>On {info.name}:</strong> {info.rules}</p>}
        {!!max.title && (
          <div className="field">
            <label htmlFor="out-title">Title</label>
            <input id="out-title" className="input" value={input.title ?? ''} aria-describedby="out-title-n" onChange={(e) => change({ title: e.target.value })} />
            <Counter id="out-title-n" text={input.title ?? ''} max={max.title} info={info} ours={max.ours} />
          </div>
        )}
        <div className="field">
          <label htmlFor="out-body">{input.kind === 'video' ? 'Description' : 'Text'}</label>
          <textarea id="out-body" className="input out-body" autoFocus rows={input.kind === 'reply' ? 8 : 12} value={input.body} aria-describedby="out-body-n" onChange={(e) => change({ body: e.target.value })} />
          <div className="out-under">
            <span className="hint">{{ markdown: 'Markdown works here.', html: 'Written as HTML.', bbcode: 'Written as BBCode, for example [b]bold[/b].', plain: 'Plain text, without formatting.' }[info.format]}</span>
            {!!max.body && <Counter id="out-body-n" text={input.body} max={max.body} info={info} ours={max.ours} />}
          </div>
        </div>
        {info.options?.filter((o) => o.kinds.includes(input.kind)).map((o) => {
          const v = input.options[o.key] ?? ''
          const set = (value: string) => change({ options: { ...input.options, [o.key]: value } })
          const label = `${o.label}${o.optional ? ' (optional)' : ''}`
          const choices = o.type === 'switch' ? [{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }] : o.choices ?? []
          return (
            <div className="field" key={o.key} role={o.type === 'text' ? undefined : 'group'} aria-labelledby={`out-o-${o.key}`}>
              <label id={`out-o-${o.key}`} htmlFor={o.type === 'text' || choices.length > 4 ? `out-i-${o.key}` : undefined}>{label}</label>
              {o.type === 'text' ? <input id={`out-i-${o.key}`} className="input" value={v} onChange={(e) => set(e.target.value)} />
                : choices.length > 4 ? <select id={`out-i-${o.key}`} className="select" value={v} onChange={(e) => set(e.target.value)}><option value="">Choose…</option>{choices.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}</select>
                  : <div className="seg out-start">{choices.map((x) => <button type="button" key={x.value} aria-pressed={v === x.value} onClick={() => set(v === x.value && o.optional ? '' : x.value)}>{x.label}</button>)}</div>}
              {o.help && <p className="hint">{o.help}</p>}
            </div>
          )
        })}
        {info.files?.filter((f) => f.kind === input.kind).map((rule) => (
          <Files key={rule.role} rule={rule} files={input.files} onChange={(files) => change({ files })} />
        ))}
      </div>
      <footer className="out-foot">
        <Problem text={error} />
        <div className="out-actions">
          <span className="hint">Saving doesn’t publish anything.</span>
          <div className="spacer" />
          <button type="button" className="btn ghost" disabled={busy} onClick={leave}>{edit.id ? 'Cancel' : 'Throw away the draft'}</button>
          <button className="btn primary" disabled={busy || over || locked}>{busy ? <><LoaderCircle size={14} className="spin" /> Saving…</> : 'Save draft'}</button>
        </div>
      </footer>
    </form>
  )
}

const size = (bytes: number) => (bytes >= 1024 ** 3 ? `${Math.round(bytes / 1024 ** 3)} GB` : `${Math.round(bytes / 1024 ** 2)} MB`)
function Files({ rule, files, onChange }: { rule: ChannelFiles; files: DraftFile[]; onChange(files: DraftFile[]): void }) {
  const [error, setError] = useState<string | null>(null)
  const mine = files.filter((f) => f.role === rule.role)
  const name = FILE_NAME[rule.role]
  const choose = async () => {
    setError(null)
    const path = await api.pickFile().catch((e: Error) => { setError(e.message); return null })
    if (!path) return
    if (!rule.types.includes(path.split('.').pop()!.toLowerCase())) return setError(`That kind of file can’t be used here. Choose one of these: ${rule.types.join(', ')}.`)
    if (mine.some((f) => f.path === path)) return
    // The only one there can be is replaced.
    onChange([...(rule.max === 1 ? files.filter((f) => f.role !== rule.role) : files), { role: rule.role, path }])
  }
  return (
    <div className="field" role="group" aria-label={name}>
      <span className="field-label">{rule.max > 1 ? `${name}s` : name}{rule.min === 0 && ' (optional)'}</span>
      {mine.map((f) => (
        <div key={f.path} className="out-files">
          <FileLine f={f}><button type="button" className="icon-btn" aria-label={`Remove ${basename(f.path)}`} title="Remove" onClick={() => onChange(files.filter((x) => x !== f))}><X size={14} /></button></FileLine>
          {f.role === 'image' && (
            <input className="input" aria-label={`Description of ${basename(f.path)}`} placeholder="What’s in the picture, for people who can’t see it" value={f.alt ?? ''} onChange={(e) => onChange(files.map((x) => (x === f ? { ...x, alt: e.target.value } : x)))} />
          )}
        </div>
      ))}
      {(mine.length < rule.max || rule.max === 1) && <button type="button" className="btn small out-start" onClick={choose}>{mine.length && rule.max === 1 ? 'Choose another…' : `Add ${rule.role === 'image' ? 'a picture' : `a ${rule.role}`}…`}</button>}
      <p className="hint">{rule.types.join(', ')}, up to {size(rule.bytes)}{rule.max > 1 && `, ${rule.max} at most`}</p>
      {error && <p className="field-error" role="alert">{error}</p>}
    </div>
  )
}

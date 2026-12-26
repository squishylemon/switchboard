// Problem reports: Support writes them from what people outside say, the user lets them through, Claude
// works on them in a copy of the project, and the user looks at what changed. Everything that comes from
// outside or out of the copy, down to the names of files, is only ever plain text here.
import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ClipboardCopy, Check, GitMerge, MessageSquare, Pause, Play, RefreshCw, TriangleAlert } from 'lucide-react'
import { REPORTS_A_DAY, type OutreachState, type ProblemReport, type ReportDiff, type ReportFile, type ReportWork } from '../../../shared/outreach'
import { api } from '../api'
import { useApp } from '../state'
import { Who } from './OutreachInbox'
import { ago, nameOf, PageLink, Problem, Said, SaidText, useCalm, useRun, when } from './outreachParts'
import { visible } from './requests'

const KIND = { bug: 'Bug', question: 'Question', idea: 'Idea' }
type Working = ProblemReport & { work: ReportWork }
const hasWork = (r: ProblemReport): r is Working => r.status === 'released' && !!r.work
const isOver = (r: ProblemReport) => r.status === 'dismissed' || (r.status === 'released' && (!r.work || r.work.state === 'merged' || r.work.state === 'dropped'))
/** Those that wait for the user come first. */
const ORDER: ReportWork['state'][] = ['ready', 'none', 'working', 'queued']
const rank = (r: Working) => (r.work.needsYou ? -1 : ORDER.indexOf(r.work.state))

export function ReportsPage({ state }: { state: OutreachState }) {
  const [looking, setLooking] = useState<string | null>(null)
  /** The one looked at last, where the keyboard goes on. */
  const [last, setLast] = useState('')
  const { busy, error, run } = useRun()
  const waiting = state.reports.filter((r) => r.status === 'waiting')
  const going = state.reports.filter(hasWork).filter((r) => !isOver(r)).sort((a, b) => rank(a) - rank(b))
  const over = state.reports.filter(isOver)
  const open = state.reports.find((r) => r.id === looking)
  if (open && hasWork(open)) return <Changes key={open.id} r={open} project={state.project} back={() => setLooking(null)} />
  return (
    <div className="modal-body">
      <div className="tab wide">
        <div className="tab-head">
          <h2>Reports</h2>
          <button className="btn small" disabled={busy} onClick={() => run(() => api.outreach.pauseReports(state.project, !state.reportsPaused))}>{state.reportsPaused ? <><Play size={13} /> Go on with reports</> : <><Pause size={13} /> Pause reports</>}</button>
        </div>
        <p className="muted">Problems the Support specialist found in what people write. When you let one through, Claude works on it in a conversation of its own, in a copy of your project. It asks you before every command and every change. At most {REPORTS_A_DAY} start in 24 hours, one after the other.</p>
        <Problem text={error} />
        {state.reportsPaused && <p className="out-note warn">Reports are paused, so no new one starts. One that Claude is working on already goes on.</p>}
        {going.length > 0 && <section className="out-group" aria-label="Claude’s work"><h3>Claude’s work <span className="group-count faint">{going.length}</span></h3>{going.map((r) => <Work key={r.id} r={r} state={state} home={r.id === last} look={() => { setLast(r.id); setLooking(r.id) }} />)}</section>}
        <section className="out-group" aria-label="Waiting for you">
          {(going.length > 0 || waiting.length > 0) && <h3>Waiting for you <span className="group-count faint">{waiting.length}</span></h3>}
          {waiting.map((r) => <Waiting key={r.id} r={r} state={state} />)}
          {!waiting.length && <div className="empty-card">No report waits for you.</div>}
        </section>
        {over.length > 0 && (
          <details className="out-details">
            <summary>Over ({over.length})</summary>
            {over.map((r) => <article key={r.id} className="out-report" aria-label={nameIn(r)}><Sides r={r} state={state} /><p className="hint">{ending(r)}</p></article>)}
          </details>
        )}
      </div>
    </div>
  )
}

const nameIn = (r: ProblemReport) => `${KIND[r.kind]} on ${nameOf(r.channel)}, by ${r.by}`
function ending(r: ProblemReport): string {
  const at = r.work?.endedAt ?? r.decidedAt
  const day = at ? `, ${when(at)}` : ''
  if (r.status === 'dismissed') return `Dismissed${day}`
  if (r.work?.state === 'merged') return `Merged into ${visible(r.work.into ?? 'your branch')}${r.work.commit ? `, commit ${r.work.commit.slice(0, 10)}` : ''}${day}`
  if (r.work?.state === 'dropped') return `Dropped${day}. ${r.work.reason ?? ''}`
  return `Let through${day}`
}

/** The report, and next to it what it was made of. */
function Sides({ r, state, whole }: { r: ProblemReport; state: OutreachState; whole?: boolean }) {
  const item = state.items.find((i) => i.id === r.source)
  const parts = ([['Version', r.version], ['Steps', r.steps], ['Expected', r.expected], [r.kind === 'bug' ? 'What happened' : 'What they say', r.actual]] as const).filter(([, t]) => t.untrusted)
  return (
    <div className="out-sides">
      <section aria-label="The report">
        <h3>{KIND[r.kind]} <span className="hint">Report by {r.by}, {ago(r.createdAt)}</span></h3>
        {parts.map(([label, t]) => <div key={label} className="out-part"><h4>{label}</h4><SaidText text={t} whole={whole} /></div>)}
      </section>
      <section aria-label="The original">
        <h3>The original</h3>
        {item ? <><Who item={item} />{item.title && <h4 dir="auto"><Said text={item.title} /></h4>}<SaidText text={item.text} whole={whole} /></> : <p className="muted">The original is no longer here{whole && ', so this report can’t be let through'}.</p>}
        <PageLink url={r.sourceUrl}>Open it on {nameOf(r.channel)}</PageLink>
      </section>
    </div>
  )
}

function Waiting({ r, state }: { r: ProblemReport; state: OutreachState }) {
  const { busy, error, run } = useRun()
  const calm = useCalm(r.id)
  const there = state.items.some((i) => i.id === r.source)
  return (
    <article className="out-report" onClickCapture={calm} aria-label={nameIn(r)}>
      <Sides r={r} state={state} whole />
      <Problem text={error} />
      <div className="out-actions">
        <button className="btn" data-calm disabled={busy} onClick={() => run(() => api.outreach.decide(state.project, r.id, false))}>Dismiss the report</button>
        <button className="btn primary" data-calm disabled={busy || !there} onClick={() => run(() => api.outreach.decide(state.project, r.id, true))}>Let Claude work on it</button>
      </div>
    </article>
  )
}

/* ---------- What Claude does with one ---------- */

const pillOf = (w: ReportWork): [string, string] => (w.needsYou ? ['warn', 'Needs you'] : { queued: ['muted', 'Waits for its turn'], working: ['info', 'Claude is working on it'], ready: ['ok', 'Ready to look at'], none: ['warn', 'Couldn’t start'], merged: ['ok', 'Merged'], dropped: ['muted', 'Dropped'] }[w.state] as [string, string])
function openIt(session: string): void {
  useApp.setState({ outreachPage: null })
  void useApp.getState().openSession(session)
}

function Work({ r, state, home, look }: { r: Working; state: OutreachState; home: boolean; look(): void }) {
  const { work: w } = r
  const { project } = state
  const { busy, error, run } = useRun()
  const [copied, setCopied] = useState(false)
  const [tone, label] = pillOf(w)
  return (
    <article className="out-report" aria-label={`${nameIn(r)}: ${label}`}>
      <div className="out-line">
        <span className={`pill ${tone}`}>{label}</span>
        <span className="hint">{r.releasedBy === 'consent' ? 'Started by itself, as you agreed' : 'Let through by you'}{r.decidedAt && `, ${ago(r.decidedAt)}`}</span>
      </div>
      {w.reason && <p className="out-text">{visible(w.reason)}</p>}
      {w.notice && <p className="out-note out-text">{visible(w.notice)}</p>}
      <details className="out-details"><summary>{KIND[r.kind]} on {nameOf(r.channel)}: <Short r={r} /></summary><Sides r={r} state={state} /></details>
      <Problem text={error} />
      <div className="out-actions">
        <Drop project={project} r={r} />
        {(w.state === 'none' || w.state === 'queued') && <button className="btn" disabled={busy} onClick={() => run(() => api.outreach.copyReport(project, r.id)).then((ok) => ok && setCopied(true))}>{copied ? <Check size={14} /> : <ClipboardCopy size={14} />} {copied ? 'Copied' : 'Copy the report'}</button>}
        {w.state === 'none' && <button className="btn primary" disabled={busy} onClick={() => run(() => api.outreach.tryReport(project, r.id))}><RefreshCw size={14} /> Try again</button>}
        {w.session && <button className={`btn ${w.needsYou ? 'primary' : ''}`} onClick={() => openIt(w.session!)}><MessageSquare size={14} /> Open the conversation</button>}
        {w.state === 'ready' && <button className="btn primary" data-home={home ? '' : undefined} onClick={look}>Look at the changes</button>}
      </div>
    </article>
  )
}
/** Its first words, to tell one from another. */
const Short = ({ r }: { r: ProblemReport }) => <>{visible([...(r.actual.untrusted || r.steps.untrusted).replace(/\s+/g, ' ')].slice(0, 90).join(''))}</>

const DROP: Partial<Record<ReportWork['state'], [string, string]>> = {
  queued: ['Drop it…', 'Drop this report? Claude hasn’t started on it.'],
  none: ['Drop it…', 'Drop this report?'],
  working: ['Stop and drop it…', 'Stop Claude and drop this report? If something changed, git keeps it as a commit for 30 days. The copy is deleted.'],
  ready: ['Drop the changes…', 'Drop these changes? Git keeps them as a commit for 30 days. The copy is deleted.']
}
/** Asks first, in place. */
function Drop({ project, r, done }: { project: string; r: Working; done?(): void }) {
  const { busy, error, run } = useRun()
  const [sure, setSure] = useState(false)
  const words = DROP[r.work.state]
  if (!words) return null
  if (!sure) return <><button className="btn danger" onClick={() => setSure(true)}>{words[0]}</button><div className="spacer" /><Problem text={error} /></>
  return (
    <span className="out-sure" role="group" aria-label={words[1]}>
      <span>{words[1]}</span>
      <button className="btn small" autoFocus onClick={() => setSure(false)}>Keep it</button>
      <button className="btn small danger" disabled={busy} onClick={(e) => e.detail < 2 && void run(() => api.outreach.dropReport(project, r.id)).then((ok) => { setSure(false); if (ok) done?.() })}>Drop it</button>
    </span>
  )
}

/* ---------- What it changed ---------- */

function Changes({ r, project, back }: { r: Working; project: string; back(): void }) {
  const [d, setD] = useState<ReportDiff | null>(null)
  const [copied, setCopied] = useState(false)
  const look = useRun()
  const act = useRun()
  const ready = r.work.state === 'ready'
  const box = useRef<HTMLDivElement>(null)
  const load = () => look.run(async () => { setD(null); setCopied(false); setD(await api.outreach.reportDiff(project, r.id)) })
  // Somebody can write in the conversation again, which changes more.
  useEffect(() => { if (ready) void load() }, [ready, r.work.endedAt])
  const calm = useCalm(d ? `${r.id} ${d.stamp}` : '')
  const warned = d?.files.filter((f) => f.warnings.length) ?? []
  const patch = useMemo(() => d?.files.map((f) => f.patch).join('') ?? '', [d])
  const jump = (i: number) => { const e = box.current?.querySelectorAll<HTMLElement>('.rep-file')[i]; e?.scrollIntoView({ block: 'start' }); e?.focus({ preventScroll: true }) }
  const over = r.work.state === 'merged' || r.work.state === 'dropped'

  return (
    <div className="rep" onClickCapture={calm}>
      <header className="vid-head">
        <button className="btn small ghost" autoFocus onClick={back}><ArrowLeft size={14} /> All reports</button>
        <h2>What Claude changed</h2>
        {ready && <button className="btn small ghost rep-again" disabled={look.busy} onClick={() => void load()}><RefreshCw size={13} className={look.busy ? 'spin' : ''} /> Look again</button>}
      </header>
      <div className="out-scroll" ref={box}>
        {!ready ? <p className="out-note">{over ? ending(r) : 'Claude is working on it again. The changes are here once it’s through.'}</p>
          : look.error ? <><Problem text={look.error} /><button className="btn out-start" onClick={() => void load()}>Try again</button></>
            : !d ? <p className="muted" role="status">Comparing the copy with your project…</p>
              : (
                <>
                  <p className="muted">A stranger’s report led to these changes, so read them as you’d read a stranger’s code. Everything is plain text, and characters nobody can see are shown as codes such as \u202e.</p>
                  {r.work.notice && <p className="out-note out-text">{visible(r.work.notice)}</p>}
                  {d.note && <p className="out-note out-text">{visible(d.note)}</p>}
                  {warned.length > 0 && (
                    <section className="out-note warn" aria-label="Look at this first">
                      <h3><TriangleAlert size={15} /> Look at this first</h3>
                      <ul className="rep-warned">{warned.map((f) => <li key={f.path + f.change}><button className="link-btn" onClick={() => jump(d.files.indexOf(f))}>{visible(f.path)}</button>{f.warnings.map((w) => <span key={w}>{visible(w)}</span>)}</li>)}</ul>
                    </section>
                  )}
                  {d.conflicts.length > 0 && <section className="out-note warn" aria-label="Files in the way"><h3><TriangleAlert size={15} /> Changed in your project as well</h3><ul className="rep-list">{d.conflicts.map((p) => <li key={p}><code>{visible(p)}</code></li>)}</ul></section>}
                  {d.files.length > 0 && (
                    <section aria-label="Files">
                      <h3>{d.files.length === 1 ? '1 file' : `${d.files.length} files`}, <Count f={{ added: sum(d, 'added'), removed: sum(d, 'removed') }} /></h3>
                      <ul className="rep-list">{d.files.map((f, i) => <li key={f.path + f.change}><button className="link-btn" onClick={() => jump(i)}>{visible(f.path)}</button> <span className="hint">{f.change}</span> <Count f={f} />{f.warnings.length > 0 && <TriangleAlert size={13} aria-label="has a warning" />}</li>)}</ul>
                    </section>
                  )}
                  {d.files.map((f) => <File key={f.path + f.change} f={f} />)}
                </>
              )}
      </div>
      {ready && (
        <footer className="out-foot">
          {d?.why && <p className="rep-why">{visible(d.why)}</p>}
          {d && !d.stamp && patch && <p className="hint">“Copy the changes” copies them as a patch. Put it in with <code>git apply</code>.{d.files.some((f) => f.binary) && ' Files that aren’t text aren’t in it.'}</p>}
          {d?.stamp && <p className="out-to"><span>Goes into</span> <b>{visible(d.into ?? 'your branch')}</b><span>as one commit. Nothing is pushed.</span></p>}
          <Problem text={act.error} />
          <div className="out-actions">
            <Drop project={project} r={r} done={back} />
            {r.work.session && <button className="btn" onClick={() => openIt(r.work.session!)}><MessageSquare size={14} /> Open the conversation</button>}
            {patch && <button className="btn" onClick={() => void act.run(() => api.outreach.copyDiff(project, r.id)).then((ok) => setCopied(ok))}>{copied ? <Check size={14} /> : <ClipboardCopy size={14} />} {copied ? 'Copied' : 'Copy the changes'}</button>}
            {d?.stamp && <button className="btn primary" data-calm disabled={act.busy} onClick={() => void act.run(() => api.outreach.mergeReport(project, r.id, d.stamp!))}><GitMerge size={14} /> Merge the changes</button>}
          </div>
        </footer>
      )}
    </div>
  )
}
const sum = (d: ReportDiff, k: 'added' | 'removed') => d.files.reduce((n, f) => n + f[k], 0)
const Count = ({ f }: { f: Pick<ReportFile, 'added' | 'removed'> }) => <span className="rep-count"><span className="lines-add">+{f.added}</span> <span className="lines-del">−{f.removed}</span></span>

/** Lines drawn together. The ones out of view cost next to nothing. */
const CHUNK = 200
/** Rows of a patch. Its head stays in: a changed file mode is only there. */
function rowsOf(patch: string): { kind: string; text: string }[] {
  const lines = visible(patch).replace(/\n$/, '').split('\n')
  // Line ends aren't seen, so they're marked where a file has both kinds.
  const code = lines.filter((l) => /^[ +-]/.test(l))
  const mixed = code.some((l) => l.endsWith('\r')) && code.some((l) => !l.endsWith('\r'))
  let head = true
  return lines.map((l) => {
    if (l.startsWith('diff --git ')) head = true
    const hunk = l.startsWith('@@')
    if (hunk) head = false
    const kind = head || hunk || l[0] === '\\' ? 'info' : l[0] === '+' ? 'add' : l[0] === '-' ? 'del' : ''
    return { kind, text: l.endsWith('\r') ? l.slice(0, -1) + (mixed ? '\\r' : '') : l }
  })
}

function File({ f }: { f: ReportFile }) {
  const rows = useMemo(() => (f.patch ? rowsOf(f.patch) : []), [f.patch])
  const chunks = Array.from({ length: Math.ceil(rows.length / CHUNK) }, (_, i) => rows.slice(i * CHUNK, (i + 1) * CHUNK))
  return (
    <article className="rep-file" tabIndex={-1} aria-label={visible(f.path)}>
      <header><code>{visible(f.path)}</code> <span className="hint">{f.change}</span> <Count f={f} /></header>
      {f.warnings.length > 0 && <ul className="out-warnings" aria-label="Look at this first">{f.warnings.map((w) => <li key={w}><TriangleAlert size={14} /> {visible(w)}</li>)}</ul>}
      {rows.length ? <div className="rep-code">{chunks.map((c, i) => <div key={i} className="rep-chunk" style={{ containIntrinsicSize: `auto ${c.length * 19}px` }}>{c.map((l, k) => <div key={k} className={l.kind}>{l.text || ' '}</div>)}</div>)}</div>
        : <p className="hint rep-none">Its changes aren’t shown here.</p>}
    </article>
  )
}

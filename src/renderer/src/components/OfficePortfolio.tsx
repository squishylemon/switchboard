// What somebody made, shown the way their craft is shown: a profile for people who write code, a
// gallery for artists and designers, pages for writers. Only real work, so a new hire's is nearly empty.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { dayOf, MANAGER, type Job, type Made, type OfficeState, type Portfolio, type RoleId } from '../../../shared/office'
import { api } from '../api'
import { useApp } from '../state'
import { fmtDuration } from '../turns'
import { Markdown } from './Markdown'
import { awardText, awardTime, legendOf } from './OfficePeople'
import { ago, levelFor, Lines, many, Scale, useFresh, useWidth } from './OfficeRepo'
import type { ExtraProps } from './officePanels'
import { Cup } from './OfficeShops'
import { Btn, Figure, lookOf, titleOf, useNow } from './OfficeUi'
import '../office/repo.css'

type Lead = 'code' | 'gallery' | 'texts'
/** What comes first. The rest follows, as far as there's any. */
const LEAD: Record<RoleId, Lead> = {
  programmer: 'code', devops: 'code', data: 'code', security: 'code', tester: 'code', sound: 'code',
  ui: 'gallery', artist2d: 'gallery', artist3d: 'gallery', writer: 'texts', gamedesigner: 'texts', researcher: 'texts', marketing: 'texts', support: 'texts'
}
const TEXTS = new Set(['Markdown', 'Text', 'TEX', 'RST', 'ADOC', 'DOCX', 'CSV'])

const nameOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1)
/** The folder a file is in, without the way there. */
const placeOf = (path: string): string => path.split('/').slice(-3, -1).join('/')
const lines = (x: { added: number; removed: number }): number => x.added + x.removed

export function OfficePortfolio({ panel, state, onOpen, onJob }: ExtraProps<'portfolio'>) {
  // Somebody else is a new page, from the top.
  return <Folio key={panel.id} who={panel.id} state={state} onFile={(file) => onOpen({ kind: 'repo', file })} onJob={onJob} />
}

function Folio({ state, who, onFile, onJob }: { state: OfficeState; who: string; onFile: (path: string) => void; onJob: (id: string) => void }) {
  const w = state.workers.find((x) => x.id === who)
  const edits = useApp((s) => s.officeEdits)
  const done = state.jobs.filter((j) => j.worker === who && j.status !== 'running').length
  const { data: p, error } = useFresh(`${state.id} ${who}`, `${edits} ${done} ${w?.feedback.length} ${w?.won}`, () => api.office.portfolio(state.id, who))
  useNow(60_000)
  const name = who === MANAGER ? 'Claude' : w?.name ?? 'Somebody'
  const legend = legendOf(w)
  if (!p) {
    return (
      <div className="rp">
        <div className="rp-empty" role="status">{error || (who !== MANAGER && !w) ? <><b className="o-text">Nothing to show</b><p>{error || 'They don’t work here any more.'}</p></> : <p>Looking for {name}’s work…</p>}</div>
      </div>
    )
  }
  const lead: Lead = w ? LEAD[w.role] : 'code'
  const t = p.totals
  const stats: [string, ReactNode][] = [
    [who === MANAGER ? 'Messages' : 'Jobs done', t.jobs.toLocaleString()], ['Files', t.files.toLocaleString()], ['Lines', <Lines added={t.added} removed={t.removed} />],
    ['Time worked', t.workMs ? fmtDuration(t.workMs) : '0'], ['Applause', t.applause.toLocaleString()], ['Awards', t.awards.toLocaleString()]
  ]
  const parts: Record<Lead, ReactNode> = {
    code: <Code key="code" p={p} name={name} lead={lead === 'code'} onFile={onFile} />,
    gallery: <Gallery key="gallery" p={p} name={name} three={w?.role === 'artist3d'} lead={lead === 'gallery'} onFile={onFile} />,
    texts: <Texts key="texts" p={p} state={state} name={name} reports={w?.role === 'researcher' || w?.role === 'gamedesigner'} lead={lead === 'texts'} onFile={onFile} onJob={onJob} />
  }
  return (
    <div className="rp">
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
      <div className="rp-page rp-folio" tabIndex={0} aria-label={`${name}’s portfolio`} role="region">
        <header className="rp-card">
          <Figure look={lookOf(who, state)} box={[72, 100]} />
          <div>
            <h2 className="o-text big">{name}</h2>
            <p className="rp-role">{titleOf(who, state)}{legend ? `. ${legend.title}` : ''}</p>
            {legend && <p>{legend.bio}</p>}
            <dl className="rp-stats">{stats.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          </div>
        </header>
        {error && <p className="rp-warn" role="alert">This may be out of date: {error}</p>}
        {lead !== 'code' && parts[lead]}
        {lead === 'code' && <Year p={p} />}
        {(who !== MANAGER || p.jobs.length > 0) && <Pinned jobs={p.jobs} name={name} onJob={onJob} />}
        {lead === 'code' ? parts.code : <Year p={p} />}
        {(['gallery', 'texts', 'code'] as const).filter((x) => x !== lead).map((x) => parts[x])}
        <Praise p={p} name={name} />
      </div>
    </div>
  )
}

/* ---------- Days ---------- */

/** A square for each day, a column for each week. */
function Year({ p }: { p: Portfolio }) {
  const [ref, w] = useWidth<HTMLElement>()
  const { weeks, most, sum, busiest } = useMemo(() => {
    const n = Math.max(4, Math.min(52, Math.floor((w - 34) / 14)))
    const noon = new Date()
    noon.setHours(12, 0, 0, 0)
    // Weeks begin on Monday.
    const last = (noon.getDay() + 6) % 7
    const all = Array.from({ length: n * 7 }, (_, i) => {
      const back = (n - 1) * 7 + last - i
      const d = new Date(noon)
      d.setDate(d.getDate() - back)
      const day = p.days[dayOf(d.getTime())]
      return { d, edits: day?.edits ?? 0, jobs: day?.jobs ?? 0, future: back < 0 }
    })
    const size = (x: { edits: number; jobs: number }) => x.edits + x.jobs
    const busiest = all.reduce((a, b) => (size(b) > size(a) ? b : a))
    return { weeks: Array.from({ length: n }, (_, i) => all.slice(i * 7, i * 7 + 7)), most: size(busiest), busiest, sum: { edits: all.reduce((a, x) => a + x.edits, 0), jobs: all.reduce((a, x) => a + x.jobs, 0) } }
  }, [p, w])
  const day = (d: Date) => d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
  const text = `${many(sum.edits, 'edit')} and ${many(sum.jobs, 'job')} in ${weeks.length} weeks`
  return (
    <section ref={ref}>
      <div className="rp-sechead"><h3 className="o-text">{text}</h3><Scale /></div>
      <div className="rp-year" role="img" aria-label={`${text}${most ? `. The busiest day was ${day(busiest.d)}, with ${many(busiest.edits, 'edit')} and ${many(busiest.jobs, 'job')}` : ''}.`}>
        <span className="rp-weekdays"><i>Mon</i><i>Wed</i><i>Fri</i></span>
        {weeks.map((week, i) => {
          const m = week[0].d.getMonth()
          const first = i === 0 ? weeks[1]?.[0].d.getMonth() === m : m !== weeks[i - 1][0].d.getMonth()
          return (
            <span key={i} className="rp-week">
              <i className="rp-month">{first && i < weeks.length - 1 ? week[0].d.toLocaleDateString(undefined, { month: 'short' }) : ''}</i>
              {week.map((x) => <i key={x.d.getTime()} className={`rp-cell ${x.future ? 'none' : `l${levelFor(x.edits + x.jobs, most)}`}`} title={x.future ? undefined : `${day(x.d)}: ${many(x.edits, 'edit')}, ${many(x.jobs, 'job')}`} />)}
            </span>
          )
        })}
      </div>
    </section>
  )
}

/* ---------- Jobs worth showing ---------- */

function Pinned({ jobs, name, onJob }: { jobs: Job[]; name: string; onJob: (id: string) => void }) {
  const best = useMemo(() => {
    const size = (j: Job) => j.files.reduce((n, f) => n + lines(f), 0) + 40 * (j.images.length + j.models.length)
    return [...jobs].sort((a, b) => Number(b.verdict === 'applause') - Number(a.verdict === 'applause') || size(b) - size(a) || b.startedAt - a.startedAt).slice(0, 6)
  }, [jobs])
  return (
    <section>
      <div className="rp-sechead"><h3 className="o-text">Pinned jobs</h3>{best.length > 0 && <span className="o-dim">Applauded ones first, then the biggest</span>}</div>
      {!best.length && <p className="o-dim">The first finished job gets pinned here. Give {name} something to do.</p>}
      <ul className="rp-pins">
        {best.map((j) => {
          const body = (
            <>
              <b>{j.title}</b>
              {j.report && <span className="rp-clip">{plain(j.report)}</span>}
              <span className="o-dim">{[j.files.length && many(j.files.length, 'file'), j.images.length && many(j.images.length, 'picture'), j.models.length && many(j.models.length, 'model'), ago(j.endedAt ?? j.startedAt)].filter(Boolean).join(', ')}{j.verdict === 'applause' && <i className="o-stamp done">Applauded</i>}</span>
            </>
          )
          return <li key={j.id}><button type="button" onClick={() => onJob(j.id)}>{body}</button></li>
        })}
      </ul>
    </section>
  )
}

/** A report in one breath, without its Markdown signs. */
const plain = (s: string): string => s.replace(/```[^]*?(```|$)/g, ' ').replace(/[*_`#>|]+/g, '').replace(/\s+/g, ' ').trim()

/* ---------- Code ---------- */

function Code({ p, name, lead, onFile }: { p: Portfolio; name: string; lead: boolean; onFile: (path: string) => void }) {
  const [all, setAll] = useState(false)
  const total = p.languages.reduce((n, l) => n + lines(l), 0)
  const files = useMemo(() => p.languages.flatMap((l) => l.files.map((f) => ({ ...f, lang: l.name }))).sort((a, b) => lines(b) - lines(a)), [p])
  if (!files.length) return lead ? <section><h3 className="o-text">Files</h3><p className="o-dim">No files yet. What {name} writes is counted here, language by language.</p></section> : null
  const shown = files.slice(0, all ? 60 : 8)
  return (
    <div className="rp-two">
      <section>
        <h3 className="o-text">{lead ? 'Languages' : 'Kinds of files'}</h3>
        <ul className="rp-langs">
          {p.languages.slice(0, 8).map((l) => {
            const share = total ? (lines(l) / total) * 100 : 0
            return <li key={l.name} title={`${many(lines(l), 'changed line')} in ${many(l.files.length, 'file')}`}><span>{l.name}</span><span className="rp-share" aria-hidden><i style={{ width: `${Math.max(1, share)}%` }} /></span><span>{share && share < 1 ? '<1' : Math.round(share)}%</span></li>
          })}
        </ul>
        {p.languages.length > 8 && <p className="o-dim">And {many(p.languages.length - 8, 'other')}.</p>}
      </section>
      <section>
        <h3 className="o-text">{lead ? 'Top files' : 'Files'}</h3>
        <ul className="rp-top">{shown.map((f) => <li key={f.path}><FileLink path={f.path} onFile={onFile} /><Lines added={f.added} removed={f.removed} /></li>)}</ul>
        {files.length > 8 && <Btn onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show ${Math.min(60, files.length) - 8} more`}</Btn>}
      </section>
    </div>
  )
}

const FileLink = ({ path, onFile }: { path: string; onFile: (path: string) => void }) => (
  <span className="rp-file" title={path}><button type="button" className="o-link" onClick={() => onFile(path)}>{nameOf(path)}</button> <i>{placeOf(path)}</i></span>
)

/* ---------- Pictures and models ---------- */

const format = (path: string): string => nameOf(path).split('.').pop()!.toUpperCase()

function Gallery({ p, name, three, lead, onFile }: { p: Portfolio; name: string; three: boolean; lead: boolean; onFile: (path: string) => void }) {
  const [open, setOpen] = useState<number | null>(null)
  const [gone, setGone] = useState<Record<string, true>>({})
  const drawings = p.languages.find((l) => l.name === 'SVG')?.files ?? []
  const images = p.images.filter((m) => !gone[m.src])
  if (!images.length && !p.models.length && !drawings.length) {
    return lead ? <section><h3 className="o-text">Gallery</h3><div className="rp-empty hung"><b className="o-text">An empty wall</b><p>{three ? 'Models and renders' : 'Pictures'} {name} makes from now on hang here.</p></div></section> : null
  }
  const pictures = images.length > 0 && (
    <section key="p">
      <div className="rp-sechead"><h3 className="o-text">Pictures</h3><span className="o-dim">{images.length === 60 ? 'The newest 60' : images.length}</span></div>
      <ul className="rp-wall">
        {images.map((m, i) => (
          <li key={m.path}>
            <button type="button" title={`${m.name}: ${m.job}`} aria-label={`Look at ${m.name}, from ${m.job}`} onClick={() => setOpen(i)}><img src={m.src} alt="" loading="lazy" decoding="async" onError={() => setGone((g) => ({ ...g, [m.src]: true }))} /></button>
            <span>{m.name}</span>
          </li>
        ))}
      </ul>
    </section>
  )
  const models = p.models.length > 0 && (
    <section key="m">
      <h3 className="o-text">Models</h3>
      <ul className="rp-models">{p.models.map((m) => <li key={m.path} title={m.path}><Cube /><span><b>{m.name}</b><span>{format(m.path)} model, {ago(m.at)}</span><span>{m.job}</span></span></li>)}</ul>
    </section>
  )
  return (
    <>
      {three ? [models, pictures] : [pictures, models]}
      {drawings.length > 0 && <section><h3 className="o-text">Drawn in SVG</h3><ul className="rp-top">{drawings.slice(0, 20).map((f) => <li key={f.path}><FileLink path={f.path} onFile={onFile} /><Lines added={f.added} removed={f.removed} /></li>)}</ul></section>}
      {open !== null && images[open] && <Look list={images} at={open} onAt={setOpen} onClose={() => setOpen(null)} />}
    </>
  )
}

const Cube = () => <svg className="rp-cube" viewBox="0 0 32 32" aria-hidden><path d="M16 3 28 9.5v13L16 29 4 22.5v-13z" /><path d="M4 9.5 16 16l12-6.5M16 16v13" /></svg>

/** One picture over everything, with the arrow keys for the others. */
function Look({ list, at, onAt, onClose }: { list: Made[]; at: number; onAt: (n: number) => void; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    box.current?.focus()
    return () => before?.focus?.({ preventScroll: true })
  }, [])
  const m = list[at]
  const keys = (e: KeyboardEvent) => {
    const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
    if (by) onAt((at + by + list.length) % list.length)
    else if (e.key === 'Escape') onClose()
    else if (e.key !== 'Tab') return
    // Tab stays here: there's nothing else to go to.
    e.preventDefault()
    e.stopPropagation()
    e.nativeEvent.stopImmediatePropagation()
  }
  return createPortal(
    <div className="lightbox rp-look" ref={box} tabIndex={-1} role="dialog" aria-modal aria-label={m.name} onClick={onClose} onKeyDown={keys}>
      <figure>
        <img src={m.src} alt={m.name} />
        <figcaption aria-live="polite"><b>{m.name}</b> {m.job}, {ago(m.at)}{list.length > 1 ? `. ${at + 1} of ${list.length}` : ''}</figcaption>
      </figure>
    </div>,
    document.body
  )
}

/* ---------- Texts ---------- */

function Texts({ p, state, name, reports, lead, onFile, onJob }: { p: Portfolio; state: OfficeState; name: string; reports: boolean; lead: boolean; onFile: (path: string) => void; onJob: (id: string) => void }) {
  const files = p.languages.filter((l) => TEXTS.has(l.name)).flatMap((l) => l.files).sort((a, b) => lines(b) - lines(a))
  const told = p.jobs.filter((j) => j.report)
  if (!lead) return null
  const list = files.slice(0, 6)
  const words = (reports || !list.length) && told.length > 0
  return (
    <>
      {(list.length > 0 || !words) && (
        <section>
          <div className="rp-sechead"><h3 className="o-text">Texts</h3>{files.length > list.length && <span className="o-dim">{list.length} of {files.length}</span>}</div>
          {!list.length && <div className="rp-empty hung"><b className="o-text">A blank page</b><p>Texts {name} writes from now on can be read here.</p></div>}
          <ul className="rp-texts">{list.map((f) => <li key={f.path}><Page office={state.id} path={f.path} changed={f.edits} onFile={onFile} /></li>)}</ul>
        </section>
      )}
      {words && (
        <section>
          <h3 className="o-text">Reports</h3>
          <ul className="rp-texts">
            {told.slice(0, 6).map((j) => (
              <li key={j.id}>
                <article className="rp-sheet">
                  <h4><button type="button" className="o-link" onClick={() => onJob(j.id)}>{j.title}</button></h4>
                  <div className="rp-body"><Markdown text={j.report} /></div>
                  <span className="o-dim">{ago(j.endedAt ?? j.startedAt)}</span>
                </article>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

/** How a text begins, as it's written: only its words, whatever is in it. */
function Page({ office, path, changed, onFile }: { office: string; path: string; changed: number; onFile: (path: string) => void }) {
  const { data, error } = useFresh(path, changed, () => api.office.repoFile(office, path))
  const text = data?.text?.slice(0, 900).trim()
  return (
    <article className="rp-sheet">
      <h4><FileLink path={path} onFile={onFile} /></h4>
      <div className={`rp-body ${text ? 'raw' : 'o-dim'}`}>{text || error || (data ? data.why ?? 'This file is empty.' : 'Opening…')}</div>
      {data?.text && <span className="o-dim">{many(data.text.split(/\s+/).filter(Boolean).length, 'word')}</span>}
    </article>
  )
}

/* ---------- What others think ---------- */

function Praise({ p, name }: { p: Portfolio; name: string }) {
  if (!p.quotes.length && !p.awards.length) return <section><h3 className="o-text">Praise</h3><p className="o-dim">{p.totals.applause ? `You applauded ${p.totals.applause === 1 ? 'once' : `${p.totals.applause} times`}, without a word. What you write when you applaud is quoted here.` : `When you applaud ${name}, your words are quoted here.`}</p></section>
  return (
    <div className="rp-two">
      {p.quotes.length > 0 && <section><h3 className="o-text">What you said</h3><ul className="rp-quotes">{p.quotes.slice(0, 12).map((q, i) => <li key={`${q.at} ${i}`}><blockquote>“{q.text}”</blockquote><span className="o-dim">{[q.job, ago(q.at)].filter(Boolean).join(', ')}</span></li>)}</ul></section>}
      {p.awards.length > 0 && <section><h3 className="o-text">Employee of the hour</h3><ul className="o-awards">{[...p.awards].sort((a, b) => b.at - a.at).slice(0, 12).map((a) => <li key={a.at}><Cup /><div><div>{awardTime(a.at)}</div><div className="o-dim">{awardText(a)}</div></div></li>)}</ul></section>}
    </div>
  )
}

// One post for all platforms: its text once, and a row for each platform with what's different there.
// Approving hands over the stamps of exactly the drafts that are on screen, as with a single one.
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { create } from 'zustand'
import { Check, ChevronDown, ChevronRight, LoaderCircle, Pencil, Send, TriangleAlert } from 'lucide-react'
import { channelIn, channelVia, channelsIn } from '../../../shared/services'
import { AI_NOTES, canApprove, canEdit, lengthOf, type ChannelFiles, type ChannelInfo, type Draft, type DraftFile, type GroupKind, type GroupPost, type GroupText, type OutreachState } from '../../../shared/outreach'
import { fmtNumber } from '../../../shared/format'
import { api } from '../api'
import { useApp } from '../state'
import { basename } from '../util'
import { useFiles } from './outreachFiles'
import { Choices, Files, HandSteps, Looks, OptionField, byYou, pick, statusOf } from './OutreachLooks'
import { PageLink, Problem, connectionOf, inputOf, isReady, isSetUp, keepEdit, nameOf, reasonOf, useCalm, useEdits, useRun, whyWaits, when } from './outreachParts'
import { visible } from './requests'

export interface Group { id: string; kind: GroupKind; drafts: Draft[] }
export const GROUP_LABEL: Record<GroupKind, string> = { update: 'New version', devlog: 'Devlog' }

export function groupOf(drafts: Draft[], id: string | undefined): Group | undefined {
  const own = id ? drafts.filter((d) => d.group?.id === id) : []
  return own.length ? { id: id!, kind: own[0].group!.kind, drafts: [...own].sort((a, b) => nameOf(a.channel).localeCompare(nameOf(b.channel))) } : undefined
}

const waits = (d: Draft): boolean => d.status === 'draft' || d.status === 'failed'
const several = (n: number, one: string): string => (n === 1 ? `1 ${one}` : `${n} ${one}s`)
const listed = (names: string[]): string => names.join(', ').replace(/, ([^,]*)$/, ' and $1')

/** What the list says about it, most pressing first. */
export function groupFlag(g: Group): string | null {
  const n = (is: (d: Draft) => boolean) => g.drafts.filter(is).length
  const [failed, missing] = [n((d) => d.status === 'failed'), n((d) => d.status === 'draft' && d.missing.length > 0)]
  return failed ? `${failed} didn’t go out` : missing ? `${missing} not complete` : null
}

/* ---------- Which text a platform gets ---------- */

const noteIn = (d: Draft): string | undefined => AI_NOTES.find((n) => d.body.endsWith(`\n\n${n}`))
const bare = (d: Draft): string => d.body.slice(0, d.body.length - (noteIn(d)?.length ?? 0)).trim()
/**
 * The words and addresses of a text, to see that two are the same but for their markup. Only plain
 * tags are taken off: anything else in one makes it a different text, which is then shown.
 */
const words = (t: string): string =>
  t.replace(/<a href="([^"]*)">([^<]*)<\/a>/g, '$2 $1').replace(/<\/?(?:p|br|em|strong|del|code|pre|ul|ol|li|h[2-6]|blockquote)>/g, '\n')
    .replace(/\[([^\]]*)\]\(([^)\s]*)\)/g, '$1 $2').replace(/^\s*\d+\.\s/gm, '')
    .replace(/&(amp|lt|gt|quot);/g, (_, e: string) => ({ amp: '&', lt: '<', gt: '>', quot: '"' })[e]!)
    .replace(/[\s*_#`>~()•—-]+/g, '')

/** What it says, as it was written for all of them. */
export const textsOf = (state: OutreachState, g: Group): GroupPost => state.groups[g.id] ?? { title: g.drafts[0].title ?? '', body: bare(g.drafts[0]), short: null }
/** How the common texts are written. */
const MARKDOWN = { format: 'markdown' } as ChannelInfo

interface Version { label: string; /** It has a text or pictures that aren't shown above. */ own: boolean; notes: string[] }

/** A long address, with its whole site and both ends of the rest. */
const shortened = (v: string): string => {
  const [, site, rest] = /^(https?:\/\/[^/?#\s]*)(\S*)$/i.exec(v) ?? []
  return rest?.length > 32 ? `${site}${rest.slice(0, 16)}…${rest.slice(-12)}` : v
}
const ownOf = (d: Draft): string[] => d.ownWarnings ?? d.warnings

/** What goes out there compared with what's shown above, so that a closed row hides nothing. */
function versionOf(d: Draft, t: GroupPost, pictures: string[], above: DraftFile[] = d.files): Version {
  const text = bare(d)
  const info = channelVia(d.channel, d.via)
  const format = info?.format
  const is = (whole: string | null) => whole !== null && (text === whole || (format !== 'markdown' && words(text) === words(whole)))
  const which = is(t.body) ? 'Full text' : is(t.short) ? 'Short version' : null
  const notes: string[] = []
  if (which && text !== (which === 'Full text' ? t.body : t.short)) notes.push(format === 'html' ? 'written as HTML' : 'without formatting')
  if (t.title && !d.title) notes.push('no title')
  if (d.title && d.title !== t.title) notes.push(`titled “${visible(d.title)}”`)
  if (noteIn(d)) notes.push(`ends with “${noteIn(d)}”`)
  const left = pictures.filter((p) => !d.files.some((x) => x.path === p))
  if (info?.needsPicture && d.way === 'hand') notes.push('needs a picture, which you add there')
  else if (left.length && !info?.files?.some((f) => f.kind === d.kind && f.role === 'image')) notes.push('without the pictures')
  else if (left.length) {
    const why = t.without?.[d.channel]?.replace(/\.$/, '')
    notes.push(`without ${listed(left.map((p) => basename(p)))}${why ? ` (${visible(why)})` : ''}`)
  }
  const other = d.files.filter((f) => !above.some((x) => x.path === f.path && x.alt === f.alt))
  if (other.length) notes.push(`${listed(other.map((f) => basename(f.path)))} only shown here`)
  // An agent can have chosen these, and some are texts and links that people see.
  for (const o of info?.options ?? []) {
    const v = d.options[o.key]
    if (!v || v === o.preset || o.goesTo !== undefined || !o.kinds.includes(d.kind)) continue
    notes.push(`${o.label}: ${o.type === 'switch' ? (v === 'yes' ? 'Yes' : 'No') : o.choices?.find((c) => c.value === v)?.label ?? shortened(visible(v))}`)
  }
  return { label: which ?? 'Its own text', own: !which || other.length > 0, notes }
}

/* ---------- Texts that aren't saved ---------- */

export interface GroupEdit { kind: GroupKind; title: string; body: string; short: string | null; /** For a new one: where it goes. */ to?: string[]; files?: DraftFile[] }
/** By project and group (`new` for a new one). Like useEdits: closing the window loses nothing. */
export const useGroupEdits = create<Record<string, Record<string, GroupEdit>>>(() => ({}))
const keep = (project: string, key: string, e: GroupEdit) => useGroupEdits.setState((s) => ({ [project]: { ...s[project], [key]: e } }))
const drop = (project: string, key: string) => useGroupEdits.setState((s) => ({ [project]: Object.fromEntries(Object.entries(s[project] ?? {}).filter(([k]) => k !== key)) }))

/* ---------- Looking at one ---------- */

type FileState = 'ok' | 'wait' | 'lost'
interface Checked { state: FileState; check(): Promise<boolean> }

export function GroupView({ state, g, open, next }: { state: OutreachState; g: Group; /** The draft the user came for. */ open?: string; next?: string }) {
  const { project } = state
  const t = textsOf(state, g)
  // The one with the most pictures: they're shown once, with the text.
  const most = g.drafts.reduce((a, b) => (b.files.length > a.files.length ? b : a))
  const edit = useGroupEdits((s) => s[project]?.[g.id])
  // Also the ones that none of them takes: nothing else would say that they're missing.
  const pictures = [...new Set([...(t.pictures ?? []), ...g.drafts.flatMap((d) => d.files).filter((f) => f.role !== 'captions').map((f) => f.path)])]
  const shown = useFiles(project, most)
  const [checked, setChecked] = useState<Record<string, Checked>>({})
  const report = useCallback((key: string, c: Checked) => setChecked((s) => ({ ...s, [key]: c })), [])
  const fileOf = (d: Draft): Checked | undefined => checked[`${d.id} ${d.version}`]
  const { busy, error, run } = useRun()
  const [said, setSaid] = useState('')

  const drafts = g.drafts.filter((d) => d.status === 'draft')
  const ready = drafts.filter((d) => canApprove(d) && fileOf(d)?.state === 'ok')
  const [direct, hand] = [ready.filter((d) => d.way === 'direct'), ready.filter((d) => d.way === 'hand')]
  const calm = useCalm(ready.map((d) => `${d.id} ${d.version} ${d.stamp}`).join())
  const held = drafts.filter((d) => !ready.includes(d))
  const left = g.drafts.filter(waits)
  // All of them, once. One that isn't about the common text says where it is.
  const warnings = [...new Set(left.flatMap((d) => d.warnings))].map((w) => {
    const having = left.filter((d) => d.warnings.includes(w))
    return having.every((d) => ownOf(d).includes(w)) ? `${listed(having.map((d) => nameOf(d.channel)))}: ${w}` : w
  })
  // The rows say which, so many of them are only counted here.
  const some = (list: Draft[]) => (list.length > 3 ? several(list.length, 'platform') : listed(list.map((d) => nameOf(d.channel))))
  const out = g.drafts.filter((d) => d.status === 'sent').length

  const post = () => run(async () => {
    const good = (await Promise.all(ready.map(async (d) => ((await fileOf(d)!.check()) ? d : null)))).filter((d) => d !== null)
    if (!good.length) throw new Error('The files are gone or were changed, so nothing is approved.')
    await api.outreach.approveGroup(project, g.id, Object.fromEntries(good.map((d) => [d.id, d.stamp!])))
    setSaid(`Approved for ${several(good.length, 'platform')}.`)
  })
  const label = state.stopped ? `Approve for ${several(ready.length, 'platform')}`
    : !direct.length ? (hand.length ? `Get ${several(hand.length, 'text')} ready to copy` : 'Post')
      : direct.length === 1 ? `Post on ${nameOf(direct[0].channel)}`
        : `Post on ${direct.length === g.drafts.length ? 'all ' : ''}${direct.length} platforms`

  if (edit) return <GroupEditor state={state} g={g} texts={t} edit={edit} />
  return (
    <>
      <div className="out-scroll">
        <header className="out-head">
          <h2>{GROUP_LABEL[g.kind]}</h2>
          <span className={`pill ${left.length ? 'info' : out === g.drafts.length ? 'ok' : 'muted'}`}>{left.length ? 'Waiting for you' : `Out on ${out} of ${g.drafts.length}`}</span>
          <p className="hint">The same post for {several(g.drafts.length, 'platform')}. Written by {byYou(most.by)}, {when(most.createdAt)}</p>
        </header>
        <Looks key={`${most.id} ${most.version}`} d={{ ...most, title: t.title, body: t.body, shown: undefined }} info={MARKDOWN} account={null} place={null} urls={shown.urls} common />
        {left.length > 0 && pictures.length > 0 && !g.drafts.some((d) => d.files.length) && <p className="hint">Switchboard sends {listed(pictures.map((p) => basename(p)))} to none of these platforms.</p>}
        {t.short !== null && (
          <section aria-label="Short version">
            <h3>Short version</h3>
            <div className="out-card out-text" dir="auto">{visible(t.short)}</div>
          </section>
        )}
        {drafts.length > 0 && <button className="btn small out-start" data-home onClick={() => keep(project, g.id, { kind: g.kind, title: t.title, body: t.body, short: t.short })}><Pencil size={13} /> {t.short === null ? 'Edit the text' : 'Edit both texts'}</button>}
        <section aria-label="Platforms">
          <h3>Platforms</h3>
          <ul className="grp-rows">
            {g.drafts.map((d) => <PlatformRow key={d.id} state={state} d={d} v={versionOf(d, t, pictures, most.files)} open={d.id === open} report={report} />)}
          </ul>
        </section>
      </div>
      <footer className="out-foot" onClickCapture={calm}>
        {warnings.length > 0 && <ul className="out-warnings" aria-label="Look at this first">{warnings.map((w) => <li key={w}><TriangleAlert size={14} /> {visible(w)}</li>)}</ul>}
        {((direct.length > 0 && hand.length > 0) || held.length > 0) && (
          <p className="hint">
            {direct.length > 0 && hand.length > 0 && <>You post on {some(hand)} yourself, with the text ready to copy. </>}
            {held.length > 0 && <>{some(held)} {held.length === 1 ? 'isn’t ready and waits' : 'aren’t ready and wait'} here{ready.length > 0 && ', without holding up the others'}.</>}
          </p>
        )}
        {state.stopped && ready.length > 0 && <p className="hint">Everything is stopped, so Switchboard sends nothing, even after you approve it.</p>}
        <Problem text={error} />
        <span className="visually-hidden" role="status">{said}</span>
        <div className="out-actions">
          {drafts.length > 0
            ? <button className="btn primary" data-calm disabled={busy || !ready.length} onClick={post}>{busy ? <LoaderCircle size={14} className="spin" /> : hand.length && !direct.length || state.stopped ? <Check size={14} /> : <Send size={14} />} {label}</button>
            : next && <button className="btn" onClick={() => pick(project, next)}>Go to the next one that waits</button>}
        </div>
      </footer>
    </>
  )
}

function rowStatus(d: Draft, stopped: boolean, lost: boolean): [string, string] {
  if (d.status === 'rejected') return ['muted', 'Left out']
  if (lost && waits(d)) return ['warn', 'Not sent']
  if (d.status === 'draft') return d.missing.length ? ['warn', 'Needs something'] : ['info', 'Waiting']
  if (d.status === 'approved') return d.way === 'hand' ? ['info', 'Ready to copy'] : stopped ? ['warn', 'Stopped'] : ['ok', 'Going out']
  return statusOf(d)
}

function PlatformRow({ state, d, v, open: wanted, report }: { state: OutreachState; d: Draft; v: Version; open: boolean; report(key: string, c: Checked): void }) {
  const { project } = state
  const info = channelVia(d.channel, d.via)
  const c = connectionOf(state, d.channel, d.role)
  const files = useFiles(project, d)
  const { busy, error, run } = useRun()
  const lost = !!files.urls?.includes(null)
  const calm = useCalm(`${d.id} ${d.version} ${d.stamp} ${d.status}`)
  const has: FileState = lost ? 'lost' : files.urls && !files.error ? 'ok' : 'wait'
  const { check } = files
  const latest = useRef(check)
  latest.current = check
  const key = `${d.id} ${d.version}`
  useEffect(() => report(key, { state: has, check: () => latest.current() }), [key, has, report])

  // What the text above doesn't show is open from the start, and again when it changes.
  // A warning about the common text is in the footer, once for all.
  const alone = waits(d) ? ownOf(d) : []
  const must = (waits(d) && v.own) || alone.length > 0 || (d.status === 'approved' && d.way === 'hand')
  const [chosen, setChosen] = useState<{ key: string; open: boolean } | null>(null)
  const open = chosen?.key === key ? chosen.open : must || wanted
  const [tone, status] = rowStatus(d, state.stopped, lost)
  const stuck = whyWaits(state, d)
  const fill = d.status === 'draft' ? info?.options?.filter((o) => o.kinds.includes(d.kind) && !o.optional && (!o.withFiles || d.files.length > 0) && !d.options[o.key]) ?? [] : []
  const other = d.missing.filter((m) => !fill.some((o) => m.includes(`“${o.label}”`)))
  const name = nameOf(d.channel)
  const place = [d.to.startsWith(`${name}, `) ? visible(d.to.slice(name.length + 2)) : '', d.way === 'hand' && waits(d) ? 'by hand' : ''].filter(Boolean).join(', ')
  const go = (what: () => Promise<unknown>) => { if (!busy) void run(what) }
  const begun = useEdits((s) => !!s[project]?.[d.id])
  // Its editor takes the place of the whole card, and saving comes back here.
  const editOne = () => {
    if (!begun) keepEdit(project, d.id, { id: d.id, version: d.version, input: inputOf(d) })
    pick(project, d.id)
  }
  const body = `grp-${d.id}`

  return (
    <li className="ext-row grp-row" onClickCapture={calm}>
      <div className="ext-head">
        <button className="ext-open" aria-expanded={open} aria-controls={open ? body : undefined} onClick={() => setChosen({ key, open: !open })}>
          {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          <span className="ext-ident">
            <span className="ext-name">{name} {place && <span className="grp-place">{place}</span>}</span>
            <span className="grp-gets">{[v.label, ...v.notes].join(', ')}</span>
          </span>
        </button>
        <span className="grp-side">
          <span className={`pill ${tone}`}>{status}</span>
          {d.status === 'sent' && d.url && <PageLink url={d.url}>See it<span className="visually-hidden"> on {name}</span></PageLink>}
          {d.status === 'failed' && <button className="btn small" data-calm aria-disabled={busy || !canApprove(d) || has !== 'ok'} onClick={() => canApprove(d) && has === 'ok' && go(async () => {
            if (!(await files.check())) throw new Error('A file is gone or was changed, so this isn’t approved.')
            await api.outreach.approve(project, d.id, d.stamp!)
          })}>Try again<span className="visually-hidden"> on {name}</span></button>}
          {(['draft', 'failed', 'approved', 'rejected'] as Draft['status'][]).includes(d.status) && (
            <button className="btn small ghost" aria-disabled={busy} onClick={() => go(() => (d.status === 'rejected' ? api.outreach.edit(project, d.id, inputOf(d)) : api.outreach.leaveOut(project, d.id)))}>
              {d.status === 'rejected' ? 'Put back' : 'Leave out'}<span className="visually-hidden">: {name}</span>
            </button>
          )}
        </span>
      </div>
      {(d.status === 'unknown' || (reasonOf(d) && d.status !== 'rejected') || stuck || fill.length > 0 || (waits(d) && other.length > 0) || alone.length > 0 || lost || error) && (
        <div className="grp-now">
          {alone.map((w) => <p className="grp-warn" key={w}><TriangleAlert size={14} /> {visible(w)}</p>)}
          {reasonOf(d) && d.status !== 'rejected' && <p className={d.status === 'failed' ? 'grp-why' : undefined}>{visible(reasonOf(d)!)}</p>}
          {stuck && <p>{stuck}</p>}
          {d.status === 'unknown' && (
            <>
              <p>Look there first. If you say it isn’t there, it waits for you again and could be published twice.</p>
              <div className="out-actions start">
                <button className="btn small" data-calm disabled={busy} onClick={() => go(() => api.outreach.settle(project, d.id, false))}>No, it isn’t there</button>
                <button className="btn small" data-calm disabled={busy} onClick={() => go(() => api.outreach.settle(project, d.id, true))}>Yes, it’s there</button>
              </div>
            </>
          )}
          {fill.length > 0 && <FillIn d={d} fill={fill} busy={busy} save={(options) => go(() => api.outreach.edit(project, d.id, { ...inputOf(d), options: { ...d.options, ...options } }))} />}
          {waits(d) && other.map((m) => <p key={m}>{m}</p>)}
          {waits(d) && d.way === 'direct' && !(isSetUp(c) && c.status === 'connected') && <button className="btn small out-start" onClick={() => useApp.getState().openOutreach(project, 'channels')}>Open Channels</button>}
          {lost && waits(d) && <p>This one hasn’t gone out and stays here: a file is gone or was changed. Put the original back, or edit only this one and save it to use the file as it is now.</p>}
          <Problem text={error} />
        </div>
      )}
      {open && (
        <div className="ext-body" id={body}>
          {d.status === 'approved' && d.way === 'hand' && <HandSteps d={d} info={info} project={project} />}
          <Looks key={key} d={d} info={info} account={c?.account ?? null} place={d.way === 'hand' ? null : c?.place ?? null} urls={files.urls} />
          <Choices d={d} info={info} />
          {info?.level === 'approval' && waits(d) && <p className="out-rule"><strong>{info.name} is never automatic.</strong> {info.why}</p>}
          {canEdit(d) && d.status !== 'rejected' && <button className="btn small out-start" onClick={editOne}><Pencil size={13} /> {begun ? 'Go on editing this one' : 'Edit only this one'}</button>}
        </div>
      )}
    </li>
  )
}

/** What only the user knows, such as the community, right in the row. */
function FillIn({ d, fill, busy, save }: { d: Draft; fill: NonNullable<ChannelInfo['options']>; busy: boolean; save(options: Record<string, string>): void }) {
  const [values, setValues] = useState<Record<string, string>>({})
  const done = fill.every((o) => values[o.key]?.trim())
  return (
    <form className="grp-fill" onSubmit={(e) => { e.preventDefault(); if (done && !busy) save(Object.fromEntries(fill.map((o) => [o.key, values[o.key].trim()]))) }}>
      {fill.map((o) => <OptionField key={o.key} o={o} id={`${d.id}-`} value={values[o.key] ?? ''} onChange={(v) => setValues({ ...values, [o.key]: v })} />)}
      <button className="btn small" disabled={!done || busy}>Save</button>
    </form>
  )
}

/* ---------- Writing ---------- */


/** As what it goes out there, if at all. */
const kindOn = (info: ChannelInfo | undefined, kind: GroupKind) =>
  info && (kind === 'update' || info.devlog) ? (['post', 'release'] as const).find((k) => info.max[k] && info.can[k].way !== 'no' && (k === 'post' || kind === 'update')) : undefined
/** The longest text a platform takes for a post to all, or null when it says nothing. */
function roomOn(state: OutreachState, channel: string, kind: GroupKind): { title?: number; body: number } | null {
  const info = channelIn(state.connections, channel)
  const what = kindOn(info, kind)
  if (!what) return null
  const max = { ...info?.max[what], ...connectionOf(state, channel, 'marketing')?.max?.[what] }
  return max.body ? { title: max.title, body: max.body } : null
}

function Fields({ state, edit, channels, onChange }: { state: OutreachState; edit: GroupEdit; channels: string[]; onChange(patch: Partial<GroupEdit>): void }) {
  const over = (text: string, list: string[]) => list.filter((c) => { const max = roomOn(state, c, edit.kind); return max && lengthOf(text.trim(), channelIn(state.connections, c)!) > max.body })
  const long = over(edit.body, channels)
  const tooLong = edit.short?.trim() ? over(edit.short, long) : long
  const titleOver = channels.filter((c) => { const max = roomOn(state, c, edit.kind)?.title; return max && lengthOf(edit.title, channelIn(state.connections, c)!) > max })
  return (
    <>
      <div className="field">
        <label htmlFor="grp-title">Title</label>
        <input id="grp-title" className="input" value={edit.title} aria-describedby="grp-title-n" onChange={(e) => onChange({ title: e.target.value })} />
        <p className={titleOver.length ? 'field-warn' : 'hint'} id="grp-title-n">{titleOver.length ? `Too long for ${listed(titleOver.map(nameOf))}.` : 'Every post needs one. Platforms without titles leave it out.'}</p>
      </div>
      <div className="field">
        <label htmlFor="grp-body">Text</label>
        <textarea id="grp-body" className="input out-body" rows={10} value={edit.body} aria-describedby="grp-body-n" onChange={(e) => onChange({ body: e.target.value })} />
        <p className="hint" id="grp-body-n">Markdown works here.{long.length > 0 && ` Too long for ${listed(long.map(nameOf))}, so the short version goes there.`}</p>
      </div>
      {(long.length > 0 || edit.short !== null) && (
        <div className="field">
          <label htmlFor="grp-short">Short version</label>
          <textarea id="grp-short" className="input out-body grp-short" rows={4} value={edit.short ?? ''} aria-describedby="grp-short-n" onChange={(e) => onChange({ short: e.target.value })} />
          <p className={edit.short?.trim() && tooLong.length ? 'field-warn' : 'hint'} id="grp-short-n">
            {edit.short?.trim() ? (tooLong.length ? `Still too long for ${listed(tooLong.map((c) => `${nameOf(c)} (${fmtNumber(roomOn(state, c, edit.kind)!.body)})`))}.` : 'Fits everywhere it goes.') : long.length ? `Without one, ${listed(long.map(nameOf))} can’t take part.` : 'For platforms that only take a few words.'}
          </p>
        </div>
      )}
    </>
  )
}

function GroupEditor({ state, g, texts, edit }: { state: OutreachState; g: Group; texts: GroupText; edit: GroupEdit }) {
  const { project } = state
  const { busy, error, run } = useRun()
  const to = g.drafts.filter((d) => d.status === 'draft')
  const untouched = edit.title === texts.title && edit.body === texts.body && edit.short === texts.short
  const own = to.filter((d) => versionOf(d, texts, []).label === 'Its own text')
  const leave = () => { if (untouched || confirm('Throw away your changes?')) drop(project, g.id) }
  const save = (e: FormEvent) => {
    e.preventDefault()
    if (busy || !edit.body.trim() || !edit.title.trim()) return
    void run(async () => {
      await api.outreach.editGroup(project, g.id, { title: edit.title, body: edit.body, ...(edit.short !== null ? { short: edit.short } : {}) })
      drop(project, g.id)
    })
  }
  return (
    <form className="out-edit" onSubmit={save} noValidate>
      <div className="out-scroll">
        <header className="out-head">
          <h2>Edit: {GROUP_LABEL[g.kind].toLowerCase()}</h2>
          <p className="hint">Changes the text on {listed(to.map((d) => nameOf(d.channel)))}. What’s out already stays as it is.</p>
        </header>
        {own.length > 0 && <p className="field-warn"><TriangleAlert size={14} /> {listed(own.map((d) => nameOf(d.channel)))} had a text of {own.length === 1 ? 'its' : 'their'} own. Saving replaces it.</p>}
        <Fields state={state} edit={edit} channels={to.map((d) => d.channel)} onChange={(p) => keep(project, g.id, { ...edit, ...p })} />
      </div>
      <footer className="out-foot">
        <Problem text={error} />
        <div className="out-actions">
          <span className="hint">Saving doesn’t publish anything.</span>
          <div className="spacer" />
          <button type="button" className="btn ghost" disabled={busy} onClick={leave}>Cancel</button>
          <button className="btn primary" disabled={busy || !edit.body.trim() || !edit.title.trim() || !to.length}>{busy ? <><LoaderCircle size={14} className="spin" /> Saving…</> : 'Save'}</button>
        </div>
      </footer>
    </form>
  )
}

/** The platforms that take a post like this: the connected ones, and the ones the user posts on by hand. */
function reachOf(state: OutreachState, kind: GroupKind): { ready: ChannelInfo[]; hand: ChannelInfo[]; off: ChannelInfo[] } {
  const fit = channelsIn(state.connections).filter((i) => isReady(state, i.id) && kindOn(i, kind))
  const on = (i: ChannelInfo) => { const c = connectionOf(state, i.id, 'marketing'); return isSetUp(c) && c.status === 'connected' }
  return { ready: fit.filter((i) => i.can[kindOn(i, kind)!].way === 'direct' && on(i)), hand: fit.filter((i) => i.can[kindOn(i, kind)!].way === 'hand'), off: fit.filter((i) => i.can[kindOn(i, kind)!].way === 'direct' && !on(i)) }
}

const FRESH: GroupEdit = { kind: 'update', title: '', body: '', short: null }
export const NEW_GROUP = 'new group'

export function NewGroup({ state }: { state: OutreachState }) {
  const { project } = state
  const edit = useGroupEdits((s) => s[project]?.new) ?? FRESH
  const { busy, error, run } = useRun()
  const { ready, hand, off } = reachOf(state, edit.kind)
  const offered = [...ready, ...hand].map((i) => i.id as string)
  const to = (edit.to ?? ready.map((i) => i.id as string)).filter((id) => offered.includes(id))
  const change = (patch: Partial<GroupEdit>) => keep(project, 'new', { ...edit, ...patch })
  const begun = !!(edit.title || edit.body || edit.short || edit.files?.length)
  // What the platforms take together. Each gets those that fit there, and its row says which it doesn't.
  const rules = [...ready, ...hand].filter((i) => to.includes(i.id)).flatMap((i) => i.files?.filter((f) => f.role === 'image' && f.kind === kindOn(i, edit.kind)).map((f) => ({ ...f, name: i.name })) ?? [])
  const rule: ChannelFiles | null = rules.length ? { kind: 'post', role: 'image', min: 0, max: Math.max(...rules.map((r) => r.max)), bytes: Math.max(...rules.map((r) => r.bytes)), types: [...new Set(rules.flatMap((r) => r.types))] } : null
  const need = rules.filter((r) => r.min > (edit.files?.length ?? 0)).map((r) => r.name)
  const complete = !!edit.title.trim() && !!edit.body.trim() && to.length > 0
  const save = (e: FormEvent) => {
    e.preventDefault()
    if (busy || !complete) return
    void run(async () => {
      const id = await api.outreach.addGroup(project, { kind: edit.kind, title: edit.title.trim(), body: edit.body.trim(), short: edit.short?.trim() || null, channels: to, ...(rule && edit.files?.length ? { files: edit.files } : {}) })
      drop(project, 'new')
      pick(project, `group ${id}`)
    })
  }
  const box = (i: ChannelInfo) => (
    <label key={i.id} className="grp-tick"><input type="checkbox" checked={to.includes(i.id)} onChange={(e) => change({ to: e.target.checked ? [...to, i.id] : to.filter((x) => x !== i.id) })} /> {i.name}</label>
  )
  return (
    <form className="out-edit" onSubmit={save} noValidate>
      <div className="out-scroll">
        <header className="out-head"><h2>Post to all platforms</h2><p className="hint">You write it once. Before anything goes out, you see it as it will be on each platform.</p></header>
        <div className="seg out-start" role="group" aria-label="What it’s about">
          {(Object.keys(GROUP_LABEL) as GroupKind[]).map((k) => <button type="button" key={k} autoFocus={k === edit.kind} aria-pressed={k === edit.kind} onClick={() => change({ kind: k })}>{GROUP_LABEL[k]}</button>)}
        </div>
        <Fields state={state} edit={edit} channels={to} onChange={change} />
        {rule && <Files rule={rule} files={edit.files ?? []} onChange={(files) => change({ files })} />}
        {need.length > 0 && <p className="field-warn"><TriangleAlert size={14} /> {listed(need)} {need.length === 1 ? 'needs' : 'need'} a picture.</p>}
        <section aria-label="Where it goes">
          <h3>Where it goes</h3>
          {ready.length > 0 ? <div className="grp-ticks" role="group" aria-label="Switchboard posts there">{ready.map(box)}</div>
            : <p>No platform is connected yet. <button type="button" className="link-btn" onClick={() => useApp.getState().openOutreach(project, 'channels')}>Open Channels</button></p>}
          {hand.length > 0 && (
            <details className="out-details" open={!ready.length || hand.some((i) => to.includes(i.id)) || undefined}>
              <summary>{several(hand.length, 'more platform')} where you post it yourself</summary>
              <div className="grp-ticks" role="group" aria-label="You post there yourself">{hand.map(box)}</div>
            </details>
          )}
          {off.length > 0 && <p className="hint">Not connected: {listed(off.map((i) => i.name))}.</p>}
        </section>
      </div>
      <footer className="out-foot">
        <Problem text={error} />
        <div className="out-actions">
          <span className="hint">Saving doesn’t publish anything.</span>
          <div className="spacer" />
          {begun && <button type="button" className="btn ghost" disabled={busy} onClick={() => { if (confirm('Throw away this post?')) { drop(project, 'new'); pick(project) } }}>Throw away</button>}
          <button className="btn primary" disabled={busy || !complete}>{busy ? <><LoaderCircle size={14} className="spin" /> Saving…</> : `Save for ${several(to.length, 'platform')}`}</button>
        </div>
      </footer>
    </form>
  )
}

// What a single draft and a post to all platforms share on screen: how it looks, its options, and posting it by hand.
import { useMemo, useState } from 'react'
import ReactMarkdown, { defaultUrlTransform, type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Check, ClipboardCopy, ExternalLink, Image as ImageIcon, TriangleAlert, X } from 'lucide-react'
import { lengthOf, type ChannelFiles, type ChannelInfo, type ChannelOption, type Draft, type DraftFile, type DraftInput } from '../../../shared/outreach'
import { fmtNumber } from '../../../shared/format'
import { api } from '../api'
import { useApp } from '../state'
import { basename } from '../util'
import { Guard } from './Guard'
import { tooMuch } from './Markdown'
import { CaptionsView, FILE_NAME, FileLine, FileView, type FileUrls } from './outreachFiles'
import { Problem, askToOpen, useRun } from './outreachParts'
import { visible } from './requests'

export const pick = (project: string, draft?: string) => useApp.setState({ outreachPage: { project, tab: 'outbox', draft } })
export const byYou = (by: string) => (by === 'you' ? 'you' : by)

const STATUS: Record<Draft['status'], [string, string]> = {
  draft: ['info', 'Waiting for you'], approved: ['ok', 'Approved'], sending: ['info', 'Going out'], sent: ['ok', 'Out'], failed: ['hot', 'Didn’t go out'], unknown: ['warn', 'Not clear'], rejected: ['muted', 'Rejected']
}
export const statusOf = (d: Draft): [string, string] => (d.status === 'draft' && d.missing.length ? ['warn', 'Not complete'] : d.status === 'approved' && d.way === 'hand' ? ['info', 'Ready to post'] : STATUS[d.status])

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
export function Looks({ d, info, account, place, urls, common }: { d: Draft; info?: ChannelInfo; account: string | null; place: string | null; urls: FileUrls; /** The text of a post to all platforms: nobody's account yet. */ common?: boolean }) {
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
    <section aria-label={common ? 'The text' : 'How it looks'}>
      <div className="out-looks-head">
        <h3>{common ? 'The text' : exact ? 'Exactly what goes out' : 'How it looks'}</h3>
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
        {d.kind !== 'video' && !common && <div className="out-card-who"><span className="out-face" aria-hidden>{who.replace(/^[@u/]+/, '')[0]?.toUpperCase()}</span><b>{who}</b>{place && <span className="faint">{place}</span>}</div>}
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

export function Choices({ d, info }: { d: DraftInput; info?: ChannelInfo }) {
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
export function HandSteps({ d, info, project }: { d: Draft; info?: ChannelInfo; project: string }) {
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

/** One option to choose or fill in. `id` keeps apart the same one of two drafts on screen. */
export function OptionField({ o, value: v, onChange: set, id = '' }: { o: ChannelOption; value: string; onChange(value: string): void; id?: string }) {
  const at = `${id}${o.key}`
  const choices = o.type === 'switch' ? [{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }] : o.choices ?? []
  return (
    <div className="field" role={o.type === 'text' ? undefined : 'group'} aria-labelledby={`out-o-${at}`}>
      <label id={`out-o-${at}`} htmlFor={o.type === 'text' || choices.length > 4 ? `out-i-${at}` : undefined}>{`${o.label}${o.optional ? ' (optional)' : ''}`}</label>
      {o.type === 'text' ? <input id={`out-i-${at}`} className="input" value={v} onChange={(e) => set(e.target.value)} />
        : choices.length > 4 ? <select id={`out-i-${at}`} className="select" value={v} onChange={(e) => set(e.target.value)}><option value="">Choose…</option>{choices.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}</select>
          : <div className="seg out-start">{choices.map((x) => <button type="button" key={x.value} aria-pressed={v === x.value} onClick={() => set(v === x.value && o.optional ? '' : x.value)}>{x.label}</button>)}</div>}
      {o.help && <p className="hint">{o.help}</p>}
    </div>
  )
}

export function Counter({ text, max, info, id, ours }: { text: string; max: number; info: ChannelInfo; id: string; ours?: boolean }) {
  const n = lengthOf(text, info)
  const left = max - n
  return (
    <span id={id} className={`out-count ${left < 0 ? 'over' : left <= max * 0.1 ? 'near' : ''}`}>
      {fmtNumber(n)} of {fmtNumber(max)}{info.counts === 'bytes' ? ' bytes' : ''}{ours && ' (Switchboard’s own limit)'}{left < 0 && `, ${fmtNumber(-left)} too many`}
    </span>
  )
}

const size = (bytes: number) => (bytes >= 1024 ** 3 ? `${Math.round(bytes / 1024 ** 3)} GB` : `${Math.round(bytes / 1024 ** 2)} MB`)
export function Files({ rule, files, onChange }: { rule: ChannelFiles; files: DraftFile[]; onChange(files: DraftFile[]): void }) {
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

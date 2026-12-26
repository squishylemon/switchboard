// What can be changed in a storyboard: about the whole video, its thumbnail, and each kind of scene.
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { ImagePlus, Play, Plus, Square, TriangleAlert, X } from 'lucide-react'
import {
  FOCUS, LANGUAGES, LONGEST, MAX, MUSIC, STYLES, THEMES,
  type Focus, type Language, type Music, type PictureRef, type Scene, type SceneKind, type Storyboard, type Style
} from '../../../shared/storyboard'
import { api } from '../api'
import { compose, RATE } from '../video/music'
import { clock, type Problems } from './videoProblems'
import { forgetPicture, usePictures } from './videoStill'

export const KIND: Record<SceneKind, { name: string; what: string }> = {
  title: { name: 'Title', what: 'Big words, with a picture if you like' },
  picture: { name: 'Picture', what: 'One picture, with a zoom' },
  compare: { name: 'Compare', what: 'Two pictures, before and after' },
  list: { name: 'List', what: 'Up to six points, one after the other' },
  code: { name: 'Code', what: 'The few lines that matter' },
  end: { name: 'End', what: 'A question, or what to do next' }
}
const STYLE: Partial<Record<Style, string>> = { clean: 'Clean', adventure: 'Adventure', pixel: 'Pixel', paper: 'Paper', loud: 'Loud' }
const SOUND: Partial<Record<Music, string>> = { none: 'None', calm: 'Calm', bright: 'Bright' }
const LANG: Partial<Record<Language, string>> = { text: 'Plain text', javascript: 'JavaScript', typescript: 'TypeScript', csharp: 'C#', cpp: 'C++', python: 'Python', gdscript: 'GDScript', lua: 'Lua', rust: 'Rust', go: 'Go', java: 'Java', json: 'JSON', shell: 'Shell' }
const first = (s: string) => s[0].toUpperCase() + s.slice(1)

/** What every field needs to know: whose video, and what's wrong where. */
export interface Around { project: string; problems: Problems; /** Pictures the video or the project has already. */ used: PictureRef[] }

/* ---------- One field ---------- */

const Wrong = ({ id, text }: { id: string; text?: string }) => (text ? <p className="field-error" id={id}>{text}</p> : null)

function Text({ label, at, value, max, lines, hint, mono, problems, onChange }: { label: string; at: string; value: string; max: number; lines?: number; hint?: string; mono?: boolean; problems: Problems; onChange(v: string): void }) {
  const id = useId()
  const n = [...value].length
  const wrong = problems.get(at)
  const props = {
    id, className: `input ${wrong ? 'invalid' : ''} ${mono ? 'vid-code' : ''}`, value, 'data-at': at, 'aria-invalid': !!wrong, 'aria-describedby': `${id}-w`, spellCheck: !mono,
    onChange: (e: { target: { value: string } }) => onChange(e.target.value)
  }
  return (
    <div className="field">
      <label htmlFor={id}>{label}{n > max * 0.8 && <span className={`out-count ${n > max ? 'over' : 'near'}`}>{n} / {max}</span>}</label>
      {lines ? <textarea {...props} rows={lines} wrap={mono ? 'off' : undefined} /> : <input {...props} />}
      <Wrong id={`${id}-w`} text={wrong} />
      {hint && <p className="hint">{hint}</p>}
    </div>
  )
}

function Choice<T extends string>({ label, all, value, name, onChange, children }: { label: string; all: readonly T[]; value: T; name: (v: T) => string; onChange(v: T): void; children?: ReactNode }) {
  const id = useId()
  return (
    <div className="field" role="group" aria-labelledby={id}>
      <span className="field-label" id={id}>{label}</span>
      <div className="vid-row">
        <div className="seg vid-seg">{all.map((v) => <button type="button" key={v} aria-pressed={v === value} onClick={() => onChange(v)}>{name(v)}</button>)}</div>
        {children}
      </div>
    </div>
  )
}

function Seconds({ at, value, needs, problems, onChange }: { at: string; value: number; needs?: number; problems: Problems; onChange(v: number): void }) {
  const id = useId()
  // What's typed stays as it is until it's a number.
  const [text, setText] = useState(String(value))
  useEffect(() => { if (Number(text.replace(',', '.')) !== value) setText(String(value)) }, [value])
  const wrong = problems.get(at)
  const set = (v: string) => { setText(v); const n = Number(v.replace(',', '.')); if (v.trim() && Number.isFinite(n)) onChange(Math.round(n * 10) / 10) }
  const step = (by: number) => { const n = Math.min(MAX.most, Math.max(MAX.least, Math.round((value + by) * 2) / 2)); setText(String(n)); onChange(n) }
  return (
    <div className="field">
      <label htmlFor={id}>How long, in seconds</label>
      <div className="vid-row">
        <div className="vid-step">
          <button type="button" className="icon-btn" aria-label="Half a second less" disabled={value <= MAX.least} onClick={() => step(-0.5)}>−</button>
          <input id={id} className={`input ${wrong ? 'invalid' : ''}`} inputMode="decimal" value={text} data-at={at} aria-invalid={!!wrong} aria-describedby={`${id}-w`} onChange={(e) => set(e.target.value)} onBlur={() => setText(String(value))} onKeyDown={(e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); step(e.key === 'ArrowUp' ? 0.5 : -0.5) } }} />
          <button type="button" className="icon-btn" aria-label="Half a second more" disabled={value >= MAX.most} onClick={() => step(0.5)}>+</button>
        </div>
        {needs !== undefined && !wrong && needs <= MAX.most && <button type="button" className="btn small" onClick={() => { setText(String(needs)); onChange(needs) }}>Make it {needs}</button>}
      </div>
      <Wrong id={`${id}-w`} text={wrong && `From ${MAX.least} to ${MAX.most} seconds.`} />
      {needs !== undefined && !wrong && <p className="field-warn"><TriangleAlert size={14} /> {needs > MAX.most ? 'There’s more text than people can read. Split it into two scenes.' : `The text takes about ${needs} seconds to read.`}</p>}
    </div>
  )
}

/** Choosing a picture: a new one from the computer, by dropping it here, or one that was used before. */
function Picture({ label, at, value, optional, around, onChange }: { label: string; at: string; value: PictureRef | null; optional?: boolean; around: Around; onChange(ref: PictureRef | null): void }) {
  const id = useId()
  const { project, problems, used } = around
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [over, setOver] = useState(false)
  const others = used.filter((r) => r !== value)
  const known = usePictures(project, [value ?? '', ...(open ? others : [])])
  const now = value ? known.get(value) : undefined
  const gone = !!now && !now.url
  const wrong = problems.get(at)
  const take = async (path: string | null) => {
    if (!path) return
    setBusy(true)
    setError(null)
    try {
      const { ref } = await api.videos.accept(project, path)
      if (gone) forgetPicture(ref)
      onChange(ref)
      setOpen(false)
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }
  return (
    <div className="field" role="group" aria-labelledby={id}>
      <span className="field-label" id={id}>{label}{optional && ' (optional)'}</span>
      <div
        className={`vid-pick ${over ? 'over' : ''} ${wrong ? 'invalid' : ''}`}
        onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); e.stopPropagation(); setOver(true) } }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); e.stopPropagation(); setOver(false); const f = e.dataTransfer.files[0]; if (f) void take(api.pathForFile(f)) }}
      >
        {now?.url ? <img src={now.url} alt="" /> : <span className="vid-none" aria-hidden><ImagePlus size={18} /></span>}
        <div className="vid-row">
          <button type="button" className="btn small" disabled={busy} data-at={at} aria-describedby={`${id}-w`} onClick={() => void api.pickFile().then(take, (e) => setError((e as Error).message))}>{busy ? 'Reading…' : value ? 'Choose another…' : 'Choose a file…'}</button>
          {others.length > 0 && <button type="button" className="btn small" aria-expanded={open} onClick={() => setOpen(!open)}>Used before</button>}
          {optional && value && <button type="button" className="btn small ghost" onClick={() => onChange(null)}><X size={13} /> Remove</button>}
        </div>
      </div>
      {open && others.length > 0 && (
        <div className="vid-used">
          {others.map((r, i) => {
            const k = known.get(r)
            return k && !k.url ? null : <button type="button" key={r} aria-label={`Picture ${i + 1}`} onClick={() => { onChange(r); setOpen(false) }}>{k?.url && <img src={k.url} alt="" loading="lazy" />}</button>
          })}
        </div>
      )}
      <Wrong id={`${id}-w`} text={error ?? wrong} />
    </div>
  )
}

/* ---------- The whole video ---------- */

export function VideoFields({ s, problems, onChange }: { s: Storyboard; problems: Problems; onChange(p: Partial<Storyboard>): void }) {
  const id = useId()
  return (
    <>
      <Text label="Title" at="title" value={s.title} max={MAX.title} problems={problems} onChange={(title) => onChange({ title })} hint="People see it where the video is published." />
      <Text label="Description" at="description" value={s.description} max={MAX.description} lines={5} problems={problems} onChange={(description) => onChange({ description })} />
      <Choice label="Style" all={STYLES} value={s.style} name={(v) => STYLE[v] ?? first(v)} onChange={(style) => onChange({ style })} />
      <Choice label="Background" all={THEMES} value={s.theme} name={first} onChange={(theme) => onChange({ theme })} />
      <div className="field">
        <label htmlFor={id}>Colour of lines and marks</label>
        <input id={id} type="color" className="vid-colour" value={/^#[0-9a-f]{6}$/i.test(s.accent) ? s.accent : '#c96442'} data-at="accent" onChange={(e) => onChange({ accent: e.target.value })} />
      </div>
      <Choice label="Music" all={MUSIC} value={s.music} name={(v) => SOUND[v] ?? first(v)} onChange={(music) => onChange({ music })}><Listen key={s.music} music={s.music} /></Choice>
      <Choice label="Shape" all={['wide', 'short'] as const} value={s.shape} name={(v) => (v === 'wide' ? 'Wide, 16:9' : 'Upright, 9:16')} onChange={(shape) => onChange({ shape })} />
      <p className="hint">Up to {clock(LONGEST[s.shape])}. {s.shape === 'short' ? 'For YouTube Shorts and the like.' : ''}</p>
      <Text label="Name of the project" at="project" value={s.project} max={MAX.project} problems={problems} onChange={(project) => onChange({ project })} hint="Small, on titles and at the end." />
    </>
  )
}

/** A few bars of the music. */
function Listen({ music }: { music: Music }) {
  const [on, setOn] = useState(false)
  const stop = useRef<() => void>(() => {})
  useEffect(() => () => stop.current(), [])
  if (music === 'none') return null
  const start = () => {
    const ctx = new AudioContext({ sampleRate: RATE })
    const [left, right] = compose(music, 14)
    const b = ctx.createBuffer(2, left.length, RATE)
    b.copyToChannel(left, 0)
    b.copyToChannel(right, 1)
    const n = ctx.createBufferSource()
    n.buffer = b
    n.connect(ctx.destination)
    n.onended = () => stop.current()
    stop.current = () => { stop.current = () => {}; void ctx.close(); setOn(false) }
    n.start()
    setOn(true)
  }
  return <button type="button" className="btn small" onClick={() => (on ? stop.current() : start())}>{on ? <><Square size={12} /> Stop</> : <><Play size={13} /> Listen</>}</button>
}

export function ThumbnailFields({ s, around, onChange }: { s: Storyboard; around: Around; onChange(p: Partial<Storyboard['thumbnail']>): void }) {
  return (
    <>
      <Text label="Words on it" at="thumbnail.text" value={s.thumbnail.text} max={MAX.thumbnail} problems={around.problems} onChange={(text) => onChange({ text })} hint="Two to four words that add something to the picture. Not the title again." />
      <Picture label="Picture" at="thumbnail.picture" value={s.thumbnail.picture} optional around={around} onChange={(picture) => onChange({ picture })} />
    </>
  )
}

/* ---------- One scene ---------- */

const POINT: Record<Focus, string> = { 'top-left': 'Top left', top: 'Top', 'top-right': 'Top right', left: 'Left', center: 'The middle', right: 'Right', 'bottom-left': 'Bottom left', bottom: 'Bottom', 'bottom-right': 'Bottom right' }
const GRID = Object.keys(POINT) as Focus[]

export function SceneFields({ scene: x, i, needs, around, onChange }: { scene: Scene; i: number; needs?: number; around: Around; onChange(p: Partial<Scene>): void }) {
  const { problems } = around
  const at = (k: string) => `scenes.${i}.${k}`
  const text = (label: string, k: string, value: string, max: number, hint?: string) => <Text label={label} at={at(k)} value={value} max={max} problems={problems} hint={hint} onChange={(v) => onChange({ [k]: v } as Partial<Scene>)} />
  const picture = (label: string, k: string, value: PictureRef | null, optional = false) => <Picture key={k} label={label} at={at(k)} value={value} optional={optional} around={around} onChange={(v) => onChange({ [k]: v ?? (optional ? null : '') } as Partial<Scene>)} />
  return (
    <>
      {x.kind === 'picture' && picture('Picture', 'picture', x.picture)}
      {x.kind === 'compare' && <>{picture('Before', 'before', x.before)}{picture('After', 'after', x.after)}</>}
      {text(x.kind === 'title' || x.kind === 'end' ? 'Heading' : 'Heading (optional)', 'heading', x.heading, MAX.heading)}
      {(x.kind === 'title' || x.kind === 'end') && text('Line under it (optional)', 'text', x.text, MAX.text)}
      {x.kind === 'list' && <Points items={x.items} at={at('items')} problems={problems} onChange={(items) => onChange({ items })} />}
      {x.kind === 'code' && <CodeFields x={x} at={at} problems={problems} onChange={onChange} />}
      {x.kind === 'compare' && <div className="vid-two">{text('First label', 'beforeLabel', x.beforeLabel, MAX.label)}{text('Second label', 'afterLabel', x.afterLabel, MAX.label)}</div>}
      <Text label="Caption (optional)" at={at('caption')} value={x.caption} max={MAX.caption} lines={3} problems={problems} onChange={(v) => onChange({ caption: v.replace(/\n/g, ' ') })} hint="What a narrator would say. It’s written at the bottom." />
      <Seconds at={at('seconds')} value={x.seconds} needs={needs} problems={problems} onChange={(seconds) => onChange({ seconds })} />
      {x.kind === 'picture' && (
        <>
          <Choice label="Zoom" all={['in', 'out', 'none'] as const} value={x.move} name={(v) => ({ in: 'In', out: 'Out', none: 'None' })[v]} onChange={(move) => onChange({ move })} />
          {x.move !== 'none' && (
            <div className="field" role="group" aria-labelledby={`focus-${i}`}>
              <span className="field-label" id={`focus-${i}`}>Towards: {POINT[x.focus]?.toLowerCase()}</span>
              <div className="vid-focus">{GRID.filter((f) => FOCUS.includes(f)).map((f) => <button type="button" key={f} aria-pressed={x.focus === f} aria-label={POINT[f]} title={POINT[f]} onClick={() => onChange({ focus: f })} />)}</div>
            </div>
          )}
        </>
      )}
      {x.kind === 'title' && picture('Picture with it', 'picture', x.picture, true)}
    </>
  )
}

function Points({ items, at, problems, onChange }: { items: string[]; at: string; problems: Problems; onChange(items: string[]): void }) {
  const box = useRef<HTMLDivElement>(null)
  const go = useRef<number | null>(null)
  useEffect(() => { if (go.current !== null) box.current?.querySelectorAll('input')[go.current]?.focus(); go.current = null }, [items.length])
  const add = (i: number) => { if (items.length < MAX.items) { go.current = i; onChange([...items.slice(0, i), '', ...items.slice(i)]) } }
  const remove = (i: number) => { go.current = Math.max(0, i - 1); onChange(items.filter((_, k) => k !== i)) }
  return (
    <div className="field" role="group" aria-label="Points" ref={box}>
      <span className="field-label">Points</span>
      {items.map((t, i) => {
        const wrong = problems.get(`${at}.${i}`)
        return (
          <div key={i}>
            <div className="vid-row">
              <input
                className={`input ${wrong ? 'invalid' : ''}`} value={t} data-at={`${at}.${i}`} aria-label={`Point ${i + 1}`} aria-invalid={!!wrong} onChange={(e) => onChange(items.map((x, k) => (k === i ? e.target.value : x)))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') { e.preventDefault(); add(i + 1) }
                  if (e.key === 'Backspace' && !t && items.length > 1) { e.preventDefault(); remove(i) }
                }}
              />
              <button type="button" className="icon-btn" aria-label={`Remove point ${i + 1}`} title="Remove" disabled={items.length < 2} onClick={() => remove(i)}><X size={14} /></button>
            </div>
            {wrong && <p className="field-error">{wrong}</p>}
          </div>
        )
      })}
      {problems.get(at) && <p className="field-error">{problems.get(at)}</p>}
      {items.length < MAX.items && <button type="button" className="btn small out-start" data-at={items.length ? undefined : at} onClick={() => add(items.length)}><Plus size={13} /> Add a point</button>}
    </div>
  )
}

function CodeFields({ x, at, problems, onChange }: { x: Extract<Scene, { kind: 'code' }>; at: (k: string) => string; problems: Problems; onChange(p: Partial<Scene>): void }) {
  const id = useId()
  const lines = x.code.split('\n').length
  const mark = (k: 0 | 1, v: string) => {
    const n = Math.round(Number(v)) || 1
    const m: [number, number] = [...(x.marked ?? [1, 1])] as [number, number]
    m[k] = Math.max(1, Math.min(lines, n))
    onChange({ marked: k ? [Math.min(m[0], m[1]), m[1]] : [m[0], Math.max(m[0], m[1])] })
  }
  return (
    <>
      <Text label="Code" at={at('code')} value={x.code} max={MAX.codeLines * (MAX.codeLine + 1)} lines={7} mono problems={problems} onChange={(code) => onChange({ code })} hint={`Up to ${MAX.codeLines} lines of ${MAX.codeLine} characters. No keys or passwords.`} />
      <div className="field">
        <label htmlFor={id}>Language, for the colours</label>
        <select id={id} className="select" value={x.language} onChange={(e) => onChange({ language: e.target.value as Language })}>{LANGUAGES.map((l) => <option key={l} value={l}>{LANG[l] ?? l}</option>)}</select>
      </div>
      <div className="field">
        <label className="check"><input type="checkbox" checked={!!x.marked} onChange={(e) => onChange({ marked: e.target.checked ? [1, 1] : null })} /> Highlight some lines</label>
        {x.marked && (
          <div className="vid-row">
            From <input type="number" className="input vid-num" min={1} max={lines} value={x.marked[0]} data-at={at('marked')} aria-label="First highlighted line" onChange={(e) => mark(0, e.target.value)} />
            to <input type="number" className="input vid-num" min={1} max={lines} value={x.marked[1]} aria-label="Last highlighted line" onChange={(e) => mark(1, e.target.value)} />
          </div>
        )}
        <Wrong id={`${id}-m`} text={problems.get(at('marked'))} />
      </div>
    </>
  )
}

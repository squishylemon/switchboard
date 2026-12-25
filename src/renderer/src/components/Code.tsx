/** Code as an editor shows it: a header with its name, line numbers, colours, and diffs on red and green lines. */
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Check, Copy } from 'lucide-react'
import { useColours, type Line } from '../code/highlight'
import { langName, langOfFile } from '../code/langs'
import { diffRows, patchRows, type Row } from '../code/lines'
import { basename } from '../util'
import { Guard, Plain } from './Guard'

/** Lines that are put on the page together. The ones far away from the view cost next to nothing. */
const CHUNK = 60

function CopyButton({ text, what = 'code' }: { text: string; what?: string }) {
  const [done, setDone] = useState(false)
  useEffect(() => {
    if (!done) return
    const t = setTimeout(() => setDone(false), 1600)
    return () => clearTimeout(t)
  }, [done])
  return (
    <button type="button" className={`code-copy ${done ? 'done' : ''}`} aria-label={done ? 'Copied' : `Copy ${what}`} title={done ? 'Copied' : `Copy ${what}`} onClick={() => navigator.clipboard.writeText(text).then(() => setDone(true), () => {})}>
      {done ? <Check size={13} /> : <Copy size={13} />}
      <span aria-live="polite">{done ? 'Copied' : 'Copy'}</span>
    </button>
  )
}

const classOf = (style: number): string => {
  const f = style >> 8
  return (style & 255 ? `k${style & 255}` : '') + (f & 1 ? ' k-i' : '') + (f & 2 ? ' k-b' : '') + (f & 4 ? ' k-u' : '') + (f & 8 ? ' k-s' : '')
}

/** One line in its colours. What the colours don't cover yet stays plain. */
function pieces(text: string, line: Line | undefined, key: string): ReactNode {
  if (!line?.length) return text
  const out: ReactNode[] = []
  let at = 0
  for (let i = 0; i < line.length && at < text.length; i += 2) {
    const part = text.slice(at, (at += line[i]))
    out.push(line[i + 1] ? <span key={key + i} className={classOf(line[i + 1])}>{part}</span> : part)
  }
  if (at < text.length) out.push(text.slice(at))
  return out
}

/** Whether an element is near the view, checked before the first paint. Stays true. */
let watcher: IntersectionObserver | null = null
const watching = new WeakMap<Element, () => void>()
function useNear<T extends Element>(): [React.RefObject<T | null>, boolean] {
  const ref = useRef<T>(null)
  const [near, setNear] = useState(false)
  useLayoutEffect(() => {
    const el = ref.current
    if (near || !el) return
    const r = el.getBoundingClientRect()
    if (r.bottom > -800 && r.top < innerHeight + 800) return setNear(true)
    watcher ??= new IntersectionObserver((all) => all.forEach((e) => e.isIntersecting && watching.get(e.target)?.()), { scrollMargin: '800px', rootMargin: '800px' } as IntersectionObserverInit)
    watching.set(el, () => setNear(true))
    watcher.observe(el)
    return () => watcher?.unobserve(el)
  }, [near])
  return [ref, near]
}

interface ChunkProps { texts: string[]; colours: (Line | undefined)[]; nums: string | null; kinds: Row['kind'][] | null }
const alike = (a: readonly unknown[] | null, b: readonly unknown[] | null) => a === b || (!!a && !!b && a.length === b.length && a.every((x, i) => x === b[i]))
const Chunk = memo(function Chunk({ texts, colours, nums, kinds }: ChunkProps) {
  const [ref, near] = useNear<HTMLDivElement>()
  const n = texts.length
  const line = (i: number) => (near ? pieces(texts[i], colours[i], `${i}.`) : texts[i])
  const row = { ' ': '', '+': 'add', '-': 'del', '@': 'info' }
  return (
    <div className="code-chunk" ref={ref} style={{ '--n': n } as CSSProperties}>
      {kinds ? (
        <div className="code-nums" aria-hidden>{kinds.map((k, i) => <div key={i} className={row[k]}>{k === ' ' || k === '@' ? ' ' : k === '-' ? '−' : '+'}</div>)}</div>
      ) : nums !== null && <div className="code-nums" aria-hidden>{nums}</div>}
      <div className="code-text">
        {kinds ? texts.map((_, i) => <div key={i} className={row[kinds[i]]}>{line(i)}{'\n'}</div>)
          : !near || !colours.some(Boolean) ? texts.join('\n') + '\n'
          : texts.map((_, i) => [line(i), '\n'])}
      </div>
    </div>
  )
}, (a, b) => a.nums === b.nums && alike(a.texts, b.texts) && alike(a.colours, b.colours) && alike(a.kinds, b.kinds))

/** How wide a line gets, in characters: tabs count for up to 4, and wide scripts for 2. */
function widthOf(s: string): number {
  let n = 0
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    n += c === 9 ? 4 - (n % 4) : c < 0x1100 ? 1 : 2
  }
  return n
}

function Frame({ name, title, label, copy, className = '', children }: { name?: ReactNode; title?: string; label: string; copy?: string; className?: string; children: ReactNode }) {
  return (
    <div className={`code ${className}`}>
      <div className="code-head">
        {name && <span className="code-name" title={title}>{name}</span>}
        <span className="code-lang">{label}</span>
        {copy !== undefined && <CopyButton text={copy} />}
      </div>
      {children}
    </div>
  )
}

function Lines({ texts, colours, first, kinds = null, wrap }: { texts: string[]; colours: (Line | undefined)[]; /** Number of the first line; null for no numbers. */ first: number | null; kinds?: Row['kind'][] | null; wrap?: boolean }) {
  const wide = useMemo(() => (wrap ? 0 : texts.reduce((n, t) => Math.max(n, t.length * 2 > n ? widthOf(t) : 0), 0)), [texts, wrap])
  const digits = Math.max(2, String((first ?? 0) + texts.length - 1).length)
  const chunks: ReactNode[] = []
  for (let i = 0; i < texts.length; i += CHUNK) {
    const part = texts.slice(i, i + CHUNK)
    chunks.push(<Chunk key={i} texts={part} colours={colours.slice(i, i + CHUNK)} kinds={kinds && kinds.slice(i, i + CHUNK)} nums={first === null ? null : part.map((_, k) => first + i + k).join('\n')} />)
  }
  return (
    <div className={`code-scroll ${wrap ? 'wrap' : ''}`}>
      <div className={`code-lines ${kinds ? 'signs' : ''}`} style={{ '--cols': wide, '--digits': digits } as CSSProperties}>{chunks}</div>
    </div>
  )
}

const NONE: Line[] = []

interface CodeProps {
  code: string
  lang: string | null
  /** A file name for the header, with `title` for its whole path. */
  name?: string
  title?: string
  /** What to call it when that isn't the language's own name. */
  label?: string
  /** Number of the first line; null for no numbers. */
  first?: number | null
  /** Break long lines instead of scrolling: for commands, where nothing may be out of sight. */
  wrap?: boolean
  className?: string
}

/** When code can't be drawn as code, its plain text is there instead. */
export const CodeBlock = memo(function CodeBlock(p: CodeProps) {
  return <Guard on={p.code} fallback={() => <Plain text={p.code} />}><Block {...p} /></Guard>
})

function Block({ code, lang, name, title, label, first = 1, wrap, className }: CodeProps) {
  const [ref, near] = useNear<HTMLDivElement>()
  const colours = useColours(lang, code, near) ?? NONE
  const texts = useMemo(() => code.split('\n'), [code])
  return (
    <div ref={ref}>
      <Frame name={name} title={title} label={label ?? langName(lang)} copy={code} className={className}>
        <Lines texts={texts} colours={colours} first={first} wrap={wrap} />
      </Frame>
    </div>
  )
}

/** A fence in a message. Shells and plain text have no line numbers, like a terminal. */
export function Fence({ code, info, lang }: { code: string; info: string; lang: string | null }) {
  if (lang === 'diff') return <Patch text={code} />
  const shell = !lang || ['shellscript', 'powershell', 'bat', 'fish', 'shellsession', 'markdown', 'http'].includes(lang)
  return <CodeBlock code={code} lang={lang} label={lang || !info ? undefined : info} first={shell ? null : 1} />
}

/** A patch as git writes it, with the file's own colours when it's about one file. */
export const Patch = memo(function Patch(p: { text: string; className?: string }) {
  return <Guard on={p.text} fallback={() => <Plain text={p.text} />}><PatchRows {...p} /></Guard>
})

function PatchRows({ text, className }: { text: string; className?: string }) {
  const [ref, near] = useNear<HTMLDivElement>()
  const { rows, code, file } = useMemo(() => patchRows(text), [text])
  const colours = useColours(file && langOfFile(file), code, near) ?? NONE
  return (
    <div ref={ref}>
      <Frame name={file ? basename(file) : undefined} title={file ?? undefined} label="Diff" copy={text} className={className}>
        <Lines texts={rows.map((r) => r.text)} kinds={rows.map((r) => r.kind)} colours={rows.map((r, i) => (r.kind === '@' ? undefined : colours[i]))} first={null} />
      </Frame>
    </div>
  )
}

/** What an edit changes: both sides in colour, unchanged lines once. */
export const EditDiff = memo(function EditDiff(p: EditProps) {
  return <Guard on={p.edits} fallback={() => <Plain text={p.edits.map((e) => `Before:\n${e.before}\n\nAfter:\n${e.after}`).join('\n\n')} />}><Edits {...p} /></Guard>
})

interface EditProps { path: string; edits: { before: string; after: string }[]; className?: string }
function Edits({ path, edits, className }: EditProps) {
  const [added, removed] = useMemo(() => {
    const all = edits.flatMap((e) => diffRows(e.before, e.after))
    return [all.filter((r) => r.kind === '+').length, all.filter((r) => r.kind === '-').length]
  }, [edits])
  return (
    <Frame name={path && basename(path)} title={path} className={className} label={langName(langOfFile(path))} copy={edits.map((e) => e.after).join('\n')}>
      <div className="code-count"><span className="lines-add">+{added}</span> <span className="lines-del">−{removed}</span></div>
      {edits.map((e, i) => <Hunk key={i} lang={langOfFile(path)} before={e.before} after={e.after} />)}
    </Frame>
  )
}

const Hunk = memo(function Hunk({ lang, before, after }: { lang: string | null; before: string; after: string }) {
  const [ref, near] = useNear<HTMLDivElement>()
  const rows = useMemo(() => diffRows(before, after), [before, after])
  const [a, b] = [useColours(lang, before, near) ?? NONE, useColours(lang, after, near) ?? NONE]
  return (
    <div ref={ref} className="code-hunk">
      <Lines texts={rows.map((r) => r.text)} kinds={rows.map((r) => r.kind)} colours={rows.map((r) => (r.kind === '-' ? a[r.a] : b[r.b]))} first={null} />
    </div>
  )
})

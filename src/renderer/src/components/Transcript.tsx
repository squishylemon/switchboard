import { memo, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { Brain, ChevronDown, ChevronRight, ChevronUp, CircleCheck, CircleX, FileText, Globe, ImageIcon, Info, ListChecks, LoaderCircle, MessageCircleQuestion, Pencil, Plug, Search, ShieldQuestion, SquareTerminal, TriangleAlert, Wrench } from 'lucide-react'
import { toolLabel } from '../../../shared/connectors'
import type { Block, SessionRuntime, TokenUsage, TranscriptItem } from '../../../shared/types'
import { useApp, useFormats } from '../state'
import { AGENT_TOOLS } from '../../../shared/tools'
import { buildTurns, fmtDuration, summarizeTurn, type ToolResult, type ToolUse, type Turn, type TurnList } from '../turns'
import { numbered } from '../code/lines'
import { langOfFile } from '../code/langs'
import { accountColor, basename, fmtTokens, toolSummary, usageTitle, usageTotal } from '../util'
import { openFolderAsk } from './FolderAsk'
import { AgentCard } from './AgentCard'
import { AnimatedNumber } from './AnimatedNumber'
import { CodeBlock, EditDiff, Patch } from './Code'
import { Guard, Plain, plainOf, Unshown } from './Guard'
import { Markdown } from './Markdown'
import { Lightbox, MediaStrip } from './Media'

function toolIcon(name: string) {
  if (name === 'Bash' || name === 'PowerShell') return <SquareTerminal size={14} />
  if (name === 'Read') return <FileText size={14} />
  if (name === 'Edit' || name === 'Write' || name === 'MultiEdit' || name === 'NotebookEdit') return <Pencil size={14} />
  if (name === 'Grep' || name === 'Glob') return <Search size={14} />
  if (name === 'WebFetch' || name === 'WebSearch') return <Globe size={14} />
  if (name === 'AskUserQuestion') return <MessageCircleQuestion size={14} />
  if (name === 'ExitPlanMode') return <ListChecks size={14} />
  if (name.startsWith('mcp__')) return <Plug size={14} />
  return <Wrench size={14} />
}

/** What a tool is asked to do: a diff, a file, a command, or its input as JSON. */
export const ToolInput = memo(function ToolInput(p: { name: string; input: any }) {
  return <Guard on={p.input} fallback={() => <Plain text={p.input} />}><Input {...p} /></Guard>
})

function Input({ name, input }: { name: string; input: any }) {
  const edits = useMemo(() => {
    if ((name !== 'Edit' && name !== 'MultiEdit') || !input || typeof input !== 'object' || !('old_string' in input || Array.isArray(input.edits))) return null
    return (input.edits ?? [input]).map((e: any) => ({ before: String(e?.old_string ?? ''), after: String(e?.new_string ?? '') }))
  }, [name, input])
  const path = String(input?.file_path ?? input?.notebook_path ?? '')
  if (edits) return <EditDiff path={path} edits={edits} />
  if (name === 'Write' && typeof input?.content === 'string') return <CodeBlock code={input.content.replace(/\n$/, '')} lang={langOfFile(path)} name={path && basename(path)} title={path} />
  if (name === 'NotebookEdit' && typeof input?.new_source === 'string') return <CodeBlock code={input.new_source} lang={input.cell_type === 'markdown' ? 'markdown' : 'python'} name={path && basename(path)} title={path} />
  if ((name === 'Bash' || name === 'PowerShell') && typeof input?.command === 'string') {
    return <CodeBlock code={input.command} lang={name === 'Bash' ? 'shellscript' : 'powershell'} label={name} first={null} wrap className={name === 'Bash' ? 'command' : 'command ps'} />
  }
  return <CodeBlock code={JSON.stringify(input, null, 2) ?? ''} lang="json" first={null} wrap />
}

/** What came back: the file that was read, a patch or JSON in colour, anything else as it is. */
const ToolOutput = memo(function ToolOutput({ block, result }: { block: ToolUse; result: ToolResult }) {
  const text = result.content
  const path = String((block.input as any)?.file_path ?? '')
  const shown = useMemo(() => {
    if (result.isError || !text) return null
    const file = block.name === 'Read' ? numbered(text) : null
    if (file) return { file }
    // On Windows, git often warns about line endings first.
    if (/^(warning: .*\r?\n)*diff --git /.test(text)) return { patch: text.trimEnd() }
    if (text.length < 200_000 && /^\s*[[{]/.test(text)) {
      try {
        JSON.parse(text)
        return { json: text.trim() }
      } catch { /* not JSON after all */ }
    }
    return null
  }, [block.name, text, result.isError])
  if (shown?.file) {
    return (
      <>
        <CodeBlock code={shown.file.code} lang={langOfFile(path)} name={path && basename(path)} title={path} first={shown.file.first} />
        {shown.file.rest && <pre className="tool-pre">{shown.file.rest}</pre>}
      </>
    )
  }
  if (shown?.patch) return <Patch text={shown.patch} />
  if (shown?.json) return <CodeBlock code={shown.json} lang="json" first={null} wrap />
  return <pre className={`tool-pre ${result.isError ? 'err' : ''}`}>{text || (result.media ? '(image)' : '(no output)')}</pre>
})

const ToolCard = memo(function ToolCard({ block, result, live }: { block: ToolUse; result?: ToolResult; live: boolean }) {
  const [open, setOpen] = useState(false)
  const summary = toolSummary(block.name, block.input)
  const state = result ? (result.isError ? 'error' : 'done') : live ? 'running' : 'unknown'
  return (
    <div className={`tool-card ${state}`}>
      <button className="tool-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        <span className="tool-icon">{toolIcon(block.name)}</span>
        <span className="tool-name">{toolLabel(block.name)}</span>
        <span className="tool-summary">{summary}</span>
        <span className="tool-state">
          {state === 'running' && <LoaderCircle size={13} className="spin" />}
          {state === 'done' && <CircleCheck size={13} />}
          {state === 'error' && <CircleX size={13} />}
        </span>
      </button>
      {open && (
        <div className="tool-body">
          <div className="tool-section-label">Input</div>
          <ToolInput name={block.name} input={block.input} />
          {result && (
            <>
              <div className="tool-section-label">{result.isError ? 'Error' : 'Output'}</div>
              <ToolOutput block={block} result={result} />
            </>
          )}
        </div>
      )}
      {result?.media && <MediaStrip media={result.media} />}
    </div>
  )
})

function Thinking({ text }: { text: string }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="thinking">
      <button className="thinking-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <Brain size={13} /> Thinking {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
      </button>
      {open && <div className="thinking-body">{text}</div>}
    </div>
  )
}

/** Shown above a reply when a different account answered than the turn before. */
function TurnAccount({ id }: { id: string }) {
  const acc = useApp((s) => s.accounts.find((a) => a.id === id))
  return (
    <span className="turn-account" title={acc?.email ? `Answered by ${acc.label} (${acc.email})` : undefined}>
      <span className="dot" style={{ background: accountColor(id) }} />
      {acc?.label ?? 'Removed account'}
    </span>
  )
}

function UserMessage({ blocks }: { blocks: Block[] }) {
  const [zoom, setZoom] = useState<string | null>(null)
  const files = blocks.filter((b) => b.kind === 'image' || b.kind === 'file')
  const texts = blocks.filter((b) => b.kind === 'text' || b.kind === 'tool_result')
  return (
    <div className="msg user">
      {files.length > 0 && (
        <div className="msg-attachments">
          {files.map((b, i) =>
            b.kind === 'image' && b.src ? (
              <button key={i} className="msg-image" onClick={() => setZoom(b.src!)} aria-label="View image">
                <img src={b.src} alt="Attached image" />
              </button>
            ) : (
              <div key={i} className="attach-item" title={b.kind === 'file' ? b.name : 'Image'}>
                {b.kind === 'image' ? <ImageIcon size={18} className="attach-icon" /> : <FileText size={18} className="attach-icon" />}
                <div className="attach-meta">
                  <span className="attach-name">{b.kind === 'file' ? b.name : 'Image'}</span>
                  <span className="attach-size">{b.kind === 'file' ? (b.mediaType === 'application/pdf' ? 'PDF' : 'File') : 'Not stored in the transcript'}</span>
                </div>
              </div>
            )
          )}
        </div>
      )}
      {texts.length > 0 && (
        <div className="bubble">
          {texts.map((b, i) =>
            b.kind === 'text' ? <div key={i} className="user-text">{b.text}</div> :
            b.kind === 'tool_result' ? <pre key={i} className="tool-pre">{b.content}</pre> : null
          )}
        </div>
      )}
      {zoom && <Lightbox src={zoom} onClose={() => setZoom(null)} />}
    </div>
  )
}

function Notice({ item }: { item: TranscriptItem }) {
  return (
    <div className={`notice ${item.level ?? 'info'}`}>
      {item.level === 'info' ? <Info size={13} /> : <TriangleAlert size={13} />}
      <span>{item.blocks.map((b) => (b.kind === 'text' ? b.text : '')).join(' ')}</span>
      {item.folder && <button type="button" className="btn small" onClick={() => void openFolderAsk(item.folder!)}>Look and decide…</button>}
    </div>
  )
}

interface StepProps { item: TranscriptItem; turn: Turn; live: boolean }
/** One message. If it can't be drawn, only this one is missing. */
export function Step(p: StepProps) {
  return <Guard on={p.item} fallback={() => <Unshown text={() => plainOf(p.item, p.turn.results)} />}><Message {...p} /></Guard>
}

function Message({ item, turn, live }: StepProps) {
  if (item.role === 'notice') return <Notice item={item} />
  if (item.role === 'user') return <UserMessage blocks={item.blocks} />
  return (
    <div className={`msg assistant ${item.apiError ? 'api-error' : ''}`}>
      {turn.accountSteps.has(item) && <TurnAccount id={item.accountId!} />}
      {item.blocks.map((b, i) => {
        if (b.kind === 'text') return item.apiError ? <div key={i} className="api-error-box"><TriangleAlert size={14} /> {b.text}</div> : <Markdown key={i} text={b.text} />
        if (b.kind === 'thinking') return <Thinking key={i} text={b.text} />
        if (b.kind === 'tool_use' && AGENT_TOOLS.has(b.name)) return <AgentCard key={b.id} block={b} result={turn.results.get(b.id)} live={live} />
        if (b.kind === 'tool_use') return <ToolCard key={b.id} block={b} result={turn.results.get(b.id)} live={live} />
        return null
      })}
    </div>
  )
}

/**
 * Render only the end of a long list. Returns the first index to show and a way to show more.
 * While the view follows the newest content the window moves along; once the user scrolls up it
 * only grows, so nothing disappears from under them.
 */
function useTail(length: number, size: number, stick: RefObject<boolean>): [number, (more: number) => void] {
  const [from, setFrom] = useState(() => Math.max(0, length - size))
  if (stick.current && length - from > size * 2) setFrom(length - size)
  return [Math.min(from, length), useCallback((more: number) => setFrom((f) => Math.max(0, f - more)), [])]
}

const TURN_WINDOW = 25
const STEP_WINDOW = 60

const TurnView = memo(function TurnView({ turn, live, stick }: { turn: Turn; live: boolean; stick: RefObject<boolean> }) {
  useFormats()
  const [open, setOpen] = useState(live)
  const [wasLive, setWasLive] = useState(live)
  // Collapse when the turn finishes, unless the user has scrolled up to read it.
  if (wasLive !== live) {
    setWasLive(live)
    setOpen(live || !stick.current)
  }
  const [from, showMore] = useTail(turn.steps.length, STEP_WINDOW, stick)
  const summary = useMemo(() => (live ? null : summarizeTurn(turn)), [turn, live])
  const expanded = live || open || !summary?.collapsible

  const toggle = () => {
    stick.current = false // keep the row under the pointer in place
    setOpen(!open)
  }

  return (
    <div className="turn">
      {turn.prompt && <Step item={turn.prompt} turn={turn} live={live} />}
      {summary?.collapsible && (
        <button className="turn-summary" onClick={toggle} aria-expanded={open} title={open ? 'Hide the steps' : 'Show everything Claude did'}>
          <CircleCheck size={14} className="turn-summary-icon" />
          <span className="turn-summary-text">
            {summary.text}
            {(summary.added > 0 || summary.removed > 0) && (
              <span className="turn-summary-lines">
                <span className="lines-add">+{summary.added}</span> <span className="lines-del">−{summary.removed}</span>
              </span>
            )}
          </span>
          {turn.startTs > 0 && turn.endTs > turn.startTs && <span className="turn-summary-time">{fmtDuration(turn.endTs - turn.startTs)}</span>}
          {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
      )}
      {expanded ? (
        <>
          {from > 0 && (
            <button className="show-earlier" onClick={() => { stick.current = false; showMore(200) }}>
              Show {Math.min(200, from)} of {from} earlier steps
            </button>
          )}
          {turn.steps.slice(from).map((s, i) => <Step key={from + i} item={s} turn={turn} live={live} />)}
        </>
      ) : (
        <>
          {summary.alerts.map((s, i) => <Step key={'a' + i} item={s} turn={turn} live={false} />)}
          {summary.media.length > 0 && <MediaStrip media={summary.media} />}
          {summary.answer.length > 0 && (
            <div className="msg assistant">
              {turn.accountSteps.size > 0 && <TurnAccount id={turn.lastAccount!} />}
              {summary.answer.map((t, i) => <Markdown key={i} text={t} />)}
            </div>
          )}
        </>
      )}
      {turn.usage && <TurnUsage usage={turn.usage} />}
    </div>
  )
})

/** Where the finished part of streaming Markdown ends, so only the rest is parsed again. */
function stableLength(text: string): number {
  let stable = 0
  let fenced = false
  let pos = 0
  let afterBlank = false
  for (const line of text.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) {
      if (!fenced && afterBlank && pos - stable > 1500) stable = pos
      fenced = !fenced
    } else if (!fenced && afterBlank && pos - stable > 1500 && /^[^\s\-*+\d>|]/.test(line)) {
      stable = pos // a new paragraph or heading: nothing before it can change any more
    }
    afterBlank = !line.trim()
    pos += line.length + 1
  }
  return stable
}

function Streaming({ text }: { text: string }) {
  const shown = useDeferredValue(text)
  const cut = useMemo(() => stableLength(shown), [shown])
  return (
    <div className="msg assistant streaming">
      {cut > 0 && <Markdown text={shown.slice(0, cut)} />}
      <Markdown text={shown.slice(cut)} />
      <span className="caret" />
    </div>
  )
}

/** Give this a `key` per session: scroll position and what's expanded belong to one session. */
export function Transcript({ items, runtime }: { items: TranscriptItem[]; runtime?: SessionRuntime }) {
  const scroller = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const top = useRef<HTMLButtonElement>(null)
  const stick = useRef(true)
  const built = useRef<TurnList | null>(null)
  const turns = useMemo(() => (built.current = buildTurns(items, built.current)).turns, [items])
  const live = !!runtime && runtime.status !== 'idle' && runtime.status !== 'error'
  const [from, showMore] = useTail(turns.length, TURN_WINDOW, stick)

  // A message the user just sent always brings the view back to the end.
  const count = useRef(turns.length)
  if (turns.length > count.current) stick.current = true
  count.current = turns.length

  // Follow the end as content grows (new messages, images loading, the composer resizing).
  useLayoutEffect(() => {
    const el = scroller.current!
    const follow = () => {
      if (stick.current) el.scrollTop = el.scrollHeight
    }
    follow()
    const ro = new ResizeObserver(follow)
    ro.observe(inner.current!)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Load earlier turns on scrolling near the top, keeping what's on screen where it is.
  const anchor = useRef<number | null>(null)
  const loadEarlier = useCallback(() => {
    const el = scroller.current!
    stick.current = false
    anchor.current = el.scrollHeight - el.scrollTop
    showMore(TURN_WINDOW)
  }, [showMore])
  useLayoutEffect(() => {
    if (anchor.current === null) return
    const el = scroller.current!
    el.scrollTop = el.scrollHeight - anchor.current
    anchor.current = null
  }, [from])
  useEffect(() => {
    if (!top.current) return
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && !stick.current && loadEarlier(), { root: scroller.current, rootMargin: '600px 0px 0px' })
    io.observe(top.current)
    return () => io.disconnect()
  }, [from, loadEarlier])

  return (
    <div
      className="transcript"
      ref={scroller}
      onScroll={(e) => {
        const el = e.currentTarget
        stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
      }}
    >
      <div className="transcript-inner" ref={inner}>
        {from > 0 && (
          <button className="show-earlier" ref={top} onClick={loadEarlier}>
            Show earlier messages
          </button>
        )}
        {turns.slice(from).map((t, i) => (
          <Guard key={t.start} on={t} fallback={() => <Unshown what="This part of the conversation" text={() => [...(t.prompt ? [t.prompt] : []), ...t.steps].map((s) => plainOf(s, t.results)).join('\n\n')} />}>
            <TurnView turn={t} live={live && from + i === turns.length - 1} stick={stick} />
          </Guard>
        ))}
        {runtime?.partial ? <Streaming text={runtime.partial} /> : null}
        {runtime?.pending.length ? (
          <div className="notice waiting-note">
            <ShieldQuestion size={14} /> Waiting for your {runtime.pending[0].toolName === 'AskUserQuestion' || runtime.pending[0].elicit ? 'answer' : 'approval'} below
          </div>
        ) : null}
      </div>
    </div>
  )
}

/** Token count under a reply: everything the turn's API calls used. */
function TurnUsage({ usage }: { usage: TokenUsage }) {
  return (
    <div className="turn-usage" title={usageTitle(usage, 'Tokens for this reply. Each step re-reads the conversation, mostly from the cache.')}>
      <AnimatedNumber value={usageTotal(usage)} format={fmtTokens} /> tokens · <AnimatedNumber value={usage.output} format={fmtTokens} /> out
    </div>
  )
}

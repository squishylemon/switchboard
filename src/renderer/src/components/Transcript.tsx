import { useEffect, useMemo, useRef, useState } from 'react'
import { Brain, ChevronDown, ChevronRight, CircleCheck, CircleX, FileText, Globe, ImageIcon, Info, LoaderCircle, Pencil, Search, ShieldQuestion, SquareTerminal, TriangleAlert, Wrench } from 'lucide-react'
import type { Block, SessionRuntime, TokenUsage, TranscriptItem } from '../../../shared/types'
import { useApp } from '../state'
import { accountColor, addUsage, emptyUsage, fmtTokens, mergeItems, toolSummary, usageByMessage, usageTitle, usageTotal } from '../util'
import { Markdown } from './Markdown'

type ToolResult = Extract<Block, { kind: 'tool_result' }>

function toolIcon(name: string) {
  if (name === 'Bash' || name === 'PowerShell') return <SquareTerminal size={14} />
  if (name === 'Read') return <FileText size={14} />
  if (name === 'Edit' || name === 'Write' || name === 'MultiEdit' || name === 'NotebookEdit') return <Pencil size={14} />
  if (name === 'Grep' || name === 'Glob') return <Search size={14} />
  if (name === 'WebFetch' || name === 'WebSearch') return <Globe size={14} />
  return <Wrench size={14} />
}

export function ToolInput({ name, input }: { name: string; input: any }) {
  if (input && typeof input === 'object') {
    if ((name === 'Edit' || name === 'MultiEdit') && ('old_string' in input || 'edits' in input)) {
      const edits = input.edits ?? [{ old_string: input.old_string, new_string: input.new_string }]
      return (
        <div className="diff">
          {edits.map((e: any, i: number) => (
            <div key={i} className="diff-hunk">
              {String(e.old_string ?? '').split('\n').map((l: string, j: number) => (
                <div key={'o' + j} className="diff-del">- {l}</div>
              ))}
              {String(e.new_string ?? '').split('\n').map((l: string, j: number) => (
                <div key={'n' + j} className="diff-add">+ {l}</div>
              ))}
            </div>
          ))}
        </div>
      )
    }
    if (name === 'Write' && typeof input.content === 'string') {
      return <pre className="tool-pre">{input.content.length > 8000 ? input.content.slice(0, 8000) + '\n…' : input.content}</pre>
    }
    if ((name === 'Bash' || name === 'PowerShell') && typeof input.command === 'string') {
      return <pre className="tool-pre">$ {input.command}</pre>
    }
  }
  return <pre className="tool-pre">{JSON.stringify(input, null, 2)}</pre>
}

function ToolCard({ block, result, live }: { block: Extract<Block, { kind: 'tool_use' }>; result?: ToolResult; live: boolean }) {
  const [open, setOpen] = useState(false)
  const summary = toolSummary(block.name, block.input)
  const state = result ? (result.isError ? 'error' : 'done') : live ? 'running' : 'unknown'
  return (
    <div className={`tool-card ${state}`}>
      <button className="tool-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        <span className="tool-icon">{toolIcon(block.name)}</span>
        <span className="tool-name">{block.name}</span>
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
              <pre className={`tool-pre ${result.isError ? 'err' : ''}`}>{result.content || '(no output)'}</pre>
            </>
          )}
        </div>
      )}
    </div>
  )
}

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
      {zoom && (
        <div className="lightbox" onClick={() => setZoom(null)} role="dialog" aria-label="Image">
          <img src={zoom} alt="" />
        </div>
      )}
    </div>
  )
}

export function Transcript({ sessionId, items, runtime }: { sessionId: string; items: TranscriptItem[]; runtime?: SessionRuntime }) {
  const scroller = useRef<HTMLDivElement>(null)
  const stick = useRef(true)
  const merged = useMemo(() => mergeItems(items), [items])
  const results = useMemo(() => {
    const m = new Map<string, ToolResult>()
    for (const it of items) for (const b of it.blocks) if (b.kind === 'tool_result') m.set(b.toolUseId, b)
    return m
  }, [items])
  const live = !!runtime && runtime.status !== 'idle' && runtime.status !== 'error'
  const turnUsage = useMemo(() => usagePerTurn(merged), [merged])

  useEffect(() => {
    const el = scroller.current
    if (el && stick.current) el.scrollTop = el.scrollHeight
  })
  useEffect(() => {
    stick.current = true
  }, [sessionId])

  let lastAccount: string | null = null
  return (
    <div
      className="transcript"
      ref={scroller}
      onScroll={(e) => {
        const el = e.currentTarget
        stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
      }}
    >
      <div className="transcript-inner">
        {merged.map((it, idx) => {
          if (it.role === 'notice') {
            return (
              <div key={it.id + idx} className={`notice ${it.level ?? 'info'}`}>
                {it.level === 'info' ? <Info size={13} /> : <TriangleAlert size={13} />}
                <span>{it.blocks.map((b) => (b.kind === 'text' ? b.text : '')).join(' ')}</span>
              </div>
            )
          }
          if (it.role === 'user') {
            const visible = it.blocks.filter((b) => b.kind === 'text' || b.kind === 'image' || b.kind === 'file' || (b.kind === 'tool_result' && !hasToolUse(merged, b.toolUseId)))
            if (!visible.length) return null
            return <UserMessage key={it.id + idx} blocks={visible} />
          }
          const showAccount = it.accountId && it.accountId !== lastAccount
          if (it.accountId) lastAccount = it.accountId
          return (
            <div key={it.id + idx} className={`msg assistant ${it.apiError ? 'api-error' : ''}`}>
              {showAccount && <TurnAccount id={it.accountId!} />}
              {it.blocks.map((b, i) => {
                if (b.kind === 'text') return it.apiError ? <div key={i} className="api-error-box"><TriangleAlert size={14} /> {b.text}</div> : <Markdown key={i} text={b.text} />
                if (b.kind === 'thinking') return <Thinking key={i} text={b.text} />
                if (b.kind === 'tool_use') return <ToolCard key={b.id} block={b} result={results.get(b.id)} live={live} />
                return null
              })}
              {turnUsage.has(idx) && <TurnUsage usage={turnUsage.get(idx)!} />}
            </div>
          )
        })}
        {runtime?.partial ? (
          <div className="msg assistant streaming">
            <Markdown text={runtime.partial} />
            <span className="caret" />
          </div>
        ) : null}
        {runtime?.pending.length ? (
          <div className="notice waiting-note">
            <ShieldQuestion size={14} /> Waiting for your approval below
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
      {fmtTokens(usageTotal(usage))} tokens · {fmtTokens(usage.output)} out
    </div>
  )
}

/** Whether a user item is something the user sent (not just tool results). */
const isPrompt = (it: TranscriptItem) => it.role === 'user' && it.blocks.some((b) => b.kind === 'text' || b.kind === 'image' || b.kind === 'file')

/** Index of the last assistant item of each turn → the tokens that turn used. */
function usagePerTurn(items: TranscriptItem[]): Map<number, TokenUsage> {
  const out = new Map<number, TokenUsage>()
  const byMsg = usageByMessage(items)
  const counted = new Set<string>()
  let sum: TokenUsage | null = null
  let lastIdx = -1
  const close = () => {
    if (sum && lastIdx >= 0 && usageTotal(sum) > 0) out.set(lastIdx, sum)
    sum = null
    lastIdx = -1
  }
  items.forEach((it, idx) => {
    if (isPrompt(it)) close()
    if (it.role !== 'assistant') return
    lastIdx = idx
    const u = byMsg.get(it.id)
    if (u && !counted.has(it.id)) {
      counted.add(it.id)
      sum = addUsage(sum ?? emptyUsage(), u)
    }
  })
  close()
  return out
}

function hasToolUse(items: TranscriptItem[], id: string): boolean {
  return items.some((it) => it.role === 'assistant' && it.blocks.some((b) => b.kind === 'tool_use' && b.id === id))
}

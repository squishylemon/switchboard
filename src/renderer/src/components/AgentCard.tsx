import { memo, useEffect, useRef, useState } from 'react'
import { Bot, ChevronDown, ChevronRight, CircleCheck, CircleX, LoaderCircle, Square } from 'lucide-react'
import { toolLabel } from '../../../shared/connectors'
import { jobName } from '../../../shared/tools'
import type { TranscriptItem } from '../../../shared/types'
import { api } from '../api'
import { useApp, useFormats } from '../state'
import { buildTurns, fmtDuration, type ToolResult, type ToolUse, type TurnList } from '../turns'
import { basename, fmtTokens, toolSummary } from '../util'
import { AnimatedNumber } from './AnimatedNumber'
import { Markdown } from './Markdown'
import { Step } from './Transcript'

const NONE: TranscriptItem[] = []
const SHOWN = 60

/** What an agent is doing right now, from its latest message. */
export function latestActivity(items: TranscriptItem[]): string {
  for (let i = items.length - 1; i >= 0; i--) {
    const b = items[i].role === 'assistant' ? items[i].blocks.at(-1) : undefined
    if (b?.kind === 'tool_use') {
      const what = toolSummary(b.name, b.input)
      const file = (b.input as any)?.file_path ?? (b.input as any)?.notebook_path
      return `${toolLabel(b.name)} ${file ? basename(what) : what}`.trim()
    }
    if (b?.kind === 'text') return b.text.split('\n')[0]
    if (b?.kind === 'thinking') return 'Thinking'
  }
  return 'Starting'
}

function AgentSteps({ items, live }: { items: TranscriptItem[]; live: boolean }) {
  const built = useRef<TurnList | null>(null)
  const [all, setAll] = useState(false)
  built.current = buildTurns(items, built.current)
  // The agent's instructions come from Claude and are shown above, so only list what it did.
  const steps = built.current.turns.flatMap((t) => t.steps.map((s) => ({ s, t })))
  const from = all ? 0 : Math.max(0, steps.length - SHOWN)
  return (
    <div className="agent-steps">
      {from > 0 && <button className="show-earlier" onClick={() => setAll(true)}>Show {from} earlier steps</button>}
      {steps.slice(from).map(({ s, t }, i) => <Step key={from + i} item={s} turn={t} live={live} />)}
    </div>
  )
}

/** An agent Claude started: what it was asked, what it's doing, and every step when opened. */
export const AgentCard = memo(function AgentCard({ block, result, live }: { block: ToolUse; result?: ToolResult; live: boolean }) {
  useFormats()
  const [open, setOpen] = useState(false)
  const [stopping, setStopping] = useState(false)
  const sessionId = useApp((s) => s.activeId)!
  const run = useApp((s) => s.agentRuns[sessionId]?.[block.id])
  const items = useApp((s) => s.agentItems[sessionId]?.[block.id]) ?? NONE
  const input = block.input as any
  const state = run ? run.status : result ? (result.isError ? 'failed' : 'completed') : live ? 'running' : 'stopped'
  const running = state === 'running'

  // A session opened from disk: read what the agent did when it's first asked for.
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    if (!open || loaded || running || items.length) return
    setLoaded(true)
    useApp.getState().loadAgent(sessionId, block.id)
  }, [open, loaded, running, items.length, sessionId, block.id])

  const stop = () => {
    setStopping(true)
    api.stopAgent(sessionId, block.id).catch((e) => useApp.getState().showToast(e.message)).finally(() => setStopping(false))
  }

  return (
    <div className={`tool-card agent-card ${running ? 'running' : state === 'completed' ? 'done' : 'error'}`}>
      <div className="agent-head">
        <button className="tool-head" onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          <span className="tool-icon"><Bot size={14} /></span>
          <span className="tool-name agent-name">{jobName(input?.description) || run?.description || 'Agent'}</span>
          <span className="agent-meta">
            {run?.type ?? input?.subagent_type ?? 'agent'}
            {run?.background && running && ' · in the background'}
            {!!run?.toolUses && <> · {run.toolUses} {run.toolUses === 1 ? 'step' : 'steps'}</>}
            {!!run?.tokens && <> · <AnimatedNumber value={run.tokens} format={fmtTokens} /> tokens</>}
            {run?.endedAt && ` · ${fmtDuration(run.endedAt - run.startedAt)}`}
          </span>
          <span className="tool-state">
            {running ? <LoaderCircle size={13} className="spin" /> : state === 'completed' ? <CircleCheck size={13} /> : <CircleX size={13} />}
          </span>
        </button>
        {running && run && (
          <button className="icon-btn agent-stop" onClick={stop} disabled={stopping} title="Stop this agent" aria-label={`Stop agent: ${run.description}`}>
            <Square size={10} fill="currentColor" />
          </button>
        )}
      </div>
      {running && !open && <div className="agent-now">{latestActivity(items)}</div>}
      {open && (
        <div className="tool-body">
          {input?.prompt && (
            <>
              <div className="tool-section-label">Instructions from Claude</div>
              <pre className="tool-pre">{input.prompt}</pre>
            </>
          )}
          {items.length > 0 ? (
            <>
              <div className="tool-section-label">What it did</div>
              <AgentSteps items={items} live={running} />
            </>
          ) : null}
          {/* An agent in the background answers this with a note for Claude at once; its report is its last step. */}
          {result?.content && !(run?.background && running) && !/^Async agent launched/.test(result.content) && (
            <>
              <div className="tool-section-label">{result.isError ? 'Error' : 'Report to Claude'}</div>
              <div className="agent-report"><Markdown text={result.content} /></div>
            </>
          )}
        </div>
      )}
    </div>
  )
})

import { useEffect, useMemo, useRef, useState } from 'react'
import type { AgentRun, MediaRef, SessionRuntime, TranscriptItem } from '../../../shared/types'
import { api } from '../api'
import { RoomSim, type RoomFile, type Station } from '../room/sim'
import { useApp } from '../state'
import { AGENT_TOOLS, buildTurns, COMMAND_TOOLS, EDIT_TOOLS, editDelta, summarizeTurn, type TurnList } from '../turns'
import { basename, toolSummary, usageByMessage, usageTotal } from '../util'

/** Which corner of the room a tool belongs to, and what to call it. */
function errand(name: string, input: any): { station: Station; label: string } {
  const file = basename(String(input?.file_path ?? input?.notebook_path ?? ''))
  if (name === 'Write') return { station: 'desk', label: `Writing ${file}` }
  if (EDIT_TOOLS.has(name)) return { station: 'desk', label: `Editing ${file}` }
  if (name === 'Read') return { station: 'shelf', label: `Reading ${file}` }
  if (name === 'Grep' || name === 'Glob') return { station: 'shelf', label: `Looking for ${input?.pattern ?? 'files'}` }
  if (name === 'TodoWrite' || /^Task(Create|Update|List|Get)$/.test(name)) return { station: 'board', label: 'Updating the plan' }
  if (AGENT_TOOLS.has(name)) return { station: 'phone', label: `Calling a helper: ${input?.description ?? ''}` }
  if (/screenshot|screen_?capture|record/i.test(name) || input?.action === 'screenshot') return { station: 'camera', label: 'Taking a screenshot' }
  if (COMMAND_TOOLS.has(name)) return { station: 'bench', label: String(input?.description || input?.command || 'Running a command').split('\n')[0] }
  if (name === 'WebFetch' || name === 'WebSearch' || /browser|navigate|chrome/i.test(name)) return { station: 'telescope', label: toolSummary(name, input) || 'Looking something up' }
  return { station: 'chest', label: `Using ${name.split('__').pop()}` }
}

type Items = Record<string, TranscriptItem[]>
const NONE: Items = {}
const RUNS: Record<string, AgentRun> = {}
/** Claude himself, among the streams of messages. Agents go by the tool call that started them. */
const ME = ''

/** Follows a session's tool calls and turns them into errands for the people in the room. */
class Feed {
  private seen: Record<string, number> = {}
  private files = new Map<string, RoomFile>()
  private calls = new Map<string, { name: string; input: any; who: string }>()
  private working = new Set<string>()
  /** Agents already dealt with, so nobody comes in twice. */
  private met = new Set<string>()
  private busy = false

  constructor(private sim: RoomSim, items: TranscriptItem[], runtime: SessionRuntime | undefined, agents: Items) {
    // What happened before the room was opened: keep the results, skip the show.
    let photo: MediaRef | null = null
    const past: { ts: number; path: string }[] = []
    const pending = new Set<string>()
    for (const [who, list] of [[ME, items], ...Object.entries(agents)] as [string, TranscriptItem[]][]) {
      for (const it of list) for (const b of it.blocks) {
        if (b.kind === 'tool_use') {
          this.calls.set(b.id, { name: b.name, input: b.input, who })
          pending.add(b.id)
        } else if (b.kind === 'tool_result') {
          pending.delete(b.toolUseId)
          const f = this.result(b.toolUseId, b.isError)
          if (f) past.push({ ts: it.ts ?? 0, path: f.path })
          photo = b.media?.at(-1) ?? photo
        }
      }
      this.seen[who] = list.length
    }
    past.sort((a, b) => b.ts - a.ts)
    const latest = [...new Set(past.map((p) => p.path))].slice(0, 3).map((p) => this.files.get(p)!)
    sim.seedFiles(latest.map((f) => ({ ...f })))
    for (const f of latest) this.count(f.path)
    if (photo) sim.setPhoto(photo)
    this.busy = !!runtime && ['starting', 'running', 'waiting'].includes(runtime.status)
    for (const a of runtime?.agents ?? []) {
      if (a.status === 'running') this.arrive(a, true)
      else this.met.add(a.toolUseId)
    }
    for (const id of pending) if (this.busy || this.working.has(this.calls.get(id)!.who)) this.begin(id)
  }

  private arrive(a: AgentRun, inside: boolean): void {
    if (!this.sim.helperStart(a.toolUseId, a.description || a.type, inside)) return // waits for a place
    this.met.add(a.toolUseId)
    this.working.add(a.toolUseId)
  }

  private begin(id: string): void {
    const c = this.calls.get(id)!
    const e = errand(c.name, c.input)
    this.sim.toolStart(c.who, id, e.station, e.label)
    // He only makes the call. The helper does the rest.
    if (AGENT_TOOLS.has(c.name)) this.sim.toolEnd(c.who, id, false, null, null)
  }

  private result(id: string, failed: boolean): RoomFile | null {
    const c = this.calls.get(id)
    this.calls.delete(id)
    if (!c || failed || !EDIT_TOOLS.has(c.name)) return null
    const path = String(c.input?.file_path ?? c.input?.notebook_path ?? '')
    if (!path) return null
    const d = editDelta(c.name, c.input)
    const old = this.files.get(path)
    const f: RoomFile = {
      path,
      name: basename(path),
      added: (old?.added ?? 0) + d.added,
      removed: (old?.removed ?? 0) + d.removed,
      edits: (old?.edits ?? 0) + 1,
      lines: c.name === 'Write' ? d.added : old?.lines ?? null
    }
    this.files.set(path, f)
    return f
  }

  private count(path: string): void {
    api.lineCounts([path]).then(([n]) => {
      if (n === null) return
      const f = this.files.get(path)
      if (f) f.lines = n
      this.sim.setLines(path, n)
    }).catch(() => {})
  }

  items(who: string, items: TranscriptItem[]): void {
    for (let i = this.seen[who] ?? 0; i < items.length; i++) {
      for (const b of items[i].blocks) {
        if (b.kind === 'tool_use') {
          this.calls.set(b.id, { name: b.name, input: b.input, who })
          this.begin(b.id)
        } else if (b.kind === 'tool_result') {
          const f = this.result(b.toolUseId, b.isError)
          this.sim.toolEnd(who, b.toolUseId, b.isError, f && { ...f }, b.media?.at(-1) ?? null)
          if (f) this.count(f.path)
        }
      }
    }
    this.seen[who] = items.length
  }

  agents(runs: Record<string, AgentRun>, items: Items): void {
    const list = Object.values(runs)
    for (const a of list) if (a.status === 'running' && !this.met.has(a.toolUseId)) this.arrive(a, false)
    for (const who in items) this.items(who, items[who])
    let outside = 0
    for (const a of list) {
      if (a.status === 'running') outside += this.met.has(a.toolUseId) ? 0 : 1
      else if (this.working.delete(a.toolUseId)) this.sim.helperEnd(a.toolUseId, a.status === 'completed')
    }
    this.sim.setCrowd(outside)
  }

  runtime(rt: SessionRuntime | undefined, closing: () => string): void {
    const busy = !!rt && ['starting', 'running', 'waiting'].includes(rt.status)
    // Whoever needs the answer is the one who asks.
    const asking = new Set<string>()
    for (const p of rt?.pending ?? []) {
      const a = p.agent ? rt!.agents.find((x) => x.taskId === p.agent) : undefined
      asking.add(a && this.working.has(a.toolUseId) ? a.toolUseId : ME)
    }
    for (const id of this.working) this.sim.setAsking(id, asking.has(id))
    this.sim.setMood({ busy, waiting: asking.has(ME), error: rt?.status === 'error', talking: !!rt?.partial })
    if (this.busy && !busy && rt?.status === 'idle') this.sim.say(closing())
    this.busy = busy
  }
}

export default function RoomView({ sessionId, items, runtime, accountId }: { sessionId: string; items: TranscriptItem[]; runtime?: SessionRuntime; accountId: string | null }) {
  const wrap = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const sim = useRef<RoomSim | null>(null)
  const feed = useRef<Feed | null>(null)
  const agentItems = useApp((s) => s.agentItems[sessionId]) ?? NONE
  const agentRuns = useApp((s) => s.agentRuns[sessionId]) ?? RUNS
  const latest = useRef({ items, runtime, agentItems })
  latest.current = { items, runtime, agentItems }
  const built = useRef<TurnList | null>(null)
  const account = useApp((s) => s.accounts.find((a) => a.id === accountId) ?? null)

  useEffect(() => {
    const s = new RoomSim(canvas.current!, window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    sim.current = s
    feed.current = new Feed(s, latest.current.items, latest.current.runtime, latest.current.agentItems)
    const fit = () => s.resize(wrap.current!.clientWidth, wrap.current!.clientHeight, window.devicePixelRatio)
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(wrap.current!)
    s.start()
    return () => {
      ro.disconnect()
      s.stop()
    }
  }, [])

  const tokens = useMemo(() => {
    let n = 0
    for (const u of usageByMessage(items).values()) n += usageTotal(u)
    return n
  }, [items])
  const first = useRef(true)
  useEffect(() => {
    sim.current?.setTokens(tokens, first.current)
    first.current = false
  }, [tokens])
  const used = account?.usage?.available ? account.usage.fiveHour?.utilization ?? null : null
  useEffect(() => sim.current?.setEnergy(used === null ? null : 100 - used), [used])

  useEffect(() => feed.current?.items('', items), [items])
  useEffect(() => feed.current?.agents(agentRuns, agentItems), [agentRuns, agentItems])
  useEffect(() => {
    feed.current?.runtime(runtime, () => {
      const turns = (built.current = buildTurns(latest.current.items, built.current)).turns
      const last = turns[turns.length - 1]
      return last ? summarizeTurn(last).answer.join(' ') : ''
    })
  }, [runtime])

  // The same thing in words, for screen readers.
  const [doing, setDoing] = useState('')
  useEffect(() => {
    const last = items[items.length - 1]?.blocks.at(-1)
    if (last?.kind === 'tool_use') setDoing(errand(last.name, last.input).label)
    else if (runtime?.status === 'idle') setDoing('Finished')
  }, [items, runtime?.status])

  return (
    <div className="room" ref={wrap}>
      <canvas ref={canvas} role="img" aria-label="A pixel-art room where a man, and a helper for each agent, act out what Claude is doing" onClick={() => sim.current?.dismiss()} />
      <div className="visually-hidden" role="status">{doing}</div>
    </div>
  )
}

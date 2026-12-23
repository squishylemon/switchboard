import type { Block, MediaRef, TokenUsage, TranscriptItem } from '../../shared/types'
import { addUsage, maxUsage, usageTotal } from './util'

export type ToolUse = Extract<Block, { kind: 'tool_use' }>
export type ToolResult = Extract<Block, { kind: 'tool_result' }>

/** One message from the user and everything Claude did about it. */
export interface Turn {
  /** Index of the turn's first item in the transcript. */
  start: number
  prompt: TranscriptItem | null
  /** Claude's messages (merged per API message) and notices. */
  steps: TranscriptItem[]
  /** Ids of the steps where a different account took over from the message before. */
  accountSteps: Set<TranscriptItem>
  lastAccount: string | null
  results: Map<string, ToolResult>
  toolIds: Set<string>
  usage: TokenUsage | null
  startTs: number
  endTs: number
}

/** Whether a user item is something the user sent (not just tool results). */
export const isPrompt = (it: TranscriptItem) => it.role === 'user' && it.blocks.some((b) => b.kind === 'text' || b.kind === 'image' || b.kind === 'file')

/** Merged messages by the last item merged into them, so an unchanged message keeps its identity. */
const mergeCache = new WeakMap<TranscriptItem, { into: TranscriptItem; out: TranscriptItem }>()

function merge(into: TranscriptItem, it: TranscriptItem): TranscriptItem {
  const hit = mergeCache.get(it)
  if (hit?.into === into) return hit.out
  const seen = new Set(into.blocks.map((b) => JSON.stringify(b)))
  const out = { ...into, blocks: [...into.blocks, ...it.blocks.filter((b) => !seen.has(JSON.stringify(b)))], usage: maxUsage(into.usage, it.usage) }
  mergeCache.set(it, { into, out })
  return out
}

function buildTurn(items: TranscriptItem[], start: number, end: number, accountBefore: string | null, earlier: Turn[]): Turn {
  const first = items[start]
  const prompt = isPrompt(first) ? first : null
  const t: Turn = { start, prompt, steps: [], accountSteps: new Set(), lastAccount: accountBefore, results: new Map(), toolIds: new Set(), usage: null, startTs: first.ts, endTs: items[end - 1].ts }
  for (let i = prompt ? start + 1 : start; i < end; i++) {
    const it = items[i]
    if (it.role === 'user') {
      const orphans: Block[] = []
      for (const b of it.blocks) {
        if (b.kind !== 'tool_result') continue
        if (t.toolIds.has(b.toolUseId)) t.results.set(b.toolUseId, b)
        else if (!giveToEarlierTurn(earlier, b)) orphans.push(b)
      }
      if (orphans.length) t.steps.push({ ...it, blocks: orphans })
      continue
    }
    const last = t.steps[t.steps.length - 1]
    if (it.role === 'assistant') {
      for (const b of it.blocks) if (b.kind === 'tool_use') t.toolIds.add(b.id)
      if (last?.role === 'assistant' && last.id === it.id) {
        const m = merge(last, it)
        t.steps[t.steps.length - 1] = m
        if (t.accountSteps.delete(last)) t.accountSteps.add(m)
        continue
      }
      if (it.accountId && it.accountId !== t.lastAccount) {
        t.accountSteps.add(it)
        t.lastAccount = it.accountId
      }
    }
    t.steps.push(it)
  }
  // One API message can appear in several steps: count its usage once.
  const byMsg = new Map<string, TokenUsage>()
  for (const s of t.steps) if (s.role === 'assistant' && s.usage) byMsg.set(s.id, maxUsage(byMsg.get(s.id), s.usage)!)
  for (const u of byMsg.values()) t.usage = t.usage ? addUsage(t.usage, u) : u
  if (t.usage && !usageTotal(t.usage)) t.usage = null
  return t
}

/** A result can arrive after the user has sent another message into the running turn. */
function giveToEarlierTurn(earlier: Turn[], r: ToolResult): boolean {
  for (let i = earlier.length - 1; i >= 0; i--) {
    const t = earlier[i]
    if (!t.toolIds.has(r.toolUseId)) continue
    if (t.results.get(r.toolUseId) !== r) earlier[i] = { ...t, results: new Map(t.results).set(r.toolUseId, r) }
    return true
  }
  return false
}

export interface TurnList {
  items: TranscriptItem[]
  turns: Turn[]
}

/**
 * Group a transcript into turns. Pass the previous result: turns before the first changed item are
 * reused as they are, so a new message only costs the turn it belongs to, however long the session.
 */
export function buildTurns(items: TranscriptItem[], prev: TurnList | null): TurnList {
  if (prev?.items === items) return prev
  let same = 0
  const old = prev?.items ?? []
  while (same < items.length && same < old.length && items[same] === old[same]) same++
  // A turn is reusable when the next one also starts at or before the first change.
  const before = prev?.turns ?? []
  let keep = 0
  while (keep + 1 < before.length && before[keep + 1].start <= same) keep++
  const turns = before.slice(0, keep)
  let i = keep < before.length ? before[keep].start : 0
  while (i < items.length) {
    let end = i + 1
    while (end < items.length && !isPrompt(items[end])) end++
    turns.push(buildTurn(items, i, end, turns[turns.length - 1]?.lastAccount ?? null, turns))
    i = end
  }
  return { items, turns }
}

/** Lines an edit added and removed, ignoring the unchanged lines around it. */
export function editDelta(name: string, input: any): { added: number; removed: number } {
  const lines = (s: unknown) => (typeof s === 'string' && s ? s.replace(/\n$/, '').split('\n') : [])
  if (name === 'Write') return { added: lines(input?.content).length, removed: 0 }
  if (name === 'NotebookEdit') return { added: lines(input?.new_source).length, removed: 0 }
  let added = 0
  let removed = 0
  for (const e of Array.isArray(input?.edits) ? input.edits : [input]) {
    const a = lines(e?.old_string)
    const b = lines(e?.new_string)
    let head = 0
    while (head < a.length && head < b.length && a[head] === b[head]) head++
    let tail = 0
    while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++
    removed += a.length - head - tail
    added += b.length - head - tail
  }
  return { added, removed }
}

export const EDIT_TOOLS = new Set(['Edit', 'MultiEdit', 'Write', 'NotebookEdit'])
export const AGENT_TOOLS = new Set(['Agent', 'Task'])
export const COMMAND_TOOLS = new Set(['Bash', 'PowerShell'])

export interface TurnSummary {
  /** What Claude did, e.g. "Edited 3 files, ran 2 commands". */
  text: string
  added: number
  removed: number
  media: MediaRef[]
  /** Claude's closing message. */
  answer: string[]
  /** Errors and warnings, which stay visible when the turn is collapsed. */
  alerts: TranscriptItem[]
  /** Whether there's anything beyond the answer to hide. */
  collapsible: boolean
}

export function summarizeTurn(t: Turn): TurnSummary {
  const edited = new Set<string>()
  const read = new Set<string>()
  let commands = 0, searches = 0, web = 0, agents = 0, other = 0, failed = 0, added = 0, removed = 0, texts = 0
  const media: MediaRef[] = []
  const alerts: TranscriptItem[] = []
  let answer: string[] = []
  let lastText: string[] = []
  for (const s of t.steps) {
    if (s.role !== 'assistant') {
      if (s.level === 'warn' || s.level === 'error') alerts.push(s)
      continue
    }
    if (s.apiError) {
      alerts.push(s)
      continue
    }
    for (const b of s.blocks) {
      if (b.kind === 'text') {
        texts++
        answer.push(b.text)
        lastText = answer
      } else if (b.kind === 'tool_use') {
        answer = []
        const input = b.input as any
        const r = t.results.get(b.id)
        if (r?.media) media.push(...r.media)
        if (r?.isError) failed++
        const path = String(input?.file_path ?? input?.notebook_path ?? b.id)
        if (EDIT_TOOLS.has(b.name)) {
          if (r?.isError) continue
          edited.add(path)
          const d = editDelta(b.name, input)
          added += d.added
          removed += d.removed
        } else if (COMMAND_TOOLS.has(b.name)) commands++
        else if (b.name === 'Read') read.add(path)
        else if (b.name === 'Grep' || b.name === 'Glob') searches++
        else if (b.name === 'WebFetch' || b.name === 'WebSearch') web++
        else if (AGENT_TOOLS.has(b.name)) agents++
        else other++
      }
    }
  }
  const n = (count: number, one: string, many = one + 's') => `${count} ${count === 1 ? one : many}`
  const parts = [
    edited.size && `edited ${n(edited.size, 'file')}`,
    commands && `ran ${n(commands, 'command')}`,
    read.size && `read ${n(read.size, 'file')}`,
    searches && `ran ${n(searches, 'search', 'searches')}`,
    web && `looked up ${n(web, 'page')}`,
    agents && `used ${n(agents, 'agent')}`,
    other && `used ${n(other, 'other tool')}`,
    failed && `${n(failed, 'step')} failed`
  ].filter(Boolean) as string[]
  const text = parts.join(', ')
  return {
    text: text ? text[0].toUpperCase() + text.slice(1) : 'Worked through it',
    added,
    removed,
    media,
    // A turn that was stopped mid-way ends on a tool call: fall back to the last thing Claude said.
    answer: answer.length ? answer : lastText.slice(-1),
    alerts,
    collapsible: t.toolIds.size > 0 || texts > 1
  }
}

export function fmtDuration(ms: number): string {
  const s = Math.round(ms / 1000)
  if (s < 60) return `${Math.max(1, s)}s`
  const m = Math.floor(s / 60)
  return m < 60 ? `${m}m ${s % 60}s` : `${Math.floor(m / 60)}h ${m % 60}m`
}

import { closeSync, existsSync, openSync, readdirSync, readFileSync, readSync, statSync } from 'node:fs'
import { join } from 'node:path'
import type { Block, MediaRef, SessionSummary, TokenUsage, TranscriptItem } from '../shared/types'
import { imageUrl, producedMedia } from './media'
import { isOutside } from './outside'
import { store } from './store'

/** The API's usage object in the shape the transcript keeps. */
export function toTokenUsage(u: any): TokenUsage | undefined {
  if (!u || typeof u !== 'object') return undefined
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
  return { input: n(u.input_tokens), output: n(u.output_tokens), cacheRead: n(u.cache_read_input_tokens), cacheWrite: n(u.cache_creation_input_tokens) }
}

interface Cached {
  mtime: number
  size: number
  summary: SessionSummary | null
}

const cache = new Map<string, Cached>()
const byId = new Map<string, string>()

function readSlice(file: string, start: number, length: number): string {
  const fd = openSync(file, 'r')
  try {
    const buf = Buffer.alloc(length)
    const n = readSync(fd, buf, 0, length, start)
    return buf.toString('utf8', 0, n)
  } finally {
    closeSync(fd)
  }
}

/** Strip the CLI's wrapper tags from user text; returns null for text that isn't really the user's prompt. */
export function cleanUserText(text: string): string | null {
  const t = text.trim()
  if (!t) return null
  const cmd = t.match(/<command-name>([\s\S]*?)<\/command-name>/)
  if (cmd) {
    const args = t.match(/<command-args>([\s\S]*?)<\/command-args>/)?.[1]?.trim()
    const name = cmd[1].trim()
    return `${name.startsWith('/') ? name : '/' + name}${args ? ' ' + args : ''}`
  }
  if (t.startsWith('<local-command-stdout>')) {
    const out = t.replace(/<\/?local-command-stdout>/g, '').trim()
    return out ? out : null
  }
  // What Claude Code tells Claude, such as that an agent in the background is done, isn't from the user.
  if (t.startsWith('<task-notification>') || t.startsWith('<system-reminder>') || t.startsWith('Caveat:') || t.startsWith('<local-command-caveat>')) return null
  return t
}

/** Whether the text holds a complete user line with a prompt. */
function firstUserPromptIn(text: string): boolean {
  for (const line of text.split('\n')) {
    if (!line.startsWith('{') || !line.includes('"type":"user"')) continue
    try {
      const o = JSON.parse(line)
      if (o.type === 'user' && !o.isSidechain && !o.isMeta && firstPrompt(o.message?.content)) return true
    } catch {
      /* cut off */
    }
  }
  return false
}

function firstPrompt(content: unknown): string | null {
  if (typeof content === 'string') return cleanUserText(content)
  if (Array.isArray(content)) {
    for (const b of content) {
      if (b?.type === 'text') {
        const t = cleanUserText(b.text ?? '')
        if (t) return t
      }
    }
  }
  return null
}

function summarize(file: string, id: string, mtime: number, size: number): SessionSummary | null {
  // A first message with an image or PDF can be megabytes on one line. Read further until that
  // line is complete, so the session still gets its title (up to 64 MB).
  let headLen = Math.min(size, 256 * 1024)
  let head = readSlice(file, 0, headLen)
  const cutUserLine = () => headLen < size && /"type":"user"/.test(head.slice(head.lastIndexOf('\n') + 1))
  while (cutUserLine() && headLen < 64 * 1024 * 1024 && !firstUserPromptIn(head)) {
    headLen = Math.min(size, headLen * 4)
    head = readSlice(file, 0, headLen)
  }
  const tail = size > headLen ? readSlice(file, Math.max(0, size - 64 * 1024), Math.min(size, 64 * 1024)) : ''
  let cwd = ''
  let prompt: string | null = null
  let title: string | null = null
  let hasUser = false
  const scan = (text: string, isTail: boolean) => {
    for (const line of text.split('\n')) {
      if (!line.startsWith('{')) continue
      let o: any
      try {
        o = JSON.parse(line)
      } catch {
        // A cut-off user line (huge attachment): it still counts as a user turn.
        if (!isTail && line.includes('"type":"user"') && !line.includes('"isSidechain":true')) {
          hasUser = true
          const m = line.match(/"cwd":"((?:[^"\\]|\\.)*)"/)
          if (!cwd && m) {
            try {
              cwd = JSON.parse(`"${m[1]}"`)
            } catch {
              /* leave it */
            }
          }
        }
        continue
      }
      if (o.type === 'custom-title' && o.customTitle) title = o.customTitle
      if (isTail) continue
      if (!cwd && o.cwd) cwd = o.cwd
      if (o.type === 'user' && !o.isSidechain && !o.isMeta) {
        hasUser = true
        if (!prompt) prompt = firstPrompt(o.message?.content)
      }
    }
  }
  scan(head, false)
  if (tail) scan(tail, true)
  if (!hasUser) return null
  const firstLine = (prompt ?? '').split('\n')[0].trim()
  return {
    id,
    cwd,
    title: title || (firstLine ? (firstLine.length > 90 ? firstLine.slice(0, 90) + '…' : firstLine) : 'Untitled session'),
    updatedAt: mtime,
    file,
    accountId: store.data.sessionAccounts[id] ?? null
  }
}

export function listSessions(): SessionSummary[] {
  const root = join(store.data.settings.sharedDir, 'projects')
  const out: SessionSummary[] = []
  if (!existsSync(root)) return out
  let projects: import('node:fs').Dirent[]
  try {
    projects = readdirSync(root, { withFileTypes: true })
  } catch {
    return out
  }
  for (const p of projects) {
    if (!p.isDirectory()) continue
    const dir = join(root, p.name)
    let files: import('node:fs').Dirent[]
    try {
      files = readdirSync(dir, { withFileTypes: true })
    } catch {
      continue
    }
    for (const f of files) {
      if (!f.isFile() || !f.name.endsWith('.jsonl')) continue
      const file = join(dir, f.name)
      let st
      try {
        st = statSync(file)
      } catch {
        continue
      }
      const id = f.name.slice(0, -'.jsonl'.length)
      byId.set(id, file)
      let c = cache.get(file)
      if (!c || c.mtime !== st.mtimeMs || c.size !== st.size) {
        let summary: SessionSummary | null = null
        try {
          summary = summarize(file, id, st.mtimeMs, st.size)
        } catch {
          summary = null
        }
        c = { mtime: st.mtimeMs, size: st.size, summary }
        cache.set(file, c)
      }
      if (c.summary) out.push({ ...c.summary, accountId: store.data.sessionAccounts[id] ?? null, ...(isOutside(id, c.summary.cwd) ? { outside: true } : Object.hasOwn(store.data.modes, id) ? { mode: store.data.modes[id] } : {}) })
    }
  }
  out.sort((a, b) => b.updatedAt - a.updatedAt)
  return out
}

export function sessionFile(id: string): string | null {
  const known = byId.get(id)
  if (known && existsSync(known)) return known
  listSessions()
  const again = byId.get(id)
  return again && existsSync(again) ? again : null
}

/** The base64 data of an image block, unless it's missing or absurdly large. */
function imageData(b: any): string | null {
  return b?.source?.type === 'base64' && typeof b.source.data === 'string' && b.source.data.length < 12_000_000 ? b.source.data : null
}

function resultImages(content: unknown): MediaRef[] {
  if (!Array.isArray(content)) return []
  const out: MediaRef[] = []
  for (const b of content) {
    const data = b?.type === 'image' ? imageData(b) : null
    if (data) out.push({ kind: 'image', src: imageUrl(b.source.media_type ?? 'image/png', data), name: 'Screenshot' })
  }
  return out
}

export interface ToolCallInfo {
  name: string
  input: unknown
  ts: number
}

/** Add screenshots and recordings that tool calls wrote to disk to their results. */
export function attachProducedMedia(blocks: Block[], calls: Map<string, ToolCallInfo>, endTs: number, cwd: string): void {
  for (const b of blocks) {
    if (b.kind !== 'tool_result') continue
    const call = calls.get(b.toolUseId)
    if (!call) continue
    // An image in the result is usually the same screenshot the call saved: only add videos then.
    const found = producedMedia(call, b.content, endTs, cwd, !!b.media?.length)
    if (found.length) b.media = [...(b.media ?? []), ...found]
  }
}

function toolResultText(content: unknown): string {
  let text = ''
  if (typeof content === 'string') text = content
  else if (Array.isArray(content)) {
    text = content
      .map((b: any) => (b?.type === 'text' ? b.text : b?.type === 'image' && !imageData(b) ? '[image]' : ''))
      .filter(Boolean)
      .join('\n')
  }
  return text.length > 30000 ? text.slice(0, 30000) + '\n…(truncated)' : text
}

/** Convert API content blocks into display blocks. */
/** Electron can't pass a value to the window that is nested about 500 levels deep: all of it gets lost, without an error. */
const MAX_DEPTH = 200
export function tooDeep(v: unknown, left = MAX_DEPTH): boolean {
  return !!v && typeof v === 'object' && (left <= 0 || Object.values(v).some((x) => tooDeep(x, left - 1)))
}
/** For the transcript only: the same value, with words in place of what's too deep in it. */
function upToDepth(v: unknown, left = MAX_DEPTH): unknown {
  if (!v || typeof v !== 'object') return v
  if (left <= 0) return '(nested too deeply to show)'
  return Array.isArray(v) ? v.map((x) => upToDepth(x, left - 1)) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, upToDepth(x, left - 1)]))
}

export function normalizeContent(content: unknown, role: 'user' | 'assistant'): Block[] {
  const blocks: Block[] = []
  if (typeof content === 'string') {
    const t = role === 'user' ? cleanUserText(content) : content
    if (t) blocks.push({ kind: 'text', text: t })
    return blocks
  }
  if (!Array.isArray(content)) return blocks
  for (const b of content) {
    switch (b?.type) {
      case 'text': {
        const t = role === 'user' ? cleanUserText(b.text ?? '') : b.text
        if (t) blocks.push({ kind: 'text', text: t })
        break
      }
      case 'thinking':
        if (b.thinking) blocks.push({ kind: 'thinking', text: b.thinking })
        break
      case 'tool_use':
      case 'server_tool_use':
        blocks.push({ kind: 'tool_use', id: b.id, name: b.name, input: tooDeep(b.input) ? upToDepth(b.input) : b.input })
        break
      case 'tool_result': {
        const media = resultImages(b.content)
        blocks.push({ kind: 'tool_result', toolUseId: b.tool_use_id, content: toolResultText(b.content), isError: !!b.is_error, ...(media.length ? { media } : {}) })
        break
      }
      case 'image': {
        const mt = b.source?.media_type ?? 'image/png'
        const data = imageData(b)
        blocks.push({ kind: 'image', mediaType: mt, ...(data ? { src: imageUrl(mt, data) } : {}) })
        break
      }
      case 'document': {
        const title = typeof b.title === 'string' && b.title ? b.title : 'Document'
        blocks.push({ kind: 'file', name: title.split(/[\\/]/).pop() || title, mediaType: b.source?.media_type ?? '' })
        break
      }
    }
  }
  return blocks
}

/**
 * Read a session transcript. Follows the parentUuid chain back from the last message so
 * abandoned branches (rewinds) aren't shown.
 */
export function loadTranscript(id: string): TranscriptItem[] {
  const file = sessionFile(id)
  return file ? parseTranscript(file, false) : []
}

/** What a sub-agent did, by the id of the Agent tool call that started it. Empty if it wasn't kept. */
export function loadAgentTranscript(sessionId: string, toolUseId: string): TranscriptItem[] {
  const file = sessionFile(sessionId)
  if (!file) return []
  const dir = join(file.slice(0, -'.jsonl'.length), 'subagents')
  if (!existsSync(dir)) return []
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.meta.json')) continue
    try {
      if (JSON.parse(readFileSync(join(dir, f), 'utf8')).toolUseId !== toolUseId) continue
      return parseTranscript(join(dir, f.slice(0, -'.meta.json'.length) + '.jsonl'), true)
    } catch {
      /* unreadable: treat as not kept */
    }
  }
  return []
}

function parseTranscript(file: string, sidechain: boolean): TranscriptItem[] {
  const entries: any[] = []
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (!line.startsWith('{')) continue
    try {
      entries.push(JSON.parse(line))
    } catch {
      /* partial line */
    }
  }
  const msgs = entries.filter((o) => (o.type === 'user' || o.type === 'assistant' || (o.type === 'system' && o.subtype === 'compact_boundary')) && !!o.isSidechain === sidechain)
  // Index every entry: the parent chain also runs through attachments, system entries, etc.
  const byUuid = new Map<string, any>()
  for (const o of entries) if (o.uuid) byUuid.set(o.uuid, o)
  const keep = new Set<string>()
  let cur = [...msgs].reverse().find((o) => o.type === 'user' || o.type === 'assistant')
  let guard = 0
  while (cur && guard++ < 100000) {
    if (cur.uuid) keep.add(cur.uuid)
    const parent = cur.parentUuid ?? cur.logicalParentUuid
    cur = parent ? byUuid.get(parent) : undefined
  }
  const items: TranscriptItem[] = []
  const calls = new Map<string, ToolCallInfo>()
  for (const o of msgs) {
    if (o.uuid && keep.size && !keep.has(o.uuid)) continue
    const ts = Date.parse(o.timestamp) || 0
    if (o.type === 'system') {
      items.push({ id: o.uuid, role: 'notice', blocks: [{ kind: 'text', text: 'Conversation compacted' }], ts, level: 'info' })
      continue
    }
    if (o.isMeta) continue
    const blocks = normalizeContent(o.message?.content, o.type)
    if (!blocks.length) continue
    for (const b of blocks) if (b.kind === 'tool_use') calls.set(b.id, { name: b.name, input: b.input, ts })
    if (o.type === 'user') {
      attachProducedMedia(blocks, calls, ts, o.cwd ?? '')
      items.push({ id: o.uuid, role: 'user', blocks, ts })
    } else {
      items.push({
        id: o.message?.id ?? o.uuid,
        role: 'assistant',
        blocks,
        ts,
        apiError: o.isApiErrorMessage ? (o.error ?? 'api_error') : null,
        usage: o.message?.model === '<synthetic>' ? undefined : toTokenUsage(o.message?.usage)
      })
    }
  }
  return items
}

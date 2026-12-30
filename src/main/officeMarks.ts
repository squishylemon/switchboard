// Who changed a file, where that's all there is to say: nobody's work to count, only a name for the list of
// files. Uncertain ones, very many at once, edits too old to keep, and what earlier commands wrote to.
import { createReadStream } from 'node:fs'
import { readdir, readFile, stat } from 'node:fs/promises'
import { isAbsolute, join, resolve } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import { folderKey } from '../shared/projects'
import { COMMAND_TOOLS, EDIT_TOOLS } from '../shared/tools'
import { onHost, realPath } from './officeGuard'
import { writtenBy } from './officeWrites'

export interface Person { who: string; name: string }

export interface SavedMark {
  /** The whole one. */
  path: string
  at: number
  /** See officeTrace.ts. A sure one has exactly one person. */
  kind: 'sure' | 'team' | 'maybe'
  /** Everybody it could have been. None: somebody in the team. */
  who: Person[]
  /** For edits that were on record once. */
  edits?: number
  added?: number
  removed?: number
}

const KEEP_MARKS = 3000

/** Keep these: the last one of each kind for a file, and of everybody who surely changed it. */
export function mark(marks: SavedMark[], list: SavedMark[]): void {
  const key = (m: SavedMark) => `${m.kind === 'sure' ? m.who[0].who : ` ${m.kind}`}\n${folderKey(m.path).toLowerCase()}`
  const at = new Map(marks.map((m, i) => [key(m), i]))
  for (const m of list) {
    const k = key(m)
    const i = at.get(k)
    if (i === undefined) { at.set(k, marks.push(m) - 1); continue }
    const o = marks[i]
    const sum = (a?: number, b?: number) => (a || b ? (a ?? 0) + (b ?? 0) : undefined)
    marks[i] = { ...(m.at >= o.at ? m : o), edits: sum(o.edits, m.edits), added: sum(o.added, m.added), removed: sum(o.removed, m.removed) }
  }
  if (marks.length > KEEP_MARKS) marks.splice(0, marks.length, ...marks.sort((a, b) => a.at - b.at).slice(-KEEP_MARKS))
}

export const asMarks = (v: unknown): SavedMark[] =>
  (Array.isArray(v) ? v : []).filter((m) => typeof m?.path === 'string' && typeof m.at === 'number' && ['sure', 'team', 'maybe'].includes(m.kind) && Array.isArray(m.who) && m.who.every((w: any) => typeof w?.who === 'string' && typeof w.name === 'string') && (m.kind !== 'sure' || m.who.length === 1)).slice(-KEEP_MARKS)

/* ---------- What was changed before ---------- */

/** Longer lines are pictures and the like. */
const MAX_LINE = 4_000_000
/** Calls that no answer came for yet. */
const MAX_WAITING = 200

/** The lines of a file, without those that are too long: they're never in memory as a whole. */
async function* linesIn(file: string): AsyncGenerator<string> {
  let line = ''
  let skip = false
  let read = 0
  for await (const chunk of createReadStream(file, 'utf8') as AsyncIterable<string>) {
    const parts = chunk.split('\n')
    for (const [i, part] of parts.entries()) {
      if (!skip && (skip = line.length + part.length > MAX_LINE)) line = ''
      if (!skip) line += part
      if (i === parts.length - 1) break
      yield skip ? '' : line
      line = ''
      skip = false
    }
    // It's in no hurry, and the window must not notice.
    if ((read += chunk.length) > 1_000_000) { read = 0; await pause(20) }
  }
  if (line) yield line
}

/** What a transcript shows clearly: files its edit tools changed, and those a command that ended well names as the ones it writes to. */
async function writtenIn(file: string, who: Person | null, add: (path: string, at: number, who: Person | null) => void): Promise<void> {
  const open = new Map<string, { name: string; input: any; cwd: string; side: boolean }>()
  for await (const line of linesIn(file)) {
    const uses = line.includes('"tool_use"') && /"name":"(?:Bash|PowerShell|Edit|MultiEdit|Write|NotebookEdit)"/.test(line)
    if (!uses && !(open.size && line.includes('"tool_result"'))) continue
    let o: any
    try {
      o = JSON.parse(line)
    } catch {
      continue // cut off
    }
    for (const b of Array.isArray(o?.message?.content) ? o.message.content : []) {
      if (o.type === 'assistant' && b?.type === 'tool_use' && (COMMAND_TOOLS.has(b.name) || EDIT_TOOLS.has(b.name))) {
        // What goes on in the background may have been stopped halfway.
        if (!b.input?.run_in_background) open.set(b.id, { name: b.name, input: b.input ?? {}, cwd: String(o.cwd ?? ''), side: o.isSidechain === true })
        if (open.size > MAX_WAITING) open.delete(open.keys().next().value!)
      } else if (o.type === 'user' && b?.type === 'tool_result') {
        const c = open.get(b.tool_use_id)
        open.delete(b.tool_use_id)
        if (!c || b.is_error || o.toolUseResult?.interrupted || o.toolUseResult?.backgroundTaskId) continue
        const at = Date.parse(o.timestamp) || 0
        const paths = EDIT_TOOLS.has(c.name) ? [String(c.input.file_path ?? c.input.notebook_path ?? '')] : writtenBy(String(c.input.command ?? ''), c.cwd || null, true)
        for (const p of paths) if (p) add(p, at, who)
      }
    }
  }
}

/**
 * What a session and its agents wrote to, as far as their transcripts are still there. `whose` knows an
 * agent by the call that started it; for the others it stays open who it was.
 */
export async function writtenBefore(transcript: string, manager: Person, whose: (call: string, agent: string) => Person | null): Promise<SavedMark[]> {
  const found = new Map<string, SavedMark>()
  const add = (written: string, at: number, who: Person | null) => {
    if (!isAbsolute(written) || onHost(written) || written.length > 4000) return
    const path = resolve(written)
    const k = `${who?.who}\n${folderKey(path)}`
    // The newest ones are kept.
    found.delete(k)
    found.set(k, { path, at, kind: who ? 'sure' : 'team', who: who ? [who] : [] })
    if (found.size > KEEP_MARKS) found.delete(found.keys().next().value!)
  }
  await writtenIn(transcript, manager, add)
  const dir = join(transcript.slice(0, -'.jsonl'.length), 'subagents')
  for (const f of await readdir(dir).catch(() => [])) {
    if (!f.endsWith('.jsonl')) continue
    const id = f.slice(0, -'.jsonl'.length)
    const about = join(dir, `${id}.meta.json`)
    const small = await stat(about).then((s) => s.isFile() && s.size < 1_000_000, () => false)
    const meta = small ? await readFile(about, 'utf8').then(JSON.parse).catch(() => null) : null
    await writtenIn(join(dir, f), whose(String(meta?.toolUseId ?? ''), id.replace(/^agent-/, '')), add).catch(() => {})
  }
  // Only files: a folder can be what somebody copied into.
  const out: SavedMark[] = []
  for (const m of found.values()) if (realPath(m.path) && (await stat(m.path).then((s) => s.isFile(), () => false))) out.push(m)
  return out
}

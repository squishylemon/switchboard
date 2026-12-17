import type { LogEntry } from '../shared/types'
import { emit } from './events'

const MAX = 3000
const entries: LogEntry[] = []
let nextId = 1

type LogInput = Pick<LogEntry, 'kind' | 'summary'> & Partial<Pick<LogEntry, 'procId' | 'accountId' | 'sessionId' | 'raw' | 'ts'>>

/** Image and PDF data would swamp the log: show its size instead. */
function elideBase64(raw: string | undefined): string | undefined {
  if (!raw || raw.length < 4000) return raw
  return raw.replace(/"data":"([A-Za-z0-9+/=]{1000,})"/g, (_m, b64: string) => `"data":"…${Math.round((b64.length * 3) / 4 / 1024)} KB of base64…"`)
}

export function log(e: LogInput): void {
  const raw = elideBase64(e.raw)
  const entry: LogEntry = {
    id: nextId++,
    ts: e.ts ?? Date.now(),
    kind: e.kind,
    procId: e.procId ?? null,
    accountId: e.accountId ?? null,
    sessionId: e.sessionId ?? null,
    summary: e.summary,
    raw: raw && raw.length > 200_000 ? raw.slice(0, 200_000) + '\n…(truncated)' : raw
  }
  entries.push(entry)
  if (entries.length > MAX) entries.splice(0, entries.length - MAX)
  emit({ type: 'log', entry })
}

export function allLogs(): LogEntry[] {
  return entries.slice()
}

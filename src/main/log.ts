import type { LogEntry } from '../shared/types'
import { emit } from './events'

const MAX = 3000
const entries: LogEntry[] = []
let nextId = 1

type LogInput = Pick<LogEntry, 'kind' | 'summary'> & Partial<Pick<LogEntry, 'procId' | 'accountId' | 'sessionId' | 'raw' | 'ts'>>

export function log(e: LogInput): void {
  const entry: LogEntry = {
    id: nextId++,
    ts: e.ts ?? Date.now(),
    kind: e.kind,
    procId: e.procId ?? null,
    accountId: e.accountId ?? null,
    sessionId: e.sessionId ?? null,
    summary: e.summary,
    raw: e.raw && e.raw.length > 200_000 ? e.raw.slice(0, 200_000) + '\n…(truncated)' : e.raw
  }
  entries.push(entry)
  if (entries.length > MAX) entries.splice(0, entries.length - MAX)
  emit({ type: 'log', entry })
}

export function allLogs(): LogEntry[] {
  return entries.slice()
}

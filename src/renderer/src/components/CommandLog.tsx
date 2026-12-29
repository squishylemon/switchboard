import { memo, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, Pause, Play, Trash2, X } from 'lucide-react'
import type { LogEntry } from '../../../shared/types'
import { fmtTime } from '../../../shared/format'
import { useApp, useFormats } from '../state'
import { accountColor } from '../util'

const KIND_LABEL: Record<LogEntry['kind'], string> = {
  spawn: 'RUN',
  exit: 'EXIT',
  send: 'IN',
  recv: 'OUT',
  stderr: 'ERR',
  info: 'INFO',
  warn: 'WARN',
  error: 'FAIL'
}

function pretty(raw?: string): string {
  if (!raw) return ''
  try {
    return JSON.stringify(JSON.parse(raw), null, 2)
  } catch {
    return raw
  }
}

/** Rows drawn at first; older ones are a click away. Drawing thousands on every new entry is slow. */
const PAGE = 250

const Row = memo(function Row({ e, open, account, onToggle }: { e: LogEntry; open: boolean; account: string; onToggle: (id: number) => void }) {
  useFormats()
  return (
    <div className={`log-row k-${e.kind} ${open ? 'open' : ''}`}>
      <button className="log-line" onClick={() => onToggle(e.id)} disabled={!e.raw}>
        <span className="log-time">{fmtTime(e.ts, true)}</span>
        <span className="log-kind">{KIND_LABEL[e.kind]}</span>
        {e.accountId && (
          <span className="log-acct" title={account}>
            <span className="dot" style={{ background: accountColor(e.accountId) }} />
          </span>
        )}
        {e.procId && <span className="log-proc">{e.procId}</span>}
        <span className="log-summary">{e.summary}</span>
      </button>
      {open && e.raw && <pre className="log-raw">{pretty(e.raw)}</pre>}
    </div>
  )
})

export default function CommandLog() {
  const logs = useApp((s) => s.logs)
  const activeId = useApp((s) => s.activeId)
  const accounts = useApp((s) => s.accounts)
  const [onlyThis, setOnlyThis] = useState(false)
  const [filter, setFilter] = useState('')
  const [paused, setPaused] = useState<LogEntry[] | null>(null)
  const [clearedAt, setClearedAt] = useState(0)
  const [open, setOpen] = useState<number | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  // Follow new entries until the user scrolls up; the button below turns it back on.
  const [follow, setFollow] = useState(true)
  const followRef = useRef(true)
  const setFollowing = (v: boolean) => {
    followRef.current = v
    setFollow(v)
  }

  const source = paused ?? logs
  const shown = useMemo(() => {
    const q = filter.trim().toLowerCase()
    return source.filter(
      (e) => e.id > clearedAt && (!onlyThis || !activeId || e.sessionId === activeId) && (!q || e.summary.toLowerCase().includes(q))
    )
  }, [source, onlyThis, activeId, filter, clearedAt])

  // Keyed on the list itself, not its length: once the log is full, old entries drop off as
  // new ones arrive and the length stays the same.
  useLayoutEffect(() => {
    const el = scroller.current
    if (el && followRef.current) el.scrollTop = el.scrollHeight
  }, [shown, open])

  const jumpToLatest = () => {
    setFollowing(true)
    const el = scroller.current
    if (el) el.scrollTop = el.scrollHeight
  }

  const [limit, setLimit] = useState(PAGE)
  const toggle = useCallback((id: number) => setOpen((cur) => (cur === id ? null : id)), [])
  const rows = shown.length > limit ? shown.slice(-limit) : shown

  const label = (id: string | null) => (id ? accounts.find((a) => a.id === id)?.label ?? id : '')

  return (
    <section className="cmdlog" aria-label="Command log">
      <div className="cmdlog-head">
        <span className="cmdlog-title">Command log</span>
        <div className="spacer" />
        <button className="icon-btn" title={paused ? 'Resume' : 'Pause'} aria-label={paused ? 'Resume log' : 'Pause log'} onClick={() => setPaused(paused ? null : logs.slice())}>
          {paused ? <Play size={14} /> : <Pause size={14} />}
        </button>
        <button className="icon-btn" title="Clear view" aria-label="Clear log view" onClick={() => setClearedAt(logs[logs.length - 1]?.id ?? 0)}>
          <Trash2 size={14} />
        </button>
        <button className="icon-btn" title="Hide" aria-label="Hide command log" onClick={() => useApp.getState().toggleLog()}>
          <X size={14} />
        </button>
      </div>
      <div className="cmdlog-filters">
        <input className="input small" spellCheck={false} placeholder="Filter" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter log" />
        <label className="check small">
          <input type="checkbox" checked={onlyThis} onChange={(e) => setOnlyThis(e.target.checked)} /> This session only
        </label>
      </div>
      <div className="cmdlog-body">
      <div
        className="cmdlog-list"
        ref={scroller}
        onScroll={(e) => {
          const el = e.currentTarget
          const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 24
          if (atBottom !== followRef.current) setFollowing(atBottom)
        }}
      >
        {rows.length < shown.length && (
          <button className="show-earlier" onClick={() => { setFollowing(false); setLimit(limit + 1000) }}>
            Show {Math.min(1000, shown.length - rows.length)} earlier entries
          </button>
        )}
        {rows.map((e) => <Row key={e.id} e={e} open={open === e.id} account={label(e.accountId)} onToggle={toggle} />)}
        {!shown.length && <div className="empty-hint">Nothing yet. Every claude command and message shows up here.</div>}
      </div>
      {!follow && (
        <button className="cmdlog-jump" onClick={jumpToLatest} title="Jump to the latest entry and keep following" aria-label="Jump to latest and follow new entries">
          <ArrowDown size={15} />
        </button>
      )}
      </div>
    </section>
  )
}

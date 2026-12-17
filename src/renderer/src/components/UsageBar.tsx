import { fmtPct, fmtReset } from '../util'

export function UsageBar({ label, value, resetsAt, compact }: { label: string; value: number | null; resetsAt?: string | number | null; compact?: boolean }) {
  const pct = value == null ? 0 : Math.max(0, Math.min(100, value))
  const tone = value == null ? 'none' : pct >= 90 ? 'hot' : pct >= 70 ? 'warm' : 'ok'
  return (
    <div className={`ubar ${compact ? 'compact' : ''}`}>
      <div className="ubar-head">
        <span className="ubar-label">{label}</span>
        <span className="ubar-value">{fmtPct(value)}</span>
      </div>
      <div className="ubar-track" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value ?? undefined}>
        <div className={`ubar-fill ${tone}`} style={{ width: `${pct}%` }} />
      </div>
      {!compact && resetsAt ? <div className="ubar-reset">Resets {fmtReset(resetsAt)}</div> : null}
    </div>
  )
}

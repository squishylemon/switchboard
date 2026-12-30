import { fmtPct, fmtReset, type CombinedUsage } from '../util'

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

/** The five hours of every account together. One whose week is used up can't work, so it isn't in the average. */
export function FiveHourAverage({ label, combined, compact }: { label: string; combined: CombinedUsage; compact?: boolean }) {
  const { count, all, resetsAt } = combined.usedUp
  if (all) {
    return (
      <div className={`ubar ${compact ? 'compact' : ''}`}>
        <div className="ubar-head">{count === 1 ? 'Weekly limit used up' : 'Every account’s week is used up'}</div>
        {resetsAt && <div className="ubar-reset">{count === 1 ? 'Resets' : 'First reset:'} {fmtReset(resetsAt)}</div>}
      </div>
    )
  }
  return (
    <div className="ubar">
      <UsageBar compact={compact} label={label} value={combined.fiveHour} />
      {count > 0 && <div className="ubar-reset">{count === 1 ? '1 account isn’t counted: its week is used up' : `${count} accounts aren’t counted: their week is used up`}</div>}
    </div>
  )
}

import { Gift, Sparkles } from 'lucide-react'
import type { AccountUsage, AccountView, UsageReset } from '../../../shared/types'
import { own } from '../util'

const LIMIT: Record<string, string> = { five_hour: '5-hour', seven_day: 'weekly', seven_day_opus: 'weekly Opus', seven_day_sonnet: 'weekly Sonnet' }

const usable = (r: UsageReset) => r.left > 0 && !(r.endsAt && Date.parse(r.endsAt) <= Date.now())
const resetsLeft = (u: AccountUsage | null | undefined) => (u?.resets ?? []).filter(usable).reduce((n, r) => n + r.left, 0)
const plural = (n: number) => `${n} free limit ${n === 1 ? 'reset' : 'resets'}`

/** Active events and free resets for one account. */
export function UsageEvents({ usage }: { usage: AccountUsage }) {
  const resets = (usage.resets ?? []).filter(usable)
  const notices = usage.notices ?? []
  if (!resets.length && !notices.length) return null
  return (
    <div className="usage-events">
      {notices.map((n, i) => (
        <div key={'n' + i} className="usage-event">
          <Sparkles size={13} />
          <span>{own(LIMIT, n.bar) ? `${LIMIT[n.bar][0].toUpperCase()}${LIMIT[n.bar].slice(1)} limit: ` : ''}{n.text}</span>
        </div>
      ))}
      {resets.map((r, i) => {
        const clears = r.clears.map((c) => own(LIMIT, c)).filter(Boolean)
        return (
          <div key={'r' + i} className="usage-event reset" title="Use it from Claude Code itself: run claude in a terminal with this account. Switchboard never uses one for you.">
            <Gift size={13} />
            <span>
              {plural(r.left)} available
              {clears.length ? ` for the ${clears.join(' and ')} limit` : ''}
              {r.endsAt ? `, until ${new Date(r.endsAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}` : ''}
            </span>
          </div>
        )
      })}
    </div>
  )
}

/** The same across every signed-in account, for the sidebar. */
export function UsageEventsSummary({ accounts }: { accounts: AccountView[] }) {
  const active = accounts.filter((a) => a.loggedIn && a.enabled)
  const notices = [...new Set(active.flatMap((a) => (a.usage?.notices ?? []).map((n) => n.text)))]
  const resets = active.reduce((n, a) => n + resetsLeft(a.usage), 0)
  if (!notices.length && !resets) return null
  return (
    <div className="usage-events compact">
      {notices.map((t) => (
        <div key={t} className="usage-event" title={t}><Sparkles size={13} /><span>{t.split(' · ')[0]}</span></div>
      ))}
      {resets > 0 && <div className="usage-event reset"><Gift size={13} /><span>{plural(resets)} available</span></div>}
    </div>
  )
}

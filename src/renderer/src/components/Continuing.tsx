// A session that was stopped by a usage limit, and carries on by itself once it has reset.
import { useEffect, useState } from 'react'
import { Hourglass } from 'lucide-react'
import type { Continuing } from '../../../shared/types'
import { fmtDate, fmtTime, fmtWeekday } from '../../../shared/format'
import { api } from '../api'
import { useApp } from '../state'
import { fmtReset, own } from '../util'

const LIMIT: Record<string, string> = { five_hour: '5-hour limit', seven_day: 'weekly limit', seven_day_opus: 'weekly Opus limit', seven_day_sonnet: 'weekly Sonnet limit' }
export const nameOf = (limit: string) => own(LIMIT, limit) ?? 'usage limit'
export const upper = (s: string) => s[0].toUpperCase() + s.slice(1)

/** "at 14:20", "tomorrow at 01:10", "on Sunday at 19:56", and with the date when that's a week away or more. */
export function atTime(at: number, now: number): string {
  const time = fmtTime(at)
  const midnight = (t: number) => new Date(t).setHours(0, 0, 0, 0)
  const days = Math.round((midnight(at) - midnight(now)) / 86_400_000)
  if (days <= 0) return `at ${time}`
  if (days === 1) return `tomorrow at ${time}`
  return `on ${days < 7 ? fmtWeekday(at) : fmtDate(at, { weekday: 'long', month: 'long' })} at ${time}`
}

/** How long that is, in the two largest units. Only the last minute counts seconds. */
export function timeLeft(ms: number): string {
  if (ms < 60_000) return `${Math.max(1, Math.ceil(ms / 1000))} s`
  const min = Math.ceil(ms / 60_000)
  const [d, h, m] = [Math.floor(min / 1440), Math.floor(min / 60) % 24, min % 60]
  const parts = d ? [`${d} ${d === 1 ? 'day' : 'days'}`, h && `${h} h`] : [h && `${h} h`, m && `${m} min`]
  return parts.filter(Boolean).join(' ')
}

/** Anthropic's servers have no room, so it isn't a limit. */
export const busyText = (c: Continuing, now: number): string => `Servers are busy, trying again ${c.at > now ? atTime(c.at, now) : 'in a moment'}`

/** For a tooltip: what it waits for, and until when. */
export const waitsFor = (c: Continuing): string => c.limit === 'busy' ? `${busyText(c, Date.now())}.` : c.limit === 'closed' ? 'Switchboard was closed in the middle of this. Claude continues in a moment.' : `Waiting for the ${nameOf(c.limit)} to reset. Claude continues ${c.at > Date.now() ? atTime(c.at, Date.now()) : 'in a moment'}.`

/** The same in a few words, for a small space. */
export const waitsUntil = (c: Continuing): string => (c.at > Date.now() ? `${c.limit === 'busy' ? 'Servers busy, next try' : 'Limit until'} ${fmtReset(c.at)}` : 'Continues in a moment')

/** Which limit was reached and when Claude goes on, above the message box. */
export function ContinueCard({ sessionId }: { sessionId: string }) {
  const c = useApp((s) => s.runtimes[sessionId]?.continuing)
  const account = useApp((s) => (c && s.accounts.length > 1 ? s.accounts.find((a) => a.id === c.accountId)?.label : undefined))
  const [now, setNow] = useState(Date.now)
  const [busy, setBusy] = useState(false)
  const at = c?.at
  useEffect(() => {
    if (!at) return
    const tick = () => setNow(Date.now())
    tick()
    const t = setInterval(tick, 1000)
    return () => clearInterval(t)
  }, [at])
  if (!c) return null

  const act = async (what: (id: string) => Promise<void>) => {
    setBusy(true)
    try {
      await what(sessionId)
      // The buttons go away with the card, and the keyboard shouldn't get lost with them.
      document.querySelector<HTMLElement>('.composer textarea')?.focus()
    } catch (e) {
      useApp.getState().showToast((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const left = c.at - now
  return (
    <section className="continuing" aria-label="Waiting to continue">
      <Hourglass size={16} aria-hidden />
      <div className="continuing-text">
        <p className="continuing-head" role="status">
          {c.limit === 'busy' ? 'Anthropic’s servers are busy' : c.limit === 'closed' ? 'Switchboard was closed in the middle of this' : <>{upper(nameOf(c.limit))} {c.tries ? 'still ' : ''}reached{account ? ` on ${account}` : ''}</>}
        </p>
        <p>
          {left > 0 ? (
            <>
              Claude {c.tries || c.limit === 'busy' ? 'tries again' : 'continues by itself'} {atTime(c.at, now)}, <span className="continuing-left">in {timeLeft(left)}</span>.
            </>
          ) : (
            'Claude continues in a moment.'
          )}{' '}
          <span className="continuing-note">Messages you send now go out after that.</span>
        </p>
      </div>
      <div className="continuing-actions">
        <button className="btn small" disabled={busy} title="Ask Claude to continue now, without waiting" onClick={() => act(api.continueNow)}>
          Continue now
        </button>
        <button className="btn small ghost" disabled={busy} title="Stay stopped until you send a message" onClick={() => act(api.cancelContinue)}>
          Don’t continue
        </button>
      </div>
    </section>
  )
}

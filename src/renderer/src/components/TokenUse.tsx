import { isWide, roughly, type LimitUse, type TokenView } from '../../../shared/allowance'
import { fmtDate, fmtNumber } from '../../../shared/format'
import { fmtReset, fmtTokens } from '../util'

/** "40M" and not "40.0M". */
const about = (n: number) => fmtTokens(roughly(n)).replace(/(\d)[.,]0(?=\D*$)/, '$1')

/** "2 h 10 min", rounded: it's an estimate. */
function duration(ms: number, days = true): string {
  const min = Math.max(5, Math.round(ms / 300_000) * 5)
  if (min < 60) return `${min} min`
  if (min < 600) return `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}`
  const hours = Math.round(min / 60)
  return hours < 48 || !days ? `${hours} h` : `${fmtNumber(hours / 24, hours < 240 ? 1 : 0)} days`
}

/** Below the bar of a limit: the tokens used in it, about how many it allows, and how long that lasts. `blocked`: the week is used up, so it doesn't matter. */
export function LimitTokens({ name, use, blocked }: { name: string; use: LimitUse; blocked?: boolean }) {
  const { used, allowance: all, lasts, hours } = use
  const left = blocked ? null : use.left
  return (
    <div className="limit-tokens">
      {used && <div>{fmtTokens(used.tokens)} tokens used here{used.from ? ` since ${fmtReset(used.from)}` : ''}</div>}
      {all ? (
        isWide(all)
          ? <div>Estimate: the full {name} limit allows about {about(all.low)} to {about(all.high)}, depending on the work{left ? `. About ${about(all.low * (left / all.tokens))} to ${about(all.high * (left / all.tokens))} left` : ''}</div>
          : <div>Estimate: the full {name} limit allows about {about(all.tokens)}{left ? `, about ${about(left)} left` : ''}</div>
      ) : <div>Not enough data yet to estimate how many tokens the {name} limit allows</div>}
      {!blocked && lasts && <div>{lasts === 'reset' ? 'At the current pace, it lasts until the reset' : `At the current pace, it’s used up in about ${duration(lasts.until - Date.now())}`}</div>}
      {!blocked && hours !== null && <div>A full limit is enough for about {duration(hours * 3_600_000, false)} of work like in the last hour</div>}
    </div>
  )
}

export function TotalTokens({ view }: { view: TokenView }) {
  const { input, output, cacheRead, cacheWrite } = view.total
  return (
    <div className="total-tokens">
      <b>{fmtTokens(input + output + cacheRead + cacheWrite)} tokens</b> since {fmtDate(view.since, { year: true })}
      <dl>
        {([['Cache read', cacheRead], ['Cache write', cacheWrite], ['Input', input], ['Output', output]] as const).map(([k, v]) => [<dt key={k}>{k}</dt>, <dd key={`${k}-n`}>{fmtTokens(v)}</dd>])}
      </dl>
    </div>
  )
}

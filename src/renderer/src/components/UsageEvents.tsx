import { useEffect, useRef, useState } from 'react'
import { ExternalLink, Gift, Sparkles, SquareTerminal } from 'lucide-react'
import type { AccountUsage, AccountView, ResetStep, UsageReset } from '../../../shared/types'
import { fmtDate, fmtTime } from '../../../shared/format'
import { api } from '../api'
import { own } from '../util'

const LIMIT: Record<string, string> = { five_hour: '5-hour', seven_day: 'weekly', seven_day_opus: 'weekly Opus', seven_day_sonnet: 'weekly Sonnet' }

const usable = (r: UsageReset) => r.left > 0 && !(r.endsAt && Date.parse(r.endsAt) <= Date.now())
const resetsLeft = (u: AccountUsage | null | undefined) => (u?.resets ?? []).filter(usable).reduce((n, r) => n + r.left, 0)
const plural = (n: number) => `${n} free limit ${n === 1 ? 'reset' : 'resets'}`

const until = (iso: string) => `${fmtDate(iso)}, ${fmtTime(iso)}`

const ON_WEB = 'https://claude.ai/settings/usage'

const OUTCOME: Record<Exclude<ResetStep, 'open' | 'checking' | 'unknown'>, string> = {
  used: 'Reset used. The usage shown here is up to date, and sessions that waited for this limit go on by themselves.',
  unchanged: 'Nothing has changed, so it looks like no reset was used.'
}

/** The way out when a free reset can't be finished here: `step` says what the user has to be sure of first. */
function Unlock({ account, step }: { account: AccountView; step: 'open' | 'checking' | 'unknown' }) {
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  // Switchboard can't tell whether the window is still open, so the user has to know the risk first.
  const [unsure, setUnsure] = useState(false)
  // For the keyboard: after "Go back" it goes on where it was.
  const back = useRef(false)
  const unlock = () => {
    setBusy(true)
    setNote('')
    api.unlockReset(account.id, unsure).then((said) => { setUnsure(said === 'unsure'); if (!said) setAsking(false) }).catch((e) => { setUnsure(false); setNote((e as Error).message) }).finally(() => setBusy(false))
  }
  if (!asking)
    return (
      <div className="reset-actions">
        {step !== 'open' && <a className="btn small" href={ON_WEB} target="_blank" rel="noreferrer"><ExternalLink size={13} /> Open claude.ai</a>}
        <button className="btn small ghost" autoFocus={back.current} onClick={() => { back.current = false; setAsking(true) }}>{step === 'open' ? 'I can’t find that window…' : 'Unlock…'}</button>
      </div>
    )
  return (
    <>
      <p role={unsure ? 'alert' : undefined}>
        {unsure
          ? <>Switchboard can’t tell whether the Claude Code window is still open. Look for “Switchboard - free reset” in the taskbar and close it. <b>If you unlock this while it’s open, you could use a second reset by mistake, and that can’t be undone.</b> If you’re not sure, restart your PC first: that closes it.</>
          : step === 'open'
          ? <>Look for “Switchboard - free reset” in the taskbar and close it. If it’s gone, Switchboard makes sure that nothing of it is still running, then checks whether a reset was used.</>
          : <>Look at your resets on claude.ai first, under Settings → Usage{account.email ? `, signed in as ${account.email}` : ''}. Unlocking lets you use another one from here. <b>If the last one was used after all, that would be your second, and it can’t be undone.</b></>}
      </p>
      {note && <p className="reset-note" role="alert">{note}</p>}
      <div className="reset-actions">
        <button className="btn small" disabled={busy} onClick={unlock}>{busy ? 'Checking…' : unsure ? 'Unlock anyway' : step === 'open' ? 'The window is closed' : 'I’ve looked. Unlock it'}</button>
        <button className="btn small ghost" autoFocus onClick={() => { back.current = true; setUnsure(false); setNote(''); setAsking(false) }}>Go back</button>
      </div>
    </>
  )
}

/**
 * What using a reset means, before Claude Code opens to do it. Claude Code asks once more there and
 * uses it; Switchboard never does by itself. `reset` is null when none is known.
 */
function UseReset({ account, reset, others }: { account: AccountView; reset: UsageReset | null; others: boolean }) {
  const [asking, setAsking] = useState(false)
  const [starting, setStarting] = useState(false)
  const [note, setNote] = useState('')
  // For the keyboard: after "Keep it" it goes on where it was.
  const back = useRef(false)
  const step = account.freeReset
  // From here on, that says how it goes.
  useEffect(() => { if (step) setStarting(false) }, [step])
  // Claude Code only uses this kind while no limit is reached.
  const tooLate = !!reset?.anytime && [account.usage?.fiveHour, account.usage?.sevenDay].some((w) => (w?.utilization ?? 0) >= 100)
  const limits = (reset?.clears ?? []).map((c) => own(LIMIT, c)).filter(Boolean).join(' and ')
  // What came of it is in `freeReset`, also when this page was closed meanwhile.
  const start = () => {
    setStarting(true)
    setAsking(false)
    setNote('')
    api.useReset(account.id).catch((e) => setNote((e as Error).message)).finally(() => setStarting(false))
  }
  // Only on Windows can Switchboard open a terminal; elsewhere the reset is used on claude.ai.
  if (!navigator.userAgent.includes('Windows'))
    return (
      <p className="reset-note">
        {reset ? 'Use it' : 'Look for a free reset'} on <a href={ON_WEB} target="_blank" rel="noreferrer">claude.ai</a>, under Settings → Usage{account.email ? `, signed in as ${account.email}` : ''}. Then press Refresh here.
      </p>
    )
  if (starting || step === 'open' || step === 'checking')
    return (
      <div className="reset-ask" role="group" aria-label={`Free reset for ${account.label}`}>
        <p role="status">
          {step === 'checking'
            ? <>Still checking whether a reset was used for <b>{account.label}</b>. {account.resetStalled ? 'Claude Code can’t get the usage from Anthropic right now. Check your internet connection. Switchboard keeps trying.' : 'This usually takes about a minute, because Claude Code can still show the old usage until then.'} Please don’t use another one meanwhile, here or on claude.ai.{account.lastError ? ` The last try failed: ${account.lastError}` : ''}</>
            : <>Claude Code is open in its own window as “{account.label}”. Press C there to go on, answer its question, then close the window. The usage here refreshes by itself.</>}
        </p>
        {step === 'open' && <Unlock key="open" account={account} step="open" />}
        {step === 'checking' && account.resetStalled && <Unlock key="checking" account={account} step="checking" />}
      </div>
    )
  if (step === 'unknown')
    return (
      <div className="reset-ask" role="group" aria-label={`Free reset for ${account.label}`}>
        <p role="status">Switchboard couldn’t tell whether a reset was used for <b>{account.label}</b>. So that you don’t use a second one by mistake, it’s locked for now.</p>
        <Unlock key="unknown" account={account} step="unknown" />
      </div>
    )
  const said = note || (step ? OUTCOME[step] : '')
  if (!asking)
    return (
      <>
        <button className={`btn small ${reset ? '' : 'ghost'}`} autoFocus={back.current} onClick={() => { back.current = false; setNote(''); setAsking(true) }}>{reset ? 'Use reset…' : 'Check for a free reset…'}</button>
        {said && <p className="reset-note" role="status">{said}</p>}
      </>
    )
  return (
    <div className="reset-ask" role="group" aria-label={`Free reset for ${account.label}`}>
      <p>
        {reset
          ? <>This is for <b>{account.label}</b>{account.email ? ` (${account.email})` : ''} only. {others ? 'Each reset refills the limits listed with it above.' : `It refills the ${limits ? `${limits} limit` : 'limit it’s meant for'}${reset.endsAt ? ` and can be used until ${until(reset.endsAt)}` : ''}.`} <b>A used reset can’t be undone.</b></>
          : <>Claude Code looks for a free reset for <b>{account.label}</b>{account.email ? ` (${account.email})` : ''}. If there is one, you can use it there or keep it. <b>A used reset can’t be undone.</b></>}
      </p>
      {tooLate ? (
        <p>
          <b>Use this one on claude.ai</b>, under Settings → Usage{account.email ? `, signed in as ${account.email}` : ''}. It can also be used before a limit is reached, and Claude Code turns this kind down while one is: it says “This limit may have lifted already”, however often you try. Nothing is used up by that. Press Refresh here afterwards.
        </p>
      ) : (
        <p className="muted">
          A window opens and waits until you press C. That way, a key you press too early can’t use a reset. Then Claude Code starts and asks once more before it uses anything.{others ? ' With several resets, you choose which one there.' : ''} Before that, it asks whether to trust an empty folder: choose Yes.
          If it doesn’t know <code>/limit-reset</code>, use the reset on claude.ai{account.email ? `, signed in as ${account.email}` : ''}.
        </p>
      )}
      <div className="reset-actions">
        <button className={`btn small ${tooLate ? 'ghost' : 'primary'}`} onClick={start}><SquareTerminal size={13} /> {tooLate ? 'Try in Claude Code' : 'Continue in Claude Code'}</button>
        <a className={`btn small ${tooLate ? 'primary' : ''}`} href={ON_WEB} target="_blank" rel="noreferrer"><ExternalLink size={13} /> Open claude.ai</a>
        <button className="btn small ghost" autoFocus onClick={() => { back.current = true; setAsking(false) }}>Keep it</button>
      </div>
    </div>
  )
}

/** Active events and free resets for one account. `check` offers to look for a reset when none is known. One under way always shows, also when the usage can't be read. */
export function UsageEvents({ account, usage, check }: { account: AccountView; usage: AccountUsage | null; check?: boolean }) {
  const resets = (usage?.resets ?? []).filter(usable)
  const notices = usage?.notices ?? []
  const locked = ['open', 'checking', 'unknown'].includes(account.freeReset ?? '')
  if (!resets.length && !notices.length && !check && !locked) return null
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
          <div key={'r' + i} className="usage-event reset">
            <Gift size={13} />
            <span>
              {plural(r.left)} available
              {clears.length ? ` for the ${clears.join(' and ')} limit` : ''}
              {r.endsAt ? `, until ${until(r.endsAt)}` : ''}
            </span>
          </div>
        )
      })}
      {(resets.length > 0 || check || locked) && <UseReset account={account} reset={resets[0] ?? null} others={resets.length > 1} />}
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

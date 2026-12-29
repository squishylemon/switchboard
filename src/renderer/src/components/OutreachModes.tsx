// How Marketing and Support publish: every draft approved by the user, or by themselves where the
// user agreed to it. What they agree to is the main process's own text, shown as it is.
import { useEffect, useId, useRef, useState } from 'react'
import { Check, Hand, Zap } from 'lucide-react'
import { CHANNELS } from '../../../shared/channels'
import { channelAtBest, channelVia } from '../../../shared/services'
import { ROLES_OUT, roleKinds, seenOption, type Connection, type ConsentOffer, type OutreachState, type Role } from '../../../shared/outreach'
import { api } from '../api'
import { useApp } from '../state'
import { Paused, Problem, ROLE_NAME, isSetUp, nameOf, useCalm, useRun, when } from './outreachParts'

const DOES: Record<Role, string> = { marketing: 'Posts, releases and videos', support: 'Answers to comments and issues, posts on Discord, and work on reports' }

/** The connections a role works with. */
const ofRole = (state: OutreachState, role: Role) => state.connections.filter((c) => isSetUp(c) && CHANNELS[c.channel] && (!c.role || c.role === role))
/** Whether the platform lets this role publish there by itself, with what was filled in. */
const canAuto = (c: Connection, role: Role) => {
  const info = channelVia(c.channel, c.via)!
  return c.status === 'connected' && info.level === 'automatic' && roleKinds(role, info).some((k) => info.auto?.[k] && c.able.includes(k))
}

export function Modes({ state }: { state: OutreachState }) {
  return (
    <div className="tab">
      <div className="tab-head"><h2>Approval</h2></div>
      <p className="muted">Either way, the Marketer and the Support specialist write the drafts. This decides whether you see each one before other people do.</p>
      {ROLES_OUT.map((role) => <RoleMode key={role} role={role} state={state} />)}
      <OwnPages state={state} />
    </div>
  )
}

/** As the main process writes an address, near enough to see which ones are gone. */
const tidy = (l: string) => (/^[a-z][a-z\d+.-]*:/i.test(l.trim()) ? l.trim() : `https://${l.trim()}`).replace(/\/+$/, '').toLowerCase()

/** The user's own pages. With something automatic, a new one needs their yes to the main process's own text. */
function OwnPages({ state }: { state: OutreachState }) {
  const id = useId()
  const [text, setText] = useState<string | null>(null)
  const [offer, setOffer] = useState<{ text: string; stamp: string } | null>(null)
  const [saved, setSaved] = useState(false)
  const { busy, error, run, clear } = useRun()
  const field = useRef<HTMLTextAreaElement>(null)
  const ask = useRef<HTMLDivElement>(null)
  const calm = useCalm(offer?.stamp ?? '')
  const value = text ?? state.pages.join('\n')
  const lines = value.split('\n')
  const changed = value.trim() !== state.pages.join('\n')
  const auto = ROLES_OUT.some((r) => state.modes[r] === 'auto')
  const kept = new Set(lines.map(tidy))
  const gone = state.pages.some((p) => !kept.has(tidy(p)))
  useEffect(() => { if (offer) ask.current?.focus() }, [offer])
  const write = (t: string | null) => { setText(t); setOffer(null); setSaved(false); clear() }
  const back = () => { setOffer(null); field.current?.focus() }
  const save = (stamp?: string) => run(async () => {
    const next = await api.outreach.setPages(state.project, lines, stamp)
    setOffer(next)
    if (next) return
    setText(null)
    setSaved(true)
    field.current?.focus()
  }).then((ok) => { if (!ok) back() })
  return (
    <section className="out-mode" aria-labelledby={`${id}-h`}>
      <h3 id={`${id}-h`}>Your own pages</h3>
      <div className="field">
        <label htmlFor={id}>In automatic mode, links to these pages, and to everything below them, go out without asking you. A draft with any other link waits for you. Only you can change this list.</label>
        <textarea
          id={id} ref={field} className={`input ${error ? 'invalid' : ''}`} rows={Math.min(12, Math.max(3, lines.length + 1))} spellCheck={false} autoCapitalize="off"
          placeholder="https://example.com/game" value={value} readOnly={busy} aria-invalid={!!error} aria-describedby={`${id}-w`} onChange={(e) => write(e.target.value)}
        />
        <div id={`${id}-w`}>
          {error ? <p className="field-error" role="alert">{error}</p> : <p className="hint">One address per line.</p>}
        </div>
      </div>
      {gone && auto && <p className="field-warn">Automatic drafts that are on their way with a link to a page you took out go back to waiting for you.</p>}
      {offer ? (
        <div className="out-agree" ref={ask} tabIndex={-1} role="group" aria-labelledby={`${id}-a`} aria-describedby={`${id}-t`} onClickCapture={calm}>
          <h4 id={`${id}-a`}>What you agree to</h4>
          <p id={`${id}-t`} className="out-consent">{offer.text}</p>
          <div className="out-actions">
            <button className="btn ghost" disabled={busy} onClick={back}>Cancel</button>
            <button className="btn primary" data-calm disabled={busy} onClick={() => void save(offer.stamp)}>I agree, save the pages</button>
          </div>
        </div>
      ) : (
        <div className="out-actions start">
          <button className="btn" disabled={busy || !changed} onClick={() => void save()}>Save the pages</button>
          {changed && <button className="btn ghost" disabled={busy} onClick={() => { write(null); field.current?.focus() }}>Undo the changes</button>}
          <span className="hint out-saved" role="status">{saved && !changed && <><Check size={13} /> Saved</>}</span>
        </div>
      )}
    </section>
  )
}

function RoleMode({ role, state }: { role: Role; state: OutreachState }) {
  const [asking, setAsking] = useState(false)
  const { busy, error, run } = useRun()
  const auto = state.modes[role] === 'auto'
  const covered = state.consents.filter((c) => c.role === role)
  const mine = ofRole(state, role)
  const waiting = mine.filter((c) => canAuto(c, role) && !covered.some((x) => x.connection === c.id))
  const paused = mine.filter((c) => c.autoPaused && covered.some((x) => x.connection === c.id))
  const option = (id: 'picked' | 'auto', title: string, text: string, Icon: typeof Hand) => {
    const on = asking ? id === 'auto' : (id === 'auto') === auto
    return (
      <label className={`radio-card ${on ? 'on' : ''}`}>
        <input
          type="radio" name={`mode-${role}`} checked={on} disabled={busy}
          onChange={() => { if (id === 'auto') setAsking(!auto); else if (auto) void run(() => api.outreach.setMode(state.project, role, 'picked')); if (id === 'picked') setAsking(false) }}
        />
        <span><strong><Icon size={14} /> {title}</strong><span className="hint">{text}</span></span>
      </label>
    )
  }
  return (
    <section className="out-mode" aria-label={ROLE_NAME[role]}>
      <h3>{ROLE_NAME[role]} <span className="hint">{DOES[role]}</span></h3>
      <div className="out-choice" role="radiogroup" aria-label={`How the ${ROLE_NAME[role]} publishes`}>
        {option('picked', 'Hand picked', 'Every draft waits in the outbox. You can change it, and it only goes out once you approve it.', Hand)}
        {option('auto', 'Automatic', 'Drafts go out without asking you, on the channels you agree to. Everywhere else they wait for your approval.', Zap)}
      </div>
      <Problem text={error} />
      {asking ? <Agree role={role} state={state} start={(covered.length ? covered.map((c) => c.connection) : mine.filter((c) => canAuto(c, role)).map((c) => c.id))} onDone={() => setAsking(false)} /> : auto && (
        <>
          {paused.map((c) => <Paused key={c.id} project={state.project} c={c} />)}
          <div className="out-note">
            {covered.length ? (
              <>
                <p><strong>Automatic on {covered.map((c) => nameOf(c.connection.split(':')[0])).join(', ')}.</strong> You agreed on {when(Math.max(...covered.map((c) => c.at)))}.</p>
                <details className="out-details"><summary>What you agreed to</summary>{[...new Set(covered.map((c) => c.text))].map((t) => <p key={t} className="out-consent">{t}</p>)}</details>
              </>
            ) : <p><strong>No channel is automatic right now, so every draft waits for your approval.</strong> An agreement ends when the account changes, or what’s possible there.</p>}
            {mine.filter((c) => seenOption(channelVia(c.channel, c.via)!) && covered.some((x) => x.connection === c.id && x.kinds.includes('video'))).map((c) => <Seen key={c.id} project={state.project} c={c} />)}
            {covered.length > 0 && waiting.length > 0 && <p className="muted">{waiting.map((c) => nameOf(c.channel)).join(', ')} could be automatic too, but you haven’t agreed to {waiting.length === 1 ? 'it' : 'them'}.</p>}
            <button className="btn small" onClick={() => setAsking(true)}>{covered.length ? 'Change the channels…' : 'Choose channels…'}</button>
          </div>
        </>
      )}
    </section>
  )
}

/** Who can see the videos that go out by themselves on a channel. Only the user says that. */
function Seen({ project, c }: { project: string; c: Connection }) {
  const id = useId()
  const { busy, error, run } = useRun()
  const choices = seenOption(channelVia(c.channel, c.via)!)?.choices ?? []
  return (
    <>
      <div className="out-every">
        <label htmlFor={id}>Who can see automatic videos on {nameOf(c.channel)}</label>
        <select id={id} className="input" value={c.videoSeen ?? ''} disabled={busy} aria-describedby={c.videoSeen ? undefined : `${id}-w`} onChange={(e) => { const who = e.target.value; void run(() => api.outreach.videoSeen(project, c.id, who)) }}>
          {!c.videoSeen && <option value="" disabled>Choose…</option>}
          {choices.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
        </select>
      </div>
      {!c.videoSeen && <p className="field-warn" id={`${id}-w`}>Until you choose, these videos wait for you in the outbox.</p>}
      <Problem text={error} />
    </>
  )
}

function Agree({ role, state, start, onDone }: { role: Role; state: OutreachState; start: string[]; onDone(): void }) {
  const mine = ofRole(state, role)
  const possible = mine.filter((c) => canAuto(c, role))
  const [picked, setPicked] = useState(start)
  const [offer, setOffer] = useState<ConsentOffer | null>(null)
  const [round, setRound] = useState(0)
  const { busy, error, run } = useRun()
  const agree = useRun()
  const ids = picked.filter((id) => possible.some((c) => c.id === id))
  // Asked again whenever an account or its notice changes, or a page of the user's own: the offer would be refused otherwise.
  const about = JSON.stringify([ids, state.connections.map((c) => [c.id, c.account, c.place, c.able, c.aiNote, c.status]), state.pages])
  useEffect(() => {
    let old = false
    setOffer(null)
    if (ids.length) void run(async () => { const o = await api.outreach.offer(state.project, role, ids); if (!old) setOffer(o) })
    return () => { old = true }
  }, [about, round])
  const calm = useCalm(offer?.stamp ?? '')
  const cannot: [string, string][] = [
    ...mine.filter((c) => !possible.includes(c)).map((c): [string, string] => {
      const info = channelVia(c.channel, c.via)!
      return [info.name, c.status !== 'connected' ? 'It needs a new sign-in.' : info.level !== 'automatic' ? info.why : `The ${ROLE_NAME[role]} has nothing to publish there with this connection.`]
    }),
    ...(offer?.left ?? []).map((l): [string, string] => [nameOf(l.channel), l.why])
  ]
  const others = Object.keys(CHANNELS).map(channelAtBest).filter((i) => i.level !== 'automatic' && roleKinds(role, i).some((k) => i.can[k].way !== 'no') && !mine.some((c) => c.channel === i.id))

  return (
    <div className="out-agree" onClickCapture={calm}>
      <h4>Where should the {ROLE_NAME[role]} publish without asking you?</h4>
      {possible.length ? possible.map((c) => (
        <label key={c.id} className="check out-check">
          <input type="checkbox" checked={picked.includes(c.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, c.id] : picked.filter((x) => x !== c.id))} />
          <span>{nameOf(c.channel)} <span className="hint">{[c.account, c.place].filter(Boolean).join(' on ')}</span></span>
        </label>
      )) : (
        <p className="muted">None of the connected channels can be automatic for the {ROLE_NAME[role]}. <button className="link-btn" onClick={() => useApp.setState({ outreachPage: { project: state.project, tab: 'channels' } })}>Connect a channel</button></p>
      )}
      {cannot.length > 0 && (
        <>
          <h4>Where it can’t</h4>
          <dl className="out-can">{cannot.map(([n, why]) => <div key={n}><dt>{n}</dt><dd>{why}</dd></div>)}</dl>
        </>
      )}
      {others.length > 0 && (
        <details className="out-details">
          <summary>{others.length} more channels are never automatic</summary>
          <dl className="out-can">{others.map((i) => <div key={i.id}><dt>{i.name}</dt><dd>{i.why}</dd></div>)}</dl>
        </details>
      )}
      {offer?.text && (
        <>
          <h4>What you agree to</h4>
          <p className="out-consent">{offer.text}</p>
        </>
      )}
      <Problem text={agree.error ?? error} />
      <div className="out-actions">
        <button className="btn ghost" onClick={onDone}>Cancel</button>
        <button
          className="btn primary" data-calm disabled={busy || agree.busy || !offer?.text || !offer.connections.length}
          onClick={() => offer && agree.run(() => api.outreach.setMode(state.project, role, 'auto', offer.connections, offer.stamp)).then((ok) => (ok ? onDone() : setRound(round + 1)))}
        >
          I agree, publish without asking me
        </button>
      </div>
    </div>
  )
}

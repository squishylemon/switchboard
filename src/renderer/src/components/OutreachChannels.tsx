// Connecting a project's channels. What a channel is, what it can do and what it needs comes from
// shared/channels; keys go in here and are never shown again.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ExternalLink, LogIn, RefreshCw, Search, Unplug } from 'lucide-react'
import { CHANNELS } from '../../../shared/channels'
import { SERVICES, channelAtBest, channelVia, servicesFor, type ServiceInfo } from '../../../shared/services'
import { AI_NOTE, COST_LABEL, DRAFT_KINDS, DRAFT_LABEL, LEVEL_LABEL, connectionId, costOf, noteOf, type ChannelField, type ChannelInfo, type Connection, type CostTag, type Level, type OutreachState, type Role, type ServiceState } from '../../../shared/outreach'
import { api } from '../api'
import { GuideEnd, GuideSteps } from './Guide'
import { LevelTag, PageLink, Paused, Problem, ROLE_NAME, Row, isReady, isSetUp, serviceName, useRun, when, ago } from './outreachParts'

const GROUP: Record<ChannelInfo['group'], string> = { code: 'Code', social: 'Social networks', blog: 'Blogs and newsletters', chat: 'Chat', video: 'Video', games: 'Games', community: 'Communities' }
const LEVELS: Level[] = ['automatic', 'approval', 'hand']
type Show = 'all' | 'connected' | Level
// “By hand” is a level already.
const COSTS: CostTag[] = ['free', 'paid']

const ofChannel = (state: OutreachState, info: ChannelInfo) => state.connections.filter((c) => c.channel === info.id)
/** What was typed for a connection that isn't up yet, without the keys: the form goes away while a sign-in waits. */
const typed = new Map<string, Record<string, string>>()

const needsHelp = (c: Connection) => c.status === 'expired' || !!c.autoPaused || !!c.error

export function Channels({ state }: { state: OutreachState }) {
  const [query, setQuery] = useState('')
  const [show, setShow] = useState<Show>('all')
  const [cost, setCost] = useState<CostTag | null>(null)
  // As far as each can go: how it's connected is in its row.
  const all = useMemo(() => Object.keys(CHANNELS).map(channelAtBest), [])
  const connected = all.filter((i) => ofChannel(state, i).some(isSetUp))
  const words = query.trim().toLowerCase()
  const list = all.filter((i) => (!cost || costOf(i).tag === cost) &&
    (show === 'all' || (show === 'connected' ? connected.includes(i) : i.level === show)) && (!words || `${i.name} ${GROUP[i.group]}`.toLowerCase().includes(words)))
  const count = (level: Level) => all.filter((i) => i.level === level).length
  const costs = COSTS.map((t) => [t, all.filter((i) => costOf(i).tag === t).length] as const).filter(([, n]) => n)

  return (
    <div className="tab">
      <div className="tab-head">
        <h2>Channels</h2>
        <span className="hint">{connected.length} connected</span>
      </div>
      <p className="muted">Where the Marketer publishes and the Support specialist answers for this project. Each project has its own accounts, and connecting one doesn’t publish anything.</p>
      <div className="out-filter">
        <label className="search ext-search">
          <Search size={14} />
          <input placeholder="Find a channel" aria-label="Find a channel" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <div className="seg" role="group" aria-label="Show">
          <button aria-pressed={show === 'all'} onClick={() => setShow('all')}>All</button>
          <button aria-pressed={show === 'connected'} onClick={() => setShow('connected')}>Connected</button>
          {LEVELS.map((l) => <button key={l} aria-pressed={show === l} onClick={() => setShow(l)}>{LEVEL_LABEL[l]} <span className="group-count faint">{count(l)}</span></button>)}
        </div>
        <div className="seg" role="group" aria-label="What it costs">
          {costs.map(([t, n]) => <button key={t} aria-pressed={cost === t} onClick={() => setCost(cost === t ? null : t)}>{COST_LABEL[t]} <span className="group-count faint">{n}</span></button>)}
        </div>
      </div>
      {show === 'all' && !cost && !words && <Services state={state} />}
      {(Object.keys(GROUP) as ChannelInfo['group'][]).map((g) => {
        const here = list.filter((i) => i.group === g)
        return here.length > 0 && (
          <section key={g} className="out-group" aria-label={GROUP[g]}>
            <h3>{GROUP[g]}</h3>
            <div className="ext-list">{here.map((i) => <ChannelRow key={i.id} info={i} state={state} />)}</div>
          </section>
        )
      })}
      {!list.length && <div className="empty-card">{show === 'connected' && !words ? 'No channel is connected yet.' : 'No channel matches.'}</div>}
    </div>
  )
}

function statusOf(c: Connection | undefined): [string, string] {
  if (!c) return ['muted', 'Not connected']
  if (c.status === 'connecting') return ['info', 'Connecting…']
  if (c.status === 'code') return ['info', 'Needs the code']
  if (c.status === 'expired') return ['warn', 'Sign in again']
  if (c.status === 'off') return ['hot', 'Didn’t connect']
  if (c.autoPaused) return ['warn', 'Automatic is paused']
  return c.error ? ['warn', 'Has a problem'] : ['ok', 'Connected']
}
const whose = (c: Connection) => [c.account, c.place].filter(Boolean).join(' on ') || 'Reading only'

function ChannelRow({ info: best, state }: { info: ChannelInfo; state: OutreachState }) {
  const mine = ofChannel(state, best)
  // Through a service, some things are different.
  const via = mine.find((c) => c.via)?.via ?? null
  const own = CHANNELS[best.id]
  const info = via ? channelVia(best.id, via)! : own
  const byHand = info.signIn === 'none'
  const cost = costOf(own)
  // Known, but nobody has written the part that talks to it.
  const later = !isReady(state, info.id) && !mine.length
  // The one that needs somebody speaks for the row.
  const first = mine.find(needsHelp) ?? mine.find((c) => !isSetUp(c)) ?? mine[0]
  const [tone, text] = statusOf(first)
  const up = mine.filter(isSetUp)
  const sub = up.length ? up.map((c) => (c.role ? `${ROLE_NAME[c.role]}: ${whose(c)}` : whose(c))).join(' · ') : canDo(info)
  return (
    <Row title={info.name} sub={sub} side={<>{later && !servicesFor(own.id).length ? <span className="pill muted plain">Not ready yet</span> : !byHand && <span className={`pill ${tone}`}>{text}</span>}{cost.tag !== 'hand' && <span className="pill muted plain">{COST_LABEL[cost.tag]}</span>}<LevelTag level={best.level} /></>}>
      <p className="out-why"><strong>{LEVEL_LABEL[info.level]}{!via && best.level !== own.level && ' without a service'}.</strong> {info.why}</p>
      {!via && best.level !== own.level && <p className="out-why"><strong>{LEVEL_LABEL[best.level]} through {servicesFor(own.id).map((s) => s.name).join(' or ')}.</strong> {best.why}</p>}
      <p className="hint">{cost.price}{cost.checked && ` Looked up on ${cost.checked}; prices can change.`}</p>
      <Abilities info={info} />
      {via ? <Connect info={info} role={null} state={state} /> : later ? <><p className="out-note">{servicesFor(own.id).length ? `Switchboard connects ${info.name} through ${servicesFor(own.id).map((s) => s.name).join(' or ')}: see “One key for several platforms” above. The direct way stays off, because it was never tried with a real account and the services cover it.` : `Switchboard can’t connect ${info.name} by itself yet, so there’s nothing to set up here.`}</p>{servicesFor(own.id).length > 0 && <GuideSteps id={own.id} name={info.name} open through />}</> : byHand ? <ByHand info={info} /> : info.perRole ? (
        <>
          <Setup info={info} open={!ofChannel(state, info).some(isSetUp)} />
          {(['marketing', 'support'] as Role[]).map((role) => <Connect key={role} info={info} role={role} state={state} />)}
          <GuideEnd id={info.id} />
        </>
      ) : <Connect info={info} role={null} state={state} />}
    </Row>
  )
}

const canDo = (info: ChannelInfo): string => {
  const what = [
    ...(info.can.issues.way === 'direct' ? ['issues'] : []), ...(info.can.comments.way === 'direct' ? ['comments'] : []),
    ...DRAFT_KINDS.filter((k) => info.can[k].way !== 'no').map((k) => ({ reply: 'replies', post: 'posts', release: 'releases', video: 'videos' })[k])
  ].join(', ')
  return what ? what[0].toUpperCase() + what.slice(1) : 'Only a checklist'
}

function Abilities({ info }: { info: ChannelInfo }) {
  const rows = [['issues', 'Read issues'], ['comments', 'Read comments'], ...DRAFT_KINDS.map((k) => [k, DRAFT_LABEL[k]])] as [keyof ChannelInfo['can'], string][]
  // What it can do first. The rest only matters to those who look for it.
  const [can, cannot] = [rows.filter(([k]) => info.can[k].way !== 'no'), rows.filter(([k]) => info.can[k].way === 'no')]
  const list = (some: typeof rows) => (
    <dl className="out-can">
      {some.map(([k, label]) => (
        <div key={k}>
          <dt>{label}</dt>
          <dd><span className={info.can[k].way}>{{ direct: 'Yes', hand: 'By hand', no: 'No' }[info.can[k].way]}</span> {info.can[k].note}</dd>
        </div>
      ))}
    </dl>
  )
  return (
    <>
      {can.length > 0 && list(can)}
      {cannot.length > 0 && <details className="out-details"><summary>What Switchboard can’t do here</summary>{list(cannot)}</details>}
    </>
  )
}

/** What to know first, and how to get what the fields ask for. */
function Setup({ info, open }: { info: ChannelInfo; open: boolean }) {
  return (
    <div className="out-setup">
      {info.setup && info.setup.split('\n').map((l) => <p key={l}>{l}</p>)}
      <GuideSteps id={info.id} name={info.name} open={open} />
    </div>
  )
}

function ByHand({ info }: { info: ChannelInfo }) {
  const { error, run } = useRun()
  return (
    <>
      <Setup info={info} open />
      <GuideEnd id={info.id} />
      {info.rules && <p className="hint">{info.rules}</p>}
      {!!info.checklist?.length && <ol className="out-steps">{info.checklist.map((s) => <li key={s}>{s}</li>)}</ol>}
      {info.submitUrl && !info.submitUrl.includes('{') && DRAFT_KINDS.every((k) => info.can[k].way === 'no') && (
        <button className="btn small out-start" onClick={() => run(() => api.outreach.page(info.id))}><ExternalLink size={13} /> Open {info.name}</button>
      )}
      <Problem text={error} />
    </>
  )
}

/** One connection: what it is, or the form that makes it. */
function Connect({ info, role, state }: { info: ChannelInfo; role: Role | null; state: OutreachState }) {
  const id = connectionId(info, role ?? 'marketing')
  const c = state.connections.find((x) => x.id === id)
  const up = isSetUp(c)
  const waits = c?.status === 'connecting' || c?.status === 'code'
  const [changing, setChanging] = useState(false)
  const [leaving, setLeaving] = useState(false)
  /** The question was answered with no, so the keyboard goes back to the button that asked. */
  const [left, setLeft] = useState(false)
  const { busy, error, run, clear } = useRun()
  const act = useRun()
  // The sign-in takes as long as it takes, and the state says how far it is.
  const form = `${state.project} ${id}`
  const connect = async (fields: Record<string, string>) => {
    used.current = true
    if (await run(() => api.outreach.connect(state.project, info.id, role, fields))) { typed.delete(form); setChanging(false) }
  }
  const change = (on: boolean) => { used.current = true; setChanging(on) }
  // The form and the buttons take each other's place. The keyboard goes along, unless the user is somewhere else by now.
  const box = useRef<HTMLElement>(null)
  const used = useRef(false)
  const view = waits ? 'waits' : !up || changing ? 'form' : 'buttons'
  useLayoutEffect(() => {
    const at = document.activeElement
    if (!used.current || !(at === document.body || at?.matches('.out-main'))) return
    if (view === 'waits') { box.current?.querySelector('.out-note[role=status]')?.scrollIntoView({ block: 'center' }); return }
    if (view === 'buttons') box.current?.closest('.ext-row')?.scrollIntoView()
    const fields = [...(box.current?.querySelectorAll<HTMLInputElement>('.out-form input') ?? [])]
    // After a sign-in that didn't work, what's still missing: usually the key.
    ;(view === 'form' ? fields.find((f) => !f.value) ?? fields[0] : box.current?.querySelector<HTMLElement>('.out-change'))?.focus()
  }, [view])
  const name = `${info.name}${role ? ` for the ${ROLE_NAME[role]}` : ''}`

  const asks = !waits && (!up || changing) && !c?.via
  // In the form it's next to the button: the instructions above can be long.
  const wrong = !waits && (
    <>
      {c?.error && <p className="acct-error" role="alert">{c.error}</p>}
      {/* A failed sign-in is in the connection already. */}
      {error && error !== c?.error && !info.fields.some((f) => isRetype(error, f)) && <Problem text={error} />}
    </>
  )

  return (
    <section ref={box} className={role ? 'out-connect boxed' : 'out-connect'} aria-label={name}>
      {role && <div className="out-connect-head"><h4>{ROLE_NAME[role]}</h4><span className={`pill ${statusOf(c)[0]}`}>{statusOf(c)[1]}</span></div>}
      {up && (
        <>
          <dl className="out-facts">
            <div><dt>Goes out as</dt><dd>{c.account ?? 'No account: it can only read'}</dd></div>
            {c.place && <div><dt>Where</dt><dd>{c.url ? <PageLink url={c.url}>{c.place}</PageLink> : c.place}</dd></div>}
            <div><dt>Can publish</dt><dd>{c.able.map((k) => DRAFT_LABEL[k]).join(', ') || 'Nothing directly'}</dd></div>
            {(info.can.issues.way === 'direct' || info.can.comments.way === 'direct') && (
              <div>
                <dt>Last read</dt>
                <dd>{c.readAt ? ago(c.readAt) : 'Not yet'} <button className="link-btn" disabled={act.busy || c.status !== 'connected'} onClick={() => act.run(() => api.outreach.read(state.project, c.id))}>{act.busy ? 'Reading…' : 'Read now'}</button></dd>
              </div>
            )}
          </dl>
          {c.pausedUntil && <p className="field-warn">{info.name} asked for a break until {when(c.pausedUntil)}. Until then, nothing is read or sent.</p>}
          <Paused project={state.project} c={c} />
          {info.ai.how !== 'none' && info.auto && (
            <label className="out-switch">
              <button type="button" role="switch" className="switch" aria-checked={c.aiNote} disabled={info.ai.required || act.busy} onClick={() => act.run(() => api.outreach.aiNote(state.project, c.id, !c.aiNote))} />
              <span>
                Say that it’s automatic, on what goes out by itself
                <span className="hint">{info.ai.required ? `${info.name} requires it, and that it says that an AI wrote it: “${noteOf(info)}”` : info.ai.how === 'field' ? `With the platform’s own label where it has one, or as the last line: “${AI_NOTE}”` : `As the last line: “${AI_NOTE}”`}</span>
              </span>
            </label>
          )}
        </>
      )}
      {!asks && wrong}
      <Problem text={act.error} />

      {c?.status === 'connecting' && (
        <div className="out-note" role="status">
          <p>{info.signIn === 'oauth' || info.signIn === 'code' ? <><strong>Waiting for your browser.</strong> Sign in on the page that opened, then come back here.</> : <><strong>Checking the connection…</strong></>}</p>
          <button className="btn small" onClick={() => act.run(() => api.outreach.cancel(state.project, id))}>Cancel</button>
        </div>
      )}
      {c?.status === 'code' && <Code project={state.project} id={id} name={info.name} />}

      {asks && (
        <ConnectForm key={String(up)} wrong={wrong} info={info} name={name} again={up} busy={busy} kept={form} onCancel={up ? () => { typed.delete(form); change(false); clear() } : undefined} onConnect={connect} setup={!info.perRole} retype={info.fields.some((f) => isRetype(error, f)) ? error : null} />
      )}
      {c?.via && <p className="hint">It goes through {serviceName(c.via)}. Change or disconnect it under “One key for several platforms”{c.status === 'expired' && ', with a new key'}.</p>}
      {up && !c.via && !waits && !changing && (leaving ? (
        <div className="out-note">
          <p><strong>Disconnect {name}?</strong> Switchboard deletes the keys it keeps for it and everything it read there. An agreement to automatic ends, and drafts for it can’t go out until you connect it again. {info.leaves}</p>
          <div className="out-actions">
            <button className="btn small ghost" autoFocus onClick={() => { setLeft(true); setLeaving(false) }}>Stay connected</button>
            <button className="btn small danger" disabled={act.busy} onClick={async () => { if (await act.run(() => api.outreach.disconnect(state.project, id))) setLeaving(false) }}>Disconnect</button>
          </div>
        </div>
      ) : (
        <div className="out-actions">
          {c.status === 'expired' && <button className="btn small primary" disabled={busy} onClick={() => (info.fields.some((f) => f.once) ? change(true) : void connect({}))}><LogIn size={13} /> Sign in again</button>}
          <button className="btn small out-change" onClick={() => change(true)}><RefreshCw size={13} /> Change the connection…</button>
          <button className="btn small ghost" autoFocus={left} onClick={() => setLeaving(true)}><Unplug size={13} /> Disconnect…</button>
        </div>
      ))}
    </section>
  )
}

/** One key for accounts on several platforms: the services, and which of their accounts this project uses. */
function Services({ state }: { state: OutreachState }) {
  return (
    <section className="out-group" aria-label="One key for several platforms">
      <h3>One key for several platforms</h3>
      <p className="hint">These services post to platforms that don’t let Switchboard in by itself. What you post goes through them, and the same rules and approvals count.</p>
      <div className="ext-list">{Object.values(SERVICES).map((s) => <ServiceRow key={s.id} info={s} state={state} s={state.services.find((x) => x.id === s.id)} />)}</div>
    </section>
  )
}

function ServiceRow({ info, state, s }: { info: ServiceInfo; state: OutreachState; s: ServiceState | undefined }) {
  const { project } = state
  const [key, setKey] = useState('')
  const [picked, setPicked] = useState<string[] | null>(null)
  const [asking, setAsking] = useState<'key' | 'leave' | null>(null)
  const { busy, error, run } = useRun()
  const has = s?.status === 'connected' || s?.status === 'expired'
  const used = s?.accounts.filter((a) => a.used) ?? []
  const now = picked ?? used.map((a) => a.id)
  const names = [...new Set(Object.keys(info.serves).map((id) => CHANNELS[id].name))]
  const [tone, text] = !s || s.status === 'off' ? (s?.error ? ['hot', 'Didn’t connect'] : ['muted', 'Not connected']) : s.status === 'connecting' ? ['info', 'Checking the key…'] : s.status === 'expired' ? ['warn', 'Needs a new key'] : ['ok', 'Connected']
  const connect = async (e: FormEvent) => {
    e.preventDefault()
    if (busy || !key.trim()) return
    if (await run(() => api.outreach.service(project, info.id, key.trim()))) { setKey(''); setAsking(null) }
  }
  // One account for each platform, so another one takes its place.
  const tick = (id: string, channel: string, on: boolean) => setPicked([...now.filter((x) => x !== id && s?.accounts.find((a) => a.id === x)?.channel !== channel), ...(on ? [id] : [])])
  const field = `svc-${info.id}`
  return (
    <Row title={info.name} sub={used.length ? used.map((a) => CHANNELS[a.channel].name).join(', ') : names.join(', ')} side={<><span className={`pill ${tone}`}>{text}</span><span className="pill muted plain">{COST_LABEL[info.cost.tag]}</span></>}>
      <p className="hint">{info.cost.price} Looked up on {info.cost.checked}; prices can change.</p>
      {(!has || asking === 'key') && (
        <form className="out-form" onSubmit={connect} noValidate autoComplete="off" aria-label={`Connect ${info.name}`}>
          <div className="out-setup">
            <GuideSteps id={info.id} name={info.name} open={!has} />
          </div>
          <div className="field">
            <label htmlFor={field}>API key</label>
            <input id={field} className="input" type="password" autoComplete="new-password" spellCheck={false} autoFocus={asking === 'key'} value={key} aria-describedby={`${field}-help`} onChange={(e) => setKey(e.target.value)} />
            <p className="hint" id={`${field}-help`}>Switchboard encrypts it on this computer. It never shows it again and doesn’t give it to anybody in the studio.</p>
          </div>
          <div className="out-actions">
            {asking === 'key' && <button type="button" className="btn small ghost" onClick={() => { setAsking(null); setKey('') }}>Cancel</button>}
            <button className="btn small primary" disabled={busy || !key.trim()}>{busy ? 'Checking…' : 'Check the key'}</button>
          </div>
          <GuideEnd id={info.id} />
        </form>
      )}
      <Problem text={error ?? s?.error ?? null} />
      {has && asking !== 'key' && (
        <>
          <div className="out-accounts" role="group" aria-label={`Accounts in ${info.name}`}>
            <h4>Which accounts does this project use?</h4>
            {!s.accounts.length && <p className="muted">There’s no account in {info.name} yet that Switchboard can use. Connect one there, then look again.</p>}
            {s.accounts.map((a) => {
              const taken = state.connections.find((c) => c.channel === a.channel && c.via !== info.id)
              const why = a.why ?? (taken ? `Connected ${taken.via ? `through ${serviceName(taken.via)}` : 'without a service'} already.` : null)
              return (
                <label key={a.id} className="check out-check">
                  <input type="checkbox" checked={now.includes(a.id)} disabled={busy || (!!why && !now.includes(a.id))} onChange={(e) => tick(a.id, a.channel, e.target.checked)} />
                  <span>{CHANNELS[a.channel].name} <span className="hint">{[a.name, a.place].filter(Boolean).join(', ')}{why && ` (${why})`}</span></span>
                </label>
              )
            })}
          </div>
          {asking === 'leave' ? (
            <div className="out-note">
              <p><strong>Disconnect {info.name}?</strong> Switchboard deletes its key{used.length > 0 && `, disconnects ${used.map((a) => CHANNELS[a.channel].name).join(', ')} and deletes everything it read there`}. {info.leaves}</p>
              <div className="out-actions">
                <button className="btn small ghost" autoFocus onClick={() => setAsking(null)}>Stay connected</button>
                <button className="btn small danger" disabled={busy} onClick={async () => { if (await run(() => api.outreach.dropService(project, info.id))) { setAsking(null); setPicked(null) } }}>Disconnect</button>
              </div>
            </div>
          ) : (
            <div className="out-actions">
              <button className="btn small primary" disabled={busy || !picked || JSON.stringify([...now].sort()) === JSON.stringify(used.map((a) => a.id).sort())} onClick={async () => { if (await run(() => api.outreach.useAccounts(project, info.id, now))) setPicked(null) }}>Use these accounts</button>
              <button className="btn small" disabled={busy} onClick={() => run(() => api.outreach.service(project, info.id, ''))}><RefreshCw size={13} /> Look again</button>
              <button className="btn small" onClick={() => setAsking('key')}>New key…</button>
              <button className="btn small ghost" onClick={() => setAsking('leave')}><Unplug size={13} /> Disconnect…</button>
            </div>
          )}
        </>
      )}
    </Row>
  )
}

/** The main process wants this key typed again, because the address leads to another server now. */
const isRetype = (error: string | null, f: ChannelField): boolean => !!error?.startsWith(`Type “${f.label}” again`)

function ConnectForm({ info, name, kept, wrong: failed, again, busy, setup, retype, onConnect, onCancel }: { info: ChannelInfo; name: string; again: boolean; busy: boolean; setup: boolean; /** Where "typed" keeps it. */ kept: string; /** What went wrong last time. */ wrong: ReactNode; /** Why a key has to be typed again. */ retype: string | null; onConnect(fields: Record<string, string>): void; onCancel?(): void }) {
  const [values, setValues] = useState<Record<string, string>>(() => typed.get(kept) ?? {})
  useEffect(() => { typed.set(kept, Object.fromEntries(Object.entries(values).filter(([k]) => info.fields.some((f) => f.key === k && !f.secret)))) }, [values])
  const [missing, setMissing] = useState<string | null>(null)
  const form = useRef<HTMLFormElement>(null)
  const retyped = info.fields.find((f) => isRetype(retype, f) && !values[f.key]?.trim())?.key
  useEffect(() => { if (retyped) form.current?.querySelector<HTMLInputElement>(`[name="${retyped}"]`)?.focus() }, [retype])
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const fields = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v))
    // One that's only for signing in wasn't kept.
    const empty = info.fields.find((f) => !f.optional && !fields[f.key] && (!again || f.once))
    setMissing(empty?.key ?? null)
    if (empty) return form.current?.querySelector<HTMLInputElement>(`[name="${empty.key}"]`)?.focus()
    onConnect(fields)
  }
  const browser = info.signIn === 'code' || (info.signIn === 'oauth' && (!info.signInWith || !!values[info.signInWith]?.trim()))
  return (
    <form ref={form} className="out-form" onSubmit={submit} noValidate autoComplete="off" aria-label={`Connect ${name}`}>
      {setup && <Setup info={info} open={!again} />}
      {info.fields.map((f) => {
        const id = `out-${name.replace(/\W+/g, '-')}-${f.key}`
        const wrong = missing === f.key ? `Fill in “${f.label}”.` : retyped === f.key ? retype : null
        return (
          <div className="field" key={f.key}>
            <label htmlFor={id}>{f.label}{f.optional && ' (optional)'}</label>
            <input
              id={id} name={f.key} className={`input ${wrong ? 'invalid' : ''}`} type={f.secret ? 'password' : 'text'} autoComplete={f.secret ? 'new-password' : 'off'} spellCheck={false}
              placeholder={again && !f.once && retyped !== f.key ? 'Leave empty to keep what’s saved' : ''} value={values[f.key] ?? ''} aria-describedby={`${wrong ? `${id}-wrong ` : ''}${id}-help`} aria-invalid={!!wrong}
              onChange={(e) => { setValues({ ...values, [f.key]: e.target.value }); setMissing(null) }}
            />
            {wrong && <p className="field-error" id={`${id}-wrong`} role="alert">{wrong}</p>}
            <p className="hint" id={`${id}-help`}>{f.help}</p>
          </div>
        )
      })}
      {info.fields.some((f) => f.secret) && <p className="hint">Switchboard encrypts the keys it keeps on this computer. It never shows them again and doesn’t give them to anybody in the studio.</p>}
      {failed}
      <div className="out-actions">
        {onCancel && <button type="button" className="btn small ghost" onClick={onCancel}>Cancel</button>}
        <button className="btn small primary" disabled={busy}>{browser ? <><LogIn size={13} /> Sign in with your browser</> : again ? 'Save and connect' : 'Connect'}</button>
      </div>
      {setup && <GuideEnd id={info.id} />}
    </form>
  )
}

function Code({ project, id, name }: { project: string; id: string; name: string }) {
  const [code, setCode] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const { busy, error, run } = useRun()
  useEffect(() => input.current?.focus(), [])
  return (
    <form className="out-note" onSubmit={(e) => { e.preventDefault(); if (code.trim()) void run(() => api.outreach.code(project, id, code.trim())) }}>
      <label htmlFor={`out-code-${id}`}><strong>Paste the code from {name}.</strong> The page in your browser shows it after you’ve signed in. You have ten minutes.</label>
      <div className="out-line">
        <input id={`out-code-${id}`} ref={input} className="input" type="password" autoComplete="off" spellCheck={false} value={code} onChange={(e) => setCode(e.target.value)} />
        <button className="btn primary" disabled={busy || !code.trim()}>Connect</button>
        <button type="button" className="btn ghost" onClick={() => run(() => api.outreach.cancel(project, id))}>Cancel</button>
      </div>
      <Problem text={error} />
    </form>
  )
}

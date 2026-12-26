// Connecting a project's channels. What a channel is, what it can do and what it needs comes from
// shared/channels; keys go in here and are never shown again.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { ExternalLink, LogIn, RefreshCw, Search, Unplug } from 'lucide-react'
import { CHANNELS } from '../../../shared/channels'
import { AI_NOTE, DRAFT_KINDS, DRAFT_LABEL, LEVEL_LABEL, connectionId, type ChannelField, type ChannelInfo, type Connection, type Level, type OutreachState, type Role } from '../../../shared/outreach'
import { api } from '../api'
import { LevelTag, PageLink, Paused, Problem, ROLE_NAME, Row, isReady, isSetUp, useRun, when, ago } from './outreachParts'

const GROUP: Record<ChannelInfo['group'], string> = { code: 'Code', social: 'Social networks', blog: 'Blogs and newsletters', chat: 'Chat', video: 'Video', games: 'Games', community: 'Communities' }
const LEVELS: Level[] = ['automatic', 'approval', 'hand']
type Show = 'all' | 'connected' | Level

const ofChannel = (state: OutreachState, info: ChannelInfo) => state.connections.filter((c) => c.channel === info.id)
const needsHelp = (c: Connection) => c.status === 'expired' || !!c.autoPaused || !!c.error

export function Channels({ state }: { state: OutreachState }) {
  const [query, setQuery] = useState('')
  const [show, setShow] = useState<Show>('all')
  const all = useMemo(() => Object.values(CHANNELS), [])
  const connected = all.filter((i) => ofChannel(state, i).some(isSetUp))
  const words = query.trim().toLowerCase()
  const list = all.filter((i) =>
    (show === 'all' || (show === 'connected' ? connected.includes(i) : i.level === show)) && (!words || `${i.name} ${GROUP[i.group]}`.toLowerCase().includes(words)))
  const count = (level: Level) => all.filter((i) => i.level === level).length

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
      </div>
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

function ChannelRow({ info, state }: { info: ChannelInfo; state: OutreachState }) {
  const mine = ofChannel(state, info)
  const byHand = info.signIn === 'none'
  // Known, but nobody has written the part that talks to it.
  const later = !isReady(state, info.id) && !mine.length
  // The one that needs somebody speaks for the row.
  const first = mine.find(needsHelp) ?? mine.find((c) => !isSetUp(c)) ?? mine[0]
  const [tone, text] = statusOf(first)
  const up = mine.filter(isSetUp)
  const sub = up.length ? up.map((c) => (c.role ? `${ROLE_NAME[c.role]}: ${whose(c)}` : whose(c))).join(' · ') : canDo(info)
  return (
    <Row title={info.name} sub={sub} side={<>{later ? <span className="pill muted plain">Not ready yet</span> : !byHand && <span className={`pill ${tone}`}>{text}</span>}<LevelTag level={info.level} /></>}>
      <p className="out-why"><strong>{LEVEL_LABEL[info.level]}.</strong> {info.why}</p>
      <Abilities info={info} />
      {later ? <p className="out-note">Switchboard can’t connect {info.name} yet, so there’s nothing to set up here.</p> : byHand ? <ByHand info={info} /> : info.perRole ? (
        <>
          <Setup info={info} />
          {(['marketing', 'support'] as Role[]).map((role) => <Connect key={role} info={info} role={role} state={state} />)}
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

/** How to get what the fields ask for: its numbered lines as a list, anything else as text. */
function Setup({ info }: { info: ChannelInfo }) {
  const parts: { step: boolean; lines: string[] }[] = []
  for (const line of info.setup.split('\n').filter((l) => l.trim())) {
    const step = /^\s*\d+\.\s/.test(line)
    const text = line.replace(/^\s*\d+\.\s+/, '').trim()
    if (step && parts.at(-1)?.step) parts.at(-1)!.lines.push(text)
    else parts.push({ step, lines: [text] })
  }
  return (
    <div className="out-setup">
      {parts.map((p) => (p.step ? <ol key={p.lines[0]} className="out-steps">{p.lines.map((l) => <li key={l}>{l}</li>)}</ol> : <p key={p.lines[0]}>{p.lines[0]}</p>))}
      {info.setupUrl && <PageLink url={info.setupUrl}>Open the page where you set this up</PageLink>}
    </div>
  )
}

function ByHand({ info }: { info: ChannelInfo }) {
  const { error, run } = useRun()
  return (
    <>
      <Setup info={info} />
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
  const connect = async (fields: Record<string, string>) => { used.current = true; if (await run(() => api.outreach.connect(state.project, info.id, role, fields))) setChanging(false) }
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
    box.current?.querySelector<HTMLElement>(view === 'form' ? '.out-form input' : '.out-change')?.focus()
  }, [view])
  const name = `${info.name}${role ? ` for the ${ROLE_NAME[role]}` : ''}`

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
                Say that an AI wrote what goes out automatically
                <span className="hint">{info.ai.required ? `${info.name} requires it.` : info.ai.how === 'field' ? 'With the platform’s own label where it has one, or as the last line.' : `As the last line: “${AI_NOTE}”`}</span>
              </span>
            </label>
          )}
        </>
      )}
      {c?.error && !waits && <p className="acct-error" role="alert">{c.error}</p>}
      {/* A failed sign-in is in the connection already. */}
      {error && error !== c?.error && !waits && !info.fields.some((f) => isRetype(error, f)) && <Problem text={error} />}
      <Problem text={act.error} />

      {c?.status === 'connecting' && (
        <div className="out-note" role="status">
          <p>{info.signIn === 'oauth' || info.signIn === 'code' ? <><strong>Waiting for your browser.</strong> Sign in on the page that opened, then come back here.</> : <><strong>Checking the connection…</strong></>}</p>
          <button className="btn small" onClick={() => act.run(() => api.outreach.cancel(state.project, id))}>Cancel</button>
        </div>
      )}
      {c?.status === 'code' && <Code project={state.project} id={id} name={info.name} />}

      {!waits && (!up || changing) && (
        <ConnectForm key={String(up)} info={info} name={name} again={up} busy={busy} onCancel={up ? () => { change(false); clear() } : undefined} onConnect={connect} setup={!info.perRole} retype={info.fields.some((f) => isRetype(error, f)) ? error : null} />
      )}
      {up && !waits && !changing && (leaving ? (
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

/** The main process wants this key typed again, because the address leads to another server now. */
const isRetype = (error: string | null, f: ChannelField): boolean => !!error?.startsWith(`Type “${f.label}” again`)

function ConnectForm({ info, name, again, busy, setup, retype, onConnect, onCancel }: { info: ChannelInfo; name: string; again: boolean; busy: boolean; setup: boolean; /** Why a key has to be typed again. */ retype: string | null; onConnect(fields: Record<string, string>): void; onCancel?(): void }) {
  const [values, setValues] = useState<Record<string, string>>({})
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
      {setup && <Setup info={info} />}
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
      <div className="out-actions">
        {onCancel && <button type="button" className="btn small ghost" onClick={onCancel}>Cancel</button>}
        <button className="btn small primary" disabled={busy}>{browser ? <><LogIn size={13} /> Sign in with your browser</> : again ? 'Save and connect' : 'Connect'}</button>
      </div>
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

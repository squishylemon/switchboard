// What somebody uses the network for: the cable of their desk, looked into. It's read from the tools and
// commands their agent used, so it says what they were for, but it doesn't see everything on the wire.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { MANAGER, NOBODY, YOU, type Live, type NetEntry, type OfficeState } from '../../../shared/office'
import { api } from '../api'
import { pluggedIn, type Cable } from '../office/network'
import { CLOSE_W, closeUp, connected, drawLights, planOf, RACKS, rackOf, signPic, useOf, type Use } from '../office/rack'
import type { OfficeSim } from '../office/sim'
import { amountText } from '../room/safe'
import { useFresh } from './OfficeRepo'
import { RACK, type ExtraProps } from './officePanels'
import { Btn, Face, lookOf, Pic, titleOf, useNow } from './OfficeUi'
import '../office/screens.css'

type Kind = NetEntry['kind']
const KIND: Record<Kind, [one: string, many: string]> = {
  claude: ['Claude', 'Claude'], web: ['Web page', 'Web pages'], search: ['Web search', 'Web searches'], connector: ['Connector', 'Connectors'], git: ['Git', 'Git'],
  packages: ['Packages', 'Packages'], download: ['Download', 'Downloads'], device: ['Device', 'Devices']
}
const KINDS = Object.keys(KIND) as Kind[]
const MINUTES = 15
const PAGE = 60

const size = (n: number): string => (n < 1000 ? `${n} B` : n < 1e6 ? `${(n / 1e3).toFixed(n < 1e4 ? 1 : 0)} kB` : n < 1e9 ? `${(n / 1e6).toFixed(1)} MB` : `${(n / 1e9).toFixed(2)} GB`)
const took = (ms: number): string => (ms < 1000 ? `${ms} ms` : ms < 60_000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.floor(ms / 60_000)} min ${Math.round((ms % 60_000) / 1000)} s`)
const clock = (at: number): string => new Date(at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' })
const count = (n: number, one: string, many = `${one}s`): string => `${n.toLocaleString()} ${n === 1 ? one : many}`

interface Entry extends NetEntry { who: string }

type Props = ExtraProps<'network'>

export function NetPanel(p: Props) {
  return p.panel.id === RACK ? <RackPanel {...p} /> : <UsePanel {...p} />
}

/** A cable is lit in the office for as long as something about it is shown. */
function useLit(sim: OfficeSim, who: string | null): void {
  useEffect(() => {
    if (!who) return
    sim.picked = who
    return () => { if (sim.picked === who) sim.picked = null }
  }, [sim, who])
}

function UsePanel({ panel, state, live, sim, onOpen, onPerson }: Props) {
  const who = panel.id
  const all = who === YOU
  const now = useNow(1000)
  const people = all ? [MANAGER, ...state.workers.map((w) => w.id)] : [who]
  const { data, error } = useFresh<Entry[]>(`${state.id} ${people.join()}`, Math.floor(now / 2000), async () => {
    const lists = await Promise.all(people.map(async (id) => (await api.office.net(state.id, id)).map((e) => ({ ...e, who: id }))))
    return lists.flat().sort((a, b) => b.at - a.at)
  })
  const [kind, setKind] = useState<Kind | null>(null)
  const [room, setRoom] = useState(PAGE)
  const entries = data ?? []
  const counts = useMemo(() => new Map(KINDS.map((k) => [k, entries.filter((e) => e.kind === k).length])), [data])
  const shown = kind ? entries.filter((e) => e.kind === kind) : entries
  const name = nameOf(who, state)
  const busy = people.filter((id) => live[id]?.working && !live[id].asking)
  useLit(sim, all ? null : who)
  return (
    <div className="o-scroll">
      <Btn icon="left" onClick={() => onOpen({ kind: 'network', id: RACK, port: who })}>The rack</Btn>
      <div className="net-head">
        <Face look={who === YOU ? state.you : lookOf(who, state)} />
        <div>
          <h2 className="o-text">{all ? 'The whole studio' : name}</h2>
          <span className="o-dim">{all ? 'Everybody’s connections together' : titleOf(who, state)}</span>
        </div>
      </div>
      <p className="net-source">This is read from the tools and commands the agents used since Switchboard started. It isn’t a recording of all network traffic, so programs they ran may have done more.</p>
      <section>
        <h3 className="o-text">Right now</h3>
        {busy.length ? (
          <ul className="net-now">
            {busy.map((id) => {
              const o = live[id].online
              return (
                <li key={id}>
                  <i aria-hidden />
                  <div>
                    {all && <button className="o-link" onClick={() => onOpen({ kind: 'network', id })}>{nameOf(id, state)}</button>}
                    <b>{o ? o.what || 'Something on the network' : 'Talking to Claude'}</b>
                    <span className="o-dim">{o ? `${o.host || 'Address unknown'}, for ${took(Math.max(0, Math.floor((now - o.at) / 1000) * 1000)).replace('0 ms', '0 s').replace('.0', '')}` : 'api.anthropic.com'}</span>
                  </div>
                </li>
              )
            })}
          </ul>
        ) : <p className="o-dim">{all ? 'It’s quiet. Nobody uses the network.' : `It’s quiet. ${name} isn’t using the network.`}</p>}
      </section>
      {error && <p className="o-bad" role="alert">The list couldn’t be loaded: {error}</p>}
      {!data && !error ? <p className="o-dim">Loading the connections…</p> : (
        <>
          <Graph entries={entries} now={now} />
          <Totals entries={entries} />
          <section>
            <h3 className="o-text">Connections</h3>
            {entries.length > 0 && (
              <div className="net-kinds" role="group" aria-label="Show only">
                <button aria-pressed={!kind} onClick={() => { setKind(null); setRoom(PAGE) }}>All {entries.length.toLocaleString()}</button>
                {KINDS.filter((k) => counts.get(k) || k === kind).map((k) => <button key={k} aria-pressed={kind === k} onClick={() => { setKind(kind === k ? null : k); setRoom(PAGE) }}><i className={`net-${k}`} aria-hidden />{KIND[k][1]} {counts.get(k)!.toLocaleString()}</button>)}
              </div>
            )}
            {shown.length ? (
              <ul className="net-list">
                {shown.slice(0, room).map((e, i) => <Row key={`${e.who} ${e.at} ${e.what} ${shown.length - i}`} e={e} by={all ? nameOf(e.who, state) : ''} />)}
              </ul>
            ) : <p className="o-dim">{entries.length ? 'None of this kind any more.' : `Nothing yet. ${all ? 'Connections' : `${name}’s connections`} show up here as soon as there are any.`}</p>}
            {shown.length > room && <Btn onClick={() => setRoom(room + 100)}>Show {Math.min(100, shown.length - room)} more</Btn>}
            {entries.length >= 200 && <p className="o-dim">The last 200 of each person are kept, until Switchboard closes.</p>}
          </section>
        </>
      )}
      {!all && <Btn onClick={() => onPerson(who)}>Open {name}’s panel</Btn>}
    </div>
  )
}

const nameOf = (id: string, s: OfficeState): string => (id === MANAGER ? 'Claude' : id === YOU ? 'You' : s.workers.find((w) => w.id === id)?.name ?? 'Somebody who left')

function Row({ e, by }: { e: Entry; by: string }) {
  return (
    <li>
      <p className="net-top">
        <span className="net-kind"><i className={`net-${e.kind}`} aria-hidden />{KIND[e.kind][0]}</span>
        <b title={e.host}>{e.host || 'Address unknown'}</b>
        <time dateTime={new Date(e.at).toISOString()}>{clock(e.at)}</time>
      </p>
      {e.what && <p className="net-what">{by && <b>{by}: </b>}{e.what}</p>}
      <p className="net-numbers">
        {e.ok === false && <span className="o-bad">Failed</span>}
        <span>Time {e.ms === null ? <i>unknown</i> : took(e.ms)}</span>
        <span>Size {e.bytes === null ? <i>unknown</i> : size(e.bytes)}</span>
        {(e.kind === 'claude' || e.tokens !== null) && <span>Tokens {e.tokens === null ? <i>unknown</i> : amountText(e.tokens)}</span>}
      </p>
    </li>
  )
}

function Totals({ entries }: { entries: NetEntry[] }) {
  if (!entries.length) return null
  const sized = entries.filter((e) => e.bytes !== null)
  const failed = entries.filter((e) => e.ok === false).length
  const hosts = new Set(entries.map((e) => e.host).filter(Boolean)).size
  return (
    <section>
      <h3 className="o-text">Altogether</h3>
      <dl className="o-facts">
        <div><dt>Connections</dt><dd>{entries.length.toLocaleString()}, to {count(hosts, 'known address', 'known addresses')}</dd></div>
        <div><dt>Tokens to and from Claude</dt><dd>{amountText(entries.reduce((n, e) => n + (e.tokens ?? 0), 0))}</dd></div>
        <div><dt>Size</dt><dd>{sized.length ? `${size(sized.reduce((n, e) => n + e.bytes!, 0))} known` : 'unknown'}{sized.length && sized.length < entries.length ? `, ${(entries.length - sized.length).toLocaleString()} unknown` : ''}</dd></div>
        <div><dt>Failed</dt><dd>{failed.toLocaleString()}</dd></div>
      </dl>
    </section>
  )
}

/** How many connections began in each of the last minutes. */
function Graph({ entries, now }: { entries: NetEntry[]; now: number }) {
  const [at, setAt] = useState<number | null>(null)
  const minute = Math.floor(now / 60_000)
  const bars = useMemo(() => {
    const n = Array<number>(MINUTES).fill(0)
    for (const e of entries) { const i = MINUTES - 1 - (minute - Math.floor(e.at / 60_000)); if (i >= 0 && i < MINUTES) n[i]++ }
    return n
  }, [entries, minute])
  const top = Math.max(...bars)
  const when = (i: number) => (i === MINUTES - 1 ? 'This minute' : i === MINUTES - 2 ? 'A minute ago' : `${MINUTES - 1 - i} minutes ago`)
  return (
    <section>
      <h3 className="o-text">The last {MINUTES} minutes</h3>
      <div className="net-graph" role="img" aria-label={`Connections in each of the last ${MINUTES} minutes, oldest first: ${bars.join(', ')}.`} onPointerLeave={() => setAt(null)}>
        {bars.map((n, i) => <span key={i} className={i === at ? 'on' : ''} onPointerEnter={() => setAt(i)}><i style={{ height: top ? `${(n / top) * 100}%` : 0 }} /></span>)}
      </div>
      <p className="o-row spread o-dim"><span>{at === null ? `${count(bars.reduce((a, b) => a + b, 0), 'connection')}, at most ${top} in a minute` : `${when(at)}: ${count(bars[at], 'connection')}`}</span></p>
    </section>
  )
}

/* ---------- The rack up close ---------- */

const SAYS: Record<Use, string> = { free: 'Nothing plugged in', quiet: 'Connected, nobody at work', work: 'At work', net: 'Uses the network', machine: 'Uses only the computer' }
const LEGEND: [Use, string][] = [['net', 'Uses the network (blinks)'], ['machine', 'Uses only the computer (slow)'], ['work', 'At work (steady)'], ['quiet', 'Connected, not at work'], ['free', 'Nothing plugged in']]
const LEGEND_STILL: Record<Use, string> = { net: 'Uses the network', machine: 'Uses only the computer', work: 'At work', quiet: 'Connected, not at work', free: 'Nothing plugged in' }

/** One port, with what's known about whoever it belongs to. Without a cable, `who` is null. */
interface Port { n: number; cable: Cable | null; who: string | null; use: Use; name: string }

function RackPanel({ panel, state, live, sim, width, onOpen, onPerson }: Props) {
  // Often enough for the words to keep up with the lights
  useNow(400)
  const step = rackOf(state)
  const cables = pluggedIn(sim)
  const plan = planOf(step, cables.length)
  // `live` is as new as the words below the rack; the office hears of it a moment later.
  const ports = plan.cells.map((_, i): Port => {
    const c = cables[i]
    if (!c) return { n: i + 1, cable: null, who: null, use: 'free', name: '' }
    return { n: i + 1, cable: c, who: c.who, use: useOf(live[c.who] ?? NOBODY, sim.online(c.who)), name: c.who === YOU ? 'Your desk' : c.who ? nameOf(c.who, state) : 'A free desk' }
  })
  const [kept, setKept] = useState(() => Math.max(0, cables.findIndex((c) => c.who === panel.port)))
  const [over, setOver] = useState<number | null>(null)
  const at = Math.min(over ?? kept, ports.length - 1)
  const port = ports[at]
  useLit(sim, port.who)
  const { network } = state
  const used = connected(state).cables
  const online = ports.filter((p) => p.use === 'net').length
  const next = RACKS[step + 1]
  const waits = state.items.filter((p) => p.item === 'desk').length + 1 - used
  return (
    <div className={`o-scroll rack ${width > 560 ? 'wide' : ''}`}>
      <div>
        <h2 className="o-text">{RACKS[step].name}</h2>
        <p className="o-dim">
          {!network.router ? 'The router isn’t set up yet.' : !network.switch ? 'The switch isn’t set up yet.' : `${used} of ${count(ports.length, 'port')} in use, ${online || 'nobody'} on the network now.`}
          {network.switch && waits > 0 && ` ${count(waits, 'desk')} still without a cable.`}
          {network.switch && next && ` It grows when ${next.at} people are connected, with you and Claude.`}
        </p>
      </div>
      <Rack step={step} ports={ports} router={network.router} hub={network.switch} sim={sim} width={Math.min(width, 340)} kept={Math.min(kept, ports.length - 1)} at={at} onKeep={setKept} onOver={setOver} onRouter={() => onOpen({ kind: 'network', id: YOU })} />
      <div className="rack-side">
        {network.switch && <PortCard key={port.who ?? port.n} port={port} state={state} live={live} onOpen={onOpen} onPerson={onPerson} />}
        <ul className="rack-key" aria-label="What the lights mean">
          {LEGEND.map(([u, text]) => <li key={u}><Pic img={SIGN_PICS(u)} />{sim.still ? LEGEND_STILL[u] : text}</li>)}
        </ul>
        <p className="net-source">The lights follow the tools and commands the agents use. It isn’t a recording of all network traffic.</p>
        <Btn onClick={() => onOpen({ kind: 'network', id: YOU })}>The whole studio’s connections</Btn>
      </div>
    </div>
  )
}

const signPics = new Map<Use, HTMLCanvasElement>()
const SIGN_PICS = (u: Use): HTMLCanvasElement => { let c = signPics.get(u); if (!c) signPics.set(u, (c = signPic(u))); return c }

interface RackProps {
  step: number
  ports: Port[]
  router: boolean
  hub: boolean
  sim: OfficeSim
  width: number
  kept: number
  at: number
  onKeep: (i: number) => void
  onOver: (i: number | null) => void
  onRouter: () => void
}

/** The picture, with a button over every port. The arrow keys go from port to port. */
function Rack({ step, ports, router, hub, sim, width, kept, at, onKeep, onOver, onRouter }: RackProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const group = useRef<HTMLDivElement>(null)
  const plan = planOf(step, ports.filter((p) => p.cable).length)
  const key = `${step} ${router} ${hub} ${ports.map((p) => p.cable?.color ?? '').join()}`
  const still = useMemo(() => closeUp(step, { router, switch: hub }, ports.map((p) => ({ color: p.cable?.color ?? null, use: p.use }))), [key])
  const draw = useCallback(() => {
    const c = canvas.current
    if (!c) return
    if (c.width !== still.width || c.height !== still.height) { c.width = still.width; c.height = still.height }
    const g = c.getContext('2d')!
    g.clearRect(0, 0, c.width, c.height)
    g.drawImage(still, 0, 0)
    const now = pluggedIn(sim)
    drawLights(g, step, { router, switch: hub }, ports.map((_, i) => ({ color: null, use: now[i] ? useOf(sim.liveOf(now[i].who), sim.online(now[i].who)) : 'free' })), sim.t, sim.still)
  }, [still, sim])
  useLayoutEffect(draw)
  useEffect(() => {
    const t = setInterval(() => { if (!document.hidden) draw() }, sim.still ? 400 : 90)
    return () => clearInterval(t)
  }, [draw, sim])
  const dpr = window.devicePixelRatio || 1
  const k = Math.max(1, Math.floor((width * dpr) / CLOSE_W)) / dpr
  const place = (c: { x: number; y: number; w: number; h: number }) => ({ left: c.x * k, top: c.y * k, width: c.w * k, height: c.h * k })
  const per = step ? 8 : ports.length
  const onKeyDown = (e: KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -per, ArrowDown: per }[e.key]
    const to = e.key === 'Home' ? 0 : e.key === 'End' ? ports.length - 1 : by ? kept + by : null
    if (to === null) return
    e.preventDefault()
    if (to < 0 || to >= ports.length) return
    onOver(null)
    onKeep(to)
    group.current?.querySelectorAll<HTMLButtonElement>('.rack-port')[to]?.focus()
  }
  return (
    <div className="rack-pic" style={{ width: CLOSE_W * k, height: plan.h * k }}>
      <canvas ref={canvas} className="o-pic" style={{ width: CLOSE_W * k, height: plan.h * k }} aria-hidden />
      {router && <button className="rack-router" style={place(plan.router)} aria-label="Router: the whole studio’s connections" title="The router. Everybody’s connections go through it" onClick={onRouter} />}
      {hub && (
        <div ref={group} role="group" aria-label="Ports. The arrow keys go from one to the next" onKeyDown={onKeyDown} onPointerLeave={() => onOver(null)}>
          {ports.map((p, i) => (
            <button
              key={i} className={`rack-port ${i === at ? 'on' : ''}`} style={place(plan.cells[i])} tabIndex={i === kept ? 0 : -1} aria-pressed={i === kept}
              aria-label={`Port ${p.n}: ${p.cable ? `${p.name}. ${SAYS[p.use]}` : SAYS.free}`}
              onPointerEnter={() => onOver(i)} onFocus={() => onKeep(i)} onClick={() => { onKeep(i); onOver(null) }}
            />
          ))}
        </div>
      )}
    </div>
  )
}

/** Whose port it is, what they're doing, and what went through it last. */
function PortCard({ port, state, live, onOpen, onPerson }: { port: Port; state: OfficeState; live: Record<string, Live>; onOpen: Props['onOpen']; onPerson: Props['onPerson'] }) {
  const { who, use, cable } = port
  const agent = who && who !== YOU ? who : null
  const l = agent ? live[agent] : undefined
  const now = useNow(1000)
  const { data, error } = useFresh<NetEntry[]>(`${state.id} port ${agent}`, Math.floor(now / 2000), async () => (agent ? [...(await api.office.net(state.id, agent))].sort((a, b) => b.at - a.at) : []))
  const doing = !cable ? '' : !agent ? (who === YOU ? 'Only what the agents do is known, so this port shows nothing of yours.' : 'Nobody sits here yet.') : l?.asking ? 'Waits for your answer' : l?.online ? [l.online.what || 'Something on the network', l.online.host].filter(Boolean).join(' · ') : l?.working ? l.label || 'Working' : 'Not at work right now'
  return (
    <section className="rack-card" aria-label={`Port ${port.n}`}>
      <div className="net-head">
        {who ? <Face look={who === YOU ? state.you : lookOf(who, state)} /> : null}
        <div>
          <h3 className="o-text">{cable ? port.name : 'Free port'}</h3>
          <span className="o-dim">{cable && <i className="rack-cable" style={{ background: cable.color }} aria-hidden />}Port {port.n}{agent ? `, ${titleOf(agent, state)}` : ''}</span>
        </div>
      </div>
      <p className="rack-now"><Pic img={SIGN_PICS(use)} /><b>{use === 'net' && !l?.online ? 'Talking to Claude' : SAYS[use]}</b></p>
      {doing && <p>{doing}</p>}
      {agent && (
        <>
          {error ? <p className="o-bad" role="alert">The list couldn’t be loaded: {error}</p> : !data ? <p className="o-dim">Loading the connections…</p> : data.length ? (
            <ul className="rack-last" aria-label="The last connections">
              {data.slice(0, 3).map((e, i) => <li key={`${e.at} ${i}`}><i className={`net-${e.kind}`} aria-hidden /><span title={e.what || e.host}><b>{KIND[e.kind][0]}</b> {e.what || e.host || 'Address unknown'}</span><time dateTime={new Date(e.at).toISOString()}>{clock(e.at)}</time></li>)}
            </ul>
          ) : <p className="o-dim">No connections yet.</p>}
          <div className="o-row">
            <Btn onClick={() => onOpen({ kind: 'network', id: agent })}>All connections</Btn>
            <Btn onClick={() => onPerson(agent)}>Open panel</Btn>
          </div>
        </>
      )}
    </section>
  )
}

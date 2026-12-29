// What somebody uses the network for: the cable of their desk, looked into. It's read from the tools and
// commands their agent used, so it says what they were for, but it doesn't see everything on the wire.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { MANAGER, NOBODY, YOU, type Live, type NetEntry, type OfficeState } from '../../../shared/office'
import { fmtAmount, fmtBytes, fmtNumber, fmtTime } from '../../../shared/format'
import { isHere, MAX_SITES, NET_LEVELS, NET_NAMES, NET_PARTLY, NET_PERSON, NET_WORDS, onList, ruleFor, toSite, type NetLevel, type NetworkPatch, type NetworkState, type Refused } from '../../../shared/network'
import { portWords, usually, type Port as Listening, type PortList } from '../../../shared/ports'
import { api } from '../api'
import { pluggedIn, type Cable } from '../office/network'
import { CLOSE_W, closeUp, connected, DEVICE_NAMES, DEVICES, deviceSays, DOOR_WORDS, doorOf, doorPic, DOORS, drawLights, levelPic, planOf, RACKS, rackOf, signPic, tellPorts, useOf, type Device, type Door, type Known, type Use } from '../office/rack'
import type { OfficeSim } from '../office/sim'
import { useApp } from '../state'
import { useFresh } from './OfficeRepo'
import { RACK, type ExtraProps } from './officePanels'
import { useDevices } from './rackDevices'
import { Btn, Face, lookOf, Pic, Pick, Sure, titleOf, useNow } from './OfficeUi'
import '../office/screens.css'

type Kind = NetEntry['kind']
const KIND: Record<Kind, [one: string, many: string]> = {
  claude: ['Claude', 'Claude'], web: ['Web page', 'Web pages'], search: ['Web search', 'Web searches'], connector: ['Connector', 'Connectors'], git: ['Git', 'Git'],
  packages: ['Packages', 'Packages'], download: ['Download', 'Downloads'], device: ['Device', 'Devices']
}
const KINDS = Object.keys(KIND) as Kind[]
const MINUTES = 15
const PAGE = 60

const size = fmtBytes
const took = (ms: number): string => (ms < 1000 ? `${ms} ms` : ms < 60_000 ? `${fmtNumber(ms / 1000, 1)} s` : `${Math.floor(ms / 60_000)} min ${Math.round((ms % 60_000) / 1000)} s`)
const clock = (at: number): string => fmtTime(at, true)
const count = (n: number, one: string, many = `${one}s`): string => `${fmtNumber(n)} ${n === 1 ? one : many}`

interface Entry extends NetEntry { who: string }

type Props = ExtraProps<'network'>

export function NetPanel(p: Props) {
  const { id } = p.panel
  return id === RACK ? <RackPanel {...p} /> : id === 'firewall' ? <FirewallPanel {...p} /> : id === 'router' ? <RouterPanel {...p} /> : id === 'ups' ? <UpsPanel {...p} /> : <UsePanel {...p} />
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
                <button aria-pressed={!kind} onClick={() => { setKind(null); setRoom(PAGE) }}>All {fmtNumber(entries.length)}</button>
                {KINDS.filter((k) => counts.get(k) || k === kind).map((k) => <button key={k} aria-pressed={kind === k} onClick={() => { setKind(kind === k ? null : k); setRoom(PAGE) }}><i className={`net-${k}`} aria-hidden />{KIND[k][1]} {fmtNumber(counts.get(k)!)}</button>)}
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
        {(e.kind === 'claude' || e.tokens !== null) && <span>Tokens {e.tokens === null ? <i>unknown</i> : fmtAmount(e.tokens)}</span>}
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
        <div><dt>Connections</dt><dd>{fmtNumber(entries.length)}, to {count(hosts, 'known address', 'known addresses')}</dd></div>
        <div><dt>Tokens to and from Claude</dt><dd>{fmtAmount(entries.reduce((n, e) => n + (e.tokens ?? 0), 0))}</dd></div>
        <div><dt>Size</dt><dd>{sized.length ? `${size(sized.reduce((n, e) => n + e.bytes!, 0))} known` : 'unknown'}{sized.length && sized.length < entries.length ? `, ${fmtNumber(entries.length - sized.length)} unknown` : ''}</dd></div>
        <div><dt>Failed</dt><dd>{fmtNumber(failed)}</dd></div>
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
  const { known } = useDevices(state.id)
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
      <Rack step={step} ports={ports} router={network.router} hub={network.switch} sim={sim} width={Math.min(width, 340)} kept={Math.min(kept, ports.length - 1)} at={at} onKeep={setKept} onOver={setOver} known={known} onDevice={(id) => onOpen({ kind: 'network', id })} />
      <div className="rack-side">
        {network.switch && <PortCard key={port.who ?? port.n} port={port} state={state} live={live} onOpen={onOpen} onPerson={onPerson} />}
        <ul className="rack-devices" aria-label="Devices in the rack">
          {DEVICES.map((d) => <li key={d}><button onClick={() => onOpen({ kind: 'network', id: d })}><b>{DEVICE_NAMES[d]}</b><span>{ASKS[d]}</span></button></li>)}
        </ul>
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
  known: Known
  onDevice: (d: Device) => void
}

/** The picture, with a button over every port. The arrow keys go from port to port. */
function Rack({ step, ports, router, hub, sim, width, kept, at, onKeep, onOver, known, onDevice }: RackProps) {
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
    drawLights(g, step, { router, switch: hub }, ports.map((_, i) => ({ color: null, use: now[i] ? useOf(sim.liveOf(now[i].who), sim.online(now[i].who)) : 'free' })), sim.t, sim.still, known)
  }, [still, sim, known.ports, known.rule])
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
  const button = (d: Device) => <button className="rack-device" data-device={d} style={place(plan.devices[d])} aria-label={`${DEVICE_NAMES[d]}. ${deviceSays(d, known)}`} title={DEVICE_NAMES[d]} onClick={() => onDevice(d)} />
  return (
    <div className="rack-pic" style={{ width: CLOSE_W * k, height: plan.h * k }}>
      <canvas ref={canvas} className="o-pic" style={{ width: CLOSE_W * k, height: plan.h * k }} aria-hidden />
      {router && button('router')}
      {button('firewall')}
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
      {button('ups')}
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

/* ---------- The devices in it ---------- */

/** The question each of them answers. */
const ASKS: Record<Device, string> = { router: 'Where may the team go?', firewall: 'Who can come in?', ups: 'A battery for the office' }

function DeviceHead({ id, onOpen }: { id: Device; onOpen: Props['onOpen'] }) {
  return (
    <>
      <Btn icon="left" onClick={() => onOpen({ kind: 'network', id: RACK })}>The rack</Btn>
      <div>
        <h2 className="o-text">{ASKS[id]}</h2>
        <p className="o-dim">{DEVICE_NAMES[id]}</p>
      </div>
    </>
  )
}

/** The conversation, by its title. A button only when it can be opened. */
function Session({ id }: { id: string }) {
  const title = useApp((s) => s.sessions.find((x) => x.id === id)?.title)
  if (title === undefined) return <b>a conversation that isn’t in the list any more</b>
  return <button className="o-link" onClick={() => { useApp.getState().setView('chat'); void useApp.getState().openSession(id) }}>{title || 'Untitled conversation'}</button>
}

/* Firewall */

const doorPics = new Map<Door, HTMLCanvasElement>()
const DoorSign = ({ is }: { is: Door }) => { let c = doorPics.get(is); if (!c) doorPics.set(is, (c = doorPic(is))); return <Pic img={c} /> }
const programOf = (p: Listening): string => p.program || 'Unknown program'
const doorKey = (p: Listening): string => `${p.port} ${p.pid ?? ''}`
const LOOK_EVERY = 5000

const SORTS = {
  way: ['Who can reach it', (a, b) => (a.session ? 0 : 1) - (b.session ? 0 : 1)],
  program: ['Program', (a, b) => (a.program ? 0 : 1) - (b.program ? 0 : 1) || programOf(a).localeCompare(programOf(b))],
  port: ['Port number', () => 0]
} satisfies Record<string, [string, (a: Listening, b: Listening) => number]>
type Sort = keyof typeof SORTS

const WALL: Record<PortList['firewall'], string> = {
  on: 'This computer’s firewall is on.',
  off: 'This computer’s firewall is off.',
  partly: 'This computer’s firewall is off in some of the networks you’re in now.',
  unknown: 'Whether this computer’s firewall is on can’t be told.'
}

function FirewallPanel({ onOpen }: Props) {
  const [list, setList] = useState<PortList | null>(null)
  const [error, setError] = useState('')
  const [looking, setLooking] = useState(false)
  const [show, setShow] = useState<Door | 'team' | null>(null)
  const [sort, setSort] = useState<Sort>('way')
  const [find, setFind] = useState('')
  const [said, setSaid] = useState<{ text: string; bad?: boolean } | null>(null)
  const [stopping, setStopping] = useState<string | null>(null)
  const news = useRef<HTMLParagraphElement>(null)
  const run = useRef({ on: true, busy: false })

  const look = useCallback(async () => {
    const r = run.current
    if (r.busy) return
    r.busy = true
    try {
      const l = await api.ports.look()
      tellPorts(l)
      if (r.on) { setList(l); setError('') }
    } catch (e) {
      if (r.on) setError((e as Error).message)
    } finally {
      r.busy = false
    }
  }, [])
  useEffect(() => {
    const r = run.current
    r.on = true
    void look()
    const t = setInterval(() => { if (!document.hidden) void look() }, LOOK_EVERY)
    return () => { r.on = false; clearInterval(t) }
  }, [look])

  const again = async () => { setLooking(true); await look(); if (run.current.on) setLooking(false) }
  const stop = async (p: Listening) => {
    const what = `${programOf(p)} on port ${p.port}`
    setStopping(doorKey(p))
    setSaid({ text: `Stopping ${what}…` })
    news.current?.focus()
    try {
      const l = await api.ports.stop(p.port, p.pid!, p.born!)
      tellPorts(l)
      if (run.current.on) { setList(l); setSaid({ text: `Stopped ${what}.` }) }
    } catch (e) {
      if (run.current.on) { setSaid({ text: (e as Error).message, bad: true }); void look() }
    }
    if (run.current.on) setStopping(null)
  }
  const settings = async () => {
    try {
      if (!(await api.ports.settings())) setSaid({ text: 'Switchboard doesn’t know where this system keeps its firewall settings.', bad: true })
    } catch (e) {
      setSaid({ text: (e as Error).message, bad: true })
    }
  }

  const doors = list?.ports ?? []
  const n = (w: Door) => doors.filter((p) => doorOf(p) === w).length
  const team = doors.filter((p) => p.session).length
  const words = find.trim().toLowerCase()
  const number = /^\d{1,5}$/.test(words) && Number(words) > 0 && Number(words) < 65_536 ? Number(words) : null
  const shown = doors.filter((p) => (!show || (show === 'team' ? p.session : doorOf(p) === show)) &&
    (!words || (/^\d+$/.test(words) ? String(p.port).startsWith(words) : [programOf(p), p.path, usually(p.port), ...p.services, ...p.addresses].some((x) => x?.toLowerCase().includes(words)))))
    .sort((a, b) => SORTS[sort][1](a, b) || a.port - b.port)
  const groups: [Door | null, Listening[]][] = sort === 'way' ? DOORS.map((w): [Door, Listening[]] => [w, shown.filter((p) => doorOf(p) === w)]).filter(([, l]) => l.length) : [[null, shown]]
  const chip = (id: typeof show, text: string, many: number) => (many > 0 || show === id) && (
    <button key={id} aria-pressed={show === id} onClick={() => setShow(show === id ? null : id)}>{id && id !== 'team' && <DoorSign is={id} />}{text} {fmtNumber(many)}</button>
  )
  return (
    <div className="o-scroll door">
      <DeviceHead id="firewall" onOpen={onOpen} />
      {list && (
        <div>
          <p className="net-big">{!doors.length ? 'No program is waiting for connections.' : n('open') ? `Others can reach ${fmtNumber(n('open'))} of ${count(doors.length, 'open port')}.` : n('unknown') ? 'No port is known to be reachable from other devices.' : 'Other devices can’t reach any of the open ports.'}{n('unknown') > 0 && ` For ${fmtNumber(n('unknown'))}, it can’t be told.`}</p>
          <p>{WALL[list.firewall]}{!list.details && ' Programs and firewall rules couldn’t be read this time, so only the ports themselves are certain.'}</p>
        </div>
      )}
      <p className={`net-said ${said?.bad ? 'o-bad' : ''}`} role={said?.bad ? 'alert' : 'status'} tabIndex={-1} ref={news}>{said?.text}</p>
      {error && <p className="o-bad" role="alert">{list ? 'The last look didn’t work, so this list may be old' : 'The ports couldn’t be read'}: {error}</p>}
      {!list && !error && <p className="o-dim" role="status">Looking at the ports…</p>}
      <div className="o-row">
        <Btn onClick={() => void again()} aria-disabled={looking}>{looking ? 'Looking…' : 'Look again'}</Btn>
        <Btn onClick={() => void settings()}>Open the system’s firewall</Btn>
      </div>
      {doors.length > 0 && (
        <>
          <div className="door-tools">
            <label className="net-field">Find a program or port<input className="o-field" type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="node or 5173" spellCheck={false} /></label>
            <label className="net-field">Sort by<Pick value={sort} onChange={(e) => setSort(e.target.value as Sort)}>{(Object.keys(SORTS) as Sort[]).map((s) => <option key={s} value={s}>{SORTS[s][0]}</option>)}</Pick></label>
          </div>
          <div className="net-kinds" role="group" aria-label="Show only">
            {chip(null, 'All', doors.length)}{DOORS.map((w) => chip(w, DOOR_WORDS[w], n(w)))}{chip('team', 'From the team', team)}
          </div>
        </>
      )}
      {list && number !== null && !doors.some((p) => p.port === number) && <p role="status">Port {number} is closed: no program is waiting there.</p>}
      {groups.map(([w, l]) => l.length > 0 && (
        <section key={w ?? 'all'}>
          {w && <h3 className="o-text">{DOOR_WORDS[w]} ({fmtNumber(l.length)})</h3>}
          <ul className="door-list">{l.map((p) => <DoorRow key={doorKey(p)} p={p} busy={stopping !== null} onStop={() => void stop(p)} />)}</ul>
        </section>
      ))}
      {doors.length > 0 && !shown.length && number === null && (
        <div className="o-row"><p>Nothing in the list fits.</p><Btn onClick={() => { setFind(''); setShow(null) }}>Show all</Btn></div>
      )}
      <p className="net-source">{list && 'Every other TCP port is closed: no program is waiting there. '}Ports for UDP aren’t in the list. Switchboard only looks. It never changes this computer’s firewall, and never sends the list anywhere. It can’t see whether your router at home lets the internet in.</p>
    </div>
  )
}

function DoorRow({ p, busy, onStop }: { p: Listening; busy: boolean; onStop: () => void }) {
  const way = doorOf(p)
  const { who, tip } = portWords(p)
  const habit = usually(p.port)
  return (
    <li>
      <p className="door-top"><DoorSign is={way} /><b>{programOf(p)}</b><span>Port {p.port}</span></p>
      <p>{who}</p>
      {!p.program && <p className="o-dim">The system doesn’t say which program this is.</p>}
      {p.session && <p className="door-team">From the team: <Session id={p.session} /></p>}
      {tip && <p className="o-dim">{tip}</p>}
      <details>
        <summary>Details</summary>
        <dl className="o-facts">
          {habit && <div><dt>This port is often</dt><dd>{habit}</dd></div>}
          {p.services.length > 0 && <div><dt>Services</dt><dd>{p.services.join(', ')}</dd></div>}
          <div><dt>Listens on</dt><dd>{p.addresses.join(', ')}</dd></div>
          <div><dt>Process</dt><dd>{p.pid ?? 'unknown'}</dd></div>
          <div><dt>File</dt><dd>{p.path ?? 'unknown'}</dd></div>
          <div><dt>Started by Claude</dt><dd>{p.session ? 'yes' : 'not that Switchboard knows'}</dd></div>
        </dl>
      </details>
      {p.born !== null && (
        <Sure ask={`Stop ${programOf(p)} on port ${p.port}? It ends at once, with everything it started. Claude can start it again.`} yes="Stop it" no="Keep it running" onYes={onStop} disabled={busy}>
          {(open) => <Btn onClick={open} aria-disabled={busy} aria-label={`Stop ${programOf(p)} on port ${p.port}`}>Stop…</Btn>}
        </Sure>
      )}
    </li>
  )
}

/* Router */

const levelPics = new Map<NetLevel, HTMLCanvasElement>()
const LevelSign = ({ is }: { is: NetLevel }) => { let c = levelPics.get(is); if (!c) levelPics.set(is, (c = levelPic(is))); return <Pic img={c} /> }

function RouterPanel({ state, onOpen }: Props) {
  const [net, setNet] = useState<NetworkState | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const office = state.id
  const refused = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    let on = true
    api.network.state(office).then((s) => { if (on) setNet(s) }, (e: Error) => { if (on) setError(`The rule couldn’t be read: ${e.message}`) })
    const off = api.onEvent((e) => { if (e.type === 'network' && e.state.office === office) setNet(e.state) })
    return () => { on = false; off() }
  }, [office])
  /** One change at a time, because the list goes over as a whole. True when it's kept. */
  const change = async (go: () => Promise<NetworkState>): Promise<boolean> => {
    if (busy) return false
    setBusy(true)
    setError('')
    try {
      setNet(await go())
      return true
    } catch (e) {
      setError(`That wasn’t changed: ${(e as Error).message}`)
      return false
    } finally {
      setBusy(false)
    }
  }
  const set = (patch: NetworkPatch) => change(() => api.network.set(office, patch))
  // The button goes with it, so the keyboard needs another place.
  const allow = async (host: string) => { if (await change(() => api.network.allow(office, host, false))) refused.current?.focus() }
  if (!net) return <div className="o-scroll"><DeviceHead id="router" onOpen={onOpen} />{error ? <p className="o-bad" role="alert">{error}</p> : <p className="o-dim" role="status">Reading the rule…</p>}</div>
  const people = [MANAGER, ...state.workers.map((w) => w.id)]
  const listed = net.level === 'sites' || (net.level === 'all' && people.some((id) => net.people[id] === 'sites'))
  return (
    <div className="o-scroll router" aria-busy={busy}>
      <DeviceHead id="router" onOpen={onOpen} />
      {error && <p className="o-bad" role="alert">{error}</p>}
      {net.trouble && <p className="net-warn" role="alert">Sessions under this rule can’t start or connect right now: {net.trouble}</p>}
      <fieldset className="router-levels">
        <legend className="o-text">For the whole studio</legend>
        {NET_LEVELS.map((l) => (
          <label key={l} className={net.level === l ? 'on' : ''}>
            <input type="radio" name="net-level" checked={net.level === l} onChange={() => void set({ level: l })} aria-describedby={`net-level-${l}`} />
            <LevelSign is={l} />
            <span><b>{NET_NAMES[l]}</b><span id={`net-level-${l}`}>{NET_WORDS[l]}</span></span>
          </label>
        ))}
      </fieldset>
      {net.partly.length > 0 && (
        <section className="net-warn" role="status">
          <h3 className="o-text">{net.partly.length === 1 ? 'One session needs a restart' : `${net.partly.length} sessions need a restart`}</h3>
          <p>{NET_PARTLY} Then Claude restarts by itself.</p>
          <ul>{net.partly.map((id) => <li key={id}><Session id={id} /></li>)}</ul>
        </section>
      )}
      {listed ? <Sites net={net} set={set} /> : net.sites.length > 0 && <p className="o-dim">Your list of {count(net.sites.length, 'allowed site')} is kept, but it only counts under “{NET_NAMES.sites}”.</p>}
      <section>
        <h3 className="o-text" ref={refused} tabIndex={-1}>What was refused</h3>
        {net.refused.length ? (
          <ul className="router-refused">{net.refused.map((r) => <RefusedRow key={`${r.sessionId} ${r.who} ${r.host} ${r.what}`} r={r} net={net} listed={listed} by={r.who === null ? 'A command, it isn’t known whose' : nameOf(r.who, state)} onAllow={() => void allow(r.host)} />)}</ul>
        ) : <p className="o-dim">Nothing since Switchboard started.</p>}
      </section>
      <section>
        <h3 className="o-text">Stricter for one person</h3>
        {net.level === 'none' ? <p>“{NET_NAMES.none}” already goes for everybody.</p> : (
          <>
            <p className="o-dim">{NET_PERSON}</p>
            <ul className="router-people">
              {people.map((id) => {
                const own = net.people[id]
                // Only a stricter one counts, so only those are offered. An older choice that doesn't count now is named.
                const counts = own && ruleFor(net.level, own) !== net.level
                return (
                  <li key={id}>
                    <Face look={lookOf(id, state)} />
                    <div><b>{nameOf(id, state)}</b><span className="o-dim">{titleOf(id, state)}</span></div>
                    <Pick aria-label={`Rule for ${nameOf(id, state)}`} value={counts ? own : ''} onChange={(e) => void set({ people: { [id]: (e.target.value || null) as NetLevel | null } })}>
                      <option value="">Same as the studio</option>
                      {NET_LEVELS.filter((l) => l !== net.level && ruleFor(net.level, l) === l).map((l) => <option key={l} value={l}>{NET_NAMES[l]}</option>)}
                    </Pick>
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </section>
      <Btn onClick={() => onOpen({ kind: 'network', id: YOU })}>The whole studio’s connections</Btn>
    </div>
  )
}

function RefusedRow({ r, net, listed, by, onAllow }: { r: Refused; net: NetworkState; listed: boolean; by: string; onAllow: () => void }) {
  const on = !!r.host && (onList(r.host, net.sites) || isHere(r.host))
  return (
    <li>
      <p className="net-top"><b title={r.host || r.what}>{r.host || r.what}</b><time dateTime={new Date(r.at).toISOString()}>{clock(r.at)}</time></p>
      <p className="net-what"><b>{by}</b>{r.host && r.what !== r.host ? `: ${r.what}` : ''}{r.times > 1 && `, ${fmtNumber(r.times)} times`}</p>
      <div className="o-row">
        <span className="o-dim">Rule: {NET_NAMES[r.level]}</span>
        {!r.host ? <span className="o-dim">There’s no site to allow here.</span>
          : on ? <span className="router-ok">On your list now</span>
            : listed && <Btn onClick={onAllow} aria-label={`Allow ${r.host}`}>Allow</Btn>}
      </div>
    </li>
  )
}

function Sites({ net, set }: { net: NetworkState; set: (p: NetworkPatch) => Promise<boolean> }) {
  const head = useRef<HTMLHeadingElement>(null)
  const [text, setText] = useState('')
  const [below, setBelow] = useState(true)
  const [bad, setBad] = useState('')
  const field = useRef<HTMLInputElement>(null)
  const add = async (e: FormEvent) => {
    e.preventDefault()
    const site = toSite(text)
    const why = !text.trim() ? 'Type a site first, such as github.com.' : !site ? 'That isn’t the name of a site. It looks like github.com.' : net.sites.length >= MAX_SITES ? `The list is full, with ${MAX_SITES} sites. Remove one first.` : ''
    setBad(why)
    field.current?.focus()
    // "Everything below" makes no sense for a number or a name without a dot.
    if (!why && (await set({ sites: [...net.sites, { host: site!.host, below: site!.below || (below && !!toSite(`*.${site!.host}`)?.below) }] }))) setText('')
  }
  const remove = async (host: string) => {
    if (await set({ sites: net.sites.filter((s) => s.host !== host) })) head.current?.focus()
  }
  return (
    <section>
      <h3 className="o-text" ref={head} tabIndex={-1}>Allowed sites{net.sites.length > 0 && ` (${net.sites.length})`}</h3>
      {net.sites.length ? (
        <ul className="router-sites">
          {net.sites.map((s) => <li key={s.host}><span><b>{s.host}</b>{s.below && ' and everything below it'}</span><Btn icon="close" title="Remove" aria-label={`Remove ${s.host}`} onClick={() => void remove(s.host)} /></li>)}
        </ul>
      ) : <p>No site is allowed yet.</p>}
      <form onSubmit={(e) => void add(e)} noValidate>
        <label className="net-field" htmlFor="net-site">Add a site</label>
        <div className="router-add">
          <input id="net-site" ref={field} className="o-field" value={text} onChange={(e) => { setText(e.target.value); setBad('') }} placeholder="github.com" spellCheck={false} autoComplete="off" aria-invalid={!!bad} aria-describedby={bad ? 'net-site-bad' : undefined} />
          <Btn type="submit">Add</Btn>
        </div>
        {bad && <p id="net-site-bad" className="o-bad" role="alert">{bad}</p>}
        <label className="o-check"><input type="checkbox" checked={below} onChange={(e) => setBelow(e.target.checked)} /><span>And everything below it, such as api.github.com</span></label>
      </form>
      {net.known.length > 0 && (
        <div>
          <p className="o-dim">The studio got an answer from these since Switchboard started. Click one to allow it:</p>
          <div className="net-kinds">{net.known.slice(0, 20).map((h) => <button key={h} aria-label={`Allow ${h}`} onClick={() => void set({ sites: [...net.sites, { host: h, below: false }] })}><span>{h}</span></button>)}</div>
        </div>
      )}
      <label className="o-check router-home">
        <input type="checkbox" checked={net.home} onChange={(e) => void set({ home: e.target.checked })} />
        <span><b>Things in my home network</b><span className="o-dim">Printers, routers and other computers, such as 192.168.1.20 or nas.local. While this is off, only those on your list are allowed.</span></span>
      </label>
    </section>
  )
}

/* UPS */

/** It must not look like a reading: no percent, no light that seems to say "protected". */
function UpsPanel({ onOpen }: Props) {
  return (
    <div className="o-scroll">
      <DeviceHead id="ups" onOpen={onOpen} />
      <p className="net-big">This one is only for the office.</p>
      <p>It shows nothing about your computer’s power, and it doesn’t protect your computer from a power cut.</p>
    </div>
  )
}

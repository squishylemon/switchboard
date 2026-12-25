// What somebody uses the network for: the cable of their desk, looked into. It's read from the tools and
// commands their agent used, so it says what they were for, but it doesn't see everything on the wire.
import { useMemo, useState } from 'react'
import { MANAGER, YOU, type NetEntry, type OfficeState } from '../../../shared/office'
import { api } from '../api'
import { amountText } from '../room/safe'
import { useFresh } from './OfficeRepo'
import type { ExtraProps } from './officePanels'
import { Btn, Face, lookOf, titleOf, useNow } from './OfficeUi'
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

export function NetPanel({ panel, state, live, onOpen, onPerson }: Pick<ExtraProps<'network'>, 'panel' | 'state' | 'live' | 'onOpen' | 'onPerson'>) {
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
  const busy = people.filter((id) => live[id]?.online || live[id]?.working)
  return (
    <div className="o-scroll">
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

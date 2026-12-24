// The office: the studio as a game. The canvas shows the world (office/sim.ts); everything around it
// is made here: money and controls on top, the team on the left, panels on the right.
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { BUILDINGS, cantPlace, incomeAnHour, ITEM, MANAGER, NOBODY, owed, type Live, type OfficeState, type Worker } from '../../../shared/office'
import type { TranscriptItem } from '../../../shared/types'
import { api } from '../api'
import { OfficeSim, type Hit, type Host } from '../office/sim'
import { icon, skin } from '../office/skin'
import { YOU } from '../office/world'
import { loadPixelFont } from '../room/webfont'
import { amountText } from '../room/safe'
import { useApp } from '../state'
import { buildTurns, summarizeTurn, type TurnList } from '../turns'
import { AnimatedNumber } from './AnimatedNumber'
import { Markdown } from './Markdown'
import { HirePanel, JobPanel, oops, PersonPanel, type PersonTab } from './OfficePeople'
import { BoardPanel, BooksPanel, Founding, HandCard, NEWS_ICON, paydayText, ShopPanel, StudioPanel, type Hand, type ShopTab } from './OfficeStudio'
import { Btn, Face, Ico, levelColor, lookOf, nameAndRole, titleOf, useNow } from './OfficeUi'
import '../office/office.css'

type Panel =
  | { kind: 'person'; id: string; tab: PersonTab }
  | { kind: 'job'; id: string; back: Panel | null }
  | { kind: 'shop'; tab: ShopTab }
  | { kind: 'hire' | 'board' | 'books' | 'studio' }

const TITLES = { person: '', job: 'Job', shop: 'Shop', hire: 'Hire somebody', board: 'Job board', books: 'The books', studio: 'Your studio' }
const TOOLS = [['build', 'shop', 'Build'], ['hire', 'hire', 'Hire'], ['jobs', 'board', 'Jobs'], ['books', 'books', 'Books'], ['settings', 'studio', 'Studio']] as const
const NO_ITEMS: TranscriptItem[] = []

export default function OfficeView({ sessionId }: { sessionId: string | null }) {
  const office = useApp((s) => s.office)
  const [font, setFont] = useState(false)
  useEffect(() => { void loadPixelFont().catch(() => {}).then(() => setFont(true)) }, [])
  if (!office || !font) return <div className="office" />
  // A new studio starts from scratch.
  return <Studio key={office.founded} office={office} sessionId={sessionId} />
}

function Studio({ office, sessionId }: { office: OfficeState; sessionId: string | null }) {
  const live = useApp((s) => s.officeLive)
  const wrap = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [sim, setSim] = useState<OfficeSim | null>(null)
  const [size, setSize] = useState({ w: 0, h: 0, dpr: window.devicePixelRatio || 1 })
  const [doing, setDoing] = useState<Record<string, string>>({})
  const [tip, setTip] = useState<{ x: number; y: number; title: string; text: string } | null>(null)
  const [zoom, setZoom] = useState({ zoom: 3, min: 1, max: 8 })
  const [panel, setPanel] = useState<Panel | null>(null)
  const [hand, setHand] = useState<Hand | null>(null)
  const [wide, setWide] = useState(false)
  const latest = useRef({ office, live, hand, sim: null as OfficeSim | null })
  latest.current = { office, live, hand, sim }
  const shift = useRef(false)
  const started = office.founded > 0
  const answer = useAnswer(sessionId)

  const person = useCallback((id: string, tab: PersonTab = 'now') => { setHand(null); setPanel({ kind: 'person', id, tab }) }, [])

  useEffect(() => {
    const open = (hit: Hit) => {
      const { office: s, sim: game } = latest.current
      if (!game || !s.founded) return
      const you = game.actors.get(YOU)
      if (hit.kind === 'cat') game.cat.love = game.t + 3.5
      else if (hit.kind === 'papers') person(hit.id, 'thoughts')
      else if (hit.kind === 'car') person(hit.id)
      else if (hit.kind === 'person') {
        if (hit.id === YOU) setPanel({ kind: 'studio' })
        // With the wages in hand, a click on somebody pays them.
        else if (you?.carry !== 'wages' || !s.workers.find((w) => w.id === hit.id)?.owed) person(hit.id)
      } else if (hit.kind === 'item') {
        const p = s.items.find((i) => i.id === hit.id)
        if (p?.item === 'desk') { if (p.worker) person(p.worker); else setPanel({ kind: 'hire' }) }
        else if (p?.item === 'manager') person(MANAGER)
        else if (p?.item === 'board') setPanel({ kind: 'board' })
        else if (p?.item === 'safe' && s.control === 'auto') setPanel({ kind: 'books' })
      }
    }
    const host: Host = {
      open, tip: setTip, doing: setDoing,
      manual: () => { if (latest.current.office.founded) api.office.change({ control: 'manual' }).catch(oops) },
      collect: () => void api.office.collect().catch(oops),
      pay: (id) => void api.office.pay(id).catch(oops),
      bills: () => void api.office.bills().catch(oops),
      did: (id, gives) => void api.office.did(id, gives).catch(() => {}),
      file: (id) => void api.office.papers(id).catch(() => {}),
      place: (x, y) => {
        const h = latest.current.hand
        if (!h) return
        const again = shift.current
        const done = h.id ? api.office.move(h.id, x, y, h.turn, h.tint) : api.office.buy({ item: h.item, x, y, turn: h.turn, tint: h.tint })
        done.then(() => { if (h.id || !again) setHand(null) }).catch(oops)
      },
      lift: (id) => {
        const p = latest.current.office.items.find((i) => i.id === id)
        if (!p) return
        setHand({ id, item: p.item, turn: p.turn, tint: p.tint })
        setPanel({ kind: 'shop', tab: ITEM[p.item].kind })
      },
      zoomed: (z, min, max) => setZoom({ zoom: z, min, max })
    }
    const s = new OfficeSim(canvas.current!, host, window.matchMedia('(prefers-reduced-motion: reduce)').matches, latest.current.office, latest.current.live)
    setSim(s)
    const fit = () => {
      const [w, h, dpr] = [wrap.current!.clientWidth, wrap.current!.clientHeight, window.devicePixelRatio || 1]
      if (!w || !h) return
      setSize({ w, h, dpr })
      s.insets(coveredBy(w, null))
      s.resize(w, h, dpr)
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(wrap.current!)
    window.addEventListener('resize', fit)
    // While nobody can see the office, the main process keeps the books alone.
    const seen = () => {
      const on = !document.hidden
      if (on) s.start()
      else s.stop()
      api.office.watch(on).catch(() => {})
    }
    seen()
    document.addEventListener('visibilitychange', seen)
    let turned = 0
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      turned += e.deltaY
      if (Math.abs(turned) < 50) return
      const r = canvas.current!.getBoundingClientRect()
      s.zoomTo(s.zoom - Math.sign(turned), { x: e.clientX - r.left, y: e.clientY - r.top })
      turned = 0
    }
    const c = canvas.current!
    c.addEventListener('wheel', wheel, { passive: false })
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', fit)
      document.removeEventListener('visibilitychange', seen)
      c.removeEventListener('wheel', wheel)
      s.stop()
      api.office.watch(false).catch(() => {})
    }
  }, [person])

  useEffect(() => sim?.update(office, live), [sim, office, live])

  // Panels
  const building = panel?.kind === 'shop'
  const canWiden = panel?.kind === 'person' && panel.tab !== 'about'
  // Wide enough for the desk at twice the size
  const panelWidth = Math.min(size.w, wide && canWiden ? 684 : 392)
  // With little room, the panel makes way for the spot where the furniture should go.
  const placing = !!hand && size.w < 900
  const shown = placing ? null : panel
  useEffect(() => {
    if (sim && size.w) sim.insets(coveredBy(size.w, shown && panelWidth))
  }, [sim, size, !shown, panelWidth])
  useEffect(() => {
    if (!sim) return
    sim.build(building, hand && {
      ...hand,
      problem: (x, y) => cantPlace({ ...hand, x, y }, latest.current.office.items, latest.current.office.tier, hand.id) ?? (!hand.id && latest.current.office.funds < ITEM[hand.item].price ? 'There isn’t enough in the safe.' : null)
    })
  }, [sim, building, hand])
  const who = panel?.kind === 'person' ? panel.id : null
  useEffect(() => { if (who) sim?.show(who) }, [sim, who])
  const close = useCallback(() => { setPanel(null); setHand(null); latest.current.sim?.home() }, [])
  // Somebody who was let go has no panel any more.
  useEffect(() => { if (who && who !== MANAGER && !office.workers.some((w) => w.id === who)) close() }, [who, office.workers, close])

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    shift.current = e.shiftKey
    const typing = (e.target as HTMLElement).closest('input, textarea, select')
    if (e.key === 'Escape') {
      if (hand) setHand(null)
      else if (panel) { close(); canvas.current?.focus() }
      else return
      e.stopPropagation()
      return
    }
    if (typing || e.ctrlKey || e.metaKey || e.altKey) return
    if (hand && e.code === 'KeyR' && ITEM[hand.item].turns) { setHand({ ...hand, turn: (hand.turn + 1) % ITEM[hand.item].turns! }); e.preventDefault(); return }
    if (hand && e.code === 'KeyC' && ITEM[hand.item].tints) { setHand({ ...hand, tint: (hand.tint + 1) % ITEM[hand.item].tints! }); e.preventDefault(); return }
    if (e.target === canvas.current && started && sim?.key(e.code, true)) e.preventDefault()
  }

  const at = (e: { clientX: number; clientY: number }) => { const r = canvas.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] as const }
  const dots = Math.max(1, Math.round(1.75 * size.dpr))
  const px = dots / size.dpr
  const tight = size.w < 620
  const style = { ...skin(), '--px': `${px}px`, '--px2': `${(dots + 1) / size.dpr}px`, '--panel': `${shown ? panelWidth : 0}px`, '--coin': `url(${icon('coin').toDataURL()})` } as CSSProperties

  return (
    <div className={`office ${tight ? 'tight' : size.w < 900 ? 'snug' : ''} ${shown ? 'with-panel' : ''}`} ref={wrap} style={style} onKeyDown={onKeyDown} onKeyUp={(e) => { shift.current = e.shiftKey; sim?.key(e.code, false) }}>
      <canvas
        ref={canvas}
        className="o-world"
        tabIndex={0}
        role="application"
        aria-label={`${office.name || 'Your studio'} from above, in pixel art. Everything in it is also in the lists and panels around it.`}
        onPointerDown={(e) => {
          if (e.button !== 0) return
          e.currentTarget.focus({ preventScroll: true })
          e.currentTarget.setPointerCapture(e.pointerId)
          sim?.pointerDown(...at(e))
        }}
        onPointerMove={(e) => { shift.current = e.shiftKey; sim?.pointerMove(...at(e)) }}
        onPointerUp={(e) => { if (e.button === 0) { shift.current = e.shiftKey; sim?.pointerUp(...at(e)) } }}
        onPointerCancel={() => sim?.pointerLeave()}
        onPointerLeave={() => sim?.pointerLeave()}
        onContextMenu={(e) => { e.preventDefault(); if (hand) setHand(null) }}
        onBlur={() => sim?.letGoKeys()}
      />
      {tip && started && <Tip {...tip} width={size.w} />}
      {!started ? <Founding /> : sim && (
        <>
          <TopBar office={office} sim={sim} zoom={zoom} onBooks={() => setPanel(panel?.kind === 'books' ? null : { kind: 'books' })} />
          <Team office={office} live={live} doing={doing} open={who} onOpen={(id) => (who === id ? close() : person(id))} />
          <NewsFeed office={office} />
          {placing ? <div className="o-bottom"><HandCard state={office} hand={hand} onHand={setHand} /></div> : (!shown || size.w - panelWidth > 290) && (
            <div className="o-bottom">
              {answer.open && <Reply text={answer.text} onClose={() => answer.show(false)} />}
              <nav className="o-tools" aria-label="Studio">
                {TOOLS.map(([name, kind, label]) => (
                  <button
                    key={kind}
                    aria-pressed={panel?.kind === kind}
                    onClick={() => { if (panel?.kind === kind) close(); else { setHand(null); setPanel(kind === 'shop' ? { kind, tab: 'work' } : { kind }) } }}
                  >
                    <Ico name={name} />
                    <span>{label}</span>
                  </button>
                ))}
                {answer.text && (
                  <button aria-pressed={answer.open} title="What Claude said last in this conversation" onClick={() => answer.show(!answer.open)}>
                    <Ico name="chat" />
                    <span>Answer</span>
                  </button>
                )}
              </nav>
            </div>
          )}
          {panel && !placing && (
            <aside className="o-panel" style={{ width: panelWidth }} aria-label={panel.kind === 'person' ? titleOf(panel.id, office) : TITLES[panel.kind]}>
              <header>
                {panel.kind === 'job' && panel.back && <Btn icon="left" aria-label="Back" title="Back" onClick={() => setPanel(panel.back)} />}
                <span className="o-text">{TITLES[panel.kind]}</span>
                {canWiden && !tight && <Btn icon={wide ? 'minus' : 'zoomin'} aria-pressed={wide} aria-label="Larger" title={wide ? 'Smaller' : 'Larger, to read what’s on the monitors'} onClick={() => setWide(!wide)} />}
                <Btn icon="close" aria-label="Close" title="Close (Esc)" onClick={close} />
              </header>
              {panel.kind === 'person' ? (
                <PersonPanel
                  key={panel.id}
                  id={panel.id} tab={panel.tab} state={office} live={live[panel.id] ?? NOBODY} doing={doing[panel.id] ?? ''} sim={sim} width={panelWidth - Math.ceil(14 * px) - 36}
                  onTab={(tab) => setPanel({ ...panel, tab })} onJob={(id) => setPanel({ kind: 'job', id, back: panel })}
                />
              ) : panel.kind === 'job' ? (
                <JobPanel key={panel.id} id={panel.id} state={office} live={live} sim={sim} onPerson={person} />
              ) : panel.kind === 'shop' ? (
                <ShopPanel state={office} tab={panel.tab} hand={hand} onTab={(tab) => setPanel({ kind: 'shop', tab })} onHand={(h) => { setHand(h); canvas.current?.focus({ preventScroll: true }) }} />
              ) : panel.kind === 'hire' ? (
                <HirePanel state={office} onHired={(id) => { close(); useApp.getState().showToast(`${useApp.getState().office?.workers.find((w) => w.id === id)?.name ?? 'Somebody new'} is on the way`, 'info') }} onShop={() => setPanel({ kind: 'shop', tab: 'house' })} />
              ) : panel.kind === 'board' ? (
                <BoardPanel state={office} onJob={(id) => setPanel({ kind: 'job', id, back: panel })} />
              ) : panel.kind === 'books' ? (
                <BooksPanel state={office} onPay={() => { sim.payEveryone(); close() }} />
              ) : (
                <StudioPanel state={office} />
              )}
            </aside>
          )}
        </>
      )}
    </div>
  )
}

/** What the lists and the panel cover, so the office is centred in what's left. */
function coveredBy(w: number, panel: number | null) {
  const right = panel && w - panel > 220 ? panel : 0
  return { left: w < 900 || right ? 66 : 208, right, top: 56, bottom: 66 }
}

function Tip({ x, y, title, text, width }: { x: number; y: number; title: string; text: string; width: number }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current!
    const [w, h] = [el.offsetWidth, el.offsetHeight]
    el.style.left = `${Math.round(Math.max(6, Math.min(width - w - 6, x - w / 2)))}px`
    el.style.top = `${Math.round(y - h - 10 < 4 ? y + 22 : y - h - 10)}px`
  })
  return (
    <div className="o-tip" ref={ref} role="tooltip">
      <b className="o-text">{title}</b>
      {text && <span>{text}</span>}
    </div>
  )
}

/* ---------- On top ---------- */

function TopBar({ office, sim, zoom, onBooks }: { office: OfficeState; sim: OfficeSim; zoom: { zoom: number; min: number; max: number }; onBooks: () => void }) {
  const now = useNow(1000)
  const debt = owed(office)
  const wages = office.workers.reduce((n, w) => n + w.owed, 0)
  const hour = incomeAnHour(office)
  const why = [wages && `${amountText(wages)} in wages`, office.overhead && `${amountText(office.overhead)} for Claude and other chats`, office.rent && `${amountText(office.rent)} in rent`, office.loan && `${amountText(office.loan)} to the bank`].filter(Boolean).join(', ')
  const manual = office.control === 'manual'
  const hint = manual ? hintFor(office, sim, now) : ''
  const setControl = (control: 'auto' | 'manual') => api.office.change({ control }).catch(oops)
  return (
    <div className="o-top">
      <div className="o-sign">
        <b className="o-text">{office.name}</b>
        <span>{office.workers.length} of {BUILDINGS[office.tier].staff} people</span>
      </div>
      <button className="o-money" onClick={onBooks} title="Open the books">
        <span title="Tokens in the safe"><small>Safe</small><b className="o-text coin"><AnimatedNumber value={office.funds} format={amountText} /></b></span>
        <span className="debt" title={why ? `The studio owes ${why}` : 'The studio owes nothing'}><small>Debt</small><b className={`o-text ${debt >= 1000 ? 'o-bad' : ''}`}><AnimatedNumber value={debt} format={amountText} /></b></span>
        <span className="income" title="What your plans bring in"><small>Income</small><b className="o-text">{amountText(hour)}/h</b></span>
        <span className="payday" title="When the bills and wages are due"><small>Payday</small><b className="o-text">{paydayText(office, now)}</b></span>
      </button>
      <div className="o-controls">
        <div className="o-switch" role="group" aria-label="Who moves you">
          <button aria-pressed={!manual} title="Your character looks after things alone" onClick={() => setControl('auto')}>Auto</button>
          <button aria-pressed={manual} title="You walk: WASD or click, E to use things" onClick={() => setControl('manual')}>Manual</button>
        </div>
        <div className="o-zoom" role="group" aria-label="Zoom">
          <Btn look="wood" icon="minus" aria-label="Zoom out" title="Zoom out" disabled={zoom.zoom <= zoom.min} onClick={() => sim.zoomTo(sim.zoom - 1)} />
          <Btn look="wood" icon="fit" aria-label="Show the whole office" title="Show the whole office" onClick={() => sim.fitZoom()} />
          <Btn look="wood" icon="plus" aria-label="Zoom in" title="Zoom in" disabled={zoom.zoom >= zoom.max} onClick={() => sim.zoomTo(sim.zoom + 1)} />
        </div>
      </div>
      {hint && <div className="o-hint" role="status">{hint}</div>}
    </div>
  )
}

/** What the player could do next, when they walk themselves. */
function hintFor(s: OfficeState, sim: OfficeSim, now: number): string {
  const carry = sim.actors.get(YOU)?.carry
  const left = s.workers.filter((w) => w.owed > 0).length
  if (carry === 'sack') return 'Take the sack to the safe'
  if (carry === 'wages') return left ? `Hand out the pay: ${left} to go` : 'Everybody is paid. Put the rest back in the safe'
  if (now >= s.payday.next && owed(s) - s.loan > 1000) return 'Payday! Get the wages out of the safe'
  if (sim.atDoor > 0) return 'Tokens are at the door. Bring them to the safe'
  return ''
}

/* ---------- The team ---------- */

const Team = memo(function Team({ office, live, doing, open, onOpen }: { office: OfficeState; live: Record<string, Live>; doing: Record<string, string>; open: string | null; onOpen: (id: string) => void }) {
  const row = (id: string, name: string, w?: Worker) => {
    const l = live[id] ?? NOBODY
    const home = !l.working && doing[id] === 'At home'
    const now = l.asking ? 'Needs your answer' : l.working ? l.label || 'Working' : doing[id] || 'Taking a break'
    return (
      <li key={id}>
        <button className={home ? 'home' : ''} aria-pressed={open === id} title={`${nameAndRole(id, office)}: ${now}`} onClick={() => onOpen(id)}>
          <Face look={lookOf(id, office)} asleep={home} />
          <i className={`o-dot ${l.asking ? 'asking' : l.working ? 'working' : home ? 'home' : ''}`} />
          <span className="o-who">
            <b className="o-text">{name}</b>
            <span>{now}</span>
            {w && <span className="o-energy" aria-hidden><i style={{ width: `${w.energy}%`, background: levelColor(w.energy, 'good') }} /></span>}
          </span>
        </button>
      </li>
    )
  }
  return (
    <ul className="o-team" aria-label="The team">
      {row(MANAGER, 'Claude')}
      {office.workers.map((w) => row(w.id, w.name, w))}
    </ul>
  )
})

/** What just happened, for a few seconds. */
function NewsFeed({ office }: { office: OfficeState }) {
  const [since] = useState(Date.now)
  const now = useNow(1000)
  const list = office.news.filter((n) => n.at > since && now - n.at < 8000).slice(-3)
  return (
    <ul className="o-news" role="status">
      {list.map((n) => <li key={n.id}><Ico name={NEWS_ICON[n.kind]} scale={0.75} /> <span>{n.text}</span></li>)}
    </ul>
  )
}

/* ---------- What Claude says ---------- */

/** The manager's answer in the open conversation. It shows up by itself when they're through. */
function useAnswer(sessionId: string | null): { text: string; open: boolean; show: (on: boolean) => void } {
  const items = useApp((s) => (sessionId ? s.transcripts[sessionId] : undefined)) ?? NO_ITEMS
  const status = useApp((s) => (sessionId ? s.runtimes[sessionId]?.status : undefined))
  const busy = status === 'starting' || status === 'running' || status === 'waiting'
  const [open, setOpen] = useState(false)
  const was = useRef({ sessionId, busy })
  useEffect(() => {
    if (was.current.sessionId !== sessionId) setOpen(false)
    else if (was.current.busy !== busy) setOpen(!busy)
    was.current = { sessionId, busy }
  }, [sessionId, busy])
  const built = useRef<{ sessionId: string | null; turns: TurnList | null }>({ sessionId, turns: null })
  const text = useMemo(() => {
    if (busy) return ''
    if (built.current.sessionId !== sessionId) built.current = { sessionId, turns: null }
    const last = (built.current.turns = buildTurns(items, built.current.turns)).turns.at(-1)
    if (!last) return ''
    // Only the newest: a turn goes on whenever one of the workers is through.
    return summarizeTurn(last).answer.at(-1) || (status === 'error' ? 'That didn’t work out. The conversation says why.' : '')
  }, [sessionId, items, busy, status])
  return { text, open: open && !!text, show: setOpen }
}

function Reply({ text, onClose }: { text: string; onClose: () => void }) {
  return (
    <section className="o-reply" aria-label="Claude’s answer">
      <Face look={lookOf(MANAGER, { workers: [], you: null! })} scale={1.5} />
      <div className="o-reply-text" tabIndex={0}><Markdown text={text} /></div>
      <div className="o-reply-side">
        <Btn icon="close" aria-label="Close" title="Close" onClick={onClose} />
        <Btn icon="chat" aria-label="Open the conversation" title="Open the conversation" onClick={() => useApp.getState().setView('chat')} />
      </div>
    </section>
  )
}

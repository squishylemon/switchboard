// The office: the studio as a game. The canvas shows the world (office/sim.ts); everything around it
// is made here: money and controls on top, the team on the left, panels on the right.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentType, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { BUILDINGS, cantPlace, helperOf, ITEM, LITTLE, MANAGER, NOBODY, owed, turned, type OfficeState, type RoleId } from '../../../shared/office'
import type { TranscriptItem } from '../../../shared/types'
import { styleOf } from '../../../shared/catalog/search'
import { noRoomFor } from '../../../shared/plot'
import { goWaits } from '../../../shared/staff'
import { api } from '../api'
import { patted } from '../office/pets'
import { OfficeSim, type Hit, type Host } from '../office/sim'
import { RACKS, rackOf } from '../office/rack'
import { icon, skin } from '../office/skin'
import { T, YOU } from '../office/world'
import { loadPixelFont } from '../room/webfont'
import { amountText } from '../room/safe'
import { openProjectOf, useApp, waitsIn } from '../state'
import { buildTurns, summarizeTurn, type TurnList } from '../turns'
import { AnimatedNumber } from './AnimatedNumber'
import { Guard } from './Guard'
import { Markdown } from './Markdown'
import { HirePanel, JobPanel, oops, PersonPanel, type PersonTab } from './OfficePeople'
import { BoardPanel, BooksPanel, Founding, NEWS_ICON, paydayText, StudioPanel } from './OfficeStudio'
import { bought, HandCard, ShopPanel, shopTab, type Hand, type ShopTab } from './OfficeCatalog'
import { HelperPanel } from './OfficeHelper'
import { Team, useTeamView, type Mate } from './OfficeTeam'
import { Btn, Face, Ico, lookOf, nameAndRole, titleOf, useNow } from './OfficeUi'
import { useHome } from './modal'
import { waitsUntil } from './Continuing'
import { isQuestion, useOfficeDesk, useWaiting } from './answering'
import { askerOf, CallSign, Computer, type Program } from './OfficeComputer'
import { useRule } from './rackDevices'
import { EXTRAS, OfficeContext, RACK, type Extra, type ExtraProps } from './officePanels'
import '../office/office.css'

type Panel =
  | { kind: 'person'; id: string; tab: PersonTab }
  | { kind: 'job'; id: string; back: Panel | null }
  | { kind: 'shop'; tab: ShopTab }
  | { kind: 'hire'; role?: RoleId }
  /** `pc`: the jobs on the player's computer, not the board on the wall. */
  | { kind: 'board'; pc?: true }
  | { kind: 'books' | 'studio' }
  | Extra

/** The program that shows it on the player's computer. Null for its desktop, undefined for what isn't on there. */
const programOf = (p: Panel | null): Program | null | undefined =>
  !p ? undefined : p.kind === 'job' ? programOf(p.back) : p.kind === 'board' ? (p.pc ? 'board' : undefined) : p.kind === 'desktop' ? null : p.kind === 'repo' || p.kind === 'teams' || p.kind === 'requests' || p.kind === 'studio' ? p.kind : undefined
const openProgram = (p: Program): Panel => (p === 'board' ? { kind: p, pc: true } : p === 'teams' || p === 'requests' ? { kind: p, id: '' } : { kind: p })

/** How wide a panel is, and what it always leaves of the office. */
const PANEL = 392
const LEAVES = 80
/** Wide enough for the desk at twice the size. "Larger" goes here first, then as far as there's room. */
const LARGE = 684
const WIDTH_KEY = 'office-panel-width'
const storedWidth = (): number => { const n = Number(localStorage.getItem(WIDTH_KEY)); return n >= PANEL && n < 10_000 ? n : PANEL }

const TITLES = { person: '', job: 'Job', shop: 'Shop', hire: 'Hire somebody', board: 'Job board', books: 'The books', studio: 'Your studio', desktop: EXTRAS.desktop.title, requests: EXTRAS.requests.title, teams: EXTRAS.teams.title, network: EXTRAS.network.title, repo: EXTRAS.repo.title, portfolio: EXTRAS.portfolio.title, presents: EXTRAS.presents.title, notes: EXTRAS.notes.title }
const TOOLS = [['build', 'shop', 'Build'], ['hire', 'hire', 'Hire'], ['jobs', 'board', 'Jobs'], ['books', 'books', 'Books'], ['papers', 'repo', 'Files'], ['talk', 'teams', 'Chat'], ['settings', 'studio', 'Studio']] as const
const NO_ITEMS: TranscriptItem[] = []

export default function OfficeView({ sessionId }: { sessionId: string | null }) {
  const office = useApp((s) => s.office)
  const [font, setFont] = useState(false)
  useEffect(() => { void loadPixelFont().catch(() => {}).then(() => setFont(true)) }, [])
  if (!office || !font) return <div className="office" />
  // A new studio starts from scratch.
  return <Studio key={`${office.id} ${office.founded}`} office={office} sessionId={sessionId} />
}

function Studio({ office, sessionId }: { office: OfficeState; sessionId: string | null }) {
  const live = useApp((s) => s.officeLive)
  // Marketing and Support work for the project of what's open.
  const project = useApp(openProjectOf)
  const waits = useApp((s) => { const w = waitsIn(project ? s.outreach[project] : undefined); return w.drafts + w.reports })
  const wrap = useRef<HTMLDivElement>(null)
  /** The row at the bottom takes two rows next to an open panel when there's little room; the team's list ends above it. */
  const tools = useCallback((nav: HTMLElement | null) => {
    if (!nav) return
    const ro = new ResizeObserver(() => wrap.current?.style.setProperty('--tools', `${nav.offsetHeight}px`))
    ro.observe(nav)
    return () => ro.disconnect()
  }, [])
  const canvas = useRef<HTMLCanvasElement>(null)
  const [sim, setSim] = useState<OfficeSim | null>(null)
  const [size, setSize] = useState({ w: 0, h: 0, dpr: window.devicePixelRatio || 1 })
  const [doing, setDoing] = useState<Record<string, string>>({})
  const [tip, setTip] = useState<{ x: number; y: number; title: string; text: string } | null>(null)
  const [zoom, setZoom] = useState({ zoom: 3, min: 1, max: 8 })
  const [panel, setPanel] = useState<Panel | null>(null)
  const [hand, setHand] = useState<Hand | null>(null)
  /** What the player chose. How wide it is depends on the room as well. */
  const [chosen, setChosen] = useState(storedWidth)
  /** The width before "Larger". */
  const [before, setBefore] = useState<number | null>(null)
  const setWidth = useCallback((n: number, keep = true) => { setChosen(n); if (keep) localStorage.setItem(WIDTH_KEY, String(Math.round(n))) }, [])
  const mineKey = [...new Set([...(sessionId ? [sessionId] : []), ...office.sessions])].join('\n')
  /** The conversations whose questions and requests come to this office. */
  const mine = useMemo(() => mineKey.split('\n').filter(Boolean), [mineKey])
  const waiting = useWaiting(mine)
  const requests = useMemo(() => waiting.filter((r) => !isQuestion(r)), [waiting])
  const latest = useRef({ office, live, hand, panel, waiting, sim: null as OfficeSim | null })
  latest.current = { office, live, hand, panel, waiting, sim }
  const shift = useRef(false)
  /** How much of the left side the team takes. */
  const covers = useRef(228)
  /** What the zoom was last measured with. */
  const measured = useRef(228)
  // The keyboard goes along into a panel, from page to page, and back to the button that opened it.
  const side = useRef<HTMLElement>(null)
  const from = useRef('')
  useHome(wrap, () => side.current ?? [...(wrap.current?.querySelectorAll<HTMLElement>('.o-tools button, .o-team [data-who]') ?? [])].find((b) => (b.dataset.who ?? b.title) === from.current) ?? canvas.current)
  const started = office.founded > 0
  useRule(office.id)
  const answer = useAnswer(sessionId)

  const person = useCallback((id: string, tab: PersonTab = 'now') => { setHand(null); setPanel({ kind: 'person', id, tab }) }, [])
  /** One of officePanels.ts, or what comes closest while it isn't there yet. */
  const openExtra = useCallback((p: Extra) => {
    if (EXTRAS[p.kind].view) { setHand(null); setPanel(p) }
    else if (p.kind === 'network') { if (p.id === YOU || p.id === RACK) setPanel({ kind: 'studio' }); else if (p.id) person(p.id) }
    else if (p.kind === 'portfolio') person(p.id, 'jobs')
    else if (p.kind === 'repo') { setHand(null); setPanel({ kind: 'board' }) }
  }, [person])
  /** What was open when the player went to answer a request; it comes back afterwards. */
  const earlier = useRef<Panel | null>(null)
  const openRequest = useCallback((id: string) => {
    const now = latest.current.panel
    if (now?.kind !== 'requests') earlier.current = now
    openExtra({ kind: 'requests', id })
  }, [openExtra])
  /** The player's computer: with what waits there, or its desktop. */
  const openComputer = useCallback(() => {
    const first = latest.current.waiting[0]
    if (first && isQuestion(first)) openExtra({ kind: 'teams', id: first.requestId })
    else if (first) openRequest(first.requestId)
    else openExtra({ kind: 'desktop' })
  }, [openExtra, openRequest])
  const reach = useMemo(() => ({ sim, open: openExtra }), [sim, openExtra])

  useEffect(() => {
    const open = (hit: Hit) => {
      const { office: s, sim: game } = latest.current
      if (!game || !s.founded) return
      const you = game.actors.get(YOU)
      game.picked = null
      if (hit.kind === 'pet') patted(game, hit.id, YOU)
      else if (hit.kind === 'papers') person(hit.id, 'thoughts')
      else if (hit.kind === 'car') person(hit.id)
      else if (hit.kind === 'tree') openExtra({ kind: 'presents' })
      // It stays lit until the panel closes.
      else if (hit.kind === 'cable') { game.picked = hit.id; if (hit.id) openExtra({ kind: 'network', id: hit.id }) }
      else if (hit.kind === 'person') {
        if (hit.id === YOU) setPanel({ kind: 'studio' })
        // With the wages in hand, a click on somebody pays them.
        else if (you?.carry !== 'wages' || !s.workers.find((w) => w.id === hit.id)?.owed) person(hit.id)
      } else if (hit.kind === 'item') {
        const p = s.items.find((i) => i.id === hit.id)
        if (p?.item === 'desk') { if (p.worker === YOU) openComputer(); else if (p.worker) person(p.worker); else setPanel({ kind: 'hire' }) }
        else if (p?.item === 'manager') person(MANAGER)
        else if (p?.item === 'board') setPanel({ kind: 'board' })
        else if (p?.item === 'cabinet') openExtra({ kind: 'notes' })
        else if (p?.item === 'network') openExtra({ kind: 'network', id: RACK })
        else if (p?.item === 'safe' && s.control === 'auto') setPanel({ kind: 'books' })
      }
    }
    const host: Host = {
      open, tip: setTip, doing: setDoing,
      manual: () => { if (latest.current.office.founded) api.office.change(office.id, { control: 'manual' }).catch(oops) },
      collect: () => void api.office.collect(office.id).catch(oops),
      pay: (id) => void api.office.pay(office.id, id).catch(oops),
      bills: () => void api.office.bills(office.id).catch(oops),
      did: (id, gives) => void api.office.did(office.id, id, gives).catch(() => {}),
      file: (id) => void api.office.papers(office.id, id).catch(() => {}),
      tidy: () => void api.office.tidyDrawer(office.id).catch(() => {}),
      pat: (id, who) => void api.office.pat(office.id, id, who).catch(() => {}),
      wire: (what) => void api.office.wire(office.id, what).catch(() => {}),
      computer: (id) => {
        const { panel: now, waiting: all } = latest.current
        const it = all.find((r) => r.requestId === id)
        // Whoever has it open already sees it come in, and nobody is torn away from another answer.
        if (!it || now?.kind === 'requests') return
        if (isQuestion(it)) { if (now?.kind !== 'teams') openExtra({ kind: 'teams', id }) }
        // Requests come often. They don't push away what the player is reading: the sign is there.
        else if (!now || now.kind === 'desktop') openRequest(id)
      },
      talked: (a, b, o) => void api.office.talked(office.id, a, b, o).catch(() => {}),
      place: (x, y) => {
        const h = latest.current.hand
        if (!h) return
        const again = shift.current
        const was = h.id && latest.current.office.items.find((i) => i.id === h.id)
        // In another style it's paid first. Without enough in the safe it stays where it was.
        const styled = was && was.item !== h.item ? api.office.restyle(office.id, was.id, styleOf(h.item)) : Promise.resolve()
        const done = h.id ? styled.then(() => api.office.move(office.id, h.id!, x, y, h.turn, h.tint)) : api.office.buy(office.id, { item: h.item, x, y, turn: h.turn, tint: h.tint })
        done.then(() => { if (!h.id) bought(office.id, h); if (h.id || !again) setHand(null) }).catch(oops)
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
      // It can still be told about a new size right after the office has closed.
      if (!wrap.current) return
      const [w, h, dpr] = [wrap.current.clientWidth, wrap.current.clientHeight, window.devicePixelRatio || 1]
      if (!w || !h) return
      setSize({ w, h, dpr })
      measured.current = covers.current
      s.insets(coveredBy(w, null, covers.current))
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
      api.office.watch(office.id, on).catch(() => {})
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
      api.office.watch(office.id, false).catch(() => {})
    }
  }, [person, openExtra, openRequest, openComputer, office.id])

  useEffect(() => sim?.update(office, live), [sim, office, live])

  const grown = useGrowth(office, sim)

  // A question or a request from Claude, or from one of the workers: the character is told, and goes to the computer.
  const question = waiting.find(isQuestion) ?? null
  const first = waiting[0]
  useEffect(() => {
    sim?.ask(first ? { id: first.requestId, from: askerOf(first, latest.current.office), what: isQuestion(first) ? 'question' : 'request' } : null)
  }, [sim, first?.requestId])
  // From here on, requests are answered in the office and not on their card. Without it (still loading, not founded, broken) the card is back.
  const ready = !!sim && started
  useLayoutEffect(() => { useOfficeDesk.setState({ sessions: ready ? mine : null }) }, [ready, mine])
  useLayoutEffect(() => () => useOfficeDesk.setState({ sessions: null }), [])

  // Everybody is through or stopped, and a limit has to reset before Claude goes on.
  const limit = useApp((s) => {
    const mine = Object.values(s.runtimes).filter((r) => r.sessionId === sessionId || office.sessions.includes(r.sessionId))
    if (mine.some((r) => ['starting', 'running', 'waiting'].includes(r.status))) return ''
    const next = mine.flatMap((r) => r.continuing ?? []).sort((a, b) => a.at - b.at)[0]
    return next ? waitsUntil(next) : ''
  })

  // Somebody for Marketing & support is wanted. A studio that isn't open yet comes first.
  const hiring = useApp((s) => s.hiring)
  useEffect(() => {
    if (!hiring || !started) return
    useApp.setState({ hiring: null })
    setHand(null)
    setPanel({ kind: 'hire', role: hiring })
  }, [hiring, started])

  // Panels
  const building = panel?.kind === 'shop'
  const extra = panel && panel.kind in EXTRAS ? (panel as Extra) : null
  const least = Math.min(size.w, PANEL)
  const most = Math.max(least, Math.min(size.w, LARGE), size.w - LEAVES)
  const panelWidth = Math.max(least, Math.min(most, chosen))
  const larger = before !== null || (panelWidth >= most - 8 && most > least)
  const enlarge = () => {
    if (larger) { setWidth(before ?? PANEL); setBefore(null); return }
    setBefore(panelWidth)
    setWidth(panelWidth < LARGE - 24 ? Math.min(most, LARGE) : most)
  }
  const program = programOf(panel)
  // With little room, the panel makes way for the spot where the furniture should go.
  const placing = !!hand && (size.w < 900 || size.w - panelWidth < 500)
  const shown = placing ? null : panel
  const team = useTeamView(size.w - (shown ? panelWidth : 0), size.h, office.workers.length)
  covers.current = team.covers
  // How much the team covers follows from the size, so a new size is first measured with the old answer. Folding the list doesn't zoom.
  useLayoutEffect(() => {
    if (!sim || !size.w || measured.current === team.covers) return
    measured.current = team.covers
    sim.insets(coveredBy(size.w, null, team.covers))
    sim.resize(size.w, size.h, size.dpr)
  }, [sim, size])
  /** Whether there's room for the row of tools beside the panel. */
  const beside = !shown || size.w - panelWidth > 290
  useEffect(() => {
    if (sim && size.w) sim.insets(coveredBy(size.w, shown && panelWidth, team.covers))
  }, [sim, size, !shown, panelWidth, team.covers])
  useEffect(() => {
    if (!sim) return
    sim.build(building, hand && {
      ...hand,
      problem: (x, y) => cantPlace({ ...hand, x, y }, latest.current.office.items, latest.current.office.tier, hand.id, latest.current.office.lot?.level) ?? (hand.id ? null : noRoomFor(hand.item, latest.current.office.items, latest.current.office.tier, latest.current.office.lot)) ?? (!hand.id && latest.current.office.funds < ITEM[hand.item].price ? 'There isn’t enough in the safe.' : null)
    })
  }, [sim, building, hand])
  const who = panel?.kind === 'person' ? panel.id : null
  useEffect(() => { if (who) sim?.show(who) }, [sim, who])
  const close = useCallback(() => { setPanel(null); setHand(null); if (latest.current.sim) latest.current.sim.picked = null; latest.current.sim?.home() }, [])
  // Nor does a question that has its answer.
  // With '' the player opened the computer to have a look, and it stays.
  useEffect(() => {
    if (panel?.kind !== 'teams' || !panel.id || panel.id === question?.requestId) return
    if (document.activeElement?.closest('.o-panel')) canvas.current?.focus({ preventScroll: true })
    close()
  }, [panel, question?.requestId, close])
  // Nor does the last request: a moment later, what was there before is back. The next one may come right away.
  useEffect(() => {
    if (panel?.kind !== 'requests' || !panel.id || requests.length) return
    const t = setTimeout(() => {
      const back = earlier.current
      earlier.current = null
      if (back) { setPanel(back); return }
      if (document.activeElement?.closest('.o-panel')) canvas.current?.focus({ preventScroll: true })
      close()
    }, 1800)
    return () => clearTimeout(t)
  }, [panel, requests.length, close])
  const helper = helperOf(office)
  const helpers = useMemo<Mate[]>(() => helper ? [{ id: helper.id, name: helper.name, title: nameAndRole(helper.id, office), look: helper.look, state: 'free', home: doing[helper.id] === 'At home', now: doing[helper.id] || 'At home' }] : [], [helper, office, doing])
  // Somebody who was let go has no panel any more.
  useEffect(() => { if (who && who !== MANAGER && who !== helper?.id && !office.workers.some((w) => w.id === who)) close() }, [who, helper?.id, office.workers, close])

  /** What's in hand, to the left (-1) or to the right. */
  const turn = (by: 1 | -1) => {
    if (!hand) return
    const it = ITEM[hand.item]
    if (it.turns) { setHand({ ...hand, turn: turned(hand.item, hand.turn, by) }); return }
    const text = `The ${it.name.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())} can’t be turned.`
    if (!sim?.hint(text)) useApp.getState().showToast(text, 'info')
  }
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    shift.current = e.shiftKey
    const typing = (e.target as HTMLElement).closest('input, textarea, select')
    if (e.key === 'Escape') {
      if (hand) setHand(null)
      else if (panel) close()
      else return
      e.stopPropagation()
      return
    }
    if (typing) return
    // By what's written on the key, wherever it is. On some keyboards that takes AltGr, which counts as Ctrl and Alt.
    const by = e.key === '<' || e.key === ',' ? -1 : e.key === '>' || e.key === '.' ? 1 : 0
    if (hand && by && ((!e.ctrlKey && !e.altKey) || e.getModifierState('AltGraph')) && !e.metaKey) { turn(by); e.preventDefault(); return }
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (hand && e.code === 'KeyR') { turn(1); e.preventDefault(); return }
    if (hand && e.code === 'KeyC' && ITEM[hand.item].tints) { setHand({ ...hand, tint: (hand.tint + 1) % ITEM[hand.item].tints! }); e.preventDefault(); return }
    if (e.target === canvas.current && started && sim?.key(e.code, true)) e.preventDefault()
  }

  const at = (e: { clientX: number; clientY: number }) => { const r = canvas.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] as const }
  const dots = Math.max(1, Math.round(1.75 * size.dpr))
  const px = dots / size.dpr
  const tight = size.w < 620
  const style = { ...skin(), '--px': `${px}px`, '--px2': `${(dots + 1) / size.dpr}px`, '--panel': `${shown ? panelWidth : 0}px`, '--team': `${team.covers}px`, '--coin': `url(${icon('coin').toDataURL()})` } as CSSProperties

  const sign = requests.length > 0 && panel?.kind !== 'requests' && <CallSign state={office} requests={requests} onOpen={() => openRequest(requests[0].requestId)} />

  return (
    <OfficeContext.Provider value={reach}>
    <div className={`office ${tight ? 'tight' : size.w < 900 ? 'snug' : ''} ${shown ? 'with-panel' : ''}`} ref={wrap} style={style} onKeyDown={onKeyDown} onKeyUp={(e) => { shift.current = e.shiftKey; sim?.key(e.code, false) }} onFocus={(e) => { if (!side.current?.contains(e.target)) from.current = e.target.dataset.who ?? e.target.title }}>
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
      {!started ? <Founding office={office.id} /> : sim && (
        <>
          <TopBar office={office} sim={sim} zoom={zoom} onBooks={() => setPanel(panel?.kind === 'books' ? null : { kind: 'books' })} />
          <Team office={office} live={live} doing={doing} limit={limit} open={who} view={team} helpers={helpers} height={size.h} onOpen={(id) => (who === id ? close() : person(id))} />
          <NewsFeed office={office} grown={grown} />
          {placing ? <div className="o-bottom">{sign}<HandCard state={office} hand={hand} onHand={setHand} /></div> : beside && (
            <div className="o-bottom">
              {sign}
              {answer.open && <Reply text={answer.text} onClose={() => answer.show(false)} />}
              <nav className="o-tools" aria-label="Studio" ref={tools}>
                {TOOLS.map(([name, kind, label]) => (
                  <button
                    key={kind}
                    title={label}
                    aria-pressed={panel?.kind === kind}
                    onClick={() => { if (panel?.kind === kind) close(); else { setHand(null); setPanel(kind === 'shop' ? { kind, tab: shopTab() } : kind === 'hire' || kind === 'books' ? { kind } : openProgram(kind)) } }}
                  >
                    <Ico name={name} />
                    <span>{label}</span>
                    {kind === 'teams' && question && <i className="o-dot asking" role="img" aria-label="A question waits" />}
                    {kind === 'hire' && office.staff.hire && !office.staff.hire.wait && <i className="o-dot" role="img" aria-label="A suggestion" />}
                    {kind === 'studio' && goWaits(office) && <i className="o-dot" role="img" aria-label="Something about the staff" />}
                  </button>
                ))}
                {project && (
                  <button title={waits ? `Marketing & support: ${waits} waiting for you` : 'Marketing & support: posts, comments and channels'} onClick={() => useApp.getState().openOutreach(project)}>
                    <Ico name="horn" />
                    <span>Posts</span>
                    {waits > 0 && <i className="o-dot asking" role="img" aria-label={`${waits} waiting for you`} />}
                  </button>
                )}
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
            <aside className="o-panel" ref={side} tabIndex={-1} style={{ width: panelWidth }} aria-label={panel.kind === 'person' ? titleOf(panel.id, office) : TITLES[panel.kind]}>
              {most > least && <Grip width={panelWidth} least={least} most={most} onWidth={(n, done) => { setBefore(null); setWidth(n, done) }} />}
              <header>
                {panel.kind === 'job' && panel.back && <Btn icon="left" aria-label="Back" title="Back" onClick={() => setPanel(panel.back)} />}
                {program && !(panel.kind === 'job' && panel.back) && <Btn icon="left" aria-label="Back to the desktop" title="Back to the desktop" onClick={() => setPanel({ kind: 'desktop' })} />}
                <span className="o-text">{TITLES[panel.kind]}</span>
                {panel.kind === 'studio' && <Btn onClick={() => openExtra({ kind: 'network', id: RACK })}>Network rack</Btn>}
                {!tight && most > least && <Btn icon={larger ? 'minus' : 'zoomin'} aria-pressed={larger} aria-label="Larger" title={larger ? 'Smaller' : 'Larger. You can also drag the panel’s left edge'} onClick={enlarge} />}
                <Btn icon="close" aria-label="Close" title="Close (Esc)" onClick={close} />
              </header>
              <OnComputer on={program} state={office} sim={sim} waiting={waiting} onOpen={(p) => setPanel(p === undefined ? { kind: 'desktop' } : openProgram(p))}>
              <Guard key={panelKey(panel)} on={panel} fallback={(again) => <p className="o-scroll o-broken" role="status"><span>This page can’t be shown right now.</span> <Btn onClick={again}>Try again</Btn></p>}>
              {panel.kind === 'person' && helper?.id === panel.id ? (
                <HelperPanel h={helper} state={office} doing={doing[helper.id] ?? ''} />
              ) : panel.kind === 'person' ? (
                <PersonPanel
                  key={panel.id}
                  id={panel.id} tab={panel.tab} state={office} live={live[panel.id] ?? NOBODY} doing={doing[panel.id] ?? ''} sim={sim} width={panelWidth - Math.ceil(14 * px) - 36}
                  onTab={(tab) => setPanel({ ...panel, tab })} onJob={(id) => setPanel({ kind: 'job', id, back: panel })}
                />
              ) : panel.kind === 'job' ? (
                <JobPanel key={panel.id} id={panel.id} state={office} live={live} sim={sim} onPerson={person} />
              ) : panel.kind === 'shop' ? (
                <ShopPanel state={office} tab={panel.tab} hand={hand} onTab={(tab) => setPanel({ kind: 'shop', tab })} onHand={setHand} />
              ) : panel.kind === 'hire' ? (
                <HirePanel key={panel.role} state={office} first={panel.role} onHired={(id) => { close(); useApp.getState().showToast(`${useApp.getState().office?.workers.find((w) => w.id === id)?.name ?? 'Somebody new'} is on the way`, 'info') }} onShop={() => setPanel({ kind: 'shop', tab: 'house' })} />
              ) : panel.kind === 'board' ? (
                <BoardPanel state={office} onJob={(id) => setPanel({ kind: 'job', id, back: panel })} />
              ) : panel.kind === 'books' ? (
                <BooksPanel state={office} onPay={() => { sim.payEveryone(); close() }} />
              ) : extra ? (
                <ExtraPanel panel={extra} state={office} live={live} sim={sim} width={panelWidth - Math.ceil(14 * px) - 36} waiting={waiting} onProgram={(p) => setPanel(openProgram(p))} onOpen={openExtra} onPerson={person} onJob={(id) => setPanel({ kind: 'job', id, back: panel })} onClose={close} />
              ) : (
                <StudioPanel state={office} />
              )}
              </Guard>
              </OnComputer>
              {!beside && panel.kind !== 'requests' && sign}
            </aside>
          )}
        </>
      )}
    </div>
    </OfficeContext.Provider>
  )
}

/** Around what's on the player's computer: the monitor with its taskbar. */
function OnComputer({ on, onOpen, children, ...rest }: { on: Program | null | undefined; state: OfficeState; sim: OfficeSim; waiting: ExtraProps<'desktop'>['waiting']; /** Without a program: the desktop. */ onOpen: (p?: Program) => void; children: ReactNode }) {
  return on === undefined ? <>{children}</> : <Computer on={on} onProgram={onOpen} onDesktop={() => onOpen()} {...rest}>{children}</Computer>
}

/** The panel's left edge: dragging it, or the arrow keys, make the panel wider. */
function Grip({ width, least, most, onWidth }: { width: number; least: number; most: number; onWidth: (n: number, done: boolean) => void }) {
  const [drag, setDrag] = useState<{ x: number; width: number } | null>(null)
  /** Where the pointer has taken it. */
  const to = useRef(width)
  const fit = (n: number) => Math.round(Math.max(least, Math.min(most, n)))
  return (
    <div
      className={`o-grip ${drag ? 'on' : ''}`} role="separator" tabIndex={0} aria-orientation="vertical" aria-label="Width of the panel" aria-valuenow={Math.round(width)} aria-valuemin={Math.round(least)} aria-valuemax={Math.round(most)}
      title="Drag to change the width. Double-click for the normal width"
      onPointerDown={(e) => { if (e.button !== 0) return; e.currentTarget.setPointerCapture(e.pointerId); to.current = width; setDrag({ x: e.clientX, width }) }}
      onPointerMove={(e) => { if (!drag) return; to.current = fit(drag.width + drag.x - e.clientX); if (to.current !== width) onWidth(to.current, false) }}
      onLostPointerCapture={() => { if (drag && to.current !== drag.width) onWidth(to.current, true); setDrag(null) }}
      onDoubleClick={() => onWidth(PANEL, true)}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 160 : 32
        const next = { ArrowLeft: width + step, ArrowRight: width - step, Home: least, End: most }[e.key]
        if (next === undefined || e.ctrlKey || e.altKey || e.metaKey) return
        e.preventDefault()
        onWidth(fit(next), true)
      }}
    />
  )
}

/** Another page in the panel gets a new guard. Not another tab, so that somebody's page stays as it is. */
const panelKey = (p: Panel): string => `${p.kind} ${'id' in p ? p.id : ''}`

function ExtraPanel(p: ExtraProps<Extra['kind']>) {
  // Which props it takes follows from the kind, which TypeScript can't tell from a list.
  const View = EXTRAS[p.panel.kind].view as ComponentType<typeof p> | null
  return View && <View key={JSON.stringify(p.panel)} {...p} />
}

/** What the lists and the panel cover, so the office is centred in what's left. */
function coveredBy(w: number, panel: number | null, left: number) {
  const right = panel && w - panel > 220 ? panel : 0
  return { left, right, top: 56, bottom: 66 }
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
  const why = [wages && `${amountText(wages)} in wages`, office.manager.owed && `${amountText(office.manager.owed)} to Claude`, office.rent && `${amountText(office.rent)} in rent`, office.loan && `${amountText(office.loan)} to the bank`].filter(Boolean).join(', ')
  const manual = office.control === 'manual'
  const hint = manual ? hintFor(office, sim, now) : ''
  const setControl = (control: 'auto' | 'manual') => api.office.change(office.id, { control }).catch(oops)
  return (
    <div className="o-top">
      <div className="o-sign">
        <b className="o-text">{office.name}</b>
        <span>{office.workers.length} of {BUILDINGS[office.tier].staff} people</span>
      </div>
      <button className="o-money" onClick={onBooks} title="Open the books">
        <span title="Tokens in the safe"><small>Safe</small><b className="o-text coin"><AnimatedNumber value={office.funds} format={amountText} /></b></span>
        <span className="debt" title={why ? `The studio owes ${why}` : 'The studio owes nothing'}><small>Debt</small><b className={`o-text ${debt >= 1000 ? 'o-bad' : ''}`}><AnimatedNumber value={debt} format={amountText} /></b></span>
        <span className="income" title="Tokens used since the last delivery. They come in on payday"><small>Income</small><b className="o-text">{amountText(office.earned)}</b></span>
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
  if (now >= s.payday.next && owed(s) - s.loan >= LITTLE) return 'Payday! Get the wages out of the safe'
  if (sim.atDoor > 0) return 'Tokens are at the door. Bring them to the safe'
  return ''
}

/* ---------- News ---------- */

/** With enough desks connected, the network rack is larger from one moment to the next. That's worth a line, and a few stars. */
function useGrowth(office: OfficeState, sim: OfficeSim | null): { at: number; text: string } | null {
  const step = rackOf(office)
  const was = useRef(step)
  const [grown, setGrown] = useState<{ at: number; text: string } | null>(null)
  useEffect(() => {
    const before = was.current
    was.current = step
    if (step <= before) return
    setGrown({ at: Date.now(), text: RACKS[step].grown })
    const p = office.items.find((i) => i.item === 'network')
    if (p) sim?.puff({ x: p.x * T + 8, y: p.y * T + 8 }, 'star', 7)
  }, [step, sim])
  return grown
}

/** What just happened, for a few seconds. */
function NewsFeed({ office, grown }: { office: OfficeState; grown: { at: number; text: string } | null }) {
  const [since] = useState(Date.now)
  const now = useNow(1000)
  const list = office.news.filter((n) => n.at > since && now - n.at < 8000).slice(-3)
  const rack = grown && now - grown.at < 8000 ? grown : null
  return (
    <ul className="o-news" role="status">
      {list.map((n) => <li key={n.id}><Ico name={NEWS_ICON[n.kind]} scale={0.75} /> <span>{n.text}</span></li>)}
      {rack && <li key={rack.at}><Ico name="build" scale={0.75} /> <span>{rack.text}</span></li>}
    </ul>
  )
}

/* ---------- What Claude says ---------- */

/** The manager's answer in the open conversation. It shows up by itself when they're through. */
function useAnswer(sessionId: string | null): { text: string; open: boolean; show: (on: boolean) => void } {
  const items = useApp((s) => (sessionId ? s.transcripts[sessionId] : undefined)) ?? NO_ITEMS
  const status = useApp((s) => (sessionId ? s.runtimes[sessionId]?.status : undefined))
  const limited = useApp((s) => !!sessionId && !!s.runtimes[sessionId]?.continuing)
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
    return summarizeTurn(last).answer.at(-1) || (status === 'error' && !limited ? 'That didn’t work out. The conversation says why.' : '')
  }, [sessionId, items, busy, status, limited])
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

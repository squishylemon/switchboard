// The team on the left of the office: who waits for an answer, who works on what, and who is free.
// A small team is one list that never changes its order. A larger one is in groups, and with little
// room (or when the player folds it) only the faces are left.
import { memo, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { MANAGER, NOBODY, type Live, type LookSpec, type OfficeState } from '../../../shared/office'
import { birthdayToday } from '../office/days'
import { useFormats } from '../state'
import type { IconName } from '../office/skin'
import { Btn, Face, Ico, levelColor, lookOf, nameAndRole } from './OfficeUi'

/** Up to this many, everybody has their fixed place in one list. */
const FEW = 6
const LIST = 212
const FOLD_KEY = 'office-team-folded'
/** Starting shows at once, finishing takes a moment: often the next job is already on its way. */
const SOON = 700
const LATER = 5000

type State = 'asking' | 'working' | 'free'
/** One person in the list. `mood`: a small sign on the corner of the picture, for what's worth knowing. */
export interface Mate { id: string; name: string; title: string; look: LookSpec; state: State; home?: boolean; job?: string; now: string; energy?: number; mood?: IconName }

/** The panels' pixel in screen pixels, and the scale that shows a picture about half as large, still in whole ones. */
const dots = (): number => Math.max(1, Math.round(1.75 * (window.devicePixelRatio || 1)))
const half = (): number => Math.round(dots() / 2) / dots()

/** List or faces, and how much of the office's left side that takes. `width`: what the open panel leaves. */
export function useTeamView(width: number, height: number, workers: number) {
  const [folded, setFolded] = useState(() => localStorage.getItem(FOLD_KEY) === '1')
  const [peek, setPeek] = useState(false)
  const roomy = width >= 760
  const list = roomy ? !folded : peek
  useEffect(() => { if (roomy) setPeek(false) }, [roomy])
  const px = dots() / (window.devicePixelRatio || 1)
  const face = 26 * half() * px + 8
  // Two columns of faces, or three when a large team wouldn't fit, whoever is in which group.
  const columns = workers <= FEW ? 1 : (Math.ceil(workers / 2) + 3) * face + 200 <= height ? 2 : 3
  const rail = Math.ceil(Math.max(columns * face, 17 * px) + 6 * px + 4)
  return {
    list, rail, columns, over: list && !roomy,
    /** Up to where the team covers the office. The list over the faces doesn't push anything away. */
    covers: (list && roomy ? LIST : rail) + 16,
    set: (on: boolean) => { if (!roomy) setPeek(on); else { setFolded(!on); localStorage.setItem(FOLD_KEY, on ? '0' : '1') } }
  }
}
export type TeamView = ReturnType<typeof useTeamView>

/**
 * Which group everybody is shown in. It follows what they do a moment later, all changes at once,
 * and not while the mouse is over the list: nobody slips away from under a click.
 */
function useGroups(mates: Mate[], held: boolean): (m: Mate) => State {
  const [shown, setShown] = useState<Record<string, State>>(() => Object.fromEntries(mates.map((m) => [m.id, m.state])))
  const latest = useRef(mates)
  latest.current = mates
  const key = mates.map((m) => `${m.id} ${m.state}`).join('\n')
  useEffect(() => {
    if (held) return
    const moved = latest.current.filter((m) => shown[m.id] !== m.state)
    if (!moved.length) return
    const t = setTimeout(() => setShown(Object.fromEntries(latest.current.map((m) => [m.id, m.state]))), moved.every((m) => m.state === 'free') ? LATER : SOON)
    return () => clearTimeout(t)
  }, [key, held, shown])
  return (m) => shown[m.id] ?? m.state
}

/** Whoever changes place slides there, and keeps the keyboard. */
function useSlide(order: string, form: string) {
  const box = useRef<HTMLDivElement>(null)
  const was = useRef({ order, form, at: new Map<string, [number, number]>() })
  const focused = useRef<string | null>(null)
  useLayoutEffect(() => {
    const all = [...box.current!.querySelectorAll<HTMLElement>('[data-slot]')]
    const at = new Map(all.map((e) => [e.dataset.slot!, [e.offsetLeft, e.offsetTop] as [number, number]]))
    const { order: old, form: before, at: from } = was.current
    was.current = { order, form, at }
    if (old === order || before !== form) return
    if (focused.current && document.activeElement === document.body) box.current!.querySelector<HTMLElement>(`[data-who="${focused.current}"]`)?.focus({ preventScroll: true })
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    for (const e of all) {
      const [a, b] = [from.get(e.dataset.slot!), at.get(e.dataset.slot!)!]
      if (a && (a[0] !== b[0] || a[1] !== b[1])) e.animate([{ transform: `translate(${a[0] - b[0]}px, ${a[1] - b[1]}px)` }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(0.2, 0, 0, 1)' })
    }
  })
  return { box, focused }
}

interface TeamProps {
  office: OfficeState
  live: Record<string, Live>
  doing: Record<string, string>
  /** What Claude waits for, when that's all there is. */
  limit: string
  open: string | null
  view: TeamView
  /** How high the office is. */
  height: number
  /** Who works in the house but isn't on the team: below it, and not counted. */
  helpers?: Mate[]
  onOpen: (id: string) => void
}

export const Team = memo(function Team({ office, live, doing, limit, open, view, height, helpers = [], onOpen }: TeamProps) {
  useFormats()
  const [held, setHeld] = useState(false)
  /** Where Tab enters the list. The arrow keys go on from there. */
  const [at, setAt] = useState(MANAGER)
  const root = useRef<HTMLElement>(null)
  const { list, over, set } = view

  const mate = (id: string, name: string, energy?: number): Mate => {
    const l = live[id] ?? NOBODY
    const state = l.asking ? 'asking' : l.working ? 'working' : 'free'
    const now = l.asking ? 'Needs your answer' : l.working ? l.label || 'Working' : (id === MANAGER && limit) || doing[id] || 'Taking a break'
    return { id, name, title: nameAndRole(id, office), look: lookOf(id, office), state, home: state === 'free' && doing[id] === 'At home', job: l.working ? l.job : '', now, energy, mood: energy !== undefined && office.life !== 'off' && birthdayToday(id, office) ? 'cake' : undefined }
  }
  const claude = mate(MANAGER, 'Claude')
  const team = office.workers.map((w) => mate(w.id, w.name, w.energy))
  const groupOf = useGroups(team, held)

  const grouped = team.length > FEW
  const large = list && !grouped && (team.length + 1) * 64 + 176 <= height
  const groups: [string, string, Mate[]][] = grouped
    ? [['asking', 'Waiting for you', team.filter((m) => groupOf(m) === 'asking')], ['working', 'Working', team.filter((m) => groupOf(m) === 'working')], ['free', 'Free', team.filter((m) => groupOf(m) === 'free')]]
    : [['team', '', team]]
  if (helpers.length) groups.push(['helpers', 'Around the house', helpers])
  const some = groups.filter(([, , all]) => all.length)
  const everybody = [claude, ...some.flatMap(([, , all]) => all)]
  const enter = everybody.some((m) => m.id === at) ? at : MANAGER
  const { box, focused } = useSlide(some.map(([k, , all]) => `${k}: ${all.map((m) => m.id).join()}`).join('\n'), `${list} ${large}`)

  // The list over the office goes when the player goes on elsewhere.
  useEffect(() => {
    if (!over) return
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) set(false) }
    document.addEventListener('pointerdown', away, true)
    return () => document.removeEventListener('pointerdown', away, true)
  }, [over])

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Escape' && over) {
      set(false)
      root.current?.querySelector<HTMLElement>('.o-team-head button')?.focus()
      e.stopPropagation()
      return
    }
    const who = (e.target as HTMLElement).dataset.who
    if (!who || e.ctrlKey || e.altKey || e.metaKey) return
    const i = everybody.findIndex((m) => m.id === who)
    const to = { ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: everybody.length - 1 }[e.key]
    if (to === undefined) return
    e.preventDefault()
    const next = everybody[Math.max(0, Math.min(everybody.length - 1, to))]
    root.current?.querySelector<HTMLElement>(`[data-who="${next.id}"]`)?.focus()
  }

  const row = (m: Mate, group = ''): ReactNode => {
    const chip = group === 'free'
    /** Still among those at work for a moment, see useGroups. */
    const through = m.state === 'free' && (group === 'working' || group === 'asking')
    // The short form has room for a first name. The whole one is in the label.
    const called = chip ? m.name.split(' ')[0] : m.name
    const name = `${m.title}: ${m.now}${m.job && m.job !== m.now ? `. Job: ${m.job}` : ''}`
    return (
      <li key={m.id} data-slot={m.id}>
        <button
          data-who={m.id}
          className={`${m.state}${m.home ? ' home' : ''}`}
          aria-pressed={open === m.id}
          aria-label={name}
          title={name}
          tabIndex={enter === m.id ? 0 : -1}
          onFocus={() => { setAt(m.id); focused.current = m.id }}
          onBlur={(e) => { if (e.relatedTarget) focused.current = null }}
          onClick={() => { if (over) set(false); onOpen(m.id) }}
        >
          <span className="o-mug">
            <Face look={m.look} asleep={m.home} scale={large ? 1 : half()} />
            {m.state !== 'free' && <i className={`o-dot ${m.state}`}>{m.state === 'asking' && '!'}</i>}
            {m.mood && <span className="o-mood"><Ico name={m.mood} scale={half()} /></span>}
          </span>
          {list && (
            <span className="o-who">
              <b className={large ? 'o-text' : ''}>{called}</b>
              {!chip && <span>{m.state === 'asking' ? m.now : m.job || (through ? 'Just finished' : m.now)}</span>}
              {large && m.state === 'working' && m.job && m.job !== m.now && <span>{m.now}</span>}
              {large && m.state === 'free' && m.energy !== undefined && <span className="o-energy"><i style={{ width: `${m.energy}%`, background: levelColor(m.energy, 'good') }} /></span>}
            </span>
          )}
        </button>
      </li>
    )
  }

  return (
    <section
      ref={root}
      className={`o-team ${list ? '' : 'faces'} ${large ? 'large' : ''} ${over ? 'over' : ''}`}
      style={{ '--w': `${list ? LIST : view.rail}px`, '--columns': view.columns } as CSSProperties}
      aria-label="The team"
      aria-description="The arrow keys go from one to the next"
      onKeyDown={onKeyDown}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
    >
      <header className="o-team-head">
        {list && <h2 className="o-text">Team</h2>}
        <Btn icon={list ? 'left' : 'right'} aria-expanded={list} aria-label="Names and jobs" title={list ? 'Show only the faces' : 'Show names and jobs'} onClick={() => set(!list)} />
      </header>
      <div className="o-crew" ref={box}>
        <ul aria-label="Manager">{row(claude)}</ul>
        {some.map(([key, title, all]) => (
          <div key={key} className={`o-group ${key}`}>
            {title && <h3 data-slot={`the ${key}`}>{title} <span>{all.length}</span></h3>}
            <ul aria-label={title || 'Workers'}>{all.map((m) => row(m, key))}</ul>
          </div>
        ))}
      </div>
    </section>
  )
})

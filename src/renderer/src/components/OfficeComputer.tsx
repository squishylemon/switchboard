// The player's own computer: a monitor with a desktop and a taskbar. Its programs are the office's own panels, and
// Requests, where Claude and the workers get their permissions.
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { MANAGER, YOU, type OfficeState } from '../../../shared/office'
import type { PermissionRequest } from '../../../shared/types'
import { nameIn } from '../office/backstage'
import { drawPiece } from '../office/desk'
import type { OfficeSim } from '../office/sim'
import { drawProgram } from '../office/programIcons'
import { paint } from '../room/art'
import { drawWallpaper, sceneFor } from '../office/wallpapers'
import { useApp } from '../state'
import { isQuestion } from './answering'
import type { ExtraProps } from './officePanels'
import { headline, RequestCard } from './PermissionCard'
import { Face, Ico, lookOf, nameAndRole, Pic, useNow, wallOf } from './OfficeUi'
import '../office/computer.css'

export type Program = 'repo' | 'teams' | 'requests' | 'studio' | 'board'
const PROGRAMS = [['repo', 'files', 'Files'], ['teams', 'chat', 'Chat'], ['requests', 'requests', 'Requests'], ['studio', 'studio', 'Studio'], ['board', 'jobs', 'Jobs']] as const

const icons = new Map<string, HTMLCanvasElement>()
function ProgramIcon({ name, scale = 1 }: { name: (typeof PROGRAMS)[number][1]; scale?: number }) {
  let img = icons.get(name)
  if (!img) icons.set(name, (img = paint(16, 16, (_, g) => drawProgram(g, name, 0, 0))))
  return <Pic img={img} scale={scale} className="o-ico" />
}

/** Whose question or request it is: a worker's when their job asked. */
export const askerOf = (r: PermissionRequest, s: OfficeState): string => {
  const id = r.agent && s.jobs.findLast((j) => j.agentId === r.agent)?.worker
  return id && s.workers.some((w) => w.id === id) ? id : MANAGER
}

/** How much waits in each program. */
const countsOf = (waiting: PermissionRequest[]): Partial<Record<Program, number>> => {
  const questions = waiting.filter(isQuestion).length
  return { teams: questions, requests: waiting.length - questions }
}
const labelOf = (name: string, n = 0): string => (n ? `${name}: ${n} waiting for you` : name)

/** The monitor and the desk it's on. `on` is the program in it, null for the desktop. */
export function Computer({ state, sim, on, waiting, onProgram, onDesktop, children }: {
  state: OfficeState; sim: OfficeSim; on: Program | null; waiting: PermissionRequest[]; onProgram: (p: Program) => void; onDesktop: () => void; children: ReactNode
}) {
  const now = useNow(5000)
  const ws = sim.workspace(YOU)
  const [wall] = wallOf(state.wall)
  const counts = countsOf(waiting)
  return (
    <div className="pc" style={{ background: `linear-gradient(${wall} calc(100% - 46px), #3a1c14 0 calc(100% - 44px), ${ws.desk.color} 0)` }}>
      <div className="pc-monitor">
        <div className="pc-screen">{children}</div>
        <nav className="pc-bar" aria-label="Programs on your computer">
          <button aria-current={on ? undefined : 'page'} aria-label="Desktop" title="Desktop" onClick={onDesktop}><Ico name="home" /><span>Desktop</span></button>
          {PROGRAMS.map(([p, icon, name]) => (
            <button key={p} aria-current={on === p ? 'page' : undefined} aria-label={labelOf(name, counts[p])} title={labelOf(name, counts[p])} onClick={() => onProgram(p)}>
              <ProgramIcon name={icon} /><span>{name}</span>
              {!!counts[p] && <b className="pc-count" aria-hidden>{counts[p]}</b>}
            </button>
          ))}
          <time>{new Date(now).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</time>
        </nav>
      </div>
      <div className="pc-stand" aria-hidden />
      <div className="pc-things" aria-hidden><Pic img={drawPiece('keyboard', ws)} box={[150, 40]} /><Pic img={drawPiece('mouse', ws)} box={[30, 34]} /></div>
    </div>
  )
}

/** What's on the monitor without a program: the wallpaper, and an icon for each program. */
export function DesktopPanel({ sim, waiting, onProgram }: Pick<ExtraProps<'desktop'>, 'sim' | 'waiting' | 'onProgram'>) {
  const counts = countsOf(waiting)
  return (
    <div className="pc-desktop">
      <Wallpaper sim={sim} />
      <ul>
        {PROGRAMS.map(([p, icon, name], i) => (
          <li key={p}>
            <button data-home={i ? undefined : ''} aria-label={labelOf(name, counts[p])} onClick={() => onProgram(p)}>
              <span className="pc-icon"><ProgramIcon name={icon} scale={2} />{!!counts[p] && <b className="pc-count" aria-hidden>{counts[p]}</b>}</span>
              <span className="o-text">{name}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Wallpaper({ sim }: { sim: OfficeSim }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const c = ref.current!
    const draw = () => {
      const dpr = window.devicePixelRatio || 1
      const [w, h] = [c.parentElement!.clientWidth * dpr, c.parentElement!.clientHeight * dpr]
      if (!w || !h) return
      // The scenes are made for about this many rows.
      const k = Math.max(2, Math.round(h / 110))
      c.width = Math.ceil(w / k)
      c.height = Math.ceil(h / k)
      Object.assign(c.style, { width: `${(c.width * k) / dpr}px`, height: `${(c.height * k) / dpr}px` })
      drawWallpaper(c.getContext('2d')!, sceneFor(YOU, []), 0, 0, c.width, c.height, sim.workspace(YOU), 0)
    }
    const o = new ResizeObserver(draw)
    o.observe(c.parentElement!)
    return () => o.disconnect()
  }, [sim])
  return <canvas ref={ref} aria-hidden />
}

const time = (at: number): string => new Date(at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })

/** Permissions and plans, one at a time. The rest of them wait beside it. */
export function RequestsPanel({ panel, state, waiting, onProgram }: Pick<ExtraProps<'requests'>, 'panel' | 'state' | 'waiting' | 'onProgram'>) {
  const list = waiting.filter((r) => !isQuestion(r))
  const questions = waiting.length - list.length
  const [picked, setPicked] = useState(panel.id)
  const req = list.find((r) => r.requestId === picked) ?? list[0]
  const activeId = useApp((s) => s.activeId)
  const title = useApp((s) => (req ? s.sessions.find((x) => x.id === req.sessionId)?.title : undefined))
  // A new one starts at its top.
  const page = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { if (page.current) page.current.scrollTop = 0 }, [req?.requestId])
  const [had, setHad] = useState(false)
  if (req && !had) setHad(true)
  const inChat = questions > 0 && <p className="rq-more">{questions === 1 ? 'A question waits in Chat, too.' : `${questions} questions wait in Chat, too.`} <button className="hw-link" onClick={() => onProgram('teams')}>Open Chat</button></p>
  if (!req) {
    return (
      <div className="hw rq">
        <div className="rq-none" role="status" tabIndex={-1} data-home="">
          <Ico name="check" scale={2} />
          <b>{had ? 'All answered. The work goes on.' : 'Nothing waits for you.'}</b>
          <p>When Claude or somebody in your team needs a permission, it shows up here.</p>
          {inChat}
        </div>
      </div>
    )
  }
  const who = askerOf(req, state)
  const at = list.indexOf(req)
  return (
    <div className="hw rq">
      <div className="rq-body">
      {list.length > 1 && (
        <nav className="rq-list" aria-label={`${list.length} requests wait`}>
          {list.map((r) => {
            const id = askerOf(r, state)
            return (
              <button key={r.requestId} aria-current={r === req ? 'true' : undefined} title={headline(r)} aria-label={`${nameIn(state, id)}: ${headline(r)}`} onClick={() => setPicked(r.requestId)}>
                <Face look={lookOf(id, state)} />
                <span className="hw-who"><b>{nameIn(state, id)}</b><span>{headline(r)}</span></span>
              </button>
            )
          })}
        </nav>
      )}
      <div className="rq-page" ref={page} tabIndex={-1} data-home="" key={req.requestId} role="group" aria-label={headline(req)}>
        <RequestCard req={req}>
          <div className="rq-from">
            <Face look={lookOf(who, state)} />
            <span className="rq-who"><b>{nameAndRole(who, state)}</b><span>{req.sessionId !== activeId && title ? `In “${title}”, ` : ''}<time dateTime={new Date(req.createdAt).toISOString()}>{time(req.createdAt)}</time></span></span>
            {list.length > 1 && <span className="rq-n">{at + 1} of {list.length}</span>}
          </div>
        </RequestCard>
        {inChat}
      </div>
      </div>
    </div>
  )
}

/** The sign in the office that somebody waits for a permission. One click goes straight to it. */
export function CallSign({ state, requests, onOpen }: { state: OfficeState; requests: PermissionRequest[]; onOpen: () => void }) {
  const req = requests[0]
  const who = nameIn(state, askerOf(req, state))
  const more = requests.length > 1
  return (
    <div className="o-call" role="status" aria-live="assertive">
      <button onClick={onOpen} title="Answer at your computer">
        <span className="o-call-icon"><ProgramIcon name="requests" /><b className="pc-count">{requests.length}</b></span>
        <span className="o-call-text"><b className="o-text">{more ? `${requests.length} requests wait` : `${who} needs your okay`}</b><span>{more ? `${who}: ` : ''}{headline(req)}</span></span>
        <span className="o-call-go o-text">Answer</span>
      </button>
    </div>
  )
}

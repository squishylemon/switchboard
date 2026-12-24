// Building blocks for the office's panels: pictures in whole pixels, wooden buttons, meters, the desk cam.
import { useEffect, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react'
import { MANAGER, PLAIN, roleName, ROLE, type CarSpec, type Item, type LookSpec, type OfficeState } from '../../../shared/office'
import { drawCar } from '../office/cars'
import { CAM_H, CAM_W, drawCam, drawDesk, type Cam } from '../office/desk'
import { FLOOR_ART, sprite, WALL_ART } from '../office/furniture'
import { NEON } from '../office/overlay'
import { drawPerson, portrait } from '../office/people'
import { MANAGER_LOOK, type OfficeSim } from '../office/sim'
import { icon, type IconName } from '../office/skin'
import { paint } from '../room/art'
import { drawText, textWidth } from '../room/font'
import { drawSafe, SAFE_H, SAFE_W } from '../room/safe'

/** A canvas shown in whole screen pixels: `scale` times the panels' pixel, or as large as fits in `box`. */
export function Pic({ img, box, scale = 1, className = '' }: { img: HTMLCanvasElement; box?: [number, number]; scale?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const c = ref.current!
    c.width = img.width
    c.height = img.height
    c.getContext('2d')!.drawImage(img, 0, 0)
  }, [img])
  const dpr = window.devicePixelRatio || 1
  const k = box ? Math.max(1, Math.floor(Math.min((box[0] * dpr) / img.width, (box[1] * dpr) / img.height))) / dpr : 0
  const size = (n: number) => (box ? `${n * k}px` : `calc(${n * scale} * var(--px))`)
  return <canvas ref={ref} className={`o-pic ${className}`} style={{ width: size(img.width), height: size(img.height) }} aria-hidden />
}

export const Ico = ({ name, scale = 1 }: { name: IconName; scale?: number }) => <Pic img={icon(name)} scale={scale} className="o-ico" />

/** Pictures by what they show, so they aren't painted again for every update from the main process. */
const pictures = new Map<string, HTMLCanvasElement>()
function picture(key: string, make: () => HTMLCanvasElement): HTMLCanvasElement {
  let c = pictures.get(key)
  if (!c) {
    if (pictures.size > 400) pictures.clear()
    pictures.set(key, (c = make()))
  }
  return c
}

export const lookOf = (id: string, s: { workers: OfficeState['workers']; you: LookSpec }): LookSpec => (id === MANAGER ? MANAGER_LOOK : s.workers.find((w) => w.id === id)?.look ?? s.you)

export function Face({ look, scale = 1, asleep }: { look: LookSpec; scale?: number; asleep?: boolean }) {
  const img = picture(`face ${asleep} ${JSON.stringify(look)}`, () => portrait(look, asleep ? 'blink' : 'plain'))
  return <Pic img={img} scale={scale} className="o-face" />
}

/** From head to toe. */
export function Figure({ look, box }: { look: LookSpec; box: [number, number] }) {
  const img = picture(`figure ${JSON.stringify(look)}`, () => paint(30, 42, (_, g) => drawPerson(g, 15, 39, 'down', { legs: 'stand', arms: 'down', face: 'plain' }, look)))
  return <Pic img={img} box={box} />
}

export function CarPic({ car, box }: { car: CarSpec; box: [number, number] }) {
  const img = picture(`car ${JSON.stringify(car)}`, () => paint(60, 32, (_, g) => drawCar(g, 30, 29, 'left', car)))
  return <Pic img={img} box={box} />
}

/** Something from the shop. */
export function ItemPic({ item, tint, turn, box }: { item: Item; tint: number; turn: number; box: [number, number] }) {
  const img = picture(`item ${item.id} ${tint} ${turn}`, () => {
    if (item.id === 'desk') return paint(52, 46, (_, g) => drawDesk(g, 2, 20, { ws: PLAIN, tint, turn, papers: 0, state: 'off', screens: [], writing: false }, 0, 0))
    if (item.id === 'safe') return paint(SAFE_W, SAFE_H, (_, g) => drawSafe(g, 0, 0, 0, 0))
    if (item.id === 'neon') return paint(64, 16, (px, g) => { px(0, 0, 64, 16, '#2b2430'); drawText(g, 'NAME', 32 - (textWidth('NAME') >> 1), 5, NEON[tint % NEON.length]) })
    return sprite({ item: item.id, turn, tint })?.img ?? paint(16, 16, (px) => px(0, 0, 16, 16, '#b9a98c'))
  })
  return <Pic img={img} box={box} />
}

/** A piece of wallpaper or floor. */
export function Swatch({ what, n, box }: { what: 'wall' | 'floor'; n: number; box: [number, number] }) {
  const img = picture(`${what} ${n}`, () => paint(44, what === 'wall' ? 40 : 32, (px) => {
    let s = 7
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647
    ;(what === 'wall' ? WALL_ART : FLOOR_ART)[n](px, 0, 0, 44, what === 'wall' ? 40 : 32, rnd)
  }))
  return <Pic img={img} box={box} />
}

export type BtnLook = 'paper' | 'wood' | 'go' | 'bad'
export function Btn({ look = 'paper', icon: name, children, className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { look?: BtnLook; icon?: IconName }) {
  return (
    <button type="button" className={`o-btn ${look} ${children ? '' : 'only'} ${className}`} {...rest}>
      {name && <Ico name={name} />}
      {children && <span>{children}</span>}
    </button>
  )
}

const GOOD = '#5fa04e'
const WARN = '#e0a83c'
const BAD = '#c0453c'
/** Green, yellow or red for a level where a lot is bad (hunger) or good (fun). */
export const levelColor = (v: number, more: 'bad' | 'good'): string => {
  const k = more === 'bad' ? v : 100 - v
  return k < 50 ? GOOD : k < 75 ? WARN : BAD
}

export function Meter({ label, value, color, children, title }: { label: string; value: number; color: string; children?: ReactNode; title?: string }) {
  const v = Math.max(0, Math.min(100, value))
  return (
    <div className="o-meter" title={title}>
      <span className="o-meter-label">{label}</span>
      <div className="o-gauge" role="meter" aria-label={label} aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100}>
        <div style={{ width: `${v}%`, background: color }} />
      </div>
      <span className="o-meter-text">{children}</span>
    </div>
  )
}

export const Pick = (p: SelectHTMLAttributes<HTMLSelectElement>) => (
  <span className="o-pick">
    <select className="o-field" {...p} />
    <Ico name="left" />
  </span>
)

/** ‹ value › to go through a list. */
export function Stepper({ label, value, onStep }: { label: string; value: ReactNode; onStep: (by: 1 | -1) => void }) {
  return (
    <div className="o-stepper">
      <span className="o-stepper-label">{label}</span>
      <Btn icon="left" aria-label={`${label}: previous`} onClick={() => onStep(-1)} />
      <span className="o-stepper-value">{value}</span>
      <Btn icon="right" aria-label={`${label}: next`} onClick={() => onStep(1)} />
    </div>
  )
}

/** A question before something that can't be undone. */
export function Sure({ ask, yes, onYes, children, disabled }: { ask: string; yes: string; onYes: () => void; children: (open: () => void) => ReactNode; disabled?: boolean }) {
  const [open, setOpen] = useState(false)
  if (!open) return <>{children(() => !disabled && setOpen(true))}</>
  return (
    <div className="o-sure" role="alertdialog" aria-label={ask}>
      <p>{ask}</p>
      <div className="o-row">
        <Btn look="bad" autoFocus onClick={() => { setOpen(false); onYes() }}>{yes}</Btn>
        <Btn onClick={() => setOpen(false)}>Cancel</Btn>
      </div>
    </div>
  )
}

/** The two colours of each wallpaper behind the desk in the close-up. */
const WALL: [string, string][] = [['#7fa99b', '#78a294'], ['#efe2c4', '#e9dab8'], ['#a8573f', '#9d4f3a'], ['#2c3a66', '#283560'], ['#d08a68', '#c98260'], ['#8f5a38', '#865232'], ['#b4b5ba', '#adaeb4'], ['#f4d5dc', '#efcbd4']]

function camOf(sim: OfficeSim, id: string): Cam {
  const l = sim.liveOf(id)
  const a = sim.actors.get(id)
  const seated = sim.seated(id)
  const pose = a?.arms ?? 'down'
  const hands: Cam['hands'] = !seated ? 'away' : l.working
    ? l.doing === 'think' ? 'write' : ['read', 'search', 'web', 'look'].includes(l.doing) ? 'mouse' : l.doing === 'call' ? 'rest' : 'type'
    : pose.startsWith('mouse') ? 'mouse' : pose.startsWith('type') ? 'type' : 'rest'
  return {
    ws: sim.workspace(id), look: lookOf(id, sim.state), tint: sim.deskOf(id)?.tint ?? 0, papers: sim.papersOf(id), thought: l.thought, hands,
    state: a?.where !== 'here' ? 'off' : l.working && seated ? 'on' : 'rest', screens: l.screens, wall: WALL[sim.state.wall] ?? WALL[0]
  }
}

/** A close look at somebody's desk: what's on their monitors, and what they're writing. */
export function DeskCam({ sim, id, width, label }: { sim: OfficeSim; id: string; width: number; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const g = ref.current!.getContext('2d')!
    let frame = 0
    let last = -1e9
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop)
      if (now - last < (sim.still ? 500 : 66)) return
      last = now
      drawCam(g, camOf(sim, id), sim.still ? 0 : now / 1000, Date.now())
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [sim, id])
  const dpr = window.devicePixelRatio || 1
  const k = Math.max(1, Math.floor((width * dpr) / CAM_W)) / dpr
  return <canvas ref={ref} width={CAM_W} height={CAM_H} className="o-pic o-cam" style={{ width: CAM_W * k, height: CAM_H * k }} role="img" aria-label={label} />
}

/** The time, again every `ms`. */
export function useNow(ms = 1000): number {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(t)
  }, [ms])
  return now
}

export const titleOf = (id: string, s: { workers: OfficeState['workers'] }): string => {
  const w = s.workers.find((x) => x.id === id)
  return id === MANAGER ? 'Manager' : w ? ROLE[w.role].title : ''
}
/** "Mia, programmer" */
export const nameAndRole = (id: string, s: { workers: OfficeState['workers'] }): string => {
  const w = s.workers.find((x) => x.id === id)
  return id === MANAGER ? 'Claude, manager' : w ? `${w.name}, ${roleName(w.role)}` : ''
}

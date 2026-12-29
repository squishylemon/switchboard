// Building blocks for the office's panels: pictures in whole pixels, wooden buttons, meters, the desk cam.
import { useEffect, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react'
import { freeFunds, LITTLE, MANAGER, PLAIN, roleName, ROLE, type CarSpec, type Item, type LookSpec, type OfficeState } from '../../../shared/office'
import { fitColours } from '../code/highlight'
import { backstageOf } from '../office/backstage'
import { doorName, drawCar } from '../office/cars'
import { CAM_H, CAM_W, drawCam, drawDesk, type Cam } from '../office/desk'
import { Desktop } from '../office/desktop'
import { FLOOR_ART, sprite, WALL_ART } from '../office/furniture'
import { MORE_WALL_TONES } from '../office/furniture-more'
import { NEON } from '../office/overlay'
import { Limited } from '../office/limited'
import { amountText } from '../room/safe'
import { drawPerson, portrait } from '../office/people'
import { MANAGER_LOOK, type OfficeSim } from '../office/sim'
import { icon, type IconName } from '../office/skin'
import { spareView } from '../office/spare'
import { paint } from '../room/art'
import { drawText, textWidth } from '../room/font'
import { drawSafe, SAFE_H, SAFE_W } from '../room/safe'

// The office's own styles arrive with this code: from now on code in there can be coloured for its paper.
setTimeout(fitColours)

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
const pictures = new Limited<HTMLCanvasElement>(400)
function picture(key: string, make: () => HTMLCanvasElement): HTMLCanvasElement {
  let c = pictures.get(key)
  if (!c) pictures.set(key, (c = make()))
  return c
}

export const lookOf = (id: string, s: { workers: OfficeState['workers']; you: LookSpec; helpers?: OfficeState['helpers'] }): LookSpec => (id === MANAGER ? MANAGER_LOOK : (s.workers.find((w) => w.id === id) ?? s.helpers?.find((h) => h.id === id))?.look ?? s.you)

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
  const img = picture(`car ${JSON.stringify(car)} ${doorName(car)}`, () => paint(60, 40, (_, g) => drawCar(g, 30, 37, 'left', car)))
  return <Pic img={img} box={box} />
}

/** Something from the shop, freshly painted. */
export function paintItem({ id }: Item, tint: number, turn: number): HTMLCanvasElement {
  if (id === 'desk') return paint(52, 46, (_, g) => drawDesk(g, 2, 20, { ws: PLAIN, tint, turn, papers: 0, state: 'off', screens: [], writing: false }, 0, 0))
  if (id === 'safe') return paint(SAFE_W, SAFE_H, (_, g) => drawSafe(g, 0, 0, 0, 0, 1))
  if (id === 'neon') return paint(64, 16, (px, g) => { px(0, 0, 64, 16, '#2b2430'); drawText(g, 'NAME', 32 - (textWidth('NAME') >> 1), 5, NEON[tint % NEON.length]) })
  return sprite({ item: id, turn, tint })?.img ?? paint(16, 16, (px) => px(0, 0, 16, 16, '#b9a98c'))
}

/** A piece of wallpaper or floor. */
export function Swatch({ what, n, box }: { what: 'wall' | 'floor'; n: number; box: [number, number] }) {
  const art = (what === 'wall' ? WALL_ART : FLOOR_ART)[n]
  const img = picture(`${what} ${n} ${!!art}`, () => paint(44, what === 'wall' ? 40 : 32, (px) => {
    let s = 7
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647
    // One that hasn't been drawn yet: its colour, without a pattern
    if (!art) px(0, 0, 44, 40, what === 'wall' ? wallOf(n)[0] : '#b98a5a')
    else art(px, 0, 0, 44, what === 'wall' ? 40 : 32, rnd)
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
export function Sure({ ask, yes, no = 'Cancel', onYes, children, disabled }: { ask: string; yes: string; no?: string; onYes: () => void; children: (open: () => void) => ReactNode; disabled?: boolean }) {
  const [open, setOpen] = useState(false)
  const mark = useRef<HTMLSpanElement>(null)
  const back = useRef(false)
  // After Cancel, the keyboard is back on the button that asked.
  useEffect(() => {
    if (open || !back.current) return
    back.current = false
    const e = mark.current?.previousElementSibling
    ;(e?.matches('button') ? (e as HTMLElement) : e?.querySelector('button'))?.focus()
  }, [open])
  const cancel = () => { back.current = true; setOpen(false) }
  if (!open) return <>{children(() => !disabled && setOpen(true))}<span ref={mark} hidden /></>
  return (
    <div className="o-sure" role="alertdialog" aria-label={ask} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); cancel() } }}>
      <p>{ask}</p>
      <div className="o-row">
        <Btn look="bad" autoFocus onClick={() => { setOpen(false); onYes() }}>{yes}</Btn>
        <Btn onClick={cancel}>{no}</Btn>
      </div>
    </div>
  )
}

/** The two colours of each wallpaper behind the desk in the close-up. */
const WALL: [string, string][] = [['#7fa99b', '#78a294'], ['#efe2c4', '#e9dab8'], ['#a8573f', '#9d4f3a'], ['#2c3a66', '#283560'], ['#d08a68', '#c98260'], ['#8f5a38', '#865232'], ['#b4b5ba', '#adaeb4'], ['#f4d5dc', '#efcbd4'],
  ['#2b3f66', '#34507f'], ['#a9bd9a', '#a0b491'], ['#e6e2d8', '#dbd6ca'], ['#2f6b4f', '#38795a'], ['#a9d3ee', '#b6dbf2'], ['#2a4a4c', '#315558'], ['#2f5f9e', '#3869a8'], ['#b8913f', '#c29b49'], ...MORE_WALL_TONES]

export const wallOf = (n: number): [string, string] => WALL[n] ?? WALL[0]

/** Everybody's computer, as long as the office is open. It remembers which windows they have. */
const desktops = new WeakMap<OfficeSim, Map<string, Desktop>>()
function desktopOf(sim: OfficeSim, id: string): Desktop {
  let all = desktops.get(sim)
  if (!all) desktops.set(sim, (all = new Map()))
  let d = all.get(id)
  if (!d) {
    // People leave; whoever comes to see the rest gets a fresh one.
    if (all.size > 40) all.clear()
    all.set(id, (d = new Desktop(id, id === MANAGER ? ['coffee', 'books'] : sim.state.workers.find((w) => w.id === id)?.traits ?? [])))
  }
  return d
}

function camOf(sim: OfficeSim, id: string): Cam {
  const live = sim.liveOf(id)
  const a = sim.actors.get(id)
  const seated = sim.seated(id)
  return {
    ws: sim.workspace(id), look: lookOf(id, sim.state), tint: sim.deskOf(id)?.tint ?? 0, papers: sim.papersOf(id), live, seated, playing: seated && !live.working && !!a?.arms.startsWith('mouse'), spare: a && seated && a.spare?.on === 'pc' ? spareView(sim, a) : null,
    state: a?.where !== 'here' ? 'off' : live.working && seated ? 'on' : 'rest', wall: wallOf(sim.state.wall), desktop: desktopOf(sim, id), still: sim.still,
    office: id === MANAGER ? backstageOf(sim.state, Date.now()) : undefined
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
      if (now - last < (sim.still ? 500 : 48)) return
      last = now
      drawCam(g, camOf(sim, id), sim.still ? 0 : now / 1000, Date.now())
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [sim, id])
  const dpr = window.devicePixelRatio || 1
  // In a wide panel it leaves room for what's below it.
  const room = Math.max(620, ((window.innerHeight * 0.45) * CAM_W) / CAM_H)
  const k = Math.max(1, Math.floor((Math.min(width, room) * dpr) / CAM_W)) / dpr
  return <canvas ref={ref} width={CAM_W} height={CAM_H} className="o-pic o-cam" style={{ width: CAM_W * k, height: CAM_H * k }} role="img" aria-label={label} />
}

/** Why the studio can't pay that, or null. The debt comes first, so with one, less is free than there is in the safe. `needed`: that also goes on debt, as the first employee does. */
export function tooDear(s: Pick<OfficeState, 'funds' | 'loan'>, cost: number, needed = false): string | null {
  const free = needed ? Math.max(0, s.funds) : freeFunds(s)
  if (cost <= free) return null
  if (needed || s.loan < LITTLE) return `${amountText(cost - free, true)} more than there is in the safe.`
  return `The studio owes the bank ${amountText(s.loan)}, and that comes first. ${free >= 1 ? `Only ${amountText(free)} is` : 'Nothing is'} free to spend.`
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

export const titleOf = (id: string, s: { workers: OfficeState['workers']; helpers?: OfficeState['helpers'] }): string => {
  const w = s.workers.find((x) => x.id === id)
  return id === MANAGER ? 'Manager' : w ? ROLE[w.role].title : s.helpers?.some((h) => h.id === id) ? 'Janitor' : ''
}
/** "Mia, programmer" */
export const nameAndRole = (id: string, s: { workers: OfficeState['workers']; helpers?: OfficeState['helpers'] }): string => {
  const w = s.workers.find((x) => x.id === id)
  const h = s.helpers?.find((x) => x.id === id)
  return id === MANAGER ? 'Claude, manager' : w ? `${w.name}, ${roleName(w.role)}` : h ? `${h.name}, janitor` : ''
}

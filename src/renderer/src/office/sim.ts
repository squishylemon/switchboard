/** The office in motion: people, cars, money, the camera and the mouse. What people decide to do is in life.ts. */
import {
  floorOf, ITEM, MANAGER, NOBODY, PLAIN, roleName, sizeOf, workspaceOf, type CarSpec, type Item, type Live, type LookSpec, type OfficeState, type Placed, type Worker, type Workspace
} from '../../../shared/office'
import { C, drawCat, type CatPose, type Dir } from '../room/art'
import { drawText, fit, fontText, textWidth, wrap } from '../room/font'
import { amountText, coin, coinsOutside, drawCounter, drawPile, drawSack, drawSafe, glints, sackSize, SAFE_H, SAFE_W, type Door } from '../room/safe'
import { carLength, drawCar } from './cars'
import { drawChair, drawDesk, drawPapers, namePlate, pileSizes } from './desk'
import { sprite } from './furniture'
import { bossLife, catLife, lifeOf, managerLife, orderTo, payRound, traffic, workerLife } from './life'
import { drawIcon, drawLive, iconSize, lampOf, neonSize, type Icon, type Scene } from './overlay'
import { drawPerson, type Arms, type Face, type Legs } from './people'
import {
  YOU, blockedMap, darkness, DOOR, drawDoor, drawLampPost, drawNight, drawSign, lampPosts, makeFront, makeGround, OUT, PAD, route, SPACES, spot, T, tileOf, WALL_H, WH, WW, type Lamp, type Point
} from './world'

const COURIER = 'courier'

/** Something somebody does over time: each `yield` waits for the next frame and gets the seconds that passed. */
export type Script<R = void> = Generator<undefined, R, number>

export interface Actor {
  id: string
  kind: 'you' | 'manager' | 'worker' | 'courier'
  name: string
  look: LookSpec
  x: number
  y: number
  dir: Dir
  /** Distance walked, for the legs. */
  stride: number
  moving: boolean
  arms: Arms
  face: Face
  sitting: boolean
  /** Where they stand up to. */
  stand: Point | null
  /** What counts as their feet for who is in front of whom; null for their real ones. */
  z: number | null
  where: 'here' | 'car' | 'home'
  script: Script | null
  carry: 'sack' | 'wages' | 'envelope' | 'box' | 'papers' | null
  /** What they're up to, in words. */
  up: string
  /** Free enough for somebody to come over and talk. */
  open: boolean
  mate: string | null
  say: { text: string; icon: Icon | null; thought: boolean; t: number; secs: number; place?: Place } | null
  working: boolean
  /** Hired just now, so they drive in for the first time. */
  fresh: boolean
  /** They were let go. */
  gone: boolean
  thoughtAt: number
  /** They walk a little faster or slower than others, and blink at other times. */
  pace: number
  seed: number
}

/** Where a bubble is, away from right above whoever says it: on its way `from` … `to` since `at`. */
interface Place { older: string; from: Point; to: Point; at: number }

/** What walking needs to know. */
type Mover = Pick<Actor, 'x' | 'y' | 'dir' | 'stride' | 'moving' | 'pace'>

export interface Car {
  id: string
  spec: CarSpec
  x: number
  y: number
  dir: Dir
  v: number
  moving: boolean
  /** Who drove off first; later ones wait for them. */
  seq: number
  flash: number
}

export type Hit =
  | { kind: 'person'; id: string }
  | { kind: 'papers'; id: string }
  | { kind: 'item'; id: string }
  | { kind: 'sacks' }
  | { kind: 'cat' }
  | { kind: 'car'; id: string }

/** What the view does for the office. */
export interface Host {
  /** Clicked, or used by the player. */
  open(hit: Hit): void
  tip(t: { x: number; y: number; title: string; text: string } | null): void
  /** The player was moved by hand. */
  manual(): void
  collect(): void
  pay(id: string): void
  bills(): void
  did(id: string, gives: NonNullable<Item['gives']>): void
  file(id: string): void
  /** Building: put down what's in hand, or pick something up. */
  place(x: number, y: number): void
  lift(id: string): void
  /** What everybody is up to, by id, whenever it changes. */
  doing(what: Record<string, string>): void
  zoomed(zoom: number, min: number, max: number): void
}

/** What's in hand while building. */
export interface Ghost {
  item: string
  turn: number
  tint: number
  /** The placed thing that's being moved. */
  id?: string
  /** Why it can't go where it is now, or null. */
  problem(x: number, y: number): string | null
}

interface Bit {
  kind: 'coin' | 'icon' | 'sheet' | 'plane' | 'ball' | 'drop' | 'text'
  icon?: Icon
  text?: string
  c: string
  x: number
  y: number
  vx: number
  vy: number
  g: number
  t: number
  secs: number
  /** Flying to a place in an arc instead of falling. */
  to?: Point
  from?: Point
  arc?: number
  then?: () => void
}

interface Drawn { z: number; draw: () => void }
interface Area { hit: Hit; x: number; y: number; w: number; h: number; z: number }

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
export const MAX_ZOOM = 8

export const MANAGER_LOOK: LookSpec = { hair: 5, style: 'short', skin: 4, outfit: 'blazer', top: 0, pants: 4, hat: 'none', hatColor: 0, glasses: true, beard: false }
export const MANAGER_DESK: Workspace = {
  monitors: 'triple', bezel: '#30303a', editor: ['#2b211d', '#f7e6d8', '#e58660', '#f0c75e', '#8fd3b0'], keyboard: { size: 'compact', case: '#f7e6d8', keys: '#c96442', accent: '#3a1c14', glow: null }, mouse: { shape: 'vertical', color: '#f7e6d8', accent: '#c96442' },
  pad: { wide: true, pattern: 'sunset', colors: ['#9d4530', '#c96442', '#f0c75e'], art: null }, mug: '#c96442', lamp: 'banker', plant: 'bonsai', toys: ['globe', 'cube', 'photo', 'rocket'], strip: '#e58660', motto: 'Who does what?'
}

export class OfficeSim {
  t = 0
  actors = new Map<string, Actor>()
  cars: Car[] = []
  blocked = new Uint8Array(0)
  /** Goes up when furniture moves, so people look for their way again. */
  version = 0
  /** Chairs, machines and floor tiles in use: which one → who. */
  taken = new Map<string, string>()
  safeDoor: Door = 0
  /** Tokens in sacks by the front door. */
  atDoor = 0
  cat = { x: 0, y: 0, dir: 'right' as Dir, stride: 0, moving: false, pace: 0.8, pose: 'sit' as CatPose, love: 0, z: null as number | null, script: null as Script | null }
  /** The game moves the player. */
  auto = true
  seq = 0
  scene: Scene
  private ctx: CanvasRenderingContext2D
  private buf = document.createElement('canvas')
  private g: CanvasRenderingContext2D
  private ground: HTMLCanvasElement | null = null
  private front: { img: HTMLCanvasElement; x: number; y: number } | null = null
  private solidKey = ''
  private flatKey = ''
  private desks = new Map<string, { key: string; ws: Workspace }>()
  private bits: Bit[] = []
  private areas: Area[] = []
  private streets: Script[] = []
  private door = 0
  private cam = { x: DOOR.x, y: DOOR.y - 60 }
  private goal: { x: number; y: number } | null = null
  /** The camera goes where the player goes, until it's moved by hand. */
  private follow = false
  /** What panels cover on each side, in CSS pixels: now, and once they've slid in. */
  private inset = { left: 0, right: 0, top: 0, bottom: 0 }
  private insetTo = { left: 0, right: 0, top: 0, bottom: 0 }
  private sized = false
  /** Moved by hand since the whole office was last in view. */
  private moved = false
  zoom = 3
  private zoomedByHand = false
  private dpr = 1
  private keys = new Set<string>()
  private mouse: { x: number; y: number } | null = null
  private drag: { x: number; y: number; cx: number; cy: number; moved: boolean } | null = null
  private ghost: Ghost | null = null
  private building = false
  private tipKey = ''
  private doingKey = ''
  /** The part of the world that can be seen, without what panels cover. */
  private sight = { x: 0, y: 0, w: 0, h: 0 }
  private bubbles: { x: number; y: number; w: number; h: number; id: string }[] = []
  private raf = 0
  private last = 0
  private slow = 0
  private started = false

  constructor(private canvas: HTMLCanvasElement, public host: Host, public still: boolean, public state: OfficeState, public live: Record<string, Live>) {
    this.ctx = canvas.getContext('2d')!
    this.g = this.buf.getContext('2d')!
    this.scene = { t: 0, now: new Date(), dark: 0, name: '', jobs: [], workers: [], used: new Set(), busy: 0, applause: 0, still }
    this.update(state, live)
    this.settle()
  }

  /* ---------- What's true ---------- */

  update(state: OfficeState, live: Record<string, Live>): void {
    this.state = state
    this.live = live
    const solid = `${state.tier} ${state.items.map((p) => `${p.item}${p.x},${p.y},${p.turn}`).join(' ')}`
    if (solid !== this.solidKey) {
      this.solidKey = solid
      this.blocked = blockedMap(state.items, state.tier)
      this.version++
    }
    const flat = `${state.tier} ${state.wall} ${state.floor} ${state.items.filter((p) => ['wall', 'floor'].includes(ITEM[p.item]?.kind)).map((p) => `${p.item}${p.x},${p.y},${p.turn},${p.tint}`).join(' ')}`
    if (flat !== this.flatKey) {
      const moved = this.flatKey && this.flatKey[0] !== flat[0]
      this.flatKey = flat
      this.paintGround()
      if (moved) this.zoomedByHand = false
      if (moved) this.fitZoom()
    }
    const you = this.someone(YOU, 'you', 'You', state.you)
    you.look = state.you
    this.someone(MANAGER, 'manager', 'Claude', MANAGER_LOOK)
    for (const w of state.workers) {
      const a = this.someone(w.id, 'worker', w.name, w.look)
      a.name = w.name
      a.look = w.look
      const car = this.cars.find((c) => c.id === w.id)
      if (car) car.spec = w.car
    }
    for (const a of this.actors.values()) if (a.kind === 'worker' && !a.gone && !state.workers.some((w) => w.id === a.id)) this.dismiss(a)
    for (const a of this.actors.values()) {
      if (a.kind !== 'worker' && a.kind !== 'manager') continue
      const l = this.liveOf(a.id)
      if (l.thoughtAt > a.thoughtAt) {
        if (this.started && a.sitting) this.newSheet(a, l)
        a.thoughtAt = l.thoughtAt
      }
      if (l.working === a.working) continue
      a.working = l.working
      // Work comes first, whatever they were doing. Somebody in their car finishes the drive.
      if (l.working && this.started && a.where !== 'car') {
        if (a.where === 'here') this.say(a, a.kind === 'manager' ? '' : 'On it!', 1.6, a.kind === 'manager' ? 'bulb' : null)
        if (a.kind === 'worker') this.sendPlane(a)
        this.run(a, lifeOf(this, a))
      }
    }
    const auto = state.control === 'auto'
    if (auto !== this.auto) {
      this.auto = auto
      if (auto) this.run(you, bossLife(this, you))
      else if (you.carry === null) this.run(you, null)
    }
    this.scene = {
      ...this.scene, name: state.name, jobs: state.jobs, workers: state.workers, busy: Object.values(live).filter((l) => l.working).length,
      applause: state.workers.reduce((n, w) => n + w.feedback.filter((f) => f.kind === 'applause').length, 0)
    }
  }

  liveOf(id: string): Live {
    return this.live[id] ?? NOBODY
  }

  workerOf(id: string): Worker | undefined {
    return this.state.workers.find((w) => w.id === id)
  }

  private someone(id: string, kind: Actor['kind'], name: string, look: LookSpec): Actor {
    let a = this.actors.get(id)
    if (!a) {
      const seed = [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7)
      a = {
        id, kind, name, look, x: DOOR.x, y: DOOR.y - 20, dir: 'down', stride: 0, moving: false, arms: 'down', face: 'plain', sitting: false, stand: null, z: null, where: kind === 'worker' ? 'home' : 'here', script: null, carry: null,
        up: '', open: false, mate: null, say: null, working: false, fresh: this.started && kind === 'worker', gone: false, thoughtAt: this.liveOf(id).thoughtAt, pace: 0.9 + (seed % 21) / 100, seed
      }
      this.actors.set(id, a)
      if (this.started && kind === 'worker') a.script = workerLife(this, a)
    }
    return a
  }

  /** Put everybody where they'd be by now, without the walk. */
  private settle(): void {
    const now = Date.now()
    const desk = (a: Actor) => { const p = this.deskOf(a.id); if (p) this.sitAt(a, p) }
    for (const a of this.actors.values()) {
      const l = this.liveOf(a.id)
      a.working = l.working
      if (a.kind === 'you') {
        const at = this.anywhere() ?? tileOf(DOOR)
        Object.assign(a, spot(at.x, at.y))
        a.script = this.state.control === 'auto' ? bossLife(this, a) : null
      } else if (a.kind === 'manager') {
        desk(a)
        a.script = managerLife(this, a)
      } else {
        const w = this.workerOf(a.id)!
        if (l.working || now - w.lastWorkAt < HOME_AFTER) {
          a.where = 'here'
          this.park(a.id, w.car)
          const at = this.anywhere()
          if (l.working || a.seed % 3 || !at) desk(a)
          else Object.assign(a, spot(at.x, at.y))
        }
        a.script = workerLife(this, a)
      }
    }
    this.auto = this.state.control === 'auto'
    const c = this.anywhere() ?? { x: 30, y: 25 }
    Object.assign(this.cat, spot(c.x, c.y))
    this.cat.script = catLife(this)
    this.streets = [traffic(this)]
    this.started = true
  }

  /* ---------- For life.ts ---------- */

  /** Do something else from now on (null: nothing). Whatever they had in hand or sat on is let go. */
  run(a: Actor, script: Script | null): void {
    a.script?.return(undefined)
    this.release(a)
    a.script = script
  }

  release(a: Actor): void {
    const mate = a.mate ? this.actors.get(a.mate) : null
    if (mate?.mate === a.id) mate.mate = null
    a.mate = null
    for (const [k, who] of this.taken) if (who === a.id) this.taken.delete(k)
    if (a.stand) Object.assign(a, a.stand)
    Object.assign(a, { stand: null, z: null, sitting: false, moving: false, arms: 'down', face: 'plain', carry: null, open: false, up: '' })
  }

  items(...ids: string[]): Placed[] {
    return this.state.items.filter((p) => ids.includes(p.item))
  }

  deskOf(id: string): Placed | undefined {
    return id === MANAGER ? this.state.items.find((p) => p.item === 'manager') : this.state.items.find((p) => p.item === 'desk' && p.worker === id)
  }

  /** The chair at a desk: the tile it's on, and where its owner sits. */
  chair(p: Placed): { tile: Point; x: number; y: number; dir: Dir; z: number } {
    const wide = sizeOf(p).w * T
    return { tile: { x: p.x + 1, y: p.y + (p.turn ? 0 : 1) }, x: p.x * T + wide / 2, y: p.y * T + (p.turn ? 12 : 25), dir: p.turn ? 'down' : 'up', z: p.y * T + (p.turn ? 12 : 26) }
  }

  /** Whether somebody sits at their own desk. */
  seated(id: string): boolean {
    const a = this.actors.get(id)
    const p = this.deskOf(id)
    if (!a || !p || a.where !== 'here' || !a.sitting) return false
    const c = this.chair(p)
    return Math.abs(a.x - c.x) < 2 && Math.abs(a.y - c.y) < 2
  }

  sitAt(a: Actor, p: Placed): void {
    const c = this.chair(p)
    a.stand = spot(c.tile.x, c.tile.y)
    Object.assign(a, { x: c.x, y: c.y, dir: c.dir, z: c.z, sitting: true, moving: false })
  }

  standUp(a: Actor): void {
    if (a.stand) Object.assign(a, a.stand)
    Object.assign(a, { stand: null, z: null, sitting: false, arms: 'down' })
  }

  isFree(x: number, y: number, who?: string): boolean {
    const f = floorOf(this.state.tier)
    const by = this.taken.get(`@${x},${y}`)
    return x >= f.x && y >= f.y && x < f.x + f.w && y < f.y + f.h && !this.blocked[y * 60 + x] && (!by || by === who)
  }

  claim(a: Actor, key: string): boolean {
    const by = this.taken.get(key)
    if (by && by !== a.id) return false
    this.taken.set(key, a.id)
    return true
  }

  /** A free tile indoors, not in the doorway. */
  anywhere(): Point | null {
    const f = floorOf(this.state.tier)
    for (let i = 0; i < 40; i++) {
      const x = f.x + Math.floor(Math.random() * f.w)
      const y = f.y + 1 + Math.floor(Math.random() * (f.h - 1))
      if (this.isFree(x, y) && !(y >= f.y + f.h - 1 && Math.abs(x - 29.5) < 3) && !this.state.items.some((p) => (p.item === 'desk' || p.item === 'manager') && x >= p.x && x < p.x + 4 && y >= p.y && y < p.y + 2)) return { x, y }
    }
    return null
  }

  /** Where to stand to use something, and which way to look. */
  beside(p: Placed, a: Actor, far = 0): { x: number; y: number; dir: Dir } | null {
    const { w, h } = sizeOf(p)
    const wall = ITEM[p.item].kind === 'wall'
    const top = wall ? floorOf(this.state.tier).y - 1 : p.y
    const mid = p.x + ((w - 1) >> 1)
    const list: { x: number; y: number; dir: Dir }[] = []
    const cols = [mid, mid + 1, mid - 1].filter((x) => x >= p.x && x < p.x + w)
    if (!p.turn || wall) for (let d = far; d < far + 2; d++) for (const x of cols) list.push({ x, y: top + (wall ? 1 : h) + d, dir: 'up' })
    if (!wall) {
      list.push({ x: p.x - 1, y: p.y + h - 1, dir: 'right' }, { x: p.x + w, y: p.y + h - 1, dir: 'left' })
      for (const x of cols) list.push({ x, y: p.y - 1, dir: 'down' }, { x, y: p.y + h, dir: 'up' })
    }
    return list.find((s) => this.isFree(s.x, s.y, a.id)) ?? null
  }

  /** The free tile closest to somebody or something that a person can stand on to talk to them. */
  next(to: Point, a: Actor): { x: number; y: number; dir: Dir } | null {
    const at = tileOf(to)
    const list: { x: number; y: number; dir: Dir }[] = []
    for (const [dx, dy, dir] of [[1, 0, 'left'], [-1, 0, 'right'], [2, 0, 'left'], [-2, 0, 'right'], [0, 1, 'up'], [1, 1, 'left'], [-1, 1, 'right'], [0, -1, 'down'], [0, 2, 'up']] as [number, number, Dir][]) list.push({ x: at.x + dx, y: at.y + dy, dir })
    return list.find((s) => this.isFree(s.x, s.y, a.id)) ?? null
  }

  *walk(a: Mover, to: Point, run = false): Script<boolean> {
    for (let tries = 0; tries < 6; tries++) {
      const from = tileOf(a)
      const end = spot(to.x, to.y)
      const path = from.x === to.x && from.y === to.y ? [end] : route(this.blocked, from, to)
      if (!path) return false
      if (this.still) { Object.assign(a, end); yield; return true }
      const seen = this.version
      while (path.length && seen === this.version) {
        const dt: number = yield
        let left = (run ? 92 : 48) * a.pace * dt
        while (left > 0 && path.length) {
          const p = path[0]
          const dx = p.x - a.x
          const dy = p.y - a.y
          const d = Math.hypot(dx, dy)
          if (d > 0.01) a.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up'
          const m = Math.min(left, d)
          if (d <= left) { a.x = p.x; a.y = p.y; path.shift() } else { a.x += (dx / d) * m; a.y += (dy / d) * m }
          a.stride += m
          left -= Math.max(m, 0.01)
        }
        a.moving = path.length > 0
      }
      a.moving = false
      if (!path.length) return true
    }
    return false
  }

  /** Hold a pose for a while; two poses take turns `rate` times a second. */
  *hold(a: Actor, secs: number, arms: Arms | [Arms, Arms] = 'down', rate = 2): Script {
    const end = this.t + secs
    while (this.t < end) {
      a.arms = typeof arms === 'string' ? arms : arms[Math.floor(this.t * rate) % 2]
      yield
    }
  }

  say(a: Actor, text: string, secs = 2.4, icon: Icon | null = null, thought = false): void {
    a.say = { text: fontText(text), icon, thought, t: 0, secs }
  }

  /** Small signs rising from somebody's head. */
  puff(at: Point, icon: Icon, n = 1, up = 30): void {
    if (this.still) return
    for (let i = 0; i < n; i++) this.bits.push({ kind: 'icon', icon, c: '', x: at.x + (Math.random() - 0.5) * (n > 1 ? 20 : 4), y: at.y - up - Math.random() * 6, vx: (Math.random() - 0.5) * 8, vy: -14 - Math.random() * 8, g: 0, t: -i * 0.12, secs: 1.3 })
  }

  /** Coins from one place to another. */
  coins(from: Point, to: Point, n: number, then?: () => void): void {
    if (this.still) { then?.(); return }
    for (let i = 0; i < n; i++) this.bits.push({ kind: 'coin', c: '', x: from.x, y: from.y, vx: 0, vy: 0, g: 0, t: -i * 0.07, secs: 0.55, from: { x: from.x + (Math.random() - 0.5) * 6, y: from.y }, to: { x: to.x + (Math.random() - 0.5) * 8, y: to.y }, arc: 16 + Math.random() * 8, then: i === n - 1 ? then : undefined })
  }

  note(at: Point, text: string, c = '#fff2a8'): void {
    this.bits.push({ kind: 'text', text: fontText(text), c, x: at.x, y: at.y, vx: 0, vy: -13, g: 0, t: 0, secs: 1.8 })
  }

  /** A dart or a ball, from a hand to somewhere. */
  throwAt(from: Point, to: Point, c: string, secs = 0.3, arc = 5): void {
    if (!this.still) this.bits.push({ kind: 'ball', c, x: from.x, y: from.y, vx: 0, vy: 0, g: 0, t: 0, secs, from, to, arc })
  }

  drops(at: Point): void {
    if (!this.still) this.bits.push({ kind: 'drop', c: '#58a8d8', x: at.x, y: at.y, vx: (Math.random() - 0.5) * 10, vy: 6, g: 120, t: 0, secs: 0.35 })
  }

  /** A paper plane with the job, from the manager to its worker. */
  private sendPlane(a: Actor): void {
    const from = this.deskOf(MANAGER)
    const desk = this.deskOf(a.id)
    if (!from || !desk || this.still) return
    const f = { x: from.x * T + 32, y: from.y * T + 2 }
    this.bits.push({ kind: 'plane', c: '', ...f, vx: 0, vy: 0, g: 0, t: 0, secs: 1.4, from: f, to: { x: desk.x * T + 24, y: desk.y * T + 4 }, arc: 40 })
  }

  /** What they just wrote goes on the pile. */
  private newSheet(a: Actor, l: Live): void {
    const p = this.deskOf(a.id)
    if (!p) return
    this.say(a, l.thought.replace(/[*_`#>]/g, '').replace(/\s+/g, ' ').slice(0, 90), 4.5, null, true)
    if (this.still) return
    const from = { x: p.x * T + 30, y: p.y * T + (p.turn ? 14 : 4) }
    this.bits.push({ kind: 'sheet', c: '', ...from, vx: 0, vy: 0, g: 0, t: 0, secs: 0.7, from, to: { x: p.x * T + 6, y: p.y * T + (p.turn ? 18 : 6) }, arc: 14 })
  }

  safe(): { p: Placed; mouth: Point } | null {
    const p = this.items('safe')[0]
    return p ? { p, mouth: { x: p.x * T + 24, y: p.y * T - 4 } } : null
  }

  /** Tiles in front of the safe that are under coins. */
  get pile(): number {
    return coinsOutside(this.state.funds) ? 1 : 0
  }

  /* ---------- Cars ---------- */

  park(id: string, spec: CarSpec): Car {
    const free = SPACES.find((x) => !this.cars.some((c) => Math.abs(c.x - x) < 4 && c.dir === 'up' && !c.moving) && ![...this.spaces.entries()].some(([who, s]) => who !== id && s === x)) ?? SPACES[SPACES.length - 1]
    const x = this.spaces.get(id) ?? free
    this.spaces.set(id, x)
    const c: Car = { id, spec, x, y: OUT.park + 46, dir: 'up', v: 0, moving: false, seq: 0, flash: 0 }
    this.cars.push(c)
    return c
  }

  spaces = new Map<string, number>()
  /** Everybody keeps the same space. */
  spaceOf(id: string): number {
    let x = this.spaces.get(id)
    if (x === undefined) {
      const used = new Set(this.spaces.values())
      x = SPACES.find((s) => !used.has(s)) ?? SPACES[SPACES.length - 1]
      this.spaces.set(id, x)
    }
    return x
  }

  /** Just out of sight, on the right (1) or left (-1). */
  edge(side: 1 | -1): number {
    const half = this.canvas.width / this.zoom / 2
    return side > 0 ? clamp(this.cam.x + half + 70, WW + 60, WW + PAD.x + 60) : clamp(this.cam.x - half - 70, -PAD.x - 60, -60)
  }

  *drive(c: Car, legs: { x?: number; y?: number; dir: Dir; max: number }[]): Script {
    c.seq = ++this.seq
    c.moving = true
    for (let i = 0; i < legs.length; i++) {
      const l = legs[i]
      // Turning keeps the middle of the car where it was.
      const long = (d: Dir) => d === 'left' || d === 'right'
      if (long(c.dir) !== long(l.dir)) c.y += long(l.dir) ? -8 : 8
      c.dir = l.dir
      const x = l.x ?? c.x
      const y = l.y ?? c.y
      if (this.still) { c.x = x; c.y = y; continue }
      for (;;) {
        const d = Math.abs(x - c.x) + Math.abs(y - c.y)
        if (d < 0.4) break
        const dt: number = yield
        // Gently into a parking space, briskly round a corner,
        // and faster when a job is waiting
        const rush = this.liveOf(c.id).working ? 1.7 : 1
        const want = this.inTheWay(c, x - c.x, y - c.y) ? 0 : Math.min(l.max, 14 + d * (i === legs.length - 1 ? 1.6 : 4)) * rush
        c.v = clamp(want, c.v - 260 * rush * dt, c.v + 90 * rush * dt)
        const m = Math.min(d, c.v * dt)
        c.x += Math.sign(x - c.x) * Math.min(m, Math.abs(x - c.x))
        c.y += Math.sign(y - c.y) * Math.min(m, Math.abs(y - c.y))
      }
      c.x = x
      c.y = y
    }
    c.v = 0
    c.moving = false
  }

  /** Another car that set off earlier is close ahead. */
  private inTheWay(c: Car, dx: number, dy: number): boolean {
    return this.cars.some((o) => {
      if (o === c || !o.moving || o.seq > c.seq) return false
      const ax = o.x - c.x
      const ay = o.y - c.y
      if (Math.abs(dx) > Math.abs(dy)) return Math.abs(ay) < 14 && Math.sign(ax) === Math.sign(dx) && Math.abs(ax) < 62
      return Math.abs(ax) < 40 && Math.sign(ay || dy) === Math.sign(dy) && Math.abs(ay) < 46
    })
  }

  private dismiss(a: Actor): void {
    a.gone = true
    if (a.where === 'home') { this.actors.delete(a.id); this.spaces.delete(a.id); return }
    if (a.where === 'here') this.run(a, workerLife(this, a))
  }

  /** Another person or car that comes and goes on its own. */
  street(s: Script): void {
    this.streets.push(s)
  }

  visitor(look: LookSpec): Actor {
    return this.someone(COURIER, 'courier', 'Courier', look)
  }

  /* ---------- What the view asks for ---------- */

  /** The player hands out wages now. */
  payEveryone(): void {
    const you = this.actors.get(YOU)!
    this.run(you, payRound(this, you))
  }

  /** Send the player to something to use it. What they carry stays in their hands. */
  send(hit: Hit): void {
    const you = this.actors.get(YOU)!
    this.told(you, orderTo(this, you, hit, you.carry))
  }

  private told(you: Actor, script: Script | null): void {
    const had = you.carry
    this.run(you, script)
    if (had === 'wages' || had === 'sack') you.carry = had
  }

  /** Show how they take it. */
  cheer(id: string, kind: 'applause' | 'criticism'): void {
    const a = this.actors.get(id)
    const you = this.actors.get(YOU)!
    this.puff(you, kind === 'applause' ? 'clap' : 'angry', kind === 'applause' ? 3 : 1)
    if (!a || a.where !== 'here') return
    const line = kind === 'applause' ? ['Thank you!', 'Yes!', 'That means a lot'][a.seed % 3] : ['Got it.', 'I’ll fix that', 'Fair point'][a.seed % 3]
    this.puff(a, kind === 'applause' ? 'heart' : 'sweat', kind === 'applause' ? 6 : 2)
    this.say(a, line, 2.6)
    a.face = kind === 'applause' ? 'happy' : 'sad'
  }

  /** Bring somebody or something into the middle. */
  show(id: string): void {
    const a = this.actors.get(id)
    const d = this.deskOf(id)
    const p = a?.where === 'here' ? { x: a.x, y: a.y - 14 } : d ? { x: d.x * T + 24, y: d.y * T + 12 } : null
    this.follow = id === YOU
    if (!p) return
    // The view only moves for somebody who can't be seen from where it is.
    const from = this.moved || this.zoomedByHand ? this.goal ?? this.cam : this.overview()
    const i = this.insetTo
    const w = (this.canvas.width - (i.left + i.right) * this.dpr) / this.zoom / 2 - 30
    const h = (this.canvas.height - (i.top + i.bottom) * this.dpr) / this.zoom / 2 - 24
    this.goal = Math.abs(p.x - from.x) < w && Math.abs(p.y - from.y) < h ? { ...from } : p
  }

  build(on: boolean, ghost: Ghost | null): void {
    this.building = on
    this.ghost = ghost
    this.last = 0
  }

  insets(i: { left: number; right: number; top: number; bottom: number }): void {
    if (this.still || !this.sized) this.inset = { ...i }
    this.insetTo = i
    this.last = 0
  }

  /** Back to the whole office, unless the player moved the camera there themselves. */
  home(): void {
    if (this.moved || this.zoomedByHand || this.follow) return
    this.goal = this.overview()
  }

  private overview(): Point {
    return { x: DOOR.x, y: (floorOf(this.state.tier).y * T - WALL_H + DOOR.y + 26) / 2 }
  }

  resize(w: number, h: number, dpr: number): void {
    this.dpr = dpr
    this.canvas.width = Math.max(1, Math.round(w * dpr))
    this.canvas.height = Math.max(1, Math.round(h * dpr))
    this.sized = true
    if (this.zoomedByHand) this.zoomTo(this.zoom)
    else this.fitZoom()
    this.draw()
  }

  private get minZoom(): number {
    return Math.max(1, Math.ceil(Math.max(this.canvas.width / (WW + PAD.x * 2), this.canvas.height / (WH + PAD.y * 2))))
  }

  /** As close as possible with the whole building in view. */
  fitZoom(): void {
    const f = floorOf(this.state.tier)
    const i = this.insetTo
    const w = this.canvas.width - (i.left + i.right) * this.dpr
    const h = this.canvas.height - (i.top + i.bottom) * this.dpr
    this.zoom = clamp(Math.floor(Math.min(w / (f.w * T + 14), h / (f.h * T + WALL_H + 30))), Math.max(this.minZoom, 1), 6)
    this.cam = this.overview()
    this.goal = null
    this.follow = false
    this.zoomedByHand = false
    this.moved = false
    this.host.zoomed(this.zoom, this.minZoom, MAX_ZOOM)
  }

  zoomTo(z: number, at?: { x: number; y: number }): void {
    const old = at ? this.toWorld(at.x, at.y) : null
    this.zoom = clamp(Math.round(z), this.minZoom, MAX_ZOOM)
    this.zoomedByHand = true
    if (old && at) {
      const now = this.toWorld(at.x, at.y)
      this.cam.x += old.x - now.x
      this.cam.y += old.y - now.y
    }
    this.goal = null
    this.host.zoomed(this.zoom, this.minZoom, MAX_ZOOM)
  }

  /* ---------- Mouse and keys. Coordinates are CSS pixels in the canvas. ---------- */

  private middle(): { x: number; y: number } {
    return { x: this.canvas.width / 2 + ((this.inset.left - this.inset.right) / 2) * this.dpr, y: this.canvas.height / 2 + ((this.inset.top - this.inset.bottom) / 2) * this.dpr }
  }

  private toWorld(x: number, y: number): Point {
    const m = this.middle()
    return { x: this.cam.x + (x * this.dpr - m.x) / this.zoom, y: this.cam.y + (y * this.dpr - m.y) / this.zoom }
  }

  private toScreen(x: number, y: number): Point {
    const m = this.middle()
    return { x: ((x - this.cam.x) * this.zoom + m.x) / this.dpr, y: ((y - this.cam.y) * this.zoom + m.y) / this.dpr }
  }

  private hitAt(p: Point): Area | null {
    let best: Area | null = null
    for (const a of this.areas) if (p.x >= a.x && p.y >= a.y && p.x < a.x + a.w && p.y < a.y + a.h && (!best || a.z >= best.z)) best = a
    return best
  }

  pointerDown(x: number, y: number): void {
    this.drag = { x, y, cx: this.cam.x, cy: this.cam.y, moved: false }
  }

  pointerMove(x: number, y: number): void {
    this.mouse = { x, y }
    const d = this.drag
    if (!d) return
    if (!d.moved && Math.hypot(x - d.x, y - d.y) < 5) return
    d.moved = true
    this.moved = true
    this.follow = false
    this.goal = null
    this.cam.x = d.cx - ((x - d.x) * this.dpr) / this.zoom
    this.cam.y = d.cy - ((y - d.y) * this.dpr) / this.zoom
  }

  pointerUp(x: number, y: number): void {
    const d = this.drag
    this.drag = null
    if (!d || d.moved) return
    const p = this.toWorld(x, y)
    if (this.building) {
      if (this.ghost) { const t = this.ghostTile(p); this.host.place(t.x, t.y); return }
      const it = this.hitAt(p)
      if (it?.hit.kind === 'item') this.host.lift(it.hit.id)
      return
    }
    const a = this.hitAt(p)
    if (a) {
      this.host.open(a.hit)
      if (!this.auto && a.hit.kind !== 'papers' && !(a.hit.kind === 'person' && a.hit.id === YOU)) this.send(a.hit)
      return
    }
    if (this.auto) return
    // Walk there
    const you = this.actors.get(YOU)!
    const t = tileOf({ x: p.x, y: p.y + 1 })
    if (t.x >= 0 && t.y >= 0 && t.x < 60 && t.y < 46 && !this.blocked[t.y * 60 + t.x]) {
      this.told(you, walkTo(this, you, t))
      this.follow = true
    }
  }

  pointerLeave(): void {
    this.mouse = null
    if (this.drag && !this.drag.moved) this.drag = null
    this.setTip(null)
  }

  /** Keys the office uses; true when it took one. */
  key(code: string, down: boolean): boolean {
    const move = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' }[code]
    if (move) {
      if (down) this.keys.add(move)
      else this.keys.delete(move)
      if (down && this.auto) this.host.manual()
      return true
    }
    if (code === 'ShiftLeft' || code === 'ShiftRight') { if (down) this.keys.add('run'); else this.keys.delete('run'); return true }
    if (!down) return false
    if (code === 'KeyE' || code === 'Space' || code === 'Enter') { this.act(); return true }
    if (code === 'Equal' || code === 'NumpadAdd') { this.zoomTo(this.zoom + 1); return true }
    if (code === 'Minus' || code === 'NumpadSubtract') { this.zoomTo(this.zoom - 1); return true }
    return false
  }

  letGoKeys(): void {
    this.keys.clear()
  }

  /** The player moves with the keys, sliding along walls and furniture. */
  private steer(you: Actor, dt: number): void {
    const dx = (this.keys.has('right') ? 1 : 0) - (this.keys.has('left') ? 1 : 0)
    const dy = (this.keys.has('down') ? 1 : 0) - (this.keys.has('up') ? 1 : 0)
    if (!dx && !dy) { if (!you.script) you.moving = false; return }
    if (you.script) this.told(you, null)
    if (you.stand) this.standUp(you)
    you.arms = 'down'
    const v = (this.keys.has('run') ? 128 : 76) * dt * (dx && dy ? 0.71 : 1)
    const ok = (x: number, y: number) => [-5, 5].every((ox) => [-6, -1].every((oy) => { const t = { x: Math.floor((x + ox) / T), y: Math.floor((y + oy) / T) }; return t.x >= 0 && t.y >= 0 && t.x < 60 && t.y < 46 && !this.blocked[t.y * 60 + t.x] }))
    const stuck = !ok(you.x, you.y)
    if (dx && (stuck || ok(you.x + dx * v, you.y))) you.x += dx * v
    if (dy && (stuck || ok(you.x, you.y + dy * v))) you.y += dy * v
    you.dir = dx ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up'
    you.moving = true
    you.stride += v
    this.follow = true
    this.goal = null
  }

  /** What the player would use right now, and what that's called. */
  private reach(): { hit: Hit; text: string; at: Point } | null {
    const you = this.actors.get(YOU)!
    if (this.auto || you.script || this.building) return null
    let best: { hit: Hit; text: string; at: Point; d: number } | null = null
    const offer = (hit: Hit, text: string, at: Point, d: number, max = 26) => { if (d < max && (!best || d < best.d)) best = { hit, text, at, d } }
    const far = (x: number, y: number) => Math.hypot(x - you.x, y - you.y)
    const pay = you.carry === 'wages'
    if (this.atDoor > 0 && !you.carry) offer({ kind: 'sacks' }, `Carry in ${amountText(this.atDoor)}`, { x: DOOR.x + 32, y: DOOR.y + 12 }, far(DOOR.x + 32, DOOR.y + 22) - 6)
    for (const a of this.actors.values()) {
      if (a.id === YOU || a.where !== 'here' || a.kind === 'courier') continue
      const w = this.workerOf(a.id)
      offer({ kind: 'person', id: a.id }, pay && w && w.owed > 0 ? `Pay ${a.name} ${amountText(w.owed)}` : `Talk to ${a.name}`, { x: a.x, y: a.y - 36 }, far(a.x, a.y) - (pay && w?.owed ? 10 : 0), 34)
    }
    for (const p of this.state.items) {
      const it = ITEM[p.item]
      if (!it || it.kind === 'floor' || p.item === 'desk' && !p.worker) continue
      const { w, h } = sizeOf(p)
      const wall = it.kind === 'wall'
      const top = wall ? floorOf(this.state.tier).y * T - 6 : p.y * T
      const bottom = wall ? top + 6 : (p.y + h) * T
      const d = Math.hypot(Math.max(p.x * T - you.x, 0, you.x - (p.x + w) * T), Math.max(top - you.y, 0, you.y - 6 - bottom))
      const owner = p.worker ? this.workerOf(p.worker) : null
      const text = p.item === 'safe' ? (you.carry === 'sack' ? 'Put it in the safe' : pay ? 'Put the wages back' : 'Open the safe') : p.item === 'manager' ? 'Look at Claude’s desk' : owner ? `Look at ${owner.name}’s desk` : it.gives || p.item === 'board' || p.item === 'plant' ? it.name : ''
      if (text) offer({ kind: 'item', id: p.id }, text, { x: (p.x + w / 2) * T, y: wall ? top - 34 : p.y * T - (h > 1 ? 14 : 22) }, d + 4 + (it.gives || p.item === 'safe' ? 0 : 3), 20)
    }
    return best
  }

  private act(): void {
    const r = this.reach()
    if (!r) return
    const you = this.actors.get(YOU)!
    if (r.hit.kind === 'person') {
      const w = this.workerOf(r.hit.id)
      if (you.carry === 'wages' && w && w.owed > 0) { this.handPay(you, w); return }
      this.host.open(r.hit)
      return
    }
    if (r.hit.kind === 'item') {
      const p = this.state.items.find((x) => x.id === (r.hit as { id: string }).id)
      if (p?.worker || p?.item === 'manager' || p?.item === 'board') { this.host.open(r.hit); return }
    }
    this.send(r.hit)
  }

  /** An envelope from the player to somebody. */
  handPay(you: Actor, w: Worker): void {
    const a = this.actors.get(w.id)
    const at = a?.where === 'here' ? a : null
    const desk = this.deskOf(w.id)
    const to = at ? { x: at.x, y: at.y - 14 } : desk ? { x: desk.x * T + 24, y: desk.y * T + 4 } : { x: you.x, y: you.y }
    this.coins({ x: you.x, y: you.y - 14 }, to, clamp(Math.ceil(w.owed / 1e6), 3, 12))
    // Above what they say
    this.note({ x: to.x, y: at ? at.y - (at.sitting ? 52 : 59) : to.y - 20 }, `+${amountText(w.owed)}`)
    if (at) { this.say(at, ['Thanks, boss!', 'Payday!', 'Nice.'][at.seed % 3], 2); if (!at.sitting) at.face = 'happy' }
    this.host.pay(w.id)
  }

  /* ---------- The loop ---------- */

  start(): void {
    cancelAnimationFrame(this.raf)
    this.last = performance.now()
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop)
      const calm = !this.busyNow()
      const wait = this.still ? 200 : calm ? 80 : 32
      const ms = now - this.last
      if (ms < wait - 2) return
      this.last = now
      this.step(Math.min(0.12, ms / 1000))
      this.draw()
    }
    this.raf = requestAnimationFrame(loop)
  }

  stop(): void {
    cancelAnimationFrame(this.raf)
  }

  private busyNow(): boolean {
    if (this.inset.right !== this.insetTo.right || this.inset.left !== this.insetTo.left) return true
    if (this.bits.length || this.keys.size || this.drag || this.goal || this.building || this.mouse) return true
    if (this.cars.some((c) => c.moving)) return true
    for (const a of this.actors.values()) if (a.where === 'here' && (a.moving || a.working || a.say)) return true
    return this.cat.moving
  }

  /** Move time on. Public for tests, which can fast-forward. */
  step(dt: number): void {
    this.t += dt
    const s = this.scene
    s.t = this.t
    if (this.t > this.slow) { this.slow = this.t + 1; s.now = new Date(); s.dark = darkness(s.now); this.report() }
    s.used = new Set([...this.taken.keys()].filter((k) => k[0] !== '@').map((k) => k.split(':')[0]))
    const you = this.actors.get(YOU)!
    this.steer(you, dt)
    for (const a of [...this.actors.values()]) {
      if (a.say && (a.say.t += dt) > a.say.secs) { a.say = null; if (a.face === 'happy' || a.face === 'sad') a.face = 'plain' }
      if (!a.script) continue
      const r = a.script.next(dt)
      if (r.done) {
        // Lives start over; orders just end.
        if (a.kind === 'courier' || (a.gone && a.where !== 'here')) { this.actors.delete(a.id); if (a.kind === 'worker') this.spaces.delete(a.id); continue }
        const c = a.carry
        this.release(a)
        if (a.kind === 'you' && !this.auto && (c === 'wages' || c === 'sack')) a.carry = c
        a.script = lifeOf(this, a)
      }
    }
    this.cat.script?.next(dt)
    if (this.cat.moving) this.cat.pose = Math.floor(this.cat.stride / 5) % 2 ? 'walk1' : 'walk0'
    // A script may start another one, so new ones are collected separately.
    const streets = this.streets
    this.streets = []
    const on = streets.filter((x) => !x.next(dt).done)
    this.streets.unshift(...on)
    for (const c of this.cars) c.flash = Math.max(0, c.flash - dt)
    // The door opens for whoever is close
    const near = [...this.actors.values()].some((a) => a.where === 'here' && Math.abs(a.x - DOOR.x) < 20 && Math.abs(a.y - DOOR.y) < 26)
    this.door = clamp(this.door + (near ? 5 : -3) * dt, 0, 1)
    this.bits = this.bits.filter((b) => {
      b.t += dt
      if (b.t < 0) return true
      if (b.to && b.from) {
        const k = Math.min(1, b.t / b.secs)
        b.x = b.from.x + (b.to.x - b.from.x) * k
        b.y = b.from.y + (b.to.y - b.from.y) * k - Math.sin(k * Math.PI) * (b.arc ?? 0)
      } else { b.vy += b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt }
      if (b.t < b.secs) return true
      b.then?.()
      return false
    })
    // Panels slide in and out, and the view with them
    const slide = 1 - Math.exp(-dt * 10)
    for (const k of ['left', 'right', 'top', 'bottom'] as const) { const d = this.insetTo[k] - this.inset[k]; this.inset[k] += Math.abs(d) < 0.5 ? d : d * slide }
    // Camera
    if (this.follow && you.where === 'here') {
      const k = this.zoom
      const mx = this.canvas.width / k / 6
      const my = this.canvas.height / k / 7
      const gx = clamp(this.cam.x, you.x - mx, you.x + mx)
      const gy = clamp(this.cam.y, you.y - 12 - my, you.y - 12 + my)
      const e = this.still ? 1 : 1 - Math.exp(-dt * 7)
      this.cam.x += (gx - this.cam.x) * e
      this.cam.y += (gy - this.cam.y) * e
    } else if (this.goal) {
      const e = this.still ? 1 : 1 - Math.exp(-dt * 6)
      this.cam.x += (this.goal.x - this.cam.x) * e
      this.cam.y += (this.goal.y - this.cam.y) * e
      if (Math.hypot(this.goal.x - this.cam.x, this.goal.y - this.cam.y) < 0.5) this.goal = null
    }
    this.clampCam()
  }

  private clampCam(): void {
    const m = this.middle()
    const lim = (v: number, before: number, after: number, lo: number, hi: number) => (after + before > hi - lo ? (lo + hi) / 2 : clamp(v, lo + before, hi - after))
    this.cam.x = lim(this.cam.x, m.x / this.zoom, (this.canvas.width - m.x) / this.zoom, -PAD.x, WW + PAD.x)
    this.cam.y = lim(this.cam.y, m.y / this.zoom, (this.canvas.height - m.y) / this.zoom, -PAD.y, WH + PAD.y)
  }

  /** Tell the view what everybody is up to. */
  private report(): void {
    const out: Record<string, string> = {}
    for (const a of this.actors.values()) if (a.kind !== 'courier') out[a.id] = a.where === 'home' ? 'At home' : a.where === 'car' ? (a.gone ? 'Leaving' : a.up || 'On the way') : a.up
    const key = JSON.stringify(out)
    if (key === this.doingKey) return
    this.doingKey = key
    this.host.doing(out)
  }

  /* ---------- Drawing ---------- */

  private paintGround(): void {
    const { tier, wall, floor, items } = this.state
    this.ground = makeGround(tier, wall, floor)
    this.front = makeFront(tier)
    const g = this.ground.getContext('2d')!
    g.setTransform(1, 0, 0, 1, PAD.x, PAD.y)
    const fy = floorOf(tier).y * T
    for (const p of items) {
      const kind = ITEM[p.item]?.kind
      const s = kind === 'wall' || kind === 'floor' ? sprite(p) : null
      if (s) g.drawImage(s.img, p.x * T + s.dx, (kind === 'wall' ? fy : p.y * T) + s.dy)
    }
  }

  /** The desk somebody has today. The same object as long as nothing changed, so its pictures can be kept. */
  workspace(id: string): Workspace {
    if (id === MANAGER) return MANAGER_DESK
    const w = this.workerOf(id)
    const key = w ? JSON.stringify([w.wish, w.bought]) : ''
    let d = this.desks.get(id)
    if (!d || d.key !== key) this.desks.set(id, (d = { key, ws: w ? workspaceOf(w) : PLAIN }))
    return d.ws
  }

  papersOf(id: string): number {
    return id === MANAGER ? this.state.manager.papers : this.workerOf(id)?.papers ?? 0
  }

  private ghostTile(p: Point): Point {
    const { w, h } = sizeOf(this.ghost!)
    return { x: Math.round(p.x / T - w / 2), y: ITEM[this.ghost!.item].kind === 'wall' ? 0 : Math.round(p.y / T - h / 2) }
  }

  draw(): void {
    const { canvas, ctx, buf, g, zoom } = this
    const m = this.middle()
    const left = this.cam.x - m.x / zoom
    const top = this.cam.y - m.y / zoom
    const x0 = Math.floor(left)
    const y0 = Math.floor(top)
    const k = this.dpr / zoom
    const i = this.inset
    this.sight = { x: left + i.left * k, y: top + i.top * k, w: canvas.width / zoom - (i.left + i.right) * k, h: canvas.height / zoom - (i.top + i.bottom) * k }
    const w = Math.ceil(canvas.width / zoom) + 2
    const h = Math.ceil(canvas.height / zoom) + 2
    if (buf.width !== w || buf.height !== h) { buf.width = w; buf.height = h }
    g.setTransform(1, 0, 0, 1, -x0, -y0)
    g.imageSmoothingEnabled = false
    g.fillStyle = '#7fb45a'
    g.fillRect(x0, y0, w, h)
    if (this.ground) g.drawImage(this.ground, -PAD.x, -PAD.y)
    const seen = (x: number, y: number, r = 60) => x > x0 - r && y > y0 - r && x < x0 + w + r && y < y0 + h + r
    const list: Drawn[] = []
    const lamps: Lamp[] = []
    this.areas = []
    const now = Date.now()
    const s = this.scene
    const fy = floorOf(this.state.tier).y * T
    for (const p of this.state.items) this.drawItem(p, fy, now, list, lamps)
    list.push({ z: this.cat.z ?? this.cat.y, draw: () => drawCat(g, this.cat.x, this.cat.y, this.cat.pose, this.cat.dir === 'left') })
    this.areas.push({ hit: { kind: 'cat' }, x: this.cat.x - 8, y: this.cat.y - 11, w: 16, h: 12, z: this.cat.y })
    for (const a of this.actors.values()) if (a.where === 'here' && seen(a.x, a.y)) this.drawActor(a, list)
    for (const c of this.cars) {
      if (!seen(c.x, c.y, 80)) continue
      list.push({ z: c.y, draw: () => drawCar(g, c.x, c.y, c.dir, c.spec, c.moving, this.t) })
      const long = c.dir === 'left' || c.dir === 'right'
      if (this.actors.get(c.id)?.kind === 'worker') this.areas.push({ hit: { kind: 'car', id: c.id }, x: c.x - (long ? 22 : 13), y: c.y - (long ? 24 : 42), w: long ? 44 : 26, h: long ? 24 : 42, z: c.y })
      if (c.moving || c.flash > 0) {
        const len = carLength(c.spec) / 2 + 16
        const [dx, dy] = { left: [-len, -8], right: [len, -8], up: [0, -56], down: [0, 8] }[c.dir]
        lamps.push({ x: c.x + dx, y: c.y + dy, r: 44, a: c.flash > 0 && Math.floor(this.t * 6) % 2 ? 0.2 : 0.75 })
      }
    }
    for (const x of lampPosts) { list.push({ z: OUT.road - 3, draw: () => drawLampPost(g, x, OUT.road - 3, s.dark > 0) }); if (s.dark > 0) lamps.push({ x, y: OUT.road - 36, r: 66, a: 0.8 }) }
    list.push({ z: DOOR.y + 3, draw: () => { if (this.front) g.drawImage(this.front.img, this.front.x, this.front.y); drawDoor(g, this.door) } })
    list.push({ z: OUT.path + 12, draw: () => drawSign(g, this.state.name) })
    if (this.atDoor > 0) {
      const n = clamp(Math.ceil(this.atDoor / 1.5e6), 1, 5)
      for (let i = 0; i < n; i++) { const x = DOOR.x + 27 + (i % 3) * 13 - (i > 2 ? 6 : 0); const y = DOOR.y + 24 + (i % 2) * 3 - (i > 2 ? 9 : 0); list.push({ z: y + (i > 2 ? 9.5 : 0), draw: () => drawSack(g, x, y, sackSize(this.atDoor)) }) }
      this.areas.push({ hit: { kind: 'sacks' }, x: DOOR.x + 18, y: DOOR.y + 4, w: 14 * Math.min(3, n) + 6, h: 26, z: DOOR.y + 40 })
    }
    list.sort((a, b) => a.z - b.z)
    for (const d of list) d.draw()
    for (const b of this.bits) if (b.t >= 0 && b.kind !== 'text' && b.kind !== 'icon') this.drawBit(b)
    if (s.dark > 0) lamps.push({ x: DOOR.x, y: DOOR.y + 10, r: 46, a: 0.7 })
    drawNight(g, { x: x0, y: y0, w, h }, s.dark, lamps, this.state.tier, 0.68)
    for (const b of this.bits) if (b.t >= 0 && (b.kind === 'text' || b.kind === 'icon')) this.drawBit(b)
    if (this.building) this.drawBuilding(fy)
    this.bubbles = []
    for (const a of [...this.actors.values()].filter((a) => a.where === 'here' && a.say).sort((a, b) => b.say!.t - a.say!.t)) this.drawBubble(a)
    const reach = this.reach()
    if (reach) this.drawPrompt(reach.text, reach.at)
    this.hover()
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(buf, 0, 0, w, h, Math.round((x0 - left) * zoom), Math.round((y0 - top) * zoom), w * zoom, h * zoom)
  }

  private drawItem(p: Placed, fy: number, now: number, list: Drawn[], lamps: Lamp[]): void {
    const { g, t } = this
    const it = ITEM[p.item]
    if (!it) return
    const lifted = this.ghost?.id === p.id
    const x = p.x * T
    const y = p.y * T
    if (p.item === 'desk' || p.item === 'manager') {
      const id = p.item === 'manager' ? MANAGER : p.worker ?? ''
      const l = this.liveOf(id)
      const a = this.actors.get(id)
      const wide = sizeOf(p).w * T
      const here = a?.where === 'here'
      const seated = this.seated(id)
      const ws = this.workspace(id)
      const papers = this.papersOf(id)
      const state = !here || !id ? 'off' : l.working && seated ? 'on' : 'rest'
      const view = { ws, tint: p.tint, turn: p.turn, papers, state, screens: l.screens, writing: seated && l.working && l.doing === 'think' } as const
      list.push({ z: y + (p.turn ? 31 : 15), draw: () => { if (lifted) g.globalAlpha = 0.35; drawDesk(g, x, y, view, t, now, wide); g.globalAlpha = 1 } })
      const chair = id === MANAGER ? '#9d4530' : id ? ws.pad.colors[1] : '#6b737d'
      if (!lifted) list.push({ z: y + (p.turn ? 11 : 31), draw: () => drawChair(g, x + wide / 2, y + (p.turn ? 14 : 31), chair, !p.turn) })
      const piles = pileSizes(papers)
      if (piles[1]) list.push({ z: y + 28, draw: () => drawPapers(g, x + 1, y + (p.turn ? 9 : 29), piles[1]) })
      if (piles[2]) list.push({ z: y + 28, draw: () => drawPapers(g, x + wide - 11, y + (p.turn ? 9 : 29), piles[2]) })
      if (id && p.item === 'desk' && !lifted) list.push({ z: y + 33, draw: () => namePlate(g, x + wide / 2, y + 33, this.workerOf(id)?.name ?? '') })
      this.areas.push({ hit: { kind: 'item', id: p.id }, x, y: y - 14, w: wide, h: 44, z: y + 14 })
      if (id && papers) {
        const off = (wide - 48) >> 1
        const hh = Math.min(15, Math.ceil(piles[0] * 0.8))
        this.areas.push({ hit: { kind: 'papers', id }, x: x + off - 1, y: y + (p.turn ? 20 : 8) - hh - 3, w: 13, h: hh + 6, z: y + 60 })
        if (piles[1]) this.areas.push({ hit: { kind: 'papers', id }, x: x - 1, y: y + (p.turn ? -8 : 12), w: 13, h: 19, z: y + 60 })
      }
      if (state === 'on') lamps.push({ x: x + wide / 2, y: y - 6, r: 34, a: 0.6, inside: true })
      if (ws.lamp !== 'none' && here) lamps.push({ x: x + 6, y: y - 4, r: 24, a: 0.55, inside: true })
      return
    }
    if (p.item === 'safe') {
      const base = y + T
      const n = this.state.funds
      list.push({ z: base - 1, draw: () => {
        if (lifted) g.globalAlpha = 0.35
        drawSafe(g, x + 2, base - SAFE_H, n, this.safeDoor)
        g.globalAlpha = 1
        drawCounter(g, x + 24, p.y * T === fy ? fy - WALL_H + 2 : base - SAFE_H - 16, n, t)
      } })
      if (coinsOutside(n)) list.push({ z: base + 9, draw: () => { const hh = drawPile(g, x + 24, base + 9, n); if (!this.still) glints(g, x + 4, base + 6 - hh, SAFE_W, hh, t, 5) } })
      this.areas.push({ hit: { kind: 'item', id: p.id }, x: x + 2, y: base - SAFE_H, w: SAFE_W, h: SAFE_H + (coinsOutside(n) ? 10 : 0), z: base })
      return
    }
    const q = sprite(p)
    const wall = it.kind === 'wall'
    const sx = x + (q?.dx ?? 0)
    const sy = q ? (wall ? fy : y) + q.dy : fy - 40
    if (wall) {
      // Its picture is on the wall already; only what moves is drawn.
      const o = q && p.item !== 'lights' ? 1 : 0
      const size = q ? { w: q.img.width, h: q.img.height } : neonSize(this.state.name)
      if (!lifted) drawLive(g, p, sx + o, sy + o, this.scene)
      else { g.fillStyle = 'rgba(20,10,5,0.35)'; g.fillRect(sx, sy, size.w, size.h) }
      this.areas.push({ hit: { kind: 'item', id: p.id }, x: sx, y: sy, ...size, z: fy - 10 })
    } else if (it.kind === 'floor') {
      if (this.building) this.areas.push({ hit: { kind: 'item', id: p.id }, x, y, w: it.w * T, h: it.h * T, z: 0 })
      return
    } else if (q) {
      const base = y + sizeOf(p).h * T
      list.push({ z: base - 1, draw: () => { if (lifted) g.globalAlpha = 0.35; g.drawImage(q.img, sx, sy); if (!lifted) drawLive(g, p, sx + 1, sy + 1, this.scene); g.globalAlpha = 1 } })
      this.areas.push({ hit: { kind: 'item', id: p.id }, x: sx, y: sy, w: q.img.width, h: q.img.height, z: base - 1 })
    }
    const l = lampOf(p, sx, sy, this.scene)
    if (l) lamps.push({ ...l, inside: true })
  }

  private drawActor(a: Actor, list: Drawn[]): void {
    const { g } = this
    const legs: Legs = a.sitting ? 'sit' : a.moving ? ((Math.floor(a.stride / 7) % 4) as Legs) : 'stand'
    const face: Face = a.face === 'plain' && (this.t + a.seed * 0.37) % 3.9 < 0.13 ? 'blink' : a.say && a.say.text && !a.say.thought && a.face === 'plain' ? (Math.floor(this.t * 7) % 2 ? 'talk' : 'plain') : a.face
    const held = a.carry === 'box' || a.carry === 'sack' || a.carry === 'wages'
    const arms: Arms = a.carry === 'box' ? 'box' : held ? 'type0' : a.carry ? 'one' : a.moving && (a.arms === 'type0' || a.arms === 'type1') ? 'down' : a.arms
    const z = a.z ?? a.y
    list.push({ z, draw: () => {
      const front = a.dir !== 'up'
      const load = () => {
        const sx = a.x + (a.dir === 'left' ? -9 : a.dir === 'right' ? 9 : 0)
        if (a.carry === 'sack' || a.carry === 'wages') drawSack(g, sx, a.y - 5, a.carry === 'wages' ? 2 : 3)
        else if (a.carry === 'envelope') { g.fillStyle = C.line; g.fillRect(Math.round(sx) + 3, Math.round(a.y) - 21, 9, 7); g.fillStyle = C.paperL; g.fillRect(Math.round(sx) + 4, Math.round(a.y) - 20, 7, 5) }
        else if (a.carry === 'papers') drawPapers(g, sx - 4, a.y - 9, 7)
      }
      if (!front) load()
      drawPerson(g, a.x, a.y, a.dir, { legs, arms, face }, a.look, !a.sitting)
      if (front) load()
    } })
    if (a.kind !== 'courier') this.areas.push({ hit: { kind: 'person', id: a.id }, x: a.x - 9, y: a.y - (a.sitting ? 27 : 33), w: 18, h: a.sitting ? 25 : 34, z: z + 6 })
  }

  private drawBit(b: Bit): void {
    const { g } = this
    const r = (x: number, y: number, w: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h) }
    if (b.kind === 'coin') coin(g, b.x, b.y)
    else if (b.kind === 'sheet') { r(b.x - 4, b.y - 4, 9, 7, C.line); r(b.x - 3, b.y - 3, 7, 5, C.paperL); r(b.x - 2, b.y - 2, 4, 1, '#b9a98c') }
    else if (b.kind === 'plane') {
      const left = (b.to?.x ?? 0) < (b.from?.x ?? 0)
      const s = left ? -1 : 1
      for (let i = 0; i < 4; i++) r(b.x - s * i * 2 - (left ? 1 : 0), b.y - i, 3, i + 1, i % 2 ? '#dfe8f0' : '#ffffff')
      r(b.x - s * 6, b.y + 1, 7, 1, C.line)
    } else if (b.kind === 'drop') r(b.x, b.y, 1, 2, b.c)
    else if (b.kind === 'ball') { r(b.x - 1, b.y - 1, 4, 4, C.line); r(b.x, b.y, 2, 2, b.c) }
    else if (b.kind === 'icon') { const [w, h] = iconSize(b.icon!); g.globalAlpha = clamp((b.secs - b.t) * 3, 0, 1); drawIcon(g, b.icon!, b.x - (w >> 1), b.y - h); g.globalAlpha = 1 }
    else if (b.kind === 'text') { const w = textWidth(b.text!); g.globalAlpha = clamp((b.secs - b.t) * 2.5, 0, 1); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) drawText(g, b.text!, b.x - w / 2 + dx, b.y + dy, '#2b1410'); drawText(g, b.text!, b.x - w / 2, b.y, b.c); g.globalAlpha = 1 }
  }

  /**
   * How far a bubble moves from its place right above whoever says it, to keep clear of older ones:
   * to the side as long as its tail reaches, or higher, but never out of sight.
   */
  private placeBubble(x: number, foot: number, w: number, h: number, speaker: number, seen: boolean): Point {
    const v = this.sight
    const top = seen ? v.y + 2 + h - foot : -Infinity
    const xs = [0, ...this.bubbles.flatMap((b) => [b.x + b.w + 2 - x, b.x - w - 2 - x])].filter((d) => {
      const tail = speaker - x - d
      return !d || (tail >= 7 && tail <= w - 6 && x + d > v.x && x + d + w < v.x + v.w)
    })
    const ys = [0, ...this.bubbles.map((b) => b.y - 5 - foot)].filter((d) => d <= 0).map((d) => Math.max(d, top))
    let best = { x: 0, y: 0 }
    let least = Infinity
    for (const dy of ys) {
      for (const dx of xs) {
        let over = 0
        for (const b of this.bubbles) {
          const ox = Math.min(x + dx + w, b.x + b.w) + 2 - Math.max(x + dx, b.x)
          const oy = Math.min(foot + dy, b.y + b.h) + 5 - Math.max(foot + dy - h, b.y)
          if (ox > 0 && oy > 0) over += ox * oy
        }
        const cost = over * 4 + Math.abs(dy) + Math.abs(dx) * 0.6
        if (cost < least) { least = cost; best = { x: dx, y: dy } }
      }
    }
    return best
  }

  private drawBubble(a: Actor): void {
    const { g } = this
    const s = a.say!
    const lines = s.text ? wrap(s.text, s.thought ? 118 : 96, s.thought ? 3 : 2) : []
    const [iw, ih] = s.icon ? iconSize(s.icon) : [0, 0]
    const tw = Math.max(0, ...lines.map(textWidth))
    const w = (lines.length ? tw + (s.icon ? iw + 3 : 0) : iw) + 8
    const h = Math.max(lines.length * 9 + (lines.length ? 1 : 0), ih + 1) + 5
    const grow = Math.min(1, s.t * 9)
    // Near the edge it moves in, as long as whoever says it can be seen.
    const v = this.sight
    const inside = a.x > v.x && a.x < v.x + v.w && w < v.w
    let x = Math.round(inside ? clamp(a.x - w / 2, v.x + 2, v.x + v.w - w - 2) : a.x - w / 2)
    const foot = Math.round(a.y - (a.sitting ? 31 : 38) - (s.thought ? 5 : 0))
    // It finds a new place when the bubbles that were there first change.
    const older = this.bubbles.map((b) => b.id).join()
    if (s.place?.older !== older) {
      const to = this.placeBubble(x, foot, w, h, a.x, inside && a.y > v.y + 12)
      s.place = { older, from: s.place && !this.still ? { ...s.place.to } : to, to, at: this.t }
    }
    const { from, to, at } = s.place
    const k = Math.min(1, (this.t - at) * 5)
    const off = { x: Math.round(from.x + (to.x - from.x) * k), y: Math.round(from.y + (to.y - from.y) * k) }
    this.bubbles.push({ x: x + to.x, y: foot + to.y - h, w, h, id: a.id })
    x += off.x
    const y = Math.round(foot + off.y - h * grow)
    const r = (dx: number, dy: number, rw: number, rh: number, c: string) => { g.fillStyle = c; g.fillRect(x + dx, y + dy, rw, rh) }
    g.globalAlpha = clamp((s.secs - s.t) * 5, 0, 1)
    r(1, 0, w - 2, h, C.line); r(0, 1, w, h - 2, C.line)
    r(1, 1, w - 2, h - 2, s.thought ? '#ffffff' : C.paperL)
    const cx = clamp(Math.round(a.x - x), 7, w - 6)
    if (s.thought) { r(cx - 3, h, 4, 3, C.line); r(cx - 2, h, 2, 2, '#ffffff'); r(cx - 5, h + 4, 3, 2, C.line); r(cx - 4, h + 4, 1, 1, '#ffffff') }
    else { r(cx - 2, h - 1, 5, 2, C.line); r(cx - 1, h - 1, 3, 1, C.paperL); r(cx - 1, h + 1, 3, 1, C.line); r(cx, h, 1, 1, C.paperL) }
    // Dots lead to whoever says it when the bubble had to go up, behind the bubbles in between.
    for (let d = h + 9; d < -off.y + h; d += 6) {
      const [dx, dy] = [x + cx - 2, y + d]
      if (this.bubbles.some((b) => b.id !== a.id && dx + 3 > b.x && dx < b.x + b.w && dy + 3 > b.y && dy < b.y + b.h + 4)) continue
      r(cx - 2, d, 3, 3, C.line)
      r(cx - 1, d + 1, 1, 1, '#ffffff')
    }
    if (grow >= 1) {
      let tx = x + 4
      if (s.icon) { drawIcon(g, s.icon, lines.length ? tx : x + ((w - iw) >> 1), y + ((h - ih) >> 1)); if (lines.length) tx += iw + 3 }
      lines.forEach((l, i) => drawText(g, l, tx, y + 4 + i * 9, s.thought ? '#3f5a8c' : C.ink))
    }
    g.globalAlpha = 1
  }

  private drawPrompt(text: string, at: Point): void {
    const { g } = this
    const s = fit(fontText(text), 130)
    const w = textWidth(s) + 21
    const x = Math.round(at.x - w / 2)
    const y = Math.round(at.y - 14 + Math.sin(this.t * 4))
    const r = (dx: number, dy: number, rw: number, rh: number, c: string) => { g.fillStyle = c; g.fillRect(x + dx, y + dy, rw, rh) }
    r(0, 0, w, 14, C.line); r(1, 1, w - 2, 12, C.woodM); r(1, 1, w - 2, 1, C.woodH); r(15, 2, w - 17, 10, C.paper); r(2, 2, 11, 10, C.line); r(3, 2, 9, 8, '#ffffff'); r(3, 10, 9, 1, '#b9b1a4')
    drawText(g, 'E', x + 6, y + 3, C.ink)
    drawText(g, s, x + 18, y + 4, C.ink)
  }

  /** The grid, and what's in hand where the mouse is. */
  private drawBuilding(fy: number): void {
    const { g } = this
    const f = floorOf(this.state.tier)
    g.fillStyle = 'rgba(255,255,255,0.16)'
    for (let x = 0; x <= f.w; x++) g.fillRect((f.x + x) * T, fy, 1, f.h * T)
    for (let y = 0; y <= f.h; y++) g.fillRect(f.x * T, fy + y * T, f.w * T, 1)
    // The way to the door stays free
    g.fillStyle = 'rgba(192,57,43,0.18)'
    g.fillRect(28 * T, (f.y + f.h - 1) * T, 4 * T, T)
    const gh = this.ghost
    if (!gh || !this.mouse) return
    const tile = this.ghostTile(this.toWorld(this.mouse.x, this.mouse.y))
    const problem = gh.problem(tile.x, tile.y)
    const { w, h } = sizeOf(gh)
    const wall = ITEM[gh.item].kind === 'wall'
    const x = tile.x * T
    const y = wall ? fy : tile.y * T
    g.fillStyle = problem ? 'rgba(220,60,50,0.45)' : 'rgba(90,200,110,0.45)'
    if (wall) g.fillRect(x, fy - WALL_H, w * T, WALL_H)
    else g.fillRect(x, y, w * T, h * T)
    g.globalAlpha = 0.85
    if (gh.item === 'desk' || gh.item === 'manager') drawDesk(g, x, y, { ws: this.workspace(this.state.items.find((p) => p.id === gh.id)?.worker ?? (gh.item === 'manager' ? MANAGER : '')), tint: gh.tint, turn: gh.turn, papers: 0, state: 'off', screens: [], writing: false }, this.t, 0, w * T)
    else if (gh.item === 'safe') drawSafe(g, x + 2, y + T - SAFE_H, this.state.funds, 0)
    else {
      const q = sprite({ item: gh.item, turn: gh.turn, tint: gh.tint })
      if (q) g.drawImage(q.img, x + q.dx, y + q.dy)
      if (wall || !q) drawLive(g, { id: '', item: gh.item, x: tile.x, y: 0, turn: gh.turn, tint: gh.tint }, x + (q?.dx ?? 0) + 1, (q ? y + q.dy : fy - 40) + 1, this.scene)
    }
    g.globalAlpha = 1
  }

  /** Mark what the mouse is on, and describe it. */
  private hover(): void {
    const { g } = this
    if (!this.mouse || this.drag?.moved) { this.setTip(null); this.canvas.style.cursor = this.drag?.moved ? 'grabbing' : ''; return }
    const p = this.toWorld(this.mouse.x, this.mouse.y)
    if (this.ghost) {
      const t = this.ghostTile(p)
      const problem = this.ghost.problem(t.x, t.y)
      this.canvas.style.cursor = problem ? 'not-allowed' : 'copy'
      this.setTip(problem ? { x: this.mouse.x, y: this.mouse.y, title: problem, text: '' } : null)
      return
    }
    const a = this.hitAt(p)
    this.canvas.style.cursor = a ? (this.building && a.hit.kind === 'item' ? 'grab' : 'pointer') : ''
    if (!a) { this.setTip(null); return }
    // Corners around it
    g.fillStyle = '#ffffff'
    const k = Math.round(Math.sin(this.t * 5) * 0.5 + 1.5)
    const [x, y, w, h] = [Math.round(a.x) - k, Math.round(a.y) - k, a.w + k * 2, a.h + k * 2]
    for (const [cx, cy, sx, sy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]) { g.fillRect(cx - (sx < 0 ? 4 : 0), cy - (sy < 0 ? 1 : 0), 4, 1); g.fillRect(cx - (sx < 0 ? 1 : 0), cy - (sy < 0 ? 4 : 0), 1, 4) }
    const d = this.describe(a.hit)
    const at = this.toScreen(a.x + a.w / 2, a.y)
    this.setTip(d && { x: at.x, y: at.y, ...d })
  }

  describe(hit: Hit): { title: string; text: string } | null {
    if (hit.kind === 'sacks') return { title: `${amountText(this.atDoor)} tokens`, text: this.auto ? 'Just delivered. They’ll be carried in' : 'Just delivered. Click to carry them in' }
    if (hit.kind === 'cat') return { title: 'The studio’s cat', text: this.cat.pose === 'sleep' ? 'Asleep' : 'In charge of everything' }
    if (hit.kind === 'car') return { title: `${this.workerOf(hit.id)?.name ?? 'Somebody'}’s car`, text: '' }
    if (hit.kind === 'papers') { const n = this.papersOf(hit.id); const who = hit.id === MANAGER ? 'Claude' : this.workerOf(hit.id)?.name; return { title: `${who}’s papers`, text: `${n} ${n === 1 ? 'sheet' : 'sheets'} of thoughts. Click to read them` } }
    if (hit.kind === 'person') {
      const a = this.actors.get(hit.id)
      if (!a) return null
      const l = this.liveOf(a.id)
      const w = this.workerOf(a.id)
      return { title: a.kind === 'you' ? 'You' : a.kind === 'manager' ? 'Claude, the manager' : `${a.name}, ${w ? roleName(w.role) : ''}`, text: l.asking ? 'Waits for your answer' : l.working ? l.label || 'Working' : a.up || (a.kind === 'you' ? (this.auto ? 'Out and about' : 'WASD to walk, E to use things') : 'Taking a break') }
    }
    const p = this.state.items.find((x) => x.id === hit.id)
    const it = p && ITEM[p.item]
    if (!p || !it) return null
    if (p.item === 'safe') return { title: `${amountText(this.state.funds)} tokens in the safe`, text: coinsOutside(this.state.funds) ? 'It’s overloaded' : '' }
    const owner = p.worker ? this.workerOf(p.worker) : null
    if (owner) return { title: `${owner.name}’s desk`, text: this.building ? 'Click to move it' : workspaceOf(owner).motto && `“${workspaceOf(owner).motto}”` }
    if (p.item === 'manager') return { title: 'Claude’s desk', text: 'Jobs get planned and handed out here' }
    return { title: it.name, text: this.building ? 'Click to move it' : p.item === 'desk' ? 'Free for a new hire' : it.note ?? '' }
  }

  private setTip(t: { x: number; y: number; title: string; text: string } | null): void {
    const key = t ? `${Math.round(t.x)} ${Math.round(t.y)} ${t.title} ${t.text}` : ''
    if (key === this.tipKey) return
    this.tipKey = key
    this.host.tip(t)
  }

  /** For tests: everybody and where they are. */
  who(): { id: string; name: string; where: string; x: number; y: number; up: string; working: boolean; sitting: boolean }[] {
    return [...this.actors.values()].map((a) => ({ id: a.id, name: a.name, where: a.where, x: Math.round(a.x), y: Math.round(a.y), up: a.up, working: a.working, sitting: a.sitting }))
  }
}

function* walkTo(s: OfficeSim, a: Actor, t: Point): Script {
  yield* s.walk(a, t, true)
}

/** People who had nothing to do for this long are at home when the office is opened. */
const HOME_AFTER = 8 * 60_000

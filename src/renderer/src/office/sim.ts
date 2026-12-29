/** The office in motion: people, cars, money, the camera and the mouse. What people decide to do is in life.ts. */
import {
  DRAWER_FULL, drawerHas, floorOf, FRONT, helperOf, helperOnDuty, ITEM, isWorkTime, MANAGER, meet, NOBODY, NOTES, PLAIN, roleName, safeFull, sideways, sizeOf, workspaceOf, type CarSpec, type Item, type Live, type LookSpec, type OfficeState, type Placed, type Worker, type Workspace
} from '../../../shared/office'
import { stampOf, type Plan } from '../../../shared/arrange'
import { actOf, bayOf, familyOf, isBaySign, isElectric, isFlat, LOT_PAINTS, placeOf, RAMPS, spaceAt, spacesOf, treesOf, VISITORS } from '../../../shared/plot'
import type { Season } from '../../../shared/season'
import { C, type Dir } from '../room/art'
import { drawText, fit, fontText, textWidth, wrap } from '../room/font'
import { amountText, coin, coinsOutside, drawCounter, drawPile, drawSack, drawSafe, glints, sackSize, SAFE_H, SAFE_W, type Door } from '../room/safe'
import { carLength, drawCar, drawCarLights, drawUnderglow, glows, nameDoors } from './cars'
import { drawChair, drawDesk, drawPapers, namePlate, pileSizes } from './desk'
import { drawDevice } from './devices'
import { partsOfRoofed, sprite } from './furniture'
import { newBoard, noticeBoard, seeSide, sideOf, tendBoard, TURN, turning, type Page, type Side } from './board'
import { AT_COMPUTER, bossLife, orderTo, payRound, toComputer } from './boss'
import { pick, type Stand } from './chance'
import { changesOf, drawDust, drawHanging, drawHaul, drawMover, drawPreview, drawSparkle, DUST, MOVERS, pictureOf, SPARKLE, type Changes, type Extra } from './contractor'
import { lifeOf, managerLife, workerLife } from './life'
import { addDays, drawTracks, noticePost, partyHat, stepDays, tendDays, type Light, type Parcel, type Party, type Track } from './days'
import { drawKeys, drawTrolley, follow as rollAlong, helperLife, isMopping } from './janitor'
import { drawMess, tendMess, type Mess } from './mess'
import { drawLying } from './nap'
import { drawPhone, spareView, tendCabin, type Cabin, type Spare } from './spare'
import { drawFramed } from './spareScreens'
import { BUY, CLAUDE_BUYS, DECORATE, fill, MARKETING, POINT, SUPPORT } from './lines'
import { setOwner } from './lockscreens'
import { drawModel, drawNote, drawStand, standsFor, type Stand as Beside } from './props'
import { PARKED, traffic } from './street'
import { drawAward, drawBoard, drawCard, drawerArea, drawIcon, drawLive, iconSize, lampOf, neonSize, type Icon, type Scene } from './overlay'
import { nothing, notice, type Errand } from './errands'
import { drawHouseEdge, drawHouseLights, houseLamps, makeHouseFront } from './frontArt'
import { addLot, drawBayName, drawLotGlow, drawPlug, paintLot } from './lotArt'
import { lotKey, outsideLamps, signBox, signsOf, snowOn } from './plotArt'
import { drawOutdoorSign, drawSignGlow, signLamps, signSpot } from './signArt'
import { seasonNow, snows } from './when'
import { decorate, decorBox, decorFoot, drawDecor, giftBox, giftText, isTree, nameOf, tendGifts, tendVisit, underTree, waiting, type Decor, type Visit } from './festive'
import { begin, follow, goOn, leave, shine, type Crew, type Show } from './movers'
import { away, drawCable, drawTraffic, layOut, netOf, plug, undone, type Cable } from './network'
import { addYard, compose, drawTree, drawYard, fallingAt, makeYard, tendGround, tendOutside, wetAt, type FirmId, type Job, type Lying, type Yard } from './outdoors'
import { drawBeacon, drawRain, drawVehicle, drawWalker, drawWorker, vehicleLamps, type VehicleKind, type Walker } from './outside'
import { addPets, drawPetTag, drawPhoto, petAhead, petsMove, petText, stepPets, syncPets, type Critter } from './pets'
import { drawPerson, type Arms, type Face, type Legs } from './people'
import {
  bareHead, dressFront, dressGround, dressWall, drawAir, drawEntrance, drawHat, drawPiece, drawPostTrim, drawPresent, drawSignTrim, drawSweet, drawTreater, drawWallLights, hatFor, meadowOf, outsideThings, pieceLamp, seasonLamps, type HatName, type Moment, type Treater
} from './seasons'
import {
  YOU, blockedMap, darkness, DOOR, drawDoor, drawLampPost, drawNight, lampPosts, makeGround, OUT, PAD, route, seatOn, SPACES, spot, T, tileOf, WALL_H, WH, WW, type Lamp, type Point
} from './world'

const COURIER = 'courier'
const NO_ONE: LookSpec = { hair: 0, style: 'short', skin: 0, outfit: 'overalls', top: 0, pants: 0, hat: 'none', hatColor: 0, glasses: false, beard: false }

/** How much of a guitar's picture is the guitar; below it is the stand. */
const STAND = 33

/** Something somebody does over time: each `yield` waits for the next frame and gets the seconds that passed. */
export type Script<R = void> = Generator<undefined, R, number>

export interface Actor {
  id: string
  /** 'helper': the janitor, who's never among the workers. */
  kind: 'you' | 'manager' | 'worker' | 'helper' | 'courier'
  name: string
  look: LookSpec
  /** A child in this costume, instead of their look. Children come and go like the courier. */
  costume?: Treater
  /** One of the two from Heave & Niece, and what they're doing. They come and go like the courier, too. */
  crew?: Crew
  /** From one of the firms that work outside. */
  job?: Job
  /** Somebody walking by, with their dog or whatever they have with them. */
  walker?: Walker
  x: number
  y: number
  dir: Dir
  /** Distance walked, for the legs. */
  stride: number
  moving: boolean
  arms: Arms
  face: Face
  sitting: boolean
  /** On their back on a daybed. Only while `seat` is one. */
  lying: boolean
  /** On their knees, for something close to the floor. */
  low: boolean
  /** What they sit on, and which place on it: they move with it. */
  seat: { id: string; slot: number } | null
  /** What they stand at and use. */
  near: string | null
  /** Where they stand up to. */
  stand: Point | null
  /** What counts as their feet for who is in front of whom; null for their real ones. */
  z: number | null
  /** 'street': on foot, further out than the map goes. */
  where: 'here' | 'car' | 'street' | 'home'
  script: Script | null
  carry: 'sack' | 'wages' | 'envelope' | 'box' | 'dishes' | 'papers' | 'card' | 'note' | 'figure' | 'cable' | 'award' | 'present' | 'guitar' | null
  /** What they're up to, in words. */
  up: string
  /** Free enough for somebody to come over and talk. */
  open: boolean
  mate: string | null
  say: { text: string; icon: Icon | null; thought: boolean; t: number; secs: number; place?: Place; /** Since when it waits for room among the others. */ waits?: number } | null
  working: boolean
  /** Hired just now, so they drive in for the first time. */
  fresh: boolean
  /** They were let go. */
  gone: boolean
  thoughtAt: number
  /** When they may next fetch something while they work. */
  breakAt: number
  /** When they may next try to carry papers to the drawer with everybody's notes. */
  fileAt: number
  /** When they may next be sad at the board, and whether somebody has cheered them up. */
  weptAt: number
  cheered: boolean
  /** The screen they spend a break with; never while they work. */
  spare: Spare | null
  /** Until when a big job they finished is news. */
  proud: number
  /** The janitor's. */
  trolley: Point | null
  /** Wet steps left after the rain, and `stride` at the last one. */
  wet: number
  printed: number
  /** They walk a little faster or slower than others, and blink at other times. */
  pace: number
  seed: number
}

/** Where a bubble is, away from right above whoever says it: on its way `from` … `to` since `at`. */
interface Place { from: Point; to: Point; at: number }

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
  /** A firm's vehicle instead: whether it's open or at work, and how full it is. */
  van?: { kind: VehicleKind; working: boolean; load: number }
}

export type Hit =
  | { kind: 'person'; id: string }
  | { kind: 'papers'; id: string }
  | { kind: 'item'; id: string }
  | { kind: 'sacks' }
  | { kind: 'pet'; id: string }
  | { kind: 'car'; id: string }
  /** The drawer of a job board. */
  | { kind: 'drawer'; id: string }
  /** Something that's only there for the season, by its place in `decor`. */
  | { kind: 'decor'; id: string }
  /** The Christmas tree, and one present under it. */
  | { kind: 'tree' }
  | { kind: 'gift'; id: string }
  /** Children at the door. */
  | { kind: 'treat' }
  /** The movers and their van. */
  | { kind: 'movers' }
  /** A network cable, by whose desk it goes to: a worker, MANAGER or YOU. */
  | { kind: 'cable'; id: string }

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
  /** The player tidied the drawer with everybody's notes. */
  tidy(): void
  /** Two people who work here talked, or did something together. */
  talked(a: string, b: string, o: { points: number; fact?: { id: string; teller: string }; used?: string }): void
  /** Somebody who works here, or the player, patted a pet. */
  pat(id: string, who: string): void
  /** The router, the switch or a desk (its item's id) was plugged in. */
  wire(what: string): void
  /** The player got to their computer, where something waits: the id given to `ask`. */
  computer(question: string): void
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
  kind: 'coin' | 'icon' | 'sheet' | 'plane' | 'ball' | 'drop' | 'text' | 'sweet'
  seed?: number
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

/** The painted ground, what of the season lies over its wall and floor, and the front wall. Dressing up the outside takes long, so it's kept while the office is closed. */
let outside: { key: string; yard: Yard; ground: HTMLCanvasElement; trim: HTMLCanvasElement | null; front: { img: HTMLCanvasElement; x: number; y: number } } | null = null

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
export const MAX_ZOOM = 8

export const MANAGER_LOOK: LookSpec = { hair: 5, style: 'short', skin: 4, outfit: 'blazer', top: 0, pants: 4, hat: 'none', hatColor: 0, glasses: true, beard: false }

export class OfficeSim {
  t = 0
  actors = new Map<string, Actor>()
  cars: Car[] = []
  blocked = new Uint8Array(0)
  /** Goes up when furniture moves, so people look for their way again. */
  version = 0
  /** Chairs, machines and floor tiles in use: which one → who. */
  taken = new Map<string, string>()
  /** Cards from the job board that are with somebody: worker → job. */
  cards = new Map<string, string>()
  /** The job board, and what's left to do at it. */
  board = newBoard()
  /** The last conversations, so that they don't come again right away. */
  heard: string[] = []
  /** What somebody has to go and do, and what's known already. */
  errands: Errand[] = []
  known = nothing()
  /** Desks with a new note on them: whose → until when. */
  left = new Map<string, number>()
  /** Printed figures: whose → which. `making`: it isn't on their desk yet. */
  figures = new Map<string, number>()
  making = new Set<string>()
  /** The network's cables, the one being laid, and when each thing may be plugged in again. */
  cables: Cable[] = []
  laying: { id: string; k: number } | null = null
  unroll: (() => void) | null = null
  wiredAt = new Map<string, number>()
  /** A cable that stays lit, by whose it is, while something about it is shown. */
  picked: string | null = null
  /** A question or a request for the player at their computer. */
  asked: { id: string; from: string; what: 'question' | 'request'; seen: boolean } | null = null
  /** What the office is dressed up for, what stands around for it, when somebody next mentions it, and the children at the door. */
  season: Season | null = null
  /** Whether there's snow at Christmas. */
  snow = snows()
  decor: Decor[] = []
  mentionAt = 20
  visit: Visit | null = null
  visitAt = 0
  /** The present in the player's hands, those that were given already, and when somebody next talks about theirs. */
  gift: { id: string; seed: number } | null = null
  unwrapped: Set<string> | null = null
  glad = new Map<string, number>()
  /** A new layout that's being carried out: until it's over, `state` has the furniture from here. */
  acting: Show | null = null
  /** The state as it really is. */
  private real: OfficeState
  /** The firm that's outside right now, when the next may come, and the next passer-by. */
  firm: FirmId | null = null
  firmAt = 45 + Math.random() * 60
  walkerAt = 6 + Math.random() * 20
  lying: Lying[] = []
  /** When somebody may say hello out there again. */
  met = new Map<string, number>()
  private wet = { at: -99, now: 0 }
  private effects: { kind: 'dust' | 'sparkle'; at: Point; w: number; h: number; t: number }[] = []
  safeDoor: Door = 0
  /** Tokens in sacks by the front door. */
  atDoor = 0
  pets: Critter[] = []
  /** The game moves the player. */
  auto = true
  /** What lies about, and when the next drink may be spilled (mess.ts). */
  messes: Mess[] = []
  spillAt = 60
  /** The voice channel somebody is in (spare.ts). */
  cabin: Cabin | null = null
  /** See days.ts. `born`: whose birthday it is. */
  party: Party | null = null
  born = new Set<string>()
  parcel: Parcel | null = null
  postAt = 0
  goods = new Map<string, number>()
  tracks: Track[] = []
  rains = false
  lights: Light[] = []
  lightKey = ''
  seq = 0
  scene: Scene
  private ctx: CanvasRenderingContext2D
  private buf = document.createElement('canvas')
  /** For a photo: nobody says anything. */
  private quiet = false
  private g: CanvasRenderingContext2D
  ground: HTMLCanvasElement | null = null
  private solidKey = ''
  private flatKey = ''
  /** Everything that changes the ground outside the building. */
  private outdoors = ''
  private bayKey = ''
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
  /** Wallpaper and floor that are only being tried. */
  private trying: { wall: number | null; floor: number | null } = { wall: null, floor: null }
  /** A new layout that's only being looked at, with what it changes. */
  private planned: { plan: Plan; changes: Changes } | null = null
  /** Said next to the mouse for a moment while building. */
  private remark: { text: string; until: number } | null = null
  private building = false
  private tipKey = ''
  private doingKey = ''
  /** The part of the world that can be seen, without what panels cover. */
  private sight = { x: 0, y: 0, w: 0, h: 0 }
  private stands: Beside[] = []
  /** Until when somebody's tokens count as going through their cable. */
  private flow = new Map<string, number>()
  private wires: { key: string; img: HTMLCanvasElement } | null = null
  private hot: string | null = null
  private idleWires = 0
  private bubbles: { x: number; y: number; w: number; h: number; id: string }[] = []
  private raf = 0
  private last = 0
  private slow = 0
  private started = false

  constructor(private canvas: HTMLCanvasElement, public host: Host, public still: boolean, public state: OfficeState, public live: Record<string, Live>) {
    this.ctx = canvas.getContext('2d')!
    this.g = this.buf.getContext('2d')!
    this.scene = { t: 0, now: new Date(), dark: 0, season: null, snow: 1, name: '', cards: [], award: null, drawer: 0, used: new Set(), held: new Set(), busy: 0, applause: 0, still, flip: 0, print: null, net: { router: false, switch: false, step: 0, ports: [] }, notes: 0 }
    this.real = state
    this.update(state, live)
    this.settle()
    this.acting = goOn(this, state)
    if (this.acting) this.refresh()
  }

  /* ---------- What's true ---------- */

  update(state: OfficeState, live: Record<string, Live>): void {
    meet(state.items)
    const before = this.state.items
    if (state.id !== this.state.id) this.trying = { wall: null, floor: null }
    for (const id in live) if (live[id].tokens > (this.live[id]?.tokens ?? Infinity)) this.flow.set(id, this.t + 1.8)
    const was = this.real
    const season = seasonNow()
    this.real = state
    // Agreed on just now: it's done already, and gets acted out. Whatever else moves something ends that.
    if (this.started && state.id === was.id && state.arranged && state.arranged.at !== was.arranged?.at) this.acting = begin(this, was.items, state)
    else if (this.acting && (season !== this.season || state.id !== was.id || !follow(this.acting, state))) this.acting = null
    const { acting: show } = this
    if (show) state = { ...state, items: show.items }
    this.state = state
    this.live = live
    this.season = season
    this.snow = snows()
    // What's being wheeled about isn't in anybody's way.
    const standing = show?.moving.size ? state.items.filter((p) => !show.moving.has(p.id)) : state.items
    if (this.planned && this.planned.plan.from !== stampOf(state.items, state.tier)) this.planned = null
    const devices = Object.entries(live).filter(([, l]) => l.devices.length).map(([id, l]) => `${id}:${l.devices}`).join(' ')
    const solid = `${this.season} ${show ? 'show' : ''} ${state.tier}${state.sign?.road ? ' road' : ''} ${standing.map((p) => `${p.item}${p.x},${p.y},${p.turn}${p.worker ?? ''}`).join(' ')} ${devices}`
    if (solid !== this.solidKey) {
      this.solidKey = solid
      this.blocked = blockedMap(standing, state.tier, state.sign)
      this.stands = devices ? standsFor({ ...state, items: standing }, live, this.blocked) : []
      for (const s of this.stands) for (let i = 0; i < s.w; i++) this.blocked[s.y * 60 + s.x + i] = 1
      if (this.season) for (const { tile } of this.seasonal()) if (tile) this.blocked[tile[1] * 60 + tile[0]] = 1
      decorate(this)
      this.cables = layOut(standing, state.tier)
      this.version++
      this.routes.clear()
      this.moveAlong(before)
    }
    nameDoors(state.sign?.text || state.name)
    const outdoors = `${this.season}${this.snow ? '' : ' dry'} ${state.front?.id ?? ''} ${lotKey(state.lot)} ${treesOf(state.items, state.tier, state.sign).reduce((n, [x, y]) => (Math.imul(n, 31) + x * 60 + y) | 0, 0)} ${state.items.filter((p) => placeOf(p.item)).map((p) => (p.y === 36 ? `h${p.x},${p.item}` : '')).join('')}`
    this.assignSpaces()
    const flat = `${state.tier} ${outdoors} ${this.trying.wall ?? state.wall} ${this.trying.floor ?? state.floor} ${this.planned ? 'plan' : state.items.filter((p) => ['wall', 'floor'].includes(ITEM[p.item]?.kind)).map((p) => `${p.item}${p.x},${p.y},${p.turn},${p.tint}`).join(' ')}`
    if (flat !== this.flatKey) {
      this.outdoors = `${state.tier} ${outdoors}`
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
    }
    const helper = helperOf(state)
    if (helper) {
      const a = this.someone(helper.id, 'helper', helper.name, helper.look)
      // Asked back while they were still on their way out.
      Object.assign(a, { name: helper.name, look: helper.look, gone: false })
    }
    for (const a of this.actors.values()) if (a.kind === 'helper' && !a.gone && a.id !== helper?.id) this.dismiss(a)
    for (const c of this.cars) c.spec = this.carOf(c.id) ?? c.spec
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
      // Work comes first, whatever they were doing. Somebody on their way finishes that first.
      if (l.working && this.started && (a.where === 'here' || a.where === 'home')) {
        if (a.where === 'here') this.say(a, a.kind === 'manager' ? '' : 'On it!', 1.6, a.kind === 'manager' ? 'bulb' : null)
        this.run(a, lifeOf(this, a))
      }
    }
    const auto = state.control === 'auto'
    if (auto !== this.auto) {
      this.auto = auto
      if (auto) this.run(you, bossLife(this, you))
      else if (you.carry === null || you.carry === 'award') this.run(you, null)
    }
    if (this.started && state.id === was.id && state.manager.boughtAt > was.manager.boughtAt) this.showOff(state.manager.carAt === state.manager.boughtAt)
    if (this.started) syncPets(this)
    notice(this, !this.started)
    noticeBoard(this, !this.started)
    noticePost(this, !this.started)
    this.scene = {
      ...this.scene, season: this.season, snow: +this.snow, name: state.name, busy: Object.values(live).filter((l) => l.working).length, notes: drawerHas(state) / DRAWER_FULL,
      applause: state.workers.reduce((n, w) => n + w.feedback.filter((f) => f.kind === 'applause').length, 0)
    }
  }

  /** Claude has bought something without being told to, and says so. Whoever is nearby has something to say, too. */
  private showOff(car: boolean): void {
    const claude = this.actors.get(MANAGER)
    if (claude?.where !== 'here') return
    this.say(claude, pick(CLAUDE_BUYS), 4, 'coin')
    const near = (a: Actor) => Math.hypot(a.x - claude.x, a.y - claude.y)
    const mate = [...this.actors.values()].filter((a) => a.kind === 'worker' && a.where === 'here' && !a.gone && !a.working && near(a) < 200).sort((a, b) => near(a) - near(b))[0]
    if (!mate) return
    const later = this.t + 3
    this.street((function* (s: OfficeSim): Script {
      while (s.t < later) yield
      if (mate.where === 'here' && !mate.say) s.say(mate, fill(pick(car ? BUY.admireCar : BUY.admireDesk), { other: 'Claude' }), 3.5)
    })(this))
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
        id, kind, name, look, x: DOOR.x, y: DOOR.y - 20, dir: 'down', stride: 0, moving: false, arms: 'down', face: 'plain', sitting: false, lying: false, low: false, seat: null, near: null, stand: null, z: null, where: kind === 'worker' || kind === 'helper' ? 'home' : 'here', script: null, carry: null,
        up: '', open: false, mate: null, say: null, working: false, fresh: this.started && kind === 'worker', gone: false, thoughtAt: this.liveOf(id).thoughtAt, breakAt: 0, fileAt: 0, weptAt: 30 + (seed % 200), cheered: false, spare: null, proud: 0, trolley: null, wet: 0, printed: 0, pace: 0.9 + (seed % 21) / 100, seed
      }
      this.actors.set(id, a)
      if (this.started && kind === 'worker') a.script = workerLife(this, a)
      if (this.started && kind === 'helper') a.script = helperLife(this, a)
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
        this.park(a.id, this.state.mine.car)
        a.script = this.state.control === 'auto' ? bossLife(this, a) : null
      } else if (a.kind === 'manager') {
        desk(a)
        this.park(a.id, this.state.manager.car)
        a.script = managerLife(this, a)
      } else if (a.kind === 'helper') {
        const h = helperOf(this.state)
        const at = h && helperOnDuty(h.shift, this.state, now) ? this.anywhere() : null
        if (at) Object.assign(a, spot(at.x, at.y), { where: 'here' })
        a.script = helperLife(this, a)
      } else {
        const w = this.workerOf(a.id)!
        if (l.working || isWorkTime(this.state, now)) {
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
    syncPets(this, true)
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
    Object.assign(a, { stand: null, seat: null, near: null, z: null, sitting: false, lying: false, low: false, moving: false, arms: 'down', face: 'plain', carry: null, open: false, up: '', spare: null })
  }

  /** All of these, with what's used like them. */
  items(...ids: string[]): Placed[] {
    return this.state.items.filter((p) => ids.includes(actOf(p.item)))
  }

  deskOf(id: string): Placed | undefined {
    return id === MANAGER ? this.state.items.find((p) => p.item === 'manager') : this.state.items.find((p) => p.item === 'desk' && p.worker === id)
  }

  /** Where something will be in a moment, while it's wheeled about. */
  private bound(p: Placed): Placed {
    return this.acting?.moving.get(p.id) ?? p
  }

  /** The chair at a desk: the tile it's on, and where its owner sits. */
  chair(p: Placed): { tile: Point; x: number; y: number; dir: Dir; z: number } {
    const wide = sizeOf(p).w * T
    const to = this.bound(p)
    return { tile: { x: to.x + 1, y: to.y + (to.turn ? 0 : 1) }, x: p.x * T + wide / 2, y: p.y * T + (p.turn ? 12 : 25), dir: p.turn ? 'down' : 'up', z: p.y * T + (p.turn ? 12 : 26) }
  }

  /** Where they stand up from their own desk. */
  deskTile(id: string): Point | null {
    const p = this.deskOf(id)
    return p ? this.chair(p).tile : null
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
    Object.assign(a, { x: c.x, y: c.y, dir: c.dir, z: c.z, sitting: true, moving: false, seat: { id: p.id, slot: 0 } })
  }

  /** On something soft; they get up to where they stand now. */
  sitOn(a: Actor, p: Placed, slot: number): void {
    const { behind, ...at } = seatOn(p, slot)
    const base = (p.y + sizeOf(p).h) * T
    a.stand ??= { x: a.x, y: a.y }
    Object.assign(a, { ...at, z: behind ? base - 3 : base + 0.5 + slot * 0.1, sitting: true, moving: false, seat: { id: p.id, slot } })
  }

  item(id: string): Placed | undefined {
    return this.state.items.find((p) => p.id === id)
  }

  /** The furniture moved: whoever sits on it moves with it at once, and nobody ends up inside it. */
  private moveAlong(before: Placed[]): void {
    for (const a of this.actors.values()) {
      if (a.where !== 'here' || a.job) continue
      if (a.seat) {
        const { id } = a.seat
        let p = this.item(id)
        // Somebody took away what they were sitting on.
        if (!p && ITEM[before.find((x) => x.id === id)?.item ?? 'desk']?.kind !== 'work') { this.run(a, lifeOf(this, a)); continue }
        if (!p || p.item === 'desk') p = p?.worker === a.id ? p : this.deskOf(a.id)
        if (p && (p.item === 'desk' || p.item === 'manager')) { this.sitAt(a, p); continue }
        if (p) {
          a.stand = null
          this.sitOn(a, p, a.seat.slot)
          const at = this.beside(p, a)
          a.stand = at && spot(at.x, at.y)
          continue
        }
        this.standUp(a)
      }
      const t = tileOf(a)
      if (t.x >= 0 && t.y >= 0 && this.blocked[t.y * 60 + t.x]) { const to = this.closest(t); if (to) Object.assign(a, spot(to.x, to.y)) }
      if (!a.near || a.moving || a.working) continue
      // What they were using is somewhere else now, so they start over.
      const was = before.find((p) => p.id === a.near)
      const is = this.item(a.near)
      if (!is || !was || is.x !== was.x || is.y !== was.y || is.turn !== was.turn) this.run(a, lifeOf(this, a))
    }
  }

  /** The board's panel shows a page. */
  turnPage(p: Page): void {
    this.board.page = p
    this.board.onPage?.(p)
  }

  /** The player looks at one side of the board in its panel. If they stand at it or have time, they turn it over. */
  seeBoard(side: Side): void {
    const you = this.actors.get(YOU)!
    const p = this.items('board')[0]
    this.board.want = side
    if (!p || sideOf(this) === side || you.carry || you.mate || this.asked || this.building) return
    if (this.auto ? !you.open : you.script || Math.hypot(p.x * T + 24 - you.x, p.y * T + 24 - you.y) > 48) return
    this.run(you, seeSide(this, you, side))
  }

  /** Something goes through somebody's cable right now. What went through a moment ago counts for as long as they go on working. */
  online(id: string): boolean {
    const l = this.liveOf(id)
    return l.working && !l.asking && (!!l.online || (this.flow.get(id) ?? 0) > this.t)
  }

  /**
   * A question or a request waits for the player (null: not any more). Claude tells them, and in auto mode they go to
   * their computer; Host.computer says when they're there. Only the character moves: nothing waits for it.
   */
  ask(q: { id: string; from: string; what: 'question' | 'request' } | null): void {
    if (q?.id === this.asked?.id) return
    const you = this.actors.get(YOU)!
    // The next one, while they still sit at it: they just go on (toComputer).
    const there = !!this.asked?.seen && you.up === AT_COMPUTER
    this.asked = q && { ...q, seen: false }
    if (!q || there) return
    this.point(q.from, q.what)
    this.say(you, '', 3, 'bang')
    if (this.auto && !you.carry) { this.safeDoor = 0; this.run(you, bossLife(this, you)) }
  }

  /** Send the player to their computer. */
  answer(): void {
    const you = this.actors.get(YOU)!
    this.told(you, toComputer(this, you))
  }

  /** Claude says who has a question, or needs a permission. */
  private point(from: string, what: 'question' | 'request'): void {
    const m = this.actors.get(MANAGER)
    const w = this.workerOf(from)
    if (m) this.say(m, fill(pick(what === 'request' ? (w ? POINT.workerAllow : POINT.ownAllow) : w ? POINT.worker : POINT.own), { name: w?.name }), 4)
  }

  /** The nearest tile somebody can stand on. */
  closest(t: Point): Point | null {
    const f = floorOf(this.state.tier)
    const out = t.x < f.x || t.y < f.y || t.x >= f.x + f.w || t.y >= f.y + f.h
    for (let r = 1; r < 12; r++) for (let y = t.y - r; y <= t.y + r; y++) for (let x = t.x - r; x <= t.x + r; x++) if (Math.max(Math.abs(x - t.x), Math.abs(y - t.y)) === r && this.isFree(x, y, undefined, out)) return { x, y }
    return null
  }

  standUp(a: Actor): void {
    if (a.stand) Object.assign(a, a.stand)
    Object.assign(a, { stand: null, seat: null, z: null, sitting: false, lying: false, low: false, arms: 'down' })
  }

  /** Whether somebody can stand there: indoors, or with `out` anywhere outside where people walk. */
  isFree(x: number, y: number, who?: string, out = false): boolean {
    const f = floorOf(this.state.tier)
    const by = this.taken.get(`@${x},${y}`)
    return (out ? x >= 0 && y >= 0 && x < 60 && y < 36 : x >= f.x && y >= f.y && x < f.x + f.w && y < f.y + f.h) && !this.blocked[y * 60 + x] && (!by || by === who)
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
    p = this.bound(p)
    const { w, h } = sizeOf(p)
    const wall = ITEM[p.item].kind === 'wall'
    const top = wall ? floorOf(this.state.tier).y - 1 : p.y
    const mid = p.x + ((w - 1) >> 1)
    const list: { x: number; y: number; dir: Dir }[] = []
    const cols = [mid, mid + 1, mid - 1].filter((x) => x >= p.x && x < p.x + w)
    if (sideways(p) && !ITEM[p.item].quarter) {
      // In front of it is beside it here.
      const [x, dir] = p.turn === 2 ? [p.x - 1, 'right' as Dir] : [p.x + w, 'left' as Dir]
      for (const y of [p.y + (h >> 1), p.y + h - 1, p.y]) list.push({ x, y, dir })
    } else if (!p.turn || wall || ITEM[p.item].quarter) for (let d = far; d < far + 2; d++) for (const x of cols) list.push({ x, y: top + (wall ? 1 : h) + d, dir: 'up' })
    if (!wall) {
      list.push({ x: p.x - 1, y: p.y + h - 1, dir: 'right' }, { x: p.x + w, y: p.y + h - 1, dir: 'left' })
      for (const x of cols) list.push({ x, y: p.y - 1, dir: 'down' }, { x, y: p.y + h, dir: 'up' })
    }
    const out = !!placeOf(p.item)
    return list.find((s) => this.isFree(s.x, s.y, a.id, out)) ?? null
  }

  /** The free tile closest to somebody or something that a person can stand on to talk to them. */
  next(to: Point, a: Actor): { x: number; y: number; dir: Dir } | null {
    const at = tileOf(to)
    const list: { x: number; y: number; dir: Dir }[] = []
    for (const [dx, dy, dir] of [[1, 0, 'left'], [-1, 0, 'right'], [2, 0, 'left'], [-2, 0, 'right'], [0, 1, 'up'], [1, 1, 'left'], [-1, 1, 'right'], [0, -1, 'down'], [0, 2, 'up']] as [number, number, Dir][]) list.push({ x: at.x + dx, y: at.y + dy, dir })
    return list.find((s) => this.isFree(s.x, s.y, a.id)) ?? null
  }

  private routes = new Map<number, Point[] | null>()
  /** The way between two tiles, remembered until the furniture moves. */
  private way(from: Point, to: Point): Point[] | null {
    if (from.x === to.x && from.y === to.y) return [spot(to.x, to.y)]
    const key = ((from.y * 60 + from.x) * 60 + to.y) * 60 + to.x
    let path = this.routes.get(key)
    if (path === undefined) {
      if (this.routes.size > 600) this.routes.clear()
      this.routes.set(key, (path = route(this.blocked, from, to)))
    }
    return path
  }

  /** To something that may be moved on the way; says where they stand then. */
  *walkUp(a: Actor, find: () => Stand | null, run = false): Script<Stand | null> {
    let at: Stand | null = null
    if (!(yield* this.walk(a, () => (at = find()), run)) || !at) return null
    // Told apart from what the compiler thinks: only `find` changes it.
    a.dir = (at as Stand).dir
    return at
  }

  /** `to` can be worked out again when the furniture moves on the way. */
  *walk(a: Mover & Partial<Pick<Actor, 'near' | 'seat'>>, to: Point | (() => Point | null), run = false): Script<boolean> {
    if (a.near) a.near = null
    // Those who were at their desk when the office opened sit there still.
    if (a.seat) this.standUp(a as Actor)
    for (let tries = 0; tries < 40; tries++) {
      const goal = typeof to === 'function' ? to() : to
      const from = tileOf(a)
      // Something may stand there by now.
      const path = goal && !(tries && this.blocked[goal.y * 60 + goal.x]) && this.way(from, goal)
      if (!path) { a.moving = false; return false }
      const end = path[path.length - 1]
      if (this.still) { Object.assign(a, end); yield; return true }
      const seen = this.version
      let i = 0
      while (i < path.length && seen === this.version) {
        const dt: number = yield
        let left = (run ? 92 : 48) * a.pace * dt
        while (left > 0 && i < path.length) {
          const p = path[i]
          const dx = p.x - a.x
          const dy = p.y - a.y
          const d = Math.hypot(dx, dy)
          if (d > 0.01) a.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up'
          const m = Math.min(left, d)
          if (d <= left) { a.x = p.x; a.y = p.y; i++ } else { a.x += (dx / d) * m; a.y += (dy / d) * m }
          a.stride += m
          left -= Math.max(m, 0.01)
        }
        a.moving = i < path.length
      }
      a.moving = false
      if (i >= path.length) return true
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

  /** A sweet, from a hand into a bucket. */
  sweet(from: Point, to: Point, seed: number): void {
    if (!this.still) this.bits.push({ kind: 'sweet', seed, c: '', x: from.x, y: from.y, vx: 0, vy: 0, g: 0, t: 0, secs: 0.5, from, to, arc: 12 })
  }

  drops(at: Point): void {
    if (!this.still) this.bits.push({ kind: 'drop', c: '#58a8d8', x: at.x, y: at.y, vx: (Math.random() - 0.5) * 10, vy: 6, g: 120, t: 0, secs: 0.35 })
  }

  /** Take a job's card from the board, or put it back (null). */
  keep(id: string, job: string | null): void {
    if (job) this.cards.set(id, job)
    else this.cards.delete(id)
    this.scene.held.clear()
    for (const j of this.cards.values()) this.scene.held.add(j)
  }

  /** A paper plane with the job, from the manager to the board or straight to its worker's desk. */
  sendPlane(a: Actor, desk: Placed | undefined): void {
    const from = this.deskOf(MANAGER)
    if (!from || !desk || this.still || a.where !== 'here') return
    const f = { x: from.x * T + 32, y: from.y * T + 2 }
    this.bits.push({ kind: 'plane', c: '', ...f, vx: 0, vy: 0, g: 0, t: 0, secs: 1.4, from: f, to: { x: desk.x * T + 24, y: desk.y * T + 4 }, arc: 40 })
  }

  /** What the Marketer and the Support specialist say of their own. */
  smallTalk(id: string): typeof MARKETING | typeof SUPPORT | null {
    const role = this.workerOf(id)?.role
    return role === 'marketing' ? MARKETING : role === 'support' ? SUPPORT : null
  }

  /** What they just wrote goes on the pile. */
  private newSheet(a: Actor, l: Live): void {
    const p = this.deskOf(a.id)
    if (!p) return
    // The thoughts of these two can quote what a stranger wrote, or a draft, so they never say them aloud
    const own = this.smallTalk(a.id)
    this.say(a, own ? pick(own.work) : l.thought.replace(/[*_`#>]/g, '').replace(/\s+/g, ' ').slice(0, 90), 4.5, null, true)
    if (this.still) return
    const from = { x: p.x * T + 30, y: p.y * T + (p.turn ? 14 : 4) }
    this.bits.push({ kind: 'sheet', c: '', ...from, vx: 0, vy: 0, g: 0, t: 0, secs: 0.7, from, to: { x: p.x * T + 6, y: p.y * T + (p.turn ? 18 : 6) }, arc: 14 })
  }

  safe(): { p: Placed; mouth: Point } | null {
    const p = this.items('safe')[0]
    return p ? { p, mouth: { x: p.x * T + 24, y: p.y * T - 4 } } : null
  }

  /** Where to stand at the safe. */
  atSafe(a: Actor): Stand | null {
    const p = this.items('safe')[0]
    return p ? this.beside(p, a, this.pile) : null
  }

  /** Tiles in front of the safe that are under coins. */
  get pile(): number {
    return coinsOutside(this.state.funds, safeFull(this.state)) ? 1 : 0
  }

  /* ---------- Cars ---------- */

  /** Their car, in their space. Whoever has none came on foot. */
  park(id: string, spec: CarSpec): void {
    const x = this.spaceOf(id)
    if (x !== null) this.cars.push({ id, spec, x, y: OUT.park + 46, dir: 'up', v: 0, moving: false, seq: 0, flash: 0 })
  }

  /** You and Claude have the two closest to the door, so nobody else ends up in them. */
  spaces = new Map<string, number>([[YOU, SPACES[0]], [MANAGER, SPACES[1]]])
  /** Everybody keeps the same space, one for each car. Null: the car park is full. */
  spaceOf(id: string): number | null {
    let x = this.spaces.get(id)
    if (x === undefined) {
      const used = new Set(this.spaces.values())
      const free = spacesOf(this.state.lot?.level ?? 0).filter((s) => !used.has(s))
      // One with a sign for somebody else only when there's no other
      x = free.find((s) => !this.bayAt(s)) ?? free[0]
      if (x === undefined) return null
      this.spaces.set(id, x)
    }
    return x
  }

  /** Who has a space by its sign, if anybody. */
  private bayAt(space: number): string | null {
    return bayOf(space, this.state.items, this.state.lot)?.[1] ?? null
  }

  /** Whoever got a sign has that space from now on. Cars that stand there change places at once; one that's on its way comes to its old one first. */
  private assignSpaces(): void {
    const { items, lot } = this.state
    const key = lot ? `${lot.level >= 3} ${JSON.stringify(lot.bays)} ${items.filter((p) => isBaySign(p.item)).map((p) => `${p.id}${p.x}`)}` : ''
    if (key === this.bayKey) return
    this.bayKey = key
    const all = spacesOf(lot?.level ?? 0)
    const was = [...this.spaces]
    const now = new Map<string, number>()
    const mine = new Map(all.flatMap((s): [string, number][] => { const who = this.bayAt(s); return who && who !== VISITORS ? [[who, s]] : [] }))
    for (const [id] of was) if (mine.has(id)) now.set(id, mine.get(id)!)
    const used = new Set(now.values())
    // The rest keep theirs if they can.
    for (const [id, s] of was) if (!now.has(id) && all.includes(s) && !used.has(s) && !this.bayAt(s)) { now.set(id, s); used.add(s) }
    this.spaces = now
    for (const [id] of was) if (!now.has(id)) this.spaceOf(id)
    for (const c of this.cars) if (!c.moving && c.y === PARKED) c.x = this.spaces.get(c.id) ?? c.x
  }

  /** Where somebody gets in and out of a car in the space at `x`: on the pavement, or behind what stands there. */
  kerb(x: number): Point {
    const col = Math.floor(x / T)
    return { x: col, y: this.blocked[30 * 60 + col] ? 29 : 30 }
  }

  /** What stands outside for the season, except where something else does. */
  private seasonal(): ReturnType<typeof outsideThings> {
    if (!this.season) return []
    const { items, tier } = this.state
    return outsideThings(this.season, tier, +this.snow).filter(({ tile }) => !tile || !items.some((p) => { const { w, h } = sizeOf(p); return placeOf(p.item) && tile[0] >= p.x && tile[0] < p.x + w && tile[1] >= p.y && tile[1] < p.y + h }))
  }

  private carOf(id: string): CarSpec | undefined {
    return id === YOU ? this.state.mine.car : id === MANAGER ? this.state.manager.car : this.workerOf(id)?.car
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

  /** Another car that set off earlier is close ahead, or a tortoise. */
  private inTheWay(c: Car, dx: number, dy: number): boolean {
    if (petAhead(this, c, dx, dy)) return true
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
    if (a.where === 'here') this.run(a, lifeOf(this, a))
  }

  /** Another person or car that comes and goes on its own. */
  street(s: Script): void {
    this.streets.push(s)
  }

  visitor(look: LookSpec): Actor {
    return this.someone(COURIER, 'courier', 'Courier', look)
  }

  /** Somebody who stays outside: from a firm, or walking by. */
  outsider(id: string, look: LookSpec): Actor {
    return this.someone(id, 'courier', 'Somebody', look)
  }

  /** One of the two movers. */
  mover(id: string, who: 0 | 1): Actor {
    return this.someone(id, 'courier', who ? 'Niece' : 'Heave', MOVERS[who])
  }

  /** One of the children at the door. */
  child(n: number, costume: Treater): Actor {
    return Object.assign(this.someone(`child${n}`, 'courier', 'Child', NO_ONE), { costume })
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

  /** Show a wallpaper or floor in the office without buying it; null goes back to the real one. Closing the shop does, too. */
  tryOn(what: 'wall' | 'floor', n: number | null): void {
    if (this.trying[what] === n) return
    this.trying = { ...this.trying, [what]: n }
    this.refresh()
    this.last = 0
  }

  /** Show a new layout in the office, over how it is now; null ends it. */
  preview(plan: Plan | null): void {
    if ((this.planned?.plan ?? null) === plan) return
    if (plan) this.finish()
    this.planned = plan && { plan, changes: changesOf(this.state.items, plan) }
    this.hot = null
    this.refresh()
    this.last = 0
  }

  /** Work everything out again, also from what the movers did. */
  refresh(): void {
    this.update(this.real, this.live)
  }

  /** Whatever the movers haven't done yet is simply there (`done`: that was all of it). They say goodbye and leave. */
  finish(done = false): void {
    if (!this.acting) return
    const left = [...this.acting.todo.values()]
    this.acting = null
    this.refresh()
    shine(this, done ? this.state.items : left)
    this.last = 0
  }

  effect(kind: 'dust' | 'sparkle', at: Point, w: number, h: number): void {
    this.effects.push({ kind, at, w, h, t: 0 })
  }

  /** What pictureOf needs to know about something. */
  extraOf(p: { item: string; worker?: string }): Extra {
    return { ws: p.item === 'manager' ? this.workspace(MANAGER) : p.item === 'desk' ? this.workspace(p.worker ?? '') : undefined, scene: this.scene }
  }

  /** What the mouse can be on in the preview. Something new has no id yet. */
  private planAreas(): void {
    const { changes } = this.planned!
    const f = floorOf(this.state.tier)
    this.areas = [...changes.same, ...changes.moved.map((x) => x.to), ...changes.fresh.map((p, i) => ({ ...p, id: `new${i}` }))].map((p) => {
      const { img, dx, dy } = pictureOf(p, this.extraOf(p))
      const { kind } = ITEM[p.item]
      return { hit: { kind: 'item', id: p.id }, x: p.x * T + dx, y: (kind === 'wall' ? f.y : p.y) * T + dy, w: img.width, h: img.height, z: kind === 'wall' ? -2 : kind === 'floor' ? -1 : p.y + sizeOf(p).h }
    })
  }

  private describePlan(id: string): { title: string; text: string } | null {
    const { changes: c } = this.planned!
    const p = id.startsWith('new') ? c.fresh[+id.slice(3)] : this.item(id)
    if (!p) return null
    const m = c.moved.find((x) => x.to.id === id)
    const title = p.item === 'desk' || p.item === 'manager' ? this.describe({ kind: 'item', id })?.title : ITEM[p.item].name
    return { title: title ?? ITEM[p.item].name, text: id.startsWith('new') ? DECORATE.key.new : m ? DECORATE.key[m.turned ? 'turned' : 'moved'] : '' }
  }

  /** Say something next to the mouse for a moment; false when the mouse isn't over the office. */
  hint(text: string): boolean {
    if (!this.mouse) return false
    this.remark = { text, until: performance.now() + 1800 }
    this.last = 0
    return true
  }

  build(on: boolean, ghost: Ghost | null): void {
    if (this.building && !on) { this.tryOn('wall', null); this.tryOn('floor', null) }
    if (ghost?.item !== this.ghost?.item) this.remark = null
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

  /** As close as possible with the whole building in view, beside the team's list, and no parked car cut off at the side. */
  fitZoom(): void {
    const f = floorOf(this.state.tier)
    const i = this.insetTo
    const w = this.canvas.width - (i.left + i.right) * this.dpr
    const h = this.canvas.height - (i.top + i.bottom) * this.dpr
    const least = Math.max(this.minZoom, 1)
    const most = clamp(Math.floor(Math.min(w / (f.w * T + 14), h / (f.h * T + WALL_H + 30))), least, 6)
    this.cam = this.overview()
    // Closer than this the car park is below the picture, and its width doesn't count.
    const lot = 2 * (15 + Math.max(...[...this.spaces.values()].map((x) => Math.abs(x - DOOR.x))))
    const below = (this.canvas.height / 2 - ((i.top - i.bottom) / 2) * this.dpr) / (OUT.park + 4 - this.cam.y)
    const good = Array.from({ length: most - least + 1 }, (_, n) => most - n).find((z) => z >= below || lot * z <= w)
    this.zoom = good ?? most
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
    // While building, whoever sits at a desk and the papers on it aren't in the way of picking it up.
    for (const a of this.areas) if ((!this.building || a.hit.kind === 'item' || a.hit.kind === 'movers') && p.x >= a.x && p.y >= a.y && p.x < a.x + a.w && p.y < a.y + a.h && (!best || a.z >= best.z)) best = a
    if (best || this.building) return best
    // Cables are thin, so close to one is good enough.
    let least = 3
    for (const c of this.cables) {
      const d = this.plugged(c) ? away(c, p) : Infinity
      if (d < least) { least = d; best = { hit: { kind: 'cable', id: c.who }, x: p.x - 4, y: p.y - 4, w: 8, h: 8, z: 0 } }
    }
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
    if (this.planned) return
    if (this.hitAt(p)?.hit.kind === 'movers') { this.finish(); return }
    if (this.building) {
      // One after the other: the mouse says so (see hover).
      if (this.acting) return
      if (this.ghost) { const t = this.ghostTile(p); this.host.place(t.x, t.y); return }
      const it = this.hitAt(p)
      if (it?.hit.kind === 'item') this.host.lift(it.hit.id)
      return
    }
    const a = this.hitAt(p)
    if (a) {
      // A present needs the player's hands, on auto as well.
      if (a.hit.kind === 'gift') { const you = this.actors.get(YOU)!; if (!you.carry && !this.asked) this.send(a.hit); return }
      this.openHit(a.hit)
      if (!this.auto && a.hit.kind !== 'papers' && a.hit.kind !== 'cable' && !(a.hit.kind === 'person' && a.hit.id === YOU)) this.send(a.hit)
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

  private openHit(hit: Hit): void {
    if (hit.kind === 'drawer' || (hit.kind === 'item' && this.item(hit.id)?.item === 'board')) {
      this.board.want = null
      this.turnPage(hit.kind === 'drawer' ? 'drawer' : sideOf(this))
      this.host.open({ kind: 'item', id: hit.id })
    // The player's car leads to the same place as the player.
    } else this.host.open(hit.kind === 'car' && hit.id === YOU ? { kind: 'person', id: YOU } : hit)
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
    if (waiting(this)) offer({ kind: 'treat' }, 'Give them sweets', { x: DOOR.x, y: DOOR.y - 34 }, far(DOOR.x, DOOR.y + 6) - 20)
    for (const a of this.actors.values()) {
      if (a.id === YOU || a.where !== 'here' || a.kind === 'courier') continue
      const w = this.workerOf(a.id)
      offer({ kind: 'person', id: a.id }, pay && w && w.owed > 0 ? `Pay ${a.name} ${amountText(w.owed)}` : `Talk to ${a.name}`, { x: a.x, y: a.y - 36 }, far(a.x, a.y) - (pay && w?.owed ? 10 : 0), 34)
    }
    if (!you.carry) for (const c of this.pets) if (!c.asleep && !c.free) offer({ kind: 'pet', id: c.id }, `Pat ${c.pet.name || 'the cat'}`, { x: c.x, y: c.y - 14 }, far(c.x, c.y) + 2, 30)
    // Before whoever admires the tree next to them
    if (!you.carry) for (const u of underTree(this).slice(-1)) offer({ kind: 'gift', id: u.gift.id }, giftText(this, u.gift.id), { x: u.x, y: u.y - 34 }, far(u.x, u.y) - 20)
    for (const p of this.state.items) {
      const it = ITEM[p.item]
      if (!it || it.kind === 'floor' || p.item === 'desk' && !p.worker) continue
      const { w, h } = sizeOf(p)
      const wall = it.kind === 'wall'
      const top = wall ? floorOf(this.state.tier).y * T - 6 : p.y * T
      const bottom = wall ? top + 6 : (p.y + h) * T
      const d = Math.hypot(Math.max(p.x * T - you.x, 0, you.x - (p.x + w) * T), Math.max(top - you.y, 0, you.y - 6 - bottom))
      const owner = p.worker ? this.workerOf(p.worker) : null
      const wires = p.item === 'network' ? undone(this) : null
      const text = wires ? (wires === 'router' || wires === 'switch' ? `Set up the ${wires}` : 'Lay a cable') : p.item === 'network' ? 'Look at the network rack' : p.item === 'desk' && p.worker === YOU ? (this.asked ? (this.asked.what === 'request' ? 'Answer the request' : 'Answer the question') : 'Use your computer') : p.item === 'safe' ? (you.carry === 'sack' ? 'Put it in the safe' : pay ? 'Put the wages back' : 'Open the safe') : p.item === 'manager' ? 'Look at Claude’s desk' : owner ? `Look at ${owner.name}’s desk` : p.id === NOTES ? 'Look through the notes' : it.gives || p.item === 'board' || p.item === 'plant' ? it.name : ''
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
      if ((p?.worker && p.worker !== YOU) || p?.item === 'manager' || p?.item === 'board' || p?.id === NOTES || (p?.item === 'network' && !undone(this))) { this.openHit(r.hit); return }
    }
    // Their own computer is on as soon as they turn to it. With something waiting, once they sit there.
    if (r.hit.kind === 'item' && !this.asked && this.item(r.hit.id)?.worker === YOU) this.host.open(r.hit)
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
    leave(this)
  }

  private busyNow(): boolean {
    if (this.inset.right !== this.insetTo.right || this.inset.left !== this.insetTo.left) return true
    if (this.bits.length || this.effects.length || this.acting || this.keys.size || this.drag || this.goal || this.building || this.mouse) return true
    if (this.cars.some((c) => c.moving) || turning(this) || this.scene.drawer % 1) return true
    for (const a of this.actors.values()) if (a.where === 'street' || (a.where === 'here' && (a.moving || a.working || a.say))) return true
    return petsMove(this)
  }

  /** Move time on. Public for tests, which can fast-forward. */
  step(dt: number): void {
    this.t += dt
    const s = this.scene
    s.t = this.t
    if (this.t > this.slow) { this.slow = this.t + 1; s.now = new Date(); s.dark = darkness(s.now); if (seasonNow() !== this.season || snows() !== this.snow) this.refresh(); if (this.acting && this.t > this.acting.late) this.finish(); this.report(); this.tend(); tendBoard(this); tendVisit(this); tendGifts(this); tendOutside(this, this.ground); tendMess(this); tendDays(this) }
    this.unroll?.()
    s.flip = this.still ? this.board.turns : Math.min(this.board.turns, s.flip + dt / TURN)
    s.drawer = this.still ? +this.board.open : clamp(s.drawer + (this.board.open ? dt : -dt) * 4, 0, 1)
    s.net = netOf(this)
    s.used = new Set([...this.taken.keys()].filter((k) => k[0] !== '@').map((k) => k.split(':')[0]))
    const you = this.actors.get(YOU)!
    this.steer(you, dt)
    for (const a of [...this.actors.values()]) {
      // One that waits for room doesn't get older, but isn't worth saying after a while.
      if (a.say && (a.say.waits === undefined ? (a.say.t += dt) > a.say.secs : this.t - a.say.waits > 4)) { a.say = null; if (a.face === 'happy' || a.face === 'sad') a.face = 'plain' }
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
    for (const a of this.actors.values()) if (a.kind === 'helper') rollAlong(a, this.still)
    stepDays(this)
    tendCabin(this)
    stepPets(this, dt)
    // A script may start another one, so new ones are collected separately.
    const streets = this.streets
    this.streets = []
    const on = streets.filter((x) => !x.next(dt).done)
    this.streets.unshift(...on)
    for (const c of this.cars) c.flash = Math.max(0, c.flash - dt)
    // The door opens for whoever is close
    const near = [...this.actors.values()].some((a) => a.where === 'here' && Math.abs(a.x - DOOR.x) < 20 && Math.abs(a.y - DOOR.y) < 26)
    this.door = clamp(this.door + (near ? 5 : -3) * dt, 0, 1)
    this.effects = this.effects.filter((e) => (e.t += dt / (e.kind === 'dust' ? DUST : SPARKLE)) < 1)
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

  /** What the player leaves undone gets done anyway, one thing after the other. */
  private tend(): void {
    if (this.auto || this.laying || !undone(this)) { this.idleWires = 0; return }
    if (++this.idleWires < 120) return
    this.idleWires -= 4
    plug(this, undone(this)!)
  }

  /** Whether a cable is there. The manager's comes with the switch. */
  private plugged(c: Cable): boolean {
    const n = this.state.network
    return n.router && n.switch && (c.who === MANAGER || n.wired.includes(c.id))
  }

  /** The cables that lie there, painted once for as long as nothing changes. */
  private drawWires(): void {
    const { g } = this
    const f = floorOf(this.state.tier)
    const key = `${this.version} ${this.state.network.router && this.state.network.switch} ${this.state.network.wired}`
    if (this.wires?.key !== key) {
      const img = document.createElement('canvas')
      img.width = f.w * T
      img.height = f.h * T
      const c2 = img.getContext('2d')!
      c2.translate(-f.x * T, -f.y * T)
      for (const c of this.cables) if (this.plugged(c)) drawCable(c2, c)
      this.wires = { key, img }
    }
    g.drawImage(this.wires.img, f.x * T, f.y * T)
    for (const c of this.cables) {
      if (this.laying?.id === c.id) { drawCable(g, c, c.color, c.len * this.laying.k); continue }
      if (!this.plugged(c)) continue
      if (c.who === this.hot || c.who === this.picked) drawCable(g, c, '#ffffff')
      if (this.online(c.who)) drawTraffic(g, c, this.t, this.still)
    }
  }

  /** Tell the view what everybody is up to. */
  private report(): void {
    const out: Record<string, string> = {}
    for (const a of this.actors.values()) if (a.kind !== 'courier') out[a.id] = a.where === 'home' ? 'At home' : a.where !== 'here' ? (a.gone ? 'Leaving' : a.up || 'On the way') : a.up
    const key = JSON.stringify(out)
    if (key === this.doingKey) return
    this.doingKey = key
    this.host.doing(out)
  }

  /* ---------- Drawing ---------- */

  private paintGround(): void {
    const { tier, wall, floor, items } = this.state
    const { season } = this
    const f = floorOf(tier)
    const fy = f.y * T
    const house = this.state.front?.id ?? 'brick'
    const fresh = makeGround(tier, this.trying.wall ?? wall, this.trying.floor ?? floor, items, this.state.sign)
    // The wall and floor inside the building: nothing else changes with the wallpaper, and dressing up the rest takes long.
    const [x, y, w, h] = [f.x * T + PAD.x, fy - WALL_H + PAD.y, f.w * T, f.h * T + WALL_H]
    const key = this.outdoors
    const made = outside?.key !== key
    if (!outside || made) {
      const q = fresh.getContext('2d')!
      q.setTransform(1, 0, 0, 1, PAD.x, PAD.y)
      if (house !== 'brick') drawHouseEdge(q, house, tier)
      if (this.state.lot) paintLot((x, y, w, h, c) => { q.fillStyle = c; q.fillRect(Math.round(x), Math.round(y), w, h) }, this.state.lot)
      q.setTransform(1, 0, 0, 1, 0, 0)
      // The grass and the trees are read from the ground as it is before it's dressed up.
      outside = { key, yard: makeYard(this, fresh, season, tier), ground: fresh, trim: null, front: makeHouseFront(house, tier) }
      if (season) {
        const g = fresh.getContext('2d')!
        const plain = g.getImageData(x, y, w, h)
        outside.yard.cover = dressGround(fresh, season, tier, this.snow)
        outside.front = dressFront(outside.front, season, +this.snow)
        outside.trim = trimOf(plain, g.getImageData(x, y, w, h))
      }
    } else {
      const g = outside.ground.getContext('2d')!
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.drawImage(fresh, x, y, w, h, x, y, w, h)
      if (outside.trim) g.drawImage(outside.trim, x, y)
    }
    this.ground = outside.ground
    const g = this.ground.getContext('2d')!
    g.setTransform(1, 0, 0, 1, PAD.x, PAD.y)
    // In the preview they're drawn with everything else.
    for (const p of this.planned ? [] : items) {
      const kind = ITEM[p.item]?.kind
      const s = kind === 'wall' || kind === 'floor' ? sprite(p) : null
      if (s) g.drawImage(s.img, p.x * T + s.dx, (kind === 'wall' ? fy : p.y * T) + s.dy)
    }
    if (season) dressWall(this.ground, season, tier)
    compose(outside.yard, this.ground, made ? undefined : { x: f.x * T, y: fy - WALL_H, w: f.w * T, h: f.h * T + WALL_H }, made)
    if (made) tendGround(this, outside.yard, this.ground)
  }

  /** What's outside besides the ground itself. */
  get yard(): Yard | null {
    return outside?.yard ?? null
  }

  /** What somebody wears on their head for the season. */
  private hatOf(a: Actor): HatName | null {
    if (partyHat(this, a)) return 'party'
    return this.season && a.kind !== 'courier' ? hatFor(this.season, a.seed) : null
  }

  /** The desk somebody has today. The same object as long as nothing changed, so its pictures can be kept. */
  workspace(id: string): Workspace {
    const w = id === MANAGER ? this.state.manager : id === YOU ? this.state.mine : this.workerOf(id)
    const key = w ? JSON.stringify([w.wish, w.bought]) : ''
    let d = this.desks.get(id)
    if (!d || d.key !== key) {
      this.desks.set(id, (d = { key, ws: w ? workspaceOf(w) : PLAIN }))
      const p = this.workerOf(id)
      if (w) setOwner(d.ws, { id, role: p?.role, traits: p?.traits, legend: p?.legend, studio: () => this.state.name })
    }
    return d.ws
  }

  papersOf(id: string): number {
    return id === MANAGER ? this.state.manager.papers : this.workerOf(id)?.papers ?? 0
  }

  private ghostTile(p: Point): Point {
    const { w, h } = sizeOf(this.ghost!)
    const at = { x: Math.round(p.x / T - w / 2), y: ITEM[this.ghost!.item].kind === 'wall' ? 0 : Math.round(p.y / T - h / 2) }
    if (placeOf(this.ghost!.item) !== 'parking' || p.y < 27 * T || p.y > 40 * T) return at
    // On the car park things only fit in a few places: near one, it goes there.
    if (h === 3 || familyOf(this.ghost!.item) === 'wheelstop') return { x: SPACES.reduce((a, c) => (Math.abs(c - p.x) < Math.abs(a - p.x) ? c : a)) / T - 1, y: 31 }
    return { x: at.x, y: p.y < 33.5 * T ? 30 : 36 }
  }

  /** The studio as a picture, without what people say and without anything to click. `whole`: the plot with a bit around it, else what's in sight. */
  photo(whole: boolean): HTMLCanvasElement {
    const { canvas, ctx, zoom, cam, inset, building, ghost, mouse } = this
    const c = document.createElement('canvas')
    const { x, y, w, h } = this.sight
    // What stands at the edge of the garden reaches past it.
    let [left, top, right] = [0, 0, WW]
    if (whole) for (const p of this.state.items) {
      const q = placeOf(p.item) === 'out' && sprite(p)
      if (!q) continue
      left = Math.min(left, p.x * T + q.dx - 4)
      top = Math.min(top, p.y * T + q.dy - 4)
      right = Math.max(right, p.x * T + q.dx + q.img.width + 4)
    }
    ;[c.width, c.height] = whole ? [(right - left) * 2, (WH - top) * 2] : [Math.round(w * zoom), Math.round(h * zoom)]
    Object.assign(this, { canvas: c, ctx: c.getContext('2d')!, zoom: whole ? 2 : zoom, cam: whole ? { x: (left + right) / 2, y: (top + WH) / 2 } : { x: x + w / 2, y: y + h / 2 }, inset: { left: 0, right: 0, top: 0, bottom: 0 }, building: false, ghost: null, mouse: null, quiet: true })
    try { this.draw() } finally {
      Object.assign(this, { canvas, ctx, zoom, cam, inset, building, ghost, mouse, quiet: false })
      this.draw()
    }
    return c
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
    const { season } = this
    const { tier } = this.state
    const moment: Moment = { t: this.t, still: this.still, dark: this.scene.dark, snow: +this.snow, falling: fallingAt(season) }
    if (Math.abs(this.t - this.wet.at) > 5) this.wet = { at: this.t, now: wetAt(season) }
    g.fillStyle = season ? meadowOf(season, +this.snow) : '#7fb45a'
    g.fillRect(x0, y0, w, h)
    if (this.ground) g.drawImage(this.yard?.shown ?? this.ground, -PAD.x, -PAD.y)
    drawYard(g, this, { x: x0, y: y0, w, h }, moment, this.wet.now)
    const { planned } = this
    if (!planned) { this.drawWires(); drawTracks(g, this); for (const m of this.messes) if (!m.on) drawMess(g, m, this.t, this.still) }
    if (season) drawWallLights(g, season, tier, moment)
    const seen = (x: number, y: number, r = 60) => x > x0 - r && y > y0 - r && x < x0 + w + r && y < y0 + h + r
    const list: Drawn[] = []
    const lamps: Lamp[] = []
    this.areas = []
    const now = Date.now()
    const s = this.scene
    const fy = floorOf(this.state.tier).y * T
    for (const p of this.state.items) if (!planned || placeOf(p.item)) this.drawItem(p, fy, now, list, lamps, seen)
    this.drawBays()
    if (!planned) { addDays(g, this, list); for (const m of this.messes) { const p = m.on && this.item(m.on); if (p) list.push({ z: (p.y + sizeOf(p).h) * T + 0.5, draw: () => drawMess(g, m, this.t, this.still) }) } }
    if (!planned) for (const b of this.stands) list.push({ z: (b.y + 1) * T - 1, draw: () => drawStand(g, b, this.still ? 0 : this.t) })
    const under = underTree(this)
    if (!planned) this.decor.forEach((d, i) => {
      const { z, ...box } = decorBox(d)
      list.push({ z, draw: () => drawDecor(g, d, moment, under) })
      this.areas.push({ hit: isTree(d) ? { kind: 'tree' } : { kind: 'decor', id: String(i) }, ...box, z })
      if (isTree(d)) for (const u of under) this.areas.push({ hit: { kind: 'gift', id: u.gift.id }, ...giftBox(u), z: z + 0.5 })
      const foot = decorFoot(d)
      const l = s.dark > 0 ? pieceLamp(d.name, foot.x, foot.y, moment) : null
      if (l) lamps.push({ ...l, inside: true })
    })
    if (season) {
      for (const p of this.seasonal()) if (seen(p.x, p.y)) list.push({ z: p.y, draw: () => drawPiece(g, p.piece, p.x, p.y, moment) })
      list.push({ z: DOOR.y + 3.5, draw: () => drawEntrance(g, season, tier, moment) })
      if (s.dark > 0) lamps.push(...seasonLamps(season, tier, moment))
    }
    // Whoever is indoors would be in the way of the new layout.
    const inside = (p: Point) => !!planned && p.y < DOOR.y
    addPets(g, this, list, this.areas, seen, inside)
    for (const a of this.actors.values()) if ((a.where === 'here' || a.where === 'street') && seen(a.x, a.y) && !inside(a)) this.drawActor(a, list)
    for (const c of this.cars) {
      if (!seen(c.x, c.y, 80)) continue
      const { van } = c
      if (van) {
        const go = { moving: c.moving, ...van }
        list.push({ z: c.y, draw: () => drawVehicle(g, c.x, c.y, c.dir, van.kind, go, moment) })
        if (this.acting && van.kind === 'movevan') this.areas.push({ hit: { kind: 'movers' }, x: c.x - 15, y: c.y - 62, w: 30, h: 66, z: c.y })
        if (s.dark > 0) lamps.push(...vehicleLamps(c.x, c.y, c.dir, van.kind, go, moment))
        continue
      }
      list.push({ z: c.y, draw: () => drawCar(g, c.x, c.y, c.dir, c.spec, c.moving, this.t, (moment.falling ?? 0) > 0 || this.wet.now > 0.2) })
      const plug = !c.moving && c.y === PARKED && isElectric(c.spec) && this.chargerAt(c.x)
      if (plug) list.push({ z: c.y + 0.6, draw: () => drawPlug(g, plug.x * T + 8, (plug.y + 1) * T, c, this.t, this.still) })
      const long = c.dir === 'left' || c.dir === 'right'
      if (this.actors.has(c.id)) this.areas.push({ hit: { kind: 'car', id: c.id }, x: c.x - (long ? 22 : 13), y: c.y - (long ? 24 : 42), w: long ? 44 : 26, h: long ? 24 : 42, z: c.y })
      if (c.moving || c.flash > 0) {
        const len = carLength(c.spec) / 2 + 16
        const [dx, dy] = { left: [-len, -8], right: [len, -8], up: [0, -56], down: [0, 8] }[c.dir]
        lamps.push({ x: c.x + dx, y: c.y + dy, r: 44, a: c.flash > 0 && Math.floor(this.t * 6) % 2 ? 0.2 : 0.75 })
      }
    }
    addYard(g, this, list, moment)
    for (const x of lampPosts) { list.push({ z: OUT.road - 3, draw: () => { drawLampPost(g, x, OUT.road - 3, s.dark > 0); if (season) drawPostTrim(g, season, x, OUT.road - 3, moment) } }); if (s.dark > 0) lamps.push({ x, y: OUT.road - 36, r: 66, a: 0.8 }) }
    list.push({ z: DOOR.y + 3, draw: () => { if (outside) g.drawImage(outside.front.img, outside.front.x, outside.front.y); drawDoor(g, this.door) } })
    const signs = signsOf(this.state).map((spec) => ({ spec, at: signSpot(spec) }))
    for (const { spec, at } of signs) {
      // On the roof it stands behind everything.
      list.push({ z: spec.place === 'roof' ? fy - WALL_H - 8 : at.y, draw: () => { drawOutdoorSign(g, at.x, at.y, spec, this.t, s.dark, this.still); if (season && spec.place === 'path') drawSignTrim(g, season, signBox(spec), moment) } })
      lamps.push(...signLamps(spec, at.x, at.y, s.dark))
    }
    addLot(g, list, this.state.lot, this.t, this.still)
    const house = this.state.front?.id ?? 'brick'
    if (s.dark > 0) lamps.push(...houseLamps(house, tier, s.dark))
    if (this.atDoor > 0) {
      const n = clamp(Math.ceil(this.atDoor / 1.5e6), 1, 5)
      for (let i = 0; i < n; i++) { const x = DOOR.x + 27 + (i % 3) * 13 - (i > 2 ? 6 : 0); const y = DOOR.y + 24 + (i % 2) * 3 - (i > 2 ? 9 : 0); list.push({ z: y + (i > 2 ? 9.5 : 0), draw: () => drawSack(g, x, y, sackSize(this.atDoor)) }) }
      this.areas.push({ hit: { kind: 'sacks' }, x: DOOR.x + 18, y: DOOR.y + 4, w: 14 * Math.min(3, n) + 6, h: 26, z: DOOR.y + 40 })
    }
    for (const { kind, at, w, h, t } of this.effects) list.push({ z: at.y + 2, draw: () => (kind === 'dust' ? drawDust(g, at.x, at.y, w, t, moment) : drawSparkle(g, at.x, at.y, w, h, t, moment)) })
    list.sort((a, b) => a.z - b.z)
    for (const d of list) d.draw()
    for (const b of this.bits) if (b.t >= 0 && b.kind !== 'text' && b.kind !== 'icon') this.drawBit(b)
    if (season) drawAir(g, season, { x: x0, y: y0, w, h }, tier, moment)
    if (season !== 'christmas') drawRain(g, { x: x0, y: y0, w, h }, tier, moment)
    if (s.dark > 0) lamps.push({ x: DOOR.x, y: DOOR.y + 10, r: 46, a: 0.7 })
    drawNight(g, { x: x0, y: y0, w, h }, s.dark, lamps, this.state.tier, 0.68, this.lights)
    if (s.dark > 0) {
      drawHouseLights(g, house, tier, s.dark)
      drawLotGlow(g, this.state.lot, s.dark)
      for (const { spec, at } of signs) drawSignGlow(g, at.x, at.y, spec, this.t, s.dark, this.still)
    }
    for (const c of this.cars) if (c.van && seen(c.x, c.y, 80)) drawBeacon(g, c.x, c.y, c.dir, c.van.kind, c.van, moment)
    // Neon under a car shines through the night, but not through the car itself.
    if (s.dark > 0) for (const c of this.cars) if (!c.van && glows(c.spec) && seen(c.x, c.y, 80)) { drawUnderglow(g, c.x, c.y, c.dir, c.spec, s.dark * 0.5); drawCarLights(g, c.x, c.y, c.dir, c.spec, s.dark) }
    for (const b of this.bits) if (b.t >= 0 && (b.kind === 'text' || b.kind === 'icon')) this.drawBit(b)
    if (planned) { drawPreview(g, planned.changes, tier, moment, (p) => this.extraOf(p), this.hot); this.planAreas() } else if (this.building && !this.acting) this.drawBuilding(fy)
    this.bubbles = []
    if (!this.quiet) for (const a of [...this.actors.values()].filter((a) => a.where === 'here' && a.say && !inside(a)).sort((a, b) => b.say!.t - a.say!.t)) this.drawBubble(a)
    if (!this.quiet) drawPetTag(g, this, this.sight)
    const reach = this.quiet ? null : this.reach()
    if (reach) this.drawPrompt(reach.text, reach.at)
    if (!this.quiet) this.hover()
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(buf, 0, 0, w, h, Math.round((x0 - left) * zoom), Math.round((y0 - top) * zoom), w * zoom, h * zoom)
  }

  private chargerAt(space: number): Placed | undefined {
    return this.state.items.find((p) => p.y === 30 && familyOf(p.item) === 'charger' && spaceAt(p.x) === space)
  }

  /** Names on the ground where bay signs say who parks there. */
  private drawBays(): void {
    const { items, lot } = this.state
    if (!lot) return
    for (const p of items) {
      const who = isBaySign(p.item) ? lot.bays[p.id] : undefined
      const space = who && spaceAt(p.x)
      if (space) drawBayName(this.g, space, this.bayName(who), LOT_PAINTS[lot.paint].color)
    }
  }
  private bayName(who: string): string {
    return who === VISITORS ? 'Visitors' : who === YOU ? 'You' : who === MANAGER ? 'Claude' : this.workerOf(who)?.name ?? ''
  }

  /** The colour of the mug somebody has taken from their desk, while they drink there. */
  private mugOf(a: Actor | undefined): string | undefined {
    return a && (a.arms === 'cup' || a.arms === 'sip') && !a.carry && this.seated(a.id) ? this.workspace(a.id).mug : undefined
  }

  private drawItem(p: Placed, fy: number, now: number, list: Drawn[], lamps: Lamp[], seen: (x: number, y: number, r?: number) => boolean): void {
    const { g, t } = this
    const it = ITEM[p.item]
    if (!it) return
    const lifted = this.ghost?.id === p.id
    const x = p.x * T
    const y = p.y * T
    const out = placeOf(p.item)
    if (out && !seen(x + 32, y, 110)) return
    if (p.item === 'desk' || p.item === 'manager') {
      const id = p.item === 'manager' ? MANAGER : p.worker ?? ''
      const l = this.liveOf(id)
      const a = this.actors.get(id)
      const wide = sizeOf(p).w * T
      const here = a?.where === 'here'
      const seated = this.seated(id)
      const ws = this.workspace(id)
      // Not those they're just carrying to the drawer.
      const papers = a?.carry === 'papers' && id !== YOU ? 0 : this.papersOf(id)
      // Real work shows up here even while whoever does it is still on the way.
      const state = !id ? 'off' : l.working || (id === YOU && seated && this.asked) ? 'on' : here ? 'rest' : 'off'
      const view = { ws, tint: p.tint, turn: p.turn, papers, state, screens: l.screens, live: l, writing: seated && l.working && l.doing === 'think', drinking: this.mugOf(a) !== undefined, spare: seated && a?.spare?.on === 'pc' ? spareView(this, a) : null, weeks: this.weeksOf(id) } as const
      list.push({ z: y + (p.turn ? 31 : 15), draw: () => { if (lifted) g.globalAlpha = 0.35; drawDesk(g, x, y, view, t, now, wide); if (card) drawCard(g, x + ((wide - 48) >> 1) + 11, y + (p.turn ? 14 : 2), this.workerOf(id)); this.drawExtras(p, id, x + ((wide - 48) >> 1), y + (p.turn ? 11 : -1)); g.globalAlpha = 1 } })
      const card = seated && this.cards.has(id)
      const chair = id ? ws.chair : '#6b737d'
      if (!lifted) list.push({ z: y + (p.turn ? 11 : 31), draw: () => drawChair(g, x + wide / 2, y + (p.turn ? 14 : 31), chair, !p.turn) })
      const piles = pileSizes(papers)
      if (piles[1]) list.push({ z: y + 28, draw: () => drawPapers(g, x + 1, y + (p.turn ? 9 : 29), piles[1]) })
      if (piles[2]) list.push({ z: y + 28, draw: () => drawPapers(g, x + wide - 11, y + (p.turn ? 9 : 29), piles[2]) })
      if (id && p.item === 'desk' && !lifted) list.push({ z: y + 33, draw: () => namePlate(g, x + wide / 2, y + 33, id === YOU ? 'You' : this.workerOf(id)?.name ?? '') })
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
      const full = safeFull(this.state)
      list.push({ z: base - 1, draw: () => {
        if (lifted) g.globalAlpha = 0.35
        drawSafe(g, x + 2, base - SAFE_H, n, this.safeDoor, full)
        g.globalAlpha = 1
        drawCounter(g, x + 24, p.y * T === fy ? fy - WALL_H + 2 : base - SAFE_H - 16, n, t, full)
      } })
      if (coinsOutside(n, full)) list.push({ z: base + 9, draw: () => { const f = floorOf(this.state.tier); const hh = drawPile(g, x + 24, base + 9, n, full, [f.x * T, (f.x + f.w) * T]); if (!this.still) glints(g, x + 4, base + 6 - hh, SAFE_W, hh, t, 5) } })
      this.areas.push({ hit: { kind: 'item', id: p.id }, x: x + 2, y: base - SAFE_H, w: SAFE_W, h: SAFE_H + (coinsOutside(n, full) ? 10 : 0), z: base })
      return
    }
    const q = sprite(p, this.scene.net.step)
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
      if (this.building) this.areas.push({ hit: { kind: 'item', id: p.id }, x, y, w: sizeOf(p).w * T, h: sizeOf(p).h * T, z: 0 })
      return
    } else if (out && q) {
      const { w, h } = sizeOf(p)
      const flat = isFlat(p.item)
      const white = this.season === 'christmas' && this.snow && !flat
      const put = (img: HTMLCanvasElement, snow = white) => { if (lifted) g.globalAlpha = 0.35; g.drawImage(snow ? snowOn(img) : img, sx, sy - (snow ? 2 : 0)); g.globalAlpha = 1 }
      const parts = partsOfRoofed(p)
      // What lies flat is under everybody and everything. A roof is over them, and what holds it up behind them.
      if (flat) put(q.img)
      else if (parts) list.push({ z: y + 1, draw: () => put(parts.under, false) }, { z: y + h * T - 1, draw: () => put(parts.over) })
      else list.push({ z: y + h * T - 1, draw: () => put(q.img) })
      if (this.scene.dark > 0) lamps.push(...outsideLamps(p, t, this.still))
      // Cars under a roof can still be clicked.
      if (this.building || !(flat || (out === 'parking' && h === 3))) this.areas.push({ hit: { kind: 'item', id: p.id }, ...(flat ? { x, y, w: w * T, h: h * T } : { x: sx, y: sy, w: q.img.width, h: q.img.height }), z: flat ? 0 : y + h * T - 1 })
    } else if (q) {
      const base = y + sizeOf(p).h * T
      const played = familyOf(p.item) === 'guitar' && [...this.actors.values()].some((a) => a.carry === 'guitar' && a.near === p.id)
      list.push({ z: base - 1, draw: () => { if (lifted) g.globalAlpha = 0.35; if (p.item === 'board' && !lifted) { drawBoard(g, sx, sy, this.scene, (id) => this.workerOf(id), p.id !== this.items('board')[0].id); return } const top = played ? STAND : 0; g.drawImage(q.img, 0, top, q.img.width, q.img.height - top, sx, sy + top, q.img.width, q.img.height - top); if (!lifted) { drawLive(g, p, sx + 1, sy + 1, this.scene); this.drawUse(p, sx + 1, sy + 1, q.img.width - 2, q.img.height - 2) } g.globalAlpha = 1 } })
      this.areas.push({ hit: { kind: 'item', id: p.id }, x: sx, y: sy, w: q.img.width, h: q.img.height, z: base - 1 })
      if (p.item === 'board') this.areas.push({ hit: { kind: 'drawer', id: p.id }, ...drawerArea(sx, sy), z: base - 0.5 })
    }
    const l = out ? null : lampOf(p, sx, sy, this.scene, q?.img.width)
    if (l) lamps.push({ ...l, inside: true })
  }

  /** Weeks somebody has been here, for the plant on their desk. */
  private weeksOf(id: string): number {
    const since = this.workerOf(id)?.hiredAt ?? (this.state.founded || Date.now())
    return Math.max(0, (Date.now() - since) / 604_800_000)
  }

  /** A thing somebody uses right now looks used: steam, a fridge that's open, and what's on TV. (x, y): its corner. */
  private drawUse(p: Placed, x: number, y: number, w: number, h: number): void {
    if (this.state.life === 'off' || !this.scene.used.has(p.id)) return
    const { g } = this
    const r = (dx: number, dy: number, rw: number, rh: number, c: string) => { g.fillStyle = c; g.fillRect(Math.round(x + dx), Math.round(y + dy), rw, rh) }
    const act = actOf(p.item)
    const k = this.still ? 0.3 : this.t
    if (act === 'tv') {
      const a = [...this.actors.values()].find((m) => m.spare?.on === 'tv' && m.near === p.id)
      const v = a && spareView(this, a)
      if (v && p.item === 'tv') drawFramed(g, x + 3, y + 1, 26, 17, v.app, v)
    } else if (p.item === 'fridge') {
      // The door stands open, with light inside
      r(1, 15, 12, 22, '#fff8dc'); r(1, 21, 12, 1, '#c4d4dc'); r(1, 28, 12, 1, '#c4d4dc'); r(3, 17, 3, 4, '#5fa04e'); r(8, 18, 3, 3, '#e5534b'); r(3, 24, 6, 4, '#f6c945'); r(4, 31, 2, 5, '#3f8fd0'); r(8, 32, 3, 4, '#cf8f54')
      r(14, 13, 5, 26, C.line); r(15, 14, 3, 24, '#d5cdbb'); r(15, 20, 3, 1, '#9aa3ad'); r(15, 28, 3, 1, '#9aa3ad')
    } else if (['stove', 'espresso', 'kettle', 'pantry'].includes(familyOf(p.item)) || act === 'counter' || (act === 'coffee' && p.item !== 'coffee')) {
      for (let i = 0; i < 3; i++) { const q = (k * 0.6 + i / 3) % 1; g.globalAlpha = 0.5 * (1 - q); r(w / 2 + Math.sin(q * 7 + i) * 2 + (i - 1) * 3, Math.min(6, h / 4) - q * 11, 2, 2, '#ffffff') }
      g.globalAlpha = 1
    }
  }

  /** What lies on a desk for a while: a note, something printed, and devices there was no room for beside it. */
  private drawExtras(p: Placed, id: string, x: number, top: number): void {
    if (!id) return
    drawPhoto(this.g, this, id, x + 38, top + 1)
    if ((this.left.get(id) ?? 0) > this.t) drawNote(this.g, x + 16, top + 3)
    const figure = this.figures.get(id)
    if (figure !== undefined && !this.making.has(id)) drawModel(this.g, x + 11, top + 10, figure)
    const l = this.liveOf(id)
    let n = 0
    for (const d of l.devices) if (n < 2 && !this.stands.some((s) => s.id === id && s.device === d)) drawDevice(this.g, d, x + 17 + n++ * 20, top + 10, 'small', this.still ? 0 : this.t)
  }

  private drawActor(a: Actor, list: Drawn[]): void {
    const { g } = this
    const { costume, crew } = a
    if (crew) {
      const m: Moment = { t: this.t, still: this.still, dark: this.scene.dark }
      const { who, act, cargo, hang } = crew
      const fy = floorOf(this.state.tier).y * T
      if (hang) list.push({ z: fy + 11, draw: () => drawHanging(g, hang.p, fy, hang.k, m, this.extraOf(hang.p), who) })
      else list.push({ z: a.y, draw: () => (cargo ? drawHaul(g, a.x, a.y, a.dir, cargo, a.stride, m, who, a.moving) : drawMover(g, a.x, a.y, a.dir, act, a.stride, m, who, a.moving)) })
      if (this.acting) this.areas.push({ hit: { kind: 'movers' }, x: a.x - 9, y: a.y - 33, w: 18, h: 34, z: a.y + 6 })
      return
    }
    if (costume) {
      const legs = a.moving ? ((Math.floor(a.stride / 5) % 4) as 0 | 1 | 2 | 3) : 'stand'
      const asks = !a.moving && a.dir === 'up' && !!this.visit && this.visit.since !== null
      list.push({ z: a.y, draw: () => drawTreater(g, a.x, a.y, a.dir, costume, legs, asks) })
      this.areas.push({ hit: { kind: 'treat' }, x: a.x - 8, y: a.y - 24, w: 16, h: 25, z: a.y + 6 })
      return
    }
    if (a.walker || a.job?.tool || a.job?.tree) {
      const { walker, job } = a
      const m: Moment = { t: this.t, still: this.still, dark: this.scene.dark }
      // Up the ladder they're over the tree.
      list.push({ z: job?.tree ? job.tree.y + 4 : a.y, draw: () => (walker ? drawWalker(g, a.x, a.y, a.dir, walker, a.stride, m, a.moving) : job?.tree ? drawTree(g, this, a, m) : drawWorker(g, a.x, a.y, a.dir, job!.tool!, a.stride, m, a.look, a.moving || job!.busy)) })
      return
    }
    const hat = this.hatOf(a)
    const legs: Legs = a.sitting ? 'sit' : a.moving ? ((Math.floor(a.stride / 7) % 4) as Legs) : a.low ? 'kneel' : 'stand'
    const face: Face = a.face === 'plain' && (this.t + a.seed * 0.37) % 3.9 < 0.13 ? 'blink' : a.say && a.say.text && !a.say.thought && a.face === 'plain' ? (Math.floor(this.t * 7) % 2 ? 'talk' : 'plain') : a.face
    const held = a.carry === 'box' || a.carry === 'sack' || a.carry === 'wages'
    const arms: Arms = a.carry === 'box' ? 'box' : held ? 'type0' : a.carry && a.carry !== 'guitar' ? 'one' : a.moving && (a.arms === 'type0' || a.arms === 'type1') ? 'down' : a.arms
    const z = a.z ?? a.y
    const bed = a.lying && a.seat ? this.item(a.seat.id) : undefined
    if (bed) {
      list.push({ z, draw: () => drawLying(g, a, bed, face, this.still, this.t) })
      this.areas.push({ hit: { kind: 'person', id: a.id }, x: a.x - 20, y: a.y - 18, w: 38, h: 18, z: z + 6 })
      return
    }
    list.push({ z, draw: () => {
      const front = a.dir !== 'up'
      const load = () => {
        const sx = a.x + (a.dir === 'left' ? -9 : a.dir === 'right' ? 9 : 0)
        if (a.carry === 'sack' || a.carry === 'wages') drawSack(g, sx, a.y - 5, a.carry === 'wages' ? 2 : 3)
        else if (a.carry === 'envelope') { g.fillStyle = C.line; g.fillRect(Math.round(sx) + 3, Math.round(a.y) - 21, 9, 7); g.fillStyle = C.paperL; g.fillRect(Math.round(sx) + 4, Math.round(a.y) - 20, 7, 5) }
        else if (a.carry === 'papers') drawPapers(g, sx - 4, a.y - 9, 7)
        else if (a.carry === 'card') drawCard(g, Math.round(sx) + 3, Math.round(a.y) - 24, this.workerOf(this.board.filing === a.id ? this.board.card ?? '' : a.id))
        else if (a.carry === 'award') drawAward(g, Math.round(sx) + 2, Math.round(a.y) - 27)
        else if (a.carry === 'dishes') { g.fillStyle = C.line; g.fillRect(Math.round(sx) + 3, Math.round(a.y) - 23, 7, 7); g.fillStyle = '#f7f3ea'; g.fillRect(Math.round(sx) + 4, Math.round(a.y) - 22, 5, 5); g.fillStyle = '#6b3a22'; g.fillRect(Math.round(sx) + 4, Math.round(a.y) - 22, 5, 1) }
        else if (a.carry === 'note') drawNote(g, sx + 3, a.y - 22)
        else if (a.carry === 'present') { if (this.gift) drawPresent(g, sx, a.y - 11, this.gift.seed) }
        else if (a.carry === 'guitar') this.drawGuitar(a)
        else if (a.carry === 'figure') drawModel(g, sx + 2, a.y - 17, this.figures.get(a.id) ?? 0)
        else if (a.carry === 'cable') { g.fillStyle = C.line; g.fillRect(Math.round(sx) - 1, Math.round(a.y) - 18, 9, 9); g.fillStyle = '#3f6ea8'; g.fillRect(Math.round(sx), Math.round(a.y) - 17, 7, 7); g.fillStyle = '#6f9cd6'; g.fillRect(Math.round(sx) + 1, Math.round(a.y) - 16, 5, 1); g.fillStyle = C.line; g.fillRect(Math.round(sx) + 2, Math.round(a.y) - 15, 3, 3) }
      }
      if (!front) load()
      drawPerson(g, a.x, a.y, a.dir, { legs, arms, face, mug: this.mugOf(a) }, hat ? bareHead(a.look) : a.look, !a.sitting)
      if (hat) drawHat(g, a.x, a.y, a.dir, legs, hat)
      if (front) load()
      if (a.kind === 'helper') drawKeys(g, a)
      drawPhone(g, this, a)
    } })
    const { trolley } = a
    if (trolley) list.push({ z: trolley.y, draw: () => drawTrolley(g, trolley, !isMopping(a)) })
    if (a.kind !== 'courier') this.areas.push({ hit: { kind: 'person', id: a.id }, x: a.x - 9, y: a.y - (a.sitting ? 27 : 33), w: 18, h: a.sitting ? 25 : 34, z: z + 6 })
  }

  /** The guitar off its stand and across them, its neck to the right. */
  private drawGuitar(a: Actor): void {
    const p = this.item(a.near ?? '')
    const img = p && sprite(p)?.img
    if (!img) return
    const { g } = this
    g.save()
    g.transform(0, 1, -1, 0, Math.round(a.x) + 21, Math.round(a.y) - 18)
    g.drawImage(img, 0, 0, img.width, STAND, 0, 0, img.width, STAND)
    g.restore()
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
    else if (b.kind === 'sweet') drawSweet(g, b.x, b.y, b.seed ?? 0)
    else if (b.kind === 'ball') { r(b.x - 1, b.y - 1, 4, 4, C.line); r(b.x, b.y, 2, 2, b.c) }
    else if (b.kind === 'icon') { const [w, h] = iconSize(b.icon!); g.globalAlpha = clamp((b.secs - b.t) * 3, 0, 1); drawIcon(g, b.icon!, b.x - (w >> 1), b.y - h); g.globalAlpha = 1 }
    else if (b.kind === 'text') { const w = textWidth(b.text!); g.globalAlpha = clamp((b.secs - b.t) * 2.5, 0, 1); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) drawText(g, b.text!, b.x - w / 2 + dx, b.y + dy, '#2b1410'); drawText(g, b.text!, b.x - w / 2, b.y, b.c); g.globalAlpha = 1 }
  }

  /** How much a bubble would cover of those that are there already, in pixels. */
  private covers(x: number, y: number, w: number, h: number): number {
    let over = 0
    for (const b of this.bubbles) {
      const ox = Math.min(x + w, b.x + b.w) + 2 - Math.max(x, b.x)
      const oy = Math.min(y + h, b.y + b.h) + 5 - Math.max(y, b.y)
      if (ox > 0 && oy > 0) over += ox * oy
    }
    return over
  }

  /**
   * How far a bubble moves from its place right above whoever says it, to keep clear of older ones: to the
   * side or higher, wherever is closest, and lower only when nothing else is left. Never out of sight. Null: no room.
   */
  private placeBubble(x: number, foot: number, w: number, h: number, speaker: number, seen: boolean): Point | null {
    const v = this.sight
    const fits = (dx: number, dy: number) => !seen || (x + dx >= v.x + 2 && x + dx + w <= v.x + v.w - 2 && foot + dy - h >= v.y + 2 && foot + dy <= v.y + v.h - 2)
    // Next to, above and below each of the others, and right above the speaker
    const xs = [0, ...this.bubbles.flatMap((b) => [b.x + b.w + 2 - x, b.x - w - 2 - x])]
    const ys = [0, ...(seen ? [v.y + 2 + h - foot] : []), ...this.bubbles.flatMap((b) => [b.y - 5 - foot, b.y + b.h + 5 + h - foot])]
    let best: Point | null = null
    let least = Infinity
    for (const dy of ys) for (const dx of xs) {
      const tail = speaker - x - dx
      const cost = Math.max(0, -dy) + Math.max(0, dy) * 3 + Math.abs(dx) * 0.6 + (tail < 7 || tail > w - 6 ? 20 : 0)
      if (cost < least && cost < 260 && fits(dx, dy) && !this.covers(x + dx, foot + dy - h, w, h)) { least = cost; best = { x: dx, y: dy } }
    }
    return best
  }

  private drawBubble(a: Actor): void {
    const { g } = this
    const s = a.say!
    const lines = s.text ? wrap(s.text, s.thought ? 118 : 96, 3) : []
    const [iw, ih] = s.icon ? iconSize(s.icon) : [0, 0]
    const tw = Math.max(0, ...lines.map(textWidth))
    const w = (lines.length ? tw + (s.icon ? iw + 3 : 0) : iw) + 8
    const h = Math.max(lines.length * 9 + (lines.length ? 1 : 0), ih + 1) + 5
    const grow = Math.min(1, s.t * 9)
    // Near the edge it moves in, as long as whoever says it can be seen.
    const v = this.sight
    const inside = a.x > v.x && a.x < v.x + v.w && w < v.w
    let x = Math.round(inside ? clamp(a.x - w / 2, v.x + 2, v.x + v.w - w - 2) : a.x - w / 2)
    const foot = Math.round(a.y - (a.costume ? 27 : a.sitting ? 31 : 38) - (this.hatOf(a) ? 5 : 0) - (s.thought ? 5 : 0))
    // It stays where it is until an older one gets in its way, or its own place is free again.
    const seen = inside && a.y > v.y + 12
    const now = s.place?.to
    const home = !this.covers(x, foot - h, w, h) && (!seen || foot - h >= v.y + 2)
    if (!now || (home ? now.x || now.y : this.covers(x + now.x, foot + now.y - h, w, h) || (seen && foot + now.y - h < v.y))) {
      const to = home ? { x: 0, y: 0 } : this.placeBubble(x, foot, w, h, a.x, seen)
      // No room for now: the others are heard first.
      if (!to) { s.place = undefined; s.waits ??= this.t; return }
      s.place = { from: now && !this.still ? { ...now } : to, to, at: this.t }
    }
    s.waits = undefined
    const { from, to, at } = s.place!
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
    const aside = a.x < x + 5 || a.x > x + w - 5
    if (off.y > 0 || aside) { /* Dots show whose it is. */ }
    else if (s.thought) { r(cx - 3, h, 4, 3, C.line); r(cx - 2, h, 2, 2, '#ffffff'); r(cx - 5, h + 4, 3, 2, C.line); r(cx - 4, h + 4, 1, 1, '#ffffff') }
    else { r(cx - 2, h - 1, 5, 2, C.line); r(cx - 1, h - 1, 3, 1, C.paperL); r(cx - 1, h + 1, 3, 1, C.line); r(cx, h, 1, 1, C.paperL) }
    // They lead to whoever says it from a bubble that had to move away, behind the bubbles in between.
    const head = { x: a.x, y: foot + 2 }
    const start = { x: x + cx, y: clamp(head.y, y, y + h) }
    const far = Math.hypot(head.x - start.x, head.y - start.y)
    if (off.y > 0 || aside || off.y < -6) for (let d = off.y > 0 || aside ? 4 : 10; d < far; d += 6) {
      const [dx, dy] = [Math.round(start.x + ((head.x - start.x) * d) / far) - 1, Math.round(start.y + ((head.y - start.y) * d) / far) - 1]
      if (dx + 3 > x && dx < x + w && dy + 3 > y && dy < y + h) continue
      if (this.bubbles.some((b) => b.id !== a.id && dx + 3 > b.x && dx < b.x + b.w && dy + 3 > b.y && dy < b.y + b.h + 4)) continue
      r(dx - x, dy - y, 3, 3, C.line)
      r(dx - x + 1, dy - y + 1, 1, 1, '#ffffff')
    }
    // What it says comes up with it, so that it's never empty.
    let tx = x + 4
    if (s.icon) { drawIcon(g, s.icon, lines.length ? tx : x + ((w - iw) >> 1), y + ((h - ih) >> 1)); if (lines.length) tx += iw + 3 }
    lines.forEach((l, i) => drawText(g, l, tx, y + 4 + i * 9, s.thought ? '#3f5a8c' : C.ink))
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

  /** Where what's in hand can go outside: the meadow, or the places for it on the car park. */
  private drawPlotGrid(place: 'out' | 'parking'): void {
    const { g } = this
    const f = floorOf(this.state.tier)
    if (place === 'out') {
      g.fillStyle = 'rgba(255,255,255,0.12)'
      const from = (f.x - 1) * T, to = (f.x + f.w + 1) * T, top = (f.y - 4) * T
      for (let x = 0; x <= WW / T; x++) g.fillRect(x * T, 0, 1, x * T >= from && x * T < to ? top : FRONT * T)
      for (let y = 0; y <= FRONT; y++) if (y * T < top) g.fillRect(0, y * T, WW, 1); else { g.fillRect(0, y * T, from, 1); g.fillRect(to, y * T, WW - to, 1) }
      // Close to the building stays free
      g.fillStyle = 'rgba(192,57,43,0.18)'
      g.fillRect((f.x - 1) * T, (f.y - 4) * T, (f.w + 2) * T, 4 * T)
      for (const x of [f.x - 1, f.x + f.w]) g.fillRect(x * T, f.y * T, T, (FRONT - f.y) * T)
      return
    }
    g.fillStyle = 'rgba(255,255,255,0.22)'
    const { h } = sizeOf(this.ghost!)
    if (h === 3 || familyOf(this.ghost!.item) === 'wheelstop') for (const c of spacesOf(this.state.lot?.level ?? 0)) g.fillRect(c - T + 1, 31 * T + 1, 2 * T - 2, h * T - 2)
    else for (const y of [30, 36]) for (let x = 5; x < 55; x++) if ((x < 28 || x > 31) && !(y === 36 && RAMPS.some(([a, b]) => x >= a && x < b))) g.fillRect(x * T + 1, y * T + 1, T - 2, T - 2)
  }

  /** The grid, and what's in hand where the mouse is. */
  private drawBuilding(fy: number): void {
    const { g } = this
    const f = floorOf(this.state.tier)
    const out = this.ghost && placeOf(this.ghost.item)
    if (out) this.drawPlotGrid(out)
    else {
      g.fillStyle = 'rgba(255,255,255,0.16)'
      for (let x = 0; x <= f.w; x++) g.fillRect((f.x + x) * T, fy, 1, f.h * T)
      for (let y = 0; y <= f.h; y++) g.fillRect(f.x * T, fy + y * T, f.w * T, 1)
      // The way to the door stays free
      g.fillStyle = 'rgba(192,57,43,0.18)'
      g.fillRect(28 * T, (f.y + f.h - 1) * T, 4 * T, T)
    }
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
    else if (gh.item === 'safe') drawSafe(g, x + 2, y + T - SAFE_H, this.state.funds, 0, safeFull(this.state))
    else {
      const q = sprite({ item: gh.item, turn: gh.turn, tint: gh.tint, x: tile.x }, this.scene.net.step)
      if (q) g.drawImage(q.img, x + q.dx, y + q.dy)
      drawLive(g, { id: '', item: gh.item, x: tile.x, y: 0, turn: gh.turn, tint: gh.tint }, x + (q?.dx ?? 0) + 1, (q ? y + q.dy : fy - 40) + 1, this.scene)
    }
    g.globalAlpha = 1
  }

  /** Mark what the mouse is on, and describe it. */
  private hover(): void {
    const { g } = this
    if (!this.mouse || this.drag?.moved) { this.hot = null; this.setTip(null); this.canvas.style.cursor = this.drag?.moved ? 'grabbing' : ''; return }
    const p = this.toWorld(this.mouse.x, this.mouse.y)
    if (this.building && this.acting) {
      const on = this.hitAt(p)?.hit
      if (on ? on.kind !== 'movers' : this.ghost) {
        this.hot = null
        this.canvas.style.cursor = 'not-allowed'
        this.setTip({ x: this.mouse.x, y: this.mouse.y, ...DECORATE.wait })
        return
      }
    }
    if (this.ghost && !this.acting) {
      const t = this.ghostTile(p)
      const problem = this.ghost.problem(t.x, t.y)
      this.canvas.style.cursor = problem ? 'not-allowed' : 'copy'
      const title = this.remark && performance.now() < this.remark.until ? this.remark.text : problem
      this.setTip(title ? { x: this.mouse.x, y: this.mouse.y, title, text: '' } : null)
      return
    }
    const a = this.hitAt(p)
    if (this.planned) {
      this.hot = a?.hit.kind === 'item' ? a.hit.id : null
      this.canvas.style.cursor = ''
      const d = this.hot && this.describePlan(this.hot)
      const at = a && this.toScreen(a.x + a.w / 2, a.y)
      this.setTip(d && at ? { x: at.x, y: at.y, ...d } : null)
      return
    }
    this.hot = a?.hit.kind === 'cable' ? a.hit.id : null
    this.canvas.style.cursor = a ? (this.building && a.hit.kind === 'item' ? 'grab' : 'pointer') : ''
    if (!a) { this.setTip(null); return }
    // Corners around it. A cable lights up instead.
    g.fillStyle = this.hot ? 'transparent' : '#ffffff'
    const k = Math.round(Math.sin(this.t * 5) * 0.5 + 1.5)
    const [x, y, w, h] = [Math.round(a.x) - k, Math.round(a.y) - k, a.w + k * 2, a.h + k * 2]
    for (const [cx, cy, sx, sy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]) { g.fillRect(cx - (sx < 0 ? 4 : 0), cy - (sy < 0 ? 1 : 0), 4, 1); g.fillRect(cx - (sx < 0 ? 1 : 0), cy - (sy < 0 ? 4 : 0), 1, 4) }
    const d = this.describe(a.hit)
    const at = this.toScreen(a.x + a.w / 2, a.y)
    this.setTip(d && { x: at.x, y: at.y, ...d })
  }

  describe(hit: Hit): { title: string; text: string } | null {
    if (hit.kind === 'sacks') return { title: amountText(this.atDoor), text: this.auto ? 'Just delivered. They’ll be carried in' : 'Just delivered. Click to carry them in' }
    if (hit.kind === 'cable') {
      const l = this.liveOf(hit.id)
      return { title: `${hit.id === MANAGER ? 'Claude' : hit.id === YOU ? 'You' : this.workerOf(hit.id)?.name ?? 'Nobody'}${hit.id === YOU ? 'r' : '’s'} network cable`, text: !this.online(hit.id) ? 'Quiet right now' : l.online ? [l.online.what, l.online.host].filter(Boolean).join(' · ') : 'Talking to Claude' }
    }
    if (hit.kind === 'decor') { const d = this.decor[+hit.id]; return d ? { title: nameOf(d), text: this.auto ? '' : 'Click to have a look' } : null }
    if (hit.kind === 'tree') { const d = this.decor.find(isTree); const n = this.state.gifts.year === null ? 0 : this.state.gifts.list.filter((x) => !x.given).length; return d ? { title: nameOf(d), text: n ? `${n} ${n === 1 ? 'present' : 'presents'} under it` : '' } : null }
    if (hit.kind === 'gift') { const x = this.state.gifts.list.find((q) => q.id === hit.id); return x ? { title: x.to === YOU ? `A present from ${x.by}` : `A present for ${x.to === MANAGER ? 'Claude' : this.workerOf(x.to)?.name ?? 'somebody'}`, text: x.to === YOU ? 'Click to open it' : 'Click to give it' } : null }
    if (hit.kind === 'treat') return { title: 'Trick-or-treaters', text: !waiting(this) ? '' : this.auto ? 'Somebody will be there with sweets' : 'Click to give them sweets' }
    if (hit.kind === 'movers') return { title: 'Heave & Niece', text: 'Click to finish right away' }
    if (hit.kind === 'pet') return petText(this, hit.id)
    if (hit.kind === 'car') return { title: hit.id === YOU ? 'Your car' : `${hit.id === MANAGER ? 'Claude' : this.workerOf(hit.id)?.name ?? 'Somebody'}’s car`, text: '' }
    if (hit.kind === 'drawer') { const n = this.state.jobs.filter((j) => j.status !== 'running').length; return { title: 'The drawer of the job board', text: n ? `${n} older ${n === 1 ? 'job' : 'jobs'}. Click to look through them` : 'Nothing in it yet' } }
    if (hit.kind === 'papers') { const n = this.papersOf(hit.id); const who = hit.id === MANAGER ? 'Claude' : this.workerOf(hit.id)?.name; return { title: `${who}’s papers`, text: `${n} ${n === 1 ? 'sheet' : 'sheets'} of thoughts. Click to read them` } }
    if (hit.kind === 'person') {
      const a = this.actors.get(hit.id)
      if (!a) return null
      const l = this.liveOf(a.id)
      const w = this.workerOf(a.id)
      return { title: a.kind === 'you' ? 'You' : a.kind === 'manager' ? 'Claude, the manager' : a.kind === 'helper' ? `${a.name}, janitor` : `${a.name}, ${w ? roleName(w.role) : ''}`, text: l.asking ? 'Waits for your answer' : l.working ? l.label || 'Working' : a.up || (a.kind === 'you' ? (this.auto ? 'Out and about' : 'WASD to walk, E to use things') : 'Taking a break') }
    }
    const p = this.state.items.find((x) => x.id === hit.id)
    const it = p && ITEM[p.item]
    if (!p || !it) return null
    if (p.item === 'safe') return { title: `${amountText(this.state.funds)} in the safe`, text: coinsOutside(this.state.funds, safeFull(this.state)) ? 'It’s overloaded' : '' }
    const owner = p.worker ? this.workerOf(p.worker) : null
    if (owner) return { title: `${owner.name}’s desk`, text: this.building ? 'Click to move it' : workspaceOf(owner).motto && `“${workspaceOf(owner).motto}”` }
    if (p.worker === YOU) return { title: 'Your desk', text: this.building ? 'Click to move it' : this.asked ? `A ${this.asked.what} waits here` : 'Click to use your computer' }
    if (p.item === 'network') { const next = undone(this); return { title: it.name, text: this.building ? 'Click to move it' : next ? (this.auto ? 'You’re still setting it up' : next === 'router' || next === 'switch' ? `Click to set up the ${next}` : 'Click to lay the next cable') : 'Click to see who’s plugged in' } }
    if (p.item === 'board' && !this.building && sideOf(this) === 'awards') { const b = this.board.pinned; const w = b && this.workerOf(b.id); if (w) return { title: `Employee of the hour: ${w.name}`, text: `${b.won} ${b.won === 1 ? 'award' : 'awards'} so far` } }
    if (p.id === NOTES) { const n = drawerHas(this.state); return { title: 'Everybody’s notes', text: this.building ? 'Click to move it' : !n ? 'Nothing in the drawer' : n >= DRAWER_FULL ? `Overflowing with ${n} notes. ${this.auto ? 'You’ll tidy it soon' : 'Click to tidy it'}` : `${n} ${n === 1 ? 'note' : 'notes'}. Click to read them` } }
    if (p.item === 'manager') return { title: 'Claude’s desk', text: 'Jobs get planned and handed out here' }
    if (isBaySign(p.item) && !this.building) { const who = this.state.lot?.bays[p.id]; return { title: it.name, text: who === VISITORS ? 'This space is for visitors' : who ? `${who === YOU ? 'Your' : `${this.bayName(who)}’s`} parking space` : 'Nobody has this space yet' } }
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

/** Where two pictures of the same place differ: the later one there, and nothing elsewhere. */
function trimOf(before: ImageData, after: ImageData): HTMLCanvasElement {
  const [a, b] = [new Uint32Array(before.data.buffer), new Uint32Array(after.data.buffer)]
  for (let i = 0; i < b.length; i++) if (a[i] === b[i]) b[i] = 0
  const c = document.createElement('canvas')
  c.width = after.width
  c.height = after.height
  c.getContext('2d')!.putImageData(after, 0, 0)
  return c
}

function* walkTo(s: OfficeSim, a: Actor, t: Point): Script {
  yield* s.walk(a, t, true)
}


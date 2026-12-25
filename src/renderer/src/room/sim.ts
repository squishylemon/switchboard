import type { MediaRef } from '../../../shared/types'
import { FLOOR_Y, H, W, C, drawCat, drawFrame, drawMan, LOOKS, makeBackground, makeBed, makeProps, paint, type Dir, type Pose } from './art'
import { drawText, fit, fontText, textWidth, wrap } from './font'
import { amountText, coin, coinsOutside, drawCounter, drawPile, drawSack, drawSafe, glints, sackSize, type Door } from './safe'

export type Station = 'desk' | 'shelf' | 'telescope' | 'bench' | 'board' | 'camera' | 'phone' | 'chest'
type Spot = Station | 'safe' | 'bed' | 'middle' | 'rug' | 'door' | 'wait1' | 'wait2' | 'wait3' | 'wait4' | 'wait5' | 'wait6' | 'wait7'

/** Where he stands for each thing, and which way he faces. */
const SPOTS: Record<Spot, { x: number; y: number; dir: Dir }> = {
  desk: { x: 90, y: 97, dir: 'up' },
  shelf: { x: 36, y: 92, dir: 'up' },
  telescope: { x: 184, y: 92, dir: 'up' },
  bench: { x: 62, y: 146, dir: 'left' },
  board: { x: 217, y: 86, dir: 'up' },
  camera: { x: 216, y: 156, dir: 'left' },
  phone: { x: 306, y: 184, dir: 'right' },
  chest: { x: 48, y: 186, dir: 'left' },
  safe: { x: 262, y: 110, dir: 'up' },
  rug: { x: 262, y: 122, dir: 'down' },
  middle: { x: 178, y: 158, dir: 'down' },
  bed: { x: 298, y: 112, dir: 'right' },
  door: { x: 177, y: 212, dir: 'up' },
  // Where helpers think between errands
  wait1: { x: 236, y: 124, dir: 'left' },
  wait2: { x: 288, y: 130, dir: 'left' },
  wait3: { x: 196, y: 128, dir: 'right' },
  wait4: { x: 250, y: 178, dir: 'left' },
  wait5: { x: 146, y: 186, dir: 'right' },
  wait6: { x: 282, y: 160, dir: 'left' },
  wait7: { x: 204, y: 188, dir: 'right' }
}
/** Where the second, third… person stands when a place is taken. */
const BESIDE: Partial<Record<Spot, [number, number][]>> = {
  desk: [[25, 0], [-25, 0], [50, 0]],
  shelf: [[-18, 4], [20, 0], [2, 14]],
  telescope: [[-21, 0], [-42, 0], [0, 14]],
  bench: [[2, 20], [22, 8], [24, 26]],
  board: [[-15, 6], [15, 8], [0, 16]],
  camera: [[2, 19], [4, -19], [24, 0]],
  phone: [[-22, 0], [-6, -18], [-28, -16]],
  safe: [[-24, 3], [24, 3], [0, 18]],
  chest: [[24, 4], [6, -16], [30, -14]],
  middle: [[-24, 4], [24, 4], [0, 20]]
}
/** An aisle clear of furniture, used to get between places along the back wall. */
const AISLE = 100

export interface RoomFile {
  path: string
  name: string
  added: number
  removed: number
  edits: number
  /** Lines in the file now, once known. */
  lines: number | null
}

interface Card extends RoomFile {
  y: number
  shownAdded: number
  shownRemoved: number
  shownLines: number
  flash: number
}

interface Task {
  id: string
  station: Station
  label: string
  done: boolean
  failed: boolean
  file: RoomFile | null
  media: MediaRef | null
}

interface Person {
  id: string
  /** Index into LOOKS; 0 is Claude. */
  look: number
  x: number
  y: number
  dir: Dir
  path: { x: number; y: number }[]
  goal: Spot
  /** Which place at the goal: 0 is the spot itself, then beside it. */
  place: number
  here: boolean
  stepT: number
  workT: number
  queue: Task[]
  /** Asking the user for permission. */
  asking: boolean
  /** Said on arrival, then faded out. */
  intro: { text: string; t: number } | null
  leaving: boolean
  /** Seconds of celebrating left before heading out. */
  cheerT: number
  /** Tokens on the way to the safe. */
  carry: number
}

/** Helpers drawn at once. Any more are counted at the door. */
export const MAX_HELPERS = LOOKS.length - 1

export interface Mood {
  busy: boolean
  waiting: boolean
  error: boolean
  /** Stopped by a usage limit, until it resets: nothing to cheer about, and nothing wrong. */
  resting: boolean
  /** Claude is writing a message right now. */
  talking: boolean
}

interface Bit {
  x: number
  y: number
  vx: number
  vy: number
  g: number
  life: number
  max: number
  c: string
  size: number
  text?: string
  /** A coin on its way into the safe. */
  coin?: boolean
}

/** The safe's top-left corner, and the floor in front of it where the overflow lies. */
const SAFE = { x: 240, y: 35, cx: 262, floor: 97 }

const CARD_X = 72
const CARD_W = 94
const CARD_H = 33
const CARD_TOP = 104
const CARDS = 3

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))

export class RoomSim {
  private ctx: CanvasRenderingContext2D
  private bg = makeBackground()
  private props = makeProps()
  private bed = makeBed()
  private night = paint(W, H, () => {})
  private nightKey = -1
  private dark = 0
  private scale = 1

  private me: Person = this.person('', 0, 'rug')
  private people: Person[] = [this.me]
  private crowd = 0
  private labels: { x: number; y: number; w: number }[] = []
  private idleT = 0

  private cards: Card[] = []
  private bits: Bit[] = []
  private mood: Mood = { busy: false, waiting: false, error: false, resting: false, talking: false }
  private message: { lines: string[]; t: number } | null = null
  private photo: { el: CanvasImageSource; w: number; h: number } | null = null
  private flash = 0
  private notes = 0
  private tokens = 0
  private shownTokens = 0
  /** All tokens ever put in the safe, and how many of them its counter shows. */
  private vault = 0
  private shownVault = 0
  /** How far the safe's door is open, 0 to 1. */
  private door = 0
  private energy: number | null = null
  private cat = { x: 226, y: 134, tx: 226, ty: 134, t: 6, flip: false, sleep: true }

  private t = 0
  private last = 0
  private raf = 0
  private closed = false

  /** `still`: no walking, flashes or particles (the system asks for reduced motion). */
  constructor(private canvas: HTMLCanvasElement, private still: boolean) {
    this.ctx = canvas.getContext('2d', { alpha: false })!
  }

  private person(id: string, look: number, at: Spot): Person {
    const { x, y, dir } = SPOTS[at]
    return { id, look, x, y, dir, path: [], goal: at, place: 0, here: true, stepT: 0, workT: 0, queue: [], asking: false, intro: null, leaving: false, cheerT: 0, carry: 0 }
  }

  /** Fit the room into the given size (CSS pixels). It's drawn at a whole-number scale so pixels stay even. */
  resize(width: number, height: number, dpr: number): void {
    const fitScale = Math.max(0.5, Math.min(width / W, height / H))
    this.canvas.style.width = `${Math.floor(W * fitScale)}px`
    this.canvas.style.height = `${Math.floor(H * fitScale)}px`
    const scale = clamp(Math.ceil(fitScale * dpr - 0.05), 1, 6)
    if (scale !== this.scale || this.canvas.width !== W * scale) {
      this.scale = scale
      this.canvas.width = W * scale
      this.canvas.height = H * scale
    }
    this.draw()
  }

  start(): void {
    const loop = (now: number) => {
      if (this.closed) return
      this.raf = requestAnimationFrame(loop) // paused by the browser while the window is hidden
      // 30 frames a second while something moves; the cat and the clouds get by on 12.
      const fps = this.still ? 4 : this.active() ? 30 : 12
      if (now - this.last < 1000 / fps - 3) return
      const dt = Math.min(0.1, (now - this.last) / 1000 || 0)
      this.last = now
      this.update(dt)
      this.draw()
    }
    this.raf = requestAnimationFrame(loop)
  }

  stop(): void {
    this.closed = true
    cancelAnimationFrame(this.raf)
  }

  private active(): boolean {
    return this.mood.busy || this.people.length > 1 || !this.me.here || this.me.queue.length > 0 || this.bits.length > 0 || this.me.cheerT > 0 || !!this.message || this.shownTokens < this.tokens || this.me.carry > 0 || this.door > 0.01 || this.shownVault < this.vault || this.cards.some((c, i) => Math.abs(c.y - this.slot(i)) > 0.5)
  }

  /* ---------- What happens in the session ---------- */

  /** An agent starts: someone comes in through the door. Returns false when the room is full. */
  helperStart(id: string, intro: string, inside: boolean): boolean {
    if (this.people.some((p) => p.id === id)) return true
    const free = LOOKS.map((_, i) => i).slice(1).find((i) => !this.people.some((p) => p.look === i))
    if (free === undefined) return false
    const p = this.person(id, free, inside || this.still ? (`wait${free}` as Spot) : 'door')
    p.intro = { text: fontText(intro), t: 0 }
    this.people.push(p)
    this.message = null
    return true
  }

  /** The agent is done: finish what's in hand, put its tokens in the safe, then out of the door. */
  helperEnd(id: string, ok: boolean, tokens = 0): void {
    const p = this.people.find((h) => h.id === id && h !== this.me)
    if (!p || p.leaving) return
    p.leaving = true
    p.asking = false
    p.carry = tokens
    p.cheerT = ok ? 1.2 : 0
    for (const t of p.queue) t.done = true
  }

  /** Agents at work that didn't fit in the room. */
  setCrowd(n: number): void {
    this.crowd = n
  }

  setAsking(id: string, asking: boolean): void {
    const p = this.people.find((h) => h.id === id && h !== this.me)
    if (p && !p.leaving) p.asking = asking
  }

  toolStart(who: string, id: string, station: Station, label: string): void {
    const p = this.people.find((h) => h.id === who)
    if (!p) return
    // When Claude is much faster than his legs, skip finished errands that leave nothing behind.
    if (p.queue.length > 3) {
      const skipped = p.queue.filter((t, i) => i > 0 && t.done)
      p.queue = p.queue.filter((t) => !skipped.includes(t))
      for (const t of skipped) this.deliver(t, p)
    }
    p.queue.push({ id, station, label: fontText(label), done: false, failed: false, file: null, media: null })
    p.cheerT = 0
    this.message = null
  }

  toolEnd(who: string, id: string, failed: boolean, file: RoomFile | null, media: MediaRef | null): void {
    const p = this.people.find((h) => h.id === who)
    const i = p ? p.queue.findIndex((t) => t.id === id) : -1
    const t = p?.queue[i]
    if (!p || !t) {
      // Nobody in the room to carry it: the file still turns up under the desk.
      if (file || media) this.deliver({ id, station: 'desk', label: '', done: true, failed, file, media }, null)
      return
    }
    t.done = true
    t.failed = failed
    t.file = file
    if (!media) return
    if (t.station === 'camera') t.media = media
    else p.queue.splice(i + 1, 0, { id: id + ':photo', station: 'camera', label: media.kind === 'video' ? 'Watching the recording' : 'Snap!', done: true, failed: false, file: null, media })
  }

  /** Files already edited in this session, shown without the animation. */
  seedFiles(files: RoomFile[]): void {
    this.cards = files.slice(0, CARDS).map((f, i) => ({ ...f, y: this.slot(i), shownAdded: f.added, shownRemoved: f.removed, shownLines: f.lines ?? 0, flash: 0 }))
  }

  setLines(path: string, lines: number): void {
    for (const c of this.cards) if (c.path === path) c.lines = lines
    for (const p of this.people) for (const t of p.queue) if (t.file?.path === path) t.file.lines = lines
  }

  setMood(m: Mood): void {
    if (this.mood.busy && !m.busy) {
      // The turn is over: nothing in the queue is still running.
      for (const t of this.me.queue) t.done = true
      if (!m.error && !m.resting) this.me.cheerT = 3.2
      this.idleT = 0
    }
    this.mood = m
  }

  /** Claude's closing words, in a message box. */
  say(text: string): void {
    const clean = fontText(text.replace(/```[\s\S]*?(```|$)/g, ' ').replace(/^\s*[-*+]\s+/gm, '• ').replace(/[*`#>|]+/g, '').replace(/\s+/g, ' ').trim())
    if (clean) this.message = { lines: wrap(clean, 284, 3), t: 0 }
  }

  dismiss(): void {
    this.message = null
  }

  /** Tokens this session used. New ones are carried to the safe. */
  setTokens(n: number, jump: boolean): void {
    if (!jump && n > this.tokens) this.me.carry += n - this.tokens
    this.tokens = n
    if (jump || n < this.shownTokens) this.shownTokens = n
  }

  /** Every token recorded so far. What nobody here is carrying, other sessions brought. */
  setVault(n: number, jump: boolean): void {
    this.vault = Math.max(jump ? 0 : this.vault, n - (jump ? 0 : this.people.reduce((sum, p) => sum + p.carry, 0)))
    if (jump) this.shownVault = this.vault
  }

  /** Percent of the 5-hour plan limit left, or null when unknown. */
  setEnergy(pct: number | null): void {
    this.energy = pct
  }

  setPhoto(m: MediaRef): void {
    const use = (el: CanvasImageSource, w: number, h: number) => {
      if (w && h) this.photo = { el, w, h }
    }
    if (m.kind === 'video') {
      const v = document.createElement('video')
      v.muted = true
      v.preload = 'auto'
      v.onloadeddata = () => use(v, v.videoWidth, v.videoHeight)
      v.src = m.src
    } else {
      const img = new Image()
      img.onload = () => {
        // Shrink once: drawing a full screenshot every frame would be slow.
        const c = paint(52, 34, (_p, g) => {
          g.imageSmoothingQuality = 'high'
          const s = Math.max(52 / img.width, 34 / img.height)
          g.drawImage(img, (52 - img.width * s) / 2, 0, img.width * s, img.height * s)
        })
        use(c, 52, 34)
      }
      img.src = m.src
    }
  }

  /* ---------- Simulation ---------- */

  private slot(i: number): number {
    return CARD_TOP + i * (CARD_H + 1)
  }

  private go(p: Person, spot: Spot): void {
    if (p.goal === spot) return
    const taken = this.people.filter((o) => o !== p && o.goal === spot).map((o) => o.place)
    let place = 0
    while (taken.includes(place) && place < (BESIDE[spot]?.length ?? 0)) place++
    p.goal = spot
    p.place = place
    p.workT = 0
    const at = SPOTS[spot]
    const [ox, oy] = place ? BESIDE[spot]![place - 1] : [0, 0]
    const to = { x: at.x + ox, y: at.y + oy }
    if (this.still) {
      p.x = to.x
      p.y = to.y
      p.dir = at.dir
      return
    }
    p.here = false
    // Between places by the back wall, step out to the aisle first.
    p.path = []
    if (p.y < AISLE - 1 || to.y < AISLE - 1) {
      if (Math.abs(p.x - to.x) > 4) {
        if (Math.abs(p.y - AISLE) > 2) p.path.push({ x: p.x, y: AISLE })
        p.path.push({ x: to.x, y: AISLE })
      }
    } else if (Math.abs(p.x - to.x) > 4 && Math.abs(p.y - to.y) > 4) p.path.push({ x: to.x, y: p.y })
    p.path.push(to)
  }

  private deliver(t: Task, by: Person | null): void {
    if (t.media) {
      this.setPhoto(t.media)
      if (!this.still) this.flash = 1
      this.burst(128, 28, 10, ['#fff6dc', '#f0c75e'], 40)
    }
    if (!t.file || t.failed) return
    const old = this.cards.findIndex((c) => c.path === t.file!.path)
    const was = old >= 0 ? this.cards.splice(old, 1)[0] : null
    const f = t.file
    this.cards.unshift({
      ...f,
      lines: f.lines ?? was?.lines ?? null,
      y: this.still ? this.slot(0) : CARD_TOP - CARD_H - 6,
      shownAdded: was?.shownAdded ?? 0,
      shownRemoved: was?.shownRemoved ?? 0,
      shownLines: was?.shownLines ?? 0,
      flash: 1
    })
    this.cards.length = Math.min(this.cards.length, CARDS + 1)
    const plus = f.added - (was?.added ?? 0)
    const minus = f.removed - (was?.removed ?? 0)
    this.bits.push({ x: 126, y: 46, vx: 0, vy: -13, g: 0, life: 1.5, max: 1.5, c: by && by !== this.me ? LOOKS[by.look].shirtH : '#d9ffc9', size: 1, text: `+${Math.max(0, plus)}${minus > 0 ? ` -${minus}` : ''}` })
    this.burst(126, 56, 8, ['#ffffff', '#f7e6bd'], 30)
  }

  private burst(x: number, y: number, n: number, colors: string[], speed: number): void {
    if (this.still) return
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2
      const v = speed * (0.4 + Math.random() * 0.8)
      const life = 0.3 + Math.random() * 0.5
      this.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.5, g: 90, life, max: life, c: colors[i % colors.length], size: Math.random() < 0.3 ? 2 : 1 })
    }
  }

  private update(dt: number): void {
    this.t += dt
    this.flash = Math.max(0, this.flash - dt * 2.6)
    if (this.message) {
      this.message.t += dt
      if (this.message.t > 14) this.message = null
    }
    for (const p of this.people) this.step(p, dt)
    // Gone through the door
    if (this.people.length > 1) this.people = this.people.filter((p) => !(p.leaving && !p.queue.length && p.cheerT <= 0 && p.goal === 'door' && p.here))

    // Papers slide out from under the desk and push the others down
    this.cards.forEach((c, i) => {
      const k = 1 - Math.exp(-dt * 7)
      c.y += (this.slot(i) - c.y) * k
      c.flash = Math.max(0, c.flash - dt * 0.8)
      const n = 1 - Math.exp(-dt * 6)
      c.shownAdded += (c.added - c.shownAdded) * n
      c.shownRemoved += (c.removed - c.shownRemoved) * n
      if (c.lines !== null) c.shownLines += (c.lines - c.shownLines) * n
    })
    if (this.cards.length > CARDS && Math.abs(this.cards[0].y - this.slot(0)) < 1) this.cards.length = CARDS

    if (this.shownTokens < this.tokens) this.shownTokens = Math.min(this.tokens, this.shownTokens + Math.max(1, (this.tokens - this.shownTokens) * (1 - Math.exp(-dt * 4))))

    for (const b of this.bits) {
      b.life -= dt
      b.x += b.vx * dt
      b.y += b.vy * dt
      b.vy += b.g * dt
    }
    if (this.bits.length) this.bits = this.bits.filter((b) => b.life > 0).slice(-120)

    // Someone is putting tokens in: the door swings open, then shut again.
    const open = this.people.some((p) => p.here && p.goal === 'safe' && p.carry > 0)
    this.door = clamp(this.door + (open ? dt : -dt) * 5, 0, 1)
    if (this.shownVault < this.vault) this.shownVault = Math.min(this.vault, this.shownVault + Math.max(1, (this.vault - this.shownVault) * (1 - Math.exp(-dt * 5))))

    this.updateCat(dt)
  }

  /** What to do next: Claude reacts to the session, helpers do their errands and leave. */
  private next(p: Person): Spot {
    const task = p.queue[0]
    if (p !== this.me) {
      if (p.asking && !task) return p.goal === 'door' ? (`wait${p.look}` as Spot) : p.goal
      if (task) return task.station
      if (p.leaving && p.carry > 0) return 'safe'
      return p.leaving && p.cheerT <= 0 ? 'door' : p.leaving ? p.goal : (`wait${p.look}` as Spot)
    }
    const m = this.mood
    if (m.waiting) return 'middle'
    if (task) return task.station
    if (m.busy) return m.talking ? 'middle' : 'safe'
    if (m.error) return 'middle'
    if (p.carry > 0) return 'safe'
    if (p.cheerT > 0) return 'middle'
    return this.idleT > 40 ? 'bed' : 'rug'
  }

  private step(p: Person, dt: number): void {
    const task = p.queue[0]
    if (!task && !p.carry) p.cheerT = Math.max(0, p.cheerT - dt)
    if (p.intro && (p.intro.t += dt) > 3) p.intro = null
    if (p === this.me && !task && !this.mood.busy && p.cheerT <= 0) this.idleT += dt
    this.go(p, this.next(p))

    const behind = Math.min(4, p.queue.length)
    if (!p.here && p.path.length) {
      let left = 78 * (1 + behind * 0.35) * dt
      p.stepT += dt * (1 + behind * 0.25)
      while (left > 0 && p.path.length) {
        const to = p.path[0]
        const dx = to.x - p.x
        const dy = to.y - p.y
        const d = Math.hypot(dx, dy)
        if (d > 0.5) p.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up'
        if (d <= left) {
          p.x = to.x
          p.y = to.y
          p.path.shift()
          left -= d
        } else {
          p.x += (dx / d) * left
          p.y += (dy / d) * left
          left = 0
        }
      }
      if (Math.random() < dt * 5) this.bits.push({ x: p.x, y: p.y - 1, vx: (Math.random() - 0.5) * 8, vy: -5, g: 0, life: 0.35, max: 0.35, c: 'rgba(240,215,170,0.7)', size: 2 })
      if (!p.path.length) {
        p.here = true
        p.dir = SPOTS[p.goal].dir
        p.workT = 0
      }
      return
    }
    p.here = true
    const before = p.workT
    p.workT += dt
    if (p.goal === 'safe') this.deposit(p, before)
    // Work, then hand over the result
    if (!task || p.goal !== task.station) return
    if (task.station === 'bench' && Math.floor(p.workT / 0.55) !== Math.floor(before / 0.55)) this.burst(p.x - 18, p.y - 24, 7, ['#ffd75e', '#ff9a3d', '#ffffff'], 55)
    const need = (task.file || task.station === 'desk' ? 1.5 : 1.1) / (1 + (p.queue.length - 1) * 0.6)
    if (task.done && p.workT >= need) {
      p.queue.shift()
      if (task.station === 'board') this.notes++
      this.deliver(task, p)
      p.workT = 0
    }
  }

  /** Tokens hop from their hands into the safe, then the counter goes up. */
  private deposit(p: Person, before: number): void {
    if (!p.carry) {
      p.dir = 'down'
      return
    }
    p.dir = 'up'
    const need = this.still ? 0 : clamp(0.5 + Math.log10(p.carry + 1) / 7, 0.6, 1.7)
    if (p.workT < need) {
      if (p.workT > 0.2 && Math.floor(p.workT / 0.06) !== Math.floor(before / 0.06)) {
        const over = coinsOutside(this.vault) > 0
        const x = p.x + (Math.random() - 0.5) * 12
        const tx = SAFE.cx + (Math.random() - 0.5) * 18
        // Up in an arc: into the safe, or onto the heap in front of it
        const drop = over ? 14 : 34
        const life = 0.42
        const g = 420
        this.bits.push({ x, y: p.y - 14, vx: (tx - x) / life, vy: (-drop - 0.5 * g * life * life) / life, g, life, max: life, c: '', size: 1, coin: true })
      }
      return
    }
    this.vault += p.carry
    this.bits.push({ x: SAFE.cx, y: 40, vx: 0, vy: -12, g: 0, life: 1.6, max: 1.6, c: '#ffe58a', size: 1, text: `+${amountText(p.carry)}` })
    this.burst(SAFE.cx, 62, 8, ['#fff0a8', '#f6c945'], 34)
    p.carry = 0
    p.workT = 0
  }

  private updateCat(dt: number): void {
    const c = this.cat
    c.t -= dt
    const dx = c.tx - c.x
    const dy = c.ty - c.y
    const d = Math.hypot(dx, dy)
    if (d > 1 && !this.still) {
      const v = Math.min(d, 26 * dt)
      c.x += (dx / d) * v
      c.y += (dy / d) * v
      c.flip = dx < 0
      if (d <= v) c.t = 5 + Math.random() * 14
    } else if (c.t <= 0) {
      c.sleep = Math.random() < 0.45
      if (!c.sleep || Math.random() < 0.6) {
        c.tx = 190 + Math.random() * 100
        c.ty = 128 + Math.random() * 62
      }
      c.t = 6 + Math.random() * 14
    }
  }

  /* ---------- Drawing ---------- */

  private pose(p: Person): Pose {
    const t = this.t + p.look * 0.37 // out of step with each other
    if (!p.here) return `walk${Math.floor(p.stepT * 9) % 4}` as Pose
    const calm: Pose = t % 3.7 < 0.14 ? 'blink' : 'stand'
    const main = p === this.me
    if (main ? this.mood.waiting : p.asking) return calm
    const task = p.queue[0]
    if (p.goal === 'safe' && p.carry > 0) return Math.floor(t * 9) % 2 ? 'type0' : 'type1'
    if (task) {
      switch (task.station) {
        case 'desk': return Math.floor(t * 11) % 2 ? 'type0' : 'type1'
        case 'shelf': return p.workT % 1.6 < 0.5 ? 'type0' : 'read'
        case 'bench': return p.workT % 0.55 < 0.36 ? 'swing0' : 'swing1'
        case 'board': return Math.floor(t * 5) % 2 ? 'type0' : 'type1'
        case 'telescope': return 'read'
        case 'phone': return 'phone'
        default: return Math.floor(t * 4) % 2 ? 'type0' : 'type1'
      }
    }
    if (main && this.mood.busy) return this.mood.talking && Math.floor(t * 6) % 2 ? 'talk' : calm
    if (p.cheerT > 0) return Math.floor(t * 4) % 2 ? 'cheer' : 'stand'
    if (main && p.goal === 'rug') return 'sit'
    return calm
  }

  private draw(): void {
    const g = this.ctx
    const t = this.t
    const r = (x: number, y: number, w: number, h: number, c: string) => {
      g.fillStyle = c
      g.fillRect(Math.round(x), Math.round(y), w, h)
    }
    g.setTransform(this.scale, 0, 0, this.scale, 0, 0)
    g.imageSmoothingEnabled = false
    g.drawImage(this.bg, 0, 0)
    this.drawWindow(r)
    this.drawWall(r)

    // Papers lie flat on the floor, under everyone's feet
    g.save()
    g.beginPath()
    g.rect(0, 84, W, H - 92)
    g.clip()
    for (let i = this.cards.length - 1; i >= 0; i--) this.drawCard(this.cards[i], r)
    g.restore()

    // Things and people, back to front
    const asleep = this.me.goal === 'bed' && this.me.here
    const actors: { base: number; draw: () => void }[] = this.props.map((p) => ({ base: p.base, draw: () => g.drawImage(p.img, p.x, p.y) }))
    actors.push({ base: this.bed.frame.base, draw: () => g.drawImage(this.bed.frame.img, this.bed.frame.x, this.bed.frame.y) })
    actors.push({
      base: this.bed.blanket.base,
      draw: () => {
        if (asleep) {
          g.save()
          g.beginPath()
          g.rect(306, 60, 32, 30)
          g.clip()
          drawMan(g, 322, 100, 'down', 'blink')
          g.restore()
        }
        g.drawImage(this.bed.blanket.img, this.bed.blanket.x, this.bed.blanket.y + (asleep && Math.sin(t * 1.6) > 0 ? 0 : 1) - 1)
      }
    })
    actors.push({ base: 81, draw: () => this.drawSafe() })
    if (coinsOutside(this.shownVault)) actors.push({ base: SAFE.floor, draw: () => drawPile(g, SAFE.cx, SAFE.floor, this.shownVault) })
    actors.push({ base: 83.05, draw: () => this.drawScreen(r) })
    for (const p of this.people) {
      if (p === this.me && asleep) continue
      const hop = p.cheerT > 0 && p.here && !p.queue.length && Math.floor((t + p.look * 0.37) * 4) % 2 ? 3 : 0
      actors.push({ base: p.y, draw: () => this.drawPerson(p, hop) })
    }
    const c = this.cat
    const catWalks = Math.hypot(c.tx - c.x, c.ty - c.y) > 1 && !this.still
    actors.push({ base: c.y, draw: () => drawCat(g, c.x, c.y, catWalks ? (Math.floor(t * 7) % 2 ? 'walk0' : 'walk1') : c.sleep ? 'sleep' : 'sit', c.flip) })
    actors.sort((a, b) => a.base - b.base)
    for (const a of actors) a.draw()

    for (const b of this.bits) {
      if (b.coin) coin(g, b.x, b.y)
      else if (b.text) {
        g.globalAlpha = clamp(b.life * 2, 0, 1)
        const x = b.x - textWidth(b.text) / 2
        for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) drawText(g, b.text, x + ox, b.y + oy, C.line)
        drawText(g, b.text, x, b.y, b.c)
      } else {
        g.globalAlpha = clamp((b.life / b.max) * 1.5, 0, 1)
        r(b.x, b.y, b.size, b.size, b.c)
      }
    }
    g.globalAlpha = 1

    this.drawLight()
    if (asleep) {
      for (let i = 0; i < 3; i++) {
        const k = (t * 0.45 + i / 3) % 1
        g.globalAlpha = 1 - k
        drawText(g, i % 2 ? 'z' : 'Z', 330 + Math.sin(k * 6 + i) * 3, 64 - k * 22, '#fff6dc')
      }
      g.globalAlpha = 1
    }
    // Claude's label gets its place first; helpers' labels move up out of the way.
    this.labels = []
    for (const p of this.people) if (p !== this.me || !asleep) this.drawBubble(p, r)
    if (this.crowd > 0) this.label(`+${this.crowd} more outside`, SPOTS.door.x, 192)
    this.drawHud(r)
    if (this.message) this.drawMessage(r)
    if (this.flash > 0) r(0, 0, W, H, `rgba(255,255,255,${this.flash * 0.55})`)
  }

  private drawWindow(r: (x: number, y: number, w: number, h: number, c: string) => void): void {
    const hour = new Date().getHours() + new Date().getMinutes() / 60
    // 0 in the day, 1 at night, with an hour and a half of dusk and dawn
    this.dark = hour < 12 ? clamp((7.5 - hour) / 1.5, 0, 1) : clamp((hour - 17.5) / 2, 0, 1)
    const dusk = this.dark > 0 && this.dark < 1
    const sky = this.dark >= 1 ? ['#1b2350', '#263169', '#34407c'] : dusk ? ['#5a5a98', '#c9788c', '#f3b37a'] : ['#7cc4ea', '#9dd6f0', '#c4e9f5']
    r(158, 17, 32, 9, sky[0])
    r(158, 26, 32, 9, sky[1])
    r(158, 35, 32, 10, sky[2])
    if (this.dark >= 1) {
      for (let i = 0; i < 9; i++) if (Math.sin(this.t * 1.3 + i * 2.1) > -0.7) r(160 + ((i * 11) % 29), 18 + ((i * 7) % 15), 1, 1, '#fff6dc')
      r(180, 19, 5, 5, '#fff2c4')
      r(179, 20, 7, 3, '#fff2c4')
    } else {
      const x = (this.t * 1.5) % 50
      this.ctx.save()
      this.ctx.beginPath()
      this.ctx.rect(158, 17, 32, 28)
      this.ctx.clip()
      r(150 + x, 21, 11, 3, '#ffffff')
      r(153 + x, 19, 5, 2, '#ffffff')
      r(135 + x, 28, 8, 2, 'rgba(255,255,255,0.8)')
      this.ctx.restore()
    }
    const grass = this.dark >= 1 ? ['#1f3a3a', '#2a4a40'] : ['#5fa04e', '#7fbf5e']
    r(158, 39, 32, 6, grass[0])
    r(162, 38, 12, 1, grass[1])
    r(158, 40, 32, 1, grass[1])
    r(181, 32, 6, 7, this.dark >= 1 ? '#1a3030' : '#3f8048')
    r(183, 38, 2, 3, C.woodD)
    // Glazing bars and curtains
    r(173, 17, 2, 28, C.woodL)
    r(158, 30, 32, 2, C.woodL)
    r(153, 11, 42, 2, C.woodD)
    for (const [x, d] of [[152, 1], [189, -1]] as const) {
      r(x, 13, 7, 31, '#a8434a')
      r(x + (d > 0 ? 1 : 5), 13, 1, 31, '#cf6a68')
      r(x + 3, 13, 1, 31, '#7a2f3a')
      r(x, 43, 7, 1, '#e8cf96')
    }
  }

  /** The framed screenshot and the notes on the board. */
  private drawWall(r: (x: number, y: number, w: number, h: number, c: string) => void): void {
    r(109, 13, 38, 28, C.line)
    r(110, 14, 36, 26, '#c79a3e')
    r(110, 14, 36, 1, '#f3d27a')
    r(110, 39, 36, 1, '#8d6420')
    r(112, 16, 32, 22, '#2e4a57')
    if (this.photo) {
      const s = Math.max(32 / this.photo.w, 22 / this.photo.h)
      this.ctx.imageSmoothingEnabled = true
      this.ctx.drawImage(this.photo.el, 0, 0, 32 / s, 22 / s, 112, 16, 32, 22)
      this.ctx.imageSmoothingEnabled = false
    } else {
      r(112, 16, 32, 12, '#f0b77a')
      r(112, 22, 32, 6, '#e58a6a')
      r(131, 19, 5, 5, '#fff2c4')
      r(112, 28, 32, 10, '#4a7a8c')
      r(116, 24, 10, 4, '#6a4a6b')
      r(119, 22, 4, 2, '#6a4a6b')
      r(130, 30, 7, 1, '#ffe3a8')
    }
    const colors = ['#fff2a8', '#ffc9b8', '#c4e8c0', '#c4dcf2', '#f2d0ea', '#fff2a8']
    for (let i = 0; i < Math.min(6, 2 + this.notes); i++) {
      const x = 206 + (i % 3) * 8
      const y = 22 + Math.floor(i / 3) * 9
      r(x, y, 7, 7, colors[i])
      r(x + 1, y + 2, 5, 1, 'rgba(90,50,30,0.5)')
      r(x + 1, y + 4, 3, 1, 'rgba(90,50,30,0.5)')
      r(x + 3, y, 1, 1, '#c0392b')
    }
  }

  private drawCard(c: Card, r: (x: number, y: number, w: number, h: number, c: string) => void): void {
    const g = this.ctx
    const y = Math.round(c.y)
    const i = this.cards.indexOf(c)
    g.globalAlpha = i >= CARDS ? clamp(Math.abs(this.cards[0].y - this.slot(0)) / CARD_H, 0, 1) : 1
    r(CARD_X + 1, y + 2, CARD_W, CARD_H - 1, 'rgba(60,25,10,0.28)')
    r(CARD_X, y, CARD_W, CARD_H - 1, C.line)
    r(CARD_X + 1, y + 1, CARD_W - 2, CARD_H - 3, C.paper)
    r(CARD_X + 1, y + 1, CARD_W - 2, 1, C.paperL)
    r(CARD_X + 1, y + CARD_H - 3, CARD_W - 2, 1, C.paperD)
    r(CARD_X + 4, y + 12, CARD_W - 8, 1, C.paperD)
    if (c.flash > 0) r(CARD_X + 1, y + 1, CARD_W - 2, CARD_H - 3, `rgba(255,240,150,${c.flash * 0.55})`)
    drawText(g, fit(c.name, CARD_W - 10), CARD_X + 5, y + 3, C.ink)
    const lines = c.lines === null ? '' : `${Math.round(c.shownLines)} ${c.lines === 1 ? 'line' : 'lines'}`
    drawText(g, lines, CARD_X + 5, y + 14, '#94663f')
    const edits = `${c.edits} ${c.edits === 1 ? 'edit' : 'edits'}`
    drawText(g, edits, CARD_X + CARD_W - 5 - textWidth(edits), y + 14, '#94663f')
    const add = `+${Math.round(c.shownAdded)}`
    drawText(g, add, CARD_X + 5, y + 23, C.add)
    const del = `-${Math.max(1, Math.round(c.shownRemoved))}`
    if (c.removed > 0) drawText(g, del, CARD_X + 9 + textWidth(add), y + 23, C.del)
    // A bar with the share of added and removed lines
    const total = c.shownAdded + c.shownRemoved
    if (total >= 1) {
      const w = 30
      const a = Math.round((c.shownAdded / total) * w)
      r(CARD_X + CARD_W - 5 - w, y + 25, w, 3, '#d9776a')
      r(CARD_X + CARD_W - 5 - w, y + 25, a, 3, '#6cb35c')
    }
    g.globalAlpha = 1
  }

  /** Someone, with a sack over the shoulder when there are tokens to bring to the safe. */
  private drawPerson(p: Person, hop: number): void {
    const g = this.ctx
    const sack = () => {
      if (!p.carry) return
      const side = p.dir === 'left' ? 8 : p.dir === 'right' ? -8 : 9
      drawSack(g, p.x + side, p.y - 7 - hop + (p.here ? 0 : Math.floor(p.stepT * 9) % 2), sackSize(p.carry))
    }
    if (p.dir !== 'up') sack()
    drawMan(g, p.x, p.y - hop, p.dir, this.pose(p), p.look)
    if (p.dir === 'up') sack()
  }

  private drawSafe(): void {
    const g = this.ctx
    const door: Door = this.door > 0.7 ? 2 : this.door > 0.15 ? 1 : 0
    drawSafe(g, SAFE.x, SAFE.y, this.shownVault, door)
    if (!this.still && this.shownVault > 0) {
      const over = coinsOutside(this.shownVault)
      glints(g, SAFE.x + 11, SAFE.y + 10, 24, 14, this.t, 2)
      if (over) glints(g, SAFE.cx - 14, SAFE.floor - 10, 28, 9, this.t + 0.4, 3)
    }
  }

  private drawScreen(r: (x: number, y: number, w: number, h: number, c: string) => void): void {
    const on = this.people.some((p) => p.here && p.goal === 'desk' && p.queue.length > 0)
    if (!on) {
      if (this.mood.busy || Math.floor(this.t * 1.2) % 2) r(79, 39, 3, 1, '#4f9a70')
      return
    }
    const roll = Math.floor(this.t * 9)
    const colors = ['#5fd38a', '#8fd3ff', '#f0c75e', '#e58a8a']
    for (let i = 0; i < 6; i++) {
      const n = roll + i
      const indent = (n * 3) % 4
      const len = 5 + ((n * 7) % 13)
      r(79 + indent * 2, 38 + i * 2, Math.min(len, 22 - indent * 2), 1, colors[(n * 5) % 4])
    }
    // The printer's light blinks while there's something coming
    if (Math.floor(this.t * 6) % 2) r(133, 54, 2, 1, '#fff2a8')
  }

  /** Night falls over the room except around the lamps, the window and the screen. */
  private drawLight(): void {
    const g = this.ctx
    const key = Math.round(this.dark * 20)
    if (key !== this.nightKey) {
      this.nightKey = key
      this.night = paint(W, H, (px, n) => {
        px(0, 0, W, H, `rgba(22,16,62,${0.1 + 0.42 * this.dark})`)
        if (!this.dark) n.clearRect(0, 0, W, H)
        n.globalCompositeOperation = 'destination-out'
        for (const [x, y, rad, a] of [[250, 30, 74, 0.8], [262, 90, 60, 0.45], [297, 62, 52, 0.8], [90, 52, 46, 0.6], [174, 32, 34, 0.35], [119, 152, 80, 0.55]]) {
          const gr = n.createRadialGradient(x, y, 2, x, y, rad)
          gr.addColorStop(0, `rgba(0,0,0,${a})`)
          gr.addColorStop(1, 'rgba(0,0,0,0)')
          n.fillStyle = gr
          n.fillRect(x - rad, y - rad, rad * 2, rad * 2)
        }
      })
    }
    if (this.dark > 0) g.drawImage(this.night, 0, 0)
    else {
      // Sunlight through the window
      g.fillStyle = 'rgba(255,240,180,0.13)'
      g.beginPath()
      g.moveTo(158, FLOOR_Y + 16)
      g.lineTo(190, FLOOR_Y + 16)
      g.lineTo(222, FLOOR_Y + 78)
      g.lineTo(176, FLOOR_Y + 78)
      g.fill()
    }
    // The lamp on the safe, and the gold it shines on
    const gr = g.createRadialGradient(250, 32, 2, 250, 44, 52)
    gr.addColorStop(0, `rgba(255,220,130,${0.12 + this.dark * 0.24})`)
    gr.addColorStop(1, 'rgba(255,200,90,0)')
    g.fillStyle = gr
    g.fillRect(198, 8, 104, 90)
  }

  /** What's he doing? A label or a thought over his head. */
  private drawBubble(p: Person, r: (x: number, y: number, w: number, h: number, c: string) => void): void {
    const task = p.queue[0]
    const main = p === this.me
    const m = this.mood
    const top = p.y - 34
    if (main ? m.waiting : p.asking) {
      const hop = Math.abs(Math.sin(this.t * 4)) * 3
      const y = top - 16 - hop
      r(p.x - 6, y, 12, 15, C.line)
      r(p.x - 5, y + 1, 10, 13, '#fff6dc')
      r(p.x - 1, y + 15, 2, 2, C.line)
      r(p.x - 1, y + 3, 3, 6, '#e5534b')
      r(p.x - 1, y + 10, 3, 2, '#e5534b')
      if (p.here) this.label('Can you check this?', p.x, y - 14)
      return
    }
    if (p.intro) {
      this.label(p.intro.text, p.x, top - 13, 0, 120)
      return
    }
    if (task) {
      // At the desk and the bench, move up so the screen and the papers stay visible
      const lift = !p.here ? 0 : task.station === 'desk' ? 33 : task.station === 'bench' ? 16 : 0
      this.label(task.label, p.x, top - 13 - lift, 0, main ? 150 : 96)
      return
    }
    if (!p.here || p.leaving) return
    if (!main || (m.busy && !m.talking)) {
      // Thinking
      const x = p.x + 10
      const y = top - 12
      r(x - 4, top + 3, 2, 2, '#fff6dc')
      r(x - 1, top, 3, 3, '#fff6dc')
      r(x + 1, y, 20, 11, '#fff6dc')
      r(x, y + 1, 22, 9, '#fff6dc')
      for (let i = 0; i < 3; i++) r(x + 5 + i * 5, y + 4 + (Math.floor(this.t * 5) % 4 === i ? -1 : 0), 2, 2, C.ink)
    } else if (m.busy) this.label('...'.slice(0, 1 + (Math.floor(this.t * 4) % 3)), p.x, top - 13, 16)
    else if (m.error) {
      const x = p.x - 8
      r(x + 2, top - 9, 12, 3, '#8a8c9c'); r(x, top - 7, 16, 4, '#8a8c9c'); r(x + 1, top - 4, 14, 1, '#6b6d7d')
      for (let i = 0; i < 3; i++) r(x + 3 + i * 5, top - 2 + ((this.t * 16 + i * 3) % 7), 1, 2, '#8fc4dc')
    }
  }

  private label(text: string, cx: number, y: number, min = 0, max = 150): void {
    const s = fit(text, max)
    const w = Math.max(min, textWidth(s) + 12)
    const x = Math.round(clamp(cx - w / 2, 8, W - 8 - w))
    y = Math.max(8, Math.round(y))
    for (let i = 0; i < 6; i++) {
      const hit = this.labels.find((l) => x < l.x + l.w && l.x < x + w && Math.abs(l.y - y) < 17)
      if (!hit) break
      y = hit.y - 18
    }
    if (y < 4) return // no room: better none than a pile
    this.labels.push({ x, y, w })
    drawFrame(this.ctx, x, y, w, 17)
    drawText(this.ctx, s, x + 6, y + 5, C.ink)
  }

  private drawHud(r: (x: number, y: number, w: number, h: number, c: string) => void): void {
    const g = this.ctx
    drawCounter(g, SAFE.cx, 7, this.shownVault, this.t)
    const x = 291
    drawFrame(g, x, 8, 55, 31)
    const now = new Date()
    const h12 = now.getHours() % 12 || 12
    const time = `${h12}:${String(now.getMinutes()).padStart(2, '0')} ${now.getHours() < 12 ? 'am' : 'pm'}`
    drawText(g, time, x + 49 - textWidth(time), 13, C.ink)
    r(x + 5, 22, 45, 1, C.paperD)
    // Tokens, as gold
    r(x + 6, 26, 5, 7, '#c79a3e')
    r(x + 5, 27, 7, 5, '#c79a3e')
    r(x + 6, 27, 5, 5, '#f3d27a')
    r(x + 8, 28, 1, 3, '#a87820')
    const n = Math.round(this.shownTokens)
    const gold = amountText(n)
    drawText(g, gold, x + 49 - textWidth(gold), 26, C.ink)
    // Energy: what's left of the 5-hour limit
    if (this.energy !== null) {
      const e = clamp(this.energy, 0, 100)
      r(341, 124, 7, 26, C.line)
      r(342, 125, 5, 24, C.woodM)
      r(343, 126, 3, 22, '#3d2217')
      const ph = Math.round((e / 100) * 22)
      r(343, 148 - ph, 3, ph, e > 50 ? '#6cc04a' : e > 20 ? '#f0c040' : '#e5534b')
      r(343, 148 - ph, 1, ph, 'rgba(255,255,255,0.35)')
    }
  }

  private drawMessage(r: (x: number, y: number, w: number, h: number, c: string) => void): void {
    const g = this.ctx
    const m = this.message!
    const rise = this.still ? 0 : Math.round(Math.pow(1 - clamp(m.t / 0.25, 0, 1), 2) * 60)
    const h = 48
    const y = H - h - 6 + rise
    drawFrame(g, 18, y, W - 36, h)
    let left = this.still ? Infinity : Math.floor(m.t * 70)
    m.lines.forEach((l, i) => {
      if (left > 0) drawText(g, left >= l.length ? l : l.slice(0, left), 28, y + 8 + i * 12, C.ink)
      left -= l.length
    })
    if (left > 0 && Math.floor(this.t * 2.5) % 2) {
      r(W - 32, y + h - 12, 5, 1, C.ink); r(W - 31, y + h - 11, 3, 1, C.ink); r(W - 30, y + h - 10, 1, 1, C.ink)
    }
  }
}

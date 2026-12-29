/**
 * The computer somebody works at, up close: their windows, the taskbar, Alt+Tab, the snipping tool, the pointer, and what
 * their hands do meanwhile. One `Desktop` for each person. Everything follows from what the studio says they're doing:
 * when that changes in the middle of a movement, the movement is cut short, so the screen never falls behind.
 */
import type { Live, Screen, Trait, Workspace } from '../../../shared/office'
import { fmtTime } from '../../../shared/format'
import { drawText, fontText, textWidth, wrap } from '../room/font'
import { drawOfficeApp, officeAppFor, type Backstage } from './backstage'
import { drawLock } from './lockscreens'
import { disguise, drawRoleWindow, isRoleScreen, ROLE_APPS, ROLE_ICON, roleApp, type OutreachRole, type RoleApp } from './roleScreens'
import { APP_NAME, appOf as plainApp, drawWindow, endOf, humanLines, shownOf, type AppId, type Around, type Win } from './screens'
import { drawWallpaper, sceneFor, type SceneId } from './wallpapers'
import { drawWork, isWork, WORK_ICON, workView, type WorkApp } from './workScreens'

type G = CanvasRenderingContext2D
const r = (g: G, x: number, y: number, w: number, h: number, c: string): void => {
  g.fillStyle = c
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
}

/** Their own programs, for the Marketer and Support. */
const isRole = (a: AppId): a is RoleApp => a in ROLE_ICON
const APPS: AppId[] = ['editor', 'terminal', 'browser', 'viewer', 'notes', 'chat']
/** What only the manager has. */
const OFFICE: ('payroll' | 'team')[] = ['payroll', 'team']
const isOffice = (a: AppId | null | undefined): a is 'payroll' | 'team' => a === 'payroll' || a === 'team'
const ICON: Record<AppId, [string[], Record<string, string>]> = {
  editor: [['bbbbbbb', 'bbwbwbb', 'bwbbbwb', 'wbbwbbw', 'bwbbbwb', 'bbwbwbb', 'bbbbbbb'], { b: '#2f7fd0', w: '#ffffff' }],
  terminal: [['kkkkkkk', 'kgkkkkk', 'kkgkkkk', 'kgkkkkk', 'kkkgggk', 'kkkkkkk', 'kkkkkkk'], { k: '#14181f', g: '#6cf0a0' }],
  browser: [['.obbbg.', 'oobbggg', 'obbwbbg', 'bbwwwbb', 'gbbwbbb', 'ggbbboo', '.gbbbo.'], { o: '#f0a03c', b: '#3f8fe0', g: '#4cb782', w: '#ffffff' }],
  viewer: [['wwwwwww', 'wssssyw', 'wssssyw', 'wsgsssw', 'wgggsgw', 'wgggggw', 'wwwwwww'], { w: '#ffffff', s: '#8fc8f0', y: '#ffd75a', g: '#4f9a58', ' ': '#4f9a58' }],
  notes: [['yyyyyyy', 'ooooooo', 'yyyyyyy', 'ykkkkky', 'yyyyyyy', 'ykkkyyy', 'yyyyyyy'], { y: '#ffe48a', o: '#e0b23c', k: '#9a7a30' }],
  chat: [['.ppppp.', 'ppppppp', 'pwpwpwp', 'ppppppp', '.ppppp.', '..pp...', '.pp....'], { p: '#9a6ad8', w: '#ffffff' }],
  payroll: [['ggggggg', 'gwwwwwg', 'ggggggg', 'gwwgwwg', 'gwwgwwg', 'gwwgwwg', 'ggggggg'], { g: '#2a8a7c', w: '#e6fff6' }],
  team: [['ooooo..', 'owwwo..', 'ooooo..', 'oopppPp', '..pwwwp', '..ppppp', '.....p.'], { o: '#e0863c', p: '#7a5aa8', P: '#7a5aa8', w: '#ffffff' }],
  ...ROLE_ICON,
  ...WORK_ICON
}
function icon(g: G, app: AppId, x: number, y: number, k = 1): void {
  const [rows, key] = ICON[app]
  rows.forEach((row, j) => [...row].forEach((c, i) => key[c] && r(g, x + i * k, y + j * k, k, k, key[c])))
}

const TASKBAR = 11

/** Something on its way from one window to the next. */
interface Act {
  kind: 'tab' | 'click' | 'down' | 'snip'
  to: AppId | null
  at: number
  ms: number
  /** Presses of Tab. */
  steps: number
}
const HOLD = 260
const STEP = 210

/** Where the pointer goes: from, to, and when. Parts of the screen, 0 to 1. */
interface Move { x0: number; y0: number; x1: number; y1: number; at: number; ms: number; click: boolean; drag: boolean }

export type Hands =
  | { do: 'type'; keys: number }
  | { do: 'tab'; pressed: boolean }
  | { do: 'mouse'; click: boolean }
  | { do: 'write'; ms: number }
  | { do: 'sip' | 'rest' | 'away' }

export interface Moment { live: Live; seated: boolean; on: boolean; /** Idle, but playing about with the mouse. */ playing: boolean; still: boolean; /** The manager's: the wages and the team's chat, for when there's no work. */ office?: Backstage; /** The Marketer or Support: their own programs, and nothing real in them. */ role?: OutreachRole | null; /** What they make things with (workScreens.ts), for between two steps and beside their work. */ work?: WorkApp[] }

/** Text on the page in front of them, wrapped once. */
interface Page { at: number; lines: string[]; /** Written for this long. */ ms: number; total: number; rate: number; /** Without letters. */ scribble: boolean }
export const PAGE_ROWS = 5
const TURN = 520

const smooth = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k))
/** Their computer locks itself when nobody has touched it for this long, or at once when they get up. */
const IDLE = 5000
const UNLOCK = 260
/** They look at something for this long after it has finished. */
const LINGER = 4500

export class Desktop {
  readonly scene: SceneId
  private wins: Win[] = []
  private front: AppId | null = null
  private act: Act | null = null
  private last = 0
  private move: Move = { x0: 0.55, y0: 0.5, x1: 0.55, y1: 0.5, at: 0, ms: 1, click: false, drag: false }
  private pause = 1200
  private seen: Screen | null = null
  /** The screenshot that has been taken already. */
  private snapped = ''
  page: Page | null = null
  /** Since when it has been locked, or free; and when somebody last used it. */
  private lock = { on: false, at: 0, used: 0 }
  private m: Moment | null = null
  hands: Hands = { do: 'rest' }

  constructor(id: string, traits: readonly Trait[]) {
    this.scene = sceneFor(id, traits)
  }

  /* ---------- What happens ---------- */

  private win(app: AppId): Win | undefined {
    return this.wins.find((w) => w.app === app)
  }

  /** The program something is open in. */
  private appOf(s: Screen): AppId {
    return isRoleScreen(s) ? roleApp(s, this.m?.role ?? null) : plainApp(s)
  }
  /** What's on the taskbar. */
  private get apps(): AppId[] {
    const role = this.m?.role
    return role ? [...ROLE_APPS[role], 'browser', 'notes', 'chat'] : this.m?.office ? [...APPS, ...OFFICE] : this.m?.work ? [...APPS, ...[...this.m.work].sort()] : APPS
  }

  /** Put what they have open into its windows. */
  private sync(l: Live, now: number, jump: boolean): void {
    if (l.screens[0] === this.seen && !jump) return
    this.seen = l.screens[0] ?? null
    for (let i = l.screens.length - 1; i >= 0; i--) {
      const s = l.screens[i]
      const app = this.appOf(s)
      let w = this.win(app)
      if (!w) this.wins.push((w = { app, screen: null, human: 0, start: Infinity, answered: 0, open: jump }))
      const old = w.screen
      if (old && old.at === s.at && old.title === s.title && old.lines.length === s.lines.length) continue
      // Older things don't come back over newer ones.
      if (old && s.at < old.at) continue
      // The same thing with an answer below it: go on where it was.
      const more = old && old.kind === s.kind && old.title === s.title && s.lines.length >= old.lines.length && old.lines.every((x, n) => x === s.lines[n])
      if (more) { if (s.lines.length > old.lines.length || (s.image && !old.image)) w.answered = now }
      else { w.human = humanLines(s); w.start = jump ? s.at : Infinity; w.answered = jump ? s.at : now }
      w.screen = s
    }
    if (jump) for (const w of this.wins) w.start = Math.min(w.start, now)
  }

  /** The window they should be looking at now; null for the desktop. */
  private wanted(now: number): AppId | null {
    const { live: l, on } = this.m!
    if (!on) return this.m!.office ? officeAppFor(this.m!.office, now) : null
    const s = l.screens[0]
    if (!s) return this.m!.work?.[0] ?? 'notes'
    const w = this.win(this.appOf(s))!
    // The job stays up until they have a first thought about it.
    if (this.m!.role || l.waiting || l.doing !== 'think' || l.label === 'Reading the job' || w.start === Infinity || now < endOf(w) + LINGER) return w.app
    return this.m!.work?.[0] ?? null
  }

  /** Once a frame, before drawing. */
  step(m: Moment, now: number): void {
    if (m.role) m = { ...m, live: disguise(m.role, m.live, now) }
    const { live: l, still } = m
    const jump = !this.last || now - this.last > 4000 || still
    const dt = Math.min(200, now - this.last)
    this.m = m
    this.sync(l, now, jump)
    this.last = now
    const used = m.on || (m.seated && (m.playing || !!m.office))
    if (used) this.lock.used = now
    const locked = !used && (jump || !m.seated || now - this.lock.used > IDLE)
    if (locked !== this.lock.on) this.lock = { ...this.lock, on: locked, at: jump ? 0 : now }
    const to = this.wanted(now)
    if (to && !this.win(to)) this.wins.push({ app: to, screen: null, human: 0, start: now, answered: 0, open: jump })
    if (jump) {
      this.act = null
      this.arrive(to, now)
    } else {
      let hurry = false
      if (this.act && now >= this.act.at + this.act.ms) this.finish(now)
      else if (this.act && this.act.to !== to && !(this.act.kind === 'snip' && to === 'viewer')) { this.finish(now); hurry = true }
      if (!this.act && to !== this.front) this.go(to, now, hurry)
      else if (!this.act && to === 'viewer') this.snipIfNew(now)
    }
    // Text starts once somebody can see it.
    const f = this.front && !this.act ? this.win(this.front) : null
    if (f && f.start === Infinity) f.start = now
    this.think(l, still)
    this.hands = still ? { do: m.seated ? 'rest' : 'away' } : this.whatHandsDo(now)
    if (this.hands.do === 'write' && this.page) this.page.ms += dt
    if (this.hands.do === 'mouse' && !this.act) this.wander(now)
  }

  private arrive(app: AppId | null, now: number): void {
    this.front = app
    if (!app) return
    const w = this.win(app)!
    w.open = true
    if (w.start === Infinity) w.start = now
    this.wins = [w, ...this.wins.filter((x) => x !== w)]
  }

  private finish(now: number): void {
    const a = this.act!
    this.act = null
    this.arrive(a.to, now)
  }

  /** A new screenshot: true when they're off to take it. */
  private snipIfNew(now: number): boolean {
    const s = this.m!.live.screens[0]
    if (!s || s.kind !== 'look' || s.image || !this.m!.live.waiting || this.snapped === `${s.title} ${this.m!.live.waiting.since}`) return false
    this.snapped = `${s.title} ${this.m!.live.waiting.since}`
    this.settle(now)
    this.act = { kind: 'snip', to: 'viewer', at: now, ms: 2100, steps: 0 }
    this.point(0.16, 0.2, now + 250, 400)
    return true
  }

  /** Nobody types while their hands are elsewhere: what was still being written is there at once. */
  private settle(now: number): void {
    const w = this.front && this.win(this.front)
    if (w && w.start < Infinity) w.start -= Math.max(0, endOf({ ...w, answered: 0 }) - now)
  }

  private go(to: AppId | null, now: number, hurry: boolean): void {
    this.settle(now)
    if (to === null) { this.act = { kind: 'down', to, at: now, ms: 280, steps: 0 }; return }
    if (to === 'viewer' && this.snipIfNew(now)) return
    const open = this.wins.filter((w) => w.open)
    const n = open.findIndex((w) => w.app === to)
    if (n < 0) {
      // Not running yet: start it from the taskbar.
      this.act = { kind: 'click', to, at: now, ms: hurry ? 500 : 850, steps: 0 }
      this.point(this.slot(to), 0.95, now, hurry ? 260 : 520, true)
      return
    }
    const steps = this.front ? n : n + 1
    const ms = HOLD * 2 + steps * STEP
    this.act = { kind: 'tab', to, at: now, ms: hurry ? ms * 0.6 : ms, steps }
  }

  /** Where a program's button is, as a part of the screen's width (the main screens are all about 130 wide). */
  private slotX = (app: AppId): number => 15 + this.apps.indexOf(app) * 11
  private width = 130
  private slot(app: AppId): number {
    return (this.slotX(app) + 4) / this.width
  }

  /* ---------- The pointer ---------- */

  pointer(now: number): { x: number; y: number; down: boolean } {
    const v = this.move
    const k = smooth((now - v.at) / v.ms)
    const after = now - v.at - v.ms
    // A little bend, as a wrist makes it
    const bend = Math.sin(k * Math.PI) * 0.06 * Math.sign(v.x1 - v.x0 || 1) * (v.drag ? 0 : 1)
    return { x: v.x0 + (v.x1 - v.x0) * k, y: v.y0 + (v.y1 - v.y0) * k - bend, down: v.drag ? k > 0 && after < 60 : v.click && after >= 0 && after < 170 }
  }

  private point(x: number, y: number, at: number, ms: number, click = false, drag = false): void {
    const p = this.pointer(at)
    this.move = { x0: p.x, y0: p.y, x1: x, y1: y, at, ms, click, drag }
  }

  /** Reading: the pointer goes along with the eyes, and clicks something now and then. */
  private wander(now: number): void {
    const v = this.move
    if (now < v.at + v.ms + this.pause) return
    const far = Math.random() < 0.3
    const x = far ? 0.12 + Math.random() * 0.76 : Math.max(0.1, Math.min(0.9, v.x1 + (Math.random() - 0.5) * 0.3))
    const y = far ? 0.25 + Math.random() * 0.5 : Math.max(0.22, Math.min(0.8, v.y1 + (Math.random() - 0.4) * 0.22))
    this.pause = 350 + Math.random() * 1900
    this.point(x, y, now, 260 + Math.hypot(x - v.x1, y - v.y1) * 1100, Math.random() < 0.35)
  }

  /* ---------- The page and the hands ---------- */

  /** A new thought gets a new page, once. */
  private think(l: Live, still: boolean): void {
    if (!l.thought || this.page?.at === l.thoughtAt) return
    const lines = wrap(fontText(l.thought.replace(/[*_`#]/g, '').replace(/\s+/g, ' ')), 102, 40)
    const chars = lines.reduce((n, x) => n + x.length + 3, 0)
    const rate = Math.max(17, chars / 15)
    const total = (chars / rate) * 1000 + Math.floor((lines.length - 1) / PAGE_ROWS) * TURN
    // One from before we looked has been written already.
    const old = still || !this.page && this.last - l.thoughtAt > 20_000
    this.page = { at: l.thoughtAt, lines, ms: old ? total : 0, total, rate, scribble: !!this.m!.role }
  }

  /** How far the page is: its first line, the line and letter being written, and the turning of the page (0 to 1). */
  writing(): { from: number; row: number; chars: number; turn: number; done: boolean } | null {
    const p = this.page
    if (!p || !p.lines.length) return null
    let left = p.ms
    for (let i = 0; i < p.lines.length; i++) {
      const from = Math.floor(i / PAGE_ROWS) * PAGE_ROWS
      if (i && i === from) {
        if (left < TURN) return { from: from - PAGE_ROWS, row: PAGE_ROWS - 1, chars: Infinity, turn: left / TURN, done: false }
        left -= TURN
      }
      const ms = ((p.lines[i].length + 3) / p.rate) * 1000
      if (left < ms) return { from, row: i - from, chars: Math.floor((left / 1000) * p.rate), turn: 0, done: false }
      left -= ms
    }
    const from = Math.floor((p.lines.length - 1) / PAGE_ROWS) * PAGE_ROWS
    return { from, row: p.lines.length - 1 - from, chars: Infinity, turn: 0, done: true }
  }

  private whatHandsDo(now: number): Hands {
    const { live: l, seated, on, playing } = this.m!
    if (!seated) return { do: 'away' }
    const a = this.act
    if (a?.kind === 'tab') { const k = (now - a.at) / a.ms * (HOLD * 2 + a.steps * STEP) - HOLD * 0.5; return { do: 'tab', pressed: k > 0 && k < a.steps * STEP && k % STEP < STEP * 0.5 } }
    if (a?.kind === 'click' || a?.kind === 'snip') return { do: 'mouse', click: this.pointer(now).down }
    const writes = l.doing === 'think' && this.page && this.page.ms < this.page.total
    // Closing a window takes one key: the page stays where it is.
    if (a) return writes ? { do: 'write', ms: this.page!.ms } : { do: 'rest' }
    if (!on) return playing || isOffice(this.front) ? { do: 'mouse', click: this.pointer(now).down } : { do: 'rest' }
    if (isWork(this.front) && !writes && !l.waiting && !l.asking) return { do: 'mouse', click: this.pointer(now).down }
    const w = this.front ? this.win(this.front) : null
    const shown = w ? shownOf(w, now) : null
    if (shown?.typing) return { do: 'type', keys: shown.typed }
    if (l.waiting || l.asking) return now - Math.max(l.waiting?.since ?? 0, w && w.start < Infinity ? endOf({ ...w, answered: 0 }) : 0) > 900 ? { do: 'sip' } : { do: 'rest' }
    if (writes) return { do: 'write', ms: this.page!.ms }
    if (w?.screen && !w.human && now < endOf(w) + LINGER) return { do: 'mouse', click: this.pointer(now).down }
    return { do: 'rest' }
  }

  /* ---------- The picture ---------- */

  private around(ws: Workspace, t: number, now: number): Around {
    const { live, still } = this.m!
    return { t, now, waiting: live.waiting, editor: ws.editor, thought: live.thought, still }
  }

  /** Their wallpaper, with nothing on it. */
  private back(g: G, x: number, y: number, w: number, h: number, ws: Workspace, t: number): void {
    drawWallpaper(g, this.scene, x, y, w, h, ws, t)
  }

  /** The lock screen over everything else; it slides up when they're back. */
  private locked(g: G, x: number, y: number, w: number, h: number, n: number, ws: Workspace, t: number, now: number, under: () => void): void {
    const up = this.lock.on ? 0 : smooth((now - this.lock.at) / UNLOCK)
    if (up > 0) under()
    if (up < 1) drawLock(g, x, y - Math.round(up * h), w, h, ws, n, t, now, !this.m!.seated)
    r(g, x, y, w, 1, 'rgba(255,255,255,0.12)')
  }

  /** A second or third monitor: something else they have open, or their wallpaper. */
  drawSide(g: G, x: number, y: number, w: number, h: number, n: number, ws: Workspace, t: number, now: number): void {
    // Not what's on the main monitor, and not what they are only just opening there.
    const taken = [this.front, this.act?.to].map((a) => a && this.win(a)?.screen)
    const { on, live, office, still } = this.m!
    // The first one beside the main monitor has the program they make things with.
    const work = on ? (this.m!.work ?? []).filter((a) => a !== this.front && a !== this.act?.to) : []
    const program = n === 0 ? work[0] : undefined
    const more = on ? live.screens.filter((q) => !taken.some((v) => v && q.title === v.title && q.kind === v.kind)) : []
    const s = more[work.length ? n - 1 : n]
    // With none of the work to show here, the manager has the team in sight.
    const app = office && (['team', 'payroll'] as const).filter((a) => a !== this.front && a !== this.act?.to)[n - more.length]
    this.clip(g, x, y, w, h, () => this.locked(g, x, y, w, h, n + 1, ws, t, now, () => {
      if (office && app) drawOfficeApp(g, x, y, w, h, app, office, t, now, still)
      else if (program) drawWork(g, x, y, w, h, workView(program, live, now, still))
      else if (s) this.content(g, x, y, w, h, { app: this.appOf(s), screen: s, human: 0, start: 0, answered: s.at, open: true }, { ...this.around(ws, t, now), waiting: null })
      else this.back(g, x, y, w, h, ws, t)
    }))
  }

  private clip(g: G, x: number, y: number, w: number, h: number, fn: () => void): void {
    g.save()
    g.beginPath()
    g.rect(x, y, w, h)
    g.clip()
    fn()
    g.restore()
  }

  /** The main monitor. */
  draw(g: G, x: number, y: number, w: number, h: number, ws: Workspace, t: number, now: number): void {
    this.width = w
    const { still } = this.m!
    const around = this.around(ws, t, now)
    const a = this.act
    const k = a ? Math.min(1, (now - a.at) / a.ms) : 1
    const inner = h - TASKBAR
    // Wide monitors have room for a look at the wallpaper.
    const wide = w > 180
    const place = (n: number): [number, number, number, number] => (wide ? [x + 12 + n * 34, y + 5 + n * 3, 158, inner - 9 - n * 2] : [x, y, w, inner])
    this.clip(g, x, y, w, h, () => this.locked(g, x, y, w, h, 0, ws, t, now, () => {
      this.back(g, x, y, w, h, ws, t)
      if (!this.front || a || wide) this.icons(g, x, y, inner)
      const shot = a?.kind === 'snip'
      const front = this.front
      if (wide) {
        const under = this.wins.find((q) => q.open && q.app !== front && (q.screen || isOffice(q.app) || isWork(q.app)))
        if (under && front) this.window(g, place(1), under, around, 1)
      }
      if (front) this.window(g, place(0), this.win(front)!, around, a?.kind === 'down' ? 1 - smooth(k) : 1, inner)
      // The one that's being opened comes up in the end
      if (a?.kind === 'click' && k > 0.72) this.window(g, place(0), { ...this.win(a.to!)!, screen: null }, { ...around, thought: '' }, smooth((k - 0.72) / 0.28), inner)
      this.taskbar(g, x, y + inner, w, now)
      if (a?.kind === 'tab') this.switcher(g, x, y, w, inner, a, now)
      if (shot) this.snipping(g, x, y, w, h, now)
      const p = this.pointer(now)
      if (!still && (this.hands.do === 'mouse' || !front || front === 'browser' || front === 'viewer' || isOffice(front) || isWork(front))) this.arrow(g, x + p.x * w, y + p.y * h, p.down && !shot, shot)
    }))
  }

  private window(g: G, [x, y, w, h]: [number, number, number, number], win: Win, o: Around, up: number, inner = h): void {
    if (up <= 0) return
    const dy = Math.round((1 - up) * inner)
    r(g, x + 2, y + 2 + dy, w, h, 'rgba(0,0,0,0.3)')
    if (isOffice(win.app)) { if (this.m!.office) drawOfficeApp(g, x, y + dy, w, h, win.app, this.m!.office, o.t, o.now, o.still); return }
    if (isWork(win.app)) return drawWork(g, x, y + dy, w, h, workView(win.app, this.m!.live, o.now, o.still))
    const s = win.screen
    const mine = !!s && s === this.m!.live.screens[0]
    this.content(g, x, y + dy, w, h, win, { ...o, waiting: mine ? o.waiting : null })
  }

  private content(g: G, x: number, y: number, w: number, h: number, win: Win, o: Around): void {
    if (!isRole(win.app)) return drawWindow(g, x, y, w, h, win, o)
    const s = isRoleScreen(win.screen) ? win.screen : null
    drawRoleWindow(g, x, y, w, h, { app: win.app, screen: s, shown: shownOf(o.still ? { ...win, start: -1e9 } : win, o.now), age: o.now - (Number.isFinite(win.start) ? win.start : o.now), waiting: !!o.waiting, t: o.t, still: o.still })
  }

  private icons(g: G, x: number, y: number, h: number): void {
    const rows = Math.max(1, Math.floor((h - 4) / 13))
    const all: [string, string][] = [['#f0c75e', 'folder'], ['#c8d0dc', 'bin'], ['#ffffff', 'file'], ['#8fc8f0', 'file'], ['#f0c75e', 'folder']]
    all.slice(0, rows).forEach(([c, kind], i) => {
      const [ix, iy] = [x + 5, y + 4 + i * 13]
      if (kind === 'folder') { r(g, ix, iy + 1, 9, 7, 'rgba(0,0,0,0.35)'); r(g, ix, iy, 4, 2, '#d8a83c'); r(g, ix, iy + 1, 9, 6, c) }
      else if (kind === 'bin') { r(g, ix + 1, iy + 1, 7, 7, 'rgba(0,0,0,0.35)'); r(g, ix + 1, iy + 1, 7, 6, c); r(g, ix, iy, 9, 1, '#ffffff'); for (const q of [2, 4, 6]) r(g, ix + q, iy + 2, 1, 4, '#8a93a5') }
      else { r(g, ix + 1, iy + 1, 7, 8, 'rgba(0,0,0,0.35)'); r(g, ix + 1, iy, 6, 8, c); r(g, ix + 2, iy + 2, 4, 1, '#7a8498'); r(g, ix + 2, iy + 4, 4, 1, '#7a8498') }
      r(g, ix, iy + 10, 9, 1, 'rgba(255,255,255,0.75)')
    })
  }

  private taskbar(g: G, x: number, y: number, w: number, now: number): void {
    r(g, x, y, w, TASKBAR, '#171a24')
    r(g, x, y, w, 1, '#363c4e')
    for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) r(g, x + 4 + i * 3, y + 3 + j * 3, 2, 2, '#7ac0ff')
    const to = this.act?.to
    const { apps } = this
    for (const app of apps) {
      const ax = x + this.slotX(app)
      const front = this.front === app && !this.act
      if (front || (this.act?.kind === 'click' && to === app)) r(g, ax - 1, y + 1, 9, TASKBAR - 1, '#3a4256')
      icon(g, app, ax, y + 2)
      if (this.win(app)?.open) r(g, ax + (front ? 0 : 2), y + TASKBAR - 1, front ? 7 : 3, 1, '#7ac0ff')
    }
    const d = new Date(now)
    const time = fontText(fmtTime(d))
    // On a narrow monitor the programs come first.
    if (this.slotX(apps[apps.length - 1]) + 10 < w - textWidth(time) - 4) drawText(g, time, x + w - textWidth(time) - 4, y + 2, '#e4e8f0')
  }

  private switcher(g: G, x: number, y: number, w: number, h: number, a: Act, now: number): void {
    const open = this.wins.filter((q) => q.open)
    const real = ((now - a.at) / a.ms) * (HOLD * 2 + a.steps * STEP)
    const step = Math.max(0, Math.min(a.steps, 1 + Math.floor((real - HOLD * 0.5) / STEP)))
    const at = this.front ? step : Math.max(0, step - 1)
    const cell = 19
    const pw = Math.max(54, open.length * cell + 6)
    const px = Math.round(x + (w - pw) / 2)
    const py = Math.round(y + (h - 33) / 2)
    r(g, px - 1, py - 1, pw + 2, 35, '#5a6480')
    r(g, px, py, pw, 33, '#1b1f2ce8')
    const x0 = px + Math.round((pw - open.length * cell) / 2)
    open.forEach((q, i) => {
      if (i === at) { r(g, x0 + i * cell, py + 2, cell, 19, '#7ac0ff'); r(g, x0 + i * cell + 1, py + 3, cell - 2, 17, '#2f3a54') }
      icon(g, q.app, x0 + i * cell + 3, py + 5, 2)
    })
    const name = APP_NAME[open[at]?.app ?? 'editor']
    drawText(g, name, px + (pw - textWidth(name)) / 2, py + 23, '#ffffff')
  }

  private snipping(g: G, x: number, y: number, w: number, h: number, now: number): void {
    const a = this.act!
    const ms = ((now - a.at) / a.ms) * 2100
    if (ms > 720 && !this.move.drag) this.point(0.84, 0.76, now, 850, false, true)
    const p = this.pointer(now)
    const [ax, ay] = [Math.round(x + 0.16 * w), Math.round(y + 0.2 * h)]
    const dim = 'rgba(8,10,20,0.55)'
    if (this.move.drag) {
      const [bx, by] = [Math.max(ax + 1, Math.round(x + p.x * w)), Math.max(ay + 1, Math.round(y + p.y * h))]
      r(g, x, y, w, ay - y, dim); r(g, x, by, w, y + h - by, dim); r(g, x, ay, ax - x, by - ay, dim); r(g, bx, ay, x + w - bx, by - ay, dim)
      for (let i = ax; i < bx; i += 4) { r(g, i, ay, 2, 1, '#ffffff'); r(g, i, by, 2, 1, '#ffffff') }
      for (let j = ay; j < by; j += 4) { r(g, ax, j, 1, 2, '#ffffff'); r(g, bx, j, 1, 2, '#ffffff') }
      if (ms > 1750) r(g, ax, ay, bx - ax, by - ay, `rgba(255,255,255,${Math.max(0, 0.85 - (ms - 1750) / 400).toFixed(2)})`)
    } else r(g, x, y, w, h, dim)
    // Its little toolbar
    const tx = Math.round(x + w / 2) - 22
    r(g, tx - 1, y + 1, 46, 12, '#5a6480'); r(g, tx, y + 2, 44, 10, '#f4f6fa'); r(g, tx + 2, y + 3, 10, 8, '#bcd8ff')
    for (let i = 0; i < 3; i++) { r(g, tx + 4 + i * 11, y + 4, 6, 1, '#4a5265'); r(g, tx + 4 + i * 11, y + 9, 6, 1, '#4a5265'); r(g, tx + 4 + i * 11, y + 4, 1, 6, '#4a5265'); r(g, tx + 9 + i * 11, y + 4, 1, 6, '#4a5265') }
    r(g, tx + 37, y + 5, 4, 4, '#e5534b')
  }

  private arrow(g: G, x: number, y: number, down: boolean, cross: boolean): void {
    x = Math.round(x)
    y = Math.round(y)
    if (cross) { r(g, x - 4, y, 9, 1, '#ffffff'); r(g, x, y - 4, 1, 9, '#ffffff'); r(g, x, y, 1, 1, '#e5534b'); return }
    if (down) { r(g, x - 3, y - 3, 7, 1, '#7ac0ff'); r(g, x - 3, y + 3, 7, 1, '#7ac0ff'); r(g, x - 3, y - 3, 1, 7, '#7ac0ff'); r(g, x + 3, y - 3, 1, 7, '#7ac0ff') }
    ;['k......', 'kk.....', 'kwk....', 'kwwk...', 'kwwwk..', 'kwwwwk.', 'kwwkkkk', 'kwkwk..', 'kk.kwk.', '....k..'].forEach((row, j) => [...row].forEach((c, i) => c !== '.' && r(g, x + i, y + j, 1, 1, c === 'k' ? '#101420' : '#ffffff')))
  }
}

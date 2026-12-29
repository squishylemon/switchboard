/** What's on a monitor: drawn small in the office, and as a readable window in the desk cam (desktop.ts has the rest of that screen). */
import type { Screen, Workspace } from '../../../shared/office'
import { drawText, fit, fontText, textWidth, wrap } from '../room/font'
import { ROLE_APP_NAME, type RoleApp } from './roleScreens'
import { WORK_APP_NAME, type WorkApp } from './workScreens'

type G = CanvasRenderingContext2D
const r = (g: G, x: number, y: number, w: number, h: number, c: string): void => {
  g.fillStyle = c
  g.fillRect(x, y, w, h)
}

const pictures = new Map<string, HTMLImageElement | null>()
/** Pictures load once; null when they can't be shown. */
function picture(src: string): HTMLImageElement | null {
  const known = pictures.get(src)
  if (known !== undefined) return known
  if (pictures.size > 24) pictures.clear()
  pictures.set(src, null)
  const img = new Image()
  img.onload = () => pictures.set(src, img)
  img.src = src
  return null
}

/** Colours for a line of code: quiet for comments, else by word. */
const KEYWORD = /^(local|function|end|if|then|else|elseif|for|while|return|const|let|var|import|export|from|class|def|new|public|private|static|void|int|bool|string|type|interface|async|await|in|do|not|and|or|nil|null|true|false|self|this)$/
function colorOf(word: string, ed: Workspace['editor']): string {
  if (KEYWORD.test(word)) return ed[2]
  if (/^["'`\d#]/.test(word)) return ed[4]
  if (/[({]/.test(word)) return ed[3]
  return ed[1]
}

/** How much of a screen has been typed so far: lines, and characters of the last one. */
function typed(s: Screen, now: number, perSecond: number): { lines: number; chars: number } {
  let left = ((now - s.at) / 1000) * perSecond
  for (let i = 0; i < s.lines.length; i++) {
    const n = s.lines[i].length + 2
    if (left < n) return { lines: i + 1, chars: Math.max(0, Math.floor(left)) }
    left -= n
  }
  return { lines: s.lines.length, chars: Infinity }
}

/** Which line is at the top of `rows`: following what's typed, or strolling through a long text. */
function topLine(s: Screen, rows: number, shown: number, now: number): number {
  if (shown <= rows) return 0
  if (s.kind === 'read' || s.kind === 'web' || s.kind === 'search') {
    const span = s.lines.length - rows
    const k = ((now - s.at) / 1000) * 1.6
    return Math.max(0, Math.min(span, Math.floor(span ? Math.abs(((k + span) % (span * 2 + 6)) - span) : 0)))
  }
  return shown - rows
}

const speed = (s: Screen): number => (s.kind === 'write' ? 170 : s.kind === 'run' ? 400 : s.kind === 'talk' || s.kind === 'call' ? 140 : 1e9)

/** One line in tiny: two characters to a pixel. */
function tinyLine(g: G, x: number, y: number, w: number, line: string, color: (word: string) => string): void {
  let i = 0
  for (const part of line.split(/(\s+)/)) {
    const len = part.length
    if (part.trim()) {
      const a = Math.floor(i / 2)
      const b = Math.min(w, Math.ceil((i + len) / 2))
      if (a >= w) return
      r(g, x + a, y, Math.max(1, b - a), 1, color(part))
    }
    i += len
  }
}

export interface Look { editor: Workspace['editor']; /** For wallpapers and screen savers. */ colors: [string, string, string] }

/** A monitor in the office: dark, a screen saver, or what they're working on. */
export function drawScreen(g: G, x: number, y: number, w: number, h: number, s: Screen | null, look: Look, state: 'off' | 'rest' | 'on', t: number, now: number): void {
  if (state === 'off') {
    r(g, x, y, w, h, '#10121a')
    r(g, x + 1, y + 1, Math.max(1, w >> 2), 1, 'rgba(255,255,255,0.14)')
    return
  }
  g.save()
  g.beginPath()
  g.rect(x, y, w, h)
  g.clip()
  if (state === 'rest' || !s) {
    r(g, x, y, w, h, look.colors[0])
    const bx = Math.abs(((t * 5) % ((w - 4) * 2)) - (w - 4))
    const by = Math.abs(((t * 3.4 + 3) % ((h - 4) * 2)) - (h - 4))
    r(g, x + Math.floor(bx), y + Math.floor(by), 4, 4, look.colors[2])
    r(g, x + Math.floor(bx) + 1, y + Math.floor(by) + 1, 2, 2, look.colors[1])
  } else drawTiny(g, x, y, w, h, s, look.editor, t, now)
  // A little glare
  r(g, x, y, w, 1, 'rgba(255,255,255,0.12)')
  g.restore()
}

function drawTiny(g: G, x: number, y: number, w: number, h: number, s: Screen, ed: Workspace['editor'], t: number, now: number): void {
  const img = s.image && picture(s.image)
  if (s.kind === 'look' && img) {
    const k = Math.max(w / img.width, h / img.height)
    g.imageSmoothingEnabled = true
    g.drawImage(img, (img.width - w / k) / 2, 0, w / k, h / k, x, y, w, h)
    g.imageSmoothingEnabled = false
    return
  }
  const web = s.kind === 'web' || s.kind === 'look'
  const term = s.kind === 'run'
  const chat = s.kind === 'talk' || s.kind === 'call'
  const bg = web ? '#f7f8fa' : term ? '#0c0f14' : chat ? '#20242f' : ed[0]
  r(g, x, y, w, h, bg)
  let top = y + 1
  if (web) { r(g, x, y, w, 2, '#c4c9d4'); r(g, x + 1, y, 1, 1, '#e5534b'); r(g, x + 1, y + 3, w - 2, 2, '#7aa7e0'); top = y + 6 }
  else if (s.kind === 'search') { r(g, x, y, w, 2, ed[3]); r(g, x + 1, y + 1, w >> 1, 1, ed[0]); top = y + 3 }
  else if (s.kind === 'write') { r(g, x, y, w, 1, ed[2]); top = y + 2 }
  const rows = Math.max(1, Math.floor((y + h - top) / 2))
  const done = typed(s, now, speed(s))
  const from = topLine(s, rows, done.lines, now)
  for (let i = 0; i < rows; i++) {
    const n = from + i
    if (n >= done.lines) break
    let line = s.lines[n]
    if (n === done.lines - 1 && done.chars < line.length) line = line.slice(0, done.chars)
    const yy = top + i * 2
    if (s.kind === 'write') {
      const sign = line[0]
      if (sign === '-') r(g, x, yy, 1, 1, '#e5534b')
      else if (sign === '+') r(g, x, yy, 1, 1, '#5fd38a')
      tinyLine(g, x + 2, yy, w - 2, line.slice(1), (word) => (sign === '-' ? '#a8605c' : colorOf(word, ed)))
    } else if (term) tinyLine(g, x + 1, yy, w - 2, line, () => (line.startsWith('$') ? '#6cf0a0' : line.startsWith('!') ? '#ff7a6c' : '#c8d0dc'))
    else if (chat) tinyLine(g, x + 1 + (n % 5 === 4 ? 3 : 0), yy, w - 3, line, () => '#d8dee9')
    else if (web) tinyLine(g, x + 1, yy, w - 2, line || (s.lines.length ? '' : 'lorem ipsum'), () => '#8a92a5')
    else tinyLine(g, x + 1, yy, w - 2, line, (word) => (s.kind === 'plan' ? (line.startsWith('[x]') ? ed[2] : line.startsWith('[>]') ? ed[4] : ed[1]) : colorOf(word, ed)))
  }
  if (!s.lines.length && !web) for (let i = 0; i < rows; i++) r(g, x + 1, top + i * 2, 2 + ((i * 7 + Math.floor(t * 3)) % Math.max(3, w - 4)), 1, ed[1])
  if ((s.kind === 'write' || term) && Math.floor(t * 2.4) % 2) {
    const last = s.lines[done.lines - 1] ?? ''
    const cx = Math.min(w - 2, Math.ceil(Math.min(done.chars, last.length) / 2) + 2)
    r(g, x + cx, top + Math.min(rows, done.lines - from) * 2 - 2, 1, 1, '#ffffff')
  }
}

const words = (s: string) => fontText(s.replace(/\t/g, '  '))

/* ---------- Windows up close ---------- */

export type AppId = 'editor' | 'terminal' | 'browser' | 'viewer' | 'notes' | 'chat' | 'payroll' | 'team' | RoleApp | WorkApp
export const APP_NAME: Record<AppId, string> = { editor: 'Editor', terminal: 'Terminal', browser: 'Browser', viewer: 'Pictures', notes: 'Notes', chat: 'Chat', payroll: 'Paybook', team: 'Hallway', ...ROLE_APP_NAME, ...WORK_APP_NAME }
/** The program somebody has something open in. */
export function appOf(s: Screen): AppId {
  switch (s.kind) {
    case 'run': case 'tool': return 'terminal'
    case 'web': return 'browser'
    case 'look': return 'viewer'
    case 'plan': case 'think': case 'idle': return 'notes'
    case 'talk': case 'call': return 'chat'
    default: return 'editor'
  }
}

/** A window, and how far its text has got. */
export interface Win {
  app: AppId
  screen: Screen | null
  /** How many of its first lines they type themselves; the computer writes the rest. */
  human: number
  /** When its text began to appear; Infinity while nobody has seen it yet. */
  start: number
  /** When the computer's answer came. */
  answered: number
  open: boolean
}

const INCOMING = /^(New job|One more thing|From you)$/
/** How many lines of a new screen are typed by hand. */
export function humanLines(s: Screen): number {
  if (s.kind === 'write' || s.kind === 'plan') return s.lines.length
  if (s.kind === 'talk') return INCOMING.test(s.title) ? 0 : s.lines.length
  if (s.kind === 'call') return s.lines.length
  if (s.kind !== 'run' || !s.lines[0]?.startsWith('$')) return 0
  let n = 1
  while (n < 6 && s.lines[n]?.startsWith('  ')) n++
  return n
}

const length = (lines: string[], from: number, to: number): number => { let n = 0; for (let i = from; i < Math.min(to, lines.length); i++) n += lines[i].length + 1; return n }
/** Addresses and searches are typed before anything loads. */
const intro = (s: Screen): number => (s.kind === 'web' || s.kind === 'search' ? Math.min(1100, 250 + s.title.length * 28) : 0)
/** Characters a second. Long texts go faster, so the screen keeps up with the work. */
const pace = (s: Screen, chars: number): number => (s.kind === 'write' ? Math.max(70, chars / 6) : s.kind === 'run' ? Math.max(30, chars / 1.6) : s.kind === 'plan' ? Math.max(60, chars / 3) : Math.max(60, chars / 5))
const ANSWER = 1400

export interface Shown { lines: number; chars: number; /** Characters they've typed so far. */ typed: number; typing: boolean; /** Part of the address or search. */ intro: number }
const ALL: Shown = { lines: Infinity, chars: Infinity, typed: 0, typing: false, intro: 1 }

export function shownOf(w: Win, now: number): Shown {
  const s = w.screen
  if (!s) return ALL
  if (now < w.start) return { lines: 0, chars: 0, typed: 0, typing: false, intro: 0 }
  let ms = now - w.start
  const lead = intro(s)
  if (ms < lead) return { lines: 0, chars: 0, typed: Math.floor((ms / lead) * s.title.length), typing: true, intro: ms / lead }
  ms -= lead
  const own = length(s.lines, 0, w.human)
  const rate = pace(s, own)
  const upTo = (left: number, i: number, end: number): Shown => {
    for (; i < end; i++) {
      if (left < s.lines[i].length + 1) return { lines: i + 1, chars: Math.floor(left), typed: 0, typing: false, intro: 1 }
      left -= s.lines[i].length + 1
    }
    return { lines: end, chars: Infinity, typed: 0, typing: false, intro: 1 }
  }
  if ((ms * rate) / 1000 < own) return { ...upTo((ms * rate) / 1000, 0, w.human), typed: Math.floor((ms * rate) / 1000), typing: true }
  const n = length(s.lines, w.human, s.lines.length)
  if (!n) return ALL
  if (s.kind !== 'run' && s.kind !== 'tool') return ALL
  const since = now - Math.max(w.start + lead + (own / rate) * 1000, w.answered)
  return since >= ANSWER ? ALL : upTo((since / 1000) * Math.max(900, (n / ANSWER) * 1000), w.human, s.lines.length)
}

/** When all of a window's text is there. */
export function endOf(w: Win): number {
  const s = w.screen
  if (!s) return 0
  const own = length(s.lines, 0, w.human)
  const typed = w.start + intro(s) + (own ? (own / pace(s, own)) * 1000 : 0)
  return s.lines.length > w.human ? Math.max(typed, w.answered) + (s.kind === 'run' || s.kind === 'tool' ? ANSWER : 0) : typed
}

/** m:ss */
const clock = (ms: number): string => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }

/** Bars where text will be, for something that's still loading. */
function skeleton(g: G, x: number, y: number, w: number, h: number, t: number, color: string, code: boolean, scroll = 0): void {
  const from = Math.floor(scroll)
  for (let i = 0; i * 7 < h - 3; i++) {
    const n = i + from
    if (n % 6 === 5) continue
    const indent = code ? [0, 8, 8, 16, 8][n % 5] : 0
    g.globalAlpha = 0.28 + 0.22 * Math.sin(t * 4 - i * 0.7)
    let at = x + indent
    for (let k = 0; k < 3; k++) { const len = 9 + ((n * 17 + k * 23) % 26); if (at + len > x + w) break; r(g, at, y + i * 7 + 1, len, 3, color); at += len + 4 }
  }
  g.globalAlpha = 1
}

export interface Around { t: number; now: number; /** The call this window is waiting for. */ waiting: { since: number } | null; editor: Workspace['editor']; thought: string; still: boolean }

/** A program's window with what's in it. */
export function drawWindow(g: G, x: number, y: number, w: number, h: number, win: Win, o: Around): void {
  const { t, now, editor: ed } = o
  const s = win.screen
  const { app } = win
  const light = app === 'browser' || (app === 'notes' && s?.kind !== 'plan')
  const bg = app === 'browser' ? '#f7f8fa' : app === 'notes' && light ? '#fff8dc' : app === 'terminal' ? '#0c0f14' : app === 'chat' ? '#20242f' : app === 'viewer' ? '#1a1c22' : ed[0]
  g.save()
  g.beginPath()
  g.rect(x, y, w, h)
  g.clip()
  r(g, x, y, w, h, bg)
  const bar = app === 'browser' ? '#d3d8e2' : app === 'notes' && light ? '#f0d890' : app === 'terminal' ? '#2a2f3a' : app === 'editor' && isLight(ed[0]) ? '#00000018' : '#ffffff1c'
  r(g, x, y, w, 11, bar)
  for (const [i, c] of [[0, '#5a6070'], [1, '#5a6070'], [2, '#e5534b']] as const) r(g, x + w - 14 + i * 4, y + 4, 3, 3, light && i < 2 ? '#8a90a0' : c)
  const title = !s ? (app === 'notes' ? 'Notes' : app === 'browser' ? 'New tab' : APP_NAME[app]) : app === 'browser' ? s.title.replace(/^https?:\/\/(www\.)?/, '').split(/[/?#]/)[0] : s.title
  drawText(g, fit(words(title), w - 24), x + 4, y + 2, light ? '#4a5265' : app === 'terminal' ? '#b8c0cc' : app === 'editor' || app === 'notes' ? ed[1] : '#d8dee9')
  let top = y + 14
  const bottom = y + h
  const done = shownOf(win, now)
  const loading = !s || (s.lines.length <= win.human && !s.image)
  const dots = '.'.repeat(1 + (Math.floor(t * 2.5) % 3))
  const blink = Math.floor(t * 2.4) % 2 === 0

  if (app === 'viewer') {
    const img = s?.image && picture(s.image)
    if (img) {
      const k = Math.min((w - 4) / img.width, (bottom - top) / img.height)
      g.imageSmoothingEnabled = true
      g.drawImage(img, x + (w - img.width * k) / 2, top - 1, img.width * k, img.height * k)
      g.imageSmoothingEnabled = false
    } else {
      // The picture comes in from the top
      const [iw, ih] = [Math.min(w - 20, 90), bottom - top - 5]
      const x0 = x + ((w - iw) >> 1)
      const k = (t * 0.45) % 1.15
      for (let j = 0; j < ih; j += 4) for (let i = 0; i < iw; i += 4) r(g, x0 + i, top + j, Math.min(4, iw - i), Math.min(4, ih - j), (i + j) % 8 ? '#2c3038' : '#23262d')
      for (let j = 0; j < Math.min(1, k) * ih; j += 2) r(g, x0, top + j, iw, 2, `rgba(${90 + j},${130 + j},${190 - j},0.75)`)
      r(g, x0, top + Math.floor(Math.min(1, k) * ih), iw, 1, '#ffffff')
    }
    g.restore()
    return
  }

  if (app === 'browser') {
    r(g, x + 4, top - 1, w - 8, 10, '#ffffff'); r(g, x + 4, top + 8, w - 8, 1, '#c4c9d4')
    const address = words(s?.title ?? '')
    const text = done.intro < 1 ? address.slice(0, done.typed) : address
    drawText(g, fit(text, w - 16), x + 7, top, '#4a5265')
    if (done.intro < 1 && blink) r(g, x + 8 + Math.min(w - 18, textWidth(text)), top, 1, 7, '#30384a')
    top += 12
    if (loading) {
      if (done.intro >= 1 && s) {
        const k = 1 - Math.exp(-((now - Math.max(win.start, o.waiting?.since ?? 0)) / 4000))
        r(g, x, top - 2, w, 1, '#e0e4ec'); r(g, x, top - 2, Math.ceil(w * Math.min(0.94, k)), 1, '#3f7fe0')
      }
      skeleton(g, x + 6, top + 1, w - 12, bottom - top, t, '#8a94aa', false)
      g.restore()
      return
    }
  }

  if (s?.kind === 'search') {
    r(g, x + 4, top - 2, w - 8, 11, isLight(ed[0]) ? '#ffffff' : '#ffffff20')
    const q = words(s.title.replace(/^Find: /, ''))
    const text = done.intro < 1 ? q.slice(0, Math.floor(done.intro * q.length)) : q
    drawText(g, fit(text, w - 40), x + 8, top, ed[4])
    if (blink && loading) r(g, x + 9 + Math.min(w - 40, textWidth(text)), top, 1, 7, ed[1])
    top += 12
    if (loading) {
      if (done.intro >= 1) { drawText(g, 'Searching' + dots, x + 8, top, ed[3]); skeleton(g, x + 8, top + 11, w - 16, bottom - top - 11, t, ed[1], false, o.still ? 0 : t * 3) }
      g.restore()
      return
    }
  }

  if (app === 'notes' && (!s || s.kind !== 'plan')) {
    // What's on their mind, while there's nothing else to show
    for (let yy = top + 8; yy < bottom; yy += 9) r(g, x + 4, yy, w - 8, 1, '#ecdca8')
    const all = wrapWords(o.thought || 'Thinking' + dots, w - 14)
    const rows = Math.max(1, Math.floor((bottom - top) / 9))
    const from = Math.max(0, Math.min(all.length - rows, o.still ? 0 : Math.floor((t * 0.8) % (all.length + 3))))
    for (let i = 0; i < rows && all[from + i] !== undefined; i++) drawText(g, all[from + i], x + 6, top + i * 9, '#5b4a28')
    if (!o.thought || all.length <= rows) { const last = Math.min(rows, all.length) - 1; if (blink) r(g, x + 8 + textWidth(all[from + last] ?? ''), top + last * 9, 1, 7, '#5b4a28') }
    g.restore()
    return
  }
  if (!s || (app === 'editor' && !s.lines.length)) {
    if (app === 'terminal') { drawText(g, '$', x + 4, top, '#6cf0a0'); if (blink) r(g, x + 12, top, 4, 7, '#c8d0dc') }
    else if (app === 'chat') { drawText(g, 'No new messages', x + 6, top, '#8a93a8'); r(g, x + 4, bottom - 10, w - 8, 8, '#ffffff14'); if (blink) r(g, x + 7, bottom - 9, 1, 6, '#d8dee9') }
    else {
      // A file being opened and looked through
      const roll = o.still ? 0 : t * 2.2
      for (let i = 0; i * 9 < bottom - top; i++) drawText(g, String((Math.floor(roll) + i + 1) % 1000), x + 2, top + i * 9 - 1, 'rgba(140,150,165,0.6)')
      skeleton(g, x + 18, top, w - 24, bottom - top, t, ed[3], true, roll)
    }
    g.restore()
    return
  }

  const typingRow = done.typing || (app === 'terminal' && !!o.waiting)
  const running = app === 'terminal' && !!o.waiting && !done.typing
  const rows = Math.max(1, Math.floor((bottom - top + 1) / 9))
  const total = Math.min(done.lines, s.lines.length)
  const long = s.lines.length - rows
  // Their own text and a terminal stay at the end; anything they read goes by slowly and comes to rest.
  const reads = !win.human && s.kind !== 'run' && s.kind !== 'tool'
  const from = reads ? Math.max(0, Math.min(long, o.still ? 0 : Math.floor(((now - Math.max(win.start, win.answered)) / 1000 - 1) * 1.8))) : Math.max(0, total + (running ? 1 : 0) - rows)
  const numbers = app === 'editor' && s.kind !== 'search'
  const gutter = numbers ? (s.kind === 'write' ? 13 : 16) : 5
  const room = w - gutter - 3
  for (let i = 0; i < rows; i++) {
    const n = from + i
    if (n >= total) break
    let line = s.lines[n]
    const cut = n === total - 1 && done.chars < line.length
    if (cut) line = line.slice(0, done.chars)
    const yy = top + i * 9
    let end = 0
    if (s.kind === 'write') {
      const sign = line[0]
      const dark = !isLight(ed[0])
      if (sign === '-') r(g, x, yy - 1, w, 9, 'rgba(229,83,75,0.22)')
      if (sign === '+') r(g, x, yy - 1, w, 9, 'rgba(76,183,130,0.18)')
      drawText(g, sign === '-' || sign === '+' ? sign : '', x + 4, yy, sign === '-' ? (dark ? '#ff8a80' : '#b0302a') : dark ? '#7fe0a8' : '#2a7a4a')
      end = code(g, x + gutter, yy, room, line.slice(1), ed)
    } else if (numbers) {
      drawText(g, String((n + 1) % 1000), x + 2, yy, 'rgba(140,150,165,0.75)')
      end = code(g, x + gutter, yy, room, line, ed)
    } else {
      const text = fit(words(line), room)
      drawText(g, text, x + gutter, yy, app === 'terminal' ? (line.startsWith('$') ? '#6cf0a0' : line.startsWith('!') ? '#ff8a7c' : '#c8d0dc') : app === 'browser' ? (n === 0 ? '#1f2a44' : '#5b6478') : app === 'chat' ? (n === 0 ? '#ffffff' : '#c8d0e0') : s.kind === 'plan' ? (line.startsWith('[x]') ? ed[2] : line.startsWith('[>]') ? ed[4] : ed[1]) : ed[1])
      end = x + gutter + textWidth(text)
    }
    if (n === total - 1 && typingRow && !running && blink) r(g, Math.min(x + w - 4, end + 1), yy, 1, 7, light || isLight(bg) ? '#30384a' : '#ffffff')
  }
  const next = top + (total - from) * 9
  if (running && next < bottom - 5) {
    const spin = ['-', '\\', '|', '/'][Math.floor(t * 7) % 4]
    drawText(g, spin, x + gutter, next, '#f0c75e')
    drawText(g, clock(now - o.waiting!.since), x + gutter + 9, next, '#8a93a5')
    if (blink) r(g, x + gutter + 32, next, 4, 7, '#c8d0dc')
  } else if (app === 'terminal' && !done.typing && done === ALL && next < bottom - 5) { drawText(g, '$', x + gutter, next, '#6cf0a0'); if (blink) r(g, x + gutter + 8, next, 4, 7, '#c8d0dc') }
  if (app === 'chat' && o.waiting && !done.typing) { r(g, x, bottom - 11, w, 11, '#262b38'); drawText(g, fit('Waiting for an answer' + dots, w - 8), x + 5, bottom - 9, '#8fb8e8') }
  g.restore()
}

const isLight = (hex: string): boolean => { const n = parseInt(hex.slice(1, 7), 16); return ((n >> 16) * 3 + ((n >> 8) & 255) * 6 + (n & 255)) / 10 > 140 }
let wrapped: { key: string; lines: string[] } = { key: '', lines: [] }
function wrapWords(s: string, w: number): string[] {
  const key = `${w} ${s}`
  if (wrapped.key !== key) wrapped = { key, lines: wrap(words(s.replace(/[*_`#]/g, '').replace(/\s+/g, ' ')), w, 60) }
  return wrapped.lines
}

/** Code with its colours, cut to `room`. Returns where it ends. */
function code(g: G, x: number, y: number, room: number, line: string, ed: Workspace['editor']): number {
  const clean = words(line.replace(/^( +)/, (m) => m.slice(0, 16)))
  const end = x + room
  // The font has no fixed width, so go word by word.
  let cx = x + Math.min(24, (line.match(/^ */)?.[0].length ?? 0) * 2)
  for (const part of clean.trim().split(' ')) {
    if (cx >= end - 6) return cx
    const s = fit(part, end - cx)
    drawText(g, s, cx, y, /^(\/\/|--|#)(?![\w-])/.test(clean.trim()) ? (isLight(ed[0]) ? '#6b7568' : 'rgba(150,160,150,0.8)') : colorOf(part, ed))
    cx += textWidth(s) + 4
  }
  return cx - 4
}

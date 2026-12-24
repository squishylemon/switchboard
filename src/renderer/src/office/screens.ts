/** What's on a monitor: code being typed, a terminal, a page, a picture… drawn small in the office and readable in the desk cam. */
import type { Screen, Workspace } from '../../../shared/office'
import { drawText, fit, fontText, textWidth } from '../room/font'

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

/** Dark, a wallpaper with a drifting shape, or what they're working on. */
export function drawScreen(g: G, x: number, y: number, w: number, h: number, s: Screen | null, look: Look, state: 'off' | 'rest' | 'on', t: number, now: number, big: boolean): void {
  const ed = look.editor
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
    const k = big ? 14 : 4
    const bx = Math.abs(((t * (big ? 22 : 5)) % ((w - k) * 2)) - (w - k))
    const by = Math.abs(((t * (big ? 15 : 3.4) + 3) % ((h - k) * 2)) - (h - k))
    r(g, x + Math.floor(bx), y + Math.floor(by), k, k, look.colors[2])
    r(g, x + Math.floor(bx) + 1, y + Math.floor(by) + 1, k - 2, k - 2, look.colors[1])
  } else if (big) drawBig(g, x, y, w, h, s, ed, t, now)
  else drawTiny(g, x, y, w, h, s, ed, t, now)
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

function drawBig(g: G, x: number, y: number, w: number, h: number, s: Screen, ed: Workspace['editor'], t: number, now: number): void {
  const web = s.kind === 'web' || s.kind === 'look'
  const term = s.kind === 'run'
  const chat = s.kind === 'talk' || s.kind === 'call'
  const bg = web ? '#f7f8fa' : term ? '#0c0f14' : chat ? '#20242f' : ed[0]
  r(g, x, y, w, h, bg)
  // Title bar
  const bar = web ? '#d3d8e2' : term ? '#2a2f3a' : 'rgba(255,255,255,0.09)'
  r(g, x, y, w, 11, bar)
  for (const [i, c] of [[0, '#e5534b'], [1, '#e0b23c'], [2, '#4cb782']] as const) r(g, x + 3 + i * 4, y + 4, 3, 3, c)
  drawText(g, fit(words(s.title), w - 22), x + 18, y + 2, web ? '#4a5265' : term ? '#b8c0cc' : ed[1])
  let top = y + 14
  const img = s.image && picture(s.image)
  if (s.kind === 'look' && img) {
    const k = Math.min((w - 4) / img.width, (y + h - top) / img.height)
    g.imageSmoothingEnabled = true
    g.drawImage(img, x + (w - img.width * k) / 2, top, img.width * k, img.height * k)
    g.imageSmoothingEnabled = false
    return
  }
  if (web) { r(g, x + 4, top, w - 8, 9, '#7aa7e0'); r(g, x + 8, top + 3, Math.min(60, w - 20), 3, '#ffffff'); top += 12 }
  const rows = Math.max(1, Math.floor((y + h - top) / 9))
  const done = typed(s, now, speed(s))
  const from = topLine(s, rows, done.lines, now)
  const gutter = s.kind === 'write' || s.kind === 'read' ? 14 : 4
  for (let i = 0; i < rows; i++) {
    const n = from + i
    if (n >= done.lines) break
    let line = s.lines[n]
    const typing = n === done.lines - 1 && done.chars < line.length
    if (typing) line = line.slice(0, done.chars)
    const yy = top + i * 9
    const room = w - gutter - 3
    if (s.kind === 'write') {
      const sign = line[0]
      if (sign === '-') r(g, x, yy - 1, w, 9, 'rgba(229,83,75,0.22)')
      if (sign === '+') r(g, x, yy - 1, w, 9, 'rgba(76,183,130,0.16)')
      drawText(g, sign === '-' || sign === '+' ? sign : '', x + 4, yy, sign === '-' ? '#ff8a80' : '#7fe0a8')
      code(g, x + gutter, yy, room, line.slice(1), ed)
    } else if (s.kind === 'read') {
      drawText(g, String((n + 1) % 100), x + 2, yy, 'rgba(140,150,165,0.7)')
      code(g, x + gutter, yy, room, line, ed)
    } else drawText(g, fit(words(line), room), x + gutter, yy, term ? (line.startsWith('$') ? '#6cf0a0' : line.startsWith('!') ? '#ff8a7c' : '#c8d0dc') : web ? '#5b6478' : chat ? '#d8dee9' : s.kind === 'plan' ? (line.startsWith('[x]') ? ed[2] : line.startsWith('[>]') ? ed[4] : ed[1]) : ed[1])
    if (typing && Math.floor(t * 2.6) % 2) r(g, x + gutter + 1, yy + 8, 4, 1, '#ffffff')
  }
}

/** Code with its colours, cut to `room`. */
function code(g: G, x: number, y: number, room: number, line: string, ed: Workspace['editor']): void {
  const clean = words(line.replace(/^( +)/, (m) => m.slice(0, 16)))
  const end = x + room
  // The font has no fixed width, so go word by word.
  let cx = x + Math.min(24, (line.match(/^ */)?.[0].length ?? 0) * 2)
  for (const part of clean.trim().split(' ')) {
    if (cx >= end - 6) return
    const s = fit(part, end - cx)
    drawText(g, s, cx, y, /^(\/\/|--|#)/.test(clean.trim()) ? 'rgba(150,160,150,0.8)' : colorOf(part, ed))
    cx += textWidth(s) + 4
  }
}

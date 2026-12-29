/**
 * What the Marketer and the Support specialist have on their monitors, and the thing on their desk that gives them away.
 *
 * Nothing real gets onto these screens. What people wrote to the project comes through the Support specialist's calls, and
 * drafts through the Marketer's, so `disguise` keeps only which tool was used: every word is a bar and every face a dot.
 * A screen from here has a `view`; its lines are made up, as long as words are, so that desktop.ts can type them.
 */
import type { Live, Screen, Workspace } from '../../../shared/office'
import type { Px } from '../room/art'
import { drawText } from '../room/font'
import { roleOf } from './lockscreens'
import type { Shown } from './screens'

type G = CanvasRenderingContext2D
export type OutreachRole = 'marketing' | 'support'
export type View = 'post' | 'channels' | 'drafts' | 'video' | 'thumb' | 'files' | 'inbox' | 'message' | 'reply' | 'issues' | 'report' | 'brief' | 'comments' | 'chat'
export interface RoleScreen extends Screen { view: View; seed: number }

const F = Math.floor
/** A number from a text. It can't be turned back into the text. */
function hash(s: string, h = 2166136261): number {
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  h = Math.imul(h ^ (h >>> 15), 2246822519)
  return (h ^ (h >>> 13)) >>> 0
}
/** One of many numbers that belong to a seed. */
const at = (seed: number, i: number): number => hash(String(i), seed)

/** Which of the two somebody is; null for everybody else. */
export function outreachOf(ws: Workspace): OutreachRole | null {
  const r = roleOf(ws)
  return r === 'marketing' || r === 'support' ? r : null
}

/* ---------- From real work to made-up shapes ---------- */

/** Lines of words without letters. An empty one ends a paragraph. */
function scrawl(seed: number, lines: number, room: number): string[] {
  return Array.from({ length: lines }, (_, n) => {
    if (n % 4 === 3 && n < lines - 1) return ''
    let s = ''
    const end = n % 4 === 2 || n === lines - 1 ? room * (0.4 + (at(seed, n) % 40) / 100) : room
    for (let i = 0; s.length < end - 3; i++) s += (s ? ' ' : '') + 'x'.repeat(Math.min(2 + (at(seed, n * 31 + i) % 8), Math.max(2, F(end - s.length - 1))))
    return s
  })
}

const VIDEO = /\.(mp4|mov|webm|mkv|avi|gif|wav|mp3)$/i
const PICTURE = /\.(png|jpe?g|webp|svg|bmp)$/i
/** Which of the views a real screen stands for. Only the name of the tool, the kind of a draft and the ending of a file count. */
function viewOf(role: OutreachRole, s: Screen): View {
  if (s.kind === 'talk') return 'brief'
  const tool = /: (\w+)$/.exec(s.title)?.[1] ?? ''
  if (role === 'support') return tool === 'message' || tool === 'reply' ? tool : tool === 'post' ? 'reply' : tool === 'report' ? 'report' : 'inbox'
  if (tool === 'draft') return s.lines.some((l) => l === 'kind: video') ? 'video' : 'post'
  if (tool === 'channels' || tool === 'drafts') return tool
  if (s.kind === 'look' || PICTURE.test(s.title)) return 'thumb'
  if (VIDEO.test(s.title)) return 'video'
  return s.kind === 'read' || s.kind === 'search' ? 'files' : 'post'
}
/** Typed by hand; the rest is read or clicked. */
const TYPED: Partial<Record<View, [lines: number, room: number]>> = { post: [7, 26], reply: [6, 30], report: [4, 30] }
const make = (view: View, seed: number, when: number): RoleScreen => {
  const [n, room] = TYPED[view] ?? [0, 0]
  return { kind: TYPED[view] ? 'write' : 'read', title: view, lines: scrawl(seed, n, room), image: null, at: when, view, seed }
}

/** What else they have open, for more monitors than they have work on. */
const ASIDE: Record<OutreachRole, RoleScreen[]> = {
  marketing: (['video', 'comments', 'thumb', 'channels'] as const).map((v, i) => make(v, 40 + i, 0)),
  support: (['chat', 'issues', 'inbox', 'message'] as const).map((v, i) => make(v, 50 + i, 0))
}
const made = new WeakMap<Screen, RoleScreen>()
/** Their screens, newest first, with nothing real left in them. Always at least three. `now` moves on what they only have open, every two minutes. */
export function disguised(role: OutreachRole, screens: readonly Screen[], now = 0): RoleScreen[] {
  const out: RoleScreen[] = []
  screens.forEach((s, i) => {
    let d = made.get(s)
    // What's in a call never gets here, so its time makes the difference: it stays the same until the next one.
    if (!d) { const view = viewOf(role, s); made.set(s, (d = make(view, hash(view + s.at), s.at))) }
    if (!out.some((o) => o.view === d.view) && (!i || d.view !== 'brief')) out.push(d)
  })
  const aside = ASIDE[role]
  const turn = calm.matches ? 0 : F(now / 120_000)
  for (const d of aside.map((_, i) => aside[(i + turn) % aside.length])) if (!out.some((o) => o.view === d.view || (o.view === 'report' && d.view === 'issues'))) out.push(d)
  return out
}
/** Everything their computer and their page know. What they think could quote somebody, so that's scribbles, too. */
export const disguise = (role: OutreachRole, l: Live, now = 0): Live => ({ ...l, screens: disguised(role, l.screens, now), thought: l.thought && scrawl(l.thoughtAt % 1e6, 1, 60 + (l.thought.length % 200))[0] })

/* ---------- Programs ---------- */

export type RoleApp = 'post' | 'studio' | 'pictures' | 'inbox' | 'issues'
export const ROLE_APPS: Record<OutreachRole, RoleApp[]> = { marketing: ['post', 'studio', 'pictures'], support: ['inbox', 'issues'] }
export const ROLE_APP_NAME: Record<RoleApp, string> = { post: 'Posts', studio: 'Video', pictures: 'Pictures', inbox: 'Inbox', issues: 'Issues' }
const APP: Record<View, RoleApp> = { post: 'post', channels: 'post', drafts: 'post', brief: 'post', video: 'studio', thumb: 'pictures', files: 'pictures', inbox: 'inbox', message: 'inbox', reply: 'inbox', issues: 'issues', report: 'issues', comments: 'studio', chat: 'inbox' }
export const roleApp = (s: RoleScreen, role: OutreachRole | null): RoleApp => (s.view === 'brief' && role === 'support' ? 'inbox' : APP[s.view])
export const isRoleScreen = (s: Screen | null | undefined): s is RoleScreen => !!s && 'view' in s
export const ROLE_ICON: Record<RoleApp, [string[], Record<string, string>]> = {
  post: [['....cc.', '..cccc.', 'ccccwc.', 'cccwwcc', 'ccccwc.', '..cccc.', '.dd.cc.'], { c: '#ff6f61', w: '#ffffff', d: '#b23e3a' }],
  studio: [['kwkwkwk', 'wkwkwkw', 'ppppppp', 'ppwpppp', 'ppwwppp', 'ppwpppp', 'ppppppp'], { k: '#2a2440', w: '#ffffff', p: '#8f5ae0' }],
  pictures: [['wwwwwww', 'wssssyw', 'wssssyw', 'wsgsssw', 'wgggsgw', 'wgggggw', 'wwwwwww'], { w: '#ffffff', s: '#8fc8f0', y: '#ffd75a', g: '#4f9a58' }],
  inbox: [['ttttttt', 'twtttwt', 'ttwtwtt', 'tttwttt', 'ttttttt', 'ttttttt', 'ttttttt'], { t: '#1fa39a', w: '#ffffff' }],
  issues: [['.ggggg.', 'gg...gg', 'g.....g', 'g..g..g', 'g.....g', 'gg...gg', '.ggggg.'], { g: '#4cc26a' }]
}

/* ---------- Colours and shapes ---------- */

/** The Marketer's programs are coral, those of Support teal, both light: nobody who writes code has screens like these. */
const M = { bg: '#fff7f4', bar: '#ff6f61', dark: '#c84a42', soft: '#ffd9d0', ink: '#6b5560', dim: '#cdbcc0' }
const S = { bg: '#f3fbfa', bar: '#1fa39a', dark: '#14746e', soft: '#c9ece8', ink: '#4a6268', dim: '#b4c6c8' }
const FACES = ['#e58a5a', '#7a6ad8', '#3f8fd0', '#d85a8a', '#5aa85a', '#e0b23c', '#4a9aa0']
const LABELS = ['#e5534b', '#8f5ae0', '#3f8fe0', '#e0a030']
const CHANNEL = ['#5a6ae0', '#e0503c', '#2f9fd8', '#e0863c', '#3a3f4c', '#4cb782', '#c04aa0', '#e0b23c', '#7a5aa8']
const face = (seed: number, i: number): string => FACES[at(seed, i) % FACES.length]

/** A little landscape: what the post, the video and the thumbnail are all about. */
function photo(px: Px, x: number, y: number, w: number, h: number, seed: number, move = 0): void {
  const [sky, low, sun, hill, near] = [['#ff9a7a', '#ffc98a', '#fff2b0', '#8a4a80', '#4a2f5c'], ['#6ab8e8', '#b4e0f4', '#fff6c0', '#4f9a68', '#2f6a50'], ['#5a4a98', '#a86ab0', '#ffd0a0', '#3a2f6a', '#241f48']][seed % 3]
  px(x, y, w, h, sky)
  px(x, y + F(h * 0.4), w, h - F(h * 0.4), low)
  const r = Math.max(1, F(h / 7))
  px(x + F(w * 0.68) - r, y + F(h * 0.18), r * 2 + (r > 1 ? 1 : 0), r * 2, sun)
  for (let i = 0; i < w; i++) {
    const a = F(h * (0.62 + 0.14 * Math.sin((i / w) * 5 + seed + move)))
    const b = F(h * (0.8 + 0.1 * Math.sin((i / w) * 8 + seed * 2 + move * 2)))
    px(x + i, y + a, 1, h - a, hill)
    if (b < h) px(x + i, y + b, 1, h - b, near)
  }
}
/** Words as bars: `k` pixels a letter. Returns where they end. */
function bars(px: Px, x: number, y: number, line: string, c: string, k = 2, h = 3, room = 999): number {
  let end = x
  for (const m of line.matchAll(/x+/g)) {
    const a = m.index * k
    if (a >= room) break
    const w = Math.min(m[0].length * k - (k > 1 ? 1 : 0), room - a)
    px(x + a, y, Math.max(1, w), h, c)
    end = x + a + w
  }
  return end
}
/** A bar of about this part of the room, always the same for a seed. */
const some = (seed: number, i: number, room: number, from = 0.4): number => Math.max(2, F(room * (from + (1 - from) * ((at(seed, i) % 100) / 100))))
const triangle = (px: Px, x: number, y: number, s: number, c: string): void => { for (let i = 0; i < s; i++) px(x + i, y + F(i / 2), 1, s - 2 * F(i / 2), c) }

/* ---------- In the office ---------- */

const calm = window.matchMedia('(prefers-reduced-motion: reduce)')
/** Seconds a post or a reply takes to appear on a small screen. */
const WRITE = 9

/** A monitor in the office, about 20 by 13 pixels. */
export function drawTinyRole(g: G, x: number, y: number, w: number, h: number, role: OutreachRole, s: RoleScreen, t: number, now: number): void {
  // Nobody can see where a thing began when it stands still, so it's finished.
  const still = calm.matches
  if (still) t = 0
  const px: Px = (a, b, c, d, e) => { g.fillStyle = e; g.fillRect(x + a, y + b, c, d) }
  g.save()
  g.beginPath()
  g.rect(x, y, w, h)
  g.clip()
  const { seed } = s
  const age = still ? 1e6 : Math.max(0, (now - s.at) / 1000)
  const written = Math.min(1, age / WRITE)
  const blink = still || F(t * 2.4) % 2 === 0
  const ui = role === 'marketing' ? M : S
  /** Bars that are being typed, in rows two pixels apart. */
  const typing = (tx: number, ty: number, tw: number, rows: number, c: string) => {
    const total = rows * tw
    let left = total * written
    for (let i = 0; i < rows; i++) {
      const len = i === rows - 1 ? F(tw * 0.6) : tw - (at(seed, i) % 3)
      const n = Math.min(len, Math.ceil(left))
      if (n > 0) px(tx, ty + i * 2, n, 1, c)
      left -= tw
      if (left <= 0 || i === rows - 1) { if (written < 1 && blink) px(tx + Math.min(tw - 1, Math.max(0, n)), ty + i * 2, 1, 1, ui.dark); break }
    }
  }
  const tall = h > w
  switch (s.view) {
    case 'post': {
      px(0, 0, w, h, M.bg); px(0, 0, w, 2, M.bar); px(1, 0, 1, 1, '#ffffff')
      // The picture beside the text, or above it on a narrow screen
      const [pw, ph] = tall ? [w - 2, 6] : [Math.max(5, F(w * 0.4)), h - 4]
      photo((a, b, c, d, e) => px(a, b, c, d, e), 1, 3, pw, ph, seed)
      if (tall) typing(1, 10, w - 2, F((h - 13) / 2), M.ink)
      else { typing(pw + 2, 3, w - pw - 3, Math.max(2, F((h - 7) / 2)), M.ink) }
      px(w - 6, h - 3, 5, 2, written < 1 ? M.soft : M.bar)
      break
    }
    case 'channels': {
      px(0, 0, w, h, M.bg); px(0, 0, w, 2, M.bar)
      const n = F((w - 1) / 5)
      const on = F(t * 0.8) % (n * 2)
      for (let j = 0; j * 5 + 7 <= h + 1; j++) for (let i = 0; i < n; i++) { const k = j * n + i; px(1 + i * 5, 3 + j * 5, 4, 4, CHANNEL[(k + seed) % CHANNEL.length]); px(2 + i * 5, 4 + j * 5, 2, 1, '#ffffff'); if (k === on && !still) px(1 + i * 5, 7 + j * 5, 4, 1, M.dark) }
      break
    }
    case 'drafts': {
      px(0, 0, w, h, M.bg); px(0, 0, w, 2, M.bar)
      for (let i = 0; 3 + i * 3 < h; i++) { px(1, 3 + i * 3, 2, 2, CHANNEL[at(seed, i) % CHANNEL.length]); px(4, 3 + i * 3, some(seed, i, w - 8), 1, M.ink); px(w - 2, 3 + i * 3, 1, 2, i % 3 ? '#4cb782' : '#e0a030') }
      break
    }
    case 'video': {
      px(0, 0, w, h, '#221c33')
      const th = Math.min(7, Math.max(4, F(h * 0.42)))
      const [vw, vh] = [Math.min(w - 4, F((h - th - 1) * 1.8)), h - th - 1]
      const vx = F((w - vw) / 2)
      photo(px, vx, 0, vw, vh, seed, still ? 0 : t * 0.25)
      triangle(px, vx + F(vw / 2) - 1, F(vh / 2) - 1, 3, '#ffffff')
      px(0, vh + 1, w, th, '#37304f')
      for (let j = 0; j * 2 + 1 < th; j++) for (let i = 0, a = 0; a < w; i++) { const len = 3 + (at(seed, j * 9 + i) % 5); px(a, vh + 1 + j * 2, Math.min(len, w - a), 1, [['#8f5ae0', '#b48af4'], ['#3fb8a0', '#2a8a78'], ['#f0a03c', '#ffc36a']][j % 3][i % 2]); a += len + 1 }
      px(still ? F(w * 0.4) : F((t * 1.6) % w), vh, 1, th + 1, '#ff5a5a')
      break
    }
    case 'thumb': {
      px(0, 0, w, h, '#3a3448')
      px(0, 0, 2, h, '#544c66'); for (let i = 1; i < h; i += 2) px(0, i, 1, 1, i === 3 ? '#ff6f61' : '#a79fc0')
      photo(px, 3, 1, w - 4, h - 2, seed)
      // Two fat lines of a title, and somebody pulls at them
      const [bw, up] = [F((w - 5) * 0.62), still ? 0 : F(t * 0.7) % 2]
      px(4, h - 6 - up, bw + 2, 4, '#30243c'); px(5, h - 5 - up, bw, 1, '#ffe14a'); px(5, h - 3 - up, F(bw * 0.6), 1, '#ffffff')
      break
    }
    case 'files': {
      px(0, 0, w, h, M.bg); px(0, 0, w, 2, M.bar)
      const roll = still ? 0 : F(age * 0.7)
      const n = Math.max(2, F((w - 1) / 6))
      const cw = F((w - 1) / n) - 1
      for (let j = 0; 3 + j * 5 < h; j++) for (let i = 0; i < n; i++) { const k = (j + roll) * n + i; photo(px, 1 + i * (cw + 1), 3 + j * 5, cw, 4, at(seed, k)) }
      break
    }
    case 'inbox': {
      px(0, 0, w, h, S.bg); px(0, 0, w, 2, S.bar); px(1, 0, 3, 1, '#ffffff')
      const rows = Math.ceil((h - 3) / 3)
      const on = still ? 0 : F(t * 0.7) % Math.max(1, Math.min(rows, 4))
      for (let i = 0; i < rows; i++) { const yy = 3 + i * 3; if (i === on) px(0, yy - 1, w, 3, S.soft); px(1, yy, 2, 2, face(seed, i)); px(4, yy, some(seed, i, w - 8), 1, S.ink); if (i < 3) px(w - 2, yy, 1, 1, '#3f7fe0') }
      break
    }
    case 'message':
    case 'reply': {
      px(0, 0, w, h, S.bg); px(0, 0, w, 2, S.bar)
      const answer = s.view === 'reply'
      const bh = answer ? Math.max(3, F((h - 4) * 0.34)) : h - 5
      const bw = F(w * (answer ? 0.62 : 0.8))
      px(1, 3, 2, 2, face(seed, 1)); px(4, 3, bw - 2, bh, '#ffffff'); px(4, 3 + bh, bw - 2, 1, S.dim)
      for (let i = 0; i * 2 + 1 < bh; i++) px(5, 4 + i * 2, some(seed, i, bw - 5, 0.5), 1, S.ink)
      if (answer) {
        const [rx, ry] = [3, 5 + bh]
        px(rx, ry, w - rx - 1, h - ry - 1, S.bar); px(w - 2, h - 1, 1, 1, S.bar)
        typing(rx + 1, ry + 1, w - rx - 4, Math.max(1, F((h - ry - 2) / 2)), '#ffffff')
      } else if (!still && F(t * 1.5) % 4) for (let i = 0; i < F(t * 1.5) % 4; i++) px(w - 6 + i * 2, h - 1, 1, 1, S.dark)
      break
    }
    case 'comments': {
      // The video on top, and what people say about it
      px(0, 0, w, h, M.bg)
      const vh = Math.max(4, F(h * (tall ? 0.34 : 0.42)))
      px(0, 0, w, vh, '#221c33'); const vw = Math.min(w, F(vh * 1.8)); photo(px, F((w - vw) / 2), 0, vw, vh, seed, t * 0.25); triangle(px, F(w / 2) - 1, F(vh / 2) - 1, 3, '#ffffff')
      px(0, vh, F(w * (still ? 0.4 : (t * 0.02) % 1)), 1, M.bar)
      const from = still ? 0 : F(t / 4)
      for (let i = 0; vh + 2 + i * 3 < h; i++) { const yy = vh + 2 + i * 3; px(1, yy, 2, 2, face(seed, i + from)); px(4, yy, some(seed, i + from, w - 6), 1, M.ink); if (at(seed, i + from) % 3 === 0) px(w - 2, yy, 1, 1, M.bar) }
      break
    }
    case 'chat': {
      px(0, 0, w, h, S.bg); px(0, 0, w, 2, S.bar)
      const rows = Math.ceil((h - 3) / 4)
      const from = still ? 0 : F(t / 4)
      for (let i = 0; i < rows; i++) { const n = i + from; const yy = 3 + i * 4; const own = n % 3 === 2; const bw = some(seed, n, w - 7, 0.5); if (!own) px(1, yy, 2, 2, face(seed, n)); px(own ? w - bw - 1 : 4, yy, bw, 3, own ? S.bar : '#ffffff'); px((own ? w - bw : 5), yy + 1, Math.max(1, bw - 3), 1, own ? '#ffffff' : S.ink) }
      break
    }
    case 'issues':
    case 'report': {
      px(0, 0, w, h, '#ffffff'); px(0, 0, w, 2, '#30363f'); px(1, 0, 2, 1, '#4cc26a')
      let from = 3
      if (s.view === 'report') { px(0, 2, w, 5, '#e9f8ed'); px(1, 3, 2, 2, '#4cc26a'); typing(4, 3, w - 6, 2, '#30363f'); from = 8 }
      for (let i = 0; from + i * 3 < h; i++) { const yy = from + i * 3; px(1, yy, 1, 2, i % 3 === 2 ? '#8f5ae0' : '#4cc26a'); px(3, yy, some(seed, i, w - 9), 1, '#5b6470'); px(w - 4, yy, 3, 1, LABELS[at(seed, i) % LABELS.length]) }
      break
    }
    default: {
      px(0, 0, w, h, '#ffe9a8'); px(0, 0, w, 2, '#f0c75e')
      for (let i = 0; 3 + i * 2 < h - 1; i++) px(2, 3 + i * 2, some(seed, i, w - 4, 0.5), 1, '#9a7a30')
    }
  }
  px(0, 0, w, 1, 'rgba(255,255,255,0.12)')
  g.restore()
}

/* ---------- Up close ---------- */

export interface RoleWin { app: RoleApp; screen: RoleScreen | null; shown: Shown; /** For how long they've had it open, in ms. */ age: number; waiting: boolean; t: number; still: boolean }

const HEAD: Record<View, string> = { post: 'New post', channels: 'Channels', drafts: 'Drafts', video: 'Video', thumb: 'Thumbnail', files: 'Files', inbox: 'Inbox', message: 'Inbox', reply: 'Reply', issues: 'Issues', report: 'New issue', brief: 'New job', comments: 'Comments', chat: 'Questions' }

/** A program's window, at least 70 by 30 pixels. The only words are those of the program. */
export function drawRoleWindow(g: G, x: number, y: number, w: number, h: number, win: RoleWin): void {
  const { screen: s, t, still, shown } = win
  const support = win.app === 'inbox' || win.app === 'issues'
  const ui = support ? S : M
  const dark = win.app === 'studio' || win.app === 'pictures'
  g.save()
  g.beginPath()
  g.rect(x, y, w, h)
  g.clip()
  g.translate(x, y)
  const px: Px = (a, b, c, d, e) => { g.fillStyle = e; g.fillRect(Math.round(a), Math.round(b), Math.round(c), Math.round(d)) }
  const head = win.app === 'issues' ? '#30363f' : dark ? '#4a4068' : ui.bar
  px(0, 0, w, h, dark ? '#221c33' : win.app === 'issues' ? '#ffffff' : ui.bg)
  px(0, 0, w, 11, head)
  for (const [i, c] of [[0, '#ffffff88'], [1, '#ffffff88'], [2, '#ffffff']] as const) px(w - 14 + i * 4, 4, 3, 3, c)
  drawText(g, s ? HEAD[s.view] : ROLE_APP_NAME[win.app], 4, 2, '#ffffff')
  const top = 13
  const H = h - top
  // One of two monitors on top of each other: only the main thing
  const low = H < 32
  // Something is on its way to the others or back
  if (win.waiting) { px(0, 11, w, 1, '#00000022'); const k = still ? 0.6 : (t * 0.6) % 1; px(F(w * k * 0.8), 11, F(w * 0.2), 1, '#ffe14a') }
  if (!s) { for (let i = 0; i * 7 < H - 4; i++) px(6, top + 2 + i * 7, some(7, i, w - 14, 0.3), 3, dark ? '#443a60' : ui.soft); g.restore(); return }
  const { seed } = s
  const blink = still || F(t * 2.4) % 2 === 0
  const button = (bx: number, by: number, bw: number, label: string, c: string) => { px(bx, by, bw, 10, c); px(bx, by + 9, bw, 1, '#00000030'); drawText(g, label, bx + 4, by + 1, '#ffffff') }
  /** What has been typed so far, following the last line. */
  const typing = (tx: number, ty: number, tw: number, th: number, c: string) => {
    const rows = Math.max(1, F(th / 6))
    const total = Math.min(shown.lines, s.lines.length)
    const from = Math.max(0, total - rows)
    for (let i = from; i < total; i++) {
      const line = i === total - 1 && shown.chars < s.lines[i].length ? s.lines[i].slice(0, shown.chars) : s.lines[i]
      const end = bars(px, tx, ty + (i - from) * 6, line, c, 2, 3, tw)
      if (i === total - 1 && shown.lines < Infinity && blink) px(end + 1, ty + (i - from) * 6 - 1, 1, 5, ui.dark)
    }
  }
  const ready = shown.lines === Infinity || shown.lines > s.lines.length
  switch (s.view) {
    case 'comments': {
      // The video, with its likes, and the comments under it or beside it
      px(0, 11, w, h, M.bg)
      const side = w > 100
      const vw = side ? F(w * 0.46) : F(Math.min(w - 8, H * 0.62))
      const vh = Math.min(F(vw * 0.6), low ? H - 7 : 60)
      const vx = side ? 4 : F((w - vw) / 2)
      px(vx - 1, top - 1, vw + 2, vh + 2, '#221c33'); photo(px, vx, top, vw, vh, seed, t * 0.25); triangle(px, vx + F(vw / 2) - 3, top + F(vh / 2) - 4, 8, '#ffffff')
      px(vx, top + vh - 2, vw, 2, '#00000055'); px(vx, top + vh - 2, F(vw * (still ? 0.4 : (t * 0.02) % 1)), 2, M.bar)
      if (side && !low) {
        px(vx, top + vh + 4, F(vw * 0.8), 3, M.ink); px(vx, top + vh + 9, F(vw * 0.5), 2, M.dim)
        if (top + vh + 22 < h) for (let i = 0; i < 3; i++) { px(vx + i * 19, top + vh + 15, 16, 7, M.soft); px(vx + 2 + i * 19, top + vh + 17, 3, 3, i ? M.dim : M.bar); px(vx + 7 + i * 19, top + vh + 18, 7, 1, M.ink) }
      }
      const cx = side ? vx + vw + 6 : 4
      let y = side ? top : top + vh + 4
      const cw = w - cx - 4
      // A new one comes up every few seconds
      const from = still ? 0 : F(win.age / 5000)
      for (let i = from; y + 9 < h + 4; i++) {
        const long = at(seed, i) % 2
        px(cx, y, 6, 6, face(seed, i)); px(cx + 9, y, some(seed, i, F(cw * 0.4)), 2, M.dark)
        for (let q = 0; q <= long; q++) bars(px, cx + 9, y + 4 + q * 4, scrawl(at(seed, i + q * 50), 1, 40)[0], M.ink, 2, 2, q ? F((cw - 9) * 0.6) : cw - 13)
        if (at(seed, i) % 3 === 0) px(w - 6, y, 3, 3, M.bar)
        y += 11 + long * 4
      }
      break
    }
    case 'chat': {
      // Questions and answers in bubbles, the newest at the bottom
      const list = w > 118 ? 30 : 0
      if (list) { px(0, 11, list, h, '#e2f3f1'); for (let i = 0; i * 10 + 8 < H; i++) { if (i === 0) px(0, top - 2, list, 10, S.soft); px(3, top + i * 10, 6, 6, face(seed, i + 20)); px(12, top + 1 + i * 10, some(seed, i + 20, 14), 2, S.ink); px(12, top + 4 + i * 10, some(seed, i + 40, 12), 1, S.dim) } }
      const foot = low ? 0 : 11
      g.save(); g.beginPath(); g.rect(list, 12, w - list, h - 12); g.clip()
      const from = still ? 3 : 3 + F(win.age / 5000)
      let y = h - foot - 3
      for (let i = from; y > 11; i--) {
        const own = at(seed, i) % 3 === 0
        const lines = 1 + (at(seed, i + 9) % 2)
        const bw = Math.min(w - list - 20, 34 + (at(seed, i + 5) % 50))
        const bh = lines * 4 + 4
        y -= bh + 3
        const bx = own ? w - bw - 4 : list + 13
        if (!own) px(list + 4, y + bh - 6, 6, 6, face(seed, i % 2 ? 20 : 21))
        px(bx, y, bw, bh, own ? S.bar : '#ffffff'); px(own ? bx + bw : bx - 1, y + bh - 2, 1, 2, own ? S.bar : '#ffffff')
        for (let q = 0; q < lines; q++) bars(px, bx + 3, y + 3 + q * 4, scrawl(at(seed, i + q * 60), 1, 60)[0], own ? '#ffffff' : S.ink, 2, 2, F((bw - 6) * (q ? 0.6 : 1)))
        // The question they're about to answer
        if (!own && i === from - 1) px(bx + bw + 2, y + 2, 3, 3, '#f0b23c')
      }
      g.restore()
      if (foot) { px(list, h - foot, w - list, foot, '#ffffff'); px(list, h - foot, w - list, 1, S.dim); px(list + 4, h - 7, F((w - list) * 0.5), 2, S.dim); px(w - 12, h - 9, 8, 7, S.bar); triangle(px, w - 10, h - 8, 5, '#ffffff') }
      break
    }
    case 'post': {
      const side = w > 100
      const pw = side ? F(w * 0.38) : w - 10
      const ph = side ? Math.min(H - (low ? 3 : 16), F(pw * 0.75)) : F(H * 0.36)
      // The picture, with the corners to pull at
      px(4, top, pw + 2, ph + 2, M.dim); photo(px, 5, top + 1, pw, ph, seed); for (const [a, b] of [[4, 0], [pw + 4, 0], [4, ph], [pw + 4, ph]]) px(a, top + b, 2, 2, '#ffffff')
      const tx = side ? pw + 11 : 5
      const ty = side ? top + (low ? 0 : 9) : top + ph + 5
      if (side && !low) { px(tx, top, 6, 6, face(seed, 1)); px(tx + 8, top + 1, 18, 2, M.ink); px(tx + 8, top + 4, 11, 1, M.dim) }
      typing(tx, ty + 1, w - tx - (low ? 38 : 5), h - ty - (low ? 2 : 14), M.ink)
      // Where it goes, how much room is left, and the button
      if (!low) for (let i = 0; i < 3; i++) { px(5 + i * 10, h - 11, 7, 7, CHANNEL[(seed + i) % CHANNEL.length]); px(7 + i * 10, h - 9, 3, 1, '#ffffff'); px(7 + i * 10, h - 7, 2, 1, '#ffffff') }
      const k = ready ? 0.72 : Math.min(0.72, (0.72 * shown.lines) / s.lines.length)
      if (w > 100 && !low) { px(36, h - 8, 24, 2, M.soft); px(36, h - 8, F(24 * k), 2, M.bar) }
      button(w - 32, h - 12, 28, 'Draft', ready ? M.bar : '#e8aaa2')
      break
    }
    case 'channels': {
      const n = Math.max(2, F((w - 4) / 38))
      const cw = F((w - 4) / n) - 3
      const on = still ? 1 : F(win.age / 1300) % 6
      for (let k = 0; top + F(k / n) * 25 < h; k++) {
        const [a, b] = [4 + (k % n) * (cw + 3), top + F(k / n) * 25]
        px(a, b, cw, 22, k === on ? M.bar : M.dim); px(a + 1, b + 1, cw - 2, 20, '#ffffff'); px(a + 3, b + 3, 8, 8, CHANNEL[(k + seed) % CHANNEL.length]); px(a + 5, b + 5, 4, 1, '#ffffff'); px(a + 5, b + 7, 3, 1, '#ffffff')
        px(a + 13, b + 4, some(seed, k, cw - 17), 2, M.ink); px(a + 13, b + 8, some(seed, k + 20, cw - 18, 0.3), 1, M.dim)
        for (let i = 0; i < 7; i++) { const v = 1 + (at(seed, k * 9 + i) % 6); px(a + 3 + i * 3, b + 19 - v, 2, v, k === on ? M.bar : M.soft) }
        px(a + cw - 5, b + 15, 3, 3, k % 4 === 3 ? '#e0a030' : '#4cb782')
      }
      break
    }
    case 'drafts': {
      const from = still ? 0 : F(Math.min(4, win.age / 1500))
      for (let i = 0; top + i * 12 < h; i++) {
        const [k, b] = [i + from, top + i * 12]
        px(4, b, w - 8, 10, '#ffffff'); px(4, b + 10, w - 8, 1, M.soft); photo(px, 5, b + 1, 12, 8, at(seed, k)); px(20, b + 2, some(seed, k, w - 58), 2, M.ink); px(20, b + 6, some(seed, k + 30, w - 64, 0.3), 1, M.dim)
        const c = ['#e0a030', '#4cb782', '#4cb782', '#3f8fe0'][k % 4]; px(w - 28, b + 2, 20, 6, c); px(w - 25, b + 4, 14, 2, '#ffffffcc')
      }
      break
    }
    case 'video': {
      const track = h > 70 ? 7 : 5
      const line = low ? H + 1 : track * 3 + 8
      const vh = low ? H - 4 : H - line - 3
      const vw = Math.min(w - 8, F(vh * 1.78))
      const side = !low && w - vw - 14 > 24
      const vx = side || low ? 4 : F((w - vw) / 2)
      const run = still ? 0.38 : (t * 0.045) % 1
      px(vx - 1, top - 1, vw + 2, vh + 2, '#0e0a18')
      photo(px, vx, top, vw, vh, seed, run * 9)
      // Its caption, in the rhythm of what's being said
      const cap = Math.round(vw * (0.35 + 0.25 * ((at(seed, F(run * 14)) % 10) / 10)))
      px(vx + F((vw - cap) / 2) - 2, top + vh - 7, cap + 4, 5, '#000000aa'); px(vx + F((vw - cap) / 2), top + vh - 5, cap, 1, '#ffe14a')
      // The other clips
      if (side) for (let i = 0; i < 6; i++) { const cw = F((w - vw - 13) / 2) - 1; const b = top + F(i / 2) * 13; if (b + 11 < top + vh + 2) { photo(px, vx + vw + 5 + (i % 2) * (cw + 2), b, cw, 10, at(seed, i)); px(vx + vw + 5 + (i % 2) * (cw + 2), b + 10, cw, 1, FACES[i]) } }
      const y0 = h - line
      // Beside the picture when it's low
      g.save()
      if (low) { g.beginPath(); g.rect(vw + 8, 0, w, h); g.clip() }
      px(0, y0, w, line, '#2f2747'); px(0, y0, w, 4, '#453a66')
      for (let i = 0; i * 8 < w; i++) px(i * 8 + 3, y0 + (i % 4 ? 2 : 1), 1, i % 4 ? 2 : 3, '#8f84b0')
      for (let j = 0; j < 3; j++) {
        const yy = y0 + 5 + j * (track + 1)
        if (yy + track > h + 1) break
        for (let i = 0, a = 3; a < w - 3; i++) {
          const len = Math.min(w - 3 - a, 12 + (at(seed, j * 13 + i) % 24))
          const gap = j === 1 && i % 3 === 1
          if (!gap) {
            px(a, yy, len, track, [['#8f5ae0', '#7a48c8'], ['#f0a03c', '#d88a2c'], ['#3fb8a0', '#2f9a86']][j][i % 2]); px(a, yy, len, 1, '#ffffff44')
            if (j === 0) for (let q = 2; q < len - 4; q += 7) px(a + q, yy + 2, 5, track - 3, '#ffffff33')
            if (j === 1) px(a + 2, yy + 2, Math.max(1, len - 5), 1, '#ffffffaa')
            if (j === 2) for (let q = 1; q < len - 1; q += 2) { const v = 1 + (at(seed, a + q) % (track - 2)); px(a + q, yy + F((track - v) / 2), 1, v, '#d4fff2') }
          }
          a += len + 1
        }
      }
      const hx = low ? vw + 10 + F(run * (w - vw - 14)) : 3 + F(run * (w - 6))
      px(hx, y0 + 1, 1, line, '#ff5a5a'); px(hx - 2, y0, 5, 3, '#ff5a5a')
      g.restore()
      break
    }
    case 'thumb': {
      // Tools, the picture, and its layers when there's room
      px(0, 11, 11, h, '#3a3054'); for (let i = 0; i < 5; i++) { px(2, top + 1 + i * 9, 7, 7, i === 1 ? '#ff6f61' : '#544878'); px(4, top + 3 + i * 9, 3, 3, '#e8e2f8') }
      const wide = w > 118
      const [mw, mh] = [w - 17 - (wide ? 30 : 0), H - 5]
      const pw = low ? mw : Math.min(mw, F(mh * 1.7))
      const ph = low ? mh : Math.min(mh, F(pw / 1.5))
      const [ax, ay] = [14 + F((mw - pw) / 2), top + F((mh - ph) / 2)]
      px(ax - 1, ay - 1, pw + 2, ph + 2, '#0e0a18'); photo(px, ax, ay, pw, ph, seed)
      // Somebody looking amazed, as they all do
      const [fx, fs] = [ax + F(pw * 0.68), Math.max(low ? 8 : 10, F(ph * 0.42))]
      px(fx - 3, ay + ph - 5, fs + 6, 5, '#d85a8a'); px(fx - 1, ay + ph - 5 - fs, fs + 2, fs + 1, '#ffffff'); px(fx, ay + ph - 4 - fs, fs, fs, '#f0b98a'); px(fx, ay + ph - 4 - fs, fs, F(fs / 3), '#6b3a22')
      px(fx + F(fs * 0.22), ay + ph - 4 - F(fs * 0.55), 2, 2, '#30243c'); px(fx + F(fs * 0.65), ay + ph - 4 - F(fs * 0.55), 2, 2, '#30243c'); px(fx + F(fs * 0.4), ay + ph - 4 - F(fs * 0.3), 3, 3, '#a03a3a')
      // The title goes up and down until it's right
      const up = still ? 0 : [0, 0, 2, 4, 3, 3, 1, 0][F(win.age / 450) % 8]
      const [bw, bh] = [F(pw * 0.52), low ? F(ph * 0.6) : Math.max(12, F(ph * 0.36))]
      const [bx, by] = [ax + 3, ay + (low ? 1 : 4) + up]
      px(bx, by, bw, bh, '#30243c'); px(bx + 3, by + 3, bw - 7, F(bh / 2) - 3, '#ffe14a'); px(bx + 3, by + F(bh / 2) + 2, F(bw * 0.55), F(bh / 2) - 5, '#ffffff')
      for (const [a, b] of [[0, 0], [bw, 0], [0, bh], [bw, bh]]) px(bx + a - 1, by + b - 1, 3, 3, '#7ac0ff')
      if (wide) for (let i = 0; i < 4 && top + i * 12 + 10 < h; i++) { const b = top + i * 12; px(w - 28, b, 25, 10, i === 0 ? '#5a4c88' : '#3a3054'); if (i > 1) photo(px, w - 27, b + 1, 9, 8, seed + i); else px(w - 26, b + 2, 7, 6, i ? '#f0b98a' : '#ffe14a'); px(w - 15, b + 4, some(seed, i, 10), 2, '#a79fc0') }
      break
    }
    case 'files': {
      const n = Math.max(3, F((w - 4) / 26))
      const cw = F((w - 4) / n) - 3
      const roll = still ? 0 : Math.min(3, F(win.age / 1600))
      const on = still ? 1 : F(win.age / 900) % (n * 2)
      for (let k = 0; top + F(k / n) * 21 < h; k++) { const [a, b] = [4 + (k % n) * (cw + 3), top + F(k / n) * 21]; if (k === on) px(a - 1, b - 1, cw + 2, 21, '#ff6f61'); photo(px, a, b, cw, 14, at(seed, k + roll * n)); px(a, b + 16, some(seed, k + roll * n, cw), 2, k === on ? '#ffffff' : '#a79fc0') }
      break
    }
    case 'inbox': {
      const rail = w > 100 ? 16 : 0
      if (rail) { px(0, 11, rail, h, S.soft); for (let i = 0; i < 4; i++) { px(4, top + 1 + i * 10, 8, 6, i ? S.dim : S.bar); if (!i) { px(6, top + 3, 4, 1, '#ffffff') } } px(10, top - 1, 5, 5, '#e5534b') }
      const on = still ? 0 : F(win.age / 1200) % 4
      for (let i = 0; top + i * 13 < h; i++) {
        const b = top - 1 + i * 13
        if (i === on) px(rail, b, w - rail, 13, S.soft)
        px(rail, b + 12, w - rail, 1, '#dfeeec')
        const c = face(seed, i); px(rail + 5, b + 2, 6, 8, c); px(rail + 4, b + 3, 8, 6, c); px(rail + 6, b + 4, 4, 2, '#ffffffbb')
        px(rail + 16, b + 2, some(seed, i, F((w - rail) * 0.4), 0.5), 3, i < 3 ? '#2a4a50' : S.dim); px(rail + 16, b + 7, some(seed, i + 40, w - rail - 34, 0.5), 2, S.dim)
        if (i < 3) { px(w - 9, b + 4, 4, 4, '#3f7fe0') }
      }
      break
    }
    case 'message':
    case 'reply': {
      const answer = s.view === 'reply'
      const box = answer ? (low ? H + 1 : Math.max(27, F(H * 0.66))) : 13
      const mh = H - box - 3
      // What somebody wrote, in bars
      const mw = F((w - 18) * 0.86)
      if (mh > 6) {
        px(4, top, 7, 8, face(seed, 1)); px(5, top + 2, 5, 2, '#ffffffbb')
        px(14, top, mw, mh, '#ffffff'); px(14, top + mh, mw, 1, S.dim); px(12, top + 2, 2, 3, '#ffffff'); px(17, top + 2, some(seed, 3, 28, 0.6), 2, S.bar)
        const all = scrawl(seed + 5, 12, F((mw - 8) / 2))
        const rows = Math.max(1, F((mh - 7) / 5))
        const from = answer || still ? 0 : Math.max(0, Math.min(all.length - rows, F((win.age - 1200) / 700)))
        for (let i = 0; i < rows && all[from + i] !== undefined; i++) bars(px, 17, top + 7 + i * 5, all[from + i], '#8a9ca2', 2, 2, mw - 6)
      }
      const by = h - box
      if (answer) {
        px(8, by, w - 12, box - 3, S.bar); px(9, by + 1, w - 14, box - 5, '#ffffff'); if (!low) px(9, by + 1, w - 14, 5, S.soft)
        for (let i = 0; i < 4 && !low; i++) px(12 + i * 6, by + 2, 3, 3, S.bar)
        typing(12, by + (low ? 4 : 9), w - (low ? 52 : 20), box - (low ? 6 : 22), '#2a4a50')
        button(w - 35, h - 15, 28, 'Reply', ready ? S.bar : '#8fcac5')
      } else { px(14, by + 1, w - 18, 10, '#ffffff'); px(14, by + 1, w - 18, 1, S.dim); px(14, by + 10, w - 18, 1, S.dim); if (blink) px(18, by + 3, 1, 6, S.dark) }
      break
    }
    case 'issues':
    case 'report': {
      let y0 = top
      if (s.view === 'report') {
        const fh = low ? H - 1 : Math.max(28, F(H * 0.6))
        px(4, top, w - 8, fh, '#4cc26a'); px(5, top + 1, w - 10, fh - 2, '#f2fbf4'); px(8, top + 4, 5, 5, LABELS[seed % LABELS.length]); px(16, top + 4, some(seed, 1, w - 60, 0.6), 3, '#30363f')
        typing(8, top + (low ? 10 : 12), w - (low ? 46 : 18), fh - (low ? 10 : 24), '#5b6470'); button(w - 33, top + fh - 13, 25, 'File', ready ? '#3fa85a' : '#a4d8b0')
        y0 += fh + 4
      } else { px(4, y0, w - 34, 8, '#eef1f5'); px(7, y0 + 3, 20, 2, '#b8c0cc'); px(w - 27, y0, 23, 8, '#3fa85a'); px(w - 23, y0 + 3, 15, 2, '#ffffff'); y0 += 11 }
      const on = still ? 0 : F(win.age / 1400) % 4
      for (let i = 0; y0 + i * 11 < h; i++) {
        const b = y0 + i * 11
        if (i === on) px(0, b - 1, w, 10, '#eef4ff')
        const done = i % 4 === 2
        const c = done ? '#8f5ae0' : '#3fa85a'; px(6, b, 5, 7, c); px(5, b + 1, 7, 5, c); px(7, b + 2, 3, 3, done ? '#d8c4fa' : '#ffffff')
        const tw = some(seed, i, w - 62, 0.5); px(16, b, tw, 3, '#4a5260'); px(16, b + 5, some(seed, i + 9, 30, 0.4), 1, '#b8c0cc')
        const l = 12 + (at(seed, i + 70) % 10); px(w - 4 - l, b, l, 6, LABELS[at(seed, i) % LABELS.length]); px(w - 1 - l, b + 2, l - 6, 2, '#ffffffcc')
        px(0, b + 9, w, 1, '#e4e8ee')
      }
      break
    }
    default: {
      px(0, 11, w, h, '#fff8dc'); px(6, top + 1, some(seed, 1, w - 30, 0.6), 4, '#9a5a30')
      scrawl(seed, 12, F((w - 14) / 2)).forEach((l, i) => bars(px, 6, top + 9 + i * 6, l, '#b89a5a', 2, 3, w - 12))
    }
  }
  g.restore()
}

/* ---------- On the desk ---------- */

/** What stands behind their monitors and shows above them: a ring light with a phone in it, or a lit speech bubble. `on`: they're at work. */
export const KIT: Record<OutreachRole, (on: boolean) => [number, number, (px: Px) => void]> = {
  marketing: (on) => [11, 29, (px) => {
    const [a, b] = on ? ['#fffbe8', '#ffe2a8'] : ['#d5dce3', '#a9b2be']
    px(3, 0, 5, 2, a); px(1, 1, 3, 2, a); px(7, 1, 3, 2, a); px(0, 3, 2, 5, a); px(9, 3, 2, 5, a); px(1, 8, 3, 2, b); px(7, 8, 3, 2, b); px(3, 9, 5, 2, b)
    // The phone, and what's behind the ring is dark
    px(2, 3, 7, 5, '#5b4a58'); px(3, 2, 5, 1, '#5b4a58'); px(3, 8, 5, 1, '#5b4a58'); px(4, 2, 3, 7, '#22252b'); px(4, 3, 3, 5, on ? '#ff8f80' : '#3a4256'); if (on) px(5, 4, 1, 1, '#ffffff')
    px(5, 11, 1, 15, '#4a4f5c'); px(4, 13, 3, 1, '#7d8799'); px(3, 26, 5, 1, '#4a4f5c'); px(1, 27, 3, 2, '#30333f'); px(7, 27, 3, 2, '#30333f'); px(5, 27, 1, 2, '#30333f')
  }],
  support: (on) => [12, 28, (px) => {
    const [a, l, d] = on ? ['#2fc4b8', '#9af0e6', '#1a8a82'] : ['#5f8a8a', '#86aaaa', '#456a6a']
    px(1, 0, 10, 9, a); px(0, 1, 12, 7, a); px(1, 0, 10, 1, l); px(0, 1, 1, 6, l); px(1, 8, 10, 1, d); px(2, 9, 3, 1, a); px(2, 10, 2, 1, a)
    for (const x of [2, 5, 8]) px(x, 3, 2, 3, '#ffffff')
    px(6, 9, 1, 17, '#4a4f5c'); px(3, 26, 7, 2, '#30333f'); px(3, 26, 7, 1, '#7d8799')
  }]
}
/** The same with a short foot, for where the monitors take all the room up close. */
export const SHORT = (kit: [number, number, (px: Px) => void]): [number, number, (px: Px) => void] => {
  const [w, , fn] = kit
  return [w, 16, (px) => { fn((x, y, a, b, c) => { if (y + b <= 11) px(x, y, a, b, c) }); px(w >> 1, 11, 1, 3, '#4a4f5c'); px((w >> 1) - 3, 14, 7, 2, '#30333f'); px((w >> 1) - 3, 14, 7, 1, '#7d8799')}]
}
/** Support answers with a headset on, bought or not: one with a microphone. */
export const headsetOf = (ws: Workspace): Workspace['headset'] => (ws.headset && ws.headset.style !== 'buds') || outreachOf(ws) !== 'support' ? ws.headset : { style: 'gaming', color: '#2fc4b8' }

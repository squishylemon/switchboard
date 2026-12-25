/**
 * What runs on Claude's computer besides the work: Paybook, which keeps the wages, and Hallway, the team's chat.
 * The numbers and messages are the studio's own.
 */
import { MANAGER, OVERTIME, type ChatMsg, type OfficeState } from '../../../shared/office'
import { drawText, fit, fontText, textWidth, wrap } from '../room/font'
import { amountText } from '../room/safe'
import { CHAT, fill, gapsOf } from './lines'

type G = CanvasRenderingContext2D
const r = (g: G, x: number, y: number, w: number, h: number, c: string): void => {
  g.fillStyle = c
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
}

/* ---------- The team's chat ---------- */

const hash = (s: string): number => { let n = 7; for (const c of s) n = (Math.imul(n, 31) + c.charCodeAt(0)) >>> 0; return n }

/** A message in words: always the same ones, and none with a gap there's nothing for. */
export function wordsOf(m: Pick<ChatMsg, 'id' | 'kind' | 'values'>): string {
  const all: string[] = CHAT[m.kind] ?? []
  const fits = all.filter((t) => gapsOf(t).every((k) => m.values[k]))
  const text = fits[hash(m.id) % (fits.length || 1)]
  return text ? fill(text, m.values) : 'Sent a message.'
}

/** Who wrote it, also when they don't work here any more. */
export const nameIn = (s: Pick<OfficeState, 'workers' | 'jobs'>, id: string): string =>
  id === MANAGER ? 'Claude' : s.workers.find((w) => w.id === id)?.name ?? s.jobs.findLast((j) => j.worker === id)?.who ?? 'Somebody who left'

const NAME_COLORS = ['#2d6a5f', '#9a4a1f', '#5b4a9a', '#9a2f56', '#2f5f96', '#6b6414']
export const colorOf = (id: string): string => NAME_COLORS[hash(id) % NAME_COLORS.length]

/* ---------- Wages ---------- */

export interface PayRow {
  id: string
  name: string
  /** For a working day, and for one of overtime. */
  rate: number
  overtime: number
  owed: number
  /** Got everything they earned, just now or since they last worked. */
  paid: boolean
}

/** Below this, a payday passes somebody by, as it does in the main process. */
const LITTLE = 1000
const JUST_NOW = 90_000
const seen = new Map<string, { paid: number; at: number }>()

/** Everybody's wages, the way they stand. The studio keeps sums, not dates, so it's noticed here when somebody gets paid. */
export function payrollOf(s: OfficeState, now: number): PayRow[] {
  return s.workers.map((w) => {
    const key = `${s.id} ${w.id}`
    const was = seen.get(key)
    if (!was || w.paid !== was.paid) seen.set(key, { paid: w.paid, at: was && w.paid > was.paid ? now : 0 })
    return { id: w.id, name: w.name, rate: w.rate, overtime: w.rate * OVERTIME, owed: w.owed, paid: w.paid > 0 && (w.owed < LITTLE || now - seen.get(key)!.at < JUST_NOW) }
  })
}

/** Wages are due, and not all of them have been paid. */
export const isPayday = (s: OfficeState, now: number): boolean => now >= s.payday.next && s.workers.some((w) => w.owed > LITTLE)

/* ---------- On the monitor ---------- */

export type OfficeApp = 'payroll' | 'team'
export interface Backstage {
  rows: PayRow[]
  payday: boolean
  /** When the next payday is. */
  next: number
  /** Oldest first: the last few. */
  chat: { at: number; name: string; color: string; text: string }[]
}

const made = new WeakMap<OfficeState, { at: number; b: Backstage }>()
export function backstageOf(s: OfficeState, now: number): Backstage {
  let m = made.get(s)
  if (!m || now - m.at > 1000) {
    const chat = s.chat.slice(-6).map((c) => ({ at: c.at, name: nameIn(s, c.from), color: colorOf(c.from), text: wordsOf(c) }))
    made.set(s, (m = { at: now, b: { rows: payrollOf(s, now), payday: isPayday(s, now), next: s.payday.next, chat } }))
  }
  return m.b
}

const NEWS = 12_000
/** What Claude looks at with nothing else to do: a new message, the wages on payday, and otherwise a bit of both. */
export function officeAppFor(b: Backstage, now: number): OfficeApp {
  const last = b.chat.at(-1)
  if (last && now - last.at < NEWS) return 'team'
  if (b.payday || !last) return 'payroll'
  return now % 30_000 < 19_000 ? 'payroll' : 'team'
}

/** An amount in as little room as it can have. */
const short = (n: number): string => (n < LITTLE ? '0' : n < 1e6 ? `${Math.round(n / 1e3)}k` : n < 1e9 ? `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)}M` : `${(n / 1e9).toFixed(1)}B`)
const right = (g: G, s: string, x: number, y: number, c: string): void => drawText(g, s, x - textWidth(s), y, c)
const minutes = (ms: number): string => (ms < 60_000 ? 'under 1 min' : ms < 5_400_000 ? `${Math.round(ms / 60_000)} min` : ms < 172_800_000 ? `${Math.round(ms / 3_600_000)} h` : `${Math.round(ms / 86_400_000)} days`)

export function drawOfficeApp(g: G, x: number, y: number, w: number, h: number, app: OfficeApp, b: Backstage, t: number, now: number, still: boolean): void {
  g.save()
  g.beginPath()
  g.rect(x, y, w, h)
  g.clip()
  const pay = app === 'payroll'
  r(g, x, y, w, h, pay ? '#f4f8f6' : '#fbf8f1')
  r(g, x, y, w, 11, pay ? '#1f6b62' : '#4b3a63')
  for (const [i, c] of [[0, '#ffffff70'], [1, '#ffffff70'], [2, '#ff8a7c']] as const) r(g, x + w - 14 + i * 4, y + 4, 3, 3, c)
  drawText(g, pay ? 'Paybook' : 'Hallway', x + 4, y + 2, '#ffffff')
  g.beginPath()
  g.rect(x, y + 11, w, h - 11)
  if (!pay) g.clip()
  if (pay) wages(g, x, y + 11, w, h - 11, b, t, now, still)
  else talk(g, x, y + 11, w, h - 11, b, now, still)
  g.restore()
}

function wages(g: G, x: number, y: number, w: number, h: number, b: Backstage, t: number, now: number, still: boolean): void {
  const when = b.payday ? 'Payday!' : minutes(Math.max(0, b.next - now))
  if (textWidth('Paybook') + textWidth(when) + 30 < w) right(g, when, x + w - 18, y - 9, b.payday ? '#ffe08a' : '#bfe3da')
  // Two wages where there's room, one after the other where there isn't, and on the smallest monitors only what's due.
  const late = !still && Math.floor(t / 4) % 2 === 1
  const cols: [string, keyof Pick<PayRow, 'rate' | 'overtime'>, number][] = w >= 124 ? [['Day', 'rate', 58], ['Extra', 'overtime', 30]] : w >= 96 ? [late ? ['Extra', 'overtime', 30] : ['Day', 'rate', 30]] : []
  const due = x + w - 13
  const names = due - (cols[0]?.[2] ?? 0) - textWidth('888k') - x - 9
  r(g, x, y, w, 10, '#dcebe5')
  drawText(g, 'Name', x + 4, y + 1, '#3f5f58')
  for (const [title, , off] of cols) right(g, title, due - off, y + 1, '#3f5f58')
  right(g, 'Due', due, y + 1, '#3f5f58')
  if (!b.rows.length) { drawText(g, fit(w < 120 ? 'Nobody yet' : 'Nobody works here yet', w - 8), x + 4, y + 15, '#5c6f6a'); return }
  const space = Math.max(1, Math.floor((h - 21) / 9))
  const pages = Math.ceil(b.rows.length / space)
  const page = still ? 0 : Math.floor(t / (cols.length === 1 ? 8 : 4)) % pages
  b.rows.slice(page * space, page * space + space).forEach((p, i) => {
    const yy = y + 11 + i * 9
    if (i % 2) r(g, x, yy - 1, w, 9, '#e8f1ed')
    drawText(g, fit(fontText(p.name), names), x + 4, yy, '#22332f')
    for (const [, key, off] of cols) right(g, short(p[key]), due - off, yy, key === 'rate' ? '#22332f' : '#5c6f6a')
    right(g, short(p.owed), due, yy, p.paid || p.owed < LITTLE ? '#5c6f6a' : '#a3302a')
    r(g, due + 3, yy, 7, 7, p.paid ? '#3f9a5a' : '#b5c6c0')
    if (p.paid) for (const [dx, dy] of [[1, 3], [2, 4], [3, 3], [4, 2], [5, 1]]) r(g, due + 3 + dx, yy + dy, 1, 2, '#ffffff')
    else r(g, due + 4, yy + 1, 5, 5, '#ffffff')
  })
  const foot = y + h - 10
  r(g, x, foot, w, 10, '#cfe3db')
  drawText(g, pages > 1 && w >= 110 ? `Total  ${page + 1}/${pages}` : 'Total', x + 4, foot + 2, '#22332f')
  right(g, amountText(b.rows.reduce((n, p) => n + p.owed, 0)), due, foot + 2, '#22332f')
}

function talk(g: G, x: number, y: number, w: number, h: number, b: Backstage, now: number, still: boolean): void {
  if (!b.chat.length) { drawText(g, 'No messages yet', x + 5, y + 5, '#75697f'); return }
  let bottom = y + h - 2
  for (let i = b.chat.length - 1; i >= 0 && bottom > y; i--) {
    const m = b.chat[i]
    const lines = wrap(fontText(m.text), w - 14, 3)
    const tall = 10 + lines.length * 9 + 2
    // A new one comes up from below.
    const k = still ? 1 : Math.min(1, Math.max(0, (now - m.at) / 350))
    if (i === b.chat.length - 1) bottom += Math.round((1 - k) * tall)
    const top = bottom - tall
    if (now - m.at < 6000) r(g, x, top, w, tall - 1, '#f3e8d2')
    r(g, x + 3, top + 1, 2, tall - 4, m.color)
    const d = new Date(m.at)
    const time = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`
    drawText(g, fit(fontText(m.name), w - 20 - textWidth(time)), x + 8, top + 1, m.color)
    right(g, time, x + w - 4, top + 1, '#75697f')
    lines.forEach((l, n) => drawText(g, l, x + 8, top + 10 + n * 9, '#2e2838'))
    bottom = top - 1
  }
  // Older messages go under the title.
  r(g, x, y, w, 1, '#d9cfe3')
}

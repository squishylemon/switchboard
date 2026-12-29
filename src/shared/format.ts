// How times, dates, numbers, money and measures are written, everywhere in the interface.
//
// Only for what people read. Files, logs, names, prompts, posts and API calls keep their own fixed form.
// Words are always English, like the rest of the interface: a region only decides the order and the signs.

export const CLOCKS = ['auto', '24', '12'] as const
export const DATES = ['auto', 'dmy', 'mdy', 'ymd'] as const
export const UNITS = ['auto', 'metric', 'imperial'] as const
/** Besides these: 'auto', and 'none' for just the number. */
export const CURRENCIES = ['AUD', 'BRL', 'CAD', 'CHF', 'CNY', 'CZK', 'DKK', 'EUR', 'GBP', 'HKD', 'HUF', 'IDR', 'ILS', 'INR', 'JPY', 'KRW', 'MXN', 'MYR', 'NOK', 'NZD', 'PHP', 'PLN', 'RON', 'SEK', 'SGD', 'THB', 'TRY', 'TWD', 'UAH', 'USD', 'VND', 'ZAR'] as const

type DateOrder = 'dmy' | 'mdy' | 'ymd'

/** What the user chose. 'auto' is as the computer does it. */
export interface Formats {
  clock: (typeof CLOCKS)[number]
  dates: (typeof DATES)[number]
  units: (typeof UNITS)[number]
  /** The sign for the studio's play money. Real costs are always in US dollars. */
  currency: string
}

/** How this computer does it (src/main/region.ts). */
export interface Region {
  /** Decides how numbers are grouped, and where a currency's sign goes. */
  locale: string
  hour12: boolean
  dates: DateOrder
  metric: boolean
  /** 'none' when it isn't one of CURRENCIES. */
  currency: string
}

export const AS_COMPUTER: Formats = { clock: 'auto', dates: 'auto', units: 'auto', currency: 'auto' }

/** Formats from a file or a window, with 'auto' for whatever isn't one. */
export function cleanFormats(v: unknown): Formats {
  const x = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  const one = <T extends string>(all: readonly T[], y: unknown): T => (all.includes(y as T) ? (y as T) : all[0])
  return { clock: one(CLOCKS, x.clock), dates: one(DATES, x.dates), units: one(UNITS, x.units), currency: one(['auto', 'none', ...CURRENCIES], x.currency) }
}

const EURO = 'AD AT BE BG CY DE EE ES FI FR GR HR IE IT LT LU LV MC ME MT NL PT SI SK SM VA XK'
const MONEY: Record<string, string> = {
  AU: 'AUD', BR: 'BRL', CA: 'CAD', CH: 'CHF', LI: 'CHF', CN: 'CNY', CZ: 'CZK', DK: 'DKK', GL: 'DKK', GB: 'GBP', HK: 'HKD', HU: 'HUF', ID: 'IDR', IL: 'ILS', IN: 'INR', JP: 'JPY', KR: 'KRW', MX: 'MXN', MY: 'MYR',
  NO: 'NOK', NZ: 'NZD', PH: 'PHP', PL: 'PLN', RO: 'RON', SE: 'SEK', SG: 'SGD', TH: 'THB', TR: 'TRY', TW: 'TWD', UA: 'UAH', US: 'USD', PR: 'USD', EC: 'USD', SV: 'USD', VN: 'VND', ZA: 'ZAR'
}

/** What's usual where a locale such as 'en-AU' is from. */
export function regionOf(locale: string): Region {
  let l = 'en-US'
  try { l = new Intl.Locale(locale).toString() } catch { /* not a locale */ }
  const place = new Intl.Locale(l).maximize().region ?? ''
  const parts = new Intl.DateTimeFormat(l, { year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(0).map((p) => p.type)
  const order = (['day', 'month', 'year'] as const).filter((t) => parts.includes(t)).sort((a, b) => parts.indexOf(a) - parts.indexOf(b)).map((t) => t[0]).join('')
  return {
    locale: l,
    hour12: !!new Intl.DateTimeFormat(l, { hour: 'numeric' }).resolvedOptions().hour12,
    dates: order === 'mdy' || order === 'ymd' ? order : 'dmy',
    metric: !['US', 'LR', 'MM'].includes(place),
    currency: MONEY[place] ?? (EURO.split(' ').includes(place) ? 'EUR' : 'none')
  }
}

let computer = regionOf('en-US')
let chosen = AS_COMPUTER
let key = ''
const numbers = new Map<string, Intl.NumberFormat>()

/** Both the main process and the window call this at the start, and again after each change. */
export function setFormats(formats: Formats, region: Region): void {
  chosen = formats
  computer = region
  key = JSON.stringify([formats, region])
  numbers.clear()
}
/** Another text whenever something is written differently, for what has to be drawn again. */
export const formatsKey = (): string => key

const hour12 = () => (chosen.clock === 'auto' ? computer.hour12 : chosen.clock === '12')
const order = () => (chosen.dates === 'auto' ? computer.dates : chosen.dates)
export const isMetric = (): boolean => (chosen.units === 'auto' ? computer.metric : chosen.units === 'metric')
const currency = () => (chosen.currency === 'auto' ? computer.currency : chosen.currency)

/* ---------- Times and dates ---------- */

export type When = number | string | Date
const two = (n: number) => String(n).padStart(2, '0')
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
type Length = 'short' | 'long'
const cut = (word: string, length: Length) => (length === 'long' ? word : word.slice(0, 3))

/** The hour as a clock shows it: 0 to 23, or 12, 1, 2 … 11. */
export const clockHour = (d: Date): number => (hour12() ? d.getHours() % 12 || 12 : d.getHours())
/** Just the figures, for a clock on a wall or a screen: "14:05" or "2:05". */
export const fmtClock = (d: Date): string => `${hour12() ? clockHour(d) : two(d.getHours())}:${two(d.getMinutes())}`

/** "14:05" or "2:05 PM". */
export function fmtTime(at: When, seconds = false): string {
  const d = new Date(at)
  // The space doesn't break, so AM and PM stay with their time.
  return `${fmtClock(d)}${seconds ? `:${two(d.getSeconds())}` : ''}${hour12() ? `\u00a0${d.getHours() < 12 ? 'AM' : 'PM'}` : ''}`
}

/** A time of day, given in minutes since midnight. */
export const fmtMinutes = (min: number): string => fmtTime(new Date(2024, 0, 1, 0, min))

/** Minutes since midnight for a typed time in either way of writing ("9", "9:30", "17.00", "5 pm"), or null. */
export function parseTime(text: string): number | null {
  const m = /^(\d{1,2})(?:[:.h]?(\d{2}))?\s*(?:([ap])\.?m?\.?)?$/i.exec(text.trim())
  if (!m) return null
  let h = Number(m[1])
  const min = Number(m[2] ?? 0)
  if (min > 59 || h > (m[3] ? 12 : 24) || (m[3] && !h) || (h === 24 && min)) return null
  if (m[3]) h = (h % 12) + (m[3].toLowerCase() === 'p' ? 12 : 0)
  return (h % 24) * 60 + min
}

export const fmtMonth = (at: When, length: Length = 'short'): string => cut(MONTHS[new Date(at).getMonth()], length)
export const fmtWeekday = (at: When, length: Length = 'long'): string => cut(DAYS[new Date(at).getDay()], length)

/** "28 Dec", "December 28, 2026", "Monday, 2026-12-28": in the chosen order, with as much as is asked for. */
export function fmtDate(at: When, o: { weekday?: Length; month?: Length; year?: boolean } = {}): string {
  const d = new Date(at)
  const by = order()
  const [day, month, year] = [d.getDate(), fmtMonth(d, o.month), d.getFullYear()]
  const date = by === 'dmy' ? `${day} ${month}${o.year ? ` ${year}` : ''}`
    : by === 'ymd' && o.year ? `${year}-${two(d.getMonth() + 1)}-${two(day)}`
    : `${month} ${day}${o.year ? `, ${year}` : ''}`
  return o.weekday ? `${fmtWeekday(d, o.weekday)}${by === 'dmy' ? ' ' : ', '}${date}` : date
}

/** Date, year and time: "28 Dec 2026, 14:05". */
export const fmtWhen = (at: When): string => `${fmtDate(at, { year: true })}, ${fmtTime(at)}`

/* ---------- Numbers ---------- */

function numberFormat(o: Intl.NumberFormatOptions): Intl.NumberFormat {
  const k = JSON.stringify(o)
  let f = numbers.get(k)
  if (!f) numbers.set(k, (f = new Intl.NumberFormat(computer.locale, { numberingSystem: 'latn', ...o })))
  return f
}

/** A whole number, or one with exactly that many decimals: "12,345", "1.5". */
export const fmtNumber = (n: number, decimals = 0): string => numberFormat({ minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(Math.abs(n) < 0.5 / 10 ** decimals ? 0 : n)

const STEPS = [['', 1], ['k', 1e3], ['M', 1e6], ['B', 1e9], ['T', 1e12]] as const
/** The size of a number, what it is in that size, and its decimals. `from`: where thousands begin to be written with a k. */
function scale(n: number, from: number, decimals: (size: number, a: number) => number): { value: number; unit: string; decimals: number } {
  const a = Math.abs(n)
  let i = a < from ? 0 : a >= 1e12 ? 4 : a >= 1e9 ? 3 : a >= 1e6 ? 2 : 1
  // 999,960 is 1M, not 1,000k.
  if (i && i < 4 && Number((a / STEPS[i][1]).toFixed(decimals(i, a))) >= 1000) i++
  const at = Math.max(a, STEPS[i][1])
  return { value: n / STEPS[i][1], unit: STEPS[i][0], decimals: i ? decimals(i, at) : 0 }
}
const forTokens = (n: number) => scale(n, 1e3, () => 1)
const forAmounts = (n: number) => scale(n, 1e4, (i, a) => (i === 1 || (i === 2 && a >= 1e8) ? 1 : 2))

/** Tokens and other counts in short: "950", "12.3k", "1.2M". */
export function fmtTokens(n: number): string {
  const s = forTokens(n)
  return fmtNumber(s.value, s.decimals) + s.unit
}
/** The same with a digit more for millions, so a running total visibly moves. */
export function fmtTokensFine(n: number): string {
  const s = forTokens(n)
  return fmtNumber(s.value, s.unit === 'M' ? 2 : s.decimals) + s.unit
}
/** An amount in the studio without its sign, for the small screens in the office and for tokens. */
export function fmtAmount(n: number): string {
  const s = forAmounts(n)
  return fmtNumber(s.value, s.decimals) + s.unit
}

export const fmtBytes = (n: number): string =>
  n < 1000 ? `${fmtNumber(n)} B` : n < 1e6 ? `${fmtNumber(n / 1e3, n < 1e4 ? 1 : 0)} kB` : n < 1e9 ? `${fmtNumber(n / 1e6, 1)} MB` : `${fmtNumber(n / 1e9, 2)} GB`

/* ---------- Money ---------- */

/**
 * The studio's play money, with the sign of the chosen currency: "$12.3k", "12,3k €". Only a sign, nothing is converted.
 * `round`: without zeros at the end, as prices are.
 */
export function fmtMoney(n: number, round = false): string {
  const s = forAmounts(n)
  const value = Math.abs(s.value) < 0.5 / 10 ** s.decimals ? 0 : s.value
  const code = currency()
  const f = numberFormat({ ...(code === 'none' ? {} : { style: 'currency', currency: code, currencyDisplay: 'narrowSymbol' }), minimumFractionDigits: round ? 0 : s.decimals, maximumFractionDigits: s.decimals })
  const parts = f.formatToParts(value)
  // The k or M goes right behind the figures, and those can come before or after the sign.
  const last = parts.findLastIndex((p) => p.type === 'integer' || p.type === 'fraction')
  return parts.map((p, i) => p.value + (i === last ? s.unit : '')).join('')
}

/** What something really costs. API prices are in US dollars, so it always says US$, whatever the studio's money looks like. */
export function fmtUsd(n: number): string {
  const text = fmtNumber(Math.abs(n), Math.abs(n) >= 100 ? 0 : 2)
  return `${n < 0 && /[1-9]/.test(text) ? '-' : ''}US$${text}`
}

/** What a currency is called: "Australian dollar ($)". */
export function currencyName(code: string): string {
  if (code === 'none') return 'No sign, just the number'
  const sign = numberFormat({ style: 'currency', currency: code, currencyDisplay: 'narrowSymbol' }).formatToParts(0).find((p) => p.type === 'currency')!.value
  return `${new Intl.DisplayNames('en', { type: 'currency' }).of(code)} (${sign})`
}

/* ---------- Measures ---------- */

const IMPERIAL = {
  m: ['ft', 1 / 0.3048, 0], km: ['mi', 1 / 1.609344, 0], 'km/h': ['mph', 1 / 1.609344, 0], kg: ['lb', 1 / 0.45359237, 0], '°C': ['°F', 9 / 5, 32]
} as const
/** A measure, given in metric: "12 km/h" or "7 mph". */
export function fmtMeasure(n: number, unit: keyof typeof IMPERIAL, decimals = 0): string {
  const [name, times, plus] = isMetric() ? [unit, 1, 0] : IMPERIAL[unit]
  return `${fmtNumber(n * times + plus, decimals)}\u00a0${name}`
}

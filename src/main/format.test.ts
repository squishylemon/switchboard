import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AS_COMPUTER, cleanFormats, currencyName, CURRENCIES, fmtAmount, fmtDate, fmtMeasure, fmtMinutes, fmtMoney, fmtNumber, fmtTime, fmtTokens, fmtUsd, fmtWhen, parseTime, regionOf, setFormats, type Formats } from '../shared/format.ts'

const use = (locale: string, f: Partial<Formats> = {}) => setFormats({ ...AS_COMPUTER, ...f }, regionOf(locale))
/** Without the spaces that don't break, which would look the same here. */
const plain = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ')
const at = (h: number, m = 0) => new Date(2026, 11, 28, h, m, 7)

test('12 hours at midnight and noon', () => {
  use('en-GB', { clock: '12' })
  assert.deepEqual([at(0, 5), at(11, 59), at(12), at(13), at(23, 59)].map((d) => plain(fmtTime(d))), ['12:05 AM', '11:59 AM', '12:00 PM', '1:00 PM', '11:59 PM'])
  assert.equal(plain(fmtTime(at(0), true)), '12:00:07 AM')
  use('en-US', { clock: '24' })
  assert.deepEqual([at(0, 5), at(12), at(23, 59)].map((d) => fmtTime(d)), ['00:05', '12:00', '23:59'])
  assert.equal(fmtMinutes(1440), '00:00')
})

test('typed times', () => {
  for (const [text, min] of [['9', 540], ['9:30', 570], ['17.00', 1020], ['0930', 570], ['5 pm', 1020], ['12 am', 0], ['12:15 p.m.', 735], ['24:00', 0], ['2:05\u00a0PM', 845]] as const) assert.equal(parseTime(text), min, text)
  for (const text of ['', '25', '13 pm', '0 am', '9:60', 'noonish', '24:30']) assert.equal(parseTime(text), null, text)
  for (const clock of ['12', '24'] as const) { use('en-AU', { clock }); for (let m = 0; m < 1440; m++) assert.equal(parseTime(fmtMinutes(m)), m) }
})

test('dates in each order', () => {
  const day = at(14, 5)
  const all = () => [fmtDate(day), fmtDate(day, { weekday: 'long', month: 'long', year: true }), plain(fmtWhen(day))]
  use('en-US', { dates: 'dmy', clock: '24' })
  assert.deepEqual(all(), ['28 Dec', 'Monday 28 December 2026', '28 Dec 2026, 14:05'])
  use('en-GB', { dates: 'mdy', clock: '12' })
  assert.deepEqual(all(), ['Dec 28', 'Monday, December 28, 2026', 'Dec 28, 2026, 2:05 PM'])
  use('en-GB', { dates: 'ymd' })
  assert.deepEqual(all(), ['Dec 28', 'Monday, 2026-12-28', '2026-12-28, 14:05'])
})

test('as the computer does it', () => {
  const is = (l: string) => { const r = regionOf(l); return [r.hour12, r.dates, r.metric, r.currency] }
  assert.deepEqual(is('en-US'), [true, 'mdy', false, 'USD'])
  assert.deepEqual(is('en-AU'), [true, 'dmy', true, 'AUD'])
  assert.deepEqual(is('de-DE'), [false, 'dmy', true, 'EUR'])
  assert.deepEqual(is('sv-SE'), [false, 'ymd', true, 'SEK'])
  assert.deepEqual(is('ja-JP'), [false, 'ymd', true, 'JPY'])
  assert.equal(regionOf('not a locale').locale, 'en-US')
  assert.equal(regionOf('es-AR').currency, 'none')
})

test('play money: small, negative and huge, in several locales', () => {
  use('en-AU')
  assert.deepEqual([0, -0.4, 950, 9_999.6, 24_000, -24_500, 999_960, 694_800_000, 1.24e9, 999.996e9, 3e15].map((n) => fmtMoney(n)), ['$0', '$0', '$950', '$10,000', '$24.0k', '-$24.5k', '$1.00M', '$694.8M', '$1.24B', '$1.00T', '$3,000.00T'])
  assert.deepEqual([24_000, 1_500_000, 2e9].map((n) => fmtMoney(n, true)), ['$24k', '$1.5M', '$2B'])
  use('de-DE'); assert.deepEqual([fmtMoney(24_500), fmtMoney(-24_500)].map(plain), ['24,5k €', '-24,5k €'])
  use('nl-NL'); assert.equal(plain(fmtMoney(-24_500)), '€ -24,5k')
  use('en-IN'); assert.equal(fmtMoney(24_500), '₹24.5k')
  use('ar-EG', { currency: 'GBP' }); assert.match(fmtMoney(24_500), /24.5k/)
  use('en-US', { currency: 'none' }); assert.equal(fmtMoney(-24_500), '-24.5k')
  for (const c of CURRENCIES) { use('en-US', { currency: c }); assert.match(fmtMoney(24_500), /24\.5k/, c); assert.ok(currencyName(c).includes('(')) }
})

test('real costs are in US dollars whatever is chosen', () => {
  for (const currency of ['auto', 'EUR', 'none', 'AUD']) { use('en-AU', { currency }); assert.deepEqual([0, 0.004, 12.345, -5, 1234.5, 1e9].map(fmtUsd), ['US$0.00', 'US$0.00', 'US$12.35', '-US$5.00', 'US$1,235', 'US$1,000,000,000']) }
})

test('numbers, tokens and measures', () => {
  use('en-GB')
  assert.deepEqual([0, 950, 1234, 999_960, 1.25e6, 2e9].map(fmtTokens), ['0', '950', '1.2k', '1.0M', '1.3M', '2.0B'])
  assert.equal(fmtAmount(-12_345), '-12.3k')
  assert.equal(plain(fmtMeasure(100, 'km/h')), '100 km/h')
  use('de-DE', { units: 'imperial' })
  assert.equal(fmtNumber(12_345), '12.345')
  assert.deepEqual([fmtMeasure(100, 'km/h'), fmtMeasure(-40, '°C'), fmtMeasure(1, 'm', 1)].map(plain), ['62 mph', '-40 °F', '3,3 ft'])
})

test('settings from a file', () => {
  assert.deepEqual(cleanFormats(undefined), AS_COMPUTER)
  assert.deepEqual(cleanFormats({ clock: '12', dates: 'x', units: 4, currency: 'XXX', more: 1 }), { ...AS_COMPUTER, clock: '12' })
})

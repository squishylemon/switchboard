// How this computer writes times, dates, numbers and money: its own regional settings, which can differ from its language.
import { execFile } from 'node:child_process'
import { join } from 'node:path'
import { app, systemPreferences } from 'electron'
import { regionOf, type Region } from '../shared/format'

let known: Region | null = null

/** What's known so far. The locale is there at once. */
export const region = (): Region => (known ??= regionOf(app.getSystemLocale()))

/** Windows and macOS let people change single things, such as 24 hours with American dates. */
export async function readRegion(): Promise<Region> {
  const r = { ...region() }
  if (process.platform === 'win32') {
    const text = await new Promise<string>((done) => {
      execFile(join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'reg.exe'), ['query', 'HKCU\\Control Panel\\International'], { windowsHide: true, timeout: 5000 }, (err, out) => done(err ? '' : String(out)))
    })
    const get = (name: string) => new RegExp(`^\\s+${name}\\s+REG_SZ\\s+(.+?)\\s*$`, 'm').exec(text)?.[1]
    // Text in quotes isn't part of the pattern.
    const time = get('sShortTime')?.replace(/'[^']*'/g, '')
    if (time) r.hour12 = /h/.test(time)
    const date = get('sShortDate')?.replace(/'[^']*'/g, '').replace(/[^dMy]/g, '').replace(/(.)\1+/g, '$1').toLowerCase()
    if (date === 'dmy' || date === 'mdy' || date === 'ymd') r.dates = date
    const measure = get('iMeasure')
    if (measure) r.metric = measure !== '1'
  } else if (process.platform === 'darwin') {
    if (systemPreferences.getUserDefault('AppleICUForce24HourTime', 'boolean')) r.hour12 = false
    else if (systemPreferences.getUserDefault('AppleICUForce12HourTime', 'boolean')) r.hour12 = true
    const units = systemPreferences.getUserDefault('AppleMeasurementUnits', 'string')
    if (units) r.metric = units !== 'Inches'
  }
  return (known = r)
}

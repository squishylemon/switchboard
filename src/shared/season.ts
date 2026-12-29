/** The time of year the office decorates for, by the PC's own calendar. */
export type Season = 'christmas' | 'halloween' | 'easter'
/** By the calendar, always the same one, or none at all. */
export type SeasonChoice = 'auto' | Season | 'none'
export const SEASON_CHOICES: SeasonChoice[] = ['auto', 'christmas', 'halloween', 'easter', 'none']

/** Easter Sunday of a year in the Gregorian calendar (the Meeus/Jones/Butcher method). `month` counts from 1. */
export function easterOf(year: number): { month: number; day: number } {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d = Math.floor(b / 4)
  const g = Math.floor((8 * b + 13) / 25)
  const h = (19 * a + b - d - g + 15) % 30
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const n = h + l - 7 * m + 114
  return { month: Math.floor(n / 31), day: (n % 31) + 1 }
}

/** Days since 1970 of a date as the calendar on the wall shows it, so a change of clocks can't shift it. */
const dayNumber = (y: number, month: number, day: number): number => Date.UTC(y, month - 1, day) / 86_400_000

/** What the office is decorated for on a day, by local date; both ends count. */
export function seasonOf(d: Date, choice: SeasonChoice = 'auto'): Season | null {
  if (choice !== 'auto') return choice === 'none' ? null : choice
  const [y, month, day] = [d.getFullYear(), d.getMonth() + 1, d.getDate()]
  // 1 December to 6 January
  if (month === 12 || (month === 1 && day <= 6)) return 'christmas'
  // 15 October to 1 November
  if ((month === 10 && day >= 15) || (month === 11 && day === 1)) return 'halloween'
  // Two weeks before Easter Sunday to Easter Monday
  const e = easterOf(y)
  const from = dayNumber(y, month, day) - dayNumber(y, e.month, e.day)
  return from >= -14 && from <= 1 ? 'easter' : null
}

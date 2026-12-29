// What the window may change in the settings, and names on their way into a command line.
import { SEASON_CHOICES } from '../shared/season.ts'
import type { Settings } from '../shared/types'

/** Only settings that exist, with values of their kind. Anything else is left out. */
export function knownSettings(raw: unknown, defaults: Settings): Partial<Settings> {
  const patch: Record<string, unknown> = {}
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return patch
  const like = (v: unknown, as: unknown): boolean =>
    Array.isArray(as) ? Array.isArray(v) && v.every((x) => typeof x === 'string')
      : typeof v === typeof as && v !== null && !Array.isArray(v) && (typeof v !== 'number' || Number.isFinite(v)) && (typeof v !== 'string' || !/[\0\r\n]/.test(v))
  for (const [k, v] of Object.entries(raw)) {
    if (!Object.hasOwn(defaults, k)) continue
    const as = defaults[k as keyof Settings]
    if (!like(v, as)) continue
    patch[k] = as && typeof as === 'object' && !Array.isArray(as) ? Object.fromEntries(Object.entries(v as object).filter(([n, x]) => Object.hasOwn(as, n) && like(x, (as as unknown as Record<string, unknown>)[n]))) : v
  }
  return patch as Partial<Settings>
}

const CHECKED = ['keepAgents', 'keepAwakeWaiting', 'officeSeason', 'officeSnow', 'spellCheck', 'spellLanguage'] as const

/** The settings since 0.4.1 from a file, with what they are at first for whatever isn't one. */
export function cleanSettings(raw: unknown, defaults: Settings): Pick<Settings, (typeof CHECKED)[number]> {
  const known = knownSettings(raw, defaults)
  if (!SEASON_CHOICES.includes(known.officeSeason!)) delete known.officeSeason
  return Object.fromEntries(CHECKED.map((k) => [k, known[k] ?? defaults[k]])) as Pick<Settings, (typeof CHECKED)[number]>
}

/** A name for a window's title that `start` in cmd.exe gets between quotes: without what ends them, or means something there. */
export const forTitle = (name: string): string => name.replace(/["%^&<>|!\x00-\x1f\x7f]/g, '')

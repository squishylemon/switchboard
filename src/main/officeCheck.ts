// Checks on what the office view sends, so that nothing odd ends up in an office's file.
import { LEGENDS } from '../shared/legends'
import {
  CAR, CAR_MODS, LIVELINESS, NO_MODS, PIECES, uniform, plateText, RATE_MAX, RATE_MIN, ROLE, TRAITS,
  type Candidate, type CarMods, type CarSpec, type HairStyle, type Hat, type Helper, type HelperShift, type Hours, type Liveliness, type LookSpec, type Outfit, type Piece, type Trait
} from '../shared/office'
import { BUDGET, IDEAS_MODES, LEVELS, MOST, type Budget, type IdeasMode } from '../shared/budget'
import type { Effort } from '../shared/types'

const STYLES: HairStyle[] = ['short', 'long', 'bun', 'curly', 'spiky', 'bald', 'ponytail', 'bob']
const OUTFITS: Outfit[] = ['overalls', 'tee', 'hoodie', 'blazer', 'dress', 'stripes']
const HATS: Hat[] = ['none', 'straw', 'cap', 'beanie', 'beret']
const EFFORTS: Effort[] = ['default', 'low', 'medium', 'high', 'xhigh', 'max']

const one = <T>(v: unknown, of: readonly T[], or: T): T => (of.includes(v as T) ? (v as T) : or)
const index = (v: unknown, max = 40): number => (Number.isInteger(v) && (v as number) >= 0 && (v as number) < max ? (v as number) : 0)
export const words = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')
const HEX = /^#[0-9a-f]{6}$/i

export function asLook(v: any): LookSpec {
  return {
    hair: index(v?.hair), style: one(v?.style, STYLES, 'short'), skin: index(v?.skin), outfit: one(v?.outfit, OUTFITS, 'tee'), top: index(v?.top), pants: index(v?.pants),
    hat: one(v?.hat, HATS, 'none'), hatColor: index(v?.hatColor), glasses: v?.glasses === true, beard: v?.beard === true
  }
}

/** A new car of a model that exists, without extras: those are bought. */
export function asCar(v: any): CarSpec {
  const model = Object.hasOwn(CAR, String(v?.model)) ? CAR[v.model] : CAR.pebble
  return { kind: model.kind, color: index(v?.color, 30), extra: one(v?.extra, ['none', 'stripes', 'rack', 'taxi', 'flowers'] as const, 'none'), model: model.id, mods: NO_MODS }
}

/** The extras in `v` that exist. */
export function asMods(v: any): Partial<CarMods> {
  const out: Record<string, unknown> = {}
  if (v?.underglow === null || (typeof v?.underglow === 'string' && HEX.test(v.underglow))) out.underglow = v.underglow
  for (const k of Object.keys(CAR_MODS) as (keyof typeof CAR_MODS)[]) if (CAR_MODS[k].some((m) => m.id === v?.[k])) out[k] = v[k]
  if (Number.isInteger(v?.second) && v.second >= 0 && v.second < 9) out.second = v.second
  if (typeof v?.plate === 'string') out.plate = plateText(words(v.plate, 40))
  if (typeof v?.electric === 'boolean') out.electric = v.electric
  return out as Partial<CarMods>
}

/** `motto`: a legend's, for the note on their monitor. */
export function asCandidate(v: any): Candidate & { motto?: string } {
  if (!Object.hasOwn(ROLE, String(v?.role))) throw new Error('Pick a main skill.')
  const name = words(v?.name, 16)
  if (!name) throw new Error('Give them a name.')
  const traits = (Array.isArray(v?.traits) ? v.traits : []).filter((t: unknown) => typeof t === 'string' && Object.hasOwn(TRAITS, t)) as Trait[]
  const car = asCar(v?.car)
  // A legend looks and is the way the list says, whatever was sent.
  const legend = LEGENDS.find((l) => l.id === v?.legend && l.role === v.role)
  // Nobody comes in a car the studio didn't see them pay for.
  return { name, role: v.role, look: legend?.look ?? asLook(v?.look), ...(legend ? { legend: legend.id, motto: legend.motto } : {}), car: CAR[car.model!].super ? asCar({ ...car, model: 'pebble' }) : car, traits: legend?.traits ?? [...new Set(traits)].slice(0, 4), seed: Number.isFinite(v?.seed) ? Math.floor(Math.abs(v.seed)) % 2 ** 32 : 1 }
}

export function asTerms(v: any): { model: string; effort: Effort } {
  const model = words(v?.model, 80)
  return { model: /^[\w.:[\]/-]*$/.test(model) ? model : '', effort: one(v?.effort, EFFORTS, 'default') }
}

export function asRate(v: unknown): number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) throw new Error('Say how much a day.')
  if (v > RATE_MAX * 2) throw new Error(`Nobody here earns more than ${(RATE_MAX * 2) / 1e6}M a day.`)
  return Math.max(RATE_MIN / 4, Math.round(v / 1000) * 1000)
}

export function asHours(v: any): Hours {
  const days = [...new Set((Array.isArray(v?.days) ? v.days : []).filter((d: unknown) => Number.isInteger(d) && (d as number) >= 0 && (d as number) < 7) as number[])].sort()
  const minute = (n: unknown) => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= 1440
  if (!days.length) throw new Error('Pick at least one working day.')
  if (!minute(v?.from) || !minute(v?.to) || v.from === v.to || v.from === 1440) throw new Error('Those working hours don’t add up.')
  return { days, from: v.from, to: v.to }
}

export const asBudget = (v: any): Budget => ({ choice: one(v?.choice, ['auto', ...LEVELS] as const, BUDGET.choice), most: one(v?.most, MOST, BUDGET.most) })
export const asLife = (v: unknown): Liveliness => one(v, LIVELINESS, 'lively')
export const asShift = (v: unknown): HelperShift => one(v, ['team', 'evening'] as const, 'team')
/** Somebody for the house: a name, a face and the uniform. Nothing else that was sent is kept. */
export function asHelper(v: any): Pick<Helper, 'name' | 'look' | 'shift'> {
  const name = words(v?.name, 16)
  if (!name) throw new Error('Give them a name.')
  return { name, look: uniform(asLook(v?.look)), shift: asShift(v?.shift) }
}
/** From a file: one janitor at most, with what they need. */
export function asHelpers(v: unknown): Helper[] | undefined {
  const h = Array.isArray(v) ? v.find((x) => words(x?.name, 16) && /^[\w-]{1,40}$/.test(String(x?.id))) : null
  return h ? [{ id: String(h.id), ...asHelper(h), hiredAt: Number(h.hiredAt) || 0, ...(Number(h.left) > 0 ? { left: Number(h.left) } : {}) }] : undefined
}
export const asIdeas = (v: unknown): IdeasMode => one(v, IDEAS_MODES, 'ask')

export function asPiece(v: unknown): Piece {
  if (!PIECES.includes(v as Piece)) throw new Error('That isn’t for sale.')
  return v as Piece
}

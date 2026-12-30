// Pay and staff that look after themselves: what the player can choose, what the rules remember, and their figures.
// The rules are in main/officeStaff.ts. They're fixed, and no model decides anything.
// With .ts, so that plain Node can load this file for its tests.
import type { Gift } from './gifts'
import { isWorkTime, type Bond, type Hours, type RoleId, type Worker } from './office.ts'
import type { PetBond } from './pets'

const DAY = 86_400_000

export type Say = 'off' | 'suggest' | 'auto'
export const SAYS: Say[] = ['off', 'suggest', 'auto']

export interface StaffRules {
  /** 'off': the player answers. */
  raises: 'off' | 'auto'
  hiring: Say
  leaving: Say
  /** Nobody is hired by itself or suggested beyond this many people. Null until hiring by itself is switched on. */
  most: number | null
}
export const NEW_STUDIO: StaffRules = { raises: 'auto', hiring: 'suggest', leaving: 'off', most: null }
/** A studio from before 0.5.0: nothing starts until the player says so. */
export const OLD_STUDIO: StaffRules = { raises: 'off', hiring: 'off', leaving: 'off', most: null }

/** The figures in the rules. */
export const RULE = {
  /** A raise is accepted up to this much of what's fair, and once in so many days. */
  over: 1.1, raiseDays: 7,
  /** Days of pay and rent the safe must cover after a raise or a hire. */
  safeDays: 14,
  /** Jobs that needed a skill nobody has, within so many days. */
  missing: 3, missingDays: 14,
  /** Times everybody with a skill had been busy for so long, within so many days. */
  busy: 5, busyDays: 7, busyMs: 10 * 60_000,
  hiresADay: 1, hiresAWeek: 2,
  /** Active days: the ones on which the studio finished a job. */
  idle: 20, idleAlone: 45, settling: 14,
  /** Without a job for this many active days, somebody counts as unused when the money is short. */
  unused: 5,
  /** In debt by this many days of pay, on so many days in a row. */
  debtPay: 7, debtDays: 3,
  /** Time between the notice and the goodbye in which the studio is open and pay runs. */
  notice: DAY,
  leaveDays: 7, skillDays: 30, noDays: 30, keepDays: 30, undoDays: 7, formerDays: 60
} as const

/** A job that a skill was missing for. */
export interface Need {
  /** The Agent call. */
  id: string
  at: number
  role: RoleId
  kind: 'missing' | 'busy'
}

/** Something the rules would do. */
export interface Hint {
  role: RoleId
  /** Who it's about, when it's about letting go. */
  who: string | null
  why: string
  /** Why it doesn't happen yet. */
  wait?: string
}

export type StaffKind = 'raise' | 'later' | 'hire' | 'undo' | 'notice' | 'kept' | 'leave' | 'back'
/** A line in the books. */
export interface StaffEntry {
  at: number
  kind: StaffKind
  who: string
  name: string
  role: RoleId
  why: string
  /** By the rules, not by the player. */
  own: boolean
}

/** Somebody who left, with everything it takes to come back. */
export interface Former {
  worker: Worker
  at: number
  why: string
  bonds: Record<string, Bond>
  gifts: Gift[]
  /** Signs of the bays they parked in, and what the pets made of them. */
  bays: string[]
  pets: Record<string, PetBond>
}

export interface Staff extends StaffRules {
  needs: Need[]
  /** The latest active days, as in the books, oldest first. */
  active: string[]
  /** Days in a row with too much debt, and the last of them. */
  debt: { days: number; last: string }
  /** When the player said no to a suggestion, by noKey. */
  no: Record<string, number>
  hire: Hint | null
  go: Hint | null
  /** The money is short, but everybody is needed. */
  short: string | null
  /** Oldest first. */
  log: StaffEntry[]
  former: Former[]
}

/** What the rules keep about a worker, besides their record. */
export interface Terms {
  /** Marked "Stays": for good, or until then. */
  stays?: true | number
  /** They leave once the studio has been open for `left` more ms while pay ran. */
  notice?: { at: number; why: string; left: number; rule: 'idle' | 'money' }
  /** Their last raise, and until when they don't ask again. */
  raisedAt?: number
  again?: number
  /** Hired by the rules: what was paid, and the desk that was bought for them. */
  ruled?: { at: number; fee: number; desk: number; item: string | null; why: string }
}

export const noKey = (kind: 'hire' | 'go' | 'short', what = ''): string => `${kind}:${what}`
export const staysNow = (w: Terms, now: number): boolean => w.stays === true || (w.stays ?? 0) > now
export const canUndo = (w: Terms, now: number): boolean => !!w.ruled && now - w.ruled.at < RULE.undoDays * DAY
export const backUntil = (f: Pick<Former, 'at'>): number => f.at + RULE.formerDays * DAY
/** Whether something about letting go waits for the player. */
export const goWaits = (s: { staff: Staff; workers: Worker[] }): boolean => !!s.staff.go || !!s.staff.short || s.workers.some((w) => w.notice)

/** The earliest day somebody's notice can be over, if somebody works whenever the studio is open. Null when that's far away. */
export function lastDay(s: { hours: Hours }, now: number, left: number): number | null {
  const step = 15 * 60_000
  for (let t = now; t < now + 60 * DAY; t += step) {
    if (left <= 0) return t
    if (isWorkTime(s, t)) left -= step
  }
  return null
}

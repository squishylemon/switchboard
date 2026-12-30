// The starting loan: money a small studio gets once, to have a few more people from the beginning.
// It isn't the overdraft for wages the safe couldn't cover (`loan` in office.ts): that comes before
// anything the studio buys. This one is there to be spent, and goes back in small parts by itself.
import { BUILDINGS, freeFunds, HIRE_FEE, ITEM, LITTLE, owed, type OfficeState, type Placed } from './office.ts'

const K = 1e3
export const START = {
  /** The most people it's for. With the first one, who is free, they fill the garage. */
  most: 3,
  /** For each of them on top of the hiring and the desk: about six hours of pay. */
  pay: 25 * K,
  /** What it costs, once. It's known from the beginning and never grows. */
  fee: 0.1,
  /** The part of the income that goes back, and the most of the safe that one payday takes for it. */
  share: 0.1
} as const

export interface StartLoan {
  at: number
  /** How many people it was meant for. */
  people: number
  got: number
  /** `got` and the fee. */
  back: number
  /** Still to pay back. At 0 it's over, and there's no second one. */
  left: number
  /** The part of the income since the last payday that goes back on the next. */
  due: number
}

export interface StartOffer {
  people: number
  got: number
  back: number
}

type Small = Pick<OfficeState, 'tier' | 'hired' | 'funds' | 'loan' | 'start'> & { workers: readonly unknown[]; items: readonly Pick<Placed, 'item' | 'worker'>[] }

/**
 * What a studio can choose from now, the smallest first: only in the garage, only while it never had one, and
 * only as much as it has room for and couldn't pay itself. `people` come on top of the first, who is free.
 */
export function startOffers(s: Small): StartOffer[] {
  if (s.start || s.tier > 0 || s.loan >= LITTLE) return []
  const first = s.hired ? 0 : 1
  const desks = Math.max(0, s.items.filter((i) => i.item === 'desk' && !i.worker).length - first)
  const room = Math.min(START.most, BUILDINGS[s.tier].staff - s.workers.length - first)
  return Array.from({ length: Math.max(0, room) }, (_, i) => {
    const people = i + 1
    const got = people * (HIRE_FEE + START.pay) + Math.max(0, people - desks) * ITEM.desk.price
    return { people, got, back: Math.round(got * (1 + START.fee)) }
  }).filter((o) => o.got > freeFunds(s))
}

export const startLoan = (o: StartOffer, at: number): StartLoan => ({ at, people: o.people, got: o.got, back: o.back, left: o.back, due: 0 })

/** The part of a delivery that goes back: a tenth, and only of what's left after the wages and bills that are open. */
export const dueOf = (s: Pick<OfficeState, 'workers' | 'manager' | 'rent' | 'loan'>, income: number): number =>
  Math.max(0, Math.min(income * START.share, income - (owed(s) - s.loan)))

/** What goes back on a payday, once everybody has their pay: nothing while the bank covers wages, and never more than a tenth of the safe. */
export function partOf(s: Pick<OfficeState, 'funds' | 'loan' | 'start'>): number {
  if (!s.start?.left || s.loan >= LITTLE) return 0
  const part = Math.min(s.start.left, s.start.due, Math.max(0, s.funds) * START.share)
  // The last crumb goes with it.
  return s.start.left - part < LITTLE ? Math.min(s.start.left, Math.max(0, s.funds)) : part
}

/** From a file, where anything can be. A studio that never had one has none. */
export function asStart(raw: unknown): StartLoan | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const r = raw as Record<string, unknown>
  const n = (v: unknown, most = Infinity) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(most, v)) : 0)
  const back = n(r.back)
  const left = n(r.left, back)
  return { at: n(r.at), people: n(r.people), got: n(r.got), back, left, due: n(r.due, left) }
}

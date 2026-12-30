// When a studio's pay and rent run: while Claude or an agent works in one of its sessions, and for a
// little while after, longer while a command of theirs still runs in the background. Not while everybody waits for a
// limit or for the user, and not for a server that somebody left running.
// With .ts, so that plain Node can run its tests.
import type { PayClockState } from '../shared/office.ts'
import type { SessionRuntime } from '../shared/types.ts'

/** Pay runs on for so long after the last work, so that a short pause isn't one. */
export const GRACE = 10 * 60_000
/** With nothing but a command in the background, pay stops so long after Claude or an agent last did something. */
export const ALONE = 30 * 60_000
/** After a longer gap between two counts the computer was asleep. The studio was too: no wages, no rent. */
export const CLOSED_MS = 5 * 60_000

/** What a session is up to, as far as pay goes. */
export type Activity = 'work' | 'background' | 'limit' | 'later' | 'asks'

export function activityOf(rt: Pick<SessionRuntime, 'status' | 'pending' | 'agents' | 'backgroundTasks' | 'continuing'>): Activity | null {
  // Whoever waits for an agent that waits for the user is waiting too.
  const held = new Set<string>()
  let claude = rt.pending.some((p) => !rt.agents.some((a) => p.agent && a.taskId === p.agent))
  for (let a of rt.pending.map((p) => rt.agents.find((x) => p.agent && x.taskId === p.agent))) {
    while (a && !held.has(a.toolUseId)) {
      held.add(a.toolUseId)
      if (a.background) break
      if (!a.by) claude = true
      a = rt.agents.find((x) => x.toolUseId === a!.by)
    }
  }
  const running = rt.agents.filter((a) => a.status === 'running')
  if (running.some((a) => !held.has(a.toolUseId)) || (['starting', 'running', 'waiting'].includes(rt.status) && !claude)) return 'work'
  // A server that Claude left running is no reason to pay while a limit or an error keeps Claude from going on.
  if (!rt.continuing && rt.status !== 'error' && rt.backgroundTasks > running.length) return 'background'
  if (rt.continuing) return rt.continuing.limit === 'busy' || rt.continuing.limit === 'closed' ? 'later' : 'limit'
  return rt.pending.length ? 'asks' : null
}

/** One studio's clock. Whoever changes it counts up to that moment first. */
export class PayClock {
  private doing = new Map<string, Activity>()
  /** Sessions whose next message waits for a limit. */
  private queued = new Set<string>()
  /** When Claude or an agent last did something, and until when a short pause is paid. A restart begins without either. */
  private last = 0
  private to = 0

  private has(...of: Activity[]): boolean {
    return [...this.doing.values()].some((a) => of.includes(a))
  }

  is(sessionId: string): Activity | null {
    return this.doing.get(sessionId) ?? null
  }

  set(sessionId: string, a: Activity | null, now: number): void {
    const worked = this.has('work'), ran = this.has('background')
    if (a) this.doing.set(sessionId, a)
    else this.doing.delete(sessionId)
    if (this.has('work')) return
    if (worked) {
      this.last = now
      this.to = now + GRACE
    } else if (ran && !this.has('background')) this.to = Math.max(this.to, Math.min(now + GRACE, this.last + ALONE))
  }

  waits(sessionId: string): boolean {
    return this.queued.has(sessionId)
  }

  queue(sessionId: string, on: boolean): void {
    this.queued[on ? 'add' : 'delete'](sessionId)
  }

  /** When pay stops if nobody does anything more. */
  private get end(): number {
    return this.has('work') ? Infinity : this.has('background') ? Math.max(this.to, this.last + ALONE) : this.to
  }

  runs(now: number): boolean {
    return now < this.end
  }

  /** How much of the time since `from` is paid, and when that part ends. */
  since(from: number, now: number): { ms: number; end: number } {
    // The clock may have been ahead.
    this.last = Math.min(this.last, now)
    this.to = Math.min(this.to, now + GRACE)
    const end = Math.min(now, this.end)
    return { ms: now - from > CLOSED_MS ? 0 : Math.max(0, end - from), end }
  }

  state(now: number): PayClockState {
    const runs = this.runs(now)
    if (runs) return { runs, why: this.has('work') ? 'work' : this.has('background') ? 'background' : 'pause' }
    return { runs, why: this.has('limit') || this.queued.size ? 'limit' : this.has('later') ? 'later' : this.has('asks') ? 'asks' : this.has('background') ? 'command' : 'idle' }
  }
}

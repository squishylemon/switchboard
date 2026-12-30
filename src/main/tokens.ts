// The tokens of each account with their times, and the readings of its limits (see shared/allowance.ts). In a file of
// its own: it's larger than the rest of what Switchboard keeps, and can be made again from the daily sums.
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { addReading, addTokens, forgetReadings, newLog, tokenView, type TokenLog, type TokenView } from '../shared/allowance'
import type { AccountUsage, DayStats } from '../shared/types'
import { dataDir } from './paths'

type Days = Record<string, DayStats>

class Tokens {
  private file = join(dataDir(), 'tokens.json')
  private logs: Record<string, TokenLog> = {}
  private timer: NodeJS.Timeout | null = null
  private dirty = false

  constructor() {
    try {
      const read = JSON.parse(readFileSync(this.file, 'utf8'))
      for (const [id, l] of Object.entries(read) as [string, TokenLog][]) if (l && [l.total, l.rows, l.five, l.week].every(Array.isArray) && l.total.length === 5) this.logs[id] = l
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') console.error('tokens.json unreadable, starting again from the daily sums', e)
    }
  }

  /** `days`: the daily sums of the account, without what is being added. */
  private log(id: string, days: Days): TokenLog {
    return (this.logs[id] ??= newLog(days, Date.now()))
  }

  add(id: string, delta: Partial<DayStats>, days: Days): void {
    addTokens(this.log(id, days), delta, Date.now())
    this.save()
  }

  reading(id: string, u: AccountUsage, days: Days): void {
    addReading(this.log(id, days), u, Date.now())
    this.save()
  }

  /** Somebody else signed in: what was read belongs to other limits. */
  forget(id: string): void {
    if (!this.logs[id]) return
    forgetReadings(this.logs[id])
    this.save()
  }

  remove(id: string): void {
    delete this.logs[id]
    this.save()
  }

  view(id: string, u: AccountUsage | null, days: Days): TokenView {
    return tokenView(this.log(id, days), u, Date.now())
  }

  private save(): void {
    this.dirty = true
    this.timer ??= setTimeout(() => this.flush(), 3000)
  }

  flush(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    if (!this.dirty) return
    try {
      writeFileSync(this.file + '.tmp', JSON.stringify(this.logs, (_k, v) => (typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v)))
      renameSync(this.file + '.tmp', this.file)
      this.dirty = false
    } catch (e) {
      // A virus scanner or a backup can hold the file for a moment. The next change or the next few seconds try again.
      console.error('tokens.json couldn’t be saved', e)
      this.timer = setTimeout(() => this.flush(), 5000)
    }
  }
}

export const tokens = new Tokens()

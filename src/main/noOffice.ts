// Switchboard Lite has no studio, but a session can come from one: both editions share their sessions.
// What was said there tells Claude to leave the work to a team, so it hears once that the team is gone.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { GOODBYE, GUARDED, LEFT, type Studio, type Team } from './officeTeam'
import { dataDir } from './paths'
import { guardStrangers, strangersIn } from './strangers'

const nothing = () => {}

export class NoOffice implements Studio {
  /** Sessions of the studio that haven't been told yet. */
  private sessions = new Set<string>()

  constructor() {
    const dir = join(dataDir(), 'offices')
    const files = [join(dataDir(), 'office.json'), ...(existsSync(dir) ? readdirSync(dir).filter((f) => /^[ps]-[\w-]+\.json$/.test(f)).map((f) => join(dir, f)) : [])]
    for (const f of files) {
      try {
        const { sessions = [], left = [] } = JSON.parse(readFileSync(f, 'utf8'))
        for (const s of [...sessions, ...left]) this.sessions.add(s)
      } catch {
        /* there never was a studio */
      }
    }
  }

  team(sessionId: string): Team | null {
    return strangersIn(sessionId).length ? GUARDED : this.sessions.has(sessionId) ? LEFT : null
  }

  hook(sessionId: string, id: string, input: any): Record<string, unknown> {
    const no = guardStrangers(sessionId, id, input)
    if (no) return no
    if (id !== 'prompt' || !this.sessions.delete(sessionId)) return {}
    return { hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: GOODBYE } }
  }

  bind = nothing
  assign = nothing
  joined = nothing
  knows = nothing
  called = (_sessionId: string, type: string): string => type
  compacted = nothing
  run = nothing
  item = nothing
  usage = nothing
  runtime = nothing
}

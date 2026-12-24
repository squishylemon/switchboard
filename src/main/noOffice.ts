// Switchboard Lite has no studio, but a session can come from one: both editions share their sessions.
// What was said there tells Claude to leave the work to a team, so it hears once that the team is gone.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { GOODBYE, LEFT, type Studio, type Team } from './officeTeam'
import { dataDir } from './paths'

const nothing = () => {}

export class NoOffice implements Studio {
  /** Sessions of the studio that haven't been told yet. */
  private sessions = new Set<string>()

  constructor() {
    try {
      const { sessions = [], left = [] } = JSON.parse(readFileSync(join(dataDir(), 'office.json'), 'utf8'))
      this.sessions = new Set([...sessions, ...left])
    } catch {
      /* there never was a studio */
    }
  }

  team(sessionId: string): Team | null {
    return this.sessions.has(sessionId) ? LEFT : null
  }

  hook(sessionId: string, id: string): Record<string, unknown> {
    if (id !== 'prompt' || !this.sessions.delete(sessionId)) return {}
    return { hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: GOODBYE } }
  }

  assign = nothing
  joined = nothing
  compacted = nothing
  run = nothing
  item = nothing
  usage = nothing
  runtime = nothing
}

// Sessions Switchboard starts by itself, for one job of the Marketer or the Support specialist (see
// outreach/duty.ts). Claude in them can do one thing: hand that job to that person. The job is put in
// here, so it can't be changed on the way and costs nothing to repeat. Once the user writes in such a
// session, it's an ordinary one.
import type { Role } from '../shared/outreach'
import type { SpawnSpec } from './cli'
import { store } from './store'

export interface OwnWork {
  role: Role
  /** The person's id in the studio. */
  worker: string
  title: string
  job: string
}

const KEEP = 200

export const ownWorkOf = (sessionId: string): OwnWork | null => (Object.hasOwn(store.data.ownWork, sessionId) ? store.data.ownWork[sessionId] : null)

export function setOwnWork(sessionId: string, work: OwnWork): void {
  const all = store.data.ownWork
  all[sessionId] = work
  // The newest are at the end.
  for (const old of Object.keys(all).slice(0, -KEEP)) delete all[old]
  store.flush()
}

/** The user has taken over. */
export function endOwnWork(sessionId: string): void {
  if (!ownWorkOf(sessionId)) return
  delete store.data.ownWork[sessionId]
  store.save()
}

/** The CLI's restricted mode leaves out everybody's settings, plugins and connectors, and there are no tools but these: fewer tokens, and nothing else to do. */
export const ownSpec = (spec: SpawnSpec): SpawnSpec => ({ ...spec, permissionMode: 'default', allowRules: [], tools: 'Agent,Read,Glob,Grep', restricted: true, mcpConfig: null, instructionsFile: null })

/**
 * What Switchboard's hook says before a call, for whoever leads such a session: only the call the studio has
 * put the job in goes on. Also when the studio isn't there, or fails.
 */
export function ownAnswer(sessionId: string, input: any, answer: Record<string, unknown>): Record<string, unknown> {
  if (input?.hook_event_name !== 'PreToolUse' || input.agent_id || !ownWorkOf(sessionId)) return answer
  const said = answer.hookSpecificOutput as Record<string, unknown> | undefined
  if (said?.permissionDecision === 'deny' || (/^(?:Agent|Task)$/.test(String(input.tool_name)) && said?.updatedInput)) return answer
  return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: 'This isn’t possible here. End with one short sentence.' } }
}

export const ownText = (title: string, agent: string): string => `${title}

Switchboard started this by itself. Start the agent "${agent}" with the Agent tool, once, with the prompt "Your job": Switchboard puts the whole job in its place. Do nothing else. When the agent is through, end with one short sentence.`

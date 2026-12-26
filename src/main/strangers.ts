// Agents that read what strangers wrote, by session. Their conversations stay closed for good: also
// when the studio has left the session, the office is gone, or Switchboard Lite opens it.
import { looksIntoOurs, namesOurs } from './ours'
import { store } from './store'

const KEEP = 1000

export const strangersIn = (sessionId: string): string[] => (Object.hasOwn(store.data.strangers, sessionId) ? store.data.strangers[sessionId] : [])

export function noteStranger(sessionId: string, agent: string): void {
  const known = strangersIn(sessionId)
  if (known.includes(agent)) return
  const all = store.data.strangers
  // The newest sessions are at the end.
  delete all[sessionId]
  all[sessionId] = [...known, agent]
  for (const old of Object.keys(all).slice(0, -KEEP)) delete all[old]
  store.save()
}

const CLOSED = 'What the Support specialist read comes from strangers, so its record stays closed. The user can look under “Marketing & support”.'
const deny = (why: string): Record<string, unknown> => ({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: why } })

/** One of them went on in the background and is through: Claude Code would tell Claude in its words. */
export function lateWords(sessionId: string, id: string, input: any): Record<string, unknown> | null {
  if (id !== 'prompt' || !/^\s*<task-notification>/.test(String(input?.prompt))) return null
  const task = /<task-id>([^<]*)</.exec(input.prompt)?.[1]?.trim()
  return task && strangersIn(sessionId).includes(task) ? { decision: 'block', reason: 'The Support specialist went on in the background and is through. What it wrote is under “Marketing & support”.' } : null
}

/** A call that would open one of their records, or write to one of them. */
export function toStranger(sessionId: string, input: any): Record<string, unknown> | null {
  const ids = strangersIn(sessionId)
  if (!ids.length) return null
  const { to, recipient } = input.tool_input ?? {}
  // A message to somebody else can name one of them.
  const said = input.tool_name === 'SendMessage' ? `${to} ${recipient}` : JSON.stringify(input.tool_input ?? '')
  return ids.some((id) => said.includes(id)) ? deny(CLOSED) : null
}

/** What the hooks answer in a session without a team. */
export function guardStrangers(sessionId: string, id: string, input: any): Record<string, unknown> | null {
  const late = lateWords(sessionId, id, input)
  if (late || id !== 'before') return late
  // Started again without the team, it could have every tool.
  if (input?.agent_id && strangersIn(sessionId).includes(String(input.agent_id))) return deny('The studio no longer works on this conversation, and your job in it is over. End with one short sentence.')
  if (!strangersIn(sessionId).length) return null
  if (input?.tool_name === 'Grep' && looksIntoOurs('Grep', input.tool_input, String(input.cwd ?? ''), [String(input.cwd ?? '')])) return deny(CLOSED)
  return toStranger(sessionId, input) ?? askFirst(input)
}

/** Only a second barrier: a command has many ways to name a file. */
export function askFirst(input: any): Record<string, unknown> | null {
  if (typeof input?.tool_input?.command !== 'string' || !namesOurs(input.tool_input.command)) return null
  return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: 'This command names Switchboard’s own data, or the records of agents.' } }
}

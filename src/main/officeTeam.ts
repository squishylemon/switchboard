// What the studio tells Claude: who works there, how to split a request between them, and what the
// user thinks of their work. The main session is the manager; each worker is a custom agent.
import { ROLE, roleName, type Feedback, type Job, type Live, type Worker } from '../shared/office'
import { AGENT_TOOLS, COMMAND_TOOLS, EDIT_TOOLS } from '../shared/tools'
import type { AgentRun, SessionRuntime, TranscriptItem } from '../shared/types'

/** For the `initialize` request: the workers as agents, and the hooks Switchboard answers. */
export interface Team {
  /** Changes when the agents do, which takes a new CLI process. */
  key: string
  agents: Record<string, unknown>
  hooks: Record<string, unknown>
}

/** What the session runner asks of the studio, and what it tells it. */
export interface Studio {
  assign(sessionId: string, on: boolean): void
  team(sessionId: string): Team | null
  joined(sessionId: string): void
  hook(sessionId: string, id: string, input: any): Record<string, unknown>
  compacted(sessionId: string): void
  run(sessionId: string, a: AgentRun, input?: any): void
  item(sessionId: string, item: TranscriptItem, agent?: string): void
  usage(sessionId: string, messageId: string, u: any, agent?: string): void
  runtime(rt: SessionRuntime): void
}

export const agentName = (w: Pick<Worker, 'agents'>): string => w.agents[w.agents.length - 1]

const HOOKS = Object.fromEntries(
  [['UserPromptSubmit', 'prompt'], ['PreToolUse', 'before'], ['PostToolUse', 'after'], ['SubagentStart', 'start'], ['SubagentStop', 'stop']].map(([event, id]) => [event, [{ hookCallbackIds: [id] }]])
)

function instructions(w: Worker): string {
  const r = ROLE[w.role]
  return `You are ${w.name}, the ${roleName(w.role)} of a small studio. Your main skill is ${r.skill}.

${r.craft}

How you work here:
- The studio's manager gives you one job at a time. Your last message is the report they get, and the only thing they see, so put in it what you did, which files you changed, how you checked it, and what is still open.
- Stay with your main skill. If a job also needs somebody else's, do your own part well and say in the report what is left for whom. Small things in your way you can do yourself.
- Others may be working in the same folder at the same time. Change only the files your job needs, and never undo a change you didn't make.
- Check your work before you report it as done: run it, test it or look at the result. If something doesn't work, say so.
- The user leads the studio and sometimes stops by your desk. What they say reaches you as feedback from your lead: act on it straight away.`
}

/** The team of a session the studio doesn't work in any more: nobody, and a last word about it. */
export const LEFT: Team = { key: 'left', agents: {}, hooks: { UserPromptSubmit: [{ hookCallbackIds: ['prompt'] }] } }
export const GOODBYE = 'The user took this session away from the studio. Its people can’t be reached from here any more, so from now on do the work yourself, as you normally would. What you were told about managing the studio no longer applies.'

export function teamOf(workers: Worker[]): Team {
  const agents = Object.fromEntries(workers.map((w) => {
    const r = ROLE[w.role]
    return [agentName(w), {
      description: `${w.name}, ${roleName(w.role)} at the studio. Main skill: ${r.skill}. Use for every job of that kind.`,
      prompt: instructions(w),
      disallowedTools: ['Agent', 'Task'],
      ...(w.model ? { model: w.model } : {}),
      ...(w.effort !== 'default' ? { effort: w.effort } : {})
    }]
  }))
  return { key: `team ${JSON.stringify(agents)}`, agents, hooks: HOOKS }
}

const ago = (ms: number) => (ms < 90_000 ? 'just now' : ms < 5_400_000 ? `${Math.round(ms / 60_000)} min ago` : `${Math.round(ms / 3_600_000)} h ago`)

/** One line per worker: what they're for, and whether they're free. */
function roster(workers: Worker[], live: (id: string) => Live | undefined, jobs: Job[], sessionId: string, full: boolean): string {
  const now = Date.now()
  return workers.map((w) => {
    const r = ROLE[w.role]
    const l = live(w.id)
    const last = jobs.findLast((j) => j.worker === w.id && j.sessionId === sessionId && j.status !== 'running' && j.agentId)
    const bits = [l?.working ? `busy with "${l.job}"` : 'free']
    if (last) bits.push(`last job here: "${last.title}" (agent id ${last.agentId}, ${last.status} ${ago(now - (last.endedAt ?? now))}${last.context ? `, ${Math.round(last.context * 100)}% of its context used` : ''})`)
    if (w.energy < 25) bits.push('overworked: prefer someone else with the same skill if there is one')
    return `- ${agentName(w)}: ${w.name}, ${roleName(w.role)}${full ? `. Main skill: ${r.skill}` : ''}. ${bits.join('; ')}.`
  }).join('\n')
}

/** What the manager is told with a message from the user. The whole of it the first time, then only what's new. */
export function brief(o: { studio: string; workers: Worker[]; live: (id: string) => Live | undefined; jobs: Job[]; sessionId: string; full: boolean; notes: Feedback[] }): string {
  const notes = o.notes.length ? `\n\nWhat the user thinks of how you run the studio:\n${o.notes.map(said).join('\n')}` : ''
  if (!o.workers.length) return `Nobody works at "${o.studio}", the user's studio in Switchboard, yet. Until they hire somebody, do the work yourself.${notes}`
  const team = roster(o.workers, o.live, o.jobs, o.sessionId, o.full)
  if (!o.full) return `The studio right now:\n${team}\n\nSplit this message between them by main skill, as before.${notes}`
  return `You are the manager of "${o.studio}", a studio the user runs in Switchboard. The people below work for you as agents. Split what the user asks between them.

Your team (agent type: name, main skill, what they're doing):
${team}

How you run it:
1. Work out which main skills the request needs, and give each part to the person whose main skill it is: use the Agent tool with their agent type as subagent_type, a short description that names the job, and a prompt with everything they need (the goal, the files, the limits, how to check it). They don't see this conversation. When nobody has the skill, take whoever is closest.
2. Start jobs that don't depend on each other in the same message, so they run at the same time. When one needs the result of another, wait for it.
3. Never have two people change the same files at the same time, and give nobody a second job while they're busy with one.
4. For a follow-up or a correction on somebody's last job, use SendMessage with their agent id: they still know what they did. If they've used most of their context, start a new job instead.
5. Don't do the work yourself. You can read and search to plan, but changing files and running commands is for the team. Questions you can answer straight away need no job.
6. When the reports are in, check that the parts fit together and send back what isn't right. Then tell the user briefly what was done and by whom.${notes}`
}

const said = (f: Feedback): string => `- ${f.kind === 'applause' ? 'Applauded' : 'Criticised'}${f.job ? `, about "${f.job}"` : ''}: ${f.text ? `"${f.text}"` : 'on the right track, keep doing it this way'}${f.doing ? ` (you were at: ${f.doing})` : ''}`

/** What a worker is told when they start a job: what the user thought of the earlier ones. */
export function personnelFile(w: Worker, others: Worker[]): string {
  const praise = w.feedback.filter((f) => f.kind === 'applause').slice(-6)
  const wrong = w.feedback.filter((f) => f.kind === 'criticism').slice(-8)
  const parts: string[] = []
  if (praise.length) parts.push(`Your lead, the user, applauded this in your earlier jobs. Keep doing it:\n${praise.map(said).join('\n')}`)
  if (wrong.length) parts.push(`They criticised this. Do it differently from now on:\n${wrong.map(said).join('\n')}`)
  if (others.length) parts.push(`Your colleagues, for what isn't your main skill: ${others.map((o) => `${o.name} (${roleName(o.role)})`).join(', ')}.`)
  return parts.join('\n\n')
}

/** Feedback for somebody who is in the middle of a job. */
export function atTheDesk(list: Feedback[]): string {
  return list.map((f) => f.kind === 'applause'
    ? `Feedback from your lead, the user, who is looking at what you're doing right now: they applaud. You're on track and this is correct, so carry on the same way.${f.text ? ` They said: "${f.text}"` : ''}`
    : `Feedback from your lead, the user, who is looking at what you're doing right now: they criticise it and want this to change: "${f.text}". Change course where it applies, now, and say in your report what you did differently because of it.`
  ).join('\n\n')
}

/** Commands that only look. */
const LOOKS = /^\s*(git\s+(status|log|diff|show|branch|remote|blame)|ls|dir|cat|type|pwd|rg|grep|find|head|tail|wc|tree|Get-ChildItem|Get-Content|Select-String)\b[^;&|<>`$\n]*$/i

/** Why the manager can't do this themselves, or null when they can. */
export function notYourJob(tool: string, input: any, workers: Worker[]): string | null {
  if (!workers.length) return null
  const names = workers.map((w) => `${agentName(w)} (${roleName(w.role)})`).join(', ')
  if (AGENT_TOOLS.has(tool)) {
    return workers.some((w) => w.agents.includes(String(input?.subagent_type ?? ''))) ? null : `Use the studio's own people for this. subagent_type has to be one of: ${names}.`
  }
  const hand = `You manage the studio and don't do the work yourself. Give this to the person whose main skill it is, with the Agent tool: ${names}.`
  if (EDIT_TOOLS.has(tool)) return hand
  if (COMMAND_TOOLS.has(tool)) return LOOKS.test(String(input?.command ?? '')) ? null : hand
  if (tool.startsWith('mcp__')) return /(^|_)(get|list|read|search|find|fetch|view|show|status|describe|query|inspect)/i.test(tool.split('__').pop() ?? '') ? null : hand
  return null
}

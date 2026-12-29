import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { basename } from 'node:path'
import { RULE_RE, type AgentRun, type Attachment, type Block, type PermissionDecision, type PermissionMode, type Account, type PermissionRequest, type QueuedMessage, type SendRequest, type SessionPrefs, type SessionQueue, type SessionRuntime, type SessionSummary, type TranscriptItem } from '../shared/types'
import { AGENT_TOOLS, fmtReset, jobName, toolSummary } from '../shared/tools'
import { AccountManager, parseResetTime } from './accounts'
import { ClaudeProcess, type SpawnSpec } from './cli'
import { agentsText, BUSY, busyNext, CLOSED, Continuer, continueText, isBusy, isUsageLimit, limitIn, MAX_TRIES, PROGRESS, type Busy } from './continuing'
import { emit } from './events'
import { log } from './log'
import { canFollow, leadsTo, makeLogin, moveLogin, SETTLE, staysBehind, type Login } from './logins'
import type { SessionNet } from './network'
import { cliEnv } from './paths'
import { autoAllowCategory, leadsOutside } from './permissions'
import { mcpConfigFile, projectKey } from './mcp'
import { imageUrl } from './media'
import { LEFT, type Studio } from './officeTeam'
import { MessageQueue, type StoredMessage } from './queue'
import { endOwnWork, ownAnswer, ownSpec, ownWorkOf } from './ownWork'
import { QUIET_ENV } from './front'
import { homeOf, isOutside, LOCKED_ENV, LOCKED_HOOKS, lockDown, markOutside, outsideHook } from './outside'
import { assignProject, instructionsFile } from './projects'
import { attachProducedMedia, listSessions, normalizeContent, sessionFile, tooDeep, toTokenUsage, type ToolCallInfo } from './sessions'
import { store } from './store'
import { BackgroundTasks } from './tasks'
import { opensStrangers } from './strangers'
import { folderLook } from './trust'

const IDLE_CLOSE_MS = 15 * 60 * 1000
/** After an agent in the background ended, Claude usually starts a turn by itself to look at what it did. */
const FOLLOW_UP_MS = 4000

/** A message can't go out right now, but could wait for that. */
class MustWait extends Error {}

/** For so long after a change of accounts, answers to requests from before it can still arrive. */
const LATE_ANSWERS = 20_000
const isLimited = (a: Account): boolean => (a.limitedUntil ?? 0) > Date.now()

/** Without what only the main process needs. */
const forWindow = (q: SessionQueue): SessionQueue => ({
  waits: q.waits,
  messages: q.messages.map(({ id, text, files, at, state, held, problem, model, effort, permissionMode, accountId, fast }): QueuedMessage => ({ id, text, files, at, state, held, problem, model, effort, permissionMode, accountId, fast }))
})

interface SendHow {
  /** Switchboard sends it itself, after a usage limit. */
  auto?: Live['auto']
  /** It goes out on this account, whatever is known about its limit. */
  account?: string
  /** It may start the session, though that has an id already. */
  fresh?: boolean
  /** Switchboard starts it by itself, for one job (see ownWork.ts). */
  own?: boolean
}

/** Trimmed, de-duplicated permission rules; anything that isn't a rule is left out. */
export function cleanRules(rules: string[] | undefined): string[] {
  return [...new Set((rules ?? []).map((r) => r.trim()).filter((r) => RULE_RE.test(r)))]
}

const STRICTEST_FIRST = ['plan', 'default', 'acceptEdits', 'auto', 'bypassPermissions']
/** Whether `mode` allows more than `than`. */
const laxer = (mode: string | null, than: string | undefined): boolean => !!than && STRICTEST_FIRST.indexOf(mode ?? 'default') > STRICTEST_FIRST.indexOf(than)

const callText = (pr: PermissionRequest): string => {
  const about: unknown = pr.elicit ? pr.elicit.server : toolSummary(pr.toolName, pr.input)
  return `${pr.toolName}${about && typeof about === 'string' ? ': ' + about.slice(0, 160) : ''}`
}

interface Live {
  sessionId: string
  cwd: string
  proc: ClaudeProcess | null
  runtime: SessionRuntime
  sawOutput: boolean
  apiError: string | null
  failovers: number
  /** message id → usage, for the turn in progress */
  usage: Map<string, { model: string; usage: any }>
  partialTimer: NodeJS.Timeout | null
  idleTimer: NodeJS.Timeout | null
  /** The Claude Code version `proc` runs. */
  cliVersion: string | null
  usageTimer: NodeJS.Timeout | null
  /** Background tasks the CLI reported (task id → description). */
  tasks: Map<string, string>
  /** The CLI's last word was that somebody has to allow something. */
  asked: boolean
  /** The API message being streamed, with the usage message_start reported for it. */
  streaming: { id: string; usage: any } | null
  /** Final usage per message id, from message_delta (assistant messages only carry partial counts). */
  finalUsage: Map<string, any>
  /** Tool calls of the turn in progress, to find the screenshots they save. */
  calls: Map<string, ToolCallInfo>
  /** The last usage limit the CLI reported, and until when. It says so once, not for every message. */
  limit: { type: string; until: number } | null
  /** Agents in the background that a usage limit cut off: tool call → what they were for. */
  cut: Map<string, string>
  cutTimer: NodeJS.Timeout | null
  /** The running CLI is changing accounts, so nothing else starts here for a few seconds. */
  moving: boolean
  /** When it did that last, and until when the account before is at its limit. */
  moved: { at: number; until: number } | null
  /** The last message was an automatic one, sent after a limit: when, and how many before it got nowhere. */
  auto: { at: number; tries: number; busy?: Busy; closed?: boolean } | null
  /** The user stopped it, so it doesn't go on by itself. */
  stopped: boolean
  /** When a turn or an agent in the background ended last. */
  endedAt: number
  /** The permission mode `proc` is in now. Allowing all edits or a plan changes it on the way. */
  mode: string | null
  /** What the user changed in the message box since the last message. */
  picked: Partial<SessionPrefs>
  /** While the CLI is asked whether its settings allow bypass. Nothing is answered before. */
  checking: Promise<void> | null
  /** Its settings turned bypass off, since the user last wanted it. */
  forbidden: boolean
  /** What was said about the programs its folder brings, to say it once. */
  folderSaid?: string
}

// $ per million tokens (input, output, and cache reads where they aren't a tenth of input). An estimate of the API-equivalent cost only.
const PRICES: [RegExp, number, number, number?][] = [
  [/(fable|mythos)-5-2/, 8, 40, 0.2],
  [/fable|mythos/, 10, 50],
  [/opus-5-[56]/, 4, 20, 0.2],
  [/opus/, 5, 25],
  [/sonnet-5-6/, 2, 10, 0.1],
  [/sonnet-5/, 2, 10],
  [/sonnet/, 3, 15],
  [/haiku-5/, 0.1, 0.5],
  [/haiku/, 1, 5]
]

function estimateCost(model: string, u: any): number {
  const p = PRICES.find(([re]) => re.test(model))
  if (!p) return 0
  const [, pin, pout, pread = pin * 0.1] = p
  const cw1h = u.cache_creation?.ephemeral_1h_input_tokens ?? 0
  const cw5m = (u.cache_creation_input_tokens ?? 0) - cw1h
  return ((u.input_tokens ?? 0) * pin + cw5m * pin * 1.25 + cw1h * pin * 2 + (u.cache_read_input_tokens ?? 0) * pread + (u.output_tokens ?? 0) * pout) / 1e6
}

/**
 * The user turn as API content blocks, and the blocks the transcript shows for it.
 * Images go as image blocks, PDFs and text files as document blocks (the CLI passes them
 * through), and anything else as a path Claude can open with its own tools.
 */
export function buildUserContent(text: string, attachments: Attachment[]): { content: string | unknown[]; display: Block[] } {
  if (!attachments.length) return { content: text, display: [{ kind: 'text', text }] }
  const content: unknown[] = []
  const display: Block[] = []
  const paths: string[] = []
  for (const a of attachments) {
    if (a.kind === 'image') {
      content.push({ type: 'image', source: { type: 'base64', media_type: a.mediaType, data: a.data } })
      display.push({ kind: 'image', mediaType: a.mediaType, src: imageUrl(a.mediaType, a.data) })
    } else if (a.kind === 'pdf') {
      content.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: a.data }, title: a.name })
      display.push({ kind: 'file', name: a.name, mediaType: a.mediaType })
    } else if (a.kind === 'text') {
      // The title carries the path when there is one, so Claude knows which file to edit.
      content.push({ type: 'document', source: { type: 'text', media_type: 'text/plain', data: a.text }, title: a.path ?? a.name })
      display.push({ kind: 'file', name: a.name, mediaType: a.mediaType })
    } else {
      paths.push(a.path)
      display.push({ kind: 'file', name: a.name || basename(a.path), mediaType: a.mediaType })
    }
  }
  let t = text
  if (paths.length) t += `${t ? '\n\n' : ''}Attached ${paths.length === 1 ? 'file' : 'files'}:\n${paths.map((p) => `- ${p}`).join('\n')}`
  if (t) content.push({ type: 'text', text: t })
  if (text) display.unshift({ kind: 'text', text })
  return { content, display }
}

const AUTH_ERRORS = new Set(['authentication_failed', 'oauth_org_not_allowed', 'account_on_hold', 'billing_error'])

export class SessionRunner {
  private live = new Map<string, Live>()
  /** Called when a request needs a person (used for desktop notifications). */
  onPermissionRequest: ((pr: PermissionRequest, cwd: string) => void) | null = null
  /** Called when the app goes from no session working, or waiting, to some that does, and back. */
  onWorkingChange: ((working: boolean) => void) | null = null
  private wasWorking = false
  private wasWaiting = false
  /** Something changed in a session that works on something from outside. */
  onOutside: ((rt: SessionRuntime) => void) | null = null
  /** Something changed in any other session. */
  onOwn: ((sessionId: string) => void) | null = null
  /** The studio follows along, and gives office sessions their team. */
  office: Studio | null = null

  /** Everything that runs in the background, for the panel. */
  readonly tasks = new BackgroundTasks({
    ask: async (id, subtype, payload) => {
      const proc = this.live.get(id)?.proc
      if (!proc?.alive) throw new Error('Claude isn’t running in this session any more.')
      return proc.request(subtype, payload, 10_000, subtype === 'get_task_output')
    },
    session: (id) => {
      const l = this.live.get(id)
      return l ? { cwd: l.cwd, outside: !!l.runtime.outside || isOutside(id, l.cwd) } : null
    },
    command: (id, sessionId, on) => this.follow((o) => o.command?.(id, sessionId, on))
  })

  /** Sessions that wait for a usage limit to reset. */
  private continuer: Continuer
  /** Messages that wait for their turn, or for a limit. */
  private queue: MessageQueue

  constructor(private accounts: AccountManager, private claudePath: () => string | null, private cliVersion: () => string | null) {
    this.continuer = new Continuer(accounts, {
      changed: (id) => {
        const l = this.live.get(id)
        if (!l) return
        this.showWaiting(l)
        this.emitRuntime(l)
      },
      occupied: (id) => {
        const l = this.live.get(id)
        return !!l && (!!l.proc?.busy || l.moving || l.runtime.pending.length > 0)
      },
      carryOn: async (id, accountId) => this.carryOn(id, accountId, false),
      dropped: (id, cwd, why) => {
        this.queue.hold(id, 'failed')
        this.notice(this.getLive(id, cwd), why, 'warn')
      }
    })
    this.queue = new MessageQueue(accounts, {
      changed: (sessionId, queue) => {
        const gone = !queue && !this.live.get(sessionId)?.proc && !sessionFile(sessionId)
        emit({ type: 'queue', sessionId, queue: queue && forWindow(queue), gone })
        this.lookBusy()
      },
      occupied: (id) => this.occupied(id),
      problem: (id, m) => this.problem(id, m),
      candidates: (m) => this.candidates(m.accountId),
      choose: (id, accountId, limited) => this.choose(id, accountId, limited),
      recheck: (id, accs) => this.recheck(id, accs),
      send: (sessionId, m, attachments, how) => this.send(
        { sessionId, cwd: m.cwd, text: m.text, attachments, model: m.model, effort: m.effort, permissionMode: m.permissionMode, accountId: m.accountId, fast: m.fast, office: m.office, interject: 'interject' in how },
        { fresh: m.fresh, ...('account' in how ? { account: how.account } : {}) }
      )
    })
    for (const [id, q] of Object.entries(this.queue.all())) this.getLive(id, q.messages[0].cwd)
    for (const [id, w] of this.continuer.all()) {
      const l = this.getLive(id, w.cwd)
      // Claude resumes these, and then they have to be known.
      if (w.closed) l.runtime.agents = w.closed.agents.map((a) => ({ ...a, status: 'stopped', endedAt: a.endedAt ?? w.since ?? w.at }))
      this.showWaiting(l)
    }
    accounts.liveCount = (id) => [...this.live.values()].filter((l) => l.proc?.alive && l.runtime.accountId === id).length
  }

  runtimes(): SessionRuntime[] {
    return [...this.live.values()].map((l) => l.runtime)
  }

  private getLive(sessionId: string, cwd: string): Live {
    let l = this.live.get(sessionId)
    if (!l) {
      l = {
        sessionId,
        cwd,
        proc: null,
        runtime: { sessionId, status: 'idle', accountId: store.data.sessionAccounts[sessionId] ?? null, model: null, procId: null, partial: '', pending: [], startedAt: null, agents: [], backgroundTasks: 0, continuing: null, ...(isOutside(sessionId, cwd) ? { outside: true, mode: 'default' as const } : {}) },
        sawOutput: false,
        apiError: null,
        failovers: 0,
        usage: new Map(),
        partialTimer: null,
        idleTimer: null,
        cliVersion: null,
        usageTimer: null,
        tasks: new Map(),
        asked: false,
        streaming: null,
        finalUsage: new Map(),
        calls: new Map(),
        limit: null,
        cut: new Map(),
        cutTimer: null,
        moving: false,
        moved: null,
        auto: null,
        stopped: false,
        endedAt: 0,
        mode: null,
        picked: {},
        checking: null,
        forbidden: false
      }
      this.live.set(sessionId, l)
    }
    return l
  }

  private emitRuntime(l: Live): void {
    l.runtime.backgroundTasks = l.proc?.alive ? l.tasks.size : 0
    emit({ type: 'runtime', runtime: { ...l.runtime, pending: [...l.runtime.pending], agents: l.runtime.agents.map((a) => ({ ...a })) } })
    this.follow((o) => o.runtime(l.runtime))
    this.queue.follow(l.sessionId, this.working(l))
    if (l.runtime.outside) this.onOutside?.(l.runtime)
    else this.onOwn?.(l.sessionId)
    this.lookBusy()
  }

  private lookBusy(): void {
    const working = this.anyWorking(), waiting = this.anyWaiting()
    if (working === this.wasWorking && waiting === this.wasWaiting) return
    this.wasWorking = working
    this.wasWaiting = waiting
    this.onWorkingChange?.(working)
  }

  /** Whether something goes out by itself later. What waits for the user doesn't count. */
  anyWaiting(): boolean {
    return this.continuer.all().length > 0 || Object.keys(this.queue.all()).some((id) => this.queue.open(id))
  }

  /** Whether any session has a turn or a background task in flight (waiting for approval doesn't count). */
  anyWorking(): boolean {
    return [...this.live.values()].some((l) => l.runtime.status === 'starting' || l.runtime.status === 'running' || l.runtime.backgroundTasks > 0)
  }

  /**
   * Close the CLI after 15 idle minutes, to free memory; it resumes on the next message.
   * Never while a turn or a background task is running: closing kills them, so long builds
   * and background agents would silently stop.
   */
  private scheduleIdleClose(l: Live): void {
    if (l.idleTimer) clearTimeout(l.idleTimer)
    l.idleTimer = setTimeout(() => {
      l.idleTimer = null
      const p = l.proc
      if (!p?.alive) return
      if (p.busy || l.tasks.size || l.runtime.pending.length) {
        this.scheduleIdleClose(l)
        return
      }
      log({ kind: 'info', procId: p.id, sessionId: l.sessionId, summary: 'Idle for 15 minutes; closing the CLI (it resumes on the next message)' })
      p.close()
    }, IDLE_CLOSE_MS)
  }

  /** The CLI started a turn by itself (a background task finished and it is following up). */
  private markSelfStartedTurn(l: Live, proc: ClaudeProcess): void {
    if (proc.busy) return
    proc.busy = true
    if (l.idleTimer) clearTimeout(l.idleTimer)
    l.idleTimer = null
    if (l.runtime.status !== 'waiting') l.runtime.status = 'running'
    l.runtime.startedAt = Date.now()
    log({ kind: 'info', procId: proc.id, sessionId: l.sessionId, summary: 'Claude started a turn on its own (a background task finished)' })
  }

  private emitItem(l: Live, item: TranscriptItem, agent?: string): void {
    emit({ type: 'item', sessionId: l.sessionId, item, ...(agent ? { agent } : {}) })
    this.follow((o) => o.item(l.sessionId, item, agent))
  }

  /** Tell the studio. Whatever goes wrong there must not get in the way of a session. */
  private follow(tell: (o: Studio) => void): void {
    if (!this.office) return
    try {
      tell(this.office)
    } catch (e) {
      log({ kind: 'warn', summary: `Office: ${(e as Error).message}` })
    }
  }

  /** Ask the studio something, with an answer for when that goes wrong. */
  private ask<T>(question: (o: Studio) => T, or: T): T {
    let answer = or
    this.follow((o) => { answer = question(o) })
    return answer
  }

  /* ---------- Agents ---------- */

  private agent(l: Live, toolUseId: unknown, taskId?: unknown): AgentRun | undefined {
    return l.runtime.agents.find((a) => (toolUseId && a.toolUseId === toolUseId) || (taskId && a.taskId === taskId))
  }

  private startAgent(l: Live, toolUseId: string, input: any, by?: string): void {
    if (this.agent(l, toolUseId)) return
    l.runtime.agents.push({
      toolUseId,
      taskId: null,
      description: jobName(input?.description ?? 'Agent'),
      type: String(input?.subagent_type ?? 'general-purpose'),
      status: 'running',
      background: !!input?.run_in_background,
      tokens: 0,
      toolUses: 0,
      startedAt: Date.now(),
      endedAt: null,
      ...(by ? { by } : {})
    })
    this.follow((o) => o.run(l.sessionId, l.runtime.agents[l.runtime.agents.length - 1], input))
    // Keep recent ones for their cards; never drop one that's working.
    while (l.runtime.agents.length > 60) {
      const i = l.runtime.agents.findIndex((a) => a.status !== 'running')
      if (i < 0) break
      l.runtime.agents.splice(i, 1)
    }
  }

  private endAgent(l: Live, a: AgentRun | undefined, status: AgentRun['status']): void {
    if (!a || a.status !== 'running') return
    a.status = status
    a.endedAt = Date.now()
    if (a.background) l.endedAt = Date.now()
    this.follow((o) => o.run(l.sessionId, a))
    // It can't be waiting for an answer any more.
    if (a.taskId) l.runtime.pending = l.runtime.pending.filter((p) => p.agent !== a.taskId)
    if (l.runtime.status === 'waiting' && !l.runtime.pending.length) l.runtime.status = 'running'
  }

  /** The CLI's reports on a task that is one of Claude's agents. */
  private onAgentTask(l: Live, m: any): void {
    const a = this.agent(l, m.tool_use_id, m.task_id)
    if (!a) return
    if (m.task_id) a.taskId = String(m.task_id)
    if (m.subagent_type) a.type = this.ask((o) => o.called(l.sessionId, String(m.subagent_type)), String(m.subagent_type))
    if (typeof m.is_backgrounded === 'boolean') a.background = m.is_backgrounded
    if (typeof m.patch?.is_backgrounded === 'boolean') a.background = m.patch.is_backgrounded
    if (m.usage) {
      a.tokens = Math.max(a.tokens, Number(m.usage.total_tokens) || 0)
      a.toolUses = Math.max(a.toolUses, Number(m.usage.tool_uses) || 0)
    }
    const status = m.subtype === 'task_notification' ? m.status : m.patch?.status
    if (m.subtype === 'task_notification' && status === 'failed' && a.background && this.byUsageLimit(l, String(m.failure?.message ?? ''))) this.cutOff(l, a)
    if (status === 'completed' || status === 'failed' || status === 'stopped') this.endAgent(l, a, status)
    else if (status === 'killed') this.endAgent(l, a, 'stopped')
    else if (m.subtype === 'task_started' && a.status !== 'running') {
      a.status = 'running' // Claude sent it another message
      a.endedAt = null
      l.cut.delete(a.toolUseId)
    }
    this.follow((o) => o.run(l.sessionId, a))
  }

  /** A message from inside an agent: file it under the agent instead of the conversation. */
  private onAgentMessage(l: Live, proc: ClaudeProcess, m: any): void {
    const id = String(m.parent_tool_use_id)
    const msg = m.message ?? {}
    const run = this.agent(l, id)
    if (m.type === 'assistant') {
      const real = msg.model !== '<synthetic>'
      // Agents' tokens count towards the account's usage too.
      if (msg.id && msg.usage && real) {
        l.usage.set(msg.id, { model: msg.model ?? '', usage: msg.usage })
        this.follow((o) => o.usage(l.sessionId, msg.id, msg.usage, id))
      }
      const blocks = normalizeContent(msg.content, 'assistant')
      for (const b of blocks) {
        if (b.kind !== 'tool_use') continue
        l.calls.set(b.id, { name: b.name, input: b.input, ts: Date.now() })
        if (run) run.toolUses++
        if (AGENT_TOOLS.has(b.name)) this.startAgent(l, b.id, b.input, id) // agents can start agents
      }
      if (blocks.length) {
        this.emitItem(l, { id: msg.id ?? randomUUID(), role: 'assistant', blocks, ts: Date.now(), accountId: proc.spec.accountId, apiError: m.error ?? null, usage: real ? toTokenUsage(msg.usage) : undefined }, id)
      }
    } else {
      this.onToolResults(l, m, id)
    }
    this.flushPartialSoon(l)
  }

  private onToolResults(l: Live, m: any, agent?: string): void {
    const blocks = normalizeContent(m.message?.content, 'user').filter((b) => b.kind === 'tool_result')
    if (!blocks.length) return
    attachProducedMedia(blocks, l.calls, Date.now(), l.cwd)
    for (const b of blocks) {
      if (b.kind !== 'tool_result') continue
      const run = this.agent(l, b.toolUseId)
      if (!run) continue
      const r = m.tool_use_result
      if (r?.status === 'async_launched') run.background = true
      if (r?.totalTokens) run.tokens = Number(r.totalTokens) || run.tokens
      // A background agent answers straight away and carries on working.
      if (!run.background) this.endAgent(l, run, b.isError ? 'failed' : 'completed')
    }
    this.emitItem(l, { id: m.uuid ?? randomUUID(), role: 'user', blocks, ts: Date.now() }, agent)
  }

  async stopAgent(sessionId: string, toolUseId: string): Promise<void> {
    const l = this.live.get(sessionId)
    const a = l && this.agent(l, toolUseId)
    if (!l?.proc?.alive || !a || a.status !== 'running') return
    if (!a.taskId) throw new Error('This agent can’t be stopped on its own yet. Press Stop to end the whole turn.')
    await l.proc.request('stop_task', { task_id: a.taskId })
  }

  private notice(l: Live, text: string, level: 'info' | 'warn' | 'error' = 'info'): void {
    this.emitItem(l, { id: `notice-${randomUUID()}`, role: 'notice', blocks: [{ kind: 'text', text }], ts: Date.now(), level })
  }

  emitSessions(): void {
    emit({ type: 'sessions', sessions: this.sessions() })
  }

  /** Every session, also the ones whose first message still waits. */
  sessions(): SessionSummary[] {
    const list = listSessions()
    const known = new Set(list.map((s) => s.id))
    const fresh = Object.entries(this.queue.all()).filter(([id, q]) => q.messages[0].fresh && !known.has(id)).map(([id, { messages: [m] }]) => (
      { id, cwd: m.cwd, title: (m.text.split('\n')[0] || m.files[0] || 'New session').slice(0, 90), updatedAt: m.at, file: '', accountId: m.accountId }
    ))
    return [...fresh, ...list]
  }

  private label(id: string | null): string {
    return (id && this.accounts.get(id)?.label) || 'unknown account'
  }

  private noAccountMessage(): string {
    const accs = this.accounts.accounts
    if (!accs.length) return 'No accounts yet. Add one in Settings → Accounts.'
    if (!accs.some((a) => a.loggedIn)) return 'No account is signed in. Sign in under Settings → Accounts.'
    if (!accs.some((a) => a.loggedIn && a.enabled)) return 'Every signed-in account is turned off. Turn one on in Settings → Accounts.'
    const soonest = accs.filter((a) => a.loggedIn && a.enabled).map((a) => a.limitedUntil ?? Infinity).reduce((a, b) => Math.min(a, b), Infinity)
    return `Every account is at its usage limit${Number.isFinite(soonest) ? ` (first one resets ${fmtReset(soonest)})` : ''}.`
  }

  /* ---------- Messages that wait ---------- */

  /** A message from the user. When it can't go out now, it waits in the queue and goes out by itself. */
  async submit(req: SendRequest): Promise<string> {
    const id = req.sessionId
    const busy = !!id && !!this.live.get(id)?.proc?.busy
    if (id && !(busy && req.interject) && (busy || this.continuer.get(id) || this.queue.open(id))) {
      const queued = this.enqueue(req)
      // It waits for a limit, or for a session that does. Perhaps there's no need to any more.
      if (this.continuer.get(id) || this.queue.get(id)?.waits) {
        void this.recheck(id, this.candidates(null).filter(isLimited)).then(() => {
          this.continuer.look()
          this.queue.poke()
        })
      }
      return queued
    }
    try {
      return await this.send(req)
    } catch (e) {
      if (!(e instanceof MustWait) || (!store.data.settings.autoContinue && !(id && this.live.get(id)?.proc?.busy))) throw e
      return this.enqueue(req)
    }
  }

  private enqueue(req: SendRequest): string {
    const { cwd } = this.sendable(req)
    const id = req.sessionId ?? randomUUID()
    const fresh = !req.sessionId || (!!this.queue.get(id)?.messages.some((m) => m.fresh) && !this.live.get(id)?.proc && !sessionFile(id))
    if (!req.sessionId && req.projectId !== undefined) assignProject(id, req.projectId)
    const l = this.getLive(id, cwd)
    const m: StoredMessage = {
      id: randomUUID(), text: req.text, files: (req.attachments ?? []).map((a) => a.name), at: Date.now(), state: 'waiting', held: null, problem: null, cwd, office: !!req.office, fresh,
      model: req.model, effort: req.effort, permissionMode: req.permissionMode, accountId: req.accountId, fast: req.fast
    }
    this.queue.add(id, m, req.attachments ?? [], this.working(l))
    if (fresh) this.emitSessions()
    return id
  }

  /** Claude's turn, or an agent of its that works on in the background. A shell in the background, such as a server, may never end. */
  private working(l: Live): boolean {
    return !!l.proc?.alive && (l.proc.busy || l.runtime.agents.some((a) => a.background && a.status === 'running'))
  }

  private occupied(sessionId: string): boolean {
    const l = this.live.get(sessionId)
    if (this.continuer.get(sessionId)) return true
    if (!l) return false
    const follows = !!l.proc?.alive && l.runtime.agents.some((a) => a.background) && Date.now() - l.endedAt < FOLLOW_UP_MS
    return this.working(l) || l.moving || l.runtime.pending.length > 0 || !!l.cutTimer || follows
  }

  private problem(sessionId: string, m: StoredMessage): string | null {
    try {
      this.sendable({ ...m, sessionId, attachments: [] }, false)
      if (!m.fresh && !this.live.get(sessionId)?.proc && !sessionFile(sessionId)) return 'This session’s conversation was deleted.'
      if (m.accountId) this.pickedAccount(m.accountId)
      return this.candidates(m.accountId).length ? null : this.noAccountMessage()
    } catch (e) {
      return (e as Error).message
    }
  }

  queues(): Record<string, SessionQueue> {
    this.queue.noEditing()
    return Object.fromEntries(Object.entries(this.queue.all()).map(([id, q]) => [id, forWindow(q)]))
  }

  editQueued(sessionId: string, id: string, text: string): void {
    this.queue.edit(sessionId, id, text)
  }

  editingQueued(id: string, on: boolean): void {
    this.queue.setEditing(id, on)
  }

  moveQueued(sessionId: string, id: string, delta: number): void {
    this.queue.move(sessionId, id, delta)
  }

  removeQueued(sessionId: string, id: string): void {
    this.queue.remove(sessionId, id)
  }

  async sendQueued(sessionId: string, id: string): Promise<void> {
    if (this.continuer.get(sessionId)) throw new Error('Claude first finishes what the limit stopped. Press “Continue now” for that.')
    await this.queue.now(sessionId, id, () => !!this.live.get(sessionId)?.proc?.busy)
  }

  pauseQueue(sessionId: string): void {
    this.queue.hold(sessionId, 'stopped')
  }

  resumeQueue(sessionId: string): void {
    this.queue.release(sessionId)
  }

  /** Going on after a limit is turned on again. */
  resumeAfterLimits(): void {
    for (const id of Object.keys(this.queue.all())) this.queue.release(id, 'off')
  }

  /* ---------- Which account ---------- */

  /** The accounts a message may go out on. */
  private candidates(picked: string | null): Account[] {
    return this.accounts.accounts.filter((a) => a.loggedIn && (a.id === picked || (a.enabled && (!picked || store.data.settings.autoFailover))))
  }

  private pickedAccount(id: string): Account {
    const acc = this.accounts.get(id)
    if (!acc) throw new Error('That account no longer exists.')
    if (!acc.loggedIn) throw new Error(`"${acc.label}" isn't signed in.`)
    return acc
  }

  /** The account a message goes out on. Null when every one it may use is at its limit, or none is there. */
  private choose(sessionId: string, picked: string | null, limited: (a: Account) => boolean): Account | null {
    const { strategy, autoFailover } = store.data.settings
    const others = () => this.accounts.pick(this.accounts.accounts.filter(limited).map((a) => a.id))
    if (picked) {
      const acc = this.pickedAccount(picked)
      return !limited(acc) ? acc : autoFailover ? others() : null
    }
    const sticky = this.accounts.get(store.data.sessionAccounts[sessionId])
    return strategy !== 'message-least-used' && sticky && this.accounts.usable(sticky) && !limited(sticky) ? sticky : others()
  }

  /** The CLI processes that run, with their sessions. */
  clis(): { pid: number; session: string }[] {
    return [...this.live.values()].flatMap((l) => (l.proc?.alive && l.proc.child.pid ? [{ pid: l.proc.child.pid, session: l.sessionId }] : []))
  }

  /** Whether it goes on by itself, after a usage limit. */
  goesOn(sessionId: string): boolean {
    return !!this.continuer.get(sessionId)
  }

  /** Ask how much of these accounts is used, because one of them is needed. The window says so meanwhile. */
  private async recheck(sessionId: string | null, accs: Account[]): Promise<void> {
    const asked = this.accounts.recheck(accs.map((a) => a.id))
    if (!asked) return
    emit({ type: 'checkingUsage', sessionId: sessionId ?? '', on: true })
    await asked
    emit({ type: 'checkingUsage', sessionId: sessionId ?? '', on: false })
  }

  /** The request with the folder it really works in. Throws when it can't be sent, and says why. */
  private sendable(req: SendRequest, whole = true): SendRequest {
    if (!this.claudePath()) throw new Error('Claude Code CLI not found. Set its path in Settings → General.')
    const home = req.sessionId ? homeOf(req.sessionId) : null
    if (home !== null) {
      if (!existsSync(home)) throw new Error('This session’s copy of the project is gone, because what it changed was merged or dropped. Start a new session to go on.')
      req = { ...req, cwd: home }
    }
    if (!req.cwd || !existsSync(req.cwd)) throw new Error(`Working folder not found: ${req.cwd || '(none)'}`)
    if (whole && !req.text.trim() && !(req.attachments ?? []).length) throw new Error('Nothing to send.')
    return req
  }

  /** Choose the account for a message. When the one it would use is at its limit, or all are, that's looked up again first. */
  private async freeAccount(req: SendRequest, sessionId: string, auto: boolean): Promise<Account> {
    if (auto && req.accountId) return this.pickedAccount(req.accountId)
    const { strategy, autoContinue } = store.data.settings
    let acc = this.choose(sessionId, req.accountId, isLimited)
    const own = this.accounts.get(req.accountId ?? (strategy === 'message-least-used' ? '' : store.data.sessionAccounts[sessionId]))
    if (!acc || (own && own !== acc && isLimited(own))) {
      await this.recheck(req.sessionId, this.accounts.accounts.filter((a) => a.loggedIn && (a.enabled || a === own) && isLimited(a)))
      acc = this.choose(sessionId, req.accountId, isLimited)
    }
    // Without the queue, Claude Code says what's wrong with the one the user picked.
    if (!acc && req.accountId && !autoContinue) return this.pickedAccount(req.accountId)
    if (acc) return acc
    throw this.candidates(req.accountId).length ? new MustWait(this.noAccountMessage()) : new Error(this.noAccountMessage())
  }

  async send(req: SendRequest, how: SendHow = {}): Promise<string> {
    const auto = how.auto ?? null
    req = this.sendable(req)
    const claude = this.claudePath()!
    const isNew = !req.sessionId || (!!how.fresh && !sessionFile(req.sessionId))
    const sessionId = req.sessionId ?? randomUUID()
    if (isOutside(sessionId, req.cwd)) markOutside(sessionId, req.cwd)
    const busy = this.live.get(sessionId)?.proc
    const account = busy?.alive && busy.busy ? null : how.account ? this.pickedAccount(how.account) : await this.freeAccount(req, sessionId, !!auto)
    const l = this.getLive(sessionId, req.cwd)
    if (!account || l.moving || (l.proc?.alive && l.proc.busy)) {
      if (!req.interject || !l.proc?.alive || l.moving) throw new MustWait('Claude is still working on the last message. Wait for it or press Stop.')
      // Into the running turn, on the process that's running it: switching account or settings
      // now would restart the CLI and stop the turn. The CLI gives the message to Claude at its
      // next step, and the turn's single result covers both.
      const proc = l.proc
      this.stopWaiting(l)
      l.auto = null
      const { content, display } = buildUserContent(req.text, req.attachments ?? [])
      this.emitItem(l, { id: `local-${randomUUID()}`, role: 'user', blocks: display, ts: Date.now(), accountId: proc.spec.accountId })
      proc.sendUser(content)
      log({ kind: 'info', procId: proc.id, sessionId, summary: 'Sent a queued message into the running turn' })
      return sessionId
    }

    // The user writes in it, so from now on it's theirs.
    if (!auto && !how.own) endOwnWork(sessionId)
    const acc = account
    const sticky = store.data.sessionAccounts[sessionId]
    if (req.accountId && req.accountId !== acc.id) {
      this.notice(l, `“${this.label(req.accountId)}” is at its usage limit, so this goes out on “${acc.label}”.`, 'info')
    } else if (sticky && sticky !== acc.id && (auto || !req.accountId)) {
      this.notice(l, `Switched from "${this.label(sticky)}" to "${acc.label}".`, 'info')
    }
    store.data.sessionAccounts[sessionId] = acc.id
    store.save()
    this.stopWaiting(l)
    l.auto = auto
    l.stopped = false
    // Bypass stays on until the user leaves it, also when Claude goes through plan mode.
    l.picked = req.permissionMode === 'bypassPermissions' ? { permissionMode: req.permissionMode } : {}
    l.forbidden = false
    if (isNew && req.projectId !== undefined) assignProject(sessionId, req.projectId)

    l.cwd = req.cwd
    this.follow((o) => o.bind(sessionId, l.cwd, isNew && !!req.office))
    if (req.office) this.follow((o) => o.assign(sessionId, true))
    // Before anything else changes: without its rule for the network, the session doesn't start.
    if (this.office?.network?.needs(sessionId)) await this.office.network.ready(sessionId)
    const without = this.leavesOut(l, req.permissionMode === 'bypassPermissions')
    let spec: SpawnSpec = {
      accountId: acc.id,
      cwd: l.cwd,
      without,
      sessionId,
      resume: !isNew || !!sessionFile(sessionId),
      model: req.model,
      effort: req.effort,
      permissionMode: req.permissionMode,
      allowRules: cleanRules(store.data.settings.allowRules),
      denyRules: cleanRules(store.data.settings.denyRules),
      fast: !!req.fast,
      instructionsFile: instructionsFile(sessionId, l.cwd),
      mcpConfig: mcpConfigFile(acc.dir, l.cwd, without),
      office: this.ask((o) => o.team(sessionId), null)?.key ?? null
    }
    if (ownWorkOf(sessionId)) spec = ownSpec(spec)
    const { content, display } = buildUserContent(req.text, req.attachments ?? [])
    // It waited for a limit, and agents or commands of its still run on the account that has none left.
    if (auto && !auto.busy && !auto.closed && l.proc && l.proc.spec.accountId !== acc.id && this.canMove(l, l.proc)) {
      await this.move(l, l.proc, acc)
      // Pressed Stop meanwhile
      if (l.stopped) return sessionId
    }
    this.ensureProcess(l, spec, claude)
    this.keepMode(l)
    if (l.idleTimer) clearTimeout(l.idleTimer)
    l.sawOutput = false
    l.apiError = null
    l.failovers = 0
    l.usage.clear()
    this.emitItem(l, { id: `local-${randomUUID()}`, role: 'user', blocks: display, ts: Date.now(), accountId: acc.id })
    l.proc!.sendUser(content)
    l.runtime.status = 'running'
    l.runtime.startedAt = Date.now()
    l.runtime.partial = ''
    this.emitRuntime(l)
    if (isNew) setTimeout(() => this.emitSessions(), 2500)
    return sessionId
  }

  /**
   * Whether it starts without the programs its folder brings along. The window has asked before, so this only
   * says what became of them when nobody could be asked: bypass never asks, and nor does what starts by itself.
   */
  private leavesOut(l: Live, bypass: boolean): boolean {
    if (l.runtime.outside || ownWorkOf(l.sessionId)) return false // restricted: these start without them anyway
    const { state, items, print, changed } = folderLook(l.cwd, l.sessionId)
    if (state !== 'ask') return state === 'without'
    const without = !bypass
    if (l.folderSaid !== `${print} ${without}`) {
      l.folderSaid = `${print} ${without}`
      const names = [...new Set(items.map((i) => (i.kind === 'hook' ? `hook ${i.name}` : i.name)))]
      const what = names.slice(0, 6).join(', ') + (names.length > 6 ? ` and ${names.length - 6} more` : '')
      const text = without
        ? `This folder brings its own programs (${what})${changed ? ', and they changed' : ''}. Claude works without them until you decide.`
        : `This folder brings its own programs (${what}), and they run in this session, because Bypass permissions is on.`
      this.emitItem(l, { id: `notice-${randomUUID()}`, role: 'notice', blocks: [{ kind: 'text', text }], ts: Date.now(), level: 'warn', folder: l.cwd })
    }
    return without
  }

  private sameSpec(a: SpawnSpec, b: SpawnSpec): boolean {
    return a.accountId === b.accountId && a.cwd === b.cwd && a.sessionId === b.sessionId && (a.model ?? '') === (b.model ?? '') &&
      (a.effort ?? '') === (b.effort ?? '') && (a.permissionMode ?? '') === (b.permissionMode ?? '') &&
      !!a.restricted === !!b.restricted && !!a.without === !!b.without && (a.allowRules ?? []).join('\n') === (b.allowRules ?? []).join('\n') && (a.denyRules ?? []).join('\n') === (b.denyRules ?? []).join('\n') &&
      !!a.fast === !!b.fast
  }

  private ensureProcess(l: Live, spec: SpawnSpec, claude: string): void {
    if (l.runtime.outside) spec = lockDown(spec)
    const cur = l.proc
    // After an update, or a change to the connectors, start again, unless that would stop background work.
    const updated = !!cur && !l.tasks.size && l.cliVersion !== this.cliVersion()
    const connectors = !!cur && !l.tasks.size && (cur.spec.mcpConfig ?? '') !== (spec.mcpConfig ?? '')
    // Once Claude knows the studio is out of it, there's nothing left to change.
    const net = !!cur && ((!l.tasks.size && !!cur.spec.net !== !!this.office?.network?.needs(l.sessionId)) || (!!cur.spec.net && !!this.office?.network?.lost(cur.spec.net)))
    const team = !!cur && !l.tasks.size && (cur.spec.office ?? null) !== (spec.office ?? null) && !(cur.spec.office === LEFT.key && !spec.office)
    if (cur && cur.alive && !updated && !connectors && !net && !team && (this.sameSpec({ ...cur.spec, permissionMode: l.mode ?? undefined }, spec) || (this.sameSpec(cur.spec, spec) && !laxer(l.mode, spec.permissionMode)))) return
    if (cur && cur.alive) {
      const why = updated ? 'Claude Code was updated' : connectors ? 'Connectors changed' : net ? 'The studio’s network rule changed' : team ? (spec.office && spec.office !== LEFT.key ? 'The studio’s team takes over' : 'The studio no longer works on this') : 'Settings or account changed'
      log({ kind: 'info', procId: cur.id, sessionId: l.sessionId, summary: `${why}; restarting the CLI with --resume` })
      if (l.tasks.size) {
        const n = l.tasks.size
        this.notice(l, `Restarting Claude for the new settings stopped ${n} background ${n === 1 ? 'task' : 'tasks'}.`, 'warn')
      }
      cur.close()
    }
    l.proc = this.spawn(l, spec, claude)
  }

  private spawn(l: Live, spec: SpawnSpec, claude: string): ClaudeProcess {
    const closed = !!l.runtime.outside
    if (closed) spec = lockDown(spec)
    const acc = this.accounts.get(spec.accountId)!
    this.accounts.prepare(acc)
    const team = spec.office ? this.ask((o) => o.team(l.sessionId), null) : null
    spec.office = team?.key ?? null
    // Ask the CLI to report when it starts and stops working (system/session_state_changed),
    // including turns it starts by itself after a background task, and to pass on what its
    // agents say as well as the tools they use.
    const login = this.linkFor(l, spec, closed, acc)
    const base = { ...cliEnv(login?.link ?? acc.dir), ...QUIET_ENV }
    // Throws when its rule for the network can't be applied: then nothing starts.
    let net: SessionNet | null = null
    let proc: ClaudeProcess
    try {
      // The hook that applies the rule for the network comes with the team.
      if (!team && this.office?.network?.ruled(l.sessionId)) throw new Error('Claude didn’t start, because the studio’s network rule can’t be applied without its team, and that couldn’t be read. Try again.')
      net = this.office?.network?.begin(l.sessionId, base) ?? null
      spec.net = net && { vars: net.vars, file: net.file }
      proc = new ClaudeProcess(claude, spec, { ...(net?.env ?? base), CLAUDE_CODE_EMIT_SESSION_STATE_EVENTS: '1', CLAUDE_CODE_FORWARD_SUBAGENT_TEXT: '1', ...(closed ? LOCKED_ENV : {}) })
    } catch (e) {
      net?.over()
      login?.over()
      throw e
    }
    if (net) proc.once('exit', net.over)
    if (login) proc.once('exit', login.over)
    proc.login = login?.link ?? null
    l.cliVersion = this.cliVersion()
    l.tasks.clear()
    this.tasks.ended(l.sessionId)
    this.follow((o) => o.gone?.(l.sessionId))
    l.asked = false
    l.limit = null
    l.moved = null
    l.mode = spec.permissionMode ?? null
    l.runtime.mode = closed ? 'default' : null
    l.runtime.accountId = acc.id
    l.runtime.procId = proc.id
    l.runtime.status = 'starting'
    proc.on('message', (m) => this.onMessage(l, proc, m))
    proc.on('control', (m) => this.onControl(l, proc, m))
    proc.on('cancel', (rid: string) => {
      l.runtime.pending = l.runtime.pending.filter((p) => p.requestId !== rid)
      if (l.runtime.status === 'waiting' && !l.runtime.pending.length) l.runtime.status = 'running'
      this.emitRuntime(l)
    })
    proc.on('exit', (code, _sig, err) => this.onExit(l, proc, code, err))
    if (closed) {
      // Without its hook it could do things without asking, so then it doesn't start at all.
      proc.hold(proc.request('initialize', { hooks: LOCKED_HOOKS }, 45000).catch((e) => new Promise((gone) => {
        this.notice(l, `This session couldn’t be locked down, so Claude didn’t start (${(e as Error).message}).`, 'error')
        l.runtime.status = 'error'
        proc.once('exit', gone)
        proc.kill()
      })))
    }
    if (team) {
      this.follow((o) => o.joined(l.sessionId))
      proc.hold(proc.request('initialize', { agents: team.agents, hooks: team.hooks, ...(team.servers ? { sdkMcpServers: team.servers } : {}) }, 45000).then((r) => {
        this.follow((o) => o.knows(l.sessionId, Array.isArray(r?.agents) ? r.agents.map((a: any) => String(a?.name)) : []))
      }).catch((e) => {
        // The hook that applies the rule for the network came with the team.
        if (net || this.office?.network?.ruled(l.sessionId)) return new Promise((gone) => {
          this.notice(l, `The studio’s network rule couldn’t be applied, so Claude didn’t start (${(e as Error).message}).`, 'error')
          l.runtime.status = 'error'
          proc.once('exit', gone)
          proc.kill()
        })
        this.notice(l, `The studio’s team couldn’t join this session (${(e as Error).message}). Claude works alone.`, 'warn')
      }))
    }
    this.emitRuntime(l)
    setTimeout(() => this.accounts.broadcast(), 0)
    return proc
  }

  private flushPartialSoon(l: Live): void {
    if (l.partialTimer) return
    l.partialTimer = setTimeout(() => {
      l.partialTimer = null
      this.emitRuntime(l)
    }, 60)
  }

  private refreshUsageSoon(l: Live, proc: ClaudeProcess, delay = 1500): void {
    if (l.usageTimer) clearTimeout(l.usageTimer)
    l.usageTimer = setTimeout(() => {
      l.usageTimer = null
      if (!proc.alive) return
      const id = proc.spec.accountId
      // For a while after it changed accounts, it can still answer with what it knew of the one before.
      void (Date.now() - proc.changedAt < 75_000 ? this.accounts.refresh(id) : this.accounts.readUsage(id, proc, 30000)).catch(() => {})
    }, delay)
  }

  private onMessage(l: Live, proc: ClaudeProcess, m: any): void {
    if (proc !== l.proc) return
    this.tasks.message(l.sessionId, m)
    if (m.type === 'system' && typeof m.subtype === 'string' && m.subtype.startsWith('task_')) this.onAgentTask(l, m)
    if ((m.type === 'assistant' || m.type === 'user') && m.parent_tool_use_id) {
      this.onAgentMessage(l, proc, m)
      return
    }
    switch (m.type) {
      case 'system':
        if ((m.subtype === 'init' || m.subtype === 'status') && typeof m.permissionMode === 'string' && m.permissionMode !== l.mode) {
          const bypass = this.modeOf(l) === 'bypassPermissions'
          l.mode = m.permissionMode
          // A stricter one that the user has just picked stays, and so does bypass: approving a plan would end it.
          if (bypass) l.picked.permissionMode = 'bypassPermissions'
          // Either its settings forbid it, or it lost it on the way.
          if (bypass && m.subtype === 'init') void this.checkBypass(l, proc)
          else if (m.subtype === 'status') {
            if (!bypass && !laxer(l.mode, l.picked.permissionMode)) delete l.picked.permissionMode
            l.runtime.mode = this.modeOf(l)
            this.keepMode(l)
            this.emitRuntime(l)
          }
        }
        if (m.subtype === 'init') {
          l.runtime.model = m.model ?? null
          if (l.runtime.status === 'starting') l.runtime.status = proc.busy ? 'running' : 'idle'
          this.emitRuntime(l)
        } else if (m.subtype === 'compact_boundary') {
          this.notice(l, 'Conversation compacted', 'info')
          this.follow((o) => o.compacted(l.sessionId))
        } else if (m.subtype === 'session_state_changed') {
          // Sent because of CLAUDE_CODE_EMIT_SESSION_STATE_EVENTS: the CLI's own view of
          // whether it is working, which also covers turns it starts by itself.
          // After a permission it only means that whoever asked goes on, which may be an agent in the background.
          if (m.state === 'running' && !l.asked) this.markSelfStartedTurn(l, proc)
          else if (m.state === 'idle' && !l.tasks.size) this.scheduleIdleClose(l)
          l.asked = m.state === 'requires_action'
          this.emitRuntime(l)
        } else if (m.subtype === 'background_tasks_changed' && Array.isArray(m.tasks)) {
          l.tasks = new Map(m.tasks.filter((t: any) => t?.task_id).map((t: any) => [String(t.task_id), String(t.description ?? '')]))
          if (!l.tasks.size && !proc.busy) this.scheduleIdleClose(l)
          this.emitRuntime(l)
        } else if (m.subtype === 'task_started' && m.task_id && m.is_backgrounded !== false) {
          l.tasks.set(String(m.task_id), String(m.description ?? ''))
          this.emitRuntime(l)
        } else if (m.subtype === 'task_started' || m.subtype === 'task_progress' || m.subtype === 'task_updated') {
          this.flushPartialSoon(l)
        } else if (m.subtype === 'task_notification' && m.task_id && m.status !== 'running') {
          l.tasks.delete(String(m.task_id))
          if (!l.tasks.size && !proc.busy) this.scheduleIdleClose(l)
          this.emitRuntime(l)
        }
        break
      case 'stream_event': {
        if (m.parent_tool_use_id) break
        if (!proc.busy) this.markSelfStartedTurn(l, proc)
        const ev = m.event ?? {}
        if (ev.type === 'message_start' && ev.message?.id) {
          l.streaming = { id: ev.message.id, usage: ev.message.usage ?? {} }
        } else if (ev.type === 'message_delta' && ev.usage && l.streaming) {
          // The final counts: assistant messages the CLI sends earlier carry partial output.
          const id = l.streaming.id
          const usage = { ...l.streaming.usage, ...ev.usage }
          l.finalUsage.set(id, usage)
          const prev = l.usage.get(id)
          if (prev) l.usage.set(id, { model: prev.model, usage })
          const tokens = toTokenUsage(usage)
          if (tokens) emit({ type: 'usage', sessionId: l.sessionId, messageId: id, usage: tokens })
          this.follow((o) => o.usage(l.sessionId, id, usage))
        } else if (ev.type === 'content_block_start' && ev.content_block?.type === 'text') {
          l.runtime.partial = ''
        } else if (ev.type === 'content_block_delta' && ev.delta?.type === 'text_delta') {
          l.runtime.partial += ev.delta.text ?? ''
          this.flushPartialSoon(l)
        }
        if (l.runtime.status === 'starting') l.runtime.status = 'running'
        break
      }
      case 'assistant': {
        if (!proc.busy) this.markSelfStartedTurn(l, proc)
        const msg = m.message ?? {}
        const real = msg.model !== '<synthetic>'
        const usage = msg.id && l.finalUsage.has(msg.id) ? l.finalUsage.get(msg.id) : msg.usage
        if (msg.id && usage && real) {
          l.usage.set(msg.id, { model: msg.model ?? '', usage })
          this.follow((o) => o.usage(l.sessionId, msg.id, usage))
        }
        if (m.error) l.apiError = m.error
        else l.sawOutput = true
        l.runtime.partial = ''
        const blocks = normalizeContent(msg.content, 'assistant')
        for (const b of blocks) {
          if (b.kind !== 'tool_use') continue
          l.calls.set(b.id, { name: b.name, input: b.input, ts: Date.now() })
          if (AGENT_TOOLS.has(b.name)) this.startAgent(l, b.id, b.input)
        }
        if (blocks.length) {
          this.emitItem(l, {
            id: msg.id ?? randomUUID(),
            role: 'assistant',
            blocks,
            ts: Date.now(),
            accountId: proc.spec.accountId,
            apiError: m.error ?? null,
            usage: real ? toTokenUsage(usage) : undefined
          })
        }
        this.emitRuntime(l)
        break
      }
      case 'user':
        this.onToolResults(l, m)
        if (l.runtime.agents.length) this.emitRuntime(l)
        break
      case 'rate_limit_event': {
        const info = m.rate_limit_info ?? {}
        // With extra usage, Claude works on past the limit.
        if (info.status === 'rejected' && !info.isUsingOverage) {
          l.apiError = 'rate_limit'
          const until = parseResetTime(info.resetsAt)
          // The answer to a request from before the account changed. It says nothing about this one.
          if (until && l.moved && Date.now() - l.moved.at < LATE_ANSWERS && Math.abs(until - l.moved.until) < 1000) {
            l.apiError = 'rate_limit'
            break
          }
          l.moved = null
          if (/^(five_hour|seven_day)/.test(info.rateLimitType ?? '')) l.limit = { type: info.rateLimitType, until: until ?? Date.now() + 60_000 }
          // When the servers are busy, it names neither a limit nor a time. What Claude says next tells which it is.
          if (until || info.rateLimitType) this.accounts.markLimited(proc.spec.accountId, until, info.rateLimitType ?? 'usage limit')
        } else {
          this.refreshUsageSoon(l, proc, 4000)
        }
        break
      }
      case 'result':
        this.onResult(l, proc, m)
        break
    }
  }

  private onResult(l: Live, proc: ClaudeProcess, m: any): void {
    const accountId = proc.spec.accountId
    // Usage for this turn, attributed to the account that served it.
    let inputTokens = 0, outputTokens = 0, cacheReadTokens = 0, cacheWriteTokens = 0, estCostUsd = 0
    for (const { model, usage } of l.usage.values()) {
      inputTokens += usage.input_tokens ?? 0
      outputTokens += usage.output_tokens ?? 0
      cacheReadTokens += usage.cache_read_input_tokens ?? 0
      cacheWriteTokens += usage.cache_creation_input_tokens ?? 0
      estCostUsd += estimateCost(model, usage)
    }
    l.usage.clear()
    l.finalUsage.clear()
    if (!l.runtime.agents.some((a) => a.status === 'running' && a.background)) l.calls.clear()
    for (const a of l.runtime.agents) if (!a.background) this.endAgent(l, a, 'stopped')
    l.streaming = null
    if (inputTokens + outputTokens + cacheReadTokens + cacheWriteTokens > 0) {
      store.addStats(accountId, { turns: 1, inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens, estCostUsd })
    }
    l.runtime.partial = ''
    // Background agents outlast the turn, and so do the questions they ask.
    l.runtime.pending = l.runtime.pending.filter((p) => p.agent && l.runtime.agents.some((a) => a.taskId === p.agent && a.status === 'running'))
    l.runtime.startedAt = null
    l.endedAt = Date.now()

    const text = String(m.result ?? '')
    // What comes after the change of accounts asks Claude to go on anyway.
    if (l.moving) return this.emitRuntime(l)
    const busy = !!m.is_error && isBusy(text)
    const limited = !busy && (l.apiError === 'rate_limit' || (m.is_error && /usage limit|rate limit|limit reached/i.test(text)))
    const authFailed = !!l.apiError && AUTH_ERRORS.has(l.apiError)
    if (m.is_error && limited && this.leftOver(l)) {
      // It was asked on the new account, and still got the old one's answer.
      staysBehind(l.cliVersion)
      log({ kind: 'warn', procId: proc.id, accountId, sessionId: l.sessionId, summary: `Claude Code ${l.cliVersion} doesn’t change accounts while it runs; restarting it instead` })
      if (this.restartOn(l, proc, this.accounts.get(accountId)!)) return
    } else if (m.is_error && (limited || authFailed)) {
      if (limited) {
        this.keepLimited(l, accountId, text)
      } else {
        const acc = this.accounts.get(accountId)
        if (acc) {
          acc.lastError = `${l.apiError}: ${text}`
          if (l.apiError === 'authentication_failed') acc.loggedIn = false
          store.save()
          this.accounts.broadcast()
        }
      }
      const waits = limited && this.byUsageLimit(l, text) && this.mayWait(l)
      if (store.data.settings.autoFailover && !l.stopped && this.failover(l, proc, limited ? 'hit its usage limit' : `failed to authenticate (${l.apiError})`, waits, limited && this.byUsageLimit(l, text))) return
      if (waits) this.waitForReset(l, proc, text)
    } else if (busy && this.mayWait(l)) this.waitForServers(l, proc)
    else if (l.cut.size) this.afterCut(l)

    l.runtime.status = m.is_error || l.runtime.continuing ? 'error' : 'idle'
    // What comes next was written with that done.
    if (m.is_error && !l.runtime.continuing) this.queue.hold(l.sessionId, 'failed')
    if (busy && !l.runtime.continuing) this.notice(l, `Anthropic’s servers are ${l.auto?.busy ? 'still busy after 12 hours' : 'busy right now'}, so Claude had to stop. It isn’t your usage limit. Send a message to try again.`, 'warn')
    else if (m.is_error && text && !l.apiError) this.notice(l, text, 'error')
    this.emitRuntime(l)
    this.refreshUsageSoon(l, proc)
    this.emitSessions()
    this.accounts.broadcast()
    this.scheduleIdleClose(l)
  }

  /** Move a session to another account after a limit or auth failure and ask Claude to carry on. */
  private failover(l: Live, proc: ClaudeProcess, why: string, waits = false, byLimit = false): boolean {
    const from = proc.spec.accountId
    const claude = this.claudePath()
    if (!claude) return false
    if (l.failovers >= this.accounts.accounts.length) {
      if (!waits) this.notice(l, 'Every account failed or is at its limit. Stopping here.', 'error')
      return false
    }
    const next = this.accounts.pick([from])
    const fromAcc = this.accounts.get(from)
    const resets = fromAcc?.limitedUntil ? ` (resets ${fmtReset(fromAcc.limitedUntil)})` : ''
    if (!next) {
      if (!waits) this.notice(l, `“${this.label(from)}” ${why}${resets}, and no other account is available.`, 'error')
      return false
    }
    l.failovers++
    store.data.sessionAccounts[l.sessionId] = next.id
    store.save()
    this.notice(l, `“${this.label(from)}” ${why}${resets}. Continuing on “${next.label}”.`, 'warn')
    if (byLimit && this.canMove(l, proc)) {
      void this.moveOn(l, proc, next)
      return true
    }
    return this.restartOn(l, proc, next)
  }

  /** Start the CLI again on this account, and ask Claude to carry on. Ends what still ran in the background. */
  private restartOn(l: Live, proc: ClaudeProcess, next: Account): boolean {
    const claude = this.claudePath()
    if (!claude) return false
    const running = l.tasks.size > 0
    if (running) this.notice(l, `Changing the account stopped ${l.tasks.size} background ${l.tasks.size === 1 ? 'task' : 'tasks'}. Claude is asked to see to ${l.tasks.size === 1 ? 'it' : 'them'}.`, 'warn')
    for (const a of l.runtime.agents) if (a.status === 'running' && a.background) {
      l.cut.set(a.toolUseId, a.description)
      this.endAgent(l, a, 'stopped')
    }
    const without = !proc.spec.restricted && this.leavesOut(l, this.modeOf(l) === 'bypassPermissions')
    let spec: SpawnSpec = {
      ...proc.spec, without, permissionMode: this.modeOf(l), accountId: next.id, resume: true, instructionsFile: instructionsFile(l.sessionId, l.cwd), mcpConfig: mcpConfigFile(next.dir, l.cwd, without)
    }
    if (ownWorkOf(l.sessionId)) spec = ownSpec(spec)
    // Agents of the old one mustn't work on beside the new one.
    if (running) proc.kill()
    else proc.close()
    try {
      l.proc = this.spawn(l, spec, claude)
    } catch (e) {
      this.notice(l, (e as Error).message, 'error')
      return false
    }
    this.askToGoOn(l, l.proc)
    return true
  }

  private askToGoOn(l: Live, proc: ClaudeProcess): void {
    l.sawOutput = false
    l.apiError = null
    proc.sendUser(`Continue from where you left off.${agentsText([...l.cut.values()])}${l.tasks.size ? ' What still runs in the background isn’t affected: leave it running, and don’t start it again.' : ''}`)
    this.stopWaiting(l)
    l.runtime.status = 'running'
    l.runtime.startedAt = Date.now()
    this.emitRuntime(l)
    this.accounts.broadcast()
  }

  /* ---------- Another account for a CLI that runs ---------- */

  /** The link its CLI gets to the account's folder. Without one to use when there's nowhere to change to, or it isn't wanted. */
  private linkFor(l: Live, spec: SpawnSpec, closed: boolean, acc: Account): Login | null {
    const { autoFailover, keepAgents } = store.data.settings
    if (closed || process.platform !== 'win32') return null
    const follows = autoFailover && keepAgents && canFollow(this.cliVersion()) && this.accounts.accounts.some((a) => a.id !== spec.accountId && a.enabled && a.loggedIn)
    // An earlier CLI may have had one, and its paths are in the conversation.
    if (!follows && !spec.resume) return null
    try {
      return makeLogin(acc.dir, l.sessionId, follows)
    } catch (e) {
      log({ kind: 'warn', accountId: acc.id, sessionId: spec.sessionId ?? undefined, summary: `No link for this session, so a change of accounts restarts it: ${(e as Error).message}` })
      return null
    }
  }

  /** Whether it changes accounts as it runs. With nothing in the background, a restart loses nothing and is the surer way. */
  private canMove(l: Live, proc: ClaudeProcess): boolean {
    const { autoFailover, keepAgents } = store.data.settings
    return proc.alive && !!proc.login && l.tasks.size > 0 && autoFailover && keepAgents && canFollow(l.cliVersion)
  }

  /** Sign its CLI in to this account. True when that worked and the CLI had time to notice; nothing else starts here until then. */
  private async move(l: Live, proc: ClaudeProcess, next: Account): Promise<boolean> {
    const from = this.accounts.get(proc.spec.accountId)
    if (!from || !proc.login) return false
    l.moving = true
    proc.movesTo = next.id
    l.runtime.status = 'running'
    l.runtime.startedAt = Date.now()
    this.emitRuntime(l)
    try {
      this.accounts.prepare(next)
      const wanted = () => proc.alive && l.proc === proc && !l.stopped && this.accounts.usable(next)
      if (!(await moveLogin(proc.login, from.dir, next.dir, wanted))) return false
      l.moved = { at: Date.now(), until: from.limitedUntil ?? 0 }
      l.limit = null
      proc.changedAt = Date.now()
      proc.spec.accountId = l.runtime.accountId = next.id
      log({ kind: 'info', procId: proc.id, accountId: next.id, sessionId: l.sessionId, summary: `Changed the account of the running CLI; ${l.tasks.size} in the background go on` })
      this.accounts.broadcast()
      await new Promise((r) => setTimeout(r, SETTLE))
      return true
    } catch (e) {
      log({ kind: 'warn', procId: proc.id, sessionId: l.sessionId, summary: `Changing the account: ${(e as Error).message}` })
      return false
    } finally {
      l.moving = false
      proc.movesTo = null
    }
  }

  private async moveOn(l: Live, proc: ClaudeProcess, next: Account): Promise<void> {
    const moved = await this.move(l, proc, next)
    // Whoever ended it has said so.
    if (l.proc !== proc || !proc.alive) return
    if (l.stopped) {
      l.runtime.status = proc.busy ? 'running' : 'idle'
      return this.emitRuntime(l)
    }
    if (moved) return this.askToGoOn(l, proc)
    const other = this.accounts.usable(next) ? next : this.accounts.pick([proc.spec.accountId])
    if (other) {
      store.data.sessionAccounts[l.sessionId] = other.id
      store.save()
      if (this.restartOn(l, proc, other)) return
    } else {
      if (this.mayWait(l)) this.waitForReset(l, proc, '')
      // Nobody can say which account it's on, so it doesn't go on later as it is.
      const from = this.accounts.get(proc.spec.accountId)
      if (!from || !leadsTo(proc.login!, from.dir)) proc.kill()
    }
    l.runtime.status = 'error'
    this.emitRuntime(l)
  }

  /** Whether a limit it just ran into is that of the account before: it would have reported a new one. */
  private leftOver(l: Live): boolean {
    return !!l.moved && Date.now() - l.moved.at < LATE_ANSWERS
  }

  /* ---------- Going on by itself after a usage limit ---------- */

  /** Whether that error is a usage limit, and not a busy server, spending or anything else that takes no waiting. */
  private byUsageLimit(l: Live, text: string): boolean {
    return isUsageLimit(text) || (!isBusy(text) && !!l.limit && l.limit.until > Date.now() && l.apiError === 'rate_limit')
  }

  /** Make sure the account counts as limited. The CLI reports a limit once, and a reading that lags behind can clear it. */
  private keepLimited(l: Live, accountId: string, text: string): void {
    const acc = this.accounts.get(accountId)
    if (!acc || (acc.limitedUntil && acc.limitedUntil > Date.now())) return
    const known = l.limit && l.limit.until > Date.now() ? l.limit : null
    this.accounts.markLimited(accountId, known?.until ?? null, known?.type ?? (isUsageLimit(text) ? limitIn(text) : 'usage limit'))
  }

  private mayWait(l: Live): boolean {
    return store.data.settings.autoContinue && !l.stopped
  }

  private showWaiting(l: Live): void {
    const w = this.continuer.get(l.sessionId)
    l.runtime.continuing = w ? { at: w.at, accountId: w.accountId, limit: w.limit, tries: w.tries, model: w.model, effort: w.effort, permissionMode: w.permissionMode, fast: w.fast } : null
    // While it waits, the window holds back the messages that are queued.
    if (w && l.runtime.status === 'idle') l.runtime.status = 'error'
    else if (!w && l.runtime.status === 'error') l.runtime.status = 'idle'
  }

  /** Have the session go on when the limit has reset. */
  private waitForReset(l: Live, proc: ClaudeProcess, text: string): void {
    const { spec } = proc
    const had = this.continuer.get(l.sessionId)
    // One that got somewhere before the limit was back starts counting again.
    const tries = had ? had.tries : l.auto ? (l.sawOutput && Date.now() - l.auto.at > PROGRESS ? 0 : l.auto.tries + (l.auto.busy ? 0 : 1)) : 0
    if (tries >= MAX_TRIES) {
      l.auto = null
      this.notice(l, `Switchboard asked Claude to continue ${MAX_TRIES} times, and each time the usage limit was still there. It won’t try again by itself.`, 'warn')
      return
    }
    const limit = l.limit && l.limit.until > Date.now() ? l.limit.type : limitIn(text)
    const next = this.continuer.next(spec.accountId, limit, tries)
    if (!next) return this.notice(l, `“${this.label(spec.accountId)}” hit its usage limit, and no account is there to continue with.`, 'error')
    this.continuer.set(l.sessionId, {
      ...next, ...(had ? { at: Math.max(next.at, had.earliest), earliest: had.earliest } : {}), tries, cwd: l.cwd,
      model: spec.model ?? 'default', effort: (spec.effort ?? 'default') as SendRequest['effort'], permissionMode: this.modeOf(l), fast: !!spec.fast,
      agents: [...new Set([...(had?.agents ?? []), ...l.cut.values()])]
    })
    this.usePicked(l)
    if (!had) this.notice(l, `“${this.label(spec.accountId)}” hit its usage limit. Claude continues by itself when it has reset (${fmtReset(this.continuer.get(l.sessionId)?.at ?? next.at)}).`, 'info')
  }

  /** Have the session go on once Anthropic's servers have room again. Nobody says when, so it tries, less and less often. */
  private waitForServers(l: Live, proc: ClaudeProcess): void {
    const { spec } = proc
    const last = l.sawOutput && l.auto && Date.now() - l.auto.at > PROGRESS ? null : l.auto
    const busy: Busy = last?.busy ? { since: last.busy.since, tries: last.busy.tries + 1 } : { since: Date.now(), tries: 0 }
    const at = busyNext(busy)
    if (!at) return
    this.continuer.set(l.sessionId, {
      at, earliest: at, guess: false, accountId: spec.accountId, limit: BUSY, busy, tries: last?.tries ?? 0, cwd: l.cwd,
      model: spec.model ?? 'default', effort: (spec.effort ?? 'default') as SendRequest['effort'], permissionMode: this.modeOf(l), fast: !!spec.fast,
      agents: [...l.cut.values()]
    })
    this.usePicked(l)
    if (!busy.tries) this.notice(l, 'Anthropic’s servers are busy right now, so Claude had to stop. It isn’t your usage limit. Claude continues by itself when they have room again.', 'info')
  }

  /** The user changed something in the message box. What goes out by itself has to go by that, too. */
  setPrefs(sessionId: string, patch: Partial<SessionPrefs>): void {
    const l = this.live.get(sessionId)
    if (!l) return
    Object.assign(l.picked, patch, l.runtime.outside ? { permissionMode: 'default' } : {})
    if (patch.permissionMode) {
      l.runtime.mode = l.picked.permissionMode
      l.forbidden = false
      this.keepMode(l)
      // Messages that wait were written before this, and bypass counts for all of them, or for none.
      this.queue.bypass(sessionId, this.modeOf(l))
    }
    this.usePicked(l)
    this.emitRuntime(l)
    if (!patch.permissionMode || !l.proc?.alive) return
    const proc = l.proc, mode = this.modeOf(l)
    if (mode === 'bypassPermissions') void this.checkBypass(l, proc)
    // A CLI that started in bypass doesn't ask any more, so it has to hear that this changed.
    // Nor does one that's in the middle of something in a mode that allows more than what's shown now.
    else if (proc.spec.permissionMode === 'bypassPermissions' || laxer(l.mode, mode)) proc.request('set_permission_mode', { mode }).catch(() => {})
  }

  /** What a session goes on with when it's opened again. */
  private keepMode(l: Live): void {
    if (l.runtime.outside) return
    const mode = this.modeOf(l), all = store.data.modes
    if (all[l.sessionId] === mode) return
    // The newest are at the end.
    delete all[l.sessionId]
    all[l.sessionId] = mode
    for (const old of Object.keys(all).slice(0, -2000)) delete all[old]
    store.save()
  }

  /**
   * Bypass is on here: have the CLI change to it. One that started in another mode can't, which doesn't matter,
   * because then it asks and gets a yes. But it says whether its settings forbid bypass. What waits is answered after that.
   */
  private checkBypass(l: Live, proc: ClaudeProcess): Promise<void> {
    const check = proc.request('set_permission_mode', { mode: 'bypassPermissions' }, 5000).then(() => {}, (e) => {
      if (/disabled by settings/i.test((e as Error).message) && proc === l.proc && this.modeOf(l) === 'bypassPermissions') this.noBypass(l)
    }).then(() => {
      if (l.checking === check) l.checking = null
      if (proc !== l.proc || !proc.alive) return
      for (const pr of [...l.runtime.pending]) {
        const answer = this.inBypass(l, pr)
        if (!answer) continue
        this.logBypass(l, proc, pr, answer)
        this.respondPermission(l.sessionId, pr.requestId, answer)
      }
    })
    return (l.checking = check)
  }

  /** Claude Code's settings forbid bypass, so it's off again. */
  private noBypass(l: Live): void {
    delete l.picked.permissionMode
    // It may still be called that in here, though the CLI never was in it.
    if (l.mode === 'bypassPermissions') l.mode = 'default'
    l.forbidden = true
    l.runtime.mode = this.modeOf(l)
    this.keepMode(l)
    this.notice(l, 'Claude Code’s settings turn “Bypass permissions” off here, so Claude asks before it acts.', 'warn')
    this.emitRuntime(l)
  }

  /**
   * The one place that answers in bypass: yes, or no with a reason for what would open what strangers wrote
   * (see strangers.ts). Null only for a real question, and where bypass isn't on.
   */
  private inBypass(l: Live, pr: PermissionRequest): PermissionDecision | null {
    if (this.modeOf(l) !== 'bypassPermissions' || pr.elicit || pr.toolName === 'AskUserQuestion') return null
    const why = opensStrangers(l.sessionId, pr.toolName, pr.input, l.cwd)
    return why ? { behavior: 'deny', message: why } : { behavior: 'allow' }
  }

  /** The same for what Switchboard's own hook says before a call: it never has the user asked in bypass. */
  private hookInBypass(l: Live, input: any, answer: Record<string, unknown>): Record<string, unknown> {
    const said = answer.hookSpecificOutput as Record<string, unknown> | undefined
    if (this.modeOf(l) !== 'bypassPermissions' || !input?.tool_name || input.hook_event_name !== 'PreToolUse' || said?.permissionDecision === 'deny' || said?.permissionDecision === 'allow') return answer
    const why = opensStrangers(l.sessionId, String(input.tool_name), input.tool_input, String(input.cwd || l.cwd))
    if (why) return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: why } }
    if (said?.permissionDecision !== 'ask') return answer
    const { permissionDecision: _d, permissionDecisionReason: _r, ...rest } = said
    return Object.keys(rest).length > 1 ? { ...answer, hookSpecificOutput: rest } : {}
  }

  private logBypass(l: Live, proc: ClaudeProcess, pr: PermissionRequest, answer: PermissionDecision): void {
    log({ kind: 'info', procId: proc.id, accountId: l.runtime.accountId, sessionId: l.sessionId, summary: `${answer.behavior === 'allow' ? 'Auto-allowed' : 'Refused'} ${callText(pr)} (Bypass permissions)` })
  }

  /** Why the user is asked, so that a card nobody expected can be explained. */
  private logAsk(l: Live, proc: ClaudeProcess, pr: PermissionRequest): void {
    const bypass = this.modeOf(l) === 'bypassPermissions'
    const why = l.runtime.outside ? 'works on a stranger’s report' : pr.elicit || pr.toolName === 'AskUserQuestion' ? 'a question only the user can answer' : l.forbidden ? 'Claude Code’s settings forbid bypass' : bypass ? 'NOT EXPECTED in bypass' : 'bypass is off'
    log({
      kind: bypass && !pr.elicit && pr.toolName !== 'AskUserQuestion' ? 'warn' : 'info', procId: proc.id, accountId: l.runtime.accountId, sessionId: l.sessionId,
      summary: `Asks the user: ${callText(pr)} · why: ${why} · source: ${pr.decisionType ?? (pr.elicit ? 'connector' : 'not given')}${pr.reason ? ` (${pr.reason.slice(0, 120)})` : ''} · mode: ${this.modeOf(l)}, CLI: ${l.mode ?? 'default'}, started in: ${proc.spec.permissionMode ?? 'default'}${pr.agent ? ` · agent ${pr.agent}` : ''}`
    })
  }

  private modeOf(l: Live): PermissionMode {
    if (l.runtime.outside) return 'default'
    return l.picked.permissionMode ?? ((l.mode ?? 'default') as PermissionMode)
  }

  private usePicked(l: Live): void {
    const w = this.continuer.get(l.sessionId)
    if (!w || !Object.keys(l.picked).length) return
    const { accountId, ...rest } = l.picked
    const next = accountId && accountId !== w.accountId && this.accounts.get(accountId) ? this.continuer.next(accountId, w.limit, 0) : null
    if (next) store.data.sessionAccounts[l.sessionId] = accountId!
    this.continuer.set(l.sessionId, { ...w, ...rest, ...(next ? { ...next, at: Math.max(next.at, w.earliest), earliest: w.earliest } : {}) })
  }

  /** No more waiting: something else happens, or the user doesn't want it. */
  private stopWaiting(l: Live): void {
    if (l.cutTimer) clearTimeout(l.cutTimer)
    l.cutTimer = null
    l.cut.clear()
    this.continuer.remove(l.sessionId)
  }

  /** The limit ended an agent in the background. */
  private cutOff(l: Live, a: AgentRun): void {
    l.cut.set(a.toolUseId, a.description)
    const w = this.continuer.get(l.sessionId)
    if (w) this.continuer.set(l.sessionId, { ...w, agents: [...new Set([...w.agents, a.description])] })
    else this.afterCut(l)
  }

  /**
   * Claude's own turn may have ended well before that. Usually the CLI starts another one to tell it
   * about the agent, which runs into the limit as well; give that a moment, then see to it here.
   */
  private afterCut(l: Live): void {
    if (l.cutTimer) clearTimeout(l.cutTimer)
    l.cutTimer = setTimeout(() => {
      l.cutTimer = null
      const proc = l.proc
      // The others either finish or run into the limit too, and then this comes again.
      if (!proc?.alive || proc.busy || l.moving || !l.cut.size || !this.mayWait(l) || this.continuer.get(l.sessionId)) return
      if (!this.canMove(l, proc) && l.runtime.agents.some((a) => a.background && a.status === 'running')) return
      if (this.leftOver(l)) return this.askToGoOn(l, proc)
      this.keepLimited(l, proc.spec.accountId, '')
      if (store.data.settings.autoFailover && this.failover(l, proc, 'hit its usage limit', true, true)) return
      this.waitForReset(l, proc, '')
    }, 3000)
  }

  private async carryOn(sessionId: string, accountId: string, now: boolean): Promise<void> {
    const w = this.continuer.get(sessionId)
    if (!w) return
    const l = this.getLive(sessionId, w.cwd)
    try {
      // Its conversation was deleted
      if (!sessionFile(sessionId)) return this.stopWaiting(l)
      await this.send({
        sessionId, cwd: w.cwd, text: continueText(w, now), attachments: [], accountId,
        model: w.model, effort: w.effort, permissionMode: w.permissionMode, fast: w.fast
        // Only the ones that go out by themselves count as tries.
      }, { auto: { at: Date.now(), tries: (now || w.closed) && !w.busy ? w.tries - 1 : w.tries, ...(w.busy ? { busy: w.busy } : {}), ...(w.closed ? { closed: true } : {}) } })
    } catch (e) {
      this.stopWaiting(l)
      this.queue.hold(sessionId, 'failed')
      if (now) throw e
      this.notice(l, `Claude couldn’t continue ${w.closed ? 'after Switchboard was closed' : w.busy ? 'after the servers were busy' : 'after the usage limit'}: ${(e as Error).message}`, 'error')
    }
  }

  /** The accounts are ready, so sessions that waited while Switchboard was closed can go on. */
  startContinuing(): void {
    this.continuer.start()
    this.queue.start()
  }

  /** Nothing waits any more, or nothing that waits for this account. */
  cancelContinuing(accountId?: string): void {
    for (const [id, w] of this.continuer.all()) if (!accountId || w.accountId === accountId) void this.cancelContinue(id, accountId ? 'stopped' : 'off')
  }

  /** The account is about to be removed: nothing waits for it, and sessions that work on it are told why they stop. */
  leaveAccount(accountId: string): void {
    for (const [id, w] of this.continuer.all()) {
      if (w.accountId === accountId) this.notice(this.getLive(id, w.cwd), `“${this.label(accountId)}” was removed, so Claude doesn’t continue by itself. Send a message to continue on another account.`, 'warn')
    }
    this.cancelContinuing(accountId)
    for (const l of this.live.values()) {
      if (l.proc?.alive && l.proc.spec.accountId === accountId && (l.proc.busy || l.tasks.size)) {
        this.queue.hold(l.sessionId, 'failed')
        this.notice(l, `“${this.label(accountId)}” was removed, so Claude had to stop. Send a message to continue on another account.`, 'warn')
      }
    }
  }

  private onControl(l: Live, proc: ClaudeProcess, m: any): void {
    const req = m.request ?? {}
    if (l.checking && (req.subtype === 'can_use_tool' || req.subtype === 'hook_callback')) {
      void l.checking.then(() => { if (proc.alive) this.onControl(l, proc, m) })
      return
    }
    if (req.subtype === 'hook_callback') {
      if (l.runtime.outside) return proc.respond(m.request_id, outsideHook(req.input), true)
      let answer: Record<string, unknown> = {}
      try {
        answer = this.office?.hook(l.sessionId, String(req.callback_id), req.input ?? {}) ?? {}
      } catch (e) {
        log({ kind: 'warn', procId: proc.id, sessionId: l.sessionId, summary: `Office: ${(e as Error).message}` })
        answer = this.office?.broken?.(String(req.callback_id), req.input) ?? {}
      }
      answer = this.hookInBypass(l, req.input, ownAnswer(l.sessionId, req.input, answer))
      const reply = () => { if (proc.alive) proc.respond(m.request_id, answer, !Object.keys(answer).length) }
      // Before a command that can change files, the studio takes a short look at how they are.
      const look = this.ask((o) => o.before?.(l.sessionId, String(req.callback_id), req.input) ?? null, null)
      if (look) void look.then(reply, reply)
      else reply()
      return
    }
    if (req.subtype === 'mcp_message') {
      const answer = this.ask((o) => o.tools?.(l.sessionId, String(req.server_name), req.message) ?? null, null)
      if (!answer) return proc.respondError(m.request_id, 'Switchboard has no such server')
      answer.then((mcp_response) => proc.respond(m.request_id, { mcp_response }, true), () => proc.respondError(m.request_id, 'Something in Switchboard went wrong'))
      return
    }
    if (req.subtype === 'can_use_tool') {
      if (typeof req.tool_name !== 'string' || !req.tool_name) return proc.respondError(m.request_id, 'Switchboard can’t ask for permission without the name of a tool')
      const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.replace(/\x1b\[[0-9;]*m/g, '') : null)
      const pr: PermissionRequest = {
        requestId: m.request_id,
        sessionId: l.sessionId,
        toolName: req.tool_name,
        toolUseId: req.tool_use_id ?? null,
        input: req.input ?? {},
        // Nothing is allowed for longer than this once where the task came from outside.
        suggestions: l.runtime.outside ? [] : req.permission_suggestions ?? [],
        reason: str(req.decision_reason),
        blockedPath: req.blocked_path ?? null,
        blockedOutside: typeof req.blocked_path === 'string' && leadsOutside(req.blocked_path, l.cwd),
        title: str(req.title),
        displayName: str(req.display_name),
        description: str(req.description),
        decisionType: str(req.decision_reason_type),
        mcpServer: str(req.mcp_server),
        agent: str(req.agent_id),
        createdAt: Date.now()
      }
      const answer = this.inBypass(l, pr)
      if (answer) {
        proc.respond(m.request_id, answer.behavior === 'allow' ? { behavior: 'allow', updatedInput: pr.input } : { behavior: 'deny', message: answer.message })
        return this.logBypass(l, proc, pr, answer)
      }
      const category = l.runtime.outside ? null : autoAllowCategory(pr, l.cwd, store.data.settings.autoAllow, !!req.requires_user_interaction)
      if (category) {
        proc.respond(m.request_id, { behavior: 'allow', updatedInput: pr.input })
        log({
          kind: 'info',
          procId: proc.id,
          accountId: l.runtime.accountId,
          sessionId: l.sessionId,
          summary: `Auto-allowed ${pr.toolName}${toolSummary(pr.toolName, pr.input) ? ': ' + toolSummary(pr.toolName, pr.input).slice(0, 160) : ''} (Settings → Permissions: ${category})`
        })
        return
      }
      if (tooDeep(pr)) {
        this.notice(l, `Claude asked to use ${pr.toolName} with input that is nested too deeply to show you, so Switchboard refused.`, 'warn')
        return proc.respond(m.request_id, { behavior: 'deny', message: 'Switchboard refused this: the input is nested too deeply to show it to the user for approval. The user hasn’t seen it. Use input with a flatter structure.' })
      }
      l.runtime.pending.push(pr)
      this.logAsk(l, proc, pr)
      // A background agent can ask while Claude itself is idle: the session isn't mid-turn then.
      if (proc.busy) l.runtime.status = 'waiting'
      this.emitRuntime(l)
      this.onPermissionRequest?.(pr, l.cwd)
      return
    }
    if (req.subtype === 'elicitation') {
      if (tooDeep(req)) {
        this.notice(l, 'A connector asked for something with a form that is nested too deeply to show you, so Switchboard declined.', 'warn')
        return proc.respond(m.request_id, { action: 'decline' })
      }
      const url = req.mode === 'url' && /^https?:\/\//i.test(req.url ?? '') ? String(req.url) : null
      const pr: PermissionRequest = {
        requestId: m.request_id,
        sessionId: l.sessionId,
        toolName: 'Elicitation',
        toolUseId: null,
        input: {},
        suggestions: [],
        reason: null,
        blockedPath: null,
        title: null,
        displayName: null,
        description: null,
        decisionType: null,
        mcpServer: String(req.mcp_server_name ?? ''),
        agent: null,
        elicit: {
          server: String(req.mcp_server_name ?? ''),
          message: typeof req.message === 'string' ? req.message : req.message == null ? '' : JSON.stringify(req.message, null, 2),
          mode: url ? 'url' : 'form',
          url,
          schema: req.requested_schema ?? null,
          order: Array.isArray(req.property_order) ? req.property_order.map(String) : []
        },
        createdAt: Date.now()
      }
      l.runtime.pending.push(pr)
      this.logAsk(l, proc, pr)
      if (proc.busy) l.runtime.status = 'waiting'
      this.emitRuntime(l)
      this.onPermissionRequest?.(pr, l.cwd)
      return
    }
    proc.respondError(m.request_id, `Switchboard does not handle ${req.subtype} requests`)
  }

  /* ---------- Connectors and plugins ---------- */

  /** The CLI process of a session, while it runs. */
  process(sessionId: string): ClaudeProcess | null {
    const p = this.live.get(sessionId)?.proc
    return p?.alive ? p : null
  }

  /** Running CLI processes whose session is in the same project as `cwd` (any project if it's left out). */
  private processes(cwd?: string, accountId?: string): ClaudeProcess[] {
    const key = cwd === undefined ? null : projectKey(cwd)
    return [...this.live.values()]
      .filter((l) => l.proc?.alive && (!accountId || l.proc.spec.accountId === accountId) && (key === null || projectKey(l.cwd) === key))
      .map((l) => l.proc!)
  }

  /** Pass a change on to running sessions. One that doesn't know the connector has nothing to change. */
  tellSessions(request: string, payload: Record<string, unknown>, cwd?: string, accountId?: string): void {
    for (const p of this.processes(cwd, accountId)) p.request(request, payload, 60000).catch(() => {})
  }

  /** After Settings → Permissions changes, approve waiting requests the new settings cover. */
  applyAutoAllowToPending(): void {
    for (const l of this.live.values()) {
      if (!l.proc?.alive || !l.runtime.pending.length || l.runtime.outside) continue
      for (const pr of [...l.runtime.pending]) {
        if (pr.elicit) continue
        const category = autoAllowCategory(pr, l.cwd, store.data.settings.autoAllow, false)
        if (!category) continue
        log({ kind: 'info', procId: l.proc.id, accountId: l.runtime.accountId, sessionId: l.sessionId, summary: `Auto-allowed waiting ${pr.toolName} request (Settings → Permissions: ${category})` })
        this.respondPermission(l.sessionId, pr.requestId, { behavior: 'allow' })
      }
    }
  }

  respondPermission(sessionId: string, requestId: string, decision: PermissionDecision): void {
    const l = this.live.get(sessionId)
    if (!l?.proc) throw new Error('That session is no longer running.')
    const pr = l.runtime.pending.find((p) => p.requestId === requestId)
    if (!pr) return
    let response: Record<string, unknown>
    if (pr.elicit) {
      response = decision.behavior === 'allow' ? { action: 'accept', ...(decision.updatedInput ? { content: decision.updatedInput } : {}) } : { action: 'decline' }
    } else if (decision.behavior === 'allow') {
      response = { behavior: 'allow', updatedInput: decision.updatedInput ?? pr.input }
      if (decision.always && pr.suggestions.length) response.updatedPermissions = pr.suggestions
    } else {
      response = { behavior: 'deny', message: decision.message || 'The user denied this action.' }
    }
    l.proc.respond(requestId, response)
    if (pr.toolUseId && decision.behavior === 'allow') this.follow((o) => o.allowed?.(sessionId, pr.toolUseId!))
    l.runtime.pending = l.runtime.pending.filter((p) => p.requestId !== requestId)
    if (!l.runtime.pending.length && l.runtime.status === 'waiting') l.runtime.status = 'running'
    this.emitRuntime(l)
  }

  /** Send the message to carry on after a limit now, without waiting for the reset. */
  async continueNow(sessionId: string): Promise<void> {
    const w = this.continuer.get(sessionId)
    if (!w) return
    const l = this.live.get(sessionId)
    if (l?.proc?.busy || l?.runtime.pending.length) throw new Error('Claude is still working on something. Wait for it or press Stop.')
    const own = this.accounts.get(w.accountId)
    const other = own && this.accounts.usable(own) || !store.data.settings.autoFailover ? null : this.accounts.pick([w.accountId])
    await this.carryOn(sessionId, other?.id ?? w.accountId, true)
  }

  /** Don't carry on after the limit, and not with what's queued either. */
  async cancelContinue(sessionId: string, why: 'stopped' | 'off' = 'stopped'): Promise<void> {
    this.queue.hold(sessionId, why)
    const l = this.live.get(sessionId)
    if (!l) return
    l.stopped = true
    l.auto = null
    this.stopWaiting(l)
  }

  async interrupt(sessionId: string): Promise<void> {
    await this.cancelContinue(sessionId)
    const l = this.live.get(sessionId)
    if (!l?.proc) return
    for (const p of l.runtime.pending) {
      try {
        l.proc.respond(p.requestId, p.elicit ? { action: 'cancel' } : { behavior: 'deny', message: 'Interrupted by the user.', interrupt: true })
      } catch {
        /* ignore */
      }
    }
    l.runtime.pending = []
    this.emitRuntime(l)
    await l.proc.interrupt()
  }

  runtime(sessionId: string): SessionRuntime | null {
    return this.live.get(sessionId)?.runtime ?? null
  }

  /** End a session's process and everything it started, and wait until they're gone. */
  async end(sessionId: string): Promise<void> {
    await this.cancelContinue(sessionId)
    const proc = this.live.get(sessionId)?.proc
    if (!proc?.alive) return
    await new Promise<void>((done) => {
      const timer = setTimeout(done, 8000)
      proc.once('exit', () => (clearTimeout(timer), done()))
      proc.kill()
    })
  }

  private onExit(l: Live, proc: ClaudeProcess, code: number | null, err: string | null): void {
    if (proc !== l.proc) return
    l.proc = null
    const hadTasks = l.tasks.size > 0
    l.tasks.clear()
    this.tasks.ended(l.sessionId)
    this.follow((o) => o.gone?.(l.sessionId))
    if (l.idleTimer) clearTimeout(l.idleTimer)
    l.idleTimer = null
    l.runtime.procId = null
    for (const a of l.runtime.agents) this.endAgent(l, a, 'stopped')
    l.runtime.pending = []
    l.runtime.partial = ''
    l.runtime.startedAt = null
    if ((proc.busy || hadTasks) && !proc.killedByUs) {
      this.queue.hold(l.sessionId, 'failed')
      const tail = proc.stderr.trim().split('\n').slice(-3).join(' ')
      this.notice(l, `The Claude CLI exited unexpectedly (${err ?? code}).${tail ? ' ' + tail : ''}`, 'error')
      l.runtime.status = 'error'
    } else if (l.runtime.status !== 'error') {
      l.runtime.status = 'idle'
    }
    this.emitRuntime(l)
    this.accounts.broadcast()
  }

  /** Switchboard closes, perhaps for an update: what's in the middle of something goes on after the next start. */
  private keepForLater(l: Live): void {
    const proc = l.proc
    // What Switchboard started by itself, it starts again by itself.
    if (!proc?.alive || proc.goesOn || l.stopped || l.runtime.outside || ownWorkOf(l.sessionId)) return
    const agents = l.runtime.agents.filter((a) => a.status === 'running')
    // A server in the background is no reason to go on.
    if (!proc.busy && !l.moving && !l.cut.size && !agents.length) return
    proc.goesOn = true
    const had = this.continuer.get(l.sessionId)
    const own = new Set(agents.map((a) => a.taskId))
    const closed = { turn: proc.busy || l.moving, agents: agents.map((a) => ({ ...a })), commands: [...l.tasks].filter(([id]) => !own.has(id)).map(([, what]) => what) }
    const { spec } = proc
    const now = Date.now()
    this.continuer.set(l.sessionId, had ? { ...had, closed } : {
      at: now, earliest: now, guess: false, accountId: spec.accountId, limit: CLOSED, tries: 0, cwd: l.cwd,
      model: spec.model ?? 'default', effort: (spec.effort ?? 'default') as SendRequest['effort'], permissionMode: this.modeOf(l), fast: !!spec.fast,
      agents: [...l.cut.values()], closed
    })
    this.usePicked(l)
  }

  shutdown(): void {
    this.continuer.stop()
    if (store.data.settings.autoContinue) for (const l of this.live.values()) this.keepForLater(l)
    this.queue.stop()
    this.tasks.shutdown()
  }
}

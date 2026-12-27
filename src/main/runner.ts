import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { basename } from 'node:path'
import { RULE_RE, type AgentRun, type Attachment, type Block, type PermissionDecision, type PermissionMode, type PermissionRequest, type SendRequest, type SessionPrefs, type SessionRuntime, type TranscriptItem } from '../shared/types'
import { AGENT_TOOLS, fmtReset, toolSummary } from '../shared/tools'
import { AccountManager, parseResetTime } from './accounts'
import { ClaudeProcess, type SpawnSpec } from './cli'
import { agentsText, Continuer, continueText, isBusy, isUsageLimit, limitIn, MAX_TRIES, PROGRESS } from './continuing'
import { emit } from './events'
import { log } from './log'
import { cliEnv } from './paths'
import { autoAllowCategory } from './permissions'
import { mcpConfigFile, projectKey } from './mcp'
import { imageUrl } from './media'
import { LEFT, type Studio } from './officeTeam'
import { homeOf, isOutside, LOCKED_ENV, LOCKED_HOOKS, lockDown, markOutside, outsideHook } from './outside'
import { assignProject, instructionsFile } from './projects'
import { attachProducedMedia, listSessions, normalizeContent, sessionFile, tooDeep, toTokenUsage, type ToolCallInfo } from './sessions'
import { store } from './store'
import { strangersIn } from './strangers'

const IDLE_CLOSE_MS = 15 * 60 * 1000

/** Trimmed, de-duplicated permission rules; anything that isn't a rule is left out. */
export function cleanRules(rules: string[] | undefined): string[] {
  return [...new Set((rules ?? []).map((r) => r.trim()).filter((r) => RULE_RE.test(r)))]
}

const STRICTEST_FIRST = ['plan', 'default', 'acceptEdits', 'auto', 'bypassPermissions']
/** Whether `mode` allows more than `than`. */
const laxer = (mode: string | null, than: string | undefined): boolean => !!than && STRICTEST_FIRST.indexOf(mode ?? 'default') > STRICTEST_FIRST.indexOf(than)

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
  /** The last message was an automatic one, sent after a limit: when, and how many before it got nowhere. */
  auto: { at: number; tries: number } | null
  /** The user stopped it, so it doesn't go on by itself. */
  stopped: boolean
  /** The permission mode `proc` is in now. Allowing all edits or a plan changes it on the way. */
  mode: string | null
  /** What the user changed in the message box since the last message. */
  picked: Partial<SessionPrefs>
  /** Tool calls the studio's hook wants the user asked about. */
  guarded: Set<string>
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
  /** Called when the app goes from no session working to some session working, and back. */
  onWorkingChange: ((working: boolean) => void) | null = null
  private wasWorking = false
  /** Something changed in a session that works on something from outside. */
  onOutside: ((rt: SessionRuntime) => void) | null = null
  /** The studio follows along, and gives office sessions their team. */
  office: Studio | null = null

  /** Sessions that wait for a usage limit to reset. */
  private continuer: Continuer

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
        return !!l && (!!l.proc?.busy || l.runtime.pending.length > 0)
      },
      carryOn: async (id, accountId) => this.carryOn(id, accountId, false),
      dropped: (id, cwd, why) => this.notice(this.getLive(id, cwd), why, 'warn')
    })
    for (const [id, w] of this.continuer.all()) this.showWaiting(this.getLive(id, w.cwd))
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
        auto: null,
        stopped: false,
        mode: null,
        picked: {},
        guarded: new Set()
      }
      this.live.set(sessionId, l)
    }
    return l
  }

  private emitRuntime(l: Live): void {
    l.runtime.backgroundTasks = l.proc?.alive ? l.tasks.size : 0
    emit({ type: 'runtime', runtime: { ...l.runtime, pending: [...l.runtime.pending], agents: l.runtime.agents.map((a) => ({ ...a })) } })
    this.follow((o) => o.runtime(l.runtime))
    if (l.runtime.outside) this.onOutside?.(l.runtime)
    const working = this.anyWorking()
    if (working !== this.wasWorking) {
      this.wasWorking = working
      this.onWorkingChange?.(working)
    }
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

  private startAgent(l: Live, toolUseId: string, input: any): void {
    if (this.agent(l, toolUseId)) return
    l.runtime.agents.push({
      toolUseId,
      taskId: null,
      description: String(input?.description ?? 'Agent'),
      type: String(input?.subagent_type ?? 'general-purpose'),
      status: 'running',
      background: !!input?.run_in_background,
      tokens: 0,
      toolUses: 0,
      startedAt: Date.now(),
      endedAt: null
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
        if (AGENT_TOOLS.has(b.name)) this.startAgent(l, b.id, b.input) // agents can start agents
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
    emit({ type: 'sessions', sessions: listSessions() })
  }

  private label(id: string | null): string {
    return (id && this.accounts.get(id)?.label) || 'unknown account'
  }

  private noAccountMessage(): string {
    const accs = this.accounts.accounts
    if (!accs.length) return 'No accounts yet. Add one in Settings → Accounts.'
    if (!accs.some((a) => a.loggedIn)) return 'No account is signed in. Sign in under Settings → Accounts.'
    if (!accs.some((a) => a.loggedIn && a.enabled)) return 'Every signed-in account is turned off. Turn one on in Settings → Accounts.'
    const soonest = accs.map((a) => a.limitedUntil ?? Infinity).reduce((a, b) => Math.min(a, b), Infinity)
    return `Every account is at its usage limit${Number.isFinite(soonest) ? ` (first one resets ${fmtReset(soonest)})` : ''}.`
  }

  /** `auto`: Switchboard sends it itself, after a usage limit. */
  async send(req: SendRequest, auto: Live['auto'] = null): Promise<string> {
    const claude = this.claudePath()
    if (!claude) throw new Error('Claude Code CLI not found. Set its path in Settings → General.')
    const home = req.sessionId ? homeOf(req.sessionId) : null
    if (home !== null) {
      if (!existsSync(home)) throw new Error('This session’s copy of the project is gone, because what it changed was merged or dropped. Start a new session to go on.')
      req = { ...req, cwd: home }
    }
    if (!req.cwd || !existsSync(req.cwd)) throw new Error(`Working folder not found: ${req.cwd || '(none)'}`)
    if (!req.text.trim() && !(req.attachments ?? []).length) throw new Error('Nothing to send.')
    const isNew = !req.sessionId
    const sessionId = req.sessionId ?? randomUUID()
    if (isOutside(sessionId, req.cwd)) markOutside(sessionId, req.cwd)
    const l = this.getLive(sessionId, req.cwd)
    if (l.proc?.alive && l.proc.busy) {
      if (!req.interject) throw new Error('Claude is still working on the last message. Wait for it or press Stop.')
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

    // Choose the account.
    const strategy = store.data.settings.strategy
    const sticky = store.data.sessionAccounts[sessionId]
    let acc = null
    if (req.accountId) {
      acc = this.accounts.get(req.accountId) ?? null
      if (!acc) throw new Error('That account no longer exists.')
      if (!acc.loggedIn) throw new Error(`"${acc.label}" isn't signed in.`)
    } else if (strategy !== 'message-least-used' && sticky && this.accounts.get(sticky) && this.accounts.usable(this.accounts.get(sticky)!)) {
      acc = this.accounts.get(sticky)!
    } else {
      acc = this.accounts.pick()
    }
    if (!acc) throw new Error(this.noAccountMessage())
    if (sticky && sticky !== acc.id && (auto || !req.accountId)) {
      this.notice(l, `Switched from "${this.label(sticky)}" to "${acc.label}".`, 'info')
    }
    store.data.sessionAccounts[sessionId] = acc.id
    store.save()
    this.stopWaiting(l)
    l.auto = auto
    l.stopped = false
    // Bypass stays on until the user leaves it, also when Claude goes through plan mode.
    l.picked = req.permissionMode === 'bypassPermissions' ? { permissionMode: req.permissionMode } : {}
    if (isNew && req.projectId !== undefined) assignProject(sessionId, req.projectId)

    l.cwd = req.cwd
    this.follow((o) => o.bind(sessionId, l.cwd, isNew && !!req.office))
    if (req.office) this.follow((o) => o.assign(sessionId, true))
    const spec: SpawnSpec = {
      accountId: acc.id,
      cwd: l.cwd,
      sessionId,
      resume: !isNew || !!sessionFile(sessionId),
      model: req.model,
      effort: req.effort,
      permissionMode: req.permissionMode,
      allowRules: cleanRules(store.data.settings.allowRules),
      denyRules: cleanRules(store.data.settings.denyRules),
      fast: !!req.fast,
      instructionsFile: instructionsFile(sessionId, l.cwd),
      mcpConfig: mcpConfigFile(acc.dir, l.cwd),
      office: this.ask((o) => o.team(sessionId), null)?.key ?? null
    }
    const { content, display } = buildUserContent(req.text, req.attachments ?? [])
    this.ensureProcess(l, spec, claude)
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

  private sameSpec(a: SpawnSpec, b: SpawnSpec): boolean {
    return a.accountId === b.accountId && a.cwd === b.cwd && a.sessionId === b.sessionId && (a.model ?? '') === (b.model ?? '') &&
      (a.effort ?? '') === (b.effort ?? '') && (a.permissionMode ?? '') === (b.permissionMode ?? '') &&
      (a.allowRules ?? []).join('\n') === (b.allowRules ?? []).join('\n') && (a.denyRules ?? []).join('\n') === (b.denyRules ?? []).join('\n') &&
      !!a.fast === !!b.fast
  }

  private ensureProcess(l: Live, spec: SpawnSpec, claude: string): void {
    if (l.runtime.outside) spec = lockDown(spec)
    const cur = l.proc
    // After an update, or a change to the connectors, start again, unless that would stop background work.
    const updated = !!cur && !l.tasks.size && l.cliVersion !== this.cliVersion()
    const connectors = !!cur && !l.tasks.size && (cur.spec.mcpConfig ?? '') !== (spec.mcpConfig ?? '')
    // Once Claude knows the studio is out of it, there's nothing left to change.
    const team = !!cur && !l.tasks.size && (cur.spec.office ?? null) !== (spec.office ?? null) && !(cur.spec.office === LEFT.key && !spec.office)
    if (cur && cur.alive && !updated && !connectors && !team && (this.sameSpec({ ...cur.spec, permissionMode: l.mode ?? undefined }, spec) || (this.sameSpec(cur.spec, spec) && !laxer(l.mode, spec.permissionMode)))) return
    if (cur && cur.alive) {
      const why = updated ? 'Claude Code was updated' : connectors ? 'Connectors changed' : team ? (spec.office && spec.office !== LEFT.key ? 'The studio’s team takes over' : 'The studio no longer works on this') : 'Settings or account changed'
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
    const proc = new ClaudeProcess(claude, spec, { ...cliEnv(acc.dir), CLAUDE_CODE_EMIT_SESSION_STATE_EVENTS: '1', CLAUDE_CODE_FORWARD_SUBAGENT_TEXT: '1', ...(closed ? LOCKED_ENV : {}) })
    l.cliVersion = this.cliVersion()
    l.tasks.clear()
    l.asked = false
    l.limit = null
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
      proc
        .request('get_usage', { skip_behaviors: true }, 30000)
        .then((u) => this.accounts.applyUsage(proc.spec.accountId, u))
        .catch(() => {})
    }, delay)
  }

  private onMessage(l: Live, proc: ClaudeProcess, m: any): void {
    if (proc !== l.proc) return
    if (m.type === 'system' && typeof m.subtype === 'string' && m.subtype.startsWith('task_')) this.onAgentTask(l, m)
    if ((m.type === 'assistant' || m.type === 'user') && m.parent_tool_use_id) {
      this.onAgentMessage(l, proc, m)
      return
    }
    switch (m.type) {
      case 'system':
        if ((m.subtype === 'init' || m.subtype === 'status') && typeof m.permissionMode === 'string' && m.permissionMode !== l.mode) {
          const refused = m.subtype === 'init' && l.mode === 'bypassPermissions'
          const bypass = !refused && this.modeOf(l) === 'bypassPermissions'
          l.mode = m.permissionMode
          if (refused) this.noBypass(l)
          else if (m.subtype === 'status') {
            // A stricter one that the user has just picked stays, and so does bypass: approving a plan would end it.
            if (bypass) l.picked.permissionMode = 'bypassPermissions'
            else if (!laxer(l.mode, l.picked.permissionMode)) delete l.picked.permissionMode
            l.runtime.mode = this.modeOf(l)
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

    const text = String(m.result ?? '')
    const busy = !!m.is_error && isBusy(text)
    const limited = !busy && (l.apiError === 'rate_limit' || (m.is_error && /usage limit|rate limit|limit reached/i.test(text)))
    const authFailed = !!l.apiError && AUTH_ERRORS.has(l.apiError)
    if (m.is_error && (limited || authFailed)) {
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
      if (store.data.settings.autoFailover && !l.stopped && this.failover(l, proc, limited ? 'hit its usage limit' : `failed to authenticate (${l.apiError})`, waits)) return
      if (waits) this.waitForReset(l, proc, text)
    } else if (l.cut.size) this.afterCut(l)

    l.runtime.status = m.is_error || l.runtime.continuing ? 'error' : 'idle'
    if (busy) this.notice(l, 'Anthropic’s servers are busy right now, so Claude had to stop. It isn’t your usage limit. Send a message to try again.', 'warn')
    else if (m.is_error && text && !l.apiError) this.notice(l, text, 'error')
    this.emitRuntime(l)
    this.refreshUsageSoon(l, proc)
    this.emitSessions()
    this.accounts.broadcast()
    this.scheduleIdleClose(l)
  }

  /** Move a session to another account after a limit or auth failure and ask Claude to carry on. */
  private failover(l: Live, proc: ClaudeProcess, why: string, waits = false): boolean {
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
    const spec: SpawnSpec = {
      ...proc.spec, permissionMode: this.modeOf(l), accountId: next.id, resume: true, instructionsFile: instructionsFile(l.sessionId, l.cwd), mcpConfig: mcpConfigFile(next.dir, l.cwd)
    }
    proc.close()
    l.proc = this.spawn(l, spec, claude)
    l.sawOutput = false
    l.apiError = null
    l.proc.sendUser(`Continue from where you left off.${agentsText([...l.cut.values()])}`)
    l.cut.clear()
    this.stopWaiting(l)
    l.runtime.status = 'running'
    l.runtime.startedAt = Date.now()
    this.emitRuntime(l)
    this.accounts.broadcast()
    return true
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
    const tries = had ? had.tries : l.auto ? (l.sawOutput && Date.now() - l.auto.at > PROGRESS ? 0 : l.auto.tries + 1) : 0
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

  /** The user changed something in the message box. What goes out by itself has to go by that, too. */
  setPrefs(sessionId: string, patch: Partial<SessionPrefs>): void {
    const l = this.live.get(sessionId)
    if (!l) return
    Object.assign(l.picked, patch, l.runtime.outside ? { permissionMode: 'default' } : {})
    if (patch.permissionMode) l.runtime.mode = l.picked.permissionMode
    this.usePicked(l)
    this.emitRuntime(l)
    if (!patch.permissionMode || !l.proc?.alive) return
    const proc = l.proc, mode = this.modeOf(l)
    // A CLI that started in bypass doesn't ask any more, so it has to hear that this changed. One that didn't
    // can't change to it, but says whether its settings forbid it.
    if (mode === 'bypassPermissions' || proc.spec.permissionMode === 'bypassPermissions') {
      proc.request('set_permission_mode', { mode }).catch((e) => {
        if (/disabled by settings/i.test((e as Error).message) && proc === l.proc && this.modeOf(l) === 'bypassPermissions') this.noBypass(l)
      })
    }
    for (const pr of [...l.runtime.pending]) {
      if (!this.bypasses(l, pr)) continue
      this.logBypass(l, proc, pr)
      this.respondPermission(sessionId, pr.requestId, { behavior: 'allow' })
    }
  }

  /** Claude Code's settings forbid bypass, so it's off again. */
  private noBypass(l: Live): void {
    delete l.picked.permissionMode
    l.runtime.mode = this.modeOf(l)
    this.notice(l, 'Claude Code’s settings turn “Bypass permissions” off here, so Claude asks before it acts.', 'warn')
    this.emitRuntime(l)
  }

  /**
   * In bypass everything is a yes, except what needs an answer. Where an agent read what strangers wrote,
   * commands on Switchboard's own data still ask, because its records are in there.
   */
  private bypasses(l: Live, pr: PermissionRequest): boolean {
    if (l.runtime.outside) return false
    return this.modeOf(l) === 'bypassPermissions' && !pr.elicit && pr.toolName !== 'AskUserQuestion' && !(l.guarded.has(pr.toolUseId ?? '') && strangersIn(l.sessionId).length)
  }

  private logBypass(l: Live, proc: ClaudeProcess, pr: PermissionRequest): void {
    const about: unknown = toolSummary(pr.toolName, pr.input)
    log({ kind: 'info', procId: proc.id, accountId: l.runtime.accountId, sessionId: l.sessionId, summary: `Auto-allowed ${pr.toolName}${about && typeof about === 'string' ? ': ' + about.slice(0, 160) : ''} (Bypass permissions)` })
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
      if (!proc?.alive || proc.busy || !l.cut.size || !this.mayWait(l) || this.continuer.get(l.sessionId) || l.runtime.agents.some((a) => a.background && a.status === 'running')) return
      this.keepLimited(l, proc.spec.accountId, '')
      if (store.data.settings.autoFailover && this.failover(l, proc, 'hit its usage limit', true)) return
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
        sessionId, cwd: w.cwd, text: continueText(w.agents, now), attachments: [], accountId,
        model: w.model, effort: w.effort, permissionMode: w.permissionMode, fast: w.fast
        // Only the ones that go out by themselves count as tries.
      }, { at: Date.now(), tries: now ? w.tries - 1 : w.tries })
    } catch (e) {
      this.stopWaiting(l)
      if (now) throw e
      this.notice(l, `Claude couldn’t continue after the usage limit: ${(e as Error).message}`, 'error')
    }
  }

  /** The accounts are ready, so sessions that waited while Switchboard was closed can go on. */
  startContinuing(): void {
    this.continuer.start()
  }

  /** Nothing waits any more, or nothing that waits for this account. */
  cancelContinuing(accountId?: string): void {
    for (const [id, w] of this.continuer.all()) if (!accountId || w.accountId === accountId) void this.cancelContinue(id)
  }

  /** The account is about to be removed: nothing waits for it, and sessions that work on it are told why they stop. */
  leaveAccount(accountId: string): void {
    for (const [id, w] of this.continuer.all()) {
      if (w.accountId === accountId) this.notice(this.getLive(id, w.cwd), `“${this.label(accountId)}” was removed, so Claude doesn’t continue by itself. Send a message to continue on another account.`, 'warn')
    }
    this.cancelContinuing(accountId)
    for (const l of this.live.values()) {
      if (l.proc?.alive && l.proc.spec.accountId === accountId && (l.proc.busy || l.tasks.size)) {
        this.notice(l, `“${this.label(accountId)}” was removed, so Claude had to stop. Send a message to continue on another account.`, 'warn')
      }
    }
  }

  private onControl(l: Live, proc: ClaudeProcess, m: any): void {
    const req = m.request ?? {}
    if (req.subtype === 'hook_callback') {
      if (l.runtime.outside) return proc.respond(m.request_id, outsideHook(req.input), true)
      let answer: Record<string, unknown> = {}
      try {
        answer = this.office?.hook(l.sessionId, String(req.callback_id), req.input ?? {}) ?? {}
      } catch (e) {
        log({ kind: 'warn', procId: proc.id, sessionId: l.sessionId, summary: `Office: ${(e as Error).message}` })
        answer = this.office?.broken?.(String(req.callback_id), req.input) ?? {}
      }
      if ((answer.hookSpecificOutput as any)?.permissionDecision === 'ask' && req.input?.tool_use_id) l.guarded.add(String(req.input.tool_use_id))
      proc.respond(m.request_id, answer, !Object.keys(answer).length)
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
        title: str(req.title),
        displayName: str(req.display_name),
        description: str(req.description),
        decisionType: str(req.decision_reason_type),
        mcpServer: str(req.mcp_server),
        agent: str(req.agent_id),
        createdAt: Date.now()
      }
      if (this.bypasses(l, pr)) {
        proc.respond(m.request_id, { behavior: 'allow', updatedInput: pr.input })
        return this.logBypass(l, proc, pr)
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

  /** Don't carry on after the limit. */
  async cancelContinue(sessionId: string): Promise<void> {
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
    if (l.idleTimer) clearTimeout(l.idleTimer)
    l.idleTimer = null
    l.runtime.procId = null
    for (const a of l.runtime.agents) this.endAgent(l, a, 'stopped')
    l.runtime.pending = []
    l.runtime.partial = ''
    l.runtime.startedAt = null
    if ((proc.busy || hadTasks) && !proc.killedByUs) {
      const tail = proc.stderr.trim().split('\n').slice(-3).join(' ')
      this.notice(l, `The Claude CLI exited unexpectedly (${err ?? code}).${tail ? ' ' + tail : ''}`, 'error')
      l.runtime.status = 'error'
    } else if (l.runtime.status !== 'error') {
      l.runtime.status = 'idle'
    }
    this.emitRuntime(l)
    this.accounts.broadcast()
  }

  shutdown(): void {
    this.continuer.stop()
    for (const l of this.live.values()) l.proc?.kill()
  }
}

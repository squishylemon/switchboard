import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { basename } from 'node:path'
import { RULE_RE, type Attachment, type Block, type PermissionDecision, type PermissionRequest, type SendRequest, type SessionRuntime, type TranscriptItem } from '../shared/types'
import { AccountManager, parseResetTime } from './accounts'
import { ClaudeProcess, toolSummary, type SpawnSpec } from './cli'
import { emit } from './events'
import { log } from './log'
import { cliEnv } from './paths'
import { autoAllowCategory } from './permissions'
import { listSessions, normalizeContent, sessionFile, toTokenUsage } from './sessions'
import { store } from './store'

const IDLE_CLOSE_MS = 15 * 60 * 1000

/** Trimmed, de-duplicated permission rules; anything that isn't a rule is left out. */
export function cleanRules(rules: string[] | undefined): string[] {
  return [...new Set((rules ?? []).map((r) => r.trim()).filter((r) => RULE_RE.test(r)))]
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
  usageTimer: NodeJS.Timeout | null
  /** Background tasks the CLI reported (task id → description). */
  tasks: Map<string, string>
  /** The API message being streamed, with the usage message_start reported for it. */
  streaming: { id: string; usage: any } | null
  /** Final usage per message id, from message_delta (assistant messages only carry partial counts). */
  finalUsage: Map<string, any>
}

// $ per million tokens (input, output). An estimate of the API-equivalent cost only.
const PRICES: [RegExp, number, number][] = [
  [/fable|mythos/, 8, 40],
  [/opus-5-5/, 4, 20],
  [/opus/, 5, 25],
  [/sonnet-5/, 2, 10],
  [/sonnet/, 3, 15],
  [/haiku-5/, 0.1, 0.5],
  [/haiku/, 1, 5]
]

function estimateCost(model: string, u: any): number {
  const p = PRICES.find(([re]) => re.test(model))
  if (!p) return 0
  const [, pin, pout] = p
  const cw1h = u.cache_creation?.ephemeral_1h_input_tokens ?? 0
  const cw5m = (u.cache_creation_input_tokens ?? 0) - cw1h
  return ((u.input_tokens ?? 0) * pin + cw5m * pin * 1.25 + cw1h * pin * 2 + (u.cache_read_input_tokens ?? 0) * pin * 0.1 + (u.output_tokens ?? 0) * pout) / 1e6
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
      display.push({ kind: 'image', mediaType: a.mediaType, src: `data:${a.mediaType};base64,${a.data}` })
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

  constructor(private accounts: AccountManager, private claudePath: () => string | null) {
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
        runtime: { sessionId, status: 'idle', accountId: store.data.sessionAccounts[sessionId] ?? null, model: null, procId: null, partial: '', pending: [], startedAt: null, backgroundTasks: 0 },
        sawOutput: false,
        apiError: null,
        failovers: 0,
        usage: new Map(),
        partialTimer: null,
        idleTimer: null,
        usageTimer: null,
        tasks: new Map(),
        streaming: null,
        finalUsage: new Map()
      }
      this.live.set(sessionId, l)
    }
    return l
  }

  private emitRuntime(l: Live): void {
    l.runtime.backgroundTasks = l.proc?.alive ? l.tasks.size : 0
    emit({ type: 'runtime', runtime: { ...l.runtime, pending: [...l.runtime.pending] } })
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

  private emitItem(l: Live, item: TranscriptItem): void {
    emit({ type: 'item', sessionId: l.sessionId, item })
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
    return `Every account is at its usage limit${Number.isFinite(soonest) ? ` (first one resets ${new Date(soonest).toLocaleTimeString()})` : ''}.`
  }

  async send(req: SendRequest): Promise<string> {
    const claude = this.claudePath()
    if (!claude) throw new Error('Claude Code CLI not found. Set its path in Settings → General.')
    if (!req.cwd || !existsSync(req.cwd)) throw new Error(`Working folder not found: ${req.cwd || '(none)'}`)
    if (!req.text.trim() && !(req.attachments ?? []).length) throw new Error('Nothing to send.')
    const isNew = !req.sessionId
    const sessionId = req.sessionId ?? randomUUID()
    const l = this.getLive(sessionId, req.cwd)
    if (l.proc?.alive && l.proc.busy) {
      if (!req.interject) throw new Error('Claude is still working on the last message. Wait for it or press Stop.')
      // Into the running turn, on the process that's running it: switching account or settings
      // now would restart the CLI and stop the turn. The CLI gives the message to Claude at its
      // next step, and the turn's single result covers both.
      const proc = l.proc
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
    if (sticky && sticky !== acc.id && !req.accountId) {
      this.notice(l, `Switched from "${this.label(sticky)}" to "${acc.label}".`, 'info')
    }
    store.data.sessionAccounts[sessionId] = acc.id
    store.save()

    l.cwd = req.cwd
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
      fast: !!req.fast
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
    const cur = l.proc
    if (cur && cur.alive && this.sameSpec(cur.spec, spec)) return
    if (cur && cur.alive) {
      log({ kind: 'info', procId: cur.id, sessionId: l.sessionId, summary: 'Settings or account changed; restarting the CLI with --resume' })
      if (l.tasks.size) {
        const n = l.tasks.size
        this.notice(l, `Restarting Claude for the new settings stopped ${n} background ${n === 1 ? 'task' : 'tasks'}.`, 'warn')
      }
      cur.close()
    }
    l.proc = this.spawn(l, spec, claude)
  }

  private spawn(l: Live, spec: SpawnSpec, claude: string): ClaudeProcess {
    const acc = this.accounts.get(spec.accountId)!
    this.accounts.prepare(acc)
    // Ask the CLI to report when it starts and stops working (system/session_state_changed),
    // including turns it starts by itself after a background task.
    const proc = new ClaudeProcess(claude, spec, { ...cliEnv(acc.dir), CLAUDE_CODE_EMIT_SESSION_STATE_EVENTS: '1' })
    l.tasks.clear()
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
    switch (m.type) {
      case 'system':
        if (m.subtype === 'init') {
          l.runtime.model = m.model ?? null
          if (l.runtime.status === 'starting') l.runtime.status = proc.busy ? 'running' : 'idle'
          this.emitRuntime(l)
        } else if (m.subtype === 'compact_boundary') {
          this.notice(l, 'Conversation compacted', 'info')
        } else if (m.subtype === 'session_state_changed') {
          // Sent because of CLAUDE_CODE_EMIT_SESSION_STATE_EVENTS: the CLI's own view of
          // whether it is working, which also covers turns it starts by itself.
          if (m.state === 'running') this.markSelfStartedTurn(l, proc)
          else if (m.state === 'idle' && !l.tasks.size) this.scheduleIdleClose(l)
          this.emitRuntime(l)
        } else if (m.subtype === 'background_tasks_changed' && Array.isArray(m.tasks)) {
          l.tasks = new Map(m.tasks.filter((t: any) => t?.task_id).map((t: any) => [String(t.task_id), String(t.description ?? '')]))
          if (!l.tasks.size && !proc.busy) this.scheduleIdleClose(l)
          this.emitRuntime(l)
        } else if (m.subtype === 'task_started' && m.task_id && m.is_backgrounded !== false) {
          l.tasks.set(String(m.task_id), String(m.description ?? ''))
          this.emitRuntime(l)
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
        if (m.parent_tool_use_id) break
        if (!proc.busy) this.markSelfStartedTurn(l, proc)
        const msg = m.message ?? {}
        const real = msg.model !== '<synthetic>'
        const usage = msg.id && l.finalUsage.has(msg.id) ? l.finalUsage.get(msg.id) : msg.usage
        if (msg.id && usage && real) l.usage.set(msg.id, { model: msg.model ?? '', usage })
        if (m.error) l.apiError = m.error
        else l.sawOutput = true
        l.runtime.partial = ''
        const blocks = normalizeContent(msg.content, 'assistant')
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
      case 'user': {
        if (m.parent_tool_use_id) break
        const blocks = normalizeContent(m.message?.content, 'user').filter((b) => b.kind === 'tool_result')
        if (blocks.length) this.emitItem(l, { id: m.uuid ?? randomUUID(), role: 'user', blocks, ts: Date.now() })
        break
      }
      case 'rate_limit_event': {
        const info = m.rate_limit_info ?? {}
        if (info.status === 'rejected') {
          l.apiError = 'rate_limit'
          this.accounts.markLimited(proc.spec.accountId, parseResetTime(info.resetsAt), info.rateLimitType ?? 'usage limit')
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
    l.streaming = null
    if (inputTokens + outputTokens + cacheReadTokens + cacheWriteTokens > 0) {
      store.addStats(accountId, { turns: 1, inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens, estCostUsd })
    }
    l.runtime.partial = ''
    l.runtime.pending = []
    l.runtime.startedAt = null

    const text = String(m.result ?? '')
    const limited = l.apiError === 'rate_limit' || (m.is_error && /usage limit|rate limit|limit reached/i.test(text))
    const authFailed = !!l.apiError && AUTH_ERRORS.has(l.apiError)
    if (m.is_error && (limited || authFailed)) {
      if (limited) {
        const acc = this.accounts.get(accountId)
        if (acc && !(acc.limitedUntil && acc.limitedUntil > Date.now())) this.accounts.markLimited(accountId, null, 'usage limit')
      } else {
        const acc = this.accounts.get(accountId)
        if (acc) {
          acc.lastError = `${l.apiError}: ${text}`
          if (l.apiError === 'authentication_failed') acc.loggedIn = false
          store.save()
          this.accounts.broadcast()
        }
      }
      if (store.data.settings.autoFailover && this.failover(l, proc, limited ? 'hit its usage limit' : `failed to authenticate (${l.apiError})`)) return
    }

    l.runtime.status = m.is_error ? 'error' : 'idle'
    if (m.is_error && text && !l.apiError) this.notice(l, text, 'error')
    this.emitRuntime(l)
    this.refreshUsageSoon(l, proc)
    this.emitSessions()
    this.accounts.broadcast()
    this.scheduleIdleClose(l)
  }

  /** Move a session to another account after a limit or auth failure and ask Claude to carry on. */
  private failover(l: Live, proc: ClaudeProcess, why: string): boolean {
    const from = proc.spec.accountId
    const claude = this.claudePath()
    if (!claude) return false
    if (l.failovers >= this.accounts.accounts.length) {
      this.notice(l, 'Every account failed or is at its limit. Stopping here.', 'error')
      return false
    }
    const next = this.accounts.pick([from])
    const fromAcc = this.accounts.get(from)
    const resets = fromAcc?.limitedUntil ? ` (resets ${new Date(fromAcc.limitedUntil).toLocaleString()})` : ''
    if (!next) {
      this.notice(l, `"${this.label(from)}" ${why}${resets}, and no other account is available.`, 'error')
      return false
    }
    l.failovers++
    store.data.sessionAccounts[l.sessionId] = next.id
    store.save()
    this.notice(l, `"${this.label(from)}" ${why}${resets}. Continuing on "${next.label}".`, 'warn')
    const spec: SpawnSpec = { ...proc.spec, accountId: next.id, resume: true }
    proc.close()
    l.proc = this.spawn(l, spec, claude)
    l.sawOutput = false
    l.apiError = null
    l.proc.sendUser('Continue from where you left off.')
    l.runtime.status = 'running'
    l.runtime.startedAt = Date.now()
    this.emitRuntime(l)
    this.accounts.broadcast()
    return true
  }

  private onControl(l: Live, proc: ClaudeProcess, m: any): void {
    const req = m.request ?? {}
    if (req.subtype === 'can_use_tool') {
      const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.replace(/\x1b\[[0-9;]*m/g, '') : null)
      const pr: PermissionRequest = {
        requestId: m.request_id,
        sessionId: l.sessionId,
        toolName: req.tool_name,
        toolUseId: req.tool_use_id ?? null,
        input: req.input ?? {},
        suggestions: req.permission_suggestions ?? [],
        reason: str(req.decision_reason),
        blockedPath: req.blocked_path ?? null,
        title: str(req.title),
        displayName: str(req.display_name),
        description: str(req.description),
        decisionType: str(req.decision_reason_type),
        mcpServer: str(req.mcp_server),
        createdAt: Date.now()
      }
      const category = autoAllowCategory(pr, l.cwd, store.data.settings.autoAllow, !!req.requires_user_interaction)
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
      l.runtime.pending.push(pr)
      l.runtime.status = 'waiting'
      this.emitRuntime(l)
      this.onPermissionRequest?.(pr, l.cwd)
      return
    }
    proc.respondError(m.request_id, `Switchboard does not handle ${req.subtype} requests`)
  }

  /** After Settings → Permissions changes, approve waiting requests the new settings cover. */
  applyAutoAllowToPending(): void {
    for (const l of this.live.values()) {
      if (!l.proc?.alive || !l.runtime.pending.length) continue
      for (const pr of [...l.runtime.pending]) {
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
    if (decision.behavior === 'allow') {
      response = { behavior: 'allow', updatedInput: decision.updatedInput ?? pr.input }
      if (decision.always && pr.suggestions.length) response.updatedPermissions = pr.suggestions
    } else {
      response = { behavior: 'deny', message: decision.message || 'The user denied this action.' }
    }
    l.proc.respond(requestId, response)
    l.runtime.pending = l.runtime.pending.filter((p) => p.requestId !== requestId)
    if (!l.runtime.pending.length && l.runtime.status === 'waiting') l.runtime.status = 'running'
    this.emitRuntime(l)
  }

  async interrupt(sessionId: string): Promise<void> {
    const l = this.live.get(sessionId)
    if (!l?.proc) return
    for (const p of l.runtime.pending) {
      try {
        l.proc.respond(p.requestId, { behavior: 'deny', message: 'Interrupted by the user.', interrupt: true })
      } catch {
        /* ignore */
      }
    }
    l.runtime.pending = []
    this.emitRuntime(l)
    await l.proc.interrupt()
  }

  private onExit(l: Live, proc: ClaudeProcess, code: number | null, err: string | null): void {
    if (proc !== l.proc) return
    l.proc = null
    const hadTasks = l.tasks.size > 0
    l.tasks.clear()
    if (l.idleTimer) clearTimeout(l.idleTimer)
    l.idleTimer = null
    l.runtime.procId = null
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
    for (const l of this.live.values()) l.proc?.kill()
  }
}

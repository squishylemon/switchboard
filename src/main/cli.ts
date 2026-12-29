import { spawn, execFile, type ChildProcess } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { randomUUID } from 'node:crypto'
import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { toolLabel } from '../shared/connectors'
import { toolSummary } from '../shared/tools'
import { dataDir, launchCommand } from './paths'
import { log } from './log'
import { CLI_MARK, treeKiller, watchTree } from './leftovers'

export interface SpawnSpec {
  accountId: string
  cwd: string
  /** Session to create (--session-id) or resume (--resume). Null for a usage/account probe. */
  sessionId: string | null
  resume: boolean
  model?: string
  effort?: string
  permissionMode?: string
  /** Claude Code permission rules (--allowedTools / --disallowedTools). */
  allowRules?: string[]
  denyRules?: string[]
  /** Fast mode. The CLI only allows it from flag settings (--settings) when driven over stdio. */
  fast?: boolean
  /**
   * The project's instructions (--append-system-prompt-file). Claude Code keeps the ones a
   * conversation started with, so a change reaches new sessions and never needs a restart.
   */
  instructionsFile?: string | null
  /** Connectors from regular Claude Code (--mcp-config), see mcp.ts. */
  mcpConfig?: string | null
  /** Only answers questions (who is signed in, which commands exist) and never gets a prompt. */
  probe?: boolean
  /** A probe that asks about connectors, so it has to start them. */
  connectors?: boolean
  /** Built-in tools it gets (--tools). '' for none, for a single small question. */
  tools?: string
  /** Without anybody's settings, and with no connectors but the ones in `mcpConfig` (see outside.ts). */
  restricted?: boolean
  /** Without what the folder brings along: its hooks, connectors and other settings (see trust.ts). */
  without?: boolean
  /** The studio's team it runs with (see officeTeam.ts). A different one takes a new process. */
  office?: string | null
  /** Variables for Claude Code's settings, and the file to put them in, for a session under a network rule (see network.ts). */
  net?: { vars: Record<string, string>; file: string } | null
}

/** A settings file to pass with --settings. A file keeps JSON quoting out of cmd.exe. */
export function settingsFile(name: string, settings: Record<string, unknown>): string {
  const file = join(dataDir(), name)
  if (!existsSync(file)) writeFileSync(file, JSON.stringify(settings) + '\n')
  return file
}

export function buildArgs(spec: SpawnSpec): string[] {
  // They come from the window and from saved files. As another flag, or for cmd.exe, they'd say something else.
  for (const v of [spec.model, spec.effort, spec.permissionMode, spec.sessionId]) if (v && !/^[\w][\w.:@/[\]-]*$/.test(v)) throw new Error('Switchboard doesn’t know this model or mode.')
  const rules = (all: string[] | undefined) => (all ?? []).filter((r) => typeof r === 'string' && !r.trim().startsWith('-'))
  const a = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose']
  // The user's own settings stay. This also leaves out .mcp.json, and the folder's CLAUDE.md, agents and skills.
  if (spec.without && !spec.restricted) a.push('--setting-sources', 'user')
  if (spec.probe) {
    // Looking at a folder must not run its hooks, or start its servers unless they're the question.
    a.push('--no-session-persistence', '--settings', settingsFile('probe.json', { disableAllHooks: true }))
    if (!spec.connectors) a.push('--strict-mcp-config')
    else if (spec.mcpConfig) a.push('--mcp-config', spec.mcpConfig)
    if (spec.model) a.push('--model', spec.model)
    if (spec.tools !== undefined) a.push('--tools', spec.tools)
    return a
  }
  a.push('--include-partial-messages')
  // Send permission prompts to Switchboard over stdio (can_use_tool control requests), as the
  // Agent SDK does. Without this, --print mode has nobody to ask and denies them.
  a.push('--permission-prompt-tool=stdio')
  if (spec.sessionId) a.push(spec.resume ? '--resume' : '--session-id', spec.sessionId)
  if (spec.model && spec.model !== 'default') a.push('--model', spec.model)
  if (spec.effort && spec.effort !== 'default') a.push('--effort', spec.effort)
  if (spec.permissionMode) {
    a.push('--permission-mode', spec.permissionMode)
    if (spec.permissionMode === 'bypassPermissions') a.push('--allow-dangerously-skip-permissions')
  }
  if (spec.restricted) a.push('--restricted', '--strict-mcp-config', '--disable-slash-commands', '--tools', spec.tools ?? '')
  if (spec.instructionsFile) a.push('--append-system-prompt-file', spec.instructionsFile)
  if (spec.mcpConfig) a.push('--mcp-config', spec.mcpConfig)
  // In the office, thoughts end up on paper: ask for summaries that say something.
  if (spec.net) {
    writeFileSync(spec.net.file, JSON.stringify({ ...(spec.office ? { showThinkingSummaries: true } : {}), ...(spec.fast ? { fastMode: true } : {}), env: spec.net.vars }), { mode: 0o600 })
    a.push('--settings', spec.net.file)
  } else if (spec.office) a.push('--settings', settingsFile(spec.fast ? 'office-fast-settings.json' : 'office-settings.json', { showThinkingSummaries: true, ...(spec.fast ? { fastMode: true } : {}) }))
  else if (spec.fast) a.push('--settings', settingsFile('fast-mode.json', { fastMode: true }))
  // Variadic flags: each rule is its own argument, and nothing positional follows (the prompt
  // goes over stdin), so they can't swallow anything else.
  if (rules(spec.allowRules).length) a.push('--allowedTools', ...rules(spec.allowRules))
  if (rules(spec.denyRules).length) a.push('--disallowedTools', ...rules(spec.denyRules))
  return a
}

const quote = (s: string) => (/[\s"]/.test(s) ? `"${s.replace(/"/g, '\\"')}"` : s)

/** One-line description of a stream-json message for the command log. */
export function summarize(m: any): string {
  const clip = (s: string, n = 140) => {
    const t = String(s ?? '').replace(/\s+/g, ' ').trim()
    return t.length > n ? t.slice(0, n) + '…' : t
  }
  switch (m?.type) {
    case 'system':
      if (m.subtype === 'init') return `system/init  model=${m.model}  mode=${m.permissionMode}  session=${m.session_id}`
      if (m.subtype === 'status') return `system/status  ${m.status ?? ''}`
      if (m.subtype === 'api_retry') return `system/api_retry  attempt ${m.attempt ?? '?'}  ${clip(m.error ?? '', 80)}`
      return `system/${m.subtype ?? '?'}`
    case 'assistant': {
      const blocks = m.message?.content ?? []
      const parts = blocks.map((b: any) =>
        b.type === 'text' ? `text: ${clip(b.text, 100)}` :
        b.type === 'tool_use' ? `tool_use ${toolLabel(b.name)}: ${clip(toolSummary(b.name, b.input), 100)}` :
        b.type === 'thinking' ? 'thinking' : b.type
      )
      return `assistant  ${m.error ? `[error ${m.error}] ` : ''}${parts.join(' | ')}`
    }
    case 'user': {
      const c = m.message?.content
      if (typeof c === 'string') return `user  ${clip(c)}`
      const parts = (c ?? []).map((b: any) =>
        b.type === 'tool_result' ? `tool_result${b.is_error ? ' (error)' : ''}` :
        b.type === 'text' ? `text: ${clip(b.text, 80)}` :
        b.type === 'image' ? `image ${b.source?.media_type ?? ''}` :
        b.type === 'document' ? `document ${b.title ?? b.source?.media_type ?? ''}` : b.type
      )
      return `user  ${parts.join(' | ')}`
    }
    case 'result':
      return `result/${m.subtype}  ${m.is_error ? 'ERROR ' : ''}${((m.duration_ms ?? 0) / 1000).toFixed(1)}s  turns=${m.num_turns ?? '?'}${m.is_error && m.result ? '  ' + clip(m.result, 80) : ''}`
    case 'rate_limit_event': {
      const r = m.rate_limit_info ?? {}
      return `rate_limit_event  ${r.rateLimitType ?? ''} status=${r.status}${r.utilization != null ? ` utilization=${r.utilization}` : ''}`
    }
    case 'control_request':
      return `control_request  ${m.request?.subtype}${m.request?.tool_name ? ' ' + m.request.tool_name : ''}  id=${m.request_id}`
    case 'control_response':
      return `control_response  ${m.response?.subtype}  id=${m.response?.request_id}`
    case 'control_cancel_request':
      return `control_cancel_request  id=${m.request_id}`
    default:
      return `${m?.type ?? 'unknown'}${m?.subtype ? '/' + m.subtype : ''}`
  }
}

let procCounter = 0
const running = new Set<ClaudeProcess>()

/** End everything that runs on an account, and wait until it's gone. Until then Windows keeps its folder locked. */
export async function endProcesses(accountId: string): Promise<void> {
  await Promise.all([...running].filter((p) => p.spec.accountId === accountId || p.movesTo === accountId).map((p) => new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, 5000)
    p.once('exit', () => (clearTimeout(timer), resolve()))
    p.kill()
  })))
}

let ending = false

/**
 * Switchboard closes: end every CLI process with what it started, and wait until they're gone. An interrupt
 * lets the CLI write its transcript to the end and stop its own commands, which takes it a moment only.
 * But it also notes that the user stopped its agents, and then never resumes them. So one that's to go on
 * later (`goesOn`) is ended as it is: what it did until then is in its transcript already.
 */
export async function endAllProcesses(bash: string | undefined): Promise<void> {
  ending = true
  const procs = [...running]
  if (!procs.length) return
  // Nobody needs to hear of it any more: what's stopped here isn't a turn that ended.
  for (const p of procs) p.removeAllListeners()
  // First note who belongs to whom. Once the CLI is gone, nobody can tell.
  const tree = await watchTree(procs.map((p) => p.child.pid).filter((p) => p !== undefined), bash)
  // Without a `tree` to end what it started, as elsewhere than on Windows, it's asked to stop all the same.
  await Promise.all(procs.filter((p) => !p.goesOn || !tree).map((p) => p.finishUp(2500)))
  if (tree) await tree.end()
  await Promise.all(procs.filter((p) => p.alive).map((p) => new Promise<void>((resolve) => {
    setTimeout(resolve, 1500)
    p.once('exit', () => resolve())
    p.kill()
  })))
}

/**
 * A running `claude -p --input-format stream-json --output-format stream-json` process.
 * Events: 'message' (stdout JSON), 'control' (control_request from the CLI), 'cancel', 'exit'.
 */
export class ClaudeProcess extends EventEmitter {
  readonly id: string
  readonly spec: SpawnSpec
  readonly child: ChildProcess
  alive = true
  /** A user turn has been sent and its result hasn't arrived yet. */
  busy = false
  killedByUs = false
  /** The link to its account's folder, when it can change accounts while it runs (see logins.ts). */
  login: string | null = null
  /** The account it's being changed to. */
  movesTo: string | null = null
  /** When that was last set to another account. */
  changedAt = 0
  /** Switchboard closes in the middle of its work, and the session goes on after the next start. */
  goesOn = false
  private held: Promise<void> | null = null
  private buf = ''
  private stderrTail = ''
  private pending = new Map<string, { resolve: (v: any) => void; reject: (e: Error) => void; timer: NodeJS.Timeout; subtype: string; quiet: boolean }>()

  constructor(claudePath: string, spec: SpawnSpec, env: NodeJS.ProcessEnv) {
    super()
    if (ending) throw new Error('Switchboard is closing')
    this.id = `p${++procCounter}`
    this.spec = spec
    const args = buildArgs(spec)
    const { cmd, args: finalArgs } = launchCommand(claudePath, args, spec.cwd)
    log({
      kind: 'spawn',
      procId: this.id,
      accountId: spec.accountId,
      sessionId: spec.sessionId,
      summary: `claude ${args.map(quote).join(' ')}`,
      raw: JSON.stringify({ cwd: spec.cwd, CLAUDE_CONFIG_DIR: env.CLAUDE_CONFIG_DIR, command: [cmd, ...finalArgs] }, null, 2)
    })
    this.child = spawn(cmd, finalArgs, { cwd: spec.cwd, env: { ...env, ...CLI_MARK }, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
    this.child.stdout!.setEncoding('utf8')
    this.child.stderr!.setEncoding('utf8')
    this.child.stdout!.on('data', (d: string) => this.onData(d))
    this.child.stderr!.on('data', (d: string) => {
      this.stderrTail = (this.stderrTail + d).slice(-4000)
      log({ kind: 'stderr', procId: this.id, accountId: spec.accountId, sessionId: spec.sessionId, summary: d.trim().slice(0, 300), raw: d })
    })
    this.child.stdin!.on('error', () => {
      /* process went away; exit handler reports it */
    })
    this.child.on('error', (err) => {
      log({ kind: 'error', procId: this.id, accountId: spec.accountId, sessionId: spec.sessionId, summary: `spawn failed: ${err.message}` })
      this.finish(null, null, err.message)
    })
    this.child.on('exit', (code, signal) => this.finish(code, signal, null))
    running.add(this)
  }

  get stderr(): string {
    return this.stderrTail
  }

  private finish(code: number | null, signal: string | null, error: string | null): void {
    if (!this.alive) return
    this.alive = false
    running.delete(this)
    for (const [, p] of this.pending) {
      clearTimeout(p.timer)
      p.reject(new Error(error || `claude exited (${code ?? signal})`))
    }
    this.pending.clear()
    log({
      kind: 'exit',
      procId: this.id,
      accountId: this.spec.accountId,
      sessionId: this.spec.sessionId,
      summary: `exited ${code ?? signal ?? ''}${this.killedByUs ? ' (stopped by Switchboard)' : ''}${error ? ' ' + error : ''}`
    })
    this.emit('exit', code, signal, error)
  }

  private onData(chunk: string): void {
    this.buf += chunk
    let i: number
    while ((i = this.buf.indexOf('\n')) >= 0) {
      const line = this.buf.slice(0, i).trim()
      this.buf = this.buf.slice(i + 1)
      if (!line) continue
      let msg: any
      try {
        msg = JSON.parse(line)
      } catch {
        log({ kind: 'recv', procId: this.id, accountId: this.spec.accountId, sessionId: this.spec.sessionId, summary: `(non-JSON) ${line.slice(0, 200)}` })
        continue
      }
      this.handle(msg, line)
    }
  }

  private handle(msg: any, line: string): void {
    // Hooks ask Switchboard at every tool call; the office logs the answers that matter.
    const hook = msg.type === 'control_request' && msg.request?.subtype === 'hook_callback'
    const quiet = msg.type === 'stream_event' || hook || (msg.type === 'control_response' && this.pending.get(msg.response?.request_id)?.quiet)
    if (!quiet) {
      log({ kind: 'recv', procId: this.id, accountId: this.spec.accountId, sessionId: this.spec.sessionId ?? msg.session_id ?? null, summary: summarize(msg), raw: line })
    }
    if (msg.type === 'control_response') {
      const r = msg.response ?? {}
      const p = this.pending.get(r.request_id)
      if (p) {
        clearTimeout(p.timer)
        this.pending.delete(r.request_id)
        if (r.subtype === 'success') p.resolve(r.response ?? {})
        else p.reject(new Error(r.error || `${p.subtype} failed`))
      }
      return
    }
    if (msg.type === 'control_request') {
      this.emit('control', msg)
      return
    }
    if (msg.type === 'control_cancel_request') {
      this.emit('cancel', msg.request_id)
      return
    }
    if (msg.type === 'result') this.busy = false
    this.emit('message', msg)
  }

  send(obj: unknown, quiet = false): void {
    if (!this.alive) throw new Error('claude process is not running')
    const line = JSON.stringify(obj)
    if (!quiet) {
      log({ kind: 'send', procId: this.id, accountId: this.spec.accountId, sessionId: this.spec.sessionId, summary: summarize(obj), raw: line })
    }
    this.child.stdin!.write(line + '\n')
  }

  /** Send a control_request and wait for its control_response. `quiet` keeps repeated checks out of the log. */
  request<T = any>(subtype: string, payload: Record<string, unknown> = {}, timeoutMs = 30000, quiet = false): Promise<T> {
    const request_id = `sb-${randomUUID()}`
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(request_id)
        reject(new Error(`${subtype} timed out`))
      }, timeoutMs)
      this.pending.set(request_id, { resolve, reject, timer, subtype, quiet })
      try {
        this.send({ type: 'control_request', request_id, request: { subtype, ...payload } }, quiet)
      } catch (e) {
        clearTimeout(timer)
        this.pending.delete(request_id)
        reject(e as Error)
      }
    })
  }

  /** Messages wait for this first, whether it works out or not. */
  hold(first: Promise<unknown>): void {
    this.held = first.then(() => {}, () => {})
  }

  /** Send a user turn: plain text, or API content blocks (text, image, document). */
  sendUser(content: string | unknown[]): void {
    this.busy = true
    const go = () => this.send({ type: 'user', message: { role: 'user', content }, parent_tool_use_id: null, session_id: this.spec.sessionId ?? '' })
    if (this.held) void this.held.then(() => this.alive && go())
    else go()
  }

  respond(requestId: string, response: Record<string, unknown>, quiet = false): void {
    this.send({ type: 'control_response', response: { subtype: 'success', request_id: requestId, response } }, quiet)
  }

  respondError(requestId: string, error: string): void {
    this.send({ type: 'control_response', response: { subtype: 'error', request_id: requestId, error } })
  }

  async interrupt(): Promise<void> {
    // A message that's still held back would start its turn after this.
    await this.held
    try {
      await this.request('interrupt', {}, 10000)
    } catch {
      this.kill()
    }
  }

  /** Close stdin so the CLI exits on its own; force-kill if it lingers. */
  close(graceMs = 3000): void {
    if (!this.alive) return
    this.killedByUs = true
    try {
      this.child.stdin!.end()
    } catch {
      /* ignore */
    }
    setTimeout(() => this.kill(), graceMs).unref()
  }

  /** Stop what it's doing and let it exit on its own. Resolves when it has, or after this long. */
  finishUp(ms: number): Promise<void> {
    return new Promise((resolve) => {
      if (!this.alive) return resolve()
      this.killedByUs = true
      setTimeout(resolve, ms)
      this.once('exit', () => resolve())
      // Closing stdin alone isn't enough: with a turn, a question or a background command it stays.
      this.request('interrupt', {}, ms).catch(() => {})
      this.child.stdin!.end()
    })
  }

  /** Kill the CLI and anything it started (shells, MCP servers). */
  kill(): void {
    if (!this.alive) return
    this.killedByUs = true
    const pid = this.child.pid
    if (process.platform === 'win32' && pid) {
      const [file, args, env] = treeKiller([pid])
      // In case that couldn't run: the CLI at least.
      execFile(file, args, { windowsHide: true, timeout: 7000, env }, () => this.child.kill())
    } else {
      this.child.kill('SIGTERM')
    }
  }
}

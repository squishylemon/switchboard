import { spawn, execFile, type ChildProcess } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { randomUUID } from 'node:crypto'
import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { dataDir, launchCommand } from './paths'
import { log } from './log'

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
  probe?: boolean
}

/** A settings file that turns fast mode on, passed with --settings. A file keeps JSON quoting out of cmd.exe. */
function fastSettingsFile(): string {
  const file = join(dataDir(), 'fast-mode.json')
  if (!existsSync(file)) writeFileSync(file, JSON.stringify({ fastMode: true }) + '\n')
  return file
}

export function buildArgs(spec: SpawnSpec): string[] {
  const a = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose']
  if (spec.probe) {
    a.push('--no-session-persistence')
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
  // Variadic flags: each rule is its own argument, and nothing positional follows (the prompt
  // goes over stdin), so they can't swallow anything else.
  if (spec.fast) a.push('--settings', fastSettingsFile())
  if (spec.allowRules?.length) a.push('--allowedTools', ...spec.allowRules)
  if (spec.denyRules?.length) a.push('--disallowedTools', ...spec.denyRules)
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
        b.type === 'tool_use' ? `tool_use ${b.name}: ${clip(toolSummary(b.name, b.input), 100)}` :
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

/** Short human description of a tool call, used in the log and in tool cards. */
export function toolSummary(name: string, input: any): string {
  if (!input || typeof input !== 'object') return ''
  switch (name) {
    case 'Bash':
    case 'PowerShell':
      return input.command ?? ''
    case 'Read':
    case 'Write':
    case 'Edit':
    case 'MultiEdit':
    case 'NotebookEdit':
      return input.file_path ?? input.notebook_path ?? ''
    case 'Glob':
    case 'Grep':
      return input.pattern ?? ''
    case 'WebFetch':
      return input.url ?? ''
    case 'WebSearch':
      return input.query ?? ''
    case 'Task':
    case 'Agent':
      return input.description ?? ''
    default:
      return input.description ?? input.command ?? input.file_path ?? input.path ?? input.url ?? ''
  }
}

let procCounter = 0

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
  private buf = ''
  private stderrTail = ''
  private pending = new Map<string, { resolve: (v: any) => void; reject: (e: Error) => void; timer: NodeJS.Timeout; subtype: string }>()

  constructor(claudePath: string, spec: SpawnSpec, env: NodeJS.ProcessEnv) {
    super()
    this.id = `p${++procCounter}`
    this.spec = spec
    const args = buildArgs(spec)
    const { cmd, args: finalArgs } = launchCommand(claudePath, args)
    log({
      kind: 'spawn',
      procId: this.id,
      accountId: spec.accountId,
      sessionId: spec.sessionId,
      summary: `claude ${args.map(quote).join(' ')}`,
      raw: JSON.stringify({ cwd: spec.cwd, CLAUDE_CONFIG_DIR: env.CLAUDE_CONFIG_DIR, command: [cmd, ...finalArgs] }, null, 2)
    })
    this.child = spawn(cmd, finalArgs, { cwd: spec.cwd, env, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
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
  }

  get stderr(): string {
    return this.stderrTail
  }

  private finish(code: number | null, signal: string | null, error: string | null): void {
    if (!this.alive) return
    this.alive = false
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
    if (msg.type !== 'stream_event') {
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

  /** Send a control_request and wait for its control_response. */
  request<T = any>(subtype: string, payload: Record<string, unknown> = {}, timeoutMs = 30000): Promise<T> {
    const request_id = `sb-${randomUUID()}`
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(request_id)
        reject(new Error(`${subtype} timed out`))
      }, timeoutMs)
      this.pending.set(request_id, { resolve, reject, timer, subtype })
      try {
        this.send({ type: 'control_request', request_id, request: { subtype, ...payload } })
      } catch (e) {
        clearTimeout(timer)
        this.pending.delete(request_id)
        reject(e as Error)
      }
    })
  }

  /** Send a user turn: plain text, or API content blocks (text, image, document). */
  sendUser(content: string | unknown[]): void {
    this.busy = true
    this.send({ type: 'user', message: { role: 'user', content }, parent_tool_use_id: null, session_id: this.spec.sessionId ?? '' })
  }

  respond(requestId: string, response: Record<string, unknown>): void {
    this.send({ type: 'control_response', response: { subtype: 'success', request_id: requestId, response } })
  }

  respondError(requestId: string, error: string): void {
    this.send({ type: 'control_response', response: { subtype: 'error', request_id: requestId, error } })
  }

  async interrupt(): Promise<void> {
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

  /** Kill the CLI and anything it started (shells, MCP servers). */
  kill(): void {
    if (!this.alive) return
    this.killedByUs = true
    const pid = this.child.pid
    if (process.platform === 'win32' && pid) {
      execFile('taskkill', ['/pid', String(pid), '/T', '/F'], { windowsHide: true }, () => {})
    } else {
      this.child.kill('SIGTERM')
    }
  }
}

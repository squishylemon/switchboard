// What runs in the background, in all sessions: shells and agents the CLI reports, and the commands the
// user starts here. The CLI's own are stopped by asking the CLI, so Claude hears of it.
//
// Nothing here runs by itself: `run` and `change` are only called for what the user typed or confirmed
// in the panel, and the folder is the session's as this side knows it.
import { execFile, execFileSync, spawn, type ChildProcess } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { toolLabel } from '../shared/connectors'
import { toolSummary } from '../shared/tools'
import type { BackgroundTask, TaskShell } from '../shared/types'
import { emit } from './events'
import { treeKiller, type Command } from './leftovers'
import { log } from './log'
import { cleanEnv, onPath } from './paths'

const isWin = process.platform === 'win32'
const system32 = (file: string) => join(process.env.SystemRoot || 'C:\\Windows', 'System32', file)
const POWERSHELL = 'WindowsPowerShell\\v1.0\\powershell.exe'
/** Finished ones that stay in the list. */
const KEEP = 30
/** Characters of output kept of each: the end is what counts. */
const KEEP_TEXT = 64_000
const KEEP_AGENT = 8000
/** Windows takes no more than about 32,000 for a command and its program. */
const MAX_COMMAND = 20_000

interface Task extends BackgroundTask {
  /** The CLI's own name for it. */
  taskId: string
  toolUseId: string
  text: string
  child: ChildProcess | null
  /** When its shell was started and was seen to be gone, for what that left running. */
  born: number
  gone: number | null
  /** The user pressed Stop, and it isn't over yet. */
}

export interface TaskHost {
  /** Ask the session's CLI; fails when it isn't running. */
  ask(sessionId: string, subtype: string, payload: Record<string, unknown>): Promise<any>
  session(sessionId: string): { cwd: string; outside: boolean } | null
  /** A command goes on after its tool call was answered, or the user's own one starts; and when it's over. */
  command?(id: string, sessionId: string, on: boolean): void
}

/** The shells there are, with the program. */
export function shells(cwd: string): Partial<Record<TaskShell, string>> {
  if (!isWin) return { bash: ['/bin/bash', '/usr/bin/bash', '/bin/sh'].find((f) => existsSync(f)) }
  const powershell = system32(POWERSHELL)
  // Git's bash, which Claude's commands run in too. The one in System32 is another computer (WSL).
  const git = onPath(['git.exe'], [cwd])
  // The real one: bin\bash.exe only starts it, and `end` has to know which process it is.
  const bash = [...(git ? [join(dirname(git), '..'), join(dirname(git), '..', '..')] : []), join(process.env.ProgramFiles || 'C:\\Program Files', 'Git')].map((d) => join(d, 'usr', 'bin', 'bash.exe')).find((f) => existsSync(f))
  return { ...(existsSync(powershell) ? { powershell } : {}), ...(bash ? { bash } : {}) }
}

/**
 * What ends commands on Windows, with everything they started: also what a shell that's gone left running.
 * What Git's bash runs is often left without its parent, so that's found by its process group.
 */
function killer(list: Task[]): Command | null {
  const live = list.filter((t) => t.child?.pid && t.child.exitCode === null)
  const left = list.filter((t) => t.child?.pid && t.gone !== null)
  if (!live.length && !left.length) return null
  const [file, args, env] = treeKiller(live.map((t) => t.child!.pid!), left.map((t) => ({ pid: t.child!.pid!, born: t.born, gone: t.gone! })))
  const inBash = live.filter((t) => t.shell === 'bash')
  if (!inBash.length) return [file, args, env]
  const script = `g=; for p in /proc/[0-9]*; do w=; x=; read -r w < $p/winpid; case " ${inBash.map((t) => t.child!.pid).join(' ')} " in *" $w "*) read -r x < $p/pgid; [ -z "$x" ] || g="$g -$x";; esac; done 2>/dev/null; "$0" "$@"; [ -z "$g" ] || kill -9 -- $g`
  return [inBash[0].child!.spawnfile, ['-c', script, file, ...args], { ...env, MSYS_NO_PATHCONV: '1', MSYS2_ARG_CONV_EXCL: '*' }]
}

/** What a terminal would show in the end: no colours, no control characters, and only the last state of a line that's written over. */
function plain(text: string): string {
  return text
    .replace(/\x1b\][^\x07\x1b]*(\x07|\x1b\\)|\x1b\[[0-?]*[ -/]*[@-~]|\x1b[@-_]/g, '')
    .replace(/\r+\n/g, '\n')
    .replace(/[^\n]*\r(?=[^\n])/g, '')
    .replace(/[\x00-\x08\x0b-\x1f\x7f]/g, '')
}

export class BackgroundTasks {
  private all = new Map<string, Task>()
  /** Commands Claude ran lately (tool call → command): the CLI's reports only have the description. */
  private commands = new Map<string, { shell: TaskShell; command: string }>()
  private timer: NodeJS.Timeout | null = null

  constructor(private host: TaskHost) {}

  list(): BackgroundTask[] {
    return [...this.all.values()].map(({ taskId: _i, toolUseId: _u, text: _t, child: _c, born: _b, gone: _g, ...t }) => ({ ...t, outside: this.host.session(t.sessionId)?.outside ?? true, stopping: t.stopping && t.status === 'running' }))
  }

  shells(sessionId: string): TaskShell[] {
    const s = this.host.session(sessionId)
    return s && !s.outside ? (Object.entries(shells(s.cwd)).filter(([, file]) => file).map(([name]) => name) as TaskShell[]) : []
  }

  private changed(): void {
    const over = [...this.all.values()].filter((t) => t.status !== 'running').sort((a, b) => a.endedAt! - b.endedAt!)
    for (const t of over.slice(0, Math.max(0, over.length - KEEP))) this.all.delete(t.id)
    // The CLI reports the same thing in two or three messages.
    this.timer ??= setTimeout(() => {
      this.timer = null
      emit({ type: 'tasks', tasks: this.list() })
    }, 50)
  }

  /* ---------- What the CLI reports ---------- */

  message(sessionId: string, m: any): void {
    if (m.type === 'assistant') return this.says(sessionId, m)
    if (m.type !== 'system') return
    if (m.subtype === 'background_tasks_changed' && Array.isArray(m.tasks)) {
      const now = new Set<string>()
      for (const t of m.tasks) if (t?.task_id) now.add(this.found(sessionId, t).id)
      for (const t of this.all.values()) if (t.sessionId === sessionId && !t.own && t.status === 'running' && !now.has(t.id)) this.over(t, 'completed')
    } else if (m.subtype === 'task_started' && m.task_id && m.is_backgrounded !== false) this.found(sessionId, m)
    else if ((m.subtype === 'task_notification' || m.subtype === 'task_updated') && m.task_id) {
      const t = this.all.get(`${sessionId}/${m.task_id}`)
      const status = m.subtype === 'task_updated' ? m.patch?.status : m.status
      if (t && (status === 'completed' || status === 'failed')) this.over(t, status)
      else if (t && (status === 'stopped' || status === 'killed')) this.over(t, 'stopped')
    }
  }

  private found(sessionId: string, r: any): Task {
    const id = `${sessionId}/${r.task_id}`
    let t = this.all.get(id)
    // An agent that gets another message goes on under the same name.
    if (!t || (t.status !== 'running' && r.subtype === 'task_started')) {
      t = {
        id, own: false, kind: r.task_type === 'local_agent' || r.subagent_type ? 'agent' : 'shell', sessionId, cwd: this.host.session(sessionId)?.cwd ?? '', outside: false,
        title: String(r.description ?? ''), command: null, shell: null, startedAt: Number(r.start_time) || Date.now(), endedAt: null, status: 'running',
        taskId: String(r.task_id), toolUseId: '', text: t?.text ?? '', child: null, born: 0, gone: null, stopping: false
      }
      this.all.set(id, t)
      this.changed()
    }
    if (r.tool_use_id && !t.toolUseId) {
      t.toolUseId = String(r.tool_use_id)
      const c = this.commands.get(t.toolUseId)
      if (c) Object.assign(t, { ...c, kind: 'shell' })
      if (t.kind === 'shell') this.host.command?.(t.toolUseId, sessionId, true)
      this.changed()
    }
    return t
  }

  /** Commands as Claude starts them, and what its agents say, which is all the output an agent has. */
  private says(sessionId: string, m: any): void {
    const agent = m.parent_tool_use_id ? [...this.all.values()].find((t) => t.kind === 'agent' && t.sessionId === sessionId && t.toolUseId === m.parent_tool_use_id) : undefined
    for (const b of Array.isArray(m.message?.content) ? m.message.content : []) {
      // A connector's command is for somewhere else, so it's not one to run here.
      if (b?.type === 'tool_use' && typeof b.input?.command === 'string' && !String(b.name).startsWith('mcp__')) {
        this.commands.set(String(b.id), { shell: b.name === 'PowerShell' ? 'powershell' : 'bash', command: b.input.command })
        if (this.commands.size > 300) this.commands.delete(this.commands.keys().next().value!)
      }
      const line = b?.type === 'text' ? String(b.text) : b?.type === 'tool_use' ? `${toolLabel(String(b.name))}: ${String(toolSummary(String(b.name), b.input ?? {})).slice(0, 300)}` : ''
      if (agent && line.trim()) agent.text = (agent.text + line.trim() + '\n').slice(-KEEP_AGENT)
    }
  }

  private over(t: Task, status: 'completed' | 'failed' | 'stopped'): void {
    if (t.status !== 'running') return
    Object.assign(t, { status, endedAt: Date.now() })
    if (t.kind === 'shell') this.host.command?.(t.own ? t.id : t.toolUseId, t.sessionId, false)
    // The CLI forgets it when it closes.
    if (t.kind === 'shell' && !t.own) void this.fetch(t)
    this.changed()
  }

  /** The session's CLI is gone, and with it everything it ran. */
  ended(sessionId: string): void {
    for (const t of this.all.values()) if (t.sessionId === sessionId && !t.own) this.over(t, 'stopped')
  }

  /* ---------- What the panel asks for ---------- */

  private get(id: unknown): Task {
    const t = this.all.get(String(id))
    if (!t) throw new Error('This task isn’t in the list any more.')
    return t
  }

  /** Where the user may run something: the session's own folder, and never in a session that's locked down. */
  private place(sessionId: unknown): string {
    const s = this.host.session(String(sessionId))
    if (!s) throw new Error('Open a session and send a message first: commands run in its folder.')
    if (s.outside) throw new Error('This session works on something from outside, so no commands can be started in it.')
    if (!existsSync(s.cwd) || !statSync(s.cwd).isDirectory()) throw new Error(`The folder ${s.cwd} isn’t there any more.`)
    return s.cwd
  }

  private async fetch(t: Task): Promise<void> {
    try {
      const r = await this.host.ask(t.sessionId, 'get_task_output', { task_id: t.taskId })
      if (typeof r?.output === 'string') t.text = r.output.slice(-KEEP_TEXT)
    } catch {
      /* an older CLI, or it's closed: what was fetched before stays */
    }
  }

  async output(id: unknown): Promise<string> {
    const t = this.get(id)
    if (t.kind === 'shell' && !t.own && t.status === 'running') await this.fetch(t)
    return plain(t.text)
  }

  async stop(id: unknown): Promise<void> {
    const t = this.get(id)
    if (t.status !== 'running') return
    t.stopping = true
    this.changed()
    try {
      if (t.own) return await this.end(t)
      await this.host.ask(t.sessionId, 'stop_task', { task_id: t.taskId })
      // It answers when the task is gone, and has reported that by then. It answers the same for one it doesn't know.
      for (let i = 0; i < 50 && t.status === 'running'; i++) await new Promise((r) => setTimeout(r, 100))
      if (t.status === 'running') throw new Error('Claude Code didn’t stop it. Press Stop in the session to end the whole turn.')
    } finally {
      t.stopping = false
      this.changed()
    }
  }

  /** The user's changed command instead of a task: that one is stopped first. */
  async change(id: unknown, command: unknown): Promise<string> {
    const t = this.get(id)
    if (t.kind !== 'shell' || !t.shell) throw new Error('Only a command can be changed.')
    this.check(t.sessionId, t.shell, command)
    await this.stop(id)
    return this.run(t.sessionId, t.shell, command)
  }

  private check(sessionId: unknown, shell: unknown, command: unknown): { cwd: string; file: string; text: string } {
    const cwd = this.place(sessionId)
    const text = typeof command === 'string' ? command.trim() : ''
    if (!text) throw new Error('Type a command first.')
    if (text.length > MAX_COMMAND || text.includes('\0')) throw new Error('This command is too long. Put it into a script and run that.')
    const file = shell === 'bash' || shell === 'powershell' ? shells(cwd)[shell] : undefined
    if (!file) throw new Error(shell === 'bash' ? 'Bash isn’t on this computer. Install Git for Windows, or use PowerShell.' : 'That shell isn’t on this computer.')
    return { cwd, file, text }
  }

  run(sessionId: string, shell: TaskShell, command: unknown): string {
    const { cwd, file, text } = this.check(sessionId, shell, command)
    // Bash takes it from a variable: Git's one would look for files that match a * on its command line.
    // It stays until everything it left in the background is over, or that couldn't be stopped any more.
    const args = shell === 'bash' ? ['-lc', 'c=$SWITCHBOARD_RUN; unset SWITCHBOARD_RUN; trap wait EXIT; eval "$c"'] : ['-NoProfile', '-NonInteractive', '-Command', `[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)\n${text}`]
    const born = Date.now()
    const child = spawn(file, args, { cwd, env: { ...cleanEnv(), ...(shell === 'bash' ? { SWITCHBOARD_RUN: text } : {}) }, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, detached: !isWin })
    const id = `own-${randomUUID()}`
    const t: Task = { id, own: true, kind: 'shell', sessionId, cwd, outside: false, title: text.split('\n')[0].slice(0, 200), command: text, shell, startedAt: Date.now(), endedAt: null, status: 'running', taskId: '', toolUseId: '', text: '', child, born, gone: null, stopping: false }
    this.all.set(id, t)
    // Without the command: there can be a password in it.
    log({ kind: 'info', sessionId, summary: `You started a ${shell === 'bash' ? 'Bash' : 'PowerShell'} command in ${cwd}` })
    this.host.command?.(id, sessionId, true)
    const add = (d: string) => { t.text = (t.text + d).slice(-KEEP_TEXT) }
    for (const s of [child.stdout!, child.stderr!]) s.setEncoding('utf8').on('data', add)
    child.on('error', (e) => {
      add(`${e.message}\n`)
      this.over(t, 'failed')
    })
    child.on('exit', () => { t.gone = Date.now() })
    // 'close' waits for its last words; 'exit' alone could come before them.
    child.on('close', (code) => {
      if (t.status === 'running' && code && !t.stopping) add(`\n[ended with code ${code}]\n`)
      this.over(t, t.stopping ? 'stopped' : code ? 'failed' : 'completed')
      t.child = null
    })
    this.changed()
    return id
  }

  /** End one of the user's own, with everything it started. It's only over when nothing holds its output any more. */
  private async end(t: Task): Promise<void> {
    const pid = t.child?.pid
    t.stopping = true
    const over = async (ms: number) => {
      for (const until = Date.now() + ms; t.status === 'running' && Date.now() < until;) await new Promise((r) => setTimeout(r, 50))
      return t.status !== 'running'
    }
    const group = (signal: NodeJS.Signals) => { if (pid) try { process.kill(-pid, signal) } catch { /* it's gone */ } }
    if (isWin) {
      const kill = killer([t])
      if (kill) await new Promise<void>((done) => execFile(kill[0], kill[1], { windowsHide: true, timeout: 15_000, env: kill[2] }, () => done()))
      // In case that couldn't run: the shell at least.
      t.child?.kill()
    } else {
      group('SIGTERM')
      if (!(await over(3000))) group('SIGKILL')
    }
    if (await over(3000)) return
    t.stopping = false
    throw new Error('Something this command started is still running, and Switchboard couldn’t stop it. End it in the system’s list of programs.')
  }

  /** Switchboard closes: what was started here ends with it. */
  shutdown(): void {
    if (this.timer) clearTimeout(this.timer)
    const mine = [...this.all.values()].filter((t) => t.own && t.child?.pid)
    if (isWin) {
      const kill = killer(mine)
      if (kill) try { execFileSync(kill[0], kill[1], { windowsHide: true, timeout: 5000, stdio: 'ignore', env: kill[2] }) } catch { /* some were gone already */ }
      for (const t of mine) t.child?.kill()
    } else for (const t of mine) try { process.kill(-t.child!.pid!, 'SIGKILL') } catch { /* it's gone */ }
  }
}

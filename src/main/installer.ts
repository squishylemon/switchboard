import { spawn } from 'node:child_process'
import { homedir } from 'node:os'
import type { InstallState } from '../shared/types'
import { emit } from './events'
import { standIn } from './lab'
import { log } from './log'
import { cleanEnv, launchCommand } from './paths'

const isWin = process.platform === 'win32'

/**
 * Anthropic's official native installer for Claude Code. It installs `claude` for the current
 * user (no admin rights) into ~/.local/bin.
 */
export function installSpec(): { cmd: string; args: string[]; display: string; source: string } {
  if (isWin) {
    // Test hook: replaces the real installer with a stand-in PowerShell script.
    const fake = standIn('SWITCHBOARD_TEST_INSTALL_SCRIPT')
    const script =
      "[Console]::OutputEncoding=[Text.Encoding]::UTF8; $ProgressPreference='SilentlyContinue'; " +
      (fake || 'irm https://claude.ai/install.ps1 | iex')
    return {
      cmd: 'powershell.exe',
      args: ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
      display: 'irm https://claude.ai/install.ps1 | iex',
      source: 'claude.ai (Anthropic’s official installer)'
    }
  }
  return {
    cmd: '/bin/bash',
    args: ['-c', 'curl -fsSL https://claude.ai/install.sh | bash'],
    display: 'curl -fsSL https://claude.ai/install.sh | bash',
    source: 'claude.ai (Anthropic’s official installer)'
  }
}

const stripAnsi = (s: string) => s.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '').replace(/\r/g, '')

/** Run `claude update`. The CLI only updates itself in its own terminal, never in the turns Switchboard runs. */
export function updateClaude(claudePath: string): Promise<void> {
  const { cmd, args } = launchCommand(claudePath, ['update'])
  log({ kind: 'spawn', procId: 'update', summary: 'claude update' })
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd: homedir(), env: cleanEnv(), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], timeout: 10 * 60 * 1000 })
    let last = ''
    const read = (kind: 'recv' | 'stderr') => (d: string) => {
      for (const raw of stripAnsi(d).split('\n')) {
        const line = raw.trim()
        if (!line) continue
        last = line
        log({ kind, procId: 'update', summary: line.slice(0, 300) })
      }
    }
    child.stdout.setEncoding('utf8').on('data', read('recv'))
    child.stderr.setEncoding('utf8').on('data', read('stderr'))
    child.on('error', (e) => reject(new Error(`Couldn’t start the update: ${e.message}`)))
    child.on('close', (code) => {
      log({ kind: code === 0 ? 'exit' : 'error', procId: 'update', summary: `claude update exited ${code ?? ''}` })
      if (code === 0) resolve()
      else reject(new Error(`Claude Code couldn’t update. ${last}`.trim()))
    })
  })
}

export class Installer {
  state: InstallState
  private emitTimer: NodeJS.Timeout | null = null

  /** onExit runs after the installer finishes; it re-detects the CLI and returns an error message if it still isn't usable. */
  constructor(private onExit: (ok: boolean) => string | null) {
    const spec = installSpec()
    this.state = { status: 'idle', command: spec.display, source: spec.source, lines: [], startedAt: null, finishedAt: null, error: null }
  }

  private emitSoon(): void {
    if (this.emitTimer) return
    this.emitTimer = setTimeout(() => {
      this.emitTimer = null
      emit({ type: 'install', state: { ...this.state, lines: [...this.state.lines] } })
    }, 100)
  }

  private push(text: string, kind: 'recv' | 'stderr'): void {
    for (const raw of stripAnsi(text).split('\n')) {
      const line = raw.trimEnd()
      if (!line.trim()) continue
      this.state.lines.push(line)
      log({ kind, procId: 'install', summary: line.slice(0, 300) })
    }
    if (this.state.lines.length > 600) this.state.lines.splice(0, this.state.lines.length - 600)
    this.emitSoon()
  }

  run(): void {
    if (this.state.status === 'running') return
    const spec = installSpec()
    this.state = { status: 'running', command: spec.display, source: spec.source, lines: [], startedAt: Date.now(), finishedAt: null, error: null }
    this.emitSoon()
    log({ kind: 'spawn', procId: 'install', summary: spec.display, raw: JSON.stringify({ command: [spec.cmd, ...spec.args] }, null, 2) })

    const child = spawn(spec.cmd, spec.args, { cwd: homedir(), env: cleanEnv(), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', (d: string) => this.push(d, 'recv'))
    child.stderr.on('data', (d: string) => this.push(d, 'stderr'))
    const finish = (code: number | null, err: string | null) => {
      if (this.state.status !== 'running') return
      const ok = code === 0 && !err
      log({ kind: ok ? 'exit' : 'error', procId: 'install', summary: `installer exited ${code ?? ''}${err ? ' ' + err : ''}` })
      const detectError = this.onExit(ok)
      this.state.finishedAt = Date.now()
      if (ok && !detectError) {
        this.state.status = 'done'
      } else {
        this.state.status = 'failed'
        this.state.error = err ?? detectError ?? `The installer exited with code ${code}.`
      }
      this.emitSoon()
    }
    child.on('error', (e) => finish(null, `Couldn't start the installer: ${e.message}`))
    child.on('exit', (code) => finish(code, null))
  }
}

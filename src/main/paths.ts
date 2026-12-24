import { app } from 'electron'
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { LITE } from '../shared/edition'

const isWin = process.platform === 'win32'

// With a custom data folder, keep Chromium's profile (localStorage, caches) there too, so a dev or demo
// instance never shares UI state with the real one. Otherwise both editions use the same folder:
// accounts, sessions and settings are there whichever one you open.
if (process.env.SWITCHBOARD_DATA_DIR) app.setPath('userData', join(process.env.SWITCHBOARD_DATA_DIR, 'chromium'))
else if (LITE) app.setPath('userData', join(app.getPath('appData'), 'Switchboard'))

/** Where Switchboard keeps its own state and the per-account login folders. */
export function dataDir(): string {
  return process.env.SWITCHBOARD_DATA_DIR || app.getPath('userData')
}

/** The folder whose sessions/settings/plugins are shared by every account. */
export function defaultSharedDir(): string {
  return join(homedir(), '.claude')
}

/** Find the `claude` executable: explicit setting first, then the usual install locations, then PATH. */
export function findClaude(configured: string): string | null {
  if (configured && existsSync(configured)) return configured
  // Test hook: pretend nothing is installed unless a path is configured.
  if (process.env.SWITCHBOARD_NO_AUTODETECT === '1') return null
  const candidates = isWin
    ? [
        join(homedir(), '.local', 'bin', 'claude.exe'),
        join(process.env.LOCALAPPDATA || '', 'Programs', 'claude', 'claude.exe'),
        join(process.env.APPDATA || '', 'npm', 'claude.cmd')
      ]
    : [
        join(homedir(), '.local', 'bin', 'claude'),
        join(homedir(), '.claude', 'local', 'claude'),
        '/opt/homebrew/bin/claude',
        '/usr/local/bin/claude',
        '/usr/bin/claude'
      ]
  for (const c of candidates) if (c && existsSync(c)) return c
  try {
    const out = execFileSync(isWin ? 'where' : 'which', ['claude'], { encoding: 'utf8', windowsHide: true })
    const first = out.split(/\r?\n/).map((s) => s.trim()).find(Boolean)
    if (first && existsSync(first)) return first
  } catch {
    /* not on PATH */
  }
  return null
}

export function claudeVersion(claudePath: string | null): string | null {
  if (!claudePath) return null
  try {
    const { cmd, args } = launchCommand(claudePath, ['--version'])
    return execFileSync(cmd, args, { encoding: 'utf8', windowsHide: true, timeout: 15000 }).trim()
  } catch {
    return null
  }
}

/** npm installs ship a .cmd shim on Windows, which can't be spawned without a shell. */
export function launchCommand(claudePath: string, args: string[]): { cmd: string; args: string[] } {
  if (isWin && /\.(cmd|bat)$/i.test(claudePath)) {
    // A path with a space gets quoted, and cmd.exe drops a quote that comes first.
    const first = /\s/.test(claudePath) ? ['call', claudePath] : [claudePath]
    return { cmd: process.env.ComSpec || 'cmd.exe', args: ['/d', '/s', '/c', ...first, ...args] }
  }
  return { cmd: claudePath, args }
}

/**
 * Environment for a child `claude` process: the parent's environment minus anything that would
 * make the CLI pick up someone else's credentials or think it is nested inside another Claude
 * session, plus the account's own config folders.
 */
export function cliEnv(accountDir: string): NodeJS.ProcessEnv {
  const env = cleanEnv()
  env.CLAUDE_CONFIG_DIR = accountDir
  env.CLAUDE_SECURESTORAGE_CONFIG_DIR = accountDir
  return env
}

/** The parent environment without Claude/Anthropic session variables. */
export function cleanEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {}
  for (const [k, v] of Object.entries(process.env)) {
    if (v === undefined) continue
    if (/^CLAUDE_CODE_/.test(k) || /^CLAUDE_AGENT_SDK_/.test(k) || /^ANTHROPIC_/.test(k)) continue
    if (/^(CLAUDECODE|CLAUDE_PID|CLAUDE_EFFORT|CLAUDE_CONFIG_DIR|CLAUDE_SECURESTORAGE_CONFIG_DIR)$/.test(k)) continue
    if (/^CLAUDE_PREVIEW_/.test(k) || /^MCP_(CONNECTION_NONBLOCKING|SERVER_CONNECTION_BATCH_SIZE)$/.test(k)) continue
    if (/^ELECTRON_/.test(k)) continue
    env[k] = v
  }
  return env
}

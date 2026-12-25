import { app } from 'electron'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, delimiter, dirname, isAbsolute, join, relative, sep } from 'node:path'
import { LITE } from '../shared/edition'
import { log } from './log'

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

/** Whether a real path is in a real folder. */
export function inside(folder: string, file: string): boolean {
  const r = relative(folder, file)
  return !!r && r !== '..' && !r.startsWith('..' + sep) && !isAbsolute(r)
}

const realOf = (p: string) => {
  try {
    return realpathSync.native(p)
  } catch {
    return p
  }
}

/**
 * The full path of the first of these programs on PATH. By its name alone, Windows would start one that
 * lies in the folder it works in. None in `folders` will do.
 */
export function onPath(names: string[], folders: string[]): string | null {
  const roots = folders.flatMap((f) => [f, realOf(f)])
  for (const entry of (process.env.PATH ?? '').split(delimiter)) {
    const dir = entry.replace(/^"(.*)"$/, '$1')
    // "\\tools" and "C:tools" depend on the drive or folder we're in.
    if (isWin ? !/^([a-z]:[\\/]|[\\/]{2})/i.test(dir) : !isAbsolute(dir)) continue
    for (const name of names) {
      const file = join(dir, name)
      try {
        if (statSync(file).isFile() && ![file, realpathSync.native(file)].some((f) => roots.some((r) => inside(r, f)))) return file
      } catch {
        /* not in this one */
      }
    }
  }
  return null
}

const told = new Set<string>()

/**
 * What npm's claude.cmd would start: Claude's script, with the node next to it or else the one on PATH.
 * The .cmd asks for "node" by its name alone, so a node.exe in the project would run instead. Null for
 * any other kind of .cmd, which then starts the way it always has.
 */
function npmShim(file: string, cwd?: string): { node: string; script: string } | null {
  let why = 'it isn’t the kind npm makes'
  try {
    const text = readFileSync(file, 'utf8')
    // Newer versions of Claude Code come as a program, which the .cmd starts by its full path.
    if (/^@?"%(~dp0|dp0%)\\[^"%]+\.exe"\s+%\*\s*$/im.test(text) && !/\bnode\b/i.test(text.replace(/"[^"\n]*"/g, ''))) return null
    const runs = [...text.matchAll(/"%_prog%"(.*)$/gm)].map((m) => /^\s+"%dp0%\\([^"%]+\.[cm]?js)"\s+%\*\s*$/.exec(m[1])?.[1])
    if (isAbsolute(file) && /^\s*SET "_prog=node"\s*$/im.test(text) && runs.length === 1 && runs[0]) {
      const script = join(dirname(file), runs[0])
      const beside = join(dirname(file), 'node.exe')
      // In the order Windows tries them. Only the .exe starts without cmd.exe.
      const node = existsSync(beside) ? beside : onPath(['node.com', 'node.exe', 'node.bat', 'node.cmd'], cwd ? [cwd] : [])
      if (node && basename(node) === 'node.exe' && existsSync(script)) return { node, script }
      why = existsSync(script) ? 'there’s no node.exe on PATH outside the project' : 'its script is missing'
    }
  } catch (e) {
    why = (e as Error).message
  }
  const summary = `Starting ${file} as it is, so it looks for its programs in the project’s folder first: ${why}`
  if (!told.has(summary)) log({ kind: 'warn', summary })
  told.add(summary)
  return null
}

/** npm installs ship a .cmd shim on Windows, which can't be spawned without a shell. `cwd` is the folder it will work in. */
export function launchCommand(claudePath: string, args: string[], cwd?: string): { cmd: string; args: string[] } {
  if (isWin && /\.(cmd|bat)$/i.test(claudePath)) {
    const npm = npmShim(claudePath, cwd)
    if (npm) return { cmd: npm.node, args: [npm.script, ...args] }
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

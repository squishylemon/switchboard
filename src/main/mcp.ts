// Connectors (MCP servers) set up in regular Claude Code with `claude mcp add`, for every account.
// They live in ~/.claude.json, next to that login, so unlike the other shared files it can't be
// linked or copied. Sessions get them from a file passed with --mcp-config instead.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { folderKey } from '../shared/projects'
import { dataDir, defaultSharedDir } from './paths'
import { store } from './store'

export interface SharedServer {
  name: string
  config: Record<string, unknown>
  /** user: for every folder. local: only for the folder it was added in. */
  scope: 'user' | 'local'
  /** Turned off for this folder in regular Claude Code. */
  off: boolean
}

/** Whether every account shares the folder regular Claude Code uses. */
export const sharesDefaultDir = () => folderKey(store.data.settings.sharedDir) === folderKey(defaultSharedDir())

/** Where regular Claude Code keeps its MCP servers: next to its folder, or inside a custom one. */
export function sharedConfigFile(): string {
  return sharesDefaultDir() ? join(homedir(), '.claude.json') : join(store.data.settings.sharedDir, '.claude.json')
}

const cache = new Map<string, { stamp: string; data: any }>()
/** Parse a JSON file, again only when it changed. {} when it's missing or being written. */
function readJson(file: string): any {
  try {
    const st = statSync(file)
    const stamp = `${st.mtimeMs}:${st.size}`
    const hit = cache.get(file)
    if (hit?.stamp === stamp) return hit.data
    const data = JSON.parse(readFileSync(file, 'utf8')) ?? {}
    cache.set(file, { stamp, data })
    return data
  } catch {
    return cache.get(file)?.data ?? {}
  }
}

/** The folders Claude Code may file this one under, most telling first: its repository, then itself. */
function projectDirs(cwd: string): string[] {
  const start = resolve(cwd)
  const dirs = [start]
  for (let dir = start; ; dir = dirname(dir)) {
    const git = join(dir, '.git')
    if (existsSync(git)) {
      dirs.unshift(dir)
      try {
        // A worktree goes by the repository it belongs to.
        const main = statSync(git).isFile() && /^gitdir:\s*(.+?)[\\/]\.git[\\/]worktrees[\\/]/.exec(readFileSync(git, 'utf8'))
        if (main) dirs.unshift(resolve(dir, main[1]))
      } catch {
        /* unreadable: the folder itself will do */
      }
      break
    }
    if (dirname(dir) === dir) break
  }
  return dirs
}

/** One key per repository (or folder outside one), to tell whether two folders share settings. */
export const projectKey = (cwd: string) => folderKey(projectDirs(cwd)[0])

function projectEntries(config: any, cwd: string): any[] {
  const byKey = new Map(Object.entries(config.projects ?? {}).map(([k, v]) => [folderKey(k), v as any]))
  return [...new Set(projectDirs(cwd).map(folderKey))].map((k) => byKey.get(k)).filter(Boolean)
}

/** Servers a folder's own .mcp.json files define. Sessions already get those. */
function folderServers(cwd: string): Set<string> {
  const names = new Set<string>()
  const top = projectDirs(cwd)[0]
  for (let dir = resolve(cwd); ; dir = dirname(dir)) {
    for (const n of Object.keys(readJson(join(dir, '.mcp.json')).mcpServers ?? {})) names.add(n)
    if (folderKey(dir) === folderKey(top) || dirname(dir) === dir) break
  }
  return names
}

/** The servers regular Claude Code has for this folder. */
export function sharedServers(cwd: string, without = false): SharedServer[] {
  const config = readJson(sharedConfigFile())
  const entries = projectEntries(config, cwd)
  const off = new Set(entries.flatMap((e) => (Array.isArray(e.disabledMcpServers) ? e.disabledMcpServers.map(String) : [])))
  const inFolder = without ? [] : folderServers(cwd)
  const out = new Map<string, SharedServer>()
  const add = (servers: unknown, scope: SharedServer['scope']) => {
    for (const [name, cfg] of Object.entries((servers ?? {}) as Record<string, unknown>)) {
      if (cfg && typeof cfg === 'object') out.set(name, { name, config: cfg as Record<string, unknown>, scope, off: off.has(name) })
    }
  }
  add(config.mcpServers, 'user')
  for (const n of inFolder) out.delete(n) // Claude Code puts the folder's own before these
  for (const e of [...entries].reverse()) add(e.mcpServers, 'local')
  return [...out.values()]
}

const serversDir = () => join(dataDir(), 'mcp-servers')

/**
 * The file that gives an account's sessions in this folder the servers it doesn't have itself, or
 * null when there are none. Its name changes with its contents, so a running session notices.
 * `without`: the session starts without the folder's settings (see trust.ts), and Claude Code then leaves out what the account has for this folder.
 * 'all': also the ones that are off, to switch one on again.
 */
export function mcpConfigFile(accountDir: string, cwd: string, without: boolean | 'all' = false): string | null {
  const own = readJson(join(accountDir, '.claude.json'))
  const here = projectEntries(own, cwd)
  const has = new Set([own, ...(without ? [] : here)].flatMap((c) => Object.keys(c.mcpServers ?? {})))
  const servers = sharedServers(cwd, !!without).filter((s) => (!s.off || without === 'all') && !has.has(s.name))
  if (without) {
    const off = new Set(here.flatMap((e) => (Array.isArray(e.disabledMcpServers) ? e.disabledMcpServers.map(String) : [])))
    for (const [name, config] of here.flatMap((e) => Object.entries(e.mcpServers ?? {}))) {
      if (!off.has(name) && config && typeof config === 'object' && !servers.some((s) => s.name === name)) servers.push({ name, config: config as Record<string, unknown>, scope: 'local', off: false })
    }
  }
  if (!servers.length) return null
  const text = JSON.stringify({ mcpServers: Object.fromEntries(servers.map((s) => [s.name, s.config])) }, null, 2) + '\n'
  const file = join(serversDir(), createHash('sha256').update(text).digest('hex').slice(0, 16) + '.json')
  if (!existsSync(file)) {
    mkdirSync(serversDir(), { recursive: true })
    writeFileSync(file, text, { mode: 0o600 }) // servers can carry keys
  }
  return file
}

/** Old copies of the servers go at startup, before any session reads them. */
export function clearMcpConfigFiles(): void {
  try {
    rmSync(serversDir(), { recursive: true, force: true })
  } catch {
    /* in use: tidied up next time */
  }
}

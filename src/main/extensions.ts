// Settings → Plugins & connectors, and the "/" menu.
//
// Connectors (MCP servers) are read and changed through a CLI process that never gets a prompt, so
// looking at them uses none of the plan. It answers the same requests the CLI's own /mcp screen is
// built on. Plugins and new connectors go through `claude plugin …` and `claude mcp …`, run on the
// shared Claude folder so that every account, and regular Claude Code, gets them.
import { execFile } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { shell } from 'electron'
import { folderKey } from '../shared/projects'
import type { Account, Connector, ConnectorInput, ExtensionsState, FolderLook, PluginInfo, PluginOffer, SlashCommand } from '../shared/types'
import type { AccountManager } from './accounts'
import { ClaudeProcess } from './cli'
import { emit } from './events'
import { log } from './log'
import { mcpConfigFile, sharedServers, sharesDefaultDir } from './mcp'
import { cleanEnv, cliEnv, launchCommand } from './paths'
import type { SessionRunner } from './runner'
import { store } from './store'
import { folderLook } from './trust'

/** Where claude.ai's own connectors are added and signed in to. */
const CLAUDE_CONNECTORS_URL = 'https://claude.ai/settings/connectors'
const SIGN_IN_MS = 5 * 60 * 1000
const KEEP_MS = 30 * 1000
const COMMANDS_MS = 5 * 60 * 1000
const OFFERS_MS = 15 * 60 * 1000

/** Commands for a terminal, or for things Switchboard has its own controls for. */
const NOT_HERE = new Set(['clear', 'color', 'focus', 'heapdump', 'agents', 'model', 'effort', 'fast', 'config', 'auto-mode-setup', 'workflow-launch-exec', 'reload-plugins', 'mcp'])

/** The environment regular Claude Code runs in, for changes every account should get. */
function sharedEnv(): NodeJS.ProcessEnv {
  const env = cleanEnv()
  if (!sharesDefaultDir()) env.CLAUDE_CONFIG_DIR = store.data.settings.sharedDir
  return env
}

function readJson(file: string): any {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) ?? {}
  } catch {
    return {}
  }
}

const files = (dir: string): string[] => {
  try {
    return readdirSync(dir)
  } catch {
    return []
  }
}

/** Split a command line into the program and its arguments; quotes keep spaces together. */
export function splitCommand(line: string): string[] {
  return (line.match(/(?:"[^"]*"|'[^']*'|[^\s"'])+/g) ?? []).map((t) => t.replace(/"([^"]*)"|'([^']*)'/g, '$1$2'))
}

/** "NAME=value" (or "Name: value") lines as an object, or undefined when there are none. */
function pairs(text: string, separator: '=' | ':'): Record<string, string> | undefined {
  const out: Record<string, string> = {}
  for (const line of text.split('\n').map((l) => l.trim()).filter(Boolean)) {
    const i = line.indexOf(separator)
    if (i < 1) throw new Error(`Write each line as ${separator === '=' ? 'NAME=value' : 'Name: value'}. This one isn’t: ${line.slice(0, 40)}`)
    out[line.slice(0, i).trim()] = line.slice(i + 1).trim()
  }
  return Object.keys(out).length ? out : undefined
}

function pluginInfo(p: any): PluginInfo {
  const id = String(p.id)
  const at = id.lastIndexOf('@')
  const marketplace = id.slice(at + 1)
  const dir: string | undefined = p.readFromFolder ?? p.installPath
  const manifest = dir ? readJson(join(dir, '.claude-plugin', 'plugin.json')) : {}
  const adds: string[] = []
  const count = (n: number, one: string) => n > 0 && adds.push(`${n} ${one}${n === 1 ? '' : 's'}`)
  if (dir) {
    count(files(join(dir, 'commands')).filter((f) => f.endsWith('.md')).length, 'command')
    count(files(join(dir, 'skills')).filter((f) => existsSync(join(dir, 'skills', f, 'SKILL.md'))).length, 'skill')
    count(files(join(dir, 'agents')).filter((f) => f.endsWith('.md')).length, 'agent')
    const mcp = typeof manifest.mcpServers === 'object' ? manifest : readJson(join(dir, '.mcp.json'))
    count(Object.keys(mcp.mcpServers ?? mcp).length, 'connector')
    if (manifest.hooks || existsSync(join(dir, 'hooks', 'hooks.json'))) adds.push('hooks')
  }
  return {
    id,
    name: String(p.displayName ?? manifest.displayName ?? manifest.name ?? id.slice(0, at)),
    description: String(manifest.description ?? p.summary ?? ''),
    version: String(manifest.version ?? (p.version && p.version !== 'unknown' ? p.version : '')),
    marketplace,
    enabled: !!p.enabled,
    managed: p.scope === 'user' && !['synced', 'inline', 'skills-dir'].includes(marketplace),
    adds: adds.join(', ')
  }
}

/** A plugin's page, from where the marketplace gets it. */
function offerUrl(source: any): string | null {
  const url = typeof source === 'object' ? source?.url ?? (source?.repo ? `https://github.com/${source.repo}` : null) : null
  return typeof url === 'string' && /^https:\/\//.test(url) ? url.replace(/\.git$/, '') : null
}

export class Extensions {
  state: ExtensionsState = { accountId: null, cwd: '', loading: false, error: null, connectors: [], plugins: [], folder: null, busy: null }
  private proc: ClaudeProcess | null = null
  /** `proc` is a session's own process, which isn't ours to close. */
  private borrowed = false
  private openedAt = 0
  private timer: NodeJS.Timeout | null = null
  private closing: NodeJS.Timeout | null = null
  /** Connectors with a sign-in page open → since when. */
  private signIns = new Map<string, number>()
  private retriedAt = 0
  private commandLists = new Map<string, { at: number; list: Promise<SlashCommand[]> }>()
  private offers: { at: number; list: any[] } | null = null

  constructor(private accounts: AccountManager, private runner: SessionRunner, private claudePath: () => string | null) {}

  private set(patch: Partial<ExtensionsState>): void {
    this.state = { ...this.state, ...patch }
    emit({ type: 'extensions', state: this.state })
  }

  private claude(): string {
    const p = this.claudePath()
    if (!p) throw new Error('Claude Code CLI not found. Set its path in Settings → General.')
    return p
  }

  private account(id: string | null = this.state.accountId): Account {
    const acc = id && this.accounts.get(id)
    if (!acc) throw new Error('That account no longer exists.')
    return acc
  }

  /* ---------- Looking ---------- */

  /**
   * Show what sessions in `cwd` get on an account. With a session that's running, its own process
   * answers; otherwise one is started for as long as somebody is looking.
   */
  open(accountId: string, cwd: string, sessionId?: string): void {
    const session = sessionId ? this.runner.process(sessionId) : null
    if (session) accountId = session.spec.accountId
    const acc = this.account(accountId)
    if (!cwd || !existsSync(cwd)) throw new Error(`Folder not found: ${cwd || '(none)'}`)
    if (this.closing) clearTimeout(this.closing)
    this.closing = null
    const folder = folderLook(cwd, sessionId ?? null)
    // Looking never starts what nobody has allowed.
    const without = held(folder)
    const same = this.state.accountId === accountId && this.state.cwd === cwd
    if (same && this.proc?.alive && (this.borrowed || !!this.proc.spec.without === without) && (!session || session === this.proc)) {
      void this.check()
      return
    }
    const claude = this.claude()
    this.stop()
    if (!session) this.accounts.prepare(acc)
    this.set({ accountId, cwd, folder, loading: true, error: null, ...(same ? {} : { connectors: [], plugins: [] }) })
    const proc = session ?? new ClaudeProcess(claude, { ...PROBE, accountId, cwd, connectors: true, without, mcpConfig: mcpConfigFile(acc.dir, cwd, without) }, cliEnv(acc.dir))
    this.proc = proc
    this.borrowed = !!session
    this.openedAt = Date.now()
    if (!session) {
      proc.on('control', (m) => proc.respondError(m.request_id, 'Nobody is here to answer'))
      proc.on('exit', () => {
        if (this.proc !== proc) return
        this.proc = null
        this.set({ loading: false, error: proc.killedByUs ? null : `Claude Code stopped. ${proc.stderr.trim().split('\n').slice(-2).join(' ')}`.trim() })
      })
    }
    void (session ? Promise.resolve() : proc.request('initialize', {}, 45000)).then(
      () => this.check(),
      (e) => this.proc === proc && this.set({ loading: false, error: (e as Error).message })
    )
    void this.loadPlugins().catch((e) => log({ kind: 'warn', accountId, summary: `Couldn’t list plugins: ${(e as Error).message}` }))
  }

  /** Nobody is looking any more. Stay a little, in case they come back, and until sign-ins finish. */
  close(): void {
    if (this.closing) clearTimeout(this.closing)
    this.closing = setTimeout(() => (this.signIns.size ? this.close() : this.stop()), KEEP_MS)
  }

  stop(): void {
    if (this.timer) clearTimeout(this.timer)
    if (this.closing) clearTimeout(this.closing)
    this.timer = this.closing = null
    this.signIns.clear()
    const p = this.proc
    this.proc = null
    if (p && !this.borrowed) p.close(1500)
  }

  /** Start over, to pick up connectors that were added or removed. */
  private restart(): void {
    const { accountId, cwd } = this.state
    const session = this.borrowed
    this.stop()
    // A session keeps its connectors until its next message, so look with a new process.
    if (accountId) this.open(accountId, cwd)
    if (session) log({ kind: 'info', summary: 'Running sessions get this change with their next message' })
  }

  private async check(): Promise<void> {
    const proc = this.proc
    if (!proc) return
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    let servers: any[]
    try {
      servers = (await proc.request('mcp_status', {}, 30000, true)).mcpServers ?? []
    } catch (e) {
      if (proc !== this.proc) return
      if (this.borrowed && !proc.alive) return this.restart()
      this.set({ loading: false, error: (e as Error).message })
      return
    }
    if (proc !== this.proc) return
    const shared = new Map(sharedServers(this.state.cwd).map((s) => [s.name, s]))
    const connectors = servers.map((s) => this.connector(s, shared))
    for (const s of shared.values()) {
      if (!s.off || connectors.some((c) => c.name === s.name)) continue
      connectors.push({ name: s.name, status: 'disabled', source: s.scope === 'user' ? 'everywhere' : 'here', target: target(s.config), tools: [], error: null, signingIn: false })
    }
    if (proc.spec.without) {
      for (const p of this.state.folder?.items ?? []) {
        if (p.kind === 'connector' && !connectors.some((c) => c.name === p.name && c.status === 'not-started')) connectors.push({ name: p.name, status: 'not-started', source: 'folder', target: p.run, tools: [], error: null, signingIn: false })
      }
    }
    // claude.ai's connectors arrive a moment after the process starts.
    const early = Date.now() - this.openedAt < 5000
    this.set({ connectors, loading: early && !connectors.length, error: null })
    const waiting = early || this.signIns.size > 0 || connectors.some((c) => c.status === 'pending')
    this.timer = setTimeout(() => void this.check(), waiting ? 1000 : 4000)
    // Signing in on claude.ai doesn't come back to the CLI, so ask it to try again now and then.
    if (Date.now() - this.retriedAt < 6000) return
    for (const c of connectors) {
      if (!c.signingIn || c.source !== 'claude.ai') continue
      this.retriedAt = Date.now()
      proc.request('mcp_reconnect', { serverName: c.name }, 30000, true).catch(() => {})
    }
  }

  private connector(raw: any, shared: Map<string, { scope: string }>): Connector {
    const name = String(raw.name)
    const since = this.signIns.get(name)
    if (since && (raw.status === 'connected' || Date.now() - since > SIGN_IN_MS)) {
      this.signIns.delete(name)
      // Sessions that were already running pick up the new sign-in.
      if (raw.status === 'connected') this.runner.tellSessions('mcp_reconnect', { serverName: name }, undefined, this.state.accountId ?? undefined)
    }
    const own = raw.scope === 'dynamic' ? shared.get(name)?.scope : undefined
    return {
      name,
      status: ['connected', 'pending', 'needs-auth', 'failed', 'disabled'].includes(raw.status) ? raw.status : 'failed',
      source:
        raw.scope === 'claudeai' || name.startsWith('claude.ai ') ? 'claude.ai'
          : name.startsWith('plugin:') ? 'plugin'
          : own === 'user' ? 'everywhere'
          : own === 'local' ? 'here'
          : raw.scope === 'project' ? 'folder'
          : 'account',
      target: target(raw.config ?? {}),
      tools: (raw.tools ?? []).map((t: any) => ({ name: String(t.name), readOnly: !!t.annotations?.readOnly })),
      error: raw.error ? String(raw.error) : null,
      signingIn: this.signIns.has(name)
    }
  }

  /* ---------- Changing connectors ---------- */

  private named(name: string): Connector {
    const c = this.state.connectors.find((x) => x.name === name && x.status !== 'not-started')
    if (!c || !this.proc?.alive) throw new Error('That connector isn’t available any more. Refresh and try again.')
    return c
  }

  /** Turn a connector on or off in this folder, for every account that has it. */
  async toggle(name: string, enabled: boolean): Promise<void> {
    const c = this.named(name)
    const { cwd, accountId } = this.state
    const change = { serverName: name, enabled }
    const without = held(folderLook(cwd))
    if (c.source === 'everywhere' || c.source === 'here') {
      // Regular Claude Code keeps this one's switch, and the accounts follow it.
      await this.once(sharedEnv(), { cwd, connectors: true, without, mcpConfig: without ? mcpConfigFile(this.account().dir, cwd, 'all') : null }, async (p) => {
        await p.request('mcp_toggle', change, 60000)
        // It saves the switch on its way out.
        p.close(1500)
        if (p.alive) await new Promise((r) => p.once('exit', r))
      })
      this.restart()
      return
    }
    await this.proc!.request('mcp_toggle', change, 60000)
    void this.check()
    this.runner.tellSessions('mcp_toggle', change, cwd)
    for (const acc of this.accounts.accounts) {
      if (acc.id === accountId || !acc.loggedIn) continue
      void this.once(cliEnv(acc.dir), { accountId: acc.id, cwd, connectors: true, without, mcpConfig: mcpConfigFile(acc.dir, cwd, without) }, async (p) => {
        for (let i = 0; i < 16; i++) {
          const { mcpServers } = await p.request('mcp_status', {}, 10000, true)
          if (mcpServers?.some((s: any) => s.name === name)) return p.request('mcp_toggle', change, 60000)
          await new Promise((r) => setTimeout(r, 500))
        }
      }).catch(() => {})
    }
  }

  /** Open the connector's sign-in page. The CLI finishes it when the browser comes back. */
  async signIn(name: string): Promise<void> {
    const c = this.named(name)
    const proc = this.proc!
    let url: unknown
    try {
      url = (await proc.request('mcp_authenticate', { serverName: name }, 60000)).authUrl
    } catch (e) {
      if (c.source !== 'claude.ai') throw e
      url = CLAUDE_CONNECTORS_URL
    }
    if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
      this.signIns.set(name, Date.now())
      await shell.openExternal(url)
    }
    void this.check()
  }

  async signOut(name: string): Promise<void> {
    this.named(name)
    await this.proc!.request('mcp_clear_auth', { serverName: name }, 30000)
    this.runner.tellSessions('mcp_reconnect', { serverName: name }, undefined, this.state.accountId ?? undefined)
    void this.check()
  }

  async reconnect(name: string): Promise<void> {
    this.named(name)
    try {
      await this.proc!.request('mcp_reconnect', { serverName: name }, 60000)
    } finally {
      void this.check()
    }
  }

  /** Add a connector to regular Claude Code, which every account shares. */
  async add(input: ConnectorInput): Promise<void> {
    const name = input.name.trim()
    if (!/^[\w-]{1,64}$/.test(name)) throw new Error('Use only letters, digits, dashes and underscores in the name.')
    let config: Record<string, unknown>
    if (input.kind === 'http') {
      let url: URL
      try {
        url = new URL(input.url.trim())
      } catch {
        throw new Error('Enter the connector’s full address, starting with https://.')
      }
      if (!/^https?:$/.test(url.protocol)) throw new Error('The address has to start with https:// or http://.')
      const headers = pairs(input.extra, ':')
      config = { type: /\/sse\/?$/.test(url.pathname) ? 'sse' : 'http', url: url.href, ...(headers ? { headers } : {}) }
    } else {
      const [command, ...args] = splitCommand(input.command)
      if (!command) throw new Error('Enter the command that starts the connector.')
      const env = pairs(input.extra, '=')
      config = { type: 'stdio', command, args, ...(env ? { env } : {}) }
    }
    const scope = input.here ? 'local' : 'user'
    // Keys go in the command itself, so leave them out of the log.
    await this.run(['mcp', 'add-json', name, JSON.stringify(config), '-s', scope], sharedEnv(), { shown: `mcp add-json ${name} {…} -s ${scope}` })
    this.restart()
  }

  async remove(name: string): Promise<void> {
    const c = this.named(name)
    if (c.source !== 'everywhere' && c.source !== 'here') throw new Error('This connector can’t be removed here.')
    await this.run(['mcp', 'remove', name, '-s', c.source === 'here' ? 'local' : 'user'], sharedEnv())
    this.restart()
  }

  /* ---------- Plugins ---------- */

  private async loadPlugins(): Promise<void> {
    const { accountId, cwd } = this.state
    const list = JSON.parse(await this.run(['plugin', 'list', '--json'], cliEnv(this.account().dir)))
    if (this.state.accountId !== accountId || this.state.cwd !== cwd) return
    // Claude Code's built-in parts are listed as plugins too; there's nothing to manage about them.
    this.set({ plugins: list.filter((p: any) => !String(p.id).endsWith('@builtin')).map(pluginInfo) })
  }

  async plugin(action: 'install' | 'uninstall' | 'enable' | 'disable' | 'update', id: string): Promise<void> {
    if (!/^[\w.-]+@[\w.-]+$/.test(id)) throw new Error(`“${id}” isn’t a plugin.`)
    const doing = { install: 'Installing', uninstall: 'Removing', enable: 'Turning on', disable: 'Turning off', update: 'Updating' }[action]
    this.set({ busy: `${doing} ${id.slice(0, id.lastIndexOf('@'))}…` })
    try {
      await this.run(['plugin', action, id, ...(action === 'install' ? ['-s', 'user'] : []), '--json'], sharedEnv(), { timeout: 5 * 60 * 1000 })
      await this.pluginsChanged()
    } finally {
      this.set({ busy: null })
    }
  }

  async addMarketplace(source: string): Promise<void> {
    const s = source.trim()
    if (!s || s.startsWith('-')) throw new Error('Enter a GitHub repository (owner/name), an address or a folder.')
    this.set({ busy: 'Adding the marketplace…' })
    try {
      await this.run(['plugin', 'marketplace', 'add', s], sharedEnv(), { timeout: 5 * 60 * 1000 })
      this.offers = null
      await this.pluginsChanged()
    } finally {
      this.set({ busy: null })
    }
  }

  /** Give the change to every account and to running sessions. */
  private async pluginsChanged(): Promise<void> {
    for (const acc of this.accounts.accounts) this.accounts.prepare(acc)
    this.commandLists.clear()
    this.runner.tellSessions('reload_plugins', {})
    if (!this.borrowed) await this.proc?.request('reload_plugins', {}, 60000).catch(() => {})
    await this.loadPlugins()
    void this.check()
  }

  /** Plugins that can be installed, best matches first. */
  async search(query: string): Promise<{ offers: PluginOffer[]; total: number }> {
    if (!this.offers || Date.now() - this.offers.at > OFFERS_MS) {
      const out = JSON.parse(await this.run(['plugin', 'list', '--json', '--available'], cliEnv(this.account().dir), { timeout: 2 * 60 * 1000 }))
      this.offers = { at: Date.now(), list: out.available ?? [] }
    }
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    const rank = (o: any): number => {
      const name = String(o.name).toLowerCase()
      if (!words.length) return 0
      if (name === words.join('-') || name === words.join(' ')) return 0
      if (name.startsWith(words[0]) && words.every((w) => name.includes(w))) return 1
      if (words.every((w) => name.includes(w))) return 2
      const all = `${name} ${String(o.description ?? '').toLowerCase()}`
      return words.every((w) => all.includes(w)) ? 3 : -1
    }
    const found = this.offers.list.map((o) => ({ o, r: rank(o) })).filter((x) => x.r >= 0).sort((a, b) => a.r - b.r) // stable: popular ones stay first
    const installed = new Set(this.state.plugins.map((p) => p.id))
    return {
      total: found.length,
      offers: found.slice(0, 40).map(({ o }) => ({
        id: String(o.pluginId),
        name: String(o.name),
        description: String(o.description ?? ''),
        version: String(o.version ?? ''),
        marketplace: String(o.marketplaceName ?? ''),
        url: offerUrl(o.source),
        installed: installed.has(String(o.pluginId))
      }))
    }
  }

  /* ---------- The "/" menu ---------- */

  /** Commands and skills a session in this folder can run. */
  commands(accountId: string | null, cwd: string): Promise<SlashCommand[]> {
    const list = this.accounts.accounts
    const acc = (accountId && this.accounts.get(accountId)) || list.find((a) => this.accounts.usable(a)) || list[0]
    if (!acc || !cwd || !existsSync(cwd)) return Promise.resolve([])
    // Until it's decided, the list shows what the folder has. Nothing is started for that.
    const without = folderLook(cwd).state === 'without'
    const key = `${acc.id} ${without} ${folderKey(cwd)}`
    const hit = this.commandLists.get(key)
    if (hit && Date.now() - hit.at < COMMANDS_MS) return hit.list
    this.accounts.prepare(acc)
    const found = this.once(cliEnv(acc.dir), { accountId: acc.id, cwd, without }, async (_p, init) =>
      (init.commands ?? [])
        .filter((c: any) => c?.name && !NOT_HERE.has(c.name) && !c.name.startsWith('_') && !/^\(removed\)/.test(c.description ?? ''))
        .map((c: any): SlashCommand => ({ name: c.name, description: String(c.menuDescription ?? c.description ?? ''), argumentHint: String(c.argumentHint ?? '') }))
    )
    this.commandLists.set(key, { at: Date.now(), list: found })
    found.catch(() => this.commandLists.delete(key))
    return found
  }

  /* ---------- Running the CLI ---------- */

  /** Ask a new CLI process something, then close it. */
  private async once<T>(
    env: NodeJS.ProcessEnv,
    spec: { cwd: string; accountId?: string; connectors?: boolean; without?: boolean; mcpConfig?: string | null },
    ask: (p: ClaudeProcess, init: any) => Promise<T>
  ): Promise<T> {
    const p = new ClaudeProcess(this.claude(), { ...PROBE, accountId: '', ...spec }, env)
    p.on('control', (m) => p.respondError(m.request_id, 'Nobody is here to answer'))
    try {
      return await ask(p, await p.request('initialize', {}, 45000))
    } finally {
      p.close(1500)
    }
  }

  /** Run a claude command to its end and return what it printed. */
  private run(args: string[], env: NodeJS.ProcessEnv, opts: { shown?: string; timeout?: number } = {}): Promise<string> {
    const cwd = this.state.cwd && existsSync(this.state.cwd) ? this.state.cwd : homedir()
    const { cmd, args: full } = launchCommand(this.claude(), args, cwd)
    // npm's claude.cmd goes through cmd.exe, which would act on these.
    if (cmd !== this.claude() && args.some((a) => /[&|<>^%!\r\n]/.test(a))) {
      throw new Error('This Claude Code install can’t take the characters & | < > ^ % ! from Switchboard. Add it with “claude mcp add” in a terminal.')
    }
    log({ kind: 'spawn', procId: 'claude', accountId: this.state.accountId, summary: `claude ${opts.shown ?? args.join(' ').replace(/:\/\/[^\s/@]+@/g, '://…@')}` })
    return new Promise((resolve, reject) => {
      const child = execFile(cmd, full, { cwd, env, windowsHide: true, timeout: opts.timeout ?? 60000, maxBuffer: 256 * 1024 * 1024 }, (err, stdout, stderr) => {
        if (!err) return resolve(stdout)
        const said = readLine(stdout)?.message ?? (stderr.trim() || stdout.trim()).split('\n').at(-1)
        const message = String(said || err.message).replace(/^✘\s*/, '')
        log({ kind: 'error', procId: 'claude', accountId: this.state.accountId, summary: message.slice(0, 300) })
        reject(new Error(message))
      })
      child.stdin?.end()
    })
  }
}

const held = (f: FolderLook): boolean => f.state === 'ask' || f.state === 'without'

const PROBE = { sessionId: null, resume: false, probe: true } as const

/** The last line of a command's --json output. */
function readLine(out: string): any {
  try {
    return JSON.parse(out.trim().split('\n').at(-1) ?? '')
  } catch {
    return null
  }
}

/** The address or command behind a connector. */
function target(config: Record<string, any>): string {
  return String(config.url ?? [config.command, ...(config.args ?? [])].filter(Boolean).join(' '))
}

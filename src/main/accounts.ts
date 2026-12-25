import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import {
  copyFileSync, existsSync, readFileSync, lstatSync, mkdirSync, readdirSync, realpathSync, renameSync, rmdirSync, statSync, symlinkSync, unlinkSync, writeFileSync
} from 'node:fs'
import { join, resolve } from 'node:path'
import type { Account, AccountUsage, AccountView, ModelOption, UsageNotice, UsageReset } from '../shared/types'
import { ClaudeProcess, endProcesses } from './cli'
import { emit } from './events'
import { log } from './log'
import { cliEnv, dataDir, launchCommand } from './paths'
import { store } from './store'

const isWin = process.platform === 'win32'

/**
 * Folders every account shares with the shared config dir (normally ~/.claude), linked with
 * directory junctions. `projects` holds the session transcripts, which is what lets any account
 * resume any session.
 */
const SHARED_DIRS = ['projects', 'file-history', 'todos', 'plans', 'skills', 'agents', 'commands', 'plugins', 'output-styles']
const CREATE_IF_MISSING = new Set(['projects', 'file-history', 'plugins'])
/** Files copied into each account folder when the shared copy is newer. */
const SHARED_FILES = ['settings.json', 'CLAUDE.md']

/** Beside the folder of an account that was removed, until the folder is gone, too. */
const REMOVED = '.removed'

export function accountsRoot(): string {
  return join(dataDir(), 'accounts')
}

/** The folder Switchboard made for an account. Only that is ever deleted, whatever the state file or a file name says. */
const ownFolder = (id: string): string | null => (/^[\w-]+$/.test(id) ? resolve(accountsRoot(), id) : null)
const samePath = (a: string, b: string): boolean => (isWin ? resolve(a).toLowerCase() === resolve(b).toLowerCase() : resolve(a) === resolve(b))

/** Link the shared folders into an account's config dir and refresh copied settings files. */
export function linkShared(dir: string, sharedDir: string): string[] {
  const warnings: string[] = []
  mkdirSync(dir, { recursive: true })
  for (const name of SHARED_DIRS) {
    const target = join(sharedDir, name)
    const link = join(dir, name)
    if (!existsSync(target)) {
      if (!CREATE_IF_MISSING.has(name)) continue
      mkdirSync(target, { recursive: true })
    }
    let st: ReturnType<typeof lstatSync> | null = null
    try {
      st = lstatSync(link)
    } catch {
      st = null
    }
    try {
      if (!st) {
        symlinkSync(target, link, isWin ? 'junction' : 'dir')
      } else if (st.isSymbolicLink()) {
        let same = false
        try {
          same = realpathSync(link).toLowerCase() === realpathSync(target).toLowerCase()
        } catch {
          same = false
        }
        if (!same) {
          removeLink(link)
          symlinkSync(target, link, isWin ? 'junction' : 'dir')
        }
      } else if (name === 'plugins' && !holdsPlugins(link)) {
        // Claude Code makes this folder when it starts without one. Nothing is installed in it, so
        // the shared one takes its place; it stays beside it rather than being deleted.
        renameSync(link, `${link}.unused-${Date.now()}`)
        symlinkSync(target, link, isWin ? 'junction' : 'dir')
      } else {
        warnings.push(`${link} is a real folder, not a link to ${target}; it is not shared.`)
      }
    } catch (e) {
      warnings.push(`Could not link ${name}: ${(e as Error).message}`)
    }
  }
  for (const name of SHARED_FILES) {
    const src = join(sharedDir, name)
    const dst = join(dir, name)
    try {
      if (!existsSync(src)) continue
      if (!existsSync(dst) || statSync(src).mtimeMs > statSync(dst).mtimeMs) copyFileSync(src, dst)
    } catch (e) {
      warnings.push(`Could not copy ${name}: ${(e as Error).message}`)
    }
  }
  return warnings
}

/** Whether a plugins folder has anything in it that was installed or synced. */
function holdsPlugins(dir: string): boolean {
  if (['cache', 'synced', 'marketplaces', 'repos'].some((n) => existsSync(join(dir, n)))) return true
  try {
    return Object.keys(JSON.parse(readFileSync(join(dir, 'installed_plugins.json'), 'utf8')).plugins ?? {}).length > 0
  } catch {
    return false
  }
}

function removeLink(p: string): void {
  try {
    unlinkSync(p)
  } catch {
    rmdirSync(p)
  }
}

/**
 * Delete an account folder without ever following a link or junction, so the shared session
 * folders it points to are left untouched.
 */
export function safeRemove(p: string): void {
  let st: ReturnType<typeof lstatSync>
  try {
    st = lstatSync(p)
  } catch {
    return
  }
  if (st.isSymbolicLink()) {
    removeLink(p)
    return
  }
  if (st.isDirectory()) {
    for (const e of readdirSync(p)) safeRemove(join(p, e))
    rmdirSync(p)
    return
  }
  unlinkSync(p)
}

/**
 * Free limit resets ("grants") in a usage reply. The CLI passes the server's reply through, and
 * only some replies carry them. Reading never uses one up.
 */
function readResets(rl: any): UsageReset[] {
  const block = rl?.cedar_ember
  if (!block?.eligible || !Array.isArray(block.grants)) return []
  const now = Date.now()
  return block.grants
    .filter((g: any) => g && !g.paused && Number(g.resets_left) > 0 && !(Date.parse(g.starts_at) > now) && !(Date.parse(g.ends_at) <= now))
    .map((g: any) => ({
      label: String(g.label ?? ''),
      left: Number(g.resets_left),
      total: Number(g.resets_total) || Number(g.resets_left),
      endsAt: typeof g.ends_at === 'string' ? g.ends_at : null,
      clears: Array.isArray(g.clears) ? g.clears.map(String) : []
    }))
}

/**
 * Special events ("Up to 2x usage until…"), which the CLI shows in /usage. It keeps them in the
 * account's own config file; a copy older than two days may describe an event that has ended.
 */
function readNotices(accountDir: string): UsageNotice[] {
  try {
    const cfg = JSON.parse(readFileSync(join(accountDir, '.claude.json'), 'utf8'))
    const at = Number(cfg.cachedGrowthBookFeaturesAt)
    if (at && Date.now() - at > 48 * 60 * 60 * 1000) return []
    const list = cfg.cachedGrowthBookFeatures?.tengu_rate_limit_promo_notices
    if (!Array.isArray(list)) return []
    return list.filter((n) => typeof n?.text === 'string' && n.text.trim()).slice(0, 5).map((n) => ({ bar: String(n.bar ?? ''), text: n.text.trim().slice(0, 200) }))
  } catch {
    return []
  }
}

function normUsage(r: any): AccountUsage {
  const rl = r?.rate_limits ?? null
  const w = (x: any) => (x ? { utilization: x.utilization ?? null, resetsAt: x.resets_at ?? null } : null)
  return {
    fetchedAt: Date.now(),
    subscriptionType: r?.subscription_type ?? null,
    available: !!r?.rate_limits_available && !!rl,
    fiveHour: w(rl?.five_hour),
    sevenDay: w(rl?.seven_day),
    sevenDayOpus: w(rl?.seven_day_opus),
    sevenDaySonnet: w(rl?.seven_day_sonnet),
    modelScoped: (rl?.model_scoped ?? []).map((m: any) => ({ name: m.display_name, utilization: m.utilization ?? null, resetsAt: m.resets_at ?? null })),
    extra: rl?.extra_usage
      ? {
          enabled: !!rl.extra_usage.is_enabled,
          monthlyLimit: rl.extra_usage.monthly_limit ?? null,
          usedCredits: rl.extra_usage.used_credits ?? null,
          utilization: rl.extra_usage.utilization ?? null,
          currency: rl.extra_usage.currency ?? null
        }
      : null,
    resets: readResets(rl)
  }
}

/** Highest utilization across the windows that gate this account, 0-100. */
export function usageScore(u: AccountUsage | null | undefined): number {
  if (!u || !u.available) return 0
  return Math.max(u.fiveHour?.utilization ?? 0, u.sevenDay?.utilization ?? 0)
}

/** Until when a reading says that one of the limits is reached. Opus and Sonnet have limits of their own. */
function fullUntil(u: AccountUsage | null | undefined, limit: string | null): number | null {
  if (!u?.available) return null
  const windows = [u.fiveHour, u.sevenDay, limit === 'seven_day_opus' ? u.sevenDayOpus : null, limit === 'seven_day_sonnet' ? u.sevenDaySonnet : null]
  const times = windows.filter((w) => (w?.utilization ?? 0) >= 100).map((w) => parseResetTime(w!.resetsAt) ?? 0).filter((t) => t > Date.now())
  return times.length ? Math.max(...times) : null
}

export function parseResetTime(v: unknown): number | null {
  if (v == null) return null
  if (typeof v === 'number') return v < 1e12 ? v * 1000 : v
  const t = Date.parse(String(v))
  return Number.isFinite(t) ? t : null
}

/** The CLI calls an alias just "Opus"; add the version it resolves to: "Opus 5.6". */
function modelLabel(m: any): string {
  const name = String(m.displayName ?? m.value)
  const v = /^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?!\d)/.exec(m.resolvedModel ?? '')
  return v && name.toLowerCase() === v[1] ? `${name} ${v[2]}${v[3] ? '.' + v[3] : ''}` : name
}

type ModelsListener = (models: ModelOption[]) => void

export class AccountManager {
  private logins = new Set<string>()
  private probing = new Map<string, Promise<void>>()
  private pollTimer: NodeJS.Timeout | null = null
  /** Limited accounts whose reset nobody knows yet, so `limitedUntil` is a guess. */
  readonly guessed = new Set<string>()
  /** Supplied by the session runner so the UI can show how many sessions each account is serving. */
  liveCount: (accountId: string) => number = () => 0
  onModels: ModelsListener | null = null

  constructor(private claudePath: () => string | null) {}

  get accounts(): Account[] {
    return store.data.accounts
  }

  get(id: string): Account | undefined {
    return store.data.accounts.find((a) => a.id === id)
  }

  views(): AccountView[] {
    return store.data.accounts.map((a) => ({
      ...a,
      usage: store.data.usage[a.id] ?? null,
      stats: store.data.stats[a.id] ?? {},
      liveSessions: this.liveCount(a.id),
      loginInProgress: this.logins.has(a.id)
    }))
  }

  broadcast(): void {
    emit({ type: 'accounts', accounts: this.views() })
  }

  private requireClaude(): string {
    const p = this.claudePath()
    if (!p) throw new Error('Claude Code CLI not found. Set its path in Settings → General.')
    return p
  }

  /** Make sure the account's folder exists and links to the shared sessions. */
  prepare(acc: Account): void {
    const warnings = linkShared(acc.dir, store.data.settings.sharedDir)
    for (const w of warnings) log({ kind: 'warn', accountId: acc.id, summary: w })
  }

  add(label: string): Account {
    const id = randomUUID().slice(0, 8)
    const acc: Account = {
      id,
      label: label.trim() || `Account ${store.data.accounts.length + 1}`,
      dir: join(accountsRoot(), id),
      enabled: true,
      createdAt: Date.now(),
      loggedIn: false,
      email: null,
      organization: null,
      subscriptionType: null,
      limitedUntil: null,
      limitedReason: null,
      lastError: null
    }
    store.data.accounts.push(acc)
    store.save()
    this.prepare(acc)
    log({ kind: 'info', accountId: id, summary: `Added account "${acc.label}" (config dir ${acc.dir})` })
    this.broadcast()
    return acc
  }

  update(id: string, patch: Partial<Pick<Account, 'label' | 'enabled'>>): void {
    const acc = this.get(id)
    if (!acc) return
    Object.assign(acc, patch)
    store.save()
    this.broadcast()
  }

  move(id: string, delta: number): void {
    const list = store.data.accounts
    const i = list.findIndex((a) => a.id === id)
    const j = i + delta
    if (i < 0 || j < 0 || j >= list.length) return
    ;[list[i], list[j]] = [list[j], list[i]]
    store.save()
    this.broadcast()
  }

  /**
   * Run `claude auth login` for this account in its own console window. The CLI opens the
   * browser sign-in page; when it exits we probe the account to read who is signed in.
   */
  login(id: string): void {
    const acc = this.get(id)
    if (!acc) throw new Error('Unknown account')
    if (this.logins.has(id)) return
    const claude = this.requireClaude()
    this.prepare(acc)
    const env = cliEnv(acc.dir)
    this.logins.add(id)
    this.broadcast()
    log({ kind: 'spawn', accountId: id, summary: `claude auth login   (CLAUDE_CONFIG_DIR=${acc.dir})` })

    let child
    if (isWin) {
      // `start` gives the CLI a real console window so it can show the sign-in URL and accept input.
      const inner = /\.(cmd|bat)$/i.test(claude) ? `cmd /c ""${claude}" auth login"` : `"${claude}" auth login`
      child = spawn(process.env.ComSpec || 'cmd.exe', ['/d', '/c', `start "Switchboard - sign in to ${acc.label.replace(/"/g, '')}" /wait ${inner}`], {
        env,
        cwd: acc.dir,
        windowsHide: true,
        windowsVerbatimArguments: true
      })
    } else {
      const { cmd, args } = launchCommand(claude, ['auth', 'login'])
      child = spawn(cmd, args, { env, cwd: acc.dir, stdio: ['ignore', 'pipe', 'pipe'] })
      child.stdout?.on('data', (d) => log({ kind: 'recv', accountId: id, summary: String(d).trim().slice(0, 300), raw: String(d) }))
      child.stderr?.on('data', (d) => log({ kind: 'stderr', accountId: id, summary: String(d).trim().slice(0, 300), raw: String(d) }))
    }
    child.on('error', (e) => log({ kind: 'error', accountId: id, summary: `login failed to start: ${e.message}` }))
    child.on('exit', (code) => {
      this.logins.delete(id)
      log({ kind: 'exit', accountId: id, summary: `claude auth login exited ${code}` })
      this.refresh(id).catch(() => {})
    })
  }

  async logout(id: string): Promise<void> {
    const acc = this.get(id)
    if (!acc) return
    await this.signOut(acc)
    acc.loggedIn = false
    acc.email = null
    acc.organization = null
    acc.subscriptionType = null
    delete store.data.usage[id]
    store.save()
    this.broadcast()
  }

  private async signOut(acc: Account): Promise<void> {
    const claude = this.requireClaude()
    const { cmd, args } = launchCommand(claude, ['auth', 'logout'])
    log({ kind: 'spawn', accountId: acc.id, summary: `claude auth logout   (CLAUDE_CONFIG_DIR=${acc.dir})` })
    await new Promise<void>((resolve) => {
      const c = spawn(cmd, args, { env: cliEnv(acc.dir), cwd: acc.dir, windowsHide: true, stdio: 'ignore' })
      c.on('exit', () => resolve())
      c.on('error', () => resolve())
    })
  }

  /**
   * The account leaves the list first, so nothing starts on it any more and it can't stay behind
   * half removed. A folder that something still holds on to is deleted at the next start.
   */
  async remove(id: string): Promise<void> {
    const acc = this.get(id)
    if (!acc) return
    const own = ownFolder(id)
    const dir = own && samePath(acc.dir, own) ? own : null
    if (dir) writeFileSync(`${dir}${REMOVED}`, '')
    store.data.accounts = store.data.accounts.filter((a) => a.id !== id)
    delete store.data.usage[id]
    for (const [sid, aid] of Object.entries(store.data.sessionAccounts)) if (aid === id) delete store.data.sessionAccounts[sid]
    store.save()
    this.broadcast()
    await endProcesses(id)
    if (dir) {
      if (acc.loggedIn) await this.signOut(acc).catch(() => {})
      await this.deleteFolder(dir)
    } else log({ kind: 'warn', accountId: id, summary: `${acc.dir} isn’t the folder Switchboard made for “${acc.label}”, so it’s left as it is, still signed in` })
    log({ kind: 'info', accountId: id, summary: `Removed account "${acc.label}"` })
  }

  /** Delete the folder of a removed account, and then the mark that says it has to go. */
  private async deleteFolder(dir: string): Promise<void> {
    for (let tries = 1; ; tries++) {
      try {
        safeRemove(dir)
        return safeRemove(`${dir}${REMOVED}`)
      } catch (e) {
        // What just ended, or a virus scanner, can hold on to a file for a moment.
        if (tries === 20) return log({ kind: 'warn', summary: `Couldn’t delete ${dir} yet; Switchboard tries again at its next start: ${(e as Error).message}` })
        await new Promise((resolve) => setTimeout(resolve, 300))
      }
    }
  }

  /** Delete the folders of removed accounts that were still in use then. */
  async finishRemoving(): Promise<void> {
    if (!existsSync(accountsRoot())) return
    for (const f of readdirSync(accountsRoot())) {
      const id = f.slice(0, -REMOVED.length)
      const dir = f.endsWith(REMOVED) && ownFolder(id)
      if (dir && !this.accounts.some((a) => a.id.toLowerCase() === id.toLowerCase() || samePath(a.dir, dir))) await this.deleteFolder(dir)
    }
  }

  /** Apply account info from an `initialize` response. */
  applyAccountInfo(id: string, info: any): void {
    const acc = this.get(id)
    if (!acc || !info) return
    const loggedIn = !!info.email || (info.tokenSource && info.tokenSource !== 'none')
    acc.loggedIn = !!loggedIn
    acc.email = info.email ?? null
    acc.organization = info.organization ?? null
    acc.subscriptionType = info.subscriptionType ?? acc.subscriptionType ?? null
    store.save()
  }

  applyUsage(id: string, raw: any): void {
    const u = normUsage(raw)
    store.data.usage[id] = u
    const acc = this.get(id)
    if (acc) {
      if (u.available) u.notices = readNotices(acc.dir)
      if (u.subscriptionType) acc.subscriptionType = u.subscriptionType
      // A fresh reading under 100% clears an old rate-limit flag.
      if (acc.limitedUntil && u.available && usageScore(u) < 100) {
        acc.limitedUntil = null
        acc.limitedReason = null
      }
      const until = this.guessed.has(id) && fullUntil(u, acc.limitedReason)
      if (until && acc.limitedUntil) {
        acc.limitedUntil = until
        this.guessed.delete(id)
      }
    }
    store.save()
    this.broadcast()
  }

  markLimited(id: string, until: number | null, reason: string): void {
    const acc = this.get(id)
    if (!acc) return
    until ??= fullUntil(store.data.usage[id], reason)
    this.guessed[until ? 'delete' : 'add'](id)
    acc.limitedUntil = until ?? Date.now() + 60 * 60 * 1000
    acc.limitedReason = reason
    store.save()
    log({ kind: 'warn', accountId: id, summary: `Account "${acc.label}" is rate-limited until ${new Date(acc.limitedUntil).toLocaleString()} (${reason})` })
    this.broadcast()
  }

  /**
   * Start a short-lived CLI process for the account, ask it who is signed in (initialize) and
   * how much of the plan is used (get_usage), then close it. No prompt is sent, so no usage.
   */
  refresh(id: string): Promise<void> {
    const existing = this.probing.get(id)
    if (existing) return existing
    const p = this.doRefresh(id).finally(() => this.probing.delete(id))
    this.probing.set(id, p)
    return p
  }

  private async doRefresh(id: string): Promise<void> {
    const acc = this.get(id)
    if (!acc) return
    const claude = this.requireClaude()
    this.prepare(acc)
    const proc = new ClaudeProcess(claude, { accountId: id, cwd: acc.dir, sessionId: null, resume: false, probe: true }, cliEnv(acc.dir))
    try {
      const init = await proc.request('initialize', {}, 45000)
      this.applyAccountInfo(id, init.account)
      if (Array.isArray(init.models) && this.onModels) {
        this.onModels(
          init.models.map((m: any) => ({
            value: m.value,
            label: modelLabel(m),
            description: m.description ?? '',
            resolved: m.resolvedModel ?? undefined,
            efforts: Array.isArray(m.supportedEffortLevels) ? m.supportedEffortLevels : m.supportsEffort ? ['low', 'medium', 'high', 'max'] : [],
            fast: !!m.supportsFastMode
          }))
        )
      }
      if (acc.loggedIn) {
        const usage = await proc.request('get_usage', { skip_behaviors: true }, 45000)
        this.applyUsage(id, usage)
      }
      acc.lastError = null
    } catch (e) {
      if (!this.get(id)) return
      acc.lastError = (e as Error).message
      const u = store.data.usage[id]
      if (u) u.error = acc.lastError
      log({ kind: 'error', accountId: id, summary: `Refresh failed: ${acc.lastError}` })
    } finally {
      proc.close(1500)
      store.save()
      this.broadcast()
    }
  }

  /** A reading of just now, unless that can't be had. */
  async freshUsage(id: string): Promise<void> {
    if (Date.now() - (store.data.usage[id]?.fetchedAt ?? 0) > 30_000) await this.refresh(id).catch(() => {})
  }

  async refreshAll(): Promise<void> {
    await Promise.all(store.data.accounts.filter((a) => a.enabled || !a.loggedIn).map((a) => this.refresh(a.id).catch(() => {})))
  }

  startPolling(): void {
    if (this.pollTimer) clearInterval(this.pollTimer)
    const minutes = Math.max(1, store.data.settings.usagePollMinutes || 5)
    this.pollTimer = setInterval(() => this.refreshAll(), minutes * 60 * 1000)
  }

  /** Until when the account can't be used for something that `limit` stops; 0 when it can. */
  blockedUntil(id: string, limit: string): number {
    const until = this.get(id)?.limitedUntil ?? 0
    return Math.max(until > Date.now() ? until : 0, fullUntil(store.data.usage[id], limit) ?? 0)
  }

  usable(acc: Account): boolean {
    if (!acc.enabled || !acc.loggedIn) return false
    if (acc.limitedUntil && acc.limitedUntil > Date.now()) return false
    return true
  }

  /** Choose the account for a new session (or a failover), per the balancing strategy. */
  pick(exclude: string[] = []): Account | null {
    const candidates = store.data.accounts.filter((a) => this.usable(a) && !exclude.includes(a.id))
    if (!candidates.length) return null
    const score = (a: Account) => usageScore(store.data.usage[a.id])
    if (store.data.settings.strategy === 'fill-first') {
      const notFull = candidates.find((a) => score(a) < 95)
      return notFull ?? candidates.reduce((best, a) => (score(a) < score(best) ? a : best))
    }
    // Least used first; break ties by fewest live sessions, then rotate.
    const rr = store.data.rr++
    store.save()
    const ranked = candidates
      .map((a, i) => ({ a, s: score(a), live: this.liveCount(a.id), rot: (i + rr) % candidates.length }))
      .sort((x, y) => x.s - y.s || x.live - y.live || x.rot - y.rot)
    return ranked[0].a
  }
}

import { execFile, spawn } from 'node:child_process'
import { forTitle } from './settings'
import { randomUUID } from 'node:crypto'
import {
  copyFileSync, existsSync, readFileSync, lstatSync, mkdirSync, readdirSync, realpathSync, renameSync, rmdirSync, statSync, symlinkSync, unlinkSync, writeFileSync
} from 'node:fs'
import { uptime } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import type { Account, AccountUsage, AccountView, ModelOption, RateWindow, ResetOutcome, ResetStep, UsageNotice, UsageReset } from '../shared/types'
import { ClaudeProcess, endProcesses, settingsFile } from './cli'
import { emit } from './events'
import { powershell } from './leftovers'
import { log } from './log'
import { cliEnv, dataDir, launchCommand } from './paths'
import { store } from './store'
import { tokens } from './tokens'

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
      clears: Array.isArray(g.clears) ? g.clears.map(String) : [],
      ...(g.use_requires_limit === false ? { anytime: true } : {})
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

/** How long Claude Code answers from its copy of the last reading, and a bit more. */
const COPY_MS = 75_000
/** When its copy is old, Claude Code answers from it all the same and asks Anthropic meanwhile. This long at most. */
const ASKING_MS = 45_000

/**
 * A question for the usage. `from`: the earliest the CLI process can have asked Anthropic, which is its start when it
 * was started only for this. `at`: when it was asked, and `done` when it can't bring a new copy any more, which is when
 * it answered, or later when it answered from its old copy. Null: not yet, or it never will.
 */
interface Asked { from: number; at: number; done: number | null; fresh: boolean }

/**
 * When Anthropic was asked for the usage in a reply. What was used after that isn't in it, however late it arrives.
 * The reply doesn't say, but the CLI keeps its copy in the account's config file, with the time it arrived. So it
 * came from a question (`all`) that was open then: from this one (`mine`), or from another one's copy. A fresh
 * process knows no other copy, so when its reply isn't the one from before its start, it asked itself.
 * `at` is the likely time and `from` the earliest possible one. `copy` is the mark of the copy it came from, and
 * `sure` says whether the times are more than a guess.
 */
function readAt(accountDir: string, r: any, mine: Asked, all: Asked[]): { at: number; from: number; copy: number; sure: boolean } {
  const now = Date.now()
  const guess = (at: number, copy: number) => ({ at, from: at, copy, sure: false })
  try {
    const copy = JSON.parse(readFileSync(join(accountDir, '.claude.json'), 'utf8')).cachedUsageUtilization
    const at = Number(copy?.fetchedAtMs) || 0
    const gist = (u: any) => JSON.stringify([u?.five_hour, u?.seven_day].map((w) => [w?.utilization ?? null, w?.resets_at ?? null]))
    if (at > 0 && gist(copy.utilization) === gist(r?.rate_limits)) {
      if (at > now) return guess(now - COPY_MS, at)
      const open = all.filter((q) => q.from <= at && (q.done === null || q.done >= at))
      // Without any, Claude Code asked by itself, and nobody can say when.
      if (!open.length) return { ...guess(at, at), from: at - ASKING_MS }
      const from = Math.min(...open.map((q) => q.from))
      return { at: mine.at <= at ? mine.at : from, from, copy: at, sure: true }
    }
    return mine.fresh && at < mine.from ? { at: mine.at, from: mine.from, copy: 0, sure: true } : guess(now - COPY_MS, at)
  } catch {
    return guess(now - COPY_MS, 0)
  }
}

/** The mark of Claude Code's copy of the usage: another one means that it has asked Anthropic again, whatever the clock says. */
function copyMark(accountDir: string): number {
  try {
    return Number(JSON.parse(readFileSync(join(accountDir, '.claude.json'), 'utf8')).cachedUsageUtilization?.fetchedAtMs) || 0
  } catch {
    return 0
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

/** How many free resets a reading knows of. One that ran out in the meantime is gone, too, without having been used. */
const resetsIn = (u: AccountUsage, of: 'left' | 'total'): number =>
  (u.resets ?? []).filter((r) => !((parseResetTime(r.endsAt) ?? Infinity) <= Date.now())).reduce((n, r) => n + r[of], 0)

/** Whether fewer are left. The CLI's replies don't always carry the resets, so none at all says nothing. */
const fewerLeft = (before: AccountUsage, after: AccountUsage): boolean => !!after.resets?.length && resetsIn(after, 'left') < resetsIn(before, 'left')

/** Every limit of a reading, with the same one in a later reading. */
const limitPairs = (a: AccountUsage, b: AccountUsage): [RateWindow | null | undefined, RateWindow | null | undefined][] => [
  [a.fiveHour, b.fiveHour], [a.sevenDay, b.sevenDay], [a.sevenDayOpus, b.sevenDayOpus], [a.sevenDaySonnet, b.sevenDaySonnet],
  ...a.modelScoped.map((m): [RateWindow, RateWindow | undefined] => [m, b.modelScoped.find((n) => n.name === m.name)])
]

/** Whether a free reset was used between two readings, here or on claude.ai: one fewer is left, or a limit dropped before its time. */
function resetUsed(before: AccountUsage | undefined, after: AccountUsage): boolean {
  if (!before?.available || !after.available) return false
  return fewerLeft(before, after) || limitPairs(before, after).some(([a, b]) => !!a && !!b && (parseResetTime(a.resetsAt) ?? 0) > Date.now() && (a.utilization ?? 0) - (b.utilization ?? 100) >= 5)
}

/** Whether it's certain that none was used: every limit is still the same one and no lower, and the resets are the same. */
function noneUsed(before: AccountUsage | null | undefined, after: AccountUsage): boolean {
  if (!before?.available || !after.available) return false
  if (resetsIn(after, 'left') < resetsIn(before, 'left') || resetsIn(after, 'total') > resetsIn(before, 'total')) return false
  return limitPairs(before, after).every(([a, b]) => {
    const ends = parseResetTime(a?.resetsAt)
    // Nothing of it was used, so there's nothing to go by, nor to refill.
    if (!a || (!ends && !a.utilization)) return true
    // A limit that has ended starts again from nothing, just as after a reset.
    return !!b && !!ends && ends > Date.now() && Math.abs((parseResetTime(b.resetsAt) ?? 0) - ends) < 5 * 60_000 && (b.utilization ?? 0) >= (a.utilization ?? 0)
  })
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

/** Who is signed in in an account's folder, by Claude Code's own file. Null when it doesn't say. */
function signedInAs(accountDir: string): string | null {
  try {
    const email = JSON.parse(readFileSync(join(accountDir, '.claude.json'), 'utf8')).oauthAccount?.emailAddress
    return typeof email === 'string' && email ? email : null
  } catch {
    return null
  }
}

const sameEmail = (a: string | null | undefined, b: string | null | undefined): boolean => !a || !b || a.toLowerCase() === b.toLowerCase()

/** A free reset under way, from before its terminal opens until it's known what came of it. Saved, so a restart doesn't allow a second one. */
export interface Resetting {
  opened: number
  /** The empty folder it's open in. */
  folder?: string
  /** The process that waits for the terminal. Somebody can end it while the terminal stays open. */
  pid?: number
  /** The cmd.exe in the terminal, and when it was started (ms): Windows gives a number out again. */
  inner?: { pid: number; born: number }
  closed?: number
  /** Who was signed in then. Null when nobody could say. */
  email: string | null
  /** The usage when it was opened, to compare with. */
  before: AccountUsage | null
  /** How long the PC had been running then, in seconds: unlike the clock, nobody can change that. */
  up: number
  /** The mark of Claude Code's copy of the usage when the terminal was closed (see copyMark). */
  copy?: number
  /** There's a reading from after it was closed. */
  read?: boolean
  used?: boolean
  /** Nobody could tell whether one was used. It stays like this until the user has looked. */
  doubt?: boolean
}

/** Whether the clock was changed since. After a restart of the PC, there's nothing to compare it with. */
function clockMoved(r: Resetting): boolean {
  const ran = uptime() - r.up
  return ran >= 0 && Math.abs((Date.now() - r.opened) / 1000 - ran) > 120
}

/**
 * What the terminal runs. Claude Code's question has its answer Yes selected, so an Enter that was held
 * down, or pressed too early, would use a reset. This waits for a key that isn't pressed by accident,
 * and choice.exe takes no other. After that, Claude Code asks whether to trust the folder first, with No
 * selected, because the folder is new each time. A file keeps the path of Claude Code out of cmd.exe's quoting.
 */
const TERMINAL = `@echo off
echo.
echo   No reset has been used yet.
echo.
echo   Press C (or 1) to open Claude Code. It asks you before it uses a reset.
echo   To keep your resets, close this window.
echo.
"%SystemRoot%\\System32\\choice.exe" /c C1 /n
if errorlevel 3 exit
if not errorlevel 1 exit
echo.
echo   Claude Code is starting. First it asks whether to trust this empty folder:
echo   choose Yes. Then it asks about the reset.
"%SWITCHBOARD_CLAUDE%" --settings ..\\..\\probe.json --strict-mcp-config /limit-reset
`.replaceAll('\n', '\r\n')

/** When no new reading can be had, this ends the wait for one: any limit of five hours is over by then, too. */
const CHECK_AT_MOST = 6 * 60 * 60_000
/** A new reading takes about a minute. After this, something is in the way. */
const STALLED = 2 * 60_000

const resetFolders = (): string => join(dataDir(), 'free-reset')

/** Delete the empty folders of terminals that were closed. Windows doesn't let go of one that's still open. */
function tidyResets(): void {
  try {
    if (!existsSync(resetFolders())) return
    const used = Object.values(store.data.resetting).filter((r) => !r.closed).map((r) => r.folder)
    for (const f of readdirSync(resetFolders(), { withFileTypes: true })) {
      if (!f.isDirectory() || !/^[0-9a-f]{8}$/.test(f.name) || used.includes(f.name)) continue
      try {
        rmdirSync(join(resetFolders(), f.name))
      } catch {
        /* open, or something is in it */
      }
    }
  } catch {
    /* It isn't a folder, or can't be read. Tidying up must not keep a reset from being settled. */
  }
}

/**
 * The folder at or above free-reset that the account trusts already, or null. Claude Code asks nothing about
 * a folder below a trusted one, and then its first question is the one about the reset, with Yes selected.
 */
function trustedAbove(accountDir: string): string | null {
  const name = (path: string): string => resolve(path).toLowerCase()
  let trusted: Set<string>
  try {
    const projects = JSON.parse(readFileSync(join(accountDir, '.claude.json'), 'utf8')).projects ?? {}
    trusted = new Set(Object.keys(projects).filter((p) => projects[p]?.hasTrustDialogAccepted).map(name))
  } catch {
    return null
  }
  const starts = [resetFolders()]
  // Behind a link, Claude Code may know the folder by its real path.
  for (const real of [() => realpathSync.native(resetFolders()), () => join(realpathSync.native(dataDir()), 'free-reset')]) {
    try {
      starts.push(real())
    } catch {
      /* not there yet */
    }
  }
  for (const start of starts)
    for (let dir = resolve(start), last = ''; dir !== last; last = dir, dir = dirname(dir)) if (trusted.has(name(dir))) return dir
  return null
}

/** What waits for a terminal to be closed. */
const shell = (): string => process.env.ComSpec || 'cmd.exe'

interface Running {
  pid: number
  parent: number
  /** When it was started (ms). */
  born: number
  name: string
}

const PROCESSES = `
$ErrorActionPreference = 'Stop'
foreach ($w in ([wmisearcher]'select ProcessId, ParentProcessId, CreationDate, Name from Win32_Process').Get()) {
  if ($w.CreationDate) { [Console]::Out.WriteLine(($w.ProcessId, $w.ParentProcessId, ([DateTimeOffset][Management.ManagementDateTimeConverter]::ToDateTime($w.CreationDate)).ToUnixTimeMilliseconds(), $w.Name) -join '|') }
}
[Console]::Out.WriteLine('done')
`

/** What runs on this PC, or null when Windows doesn't say. */
function processes(): Promise<Running[] | null> {
  const [file, args, env] = powershell(PROCESSES, {})
  return new Promise((done) =>
    execFile(file, args, { windowsHide: true, timeout: 20_000, maxBuffer: 16 * 1024 * 1024, env }, (e, out) => {
      const lines = String(out).trim().split(/\r?\n/)
      if (e || lines.pop() !== 'done') return done(null)
      done(lines.map((l) => {
        const [pid, parent, born, ...name] = l.split('|')
        return { pid: Number(pid), parent: Number(parent), born: Number(born), name: name.join('|') }
      }))
    }))
}

/** Whether a program is still in the terminal's folder: Windows doesn't delete it then. */
function folderHeld(r: Resetting): boolean {
  if (!r.folder) return false
  try {
    rmdirSync(join(resetFolders(), r.folder))
    return false
  } catch (e) {
    return ['EBUSY', 'EPERM', 'EACCES'].includes((e as NodeJS.ErrnoException).code ?? '')
  }
}

/**
 * The processes of a free reset's terminal that still run; none when it's closed. Null when that can't be told.
 * Any of them can be ended alone, and the window stays open for the others: the one that waits for it, the
 * cmd.exe in it, and what that one started (choice.exe, then Claude Code).
 */
async function terminalOf(r: Resetting): Promise<Running[] | null> {
  // The PC was started again since.
  if (uptime() < r.up) return []
  const all = await processes()
  if (!all) return folderHeld(r) || [r.pid, r.inner?.pid].some((pid) => pid && running(pid)) ? null : []
  const atOpening = (p: Running): boolean => Math.abs(p.born - r.opened) < 60_000
  const waiting = all.filter((p) => p.pid === r.pid && atOpening(p) && p.name.toLowerCase() === basename(shell()).toLowerCase())
  if (!r.inner && r.pid) {
    const inner = all.find((p) => p.parent === r.pid && atOpening(p) && p.name.toLowerCase() === 'cmd.exe')
    if (inner) {
      r.inner = { pid: inner.pid, born: inner.born }
      store.flush()
    }
  }
  const { inner } = r
  const now = all.find((p) => p.pid === inner?.pid)
  const alive = !!now && now.born === inner?.born
  // Once it's gone, its number can belong to another one, which has children of its own.
  let started = !inner ? [] : all.filter((p) => p.parent === inner.pid && p.born >= inner.born && (alive || !now || p.born < now.born) && p.name.toLowerCase() !== 'conhost.exe')
  const held = folderHeld(r)
  if (!alive && !held) started = []
  const open = [...(alive ? [now] : []), ...started]
  if (open.length || waiting.length) return open.length ? open : waiting
  return held ? null : []
}

const pause = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms))

function running(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM'
  }
}

type ModelsListener = (models: ModelOption[]) => void

/** Percent of a limit that may be used already when Switchboard starts work by itself. */
const SPARE = 80

export class AccountManager {
  private logins = new Set<string>()
  private probing = new Map<string, Promise<void>>()
  private pollTimer: NodeJS.Timeout | null = null
  /** Limited accounts whose reset nobody knows yet, so `limitedUntil` is a guess. */
  readonly guessed = new Set<string>()
  /** How the free reset of an account goes, for the window. */
  private resetStep = new Map<string, ResetStep>()
  /** Accounts whose usage can't be read since the terminal was closed. */
  private stalled = new Set<string>()
  /** Stop waiting for the terminal of an account's free reset. */
  private letGo = new Map<string, () => void>()
  /** When a reading last showed that a limit was over before its time, for one because a free reset was used, so sessions that wait for the account needn't wait for the old time. */
  readonly resetAt = new Map<string, number>()
  /** Supplied by the session runner so the UI can show how many sessions each account is serving. */
  liveCount: (accountId: string) => number = () => 0
  onModels: ModelsListener | null = null

  constructor(private claudePath: () => string | null) {
    // From the first moment on; resumeResets() finds out how they went.
    for (const [id, r] of Object.entries(store.data.resetting)) this.resetStep.set(id, r.doubt ? 'unknown' : r.closed ? 'checking' : 'open')
  }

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
      tokens: tokens.view(a.id, store.data.usage[a.id] ?? null, store.data.stats[a.id] ?? {}),
      liveSessions: this.liveCount(a.id),
      loginInProgress: this.logins.has(a.id),
      ...(this.resetStep.has(a.id) ? { freeReset: this.resetStep.get(a.id) } : {}),
      ...(this.stalled.has(a.id) ? { resetStalled: true } : {})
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
    // Only these two: its folder, which is deleted with it, isn't the window's to say.
    if (typeof patch.label === 'string' && patch.label.trim()) acc.label = patch.label.trim()
    if (typeof patch.enabled === 'boolean') acc.enabled = patch.enabled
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
    // The terminal would use the reset of whoever is signed in by then.
    if (this.resetStep.get(id) === 'open') throw new Error(`The Claude Code window for the free reset of “${acc.label}” is still open. Close it, then sign in.`)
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
      child = spawn(process.env.ComSpec || 'cmd.exe', ['/d', '/c', `start "Switchboard - sign in to ${forTitle(acc.label)}" /wait ${inner}`], {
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

  /**
   * Use a free reset. Only Claude Code's own screen can do that: /limit-reset doesn't exist in -p
   * mode, nor as a control request. So this opens it in a console window as the account. Claude Code
   * shows which resets there are, asks, and sends the one request; Switchboard never sends or repeats
   * it. What came of it is read from the usage afterwards.
   */
  async useReset(id: string): Promise<ResetOutcome> {
    const acc = this.get(id)
    if (!acc) throw new Error('Unknown account')
    if (!acc.loggedIn) throw new Error(`“${acc.label}” isn’t signed in.`)
    if (!isWin) throw new Error('Switchboard opens Claude Code for this on Windows only. Use the reset on claude.ai instead.')
    const step = this.resetStep.get(id)
    if (store.data.resetting[id])
      throw new Error(
        step === 'checking' ? `Switchboard is still checking whether the last reset for “${acc.label}” was used. Try again when it’s done.`
        : step === 'unknown' ? `Switchboard couldn’t tell whether the last reset for “${acc.label}” was used. Look at your resets on claude.ai, then unlock it under Settings → Usage.`
        : `The Claude Code window for the free reset of “${acc.label}” is already open. Answer there, or close it.`)
    const email = signedInAs(acc.dir) ?? acc.email
    // The resets belong to the login, and that can be in the list twice. One that nobody can name could be the same.
    const twin = Object.entries(store.data.resetting).find(([, r]) => sameEmail(r.email, email))
    if (twin) {
      const other = this.get(twin[0])
      throw new Error(
        other ? `A free reset for “${other.label}” isn’t finished yet, and that may be the same Claude account as “${acc.label}”. Finish or unlock that one first.`
        : `A free reset for an account you removed isn’t finished yet, and that may be the same Claude account as “${acc.label}”. Close its Claude Code window, then try again.`)
    }
    if (this.logins.has(id)) throw new Error(`Finish signing in to “${acc.label}” first.`)
    if (!sameEmail(acc.email, signedInAs(acc.dir))) throw new Error(`“${acc.label}” is now signed in with another Claude account than the one shown here. Claude Code wasn’t opened, and no reset was used. Press Refresh to see which account it is, then try again.`)
    const trusted = trustedAbove(acc.dir)
    if (trusted) throw new Error(`“${acc.label}” already trusts the folder ${trusted}, so Claude Code would skip its question about the folder, and an Enter pressed too early could use a reset. Claude Code wasn’t opened, and no reset was used. Use the reset on claude.ai instead.`)
    const claude = this.requireClaude()
    const r: Resetting = { opened: Date.now(), up: uptime(), email, before: store.data.usage[id] ?? null }
    store.data.resetting[id] = r
    this.step(id, 'open')
    let shut: Promise<void>
    try {
      this.prepare(acc)
      // An empty folder, no hooks and no connectors: nothing of a project's has a say in this.
      r.folder = randomUUID().slice(0, 8)
      const cwd = join(resetFolders(), r.folder)
      mkdirSync(cwd, { recursive: true })
      settingsFile('probe.json', { disableAllHooks: true })
      const file = join(dataDir(), 'free-reset.cmd')
      if (!existsSync(file) || readFileSync(file, 'utf8') !== TERMINAL) writeFileSync(file, TERMINAL)
      const title = `Switchboard - free reset for ${forTitle(acc.label)}`
      store.flush()
      log({ kind: 'spawn', accountId: id, summary: `claude /limit-reset   (CLAUDE_CONFIG_DIR=${acc.dir})` })
      // Detached, or it would end with Switchboard, and the next start couldn't tell that the terminal is still open.
      const child = spawn(shell(), ['/d', '/c', `start "${title}" /wait cmd /d /c ..\\..\\free-reset.cmd`], { env: { ...cliEnv(acc.dir), SWITCHBOARD_CLAUDE: claude }, cwd, detached: true, stdio: 'ignore', windowsHide: true, windowsVerbatimArguments: true })
      const ended = new Promise<void>((resolve) => child.on('exit', () => resolve()))
      await new Promise<void>((resolve, reject) => { child.on('spawn', resolve); child.on('error', reject) })
      r.pid = child.pid
      store.flush()
      shut = this.terminalClosed(id, r, ended)
    } catch (e) {
      // It never opened.
      delete store.data.resetting[id]
      store.save()
      this.step(id, null)
      throw e
    }
    return this.follow(id, r, shut)
  }

  /** Go on with the free resets that were under way when Switchboard was closed. */
  resumeResets(): void {
    tidyResets()
    for (const [id, r] of Object.entries(store.data.resetting)) {
      if (r.doubt) {
        if (!this.get(id)) delete store.data.resetting[id]
        continue
      }
      void this.follow(id, r, r.closed ? Promise.resolve() : this.terminalClosed(id, r))
    }
  }

  /** Wait until nothing of the terminal runs any more. `ended`: the end of the process that waits for it, when that's a child of this Switchboard. */
  private async terminalClosed(id: string, r: Resetting, ended?: Promise<void>): Promise<void> {
    if (ended) {
      // Note the cmd.exe in it now: without it, nobody could tell later whose Claude Code is.
      let over = false
      void ended.then(() => { over = true })
      for (let i = 0; i < 5 && !over && !r.inner; i++) {
        await terminalOf(r)
        if (!r.inner) await pause(1000)
      }
      await ended
    }
    const began = performance.now()
    for (let unsure = 0; !r.closed; ) {
      const open = await terminalOf(r)
      if (open && !open.length) return
      // Nobody can unlock it for an account that was removed.
      if (!open && !this.get(id) && performance.now() - began > CHECK_AT_MOST) return
      // Now and then it looks again anyway, in case Windows gave a number to another process.
      const seconds = open ? 5 * 60 : Math.min(60, 2 ** ++unsure)
      for (let i = 0; i < seconds && !r.closed && (!open || open.every((p) => running(p.pid))); i++) await pause(1000)
    }
  }

  /**
   * The user asks for it when Switchboard doesn't notice that the terminal is closed. That only ends the wait
   * for it: what came of the reset is still checked. After that, it allows another one. Never while the terminal
   * is open. When that can't be told, this returns 'unsure', and only does it once the user knows the risk (`sure`).
   */
  async unlockReset(id: string, sure = false): Promise<'unsure' | null> {
    const r = store.data.resetting[id]
    if (!r) return null
    const { closed } = r
    const open = await terminalOf(r)
    // It went on meanwhile, so this was about something else.
    if (store.data.resetting[id] !== r || r.closed !== closed) return null
    if (open?.length)
      throw new Error(`The Claude Code window for “${this.get(id)?.label ?? id}” is still open, so it stays locked. Close that window first. If you can’t find it, end ${open.length > 1 ? 'these processes' : 'this process'} in Task Manager, under Details: ${open.map((p) => `${p.name} (PID ${p.pid})`).join(', ')}.`)
    if (!open && !sure) return 'unsure'
    log({ kind: 'info', accountId: id, summary: `Free reset: the user ${closed ? 'allowed another one' : 'said that the terminal is closed'}${open ? '' : ', which Switchboard couldn’t tell'}` })
    if (!closed) {
      this.letGo.get(id)?.()
      return null
    }
    delete store.data.resetting[id]
    this.stalled.delete(id)
    store.save()
    this.step(id, null)
    return null
  }

  /** Wait until the terminal is closed (`shut`), and then until a reading shows what came of the reset. */
  private async follow(id: string, r: Resetting, shut: Promise<void>): Promise<ResetOutcome> {
    const look = async (): Promise<void> => {
      // One that began earlier may have asked before the reset.
      await this.probing.get(id)?.catch(() => {})
      await this.refresh(id).catch(() => {})
    }
    // People leave the window open, and sessions may be waiting.
    let looks = 0
    const timer = setInterval(() => { if (!r.used && ++looks <= 20) void look() }, 30_000)
    let outcome: ResetOutcome = 'unknown'
    const mine = () => store.data.resetting[id] === r
    try {
      await Promise.race([shut, new Promise<void>((done) => this.letGo.set(id, done))])
      clearInterval(timer)
      if (!r.closed) {
        r.closed = Date.now()
        r.copy = copyMark(this.get(id)?.dir ?? '')
        store.flush()
        log({ kind: 'exit', accountId: id, summary: 'The terminal for a free reset was closed' })
      }
      this.step(id, 'checking')
      // For a minute the CLI may still give the usage from before the reset, so only a later one counts
      // (see applyUsage). Until there is one, nobody can start a second reset, also after a restart.
      const known = () => r.used || r.read || !mine()
      // Not by the clock, which may have been put back.
      const began = performance.now()
      for (let tries = 0; ; tries++) {
        if (!known()) await look()
        if (known() || !this.get(id)?.loggedIn || Date.now() - r.closed > CHECK_AT_MOST || performance.now() - began > CHECK_AT_MOST) break
        if (performance.now() - began > STALLED && !this.stalled.has(id)) {
          this.stalled.add(id)
          this.broadcast()
        }
        const copyEnds = Math.min(61_000, (store.data.usage[id]?.fetchedAt ?? 0) + 61_000 - Date.now())
        const next = performance.now() + Math.max(copyEnds, Math.min(5 * 60_000, 5_000 * 2 ** Math.max(0, tries - 3)))
        // A session of the account can bring the news sooner.
        while (performance.now() < next && !known() && this.get(id)?.loggedIn) await new Promise((r) => setTimeout(r, 1000))
      }
      outcome = this.outcome(id, r)
      return outcome
    } finally {
      clearInterval(timer)
      this.letGo.delete(id)
      if (mine()) this.settled(id, r, outcome)
    }
  }

  /** What came of a free reset, by the usage of when it was opened and of now. Only what's certain. */
  private outcome(id: string, r: Resetting): ResetOutcome {
    const acc = this.get(id)
    const now = store.data.usage[id]
    const same = !!acc?.loggedIn && !!now?.available && sameEmail(r.email, acc.email) && sameEmail(r.email, signedInAs(acc.dir))
    const moved = clockMoved(r)
    if (same && r.before?.available && fewerLeft(r.before, now)) return 'used'
    if (!moved && (r.used || (same && r.read && resetUsed(r.before ?? undefined, now)))) return 'used'
    return !moved && same && r.read && noneUsed(r.before, now) ? 'unchanged' : 'unknown'
  }

  private settled(id: string, r: Resetting, outcome: ResetOutcome): void {
    this.stalled.delete(id)
    // In doubt it stays locked, also after a restart.
    if (outcome === 'unknown' && this.get(id)) r.doubt = true
    else delete store.data.resetting[id]
    store.save()
    tidyResets()
    this.step(id, outcome)
    // The same login can be in the list twice. For a minute, Claude Code may still give that one the usage from before.
    for (const a of this.accounts) if (a.id !== id && a.loggedIn && r.email && a.email && sameEmail(a.email, r.email)) setTimeout(() => void this.refresh(a.id).catch(() => {}), COPY_MS)
  }

  private step(id: string, s: ResetStep | null): void {
    if (s && this.get(id)) this.resetStep.set(id, s)
    else this.resetStep.delete(id)
    this.broadcast()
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
    tokens.forget(id)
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
    tokens.remove(id)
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
    // What was read for somebody else says nothing about this one.
    if (!sameEmail(acc.email, info.email)) {
      delete store.data.usage[id]
      tokens.forget(id)
    }
    acc.loggedIn = !!loggedIn
    acc.email = info.email ?? null
    acc.organization = info.organization ?? null
    acc.subscriptionType = info.subscriptionType ?? acc.subscriptionType ?? null
    store.save()
  }

  /** Questions for the usage of each account in the last minutes. */
  private asked = new Map<string, Asked[]>()

  /** Ask a CLI process how much of its account is used. `started`: when it was started, if that was only for this. */
  async readUsage(id: string, proc: ClaudeProcess, timeout: number, started: number | null = null): Promise<void> {
    const now = Date.now()
    const q: Asked = { from: started ?? now, at: now, done: null, fresh: started !== null }
    this.asked.set(id, [...(this.asked.get(id) ?? []).filter((o) => Math.abs(now - (o.done ?? o.at)) < 5 * 60_000), q])
    try {
      const usage = await proc.request('get_usage', { skip_behaviors: true }, timeout)
      q.done = Date.now()
      const its = this.get(id)?.dir
      if (its && copyMark(its) < q.at) q.done += ASKING_MS
      // It may have changed accounts meanwhile.
      if (proc.spec.accountId === id) this.applyUsage(id, usage, q)
    } finally {
      // One that's only slow can still get its answer, and keep a copy.
      if (!proc.alive) q.done ??= Date.now()
    }
  }

  private applyUsage(id: string, raw: any, q: Asked): void {
    const u = normUsage(raw)
    const its = this.get(id)?.dir
    const read = its ? readAt(its, raw, q, this.asked.get(id) ?? []) : null
    if (read) u.fetchedAt = read.at
    // It was asked for before the one that's known, so it's no news. A time that's still to come is from another clock.
    const known = store.data.usage[id]
    if (known?.available && known.fetchedAt > u.fetchedAt && known.fetchedAt <= Date.now()) {
      delete known.error
      return
    }
    // Claude Code can still answer from before the limit was hit. That would look like a reset.
    const limitedAt = this.get(id)?.limitedAt ?? 0
    if (store.data.usage[id] && limitedAt <= Date.now() && u.fetchedAt <= limitedAt && usageScore(u) < 100) return
    // Someone else may have signed in since this one was asked who it is.
    const same = !its || sameEmail(signedInAs(its), this.get(id)?.email)
    const r = store.data.resetting[id]
    // The mark counts first: with a clock that was put back, an old copy can look new.
    if (same && r?.closed && read?.sure && (!read.copy || read.copy !== r.copy) && (read.from >= r.closed || r.closed > Date.now())) r.read = true
    // A lower reading says so only when it's certainly the later one.
    const used = same && (!known || !read || read.from >= known.fetchedAt || known.fetchedAt > Date.now()) && resetUsed(known, u)
    if (used) {
      if (r) r.used = true
      this.resetAt.set(id, Date.now())
      log({ kind: 'info', accountId: id, summary: `A free limit reset was used for "${this.get(id)?.label ?? id}"` })
    }
    store.data.usage[id] = u
    // Somebody else's limits don't belong to it.
    if (same) tokens.reading(id, u, store.data.stats[id] ?? {})
    const acc = this.get(id)
    if (acc) {
      if (u.available) u.notices = readNotices(acc.dir)
      if (u.subscriptionType) acc.subscriptionType = u.subscriptionType
      // A fresh reading under 100% clears an old rate-limit flag.
      if (acc.limitedUntil && u.available && usageScore(u) < 100 && u.fetchedAt > limitedAt) {
        // It's over before its time, however little was given back.
        if (acc.limitedUntil > Date.now()) this.resetAt.set(id, Date.now())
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
    acc.limitedAt = Date.now()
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
    const started = Date.now()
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
        await this.readUsage(id, proc, 45000, started)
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

  /** When an account was last asked because a message was to go out on it. */
  private askedAt = new Map<string, number>()

  /**
   * Look whether accounts are still at their limit: a reset may have been used somewhere else. All at once, and
   * not for longer than `patience`; what comes later still counts. Null when they were all asked just now.
   */
  recheck(ids: string[], patience = 8_000): Promise<unknown> | null {
    const now = Date.now()
    const due = ids.filter((id) => this.probing.has(id) || now - Math.max(store.data.usage[id]?.fetchedAt ?? 0, this.askedAt.get(id) ?? 0) > 30_000)
    if (!due.length) return null
    for (const id of due) this.askedAt.set(id, now)
    const ask = async (id: string) => {
      await this.refresh(id).catch(() => {})
      const read = store.data.usage[id]?.fetchedAt ?? 0
      // It answered from its copy, which may be from before the reset. Once that is too old, it asks Anthropic.
      if (read < now && now - read < COPY_MS) setTimeout(() => void this.refresh(id).catch(() => {}), read + COPY_MS - now)
    }
    return Promise.race([Promise.all(due.map(ask)), new Promise((r) => setTimeout(r, patience))])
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

  /** An account for work Switchboard starts by itself: one with room to spare, so the user's own work comes first. */
  async room(): Promise<{ account: string } | { why: string }> {
    const spare = () => {
      const free = this.accounts.filter((a) => this.usable(a) && !this.blockedUntil(a.id, '') && usageScore(store.data.usage[a.id]) < SPARE)
      return store.data.settings.strategy === 'fill-first' ? free[0] : free.sort((a, b) => usageScore(store.data.usage[a.id]) - usageScore(store.data.usage[b.id]))[0]
    }
    const why = `Waits until an account has used less than ${SPARE}% of its limits.`
    let first = spare()
    if (!first) {
      // The next regular look can be hours away, and there may be room again by now.
      const old = this.accounts.filter((x) => x.enabled && x.loggedIn && Date.now() - (store.data.usage[x.id]?.fetchedAt ?? 0) > 5 * 60_000)
      if (old.length) await Promise.all(old.map((x) => this.refresh(x.id).catch(() => {})))
      first = spare()
    }
    if (!first) return { why }
    // The last reading can be old.
    await this.freshUsage(first.id)
    const acc = spare()
    return acc ? { account: acc.id } : { why }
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

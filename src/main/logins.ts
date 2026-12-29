// Which account a running CLI is signed in to. Each CLI process gets a link of its own to its account's folder.
// When that account reaches its limit, the link is set to the next one: the CLI reads its login again before every
// request, so agents in the middle of something work on there. Only the link changes. No login is read or copied.
// Windows only: macOS keeps logins in the Keychain, under the folder's path.
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, readdirSync, realpathSync, rmdirSync, symlinkSync, unlinkSync, utimesSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { accountsRoot } from './accounts'
import { powershell } from './leftovers'
import { log } from './log'

/**
 * Beside the account folders, so that what's closed to agents there is closed through a link as well (see ours.ts).
 * An account's id is eight characters, so none is ever called this.
 */
const LINK = /^login-[0-9a-f]{12}$/

/** How long the CLI may take to notice that it's another account. Until then its requests can name the old one. */
export const SETTLE = 3000
/** How long to wait for a login that's being renewed. */
const RENEWING = 10_000
/** The first version this was tested with. */
const SINCE = [2, 1, 358]

/** Versions that turned out to go on with the old login. */
const stuck = new Set<string>()
export const staysBehind = (version: string | null): void => { stuck.add(version ?? '') }

export function canFollow(version: string | null): boolean {
  if (process.platform !== 'win32' || stuck.has(version ?? '')) return false
  const at = /(\d+)\.(\d+)\.(\d+)/.exec(version ?? '')?.slice(1).map(Number)
  if (!at) return false
  const i = at.findIndex((n, k) => n !== SINCE[k])
  return i < 0 || at[i] > SINCE[i]
}

const isLink = (p: string): boolean => {
  try {
    return lstatSync(p).isSymbolicLink()
  } catch {
    return false
  }
}

/** Take a link away, never what's behind it: both calls refuse a folder that has something in it. */
function unlink(p: string): void {
  if (dirname(p) !== accountsRoot() || !LINK.test(basename(p)) || !isLink(p)) return
  try {
    rmdirSync(p)
  } catch {
    unlinkSync(p)
  }
}

/**
 * The two links a session can have, always by the same names: Claude Code writes paths through them into the
 * conversation, such as where a long output is, and they have to lead there after a restart as well. Two, because
 * one CLI can still be ending as the next one starts.
 */
const linksOf = (sessionId: string): string[] =>
  [0, 1].map((n) => join(accountsRoot(), `login-${createHash('sha256').update(sessionId).digest('hex').slice(0, 11)}${n}`))

/** Links a CLI reads its login through. */
const inUse = new Set<string>()
/** Links that are being set to another account. */
const pointing = new Map<string, Promise<void>>()
/** How many CLIs each session has. */
const open = new Map<string, number>()

export interface Login {
  /** What the CLI gets as its account's folder. Null: the folder itself. */
  link: string | null
  /** The CLI has ended. */
  over(): void
}

/** Links for a CLI that starts on this account. `follows`: it can change accounts. Otherwise they're only for paths in the conversation. */
export function makeLogin(dir: string, sessionId: string, follows: boolean): Login {
  // Such a link can't lead to a network folder: Windows makes one that nothing can open.
  if (resolve(dir).startsWith('\\\\')) throw new Error('its folder is on the network')
  const links = linksOf(sessionId)
  const count = (by: number): void => {
    const n = (open.get(sessionId) ?? 0) + by
    if (n > 0) open.set(sessionId, n)
    else {
      open.delete(sessionId)
      links.forEach(dropLogin)
    }
  }
  const link = follows ? links.find((l) => !inUse.has(l)) : null
  if (link === undefined) throw new Error('the CLIs before it are still ending')
  count(1)
  try {
    for (const l of links) if (!inUse.has(l) && !leadsTo(l, dir)) {
      unlink(l)
      symlinkSync(dir, l, 'junction')
      // On some drives a link can be made, and leads nowhere.
      if (!leadsTo(l, dir)) throw new Error(`${basename(l)} doesn’t lead to the account’s folder`)
    }
  } catch (e) {
    count(-1)
    throw e
  }
  if (link) inUse.add(link)
  let ended = false
  const end = (): void => {
    if (link) inUse.delete(link)
    count(-1)
  }
  return {
    link,
    over: () => {
      if (ended) return
      ended = true
      // Nobody else gets a link that may still be set to another account.
      const busy = link ? pointing.get(link) : undefined
      if (busy) void busy.then(end, end)
      else end()
    }
  }
}

function dropLogin(link: string): void {
  try {
    unlink(link)
  } catch (e) {
    log({ kind: 'warn', summary: `The link ${basename(link)} is still there and goes at the next start: ${(e as Error).message}` })
  }
}

/**
 * All links there are as Switchboard closes, when every CLI has ended. As it starts, only what a crash left behind
 * a day ago or more: a CLI can outlive the crash, and would make a folder in place of a link that's gone.
 */
export function dropLogins(olderThan = 0): void {
  if (!existsSync(accountsRoot())) return
  for (const name of readdirSync(accountsRoot())) {
    const link = join(accountsRoot(), name)
    if (LINK.test(name) && isLink(link) && Date.now() - lstatSync(link).mtimeMs >= olderThan) dropLogin(link)
  }
}

/** Whether a link leads to this folder. */
export const leadsTo = (link: string, dir: string): boolean => {
  try {
    return isLink(link) && realpathSync.native(link) === realpathSync.native(dir)
  } catch {
    return false
  }
}

/**
 * Write another target into a link. Node can only take it away and make a new one, and in between the CLI makes a
 * folder in its place. If the login began to be renewed in that moment, it's set back before the answer comes.
 */
const POINT = `
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System; using System.ComponentModel; using System.IO; using System.Runtime.InteropServices; using System.Text; using Microsoft.Win32.SafeHandles;
public static class Junction {
  [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern SafeFileHandle CreateFile(string name, uint access, uint share, IntPtr security, uint how, uint flags, IntPtr template);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool DeviceIoControl(SafeFileHandle h, uint code, byte[] data, int size, IntPtr reply, int room, out int got, IntPtr overlapped);
  public static void Set(string link, string target) {
    // Only what is a link already: this call would also turn an empty folder into one.
    if ((File.GetAttributes(link) & FileAttributes.ReparsePoint) == 0) throw new IOException("not a link");
    byte[] to = Encoding.Unicode.GetBytes("\\\\??\\\\" + target), shown = Encoding.Unicode.GetBytes(target);
    var data = new MemoryStream(); var w = new BinaryWriter(data);
    w.Write(0xA0000003u); w.Write((ushort)(8 + to.Length + 2 + shown.Length + 2)); w.Write((ushort)0);
    w.Write((ushort)0); w.Write((ushort)to.Length); w.Write((ushort)(to.Length + 2)); w.Write((ushort)shown.Length);
    w.Write(to); w.Write((ushort)0); w.Write(shown); w.Write((ushort)0);
    // GENERIC_WRITE, shared, OPEN_EXISTING, the link itself and not what's behind it; then FSCTL_SET_REPARSE_POINT.
    using (var h = CreateFile(link, 0x40000000, 7, IntPtr.Zero, 3, 0x02200000, IntPtr.Zero)) {
      int got; byte[] all = data.ToArray();
      if (h.IsInvalid || !DeviceIoControl(h, 0x000900A4, all, all.Length, IntPtr.Zero, 0, out got, IntPtr.Zero)) throw new Win32Exception();
    }
  }
}
'@
[Junction]::Set($env:SB_LINK, $env:SB_TO)
foreach ($name in $env:SB_LOCKS -split ' ') { if (Test-Path -LiteralPath ([IO.Path]::Combine($env:SB_FROM, $name))) { [Junction]::Set($env:SB_LINK, $env:SB_FROM); break } }
`

function point(link: string, from: string, to: string): Promise<void> {
  const [file, args, env] = powershell(POINT, { SB_LINK: link, SB_FROM: resolve(from), SB_TO: resolve(to), SB_LOCKS: LOCKS.join(' ') })
  const set = new Promise<void>((done, failed) => execFile(file, args, { windowsHide: true, timeout: 15_000, env }, (e, _out, err) => (e ? failed(new Error(err.trim().split('\n')[0] || e.message)) : done())))
  pointing.set(link, set)
  const end = (): void => { pointing.delete(link) }
  void set.then(end, end)
  return set
}

/** The CLI has these in the account's folder while it renews the login, and while it writes to the file with it, also for connectors. */
const LOCKS = ['.oauth_refresh.lock', '.storage-write.lock']
const renewing = (dir: string): boolean => LOCKS.some((name) => existsSync(join(dir, name)))

/**
 * Sign a running CLI in to another account. False: it's still on the old one, or on none that can be told, and has
 * to be started again. A login that's being renewed must arrive in its own folder, or that account is signed out.
 */
export async function moveLogin(link: string, from: string, to: string, wanted: () => boolean): Promise<boolean> {
  const end = Date.now() + RENEWING
  try {
    for (;;) {
      while (renewing(from)) {
        if (Date.now() > end) return false
        await new Promise((r) => setTimeout(r, 100))
      }
      if (!wanted() || !leadsTo(link, from) || !existsSync(join(to, '.credentials.json')) || !existsSync(join(to, '.claude.json'))) return false
      // With conversations of its own, the rest of this one would end up where nobody looks for it.
      if (!leadsTo(join(to, 'projects'), join(from, 'projects'))) return false
      await point(link, from, to)
      if (leadsTo(link, to)) break
      if (!leadsTo(link, from)) return false
    }
    // So that the CLI reads there who it is now, and names that account in its requests.
    const now = new Date()
    utimesSync(join(to, '.claude.json'), now, now)
    return leadsTo(link, to)
  } catch (e) {
    log({ kind: 'warn', summary: `Changing the account of a running CLI: ${(e as Error).message}` })
    return false
  }
}

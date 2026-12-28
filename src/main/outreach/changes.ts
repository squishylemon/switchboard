// What happened in a project since the Marketer last wrote about it: commits and version tags. Plain git,
// no Claude: this decides whether there's a reason to start one, and is the short account it gets.
import { execFile } from 'node:child_process'
import { dirname, join } from 'node:path'
import { folderKey } from '../../shared/projects'
import { git, gitFor, isSecret, nothing } from '../officeRepo'
import { dataDir } from '../paths'

export interface Commit { hash: string; at: number; subject: string; body: string; files: string[] }
export interface Release { tag: string; at: number; text: string }

/** "v1.2", "game-1.2.3". Not "v1.2-beta" or a nightly: those aren't told to everybody. */
const VERSION = /^(?:[a-z][\w.]*[-_/@])?v?\d+(?:\.\d+){1,3}$/i
const EARLY = /(^|[^a-z])(nightly|alpha|beta|rc|canary|preview|snapshot)([^a-z]|$)/i
const isRelease = (tag: string): boolean => VERSION.test(tag) && !EARLY.test(tag)
/** "0.4.1" of "v0.4.1" and "lite-v0.4.1": they're the same release. */
export const versionOf = (tag: string): string => (/\d+(?:\.\d+)+$/.exec(tag)?.[0] ?? tag).replace(/(\.0+)+$/, '')
const MOST = 200

export const placeOf = (folder: string, file: string): string => folderKey(join(folder, file))

/** The commit each folder is at. A folder without git, or without a commit, isn't in it. */
export async function headsOf(folders: string[]): Promise<Record<string, string>> {
  const heads: Record<string, string> = {}
  for (const f of folders) {
    const head = (await git(f, folders, ['rev-parse', '--verify', '-q', 'HEAD']))?.trim()
    if (head && /^[0-9a-f]{40,64}$/.test(head)) heads[f] = head
  }
  return heads
}

/** Commits that came to a folder since `from`, newest first. Without it, or when it's gone from git, those after `since`. */
export async function commitsSince(folder: string, folders: string[], from: string | undefined, since: number, began: number): Promise<Commit[]> {
  const log = (range: string[], after: number) => git(folder, folders, ['log', '-n', String(MOST), '--name-only', '--relative', `--since=${Math.floor(after / 1000)}`, '--format=%x1e%H%x1f%ct%x1f%s%x1f%b%x1f', ...range, '--', '.'])
  const out = (from ? await log([`${from}..HEAD`], began) : null) ?? (await log(['HEAD'], since)) ?? ''
  return out.split('\x1e').slice(1).map((x) => {
    const [hash, at, subject, body, files = ''] = x.split('\x1f')
    return { hash, at: Number(at) * 1000, subject, body: body.trim(), files: files.split('\n').map((f) => f.trim()).filter((f) => f && !isSecret(f)) }
  })
}

/** Its version tags, newest first. */
export async function releasesOf(folder: string, folders: string[]): Promise<Release[]> {
  const out = (await git(folder, folders, ['for-each-ref', 'refs/tags', '--sort=-creatordate', '--count=500', '--format=%(refname:strip=2)%1f%(creatordate:unix)%1f%(contents:subject)'])) ?? ''
  return out.split('\n').map((l) => l.split('\x1f')).filter(([tag]) => isRelease(tag)).map(([tag, at, text = '']) => ({ tag, at: Number(at) * 1000, text }))
}

/* ---------- Tags that are only at the remote, such as those a workflow made ---------- */

/** Only over https or ssh. Anything else can be a program or a folder. */
const REMOTE = /^(?:https:\/\/[^\s-]\S*|ssh:\/\/(?:[\w.-]+@)?[a-z\d][\w.-]*(?::\d+)?\/\S+|(?:[\w.-]+@)?[a-z\d][\w.-]+:(?![:/\\])\S+)$/i

/** Where a folder is pushed to, and what git here knows of it: that changes with every push. Null without such a place. */
export async function remoteOf(folder: string, folders: string[]): Promise<{ url: string; pushed: string } | null> {
  const all = (await git(folder, folders, ['remote']))?.split('\n').map((l) => l.trim()).filter((l) => /^\w[\w.-]*$/.test(l)) ?? []
  const name = all.includes('origin') ? 'origin' : all[0]
  const url = name && (await git(folder, folders, ['remote', 'get-url', name]))?.trim()
  if (!url || !REMOTE.test(url)) return null
  return { url, pushed: (await git(folder, folders, ['for-each-ref', `refs/remotes/${name}`, '--format=%(refname) %(objectname)'])) ?? '' }
}

/** Its version tags. It only reads, never asks for a password, and is null when that doesn't work, as without internet. */
export async function tagsAt(url: string, folders: string[]): Promise<string[] | null> {
  const file = gitFor(folders)
  if (!file) return null
  // Not in the project: its git settings can name programs to run.
  const cwd = dataDir()
  const env: NodeJS.ProcessEnv = { ...process.env, GIT_CEILING_DIRECTORIES: dirname(cwd), GIT_ALLOW_PROTOCOL: 'https:ssh', GIT_TERMINAL_PROMPT: '0', GIT_ASKPASS: '', SSH_ASKPASS_REQUIRE: 'never', GCM_INTERACTIVE: 'never' }
  const run = (args: string[]) => new Promise<string | null>((done) => execFile(file, ['--no-pager', '-c', `core.hooksPath=${nothing()}`, '-c', 'credential.interactive=false', ...args], { cwd, windowsHide: true, timeout: 20_000, maxBuffer: 20_000_000, env }, (e, out) => done(e ? null : out)).stdin?.end())
  if (!url.startsWith('https:') && !env.GIT_SSH) env.GIT_SSH_COMMAND = `${env.GIT_SSH_COMMAND || (await run(['config', '--get', 'core.sshCommand']))?.trim() || 'ssh'} -o BatchMode=yes -o ConnectTimeout=10`
  const out = await run(['ls-remote', '--tags', '--refs', '--', url])
  return out === null ? null : [...new Set(out.split('\n').map((l) => l.trim().split('\trefs/tags/')[1]).filter((t) => t && isRelease(t)))]
}

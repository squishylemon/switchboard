// The studio's work, told the way a code host would: its folders, who changed which file, and a
// "commit" for everything a job changed. It's Switchboard's own record of the edits it saw, and of the
// files that surely only one person's command can have changed (see officeTrace.ts; for the others, officeMarks.ts). Git is only asked
// which files there are; nothing here changes a repository.
//
// The window can ask for the text of a file, so what it may see is decided here: files in the folders
// the studio's sessions work in, by their real path, and never ones that hold keys or passwords.
import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs'
import { open, readdir, realpath, stat } from 'node:fs/promises'
import { basename, extname, isAbsolute, join } from 'node:path'
import { folderKey } from '../shared/projects'
import { dayOf, type Award, type Feedback, type Job, type Made, type Portfolio, type Repo, type RepoCommit, type RepoEdit, type RepoFile, type RepoFolder, type RepoText } from '../shared/office'
import { treeKiller } from './leftovers'
import { fileUrl } from './media'
import { gitSettings, onHost, placesIn, realPath } from './officeGuard'
import { hideSecrets } from './officeNet'
import { dataDir, inside, onPath } from './paths'
import type { SavedMark } from './officeMarks'
import type { SavedEdit } from './officeSave'

const KEEP_EDITS = 1500
/** Only the newest edits keep their lines. */
const KEEP_LINES = 200
const LINES = 24
const MAX_FILES = 5000
const MAX_FOLDERS = 8
const MAX_TEXT = 1_000_000

/* ---------- Which files ---------- */

/** Files that are for keys and logins, whatever they end with. */
const SECRET_NAME = new RegExp('^(' + [
  String.raw`\.env([._-].*)?|env\.(local|prod|production|dev|development|staging)|\.?envrc|.+\.env(\.(local|prod|production|dev|development|staging|test))?`,
  String.raw`\.npmrc|\.yarnrc(\.ya?ml)?|\.pypirc|[._]netrc|\.?pgpass(\.conf)?|\.my\.cnf|\.htpasswd|\.git-credentials|\.dockercfg|\.dockerconfigjson|\.s3cfg|\.boto|\.?rclone\.conf|\.terraformrc|terraform\.rc|\.roblosecurity`,
  String.raw`\.?([\w-]+[._-])?credentials(\.tfrc)?|\.credentials\..+|\.?vault[-_]?(token|pass(word)?)|\..*_history|consolehost_history\.txt`,
  String.raw`(?!.*\.([cm]?[jt]sx?|py|go|rs|java|kt|cs|c|h|cpp|rb|lua|luau|swift)$)\.?kube[-_]?config([._-].*)?|.+[._-]kubeconfig(\.ya?ml)?|wp-config([._-].*)?\.php|local\.settings\.json`,
  String.raw`auth\.json|\.claude\.json|appsettings\..+\.json|nuget\.config`,
  String.raw`.*service[-_ ]?account.*\.json|.*client[-_]?secret.*\.json|.*firebase[-_]?admin[-_]?sdk.*\.json`,
  String.raw`(?!.*\.([cm]?[jt]sx?|py|go|rs|java|kt|cs|c|h|cpp|rb|lua|luau|swift)$)(.+[._-])?id_(rsa|dsa|ecdsa|ed25519)([._-].*)?`,
  String.raw`.+\.(pem|key|p12|pfx|jks|jceks|bks|keystore|keytab|ppk|kdbx?|asc|gpg|pgp|p8|agekey|tfstate|tfvars(\.json)?|ovpn|mobileprovision)`
].join('|') + ')$')
/** Notes and data with a name that says so: passwords.txt, prod-api-keys.json, token. Source code (passwordInput.tsx) isn't meant. */
const SECRET_DATA = new RegExp(String.raw`^\.?((.+[._ -])?(my)?(secrets?|passwords?|passwd|passphrases?|credentials?|creds|cookies|(api|access|private|secret|signing|root|ssh|encryption|account)[-_ ]?keys?|(auth|api|access|refresh|bearer|bot|github|gitlab|npm|slack|discord|session)[-_ ]?tokens?)([._ -](prod|production|dev|development|staging|test|local|live|\d+))?|tokens?|keys?)(\.(jsonc?|json5|ya?ml|toml|ini|env|xml|txt|text|cfg|conf|config|properties|csv|plist|md|markdown|rtf|docx?|xlsx?|pdf))?$`)
/** What editors, people and Windows put behind or before the name of a copy. */
const COPY_END = /(~|[._ -]+(bak|bkp?|backup|back|old|orig|original|save|saved|autosave|sw[a-p]|swpx|un|tmp|temp|prev|previous|new|rej|disabled|copy|kopie|dpkg-old|rpmsave)[._-]?\d*| ?\(\d+\)| ?\(copy( \d+)?\)| - (copy|kopie)( ?\(\d+\))?|\.\d[\dt_-]*|#)$/
const COPY_START = /^(copy of |kopie von |backup of |\.?#|~\$)/
const SECRET_DIR = /^(\.ssh|\.gnupg|\.aws|\.azure|\.gcloud|\.kube|\.docker|\.git|\.password-store|secrets?)$/i

/** A name without what makes it a copy: ".env.bak~" and "Copy of .env" are both ".env". */
function original(name: string): string {
  let n = name
  for (let was = ''; was !== n;) {
    was = n
    n = n.replace(COPY_START, '').replace(COPY_END, '') || n
  }
  return n
}

/** Files with keys or passwords in them, and copies of those. An example without values is fine. */
export function isSecret(path: string): boolean {
  const parts = path.toLowerCase().split(/[\\/]/).filter(Boolean)
  // On Windows "file.txt::$DATA", "file." and "file " are the same file by another name.
  if (parts.some((p, i) => (p.includes(':') && !(i === 0 && /^[a-z]:$/.test(p))) || (/[. ]$/.test(p) && !/^\.{1,2}$/.test(p)))) return true
  const name = parts.pop() ?? ''
  if (parts.some((p) => SECRET_DIR.test(p))) return true
  // The short name Windows gives a file ("ENV~1") doesn't say which one it is.
  if (/^[^.]{1,6}~\d+(\.[^.]{0,3})?$/.test(name)) return true
  const [, stem, ext] = /^(.+)(\.\w+)$/.exec(name) ?? []
  const whole = original(name)
  // "credentials - copy.json" is a copy too. Swap files get a dot in front.
  return [name, whole, ...(stem ? [original(stem) + ext] : [])].flatMap((n) => [n, n.replace(/^\./, '')]).some((n) => (SECRET_NAME.test(n) || SECRET_DATA.test(n)) && !/[._-](example|sample|template|dist)$/.test(whole) && !/[._-](example|sample|template)\.(jsonc?|ya?ml|toml|ini|env|txt|php|md)$/.test(whole))
}

/** The real path of a file in one of the folders, or null: links that lead out don't count. */
async function within(path: string, folders: string[]): Promise<{ file: string; folder: string } | null> {
  // Looking at \\host\share would make Windows send credentials there.
  if (onHost(path) || !isAbsolute(path) || path.includes('\0') || path.split(/[\\/]/).includes('..')) return null
  try {
    const file = realPath(path)
    if (file) for (const folder of folders) if (inside(await realpath(folder), file)) return { file, folder }
  } catch {
    /* it isn't there */
  }
  return null
}

/** The outermost of these folders, as far as they're there. */
export function outermost(cwds: string[]): string[] {
  const all = [...new Map(cwds.filter((c) => c && isAbsolute(c) && !/^[\\/]{2}/.test(c)).map((c) => [folderKey(c), c])).entries()]
  return all.filter(([k]) => !all.some(([o]) => o !== k && k.startsWith(o + '/'))).map(([, c]) => c).filter((c) => existsSync(c)).slice(0, MAX_FOLDERS)
}

const slashes = (p: string) => p.replace(/\\/g, '/')
/** A path from its folder. A job's own git worktree is the same project, so it counts as the file it's a copy of. */
const from = (folder: string, path: string) => slashes(path).slice(slashes(folder).replace(/\/$/, '').length + 1).replace(/^\.claude\/worktrees\/[^/]+\//, '')

/** Git's own path, and none in `folders`. */
export const gitFor = (folders: string[]) => onPath([process.platform === 'win32' ? 'git.exe' : 'git'], folders)

/**
 * An empty file, for settings that would name programs to run. As core.hooksPath it means no hooks: git-lfs
 * would create /dev/null or an empty folder and put its own into it.
 */
export function nothing(): string {
  const file = join(dataDir(), 'empty')
  if (!existsSync(file) || statSync(file).size) {
    mkdirSync(dataDir(), { recursive: true })
    writeFileSync(file, '')
  }
  return file
}

/**
 * Ask git something. The folder's own settings can name programs for it to run, so those are off: the
 * file monitor, hooks, a pager, and fetching what a partial clone left out. Filters aren't: whoever asks
 * for something that compares contents has to switch those off (officeTrace.ts). `input` is typed into it.
 */
export async function git(cwd: string, folders: string[], args: string[], input?: string, patience = 15_000): Promise<string | null> {
  const file = gitFor([cwd, ...folders])
  if (!file || gitSettings(cwd) === null) return null
  const safe = ['--no-pager', '-c', 'core.quotepath=off', '-c', 'core.fsmonitor=false', '-c', 'core.bigFileThreshold=50m', '-c', `core.hooksPath=${nothing()}`]
  const env = { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_NO_LAZY_FETCH: '1', GIT_ALLOW_PROTOCOL: 'none', GIT_TERMINAL_PROMPT: '0' }
  return new Promise((done) => {
    const child = execFile(file, [...safe, ...args], { cwd, windowsHide: true, maxBuffer: 20_000_000, env }, (e, out) => { clearTimeout(late); done(e ? null : out) })
    // On Windows git.exe is often only a starter: ending it alone leaves the real one running, for hours in a prepared repository.
    const late = setTimeout(() => {
      if (process.platform !== 'win32' || !child.pid) return void child.kill()
      const [killer, how, its] = treeKiller([child.pid])
      execFile(killer, how, { windowsHide: true, timeout: 20_000, env: its }, () => child.kill())
    }, patience)
    if (input === undefined) return
    child.stdin?.on('error', () => {}) // it ended before it read everything
    child.stdin?.end(input)
  })
}

const SKIP = new Set(['node_modules', '.git', '.hg', '.svn', 'dist', 'build', 'out', 'target', '.venv', 'venv', '__pycache__', '.next', '.cache', '.idea', '.vs', 'Library', 'AppData'])

/** The files of a folder that isn't a repository: not too many, and not too deep. */
export async function walk(root: string): Promise<{ files: string[]; more: boolean }> {
  const files: string[] = []
  let dirs = ['']
  let more = false
  let looked = 0
  for (let depth = 0; dirs.length && depth < 8; depth++) {
    const next: string[] = []
    for (const d of dirs) {
      if (files.length >= MAX_FILES || ++looked > 2000) return { files, more: true }
      const list = await readdir(join(root, d), { withFileTypes: true }).catch(() => [])
      for (const e of list) {
        const p = d ? `${d}/${e.name}` : e.name
        if (e.isDirectory()) { if (!SKIP.has(e.name) && !SECRET_DIR.test(e.name)) next.push(p) }
        else if (e.isFile()) files.push(p)
      }
    }
    dirs = next
  }
  if (dirs.length) more = true
  return { files: files.slice(0, MAX_FILES), more: more || files.length > MAX_FILES }
}

/** Without what's in folders that are links to somewhere else, or to secrets: on Windows, git goes into those. */
export async function staying(root: string, files: string[]): Promise<string[]> {
  const places = await Promise.all(files.map(placesIn(root, isSecret)))
  return files.filter((_, i) => places[i])
}

const trees = new Map<string, { at: number; tree: Promise<{ git: boolean; files: string[]; more: boolean }> }>()

/** The files of a folder, asked again after a few seconds at the earliest. */
function treeOf(folder: string, folders: string[]): Promise<{ git: boolean; files: string[]; more: boolean }> {
  const known = trees.get(folder)
  if (known && Date.now() - known.at < 4000) return known.tree
  const tree = (async () => {
    const out = await git(folder, folders, ['ls-files', '-z', '--cached', '--others', '--exclude-standard'])
    if (out === null) return { git: false, ...(await walk(folder)) }
    const gone = new Set((await git(folder, folders, ['ls-files', '-z', '--deleted']))?.split('\0'))
    const files = [...new Set(out.split('\0'))].filter((f) => f && !gone.has(f))
    return { git: true, files: await staying(folder, files.slice(0, MAX_FILES)), more: files.length > MAX_FILES }
  })()
  trees.set(folder, { at: Date.now(), tree })
  if (trees.size > 40) trees.delete(trees.keys().next().value!)
  return tree
}

/* ---------- The record ---------- */

/** The real path of a file that was just edited: a link or a short name can lead to one with keys. */
function realOf(path: string): string {
  return realPath(path) || path
}

/** Lines of a change ("+text") without the keys in them. */
function safeLines(lines: string[]): string[] {
  const text = hideSecrets(lines.map((l) => l.slice(1)).join('\n')).split('\n')
  return lines.map((l, i) => l.slice(0, 1) + text[i])
}

/** Write down an edit. When there are too many, the older ones of a job to a file become one. Says which had to go. */
export function record(edits: SavedEdit[], e: SavedEdit, lines: string[]): SavedEdit[] {
  edits.push(isSecret(e.path) || isSecret(realOf(e.path)) ? e : { ...e, lines: [...safeLines(lines).slice(0, LINES).map((l) => (l.length > 160 ? l.slice(0, 159) + '…' : l)), ...(lines.length > LINES ? [` … ${lines.length - LINES} more`] : [])] })
  const old = edits[edits.length - 1 - KEEP_LINES]
  if (old) delete old.lines
  if (edits.length <= KEEP_EDITS) return []
  const half = KEEP_EDITS / 2
  const merged = new Map<string, SavedEdit>()
  for (const x of edits.slice(0, half)) {
    const key = `${x.commit}\n${x.path}`
    const m = merged.get(key)
    if (m) Object.assign(m, { at: x.at, added: m.added + x.added, removed: m.removed + x.removed })
    else merged.set(key, { ...x })
  }
  edits.splice(0, half, ...merged.values())
  return edits.splice(0, Math.max(0, edits.length - KEEP_EDITS))
}

type Placed<T = SavedEdit> = T & { folder: string; rel: string }

function placed<T extends { path: string }>(edits: T[], folders: string[]): Placed<T>[] {
  const keys = folders.map((f) => [f, folderKey(f) + '/'] as const)
  return edits.flatMap((e) => {
    const k = folderKey(e.path)
    const f = keys.find(([, key]) => k.startsWith(key))
    return f ? [{ ...e, folder: f[0], rel: from(f[0], e.path) }] : []
  })
}

export async function repoOf(all: SavedEdit[], marks: SavedMark[], folders: string[], running: (commit: string) => boolean): Promise<Repo> {
  const edits = placed(all, folders)
  const known = placed(marks, folders)
  const list: RepoFolder[] = []
  for (const folder of folders) {
    const tree = await treeOf(folder, folders)
    const files = new Map<string, RepoFile>()
    for (const p of tree.files) if (!isSecret(p)) files.set(folderKey(p), { path: p, by: [] })
    // Case doesn't matter on Windows, so the same file can be written in two ways.
    const same = new Map([...files.keys()].map((k) => [k.toLowerCase(), k]))
    for (const e of edits) {
      if (e.folder !== folder || isSecret(e.rel)) continue
      const key = same.get(e.rel.toLowerCase()) ?? e.rel
      let f = files.get(key)
      if (!f) {
        files.set(key, (f = { path: e.rel, by: [], ...(realPath(join(folder, e.rel)) ? {} : { gone: true as const }) }))
        same.set(e.rel.toLowerCase(), key)
      }
      const who = f.by.find((b) => b.who === e.who)
      if (who) Object.assign(who, { edits: who.edits + 1, added: who.added + e.added, removed: who.removed + e.removed, at: Math.max(who.at, e.at), name: e.name })
      else f.by.push({ who: e.who, name: e.name, edits: 1, added: e.added, removed: e.removed, at: e.at })
    }
    for (const m of known) {
      if (m.folder !== folder || isSecret(m.rel)) continue
      const key = same.get(m.rel.toLowerCase()) ?? m.rel
      let f = files.get(key)
      if (!f) {
        // What isn't in a whole list is gone, or git leaves it out on purpose. Of very many files at once, those that are gone don't matter.
        const there = realPath(join(folder, m.rel))
        if (there ? !tree.more : m.kind === 'sure' && !m.edits) continue
        files.set(key, (f = { path: m.rel, by: [], ...(there ? {} : { gone: true as const }) }))
        same.set(m.rel.toLowerCase(), key)
      }
      if (m.kind !== 'sure') { if (!f.loose || m.at > f.loose.at) f.loose = { at: m.at, kind: m.kind, who: m.who } }
      else {
        const [p] = m.who
        const who = f.by.find((b) => b.who === p.who)
        if (who) Object.assign(who, { at: Math.max(who.at, m.at), edits: who.edits + (m.edits ?? 0), added: who.added + (m.added ?? 0), removed: who.removed + (m.removed ?? 0) })
        else f.by.push({ ...p, edits: m.edits ?? 0, added: m.added ?? 0, removed: m.removed ?? 0, at: m.at })
      }
    }
    for (const f of files.values()) f.by.sort((a, b) => b.at - a.at)
    list.push({ path: slashes(folder), name: basename(folder) || folder, git: tree.git, files: [...files.values()].sort((a, b) => (a.path < b.path ? -1 : 1)), more: tree.more })
  }
  const commits = new Map<string, RepoCommit>()
  const people = new Map<string, Repo['people'][number] & { paths: Set<string>; done: Set<string> }>()
  const days: Repo['days'] = {}
  for (const e of edits) {
    if (isSecret(e.rel)) continue
    let c = commits.get(e.commit)
    if (!c) commits.set(e.commit, (c = { id: e.commit, who: e.who, name: e.name, title: e.title, at: e.at, open: running(e.commit), added: 0, removed: 0, files: [] }))
    c.at = Math.max(c.at, e.at)
    c.added += e.added
    c.removed += e.removed
    const folder = slashes(e.folder)
    const f = c.files.find((x) => x.folder === folder && x.path === e.rel)
    if (f) { f.added += e.added; f.removed += e.removed } else c.files.push({ folder, path: e.rel, added: e.added, removed: e.removed })
    let p = people.get(e.who)
    if (!p) people.set(e.who, (p = { who: e.who, name: e.name, commits: 0, edits: 0, files: 0, added: 0, removed: 0, paths: new Set(), done: new Set() }))
    Object.assign(p, { name: e.name, edits: p.edits + 1, added: p.added + e.added, removed: p.removed + e.removed })
    p.paths.add(`${folder}/${e.rel}`)
    p.done.add(e.commit)
    const d = (days[dayOf(e.at)] ??= { edits: 0, added: 0, removed: 0, by: {} })
    d.edits++
    d.added += e.added
    d.removed += e.removed
    d.by[e.who] = (d.by[e.who] ?? 0) + 1
  }
  return {
    folders: list, days,
    commits: [...commits.values()].sort((a, b) => b.at - a.at),
    people: [...people.values()].map(({ paths, done, ...p }) => ({ ...p, files: paths.size, commits: done.size })).sort((a, b) => b.added + b.removed - a.added - a.removed)
  }
}

/** The last edits of one file, newest first. */
function editsOf(all: SavedEdit[], folders: string[], folder: string, path: string): RepoEdit[] {
  const rel = path.toLowerCase()
  return placed(all, folders).filter((e) => e.folder === folder && e.rel.toLowerCase() === rel).slice(-30).reverse().map(({ path: _p, title: _t, folder: _f, rel: _r, ...e }) => e)
}

export async function textOf(path: unknown, all: SavedEdit[], marks: SavedMark[], folders: string[]): Promise<RepoText> {
  const at = typeof path === 'string' ? await within(path, folders) : null
  if (typeof path !== 'string' || !at) {
    // A file that's gone still has its record. Nothing is read, so its written path is enough.
    const [e] = typeof path === 'string' && !isSecret(path) ? placed([{ path }], folders) : []
    const edits = e && !realPath(e.path) ? editsOf(all, folders, e.folder, e.rel) : []
    if (!e || realPath(e.path) || (!edits.length && !placed(marks, folders).some((m) => m.folder === e.folder && m.rel.toLowerCase() === e.rel.toLowerCase()))) throw new Error('That file isn’t in one of the studio’s folders any more.')
    return { path: slashes(e.path), size: 0, text: null, why: 'This file isn’t in the folder now. What the team changed in it is still on record.', edits }
  }
  // By either name: a harmless link can lead to a file with keys.
  if (isSecret(path) || isSecret(at.file)) throw new Error('That file can hold keys or passwords, so it isn’t shown.')
  const edits = editsOf(all, folders, at.folder, from(at.folder, path))
  const fh = await open(at.file, 'r')
  try {
    const st = await fh.stat()
    const no = (why: string): RepoText => ({ path: slashes(path), size: st.size, text: null, why, edits })
    if (!st.isFile()) throw new Error('That isn’t a file.')
    if (st.size > MAX_TEXT) return no('This file is too big to show.')
    const data = Buffer.alloc(st.size)
    const { bytesRead } = await fh.read(data, 0, st.size, 0)
    const body = data.subarray(0, bytesRead)
    if (body.subarray(0, 8000).includes(0)) return no('This isn’t a text file.')
    return { path: slashes(path), size: st.size, text: hideSecrets(body.toString('utf8')), why: null, edits }
  } finally {
    await fh.close()
  }
}

/* ---------- One person's work ---------- */

const LANGUAGES: Record<string, string> = {
  ts: 'TypeScript', tsx: 'TypeScript', mts: 'TypeScript', cts: 'TypeScript', js: 'JavaScript', jsx: 'JavaScript', mjs: 'JavaScript', cjs: 'JavaScript', lua: 'Lua', luau: 'Luau', py: 'Python', rs: 'Rust', go: 'Go', java: 'Java', kt: 'Kotlin', swift: 'Swift', cs: 'C#',
  c: 'C', h: 'C', cpp: 'C++', cc: 'C++', hpp: 'C++', rb: 'Ruby', php: 'PHP', dart: 'Dart', gd: 'GDScript', ex: 'Elixir', hs: 'Haskell', zig: 'Zig', r: 'R', sql: 'SQL', html: 'HTML', css: 'CSS', scss: 'CSS', less: 'CSS', vue: 'Vue', svelte: 'Svelte', astro: 'Astro',
  md: 'Markdown', mdx: 'Markdown', txt: 'Text', json: 'JSON', yml: 'YAML', yaml: 'YAML', toml: 'TOML', xml: 'XML', svg: 'SVG', sh: 'Shell', bash: 'Shell', ps1: 'PowerShell', bat: 'Batch', glsl: 'Shaders', hlsl: 'Shaders', shader: 'Shaders', wgsl: 'Shaders', ino: 'Arduino', asm: 'Assembly', s: 'Assembly', ipynb: 'Notebooks'
}
const languageOf = (path: string): string => {
  const ext = extname(path).slice(1).toLowerCase()
  return Object.hasOwn(LANGUAGES, ext) ? LANGUAGES[ext] : ext ? ext.toUpperCase().slice(0, 12) : 'Other'
}

/** Pictures or models that are still there, in the studio's folders, newest first. */
async function made(jobs: Job[], which: 'images' | 'models', folders: string[]): Promise<Made[]> {
  const out = new Map<string, Made>()
  for (const j of [...jobs].reverse()) for (const path of [...j[which]].reverse()) {
    if (out.size >= 60) break
    const at = await within(path, folders)
    if (!at || out.has(at.file) || isSecret(at.file)) continue
    const src = fileUrl(at.file)
    if (src) out.set(at.file, { src, name: basename(path), path: slashes(path), jobId: j.id, job: j.title, at: (await stat(at.file)).mtimeMs })
  }
  return [...out.values()]
}

/** `person`: their record, a worker's or Claude's. */
export async function portfolioOf(who: string, person: { jobs: number; failed?: number; tokens: number; workMs?: number; awards?: Award[]; won?: number; feedback: Feedback[] }, all: Job[], edits: SavedEdit[], folders: string[]): Promise<Portfolio> {
  const jobs = all.filter((j) => j.worker === who)
  const done = jobs.filter((j) => j.status === 'done')
  const mine = edits.filter((e) => e.who === who && !isSecret(e.path))
  const days: Portfolio['days'] = {}
  const day = (t: number) => (days[dayOf(t)] ??= { jobs: 0, edits: 0, added: 0, removed: 0 })
  for (const j of done) day(j.endedAt ?? j.startedAt).jobs++
  const languages = new Map<string, Portfolio['languages'][number]>()
  for (const e of mine) {
    const d = day(e.at)
    d.edits++
    d.added += e.added
    d.removed += e.removed
    const name = languageOf(e.path)
    let l = languages.get(name)
    if (!l) languages.set(name, (l = { name, files: [], added: 0, removed: 0 }))
    l.added += e.added
    l.removed += e.removed
    const path = slashes(e.path)
    const f = l.files.find((x) => x.path === path)
    if (f) Object.assign(f, { added: f.added + e.added, removed: f.removed + e.removed, edits: f.edits + 1 })
    else l.files.push({ path, added: e.added, removed: e.removed, edits: 1 })
  }
  const lines = (x: { added: number; removed: number }) => x.added + x.removed
  const praise = person.feedback.filter((f) => f.kind === 'applause')
  return {
    who,
    jobs: [...done].reverse().map((j) => ({ ...j, brief: '', report: j.report.length > 400 ? j.report.slice(0, 399) + '…' : j.report })),
    languages: [...languages.values()].map((l) => ({ ...l, files: l.files.sort((a, b) => lines(b) - lines(a)) })).sort((a, b) => lines(b) - lines(a)),
    totals: {
      jobs: person.jobs, failed: person.failed ?? 0, files: [...languages.values()].reduce((n, l) => n + l.files.length, 0), added: mine.reduce((n, e) => n + e.added, 0), removed: mine.reduce((n, e) => n + e.removed, 0),
      tokens: person.tokens, workMs: person.workMs ?? 0, applause: praise.length, awards: person.won ?? 0
    },
    quotes: praise.filter((f) => f.text).map((f) => ({ text: f.text, job: f.job, at: f.at })).reverse(),
    images: await made(jobs, 'images', folders), models: await made(jobs, 'models', folders),
    awards: person.awards ?? [], days
  }
}

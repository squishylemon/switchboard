// The copy of a project that a session for a report works in: a clone in Switchboard's own folder that
// shares nothing with the user's repository, how it differs from their branch, and how that gets in.
//
// What's in the copy was written by a session that read a stranger's text, its .git too. So nothing
// here asks the copy's own git: the user's reads the files in it, without hooks, a file monitor or
// filters, and with the .gitattributes of the first commit instead of the ones in the copy.
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { copyFile, mkdir, readdir, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import type { ReportDiff, ReportFile } from '../../shared/outreach'
import { UNSEEN } from '../../shared/unseen'
import { gitFor, isSecret, nothing } from '../officeRepo'
import { copiesDir } from '../outside'
import { hasSecret } from './text'

export interface Tree {
  /** The user's repository: the folder with their files. */
  repo: string
  dir: string
  /** The project's folder in the copy: it can be a part of the repository. */
  cwd: string
  base: string
  /** What was in the copy's .git to begin with (see gitPrint). Missing in one from when copies were worktrees. */
  print?: string
}

/** There can't be a copy; the message says why, for the user. */
export class NoTree extends Error {}

const KEPT = 'refs/switchboard/'
const KEEP_MS = 30 * 24 * 3600_000
/** More than that isn't something to look through in a window. */
const MOST_FILES = 300
const MOST_BYTES = 2_000_000

/** For an error, which is shown as it is: names in the copy can have characters nobody sees. The page makes `why` and `note` visible itself. */
export const seen = (text: string): string => text.replace(UNSEEN, '�')

class GitError extends Error {
  constructor(readonly code: number | string, readonly out: string, readonly said: string) {
    super(seen(said.split('\n').map((l) => l.replace(/^(fatal|error|warning|hint): /, '').trim()).find(Boolean) ?? `Git ended with ${code}.`))
  }
}

const safe = (): string[] => ['--no-pager', '--literal-pathspecs', ...['core.quotepath=off', 'core.fsmonitor=false', `core.hooksPath=${nothing()}`, 'core.longpaths=true', 'core.safecrlf=false', `core.attributesFile=${nothing()}`, 'gc.auto=0', 'maintenance.auto=false'].flatMap((c) => ['-c', c])]

function git(cwd: string, args: string[], o: { env?: Record<string, string>; input?: string; max?: number; timeout?: number } = {}): Promise<string> {
  const file = gitFor([cwd])
  if (!file) return Promise.reject(new NoTree('Git isn’t installed. Claude works on reports in a copy of the project, and git makes that copy.'))
  // Without the user's GIT_DIR and the like, which would mean another repository.
  const own = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)))
  const env = { ...own, GIT_OPTIONAL_LOCKS: '0', GIT_NO_LAZY_FETCH: '1', GIT_ALLOW_PROTOCOL: 'none', GIT_TERMINAL_PROMPT: '0', GIT_LFS_SKIP_SMUDGE: '1', LC_ALL: 'C', ...o.env }
  return new Promise((done, failed) => {
    const p = execFile(file, [...safe(), ...args], { cwd, windowsHide: true, timeout: o.timeout ?? 120_000, maxBuffer: o.max ?? 20_000_000, env }, (e, out, err) => (e ? failed(new GitError(e.code ?? 'a signal', out, err)) : done(out)))
    p.stdin?.on('error', () => {})
    p.stdin?.end(o.input ?? '')
  })
}

/** For every command that compares: settings can leave a repository inside this one out, even when it changed. */
const MODULES = '--ignore-submodules=none'

const line = async (cwd: string, args: string[], o = {}): Promise<string> => (await git(cwd, args, o)).trim()
const parts = (out: string): string[] => out.split('\0').filter(Boolean)
const list = (a: string[]): string => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : (a[0] ?? ''))

/**
 * Settings that turn every filter off, as git-lfs and git-crypt are. A filter is a program, and what goes
 * through one isn't what the user would see.
 */
async function noFilters(repo: string): Promise<Record<string, string>> {
  const names = new Set(parts(await git(repo, ['config', '--null', '--name-only', '--get-regexp', '^filter\\.']).catch(() => '')).map((k) => k.slice(0, k.lastIndexOf('.'))))
  const all = [...names].flatMap((n) => [[`${n}.clean`, ''], [`${n}.smudge`, ''], [`${n}.process`, ''], [`${n}.required`, 'false']])
  return Object.fromEntries([['GIT_CONFIG_COUNT', String(all.length)], ...all.flatMap(([k, v], i) => [[`GIT_CONFIG_KEY_${i}`, k], [`GIT_CONFIG_VALUE_${i}`, v]])])
}

/* ---------- Making the copy ---------- */

/** The first of the project's folders that git knows. */
async function find(folders: string[]): Promise<{ repo: string; prefix: string; base: string }> {
  let why = 'The project has no folder, or it isn’t there any more.'
  for (const folder of folders.filter((f) => existsSync(f))) {
    let repo: string
    let prefix: string
    try {
      repo = await line(folder, ['rev-parse', '--show-toplevel'])
      prefix = await line(folder, ['rev-parse', '--show-prefix'])
      if (!repo) throw new Error()
    } catch (e) {
      if (e instanceof NoTree) throw e
      why = e instanceof GitError && /dubious ownership/.test(e.said) ? 'The project’s git repository belongs to another user of this computer, so git doesn’t open it.' : 'The project isn’t a git repository. Claude works on reports in a copy that git makes, so that your files stay as they are.'
      continue
    }
    // Older ones would take the .gitattributes in the copy.
    if (!(await git(repo, ['--attr-source=HEAD', 'version']).catch(() => ''))) throw new NoTree('Your git is too old for this. Claude works on reports in a copy that needs git 2.41 or newer.')
    try {
      return { repo, prefix, base: await line(folder, ['rev-parse', '--verify', '--quiet', 'HEAD^{commit}']) }
    } catch {
      why = 'The project’s git repository has no commit yet. Claude works on reports in a copy of the last commit.'
    }
  }
  throw new NoTree(why)
}

/** What the copy doesn't have, in a sentence. */
async function lacks(repo: string, base: string): Promise<string> {
  const ignored = parts(await git(repo, ['ls-files', '--others', '--ignored', '--exclude-standard', '--directory', '-z']).catch(() => '')).map((p) => p.replace(/\/$/, ''))
  const changed = await git(repo, ['status', '--porcelain', MODULES, '-z']).catch(() => '')
  // The ones a build is most likely to miss come first.
  const rank = (p: string) => (isSecret(p) ? 0 : /(^|\/)(node_modules|\.?venv|vendor|packages|target|Library)$/.test(p) ? 1 : 2)
  const names = ignored.sort((a, b) => rank(a) - rank(b) || a.split('/').length - b.split('/').length)
  const named = names.slice(0, 3).map((n) => (n.length > 60 ? '…' + n.slice(-59) : n))
  const missing = [
    ...(names.length ? [`${list([...named, ...(names.length > 3 ? [`${names.length - 3} more`] : [])])}, which git ignores`] : []),
    ...(changed ? ['your changes that aren’t committed yet'] : [])
  ]
  const marks = parts(await git(repo, ['ls-tree', '-r', '-z', '--name-only', base])).filter((p) => /(^|\/)\.gitattributes$/.test(p)).slice(0, 50)
  const filtered = (await Promise.all(marks.map((p) => git(repo, ['cat-file', 'blob', `${base}:${p}`]).catch(() => '')))).some((x) => /^[^#\n]*\sfilter=/m.test(x))
  const raw = filtered ? ' Files that git keeps elsewhere or encrypted (Git LFS, git-crypt) are in it only the way git stores them.' : ''
  return missing.length ? `The copy only has what’s committed. Not in it: ${missing.join('; and ')}. The project may not build or start there without them.${raw}` : `The copy only has what’s committed. Installed packages and files that git ignores, like .env, aren’t in it, so the project may not build there.${raw}`
}

/**
 * A copy of the last commit, with the history behind it. Nothing else gets into it: what git ignores, like
 * .env, stays where it is, and so do other branches, stashes, remotes and settings.
 */
export async function makeTree(folders: string[], id: string): Promise<{ tree: Tree; notice: string }> {
  const { repo, prefix, base } = await find(folders)
  await mkdir(copiesDir(), { recursive: true })
  const short = join(copiesDir(), id.slice(0, 8))
  const dir = existsSync(short) ? join(copiesDir(), id) : short
  await clear(dir)
  const long = { timeout: 10 * 60_000 }
  try {
    // By hand instead of "git clone", which would leave the way to the user's repository in there.
    await git(repo, ['init', '--quiet', '--template=', `--object-format=${await line(repo, ['rev-parse', '--show-object-format'])}`, dir])
    // Line endings and links have to come out as they do for the user, or every file would look changed.
    for (const k of ['core.autocrlf', 'core.eol', 'core.symlinks', 'core.ignorecase', 'core.filemode']) {
      const v = await line(repo, ['config', '--get', k]).catch(() => '')
      if (v) await git(dir, ['config', k, v])
    }
    const marks = await line(repo, ['rev-parse', '--path-format=absolute', '--git-path', 'info/attributes'])
    if (existsSync(marks)) {
      await mkdir(join(dir, '.git/info'), { recursive: true })
      await copyFile(marks, join(dir, '.git/info/attributes'))
    }
    // Through git's own protocol, so that each object is a copy and not a link to the user's.
    const fetch = (how: string[]) => git(dir, ['-c', 'protocol.version=2', 'fetch', '--quiet', '--no-tags', '--no-write-fetch-head', '--no-recurse-submodules', '--update-shallow', ...how, repo, base], { ...long, env: { GIT_ALLOW_PROTOCOL: 'file' } })
    // Older commits can be missing in the user's repository, too.
    await fetch([]).catch(() => fetch(['--depth=1']))
    await git(dir, ['checkout', '--quiet', '--detach', base], { ...long, env: await noFilters(repo) })
  } catch (e) {
    await clear(dir)
    if (await line(repo, ['config', '--get-regexp', '^(extensions|remote\\..*)\\.(partialclone|promisor)$']).catch(() => '')) throw new NoTree('The project’s git repository doesn’t have all of its files, because it was cloned without them (a partial clone). The copy is made without the internet, so it needs a full clone.')
    throw new NoTree(`Git couldn’t make a copy of the project: ${(e as Error).message}`)
  }
  const cwd = prefix ? join(dir, prefix) : dir
  // The project's folder isn't in the last commit yet.
  if (!existsSync(cwd)) {
    await clear(dir)
    throw new NoTree('The project’s folder isn’t committed to its git repository yet. Claude works on reports in a copy of the last commit.')
  }
  return { tree: { repo, dir, cwd, base, print: await gitPrint(dir) }, notice: await lacks(repo, base) }
}

/** Git would follow links that lead out of the folder on Windows; Node only removes the link. */
const clear = (dir: string): Promise<void> => rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 })

/** Delete the copy. What was changed in it has to be somewhere else by now (`keep`, `merge`). */
export async function removeTree(t: Tree): Promise<void> {
  await clear(t.dir)
  if (!t.print) await git(t.repo, ['worktree', 'remove', '--force', '--force', t.dir]).catch(() => {})
}

/** What git changes in its folder all the time, and what can't make it run anything. */
const MOVES = /^(index|HEAD|ORIG_HEAD|FETCH_HEAD|COMMIT_EDITMSG|packed-refs|info\/refs|(refs|logs|objects\/([\da-f]{2}|pack|info\/(packs|commit-graphs?)))(\/.*)?)$/

/** A fingerprint of the rest: settings, hooks, and where it says that other repositories are. */
async function gitPrint(dir: string): Promise<string> {
  const hash = createHash('sha256')
  const look = async (at: string): Promise<void> => {
    for (const e of (await readdir(join(dir, '.git', at), { withFileTypes: true })).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const p = at ? `${at}/${e.name}` : e.name
      if (MOVES.test(p)) {
        // Even a branch has to be a plain file: a link leads somewhere else.
        if (e.isSymbolicLink()) hash.update(`link ${p}\0`)
      } else if (e.isDirectory()) await look(p)
      else hash.update(`${p}\0${e.isFile() ? createHash('sha256').update(await readFile(join(dir, '.git', p))).digest('hex') : 'link'}\0`)
    }
  }
  await look('')
  return hash.digest('hex')
}

/** Another place in the copy that git would take settings from: a repository in it, with a .git or without. */
async function another(dir: string): Promise<string | null> {
  const dirs = ['']
  for (let at = dirs.pop(); at !== undefined; at = dirs.pop()) {
    const all = await readdir(join(dir, at), { withFileTypes: true })
    const names = new Set(all.map((e) => e.name.toLowerCase()))
    if (at && (names.has('.git') || (names.has('head') && (names.has('commondir') || (names.has('config') && names.has('objects')))))) return at
    for (const e of all) if (e.isDirectory() && (at || e.name.toLowerCase() !== '.git')) dirs.push(at ? `${at}/${e.name}` : e.name)
  }
  return null
}

/** Throws when opening the copy in an editor isn't safe: editors ask git at once, and git runs what its settings say. */
export async function untouched(t: Tree): Promise<void> {
  if (!existsSync(t.dir)) throw new Error('The copy of the project is gone.')
  if (!t.print || (await gitPrint(t.dir).catch(() => '')) !== t.print) throw new Error('Git’s settings in the copy aren’t what they were. They can name programs that run as soon as an editor opens the folder, so don’t open it. You can still copy the changes.')
  const other = await another(t.dir)
  if (other) throw new Error(`There’s another git repository in the copy, in ${other}. Its settings can name programs that run as soon as an editor opens the folder, so don’t open it. You can still copy the changes.`)
}

/* ---------- What changed ---------- */

/** Everything in the copy as it is now, whatever the session did with git there. */
async function snapshot(t: Tree): Promise<string> {
  if (!existsSync(t.dir)) throw new Error('The copy of the project is gone.')
  const index = `${t.dir}.index`
  const env = { GIT_INDEX_FILE: index, ...(await noFilters(t.repo)) }
  const mine = await line(t.repo, ['rev-parse', '--absolute-git-dir'])
  const at = [`--git-dir=${mine}`, `--work-tree=${t.dir}`, `--attr-source=${t.base}`, ...['core.sparseCheckout=false', 'index.sparse=false', 'core.splitIndex=false', 'core.untrackedCache=false'].flatMap((c) => ['-c', c])]
  try {
    // The user's git with a new index: in the copy's own, files can be marked so that git doesn't look at them.
    await git(t.dir, [...at, 'read-tree', t.base], { env })
    await git(t.dir, [...at, 'add', '-A', '--', '.'], { env, timeout: 5 * 60_000 })
    // A .gitmodules can make git leave a repository inside this one out here as well, unless it's named.
    const modules = parts(await git(t.dir, [...at, 'ls-files', '--stage', '-z'], { env })).filter((e) => e.startsWith('160000 ')).map((e) => e.slice(e.indexOf('\t') + 1))
    if (modules.length) await git(t.dir, [...at, 'add', '--force', '--pathspec-from-file=-', '--pathspec-file-nul'], { env, input: modules.join('\0') })
    return await line(t.dir, [...at, 'write-tree'], { env })
  } catch (e) {
    throw new Error(`Git couldn’t read everything in the copy: ${(e as Error).message}. Close any program that has files from it open, then try again.`)
  } finally {
    await rm(index, { force: true })
    await rm(`${index}.lock`, { force: true })
  }
}

const treeOf = (repo: string, commit: string): Promise<string> => line(repo, ['rev-parse', '--verify', `${commit}^{tree}`])

/** As the user, or as Switchboard for one that only keeps something. */
async function commit(repo: string, tree: string, parent: string, message: string, own: boolean): Promise<string> {
  const who = own ? {} : { GIT_AUTHOR_NAME: 'Switchboard', GIT_AUTHOR_EMAIL: 'switchboard@localhost', GIT_COMMITTER_NAME: 'Switchboard', GIT_COMMITTER_EMAIL: 'switchboard@localhost' }
  try {
    return await line(repo, ['commit-tree', tree, '-p', parent], { env: who, input: message })
  } catch (e) {
    if (e instanceof GitError && /tell me who you are|unable to auto-detect|empty ident/i.test(e.said)) throw new Error('Git doesn’t know your name and e-mail address yet. Set user.name and user.email, then merge again.')
    throw e
  }
}

/** Where it would go, and what that would make of the user's branch. */
interface Plan {
  tree: string
  into: string | null
  head: string
  /** The branch's files with the changes in them. Null: `why` says why not. */
  result: string | null
  why: string | null
  conflicts: string[]
}

async function plan(t: Tree): Promise<Plan> {
  const tree = await snapshot(t)
  const head = await line(t.repo, ['rev-parse', '--verify', 'HEAD^{commit}'])
  const into = (await line(t.repo, ['symbolic-ref', '--quiet', '--short', 'HEAD']).catch(() => '')) || null
  const no = (why: string, conflicts: string[] = []): Plan => ({ tree, into, head, result: null, why, conflicts })
  if (tree === (await treeOf(t.repo, t.base))) return no('Nothing changed in the copy. Read in the session what Claude found, then drop the report.')
  if (!into) return no('No branch is checked out in the project, so there’s nothing to merge into. Check one out first.')
  let result = tree
  if (head !== t.base) {
    const mine = await commit(t.repo, tree, t.base, 'Changes for a report', false)
    try {
      result = parts(await git(t.repo, ['merge-tree', '--write-tree', '--name-only', '--no-messages', '-z', head, mine]))[0]
    } catch (e) {
      if (!(e instanceof GitError) || e.code !== 1) return no('Git couldn’t check whether the changes fit your newer commits. Older versions of git can’t do that, so an update may help.')
      return no(`${into} has changed in the same places since, so this can’t be merged here. Copy the changes over yourself, or drop them: git keeps them for 30 days.`, [...new Set(parts(e.out).slice(1))])
    }
  }
  if (result === (await treeOf(t.repo, head))) return no(`All of this is in ${into} already. You can drop the report.`)
  const touched = new Set(parts(await git(t.repo, ['diff-tree', '-r', '--no-renames', MODULES, '--name-only', '-z', head, result])))
  const dirty = await git(t.repo, ['status', '--porcelain', '--no-renames', MODULES, '--untracked-files=all', '-z'])
  const own = parts(dirty).map((e) => e.slice(3)).filter((p) => touched.has(p))
  if (own.length) return no(`This changes ${own.length === 1 ? 'a file' : 'files'} that you’ve changed too. Commit your changes or put them aside first.`, own)
  return { tree, into, head, result, why: null, conflicts: [] }
}

const stampOf = (t: Tree, p: Plan): string => createHash('sha256').update(JSON.stringify([p.tree, t.base, p.head, p.into, p.result])).digest('hex')

const hides = (s: string): boolean => s.search(UNSEEN) >= 0
/** Code in one of these runs when a folder is opened, a branch is checked out or something is pushed. */
const RUNS = new RegExp('(^|/)(' + [
  String.raw`(\.github/(workflows|actions)|\.gitlab|\.circleci|\.buildkite|\.woodpecker|\.forgejo|\.gitea|\.husky|\.githooks|\.vscode|\.vs|\.idea|\.run|\.fleet|\.zed|\.nova|\.devcontainer|\.claude|\.claude-plugin|\.cursor|\.codex|\.gemini|\.windsurf|\.continue|\.cargo|\.mvn)/.*`,
  String.raw`\.mcp\.json|\.github/dependabot\.ya?ml|\.gitattributes|\.gitmodules|\.lfsconfig|\.gitconfig|\.npmrc|\.pnpmfile\.cjs|\.yarnrc(\.ya?ml)?|\.bazelrc|\.envrc|\.tool-versions|\.?mise(\.local)?\.toml|\.rvmrc`,
  String.raw`\.gitlab-ci\.ya?ml|\.travis\.ya?ml|\.drone\.ya?ml|\.woodpecker\.ya?ml|\.?appveyor\.ya?ml|azure-pipelines[^/]*\.ya?ml|bitbucket-pipelines\.ya?ml|cloudbuild\.ya?ml|buildspec\.ya?ml|jenkinsfile[^/]*|\.pre-commit-(config|hooks)\.yaml|\.?lefthook(-local)?\.(ya?ml|toml|json)`,
  String.raw`\.exrc|\.n?vimrc|\.nvim\.lua|\.dir-locals(-2)?\.el|\.gdbinit|\.lldbinit|\.rprofile|\.irbrc|\.pryrc|desktop\.ini|autorun\.inf|[^/]+\.(code-workspace|pth|sublime-project|lnk|url|scf)|(site|user)customize\.py`
].join('|') + ')$', 'i')
const BUILDS = new RegExp('(^|/)(' + [
  String.raw`package\.json|package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-(lock|workspace)\.yaml|bun\.lockb?|bunfig\.toml|deno\.jsonc?|deno\.lock|(project|nx|turbo|lerna|composer)\.json|composer\.lock|binding\.gyp|\.(babel|eslint|prettier|stylelint|lintstaged|mocha|postcss|swc)rc[^/]*`,
  String.raw`(gnu)?makefile[^/]*|[^/]+\.(mk|mak|cmake|gradle|gradle\.kts|gyp|gypi|bzl|bazel|ninja|nsi|iss|wxs)|cmakelists\.txt|cmake(user)?presets\.json|configure(\.ac|\.in)?|meson\.build|sconstruct|sconscript|build|workspace|justfile|\.justfile|taskfile\.ya?ml|(dockerfile|containerfile)[^/]*|[^/]+\.dockerfile|(docker-)?compose[^/]*\.ya?ml|vagrantfile|procfile|tiltfile|earthfile|flake\.nix|(default|shell)\.nix`,
  String.raw`gradlew(\.bat)?|gradle(-wrapper)?\.(properties|jar)|libs\.versions\.toml|mvnw(\.cmd)?|pom\.xml|build\.xml|build\.sbt|cargo\.(toml|lock)|build\.rs|build\.zig(\.zon)?|go\.(mod|sum|work)|package\.swift|podfile(\.lock)?|cartfile|pubspec\.(yaml|lock)|mix\.exs|rebar\.config`,
  String.raw`setup\.(py|cfg)|pyproject\.toml|requirements[^/]*\.(txt|in)|(poetry|uv|pdm)\.lock|pipfile(\.lock)?|conftest\.py|noxfile\.py|tox\.ini|tasks\.py|fabfile\.py|manage\.py|environment\.ya?ml|gemfile(\.lock)?|rakefile|[^/]+\.(gemspec|rake)`,
  String.raw`[^/]+\.([cfv]|vb|vcx|sh)proj(\.\w+)?|[^/]+\.(slnx?|props|targets|rsp|tt|pbxproj|xcscheme|xcconfig|asmdef|uplugin|uproject)|[^/]+\.build\.cs|global\.json|nuget\.config|project\.godot|plugin\.cfg|packages/manifest\.json|[^/]+\.config\.([cm]?[jt]s|json)`,
  String.raw`[^/]+\.(sh|bash|zsh|fish|ps1|psm1|psd1|bat|cmd|vbs|wsf|hta|reg|command|applescript|exe|dll|so|dylib|node|jar|msi|com|scr)`,
  String.raw`[^/]+\.(gd|py[co])|settings\.gradle(\.kts)?|webpack\.mix\.js|jest\.setup\.[cm]?[jt]s|(netlify|wrangler|aftman|wally)\.toml|vercel\.json|electron-builder\.(ya?ml|json5?|toml)|default\.project\.json`,
  String.raw`(addons|editor|\.yarn/(releases|plugins)|postinstall|preinstall|\.storybook|gulpfile\.[^/]+|gruntfile\.[^/]+)(/.*)?`
].join('|') + ')$', 'i')
const READS = /(^|\/)(claude(\.local)?|agents|gemini|skill)\.md$|(^|\/)(\.cursorrules|\.windsurfrules|\.clinerules|\.roomodes|\.aider[^/]*|copilot-instructions\.md)$|(^|\/)(\.windsurf|\.github\/instructions)\/|\.(instructions|prompt)\.md$/i

/** Letters of two alphabets in one name, or ones that are made to look like others: a Cyrillic а in "pаyload". */
const ALIKE = /[\p{Script=Cyrillic}\p{Script=Armenian}\p{Script=Cherokee}\p{Script=Coptic}\p{Script=Lisu}ΑΒΕΖΗΙΚΜΝΟΡΤΥΧανορυχικγτϲϳ]/u
// Word by word: one expression for all of it would take minutes for a very long line.
const mixed = (s: string): boolean => (s.match(/[\p{L}\p{N}_$]+/gu) ?? []).some((w) => ALIKE.test(w) && /\p{Script=Latin}/u.test(w))
const POSING = /[\uff01-\uff5e\u{1d400}-\u{1d7ff}\u01c0-\u01c3\u0261\u0269\u0131\u2024\u2044\u2215\u2236\u037e\u0589\u05f3\u05f4\u2039\u203a\ua789]/u
const FAR = /[^\s\u2800][\p{Zs}\t\u2800]{40,}[^\s\u2800]|^[\p{Zs}\t\u2800]{100,}[^\s\u2800]/mu
const LONG_LINE = 500

/** The lines of a patch that are new, without what git writes around them. */
function addedIn(patch: string): string {
  let inside = false
  return patch.split('\n').filter((l) => {
    if (l.startsWith('diff --git ')) inside = false
    else if (l.startsWith('@@ ')) inside = true
    return inside && l[0] === '+'
  }).map((l) => l.slice(1) + '\n').join('')
}

function warningsOf(path: string, modes: [string, string], binary: boolean, patch: string, secrets: string[]): string[] {
  const [from, to] = modes
  const w: string[] = []
  const added = addedIn(patch)
  if (to === '160000' || from === '160000') w.push('It’s another repository inside this one. Only a pointer to it would be merged, and what’s in it isn’t shown here.')
  if (to === '120000') w.push('It’s a link to another place, not a file.')
  if (to === '100755' && from !== '100755') w.push('It can be run as a program now (the file mode changed).')
  else if (from !== to && /^100/.test(from) && /^100/.test(to)) w.push('It can’t be run as a program any more (the file mode changed).')
  if (RUNS.test(path)) w.push('Editors, git or a server can run what’s in this file by themselves.')
  else if (BUILDS.test(path)) w.push('What’s in this file can run when somebody builds, installs or starts the project.')
  if (READS.test(path)) w.push('Claude and other AIs read this file as instructions.')
  if (binary) w.push('It isn’t text, so its content can’t be shown.')
  if (hides(path) || hides(added)) w.push('There are invisible characters in it, so it can do something else than it seems to.')
  if (mixed(path) || mixed(added)) w.push('There’s a name in it with letters of two alphabets. It can look like another name.')
  else if (POSING.test(path) || POSING.test(added)) w.push('There are letters or signs in it that look like others.')
  if (FAR.test(added)) w.push('There’s something behind a lot of empty space.')
  if (added.split('\n').some((l) => l.length > LONG_LINE)) w.push('It has very long lines. Look at all of each.')
  if (added.includes('\ufffd')) w.push('It has characters in it that can’t be shown.')
  if (isSecret(path) || hasSecret(added, secrets)) w.push('It looks like there’s a key or a password in it.')
  return w
}

/** Everything that would change, file by file. */
async function filesOf(t: Tree, from: string, tree: string, secrets: string[]): Promise<{ files: ReportFile[]; why: string | null }> {
  // With the attributes of a tree that has none, no file can say that it isn't shown.
  const none = await line(t.repo, ['hash-object', '-w', '-t', 'tree', '--stdin'])
  const diff = (how: string[], max?: number) => git(t.repo, [`--attr-source=${none}`, 'diff-tree', '-r', '--no-renames', MODULES, '--no-ext-diff', '--no-textconv', '--no-color', ...how, from, tree], { max })
  const raw = parts(await diff(['--raw', '--no-abbrev', '-z']))
  const counts = new Map(parts(await diff(['--numstat', '-z'])).map((e) => { const [a, r, ...p] = e.split('\t'); return [p.join('\t'), [a, r]] as const }))
  const files: (ReportFile & { modes: [string, string] })[] = []
  for (let i = 0; i + 1 < raw.length; i += 2) {
    const [was, to, , , status] = raw[i].slice(1).split(' ')
    const [added, removed] = counts.get(raw[i + 1]) ?? ['0', '0']
    files.push({ path: raw[i + 1], change: status[0] === 'A' ? 'added' : status[0] === 'D' ? 'deleted' : 'changed', added: Number(added) || 0, removed: Number(removed) || 0, binary: added === '-', patch: '', warnings: [], modes: [was, to] })
  }
  let why: string | null = files.length > MOST_FILES ? `It changes ${files.length} files. That’s too much to look through here, so it can’t be merged here either.` : null
  if (!why) {
    try {
      // In a patch, every line of a file has a sign in front, so only a header starts like this.
      const sections = (await diff(['-p', '--full-index', '--src-prefix=a/', '--dst-prefix=b/'], MOST_BYTES)).split(/^(?=diff --git )/m).filter(Boolean)
      let at = 0
      // A file that became a link is there twice: deleted, and new.
      for (const f of files) f.patch = sections.slice(at, (at += f.modes[0].slice(0, 3) !== f.modes[1].slice(0, 3) && f.change === 'changed' ? 2 : 1)).join('')
      if (at !== sections.length || files.some((f) => !f.patch)) throw new Error('Switchboard couldn’t match the changes to their files, so they can’t be merged here.')
    } catch (e) {
      const large = e instanceof GitError && e.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER'
      if (!large && e instanceof GitError) throw e
      for (const f of files) f.patch = ''
      why = large ? 'It’s too much to look through here, so it can’t be merged here either.' : (e as Error).message
    }
  }
  return { files: files.map(({ modes, ...f }) => ({ ...f, warnings: warningsOf(f.path, modes, f.binary, f.patch, secrets) })), why: why ?? (await unseenIn(t, from, files)) }
}

/** These say what git does with other files, or where it gets them from. */
const RULES = /(^|\/)(\.gitattributes|\.lfsconfig|\.gitmodules|gi[^/]{0,4}~\d+)$/i
const POINTER = /^[ +]version https?:\/\/(git-lfs\.github\.com|hawser\.github\.com|git-media\.io)\//m
/** Binary files that no computer runs. */
const MEDIA = /\.(png|jpe?g|gif|webp|avif|bmp|ico|icns|tga|psd|kra|aseprite|wav|ogg|mp3|flac|opus|mp4|webm|mov|ttf|otf|woff2?|eot|pdf|glb|fbx|blend)$/i

/** Why this can't be merged because more, or something else, would get into the project than the user sees. */
async function unseenIn(t: Tree, head: string, files: (ReportFile & { modes: [string, string] })[]): Promise<string | null> {
  const stop = (f: ReportFile, what: string) => `${f.path} ${what}, so this can’t be merged here. Copy the changes you want over yourself.`
  // On Windows "name." is "name" too.
  const rules = files.find((f) => RULES.test(f.path.replace(UNSEEN, '').replace(/[. ]+$/, '')))
  if (rules) return stop(rules, 'changes what git does with other files or where it gets them from')
  const module = files.find((f) => f.modes.includes('160000'))
  if (module) return stop(module, 'is another repository, and what’s in it isn’t shown')
  const pointer = files.find((f) => f.change !== 'deleted' && POINTER.test(f.patch))
  if (pointer) return stop(pointer, 'only points to a file in Git LFS, and what’s in that isn’t shown')
  const binary = files.find((f) => f.binary && f.change !== 'deleted' && !MEDIA.test(f.path))
  if (binary) return stop(binary, 'isn’t text, and it isn’t a picture, sound or the like either')
  // Git would send it through a program on its way in: by the first commit, the newest one, or the files as they are.
  const input = files.filter((f) => f.change !== 'deleted').map((f) => f.path + '\0').join('')
  if (input) for (const from of [[`--attr-source=${t.base}`], [`--attr-source=${head}`], []]) {
    const said = (await git(t.repo, [...from, 'check-attr', '-z', '--stdin', 'filter'], { input })).split('\0')
    for (let i = 0; i + 2 < said.length; i += 3) if (!['unspecified', 'unset'].includes(said[i + 2])) return stop(files.find((f) => f.path === said[i])!, 'goes through a filter such as Git LFS when git stores it')
  }
  return null
}

const NOTE = 'Any changed code can run once it’s in your project: when you build, test or start it, and some files even when a folder is opened. Merge only what you’ve read and understood.'

/** What would get in, exactly: from the user's newest commit to what it would become. */
async function look(t: Tree, secrets: string[]): Promise<{ p: Plan; files: ReportFile[]; why: string | null }> {
  const p = await plan(t)
  const { files, why } = p.result ? await filesOf(t, p.head, p.result, secrets) : await filesOf(t, t.base, p.tree, secrets)
  return { p, files, why: p.why ?? why }
}

export async function diffTree(t: Tree, secrets: string[]): Promise<ReportDiff> {
  const { p, files, why } = await look(t, secrets)
  const shut = await untouched(t).then(() => '', (e: Error) => `${e.message} `)
  return { stamp: why ? null : stampOf(t, p), why, note: shut + NOTE, into: p.into, files, conflicts: p.conflicts }
}

/* ---------- Merging and keeping ---------- */

/** One commit in the user's branch: exactly what they saw, or nothing. */
export async function mergeTree(t: Tree, stamp: string, message: string): Promise<{ into: string; commit: string }> {
  const { p, why } = await look(t, [])
  if (why || !p.result || !p.into) throw new Error(seen(why ?? 'This can’t be merged.'))
  if (stamp !== stampOf(t, p)) throw new Error('Something changed since you looked at it. Look again before you merge it.')
  const made = await commit(t.repo, p.result, p.head, message, true)
  try {
    // Only forward from the commit that was checked, and never over a file of the user's, also when git ignores that one.
    await git(t.repo, ['merge', '--ff-only', '--no-autostash', '--no-verify-signatures', '--no-overwrite-ignore', '--no-stat', '--quiet', made], { timeout: 5 * 60_000 })
  } catch (e) {
    const now = await line(t.repo, ['rev-parse', '--verify', 'HEAD^{commit}'])
    if (now !== made) throw new Error(/would be overwritten/.test((e as GitError).said ?? '') ? 'A file of yours is in the way of these changes. Move it away or commit it first.' : `Git didn’t merge it: ${(e as Error).message}`)
  }
  return { into: p.into, commit: made }
}

/** Keep what's in the copy as a commit for 30 days, outside of any branch. Null when nothing changed. */
export async function keepTree(t: Tree, id: string): Promise<string | null> {
  if (!existsSync(t.dir)) return null
  const tree = await snapshot(t)
  if (tree === (await treeOf(t.repo, t.base))) return null
  const kept = await commit(t.repo, tree, t.base, `Dropped changes for a report (${id.slice(0, 8)})\n\nSwitchboard keeps them for 30 days.`, false)
  await git(t.repo, ['update-ref', KEPT + id, kept])
  return kept
}

/** Let go of what was kept for 30 days. */
export async function forgetOld(repo: string): Promise<void> {
  for (const l of (await git(repo, ['for-each-ref', '--format=%(committerdate:unix) %(refname) %(objectname)', KEPT])).split('\n').filter(Boolean)) {
    const [at, ref, was] = l.split(' ')
    if (Number(at) * 1000 < Date.now() - KEEP_MS) await git(repo, ['update-ref', '-d', ref, was])
  }
}

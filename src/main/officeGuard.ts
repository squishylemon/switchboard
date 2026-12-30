// A project's folder can come from a stranger, and looking at it must stay inside. Links lead elsewhere, and
// on Windows a mere look at \\host\share sends the user's sign-in to that computer. Git follows paths from
// the folder's own settings as well, and has no switch for that, so those are read before it's asked.
import { lstatSync, readdirSync, readFileSync, readlinkSync, realpathSync, statSync } from 'node:fs'
import { lstat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, parse, relative, resolve } from 'node:path'
import { inside } from './paths'

const isWin = process.platform === 'win32'
/** \\host\share, //host/share and \\?\UNC\… */
export const onHost = (path: string) => /^[\\/]{2}/.test(path)

/** Where a path really is. '' when it isn't there, null when it or a link on the way leads to another computer. */
export function realPath(path: string): string | null {
  if (!isAbsolute(path)) return ''
  if (onHost(path)) return null
  try {
    if (isWin) {
      let done = parse(resolve(path)).root
      let rest = resolve(path).slice(done.length).split(/[\\/]/).filter(Boolean)
      for (let links = 0; rest.length;) {
        const at = join(done, rest.shift()!)
        const to = lstatSync(at).isSymbolicLink() ? readlinkSync(at).replace(/^\\\\\?\\(?=[a-z]:)/i, '') : ''
        // A drive can be hung into a folder.
        if (!to || /^\\\\\?\\Volume\{/i.test(to)) { done = at; continue }
        if (onHost(to)) return null
        if (++links > 40) return ''
        const next = resolve(done, to)
        done = parse(next).root
        rest = [...next.slice(done.length).split(/[\\/]/).filter(Boolean), ...rest]
      }
    }
    return realpathSync.native(path)
  } catch {
    return ''
  }
}

/** Says for files of a folder, by their path in it, where their own folder really is. '' when that's gone, null when it's outside or a link to a `hidden` one. */
export function placesIn(root: string, hidden: (path: string) => boolean): (file: string) => Promise<string | null> {
  const known = new Map<string, Promise<string | null>>([['', Promise.resolve(root)]])
  let real: string | null = null
  const place = (dir: string): Promise<string | null> => {
    let p = known.get(dir)
    if (!p) known.set(dir, (p = (async () => {
      const up = await place(dir.slice(0, Math.max(0, dir.lastIndexOf('/'))))
      if (!up) return up
      const at = join(up, dir.slice(dir.lastIndexOf('/') + 1))
      const st = await lstat(at).catch(() => null)
      if (!st?.isSymbolicLink()) return st ? at : ''
      const to = realPath(at)
      real ??= realPath(root) || root
      return to && (!inside(real, to) || hidden(join(relative(real, to), 'x'))) ? null : to
    })()))
    return p
  }
  return async (file) => {
    // Git's list is a file in the folder too, and can say anything.
    if (isAbsolute(file) || file.split(isWin ? /[\\/]/ : '/').includes('..') || (isWin && file.includes('\\'))) return null
    // One at a time, or a very deep one would be too much.
    for (let i = file.indexOf('/'); i > 0; i = file.indexOf('/', i + 1)) { const p = await place(file.slice(0, i)); if (!p) return p }
    return place(file.slice(0, Math.max(0, file.lastIndexOf('/'))))
  }
}

/** Settings of git's that name a file or folder. */
const PATHS = /(?:^|\])[ \t\r]*(path|worktree|excludesfile|attributesfile|orderfile)[ \t]*=[ \t\r]*/gim

/** A value in git's settings, the way git reads it. */
function valueAt(text: string, i: number): string {
  let out = ''
  for (let quoted = false; i < text.length; i++) {
    const c = text[i]
    if (c === '\n' || (!quoted && /[;#]/.test(c))) break
    if (c === '"') quoted = !quoted
    else if (c !== '\\') out += c
    else if (/^\r?\n/.test(text.slice(i + 1, i + 3))) i += text[i + 1] === '\r' ? 2 : 1
    else out += text[++i] ?? ''
  }
  return out.trim().replace(/^:\(optional\)/, '')
}

/**
 * Null when git, asked in this folder, would go to another computer for its settings, its store or its files,
 * or when that's in doubt. Otherwise something that stays the same as long as the folder's settings do; ''
 * when that can't be said, as they include other files.
 */
export function gitSettings(cwd: string): string | null {
  if (onHost(cwd)) return ''
  let state = ''
  let includes = false
  const seen = new Set<string>()
  const stop = () => { throw new Error('It leads to another computer') }
  /** Null when it was here before, or isn't there. */
  const enter = (path: string): string | null => {
    const real = realPath(path)
    if (real === null) stop()
    if (!real || seen.has(real)) return null
    if (seen.add(real).size > 100) stop()
    return real
  }
  const read = (path: string): string => {
    const real = enter(path)
    const st = real ? statSync(real) : null
    if (!st?.isFile()) return ''
    if (st.size > 1_000_000) stop()
    state += `${real} ${st.mtimeMs} ${st.ctimeMs} ${st.ino} ${st.size}\n`
    return readFileSync(real!, 'utf8')
  }
  const from = (dir: string, path: string) => (onHost(path) ? stop() : resolve(dir, path)) as string
  const settings = (file: string, git: string): void => {
    const text = read(file)
    for (const m of text.matchAll(PATHS)) {
      const value = valueAt(text, m.index + m[0].length)
      const include = m[1].toLowerCase() === 'path'
      const path = value.startsWith('~/') ? join(homedir(), value.slice(2)) : from(include ? dirname(file) : git, value)
      if (include) {
        includes = true
        settings(path, git)
      } else if (realPath(path) === null) stop()
    }
  }
  const store = (objects: string): void => {
    for (const line of read(join(objects, 'info', 'alternates')).split('\n')) if (line && line[0] !== '#') store(line[0] === '"' ? (stop() as never) : from(objects, line))
  }
  const repo = (dir: string): void => {
    const real = enter(dir)
    if (!real) return
    for (const d of [real, join(real, 'info')]) for (const e of statSync(d, { throwIfNoEntry: false }) ? readdirSync(d, { withFileTypes: true }) : []) if (e.isSymbolicLink() && realPath(join(d, e.name)) === null) stop()
    for (const f of ['config', 'config.worktree']) settings(join(real, f), real)
    store(join(real, 'objects'))
    const common = read(join(real, 'commondir')).trim()
    if (common) repo(from(real, common))
  }
  try {
    for (let dir = resolve(cwd), up = ''; dir !== up; up = dir, dir = dirname(dir)) {
      const at = join(dir, '.git')
      const st = lstatSync(at, { throwIfNoEntry: false })
      if (st && realPath(at) === null) stop()
      if (st && statSync(at, { throwIfNoEntry: false })?.isFile()) {
        const to = /^gitdir:\s*(.*)/.exec(read(at))?.[1].trim()
        if (to) repo(from(dir, to))
      } else if (st) repo(at)
      // A folder can be a repository by itself, without a .git.
      if (lstatSync(join(dir, 'HEAD'), { throwIfNoEntry: false })) repo(dir)
    }
    return includes ? '' : state
  } catch {
    return null
  }
}

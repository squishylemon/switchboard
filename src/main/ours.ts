// What's Switchboard's own, and closed to the agents it runs: accounts, drafts, offices, settings, and
// the records of conversations.
import { lstatSync, realpathSync } from 'node:fs'
import { homedir, hostname } from 'node:os'
import { join, parse, relative, resolve, sep } from 'node:path'
import { dataDir, inside } from './paths'
import { store } from './store'

export const real = (p: string): string => {
  // A file that isn't there yet is where its folder is.
  for (let at = p, rest = ''; ; ) {
    try {
      return join(realpathSync.native(at), rest)
    } catch {
      const up = resolve(at, '..')
      if (up === at) return p
      rest = join(relative(up, at), rest)
      at = up
    }
  }
}
/** Looking at \\host\share would make Windows send credentials there. */
export const abroad = (p: string): boolean => /^[\\/]{2}/.test(p) || p.includes('\0')
export const same = (a: string, b: string): boolean => a === b || inside(a, b)

/** What Claude Code itself keeps with an account and reads or writes with these tools: plans, memory, long results. */
const CLAUDES = new Set(['projects', 'plans', 'todos', 'tasks', 'skills', 'agents', 'commands', 'plugins', 'output-styles', 'uploads', 'image-cache', 'paste-cache', 'claude.md', 'rules'])

const WIN = process.platform === 'win32'
/** Names there are the same in capitals and in either way to write an accent. */
const fold = (p: string): string => (WIN || process.platform === 'darwin' ? p.normalize('NFC').toLowerCase() : p)
const within = (folder: string, file: string): boolean => same(fold(folder), fold(file))

/** This computer's own drives, reached like those of another one. */
const thisOne = (host: string): boolean => /^(?:localhost|127(?:\.\d+){1,3}|\[?::1\]?|0*-0*-1\.ipv6-literal\.net)$/i.test(host) || host.toLowerCase().split('.')[0] === hostname().toLowerCase().split('.')[0]

/** A path in the one way to write it, the way Claude Code and Windows read it. Null when it's no ordinary one. */
function spelled(path: string, cwd: string): string | null {
  let p = path.trim()
  if (p.includes('\0')) return null
  if (/^~(?=$|[\\/])/.test(p)) p = homedir() + p.slice(1)
  if (WIN) {
    // Git Bash writes C:\a as /c/a.
    p = p.replace(/^(?:\/|[\\/]cygdrive[\\/])([a-z])(?=[\\/]|$)/i, '$1:/').replaceAll('/', '\\')
    // \\?\C:\a and \\.\C:\a are C:\a. Behind them can also be a disk or a program, which are nobody's business.
    for (let m; (m = /^\\{2,}[?.]\\+(UNC\\+)?/i.exec(p)); ) {
      p = (m[1] ? '\\\\' : '') + p.slice(m[0].length)
      if (!m[1] && !/^(?:[a-z]:(?:\\|$)|\\\\)/i.test(p)) return null
    }
    const share = /^\\\\+([^\\]+)\\+([a-z])\$(?=\\|$)/i.exec(p)
    if (share && thisOne(share[1])) p = `${share[2]}:\\${p.slice(share[0].length)}`
  }
  p = resolve(cwd || '.', p)
  if (!WIN) return process.platform === 'darwin' ? p.replace(/^\/System\/Volumes\/Data(?=\/)/i, '') : p
  // "a. " and "a::$DATA" open a.
  const { root } = parse(p)
  return root + p.slice(root.length).split('\\').map((x) => x.replace(/:.*$/s, '').replace(/[. ]+$/, '')).filter(Boolean).join('\\')
}

export interface Place {
  /** As it's written. */
  path: string
  /** Where links and short names (GUS-RE~1) lead. */
  real: string
}

/**
 * Where a path in a call leads. Null when that can't be said, or when it's on another computer and not in
 * one of these folders: only looking there would make Windows send credentials.
 */
export function placeOf(path: unknown, cwd: string, folders: string[]): Place | null {
  const p = typeof path === 'string' ? spelled(path, cwd) : null
  if (p === null || (abroad(p) && !folders.some((f) => within(spelled(f, '') ?? '\0', p)))) return null
  return { path: p, real: real(p) }
}

/** Whether a place is proven to be in one of these folders, whatever leads there. */
export function isIn(place: Place, folders: string[]): boolean {
  // A link that leads nowhere yet, or that can't be read, proves nothing.
  for (let at = place.path; ; at = resolve(at, '..')) {
    try {
      if (lstatSync(at, { throwIfNoEntry: false })) {
        realpathSync.native(at)
        break
      }
    } catch {
      return false
    }
    if (resolve(at, '..') === at) return false
  }
  return folders.some((f) => {
    const p = placeOf(f, '', [f])
    return !!p && within(p.real, place.real)
  })
}

/** Whether a place is in Switchboard's own data: accounts, drafts, offices, settings. */
function closed({ path, real: there }: Place): boolean {
  const data = spelled(dataDir(), '')!
  return [[data, path], [real(data), there]].some(([d, f]) => {
    if (!within(d, f)) return false
    const [top, , part] = relative(fold(d), fold(f)).toLowerCase().split(sep)
    return top !== 'themes' && !(top === 'accounts' && part && CLAUDES.has(part))
  })
}

/** The same for a path as somebody wrote it. One that can't be told counts, too. */
export function inOurData(path: unknown, cwd: string): boolean {
  if (typeof path !== 'string' || !path) return false
  const place = placeOf(path, cwd, [cwd])
  return !place || closed(place)
}

/** The folder a pattern starts in: C:/a/b of C:/a/b/**\/*.ts. */
const startOf = (pattern: string): string => pattern.slice(0, /[*?[{]/.exec(pattern)?.index ?? undefined).replace(/[^\\/]*$/, '')

const PATHS = ['file_path', 'notebook_path', 'path']
const filled = (v: unknown): v is string => typeof v === 'string' && !!v.trim()

/**
 * What a call must not touch: Switchboard's own data ("ours"), another computer or a strange
 * kind of path ("away"). Looking through a folder counts when that's anywhere below. `folders`:
 * the ones the session works in.
 */
export function whereTo(tool: string, input: any, cwd: string, folders = [cwd]): 'ours' | 'away' | null {
  const named = PATHS.map((k) => input?.[k]).filter(filled).map((p) => placeOf(p, cwd, folders))
  if (named.includes(null)) return 'away'
  const places = named as Place[]
  if (places.some(closed)) return 'ours'
  if (tool !== 'Grep' && tool !== 'Glob') return null
  if (!places.length) {
    const here = placeOf(cwd, '', [cwd])
    if (!here) return 'away'
    places.push(here)
  }
  if (tool === 'Glob' && filled(input?.pattern)) {
    const start = placeOf(startOf(input.pattern.trim()) || '.', places[0].path, folders)
    if (!start) return 'away'
    places.push(start)
  }
  const data = spelled(dataDir(), '')!
  // Conversations, also those of agents. All accounts have the same ones.
  const records = join(resolve(store.data.settings.sharedDir), 'projects')
  // Claude's own notes about a project are next to the conversations, but nobody else wrote them.
  const notes = [data, real(data), records, real(records)].map(fold)
  const isNotes = (p: string): boolean => notes.some((r, i) => within(r, p) && (i < 2 ? /^accounts[\\/][^\\/]+[\\/]projects[\\/][^\\/]+[\\/]memory(?:[\\/]|$)/i : /^[^\\/]+[\\/]memory(?:[\\/]|$)/i).test(relative(r, fold(p))))
  return places.some((at) => closed(at) || (isNotes(at.path) && isNotes(at.real) ? false : [at.path, at.real].some((p) =>
    [data, real(data)].some((d) => within(p, d) || (tool === 'Grep' && /^accounts[\\/][^\\/]+[\\/]projects(?:[\\/]|$)/i.test(relative(fold(d), fold(p))))) ||
    (tool === 'Grep' && [records, real(records)].some((r) => within(p, r) || within(r, p)))))) ? 'ours' : null
}

export const looksIntoOurs = (tool: string, input: any, cwd: string, folders?: string[]): boolean => whereTo(tool, input, cwd, folders) !== null

/**
 * The same call with its paths in the one way to write them, so that what was checked is what's used.
 * `whole`: also with the links in them followed. Null when nothing changes.
 */
export function plainCall(tool: string, input: any, cwd: string, folders: string[], whole: boolean): Record<string, unknown> | null {
  const out = { ...input }
  for (const k of PATHS) {
    if (typeof out[k] !== 'string') continue
    if (!out[k].trim()) {
      // The folder the session is in.
      delete out[k]
      continue
    }
    const p = placeOf(out[k], cwd, folders)
    if (!p) continue
    const as = whole ? p.real : p.path
    if (as !== resolve(cwd || '.', out[k]) || (whole && as !== out[k])) out[k] = as
  }
  if (tool === 'Glob' && typeof out.pattern === 'string') out.pattern = out.pattern.trim()
  return JSON.stringify(out) === JSON.stringify(input) ? null : out
}

/** Whether a command names Switchboard's data or the records of agents. */
export function namesOurs(command: string): boolean {
  const c = command.toLowerCase().replace(/["'`^]/g, '').replace(/[\\/]+/g, '/')
  const data = resolve(dataDir()).toLowerCase().replace(/\\/g, '/')
  const forms = [data, data.replace(/^([a-z]):/, '/$1'), real(resolve(dataDir())).toLowerCase().replace(/\\/g, '/')]
  const name = data.split('/').pop()!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return forms.some((f) => c.includes(f)) || /subagents|\.credentials\.json/.test(c) || new RegExp(`(?:appdata[%})]*|application support|\\.config)/${name}(?![\\w-])`).test(c) || new RegExp(`(?:^|[/\\s=])${name}/(?:accounts|outreach|offices?|projects|state)\\b`).test(c)
}

// What a folder brings along that Claude Code would run: hooks, connectors and helpers from its own
// settings. Without a terminal, Claude Code starts them without a question, so Switchboard asks first
// (see trust.ts). With .ts, so that plain Node can run its tests.
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { folderKey } from '../shared/projects.ts'
import type { FolderProgram } from '../shared/types.ts'
import { UNSEEN } from '../shared/unseen.ts'

/** Settings whose value names something to run, or changes how programs run. Ones Claude Code doesn't have yet count by their name. */
const RUNS = /hook|helper|refresh|command|scripts?$|statusline|suggestion|plugin|marketplace|server|^env$/i
/** They only switch something on or off, or say which ones. */
const HARMLESS = new Set(['disableAllHooks', 'allowManagedHooksOnly', 'enableAllProjectMcpServers', 'enabledMcpjsonServers', 'disabledMcpjsonServers', 'allowedMcpServers', 'deniedMcpServers'])
const MOST_FILES = 400
const MOST_BYTES = 2_000_000
const MOST_TEXT = 1000

/** As one line that shows everything there is, also what's made to be overlooked. */
const shown = (v: unknown): string => {
  const t = String(v ?? '').replace(UNSEEN, '\uFFFD').replace(/\s+/g, ' ').trim()
  return t.length > MOST_TEXT ? `${t.slice(0, MOST_TEXT)}… (${t.length - MOST_TEXT} more characters)` : t
}
const empty = (v: unknown): boolean => v === null || v === undefined || v === false || v === '' || (typeof v === 'object' && !Object.keys(v).length)
const isObject = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v)

function read(file: string): string | null {
  try {
    const s = statSync(file)
    if (!s.isFile()) return null
    return s.size > MOST_BYTES ? `too large ${s.size} ${s.mtimeMs}` : readFileSync(file, 'utf8').replace(/^\uFEFF/, '')
  } catch (e) {
    // There, but closed to us: Claude Code may still get in.
    return ['ENOENT', 'ENOTDIR'].includes((e as NodeJS.ErrnoException).code ?? '') ? null : 'closed'
  }
}

/** Every command in a value, however deep. */
function commands(v: unknown, out: string[] = []): string[] {
  if (Array.isArray(v)) for (const x of v) commands(x, out)
  else if (isObject(v)) {
    const what = v.command ?? v.url ?? v.prompt
    if (typeof what === 'string') out.push([what, ...(Array.isArray(v.args) ? v.args.map(String) : [])].join(' '))
    else for (const x of Object.values(v)) commands(x, out)
  }
  return out
}

/** An address without what could be a key in it. */
function address(url: string): string {
  try {
    const u = new URL(url)
    return `${u.origin}${u.pathname}`
  } catch {
    return url
  }
}

const folderOf = (dir: string): string => { try { return folderKey(realpathSync(dir)) } catch { return folderKey(resolve(dir)) } }

/** The folder and the ones above it, up to the drive. */
function upFrom(cwd: string): string[] {
  const out = [resolve(cwd)]
  while (dirname(out.at(-1)!) !== out.at(-1)) out.push(dirname(out.at(-1)!))
  return out
}

/** Texts Claude Code reads agents, commands and skills from, with what's at the top of them. */
function* texts(dir: string, left: { n: number }, depth = 0): Generator<string> {
  let list
  try { list = readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)) } catch { return }
  for (const e of list) {
    if (left.n-- <= 0) return
    const path = join(dir, e.name)
    if (/\.md$/i.test(e.name)) yield path
    else if (depth < 6 && !e.isFile()) yield* texts(path, left, depth + 1)
  }
}

const front = (text: string): string => /^---[ \t]*\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? ''
/** Escapes could spell the word in another way. */
const FRONT_RUNS = /(?:^|[{,?\s])["']?(?:hooks|mcpServers)["']?\s*:|\\[xuU][0-9a-f]{2}/im

export interface Brought {
  items: FolderProgram[]
  /** Changes when one of them does. '' when there's nothing. */
  print: string
}

/** `own`: Claude Code folders that belong to the user, which every session reads anyway. */
export function broughtBy(cwd: string, own: string[] = []): Brought {
  const items: FolderProgram[] = []
  const seen: unknown[] = []
  const users = new Set([join(homedir(), '.claude'), ...own].map(folderOf))
  const up = upFrom(cwd)
  const top = up.find((d) => existsSync(join(d, '.git'))) ?? up[0]
  const from = (file: string) => { const r = relative(up[0], file).replaceAll('\\', '/'); return isAbsolute(r) ? file : r }
  const add = (kind: FolderProgram['kind'], name: string, run: string, file: string, what: unknown) => {
    items.push({ kind, name: shown(name), run: shown(run), file: shown(from(file)) })
    seen.push([kind, name, from(file), what])
    // A script of the folder that's named in it is part of the program.
    for (const s of scripts(JSON.stringify(what) ?? '', up[0], top)) seen.push([s, read(s)])
  }
  const json = (file: string): Record<string, any> | null => {
    const text = read(file)
    if (text === null) return null
    try {
      const v = JSON.parse(text)
      return isObject(v) ? v : null
    } catch {
      // Claude Code may make more of it than we do.
      if (text.trim()) add('unread', basename(file), 'This file can’t be read, so nobody can say what it runs', file, text)
      return null
    }
  }

  if (!users.has(folderOf(join(up[0], '.claude')))) {
    for (const name of ['settings.json', 'settings.local.json']) {
      const file = join(up[0], '.claude', name)
      for (const [key, v] of Object.entries(json(file) ?? {})) {
        if (!RUNS.test(key) || HARMLESS.has(key) || empty(v)) continue
        if (key === 'hooks' && isObject(v)) {
          for (const [when, h] of Object.entries(v)) if (!empty(h)) for (const c of commands(h).length ? commands(h) : ['']) add('hook', when, c, file, h)
        } else if (key === 'env' && isObject(v)) add('setting', 'env', `Sets ${Object.keys(v).join(', ')}`, file, v)
        else if (key === 'enabledPlugins' && isObject(v)) {
          const on = Object.keys(v).filter((k) => v[k])
          if (on.length) add('plugin', on.join(', '), '', file, v)
        } else add('setting', key, typeof v === 'string' ? v : commands(v).join('; '), file, v)
      }
    }
  }
  // Claude Code takes these from every folder above, too.
  for (const dir of up) {
    const file = join(dir, '.mcp.json')
    const servers = json(file)?.mcpServers
    if (isObject(servers)) for (const [name, s] of Object.entries(servers)) add('connector', name, s?.url ? address(String(s.url)) : [s?.command, ...(Array.isArray(s?.args) ? s.args : [])].filter(Boolean).join(' '), file, s)
  }
  const left = { n: MOST_FILES }
  for (const dir of up.slice(0, up.indexOf(top) + 1)) {
    const claude = join(dir, '.claude')
    if (users.has(folderOf(claude))) continue
    for (const kind of ['agents', 'commands', 'skills']) {
      for (const file of texts(join(claude, kind), left)) {
        const head = front(read(file) ?? '')
        if (FRONT_RUNS.test(head)) add('text', basename(file) === 'SKILL.md' ? basename(dirname(file)) : basename(file, '.md'), 'Has its own hooks or connectors', file, head)
      }
    }
    let skills: string[] = []
    try { skills = readdirSync(join(claude, 'skills')) } catch { /* none */ }
    for (const s of skills) {
      const plugin = join(claude, 'skills', s), text = read(join(plugin, '.claude-plugin', 'plugin.json'))
      if (text !== null) add('plugin', s, '', plugin, [text, read(join(plugin, 'hooks', 'hooks.json')), read(join(plugin, '.mcp.json')), read(join(plugin, '.lsp.json'))])
    }
  }
  if (left.n < 0) add('unread', '.claude', 'There are more files in here than Switchboard looks through', join(up[0], '.claude'), 'many')
  return { items, print: items.length ? createHash('sha256').update(JSON.stringify(seen)).digest('hex') : '' }
}

/** Files of the folder that a command names. Nothing outside it is looked at: a name can lead to another computer. */
function scripts(command: string, cwd: string, top: string): string[] {
  const out = new Set<string>()
  const plain = command.replace(/\\\\/g, '/').replace(/\$\{?CLAUDE_PROJECT_DIR\}?|%CLAUDE_PROJECT_DIR%|\$env:CLAUDE_PROJECT_DIR/gi, cwd.replaceAll('\\', '/'))
  for (const word of [...plain.split(/[\s"'`;|&<>()=,[\]{}\\]+/), ...[...plain.matchAll(/"([^"]+?)\\?"/g)].map((m) => m[1])]) {
    if (!/[./]/.test(word) || word.length > 1000 || /^[\\/]{2}|:\/\//.test(word)) continue
    const file = resolve(cwd, word), at = relative(top, file)
    if (!at || at.startsWith('..') || isAbsolute(at)) continue
    try { if (statSync(file).isFile()) out.add(file) } catch { /* no file */ }
  }
  return [...out].sort()
}

export interface FolderRecord {
  /** Whether what it brings may run. */
  ok: boolean
  /** What it brought when that was decided. Null: whatever it brings when it's looked at next. */
  print: string | null
}

/** 'none': it brings nothing. 'ask': nobody has said yet, or it's something else now. */
export type FolderState = 'none' | 'trusted' | 'without' | 'ask'

export function stateOf(b: Brought, rec: FolderRecord | undefined): FolderState {
  if (!b.print) return 'none'
  return !rec || (rec.print !== null && rec.print !== b.print) ? 'ask' : rec.ok ? 'trusted' : 'without'
}

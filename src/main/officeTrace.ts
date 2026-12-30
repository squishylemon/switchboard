// Which files a command changed, and whose command it was. The edit tools say what they change; a command
// doesn't, so this looks at the changed files of the folder before and after commands. Every file says when it
// was changed last, so what counts is whose commands ran just then.
//
// 'sure': only one person's command can have been it, or it names the file as one it writes to.
// 'team': several people's commands ran, so nobody is named as the one. 'maybe': all that ran is something long
// or in the background, so it could just as well have been the user. A wrong name is worse than none.
// What changed while nothing ran is nobody's, and so is what git puts there itself (checkout, pull, stash …).
//
// Looking must not run anything. Git compares contents with the folder's own filters, which are programs
// named in its settings: they're switched off, and git is only asked for lists and for what it has stored.
import { createHash } from 'node:crypto'
import { lstat, open, readFile, stat } from 'node:fs/promises'
import { isAbsolute, join, resolve } from 'node:path'
import { folderKey } from '../shared/projects'
import { EDIT_TOOLS } from '../shared/tools'
import { gitSettings, placesIn } from './officeGuard'
import { git, isSecret, staying, walk } from './officeRepo'
import { writtenBy } from './officeWrites'

export const SHELLS = new Set(['Bash', 'PowerShell'])
/** More files than this from one command are unpacked, installed or generated, not written: they count as nobody's work. */
const MAX_WRITTEN = 200
/** Of more open files than this, the rest isn't looked at. */
const MAX_OPEN = 10_000
/** A look that took longer than this is followed by a break, three times as long and a minute at most. */
const SLOW_MS = 1500
const MAX_REST_MS = 60_000
/** A command waits this long for the look before it, and no longer. */
const PATIENCE_MS = 300
const MAX_TEXT = 400_000
const MAX_TEXTS = 20_000_000
/** Commands that a result never came for. */
const LOST_MS = 6 * 3_600_000
/** Clocks and file times are rounded. */
const SLACK_MS = 3
/** After this long, the user may well have saved something in the meantime. */
const LONG_MS = 60_000
/** After a connector's call, the look waits this long for more of them. */
const WEAK_MS = 5000
/** While something runs in the background, there's a look this often. */
const PULSE_MS = 2 * 60_000
/** What a command left running can still change files for this long. */
const TAIL_MS = 30 * 60_000
/** Spans are kept this long after their end, for a look that comes late. */
const KEEP_MS = 10 * 60_000
/** What git calls an empty folder, by either kind of hash. */
const EMPTY = ['4b825dc642cb6eb9a060e54bf8d69288fbee4904', '6ef19b41225c5369f1c104d45d8d85efa9b057b53b14b4b9b939dd74decc5321']

/** Git commands that put files there which somebody else wrote, or wrote before. */
export const GIT_MOVES = /\bgit(?:\.exe)?["']?\s+(?:(?:-[cC]\s*(?:"[^"]*"|'[^']*'|[^\s"']\S*)|-(?![cC])[\w-]+(?:=\S+)?)\s+)*(?:checkout|switch|restore|reset|stash|pull|merge|rebase|cherry-pick|revert|clone|worktree|submodule|clean|read-tree|checkout-index|bisect|am|lfs|sparse-checkout)\b|\b(?:gh|glab)\s+(?:pr|mr|repo)\s+(?:checkout|clone|sync)\b/i

const READERS = new Set('cd ls dir cat type head tail wc grep rg egrep fgrep sort uniq cut tr nl stat du df diff cmp basename dirname realpath pwd echo printf sleep true false test [ which where whoami date sha256sum md5sum jq get-content get-childitem select-string test-path measure-object select-object get-item get-location start-sleep write-output'.split(' '))
const GIT_READS = /^git\s+(?:--no-pager\s+)?(?:-C\s+\S+\s+)?(?:status|diff|log|show|ls-files|grep|blame|rev-parse|diff-files|cat-file)\b(?!.*\s--(?:output|ext-diff|textconv))/

/** Without what's typed into programs (<<EOF). In one go: a long command must not take long. */
function withoutTyped(command: string): string {
  const out: string[] = []
  const starts = /<<-?[ \t]*(['"]?)(\w+)\1/g
  const endless = new Set<string>()
  let from = 0
  for (let m = starts.exec(command); m && endless.size < 20; m = starts.exec(command)) {
    if (endless.has(m[2])) continue
    const end = new RegExp(`\\n[ \\t]*${m[2]}(?=\\s|$)`, 'g')
    end.lastIndex = starts.lastIndex
    if (!end.test(command)) { endless.add(m[2]); continue }
    out.push(command.slice(from, m.index))
    from = starts.lastIndex = end.lastIndex
  }
  return out.join('') + command.slice(from)
}
const QUOTED = /'[^']*'|"(?:\\[\s\S]|[^"\\])*(?:"|\\?$)/g
/** Whether it leaves something running that goes on after its answer: `server &`, nohup, Start-Process … */
function leaves(command: string): boolean {
  const text = withoutTyped(command).replace(QUOTED, 'Q')
  return /[^\s&>|;({][ \t]*&(?![&>\d])|\b(?:nohup|setsid|disown|start-job|pm2)\b/i.test(text) || (/\b(?:start-process|saps)\b|(?:^|[;&|\n(])[ \t]*start\s/i.test(text) && !/\s-wait\b/i.test(text))
}

/** A command that surely only reads. When in doubt it isn't one. */
export function onlyReads(command: string): boolean {
  if (command.length > 5000 || /[`{}]|\$\(|<\(|<</.test(command)) return false
  const text = command
    .replace(/\bsed\s+-n\s+(['"]?)[\d,$p; ]+\1(?=\s|$)/g, 'cat')
    .replace(/'[^']*'|"(?:\\.|[^"\\])*"/g, 'Q')
    .replace(/(?:\d|&)?>\s*(?:\/dev\/null|\$null|&\d)(?=[\s;|&)]|$)/gi, '')
  if (/[>'"()]/.test(text)) return false
  return text.split(/&&|\|\||[;|\n&]/).map((p) => p.trim()).filter(Boolean).every((p) => {
    const [name, ...rest] = p.split(/\s+/)
    if (name === 'git') return GIT_READS.test(p)
    if (name === 'find') return !/\s-(?:delete|exec|execdir|ok|okdir|fprint\w*|fls)\b/.test(p)
    return READERS.has(name.toLowerCase()) && !(name === 'sort' && rest.some((r) => /^(-\w*o|--o)/.test(r))) && !(name === 'uniq' && rest.filter((r) => !r.startsWith('-')).length > 1) && !(name === 'rg' && rest.some((r) => r.startsWith('--pre')))
  })
}

/** Whose command it was: Claude's in a session, or an agent's (its Agent call). */
export interface Doer {
  sessionId: string
  agent: string | null
}

export interface FileChange {
  /** The whole path. */
  path: string
  at: number
  kind: 'sure' | 'team' | 'maybe'
  /** Everybody it could have been. */
  who: Doer[]
  added: number
  removed: number
  /** Starting with + or -. Without any, nobody can say. */
  lines: string[]
  /** One of very many at once. */
  bulk: boolean
}

/** Where a call works, and the folders it could change files in: its session's, and those of others it names. */
export interface Where {
  cwd: string
  folders: string[]
}

interface Seen {
  mtime: number
  size: number
  /** When it was last changed or put there. */
  at: number
  /** 'M'odified and 'D'eleted since the last look's commit, 'N'ew; 'F': no git here. */
  state: 'M' | 'D' | 'N' | 'F'
  /** What that commit has. */
  blob: string
  /** What git has of it as it is now; '' when it was changed since. */
  now: string
  /** Git left both sides in it. */
  torn: boolean
  /** Null: not text, too big, or not for reading. */
  text: string | null
}

interface Look {
  /** When it began, and when it was through. */
  at: number
  done: number
  files: Map<string, Seen>
  /** The commit the folder is at. */
  head: string
  /** How long git's list of moves was, and what its stash is. */
  moves: number
  stash: string
  /** Git moved files since the look before. */
  moved: boolean
  /** Not all files were looked at. */
  part: boolean
}

interface Repo { log: string; stash: string; objects: string }

interface Root {
  dir: string
  looking: Promise<Look | null> | null
  next: Promise<Look | null> | null
  /** No looks until then: the last one took too long. */
  rests: number
  timer: NodeJS.Timeout | null
  git: Repo | null | undefined
  /** What switches the folder's filters off, as long as its settings stay like this. */
  filters: { settings: string; off: string[] } | null
  last: Look | null
  texts: Map<string, { mtime: number; size: number; text: string | null }>
  sorting: Promise<unknown>
}

/** A tool call that may change files, from start to end. */
interface Span extends Doer {
  id: string
  user: boolean
  /** Where it works, and folders of other sessions it names. */
  folders: string[]
  start: number
  /** When it was asked whether it may start: a look from then on is one from before it. */
  asked: number
  end: number | null
  /** The one file it changes; without it, it could be any. */
  path: string | null
  command: string
  /** Files it names as the ones it writes to. */
  names: Set<string>
  /** A connector's tool: most of them change no files here. */
  weak: boolean
  /** It waits for the user, so nothing runs yet. */
  held: boolean
  wasHeld: boolean
  /** Its call was answered, but it goes on in the background. */
  background: boolean
  wentOn: boolean
  /** What it left running may go on until then. */
  tail: number
  /** Somebody wants to know what it changed. */
  watched: boolean
}

const key = (path: string) => folderKey(path).toLowerCase()
const within = (folder: string, path: string) => `${key(path)}/`.startsWith(`${key(folder)}/`)
/** A git worktree of an agent's own, if it's in one. */
const worktreeOf = (path: string) => /^.*?\/\.claude\/worktrees\/[^/]+/.exec(key(path))?.[0] ?? ''
/** Whether a command names a folder, or something in it. Git Bash writes C:/ as /c/. */
export function mentions(command: string, folder: string): boolean {
  const text = command.replace(/[\\/]+/g, '/').toLowerCase()
  const k = key(folder)
  return [k, ...(/^[a-z]:\//.test(k) ? [`/${k[0]}${k.slice(2)}`] : [])].some((name) => {
    for (let i = text.indexOf(name); i >= 0; i = text.indexOf(name, i + 1)) if (!/[\w.-]/.test(text[i + name.length] ?? '')) return true
    return false
  })
}
/** The same, or it goes up out of its own folder. */
const leadsTo = (command: string, folder: string) => mentions(command, folder) || /\.\.(?:[\\/\s]|$)|[\\/]worktrees[\\/]/.test(command)
const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1)
const doer = (s: Doer) => `${s.sessionId}/${s.agent ?? ''}`

/** Lines that differ, the shortest way (Myers). Null when there's too little in common to say. */
export function diffLines(a: string[], b: string[]): { added: number; removed: number; lines: string[] } | null {
  let head = 0
  while (head < a.length && head < b.length && a[head] === b[head]) head++
  let tail = 0
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++
  const x = a.slice(head, a.length - tail)
  const y = b.slice(head, b.length - tail)
  if (!x.length || !y.length) return { added: y.length, removed: x.length, lines: [...x.map((l) => '-' + l), ...y.map((l) => '+' + l)] }
  const most = Math.min(x.length + y.length, 1500)
  const v = new Int32Array(2 * most + 3)
  const steps: Int32Array[] = []
  const mid = most + 1
  for (let d = 0; d <= most; d++) {
    steps.push(v.slice(mid - d - 1, mid + d + 2))
    for (let k = -d; k <= d; k += 2) {
      let i = k === -d || (k !== d && v[mid + k - 1] < v[mid + k + 1]) ? v[mid + k + 1] : v[mid + k - 1] + 1
      while (i < x.length && i - k < y.length && x[i] === y[i - k]) i++
      v[mid + k] = i
      if (i < x.length || i - k < y.length) continue
      // Back the way it came
      const out: string[] = []
      let [p, q] = [x.length, y.length]
      for (let e = d; e > 0; e--) {
        const was = steps[e]
        const at = (n: number) => was[n + e + 1]
        const n = p - q
        const from = n === -e || (n !== e && at(n - 1) < at(n + 1)) ? n + 1 : n - 1
        const px = at(from)
        const py = px - from
        out.push(from === n + 1 ? '+' + y[py] : '-' + x[px])
        p = px
        q = py
      }
      out.reverse()
      const added = out.filter((l) => l[0] === '+').length
      return { added, removed: out.length - added, lines: out }
    }
  }
  return null
}

const linesOf = (text: string) => (text ? text.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n') : [])

export class FileTrace {
  private roots = new Map<string, Root>()
  private spans = new Map<string, Span>()
  /** Commands that were asked about before their call was seen. */
  private asked = new Map<string, Where & { asked: number; start: number }>()
  private pulse: NodeJS.Timeout | null = null
  /** Hears about every changed file, soon after it's known. */
  heard: (list: FileChange[]) => void = () => {}

  constructor(private patience = PATIENCE_MS, private slow = SLOW_MS) {}

  /* ---------- Who does what, and when ---------- */

  /** A tool call began, in any session. */
  begin(id: string, who: Doer, where: Where, name: string, input: any, watched = true): void {
    if (this.spans.has(id)) return
    const asked = this.asked.get(id)
    this.asked.delete(id)
    const edit = EDIT_TOOLS.has(name)
    const command = SHELLS.has(name) ? String(input?.command ?? '') : ''
    // Switchboard's own servers change nothing in the folder.
    const weak = name.startsWith('mcp__') && !name.startsWith('mcp__switchboard-')
    const { cwd, folders } = asked ?? where
    // The first look takes the longest, so it starts with the first thing somebody does in a folder.
    if (watched) for (const f of folders) if (f && !this.roots.has(key(f))) void this.look(this.root(f))
    if (!edit && !weak && (!command || onlyReads(command))) return
    const file = edit ? String(input?.file_path ?? input?.notebook_path ?? '') : ''
    const names = weak ? Object.values(input ?? {}).filter((v): v is string => typeof v === 'string' && v.length < 1000 && /[\\/.]/.test(v) && !/[\n\0]|^\w+:\/\//.test(v)).map((v) => resolve(cwd || '.', v)) : command ? writtenBy(command, cwd || null) : []
    this.add(id, who, folders, { path: file ? resolve(cwd || '.', file) : null, command, weak, watched, names: new Set(names.map(key)), ...(asked && { start: asked.start, asked: asked.asked }) })
  }

  private add(id: string, { sessionId, agent }: Doer, folders: string[], more: Partial<Span>): Span {
    const now = Date.now()
    for (const [k, o] of this.spans) {
      if (o.end === null && !o.background && now - o.start > LOST_MS) this.end(k)
      if (o.end !== null && now - Math.max(o.end, o.tail) > KEEP_MS) this.spans.delete(k)
    }
    const span: Span = { id, sessionId, agent, user: false, folders, start: now, asked: now, end: null, path: null, command: '', names: new Set(), weak: false, held: false, wasHeld: false, background: false, wentOn: false, tail: 0, watched: true, ...more }
    this.spans.set(id, span)
    return span
  }

  /** The user is asked first, or it doesn't run at all. */
  hold(id: string): void {
    const s = this.spans.get(id)
    if (s && s.end === null) s.held = s.wasHeld = true
  }

  allowed(id: string): void {
    const s = this.spans.get(id)
    // The look from before the question still counts for its lines.
    if (s?.held) Object.assign(s, { held: false, start: Date.now() })
  }

  /** A command goes on after its call was answered, or the user runs one of their own (`folder`). */
  background(id: string, on: boolean, sessionId = '', folder = ''): void {
    const s = this.spans.get(id)
    if (on) {
      if (s) s.background = s.wentOn = true
      else if (folder) this.add(id, { sessionId, agent: null }, [folder], { user: true, background: true, wentOn: true })
      this.beat()
    } else if (s) {
      s.background = false
      this.end(id)
    }
  }

  /** The call was answered. The file an edit tool changed, when it did. */
  end(id: string, failed = false): string | null {
    const s = this.spans.get(id)
    if (!s || s.end !== null || s.background) return null
    s.end = Date.now()
    if (s.path) {
      if (failed) this.spans.delete(id)
      return failed ? null : s.path
    }
    if (s.held || !s.watched) return null
    if (leaves(s.command)) {
      s.tail = s.end + TAIL_MS
      this.beat()
    }
    this.lookFor(s)
    return null
  }

  /** A session's process is gone. */
  gone(sessionId: string): void {
    for (const s of this.spans.values()) if (s.sessionId === sessionId && !s.user) {
      this.background(s.id, false)
      s.tail = Math.min(s.tail, Date.now())
    }
  }

  /** As long as something works on by itself, look now and then. */
  private beat(): void {
    if (this.pulse) return
    this.pulse = setInterval(() => {
      const on = [...this.spans.values()].filter((s) => !s.user && s.watched && (s.end === null ? s.background : s.tail > Date.now()))
      for (const s of on) this.lookFor(s)
      if (on.length) return
      clearInterval(this.pulse!)
      this.pulse = null
    }, PULSE_MS)
    this.pulse.unref()
  }

  /* ---------- Looking ---------- */

  /** Look at its folders before a command runs. Null when there's nothing to wait for. */
  before(id: string, where: Where, command: string): Promise<void> | null {
    if (onlyReads(command)) return null
    const at = Date.now()
    const looks = where.folders.filter(Boolean).map((f) => this.root(f)).filter((r) => at >= r.rests).map((r) => this.look(r))
    // Until it's told to go on, nothing it does can have happened.
    const says = { asked: at, start: looks.length ? Infinity : at }
    const span = this.spans.get(id)
    if (span) Object.assign(span, says, { folders: where.folders, names: new Set(writtenBy(command, where.cwd || null).map(key)) })
    else this.asked.set(id, { ...where, ...says })
    if (this.asked.size > 200) this.asked.delete(this.asked.keys().next().value!)
    if (!looks.length) return null
    let timer: NodeJS.Timeout | undefined
    return Promise.race([Promise.all(looks), new Promise((r) => { timer = setTimeout(r, this.patience) })]).then(() => {
      clearTimeout(timer)
      const s = this.spans.get(id) ?? this.asked.get(id)
      if (s) s.start = Date.now()
    })
  }

  private lookFor(s: Span): void {
    for (const f of s.folders) if (f) {
      const root = this.root(f)
      if (!s.weak) void this.look(root)
      // There can be a lot of these in a row.
      else root.timer ??= setTimeout(() => { root.timer = null; void this.look(root) }, WEAK_MS).unref()
    }
  }

  /** Until all looks that were asked for are through. For tests. */
  async rest(): Promise<void> {
    for (const r of this.roots.values()) {
      while (r.looking || r.next || r.timer) await (r.next ?? r.looking ?? new Promise((done) => setTimeout(done, 20)))
      await r.sorting
    }
  }

  private root(dir: string): Root {
    const k = key(dir)
    let r = this.roots.get(k)
    // The one used last is kept longest.
    if (r) this.roots.delete(k)
    else r = { dir, looking: null, next: null, rests: 0, timer: null, git: undefined, filters: null, last: null, texts: new Map(), sorting: Promise.resolve() }
    this.roots.set(k, r)
    if (this.roots.size > 12) this.roots.delete([...this.roots].find(([, x]) => !x.looking && !x.timer)?.[0] ?? '')
    return r
  }

  /**
   * One at a time; whoever asks meanwhile shares the next one, which starts after they asked. Files say
   * themselves when they changed, so a look that has to wait finds everything all the same.
   */
  private look(root: Root): Promise<Look | null> {
    if (root.looking) return (root.next ??= root.looking.then(() => { root.next = null; return this.look(root) }))
    const wait = root.rests - Date.now()
    if (wait > 0) {
      root.timer ??= setTimeout(() => { root.timer = null; void this.look(root) }, wait).unref()
      return Promise.resolve(null)
    }
    const began = Date.now()
    const now = this.take(root).catch(() => null).then((look) => {
      const took = Date.now() - began
      if (!look) root.rests = Date.now() + Math.min(MAX_REST_MS, 2000 + took * 3)
      else {
        if (took > this.slow) root.rests = Date.now() + Math.min(MAX_REST_MS, took * 3)
        const was = root.last
        root.last = look
        root.sorting = root.sorting.then(() => this.sort(root, was, look)).catch(() => {})
      }
      root.looking = null
      return look
    })
    return (root.looking = now)
  }

  /** Where git keeps what's looked at here. Null: there's no git. */
  private async repoAt(dir: string): Promise<Repo | null> {
    const out = (await git(dir, [], ['rev-parse', '--absolute-git-dir', '--git-common-dir']))?.split(/\r?\n/)
    if (!out?.[0]) return null
    const common = isAbsolute(out[1]) ? out[1] : resolve(dir, out[1])
    return { log: join(out[0], 'logs', 'HEAD'), stash: join(common, 'logs', 'refs', 'stash'), objects: join(common, 'objects') }
  }

  /** What switches the folder's filters off. Null when that can't be said for sure: then git must not compare anything. */
  private async filtersOff(root: Root): Promise<string[] | null> {
    // What they include can depend on the branch, or be a file of the folder: then it's asked every time.
    const settings = gitSettings(root.dir)
    if (settings && root.filters?.settings === settings) return root.filters.off
    // The file monitor is always set (by us), so no answer means that something went wrong.
    const names = await git(root.dir, [], ['config', '-z', '--name-only', '--get-regexp', '^(filter\\..*|core\\.fsmonitor)$'])
    if (names === null) return null
    const drivers = [...new Set(names.split('\0').filter((n) => n.startsWith('filter.')).map((n) => n.slice(0, n.lastIndexOf('.'))))]
    // With other characters, "a=b" for one, -c would set something else.
    if (drivers.some((d) => !/^filter(\.[\w .+-]+)?$/.test(d))) return null
    const off = drivers.flatMap((d) => ['clean=', 'smudge=', 'process=', 'required=false'].flatMap((x) => ['-c', `${d}.${x}`]))
    root.filters = settings ? { settings, off } : null
    return off
  }

  private async take(root: Root): Promise<Look | null> {
    const at = Date.now()
    const size = (f: string) => stat(f).then((s) => `${s.mtimeMs} ${s.size}`, () => '')
    // Asked at the same time: every question is a process of its own.
    const [off, repo] = await Promise.all([this.filtersOff(root), root.git ?? this.repoAt(root.dir)])
    root.git = repo
    const list: [string, Seen['state'], string, string, boolean][] = []
    let [head, moves, stash, moved, part] = ['', 0, '', false, false]
    const g = root.git
    if (g) {
      if (!off) return null
      const log = await this.movesIn(g.log, root.last?.moves ?? null)
      head = log.head || (await git(root.dir, [], ['rev-parse', '-q', '--verify', 'HEAD^{commit}']))?.trim() || ''
      moves = log.size
      stash = await size(g.stash)
      moved = !!root.last && (log.moved || stash !== root.last.stash)
      const ask = async (from: string) => git(root.dir, [], [...off, 'diff-index', '--raw', '-z', '--no-abbrev', '--no-renames', '--ignore-submodules=all', '--relative', from, '--'])
      const base = root.last?.head || head
      const [changed, fresh] = await Promise.all([
        base ? ask(base).then((o) => o ?? (head && head !== base ? ask(head) : null)) : ask(EMPTY[0]).then((o) => o ?? ask(EMPTY[1])),
        git(root.dir, [], [...off, 'ls-files', '-z', '--others', '--exclude-standard'])
      ])
      if (changed === null || fresh === null) return null
      const parts = changed.split('\0')
      const torn = new Set<string>()
      for (let i = 0; i + 1 < parts.length; i += 2) if (/ U$/.test(parts[i])) torn.add(parts[i + 1])
      // ":100644 100644 <blob before> <blob now, or zeros> M", then the path. Links and submodules (12…, 16…) aren't files.
      for (let i = 0; i + 1 < parts.length; i += 2) {
        const [, was, is, before, now, state] = /^:(\d+) (\d+) ([\da-f]+) ([\da-f]+) (\w)/.exec(parts[i]) ?? []
        const path = parts[i + 1]
        if (state === 'D' ? was?.startsWith('10') : is?.startsWith('10')) list.push([path, state === 'D' ? 'D' : state === 'A' ? 'N' : 'M', /^0*$/.test(before) ? '' : before, /^0*$/.test(now) ? '' : now, torn.has(path)])
        else if (state === 'U') list.push([path, 'M', '', '', true])
      }
      for (const f of fresh.split('\0')) if (f && !f.endsWith('/')) list.push([f, 'N', '', '', false])
    } else {
      const { files, more } = await walk(root.dir)
      part = more
      for (const f of files) list.push([f, 'F', '', '', false])
    }
    if (list.length > MAX_OPEN) { list.length = MAX_OPEN; part = true }
    const files = new Map<string, Seen>()
    const placeOf = placesIn(root.dir, isSecret)
    let kept = [...root.texts.values()].reduce((n, t) => n + (t.text?.length ?? 0), 0)
    const one = async ([path, state, blob, now, torn]: (typeof list)[number]) => {
      if (isSecret(path)) return
      const file = join(root.dir, path)
      const place = await placeOf(path)
      if (place === null) return
      // Not what a link leads to: that can be anywhere.
      const st = place ? await lstat(file).catch(() => null) : null
      // Taken out of git, but still there: it's in the other list as well.
      if (state === 'D' && !st) return void files.set(path, { mtime: 0, size: 0, at: 0, state, blob, now, torn, text: null })
      if (!st?.isFile()) return
      let known = root.texts.get(path)
      if (known?.mtime !== st.mtimeMs || known.size !== st.size) {
        kept -= known?.text?.length ?? 0
        const read = state !== 'F' && st.size <= MAX_TEXT && kept + st.size <= MAX_TEXTS
        if (read) kept += st.size
        const text = read ? await readFile(file).then((b) => (b.includes(0) ? null : b.toString('utf8')), () => null) : null
        root.texts.set(path, (known = { mtime: st.mtimeMs, size: st.size, text }))
      }
      // A copy can keep the time of what it's a copy of. A time that's still to come says nothing.
      const last = Math.max(st.mtimeMs, st.ctimeMs)
      files.set(path, { mtime: st.mtimeMs, size: st.size, at: last > Date.now() + 1000 ? Math.min(st.mtimeMs, st.ctimeMs) : last, state: state === 'D' ? 'M' : state, blob, now: state === 'D' ? '' : now, torn, text: known.text })
    }
    for (let i = 0; i < list.length; i += 100) await Promise.all(list.slice(i, i + 100).map(one))
    for (const p of root.texts.keys()) if (!files.has(p)) root.texts.delete(p)
    return { at, done: Date.now(), files, head, moves, stash, moved, part }
  }

  /** The newest commit in git's list of its moves, and whether something but commits came in since it was `from` long. */
  private async movesIn(file: string, from: number | null): Promise<{ head: string; size: number; moved: boolean }> {
    // Opening a pipe would wait forever.
    const fh = (await stat(file).catch(() => null))?.isFile() ? await open(file, 'r').catch(() => null) : null
    if (!fh) return { head: '', size: 0, moved: false }
    try {
      const { size } = await fh.stat()
      const start = Math.max(0, from === null || from >= size ? size - 4096 : Math.max(from, size - 65_536))
      const data = Buffer.alloc(size - start)
      await fh.read(data, 0, data.length, start)
      const lines = data.toString('utf8').split('\n').filter(Boolean)
      const head = /^[\da-f]+ ([\da-f]{40,64}) /.exec(lines.at(-1) ?? '')?.[1] ?? ''
      return { head, size, moved: from !== null && (size < from || (size > from && lines.some((l) => !/\tcommit\b/.test(l)))) }
    } finally {
      await fh.close()
    }
  }

  /* ---------- Who changed what ---------- */

  /** The calls that ran at that time and could have changed this file. With `to`: at some time between two looks. */
  private ran(root: Root, path: string, at: number, to?: number): Span[] {
    const tree = worktreeOf(path)
    return [...this.spans.values()].filter((s) => {
      const end = Math.max(s.end ?? Infinity, s.tail)
      // What was over before a look began is in it.
      if (s.held || (to === undefined ? s.start - SLACK_MS > at || end + SLACK_MS < at : s.start >= to || end <= at)) return false
      if (s.path) return key(s.path) === key(path)
      if (s.names.has(key(path))) return true
      return s.folders.some((f) => (within(f, path) || within(root.dir, f)) && (worktreeOf(f) === tree || leadsTo(s.command, root.dir)))
    })
  }

  private decide(path: string, ran: Span[], at: number): Pick<FileChange, 'kind' | 'who'> & { alone: Span | null } | null {
    if (!ran.length || ran.every((s) => s.user)) return null
    const people = (list: Span[]): Doer[] => [...new Map(list.filter((s) => !s.user).map((s) => [doer(s), { sessionId: s.sessionId, agent: s.agent }])).values()]
    const quick = ran.filter((s) => !s.user && !s.weak && !s.wentOn && (s.end ?? Infinity) + SLACK_MS >= at && at - s.start <= LONG_MS)
    const named = ran.filter((s) => s.names.has(key(path)))
    const who = people([...quick, ...ran])
    const one = people(named)
    const only = who.length === 1 && !ran.some((s) => s.user)
    if (one.length === 1 && !named.some((s) => s.user)) return { kind: 'sure', who: one, alone: only ? named[0] : null }
    if (only) return { kind: quick.length ? 'sure' : 'maybe', who, alone: quick[0] ?? null }
    return { kind: quick.length && !ran.some((s) => s.user) ? 'team' : 'maybe', who, alone: null }
  }

  /** Give what's new since the look before to whoever's command it was. */
  private async sort(root: Root, was: Look | null, now: Look): Promise<void> {
    type Got = { path: string; whole: string; at: number; is: Seen | null; was: Seen | undefined } & NonNullable<ReturnType<FileTrace['decide']>>
    const found: Got[] = []
    const gits: Got[] = []
    for (const [path, a] of now.files) {
      const b = was?.files.get(path)
      if (a.state === 'D' || (b && b.state !== 'D' && b.mtime === a.mtime && b.size === a.size)) continue
      const whole = join(root.dir, path)
      const ran = this.ran(root, whole, a.at)
      if (!ran.length || ran.some((s) => s.path)) continue // an edit tool's file is on record already
      const d = this.decide(whole, ran, a.at)
      if (!d) continue
      const got = { path, whole, at: a.at, is: a, was: b, ...d }
      const moves = now.moved || ran.some((s) => GIT_MOVES.test(s.command))
      // What git put there was in its store first; what somebody wrote and then added or committed came there after.
      if (a.now) { if (await this.addedAfter(root, a, moves)) found.push(got) }
      else if (moves) { if (!a.torn) gits.push(got) }
      else found.push(got)
    }
    if (gits.length) found.push(...(await this.notFromGit(root, gits)))
    if (was) {
      /** Whose it was when only the looks before and after it say when: a file that's gone, or moved here with its folder. */
      const between = (path: string, is: Seen | null, was: Look, b: Seen | undefined) => {
        const whole = join(root.dir, path)
        const ran = this.ran(root, whole, was.at, now.done).filter((s) => !s.path)
        const d = this.decide(whole, ran, now.at)
        if (!d) return
        const named = ran.some((s) => s.names.has(key(whole)))
        if (!named && (now.moved || ran.some((s) => GIT_MOVES.test(s.command)))) return
        const s = d.alone
        const all = !!s && was.at >= s.asked && !s.wasHeld && now.at - (s.end ?? now.at) < 3000 && now.at - s.start <= LONG_MS
        if (d.kind === 'sure' && !named && !all) d.kind = 'maybe'
        found.push({ path, whole, at: now.at, is, was: b, ...d, alone: all ? s : null })
      }
      const gone = [...now.files].filter(([p, a]) => a.state === 'D' && was.files.get(p)?.state !== 'D').map(([p]) => p)
      if (!now.part && !was.part) for (const [p, b] of was.files) if (b.state !== 'D' && !now.files.has(p) && !(await lstat(join(root.dir, p)).catch(() => null))) gone.push(p)
      for (const p of gone) between(p, null, was, was.files.get(p) ?? now.files.get(p))
      const names = new Set(gone.map(nameOf))
      if (names.size && !was.part) for (const [p, a] of now.files) if (a.state !== 'D' && !a.now && a.at < was.at && !was.files.has(p) && names.has(nameOf(p))) between(p, a, was, undefined)
    }
    if (!found.length) return
    const stay = new Set(await staying(root.dir, found.map((f) => f.path)))
    const out: FileChange[] = []
    const many = found.length > MAX_WRITTEN
    for (const f of found) {
      if (f.is && !stay.has(f.path)) continue
      const change: FileChange = { path: f.whole, at: f.at, kind: f.kind, who: f.who, added: 0, removed: 0, lines: [], bulk: many }
      const before = many || !was || (f.is?.state === 'F' && now.part) ? null : await this.textBefore(root, f.is, f.was)
      const text = !f.is ? '' : f.is.state === 'F' && !many ? await this.read(f.whole, f.is) : f.is.text
      if (f.is && before && before.replace(/\r\n/g, '\n') === text?.replace(/\r\n/g, '\n')) continue // only touched
      // Lines count when nobody else can have written some of them since the look before.
      const s = f.alone
      if (s && was && was.at >= s.asked && before !== null && text !== null) {
        const others = this.ran(root, f.whole, was.at, now.at).some((o) => o.path || o.user || doer(o) !== doer(s))
        const d = others ? null : diffLines(linesOf(before), linesOf(text))
        if (d) Object.assign(change, d)
      }
      out.push(change)
    }
    if (out.length) this.heard(out)
  }

  /** Whether git got this file's contents after they were written, by `git add` or a commit. */
  private async addedAfter(root: Root, a: Seen, moved: boolean): Promise<boolean> {
    const st = await stat(join(root.git!.objects, a.now.slice(0, 2), a.now.slice(2))).catch(() => null)
    // Packed away: then it isn't new, as a rule.
    if (!st) return !moved
    // Git also marks what it had already as new when it's added again, so after a pull the day it came counts.
    return (moved && st.birthtimeMs ? st.birthtimeMs : st.mtimeMs) >= a.mtime - SLACK_MS
  }

  /** Those whose contents git never had: a stash that comes back isn't anybody's work. */
  private async notFromGit<T extends { whole: string; is: Seen | null }>(root: Root, list: T[]): Promise<T[]> {
    const long = (root.last?.head.length ?? 40) > 40
    const names: string[][] = []
    for (const f of list) {
      const data = f.is!.size <= 5_000_000 ? await readFile(f.whole).catch(() => null) : null
      const hash = (b: Buffer) => createHash(long ? 'sha256' : 'sha1').update(`blob ${b.length}\0`).update(b).digest('hex')
      // Git may keep other line ends than the ones in the folder.
      names.push(data ? [hash(data), ...(data.includes('\r\n') && !data.includes(0) ? [hash(Buffer.from(data.toString('latin1').replace(/\r\n/g, '\n'), 'latin1'))] : [])] : [])
    }
    const said = (await git(root.dir, [], ['cat-file', '--batch-check=%(objectname)'], names.flat().join('\n') + '\n'))?.split('\n') ?? null
    if (!said) return []
    const has = new Set(said.filter((l) => l && !l.includes(' ')))
    return list.filter((_, i) => names[i].length && !names[i].some((n) => has.has(n)))
  }

  /** Null when nobody can say. */
  private async textBefore(root: Root, is: Seen | null, was: Seen | undefined): Promise<string | null> {
    if (was && was.state !== 'D') return was.text ?? (is || !was.blob ? null : this.stored(root, was.blob))
    return is && !is.blob ? '' : this.stored(root, (is ?? was)?.blob ?? '')
  }

  private async read(file: string, s: Seen): Promise<string | null> {
    return s.size > MAX_TEXT ? null : readFile(file).then((b) => (b.includes(0) ? null : b.toString('utf8')), () => null)
  }

  /** The text git has for a file that hadn't been changed before. */
  private async stored(root: Root, blob: string): Promise<string | null> {
    if (!blob) return null
    const text = await git(root.dir, [], ['cat-file', 'blob', blob])
    return text === null || text.length > MAX_TEXT || text.includes('\0') ? null : text
  }
}

/** One for all studios: two of them can work in the same folder. */
export const trace = /* @__PURE__ */ new FileTrace()

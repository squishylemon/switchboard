// Which files a command changed. The edit tools say what they change; a command doesn't, so this looks at
// the changed files of the folder right before and right after it, and compares.
//
// A file only counts as somebody's when its last change falls into their command and nobody else had a call
// running just then that could have changed it. Otherwise it stays open: no name is better than a wrong one.
// What git puts there itself (checkout, pull, stash …) is nobody's work.
//
// Looking must not run anything. Git compares contents with the folder's own filters, which are programs
// named in its settings, so git is only asked for lists and for what it has stored; the comparing is done here.
import { readFile, stat } from 'node:fs/promises'
import { isAbsolute, join, resolve } from 'node:path'
import { folderKey } from '../shared/projects'
import { EDIT_TOOLS } from '../shared/tools'
import { git, isSecret, staying, walk } from './officeRepo'

export const SHELLS = new Set(['Bash', 'PowerShell'])
/** More changed files than this at once are unpacked, installed or generated, not written. */
const MAX_CHANGED = 200
/** With more files open than this, or an index this big, looking would take too long at every command. */
const MAX_DIRTY = 1500
const MAX_INDEX = 6_000_000
const MAX_WALK = 2000
const SLOW_MS = 1500
const REST_MS = 10 * 60_000
/** A command waits this long for the look before it, and no longer. */
const PATIENCE_MS = 300
const MAX_TEXT = 400_000
const MAX_TEXTS = 20_000_000
/** Commands that a result never came for. */
const LOST_MS = 6 * 3_600_000
/** Clocks and file times are rounded. */
const SLACK_MS = 3

/** Git commands that put files there which somebody else wrote, or wrote before. */
const GIT_MOVES = /\bgit(?:\.exe)?["']?\s+(?:(?:-[cC]\s*(?:"[^"]*"|'[^']*'|\S+)|--?[\w-]+(?:=\S+)?)\s+)*(?:checkout|switch|restore|reset|stash|pull|merge|rebase|cherry-pick|revert|clone|worktree|submodule|clean|read-tree|checkout-index|bisect|am|lfs|sparse-checkout)\b|\b(?:gh|glab)\s+(?:pr|mr|repo)\s+(?:checkout|clone|sync)\b/i

const READERS = new Set('cd ls dir cat type head tail wc grep rg egrep fgrep sort uniq cut tr nl stat du df diff cmp basename dirname realpath pwd echo printf sleep true false test [ which where whoami date sha256sum md5sum jq get-content get-childitem select-string test-path measure-object select-object get-item get-location start-sleep write-output'.split(' '))
const GIT_READS = /^git\s+(?:--no-pager\s+)?(?:-C\s+\S+\s+)?(?:status|diff|log|show|ls-files|grep|blame|rev-parse|diff-files|cat-file)\b(?!.*\s--(?:output|ext-diff|textconv))/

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

export interface FileChange {
  /** The whole path. */
  path: string
  added: number
  removed: number
  /** Starting with + or -. */
  lines: string[]
}

interface Seen {
  mtime: number
  size: number
  /** When it was last changed or put there. */
  at: number
  /** 'M'odified and 'D'eleted since git's index, 'N'ot in git; 'F': no git here. */
  state: 'M' | 'D' | 'N' | 'F'
  /** What git's index has. */
  blob: string
  /** Null: not text, too big, or not for reading. */
  text: string | null
}

interface Look {
  at: number
  files: Map<string, Seen>
  /** Changes whenever git moves its branch or its stash. */
  marks: string
}

interface Root {
  dir: string
  looking: Promise<Look | null> | null
  next: Promise<Look | null> | null
  /** No looks until then: too big or too slow. */
  rests: number
  git: { index: string; marks: string[] } | null | undefined
  texts: Map<string, { mtime: number; size: number; text: string | null }>
  /** What was given to somebody already, as it was then. */
  given: Map<string, { mtime: number; size: number; when: number; text: string | null }>
  settling: Promise<unknown>
}

/** A tool call that may change files, from start to end. */
interface Span {
  id: string
  who: string
  sessionId: string
  folder: string
  start: number
  end: number | null
  /** The one file it changes; without it, it could be any. */
  path: string | null
  command: string
  /** It waits for the user, so nothing runs yet. */
  held: boolean
  wasHeld: boolean
  /** Its call was answered, but it goes on in the background. */
  background: boolean
  over: (() => void)[]
}

const key = (path: string) => folderKey(path).toLowerCase()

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
  /** The look before each command. */
  private looks = new Map<string, { root: Root; at: number; look: Promise<Look | null> }>()

  /* ---------- Who does what, and when ---------- */

  /** A tool call began, in any session. */
  begin(id: string, who: string, sessionId: string, folder: string, name: string, input: any): void {
    if (this.spans.has(id)) return
    const edit = EDIT_TOOLS.has(name)
    const command = SHELLS.has(name) ? String(input?.command ?? '') : ''
    if (!edit && !name.startsWith('mcp__') && (!command || onlyReads(command))) return
    const file = edit ? String(input?.file_path ?? input?.notebook_path ?? '') : ''
    this.add({ id, who, sessionId, folder, path: file ? resolve(folder || '.', file) : null, command })
  }

  private add(s: Pick<Span, 'id' | 'who' | 'sessionId' | 'folder' | 'path' | 'command'>): Span {
    const now = Date.now()
    // Those that ended before everything that still runs can't matter to anybody any more.
    for (const [id, o] of this.spans) if (o.end === null && !o.background && now - o.start > LOST_MS) this.end(id)
    const oldest = Math.min(now, ...[...this.spans.values()].filter((o) => o.end === null).map((o) => o.start)) - 60_000
    for (const [id, o] of this.spans) if (o.end !== null && o.end < oldest) this.spans.delete(id)
    const span: Span = { ...s, start: this.looks.get(s.id)?.at ?? now, end: null, held: false, wasHeld: false, background: false, over: [] }
    this.spans.set(s.id, span)
    return span
  }

  /** The user is asked first, or it doesn't run at all. */
  hold(id: string): void {
    const s = this.spans.get(id)
    if (s && s.end === null) s.held = s.wasHeld = true
  }

  allowed(id: string): void {
    const s = this.spans.get(id)
    if (s?.held) Object.assign(s, { held: false, start: Date.now() })
  }

  /** A command goes on after its call was answered, or the user runs one of their own (`folder`). */
  background(id: string, on: boolean, sessionId = '', folder = ''): void {
    const s = this.spans.get(id)
    if (on) {
      if (s) s.background = true
      else if (folder) this.add({ id, who: 'user', sessionId, folder, path: null, command: '' }).background = true
    } else if (s) {
      s.background = false
      this.end(id)
    }
  }

  /** The call was answered. */
  end(id: string): void {
    const s = this.spans.get(id)
    if (!s || s.end !== null || s.background) return
    s.end = Date.now()
    for (const f of s.over.splice(0)) f()
  }

  /** A session's process is gone. */
  gone(sessionId: string): void {
    for (const s of this.spans.values()) if (s.sessionId === sessionId && s.who !== 'user') this.background(s.id, false)
  }

  /* ---------- Looking ---------- */

  /** Look at a folder before a command runs in it. Null when there's nothing to wait for. */
  before(id: string, folder: string, command: string): Promise<void> | null {
    if (onlyReads(command) || GIT_MOVES.test(command)) return null
    const root = this.root(folder)
    if (Date.now() < root.rests) return null
    const at = Date.now()
    const look = this.look(root)
    this.looks.set(id, { root, at, look })
    // It can't have started before this was asked.
    const span = this.spans.get(id)
    if (span) span.start = at
    if (this.looks.size > 200) this.looks.delete(this.looks.keys().next().value!)
    return Promise.race([look.then(() => {}), new Promise<void>((r) => setTimeout(r, PATIENCE_MS))])
  }

  private root(dir: string): Root {
    const k = key(dir)
    let r = this.roots.get(k)
    if (!r) {
      this.roots.set(k, (r = { dir, looking: null, next: null, rests: 0, git: undefined, texts: new Map(), given: new Map(), settling: Promise.resolve() }))
      if (this.roots.size > 12) this.roots.delete(this.roots.keys().next().value!)
    }
    return r
  }

  /** One at a time; whoever asks meanwhile shares the next one, which starts after they asked. */
  private look(root: Root): Promise<Look | null> {
    if (!root.looking) {
      const now = this.take(root).catch(() => null).finally(() => { if (root.looking === now) root.looking = null })
      return (root.looking = now)
    }
    return (root.next ??= root.looking.then(() => {
      root.next = null
      return this.look(root)
    }))
  }

  private async take(root: Root): Promise<Look | null> {
    const at = Date.now()
    if (at < root.rests) return null
    const rest = () => { root.rests = Date.now() + REST_MS; root.texts.clear(); return null }
    const ask = (...args: string[]) => git(root.dir, [], args)
    const size = (f: string) => stat(f).then((s) => `${s.mtimeMs} ${s.size}`, () => '')
    if (root.git === undefined) {
      const out = (await ask('rev-parse', '--absolute-git-dir', '--git-common-dir'))?.split(/\r?\n/)
      const common = out?.[1] ? (isAbsolute(out[1]) ? out[1] : resolve(root.dir, out[1])) : ''
      root.git = out?.[0] ? { index: join(out[0], 'index'), marks: [join(out[0], 'HEAD'), join(out[0], 'logs', 'HEAD'), join(common, 'refs', 'stash'), join(common, 'logs', 'refs', 'stash')] } : null
    }
    const list: [string, Seen['state'], string][] = []
    let marks = ''
    if (root.git) {
      if (await stat(root.git.index).then((s) => s.size > MAX_INDEX, () => false)) return rest()
      const [changed, fresh, ...m] = await Promise.all([
        ask('diff-files', '--raw', '-z', '--no-abbrev', '--no-renames', '--ignore-submodules=all', '--relative'),
        ask('ls-files', '-z', '--others', '--exclude-standard'),
        ...root.git.marks.map(size)
      ])
      if (changed === null || fresh === null) return null
      marks = m.join('\n')
      const parts = changed.split('\0')
      // ":100644 100644 <blob> <zeros> M", then the path. Links and submodules (12…, 16…) aren't files.
      for (let i = 0; i + 1 < parts.length; i += 2) {
        const [, mode, blob, state] = /^:(\d+) \d+ ([\da-f]+) [\da-f]+ (\w)/.exec(parts[i]) ?? []
        if (mode?.startsWith('10') && (state === 'M' || state === 'D')) list.push([parts[i + 1], state, blob])
      }
      for (const f of fresh.split('\0')) if (f && !f.endsWith('/')) list.push([f, 'N', ''])
      if (list.length > MAX_DIRTY) return rest()
    } else {
      const { files, more } = await walk(root.dir)
      if (more || files.length > MAX_WALK) return rest()
      for (const f of files) list.push([f, 'F', ''])
    }
    const files = new Map<string, Seen>()
    let kept = [...root.texts.values()].reduce((n, t) => n + (t.text?.length ?? 0), 0)
    const one = async ([path, state, blob]: (typeof list)[number]) => {
      if (isSecret(path)) return
      if (state === 'D') return void files.set(path, { mtime: 0, size: 0, at: 0, state, blob, text: null })
      const file = join(root.dir, path)
      const st = await stat(file).catch(() => null)
      if (!st?.isFile()) return
      let known = root.texts.get(path)
      if (known?.mtime !== st.mtimeMs || known.size !== st.size) {
        kept -= known?.text?.length ?? 0
        const read = state !== 'F' && st.size <= MAX_TEXT && kept + st.size <= MAX_TEXTS
        if (read) kept += st.size
        const text = read ? await readFile(file).then((b) => (b.includes(0) ? null : b.toString('utf8')), () => null) : null
        root.texts.set(path, (known = { mtime: st.mtimeMs, size: st.size, text }))
      }
      files.set(path, { mtime: st.mtimeMs, size: st.size, at: Math.max(st.mtimeMs, st.ctimeMs), state, blob, text: known.text })
    }
    for (let i = 0; i < list.length; i += 100) await Promise.all(list.slice(i, i + 100).map(one))
    for (const p of root.texts.keys()) if (!files.has(p)) root.texts.delete(p)
    if (Date.now() - at > SLOW_MS) rest()
    return { at, files, marks }
  }

  /* ---------- Who changed what ---------- */

  /** The files a command changed that are surely its own. Waits until it's really over. */
  async settle(id: string): Promise<FileChange[]> {
    const span = this.spans.get(id)
    const first = this.looks.get(id)
    this.looks.delete(id)
    if (!span || !first || span.path || GIT_MOVES.test(span.command)) return []
    if (span.end === null) await new Promise<void>((done) => { span.over.push(done) })
    const { root } = first
    const after = this.look(root)
    const mine = root.settling.then(async () => this.compare(root, span, await first.look, await after))
    root.settling = mine.catch(() => {})
    return mine
  }

  private async compare(root: Root, span: Span, was: Look | null, now: Look | null): Promise<FileChange[]> {
    if (!was || !now || was.marks !== now.marks) return []
    const end = span.end!
    const near = (a: string, b: string) => { const [x, y] = [key(a) + '/', key(b) + '/']; return !a || !b || x.startsWith(y) || y.startsWith(x) }
    const others = [...this.spans.values()].filter((o) => o !== span && !o.held && o.start <= end && (o.end ?? Infinity) >= span.start && (o.path ? true : o.who !== span.who && near(o.folder, span.folder)))
    const free = others.every((o) => o.path)
    const found: { path: string; now: Seen | null; was: Seen | undefined }[] = []
    for (const [path, a] of now.files) {
      const b = was.files.get(path)
      if (a.state === 'D') {
        // Nothing says when a file went away.
        if (b?.state !== 'D' && free && !span.wasHeld) found.push({ path, now: null, was: b ?? { ...a, text: null } })
        continue
      }
      if (a.at < span.start - SLACK_MS || a.at > end + SLACK_MS) continue
      const given = root.given.get(path)
      if (given?.mtime === a.mtime && given.size === a.size) continue
      const whole = key(join(root.dir, path))
      if (others.some((o) => o.start - SLACK_MS <= a.at && a.at <= (o.end ?? Infinity) + SLACK_MS && (!o.path || key(o.path) === whole))) continue
      found.push({ path, now: a, was: b })
    }
    if (free && !span.wasHeld) {
      for (const [path, b] of was.files) if (b.state !== 'D' && !now.files.has(path) && !(await stat(join(root.dir, path)).catch(() => null))) found.push({ path, now: null, was: b })
    }
    if (!found.length || found.length > MAX_CHANGED) return []
    const stay = new Set(await staying(root.dir, found.map((f) => f.path)))
    const out: FileChange[] = []
    for (const f of found) {
      if (!stay.has(f.path) && f.now) continue
      const path = join(root.dir, f.path)
      const given = root.given.get(f.path)
      if (!f.now && given && !given.mtime && given.when >= was.at) continue // two commands of theirs at once
      // Null when nobody can say.
      const before = given && given.when >= was.at ? given.text
        : f.was && f.was.at >= span.start - SLACK_MS ? null // the command was faster than the look
          : f.was && f.was.state !== 'D' ? f.was.text ?? (f.now ? null : await this.stored(root, f.was))
            : f.now?.state === 'N' || f.now?.state === 'F' ? ''
              : await this.stored(root, f.now ?? f.was!)
      const text = !f.now ? '' : f.now.state === 'F' ? await this.read(path, f.now) : f.now.text
      root.given.set(f.path, { mtime: f.now?.mtime ?? 0, size: f.now?.size ?? 0, when: now.at, text: f.now ? f.now.text : '' })
      if (root.given.size > 1000) root.given.delete(root.given.keys().next().value!)
      if (f.now && before !== null && before !== '' && before.replace(/\r\n/g, '\n') === text?.replace(/\r\n/g, '\n')) continue // only touched
      // With somebody else at work in the meantime, some of the lines could be theirs.
      const sure = free && !others.some((o) => key(o.path!) === key(path))
      const d = sure && before !== null && text !== null ? diffLines(linesOf(before), linesOf(text)) : null
      out.push({ path, added: d?.added ?? 0, removed: d?.removed ?? 0, lines: d?.lines ?? [] })
    }
    return out
  }

  private async read(file: string, s: Seen): Promise<string | null> {
    return s.size > MAX_TEXT ? null : readFile(file).then((b) => (b.includes(0) ? null : b.toString('utf8')), () => null)
  }

  /** The text git has for a file that hadn't been changed before. */
  private async stored(root: Root, s: Seen): Promise<string | null> {
    if (!s.blob) return null
    const text = await git(root.dir, [], ['cat-file', 'blob', s.blob])
    return text === null || text.length > MAX_TEXT || text.includes('\0') ? null : text
  }
}

/** One for all studios: two of them can work in the same folder. */
export const trace = /* @__PURE__ */ new FileTrace()

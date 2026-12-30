// Which files a command line writes to by name: `sed -i … a.ts`, `… > b.txt`, `Set-Content c.md`, a short
// Python or Node script that opens one. Nothing is run and nothing is guessed: names that only the shell
// knows ($FILE, *.ts) are left out.
import { isAbsolute, join, resolve } from 'node:path'
import { programOf } from '../shared/commands.ts'

interface Word { text: string; /** All of it was in quotes or it has nothing for the shell to fill in. */ plain: boolean }
interface Part { words: Word[]; /** Files its output goes to. */ out: Word[]; /** What's typed into it (<<EOF). */ typed: string; /** What comes before it. */ after: string }

/** The commands in a line, with ( and ) as parts of their own. */
function partsOf(text: string): Part[] {
  const out: Part[] = []
  const fresh = (after: string): Part => ({ words: [], out: [], typed: '', after })
  let part = fresh('')
  let word: Word | null = null
  let to: 'out' | 'skip' | null = null
  const docs: { part: Part; end: string; tabs: boolean }[] = []
  const push = () => {
    if (word) { if (to === 'out') part.out.push(word); else if (!to) part.words.push(word) }
    if (word) to = null
    word = null
  }
  const next = (after: string) => { push(); to = null; if (part.words.length || part.out.length) { out.push(part); part = fresh(after) } else if (after !== ';' || !part.after) part.after = after }
  const add = (c: string, plain = true) => { word ??= { text: '', plain: true }; word.text += c; if (!plain) word.plain = false }
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    const rest = text.slice(i, i + 200)
    let m: RegExpExecArray | null
    if (c === "'" || c === '"') {
      const here = !word && text[i - 1] === '@' ? text.indexOf(`\n${c}@`, i) : -1
      let end = here
      if (end < 0) { end = i + 1; while (end < text.length && text[end] !== c) end += c === '"' && (text[end] === '\\' || text[end] === '`') ? 2 : 1 }
      const inside = text.slice(i + 1, end)
      add(c === '"' && here < 0 ? inside.replace(/\\(["\\$`])/g, '$1') : inside, c === "'" || !/[$`]/.test(inside))
      i = here < 0 ? end : end + 2
    } else if ((c === '\\' || c === '`') && /^.\r?\n/.test(rest)) { push(); i += rest[1] === '\r' ? 2 : 1 }
    else if (c === '\\' && /[\s"'()&;|<>$]/.test(rest[1] ?? '')) add(text[++i])
    else if (c === '#' && !word) { while (i + 1 < text.length && text[i + 1] !== '\n') i++ }
    else if ((m = /^<<(-?)[ \t]*(['"]?)([A-Za-z_]\w*)\2/.exec(rest))) { push(); docs.push({ part, end: m[3], tabs: !!m[1] }); i += m[0].length - 1 }
    else if ((m = /^(?:\d|&|\*)?>>?(?:&\d|\|)?/.exec(rest)) && (!word || c === '>')) {
      push()
      // 2>&1 goes nowhere else.
      to = /&\d$/.test(m[0]) ? null : 'out'
      i += m[0].length - 1
    } else if (c === '<') { push(); to = 'skip' }
    else if (c === '\n') {
      next(';')
      for (const d of docs.splice(0)) {
        const end = new RegExp(`^${d.tabs ? '\\t*' : ''}${d.end}[ \\t]*\\r?$`, 'm').exec(text.slice(i + 1))
        d.part.typed = text.slice(i + 1, end ? i + 1 + end.index : undefined)
        i = end ? i + end.index + end[0].length : text.length
      }
    } else if (c === ';') next(';')
    else if (c === '&' || c === '|') { const two = rest[1] === c; if (two) i++; next(two ? c + c : c) }
    else if (/\s/.test(c)) push()
    else if (c === '(' || c === ')') { const { after } = part; next(';'); out.push({ words: [{ text: c, plain: true }], out: [], typed: '', after: c === '(' ? part.after || after : ';' }); part = fresh(';') }
    else add(c, !/[$`*?{}[\]~%]/.test(c) || (c === '~' && !!word))
  }
  next('')
  return out
}

/** A path as Windows writes it: Git Bash says /c/Users for C:/Users. Null when only the shell knows it. */
function placeOf(w: Word | undefined, cwd: string | null): string | null {
  if (!w?.plain || !w.text || w.text.length > 1000 || /[\0\n]|^-$|^&/.test(w.text)) return null
  let p = w.text
  if (process.platform === 'win32') {
    p = p.replace(/^\/(?:mnt\/|cygdrive\/)?([a-z])(?=\/|$)/i, '$1:/')
    if (/^[\\/]/.test(p) || /^(nul|con)$/i.test(p)) return null // /dev/null, /tmp, and other computers
  } else if (p.startsWith('/dev/')) return null
  const at = isAbsolute(p) ? resolve(p) : cwd ? resolve(cwd, p) : null
  // `cd a; cd a; …` can go on for very long.
  return at && at.length <= 4000 ? at : null
}

const PY_OPEN = /\bopen\(\s*(?:[rR]?(['"])([^'"\n]+)\1|([A-Za-z_]\w*))\s*,\s*(?:mode\s*=\s*)?['"][rb+]*[wax]/g
const PY_PATH = /\bPath\(\s*[rR]?(['"])([^'"\n]+)\1\s*\)\s*\.write_(?:text|bytes)\(/g
const PY_VAR = /\b([A-Za-z_]\w*)\.write_(?:text|bytes)\(/g
const JS_WRITE = /\b(?:write|append)File(?:Sync)?\(\s*(?:(['"`])([^'"`\n$]+)\1|([A-Za-z_$][\w$]*))\s*,/g

/** Files a short script opens to write in, as far as their names are written in it. */
function inScript(code: string, js: boolean): string[] {
  const known = new Map<string, string | null>()
  const named = (v: string): string | null => {
    // Every name is a search of its own, so a few are enough.
    if (!known.has(v)) known.set(v, known.size < 50 ? search(v) : null)
    return known.get(v)!
  }
  const search = (v: string): string | null => {
    const all = [...code.matchAll(new RegExp(`(?<![\\w$.])${v.replace(/\$/g, '\\$')}\\s*=(?!=)\\s*(?:(?:pathlib\\.)?Path\\(\\s*)?(?:[rR]?(['"])([^'"\\n]+)\\1)?`, 'g'))]
    // Set once, and not in a loop.
    return all.length === 1 && all[0][2] && !new RegExp(`\\bfor\\s[^\\n:]{0,200}\\b${v.replace(/\$/g, '\\$')}\\b`).test(code) ? all[0][2] : null
  }
  const out: (string | null)[] = []
  for (const re of js ? [JS_WRITE] : [PY_OPEN, PY_PATH]) for (const m of code.matchAll(re)) out.push(m[2] ?? named(m[3]))
  if (!js) for (const m of code.matchAll(PY_VAR)) out.push(named(m[1]))
  return out.filter((p): p is string => !!p).map((p) => p.replace(/\\\\/g, '\\'))
}

/** The words that aren't options. `takes`: options with a word of their own after them. */
function plainArgs(args: Word[], takes: RegExp = /^$/): Word[] {
  const out: Word[] = []
  for (let i = 0; i < args.length; i++) {
    if (args[i].text === '--') return [...out, ...args.slice(i + 1)]
    if (/^-./.test(args[i].text)) { if (takes.test(args[i].text)) i++ } else out.push(args[i])
  }
  return out
}

const PS_VALUE = /^-(?:value|encoding|inputobject|itemtype|type|filter|include|exclude|width|delimiter|erroraction|ea|stream)$/i
const psArg = (args: Word[], name: RegExp): Word | undefined => args[args.findIndex((a) => name.test(a.text)) + 1 || args.length]

/** What one program writes to, removes or puts somewhere else. */
function targetsOf(name: string, args: Word[], typed: string): { files: (Word | undefined)[]; to?: Word; from?: Word[] } {
  const has = (re: RegExp) => args.some((a) => re.test(a.text))
  switch (name) {
    case 'sed': {
      if (!has(/^(-[a-zA-Z]*i|--in-place)/)) return { files: [] }
      const script = has(/^(-[a-zA-Z]*[ef]$|--expression|--file)/)
      // BSD's -i has a word of its own for the copy: sed -i '' s/a/b/ file
      return { files: plainArgs(args.filter((a) => a.text), /^(-[a-zA-Z]*[ef]|--expression|--file)$/).slice(script ? 0 : 1) }
    }
    case 'perl': return { files: has(/^-[a-zA-Z0-9]*i/) && has(/^-[a-zA-Z0-9]*e$/) ? plainArgs(args, /^-[a-zA-Z0-9]*e$/) : [] }
    case 'tee': case 'touch': case 'rm': case 'unlink': case 'truncate': return { files: plainArgs(args, /^(-[srdt]|--size|--reference|--date)$/) }
    case 'cp': case 'mv': case 'install': {
      if (has(/^(-t|--target-directory)/)) return { files: [] }
      const all = plainArgs(args)
      return { files: name === 'mv' ? all.slice(0, -1) : [], to: all.at(-1), from: all.slice(0, -1) }
    }
    case 'git': {
      const all = plainArgs(args, /^-[cC]$/)
      if (has(/^(-C|--cached|-n|--dry-run)$/)) return { files: [] }
      if (all[0]?.text === 'rm') return { files: all.slice(1) }
      return all[0]?.text === 'mv' ? { files: all.slice(1, -1), to: all.at(-1), from: all.slice(1, -1) } : { files: [] }
    }
    case 'set-content': case 'sc': case 'add-content': case 'ac': case 'clear-content': case 'out-file': case 'tee-object': case 'new-item': case 'ni': case 'remove-item': case 'ri': case 'del': case 'erase':
      if (/^(new-item|ni)$/.test(name) && has(/^(directory|junction|symboliclink)$/i)) return { files: [] }
      return { files: [psArg(args, /^-(?:literal|file)?path$/i) ?? plainArgs(args, PS_VALUE)[0]] }
    case 'copy-item': case 'copy': case 'move-item': case 'move': {
      const all = plainArgs(args, PS_VALUE)
      const from = psArg(args, /^-(?:literal)?path$/i) ?? all[0]
      return { files: name.startsWith('move') ? [from] : [], to: psArg(args, /^-destination$/i) ?? all[1], from: from ? [from] : [] }
    }
  }
  if (/^(python[\d.]*|py|node|bun|deno|tsx)$/.test(name)) {
    const js = !/^py/.test(name)
    const at = args.findIndex((a) => (js ? /^(-e|--eval|-p|--input-type=.*)$/ : /^-c$/).test(a.text))
    const code = typed || (at >= 0 ? args[at + 1]?.text : '') || ''
    return { files: inScript(code, js).map((text) => ({ text, plain: true })) }
  }
  return { files: [] }
}

/** Whoever names more files than this has a list, and it's cut off. */
const MAX_NAMES = 2000

/** Those that hardly ever fail, so that what comes after && did run. */
const SAFE = /^(cd|pushd|set-location|sl|mkdir|echo|printf|true|set|export|sleep)$/
const SKIP = new Set(['sudo', 'time', 'nohup', 'exec', 'command', 'then', 'do', 'env'])
const OPENS = new Set(['if', 'while', 'until', 'case', 'for'])
const CLOSES = new Set(['fi', 'done', 'esac'])
/** Nothing says where these end. PowerShell's if and for have no end either, so nothing after them counts. */
const ENDLESS = new Set(['foreach', 'function', 'try', 'catch', 'switch', '{'])

/**
 * The whole paths of the files a command writes to, removes or moves. `sure`: only those it did write to
 * when it ended without an error, so not what may have been skipped.
 */
export function writtenBy(command: string, cwd: string | null, sure = false, depth = 0): string[] {
  if (command.length > 200_000) return []
  const found = new Set<string>()
  const parts = partsOf(command)
  const before: (string | null)[] = []
  /** The last of the commands that && ties to the end: they all ran. */
  let tied = parts.length - 1
  while (tied > 0 && ['&&', '|'].includes(parts[tied].after)) tied--
  let ran = true
  /** How many branches and loops it's in: what's in there may never have run. */
  let inside = 0
  parts.forEach((part, i) => {
    if (found.size > MAX_NAMES) return
    let words = part.words
    if (part.after !== '&&' && part.after !== '|' && part.after !== '||') ran = true
    else if (part.after === '||') ran = false
    const first = words.findIndex((w) => !SKIP.has(w.text) && !/^\w+=/.test(w.text))
    if (first) words = first < 0 ? [] : words.slice(first)
    const name = programOf(words[0]?.text ?? '')
    const args = words.slice(1)
    if (name === '(') return void before.push(cwd)
    if (name === ')') return void (before.length && (cwd = before.pop()!))
    if (OPENS.has(name)) inside++
    else if (CLOSES.has(name)) inside--
    else if (ENDLESS.has(name)) inside = Infinity
    const counts = !sure || (inside <= 0 && (ran || i >= tied) && part.after !== '||')
    if (counts) {
      for (const w of part.out) { const p = placeOf(w, cwd); if (p) found.add(p) }
      const shell = /^(bash|sh|zsh|powershell|pwsh|cmd)$/.test(name) ? args.findIndex((a) => /^(-l?c|-command|\/\/?c)$/i.test(a.text)) : -1
      if (shell >= 0 && depth < 2) for (const p of writtenBy(args.slice(shell + 1).map((a) => a.text).join(' '), cwd, sure, depth + 1)) found.add(p)
      const t = targetsOf(name, args, part.typed)
      for (const w of t.files) { const p = placeOf(w, cwd); if (p) found.add(p) }
      const to = placeOf(t.to, cwd)
      // Into a folder, or to a new name: whoever asks knows which of them there are.
      if (to) for (const p of [to, ...(t.from ?? []).filter((f) => f.plain).map((f) => join(to, f.text.split(/[\\/]/).filter(Boolean).pop() ?? ''))]) found.add(p)
    }
    if (/^(cd|pushd|set-location|sl|chdir)$/.test(name)) cwd = placeOf(args.find((a) => !/^-./.test(a.text)), cwd)
    else if (name === 'popd') cwd = null
    if (!SAFE.test(name)) ran = false
  })
  return [...found]
}

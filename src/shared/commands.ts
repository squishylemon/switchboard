// Takes a command line apart into the programs it runs, for whoever wants to know what really happens
// (devices.ts, main/officeNet.ts). Good enough for bash and PowerShell; it never runs anything.

export interface Command {
  /** The program in lower case, without its folder and .exe: "adb". */
  program: string
  /** The program as it was written. */
  path: string
  args: string[]
  /** What comes after it: ';' (also for a new line), '&&', '||', '|', '&' or '' for the end. */
  then: string
}

/** Words that only start another command. */
const WRAPPERS = new Set(['sudo', 'time', 'env', 'nohup', 'exec', 'command', 'then', 'do', 'else', 'if', 'while', 'until', '!', '(', '{', '&', 'winpty', 'stdbuf', 'xvfb-run'])
const LAUNCHERS = new Set(['start', 'start-process', 'open', 'xdg-open', 'invoke-item', 'ii', 'saps'])

/** The text without what's typed into a program (<<EOF … EOF, @'…'@): that's content, not commands. */
function withoutContent(text: string): string {
  return text
    .replace(/@(['"])\r?\n[\s\S]*?\n\1@/g, "''")
    .replace(/<<-?\s*(['"]?)([A-Za-z_]\w*)\1([^\n]*)\n[\s\S]*?(?:\n[ \t]*\2(?=\s*(?:\n|$|\)))|$)/g, '$3')
}

function split(text: string): { words: string[]; then: string }[] {
  const out: { words: string[]; then: string }[] = []
  let words: string[] = []
  let word: string | null = null
  let quote = ''
  const push = () => { if (word !== null) words.push(word); word = null }
  const end = (then: string) => { push(); if (words.length) out.push({ words, then }); else if (out.length && then !== ';') out[out.length - 1].then = then; words = [] }
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    const next = text[i + 1]
    if (quote) {
      if (c === quote) quote = ''
      else if (c === '\\' && quote === '"' && (next === '"' || next === '\\' && text[i + 2] === '"')) word += text[++i]
      else word += c
    } else if (c === '"' || c === "'") { quote = c; word ??= '' }
    // A backslash is part of a Windows path, unless there's something to escape.
    else if ((c === '\\' || c === '`') && (next === '\n' || next === '\r')) { i++; if (next === '\r' && text[i + 1] === '\n') i++; push() }
    else if (c === '\\' && /[\s"'()&;|<>$]/.test(next ?? '')) word = (word ?? '') + text[++i]
    else if (c === '#' && word === null) { while (i + 1 < text.length && text[i + 1] !== '\n') i++ }
    else if (c === '\n' || c === ';') end(';')
    // 2>&1 and &> only move the output.
    else if (c === '&' && (text[i - 1] === '>' || next === '>')) word = (word ?? '') + c
    else if (c === '&' || c === '|') { if (next === c) i++; end(next === c ? c + c : c) }
    else if (/\s/.test(c)) push()
    else if ((c === '(' || c === ')') && word === null) end(';')
    else if (c === '$' && next === '(') { i++; end(';') }
    else word = (word ?? '') + c
  }
  end('')
  return out
}

export const programOf = (path: string): string => (path.split(/[\\/]/).pop() ?? '').replace(/\.(exe|cmd|bat|ps1|sh|app|appimage)$/i, '').toLowerCase()

/** The programs a command line runs, in order. */
export function commandsIn(text: unknown, depth = 0): Command[] {
  if (typeof text !== 'string') return []
  return split(withoutContent(text.slice(0, 20_000))).flatMap(({ words, then }): Command[] => {
    let w = [...words]
    for (;;) {
      const p = programOf(w[0] ?? '')
      if (/^\w+=/.test(w[0] ?? '') || WRAPPERS.has(p)) w = w.slice(1)
      else if (p === 'timeout' && /^\d/.test(w[1] ?? '')) w = w.slice(2)
      else if (p === 'cmd' && /^\/\/?[ck]$/i.test(w[1] ?? '')) w = w.slice(2)
      else if (LAUNCHERS.has(p) && w.length > 1) {
        // start "title" /b program …, Start-Process -FilePath program …
        const rest = w.slice(1).filter((x, i) => !/^(\/\/?[a-z]+|-FilePath|-a)$/i.test(x) && !(i === 0 && x === ''))
        if (!rest.length || rest.length === w.length) break
        w = rest
      } else break
    }
    // bash -c "…", powershell -Command "…"
    const shell = /^(bash|sh|zsh|powershell|pwsh|wsl)$/.test(programOf(w[0] ?? '')) ? w.findIndex((x) => /^-(l?c|command)$/i.test(x)) : -1
    if (shell > 0 && depth < 3) {
      const inner = commandsIn(w.slice(shell + 1).join(' '), depth + 1)
      if (inner.length) inner[inner.length - 1].then = then
      return inner
    }
    return w[0] ? [{ program: programOf(w[0]), path: w[0], args: w.slice(1), then }] : []
  })
}

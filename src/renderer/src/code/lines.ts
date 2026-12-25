/** Text to rows: line diffs, git patches and the numbered output of the Read tool. */

export interface Row { kind: ' ' | '+' | '-' | '@'; text: string; /** Its line in the old and the new text; -1 for none. */ a: number; b: number }

/** The lines that changed between two texts, with the ones they share in place. */
export function diffRows(before: string, after: string): Row[] {
  const a = before === '' ? [] : before.split('\n')
  const b = after === '' ? [] : after.split('\n')
  let start = 0
  while (start < a.length && start < b.length && a[start] === b[start]) start++
  let end = 0
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++
  const same = (i: number, j: number): Row => ({ kind: ' ', text: a[i], a: i, b: j })
  const out: Row[] = []
  for (let i = 0; i < start; i++) out.push(same(i, i))
  const [n, m] = [a.length - start - end, b.length - start - end]
  let i = 0
  let j = 0
  const dels: Row[] = []
  const adds: Row[] = []
  const flush = () => { out.push(...dels.splice(0), ...adds.splice(0)) }
  const del = () => dels.push({ kind: '-', text: a[start + i], a: start + i++, b: -1 })
  const add = () => adds.push({ kind: '+', text: b[start + j], a: -1, b: start + j++ })
  if (n && m && n * m <= 1_000_000) {
    // Longest common subsequence, from the end
    const w = m + 1
    const len = new Uint16Array((n + 1) * w)
    for (let y = n - 1; y >= 0; y--) for (let x = m - 1; x >= 0; x--) len[y * w + x] = a[start + y] === b[start + x] ? len[(y + 1) * w + x + 1] + 1 : Math.max(len[(y + 1) * w + x], len[y * w + x + 1])
    while (i < n && j < m) {
      if (a[start + i] === b[start + j]) { flush(); out.push(same(start + i++, start + j++)) }
      else if (len[(i + 1) * w + j] >= len[i * w + j + 1]) del()
      else add()
    }
  }
  while (i < n) del()
  while (j < m) add()
  flush()
  for (let k = end; k > 0; k--) out.push(same(a.length - k, b.length - k))
  return out
}

/** A patch as git prints it. `file` is the one it changes, when it's only one. */
export function patchRows(text: string): { rows: Row[]; code: string; file: string | null } {
  const files = new Set<string>()
  const code: string[] = []
  // Inside a hunk, "--- a" is a removed line that starts with two dashes, not a file name.
  let inside = !/^@@ /m.test(text)
  const rows = text.split('\n').map((line, n): Row => {
    if (line.startsWith('diff ')) inside = false
    if (!inside && line && !line.startsWith('@@')) {
      const f = /^\+\+\+ (?:b\/)?([^\t]+)/.exec(line)?.[1]
      if (f && f !== '/dev/null') files.add(f)
      code.push('')
      return { kind: '@', text: line, a: -1, b: -1 }
    }
    if (line.startsWith('@@')) {
      inside = true
      code.push('')
      return { kind: '@', text: line, a: -1, b: -1 }
    }
    const kind = line[0] === '+' || line[0] === '-' ? line[0] : ' '
    const body = kind !== ' ' || line[0] === ' ' ? line.slice(1) : line
    code.push(body)
    return { kind, text: body, a: n, b: n }
  })
  return { rows, code: code.join('\n'), file: files.size === 1 ? [...files][0] : null }
}

/** What the Read tool prints: "  12→code" or "12<tab>code". Null when it's something else. */
export function numbered(text: string): { first: number; code: string; rest: string } | null {
  const lines = text.split('\n')
  const code: string[] = []
  let first = 0
  for (const line of lines) {
    const m = /^\s*(\d+)(?:\t|→)(.*)$/s.exec(line)
    if (!m || (code.length && Number(m[1]) !== first + code.length)) break
    if (!code.length) first = Number(m[1])
    code.push(m[2].replace(/\r$/, ''))
  }
  return code.length ? { first, code: code.join('\n'), rest: lines.slice(code.length).join('\n').trim() } : null
}

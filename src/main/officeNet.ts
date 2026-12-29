// What people in the office use the network for, from what they really run: web and search tools,
// connectors, commands that reach out, and their talk with Claude. Kept in memory only.
//
// Addresses can hold logins, keys and tokens. They're taken out here, before anything is kept.
import { commandsIn, type Command } from '../shared/commands.ts'
import { connectorLabel } from '../shared/connectors.ts'
import type { NetEntry } from '../shared/office'
import { COMMAND_TOOLS } from '../shared/tools.ts'

const KEEP = 200
type Use = Pick<NetEntry, 'kind' | 'host' | 'what'>

/** Things that look like a key: known beginnings, and long runs of letters and digits mixed. */
const SECRET = /\b(?:sk|pk|rk|ghp|gho|ghu|ghs|ghr|github_pat|glpat|xox[a-z]|npm|pypi|hf|AKIA|ASIA|AIza|ya29|eyJ)[-_A-Za-z0-9.]{10,}|\b(?=[A-Za-z_-]*\d)(?=[\d_-]*[A-Za-z])[A-Za-z0-9_-]{28,}\b|\b(?=[A-Za-z]*\d)(?=\d*[A-Za-z])[A-Za-z0-9]{20,}\b/g
const NAMED = /\b((?:api[-_ ]?key|access[-_ ]?key|token|secret|passw(?:or)?d|pwd|auth(?:orization)?|bearer|basic|session(?:id)?|signature|sig|credential)s?)(?:\s*[=:]\s*(?:bearer\s+|basic\s+)?\S+|(?<=bearer|basic)\s+\S{8,}|\s+(?=[\w-]*\d)(?=[\w-]*[a-z])[\w-]{12,})/gi

/* ---------- In files ---------- */

/** Keys and tokens that can't be anything else. SECRET is too eager for source code. */
const TOKEN = /(?<![\w-])(?:sk-[\w-]{20,}|[srp]k_(?:live|test)_\w{10,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_\w{20,}|glpat-[\w-]{16,}|xox[a-z]-[\w-]{10,}|xapp-[\w-]{10,}|npm_[A-Za-z0-9]{30,}|pypi-[\w-]{40,}|hf_[A-Za-z0-9]{30,}|(?:AKIA|ASIA)[A-Z0-9]{16}|AIza[\w-]{30,}|ya29\.[\w-]{20,}|AGE-SECRET-KEY-1\w{20,}|eyJ[\w-]{8,}\.[\w-]{8,}(?:\.[\w-]*)?)/g
const HOOK = /(hooks\.slack\.com\/(?:services|workflows)\/|discord(?:app)?\.com\/api\/(?:v\d+\/)?webhooks\/)[\w/-]{10,}/g
const PRIVATE_KEY = /(-----BEGIN [A-Z0-9 ]{0,40}PRIVATE KEY(?: BLOCK)?-----)([\s\S]*?)(-----END [A-Z0-9 ]{0,40}PRIVATE KEY(?: BLOCK)?-----|$(?![\s\S]))/g
/** A line of nothing but base64: a part of a key without its first line. Checksums have only hex. */
const BASE64 = /^[ \t]*(?![0-9a-f]+\r?$)[A-Za-z0-9+/]{60,}={0,2}(?=\r?$)/gm
const LOGIN = /(:\/\/[^\s:@/"'`]{0,64}:)([^\s@/"'`]{3,200})(?=@)/g
/** NAME=value the way .env files have it. */
const SETTING = /^((?:export |set )?((?:[A-Z0-9]+_){0,6}(?:PASSWORD|PASSWD|PASSPHRASE|PASS|PWD|SECRET|TOKEN|CREDENTIALS?|APIKEY|KEY|AUTH|DSN)(?:_(?:BASE|ID|PROD|DEV|TEST|LOCAL|\d+))?)=)(?![=$\s]|\r?$)(.+?)(?=\r?$)/gm
/** apiKey: "value", and password = value without quotes when it's letters and digits mixed. */
const VALUE = /((?:api[-_]?key|access[-_]?key|secret[-_]?key|private[-_]?key|token|secret|passw(?:or)?d|passphrase|pwd|credential)s?["'`]?\]?[ \t]{0,4}(?::=|=>|[:=])[ \t]{0,4})(?:(["'`])([^"'`\s]{8,400})\2|([^\s"'`(){}[\]<>,;.$]{8,400})(?=\r?$))/gim
/** The password in a connection string: "Server=db;User=me;Password=value;". */
const CONNECTION = /\b((?:password|pwd|accountkey|sharedaccesskey)[ \t]*=[ \t]*)(\\?"[^"\r\n]{1,400}"|'[^'\r\n]{1,400}'|&quot;[^"\r\n]{1,400}?&quot;|[^;"'`\r\n]{1,400})/gi
const CONNECTS = /(?:^|[;"'`>=\s])(?:server|data source|host|addr|address|database|initial catalog|user id|uid|user|username|accountname|endpoint|sharedaccesskeyname)[ \t]*=/im
/** What else is on the line around a match. */
const around = (text: string, at: number, end: number) => text.slice(Math.max(0, at - 500), at).split('\n').pop()! + '\n' + text.slice(end, end + 500).split('\n')[0]
const mixed = (s: string) => /\d/.test(s) && /[a-z]/i.test(s)

/** The text of a file without private keys, tokens and passwords. The lines stay where they are. */
export const hideSecrets = (text: string): string => text
  .replace(PRIVATE_KEY, (_, from: string, key: string, to: string) => from + key.replace(/[^\r\n]+/g, '…') + to)
  .replace(BASE64, '…').replace(HOOK, '$1…').replace(TOKEN, '…')
  .replace(LOGIN, (all, before: string, pass: string) => (/^[$\{<%]/.test(pass) ? all : before + '…'))
  .replace(CONNECTION, (all, before: string, pass: string, at: number, whole: string) => {
    const line = around(whole, at, at + all.length)
    return line.includes(';') && !/^[$\{<%]/.test(pass) && CONNECTS.test(line) ? before + '…' : all
  })
  .replace(SETTING, '$1…')
  .replace(VALUE, (all, before: string, q: string | undefined, quoted: string | undefined, bare: string | undefined) => {
    const v = quoted ?? bare ?? ''
    return mixed(v) && !/\$\{|:\/\//.test(v) ? before + (q ?? '') + '…' + (q ?? '') : all
  })

/** Text without what could be a secret. */
export const clean = (s: string, max = 120): string => {
  const t = s.slice(0, 2000).replace(/[a-z][a-z\d+.-]*:\/\/[^\s"'<>]+/gi, (u) => address(u)?.text ?? '…').replace(NAMED, '$1 …').replace(SECRET, '…').replace(/[\x00-\x1f\x7f\s]+/g, ' ').trim()
  return t.length > max ? t.slice(0, max - 1).trimEnd() + '…' : t
}

/** An address without its login, query and fragment: https://me:pw@x.com/a?key=1 → x.com and x.com/a. */
export function address(raw: unknown): { host: string; path: string; text: string } | null {
  if (typeof raw !== 'string') return null
  let t = raw.trim()
  // git@github.com:me/repo.git
  const scp = /^(?:[^\s@/\\:]+@)?([\w.-]{2,}):(?!\/\/|[\\/]|\d+(?:\/|$))([^\s?#]+)/.exec(t)
  if (scp && (t.includes('@') || scp[1].includes('.'))) t = `ssh://${scp[1]}/${scp[2]}`
  if (!/^[a-z][a-z\d+.-]*:\/\//i.test(t)) t = `http://${t}`
  try {
    const u = new URL(t)
    if (!u.hostname || /\s/.test(u.hostname) || u.protocol === 'file:') return null
    const host = u.host.toLowerCase().slice(0, 100)
    let path = u.pathname
    try { path = decodeURIComponent(path) } catch { /* as it is */ }
    // A key can be a part of the path, too.
    path = path.replace(/[?#].*$/s, '').split('/').map((p) => (/^(bot)?\d{6,}:|^[^/]{60,}$/.test(p) ? '…' : p.replace(SECRET, '…'))).join('/').replace(/[\x00-\x1f\x7f\s]+/g, ' ').replace(/\/$/, '')
    const short = path.length > 80 ? path.slice(0, 79) + '…' : path
    return { host, path: short, text: host + short }
  } catch {
    return null
  }
}

/** Options of curl and wget whose next word isn't the address. */
const TAKES = /^(-[A-Za-z]*[oXHduAebFTmwxKQrYyzCcEPtUOa]|--(output|request|header|data|data-raw|data-binary|data-urlencode|json|user|user-agent|referer|cookie|cookie-jar|form|form-string|upload-file|max-time|connect-timeout|write-out|proxy|config|retry|retry-delay|cert|key|cacert|url-query|resolve|oauth2-bearer|output-document|directory-prefix|post-data|post-file|password|http-user|http-password|tries|timeout))$/

function fetched(c: Command): { url: NonNullable<ReturnType<typeof address>>; file: boolean } | null {
  let file = c.program !== 'curl'
  for (let i = 0; i < c.args.length; i++) {
    const a = c.args[i]
    if (c.program === 'curl' && /^(-[A-Za-z]*[oO]|--output|--remote-name(-all)?)$/.test(a)) file = true
    const named = /^(?:--url|-uri)$/i.test(a) ? c.args[i + 1] : /^--url=(.+)/.exec(a)?.[1]
    if (named) return wrap(named, file || c.args.some((x) => /^-outfile$/i.test(x)))
    // -O of wget takes a name, curl's doesn't.
    if (TAKES.test(a) && !(c.program === 'curl' && /^-[A-Za-z]*O$/.test(a))) { i++; continue }
    if (a.startsWith('-') || a.startsWith('$') || /^\d*[<>]/.test(a)) { if (/^\d*[<>]+$/.test(a)) i++; continue }
    if (/^([a-z][a-z\d+.-]*:\/\/|localhost\b|[\w-]+(\.[\w-]+)+([:/]|$)|\d+\.\d+\.\d+\.\d+)/i.test(a)) return wrap(a, file || c.args.slice(i).some((x) => /^(-[A-Za-z]*[oO]|--output|-outfile)$/i.test(x)))
  }
  return null
}
const wrap = (u: string, file: boolean) => { const url = address(u); return url && { url, file } }

/** Local addresses never leave the computer. */
const LOCAL = /^(localhost|127\.|0\.0\.0\.0|\[::1\])/

const GIT = new Set(['fetch', 'pull', 'push', 'clone', 'ls-remote'])
const PACKAGES: Record<string, RegExp> = {
  npm: /^(i|install|ci|add|update|up|publish|audit|view|outdated)$/, pnpm: /^(i|install|add|update|up|publish|dlx|fetch)$/, yarn: /^(install|add|up|upgrade|dlx)$/, bun: /^(i|install|add|update)$/,
  pip: /^(install|download)$/, pip3: /^(install|download)$/, uv: /^(sync|add|lock)$/, poetry: /^(install|add|update|lock)$/, cargo: /^(install|fetch|update|add|publish)$/, go: /^(get|install)$/, gem: /^(install|update)$/, bundle: /^(install|update)$/, composer: /^(install|require|update)$/,
  dotnet: /^(restore|add)$/, brew: /^(install|update|upgrade)$/, apt: /^(install|update|upgrade)$/, 'apt-get': /^(install|update|upgrade)$/, winget: /^(install|upgrade)$/, choco: /^(install|upgrade)$/, scoop: /^(install|update)$/
}

function ofCommand(c: Command): Use | null {
  const { program: p } = c
  // Programs take options before their verb: git -C folder fetch.
  const verbs = c.args.filter((a, i) => !a.startsWith('-') && !(p === 'git' && /^(-C|-c)$/.test(c.args[i - 1] ?? '')) && !/^--?\S*(otp|auth|token|pass|secret|key)[^=]*$/i.test(c.args[i - 1] ?? ''))
  if (p === 'curl' || p === 'wget' || p === 'iwr' || p === 'irm' || p === 'invoke-webrequest' || p === 'invoke-restmethod') {
    const f = fetched(c)
    return f && !LOCAL.test(f.url.host) ? { kind: f.file ? 'download' : 'web', host: f.url.host, what: f.url.text } : null
  }
  if (p === 'git') {
    if (!GIT.has(verbs[0]) && !(verbs[0] === 'submodule' && verbs[1] === 'update')) return null
    const to = verbs.slice(1).map((v) => (/:\/\/|@.+:|^[\w.-]+\.\w+:/.test(v) ? address(v) : null)).find(Boolean)
    return { kind: 'git', host: to?.host ?? '', what: `git ${verbs[0]}${to ? ` ${to.path.replace(/^\//, '').replace(/\.git$/, '')}` : verbs[1] && /^[\w.-]{1,30}$/.test(verbs[1]) ? ` ${clean(verbs[1])}` : ''}` }
  }
  if (p === 'gh') return verbs[0] && !/^(help|version|config|alias|completion|extension)$/.test(verbs[0]) && !(verbs[0] === 'auth' && verbs[1] !== 'refresh') ? { kind: 'git', host: '', what: clean(`gh ${verbs.slice(0, 2).filter((v) => /^[a-z-]+$/.test(v)).join(' ')}`) } : null
  const python = /^(python3?|py)$/.test(p) && c.args[0] === '-m' && /^pip3?$/.test(c.args[1] ?? '')
  const tool = python ? 'pip' : p
  const rest = python ? verbs.slice(1) : verbs
  if (Object.hasOwn(PACKAGES, tool)) {
    if (!(tool === 'yarn' && !rest.length) && !PACKAGES[tool].test(rest[0] ?? '')) return null
    // Local folders and files, and whatever holds an address, aren't names.
    const names = rest.slice(1).filter((n) => /^@?[\w][\w./-]*(\[[\w,]+\])?([@=~^<>!]=?[\w.^~*-]+)*$/.test(n) && !/^\.{0,2}[\\/]/.test(n))
    return { kind: 'packages', host: '', what: clean([tool, rest[0] ?? 'install', ...names.slice(0, 4), ...(names.length > 4 ? [`and ${names.length - 4} more`] : [])].join(' ')) }
  }
  if (p === 'adb') {
    const at = c.args.indexOf('connect')
    const to = at >= 0 ? address(c.args[at + 1]) : null
    return to ? { kind: 'device', host: to.host, what: 'adb connect' } : null
  }
  if (p === 'ssh' || p === 'scp' || p === 'sftp') {
    const skip = /^-[bcDEeFIiJLlmOopQRSWw]$/
    const names = c.args.filter((a, i) => !a.startsWith('-') && !skip.test(c.args[i - 1] ?? ''))
    // For scp, the side with a colon is the other computer; one letter is a drive.
    const to = p === 'scp' ? names.map((n) => /^(?:[^\s@/\\]+@)?([\w.-]{2,}):/.exec(n)?.[1]).find(Boolean) : /^(?:ssh:\/\/)?(?:[^\s@/]+@)?([\w.-]+)/.exec(names[0] ?? '')?.[1]
    return to ? { kind: 'device', host: to.toLowerCase(), what: p } : null
  }
  return null
}

/** What a tool call uses the network for: nothing, one thing, or several in one command. */
export function netUses(name: string, input: any, most = 8): { uses: Use[]; /** The call does nothing else, so its time and result are theirs. */ alone: boolean } {
  if (name === 'WebFetch') {
    const a = address(input?.url)
    return { uses: a ? [{ kind: 'web', host: a.host, what: a.text }] : [], alone: true }
  }
  if (name === 'WebSearch') return { uses: [{ kind: 'search', host: '', what: clean(String(input?.query ?? '')) }], alone: true }
  const mcp = /^mcp__(.+?)__(.+)$/.exec(name)
  if (mcp) return { uses: [{ kind: 'connector', host: connectorLabel(mcp[1]), what: mcp[2].replace(/_+/g, ' ').trim().slice(0, 80) }], alone: true }
  if (!COMMAND_TOOLS.has(name)) return { uses: [], alone: true }
  const commands = commandsIn(input?.command).filter((c) => c.program !== 'cd' && c.program !== 'set-location')
  return { uses: commands.map(ofCommand).filter((u) => u !== null).slice(0, most), alone: commands.length === 1 && !input?.run_in_background }
}

const UNIT: Record<string, number> = { bytes: 1, b: 1, kb: 1e3, kib: 1024, mb: 1e6, mib: 1024 ** 2, gb: 1e9, gib: 1024 ** 3 }

/** What the output says about where it went and how much came: git, wget and pip tell. */
function said(e: NetEntry, output: string): void {
  if (e.kind === 'git' && !e.host) {
    const to = /^(?:From|To)\s+(\S+)/m.exec(output)?.[1] ?? /https?:\/\/github\.com\/\S+/.exec(output)?.[0]
    const a = to && /:|\.\w+\//.test(to) && !/^([a-z]:[\\/]|[./\\])/i.test(to) ? address(to) : null
    if (a) e.host = a.host
  }
  const size = (re: RegExp) => [...output.matchAll(re)].reduce((n, m) => n + Number(m[1].replace(',', '.')) * (UNIT[(m[2] ?? 'bytes').toLowerCase()] ?? 0), 0)
  const n = e.kind === 'git' ? size(/(?:Receiving|Writing) objects: 100% \(\d+\/\d+\), ([\d.]+) (bytes|KiB|MiB|GiB)/g) : e.kind === 'download' ? size(/saved \[(\d+)(?:\/\d+)?\]/g) : e.kind === 'packages' ? size(/Downloading \S+ \(([\d.]+) ([kMG]i?B|bytes)\)/g) : 0
  if (n) e.bytes = Math.round(n)
}

export class NetLog {
  private by = new Map<string, NetEntry[]>()
  /** The entry of each API message that's still growing. */
  private talk = new Map<string, NetEntry>()

  /** Newest first. */
  of(who: unknown): NetEntry[] {
    return [...(this.by.get(String(who)) ?? [])].reverse()
  }

  private add(who: string, e: NetEntry): NetEntry {
    const list = this.by.get(who) ?? []
    list.push(e)
    list.splice(0, list.length - KEEP)
    this.by.set(who, list)
    return e
  }

  /** A tool call began. Returns what it uses the network for. */
  begin(who: string, name: string, input: any): NetEntry[] {
    const at = Date.now()
    return netUses(name, input).uses.map((u) => this.add(who, { at, ...u, ms: null, bytes: null, tokens: null, ok: null }))
  }

  /** The call wasn't allowed to run, or not yet, so nothing went out. */
  drop(who: string, list: NetEntry[]): void {
    const all = this.by.get(who)
    if (all && list.length) this.by.set(who, all.filter((e) => !list.includes(e)))
  }

  /** It has a result. In a command that does more, it isn't known which part took the time or failed. */
  end(list: NetEntry[], name: string, input: any, output: string, failed: boolean): void {
    const { alone } = netUses(name, input)
    for (const e of list) {
      if (alone) Object.assign(e, { ms: Date.now() - e.at, ok: !failed })
      if (list.length === 1) said(e, output.slice(0, 200_000))
    }
  }

  /** Tokens of an API message so far. */
  claude(who: string, messageId: string, tokens: number): void {
    const known = this.talk.get(messageId)
    if (known) return void (known.tokens = tokens)
    this.talk.set(messageId, this.add(who, { at: Date.now(), kind: 'claude', host: 'api.anthropic.com', what: 'An answer from Claude', ms: null, bytes: null, tokens, ok: true }))
    if (this.talk.size > 50) this.talk.delete(this.talk.keys().next().value!)
  }

  /** Where an answer came from, newest first. */
  hosts(): string[] {
    return [...new Set([...this.by.values()].flat().filter((e) => e.ok && e.host && ['web', 'download', 'git', 'device'].includes(e.kind)).sort((a, b) => b.at - a.at).map((e) => e.host))]
  }

  forget(who: string): void {
    this.by.delete(who)
  }

  clear(): void {
    this.by.clear()
  }
}

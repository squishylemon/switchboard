// Which ports listen on this computer, for whom, whose they are, and whether the system's firewall lets
// other devices in. It only reads: it never opens, closes or tries a port, never looks at another device,
// and needs no administrator rights. What can't be told without them is null or "unknown", never a guess.
//
// Only TCP. A UDP socket doesn't say whether it waits for others or for an answer, so a list would mislead.
// Command lines aren't read, because they can hold passwords.
import { execFile } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { oneKiller } from './leftovers.ts'
import type { NetworkKind, Port, PortFirewall, PortList } from '../shared/ports'

export interface Listener { address: string; port: number; pids: number[]; /** Its name, where the list of ports tells. */ program: string | null }
export interface Proc { pid: number; parent: number; /** ms */ born: number; name: string; path: string | null }

/* ---------- Which ports ---------- */

/** 0.0.0.0:80, [::1]:80, [fe80::1%12]:80, *:80 and, on macOS, 127.0.0.1.80. */
export function splitAddress(text: string): { address: string; port: number } | null {
  const m = /^(.*)[:.](\d+)$/.exec(text)
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 65535) return null
  const address = m[1].replace(/^\[|\]$/g, '').replace(/%.*$/, '').replace(/^::ffff:(?=\d+\.)/i, '')
  return { address: address === '' ? '*' : address, port: Number(m[2]) }
}

/** `netstat -ano`. The word for "listening" is translated, but only a listening socket has port 0 on the other side. */
export function readNetstat(text: string): Listener[] {
  return [...text.matchAll(/^\s*TCP\s+(\S+)\s+(?:0\.0\.0\.0|\[::\]):0\s+\S.*?\s(\d+)\s*$/gm)].flatMap((m) => {
    const a = splitAddress(m[1])
    return a ? [{ ...a, pids: [Number(m[2])], program: null }] : []
  })
}

/** `lsof -Fpcn` on macOS: p<pid>, c<name>, then n<address> for each socket. */
export function readLsof(text: string): Listener[] {
  const out: Listener[] = []
  let pid = 0, program: string | null = null
  for (const line of text.split('\n')) {
    const v = line.slice(1)
    if (line[0] === 'p') { pid = Number(v); program = null }
    else if (line[0] === 'c') program = v
    else if (line[0] === 'n') {
      const a = splitAddress(v)
      if (a) out.push({ ...a, pids: [pid], program })
    }
  }
  return out
}

/** `netstat -anW -p tcp` on macOS. It has everybody's ports, but not whose they are. */
export const readMacNetstat = (text: string): Listener[] =>
  [...text.matchAll(/^tcp\S*\s+\d+\s+\d+\s+(\S+)\s+\S+\s+LISTEN\b/gm)].flatMap((m) => {
    const a = splitAddress(m[1])
    return a ? [{ ...a, pids: [], program: null }] : []
  })

/** `ss -Hltnp` on Linux. */
export const readSs = (text: string): Listener[] =>
  [...text.matchAll(/^LISTEN\s+\d+\s+\d+\s+(\S+)\s+\S+(.*)$/gm)].flatMap((m) => {
    const a = splitAddress(m[1])
    return a ? [{ ...a, pids: [...new Set([...m[2].matchAll(/pid=(\d+)/g)].map((x) => Number(x[1])))], program: /\(\("([^"]*)"/.exec(m[2])?.[1] ?? null }] : []
  })

/** /proc/net/tcp and tcp6, for a Linux without ss. Every four bytes of an address are the wrong way round. */
export const readProcNet = (text: string): Listener[] =>
  [...text.matchAll(/^\s*\d+: ([0-9A-F]{8}|[0-9A-F]{32}):([0-9A-F]{4}) \S+ 0A /gm)].flatMap((m) => {
    const bytes = m[1].match(/.{8}/g)!.flatMap((w) => w.match(/../g)!.reverse())
    const mapped = bytes.length === 16 && /^0{20}FFFF$/.test(bytes.slice(0, 12).join(''))
    const four = bytes.length === 4 ? bytes : mapped ? bytes.slice(12) : null
    const six = bytes.join('')
    const address = four ? four.map((b) => parseInt(b, 16)).join('.') : /^0+$/.test(six) ? '::' : /^0+1$/.test(six) ? '::1' : six.toLowerCase().match(/.{4}/g)!.map((x) => x.replace(/^0{1,3}/, '')).join(':')
    const port = parseInt(m[2], 16)
    return port ? [{ address, port, pids: [], program: null }] : []
  })

const isSelf = (a: string): boolean => /^127\./.test(a) || a === '::1'
const isAll = (a: string): boolean => a === '*' || a === '0.0.0.0' || a === '::'

/* ---------- Whose they are ---------- */

/** `ps -axo pid=,ppid=,lstart=,comm=` with LC_ALL=C. On macOS the name is the whole path. */
export const readPs = (text: string): Proc[] =>
  [...text.matchAll(/^\s*(\d+)\s+(\d+)\s+\w{3}\s+(\w{3}\s+\d+\s+[\d:]{8}\s+\d{4})\s+(.+?)\s*$/gm)].map((m) => ({
    pid: Number(m[1]), parent: Number(m[2]), born: Date.parse(m[3]), name: m[4].split('/').pop()!, path: m[4].startsWith('/') ? m[4] : null
  }))

export interface Root { pid: number; session: string }

/** How long after a program was last seen a new one can still count as started by it. */
const UNSEEN = 10 * 60_000

/**
 * What the CLIs started, and what that started. The shell in between is often gone while its server runs on,
 * so what was seen once is remembered. A number can be given to a new process, so a child has to be younger
 * than its parent, and not younger than the moment its parent was seen to be gone.
 */
export class Family {
  private known = new Map<number, { born: number; session: string; gone: number | null; seen: number }>()

  update(procs: Proc[], roots: Root[], now: number): void {
    const alive = new Map(procs.map((p) => [p.pid, p]))
    // Nobody looks for hours sometimes. When it ended isn't known then, and its number can have been somebody else's since.
    for (const [pid, k] of this.known) if (k.gone === null) {
      if (alive.get(pid)?.born === k.born) k.seen = now
      else k.gone = Math.min(now, k.seen + UNSEEN)
    }
    for (const r of roots) {
      const p = alive.get(r.pid)
      if (p) this.known.set(r.pid, { born: p.born, session: r.session, gone: null, seen: now })
    }
    // Parents before children, so one look finds a whole chain.
    for (const p of [...procs].sort((a, b) => a.born - b.born || a.pid - b.pid)) this.find(p, alive, new Set(), now)
    // Whose children are all found by now. A day is more than enough for the rest.
    for (const [pid, k] of this.known) if (k.gone !== null && now - k.gone > 86_400_000) this.known.delete(pid)
  }

  private find(p: Proc, alive: Map<number, Proc>, seen: Set<number>, now: number): string | null {
    const mine = this.known.get(p.pid)
    if (mine && mine.born === p.born) return mine.session
    if (seen.has(p.pid) || p.parent === p.pid) return null
    seen.add(p.pid)
    const above = alive.get(p.parent)
    let session: string | null = null
    if (above && above.born <= p.born) session = this.find(above, alive, seen, now)
    else {
      const was = this.known.get(p.parent)
      if (was && was.gone !== null && was.born <= p.born && p.born <= was.gone) session = was.session
    }
    if (session !== null) this.known.set(p.pid, { born: p.born, session, gone: null, seen: now })
    return session
  }

  of(p: Proc | undefined): string | null {
    const k = p && this.known.get(p.pid)
    return k && k.born === p.born ? k.session : null
  }
}

/* ---------- Windows' firewall ---------- */

export interface Rule {
  allow: boolean
  /** None: in every kind of network. */
  profiles: NetworkKind[]
  /** Null: every port. */
  ports: [number, number][] | null
  app: string | null
  service: string | null
  /** The Store app it's for. */
  family: string | null
  /** The addresses of this computer it's for. */
  local: string[]
  from: 'anywhere' | 'near' | 'listed'
  /** It has a condition that isn't checked here (a user, a named group of ports …). */
  unsure: boolean
}

const KINDS: Record<string, NetworkKind> = { domain: 'domain', private: 'private', public: 'public' }
/** What says nothing about who may come in. A condition that's not in here or below makes a rule unsure. */
const PLAIN = /^(Action|Active|Dir|Name|Desc|EmbedCtxt|Edge|Defer|Platform\d*|LUOwn|Protocol|Profile|App|Svc|PFN|LPort\S*|LA\d\S*|RA\d\S*)$/

/**
 * A rule as the registry has it: v2.33|Action=Allow|Active=TRUE|Dir=In|Protocol=6|LPort=80|App=…|. Null when it
 * isn't an active one for incoming TCP. The usual interface (HNetCfg.FwPolicy2) leaves out that a rule is for
 * one Store app, and then it looks as if it let everybody in everywhere.
 */
export function readRule(text: string): Rule | null {
  const all = text.split('|').slice(1).filter(Boolean).map((x) => [x.slice(0, x.indexOf('=')), x.slice(x.indexOf('=') + 1)])
  const of = (re: RegExp): string[] => all.filter(([k]) => re.test(k)).map(([, v]) => v)
  const one = (key: string): string | null => all.find(([k]) => k === key)?.[1] ?? null
  if (one('Active') !== 'TRUE' || one('Dir') !== 'In' || !['6', '256', null].includes(one('Protocol'))) return null
  const ports: [number, number][] = []
  let unread = false
  const unsure = all.some(([k]) => !PLAIN.test(k)) || !/^(Allow|Block)$/.test(one('Action') ?? '')
  const said = of(/^LPort/)
  for (const v of said) {
    const m = /^(\d+)(?:-(\d+))?$/.exec(v)
    if (m) ports.push([Number(m[1]), Number(m[2] ?? m[1])])
    else if (v === 'RPC-EPMap') ports.push([135, 135])
    else if (v === 'RPC') ports.push([49152, 65535])
    // For web traffic through tunnels: not a port that anybody listens on by itself.
    else if (!/^(IPHTTPS|IPTLS|Teredo|Ply2Disc)/i.test(v)) unread = true
  }
  const remote = of(/^RA\d/)
  // For devices that connect directly, without a network: Wi-Fi Direct, tapping. Common in Windows' own rules,
  // which would otherwise make its file sharing look open to everybody.
  const direct = of(/^TTK/)
  if (direct.length && direct.every((d) => /^(WFD|Proximity)/i.test(d)) && one('Action') === 'Allow') return null
  return {
    allow: one('Action') !== 'Block',
    profiles: of(/^Profile$/).map((p) => KINDS[p.toLowerCase()]).filter(Boolean),
    ports: said.length && !unread ? ports : null,
    app: one('App'), service: one('Svc'), family: one('PFN')?.toLowerCase() ?? null,
    local: of(/^LA\d/).map((a) => a.toLowerCase()),
    from: !remote.length ? 'anywhere' : remote.every((r) => /^LocalSubnet/i.test(r)) ? 'near' : 'listed',
    unsure: unsure || unread
  }
}

/** C:\…\WindowsApps\Name_1.0_x64__hash\a.exe is of the app name_hash. */
export function familyOf(path: string | null): string | null {
  const m = /\\(?:WindowsApps\\([^\\_]+)_[^\\]*_([^\\_]+)|SystemApps\\([^\\_]+)_([^\\_]+))\\/i.exec(path ?? '')
  return m ? `${m[1] ?? m[3]}_${m[2] ?? m[4]}`.toLowerCase() : null
}

export interface Firewall {
  profiles: { kind: NetworkKind; on: boolean; allowsUnlisted: boolean; blocksAll: boolean }[]
  rules: Rule[]
}
type Listens = { port: number; addresses: string[]; pid: number | null; name: string | null; path: string | null; services: string[] }

const expand = (p: string): string => p.replace(/%([^%]+)%/g, (all, n: string) => process.env[n] ?? process.env[n.toUpperCase()] ?? all).toLowerCase()

/** Whether a rule is about this one: yes, no, or null when that can't be told. */
function about(r: Rule, l: Listens): boolean | null {
  if (r.ports && !r.ports.some(([a, b]) => l.port >= a && l.port <= b)) return false
  if (r.family && r.family !== familyOf(l.path)) return false
  if (r.app) {
    const app = expand(r.app)
    if (app === 'system' ? l.pid !== 4 : l.path ? app !== l.path.toLowerCase() : !l.name || app.split('\\').pop() !== `${l.name.toLowerCase()}.exe`) return false
  }
  if (r.service && !(r.service === '*' ? l.services.length : l.services.some((s) => s.toLowerCase() === r.service!.toLowerCase()))) return false
  if (r.unsure) return null
  if (!r.local.length || l.addresses.every((a) => r.local.includes(a.toLowerCase()))) return true
  // Ranges aren't taken apart.
  if (r.local.some((a) => !/^[\d.]+$|^[\da-f:]+$/.test(a))) return null
  const its = through(r, l)
  return its.length ? (r.allow ? true : null) : false
}

/** The addresses a rule opens for one that listens on more than those. */
const through = (r: Rule, l: Listens): string[] =>
  !r.local.length || l.addresses.every((a) => r.local.includes(a.toLowerCase())) ? []
    : r.local.filter((a) => l.addresses.some((x) => x.toLowerCase() === a || x === '*' || x === (a.includes(':') ? '::' : '0.0.0.0')))

const WIDTH = { listed: 0, near: 1, anywhere: 2 } as const

/** What the firewall does in one kind of network. As in Windows, a rule that blocks beats all that allow. */
function verdictIn(p: Firewall['profiles'][number], rules: Rule[], l: Listens): PortFirewall {
  if (!p.on) return { verdict: 'open', from: 'anywhere' }
  if (p.blocksAll) return { verdict: 'closed' }
  const here = rules.filter((r) => !r.profiles.length || r.profiles.includes(p.kind)).map((r) => ({ r, is: about(r, l) })).filter((x) => x.is !== false)
  const blocks = here.filter((x) => !x.r.allow)
  if (blocks.some((x) => x.is && x.r.from === 'anywhere')) return { verdict: 'closed' }
  const allows = here.filter((x) => x.r.allow)
  const widest = (list: typeof allows): PortFirewall['from'] => list.map((x) => x.r.from).sort((a, b) => WIDTH[b] - WIDTH[a])[0]
  const sure = allows.filter((x) => x.is)
  const from = p.allowsUnlisted ? 'anywhere' : widest(sure.filter((x) => !through(x.r, l).length))
  const some = [...new Set(sure.flatMap((x) => through(x.r, l)))]
  if (!from && some.length && !blocks.length && sure.length === allows.length) return { verdict: 'open', from: widest(sure), through: some }
  // Store apps also have permissions of their own, which aren't in these rules.
  if (!from) return { verdict: allows.length || familyOf(l.path) ? 'unknown' : 'closed' }
  return blocks.length ? { verdict: 'unknown' } : { verdict: 'open', from }
}

/** Over all networks this computer is in now. Which of them a connection comes through isn't known. */
export function verdict(f: Firewall | null, l: Listens): PortFirewall {
  if (!f?.profiles.length) return { verdict: 'unknown' }
  const each = f.profiles.map((p) => ({ kind: p.kind, v: verdictIn(p, f.rules, l) }))
  const open = each.filter((x) => x.v.verdict === 'open')
  // "Only in private networks" and "only through this address" have to be sure about the others.
  const sure = each.every((x) => x.v.verdict !== 'unknown')
  if (open.length && (sure || !open.every((x) => x.v.through))) {
    const from = open.map((x) => x.v.from!).sort((a, b) => WIDTH[b] - WIDTH[a])[0]
    const some = open.every((x) => x.v.through) ? [...new Set(open.flatMap((x) => x.v.through!))] : null
    return { verdict: 'open', from, ...(some ? { through: some } : {}), ...(open.length < each.length && sure ? { only: open.map((x) => x.kind) } : {}) }
  }
  return { verdict: !sure ? 'unknown' : 'closed' }
}

/* ---------- macOS' and Linux' firewall ---------- */

/** What `socketfilterfw` answers to --getglobalstate, --getblockall and --listapps, one after the other. */
export function readMacFirewall(text: string): { state: PortList['firewall']; of(path: string | null): PortFirewall } {
  const state = /State = (\d)/.exec(text)?.[1]
  const all = state === '2' || /block(?:ing)? all[^\n]*\b(?:enabled|on)\b|is blocking all/i.test(text)
  const apps = new Map([...text.matchAll(/^\s*\d+\s*:\s*(\/.*?)\s*\n\s*\(\s*(Allow|Block)/gim)].map((m) => [m[1], /allow/i.test(m[2])]))
  return {
    state: state === undefined ? 'unknown' : state === '0' ? 'off' : 'on',
    of(path) {
      if (state === undefined) return { verdict: 'unknown' }
      if (state === '0') return { verdict: 'open', from: 'anywhere' }
      if (all) return { verdict: 'closed' }
      const app = path === null ? undefined : [...apps].find(([a]) => path === a || path.startsWith(`${a}/`))?.[1]
      // Not in the list: whether it's let in depends on its signature and on what the user answered.
      return app === undefined ? { verdict: 'unknown' } : app ? { verdict: 'open', from: 'anywhere' } : { verdict: 'closed' }
    }
  }
}

/* ---------- Reading it ---------- */

/** Runs a program and gives what it says. Rejects when it can't be started or takes too long. */
export type Run = (file: string, args: string[]) => Promise<string>

const run: Run = (file, args) => new Promise((resolve, reject) => {
  execFile(file, args, { windowsHide: true, timeout: 20_000, maxBuffer: 32 * 1024 * 1024, env: { ...process.env, LC_ALL: 'C' } }, (e, out) => {
    // lsof ends with 1 when it finds nothing, or something it may not read.
    if (e && (typeof e.code !== 'number' || e.killed)) reject(e)
    else resolve(out)
  })
})

/** One line per thing, with its kind first and tabs between. Get-CimInstance and ConvertTo-Json would take longer than all of it. */
const WINDOWS = `
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
$t = [string][char]9
$o = [Text.StringBuilder]::new()
foreach ($w in ([wmisearcher]'select ProcessId, ParentProcessId, CreationDate, Name, ExecutablePath from Win32_Process').Get()) {
  if ($w.CreationDate) { [void]$o.AppendLine(('P', $w.ProcessId, $w.ParentProcessId, ([DateTimeOffset][Management.ManagementDateTimeConverter]::ToDateTime($w.CreationDate)).ToUnixTimeMilliseconds(), $w.Name, $w.ExecutablePath) -join $t) }
}
foreach ($w in ([wmisearcher]'select ProcessId, Name, DisplayName from Win32_Service where ProcessId > 0').Get()) { [void]$o.AppendLine(('S', $w.ProcessId, $w.Name, $w.DisplayName) -join $t) }
$f = New-Object -ComObject HNetCfg.FwPolicy2
$now = $f.CurrentProfileTypes
foreach ($p in 1, 2, 4) { if ($now -band $p) { [void]$o.AppendLine(('F', $p, [int]$f.FirewallEnabled($p), [int]$f.DefaultInboundAction($p), [int]$f.BlockAllInboundTraffic($p)) -join $t) } }
$b = 'SYSTEM\\CurrentControlSet\\Services\\SharedAccess\\Parameters\\FirewallPolicy'
foreach ($k in ($b + '\\FirewallRules'), ($b + '\\Mdm\\FirewallRules'), 'SOFTWARE\\Policies\\Microsoft\\WindowsFirewall\\FirewallRules') {
  $r = [Microsoft.Win32.Registry]::LocalMachine.OpenSubKey($k)
  if ($r) { foreach ($n in $r.GetValueNames()) { [void]$o.AppendLine('R' + $t + $r.GetValue($n)) } }
}
[void]$o.AppendLine('.')
[Console]::Out.Write($o.ToString())
`

export interface Details { procs: Proc[]; services: Map<number, { id: string; name: string }[]>; state: PortList['firewall']; of(l: Listens): PortFirewall; whole: boolean }

export function readWindows(text: string): Details {
  const procs: Proc[] = [], services: Details['services'] = new Map(), profiles: Firewall['profiles'] = [], rules: Rule[] = []
  for (const line of text.split(/\r?\n/)) {
    const [kind, ...v] = line.split('\t')
    if (kind === 'P') procs.push({ pid: Number(v[0]), parent: Number(v[1]), born: Number(v[2]), name: v[3].replace(/\.exe$/i, ''), path: v[4] || null })
    else if (kind === 'S') services.set(Number(v[0]), [...(services.get(Number(v[0])) ?? []), { id: v[1], name: v[2] || v[1] }])
    else if (kind === 'F') profiles.push({ kind: v[0] === '1' ? 'domain' : v[0] === '2' ? 'private' : 'public', on: v[1] !== '0', allowsUnlisted: v[2] === '1', blocksAll: v[3] !== '0' })
    else if (kind === 'R') { const r = readRule(v.join('\t')); if (r) rules.push(r) }
  }
  // Cut off, or without rules at all: better "unknown" than "closed".
  const whole = /^\.\r?$/m.test(text) && procs.length > 0 && profiles.length > 0 && rules.length > 0
  const f = whole ? { profiles, rules } : null
  const on = profiles.filter((p) => p.on).length
  return { procs, services, whole, state: !f ? 'unknown' : on === profiles.length ? 'on' : on ? 'partly' : 'off', of: (l) => verdict(f, l) }
}

const NOTHING: Details = { procs: [], services: new Map(), state: 'unknown', of: () => ({ verdict: 'unknown' }), whole: false }
const system32 = (file: string): string => `${process.env.SystemRoot || 'C:\\Windows'}\\System32\\${file}`

export type End = (pid: number, born: number) => Promise<void>

const endOne: End = async (pid, born) => {
  const [file, args, env] = oneKiller(pid, born)
  await new Promise<void>((done) => execFile(file, args, { windowsHide: true, timeout: 20_000, env }, () => done()))
}

/** Here it's one program without what it started: servers take that along when they're asked to end. */
const endUnix: End = async (pid, born) => {
  const same = async () => readPs(await run('ps', ['-o', 'pid=,ppid=,lstart=,comm=', '-p', String(pid)]).catch(() => '')).some((p) => p.pid === pid && p.born === born)
  for (const signal of ['SIGTERM', 'SIGKILL'] as const) {
    if (!(await same())) return
    try { process.kill(pid, signal) } catch { return }
    for (let i = 0; i < 10 && (await same()); i++) await new Promise((r) => setTimeout(r, 200))
  }
}

/** How long programs and firewall rules count as known while the ports stay the same. */
const FRESH = 60_000
/** Asking more often than this gives the same answer. */
const PAUSE = 2000

export class Ports {
  private family = new Family()
  private details: { at: number; key: string; is: Details } | null = null
  private last: PortList | null = null
  private running: Promise<PortList> | null = null

  private system: NodeJS.Platform
  private end: End
  private run: Run
  private clock: () => number

  // Written out, so that node can run the tests without a build.
  constructor(system: NodeJS.Platform = process.platform, runs: Run = run, clock: () => number = Date.now, end: End = system === 'win32' ? endOne : endUnix) {
    this.system = system
    this.run = runs
    this.clock = clock
    this.end = end
  }

  /**
   * The list as it is now. `roots`: the CLI processes that run, with their sessions. While somebody looks at it,
   * every five seconds is fine. Also ask once shortly after a command of Claude's started something in the
   * background, seen or not: a server is only known to be Claude's if it was seen while its shell still ran.
   * Rejects when the ports themselves can't be read.
   */
  look(roots: Root[]): Promise<PortList> {
    if (this.running) return this.running
    if (this.last && this.clock() - this.last.at < PAUSE) return Promise.resolve(this.last)
    this.running = this.read(roots).finally(() => { this.running = null })
    return this.running
  }

  /**
   * Ends the program behind a port, with what it started: only one that a session started, and only if it's still the
   * same program on the same port. The user has said yes by then. Rejects with a sentence for them.
   */
  async stop(port: number, pid: number, born: number, roots: Root[]): Promise<PortList> {
    const fresh = async (): Promise<PortList> => {
      await this.running?.catch(() => { /* asked again below */ })
      this.last = this.details = null
      return this.look(roots)
    }
    const at = (l: PortList) => l.ports.find((p) => p.port === port && p.pid === pid && p.born === born)
    let list = await fresh()
    if (typeof born !== 'number' || !at(list)) throw new Error('Nothing was stopped: what listens there now isn’t the program you saw, or it can’t be told whether Claude started it.')
    await this.end(pid, born)
    for (let i = 0; i < 4; i++) {
      list = await fresh()
      if (!list.ports.some((p) => p.port === port && p.pid === pid)) return list
      await new Promise((r) => setTimeout(r, 300))
    }
    throw new Error('It’s still running, and Switchboard couldn’t stop it. End it in the system’s list of programs.')
  }

  private async read(roots: Root[]): Promise<PortList> {
    const found = await this.listeners()
    const key = JSON.stringify([found.map((l) => [l.address, l.port, l.pids]), roots])
    if (!this.details || this.details.key !== key || this.clock() - this.details.at > FRESH) {
      const is = await (this.system === 'win32' ? this.windows() : this.unix()).catch(() => NOTHING)
      const at = this.clock()
      if (is.procs.length) this.family.update(is.procs, roots, at)
      // What failed is asked again the next time.
      this.details = { at, key: is.whole ? key : '', is }
    }
    const { is } = this.details
    this.last = { at: this.clock(), ports: this.list(found, is, new Set(roots.map((r) => r.pid))), firewall: is.state, details: is.whole }
    return this.last
  }

  private async listeners(): Promise<Listener[]> {
    if (this.system === 'win32') return readNetstat(await this.run(system32('netstat.exe'), ['-ano']))
    if (this.system === 'darwin') {
      const [own, all] = await Promise.all([this.run('/usr/sbin/lsof', ['-nP', '-iTCP', '-sTCP:LISTEN', '-Fpcn']).then(readLsof, () => []), this.run('/usr/sbin/netstat', ['-anW', '-p', 'tcp']).then(readMacNetstat)])
      const known = new Set(own.map((l) => `${isAll(l.address) ? '*' : l.address} ${l.port}`))
      return [...own, ...all.filter((l) => !known.has(`${isAll(l.address) ? '*' : l.address} ${l.port}`))]
    }
    return this.run('ss', ['-Hltnp']).then(readSs, async () => {
      const files = await Promise.all(['/proc/net/tcp', '/proc/net/tcp6'].map((f) => readFile(f, 'utf8').catch(() => null)))
      if (files.every((f) => f === null)) throw new Error('This system doesn’t tell which ports are open.')
      return files.flatMap((f) => readProcNet(f ?? ''))
    })
  }

  private async windows(): Promise<Details> {
    return readWindows(await this.run(system32('WindowsPowerShell\\v1.0\\powershell.exe'), ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(WINDOWS, 'utf16le').toString('base64')]))
  }

  private async unix(): Promise<Details> {
    const procs = readPs(await this.run('ps', ['-axo', 'pid=,ppid=,lstart=,comm=']).catch(() => ''))
    const base = { procs, services: new Map(), whole: procs.length > 0 }
    if (this.system === 'darwin') {
      const said = await Promise.all(['--getglobalstate', '--getblockall', '--listapps'].map((a) => this.run('/usr/libexec/ApplicationFirewall/socketfilterfw', [a]).catch(() => '')))
      const f = readMacFirewall(said.join('\n'))
      return { ...base, state: f.state, of: (l) => f.of(l.path) }
    }
    // Its rules need administrator rights, whichever firewall it is. Only that ufw is on can be read.
    const ufw = await readFile('/etc/ufw/ufw.conf', 'utf8').catch(() => '')
    return { ...base, state: /^\s*ENABLED=yes/im.test(ufw) ? 'on' : 'unknown', of: () => ({ verdict: 'unknown' }) }
  }

  /** One line per port and program: most listen twice, for IPv4 and IPv6. */
  private list(found: Listener[], is: Details, clis: Set<number>): Port[] {
    const procs = new Map(is.procs.map((p) => [p.pid, p]))
    const by = new Map<string, Listener>()
    for (const l of found) {
      const key = `${l.port} ${l.pids[0] ?? ''}`
      const same = by.get(key)
      if (!same) by.set(key, { ...l, pids: [...l.pids] })
      else {
        same.pids.push(...l.pids.filter((p) => !same.pids.includes(p)))
        if (!same.address.split(' ').includes(l.address)) same.address += ` ${l.address}`
      }
    }
    return [...by.values()].map((l): Port => {
      const pid = l.pids[0] ?? null
      const proc = pid === null ? undefined : procs.get(pid)
      const services = (pid === null ? undefined : is.services.get(pid)) ?? []
      const addresses = l.address.split(' ')
      const reach = addresses.some(isAll) ? 'all' : addresses.every(isSelf) ? 'self' : 'address'
      const path = proc?.path ?? null
      const outside = { port: l.port, addresses: addresses.filter((a) => !isSelf(a)), pid, name: proc?.name ?? l.program, path, services: services.map((s) => s.id) }
      return {
        port: l.port, addresses, reach, pid, path,
        program: this.system === 'win32' && pid === 4 ? 'Windows' : proc?.name ?? l.program,
        services: services.map((s) => s.name),
        firewall: reach === 'self' ? null : is.of(outside),
        session: l.pids.map((p) => this.family.of(procs.get(p))).find((s) => s !== null) ?? null,
        // With several programs on one port, ending one of them wouldn't free it.
        born: proc && l.pids.length === 1 && !clis.has(proc.pid) && this.family.of(proc) !== null ? proc.born : null
      }
    }).sort((a, b) => a.port - b.port || (a.pid ?? 0) - (b.pid ?? 0))
  }
}

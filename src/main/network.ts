// What each studio may reach on the network, and what comes of it. Two halves that work together:
// - before a tool runs, Switchboard's hook looks at what it's about to do (refuse), for each person;
// - what programs do after that goes out through a proxy of ours (netProxy.ts), for the whole studio.
// It's a rule for Claude and not a lock: a program that ignores the proxy, and that the hook doesn't recognise,
// gets out. NET_WORDS says so.
//
// Whatever goes wrong here ends in a no or a clear error, never in more than the rule allows. Under
// "Everything" nothing here touches a session.
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { commandsIn } from '../shared/commands.ts'
import { isHere, isHome, MAX_SITES, NET_LEVELS, NET_NAMES, onList, hostOf, ruleFor, toSite, type NetLevel, type NetworkPatch, type NetworkState, type Refused, type Site } from '../shared/network.ts'
import { COMMAND_TOOLS } from '../shared/tools.ts'
import { bareEnv, proxyVars, upstreamOf, WayOut } from './netProxy.ts'
import { address, clean, netUses } from './officeNet.ts'

interface Rules { level: NetLevel; sites: Site[]; home: boolean; people: Record<string, NetLevel> }
interface Saved { version: 1; /** For studios that aren't in here: 'none' after the file couldn't be read. */ others: NetLevel; studios: Record<string, Rules> }

export interface NetworkHost {
  /** The studio a session works in, or null when none does. */
  studioOf(sessionId: string): string | null
  /** Who makes a call: a worker's id, or 'manager'. */
  whoIs(sessionId: string, input: any): string | null
  /** Sites the studio got an answer from. */
  known(office: string): string[]
  /** Sessions with a CLI process. */
  running(): string[]
  changed(state: NetworkState): void
  warn(text: string): void
}

/** What a CLI process under a rule is started with. */
export interface SessionNet {
  env: NodeJS.ProcessEnv
  /** The same for Claude Code's settings, because those of a project would count more than the environment. */
  vars: Record<string, string>
  file: string
  over(): void
}

const KEPT = 60
/** Claude itself: its answers, and signing in again. */
const OWN = ['api.anthropic.com', 'platform.claude.com']
/** What Claude Code asks for by itself. Refused like the rest, but nobody has to read about it. */
const ASIDE = /(?:^|\.)(?:anthropic\.com|claude\.ai|claude\.com|datadoghq\.com|statsig\.com|statsigapi\.net|sentry\.io|growthbook\.io)$|^(?:storage\.googleapis\.com|raw\.githubusercontent\.com)$/
/** Where a program goes when nothing else is set. */
const USUAL: Record<string, string> = { npm: 'registry.npmjs.org', pnpm: 'registry.npmjs.org', yarn: 'registry.yarnpkg.com', bun: 'registry.npmjs.org', pip: 'pypi.org', pip3: 'pypi.org', uv: 'pypi.org', poetry: 'pypi.org', cargo: 'crates.io', gem: 'rubygems.org', bundle: 'rubygems.org', gh: 'github.com' }
/** Switchboard's own tools that can bring something out of the house. The others only look at what's here. */
const SENDS = /^mcp__switchboard-outreach__(?:reply|post|report|draft|draft_all|video_draft)$/
const OURS = /^mcp__switchboard-(?:outreach|board)__/
const FETCHERS = /^(?:curl|wget|iwr|irm|invoke-webrequest|invoke-restmethod)$/

const tell = (level: NetLevel, what: string): string =>
  `The studio’s network rule is “${NET_NAMES[level]}”, so ${what} isn’t allowed. Don’t look for another way there: go on without it, and say in your report what you couldn’t reach. The user can change this at the router in the office’s network rack.`

/** The hosts a git repository talks to: of one remote, or of all. `ssh`: those the proxy doesn't see. */
export function remotesIn(cwd: string, name: string | null): { host: string; ssh: boolean }[] {
  try {
    for (let dir = resolve(cwd), up = ''; dir !== up; up = dir, dir = dirname(dir)) {
      let git = join(dir, '.git')
      if (!existsSync(git)) continue
      if (statSync(git).isFile()) {
        git = resolve(dir, /^gitdir:\s*(.+?)\s*$/m.exec(readFileSync(git, 'utf8'))![1])
        const common = join(git, 'commondir')
        if (existsSync(common)) git = resolve(git, readFileSync(common, 'utf8').trim())
      }
      const all = [...readFileSync(join(git, 'config'), 'utf8').matchAll(/^\s*\[remote "([^"]*)"\]([^[]*)/gm)].flatMap(([, remote, body]) =>
        [...body.matchAll(/^\s*(?:push)?url\s*=\s*(.+?)\s*$/gim)].map((m) => ({ remote, url: m[1] })))
      const named = all.filter((r) => r.remote === name)
      return (named.length ? named : all).flatMap(({ url }) => {
        // A folder on this computer is no host.
        if (/^(?:[a-z]:[\\/]|[./\\~]|file:)/i.test(url)) return []
        const host = hostOf(address(url)?.host ?? '')
        return host ? [{ host, ssh: !/^https?:/i.test(url) }] : []
      })
    }
  } catch {
    /* no repository that can be read */
  }
  return []
}

/**
 * Whether a tool call goes against a rule: what it wants, and the host if there's one to put on the list.
 * `behind`: the process goes out through the proxy, which sees what can't be seen here. `home`: the user's own network counts as on the list.
 */
export function against(level: NetLevel, sites: readonly Site[], tool: string, input: any, cwd: string, behind: boolean, home = false): { host: string; what: string } | null {
  if (level === 'all') return null
  if (OURS.test(tool)) return level === 'none' && SENDS.test(tool) ? { host: '', what: 'publishing something' } : null
  const name = tool === 'Monitor' ? 'Bash' : tool
  const no = (host: string, what: string) => ({ host, what: what || host })
  const bad = (host: string): boolean => !isHere(host) && (level === 'none' || !(onList(host, sites) || (home && isHome(host))))
  // An address that can't be read isn't one that's allowed.
  if (name === 'WebFetch' && !address(input?.url)) return no('', 'a page')
  for (const u of netUses(name, input, Infinity).uses) {
    if (u.kind === 'search') return no('', 'searching the web')
    if (u.kind === 'connector') return no('', `the connector ${u.host}`)
    const host = u.host ? hostOf(u.host) : null
    if (host) {
      if (bad(host)) return no(host, u.what === 'adb connect' || u.kind === 'device' ? `${u.what} ${host}` : u.kind === 'git' ? `${u.what} (${host})` : u.what)
      continue
    }
    const program = u.what.split(' ')[0]
    if (program === 'git') {
      const hosts = remotesIn(cwd, u.what.split(' ')[2] ?? 'origin')
      const first = hosts.find((h) => bad(h.host) && (h.ssh || !behind || level === 'none'))
      if (first) return no(first.host, `${u.what} (${first.host})`)
      // Only folders on this computer, or somewhere else that nobody can tell.
      if (!hosts.length && !behind) return no('', u.what)
      continue
    }
    const usual = USUAL[program] ?? ''
    if (level === 'none') return no(usual, u.what)
    // From where is a matter of settings, which the proxy sees and this doesn't.
    if (!behind && !(usual && onList(usual, sites))) return no(usual, u.what)
  }
  // One command can fetch several addresses.
  if (COMMAND_TOOLS.has(name)) for (const c of commandsIn(input?.command)) if (FETCHERS.test(c.program)) for (const a of c.args) {
    const to = /^(?:--url=)?((?:https?|ftp|wss?):\/\/.+)/i.exec(a)?.[1]
    const at = to ? address(to) : null
    const host = at && hostOf(at.host)
    if (host && bad(host)) return no(host, at.text)
  }
  return null
}

export class Network {
  private file: string
  private dir: string
  private host: NetworkHost
  private saved: Saved = { version: 1, others: 'all', studios: {} }
  private wayOut: WayOut
  private refused = new Map<string, Refused[]>()
  private troubled: string | null = null
  private telling: NodeJS.Timeout | null = null
  private changedIn = new Set<string>()
  /** Where each session's answers come from, when that's set to somewhere else. */
  private apis = new Map<string, string>()

  /** `dataDir`: rules are kept in network.json, and what processes are started with in network/. */
  constructor(dataDir: string, host: NetworkHost) {
    this.file = join(dataDir, 'network.json')
    this.dir = join(dataDir, 'network')
    this.host = host
    this.wayOut = new WayOut({
      refuses: (sessionId, to) => this.outside(sessionId, to),
      trouble: (why) => {
        this.troubled = why
        if (why) {
          this.host.warn(`Network rules: the way out for sessions stopped (${why}). It starts again.`)
          void this.wayOut.start().catch((e) => { this.troubled = (e as Error).message; this.all() })
        }
        this.all()
      }
    })
    // Left behind when Switchboard ended in a hurry. The keys in there are worth nothing any more.
    rmSync(this.dir, { recursive: true, force: true })
    this.load()
    if (this.limits()) void this.wayOut.start().catch((e) => { this.troubled = (e as Error).message })
  }

  private load(): void {
    if (!existsSync(this.file)) return
    try {
      const raw = JSON.parse(readFileSync(this.file, 'utf8'))
      if (raw?.version !== 1 || !raw.studios || typeof raw.studios !== 'object' || !NET_LEVELS.includes(raw.others)) throw new Error('it isn’t what Switchboard wrote')
      const studios: Saved['studios'] = {}
      for (const [id, r] of Object.entries<any>(raw.studios)) {
        if (!NET_LEVELS.includes(r?.level) || !Array.isArray(r.sites) || !r.people || Object.values<any>(r.people).some((l) => !NET_LEVELS.includes(l))) throw new Error('a rule in it can’t be read')
        studios[id] = { level: r.level, sites: r.sites.map(toSite).filter((s: Site | null) => s !== null), home: r.home === true, people: { ...r.people } }
      }
      this.saved = { version: 1, others: raw.others, studios }
    } catch (e) {
      // There were rules, and nobody knows which: so nothing goes out until the user chooses again.
      this.saved = { version: 1, others: 'none', studios: {} }
      this.host.warn(`The network rules couldn’t be read (${(e as Error).message}), so studios have no internet until you choose again at the router.`)
    }
  }

  private limits(): boolean {
    return this.saved.others !== 'all' || Object.values(this.saved.studios).some((r) => r.level !== 'all')
  }

  private rules(office: string): Rules {
    return Object.hasOwn(this.saved.studios, office) ? this.saved.studios[office] : { level: this.saved.others, sites: [], home: false, people: {} }
  }

  /* ---------- For the window ---------- */

  state(office: string): NetworkState {
    const r = this.rules(office)
    const known = [...new Set(this.host.known(office).map((h) => hostOf(h)).filter((h) => h !== null))].filter((h) => !isHere(h) && !onList(h, r.sites) && !(r.home && isHome(h)))
    return structuredClone({
      office, ...r, refused: [...(this.refused.get(office) ?? [])].reverse(), known: known.slice(0, 50),
      partly: r.level === 'all' ? [] : this.host.running().filter((s) => this.host.studioOf(s) === office && !this.wayOut.has(s)),
      trouble: r.level === 'all' ? null : this.troubled
    })
  }

  /** What the user chose. Counts from the next call on; what it no longer allows is cut off. Throws when it can't be kept. */
  async set(office: string, patch: NetworkPatch): Promise<NetworkState> {
    if (!patch || typeof patch !== 'object') throw new Error('Nothing to change.')
    const now = this.rules(office)
    const next: Rules = { level: now.level, sites: now.sites, home: now.home, people: { ...now.people } }
    if (patch.level !== undefined) {
      if (!NET_LEVELS.includes(patch.level)) throw new Error('Switchboard doesn’t know this rule.')
      next.level = patch.level
    }
    if (patch.sites !== undefined) {
      if (!Array.isArray(patch.sites) || patch.sites.length > MAX_SITES) throw new Error(`The list can have up to ${MAX_SITES} sites.`)
      const by = new Map<string, Site>()
      for (const raw of patch.sites) {
        const s = toSite(raw)
        if (!s) throw new Error(`“${String(typeof raw === 'string' ? raw : raw?.host).slice(0, 80)}” isn’t the name of a site. It has to look like github.com.`)
        by.set(s.host, { host: s.host, below: s.below || !!by.get(s.host)?.below })
      }
      next.sites = [...by.values()].sort((a, b) => a.host.localeCompare(b.host))
    }
    if (patch.home !== undefined) next.home = patch.home === true
    if (patch.people !== undefined) for (const [id, level] of Object.entries(patch.people ?? {})) {
      if (!/^[\w-]{1,80}$/.test(id) || id === '__proto__') throw new Error('There’s nobody like that.')
      if (level === null) delete next.people[id]
      else if (NET_LEVELS.includes(level)) next.people[id] = level
      else throw new Error('Switchboard doesn’t know this rule.')
    }
    const saved: Saved = { ...this.saved, studios: { ...this.saved.studios, [office]: next } }
    mkdirSync(dirname(this.file), { recursive: true })
    writeFileSync(`${this.file}.tmp`, JSON.stringify(saved, null, 2))
    renameSync(`${this.file}.tmp`, this.file)
    this.saved = saved
    this.wayOut.recheck()
    // The rule counts either way. Without the way out, sessions under it don't start.
    if (this.limits()) await this.wayOut.start().catch((e) => { this.troubled = (e as Error).message })
    this.tell(office)
    return this.state(office)
  }

  private tell(office: string): void {
    this.changedIn.add(office)
    // Many at once when a program tries again and again.
    this.telling ??= setTimeout(() => {
      this.telling = null
      const all = [...this.changedIn]
      this.changedIn.clear()
      for (const o of all) this.host.changed(this.state(o))
    }, 200)
  }

  private all(): void {
    for (const office of Object.keys(this.saved.studios)) this.tell(office)
  }

  private note(office: string, r: Omit<Refused, 'at' | 'times'>): void {
    const list = this.refused.get(office) ?? []
    const same = list.find((x) => x.sessionId === r.sessionId && x.who === r.who && x.host === r.host && (r.host || x.what === r.what))
    if (same) list.splice(list.indexOf(same), 1)
    list.push({ ...r, at: Date.now(), times: (same?.times ?? 0) + 1 })
    list.splice(0, list.length - KEPT)
    this.refused.set(office, list)
    this.tell(office)
  }

  /* ---------- For sessions ---------- */

  /** Whether a session has to go out through the proxy. */
  needs(sessionId: string): boolean {
    const office = this.host.studioOf(sessionId)
    return office !== null && this.rules(office).level !== 'all'
  }

  /** Whether anybody in this session has a rule, so that it can't do without the hook. */
  ruled(sessionId: string): boolean {
    const office = this.host.studioOf(sessionId)
    return office !== null && [this.rules(office).level, ...Object.values(this.rules(office).people)].some((l) => l !== 'all')
  }

  /** Whether the way out a process was started with is gone for good: it can't even reach Claude any more. */
  lost(net: { vars: Record<string, string> }): boolean {
    return !this.wayOut.serves(net.vars.HTTPS_PROXY)
  }

  /** Before a session under a rule starts. Rejects with what to tell the user. */
  async ready(sessionId: string): Promise<void> {
    if (this.needs(sessionId)) await this.wayOut.start().catch((e) => { throw this.cant(e) })
  }

  private cant(e: unknown): Error {
    return new Error(`Claude didn’t start, because the studio’s network rule can’t be applied right now (${(e as Error).message}). Try again, or choose “${NET_NAMES.all}” at the router in the office’s network rack.`)
  }

  /** What to start a process with. Null: nothing, the session is under no rule. Throws rather than start it without one. */
  begin(sessionId: string, env: NodeJS.ProcessEnv): SessionNet | null {
    if (!this.needs(sessionId)) return null
    try {
      const own = claudeEnv(env.CLAUDE_CONFIG_DIR)
      this.apis.set(sessionId, String(own.ANTHROPIC_BASE_URL ?? env.ANTHROPIC_BASE_URL ?? ''))
      const { key, url } = this.wayOut.open(sessionId, upstreamOf(env, own))
      const vars = proxyVars(url, env)
      mkdirSync(this.dir, { recursive: true })
      const file = join(this.dir, `${key.slice(0, 12)}.json`)
      const office = this.host.studioOf(sessionId)!
      this.tell(office)
      return {
        env: { ...bareEnv(env), ...vars }, vars, file,
        over: () => {
          this.wayOut.close(key)
          rmSync(file, { force: true })
          this.tell(office)
        }
      }
    } catch (e) {
      throw this.cant(e)
    }
  }

  /** Before a tool runs: why it may not. Null: it may, as far as this goes. Never asks. */
  refuse(sessionId: string, input: any): string | null {
    const office = this.host.studioOf(sessionId)
    if (office === null) return null
    const r = this.rules(office)
    if (r.level === 'all' && !Object.keys(r.people).length) return null
    let who: string | null = null
    let level = r.level
    let no: ReturnType<typeof against>
    try {
      who = this.host.whoIs(sessionId, input)
      // Somebody nobody knows gets the strictest there is in this studio.
      level = who === null ? Object.values(r.people).reduce(ruleFor, r.level) : ruleFor(r.level, Object.hasOwn(r.people, who) ? r.people[who] : undefined)
      no = against(level, r.sites, String(input?.tool_name), input?.tool_input, String(input?.cwd ?? ''), this.wayOut.has(sessionId) && r.level !== 'all', r.home)
    } catch (e) {
      this.host.warn(`Network rules: a call couldn’t be checked, so it was refused (${(e as Error).message})`)
      level = Object.values(r.people).reduce(ruleFor, r.level)
      no = { host: '', what: 'something that couldn’t be checked' }
    }
    if (!no || level === 'all') return null
    this.note(office, { sessionId, who, host: no.host, what: clean(no.what), level })
    return tell(level, no.host && !no.what.includes(no.host) ? `${no.what} (${no.host})` : no.what)
  }

  /** What the proxy asks. Commands don't say who they're from, so it's the studio's rule. */
  private outside(sessionId: string, to: string): string | null {
    const office = this.host.studioOf(sessionId)
    // Taken away from the studio, or it's back to "Everything": nothing to hold back any more.
    const r = office === null ? null : this.rules(office)
    if (!r || r.level === 'all' || isHere(to) || OWN.includes(to) || to === this.api(sessionId) || (r.level === 'sites' && (onList(to, r.sites) || (r.home && isHome(to))))) return null
    if (!ASIDE.test(to)) this.note(office!, { sessionId, who: null, host: to, what: to, level: r.level })
    return tell(r.level, to)
  }

  private api(sessionId: string): string | null {
    const url = this.apis.get(sessionId)
    return (url && hostOf(URL.parse(url)?.host ?? '')) || null
  }

  stop(): void {
    if (this.telling) clearTimeout(this.telling)
    this.wayOut.stop()
    rmSync(this.dir, { recursive: true, force: true })
  }
}

/** The variables in Claude Code's own settings for this account. */
function claudeEnv(dir: string | undefined): Record<string, unknown> {
  const file = dir && join(dir, 'settings.json')
  if (!file || !existsSync(file)) return {}
  try {
    const { env } = JSON.parse(readFileSync(file, 'utf8'))
    return env && typeof env === 'object' ? env : {}
  } catch {
    return {}
  }
}

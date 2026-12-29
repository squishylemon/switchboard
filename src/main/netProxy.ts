// The way out for sessions under a network rule: a small proxy on this computer that asks for every
// connection whether this session may go there. It only sees names, never what's inside (no certificates).
//
// Only our own sessions get through: each process has a key of its own, which ends with it. Other programs
// don't know one, and a web page can't send one: browsers don't let a page set Proxy-Authorization.
import { randomBytes } from 'node:crypto'
import { createServer, request, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { request as secureRequest } from 'node:https'
import { connect, type AddressInfo, type Socket } from 'node:net'
import type { Duplex } from 'node:stream'
import { hostOf, isHere } from '../shared/network.ts'

export interface WayHost {
  /** Why this session may not go there. Null: it may. */
  refuses(sessionId: string, host: string): string | null
  /** The proxy stopped by itself, or it's there again (null). */
  trouble(why: string | null): void
}

/** The proxy the user's own network needs, and the names that go without it. */
export interface Upstream { url: string; except: string }

interface Run { sessionId: string; up: Upstream | null }
interface Line { sessionId: string; host: string; ends: Duplex[] }

const HOP = new Set(['connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization', 'proxy-connection', 'te', 'trailer', 'transfer-encoding', 'upgrade'])
const NAME = 'switchboard'

/** Whether NO_PROXY has this name in it. */
export function without(except: string, host: string, port: string): boolean {
  return except.toLowerCase().split(/[\s,]+/).filter(Boolean).some((e) => {
    if (e === '*') return true
    const [, name, p] = /^(.*?)(?::(\d+))?$/.exec(e)!
    const n = name.replace(/^\*?\./, '')
    return (!p || p === port) && !!n && (host === n || host.endsWith(`.${n}`))
  })
}

export class WayOut {
  private host: WayHost
  private server: Server | null = null
  private port = 0
  private starting: Promise<void> | null = null
  private runs = new Map<string, Run>()
  private lines = new Set<Line>()
  private stopped = false

  constructor(host: WayHost) {
    this.host = host
  }

  get listening(): boolean {
    return !!this.server?.listening
  }

  /** Rejects when no port can be had. */
  start(): Promise<void> {
    if (this.stopped) return Promise.reject(new Error('Switchboard is closing'))
    if (this.listening) return Promise.resolve()
    this.starting ??= this.listen(this.port).catch((e) => {
      // Sessions that run already know the old port, so that one first.
      if (!this.port) throw e
      return this.listen(0)
    }).then(() => this.host.trouble(null)).finally(() => { this.starting = null })
    return this.starting
  }

  private listen(port: number): Promise<void> {
    return new Promise((done, fail) => {
      // A large upload may take as long as it does without us.
      const server = createServer({ requestTimeout: 0 }, (req, res) => this.plain(req, res))
      server.on('connect', (req: IncomingMessage, socket: Duplex, head: Buffer) => this.tunnel(req, socket, head))
      server.on('clientError', (_e, socket) => { if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\n\r\n') })
      server.once('error', fail)
      server.listen(port, '127.0.0.1', () => {
        server.off('error', fail)
        this.port = (server.address() as AddressInfo).port
        this.server = server
        const gone = (why: string) => {
          if (this.server !== server) return
          this.server = null
          if (!this.stopped) this.host.trouble(why)
        }
        server.on('error', (e) => { gone(e.message); server.close() })
        server.on('close', () => gone('it ended'))
        done()
      })
    })
  }

  /** The address for one process. */
  open(sessionId: string, up: Upstream | null): { key: string; url: string } {
    if (!this.listening) throw new Error('it isn’t running')
    const key = randomBytes(24).toString('hex')
    this.runs.set(key, { sessionId, up })
    return { key, url: `http://${NAME}:${key}@127.0.0.1:${this.port}` }
  }

  /** The process ended: its key is worth nothing any more, also for what it left behind. */
  close(key: string): void {
    const run = this.runs.get(key)
    this.runs.delete(key)
    if (run && ![...this.runs.values()].some((r) => r.sessionId === run.sessionId)) this.cut((l) => l.sessionId === run.sessionId)
  }

  /** Whether an address from `open` still leads here. It doesn't once another program has taken the port. */
  serves(url: string): boolean {
    return this.listening && Number(new URL(url).port) === this.port
  }

  has(sessionId: string): boolean {
    return [...this.runs.values()].some((r) => r.sessionId === sessionId)
  }

  /** The rules changed: end what they don't allow any more. */
  recheck(): void {
    this.cut((l) => this.host.refuses(l.sessionId, l.host) !== null)
  }

  stop(): void {
    this.stopped = true
    this.runs.clear()
    this.cut(() => true)
    this.server?.close()
    this.server?.closeAllConnections()
    this.server = null
  }

  private cut(which: (l: Line) => boolean): void {
    for (const l of [...this.lines]) if (which(l)) for (const e of l.ends) e.destroy()
  }

  private who(req: IncomingMessage): Run | null {
    const m = /^basic ([\w+/=]+)$/i.exec(String(req.headers['proxy-authorization'] ?? ''))
    const [name, key] = m ? Buffer.from(m[1], 'base64').toString().split(':') : []
    return (name === NAME && key && this.runs.get(key)) || null
  }

  private line(run: Run, host: string, ends: Duplex[]): void {
    const l: Line = { sessionId: run.sessionId, host, ends }
    this.lines.add(l)
    for (const e of ends) e.once('close', () => {
      this.lines.delete(l)
      for (const other of ends) other.destroy()
    })
  }

  private upstream(run: Run, host: string, port: string): URL | null {
    return run.up && !isHere(host) && !without(run.up.except, host, port) ? URL.parse(run.up.url) : null
  }

  /** https and everything else that wants a line of its own. */
  private tunnel(req: IncomingMessage, client: Duplex, head: Buffer): void {
    client.on('error', () => client.destroy())
    const no = (status: string, why: string, more = '') => client.end(`HTTP/1.1 ${status}\r\n${more}Content-Type: text/plain; charset=utf-8\r\nContent-Length: ${Buffer.byteLength(why)}\r\nConnection: close\r\n\r\n${why}`)
    const run = this.who(req)
    if (!run) return void no('407 Proxy Authentication Required', 'This is only for Switchboard’s own sessions.', `Proxy-Authenticate: Basic realm="${NAME}"\r\n`)
    const m = /^(.+):(\d{1,5})$/.exec(req.url ?? '')
    const host = m && hostOf(m[1])
    if (!host || Number(m[2]) < 1 || Number(m[2]) > 65535) return void no('400 Bad Request', 'That isn’t an address.')
    const why = this.host.refuses(run.sessionId, host)
    if (why) return void no('403 Not allowed by the network rule of this studio', why)
    const joined = (to: Duplex, first?: Buffer) => {
      if (client.destroyed) return void to.destroy()
      // The rules can have changed while it connected.
      if (this.host.refuses(run.sessionId, host)) return void (to.destroy(), client.destroy())
      this.line(run, host, [client, to])
      client.write('HTTP/1.1 200 Connection Established\r\n\r\n')
      if (first?.length) client.write(first)
      if (head.length) to.write(head)
      to.pipe(client)
      client.pipe(to)
    }
    const failed = (e: Error) => { if (client.writable) no('502 Bad Gateway', `Couldn’t connect to ${host}: ${e.message}`) }
    const up = this.upstream(run, host, m[2])
    if (up) {
      const r = (up.protocol === 'https:' ? secureRequest : request)({ host: up.hostname, port: up.port || (up.protocol === 'https:' ? 443 : 80), method: 'CONNECT', path: `${host}:${m[2]}`, headers: { host: `${host}:${m[2]}`, ...login(up) }, agent: false })
      r.once('connect', (res, socket, first) => {
        socket.on('error', () => socket.destroy())
        if (res.statusCode === 200) return joined(socket, first)
        socket.destroy()
        failed(new Error(`your network’s proxy answered ${res.statusCode}`))
      })
      r.once('response', (res) => { res.destroy(); failed(new Error(`your network’s proxy answered ${res.statusCode}`)) })
      r.on('error', failed)
      client.once('close', () => r.destroy())
      return void r.end()
    }
    const to: Socket = connect(Number(m[2]), host.replace(/^\[|\]$/g, ''))
    to.once('error', failed)
    to.once('connect', () => { to.off('error', failed); to.on('error', () => to.destroy()); joined(to) })
    client.once('close', () => to.destroy())
  }

  /** http without the s: one request at a time, each with a look at where it goes. */
  private plain(req: IncomingMessage, res: ServerResponse): void {
    const no = (status: number, why: string, more: Record<string, string> = {}) => void res.writeHead(status, { 'content-type': 'text/plain; charset=utf-8', connection: 'close', ...more }).end(why)
    const run = this.who(req)
    if (!run) return no(407, 'This is only for Switchboard’s own sessions.', { 'proxy-authenticate': `Basic realm="${NAME}"` })
    const u = /^http:\/\//i.test(req.url ?? '') ? URL.parse(req.url!) : null
    const host = u && hostOf(u.host)
    if (!u || !host) return no(400, 'That isn’t an address.')
    const why = this.host.refuses(run.sessionId, host)
    if (why) return no(403, why)
    const headers: IncomingMessage['headers'] = {}
    const named = new Set(String(req.headers.connection ?? '').toLowerCase().split(/\s*,\s*/))
    for (const [k, v] of Object.entries(req.headers)) if (!HOP.has(k) && !named.has(k)) headers[k] = v
    // Another name in here would reach another site on the same server.
    headers.host = u.host
    if (req.headers['transfer-encoding']) headers['transfer-encoding'] = 'chunked'
    const port = u.port || '80'
    const up = this.upstream(run, host, port)
    const r = (up?.protocol === 'https:' ? secureRequest : request)({
      host: up ? up.hostname : host.replace(/^\[|\]$/g, ''), port: up ? up.port || (up.protocol === 'https:' ? 443 : 80) : port, method: req.method, agent: false,
      path: up ? `http://${u.host}${u.pathname}${u.search}` : `${u.pathname}${u.search}`, headers: up ? { ...headers, ...login(up) } : headers
    })
    r.once('socket', (s) => this.line(run, host, [s]))
    r.once('response', (answer) => {
      // Node doesn't write such a number, and would end up in an error nobody catches.
      if (!(answer.statusCode! >= 200)) return void (answer.destroy(), no(502, `${host} gave an answer that isn’t one.`))
      const back = Object.fromEntries(Object.entries(answer.headers).filter(([k]) => !HOP.has(k)))
      res.writeHead(answer.statusCode!, back)
      answer.pipe(res)
      answer.once('error', () => res.destroy())
    })
    r.on('error', (e) => { if (!res.headersSent) no(502, `Couldn’t connect to ${host}: ${e.message}`); else res.destroy() })
    // Without an answer or an error: it wanted to go on with something other than http.
    r.once('close', () => { if (!res.headersSent) no(502, `${host} ended the connection without an answer.`) })
    res.once('close', () => r.destroy())
    req.pipe(r)
  }
}

const login = (u: URL): Record<string, string> => (u.username ? { 'proxy-authorization': `Basic ${Buffer.from(`${decodeURIComponent(u.username)}:${decodeURIComponent(u.password)}`).toString('base64')}` } : {})

const PROXY = /^(?:(?:https?|all|ftp|no)_proxy|npm_config_(?:https?_)?proxy|npm_config_no_?proxy)$/i

/** What makes programs use it. Those that look elsewhere, or nowhere, don't. */
export function proxyVars(url: string, env: NodeJS.ProcessEnv): Record<string, string> {
  const here = 'localhost,127.0.0.1,::1'
  // Settings for git given this way count more than those in its files, where some have a proxy of their own.
  const n = Number(env.GIT_CONFIG_COUNT) || 0
  return {
    HTTP_PROXY: url, HTTPS_PROXY: url, ALL_PROXY: url, NO_PROXY: here, npm_config_proxy: url, npm_config_https_proxy: url, npm_config_noproxy: here, NODE_USE_ENV_PROXY: '1',
    GIT_CONFIG_COUNT: String(n + 1), [`GIT_CONFIG_KEY_${n}`]: 'http.proxy', [`GIT_CONFIG_VALUE_${n}`]: url,
    // Programs on macOS and Linux look for these. On Windows, capitals don't count.
    ...(process.platform === 'win32' ? {} : { http_proxy: url, https_proxy: url, all_proxy: url, no_proxy: here })
  }
}

/** An environment without the user's own proxy in it, which would lead around this one. */
export const bareEnv = (env: NodeJS.ProcessEnv): NodeJS.ProcessEnv => Object.fromEntries(Object.entries(env).filter(([k]) => !PROXY.test(k)))

/** The proxy the user's own network needs: from the environment, or from Claude Code's settings, which count more. */
export function upstreamOf(env: NodeJS.ProcessEnv, settings: Record<string, unknown>): Upstream | null {
  const of = (name: string): string => {
    for (const from of [settings, env]) for (const [k, v] of Object.entries(from)) if (k.toLowerCase() === name && typeof v === 'string' && v) return v
    return ''
  }
  const url = of('https_proxy') || of('http_proxy') || of('all_proxy')
  const u = url && URL.parse(/^[a-z][a-z\d+.-]*:\/\//i.test(url) ? url : `http://${url}`)
  if (!url) return null
  let fine = !!u && /^https?:$/.test(u.protocol)
  try { if (u) login(u) } catch { fine = false }
  if (!u || !fine) throw new Error('your network’s own proxy has an address Switchboard can’t use')
  return { url: u.href, except: of('no_proxy') }
}

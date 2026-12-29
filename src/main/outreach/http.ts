// Talking to the platforms: every request goes through here, and says clearly what went wrong.
import { lookup } from 'node:dns'
import { request } from 'node:https'
import { BlockList, isIP, type LookupFunction } from 'node:net'
import { ChannelError, seconds, type Answer, type Ask, type Channel } from './channel'
import { clean } from './text'

/** Failures before anything was sent. After any other, the request may have arrived. */
const NEVER_SENT = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'ENETUNREACH', 'EHOSTUNREACH', 'ENETDOWN', 'UND_ERR_CONNECT_TIMEOUT', 'CERT_HAS_EXPIRED', 'DEPTH_ZERO_SELF_SIGNED_CERT', 'SELF_SIGNED_CERT_IN_CHAIN', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'ERR_TLS_CERT_ALTNAME_INVALID'])

const neverSent = (e: any): boolean => {
  const codes = [e?.cause?.code, ...(e?.cause?.errors ?? []).map((x: any) => x?.code)].filter(Boolean)
  return codes.length > 0 && codes.every((c) => NEVER_SENT.has(c))
}

/** Addresses on this computer or network. A channel at an address of the user's own must not lead there. */
const PRIVATE = /* @__PURE__ */ (() => {
  const list = new BlockList()
  for (const [net, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]] as const) list.addSubnet(net, bits, 'ipv4')
  for (const [net, bits] of [['::', 127], ['64:ff9b::', 96], ['64:ff9b:1::', 48], ['2001::', 32], ['2002::', 16], ['fc00::', 7], ['fe80::', 10], ['fec0::', 10], ['ff00::', 8]] as const) list.addSubnet(net, bits, 'ipv6')
  return list
})()

export function isPrivate(host: string): boolean {
  const h = host.replace(/^\[|\]$|\.$/g, '')
  const v = isIP(h)
  if (v) return PRIVATE.check(h, v === 4 ? 'ipv4' : 'ipv6')
  return !h.includes('.') || /\.(local|localhost|lan|internal|intranet|home|corp|home\.arpa)$/i.test(h)
}

const NOT_HERE = 'That address is on this computer or network. Switchboard only connects to ones on the internet.'

/** Looks a name up for the connection itself: an answer that was only checked could be another one the next time. */
const publicOnly: LookupFunction = (host, options, done) =>
  lookup(host, { ...options, all: true }, (e, found) => {
    if (e || !found.length) return done(e ?? Object.assign(new Error('Nothing found'), { code: 'ENOTFOUND' }), '')
    if (found.some((a) => isPrivate(a.address))) return done(new ChannelError('refused', NOT_HERE), '')
    if (options.all) return done(null, found)
    done(null, found[0].address, found[0].family)
  })

/** No answer of a channel is anywhere near this long. */
const MOST = 32 * 1024 * 1024

/** Like fetch, but only to an address on the internet. Never follows a redirect. */
async function fetchPublic(url: string, init: RequestInit): Promise<{ status: number; headers: Headers; text: string }> {
  const r = new Request(url, init)
  const body = Buffer.from(await r.arrayBuffer())
  return new Promise((resolve, reject) => {
    let open = false
    // Before the connection stands, nothing was sent.
    const fail = (e: any) => reject(e instanceof ChannelError ? e : Object.assign(new Error('No answer'), { cause: open ? e : { code: 'ENETUNREACH' } }))
    const q = request(url, {
      method: r.method, headers: { ...Object.fromEntries(r.headers), ...(body.length || r.method !== 'GET' ? { 'content-length': String(body.length) } : {}) },
      agent: false, lookup: publicOnly, signal: init.signal ?? undefined
    }, (res) => {
      const parts: Buffer[] = []
      let size = 0
      res.on('data', (part: Buffer) => {
        parts.push(part)
        if ((size += part.length) > MOST) res.destroy(new Error('Too long'))
      })
      res.on('error', fail)
      res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: new Headers(Object.entries(res.headers).map(([k, v]): [string, string] => [k, String(v)])), text: Buffer.concat(parts).toString('utf8') }))
    })
    q.on('socket', (s) => s.once('secureConnect', () => (open = true)))
    q.on('error', fail)
    q.end(body)
  })
}

export type Send = (url: string, headers: Record<string, string>, o?: Ask) => Promise<Answer>

/**
 * Requests to these hosts only. One like "*.example.com" is for a server that an answer named: every host under it,
 * and only without the key. `theirs`: the user gave the address. `to` leads them somewhere else, for tests.
 */
export const sender = (name: string, hosts: string[], theirs: boolean, to?: (url: string) => string): Send => async (url, headers, o = {}) => {
  const u = URL.canParse(url) ? new URL(url) : null
  const ours = !!u && hosts.some((h) => (h.startsWith('*.') ? !!o.open && u.host.endsWith(h.slice(1)) : h === u.host))
  if (!u || u.protocol !== 'https:' || !ours || u.username) throw new ChannelError('refused', `Switchboard doesn’t talk to that address for ${name}.`)
  if (theirs && isPrivate(u.hostname)) throw new ChannelError('refused', NOT_HERE)
  let res: { status: number; headers: Headers }
  let text: string
  try {
    const init: RequestInit = {
      method: o.method ?? 'GET',
      headers: { 'User-Agent': 'Switchboard', ...headers, ...(o.json !== undefined ? { 'Content-Type': 'application/json; charset=UTF-8' } : {}), ...o.headers },
      body: o.json !== undefined ? JSON.stringify(o.json) : o.form ? new URLSearchParams(o.form) : (o.data ?? (o.bytes ? new Uint8Array(o.bytes) : undefined)),
      // The key must not follow to wherever a redirect leads.
      redirect: 'manual',
      signal: AbortSignal.timeout(o.timeout ?? 30_000)
    }
    if (theirs && !to) {
      const got = await fetchPublic(url, init)
      ;({ text } = got)
      res = got
    } else {
      const got = await fetch(to ? to(url) : url, init)
      text = await got.text()
      res = got
    }
  } catch (e) {
    if (e instanceof ChannelError) throw e
    // The error itself has the address in it, and that can be the key.
    throw neverSent(e) ? new ChannelError('offline', `${name} can’t be reached.`) : new ChannelError('unclear', `${name} didn’t answer.`)
  }
  let body: any = null
  try {
    body = JSON.parse(text)
  } catch {
    /* no JSON: an empty answer, or a page */
  }
  return { status: res.status, headers: res.headers, body }
}

/** When to go on, from the usual header: seconds, or a date. */
export function retryAfter(h: Headers): number | null {
  const v = h.get('retry-after')
  const s = seconds(v)
  if (s !== null) return Date.now() + s * 1000
  return (v && Date.parse(v)) || null
}

const tooMuch = (a: Answer) => (a.status === 429 ? retryAfter(a.headers) : undefined)
const says = (b: any) => [b?.message, b?.error?.message, b?.error_description, b?.error].find((x) => typeof x === 'string')

/** Turn an answer that isn't a good one into an error. `hide` takes keys out of what it says: after the characters nobody can see, which could cut a key in two, and before the rest is cut off, which could leave half of one. */
export function judge(name: string, ch: Pick<Channel, 'limited' | 'problem'>, a: Answer, ok: number[] = [], hide = (t: string): string => t): Answer {
  if ((a.status >= 200 && a.status < 300) || ok.includes(a.status)) return a
  const until = (ch.limited ?? tooMuch)(a)
  if (until !== undefined) throw new ChannelError('limited', `${name} asked for a break.`, until)
  if (a.status === 401) throw new ChannelError('signIn', `${name} no longer accepts the sign-in. Connect it again.`)
  if (a.status >= 500 || a.status === 408) throw new ChannelError('unclear', `${name} has a problem of its own (${a.status}).`)
  if (a.status >= 300 && a.status < 400) throw new ChannelError('refused', `${name} says this has moved to another address. Connect it again with the new one.`)
  const said = (ch.problem ?? says)(a.body)
  throw new ChannelError('refused', `${name} refused it (${a.status})${said ? `: ${clean(hide(clean(String(said))), 200)}` : '.'}`, null, { status: a.status, needs: a.headers.get('x-accepted-github-permissions') })
}

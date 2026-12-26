// Signing in to a channel in the browser. The channel sends the browser back to a small server that
// only this computer can reach and that's gone right after.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { ChannelError, type OAuth, type Tokens } from './channel'
import type { Send } from './http'

const WAIT_MS = 5 * 60_000

const page = (text: string) => `<!doctype html><meta charset="utf-8"><title>Switchboard</title><body style="font:16px system-ui;margin:20vh auto;max-width:24em;text-align:center">${text}</body>`

const same = (a: string, b: string) => {
  const [x, y] = [Buffer.from(a), Buffer.from(b)]
  return x.length === y.length && timingSafeEqual(x, y)
}

/** Wait for the browser to come back with a code. */
async function code(o: OAuth, clientId: string, challenge: string, open: (url: string) => unknown, stop: AbortSignal): Promise<{ code: string; redirect: string }> {
  const state = randomBytes(24).toString('base64url')
  const server = createServer()
  try {
    return await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Nobody signed in within five minutes.')), WAIT_MS)
      const stopped = () => reject(new Error('The sign-in was called off.'))
      stop.addEventListener('abort', stopped, { once: true })
      server.once('close', () => (clearTimeout(timer), stop.removeEventListener('abort', stopped)))
      if (stop.aborted) stopped()
      let redirect = ''
      server.on('error', (e: NodeJS.ErrnoException) => reject(new Error(e.code === 'EADDRINUSE' ? `Another program uses port ${o.redirect?.port}, which the sign-in needs.` : 'The sign-in couldn’t be started.')))
      server.on('request', (req, res) => {
        // Anybody can send anything here, also an address that isn't one ("//").
        const u = URL.parse(req.url ?? '/', 'http://127.0.0.1')
        const back = u?.searchParams.get('state')
        res.setHeader('Content-Type', 'text/html; charset=utf-8')
        res.setHeader('Connection', 'close')
        // Any page can call this address; only the real one knows the state.
        if (!u || u.pathname !== (o.redirect?.path ?? '/') || !back || !same(back, state)) return void res.writeHead(404).end(page('There’s nothing here.'))
        const got = u.searchParams.get('code')
        res.end(page(got ? 'You can close this page and go back to Switchboard.' : 'It isn’t connected. You can close this page.'), () => (got ? resolve({ code: got, redirect }) : reject(new Error('The account wasn’t connected: the sign-in page said no.'))))
      })
      server.listen(o.redirect?.port ?? 0, '127.0.0.1', () => {
        const r = o.redirect
        redirect = r ? `http://${r.host}:${r.port}${r.path}` : `http://127.0.0.1:${(server.address() as AddressInfo).port}`
        const q = new URLSearchParams({ client_id: clientId, response_type: 'code', redirect_uri: redirect, state, scope: o.scope, ...o.extra, ...(o.pkce ? { code_challenge: challenge, code_challenge_method: 'S256' } : {}) })
        Promise.resolve(open(`${o.authorize}?${q}`)).catch(() => reject(new Error('The browser couldn’t be opened.')))
      })
    })
  } finally {
    server.close()
    server.closeAllConnections()
  }
}

/** The client's id and secret, the way the channel wants them. */
const client = (o: OAuth, f: Record<string, string>): { headers: Record<string, string>; form: Record<string, string> } =>
  o.basic
    ? { headers: { Authorization: `Basic ${Buffer.from(`${f.clientId}:${f.clientSecret ?? ''}`).toString('base64')}` }, form: {} }
    : { headers: {}, form: { client_id: f.clientId, ...(f.clientSecret ? { client_secret: f.clientSecret } : {}) } }

async function tokens(name: string, o: OAuth, f: Record<string, string>, form: Record<string, string>, send: Send, before?: Tokens): Promise<Tokens> {
  const c = client(o, f)
  const a = await send(o.token, c.headers, { method: 'POST', form: { ...form, ...c.form } })
  const error = typeof a.body?.error === 'string' && /^[a-z_]{1,40}$/.test(a.body.error) ? a.body.error : ''
  if (a.status === 429) throw new ChannelError('limited', `${name} asked for a break.`)
  if (a.status >= 500) throw new ChannelError('unclear', `${name} has a problem of its own (${a.status}).`)
  if (a.status !== 200 || error || typeof a.body?.access_token !== 'string') {
    if (before || error === 'invalid_grant') throw new ChannelError('signIn', `The sign-in to ${name} has ended. Connect it again.${o.ended ? ` ${o.ended}` : ''}`)
    throw new ChannelError('refused', `${name} refused the sign-in (${error || a.status}). Check the client ID${f.clientSecret ? ' and secret' : ''}.`)
  }
  const refresh = typeof a.body.refresh_token === 'string' ? a.body.refresh_token : (before?.refresh ?? null)
  if (o.refreshes && !refresh) throw new ChannelError('refused', `${name} only allowed this once, so Switchboard couldn’t stay signed in.`)
  if (typeof a.body.scope === 'string' && !o.scope.split(' ').every((s) => a.body.scope.split(/[ ,]+/).includes(s))) {
    throw new ChannelError('refused', `Not everything ${name} asked about was allowed. Connect it again and leave every box ticked.`)
  }
  const lasts = Number(a.body.expires_in)
  return { access: a.body.access_token, until: lasts ? Date.now() + lasts * 1000 : null, refresh }
}

export async function signIn(name: string, o: OAuth, f: Record<string, string>, send: Send, open: (url: string) => unknown, stop: AbortSignal): Promise<Tokens> {
  const verifier = randomBytes(48).toString('base64url')
  const got = await code(o, f.clientId, createHash('sha256').update(verifier).digest('base64url'), open, stop)
  return tokens(name, o, f, { grant_type: 'authorization_code', code: got.code, redirect_uri: got.redirect, ...(o.pkce ? { code_verifier: verifier } : {}) }, send)
}

export const refreshed = (name: string, o: OAuth, f: Record<string, string>, t: Tokens, send: Send): Promise<Tokens> =>
  tokens(name, o, f, { grant_type: 'refresh_token', refresh_token: t.refresh! }, send, t)

export async function revoke(o: OAuth, f: Record<string, string>, t: Tokens, send: Send): Promise<void> {
  if (!o.revoke) return
  const c = client(o, f)
  await send(o.revoke, c.headers, { method: 'POST', form: { token: t.refresh ?? t.access, ...o.revokes } })
}

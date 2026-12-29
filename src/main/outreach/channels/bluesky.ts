// Bluesky: posts with pictures or a video, and answers to people who answered or mentioned the account.
// For accounts on Bluesky's own servers. Everything goes to bsky.social, which passes it on to the server
// the account is on; only videos go to the video service.
// https://atproto.com/guides/bot-tutorial, https://bsky.network/docs/rate-limits, the lexicons in
// github.com/bluesky-social/atproto (com/atproto) and github.com/bluesky-social/bsky (app/bsky), and
// docs/tutorials/video.mdx in github.com/bluesky-social/bsky-docs
import { randomInt } from 'node:crypto'
import type { DraftInput } from '../../../shared/outreach'
import { barePicture, bareVideo } from '../bare'
import { ChannelError, seconds, type AskFn, type Attachment, type Channel, type Found, type Line, type Outgoing, type Tokens } from '../channel'
import { retryAfter } from '../http'
import { clean } from '../text'

const HOME = 'https://bsky.social/xrpc/'
const VIDEO = 'https://video.bsky.app/xrpc/'
const POST = 'app.bsky.feed.post'
const BYTES = 3000
const PAGES = 10
/** Things aren't always listed in the order they were written. */
const OVERLAP = 5 * 60_000
/** How long the video service may take. */
const READY = 20 * 60_000
/** A video is read in parts of this size. */
const PART = 8 * 1024 * 1024

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
const query = (method: string, q: Record<string, string> | string[][] = {}, at = HOME) => `${at}${method}?${new URLSearchParams(q)}`

const did = (v: unknown): string => {
  if (!/^did:[a-z]+:[\w.:%-]{1,200}$/.test(String(v))) throw new ChannelError('refused', 'Bluesky gave an account Switchboard can’t use.')
  return String(v)
}
/** Whose post it is and its key, from at://did/app.bsky.feed.post/key. */
function partsOf(uri: unknown): { by: string; key: string } | null {
  const m = /^at:\/\/(did:[a-z]+:[\w.:%-]{1,200})\/app\.bsky\.feed\.post\/([\w.~:-]{1,512})$/.exec(String(uri))
  return m && { by: m[1], key: m[2] }
}
const pageOf = (by: string, key: string) => `https://bsky.app/profile/${by}/post/${key}`
/** A post and exactly this version of it. */
const isRef = (r: any): boolean => !!partsOf(r?.uri) && /^\w{8,200}$/.test(String(r?.cid))

/** The time in a sign-in token doesn't need this computer's clock to be right. */
function tokens(body: any): Tokens {
  if (typeof body?.accessJwt !== 'string' || typeof body.refreshJwt !== 'string') throw new ChannelError('refused', 'Bluesky gave no key for this app password.')
  let left = 3600
  try {
    const { iat, exp } = JSON.parse(Buffer.from(body.accessJwt.split('.')[1], 'base64url').toString('utf8'))
    if (exp > iat) left = exp - iat
  } catch {
    /* it doesn't say */
  }
  return { access: body.accessJwt, until: Date.now() + left * 1000, refresh: body.refreshJwt }
}

const name = (f: Record<string, string>) => (f.user ?? '').trim().replace(/^@/, '').toLowerCase()
const signIn = async (ask: AskFn, f: Record<string, string>): Promise<Tokens> =>
  tokens((await ask(`${HOME}com.atproto.server.createSession`, { method: 'POST', json: { identifier: name(f), password: f.password } })).body)

/** A key for a new post, made of the time like Bluesky's own. Whoever knows it can look whether the post is there. */
function newKey(): string {
  let n = (BigInt(Date.now()) * 1000n + BigInt(randomInt(1000))) * 1024n + BigInt(randomInt(1024))
  let key = ''
  for (let i = 0; i < 13; i++, n /= 32n) key = '234567abcdefghijklmnopqrstuvwxyz'[Number(n % 32n)] + key
  return key
}

/** Links, names and tags. Bluesky doesn't look for them in a text; their place is counted in bytes. */
async function facetsOf(ask: AskFn, text: string): Promise<unknown[]> {
  const found: { at: number; text: string; feature: Record<string, string> }[] = []
  for (const m of text.matchAll(/(?<=^|[\s(])https?:\/\/[^\s<>]+/gi)) {
    let url = m[0].replace(/[.,;:!?'"’”»]+$/, '')
    // A bracket around the address isn't part of it; one inside is.
    while (url.endsWith(')') && url.split(')').length > url.split('(').length) url = url.slice(0, -1).replace(/[.,;:!?'"’”»]+$/, '')
    if (URL.canParse(url)) found.push({ at: m.index, text: url, feature: { $type: 'app.bsky.richtext.facet#link', uri: url } })
  }
  for (const m of text.matchAll(/(?<=^|\s)[#＃](?!\ufe0f)\S*[^\d\s\p{P}]\S*/gu)) {
    const tag = m[0].slice(1).replace(/\p{P}+$/u, '')
    if (tag.length <= 64) found.push({ at: m.index, text: m[0].slice(0, tag.length + 1), feature: { $type: 'app.bsky.richtext.facet#tag', tag } })
  }
  for (const m of text.matchAll(/(?<=^|[\s(])@((?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+[a-z](?:[a-z\d-]*[a-z\d])?)(?![\w@])/gi)) {
    // Somebody who isn't there stays a plain word.
    const { status, body } = await ask(query('com.atproto.identity.resolveHandle', { handle: m[1].toLowerCase() }), { ok: [400] })
    if (status === 200) found.push({ at: m.index, text: m[0], feature: { $type: 'app.bsky.richtext.facet#mention', did: did(body?.did) } })
  }
  const bytes = (t: string) => Buffer.byteLength(t)
  return found.sort((a, b) => a.at - b.at).map((f) => ({ index: { byteStart: bytes(text.slice(0, f.at)), byteEnd: bytes(text.slice(0, f.at) + f.text) }, features: [f.feature] }))
}

/** What people read of a post. A link whose words don't say where it leads shows that, too. */
function textOf(r: any): string {
  const bytes = Buffer.from(String(r?.text ?? ''))
  let text = ''
  let at = 0
  const links = (Array.isArray(r?.facets) ? r.facets : []).flatMap((f: any) => (Array.isArray(f?.features) ? f.features : []).filter((x: any) => typeof x?.uri === 'string').map((x: any) => ({ from: Number(f.index?.byteStart), to: Number(f.index?.byteEnd), uri: x.uri })))
  for (const l of links.sort((a: any, b: any) => a.from - b.from)) {
    if (!(l.from >= at && l.to > l.from && l.to <= bytes.length)) continue
    const words = bytes.toString('utf8', l.from, l.to)
    text += bytes.toString('utf8', at, l.to) + (words === l.uri ? '' : ` (${l.uri})`)
    at = l.to
  }
  text += bytes.toString('utf8', at)
  const e = r?.embed
  const media = e?.media ?? e
  const pictures = media?.images ?? media?.items
  const extra = [
    Array.isArray(pictures) && pictures.length ? `[Pictures with it: ${pictures.length}]` : '',
    media?.video ? '[A video with it]' : '',
    typeof media?.external?.uri === 'string' ? `[A link with it: ${media.external.uri}]` : '',
    e?.record ? '[It quotes something]' : ''
  ]
  return [text, ...extra].filter(Boolean).join('\n\n')
}

const tooLong = (body: string): string | null => {
  const n = Buffer.byteLength(body)
  return n > BYTES ? `Bluesky takes ${BYTES} bytes of text at most, and this has ${n}. Emoji and some scripts take several per character.` : null
}

async function picture(line: Line, f: Attachment): Promise<unknown> {
  // It's published as it is, so without the place and the device a photo has in it.
  const p = barePicture(await f.read())
  if (!p) throw new ChannelError('refused', `${f.name} isn’t a picture Switchboard can read.`)
  const { body } = await line.ask(`${HOME}com.atproto.repo.uploadBlob`, { method: 'POST', bytes: p.bytes, headers: { 'Content-Type': p.type }, timeout: 5 * 60_000 })
  if (!body?.blob?.ref) throw new ChannelError('refused', 'Bluesky took a picture but didn’t say where it is.')
  return { image: body.blob, alt: f.alt, aspectRatio: { width: p.w, height: p.h } }
}

async function video(line: Line, f: Attachment): Promise<unknown> {
  const me = did(line.account.id)
  const { body: now } = await line.ask(query('com.atproto.server.getSession'))
  if (now?.emailConfirmed === false) throw new ChannelError('refused', 'Bluesky only takes videos when your e-mail address is confirmed. Do that in its settings first.')
  const home = now?.didDoc?.service?.find?.((s: any) => String(s?.id).endsWith('#atproto_pds'))?.serviceEndpoint
  if (!URL.canParse(String(home))) throw new ChannelError('refused', 'Bluesky didn’t say which server the account is on.')
  // Keys for one thing only and a short time: the video service never sees the account's own.
  const pass = async (aud: string, lxm: string, minutes: number) => {
    const { body } = await line.ask(query('com.atproto.server.getServiceAuth', { aud, lxm, exp: String(Math.floor(Date.now() / 1000) + minutes * 60) }))
    if (typeof body?.token !== 'string' || !body.token) throw new ChannelError('refused', 'Bluesky gave no key for its video service.')
    return { Authorization: `Bearer ${body.token}` }
  }
  const { body: may } = await line.ask(query('app.bsky.video.getUploadLimits', {}, VIDEO), { headers: await pass('did:web:video.bsky.app', 'app.bsky.video.getUploadLimits', 1), ok: [401] })
  if (may?.canUpload !== true) throw new ChannelError('refused', `Bluesky doesn’t take a video from this account now${typeof may?.message === 'string' ? `: ${clean(may.message, 200)}` : '.'}`)
  if (may.remainingDailyBytes < f.size) throw new ChannelError('refused', 'The video is larger than what this account can upload today.')
  const parts: Buffer[] = []
  for (let at = 0; at < f.size; at += PART) parts.push(await f.part(at, PART))
  const bytes = Buffer.concat(parts)
  parts.length = 0
  const size = bareVideo(bytes)
  if (!size) throw new ChannelError('refused', `${f.name} isn’t an MP4 with a picture.`)
  if ('why' in size) throw new ChannelError('refused', `${f.name} ${size.why}`)
  const auth = await pass(`did:web:${new URL(home).host}`, 'com.atproto.repo.uploadBlob', 30)
  const up = await line.ask(query('app.bsky.video.uploadVideo', { did: me, name: `${newKey()}.mp4` }, VIDEO), { method: 'POST', bytes, headers: { ...auth, 'Content-Type': 'video/mp4' }, timeout: 30 * 60_000, ok: [401, 409] })
  if (up.status === 401) throw new ChannelError('refused', 'Bluesky’s video service didn’t accept the upload.')
  let job = up.body?.jobStatus ?? up.body
  // A video it has already comes with the blob right away, as an error.
  for (const end = Date.now() + READY, pause = [1000, 1000, 2000, 3000]; !job?.blob?.ref; ) {
    if (job?.state === 'JOB_STATE_FAILED') throw new ChannelError('refused', 'Bluesky couldn’t use the video.')
    if (typeof job?.jobId !== 'string' || !job.jobId) throw new ChannelError('refused', 'Bluesky took the video but didn’t say what became of it.')
    if (Date.now() > end) throw new ChannelError('refused', 'Bluesky didn’t get the video ready in time.')
    await wait(pause.shift() ?? 5000)
    const { body } = await line.ask(query('app.bsky.video.getJobStatus', { jobId: job.jobId }, VIDEO), { open: true })
    job = { jobId: job.jobId, ...(body?.jobStatus ?? {}) }
  }
  return { $type: 'app.bsky.embed.video', video: job.blob, ...(f.alt ? { alt: f.alt } : {}), aspectRatio: { width: size.w, height: size.h } }
}

/** Everything before the post itself. When it fails, nothing has been published, whatever went wrong. */
async function prepare(line: Line, d: Outgoing): Promise<Record<string, unknown>> {
  const long = tooLong(d.body)
  if (long) throw new ChannelError('refused', long)
  try {
    const more: Record<string, unknown> = {}
    if (d.kind === 'reply') {
      const [uri, cid, rootUri, rootCid] = d.ref!.split(' ')
      const { body } = await line.ask(query('app.bsky.feed.getPosts', { uris: uri }))
      const there = body?.posts?.find?.((p: any) => p?.uri === uri)
      if (!there) throw new ChannelError('refused', 'What this answers isn’t on Bluesky any more.')
      // Bluesky would take the answer, and nobody would see it.
      if (there.viewer?.replyDisabled || there.author?.viewer?.blocking || there.author?.viewer?.blockedBy) throw new ChannelError('refused', 'This account can’t answer there.')
      more.reply = { root: { uri: rootUri, cid: rootCid }, parent: { uri, cid } }
    }
    const facets = await facetsOf(line.ask, d.body)
    if (facets.length) more.facets = facets
    if (d.kind === 'video') more.embed = await video(line, d.files.find((f) => f.role === 'video')!)
    else if (d.files.length) {
      const images: unknown[] = []
      for (const f of d.files) images.push(await picture(line, f))
      more.embed = { $type: 'app.bsky.embed.images', images }
    }
    return more
  } catch (e) {
    if (!(e instanceof ChannelError)) throw new ChannelError('refused', 'A file couldn’t be read.')
    throw e.kind === 'unclear' ? new ChannelError('offline', e.message) : e
  }
}

export default {
  hosts: ['bsky.social', 'video.bsky.app'],
  headers: { Accept: 'application/json' },

  checkFields(f) {
    if (!/^(?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+[a-z](?:[a-z\d-]*[a-z\d])?$/.test(name(f))) return 'The handle has to look like name.bsky.social.'
    // The account's own password can do everything, so it isn't even sent.
    if (!/^[a-z\d]{4}(?:-[a-z\d]{4}){3}$/i.test(f.password ?? '')) return 'That isn’t an app password. One looks like xxxx-xxxx-xxxx-xxxx. Never enter the password of your account here.'
    return null
  },

  login: {
    async start(ask, fields) {
      try {
        return await signIn(ask, fields)
      } catch (e) {
        if (e instanceof ChannelError && e.kind === 'signIn') throw new ChannelError('refused', 'Bluesky doesn’t know this handle with this app password. An account on a server of its own can’t be connected.')
        throw e
      }
    },
    async renew(ask, fields, t) {
      const { status, body } = await ask(`${HOME}com.atproto.server.refreshSession`, { method: 'POST', headers: { Authorization: `Bearer ${t.refresh}` }, ok: [400, 401] })
      // The app password still works when a sign-in has ended. When it was deleted, this says so.
      return status === 200 ? tokens(body) : signIn(ask, fields)
    },
    async end(ask, t) {
      await ask(`${HOME}com.atproto.server.deleteSession`, { method: 'POST', headers: { Authorization: `Bearer ${t.refresh}` } })
    }
  },

  check: (d: DraftInput) => tooLong(d.body),

  limited({ status, headers }) {
    if (status !== 429) return undefined
    const reset = seconds(headers.get('ratelimit-reset'))
    return reset ? reset * 1000 : retryAfter(headers)
  },

  async who(line) {
    const { body } = await line.ask(query('com.atproto.server.getSession'))
    const id = did(body?.did)
    if (body.active === false) throw new ChannelError('refused', 'This account isn’t active on Bluesky.')
    if (!/^[a-z\d.-]{3,253}$/i.test(String(body.handle))) throw new ChannelError('refused', 'Bluesky didn’t say whose account this is.')
    return { id, name: body.handle, place: null, url: `https://bsky.app/profile/${id}` }
  },

  async read(line, cursor, since) {
    const from = cursor ? Date.parse(cursor) - OVERLAP : since
    const found: Found[] = []
    let next = cursor
    let page = ''
    // Only backwards from the newest. What lies behind this many pages is let go.
    for (let p = 0; p < PAGES; p++) {
      const { body } = await line.ask(query('app.bsky.notification.listNotifications', [['reasons', 'mention'], ['reasons', 'reply'], ['limit', '100'], ...(page ? [['cursor', page]] : [])]))
      const list: any[] = Array.isArray(body?.notifications) ? body.notifications : []
      let old = false
      for (const n of list) {
        // When Bluesky saw it, not when its writer says it was.
        const at = Date.parse(n?.indexedAt)
        if (!at) continue
        if (!next || at > Date.parse(next)) next = new Date(at).toISOString()
        if (at < from) { old = true; continue }
        const post = partsOf(n.uri)
        if (!post || !isRef(n) || !['mention', 'reply'].includes(n.reason) || post.by === line.account.id) continue
        const seen = n.author?.viewer
        if (seen?.muted || seen?.blocking || seen?.blockedBy) continue
        const root = isRef(n.record?.reply?.root) ? n.record.reply.root : n
        found.push({
          id: `post-${post.by}/${post.key}`, kind: 'comment', author: `@${n.author?.handle}`, title: null, text: textOf(n.record), url: pageOf(post.by, post.key), at,
          ref: [n.uri, n.cid, root.uri, root.cid].join(' '), thread: root.uri, where: `post ${post.key}`
        })
      }
      page = typeof body?.cursor === 'string' ? body.cursor : ''
      if (old || !page || !list.length) break
    }
    return { found, cursor: next }
  },

  async send(line, d, keep) {
    const more = await prepare(line, d)
    const me = did(line.account.id)
    const key = newKey()
    await keep(key)
    const { body } = await line.ask(`${HOME}com.atproto.repo.createRecord`, {
      method: 'POST',
      json: { repo: me, collection: POST, rkey: key, record: { $type: POST, text: d.body, createdAt: new Date().toISOString(), ...more } }
    })
    if (!partsOf(body?.uri)) throw new ChannelError('unclear', 'Bluesky took the post but didn’t say where it is.')
    return { url: pageOf(me, key) }
  },

  async find(line, d) {
    // The key was saved before the post was sent, so without one there was none.
    if (!d.trace) return null
    const me = did(line.account.id)
    const { status, body } = await line.ask(query('com.atproto.repo.getRecord', { repo: me, collection: POST, rkey: d.trace }), { ok: [400] })
    if (status === 200 && body?.value) return { url: pageOf(me, d.trace) }
    if (body?.error === 'RecordNotFound') return null
    throw new ChannelError('unclear', 'Bluesky didn’t say whether the post is there.')
  }
} satisfies Channel as Channel

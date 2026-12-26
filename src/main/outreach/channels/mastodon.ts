// Mastodon: posts, answers to people who mention the account, pictures and a video. Works with the user's
// own server, so every address is made from the field `server`, and nothing a server says leads elsewhere.
// https://docs.joinmastodon.org/methods/apps/, /oauth/, /statuses/, /media/, /notifications/, /instance/
import { createHash, randomBytes } from 'node:crypto'
import { ChannelError, LOOK_BACK, type Attachment, type Channel, type Found, type Line, type Outgoing } from '../channel'
import { retryAfter } from '../http'
import { cleanPicture, cleanVideo } from '../site'
import { linkOn, plain, sameText } from '../text'

/** Only what's needed: nothing here can follow, block, change the profile or read lists. */
const SCOPE = 'read:accounts read:notifications read:statuses write:media write:statuses'
/** The page shows the code instead of leading somewhere. */
const SHOW_CODE = 'urn:ietf:wg:oauth:2.0:oob'
/** Each mention can cost a request more, and a server allows 300 in five minutes. */
const PAGES = 2
const PER_PAGE = 40
/** How long a server may take to get a picture or video ready. */
const READY = 10 * 60_000
/** Mastodon counts every link as this many characters. */
const LINK = 23

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
const graphemes = (text: string): number => [...new Intl.Segmenter().segment(text)].length

/** The user's server, however they typed it: mastodon.social, https://mastodon.social/ or @me@mastodon.social. */
function server(fields: Record<string, string>): string | null {
  const typed = (fields.server ?? '').trim().replace(/^https:\/\//i, '').replace(/^@?[\w.-]+@/, '').replace(/\/+$/, '')
  if (!typed || /[\s/\\?#@:%]/.test(typed) || !URL.canParse(`https://${typed}`)) return null
  const { hostname } = new URL(`https://${typed}`)
  return /^(?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+[a-z][a-z\d-]*$/.test(hostname) ? hostname : null
}

const home = (line: Pick<Line, 'fields'>) => `https://${server(line.fields)}`
const api = (line: Pick<Line, 'fields'>, path: string) => `${home(line)}/api/${path}`

/** The account's own id: the first half of Identity.id. */
const me = (line: Line) => line.account.id.split('@')[0]

/** An id in an address, and only that. */
function id(v: unknown): string {
  const s = String(v ?? '')
  if (!/^[\w-]{1,64}$/.test(s)) throw new ChannelError('refused', 'Mastodon gave an id Switchboard can’t use.')
  return s
}

/** A post's page on the user's own server, also when somebody on another server wrote it. */
const page = (line: Line, s: any): string => linkOn([server(line.fields)!], `${home(line)}/@${String(s.account?.acct ?? '').replace(/[^\w.@-]/g, '')}/${id(s.id)}`, home(line))

/** What counts towards the limit: the warning too, a link as 23, and of @name@server only the name. */
function counted(text: string, warning: string): number {
  return graphemes(warning + text.replace(/https?:\/\/[^\s<>]*[^\s<>.,:;!?'")\]]/gi, 'x'.repeat(LINK)).replace(/(?<![\w/])(@\w+(?:[\w.-]*\w)?)@[\w.-]*\w/g, '$1'))
}

/** The server's own limits. Null when it doesn't say. */
const limits = async (line: Line): Promise<any> => (await line.ask(api(line, 'v2/instance'), { ok: [404] })).body?.configuration ?? null
const number = (v: unknown): number | null => (typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : null)

/** Without what a camera wrote into it: not every server takes that out. */
async function upload(line: Line, f: Attachment): Promise<string> {
  const { bytes, type } = f.role === 'video' ? { ...(await cleanVideo(f)), type: f.type } : await cleanPicture(f)
  const form = new FormData()
  form.append('file', new Blob([new Uint8Array(bytes)], { type }), f.name)
  if (f.alt) form.append('description', f.alt)
  const a = await line.ask(api(line, 'v2/media'), { method: 'POST', data: form, timeout: 10 * 60_000 })
  const media = id(a.body?.id)
  // 202 and 206: it's still working on it. A post with something unfinished would be refused.
  let { status } = a
  for (const end = Date.now() + READY, pause = [1000, 2000, 3000]; status !== 200; ) {
    if (Date.now() > end) throw new ChannelError('refused', 'Mastodon didn’t get the file ready in time.')
    await wait(pause.shift() ?? 5000)
    ;({ status } = await line.ask(api(line, `v1/media/${media}`)))
  }
  return media
}

/** Everything before the post itself. When it fails, nothing has been published, whatever went wrong. */
async function prepare(line: Line, d: Outgoing): Promise<string[]> {
  const max = line.account.max?.[d.kind]?.body ?? 500
  const long = counted(d.body, d.options.warning ?? '')
  if (long > max) throw new ChannelError('refused', `The text can have ${max} characters at most, and has ${long}${d.options.warning ? ' with the content warning' : ''}.`)
  if (!d.files.length) return []
  try {
    const has = await limits(line)
    const most = number(has?.statuses?.max_media_attachments)
    if (most && d.files.length > most) throw new ChannelError('refused', `This server takes ${most} files at most.`)
    const m = has?.media_attachments
    for (const f of d.files) {
      const size = number(f.role === 'video' ? m?.video_size_limit : m?.image_size_limit)
      if (size && f.size > size) throw new ChannelError('refused', `${f.name} is too large for this server. It takes ${Math.floor(size / 1024 / 1024)} MB at most.`)
      if (Array.isArray(m?.supported_mime_types) && !m.supported_mime_types.includes(f.type)) throw new ChannelError('refused', `This server doesn’t take files like ${f.name}.`)
      const words = number(m?.description_limit)
      if (words && [...f.alt].length > words) throw new ChannelError('refused', `The description of ${f.name} can have ${words} characters at most on this server.`)
    }
    const media: string[] = []
    for (const f of d.files) media.push(await upload(line, f))
    return media
  } catch (e) {
    if (!(e instanceof ChannelError)) throw new ChannelError('refused', 'A file couldn’t be read.')
    throw e.kind === 'unclear' ? new ChannelError('offline', e.message) : e
  }
}

/** The post a conversation began with, so that answers in one conversation are counted together. */
async function start(line: Line, s: any): Promise<string> {
  if (!s.in_reply_to_id) return id(s.id)
  const got = await line.ask(api(line, `v1/statuses/${id(s.id)}/context`), { ok: [404] }).catch((e) => {
    // One conversation a server can't show mustn't keep all the others from being read.
    if (e instanceof ChannelError && e.kind === 'unclear') return null
    throw e
  })
  return id(got?.body?.ancestors?.[0]?.id ?? s.in_reply_to_id)
}

export default {
  hosts: (f) => [server(f)].filter((h): h is string => !!h),
  headers: { Accept: 'application/json' },

  checkFields: (f) => (server(f) ? null : 'The server has to look like mastodon.social.'),

  code: {
    async start(ask, fields) {
      const at = home({ fields })
      const { body } = await ask(`${at}/api/v1/apps`, { method: 'POST', json: { client_name: 'Switchboard', redirect_uris: SHOW_CODE, scopes: SCOPE }, ok: [404] })
      if (typeof body?.client_id !== 'string' || typeof body.client_secret !== 'string') throw new ChannelError('refused', 'There’s no Mastodon at this address.')
      // Servers before 4.3 don't look at the challenge.
      const verifier = randomBytes(32).toString('base64url')
      const q = new URLSearchParams({ response_type: 'code', client_id: body.client_id, redirect_uri: SHOW_CODE, scope: SCOPE, code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256' })
      return { url: `${at}/oauth/authorize?${q}`, keep: { clientId: body.client_id, clientSecret: body.client_secret, verifier } }
    },

    async finish(ask, fields, code, keep) {
      const at = home({ fields })
      const { body } = await ask(`${at}/oauth/token`, { method: 'POST', form: { grant_type: 'authorization_code', client_id: keep.clientId, client_secret: keep.clientSecret, redirect_uri: SHOW_CODE, code, code_verifier: keep.verifier } })
      if (typeof body?.access_token !== 'string' || !body.access_token) throw new ChannelError('refused', 'Mastodon gave no key for this code. Connect again.')
      const ends = number(body.expires_in)
      // `end` is only given the tokens, so what it needs is kept with them.
      return { access: body.access_token, until: ends ? Date.now() + ends * 1000 : null, refresh: null, extra: { clientId: keep.clientId, clientSecret: keep.clientSecret, revoke: `${at}/oauth/revoke` } }
    },

    async end(ask, { access, extra }) {
      await ask(extra!.revoke, { method: 'POST', form: { client_id: extra!.clientId, client_secret: extra!.clientSecret, token: access } })
    }
  },

  // An answer without a mention reaches the server, but the person never hears of it.
  check: (d) => (d.kind === 'reply' && !/(?<![\w/@])@\w/.test(d.body) ? 'On Mastodon people only hear of an answer that names them. Put their name in it as it’s shown, like @name@server.' : null),

  limited({ status, headers }) {
    if (status !== 429) return undefined
    return Date.parse(headers.get('x-ratelimit-reset') ?? '') || retryAfter(headers)
  },

  async who(line) {
    const host = server(line.fields)!
    const { body } = await line.ask(api(line, 'v1/accounts/verify_credentials'))
    const name = String(body?.username ?? '')
    if (!/^\w[\w.-]*$/.test(name)) throw new ChannelError('refused', 'Mastodon didn’t say whose account this is.')
    const most = number((await limits(line))?.statuses?.max_characters)
    return {
      id: `${id(body.id)}@${host}`, name, place: host, url: `https://${host}/@${name}`,
      ...(most ? { max: { post: { body: most }, reply: { body: most }, video: { body: most } } } : {})
    }
  },

  async read(line, cursor, since) {
    const got: any[] = []
    let next = cursor
    let before = ''
    for (let p = 0; p < PAGES; p++) {
      // From the last one on, oldest page first, so that nothing is skipped. The first time backwards.
      const { body } = await line.ask(api(line, `v1/notifications?${new URLSearchParams({ 'types[]': 'mention', limit: String(PER_PAGE), ...(cursor ? { min_id: next! } : before ? { max_id: before } : {}) })}`))
      if (!Array.isArray(body) || !body.length) break
      if (cursor || !next) next = id(body[0].id)
      got.push(...body)
      before = id(body[body.length - 1].id)
      if (body.length < PER_PAGE || (!cursor && Date.parse(body[body.length - 1].created_at) < since)) break
    }
    const found: Found[] = []
    for (const { type, status: s } of got) {
      // "direct" is a private message, "private" is for followers only. Neither is kept, shown or given to an agent.
      if (type !== 'mention' || !['public', 'unlisted'].includes(s?.visibility) || String(s.account?.id) === me(line)) continue
      const at = Date.parse(s.created_at)
      if (!cursor && at < since) continue
      const files = Array.isArray(s.media_attachments) ? s.media_attachments.length : 0
      const text = [s.spoiler_text ? `Content warning: ${s.spoiler_text}` : '', plain(s.content), files ? `[Files with it: ${files}]` : ''].filter(Boolean).join('\n\n')
      found.push({ id: `post-${id(s.id)}`, kind: 'comment', author: `@${s.account?.acct}`, title: null, text, url: page(line, s), at, ref: `${s.visibility}/${s.id}`, thread: await start(line, s), where: `post ${s.id}` })
    }
    return { found, cursor: next }
  },

  async send(line, d, keep) {
    const media = await prepare(line, d)
    // With files, their ids are what `find` knows the post by.
    if (media.length) await keep(media.join())
    // As far as the post it answers, and no further.
    const [reach, answers] = d.kind === 'reply' ? d.ref!.split('/') : [d.options.visibility, null]
    if (!['public', 'unlisted', 'private'].includes(reach)) throw new ChannelError('refused', 'Choose who can see the post first.')
    const warning = d.options.warning
    const { body } = await line.ask(api(line, 'v1/statuses'), {
      method: 'POST',
      // The same draft within an hour gets the post that's there already.
      headers: { 'Idempotency-Key': createHash('sha256').update(JSON.stringify([d.kind, d.body, d.options, d.ref, d.files.map((f) => [f.name, f.size, f.alt])])).digest('hex') },
      json: { status: d.body, visibility: reach, ...(media.length ? { media_ids: media } : {}), ...(answers ? { in_reply_to_id: answers } : {}), ...(warning ? { spoiler_text: warning, sensitive: true } : {}) }
    })
    if (!body?.id) throw new ChannelError('unclear', 'Mastodon took the post but didn’t say where it is.')
    return { url: page(line, body) }
  },

  async find(line, d) {
    // The files are ready before the post is sent, so without them there was none.
    if (d.files.length && !d.trace) return null
    const media = d.trace?.split(',')[0]
    let before = ''
    for (let p = 0; p < 5; p++) {
      const { body } = await line.ask(api(line, `v1/accounts/${id(me(line))}/statuses?${new URLSearchParams({ limit: '40', exclude_reblogs: 'true', ...(before ? { max_id: before } : {}) })}`))
      if (!Array.isArray(body)) break
      for (const s of body) {
        if (Date.parse(s.created_at) < d.triedAt - LOOK_BACK) return null
        if (s.visibility === 'direct') continue
        if (media) {
          if (s.media_attachments?.some((m: any) => String(m.id) === media)) return { url: page(line, s) }
        } else if (String(s.in_reply_to_id ?? '') === (d.ref?.split('/')[1] ?? '') && (s.spoiler_text ?? '') === (d.options.warning ?? '')) {
          // The page has the text as HTML, with names shortened; this is how it was written.
          if (sameText((await line.ask(api(line, `v1/statuses/${id(s.id)}/source`))).body?.text, d.body)) return { url: page(line, s) }
        }
      }
      if (!body.length) return null
      before = id(body[body.length - 1].id)
    }
    throw new ChannelError('unclear', 'There are too many posts on Mastodon to tell.')
  }
} satisfies Channel as Channel

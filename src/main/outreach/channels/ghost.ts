// Ghost: posts on the user's own site, with the key of a custom integration. Integrations can't reach
// comments. https://docs.ghost.org/admin-api, /posts/creating-a-post, /posts/publishing-a-post, /images/uploading-an-image
import { createHmac } from 'node:crypto'
import { ChannelError, type Channel, type Line, type Outgoing } from '../channel'
import { before, cleanPicture, oddHtml, plainName, siteOf, tagsOf } from '../site'
import { plain } from '../text'

const KEY = /^([\da-f]{24}):([\da-f]{64})$/i

const site = (f: Record<string, string>): string | null => siteOf(f.site, /\/ghost(?:\/.*)?$/i)
const at = (line: Pick<Line, 'fields'>, path: string, q: Record<string, string> = {}): string => `${site(line.fields)}/ghost/api/admin/${path}/?${new URLSearchParams(q)}`

const part = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url')

/** Ghost takes a token for five minutes at most. It starts a little early, for a clock that's behind. */
function signed(key: string): string {
  const [, id, secret] = KEY.exec(key)!
  const iat = Math.floor(Date.now() / 1000) - 30
  const text = `${part({ alg: 'HS256', typ: 'JWT', kid: id })}.${part({ iat, exp: iat + 300, aud: '/admin/' })}`
  return `${text}.${createHmac('sha256', Buffer.from(secret, 'hex')).update(text).digest('base64url')}`
}

function id(v: unknown): string {
  if (!/^[\da-f]{24}$/i.test(String(v ?? ''))) throw new ChannelError('refused', 'Ghost gave an id Switchboard can’t use.')
  return String(v)
}

/** What has to be the same after Ghost turned the text into its own format: the words, the links and the pictures. */
const core = (html: string): string => `${plain(html).replace(/&\w+;|[^\p{L}\p{N}]+/gu, '')} ${html.match(/<img\b/gi)?.length ?? 0}`

/** First as a draft that nobody sees. Then making it public is one request that can't make a second post, and `find` can ask for exactly this one. */
async function draft(line: Line, d: Outgoing): Promise<{ id: string; updated: string }> {
  const f = d.files.find((x) => x.role === 'image')
  let picture = {}
  if (f) {
    const data = new FormData()
    const { bytes, type } = await cleanPicture(f)
    data.append('file', new Blob([new Uint8Array(bytes)], { type }), plainName(f))
    data.append('purpose', 'image')
    const url = (await line.ask(at(line, 'images/upload'), { method: 'POST', data, timeout: 5 * 60_000 })).body?.images?.[0]?.url
    if (typeof url !== 'string') throw new ChannelError('refused', 'Ghost didn’t say where it put the picture.')
    picture = { feature_image: url, ...(f.alt ? { feature_image_alt: f.alt } : {}) }
  }
  const post = { title: d.title, html: d.body, status: 'draft', visibility: d.options.visibility, tags: tagsOf(d.options.tags), ...picture }
  const p = (await line.ask(at(line, 'posts', { source: 'html', formats: 'html' }), { method: 'POST', json: { posts: [post] } })).body?.posts?.[0]
  const made = { id: id(p?.id), updated: String(p.updated_at) }
  if (core(String(p.html ?? '')) !== core(d.body)) {
    await remove(line, made.id)
    throw new ChannelError('refused', 'Ghost would change the text or leave a part of it out. Use only paragraphs, headings, lists, links and pictures.')
  }
  return made
}

/** Only ever a draft that isn't public. When it fails, that's all that is left behind. */
const remove = (line: Line, post: string) => line.ask(at(line, `posts/${post}`), { method: 'DELETE' }).catch(() => {})

export default {
  hosts: (f) => [site(f)].flatMap((s) => (s ? [new URL(s).host] : [])),
  headers: { Accept: 'application/json', 'Accept-Version': 'v5.0' },
  authorize: (f) => ({ Authorization: `Ghost ${signed(f.key)}` }),

  checkFields(f) {
    if (!site(f)) return 'The address has to look like https://example.com.'
    return KEY.test(f.key) ? null : 'That isn’t an Admin API key. It has 24 letters and numbers, a colon and 64 more.'
  },

  check: oddHtml,
  problem: (body) => [body?.errors?.[0]?.context, body?.errors?.[0]?.message].find((x) => typeof x === 'string'),

  async who(line) {
    const about = (await line.ask(at(line, 'site'), { ok: [404] })).body?.site
    if (!about) throw new ChannelError('refused', 'There’s no Ghost at this address. Copy the “API URL” next to the key.')
    // The first one answers anybody. This one needs the key.
    await line.ask(at(line, 'posts', { limit: '1', fields: 'id' }))
    const place = site(line.fields)!.replace(/^https:\/\//, '')
    return { id: place, name: null, place, url: `https://${place}`, site: typeof about.url === 'string' ? about.url : null }
  },

  async send(line, d, keep) {
    const made = await before(() => draft(line, d))
    await keep(made.id)
    try {
      // Without naming a newsletter, Ghost sends no e-mails.
      const { body } = await line.ask(at(line, `posts/${made.id}`), { method: 'PUT', json: { posts: [{ updated_at: made.updated, status: 'published' }] } })
      const p = body?.posts?.[0]
      if (p?.status !== 'published') throw new ChannelError(p?.status ? 'refused' : 'unclear', p?.status ? 'Ghost didn’t make the post public.' : 'Ghost didn’t say whether the post is public.')
      return { url: p.url ?? null }
    } catch (e) {
      if (e instanceof ChannelError && e.kind !== 'unclear') await remove(line, made.id)
      throw e
    }
  },

  async find(line, d) {
    // Without its id the draft was never made, let alone made public.
    if (!d.trace) return null
    const { status, body } = await line.ask(at(line, `posts/${id(d.trace)}`, { fields: 'id,status,url' }), { ok: [404] })
    const p = body?.posts?.[0]
    if (status !== 404 && !p?.status) throw new ChannelError('unclear', 'Ghost didn’t say whether the post is public.')
    return p?.status === 'published' ? { url: p.url ?? null } : null
  }
} satisfies Channel as Channel

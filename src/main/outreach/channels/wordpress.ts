// WordPress: posts, comments and answers to them, on the user's own site, with an application password.
// https://developer.wordpress.org/rest-api/using-the-rest-api/authentication/, /reference/posts/, /comments/,
// /media/, /tags/, /users/
import { ChannelError, LOOK_BACK, type Channel, type Found, type Line, type Outgoing } from '../channel'
import { before, cleanPicture, oddHtml, plainName, siteOf, tagsOf } from '../site'
import { plain } from '../text'
import { alike } from '../unasked'

const PAGES = 5
/** A comment keeps its date while it waits to be allowed, so it can appear among older ones. */
const LATE = 3 * 24 * 3600_000

const site = (f: Record<string, string>): string | null => siteOf(f.site, /\/(?:wp-admin|wp-login\.php|wp-json)(?:\/.*)?$/i)
const placeOf = (address: string): string => address.replace(/^https:\/\//, '')

/** This form of the address works on every site, also where the short one (/wp-json/) is off. */
const at = (line: Pick<Line, 'fields'>, path: string, q: Record<string, string> = {}): string => `${site(line.fields)}/?${new URLSearchParams({ rest_route: path, ...q })}`

/** The user's own id: the first half of Identity.id. */
const me = (line: Line): string => line.account.id.split('@')[0]

/** An id in an address, and only that. */
function id(v: unknown): string {
  if (!/^\d{1,20}$/.test(String(v ?? ''))) throw new ChannelError('refused', 'WordPress gave an id Switchboard can’t use.')
  return String(v)
}

/** Without a zone, WordPress means UTC. */
const time = (gmt: unknown): number => Date.parse(`${gmt}Z`)

/** The site knows tags by number. It may have written "&" as "&amp;". */
async function tagIds(line: Line, names: string[]): Promise<number[]> {
  const ids: number[] = []
  for (const name of names) {
    const { body } = await line.ask(at(line, '/wp/v2/tags', { search: name, per_page: '100', _fields: 'id,name' }))
    const tag = Array.isArray(body) && body.find((t: any) => plain(t.name).toLowerCase() === name.toLowerCase())
    if (!tag) throw new ChannelError('refused', `The site has no tag “${name}” yet. Add it in WordPress, or leave it out.`)
    ids.push(Number(id(tag.id)))
  }
  return ids
}

async function picture(line: Line, d: Outgoing): Promise<number | null> {
  const f = d.files.find((x) => x.role === 'image')
  if (!f) return null
  const { bytes, type } = await cleanPicture(f)
  const { body } = await line.ask(at(line, '/wp/v2/media'), { method: 'POST', headers: { 'Content-Type': type, 'Content-Disposition': `attachment; filename="${plainName(f)}"` }, bytes, timeout: 5 * 60_000 })
  const media = id(body?.id)
  if (f.alt) await line.ask(at(line, `/wp/v2/media/${media}`), { method: 'POST', json: { alt_text: f.alt } })
  return Number(media)
}

/** First as a draft that nobody sees. Then making it public is one request that can't make a second post, and `find` can ask for exactly this one. */
async function post(line: Line, d: Outgoing, keep: (trace: string) => Promise<void>): Promise<{ url: string | null }> {
  const draft = await before(async () => {
    const tags = await tagIds(line, tagsOf(d.options.tags))
    const media = await picture(line, d)
    return id((await line.ask(at(line, '/wp/v2/posts'), { method: 'POST', json: { status: 'draft', title: d.title, content: d.body, ...(tags.length ? { tags } : {}), ...(media ? { featured_media: media } : {}) } })).body?.id)
  })
  await keep(draft)
  try {
    const { body } = await line.ask(at(line, `/wp/v2/posts/${draft}`), { method: 'POST', json: { status: 'publish' } })
    if (body?.status && body.status !== 'publish') throw new ChannelError('refused', 'WordPress didn’t make the post public. Your user there may not be allowed to publish.')
    if (!body?.status) throw new ChannelError('unclear', 'WordPress didn’t say whether the post is public.')
    return { url: body.link ?? null }
  } catch (e) {
    // It isn't public, so it goes in the bin there. When that fails, only a draft is left behind.
    if (e instanceof ChannelError && e.kind !== 'unclear') await line.ask(at(line, `/wp/v2/posts/${draft}`), { method: 'DELETE' }).catch(() => {})
    throw e
  }
}

/** Titles of the posts that were commented on. Pages have comments, too, but aren't in this list. */
async function titles(line: Line, posts: string[]): Promise<Map<string, string>> {
  if (!posts.length) return new Map()
  const { body } = await line.ask(at(line, '/wp/v2/posts', { include: posts.slice(0, 100).join(), per_page: '100', _fields: 'id,title' }), { ok: [400, 403, 404] })
  return new Map((Array.isArray(body) ? body : []).map((p: any) => [String(p.id), plain(p.title?.rendered)]))
}

export default {
  hosts: (f) => [site(f)].flatMap((s) => (s ? [new URL(s).host] : [])),
  headers: { Accept: 'application/json' },
  // The spaces are only there to make it easier to read.
  authorize: (f) => ({ Authorization: `Basic ${Buffer.from(`${f.user}:${f.password.replace(/\s+/g, '')}`).toString('base64')}` }),

  checkFields(f) {
    if (!site(f)) return 'The address has to look like https://example.com.'
    return f.user.includes(':') ? 'A user name in WordPress has no colon in it.' : null
  },

  check(d) {
    // [name] in a post runs whatever a plugin has under that name. WordPress shows [[name]] as [name].
    if (d.kind === 'post' && /(?<![\w[])\[\/?[a-z][\w-]*(?=[\s\]/])/i.test(d.body)) return 'A word in square brackets can start a program on a WordPress site. Use round ones, or write it as [[word]].'
    return oddHtml(d)
  },
  problem: (body) => (typeof body?.message === 'string' ? plain(body.message) : undefined),

  async who(line) {
    const a = await line.ask(at(line, '/wp/v2/users/me', { context: 'edit', _fields: 'id,name,capabilities' }), { ok: [401, 404] })
    if (a.status === 401) throw new ChannelError('signIn', 'WordPress didn’t accept the user name and application password. If both are right, the site’s host may take them out of requests; its support can turn that off.')
    if (!a.body?.id) throw new ChannelError('refused', 'There’s no WordPress at this address that programs can use. Some security plugins turn that off.')
    const place = placeOf(site(line.fields)!)
    return { id: `${id(a.body.id)}@${place}`, name: String(a.body.name || line.fields.user), place, url: `https://${place}`, ...(a.body.capabilities && !a.body.capabilities.publish_posts ? { cannot: ['post' as const] } : {}) }
  },

  async read(line, cursor, since) {
    const from = cursor ? Number(cursor) - LATE : since
    const got: any[] = []
    for (let p = 1; p <= PAGES; p++) {
      const { body } = await line.ask(at(line, '/wp/v2/comments', { order: 'desc', orderby: 'date_gmt', per_page: '100', page: String(p), _fields: 'id,post,author,author_name,date_gmt,content,link' }), { ok: p > 1 ? [400] : [] })
      // There's no such page: the one before was full by chance.
      if (p > 1 && !Array.isArray(body)) break
      if (!Array.isArray(body)) throw new ChannelError('refused', 'WordPress didn’t give a list of comments.')
      got.push(...body)
      if (body.length < 100 || time(body[body.length - 1].date_gmt) < from) break
    }
    const fresh = got.filter((c) => time(c.date_gmt) >= from && String(c.author) !== me(line))
    const named = await titles(line, [...new Set(fresh.filter((c) => !cursor || time(c.date_gmt) > Number(cursor)).map((c) => id(c.post)))])
    const found = fresh.map((c): Found => ({
      id: `comment-${id(c.id)}`, kind: 'comment', author: plain(c.author_name), title: named.get(String(c.post)) ?? null, text: plain(c.content?.rendered), url: String(c.link ?? ''), at: time(c.date_gmt),
      ref: `${id(c.post)}/${c.id}`, thread: String(c.post), where: `comment ${c.id} on post ${c.post}`
    }))
    return { found, cursor: String(Math.max(cursor ? Number(cursor) : since, ...got.map((c) => time(c.date_gmt)).filter((t) => t <= Date.now()))) }
  },

  async send(line, d, keep) {
    if (d.kind === 'post') return post(line, d, keep)
    const [on, parent] = d.ref!.split('/')
    const { body } = await line.ask(at(line, '/wp/v2/comments'), { method: 'POST', json: { post: Number(on), parent: Number(parent), content: d.body } })
    if (!body?.id) throw new ChannelError('unclear', 'WordPress took the reply but didn’t say where it is.')
    return { url: body.link ?? null, ...(body.status && body.status !== 'approved' ? { note: 'WordPress holds the reply back until somebody allows it there, under Comments.' } : {}) }
  },

  async find(line, d) {
    if (d.kind === 'post') {
      // Without its number the draft was never made, let alone made public.
      if (!d.trace) return null
      const { status, body } = await line.ask(at(line, `/wp/v2/posts/${id(d.trace)}`, { context: 'edit', _fields: 'status,link' }), { ok: [404] })
      if (status !== 404 && !body?.status) throw new ChannelError('unclear', 'WordPress didn’t say whether the post is public.')
      return body?.status === 'publish' ? { url: body.link ?? null } : null
    }
    const [on, parent] = d.ref!.split('/')
    const q = { post: on, parent, order: 'desc', per_page: '100', _fields: 'id,author,date_gmt,content,link' }
    // Only who can allow comments sees the ones that wait.
    const all = await line.ask(at(line, '/wp/v2/comments', { ...q, status: 'all' }), { ok: [400, 401, 403] })
    const some = all.status < 300 ? all : await line.ask(at(line, '/wp/v2/comments', q))
    // WordPress changes quotes and dashes, so the words are compared.
    const mine = (Array.isArray(some.body) ? some.body : []).find((c: any) => String(c.author) === me(line) && time(c.date_gmt) > d.triedAt - LOOK_BACK && alike(plain(c.content?.rendered), plain(d.body)))
    if (!mine && some !== all) throw new ChannelError('unclear', 'WordPress doesn’t show replies that wait to be allowed.')
    return mine ? { url: mine.link ?? null } : null
  }
} satisfies Channel as Channel

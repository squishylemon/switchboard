// DeviantArt: pictures with a title and a description, comments on the user's own works and answers to them.
// The user's own application is a "public" one, so there's no secret: signing in is secured by PKCE.
// https://deviantart.readme.io/docs/authentication, /docs/errors, /reference/stash_submit, /stash_publish,
// /gallery_all, /comments_deviation, /comments_post_deviation, /deviation_metadata, /user_whoami
// Loopback addresses with a fixed port: https://github.com/wix-incubator/DeviantArt-API/issues/1304
import { ChannelError, LOOK_BACK, type Answer, type Ask, type Channel, type Found, type Line, type Outgoing } from '../channel'
import { before, cleanPicture, oddHtml, plainName, tagsOf } from '../site'
import { plain } from '../text'
import { alike } from '../unasked'

const API = 'https://www.deviantart.com/api/v1/oauth2'
/** The newest works, whose comments are read. A page has 24. */
const PAGES = 5
/** Works whose comments are read in one go: DeviantArt slows down whoever asks for a lot at once. The others are next. */
const AT_ONCE = 30
const THREAD_PAGES = 5

/** For a large file the status is sent before it's done, so an error can come with a 200. */
async function call(line: Pick<Line, 'ask'>, path: string, q: Record<string, string> = {}, o?: Ask): Promise<Answer> {
  const a = await line.ask(`${API}/${path}?${new URLSearchParams(q)}`, o)
  if (a.body?.error || a.body?.status === 'error') throw new ChannelError('refused', `DeviantArt refused it (${String(a.body.error ?? 'error').replace(/[^\w ]/g, '').slice(0, 40)}).`)
  return a
}

/** An id in an address, and only that. */
function id(v: unknown): string {
  if (!/^[\w-]{1,64}$/.test(String(v ?? ''))) throw new ChannelError('refused', 'DeviantArt gave an id Switchboard can’t use.')
  return String(v)
}

/** Seconds, or a date. */
const time = (v: unknown): number => (/^\d+$/.test(String(v)) ? Number(v) * 1000 : Date.parse(String(v)))

async function* comments(line: Line, work: string, q: Record<string, string>): AsyncGenerator<any> {
  let offset = 0
  for (let p = 0; p < THREAD_PAGES; p++) {
    const { body } = await call(line, `comments/deviation/${work}`, { ...q, limit: '50', offset: String(offset) })
    yield* Array.isArray(body?.thread) ? body.thread : []
    if (!body?.has_more || !(body.next_offset > offset)) return
    offset = body.next_offset
  }
}

/** First into Sta.sh, which others don't see. Making it public is one request, and DeviantArt refuses the same item a second time. */
async function post(line: Line, d: Outgoing, keep: (trace: string) => Promise<void>): Promise<{ url: string | null }> {
  const ai = String(d.options.generated === 'yes')
  const item = await before(async () => {
    const f = d.files.find((x) => x.role === 'image')!
    const { bytes, type } = await cleanPicture(f)
    const data = new FormData()
    data.append('title', d.title!)
    data.append('artist_comments', d.body)
    for (const t of tagsOf(d.options.tags)) data.append('tags[]', t)
    data.append('is_ai_generated', ai)
    data.append('file', new Blob([new Uint8Array(bytes)], { type }), plainName(f))
    return id((await call(line, 'stash/submit', {}, { method: 'POST', data, timeout: 5 * 60_000 })).body?.itemid)
  })
  await keep(item)
  const mature = d.options.mature !== 'no'
  const { body } = await call(line, 'stash/publish', {}, {
    method: 'POST', timeout: 60_000,
    form: { itemid: item, is_mature: String(mature), ...(mature ? { mature_level: d.options.mature } : {}), is_ai_generated: ai, allow_comments: 'true' }
  })
  if (!body?.deviationid) throw new ChannelError('unclear', 'DeviantArt didn’t say whether the picture is public.')
  return { url: body.url ?? null }
}

export default {
  hosts: ['www.deviantart.com'],
  headers: { Accept: 'application/json', 'dA-minor-version': '20240701' },

  oauth: () => ({
    authorize: 'https://www.deviantart.com/oauth2/authorize',
    token: 'https://www.deviantart.com/oauth2/token',
    revoke: 'https://www.deviantart.com/oauth2/revoke',
    // Without it, this would end the sign-ins of the user's other projects as well.
    revokes: { revoke_refresh_only: 'true' },
    scope: 'browse user stash publish comment.post',
    redirect: { host: '127.0.0.1', port: 47813, path: '/deviantart' },
    pkce: true,
    refreshes: true,
    ended: 'DeviantArt asks for that every three months.'
  }),

  checkFields: (f) => (/^\d{1,12}$/.test(f.clientId) ? null : 'The client ID is a number.'),

  check(d) {
    if (d.kind === 'reply') return /<[a-z!/?]|&(?:#\w+|\w+);/i.test(d.body) ? 'A reply on DeviantArt is plain text here: leave out HTML, and write characters as they are.' : null
    const tags = tagsOf(d.options.tags)
    if (tags.some((t) => !/^[\p{L}\p{M}\p{N}_]+$/u.test(t))) return 'A tag on DeviantArt can only have letters, numbers and _.'
    return oddHtml(d)
  },

  async who(line) {
    const { body } = await call(line, 'user/whoami')
    const name = id(body?.username)
    return { id: id(body.userid), name, place: 'DeviantArt', url: `https://www.deviantart.com/${name}` }
  },

  // `cursor` has how many comments each work had. Only works with another number are asked about.
  async read(line, cursor, since) {
    const had: Record<string, number> = cursor ? JSON.parse(cursor) : {}
    const now: Record<string, number> = {}
    const works: any[] = []
    for (let p = 0, offset = 0; p < PAGES; p++) {
      const { body } = await call(line, 'gallery/all', { limit: '24', offset: String(offset) })
      if (!Array.isArray(body?.results)) throw new ChannelError('refused', 'DeviantArt didn’t give a list of your works.')
      works.push(...body.results.filter((w: any) => !w.is_deleted))
      if (!body.has_more || !(body.next_offset > offset)) break
      offset = body.next_offset
    }
    const found: Found[] = []
    let asked = 0
    for (const w of works) {
      const work = id(w.deviationid)
      const count = Number(w.stats?.comments ?? 0)
      if (count !== (had[work] ?? 0)) {
        if (++asked > AT_ONCE) {
          if (work in had) now[work] = had[work]
          continue
        }
        for await (const c of comments(line, work, { maxdepth: '5' })) {
          if (c.hidden || !(time(c.posted) >= since) || c.user?.userid === line.account.id) continue
          found.push({ id: `comment-${id(c.commentid)}`, kind: 'comment', author: c.user?.username, title: w.title ?? null, text: plain(c.body), url: String(w.url ?? ''), at: time(c.posted), ref: `${work}/${c.commentid}`, thread: work, where: `comment ${c.commentid} on ${work}` })
        }
      }
      now[work] = count
    }
    return { found, cursor: JSON.stringify(now) }
  },

  async send(line, d, keep) {
    if (d.kind === 'post') return post(line, d, keep)
    const [work, comment] = d.ref!.split('/').map(id)
    const { body: w } = await before(() => call(line, `deviation/${work}`))
    if (w?.is_deleted || w?.allows_comments === false) throw new ChannelError('refused', 'Nobody can comment on this work any more.')
    const { body } = await call(line, `comments/post/deviation/${work}`, {}, { method: 'POST', form: { commentid: comment, body: d.body } })
    if (!body?.commentid) throw new ChannelError('unclear', 'DeviantArt took the reply but didn’t say where it is.')
    return { url: w?.url ?? null }
  },

  async find(line, d) {
    const mine = (at: unknown, text: unknown) => time(at) > d.triedAt - LOOK_BACK && alike(plain(text), plain(d.body))
    if (d.kind === 'post') {
      // Without its number it never got to Sta.sh, let alone out of it.
      if (!d.trace) return null
      const { body } = await call(line, 'gallery/all', { limit: '24' })
      const named = (body?.results ?? []).filter((w: any) => plain(w.title) === d.title && time(w.published_time) > d.triedAt - LOOK_BACK)
      if (!named.length) return null
      const about = (await call(line, 'deviation/metadata', Object.fromEntries(named.map((w: any, i: number) => [`deviationids[${i}]`, id(w.deviationid)])))).body?.metadata ?? []
      const it = named.find((w: any) => about.some((m: any) => m.deviationid === w.deviationid && mine(w.published_time, m.description)))
      return it ? { url: it.url ?? null } : null
    }
    const [work, comment] = d.ref!.split('/').map(id)
    for await (const c of comments(line, work, { maxdepth: '5' })) {
      if (c.parentid === comment && c.user?.userid === line.account.id && mine(c.posted, c.body)) return { url: (await call(line, `deviation/${work}`)).body?.url ?? null }
    }
    return null
  }
} satisfies Channel as Channel

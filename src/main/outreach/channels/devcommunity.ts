// DEV (dev.to): articles, and the comments on them. Nothing here writes a comment: DEV asks for ones by
// people only, and its API can't.
// https://developers.forem.com/api/v1 (articles, comments, users/me), and the software DEV runs on:
// github.com/forem/forem, app/controllers/concerns/api, app/models/article.rb, config/initializers/rack_attack.rb
import { ChannelError, LOOK_BACK, type Channel, type Found, type Line } from '../channel'
import { isPrivate } from '../http'
import { tagsOf } from '../site'
import { plain, sameText } from '../text'
import { noted } from '../unasked'

const API = 'https://dev.to/api/'
/** DEV allows 4 requests a second and 40 a minute, and looking whose key it is needs some of them. */
const AT_ONCE = 10
const GAP = 400
/** The number of comments can be ahead of the list of them, so a list is looked at again for this long. */
const AGAIN = 60 * 60_000

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))

/** An id in an address, and only that. */
function id(v: unknown): number {
  if (!/^\d{1,15}$/.test(String(v ?? ''))) throw new ChannelError('refused', 'DEV gave an id Switchboard can’t use.')
  return Number(v)
}

const whole = (typed: string): boolean => URL.canParse(typed) && new URL(typed).protocol === 'https:' && !isPrivate(new URL(typed).hostname) && !/\s/.test(typed)

/** The newest 30 published ones. */
async function articles(line: Line): Promise<any[]> {
  const { body } = await line.ask(`${API}articles/me`)
  if (!Array.isArray(body)) throw new ChannelError('refused', 'DEV didn’t give a list of articles.')
  return body
}

/** How many comments an article had, and when that changed. */
type Seen = Record<string, [count: number, at: number]>

export default {
  hosts: ['dev.to'],
  headers: { Accept: 'application/vnd.forem.api-v1+json' },
  authorize: (f) => ({ 'api-key': f.token }),
  checkFields: (f) => (/^[\x21-\x7e]+$/.test(f.token) ? null : 'That isn’t an API key. Copy the whole key from DEV.'),

  check(d) {
    // DEV takes a title, tags and more from there, over the ones the user approved.
    if (/^\s*---/.test(d.body)) return 'The text can’t start with ---. DEV reads that as settings.'
    // An AI's draft can't go out without the note, so it can't go out with this label either.
    if (d.options.ai === 'no_ai' && noted(d.body, 'markdown', true)) return 'The text says an AI wrote it, so the AI label can’t be “No AI”.'
    const tags = tagsOf(d.options.tags)
    if (tags.length > 4) return 'DEV takes four tags at most.'
    const odd = tags.find((t) => !/^[a-z\d]{1,30}$/i.test(t))
    if (odd) return `DEV doesn’t take the tag “${odd}”. Tags there have only letters and digits, and 30 at most.`
    if (d.options.cover && !whole(d.options.cover)) return 'The cover picture needs a whole address that starts with https://.'
    return d.options.original && !whole(d.options.original) ? 'Where it was published first needs a whole address that starts with https://.' : null
  },

  async who(line) {
    const { status, body } = await line.ask(`${API}users/me`, { ok: [401] })
    if (status === 401) throw new ChannelError('signIn', 'DEV doesn’t accept the API key. It may have been revoked, or the account is suspended.')
    const name = String(body?.username ?? '')
    if (!/^\w+$/.test(name)) throw new ChannelError('refused', 'DEV didn’t say whose account this is.')
    return { id: String(id(body.id)), name, place: null, url: `https://dev.to/${name}` }
  },

  async read(line, cursor, since) {
    const before: Seen = cursor ? JSON.parse(cursor) : {}
    const now = Date.now()
    const seen: Seen = {}
    const found: Found[] = []
    let asked = 0
    for (const a of await articles(line)) {
      const key = String(id(a.id))
      if (before[key]) seen[key] = before[key]
      const count = Number(a.comments_count) || 0
      const [was, at] = before[key] ?? [0, 0]
      if (count === was && now - at > AGAIN) continue
      // The rest is for the next time.
      if (asked++ >= AT_ONCE) continue
      await wait(GAP)
      const { status, body } = await line.ask(`${API}comments?a_id=${key}`, { ok: [404] })
      if (status !== 404 && !Array.isArray(body)) throw new ChannelError('refused', 'DEV didn’t give a list of comments.')
      const add = (list: any[]) => {
        for (const c of list) {
          const at = Date.parse(c.created_at)
          // One that was deleted or hidden has no name any more, but its answers are still there.
          if (c.user?.username && c.user.username !== line.account.name && at >= since && /^[\da-z]{1,20}$/.test(c.id_code)) {
            found.push({ id: `comment-${c.id_code}`, kind: 'comment', author: `@${c.user.username}`, title: a.title, text: plain(c.body_html), url: `https://dev.to/${encodeURIComponent(c.user.username)}/comment/${c.id_code}`, at, ref: `${key}/${c.id_code}`, thread: key, where: `comment ${c.id_code} on article ${key}` })
          }
          if (Array.isArray(c.children)) add(c.children)
        }
      }
      if (Array.isArray(body)) add(body)
      seen[key] = count === was ? [was, at] : [count, now]
    }
    return { found, cursor: JSON.stringify(seen) }
  },

  async send(line, d) {
    const { ai, tags, cover, original } = d.options
    const { body } = await line.ask(`${API}articles`, {
      method: 'POST',
      json: { article: { title: d.title, body_markdown: d.body, published: true, ai_disclosure_level: ai, ...(tags ? { tags: tagsOf(tags).map((t) => t.toLowerCase()) } : {}), ...(cover ? { main_image: cover } : {}), ...(original ? { canonical_url: original } : {}) } }
    })
    if (!body?.id) throw new ChannelError('unclear', 'DEV took the article but didn’t say where it is.')
    return { url: body.url ?? null, ...(body.published_at === null ? { note: 'DEV keeps it as a draft. Look at it in your dashboard there.' } : {}) }
  },

  async find(line, d) {
    const near = (await articles(line)).filter((a) => Date.parse(a.published_at) > d.triedAt - LOOK_BACK && sameText(a.title, d.title ?? ''))
    const exact = near.find((a) => sameText(a.body_markdown, d.body))
    if (exact) return { url: exact.url ?? null }
    if (near.length) throw new ChannelError('unclear', 'There’s an article with this title on DEV, but its text is another one.')
    return null
  }
} satisfies Channel as Channel

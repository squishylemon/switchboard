// Hashnode: posts on the user's blog, and the comments on them. The API can't write comments.
// github.com/Hashnode/gql-skill, skills/gql-api: SKILL.md, references/schema.graphql, /errors-and-limits.md
import { ChannelError, LOOK_BACK, type Channel, type Found, type Line, type Outgoing } from '../channel'
import { isPrivate } from '../http'
import { before, siteOf, tagsOf } from '../site'
import { clean, plain, scrub } from '../text'
import { alike } from '../unasked'

const API = 'https://gql-beta.hashnode.com/'
/** Posts whose comments are read in one go. The others are next. */
const AT_ONCE = 30
const PAGES = 5
/** A whole request can have 100 KB. */
const MOST = 95_000

const host = (f: Record<string, string>): string | null => {
  const s = siteOf(f.blog, /\/.*$/)
  return s && new URL(s).host
}

/** An id in an address, and only that. */
function id(v: unknown): string {
  if (!/^[\da-z]{1,40}$/i.test(String(v ?? ''))) throw new ChannelError('refused', 'Hashnode gave an id Switchboard can’t use.')
  return String(v)
}

/** With these, nothing was done. Anything else may have happened. */
const REFUSED = new Set(['FORBIDDEN', 'NOT_FOUND', 'BAD_USER_INPUT', 'BAD_REQUEST', 'GRAPHQL_PARSE_FAILED', 'GRAPHQL_VALIDATION_FAILED'])

/** Errors come with a 200, too. `none`: something that isn't there is null. */
async function gql(line: Line, query: string, variables: Record<string, unknown>, none = false): Promise<any> {
  const { status, body } = await line.ask(API, { method: 'POST', json: { query, variables }, reads: !query.startsWith('mutation'), ok: [400, 401, 403, 404] })
  const e = body?.errors?.[0]
  if (!e && status < 300 && body?.data) return body.data
  const code = String(e?.extensions?.code ?? '')
  if (code === 'UNAUTHENTICATED' || status === 401) throw new ChannelError('signIn', 'Hashnode doesn’t accept the access token. Make a new one there and connect it again.')
  if (none && code === 'NOT_FOUND') return null
  const said = clean(scrub(String(e?.message ?? ''), [line.fields.token]), 200)
  if (/\bPro plan\b/i.test(said)) throw new ChannelError('refused', 'This blog has no Pro plan, and Hashnode’s API only works with one. You can get it in the dashboard of your blog, under Billing.')
  throw REFUSED.has(code) || (!e && status >= 400) ? new ChannelError('refused', `Hashnode refused it${said ? `: ${said}` : ` (${status}).`}`) : new ChannelError('unclear', 'Hashnode has a problem of its own.')
}

const nodes = (list: any): any[] => (Array.isArray(list?.edges) ? list.edges.map((e: any) => e.node) : [])

/** Whose token it is: the second half of Identity.id is the blog. */
const ids = (line: Line): string[] => line.account.id.split('@')

const slugOf = (tag: string): string => tag.toLowerCase().replace(/ /g, '-')
const whole = (typed: string): boolean => URL.canParse(typed) && new URL(typed).protocol === 'https:' && !isPrivate(new URL(typed).hostname) && !/\s/.test(typed)

/** First as a draft that others don't see. Publishing it is one request, and the draft is gone after that, so it can't be done twice. */
async function post(line: Line, d: Outgoing, keep: (trace: string) => Promise<void>): Promise<{ url: string | null }> {
  const { tags, cover, original } = d.options
  const draft = await before(async () =>
    id((await gql(line, 'mutation ($input: CreateDraftInput!) { createDraft(input: $input) { draft { id } } }', {
      input: {
        publicationId: ids(line)[1], title: d.title, contentMarkdown: d.body, tags: tagsOf(tags).map((name) => ({ slug: slugOf(name), name })),
        settings: { activateNewsletter: false },
        ...(cover ? { coverImageOptions: { coverImageURL: cover } } : {}), ...(original ? { originalArticleURL: original } : {})
      }
    })).createDraft?.draft?.id))
  await keep(draft)
  try {
    const it = (await gql(line, 'mutation ($input: PublishDraftInput!) { publishDraft(input: $input) { post { id url } } }', { input: { draftId: draft } })).publishDraft?.post
    if (!it?.id) throw new ChannelError('unclear', 'Hashnode didn’t say whether the post is public.')
    return { url: it.url ?? null }
  } catch (e) {
    // It isn't public. When this fails, only a draft is left behind.
    if (e instanceof ChannelError && e.kind !== 'unclear') await gql(line, 'mutation ($input: DeleteDraftInput!) { deleteDraft(input: $input) { draft { id } } }', { input: { draftId: draft } }).catch(() => {})
    throw e
  }
}

const COMMENT = 'id dateAdded content { html } author { id username }'

/** The comments on a post, and the answers under each. */
async function comments(line: Line, on: string): Promise<any[]> {
  const all: any[] = []
  for (let p = 0, after: string | null = null; p < PAGES; p++) {
    const list: any = (await gql(line, `query ($id: ID!, $after: String) { post(id: $id) { comments(first: 100, after: $after) { edges { node { ${COMMENT} replies(first: 100) { edges { node { ${COMMENT} } } } } } pageInfo { hasNextPage endCursor } } } }`, { id: on, after }, true))?.post?.comments
    all.push(...nodes(list).flatMap((c) => [c, ...nodes(c.replies)]))
    if (!list?.pageInfo?.hasNextPage || !list.pageInfo.endCursor) break
    after = list.pageInfo.endCursor
  }
  return all
}

export default {
  hosts: ['gql-beta.hashnode.com'],
  headers: { Accept: 'application/json' },
  authorize: (f) => ({ Authorization: `Bearer ${f.token}` }),

  checkFields(f) {
    if (!host(f)) return 'The address has to look like yourname.hashnode.dev.'
    return /^[\x21-\x7e]+$/.test(f.token) ? null : 'That isn’t an access token. Copy the whole token from Hashnode.'
  },

  check(d) {
    if (d.kind !== 'post') return null
    const tags = tagsOf(d.options.tags)
    if (tags.length > 15) return 'Hashnode takes 15 tags at most.'
    const odd = tags.find((t) => !/^[a-z\d]+(?:[ -][a-z\d]+)*$/i.test(t))
    if (odd) return `Hashnode doesn’t take the tag “${clean(odd, 40)}”. Write it as in its address there, with letters, digits and hyphens, like “cpp”.`
    if (d.options.cover && !whole(d.options.cover)) return 'The cover picture needs a whole address that starts with https://.'
    if (d.options.original && !whole(d.options.original)) return 'Where it was published first needs a whole address that starts with https://.'
    return Buffer.byteLength(JSON.stringify([d.title, d.body, d.options])) > MOST ? 'The text is too long for Hashnode.' : null
  },

  async who(line) {
    const h = host(line.fields)!
    const { me, publication } = await gql(line, 'query ($host: String!) { me { id username } publication(host: $host) { id } }', { host: h })
    if (!me) throw new ChannelError('signIn', 'Hashnode doesn’t accept the access token. Make a new one there and connect it again.')
    if (!publication) throw new ChannelError('refused', `Hashnode has no blog at ${h}.`)
    // Comments are shown on hashnode.com, not on the blog.
    return { id: `${id(me.id)}@${id(publication.id)}`, name: String(me.username), place: h, url: `https://hashnode.com/@${encodeURIComponent(me.username)}` }
  },

  // `cursor` has how many comments each post had. Only posts with another number are asked about.
  async read(line, cursor, since) {
    const had: Record<string, number> = cursor ? JSON.parse(cursor) : {}
    const now: Record<string, number> = {}
    const [me, blog] = ids(line)
    const { publication } = await gql(line, 'query ($id: ObjectId!) { publication(id: $id) { posts(first: 100) { edges { node { id slug title responseCount replyCount } } } } }', { id: blog })
    if (!publication?.posts) throw new ChannelError('refused', 'Hashnode didn’t give a list of posts.')
    const found: Found[] = []
    let asked = 0
    for (const p of nodes(publication.posts)) {
      const on = id(p.id)
      const count = Number(p.responseCount ?? 0) + Number(p.replyCount ?? 0)
      if (count !== (had[on] ?? 0)) {
        if (++asked > AT_ONCE) {
          if (on in had) now[on] = had[on]
          continue
        }
        for (const c of await comments(line, on)) {
          const at = Date.parse(c.dateAdded)
          if (!(at >= since) || c.author?.id === me) continue
          found.push({ id: `comment-${id(c.id)}`, kind: 'comment', author: c.author?.username, title: p.title, text: plain(c.content?.html), url: `https://hashnode.com/posts/${encodeURIComponent(p.slug)}/${on}/comment/${c.id}`, at, ref: `${on}/${c.id}`, thread: on, where: `comment ${c.id} on post ${on}` })
        }
      }
      now[on] = count
    }
    return { found, cursor: JSON.stringify(now) }
  },

  send: post,

  async find(line, d) {
    // Without a draft nothing was published. While it's still there, it wasn't either.
    if (!d.trace) return null
    if ((await gql(line, 'query ($id: ObjectId!) { draft(id: $id) { id } }', { id: id(d.trace) }, true))?.draft) return null
    const { publication } = await gql(line, 'query ($id: ObjectId!) { publication(id: $id) { posts(first: 20) { edges { node { title url publishedAt content { markdown } } } } } }', { id: ids(line)[1] })
    const mine = nodes(publication?.posts).find((p) => clean(String(p.title)).trim() === d.title!.trim() && Date.parse(p.publishedAt) > d.triedAt - LOOK_BACK && alike(String(p.content?.markdown), d.body))
    if (!mine) throw new ChannelError('unclear', 'The draft on Hashnode is gone, but there’s no such post.')
    return { url: mine.url ?? null }
  }
} satisfies Channel as Channel

// Lemmy: posts in one community, and answers to people who answered. Works with the user's own server, so
// every address is made from the field `server`, and nothing a server says leads elsewhere.
// Lemmy has no written docs for its API, only its source: github.com/LemmyNet/lemmy, branch release/v0.19,
// src/api_routes_http.rs, crates/api_common/src, crates/api_crud/src/post/create.rs and comment/create.rs,
// crates/api/src/local_user/login.rs, crates/utils/src/error.rs
import { ChannelError, LOOK_BACK, type Answer, type Ask, type AskFn, type Channel, type Found, type Line, type Outgoing } from '../channel'
import { isPrivate } from '../http'
import { siteOf } from '../site'
import { sameText } from '../text'

/** The most a server gives at once. */
const PER_PAGE = 50
const PAGES = 5
const LONGEST_LINK = 2000

/** The user's server, however they typed it: lemmy.world, https://lemmy.world/ or @me@lemmy.world. */
const home = (f: Record<string, string>): string | null => siteOf((f.server ?? '').replace(/^\s*@?[\w.-]+@/, ''), /.*/)
const hostOf = (f: Record<string, string>): string => new URL(home(f)!).host
const api = (f: Record<string, string>, path: string, q?: Record<string, string>): string => `${home(f)}/api/v3/${path}${q ? `?${new URLSearchParams(q)}` : ''}`

/** The user's own id: the first half of Identity.id. */
const me = (line: Line): string => line.account.id.split('@')[0]

/** An id in an address, and only that. */
function id(v: unknown): number {
  if (!/^\d{1,15}$/.test(String(v ?? ''))) throw new ChannelError('refused', 'Lemmy gave an id Switchboard can’t use.')
  return Number(v)
}

/** A community the way people write it: name@lemmy.world, also with the ! in front. */
function community(typed: string | undefined): { name: string; host: string } | null {
  const [, name, host] = /^!?(\w{1,255})@((?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+[a-z][a-z\d-]*)$/i.exec((typed ?? '').trim()) ?? []
  return name ? { name: name.toLowerCase(), host: host.toLowerCase() } : null
}

/** Whether something is in that community. Another server can have one with the same name. */
const isIt = (c: any, want: { name: string; host: string }): boolean => String(c?.name).toLowerCase() === want.name && URL.canParse(c?.actor_id) && new URL(c.actor_id).host === want.host

const link = (typed: string | undefined): string | null => (typed && typed.length <= LONGEST_LINK && URL.canParse(typed) && /^https?:$/.test(new URL(typed).protocol) && !isPrivate(new URL(typed).hostname) ? typed : null)

/** `said` comes from the server, so it could be the name of something every object has. */
const meaning = (of: Record<string, string>, said: string): string | undefined => (Object.hasOwn(of, said) ? of[said] : undefined)

/** What Lemmy says no with before it saves anything, and what that means. With any other error, a post can be there. */
const NO: Record<string, string> = {
  slurs: 'This server doesn’t allow a word in the text.', blocked_url: 'This server doesn’t allow a link in the text.', honeypot_failed: '',
  invalid_post_title: 'The title has to be one line of 3 to 200 characters.', post_title_too_long: 'The title is too long.', invalid_body_field: 'The text is too long for this server.',
  invalid_url: 'This server doesn’t take the link.', invalid_url_scheme: 'This server doesn’t take the link.', url_without_domain: 'This server doesn’t take the link.', url_length_overflow: 'The link is too long.',
  site_ban: 'The account is banned on this server.', banned: 'The account is banned on this server.', person_is_banned_from_site: 'The account is banned on this server.', deleted: 'The account was deleted.',
  banned_from_community: 'The account is banned from this community.', person_is_banned_from_community: 'The account is banned from this community.', community_is_blocked: 'The account blocks this community.', person_is_blocked: 'This person blocks the account.',
  couldnt_find_community: 'The server doesn’t know this community.', only_mods_can_post_in_community: 'Only moderators can post in this community.', cannot_create_post_or_comment_in_deleted_or_removed_community: 'This community was deleted.',
  language_not_allowed: 'The community doesn’t allow the language the account writes in. Change that in your settings on the server.',
  couldnt_find_post: 'The post isn’t there any more.', locked: 'The post is locked, so nobody can answer there any more.', max_comment_depth_reached: 'This conversation is too deep for another answer.', couldnt_create_post: '', couldnt_create_comment: '', invalid_query: ''
}

const code = (a: Answer): string => (typeof a.body?.error === 'string' && /^[a-z\d_]{1,80}$/.test(a.body.error) ? a.body.error : '')

/** Lemmy answers nearly every error with 400 and a word, also "too much" and ones after the post was saved. `notSure`: words that mean that here, although not everywhere. */
async function call(ask: AskFn, url: string, o: Ask = {}, notSure: string[] = []): Promise<any> {
  const a = await ask(url, { ...o, ok: [400, 404, ...(o.ok ?? [])] })
  if (a.status < 300) return a.body
  const said = code(a)
  if (said === 'rate_limit_error') throw new ChannelError('limited', 'Lemmy asked for a break.')
  if (o.method && (!Object.hasOwn(NO, said) || notSure.includes(said))) throw new ChannelError('unclear', `Lemmy had a problem${said ? ` (${said})` : ''}.`)
  throw new ChannelError('refused', meaning(NO, said) || (said ? `Lemmy refused it (${said}).` : 'There’s no Lemmy at this address that Switchboard can use.'))
}

const SIGN_IN: Record<string, string> = {
  incorrect_login: 'Lemmy didn’t accept the user name and password.',
  missing_totp_token: 'This account uses two-factor sign-in. Fill in the code your app shows right now.',
  incorrect_totp_token: 'Lemmy didn’t accept the two-factor code. It changes every 30 seconds, so take the newest one.',
  email_not_verified: 'The server waits until you’ve confirmed your e-mail address.',
  registration_application_is_pending: 'The server hasn’t let this account in yet.',
  registration_denied: 'The server didn’t let this account in.'
}

/** When a list goes back far enough. Lists are newest first, but a pinned one can be on top. */
const goesBack = (list: any[], when: (x: any) => string, to: number): boolean => list.length < PER_PAGE || Date.parse(when(list[list.length - 1])) < to

export default {
  hosts: (f) => (home(f) ? [hostOf(f)] : []),
  headers: { Accept: 'application/json' },

  checkFields(f) {
    if (!home(f)) return 'The server has to look like lemmy.world.'
    return /[@\s]/.test(f.user.replace(/^@/, '')) ? 'Type only the user name, without the server.' : null
  },

  login: {
    async start(ask, fields) {
      const a = await ask(api(fields, 'user/login'), { method: 'POST', json: { username_or_email: fields.user.replace(/^@/, ''), password: fields.password, ...(fields.code ? { totp_2fa_token: fields.code.replace(/\s+/g, '') } : {}) }, ok: [400, 401, 404] })
      const said = code(a)
      if (said === 'rate_limit_error') throw new ChannelError('limited', 'There were too many sign-ins from here on this server. Try again in an hour.')
      if (typeof a.body?.jwt !== 'string' || !a.body.jwt) throw new ChannelError('refused', meaning(SIGN_IN, said) ?? meaning(NO, said) ?? (said ? `Lemmy refused the sign-in (${said}).` : 'There’s no Lemmy at this address.'))
      // It doesn't end by itself. `end` is only given the tokens, so what it needs is kept with them.
      return { access: a.body.jwt, until: null, refresh: null, extra: { end: api(fields, 'user/logout') } }
    },
    renew: () => Promise.reject(new ChannelError('signIn', 'The sign-in to Lemmy has ended. Connect it again.')),
    async end(ask, { access, extra }) {
      await ask(extra!.end, { method: 'POST', headers: { Authorization: `Bearer ${access}` } })
    }
  },

  check(d) {
    if (d.kind !== 'post') return null
    if (d.title && [...d.title].length < 3) return 'The title needs at least 3 characters.'
    if (d.options.community && !community(d.options.community)) return 'Write the community with its server, like name@lemmy.world.'
    return d.options.link && !link(d.options.link) ? 'The link needs a whole address that starts with https://.' : null
  },

  async who(line) {
    const body = await call(line.ask, api(line.fields, 'site'))
    if (!body?.site_view) throw new ChannelError('refused', 'There’s no Lemmy at this address.')
    const person = body.my_user?.local_user_view?.person
    // A key that's no longer good isn't an error here: the server only answers as if nobody asked.
    if (!person) throw new ChannelError('signIn', 'Lemmy no longer accepts the sign-in. Connect it again.')
    // Version 1 has other addresses for reading answers, and other shapes.
    if (!/^0\.19\./.test(String(body.version))) throw new ChannelError('refused', 'This server has another version of Lemmy than Switchboard knows. It needs 0.19.')
    const host = hostOf(line.fields)
    const name = String(person.name ?? '')
    if (!/^\w+$/.test(name)) throw new ChannelError('refused', 'Lemmy didn’t say whose account this is.')
    return { id: `${id(person.id)}@${host}`, name, place: host, url: `${home(line.fields)}/u/${name}` }
  },

  async read(line, cursor, since) {
    const from = cursor ? Number(cursor) : since
    const got: any[] = []
    for (let page = 1; page <= PAGES; page++) {
      const replies = (await call(line.ask, api(line.fields, 'user/replies', { sort: 'New', limit: String(PER_PAGE), page: String(page) })))?.replies
      if (!Array.isArray(replies)) throw new ChannelError('refused', 'Lemmy didn’t give a list of answers.')
      got.push(...replies)
      if (goesBack(replies, (r) => r.comment_reply?.published, from)) break
    }
    const found: Found[] = []
    // When it got to this server, which can be long after it was written on another one.
    const arrived = (r: any): number => Date.parse(r.comment_reply?.published)
    for (const r of got) {
      if (!(arrived(r) >= from) || r.comment.deleted || r.comment.removed || String(r.creator.id) === me(line)) continue
      const [comment, post] = [id(r.comment.id), id(r.post.id)]
      const there = URL.canParse(r.creator.actor_id) ? `@${new URL(r.creator.actor_id).host}` : ''
      found.push({ id: `comment-${comment}`, kind: 'comment', author: `${r.creator.name}${there}`, title: r.post.name, text: r.comment.content, url: `${home(line.fields)}/comment/${comment}`, at: Date.parse(r.comment.published), ref: `${post}/${comment}`, thread: String(post), where: `comment ${comment} on post ${post}` })
    }
    return { found, cursor: String(Math.max(from, ...got.map(arrived).filter((t) => t <= Date.now()))) }
  },

  async send(line, d) {
    if (d.kind === 'reply') {
      const [post, parent] = d.ref!.split('/').map(id)
      const body = await call(line.ask, api(line.fields, 'comment'), { method: 'POST', json: { content: d.body, post_id: post, parent_id: parent } })
      if (!body?.comment_view?.comment?.id) throw new ChannelError('unclear', 'Lemmy took the reply but didn’t say where it is.')
      return { url: `${home(line.fields)}/comment/${id(body.comment_view.comment.id)}` }
    }
    const want = community(d.options.community)!
    const there = (await call(line.ask, api(line.fields, 'community', { name: `${want.name}@${want.host}` })))?.community_view?.community
    if (!isIt(there, want)) throw new ChannelError('refused', 'The server gave another community than the one in the draft.')
    const body = await call(line.ask, api(line.fields, 'post'), { method: 'POST', json: { name: d.title, community_id: id(there.id), body: d.body, ...(d.options.link ? { url: d.options.link } : {}) } }, ['couldnt_find_post'])
    if (!body?.post_view?.post?.id) throw new ChannelError('unclear', 'Lemmy took the post but didn’t say where it is.')
    return { url: `${home(line.fields)}/post/${id(body.post_view.post.id)}` }
  },

  async find(line, d) {
    const from = d.triedAt - LOOK_BACK
    const list = await call(line.ask, api(line.fields, 'user', { person_id: me(line), sort: 'New', limit: String(PER_PAGE) }))
    const mine = d.kind === 'reply' ? list?.comments : list?.posts
    if (!Array.isArray(mine)) throw new ChannelError('unclear', 'Lemmy didn’t give a list.')
    const near = mine.map((v: any) => (d.kind === 'reply' ? v.comment : v.post)).map((x: any, i: number) => ({ x, v: mine[i] })).filter(({ x, v }) => Date.parse(x.published) > from && isSame(v, d))
    const exact = near.find(({ x }) => sameText((d.kind === 'reply' ? x.content : x.body) ?? '', d.body))
    if (exact) return { url: `${home(line.fields)}/${d.kind === 'reply' ? 'comment' : 'post'}/${id(exact.x.id)}` }
    // A server takes words out and leads pictures over itself, so this can be it.
    if (near.length || !goesBack(mine, (v) => (d.kind === 'reply' ? v.comment : v.post).published, from)) throw new ChannelError('unclear', 'It can’t be told which of the posts on Lemmy it is.')
    return null
  }
} satisfies Channel as Channel

/** In the same place, and with the same title. */
function isSame(v: any, d: Outgoing): boolean {
  // The path of a comment is all the comments above it, and then itself.
  if (d.kind === 'reply') return `${v.comment.post_id}/${String(v.comment.path).split('.').at(-2)}` === d.ref
  return sameText(v.post.name, d.title ?? '') && isIt(v.community, community(d.options.community)!)
}

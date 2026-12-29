// Buffer: GraphQL for everything but the files. https://developers.buffer.com/reference.md
// An error comes with status 200, either in `errors` or as a type of its own in the answer.
import { CHANNELS } from '../../../shared/channels'
import type { ChannelId } from '../../../shared/outreach'
import { ChannelError, LOOK_BACK, type AskFn, type Attachment, type Channel, type Found, type Line, type Outgoing, type Sent } from '../channel'
import { before, cleanPicture, cleanVideo, plainName } from '../site'
import { clean } from '../text'
import { UTF16, httpsOf, passedOn, tooLongThere, type Service } from './service'

const API = 'https://api.buffer.com'
/** Their names for the platforms. */
const THEIRS: Record<ChannelId, string> = { x: 'twitter', facebook: 'facebook', instagram: 'instagram', threads: 'threads', bluesky: 'bluesky', linkedin: 'linkedin', tiktok: 'tiktok', pinterest: 'pinterest' }
const said = (m: unknown) => clean(String(m ?? ''), 200)

function wrong(e: any): ChannelError {
  const code = e?.extensions?.code
  if (code === 'UNAUTHORIZED') return new ChannelError('signIn', 'Buffer no longer accepts the key. Make a new one and connect it again.')
  if (code === 'RATE_LIMIT_EXCEEDED') {
    const s = Number(e.extensions.retryAfterSeconds)
    return new ChannelError('limited', 'Buffer asked for a break.', s > 0 ? Date.now() + s * 1000 : null)
  }
  if (!code || code === 'UNEXPECTED') return new ChannelError('unclear', 'Buffer has a problem of its own.')
  return new ChannelError('refused', `Buffer refused it: ${said(e?.message)}`)
}

/** `writes`: it publishes something. */
async function gql(ask: AskFn, query: string, variables: Record<string, unknown> = {}, writes = false): Promise<any> {
  const { body } = await ask(API, { method: 'POST', reads: !writes, json: { query, variables } })
  if (body?.errors?.length) throw wrong(body.errors[0])
  if (!body?.data) throw new ChannelError('unclear', 'Buffer’s answer couldn’t be read.')
  return body.data
}

/** What went wrong with a mutation that didn't do what it should. */
function failed(r: any): ChannelError {
  const until = Date.parse(r?.usageLimit?.resetsAt ?? '')
  if (r?.__typename === 'LimitReachedError' && until) return new ChannelError('limited', `Buffer’s limit is reached: ${said(r.message)}`, until)
  if (!r || ['UnexpectedError', 'RestProxyError'].includes(r.__typename)) return new ChannelError('unclear', `Buffer has a problem of its own${r?.message ? `: ${said(r.message)}` : '.'}`)
  return new ChannelError('refused', `Buffer refused it: ${said(r.message)}`)
}

/** An account's id here: the organization, the channel and, on Pinterest, the board. */
const parts = (line: Pick<Line, 'fields'>) => {
  const [org = '', id = '', board = ''] = (line.fields.account ?? '').split('/')
  return { org, id, board }
}

const ABOUT = 'id name displayName service serviceId type externalLink isDisconnected isLocked metadata { ... on PinterestMetadata { boards { serviceId name url } } }'

const b64 = (t: string) => Buffer.from(t, 'utf8').toString('base64')
async function upload(line: Line, f: Attachment): Promise<string> {
  const { bytes } = f.role === 'video' ? await cleanVideo(f) : await cleanPicture(f)
  const { body } = await line.ask('https://uploads.buffer.com/uploads', {
    method: 'POST', bytes, timeout: 10 * 60_000,
    headers: { 'Tus-Resumable': '1.0.0', 'Content-Type': 'application/offset+octet-stream', 'Upload-Length': String(bytes.length), 'Upload-Metadata': `filename ${b64(plainName(f))},organizationId ${b64(parts(line).org)}` }
  })
  if (typeof body?.id !== 'string') throw new ChannelError('refused', 'Buffer didn’t take the file.')
  return body.id
}

/** What a platform wants to know besides the text. */
function about(d: Outgoing, board: string): Record<string, unknown> | undefined {
  const ai = d.options.ai ? { isAiGenerated: d.options.ai === 'yes' } : {}
  switch (d.channel) {
    case 'facebook': return { facebook: { type: 'post' } }
    case 'instagram': return { instagram: { type: d.kind === 'video' ? 'reel' : 'post', shouldShareToFeed: true, ...ai } }
    case 'x': return Object.keys(ai).length ? { twitter: ai } : undefined
    case 'tiktok': return { tiktok: { ...ai, isBrandOrganic: d.options.promotes === 'yes' } }
    case 'pinterest': return { pinterest: { boardServiceId: board, title: d.title, ...(d.options.link ? { url: d.options.link } : {}) } }
    default: return undefined
  }
}

/** Buffer's API has no field for the label of these, so what needs one can't go through it. */
const NO_LABEL: ChannelId[] = ['facebook', 'threads', 'pinterest']

const POST = 'id status externalLink error { message }'
/** Where a post is by now. */
function whereIs(p: any): Sent | null {
  if (p?.status === 'sent') return { url: httpsOf(p.externalLink) }
  if (p?.status === 'error') throw new ChannelError('refused', `The platform didn’t take it from Buffer: ${said(p.error?.message)}`)
  if (p?.status === 'draft' || p?.status === 'needs_approval') throw new ChannelError('refused', 'Your account at Buffer can’t post without somebody’s approval there. It’s a draft in Buffer now.')
  return null
}

const NODES = 'edges { node { __typename id author { username name } text publicUrl publishedAt isOwnEngagement parentId status ... on Comment { postId isHidden isDeleted } } }'

const channel = (id: ChannelId): Channel => ({
  hosts: ['api.buffer.com', 'uploads.buffer.com'],
  // A free account has 600 requests a day, for everything.
  every: 2 * 3600_000,
  checkFields: () => null,
  problem: (body) => service.problem(body),

  check(d) {
    if (d.options.ai === 'yes' && NO_LABEL.includes(id)) return `${CHANNELS[id].name} needs its own AI label on this, and Buffer can’t set it. Post it there yourself, or without what AI made.`
    // A new line counts twice on Instagram.
    const body = id === 'instagram' ? d.body.replace(/\n/g, '\n ') : d.body
    if (id === 'pinterest' && d.options.link && !httpsOf(d.options.link)) return 'The link needs a whole address that starts with https://.'
    return tooLongThere({ channel: id, body }, UTF16)
  },

  async who(line) {
    const { org, id: at, board } = parts(line)
    const c = (await gql(line.ask, `query($input: ChannelInput!) { channel(input: $input) { ${ABOUT} } }`, { input: { id: at } })).channel
    const name = CHANNELS[id].name
    if (c?.service !== THEIRS[id]) throw new ChannelError('refused', `Buffer no longer has this account for ${name}.`)
    if (c.isDisconnected || c.isLocked) throw new ChannelError('refused', `${name} ${c.isLocked ? 'is locked' : 'is no longer connected'} in Buffer. Put that right there.`)
    const on = board && c.metadata?.boards?.find((b: any) => b.serviceId === board)
    if (board && !on) throw new ChannelError('refused', 'That board is no longer on Pinterest.')
    return {
      id: ['buffer', org, at, c.serviceId, board].join('/'), name: clean(String(c.displayName || c.name), 100),
      place: on ? `Buffer, board “${clean(String(on.name), 100)}”` : 'Buffer', url: httpsOf(on ? on.url : c.externalLink)
    }
  },

  ...(id === 'pinterest' ? {} : {
    async read(line, cursor, since) {
      const { org, id: at } = parts(line)
      const input = (engagementType: string) => ({ organizationId: org, channelIds: [at], engagementType, filters: { publishedAt: { from: new Date(cursor ? Math.max(Number(cursor), since) : since).toISOString() } } })
      const got = await gql(line.ask, `query($c: EngagementInboxByChannelIdsInput!, $m: EngagementInboxByChannelIdsInput!) { comments: engagementInboxByChannelIds(first: 100, input: $c) { ${NODES} } mentions: engagementInboxByChannelIds(first: 100, input: $m) { ${NODES} } }`, { c: input('comment'), m: input('mention') })
      const began = Date.now()
      const found = (['comments', 'mentions'] as const).flatMap((what) => (got[what]?.edges ?? []).flatMap(({ node: n }: any): Found[] => {
        if (!n?.id || n.isOwnEngagement || n.isHidden || n.isDeleted || !n.text) return []
        const kind = what === 'comments' ? 'comment' : 'mention'
        return [{
          id: `${kind}-${n.id}`, kind: 'comment', author: n.author?.username ? `@${n.author.username}` : n.author?.name, title: null, text: n.text, url: n.publicUrl || '', at: Date.parse(n.publishedAt),
          closed: n.status === 'replied' || n.status === 'dismissed', ref: `${kind}:${n.id}`, thread: String(n.postId ?? n.parentId ?? n.id), where: `${kind} ${n.id}`
        }]
      }))
      // Buffer hears of some only later, so the last day is looked at again each time.
      return { found, cursor: String(began - LOOK_BACK) }
    }
  } satisfies Partial<Channel>),

  async send(line, d) {
    const { id: at, board } = parts(line)
    if (d.kind === 'reply') {
      const [engagementType, ...rest] = d.ref!.split(':')
      const r = (await gql(line.ask, 'mutation($input: ReplyToEngagementInput!) { replyToEngagement(input: $input) { __typename ... on ReplyToEngagementSuccess { engagement { id } } ... on MutationError { message } ... on LimitReachedError { usageLimit { resetsAt } } } }', { input: { engagementId: rest.join(':'), engagementType, text: d.body } }, true)).replyToEngagement
      if (r?.__typename !== 'ReplyToEngagementSuccess') throw failed(r)
      return { url: null }
    }
    const assets = await before(async () => {
      const made: unknown[] = []
      for (const f of d.files) made.push({ [f.role]: { id: await upload(line, f), ...(f.role === 'image' && f.alt ? { metadata: { altText: f.alt } } : {}) } })
      return made
    })
    const metadata = about(d, board)
    const input = { channelId: at, text: d.body, schedulingType: 'automatic', mode: 'shareNow', assets, ...(metadata ? { metadata } : {}) }
    const r = (await gql(line.ask, `mutation($input: CreatePostInput!) { createPost(input: $input) { __typename ... on PostActionSuccess { post { ${POST} } } ... on MutationError { message } ... on LimitReachedError { usageLimit { resetsAt } } } }`, { input }, true)).createPost
    if (!r?.post?.id) throw failed(r)
    return whereIs(r.post) ?? passedOn('Buffer', async () => (await gql(line.ask, `query($input: PostInput!) { post(input: $input) { ${POST} } }`, { input: { id: r.post.id } })).post, whereIs, d.kind === 'video')
  },

  async find(line, d) {
    if (d.kind === 'reply') throw new ChannelError('unclear', 'Buffer can’t say whether a reply is there.')
    const { org, id: at } = parts(line)
    const got = await gql(line.ask, `query($input: PostsInput!) { posts(first: 20, input: $input) { edges { node { ${POST} text } } } }`, { input: { organizationId: org, filter: { channelIds: [at], createdAt: { start: new Date(d.triedAt - 5 * 60_000).toISOString() } }, sort: [{ field: 'createdAt', direction: 'desc' }] } })
    const p = (got.posts?.edges ?? []).map((e: any) => e.node).find((n: any) => n?.text === d.body)
    if (!p) return null
    try {
      return whereIs(p) ?? { url: null, note: 'Buffer has it, but hasn’t said yet whether it’s out. Look there.' }
    } catch {
      return null
    }
  }
})

const service: Service = {
  hosts: ['api.buffer.com'],
  checkKey: (k) => (/^\S{16,2000}$/.test(k) ? null : 'That doesn’t look like a key from Buffer. Copy all of it.'),
  problem: (body) => body?.errors?.[0]?.message ?? body?.message,

  async accounts(ask) {
    const { account } = await gql(ask, 'query { account { id organizations { id name } } }')
    const orgs: any[] = account?.organizations ?? []
    const accounts: Awaited<ReturnType<Service['accounts']>>['accounts'] = []
    for (const org of orgs) {
      const { channels } = await gql(ask, `query($input: ChannelsInput!) { channels(input: $input) { ${ABOUT} } }`, { input: { organizationId: org.id } })
      for (const c of channels ?? []) {
        const id = Object.keys(THEIRS).find((k) => THEIRS[k] === c.service)
        if (!id || [org.id, c.id].some((x) => typeof x !== 'string' || x.includes('/'))) continue
        // Buffer only reminds people on their phone for these.
        const phone = (id === 'instagram' && c.type === 'profile') || (id === 'facebook' && c.type === 'group')
        const why = c.isDisconnected ? 'It isn’t connected in Buffer any more.' : c.isLocked ? 'Buffer has locked it: your plan there has fewer accounts.' : phone ? (id === 'instagram' ? 'It has to be a professional account.' : 'Facebook doesn’t let apps post in groups.') : null
        const one = { channel: id, name: clean(String(c.displayName || c.name), 100), url: httpsOf(c.externalLink), why }
        if (id !== 'pinterest') accounts.push({ ...one, id: `${org.id}/${c.id}`, place: null })
        else for (const b of c.metadata?.boards ?? []) accounts.push({ ...one, id: `${org.id}/${c.id}/${b.serviceId}`, place: clean(String(b.name), 100), url: httpsOf(b.url) })
      }
    }
    return { who: orgs.map((o) => clean(String(o.name), 60)).join(', ') || 'Buffer', accounts }
  },
  channel
}
export default service

// Zernio: REST. https://docs.zernio.com
import { randomUUID } from 'node:crypto'
import { CHANNELS } from '../../../shared/channels'
import type { ChannelId } from '../../../shared/outreach'
import { ChannelError, type Attachment, type Channel, type Found, type Line, type Outgoing, type Sent } from '../channel'
import { before, cleanPicture, cleanVideo, plainName } from '../site'
import { clean } from '../text'
import { UTF16, httpsOf, passedOn, tooLongThere, type Service } from './service'

const API = 'https://api.zernio.com/v2'
const THEIRS: Record<ChannelId, string> = { x: 'twitter', facebook: 'facebook', instagram: 'instagram', threads: 'threads', bluesky: 'bluesky', linkedin: 'linkedin', tiktok: 'tiktok', pinterest: 'pinterest' }
const QUIET: ChannelId[] = ['x', 'linkedin', 'pinterest']
/** The largest file that goes with the first request. */
const SMALL = 4_000_000
/** How many posts with new comments are read at once. The oldest wait for the next time. */
const AT_ONCE = 10
const MONTH = 30 * 24 * 3600_000
const said = (m: unknown) => clean(String(m ?? ''), 200)

/** An account's id here: the account and, where there's more than one place on it, which. */
const parts = (line: Pick<Line, 'fields'>) => {
  const [id = '', ...place] = (line.fields.account ?? '').split('/')
  return { id, place: place.join('/') }
}
const once = () => ({ 'Idempotency-Key': randomUUID() })

async function upload(line: Line, f: Attachment): Promise<{ type: string; url: string; altText?: string }> {
  const { bytes, type } = f.role === 'video' ? { bytes: (await cleanVideo(f)).bytes, type: f.type } : await cleanPicture(f)
  const name = plainName(f)
  let url: unknown
  if (bytes.length <= SMALL) {
    url = (await line.ask(`${API}/media/uploads`, { method: 'POST', bytes, headers: { ...once(), 'Content-Type': type, 'X-Filename': encodeURIComponent(name) }, timeout: 5 * 60_000 })).body?.url
  } else {
    const { body } = await line.ask(`${API}/media/uploads`, { method: 'POST', json: { filename: name, contentType: type, size: bytes.length }, headers: once() })
    // To the storage, without the key.
    await line.ask(String(body?.uploadUrl), { method: 'PUT', open: true, bytes, headers: { 'Content-Type': type }, timeout: 10 * 60_000 })
    await line.ask(`${API}/media/uploads/${encodeURIComponent(String(body?.id))}/complete`, { method: 'POST', json: {}, headers: once() })
    url = body?.url
  }
  if (!httpsOf(url)) throw new ChannelError('refused', 'Zernio didn’t take the file.')
  return { type: f.role === 'video' ? 'video' : 'image', url: String(url), ...(f.alt ? { altText: f.alt } : {}) }
}

/** What a platform wants to know besides the text. */
function about(d: Outgoing, place: string): Record<string, unknown> {
  const ai = d.options.ai ? { isAiGenerated: d.options.ai === 'yes' } : {}
  switch (d.channel) {
    case 'x': return d.options.ai ? { madeWithAi: d.options.ai === 'yes' } : {}
    case 'facebook': return { pageId: place, ...ai }
    case 'instagram': case 'threads': return ai
    case 'linkedin': return place === 'personal' ? {} : { organizationUrn: place }
    // Whoever approved it in Switchboard has seen it and agreed: these never go out by themselves.
    case 'tiktok': return { videoMadeWithAi: d.options.ai === 'yes', commercialContentType: d.options.promotes === 'yes' ? 'brand_organic' : 'none', contentPreviewConfirmed: true, expressConsentGiven: true }
    case 'pinterest': return { boardId: place, title: d.title, ...(d.options.link ? { link: d.options.link } : {}), ...ai }
    default: return {}
  }
}

/** Where a post is by now. */
function whereIs(post: any): Sent | null {
  const p = post?.platforms?.[0]
  if (p?.status === 'published') return { url: httpsOf(p.platformPostUrl) }
  if (p?.status === 'failed' || p?.status === 'cancelled') throw new ChannelError('refused', `The platform didn’t take it from Zernio: ${said(p.error?.message)}`)
  return null
}

const problem = (body: any): string | undefined => body?.error?.message ?? body?.message

const channel = (id: ChannelId): Channel => ({
  hosts: ['api.zernio.com', '*.r2.cloudflarestorage.com'],
  every: 30 * 60_000,
  checkFields: () => null,
  problem,

  check(d) {
    if (id === 'pinterest' && d.options.link && !httpsOf(d.options.link)) return 'The link needs a whole address that starts with https://.'
    return tooLongThere({ channel: id, body: d.body }, UTF16)
  },

  async who(line) {
    const { id: at, place } = parts(line)
    const a = (await line.ask(`${API}/accounts/${encodeURIComponent(at)}`)).body
    const name = CHANNELS[id].name
    if (a?.platform !== THEIRS[id]) throw new ChannelError('refused', `Zernio no longer has this account for ${name}.`)
    if (a.needsReconnection || a.isActive === false) throw new ChannelError('refused', `${name} is no longer connected in Zernio. Connect it again there.`)
    // The name of a board or a page is only looked up when connecting. What counts is its id.
    const on = place && !line.account.id ? (await places(line, at)).find((p) => p.id === place) : null
    if (place && !line.account.id && !on) throw new ChannelError('refused', `That place on ${name} is no longer there.`)
    return {
      id: ['zernio', at, a.platformUserId, place].join('/'), name: line.account.name && place ? line.account.name : clean(String((id !== 'pinterest' && on?.name) || a.displayName || a.username), 100),
      place: line.account.place ?? (id === 'pinterest' && on ? `Zernio, board “${on.name}”` : 'Zernio'), url: line.account.url ?? httpsOf(on?.url ?? a.profileUrl)
    }
  },

  ...(QUIET.includes(id) ? {} : {
    /** `cursor`: how many comments each post had. Only posts with another number are read. */
    async read(line, cursor, since) {
      const { id: at } = parts(line)
      const had: Record<string, number> = cursor ? JSON.parse(cursor) : {}
      const posts: any[] = (await line.ask(`${API}/comments/posts?${new URLSearchParams({ accountId: at, since: new Date(Date.now() - MONTH).toISOString(), view: 'summary', limit: '100' })}`)).body?.data ?? []
      const now: Record<string, number> = {}
      const found: Found[] = []
      let read = 0
      for (const p of posts) {
        if (typeof p?.id !== 'string') continue
        const count = Number(p.commentCount) || 0
        if (count === (had[p.id] ?? 0) || read >= AT_ONCE) {
          if (p.id in had) now[p.id] = had[p.id]
          continue
        }
        read++
        now[p.id] = count
        const got: any[] = (await line.ask(`${API}/comments?${new URLSearchParams({ accountId: at, postId: p.id, limit: '100' })}`)).body?.data ?? []
        for (const c of got.flatMap((x) => [x, ...(Array.isArray(x?.replies) ? x.replies : [])])) {
          const when = Date.parse(c?.createdTime)
          if (!c?.id || !c.message || c.from?.isOwner || c.isHidden || when < since) continue
          found.push({
            id: String(c.id), kind: 'comment', author: c.from?.username ? `@${c.from.username}` : c.from?.name, title: null, text: c.message, url: c.url || p.permalink || '', at: when,
            ref: String(c.id), thread: p.id, where: `comment ${String(c.platformCommentId ?? '').slice(0, 60)}`.trim()
          })
        }
      }
      return { found, cursor: JSON.stringify(now) }
    }
  } satisfies Partial<Channel>),

  async send(line, d, keep) {
    if (d.kind === 'reply') {
      await line.ask(`${API}/comments/${encodeURIComponent(d.ref!)}/replies`, { method: 'POST', json: { text: d.body }, headers: once() })
      return { url: null }
    }
    const { id: at, place } = parts(line)
    const mediaItems = await before(async () => {
      const made: Awaited<ReturnType<typeof upload>>[] = []
      for (const f of d.files) made.push(await upload(line, f))
      return made
    })
    const externalId = randomUUID()
    await keep(externalId)
    const { body } = await line.ask(`${API}/posts`, {
      method: 'POST', headers: { 'Idempotency-Key': externalId },
      json: { content: d.body, ...(d.title ? { title: d.title } : {}), ...(mediaItems.length ? { mediaItems } : {}), platforms: [{ platform: THEIRS[id], accountId: at, platformOptions: about(d, place) }], publishNow: true, externalId }
    })
    if (typeof body?.id !== 'string') throw new ChannelError('unclear', 'Zernio didn’t say whether it has it.')
    return whereIs(body) ?? passedOn('Zernio', async () => (await line.ask(`${API}/posts/${encodeURIComponent(body.id)}`)).body, whereIs, d.kind === 'video')
  },

  async find(line, d) {
    if (!d.trace) throw new ChannelError('unclear', 'Zernio can’t say whether it’s there.')
    const p = (await line.ask(`${API}/posts?${new URLSearchParams({ externalId: d.trace })}`)).body?.data?.find((x: any) => x?.externalId === d.trace)
    if (!p) return null
    try {
      return whereIs(p) ?? { url: null, note: 'Zernio has it, but hasn’t said yet whether it’s out. Look there.' }
    } catch {
      return null
    }
  }
})

/** The boards or pages of an account. */
async function places(line: Pick<Line, 'ask'>, account: string): Promise<{ id: string; name: string; url: string | null }[]> {
  const list: any[] = (await line.ask(`${API}/accounts/${encodeURIComponent(account)}/destinations?limit=100`)).body?.data ?? []
  return list
    // Comments only come from the page that's chosen there, so that's the one.
    .filter((d) => typeof d?.id === 'string' && (d.kind !== 'page' || d.isDefault))
    .map((d) => ({ id: d.kind === 'organization' ? String(d.urn) : d.id, name: clean(String(d.name), 100), url: httpsOf(d.url) }))
}

const service: Service = {
  hosts: ['api.zernio.com'],
  checkKey: (k) => (/^\S{16,2000}$/.test(k) ? null : 'That doesn’t look like a key from Zernio. Copy all of it.'),
  problem,

  async accounts(ask) {
    const me = (await ask(`${API}/auth/verify`)).body
    if (me?.access?.readOnly) throw new ChannelError('refused', 'This key can only read. Make one that can write, too.')
    const accounts: Awaited<ReturnType<Service['accounts']>>['accounts'] = []
    for (const a of (await ask(`${API}/accounts?limit=100`)).body?.data ?? []) {
      const id = Object.keys(THEIRS).find((k) => THEIRS[k] === a?.platform)
      if (!id || typeof a.id !== 'string' || a.id.includes('/')) continue
      const why = a.needsReconnection || a.isActive === false ? 'It isn’t connected in Zernio any more.' : a.isEnabled === false ? 'It’s turned off in Zernio.' : null
      const one = { channel: id, name: clean(String(a.displayName || a.username), 100), url: httpsOf(a.profileUrl), why }
      if (!['facebook', 'linkedin', 'pinterest'].includes(id) || why) accounts.push({ ...one, id: a.id, place: null })
      else for (const p of await places({ ask }, a.id)) accounts.push({ ...one, id: `${a.id}/${p.id}`, place: p.name, url: p.url ?? one.url })
    }
    return { who: clean(String(me?.user?.name ?? ''), 60) || 'Zernio', accounts }
  },
  channel
}
export default service

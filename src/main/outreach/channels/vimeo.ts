// Vimeo: uploads, comments on the account's videos, and replies to them.
// https://developer.vimeo.com/api/upload/videos (made first, then the file in parts with the tus protocol),
// .../api/upload/thumbnails, .../api/reference/videos, .../guidelines/rate-limiting
import { ChannelError, LOOK_BACK, type Answer, type Channel, type Found, type Line, type Outgoing } from '../channel'
import { cleanPicture, videoInParts } from '../site'
import { linkOn, sameText } from '../text'

const API = 'https://api.vimeo.com'
/** Vimeo's own library makes 1,024 parts at most. This is enough for the largest file. */
const CHUNK = 32 * 1024 * 1024
const TUS = { 'Tus-Resumable': '1.0.0' }
/** How many videos are looked at for comments in one go: free accounts have few requests a minute. */
const AT_ONCE = 10
const PAGES = 5

const LEFT = 'An empty video with this title may be left on Vimeo. Delete it there.'
const LABEL = 'Now set the AI label: open the video’s settings on Vimeo, and under “Content” tick “Includes AI-generated content that appears real”. After that you can let others see it.'

/** What Vimeo's own numbers for an error mean, where its words don't help. */
const CODES: Record<number, string> = {
  3301: 'it took the comment for spam',
  3411: 'the account’s email address isn’t verified yet',
  3412: 'this account can’t comment there',
  3413: 'comments are turned off for this video',
  4101: 'the account has no room left for this video',
  4102: 'this week’s upload quota is used up',
  4104: 'today’s upload quota is used up'
}

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))

/** A place in the API that Vimeo named, and only that. */
function at(uri: unknown): string {
  if (!/^\/videos\/\d+(:\w+)?(\/\w+)*$/.test(String(uri ?? ''))) throw new ChannelError('refused', 'Vimeo gave an address Switchboard can’t use.')
  return `${API}${uri}`
}

const idIn = (uri: unknown, what: 'videos' | 'comments' | 'users'): string | null => new RegExp(`/${what}/(\\d+)`).exec(String(uri ?? ''))?.[1] ?? null
const page = (v: any): string => linkOn(['vimeo.com'], v?.link, `https://vimeo.com/${idIn(v?.uri, 'videos')}`)
const writer = (c: any) => c.user ?? c.metadata?.connections?.user

/** How many bytes Vimeo has. */
function offset(a: Answer): number {
  const v = a.headers.get('upload-offset') ?? ''
  if (!/^\d{1,15}$/.test(v)) throw new ChannelError('unclear', 'Vimeo didn’t say how much of the video it has.')
  return Number(v)
}
const arrived = async (line: Line, upload: string) => offset(await line.ask(upload, { method: 'HEAD', open: true, headers: TUS }))

/** The file, in parts. The address Vimeo gave for it is all it needs, so the token stays out of it. */
async function put(line: Line, file: Outgoing['files'][number], upload: string): Promise<void> {
  /** Whether the end may have arrived, and with it the video. */
  let ended = false
  /** Never one that's tried again by itself: that would make another video. */
  const giveUp = (why: string) => (ended ? new ChannelError('unclear', why) : new ChannelError('refused', `${why} ${LEFT}`))
  for (let from = 0, failed = 0; from < file.size; ) {
    let to = from
    try {
      const bytes = await file.part(from, CHUNK)
      to = from + bytes.length
      const a = await line.ask(upload, { method: 'PATCH', open: true, headers: { ...TUS, 'Upload-Offset': String(from), 'Content-Type': 'application/offset+octet-stream' }, bytes, ok: [409], timeout: 10 * 60_000 })
      // 409: it has more or less than we thought.
      const now = Math.min(a.status === 409 ? await arrived(line, upload) : offset(a), to)
      if (now > from) failed = 0
      else if (++failed > 5) throw new ChannelError('refused', 'Vimeo doesn’t take the rest of the video.')
      from = now
    } catch (e) {
      if (!(e instanceof ChannelError)) throw giveUp('The file couldn’t be read again.')
      // A clear no means that this part isn't there. Without an answer it may be.
      ended ||= e.kind === 'unclear' && to >= file.size
      // Going on with the same upload can't make a second video.
      if (!['unclear', 'offline', 'limited'].includes(e.kind) || ++failed > 5) throw giveUp(e.message)
      await wait(1000 * 2 ** failed)
      const now = Math.min(await arrived(line, upload).catch(() => from), to)
      if (now > from) failed = 0
      from = now
    }
  }
}

/** Not worth failing for: the video is there by then. */
async function thumbnail(line: Line, d: Outgoing, pictures: unknown): Promise<string | undefined> {
  const file = d.files.find((f) => f.role === 'thumbnail')
  if (!file) return undefined
  try {
    const { bytes, type } = await cleanPicture(file)
    const { body } = await line.ask(at(pictures), { method: 'POST' })
    const picture = at(body?.uri)
    await line.ask(String(body.link), { method: 'PUT', open: true, headers: { 'Content-Type': type }, bytes, timeout: 120_000 })
    await line.ask(picture, { method: 'PATCH', json: { active: true } })
    return undefined
  } catch (e) {
    return `The video is on Vimeo, but its thumbnail couldn’t be set: ${e instanceof ChannelError ? e.message : 'the file couldn’t be read.'}`
  }
}

async function video(line: Line, d: Outgoing, keep: (trace: string) => Promise<void>) {
  const { privacy, realistic } = d.options
  // Without it, Vimeo would take the account's default.
  if (!['nobody', 'unlisted', 'anybody'].includes(privacy)) throw new ChannelError('refused', 'Choose who can see the video first.')
  const file = await videoInParts(d.files.find((f) => f.role === 'video')!)
  const { body: v } = await line.ask(`${API}/me/videos?fields=uri,link,privacy.view,upload,metadata.connections.pictures.uri`, {
    method: 'POST',
    json: { upload: { approach: 'tus', size: file.size }, name: d.title, description: d.body, privacy: { view: privacy } }
  })
  // Nothing of the file is there yet, so nobody can have seen anything.
  if (v?.privacy?.view !== privacy) throw new ChannelError('refused', `Vimeo didn’t take the choice of who can see it, so the file wasn’t uploaded. Your plan may not have it. ${LEFT}`)
  const upload = v.upload?.upload_link
  if (v.upload?.approach !== 'tus' || typeof upload !== 'string') throw new ChannelError('refused', `Vimeo didn’t say where to upload to. ${LEFT}`)
  at(v.uri)
  await keep(JSON.stringify({ uri: v.uri, link: v.link, upload }))
  await put(line, file, upload)
  return { url: page(v), note: [await thumbnail(line, d, v.metadata?.connections?.pictures?.uri), realistic === 'yes' ? LABEL : ''].filter(Boolean).join(' ') || undefined }
}

/** Per video: how many comments it had, and when they were read. */
type Seen = Record<string, [count: number, at: number]>

export default {
  // Which server takes the file is in the answer. Vimeo's own library knows files.tus.vimeo.com.
  hosts: ['api.vimeo.com', '*.tus.vimeo.com', 'i.vimeocdn.com'],
  headers: { Accept: 'application/vnd.vimeo.*+json;version=3.4' },
  checkFields: (f) => (/^[\x21-\x7e]+$/.test(f.token) ? null : 'That isn’t an access token. Copy the whole token from Vimeo.'),

  // What it says about the draft before anything is sent, so that no realistic AI video is public without its label.
  check: (d) => (d.kind === 'video' && d.options.realistic === 'yes' && d.options.privacy && d.options.privacy !== 'nobody'
    ? 'Vimeo’s AI label can only be set on Vimeo. Choose “Only you” for who can see it, set the label there after the upload, and then let others see it.' : null),

  limited({ status, headers, body }) {
    if (status !== 429) return undefined
    const back = (h: string) => Date.parse(headers.get(h) ?? '') || null
    return body?.error_code === 9000 ? back('x-ratelimit-reset') : (back('x-actionlimit-reset') ?? back('x-ratelimit-reset'))
  },

  problem: (body) => CODES[Number(body?.error_code)] ?? (body?.invalid_parameters?.[0]?.error || body?.error),

  async who(line) {
    const { status, body } = await line.ask(`${API}/oauth/verify`, { ok: [401] })
    if (status === 401) throw new ChannelError('signIn', 'Vimeo doesn’t accept the access token. It may have been deleted. Make a new one and connect again.')
    const scopes = String(body?.scope ?? '').split(/\s+/)
    const { body: me } = await line.ask(`${API}/me?fields=uri,name,link,upload_quota`)
    const id = idIn(me?.uri, 'users')
    if (!id) throw new ChannelError('refused', 'Vimeo didn’t say whose account this is. The token has to be of the type “Authenticated (you)”.')
    // Vimeo leaves the quota out for an account that can't upload.
    if (!me.upload_quota) throw new ChannelError('refused', 'This Vimeo account can’t upload through an app yet. A free account has to ask for it first: on developer.vimeo.com, open your app and ask for “Upload Access”. Vimeo looks at that by hand, which can take five working days. Paid plans have it already. Then make a new token.')
    const missing = ['private', 'upload', 'edit'].filter((s) => !scopes.includes(s))
    if (missing.length) throw new ChannelError('refused', `The access token is missing ${missing.map((s) => `“${s[0].toUpperCase()}${s.slice(1)}”`).join(' and ')}. Make a new one with “Private”, “Upload” and “Edit”.`)
    return { id, name: String(me.name ?? id), place: null, url: linkOn(['vimeo.com'], me.link, `https://vimeo.com/user${id}`), ...(scopes.includes('interact') ? {} : { cannot: ['reply' as const] }) }
  },

  async read(line, cursor, since) {
    const before: Seen = cursor ? JSON.parse(cursor) : {}
    const { body } = await line.ask(`${API}/me/videos?fields=uri,link,name,metadata.connections.comments.total&sort=date&direction=desc&per_page=100`)
    if (!Array.isArray(body?.data)) throw new ChannelError('refused', 'Vimeo didn’t give a list of videos.')
    const videos = (body.data as any[]).map((v) => ({ v, id: idIn(v.uri, 'videos'), count: Number(v.metadata?.connections?.comments?.total) || 0 }))
      .filter((x): x is { v: any; id: string; count: number } => !!x.id && x.count > 0)
    const seen: Seen = Object.fromEntries(videos.filter((x) => before[x.id]).map((x) => [x.id, before[x.id]]))
    // Those with a new number first, then the ones not looked at for longest: Vimeo doesn't say whether replies count.
    const changed = (x: { id: string; count: number }) => Number(before[x.id]?.[0] !== x.count)
    videos.sort((a, b) => changed(b) - changed(a) || (before[a.id]?.[1] ?? 0) - (before[b.id]?.[1] ?? 0))
    const found: Found[] = []
    for (const { v, id, count } of videos.slice(0, AT_ONCE)) {
      const { status, body: list } = await line.ask(`${API}/videos/${id}/comments?direction=desc&per_page=100`, { ok: [404] })
      if (status !== 404 && !Array.isArray(list?.data)) throw new ChannelError('refused', 'Vimeo didn’t give a list of comments.')
      for (const top of list?.data ?? []) {
        // An answer to a reply goes under the same comment.
        const under = idIn(top.uri, 'comments')
        for (const c of [top, ...(Array.isArray(top.replies) ? top.replies : [])]) {
          const own = idIn(c.uri, 'comments')
          const when = Date.parse(c.created_on)
          if (!under || !own || !c.text || !(when >= since) || idIn(writer(c)?.uri, 'users') === line.account.id) continue
          found.push({ id: `comment-${own}`, kind: 'comment', author: writer(c)?.name, title: v.name, text: c.text, url: linkOn(['vimeo.com'], c.link, page(v)), at: when, ref: `${id}/${under}`, thread: id, where: `comment ${own} on video ${id}` })
        }
      }
      seen[id] = [count, Date.now()]
    }
    return { found, cursor: JSON.stringify(seen) }
  },

  async send(line, d, keep) {
    if (d.kind === 'video') return video(line, d, keep)
    const [on, comment] = d.ref!.split('/')
    const { body } = await line.ask(`${API}/videos/${on}/comments/${comment}/replies`, { method: 'POST', json: { text: d.body } })
    return { url: linkOn(['vimeo.com'], body?.link, `https://vimeo.com/${on}`) }
  },

  async find(line, d) {
    if (d.kind === 'video') {
      // Only an upload that got its address can have become a video.
      if (!d.trace) return null
      const kept = JSON.parse(d.trace)
      const { status, body } = await line.ask(`${at(kept.uri)}?fields=uri,link,upload.status`, { ok: [404] })
      if (status === 404) return null
      // The status can be behind.
      const there = body?.upload?.status === 'complete' || (await arrived(line, kept.upload)) === d.files.find((f) => f.role === 'video')!.size
      if (!there) return null
      const note = [d.files.some((f) => f.role === 'thumbnail') ? 'Look at its thumbnail on Vimeo: it may not have been set.' : '', d.options.realistic === 'yes' ? LABEL : ''].filter(Boolean).join(' ')
      return { url: page(body), note: note || undefined }
    }
    const [on, comment] = d.ref!.split('/')
    for (let p = 1; p <= PAGES; p++) {
      const { body } = await line.ask(`${API}/videos/${on}/comments/${comment}/replies?per_page=100&page=${p}`)
      const list: any[] = body?.data ?? []
      const mine = list.find((c) => idIn(writer(c)?.uri, 'users') === line.account.id && sameText(c.text, d.body) && Date.parse(c.created_on) > d.triedAt - LOOK_BACK)
      if (mine) return { url: linkOn(['vimeo.com'], mine.link, `https://vimeo.com/${on}`) }
      if (list.length < 100) return null
    }
    throw new ChannelError('unclear', 'There are too many replies on Vimeo to tell.')
  }
} satisfies Channel as Channel

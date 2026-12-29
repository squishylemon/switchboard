// YouTube: comments on a channel's videos, replies to them, and uploads.
// https://developers.google.com/youtube/v3/docs, .../guides/using_resumable_upload_protocol
import { randomUUID } from 'node:crypto'
import { ChannelError, LOOK_BACK, type Channel, type Found, type Line, type Outgoing } from '../channel'
import { retryAfter } from '../http'
import { cleanPicture, videoInParts } from '../site'
import { sameText } from '../text'

const API = 'https://www.googleapis.com/youtube/v3'
const UPLOAD = 'https://www.googleapis.com/upload/youtube/v3'
const PAGES = 5
/** Has to be a multiple of 256 KB. */
const CHUNK = 8 * 1024 * 1024

const watch = (video: string, comment?: string) => `https://www.youtube.com/watch?${new URLSearchParams({ v: video, ...(comment ? { lc: comment } : {}) })}`
const get = async (line: Pick<Line, 'ask'>, what: string, q: Record<string, string>) => (await line.ask(`${API}/${what}?${new URLSearchParams(q)}`)).body
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))

/** The quota starts again at midnight in California. */
export function quotaBack(now = Date.now()): number {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(now).map((x) => [x.type, x.value]))
  // A little later rather than earlier. On the two days the clocks change it's an hour off, and then it just asks again.
  return now + (24 * 60 - (Number(p.hour) * 60 + Number(p.minute)) + 2) * 60_000
}

/** How far an upload is: the video when it's done, or how many bytes YouTube has. */
async function progress(line: Line, session: string, size: number): Promise<{ video: string } | { bytes: number } | null> {
  const a = await line.ask(session, { method: 'PUT', headers: { 'Content-Range': `bytes */${size}` }, bytes: Buffer.alloc(0), ok: [308, 404, 410] })
  if (a.status === 308) return { bytes: received(a.headers) }
  return a.body?.id ? { video: String(a.body.id) } : null
}

const received = (h: Headers) => Number(/^bytes=0-(\d+)$/.exec(h.get('range') ?? '')?.[1] ?? -1) + 1

async function upload(line: Line, d: Outgoing, keep: (trace: string) => Promise<void>): Promise<string> {
  const { privacy, kids, synthetic } = d.options
  // Without it, YouTube would make the video public.
  if (!['private', 'unlisted', 'public'].includes(privacy)) throw new ChannelError('refused', 'Choose who can see the video first.')
  const file = await videoInParts(d.files.find((f) => f.role === 'video')!)
  const started = await line.ask(`${UPLOAD}/videos?uploadType=resumable&part=snippet,status`, {
    method: 'POST',
    headers: { 'X-Upload-Content-Length': String(file.size), 'X-Upload-Content-Type': 'application/octet-stream' },
    // Left out, the privacy would be "public".
    json: { snippet: { title: d.title, description: d.body }, status: { privacyStatus: privacy, selfDeclaredMadeForKids: kids === 'yes', containsSyntheticMedia: synthetic === 'yes' } }
  })
  const session = started.headers.get('location')
  if (!session) throw new ChannelError('refused', 'YouTube didn’t say where to upload to.')
  await keep(session)
  let ended = false
  for (let at = 0, failed = 0; ; ) {
    try {
      const bytes = await file.part(at, CHUNK)
      // From here on there may be a video, whatever comes back.
      ended ||= at + bytes.length >= file.size
      const a = await line.ask(session, { method: 'PUT', headers: { 'Content-Range': `bytes ${at}-${at + bytes.length - 1}/${file.size}` }, bytes, ok: [308], timeout: 10 * 60_000 })
      if (a.status !== 308) return id(a.body?.id)
      const now = Math.min(received(a.headers), at + bytes.length)
      if (now <= at && ++failed > 5) throw new ChannelError('refused', 'YouTube doesn’t take the rest of the video.')
      if (now > at) failed = 0
      at = now
    } catch (e) {
      // Going on with the same upload can't make a second video.
      if (!(e instanceof ChannelError) || !['unclear', 'offline'].includes(e.kind)) {
        throw ended ? new ChannelError('unclear', e instanceof ChannelError ? e.message : 'The file couldn’t be read again.') : e
      }
      // The end may have arrived before the connection went.
      if (++failed > 5) throw new ChannelError('unclear', e.message)
      await wait(1000 * 2 ** failed)
      const p = await progress(line, session, file.size).catch(() => null)
      if (p && 'video' in p) return p.video
      if (p) at = Math.min(p.bytes, at + CHUNK, file.size)
    }
  }
}

/** Not worth failing for: the video is out by then. */
async function thumbnail(line: Line, d: Outgoing, video: string): Promise<string | undefined> {
  const file = d.files.find((f) => f.role === 'thumbnail')
  if (!file) return undefined
  try {
    const { bytes, type } = await cleanPicture(file)
    await line.ask(`${UPLOAD}/thumbnails/set?${new URLSearchParams({ videoId: video })}`, { method: 'POST', headers: { 'Content-Type': type }, bytes, timeout: 120_000 })
    return undefined
  } catch (e) {
    return `The video is out, but its thumbnail couldn’t be set: ${e instanceof ChannelError ? e.message : 'the file couldn’t be read.'}`
  }
}

/** Like the thumbnail: only a note when it doesn't work. */
async function captions(line: Line, d: Outgoing, video: string): Promise<string | undefined> {
  const file = d.files.find((f) => f.role === 'captions')
  if (!file) return undefined
  try {
    const words = await file.read()
    const edge = `captions-${randomUUID()}`
    const about = JSON.stringify({ snippet: { videoId: video, language: d.options.captions, name: 'Captions' } })
    await line.ask(`${UPLOAD}/captions?uploadType=multipart&part=snippet`, {
      method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${edge}` }, timeout: 120_000,
      bytes: Buffer.concat([Buffer.from(`--${edge}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${about}\r\n--${edge}\r\nContent-Type: application/octet-stream\r\n\r\n`), words, Buffer.from(`\r\n--${edge}--\r\n`)])
    })
    return undefined
  } catch (e) {
    return `The video is out, but its captions couldn’t be added: ${e instanceof ChannelError ? e.message : 'the file couldn’t be read.'}`
  }
}

const id = (v: unknown): string => {
  if (!v) throw new ChannelError('unclear', 'YouTube took the video but didn’t say where it is.')
  return String(v)
}

export default {
  hosts: ['www.googleapis.com', 'oauth2.googleapis.com'],
  headers: { Accept: 'application/json' },
  authorize: (f, t): Record<string, string> => (t ? { Authorization: `Bearer ${t.access}` } : { 'X-Goog-Api-Key': f.apiKey }),

  oauth: () => ({
    authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
    token: 'https://oauth2.googleapis.com/token',
    revoke: 'https://oauth2.googleapis.com/revoke',
    // The only one that covers comments, and it covers uploads too.
    scope: 'https://www.googleapis.com/auth/youtube.force-ssl',
    extra: { access_type: 'offline', prompt: 'consent' },
    pkce: true,
    refreshes: true,
    ended: 'If your Google project is in “Testing”, this happens every 7 days. A project in Personal mode doesn’t have that.'
  }),

  checkFields(f) {
    if (f.clientId) return /^[\w-]+\.apps\.googleusercontent\.com$/.test(f.clientId) ? (f.clientSecret ? null : 'The client secret is missing.') : 'The client ID has to end with .apps.googleusercontent.com.'
    if (!f.apiKey) return 'Fill in an API key to read comments, or a client ID and secret to reply and upload as well.'
    return /^@?[\w.\u00b7-]{3,30}$/u.test(f.channel ?? '') ? null : 'The channel has to be a handle, like @name.'
  },

  check(d) {
    if (d.kind !== 'video') return null
    if (/[<>]/.test(`${d.title}${d.body}`)) return 'YouTube allows no < or > in a title or description.'
    return d.files.some((f) => f.role === 'captions') && !/^[a-z]{2,3}(-[a-z\d]{2,8})*$/i.test(d.options.captions ?? '') ? 'Say which language the captions are in, like en or pt-BR.' : null
  },

  limited({ status, headers, body }) {
    const reason = body?.error?.errors?.[0]?.reason
    if (status === 403 && ['quotaExceeded', 'dailyLimitExceeded', 'uploadLimitExceeded'].includes(reason)) return quotaBack()
    return status === 429 || (status === 403 && /rateLimitExceeded/i.test(String(reason))) ? retryAfter(headers) : undefined
  },

  problem: (body) => body?.error?.errors?.[0]?.reason ?? body?.error?.message,

  async who(line) {
    const c = (await get(line, 'channels', { part: 'snippet', ...(line.tokens ? { mine: 'true' } : { forHandle: line.fields.channel }) }))?.items?.[0]
    if (!c) throw new ChannelError('refused', line.tokens ? 'This Google account has no YouTube channel.' : 'YouTube has no channel with this handle.')
    return { id: String(c.id), name: line.tokens ? String(c.snippet?.title) : null, place: String(c.snippet?.customUrl ?? c.id), url: `https://www.youtube.com/channel/${encodeURIComponent(c.id)}` }
  },

  async read(line: Line, cursor: string | null, since: number) {
    // Newest first. An hour of overlap, for comments that YouTube shows late.
    const from = cursor ? Number(cursor) - 3600_000 : since
    const found: Found[] = []
    let newest = cursor ? Number(cursor) : since
    let token = ''
    for (let p = 0; p < PAGES; p++) {
      const body = await get(line, 'commentThreads', { part: 'snippet,replies', allThreadsRelatedToChannelId: line.account.id, order: 'time', textFormat: 'plainText', maxResults: '100', ...(token ? { pageToken: token } : {}) })
      const threads: any[] = body?.items ?? []
      for (const t of threads) {
        const video = t.snippet?.videoId
        if (!video) continue
        for (const c of [t.snippet.topLevelComment, ...(t.replies?.comments ?? [])]) {
          const s = c?.snippet
          const at = Date.parse(s?.publishedAt)
          if (!s || !(at >= from) || s.authorChannelId?.value === line.account.id) continue
          newest = Math.max(newest, at)
          found.push({ id: `comment-${c.id}`, kind: 'comment', author: s.authorDisplayName, title: null, text: s.textOriginal ?? s.textDisplay, url: watch(video, c.id), at, ref: String(t.id), thread: video, where: `a comment on video ${video}` })
        }
      }
      token = body?.nextPageToken ?? ''
      // Ordered by when the thread was started.
      if (!token || !threads.length || Date.parse(threads[threads.length - 1].snippet?.topLevelComment?.snippet?.publishedAt) < from) break
    }
    return { found, cursor: String(newest) }
  },

  async send(line, d, keep) {
    if (d.kind === 'video') {
      const video = await upload(line, d, keep)
      return { url: watch(video), note: [await thumbnail(line, d, video), await captions(line, d, video)].filter(Boolean).join(' ') || undefined }
    }
    const { body } = await line.ask(`${API}/comments?part=snippet`, { method: 'POST', json: { snippet: { parentId: d.ref, textOriginal: d.body } } })
    return { url: watch(d.thread!, body?.id) }
  },

  async find(line, d) {
    if (d.kind === 'video') {
      // Only an upload that got its address can have become a video.
      if (!d.trace) return null
      const p = await progress(line, d.trace, d.files.find((f) => f.role === 'video')!.size)
      if (p) return 'video' in p ? { url: watch(p.video) } : null
      // The address has ended; the list of uploads knows.
      const list = (await get(line, 'channels', { part: 'contentDetails', mine: 'true' }))?.items?.[0]?.contentDetails?.relatedPlaylists?.uploads
      if (!list) throw new ChannelError('unclear', 'YouTube doesn’t say what was uploaded.')
      const got = (await get(line, 'playlistItems', { part: 'snippet', playlistId: list, maxResults: '50' }))?.items ?? []
      const mine = got.find((i: any) => sameText(i.snippet?.title, d.title!) && Date.parse(i.snippet?.publishedAt) > d.triedAt - LOOK_BACK)
      return mine ? { url: watch(id(mine.snippet.resourceId?.videoId)) } : null
    }
    let token = ''
    for (let p = 0; p < PAGES; p++) {
      const body = await get(line, 'comments', { part: 'snippet', parentId: d.ref!, textFormat: 'plainText', maxResults: '100', ...(token ? { pageToken: token } : {}) })
      const mine = (body?.items ?? []).find((c: any) => c.snippet?.authorChannelId?.value === line.account.id && sameText(c.snippet.textOriginal ?? c.snippet.textDisplay, d.body) && Date.parse(c.snippet.publishedAt) > d.triedAt - LOOK_BACK)
      if (mine) return { url: watch(d.thread!, mine.id) }
      token = body?.nextPageToken ?? ''
      if (!token) return null
    }
    throw new ChannelError('unclear', 'There are too many replies on YouTube to tell.')
  }
} satisfies Channel as Channel

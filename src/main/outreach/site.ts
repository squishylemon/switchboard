// The user's own site, for channels where they type its address, and blog posts there.
import type { DraftInput } from '../../shared/outreach'
import { bareFile, barePicture, bareVideo } from './bare'
import { ChannelError, type Attachment } from './channel'

/** Where a site is: "https://example.com/blog", without a slash at the end. Null when that isn't an https address. */
export function siteOf(typed: string | undefined, without: RegExp): string | null {
  const t = (typed ?? '').trim()
  const url = /^[a-z][a-z\d+.-]*:\/\//i.test(t) ? t : `https://${t}`
  if (!t || !URL.canParse(url)) return null
  const u = new URL(url)
  if (u.protocol !== 'https:' || u.username || u.password || !u.hostname.includes('.')) return null
  // What people copy along from the address bar.
  return u.origin + u.pathname.replace(without, '').replace(/\/+$/, '')
}

/** Tags as the user wrote them, each once. */
export const tagsOf = (text: string | undefined): string[] => [...new Map((text ?? '').split(',').map((t) => t.replace(/\s+/g, ' ').trim()).filter(Boolean).map((t) => [t.toLowerCase(), t])).values()]

/** What a text needs, and nothing that can run, load something else or restyle the page. */
const TAGS = new Set('p br hr h2 h3 h4 h5 h6 ul ol li a img blockquote q cite code pre kbd em strong b i u s del ins sub sup small mark abbr figure figcaption table thead tbody tr th td dl dt dd'.split(' '))
/** WordPress takes the others out of comments. */
const IN_REPLIES = new Set('a b blockquote cite code em i q s del strong'.split(' '))
const ATTRIBUTES = new Set('href src alt title width height start colspan rowspan lang target rel'.split(' '))
const TAG = /<(\/?)([a-z][a-z\d]*)((?:\s+[a-z-]+(?:\s*=\s*(?:"[^"<>]*"|'[^'<>]*'))?)*)\s*\/?>/gi

/**
 * What a blog would take out or change, or what could run on it. The user of the key may often publish
 * anything, scripts too, so it's decided here: only what's known to be harmless gets through.
 */
export function oddHtml(d: Pick<DraftInput, 'title' | 'body' | 'kind'>): string | null {
  if (/<[a-z!/?]/i.test(d.title ?? '')) return 'The title can’t have HTML in it.'
  let odd: string | null = null
  const rest = d.body.replace(TAG, (_all, _end, name: string, more: string) => {
    if (!(d.kind === 'reply' ? IN_REPLIES : TAGS).has(name.toLowerCase())) odd ??= `Leave <${name.toLowerCase()}> out of the text. ${d.kind === 'reply' ? 'A reply can have links, bold, italics, quotes and code, and a blank line between paragraphs.' : 'It can have paragraphs, headings from h2 down, lists, tables, links and pictures.'}`
    for (const [, key, a, b] of more.matchAll(/([a-z-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/gi)) {
      const k = key.toLowerCase()
      if (!ATTRIBUTES.has(k)) odd ??= `Leave “${k}” out of the HTML. The blog may take it out, or it could run something.`
      else if ((k === 'href' || k === 'src') && !/^(?:https?:\/\/|mailto:|#|\/(?![\\/]))/i.test(a ?? b ?? '')) odd ??= 'Links and pictures need a whole address that starts with https://.'
    }
    return ''
  })
  if (odd) return odd
  if (/<[a-z!/?]/i.test(rest)) return 'There’s HTML in the text that isn’t whole, or a comment. Write a “<” that isn’t HTML as &lt; and put the values of attributes in quotes.'
  return null
}

/**
 * Everything before a post is public: whatever goes wrong here, nothing has been published, and trying
 * again is safe.
 */
export async function before<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work()
  } catch (e) {
    if (!(e instanceof ChannelError)) throw new ChannelError('refused', 'The picture couldn’t be read.')
    throw e.kind === 'unclear' ? new ChannelError('offline', e.message) : e
  }
}

/** The name of a file as every server takes it. */
export const plainName = (f: Attachment): string => `${f.name.replace(/\.[^.]*$/, '').normalize('NFKD').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'picture'}${/\.\w+$/.exec(f.name)?.[0].toLowerCase() ?? ''}`

/** A picture as it can be shown to everybody. A blog may keep the file as it is, so what a camera wrote into it stays here. */
export async function cleanPicture(f: Attachment): Promise<{ bytes: Buffer; type: string }> {
  const bytes = await f.read()
  const p = barePicture(bytes)
  if (!p) throw new ChannelError('refused', `${f.name} isn’t a picture Switchboard can read.`)
  return p
}

/** The same for an MP4 or MOV, and its size. */
export async function cleanVideo(f: Attachment): Promise<{ bytes: Buffer; w: number; h: number }> {
  const parts: Buffer[] = []
  for (let n = 0; n < f.size; n += parts[parts.length - 1].length) parts.push(await f.part(n, Math.min(8 * 1024 * 1024, f.size - n)))
  const bytes = Buffer.concat(parts)
  const size = bareVideo(bytes)
  if (!size) throw new ChannelError('refused', `${f.name} isn’t a video Switchboard can read.`)
  if ('why' in size) throw new ChannelError('refused', `${f.name} ${size.why}`)
  return { bytes, ...size }
}

/** The same for one that goes out in parts, because it can be very large. Other kinds than MP4 and MOV stay as they are. */
export async function videoInParts(f: Attachment): Promise<Attachment> {
  if (!['video/mp4', 'video/quicktime'].includes(f.type)) return f
  const bare = await bareFile(f)
  if (!bare) throw new ChannelError('refused', `${f.name} isn’t a video Switchboard can read.`)
  if ('why' in bare) throw new ChannelError('refused', `${f.name} ${bare.why}`)
  return bare
}

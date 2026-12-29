// Text that comes in from outside or goes out of here: made readable on the way in, checked on the way out.
import type { Untrusted } from '../../shared/outreach'
import { JOINS } from '../../shared/unseen.ts'
import { hideSecrets } from '../officeNet.ts'

/**
 * Without the characters nobody can see: control characters, ones that turn the reading direction
 * around, and the invisible "tag" letters that can hide a message to an AI. What the user approves
 * must be what goes out, and what comes in must be what they see. Joiners and variation selectors
 * stay only where they do something: emoji, and the scripts that need them.
 */
const UNSEEN = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180e\u200b\u200e\u200f\u2028-\u202e\u2060-\u206f\u3164\ufeff\uffa0\ufff9-\ufffb]|[\u{e0000}-\u{e00ff}\u{e01f0}-\u{e0fff}]/gu
/** (Marked as pure, so that Switchboard Lite is built without it.) */
const IDLE = /* @__PURE__ */ (() => new RegExp([
  `(?<![${JOINS}]\\p{M}*)\\u200c`,
  `(?<![${JOINS}]\\p{M}*)\\u200d(?!(?<=[\\p{Extended_Pictographic}\\p{Emoji_Modifier}\\ufe0f]\\u200d)\\p{Extended_Pictographic})`,
  // Text or colour, for something that's an emoji. The others choose between shapes of a character.
  '(?<!\\p{Emoji})[\\ufe0e\\ufe0f]',
  '(?<![\\p{Script=Han}\\p{Script=Myanmar}\\p{Script=Phags_Pa}\\p{Sm}\\u3000-\\u303f\\uff00-\\uff60])[\\ufe00-\\ufe0d]',
  '(?<!\\p{Script=Han})[\\u{e0100}-\\u{e01ef}]'
].join('|'), 'gu'))()

export function clean(text: string, max = Infinity): string {
  const t = text.replace(/\r\n?/g, '\n').replace(UNSEEN, '').replace(IDLE, '')
  return t.length > max ? t.slice(0, max) + '…' : t
}

/** Somebody else's words, in their box. A site doesn't show HTML comments, so what's in one is marked. */
export const untrusted = (text: unknown, max = 10_000): Untrusted => ({
  untrusted: clean((typeof text === 'string' ? text : '').slice(0, max * 2).replace(/<!--([\s\S]*?)(?:-->|$)/g, '[hidden on the page: $1]'), max)
})

/** An address on one of these sites, or the fallback: nothing from outside may put another link in the window. */
export function linkOn(hosts: string[], url: unknown, fallback: string): string {
  const u = URL.canParse(String(url)) ? new URL(String(url)) : null
  return u && u.protocol === 'https:' && !u.username && !u.port && hosts.includes(u.host) ? u.href : fallback
}

/** A message without any of these secrets, for errors and the log. */
export function scrub(message: string, secrets: string[]): string {
  let m = message
  for (const s of secrets) if (s.length > 3) for (const form of new Set([s, encodeURIComponent(s)])) m = m.split(form).join('•••')
  return m
}

/** Whether there's a key, a token or a password in it. */
export const hasSecret = (text: string, secrets: string[]): boolean => hideSecrets(text) !== text || secrets.some((s) => s.length > 7 && text.includes(s))

/** A folder or an address only this computer or network knows. */
const PRIVATE_PATH = /(?<![\w/])[a-z]:[\\/](?![\\/])[^\s"'<>|]+|\\\\[\w.-]+\\[\w$.-]+|(?<![\w/.:])(?:\/(?:Users|home|root|mnt|Volumes)\/|~\/)[^\s"'<>)]+|\bfile:\/\/\S+/i
const PRIVATE_LINK = /\bhttps?:\/\/(?:localhost|127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|\[|[^\s/:]+\.(?:local|lan|internal|intranet|corp|home\.arpa)\b|[^\s/:.]+(?=[/:\s]|$))\S*/i

export const privatePath = (text: string): boolean => PRIVATE_PATH.test(text) || PRIVATE_LINK.test(text)

/** What the user should look at before approving. `repos`: the names of private repositories. */
export function warningsFor(text: string, repos: string[]): string[] {
  const w: string[] = []
  if (PRIVATE_PATH.test(text)) w.push('There’s a path of this computer in the text.')
  if (PRIVATE_LINK.test(text)) w.push('There’s a link in the text that only works on this computer or network.')
  // @name@server is a name on Mastodon.
  if (/(?<![@\w.+-])[\w.+-]+@[\w-]+\.[\w.-]*\w/.test(text)) w.push('There’s an e-mail address in the text.')
  if (/https:\/\/claude\.ai\/(?!share\/|public\/)\S+/i.test(text)) w.push('There’s a link in the text that only works for you.')
  if (repos.some((r) => text.toLowerCase().includes(r.toLowerCase()))) w.push('The text names a private repository.')
  return w
}

/** The same text, whatever a site did to its line ends. */
export const sameText = (a: unknown, b: string): boolean => typeof a === 'string' && clean(a).trim() === clean(b).trim()

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: ' ', hellip: '…', mdash: '—', ndash: '–', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', copy: '©', reg: '®', trade: '™', euro: '€' }
const letters = (text: string) =>
  text.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|(\w{1,8}));/gi, (all, d?: string, x?: string, name?: string) => {
    if (name) return NAMED[name] ?? all
    const n = d ? Number(d) : parseInt(x!, 16)
    return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n < 0xe000) ? String.fromCodePoint(n) : ''
  })

/** What people read of some HTML. A link whose words say something else than its address shows both. */
export function plain(html: unknown): string {
  let out = ''
  let link: { to: string; from: number } | null = null
  for (const [part, tag] of String(html ?? '').slice(0, 200_000).matchAll(/<([^<>]*)>|[^<]+|</g)) {
    if (tag === undefined) out += letters(part)
    else if (/^(?:br\b|\/li\b)/i.test(tag)) out += '\n'
    else if (/^\/(?:p|blockquote|pre|ul|ol|h\d)\b/i.test(tag)) out += '\n\n'
    else if (/^a\s/i.test(tag)) link = { to: letters(/\shref\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag)?.slice(1).find(Boolean) ?? ''), from: out.length }
    else if (/^\/a\b/i.test(tag) && link) {
      const words = out.slice(link.from)
      if (link.to && !/^[@#]/.test(words) && words !== link.to) out += ` (${link.to})`
      link = null
    }
  }
  return out.replace(/\n{3,}/g, '\n\n').trim()
}

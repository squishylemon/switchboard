// What may not get into a public issue. An issue that has something of it stays on this computer.
import remarkGfm from 'remark-gfm'
import remarkParse from 'remark-parse'
import { unified } from 'unified'
import { hasSecret, privatePath } from '../outreach/text.ts'
import { UNSEEN } from '../../shared/unseen.ts'

/** What this computer knows and nobody outside should read. */
export interface Known {
  /** Folders of the project, and the user's own. */
  folders: string[]
  /** Labels and organisations of the accounts, and their addresses. */
  accounts: string[]
  /** Titles of sessions. */
  sessions: string[]
  /** Names of private repositories, except the one it goes to. */
  repos: string[]
  /** Keys of the project's channels. */
  secrets: string[]
}

/** Names of accounts that are also everyday words. They only count next to "account". */
const EVERYDAY = new Set('account accounts admin backup beta business claude client company default demo dev development extra first free game games home house job main max me mine my new office old one org own personal pro private project school second secondary shared side spare staging studio team test testing third three two uni university user work'.split(' '))

const MORE_PATHS = /(?<![\w.])\/[a-z]\/(?:users|documents and settings)\/|\bappdata[\\/]|%(?:appdata|localappdata|userprofile|temp|tmp|homepath|programdata)%|\$(?:env:)?\{?(?:home|userprofile|appdata|localappdata|temp|tmp)\b|(?<![\w/.:])\/(?:tmp|private|var|opt|srv|data\/user)\/[^\s"'<>)]+|\\users\\[^\s\\]+|\\\\wsl(?:\$|\.localhost)\\|\bfile:\/+\S|:\/\/file\/|(?<![\w/.:])\/(?:cygdrive\/[a-z]|media)\/[^\s"'<>)]+/i
/** Not lamp@2x.png, and not @name@server, which is somebody on Mastodon. */
const EMAIL = /(?<![\p{L}\p{N}_.+@-])[\p{L}\p{N}_.+-]{1,64}"?(?:@|\s?[([{]at[)\]}]\s?)(?!\dx\.(?:png|jpe?g|webp|gif|svg|avif)\b)[\p{L}\p{N}](?:[\p{L}\p{N}-]|(?:\.|\s?[([{]dot[)\]}]\s?)(?=[\p{L}\p{N}])){0,250}(?:\.|\s?[([{]dot[)\]}]\s?)\p{L}{2,}/iu
/** Conversations, agents and calls are known by these. */
const IDS = /\b(?:srvtoolu|msg|req|session)_[01]\w{8,}|\bagent-[\da-f]{8,}\b|\bclaude\.ai\/(?:chat|code|project)\/|\b[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}\b|\btoolu_\w{8,}/i
const IPS = /(?<![\d.])(?:10\.\d{1,3}|192\.168|172\.(?:1[6-9]|2\d|3[01])|169\.254|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7]))\.\d{1,3}\.\d{1,3}(?![\d.])|(?<![\da-f:])(?:f[cd][\da-f]{2}|fe80):[\da-f:]*:[\da-f]{0,4}|(?<![\da-f:-])(?:[\da-f]{2}([:-]))(?:[\da-f]{2}\1){4}[\da-f]{2}(?![\da-f:-])|\b[\w-]+\.ts\.net\b/i
/** A password or a key that's said in a sentence. */
const SAID = /\b(?:pass(?:word|phrase|wort)|passwd|pwd|pw|pin|token|secret|api[ -]?key)\b["'`”]?(?:(?:\s+[\p{L}\p{N}]+){0,4}\s+(?:is|was|ist|lautet)\b|\s*[=:])?\s*["'`“]?(?=[^\s"'`”]*\d)(?=[^\s"'`”]*\p{L})[^\s"'`”/()]{8,}|\b(?:bearer|basic)\s+(?=\S*\d)[\w.+/=-]{16,}|\bkey\b\W{0,3}[\da-f]{32,}\b/iu

const escaped = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const whole = (s: string): string => `(?<![\\p{L}\\p{N}])${escaped(s).replace(/\s+/g, '[\\s_-]+')}(?![\\p{L}\\p{N}])`
/** Two words with at most a few others between them. */
const near = (a: string, b: string): string => `${a}[^\\n]{0,40}?${b}|${b}[^\\n]{0,40}?${a}`

/** The forms one text can be written in: with entities, percent signs, doubled backslashes and Markdown's escapes. */
function forms(text: string): string[] {
  const t = text.replace(UNSEEN, '').normalize('NFKC').replace(/\p{Pd}/gu, '-').replace(/[\u2215\u2044\u29f8]/g, '/').replace(/[\u2216\u29f5\u29f9]/g, '\\')
  const letters = t.replace(/&#(\d{1,6});/g, (_, n) => String.fromCodePoint(Math.min(0x10ffff, Number(n)))).replace(/&#x([\da-f]{1,5});/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&(?:bsol|sol|colon|commat|period);/g, (e) => ({ '&bsol;': '\\', '&sol;': '/', '&colon;': ':', '&commat;': '@', '&period;': '.' })[e]!)
  const once = letters.replace(/%([2-7][\da-f])/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
  const plain = once.replace(/%([2-7][\da-f])/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
  return [...new Set([text, t, letters, once, plain, plain.replace(/<!--[\s\S]*?-->|<\/?[a-z][^<>]*>/gi, ''), plain.replace(/\\{2,}/g, '\\'), plain.replace(/\\([!-/:-@[-`{-~])/g, '$1'), plain.replace(/[*_`]+/g, '')])]
}

/** Why this can't be published, in words that don't repeat it, or null. */
export function privateIn(text: string, known: Known): string | null {
  const all = forms(text)
  const has = (re: RegExp): boolean => all.some((t) => re.test(t))
  // A line's end in the middle doesn't make a key another one.
  const joined = all.map((t) => t.replace(/\s+/g, '').toLowerCase())
  if (all.some((t) => hasSecret(t, known.secrets)) || has(SAID) || known.secrets.some((s) => s.length > 11 && joined.some((t) => t.includes(s.replace(/\s+/g, '').toLowerCase())))) return 'There’s something in it that looks like a key or a password.'
  const slashed = all.map((t) => t.toLowerCase().replace(/[\\/]+/g, '/'))
  const folders = known.folders.map((f) => f.toLowerCase().replace(/[\\/]+/g, '/').replace(/\/$/, '')).filter((f) => f.length > 3)
  // The user's name on this computer, also in a part of a path.
  const homes = folders.flatMap((f) => /^(?:[a-z]:)?\/((?:users|home)\/[^/]+)/.exec(f)?.[1] ?? [])
  if (slashed.some((t) => homes.some((h) => new RegExp(whole(h), 'u').test(t))) || all.some(privatePath) || has(MORE_PATHS) || has(IPS) || slashed.some((t) => folders.some((f) => t.includes(f) || t.includes(f.replace(/^([a-z]):/, '/$1'))))) return 'There’s a path or an address of this computer in it. Name files from the project’s folder on, like src/shop.js.'
  if (has(EMAIL)) return 'There’s an e-mail address in it.'
  if (has(IDS)) return 'There’s the id of a conversation or an agent in it.'
  for (const a of known.accounts) {
    const name = a.trim()
    if (name.length < 2) continue
    const word = EVERYDAY.has(name.toLowerCase()) || name.length < 4 || /^\d+$/.test(name)
    if (has(new RegExp(word ? near(whole(name), '\\baccounts?\\b') : whole(name), 'iu'))) return 'There’s the name of one of the user’s accounts in it.'
  }
  // A title is often just what the problem is called, so it only counts as the name of a conversation.
  if (all.some((t) => /\b(?:session|conversation|chat|thread)s?\b/i.test(t))) {
    for (const s of known.sessions) if (s.trim().length > 3 && has(new RegExp(near(whole(s.trim()), '\\b(?:session|conversation|chat|thread)s?\\b'), 'iu'))) return 'There’s the name of one of the user’s conversations in it.'
  }
  if (known.repos.some((r) => has(new RegExp(whole(r).replace('/', '\\s?/\\s?'), 'iu')))) return 'It names a private repository.'
  return null
}

/** Words that weaknesses are described with. When in doubt it stays here, and the user can let it go. */
const WEAKNESS = new RegExp([
  'vulnerab', 'exploit', '\\bcve-\\d', '\\bcwe-\\d', '\\b0-?days?\\b', 'zero-?day', '\\b(?:xss|csrf|xsrf|ssrf|xxe|rce|lfi|idor|toctou)\\b', 'cross-?site', 'injection', 'inject(?:s|ed|ing)?\\b.{0,30}\\b(?:sql|html|script|code|command|header)',
  // The way somebody says it who only saw what happens.
  '\\bcve-', '\\bredos\\b', 'denial of service', '\\bhack(?:er|ed|able)', 'hijack', 'phish', 'spoof', 'clickjack', 'open redirect', 'tamper', 'brute[- ]?force', 'rate[- ]?limit\\w*\\W+(?:\\w+\\W+){0,3}(?:log|sign|password)', '\\bcors\\b', '\\bsql error', 'break\\w*\\W+(?:the )?(?:sql|quer)', '\\beval\\b', 'innerhtml', 'sensitive data', 'rejectunauthorized',
  '(?:html|<script>?|script|javascript)\\W+(?:\\w+\\W+){0,5}(?:runs?|executed?|rendered|shown as html)', '(?:run|start|execute)s? any (?:program|command|code)', '(?:zip|archive|file name|filename|path)\\b.{0,30}\\b(?:outside|leaves?|escapes?)\\b', '\\bcrafted\\b',
  '(?:signature|certificate|permission|checksum|update|input|upload)s?\\b.{0,20}(?:n[’\']t|\\bnot|\\bnever) (?:\\w+ )?(?:check|verif|validat)', '(?:signature|certificate|permission|checksum)s?(?: check)?s? (?:is |are |was )?(?:turned off|disabled|skipped|ignored)', '(?:no|without a) check (?:of )?who', 'bypass\\w*\\W+(?:\\w+\\W+)?(?:check|filter|limit|rule)', 'without (?:a|the|any) (?:token|key|password|account|log ?in|login)\\b',
  '(?:any(?:body|one)|every(?:body|one)|strangers?|guests?|visitors?) (?:can|could|may) (?:\\w+ )?(?:log|sign|read|see|open|change|edit|delete|download|get|buy|post|write)', '(?:any|every)(?:body|one)[’\']s (?:data|orders?|files?|messages?|saves?)', '(?:some(?:body|one)|any(?:body|one)|every(?:body|one)) else[’\']s', '\\b(?:of|by) (?:other|another) (?:players?|users?|people|customers?)', '(?:different|another) (?:user|customer|account|player)\\b.{0,40}\\b(?:id|url|address|link)|\\b(?:id|number) in the (?:url|address|link)',
  '(?:prices?|totals?|amounts?|coins|credits)\\b.{0,30}\\b(?:from the (?:browser|client|console|request)|twice for one|spend)|(?:edit|chang)\\w* the request|spend\\w* .{0,20}twice', 'passwords?\\W+(?:\\w+\\W+){0,3}(?:hashed|md5|sha1|plain)|(?:md5|sha-?1) for', '(?:keys?|secrets?|\\.env)\\W+(?:is |are |was |were )?(?:in the (?:repo|bundle|build|app)|committed|checked in)', 'sicherheits', 'unbefugt', 'klartext', 'passw[oö]rter',
  '(?:remote|arbitrary) (?:code|command|file)', 'privilege', 'escalat', 'sandbox (?:escape|bypass)', '(?:path|directory) traversal', 'traversal', 'deserial', 'prototype pollution', 'buffer overflow', 'use[- ]after[- ]free', 'out[- ]of[- ]bounds', 'backdoor', 'malicious', 'attackers?\\b',
  'secur(?:e|ity)', 'insecure', 'unauthori[sz]ed', 'unauthenticated', '(?:without|no|missing|skip\\w*|bypass\\w*|circumvent\\w*)\\W+(?:\\w+\\W+){0,3}(?:log(?:ging)?[- ]?in|sign(?:ing)?[- ]?in|password|auth\\w*|permission|authori[sz]\\w*)',
  '(?:leak|expos|steal|stole|disclos|reveal|dump)\\w*\\W+(?:\\S+\\W+){0,6}(?:token|password|key|secret|credential|session|cookie|e-?mail|user|data)', '\\b(?:keys?|secrets?)\\b.{0,40}\\b(?:leak|expos)', '(?:token|password|credential|cookie)s?\\b.{0,40}\\b(?:leak|expos|visible|plain ?text|clear ?text|unencrypted|logged|readable|in the (?:log|url|bundle|repo))',
  '(?:other|another|any|every|somebody else|someone else)(?:[’\']s)?\\W+(?:\\w+\\W+)?(?:users?|persons?|customers?|accounts?|orders?)[’\']?s?\\W+(?:\\w+\\W+)?(?:data|orders?|files?|messages?|accounts?|profiles?|passwords?|details|address)', 'hard-?coded (?:key|password|secret|token|credential)', '(?:schwachstelle|sicherheitsl\\w+|angreifer)'
].join('|'), 'i')
export const looksLikeWeakness = (text: string): boolean => forms(text).some((t) => WEAKNESS.test(t))
const EACH = new RegExp(WEAKNESS.source, 'gi')
/** Whether new words say something about a weakness that the old ones didn't. */
export function weakerThan(before: string, now: string): boolean {
  const of = (text: string): Set<string> => new Set(forms(text).flatMap((t) => [...t.matchAll(EACH)].map((m) => m[0].toLowerCase())))
  const had = of(before)
  return [...of(now)].some((w) => !had.has(w))
}

/** Without a name GitHub would send a notice to. What's in code stays as it is, nobody is called there. */
export const nobodyCalled = (text: string): string =>
  text.split(/(```[\s\S]*?(?:```|$)|`[^`\n]*`)/).map((part, i) => (i % 2 ? part : part.replace(/(?<![\w`/.@])@(?=[a-z\d])([\w-]+(?:\/[\w.-]+)?)/gi, '`@$1`'))).join('')

/* ---------- Where it leads ---------- */

/** Documentation that only its makers write, without a way on to somewhere else. */
const DOCS = new Set('developer.mozilla.org docs.github.com nodejs.org www.electronjs.org docs.python.org docs.unity3d.com docs.godotengine.org www.w3.org html.spec.whatwg.org react.dev www.typescriptlang.org'.split(' '))

function ours(url: string, repo: string): boolean {
  // GitHub takes one without a site for its own: /somebody/else.
  if (/^[\w#][\w\-./#]*$/.test(url) && !url.includes('..')) return true
  if (!/^https:\/\/[\w\-.]+(?:[/#][\w\-./~#%+]*)?$/.test(url) || /\/\.{1,2}(?:[/#]|$)|%(?:2e|2f|5c|0)/i.test(url) || !URL.canParse(url)) return false
  const u = new URL(url)
  if (DOCS.has(u.host)) return true
  const root = `/${repo.toLowerCase()}`, at = u.pathname.toLowerCase().replace(/\/$/, '')
  if (u.host !== 'github.com' || !repo || !(at === root || at.startsWith(`${root}/`))) return false
  // A commit can be a stranger's, from a copy of the repository, and still open at its address. So can a file in one.
  return /^(?:\/(?:(?:issues|pull|discussions|milestone)(?:\/\d+)?|releases(?:\/latest|\/tag\/[\w.-]+)?|(?:blob|tree)\/(?![\da-f]{7,64}(?:\/|$))[\w\-./]+))?$/.test(at.slice(root.length))
}

interface Node { type: string; value?: string; url?: string; children?: Node[] }
const parser = /* @__PURE__ */ (() => unified().use(remarkParse).use(remarkGfm))()
function* every(n: Node): Generator<Node> {
  yield n
  for (const c of n.children ?? []) yield* every(c)
}

/**
 * Why a Markdown text would take a reader somewhere the user doesn't know, or call somebody. What a stranger wrote can
 * end up in an issue by way of a report, and this goes out in the user's name without a question. `repo`: owner/name.
 */
export function leadsAway(text: string, repo: string): string | null {
  const t = nobodyCalled(text)
  if (t.length > 20_000 || /^(?:[ \t]*(?:>|[-*+]|\d{1,9}[.)])){40}/m.test(t)) return 'It’s too long or too nested to check.'
  const away = 'There’s a link in it that leads away from the project. Say in words what to look at, or link to this repository only. An address that belongs to the problem can stand in `code`.'
  for (const n of every(parser.parse(t) as Node)) {
    if (n.url !== undefined && !ours(n.url, repo)) return away
    if (n.type === 'html' && /<!--|\b(?:href|src\w*|poster|cite|action|data|background)\s*=/i.test(n.value ?? '')) return 'There’s HTML in it that hides something or leads somewhere. Write it in Markdown, and code in `code`.'
    if (n.type !== 'text') continue
    const v = n.value ?? ''
    // What this parser takes for words, GitHub's can take for a link.
    if (/\b(?:https?|ftp):\/\/|\bwww\.\w/i.test(v) && !v.split(/\s+/).every((w) => !/:\/\/|www\./i.test(w) || ours(w, repo))) return away
    if (/(?<!\w)@[a-z\d]/i.test(v)) return 'It mentions somebody on GitHub, who would get a notice. Leave the @ out.'
    for (const [, other] of v.matchAll(/(?<![\w/.-])([\w-]+\/[\w.-]+)(?:#\d|@[\da-f]{7})/gi)) if (other.toLowerCase() !== repo.toLowerCase()) return 'It points to another project, which would show there.'
  }
  return null
}

const STOP = new Set('a an the is are was were be on in at of to for and or it its with when if after from not does doesn t s'.split(' '))
export const wordsOf = (title: string): Set<string> => new Set(title.toLowerCase().normalize('NFKC').split(/[^\p{L}\p{N}]+/u).filter((w) => w && !STOP.has(w)))
/** Whether two titles are about the same, whatever the order and the small words. */
export function sameTitle(a: string, b: string): boolean {
  const [x, y] = [wordsOf(a), wordsOf(b)]
  if (!x.size || !y.size) return a.trim().toLowerCase() === b.trim().toLowerCase()
  // "Level 2 crashes" and "Level 3 crashes" are two problems.
  const numbers = (s: Set<string>) => [...s].filter((w) => /\d/.test(w)).sort().join()
  if (numbers(x) !== numbers(y)) return false
  const both = [...x].filter((w) => y.has(w)).length
  return both / Math.max(x.size, y.size) >= 0.8
}

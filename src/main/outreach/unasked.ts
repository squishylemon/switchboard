// What a text may have in it to go out without the user having seen it. A stranger's comment can talk an
// agent into writing something, so whatever could do harm to a reader waits for the user: links that lead
// away, calls to other people, hidden parts. When in doubt it waits; that costs the user one click.
import remarkGfm from 'remark-gfm'
import remarkParse from 'remark-parse'
import { unified } from 'unified'
import { CHANNELS } from '../../shared/channels'
import { AI_NOTE, AI_NOTES, type ChannelInfo } from '../../shared/outreach'

type Format = ChannelInfo['format']

const TAG = /<(?:[!?]|\/?[a-z])/i
/** Tags that only shape the text, for channels that take HTML. */
const PLAIN_TAG = /<\/?(?:p|br|hr|b|i|strong|em|ul|ol|li|h[1-6]|code|pre|blockquote)\s*\/?>/gi
/** Those that stand inside a word without parting it: evil<b>.com</b> reads as one address. */
const INSIDE = /<\/?(?:b|i|strong|em|code)\s*\/?>|<a href="[^"<>]*">|<\/a>/gi
const LINK_TAG = /<a href="([^"<>]*)">|<\/a>/gi
const VOID = new Set(['br', 'hr', 'img', 'input', 'wbr', 'source', 'area', 'col', 'embed', 'link', 'meta', 'track'])
/** What an address can end with: every country, and the others that anybody can get. From data.iana.org/TLD, 25 December 2026. */
const ENDINGS = /* @__PURE__ */ (() => (
  'ac ad ae af ag ai al am ao aq ar as at au aw ax az ba bb bd be bf bg bh bi bj bm bn bo br bs bt bv bw by bz ca cc cd cf cg ch ci ck cl cm cn co cr cu cv cw cx cy cz de dj dk dm do dz ec ee ' +
  'eg er es et eu fi fj fk fm fo fr ga gb gd ge gf gg gh gi gl gm gn gp gq gr gs gt gu gw gy hk hm hn hr ht hu id ie il im in io iq ir is it je jm jo jp ke kg kh ki km kn kp kr kw ky kz la lb ' +
  'lc li lk lr ls lt lu lv ly ma mc md me mg mh mk ml mm mn mo mp mq mr ms mt mu mv mw mx my mz na nc ne nf ng ni nl no np nr nu nz om pa pe pf pg ph pk pl pm pn pr ps pt pw py qa re ro rs ru ' +
  'rw sa sb sc sd se sg sh si sj sk sl sm sn so sr ss st su sv sx sy sz tc td tf tg th tj tk tl tm tn to tr tt tv tw tz ua ug uk us uy uz va vc ve vg vi vn vu wf ws ye yt za zm zw' +
  ' com net org info biz name pro mobi tel edu asia jobs museum travel aero coop cat post app dev page blog dad day how ing zip mov meme rsvp soy channel phd prof esq nexus boo xyz online site ' +
  'website web shop store shopping sale cheap discount bargains deals coupons promo tickets tech technology digital systems software codes computer cloud host hosting domains email network link ' +
  'click download stream live video tube media studio productions film movie theater theatre show art gallery photo photos photography pics pictures ink design graphics audio music band radio ' +
  'game games play fun casino bet poker bingo win lol wtf sucks fail gripe world global international earth zone city town place space land country today date dating singles sexy sex porn adult ' +
  'xxx cam life living style fashion clothing shoes boutique jewelry diamonds gold luxury luxe vip gift gifts flowers florist club group team community social chat forum fan fans army ninja ' +
  'guru expert academy school college university degree education courses training science institute mba wiki news press report review reviews reisen top best cool icu cyou sbs cfd bond quest ' +
  'hair beauty makeup skin lat monster rest bar pub beer wine vodka cafe coffee pizza restaurant kitchen recipes catering work works agency company business enterprises ventures partners ' +
  'holdings ltd llc inc gmbh limited associates consulting management marketing solutions services support supply supplies tools equipment center directory guide tips help careers money cash ' +
  'finance financial fund capital credit creditcard loan loans mortgage insure insurance tax accountant accountants bank investments trade trading exchange markets market forex broker auction ' +
  'bid pay rich health healthcare care clinic dental dentist doctor surgery hospital pharmacy vet fitness fit yoga diet rehab house homes apartments condos property properties realty rent ' +
  'rentals estate immo immobilien lease construction contractors builders build plumbing repair engineering engineer energy solar green eco garden farm fish fishing dog pet horse car cars auto ' +
  'autos bike boats yachts taxi limo flights cruises vacations holiday viajes voyage tours hotels villas camp surf ski golf tennis football soccer hockey cricket rugby run racing baseball ' +
  'basketball church faith bible foundation charity gives ngo ong vote voto voting democrat republican lawyer attorney legal law love baby kids kim moe uno rio blue red pink black cologne koeln ' +
  'berlin hamburg saarland bayern ruhr nrw wien tirol paris london scot wales cymru irish nyc vegas miami boston amsterdam brussels madrid barcelona istanbul moscow tatar tokyo osaka nagoya ' +
  'kyoto okinawa ryukyu yokohama taipei capetown durban joburg quebec melbourne sydney eus gal bzh corsica alsace africa arab swiss vlaanderen frl gent bio organic guitars toys buzz one ooo onl ' +
  'plus tattoo watch watches vision wang ren xin shiksha desi moda futbol juegos abogado tienda casa kaufen jetzt haus schule versicherung reise reit archi actor cards case christmas dance diy ' +
  'express events exposed feedback fyi gratis gdn furniture glass hangout hiphop hiv hot industries kiwi kred lgbt lighting menu mom observer physio pid protection rip rocks rodeo salon sarl ' +
  'security secure shia spa storage tires trust vin wedding you bot box contact final moto' +
  ' कॉम セール ಭಾರತ 集团 在线 한국 ଭାରତ คอม ভাৰত ভারত ישראל موقع বাংলা 公益 公司 网站 移动 我爱你 москва қаз католик онлайн сайт срб бг бел קום ファッション орг नेट ストア 삼성 சிங்கப்பூர் 商标 商店 商城 дети мкд ею ポイント كوم 中文网 中国 ' +
  '中國 భారత్ ලංකා クラウド ભારત भारतम् भारत भारोत 网店 संगठन 网络 ком укр 香港 台湾 台灣 мон الجزائر عمان ایران امارات بازار موريتانيا پاکستان الاردن بارت بھارت المغرب ابوظبي البحرين السعودية ڀارت كاثوليك ' +
  'سودان همراه عراق مليسيا 澳門 닷컴 政府 شبكة عرب გე ไทย سورية рус рф تونس ລາວ みんな ευ ελ ഭാരതം ਭਾਰਤ 网址 닷넷 コム مصر قطر இலங்கை இந்தியா հայ 新加坡 فلسطين 政务'
).split(' ').join('|'))()
/** An address without https:// in front. Many sites make a link of it, whatever stands around it. */
const BARE = /* @__PURE__ */ (() => new RegExp(String.raw`(?<![\p{L}\p{N}])(?:www\.[^\s]|xn--[a-z\d])|[\p{L}\p{M}\p{N}-]\.(?:\p{L}{2,}\/|(?:${ENDINGS})(?![\p{L}\p{N}]))`, 'iu'))()
/** Where money can be sent, and can't be got back from: Bitcoin and Ethereum. */
const WALLET = /(?<![\p{L}\p{N}])(?:[13][1-9A-HJ-NP-Za-km-z]{25,34}|(?:bc1|BC1)[02-9ac-hj-np-zAC-HJ-NP-Z]{11,87})(?![\p{L}\p{N}])|0x[\da-f]{40}/iu
const PHONE = /(?:[+\uff0b]|(?<![\p{L}\p{N}.,:-])00(?=[^\p{L}\p{N}\n]?[1-9]))[^\p{L}\p{N}\n]{0,3}(?:\p{Nd}[^\p{L}\p{N}\n]{0,3}){7}\p{Nd}|(?<![\p{L}\p{N}-])\(?\d{3}\)?[ .-]{1,2}\d{3}[ .-]\d{4}(?![\p{L}\p{N}-])/u
/** A computer's address in numbers. v1.2.3.4 is a version. */
const NUMBERS = /(?<![\p{L}\p{N}.])(?:\d{1,3}\.){3}\d{1,3}(?![\p{L}\p{N}]|\.\d)|(?<![\p{L}\p{N}])0x[\da-f]{8}[/:]|\[[\da-f]{0,4}(?::[\da-f]{0,4}){3,}(?:%\w+)?\]/iu
/** What starts an address, also when it's written wrong: browsers put https:/x and http:x right. */
const SCHEME = /(?<![\p{L}\p{N}])(?:https?|h[tx]{2}ps?|ftps?|file|mailto|tel|sms|javascript|vbscript|data|blob|steam|discord|intent|market|ms-[a-z\d-]{1,40}|search-ms|zoommtg|zoomus|slack|tg|whatsapp|skype|viber|facetime|callto|smsto|sips?|xmpp|ircs?|matrix|magnet|itms[a-z-]{0,40}|vscode|shell|bitcoin|ethereum):\S/iu
const AWAY = 'There’s a link in it that leads outside the project’s own pages.'

/** A part of a Markdown text, as the parser gives it. */
interface Node {
  type: string
  value?: string
  url?: string
  title?: string | null
  children?: Node[]
}

const parser = /* @__PURE__ */ (() => unified().use(remarkParse).use(remarkGfm))()
/** What costs the parser time, more than the length: signs that can mean something, and lines. */
const SIGNS = /[*_~`|[\]<>@:&\\!#=+\n]|www|(?:-|\d[.)])[ \t]/gi
const MOST_SIGNS = 1200
/** Whether a text would keep the parser busy for long, as one that's made for it. */
export function tangled(text: string, most: number): boolean {
  let n = 0
  // Brackets that stay open cost the most: the parser goes back to each.
  let open = 0
  for (const [c] of text.matchAll(SIGNS)) {
    open = c === '[' ? open + 1 : c === ']' && open ? open - 1 : open
    if (++n > most || open > 10) return true
  }
  // Lists and quotes in each other.
  return /^(?:(?:[ \t]*(?:>|[-*+]|\d{1,9}[.)])){12}|[ \t]{24,}(?:>|[-*+]|\d{1,9}[.)])[ \t])/m.test(text)
}
/** One text is looked at more than once. */
let last: { text: string; tree: Node | null } | null = null
/** The same parser as the preview's. Null when a text is made to keep it busy, or it fails. */
function parsed(text: string): Node | null {
  if (last?.text === text) return last.tree
  let tree: Node | null = null
  try {
    if (text.length <= 20_000 && !tangled(text, MOST_SIGNS)) tree = parser.parse(text) as Node
  } catch {
    /* it can't be checked */
  }
  last = { text, tree }
  return tree
}
function* every(n: Node): Generator<Node> {
  yield n
  for (const c of n.children ?? []) yield* every(c)
}
const wordsIn = (n: Node): string => (n.type === 'break' ? '\n' : n.value ?? n.children?.map(wordsIn).join(['paragraph', 'heading', 'emphasis', 'strong', 'delete', 'link', 'linkReference', 'tableCell'].includes(n.type) ? '' : '\n') ?? '')

/* ---------- The AI notice ---------- */

/** Lines that say nothing push what follows out of sight. */
const pushes = (text: string): boolean => /(?:^|\n)(?:[^\p{L}\p{N}\n]*\n){4}/u.test(text)

const OWN_NOTES = AI_NOTES.flatMap((n) => [`<p>${n}</p>`, `<p>${n}`, `${n}</p>`, n])
/** The notice as it's added: at the end, after an empty line. */
export const withNote = (body: string, note = AI_NOTE): string => {
  let t = body.trimEnd()
  for (let end; (end = OWN_NOTES.find((n) => t.endsWith(n))); ) t = t.slice(0, -end.length).trimEnd()
  return t ? `${t}\n\n${note}` : note
}

/**
 * The last line is there to be seen: a paragraph of its own, and nothing before it that hides it.
 * `full`: it has to say that an AI wrote the text.
 */
export function noted(body: string, format: Format, full = false): boolean {
  const note = format === 'html' ? body.replace(/(?<!\s)\s*<p>([^<>]*)<\/p>\s*$/i, '\n\n$1') : body
  const line = AI_NOTES.find((n) => note === n || note.endsWith(`\n\n${n}`))
  if (!line || (full && line === AI_NOTE)) return false
  if (note === line) return true
  const rest = note.slice(0, -line.length)
  if (pushes(rest)) return false
  if (format === 'plain') return true
  if (format === 'markdown') {
    // Discord takes everything after >>> for a quote.
    if (/^\s*>>>/m.test(rest)) return false
    const tree = parsed(note)
    const last = tree?.children?.[tree.children.length - 1]
    if (!tree || last?.type !== 'paragraph' || last.children?.length !== 1 || last.children[0].type !== 'text' || last.children[0].value !== line) return false
    if (![...every(tree)].some((n) => n.type === 'html')) return true
  }
  if (format === 'bbcode' && /\[\/?[a-z*]/i.test(rest)) return false
  const shown = rest.replace(/<!--[\s\S]*?(-->|$)/g, (_, end) => (end ? '' : '<!'))
  if (/<[!?]/.test(shown) || /(?:<\/?(?:p|br|hr|h[1-6]|li|ul|ol|pre|blockquote)\b[^<>]*>(?:\s|&nbsp;|&#\w+;)*){9}/i.test(shown.replace(/<(\/?[a-z][\w-]*)[^>]*>?/gi, '<$1>'))) return false
  const open: string[] = []
  for (const [, end, tag] of shown.matchAll(/<(\/?)([a-z][\w-]*)/gi)) {
    const name = tag.toLowerCase()
    if (VOID.has(name)) continue
    if (!end) open.push(name)
    else if (open.pop() !== name) return false
  }
  return !open.length
}

/* ---------- Links ---------- */

/** Whether a link stays on the project's own pages. */
function own(url: string, pages: string[]): boolean {
  // The characters every site reads the same way, so nothing after them can lead somewhere else.
  if (!/^https:\/\/[\w\-.]+(?:[/?#][\w\-./~%#?=&+:@]*)?$/.test(url) || /\/\.{1,2}(?:[/?#]|$)|%(?:2e|2f|5c|0)/i.test(url) || !URL.canParse(url)) return false
  const u = new URL(url)
  if (u.username || u.port || !/^(?:#[\w-]*)?$/.test(u.hash)) return false
  const at = u.pathname.replace(/\/+$/, '')
  return pages.some((p) => {
    if (!URL.canParse(p) || new URL(p).protocol !== 'https:') return false
    const base = new URL(p)
    // Another ?v= is another video.
    if (u.host !== base.host || u.search !== base.search) return false
    const root = base.pathname.replace(/\/+$/, '')
    if (at === root) return true
    if (base.search || !u.pathname.startsWith(root + '/')) return false
    const below = u.pathname.slice(root.length)
    // Under a repository's address there are also files and commits that strangers put there.
    if (u.host === 'github.com') return /^\/(?:(?:issues|pull|discussions)(?:\/\d+)?|releases(?:\/latest|\/(?:tag|download)(?:\/[\w.-]+)+)?)\/?$/.test(below)
    if (/^(?:gitlab\.com|codeberg\.org|bitbucket\.org)$/.test(u.host)) return /^\/(?:-\/)?(?:(?:issues|merge_requests|pulls)(?:\/\d+)?|releases(?:\/(?:tag\/)?[\w.-]+)?)\/?$/.test(below)
    // The name of a game behind its number.
    if (u.host === 'store.steampowered.com') return /^\/app\/\d+$/.test(root) && /^\/[\w-]+\/?$/.test(below)
    // On sites for everybody a stranger's post can have an address below somebody else's: x.com/anybody/status/1 opens 1, whoever wrote it.
    if ((SHARED.test(u.host) && !NAMED.test(u.host)) || /(?:^|\/)@/.test(u.pathname)) return false
    return !below.split('/').some((p) => ANYWHERE.test(p) || VISITORS.test(p))
  })
}

/** Parts of a site where its visitors usually write, or put files. */
const VISITORS = /^(?:forums?|boards?|community|comments?|discussions?|topics?|threads?|users?|u|members?|profiles?|people|guestbook|uploads?|wiki|go|goto|exit|logout)$/i

/** An address without what only ends the sentence or the brackets around it. */
function ended(l: string): string {
  let n = l.length
  while (n && ')]}>.,;:!?\'"*_~|'.includes(l[n - 1])) n--
  return l.slice(0, n)
}

/** The names of platforms that look like an address. Said alone, they're only a name. */
const NAMES: RegExp[] = /* @__PURE__ */ (() => Object.values(CHANNELS).map((c) => c.name).filter((n) => n.includes('.')).map((n) => new RegExp(`(?<![\\p{L}\\p{N}_@/.:-])${n.replace(/\./g, '\\.')}(?![\\p{L}\\p{N}_/:@?#-]|\\.[\\p{L}\\p{N}])`, 'giu')))()

/** Without heaps of accents on one letter: putting those in order takes very long. */
const few = (text: string): string => text.replace(/(\p{M}{9})\p{M}+/gu, '$1')
/** Signs in the middle of a line that read as a full stop, or that stand for one. */
const STOPS = /[\u00b7\u2022\u2027\u2219\u22c5\u30fb\uff65\u{10a50}]|&(?:#0*46|#x0*2e|period);|%2e/giu
/**
 * How a person reads letters that only look like others, and signs put between them: evil[.]com, or with a
 * letter from another alphabet. Words in one alphabet stay as they are.
 */
const plainly = (text: string): string =>
  few(text).normalize('NFKC').replace(STOPS, '.').replace(/[*~`_\\]/g, '')
    .replace(/[ \t]{0,3}[[({<][ \t]{0,3}(?:\.|d[o0]t|punkt|point|punto)[ \t]{0,3}[\])}>][ \t]{0,3}/gi, '.').replace(/[ \t]\.[ \t]|[ \t]d0t[ \t]/gi, '.')
    .replace(/\S+/g, (w) => (/[^\0-\x7f]/.test(w) && /[a-z]/i.test(w) ? [...w].map((c) => LATIN[LOOKS.indexOf(c.toLowerCase())] ?? c).join('') : w))

/** Why some words can't go out: addresses, and calls to people. Links that are the project's own are fine. */
function said(text: string, pages: string[], to: string | null): string | null {
  // Every full stop there is ends a name, too.
  let t = text.replace(/[\u3002\uff0e\uff61\u2024]/g, '.').replace(/[\uff0f\u2044\u2215]/g, '/')
  let away = false
  // Every run of such characters is read once, also one that isn't an address: a long text can be made of them.
  t = t.replace(/([a-z\d+.-]+)(:\/\/\S*)?/gi, (all, name: string, rest?: string) => {
    if (!rest) return all
    // Without a letter it's no address, but what follows could hide one.
    const from = Math.max(0, name.search(/[a-z]/i))
    away ||= !own(ended(all.slice(from)), pages)
    return `${all.slice(0, from)} `
  })
  if (away) return AWAY
  // The project's own pages without https:// in front, and names of platforms.
  t = t.replace(/(?<![\p{L}\p{N}_@/.:-])[a-z\d-]+(?:\.[a-z\d-]+)+(?:[/?#]\S*)?/giu, (l) => (own(`https://${ended(l)}`, pages) ? ' ' : l))
  for (const n of NAMES) t = t.replace(n, ' ')
  const read = plainly(t)
  if (BARE.test(t.replaceAll('_', ' ')) || BARE.test(read) || NUMBERS.test(read) || SCHEME.test(t) || SCHEME.test(read) || /\bdot\W{1,3}(?:com|net|org|io)\b/i.test(t) || /(?:^|[^:\p{L}\p{N}])[\\/]{2}[\p{L}\p{N}]/u.test(t)) return 'There’s an address in it that leads outside the project’s own pages.'
  if (WALLET.test(t)) return 'There’s an address in it that money can be sent to.'
  if (PHONE.test(t) || PHONE.test(read)) return 'There’s a phone number in it.'
  // Whoever it answers can be called by their name, and nobody else.
  const name = to?.trim().replace(/^@/, '').toLowerCase()
  const called = t.replace(/(?<![\p{L}\p{N}_.-])@([\p{L}\p{N}_](?:[\p{L}\p{N}_.\-/@]*[\p{L}\p{N}_])?)/gu, (all, who: string) => (name && !name.includes('/') && who.toLowerCase() === name ? '' : all))
  if (/[@\uff20\ufe6b]/.test(called)) return 'It mentions somebody.'
  // Reddit makes links of these, and tells the person.
  for (const [, l] of t.matchAll(/(?<![\p{L}\p{N}_/.-])\/?([ur]\/[\w-]{3,})/giu)) if (!own(`https://www.reddit.com/${l}`, pages) && !own(`https://reddit.com/${l}`, pages)) return 'It mentions somebody.'
  if (/[\w.-]\/[\w.-]{1,100} ?[#!]\d/.test(t)) return 'It points to another project.'
  return null
}

/**
 * Why a text shouldn't go out unasked, or null. `pages`: the project's own; `to`: the name of whoever it
 * answers.
 */
export function unusual(text: string, format: Format, pages: string[], to: string | null): string | null {
  let t = text
  if (format === 'html') {
    for (const [, target] of t.matchAll(LINK_TAG)) if (target !== undefined && !own(target, pages)) return AWAY
    const why = t.includes('<') ? said(t.replace(INSIDE, '').replace(PLAIN_TAG, ' '), pages, to) : null
    if (why) return why
    t = t.replace(LINK_TAG, ' ').replace(PLAIN_TAG, ' ')
  }
  if (format !== 'plain' && (TAG.test(t.replace(/<(https:\/\/[^\s<>]+)>/g, ' $1 ')) || /&#?\w+;/.test(t))) return 'There’s HTML in it.'
  if (format === 'bbcode' && /\[\/?[a-z*]/i.test(t)) return 'There’s formatting in it that can hide something.'
  if (format === 'markdown') {
    const tree = parsed(t)
    if (!tree) return 'It’s too long or too nested to check.'
    for (const n of every(tree)) {
      if (n.type === 'html') return 'There’s HTML in it.'
      // Links, pictures, and addresses on a line of their own.
      if (n.url !== undefined && !own(n.url, pages)) return AWAY
      if (n.title && said(n.title, pages, to)) return AWAY
      // What this parser takes for words, another one can take for a link.
      if (n.type === 'text' && /\][ \t]*[(:]/.test(n.value ?? '')) return 'There’s something in it that could be a link.'
    }
    const why = said(wordsIn(tree), pages, to)
    if (why) return why
    // As it's written: a target is judged above, so only the words around it count here.
    t = t.replace(/\]\(\s*<?https:\/\/[^\s()<>]*>?/g, '] ')
  }
  return said(t, pages, to)
}

/**
 * Captions with nothing between their lines: people read on from one to the next, so an address or a key can
 * be cut in two. A line that ends a sentence before a new one keeps its space; otherwise "here.\nIt" is an address.
 */
export const tight = (captions: string): string =>
  captions.split('\n').map((l) => l.trim()).filter(Boolean).reduce((all, l) => all + (/[.!?…]$/.test(all) && /^(?!(?:Com|Net|Org|App|Io|Gg|Ru|Cn)\b)\p{Lu}(?:\p{Ll}|[^\p{L}\p{N}.]|$)/u.test(l) ? ' ' : '') + l, '')

/* ---------- The same text again ---------- */

/** Letters of other alphabets that look like Latin ones, and those. */
const LOOKS = '\u0430\u0435\u043e\u0440\u0441\u0443\u0445\u0456\u0458\u0455\u04bb\u0501\u051b\u051d\u043a\u043c\u0442\u0432\u043d\u03b1\u03b5\u03bf\u03c1\u03c5\u03bd\u03b9\u03ba\u03c4\u03b7\u03c7\u03b3\u0475\u0261\u0131\u04cf'
const LATIN = 'aeopcyxijshdqwkmtbhaeopuviktnxyvgil'
/** Only the letters and numbers. */
const letters = (text: string): string[] => [...few(AI_NOTES.reduce((t, n) => t.replaceAll(n, ''), text)).normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')].map((c) => LATIN[LOOKS.indexOf(c)] ?? c)

/** Every group of n letters as a number, in order: comparing long texts letter by letter would take too long. */
function groups(of: string[], n: number): Int32Array {
  const codes = of.map((c) => c.codePointAt(0)!)
  const found = new Int32Array(Math.max(0, codes.length - n + 1))
  for (let i = 0; i < found.length; i++) {
    let g = 0
    for (let k = i; k < i + n; k++) g = Math.imul(g ^ codes[k], 0x01000193) + 0x9e3779b9 | 0
    found[i] = g
  }
  return found.sort()
}
/** How many groups of n letters two texts have in common. */
function common(x: string[], y: string[], n: number): number {
  const [a, b] = [groups(x, n), groups(y, n)]
  let same = 0
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (a[i] === b[j]) same++, i++, j++
    else if (a[i] < b[j]) i++
    else j++
  }
  return same
}

/** Whether two texts say nearly the same: most of it is the same, or one has the other in it. */
export function alike(a: string, b: string): boolean {
  const [x, y] = [letters(a), letters(b)]
  const [less, more] = [Math.min(x.length, y.length), Math.max(x.length, y.length)]
  if (less < 4) return x.join('') === y.join('') && (less > 0 || a.trim() === b.trim())
  // In long texts, any two have the same pairs of letters.
  const n = more < 200 ? 2 : 4
  if ((2 * common(x, y, n)) / (x.length + y.length - 2 * n + 2) >= (n === 2 ? 0.8 : 0.7)) return true
  // Four letters in Chinese are a sentence, in English not even a word.
  const wide = x.filter((c) => /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}]/u.test(c)).length > x.length / 2
  return less >= (wide ? 8 : 20) && common(x, y, wide ? 2 : 4) / (less - (wide ? 1 : 3)) >= 0.8
}

/* ---------- The project's own pages ---------- */

const MOST_PAGES = 20
/** Sites where everybody has pages: the user has to say which one is theirs. */
const SHARED = /* @__PURE__ */ (() => new RegExp(`(?:^|\\.)(?:${(
  'youtube.com youtu.be github.com gitlab.com bitbucket.org codeberg.org sourceforge.net steampowered.com steamcommunity.com epicgames.com gog.com humblebundle.com playstation.com xbox.com microsoft.com nintendo.com ' +
  'gamejolt.com newgrounds.com indiedb.com moddb.com nexusmods.com curseforge.com modrinth.com roblox.com x.com twitter.com facebook.com fb.com fb.me instagram.com threads.com threads.net tiktok.com reddit.com redd.it ' +
  'linkedin.com lnkd.in pinterest.com pin.it snapchat.com bsky.app bsky.social tumblr.com vk.com twitch.tv kick.com vimeo.com dailymotion.com soundcloud.com spotify.com google.com apple.com discord.com discord.gg discordapp.com ' +
  'telegram.me telegram.org telegram.dog t.me whatsapp.com wa.me medium.com substack.com wordpress.com blogspot.com notion.so patreon.com ko-fi.com buymeacoffee.com kickstarter.com indiegogo.com gofundme.com paypal.com paypal.me gumroad.com ' +
  'linktr.ee carrd.co dropbox.com box.com live.com 1drv.ms icloud.com mega.nz mediafire.com wetransfer.com we.tl pastebin.com imgur.com archive.org wikipedia.org fandom.com ' +
  'mastodon.social mastodon.online mastodon.gamedev.place mstdn.social mas.to fosstodon.org hachyderm.io infosec.exchange lemmy.world lemmy.ml ' +
  'bit.ly t.co tinyurl.com is.gd v.gd goo.gl ow.ly buff.ly cutt.ly rebrand.ly rb.gy shorturl.at tiny.cc t.ly s.id adf.ly amzn.to amazon.com ebay.com'
).replaceAll('.', '\\.').split(' ').join('|')})$`, 'i'))()
/** There, a name in front makes it somebody's own: studio.itch.io. */
const NAMED = /^(?!www\.|store\.|shop\.|play\.)[^.]+\.(?:itch\.io|gumroad\.com|substack\.com|tumblr\.com|wordpress\.com|blogspot\.com|carrd\.co|medium\.com|fandom\.com)$/i
/** Parts of an address there that are everybody's, too, as long as nothing else follows: store.steampowered.com/app. */
const COMMON = /^(?:app|apps|store|details|dev|games?|sub|bundle|developers?|publishers?|curators?|sharedfiles|filedetails|workshop|id|profiles?|profile\.php|people|groups?|gid|invite|servers|channels?|c|u|user|users|r|m|p|s|t|i|o|orgs|organizations|topics|tags?|tagged|collections?|categor(?:y|ies)|trending|explore|discover|marketplace|sponsors|sponsorships|features|enterprise|settings|account|watch|shorts|live|playlists?|embed|videos?|clips?|directory|feed|home|hashtag|events|pages|posts?|status|reels?|stories|in|company|school|projects?|campaigns|creators?|jams?|about|help|support|news|blog|wiki|title|file|files|folders?|drive|document|d|sh|scl|fi|join|joinchat|share|communities|community|products?)$/i
/** These lead on to anywhere, or to whatever is asked for. */
const ANYWHERE = /^(?:redirect|url|linkfilter|attribution_link|l\.php|sharer|sharer\.php|share|intent|redir|away|away\.php|out|link|links|r\.php|search|results|login|signin|oauth2?|authorize)$/i

/** The addresses the user typed, one per line, each once. */
export function pagesOf(lines: unknown): string[] {
  const typed = (Array.isArray(lines) ? lines : []).map((l) => String(l).trim()).filter(Boolean)
  const known = Object.values(CHANNELS).flatMap((c) => [c.submitUrl, c.setupUrl]).filter((u): u is string => !!u).map((u) => new URL(u.replace(/[{}]/g, '')).host.replace(/^www\./, ''))
  const pages = typed.map((l) => {
    const url = /^[a-z][a-z\d+.-]*:/i.test(l) ? l : `https://${l}`
    const u = URL.canParse(url) ? new URL(url) : null
    const short = l.length > 80 ? `${l.slice(0, 79)}…` : l
    if (!u || u.protocol !== 'https:' || !u.hostname.includes('.') || !own(u.href, [u.href])) throw new Error(`“${short}” isn’t an address like https://example.com/game.`)
    const host = u.host.replace(/^www\./, '')
    // studio.itch.io is theirs, itch.io is everybody's.
    const shared = known.includes(host) || (/(?:^|\.)itch\.io$/i.test(host) || SHARED.test(host)) && !NAMED.test(host)
    const parts = u.pathname.split('/').filter(Boolean)
    // apps.apple.com/us/app
    const named = parts.filter((p, i) => !COMMON.test(p) && (i > 0 || !(/^[a-z]{2}(?:-[a-z]{2,4})?$/i.test(p) && (parts.length > 1 || /(?:apple|epicgames|playstation|xbox|microsoft|nintendo)\.com$/i.test(host)))))
    if (shared && ((!named.length && !u.search) || ANYWHERE.test(parts[0] ?? ''))) throw new Error(`“${short}” is a site for everybody. Give the address of your own page there.`)
    return u.origin + u.pathname.replace(/\/+$/, '') + u.search
  })
  if (new Set(pages).size > MOST_PAGES) throw new Error(`${MOST_PAGES} pages at most.`)
  return [...new Set(pages)]
}

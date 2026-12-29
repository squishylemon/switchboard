// One text for many channels: it's written in Markdown, and this makes of it what each channel takes.
import remarkGfm from 'remark-gfm'
import remarkParse from 'remark-parse'
import { unified } from 'unified'
import type { ChannelInfo } from '../../shared/outreach'
import { plain } from './text'
import { tangled } from './unasked'

/** A part of a Markdown text, as the parser gives it. */
interface Node {
  type: string
  value?: string
  url?: string
  alt?: string | null
  identifier?: string
  depth?: number
  ordered?: boolean | null
  start?: number | null
  checked?: boolean | null
  children?: Node[]
}

const parser = /* @__PURE__ */ (() => unified().use(remarkParse).use(remarkGfm))()

/** Only what a reader's browser would take for something else than a character. */
const escaped = (t: string): string => t.replace(/&(?=#|[a-z]{2,})/gi, '&amp;').replace(/</g, '&lt;')
const inQuotes = (t: string): string => t.replace(/&(?=#?\w+;)/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
/** A relative one leads nowhere on another site. */
const whole = (url: string | undefined): string | null => (url && /^(?:https?:\/\/|mailto:)/i.test(url) ? url : null)

/** A Markdown text the way a channel takes it. */
export function written(markdown: string, format: ChannelInfo['format']): string {
  if (format === 'markdown') return markdown
  const html = format === 'html'
  // One that would stop the whole window for a while goes out as it's written.
  if (tangled(markdown, 8000)) return html ? markdown.split(/\n{2,}/).map((p) => `<p>${escaped(p)}</p>`).join('\n\n') : markdown
  const tree = parser.parse(markdown.replace(/\r\n?/g, '\n')) as Node
  const targets = new Map<string, string>()
  const gather = (n: Node): void => {
    if (n.type === 'definition' && n.identifier && n.url && !targets.has(n.identifier)) targets.set(n.identifier, n.url)
    n.children?.forEach(gather)
  }
  gather(tree)

  const say = html ? escaped : (t: string) => t
  const tag = (name: string, inner: string) => (html ? `<${name}>${inner}</${name}>` : inner)
  const inline = (n: Node): string => {
    const inner = () => (n.children ?? []).map(inline).join('')
    switch (n.type) {
      case 'text': return say(n.value ?? '')
      case 'strong': return tag('strong', inner())
      case 'emphasis': return tag('em', inner())
      case 'delete': return tag('del', inner())
      case 'inlineCode': return tag('code', say(n.value ?? ''))
      case 'break': return html ? '<br>\n' : '\n'
      case 'html': return /^<br\b/i.test(n.value ?? '') ? (html ? '<br>' : '\n') : ''
      case 'link':
      case 'linkReference': {
        const words = inner()
        const url = whole(n.url ?? targets.get(n.identifier ?? ''))
        if (!url) return words
        if (html) return `<a href="${inQuotes(url)}">${words}</a>`
        return !words || url.replace(/^(?:https?:\/\/|mailto:)/i, '') === words.replace(/^https?:\/\//i, '') ? url.replace(/^mailto:/i, '') : `${words} (${url})`
      }
      case 'image':
      case 'imageReference': {
        const url = whole(n.url ?? targets.get(n.identifier ?? ''))
        if (html && url) return `<img src="${inQuotes(url)}" alt="${inQuotes(n.alt ?? '')}">`
        return say([n.alt, url && `(${url})`].filter(Boolean).join(' '))
      }
      default: return n.children ? inner() : say(n.value ?? '')
    }
  }
  const all = (n: Node, between = '\n\n') => (n.children ?? []).map(block).filter(Boolean).join(between)
  const block = (n: Node): string => {
    switch (n.type) {
      case 'definition': return ''
      // The page's own title is the only h1.
      case 'heading': return tag(`h${Math.max(2, n.depth ?? 2)}`, (n.children ?? []).map(inline).join(''))
      case 'paragraph': return tag('p', (n.children ?? []).map(inline).join(''))
      case 'thematicBreak': return html ? '<hr>' : '———'
      case 'blockquote': return html ? `<blockquote>${all(n)}</blockquote>` : all(n)
      case 'code': return html ? `<pre><code>${say(n.value ?? '')}</code></pre>` : (n.value ?? '')
      case 'html': return html ? (plain(n.value) && tag('p', say(plain(n.value)))) : plain(n.value)
      case 'list': {
        const items = (n.children ?? []).map((item, i) => {
          const done = typeof item.checked === 'boolean' ? (item.checked ? '☑ ' : '☐ ') : ''
          // A line of its own needs no paragraph in it.
          const parts = (item.children ?? []).map((c) => (c.type === 'paragraph' ? (c.children ?? []).map(inline).join('') : block(c))).filter(Boolean)
          if (html) return `<li>${done}${parts.join('\n')}</li>`
          return `${n.ordered ? `${(n.start ?? 1) + i}.` : done ? '' : '•'} ${done}${parts.join('\n').replace(/\n/g, '\n  ')}`.trimStart()
        })
        if (!html) return items.join('\n')
        const name = n.ordered ? 'ol' : 'ul'
        return `<${name}${n.ordered && (n.start ?? 1) !== 1 ? ` start="${n.start}"` : ''}>\n${items.join('\n')}\n</${name}>`
      }
      case 'table': {
        const rows = (n.children ?? []).map((r, i) => (r.children ?? []).map((c) => { const t = (c.children ?? []).map(inline).join(''); return html ? tag(i ? 'td' : 'th', t) : t }))
        return html ? `<table>\n${rows.map((r) => tag('tr', r.join(''))).join('\n')}\n</table>` : rows.map((r) => r.join(' | ')).join('\n')
      }
      default: return n.children ? all(n) : say(n.value ?? '')
    }
  }
  return all(tree).trim()
}

import { memo } from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { OUTSIDE } from '../../../shared/tools'
import { langOf, langOfFile } from '../code/langs'
import { Fence } from './Code'
import { Guard, Unshown } from './Guard'

interface Hast { value?: string; children?: Hast[]; properties?: Record<string, unknown> }
const textOf = (n: Hast): string => n.value ?? n.children?.map(textOf).join('') ?? ''

/** Always the same objects, so blocks stay on the page while a message streams in. */
const COMPONENTS: Components = {
  // A link asks before it opens, unless its words are its whole address.
  a: ({ href, children, node }) => (
    <a href={href} target={node && textOf(node as Hast) === href ? '_blank' : OUTSIDE} rel="noreferrer">
      {children}
    </a>
  ),
  pre: ({ node }) => {
    const inner = node?.children[0] as Hast | undefined
    const cls = ([] as unknown[]).concat(inner?.properties?.className ?? []).map(String).find((c) => c.startsWith('language-'))
    // "ts", "ts:src/a.ts", "src/a.ts" and "12:40:src/a.ts" all happen.
    const info = cls?.slice(9) ?? ''
    const lang = langOf(info) ?? langOf(info.split(/[:{,]/)[0]) ?? (/[.\\/]/.test(info) ? langOfFile(info) : null)
    return <Fence code={(inner ? textOf(inner) : '').replace(/\n$/, '')} info={info} lang={lang} />
  }
}
const PLUGINS = [remarkGfm]

function MarkdownImpl({ text }: { text: string }) {
  return (
    <div className="md">
      <ReactMarkdown remarkPlugins={PLUGINS} components={COMPONENTS}>
        {text}
      </ReactMarkdown>
    </div>
  )
}

const MAX_TEXT = 200_000
const MAX_INDENT = 200
/** Lists and quotes a hundred levels deep, or a text as long as a book, would hold up the window for minutes. */
export function tooMuch(text: string): boolean {
  if (text.length > MAX_TEXT) return true
  if (text.length <= MAX_INDENT) return false
  for (let at = 0; at >= 0 && at < text.length; at = text.indexOf('\n', at) + 1 || -1) {
    // How far in the last "-", "1." or ">" is that a line begins with.
    let col = 0
    let last = 0
    for (let i = at; i < text.length; i++) {
      const c = text[i]
      if (c === ' ') col++
      else if (c === '\t') col += 4
      else if (c === '>') last = ++col
      else if ((c === '-' || c === '*' || c === '+') && (text[i + 1] === ' ' || text[i + 1] === '\t')) last = ++col
      else if (c >= '0' && c <= '9') {
        const m = /^\d{1,9}[.)](?=[ \t])/.exec(text.slice(i, i + 11))
        if (!m) break
        i += m[0].length - 1
        last = col += m[0].length
      } else break
    }
    if (last > MAX_INDENT) return true
  }
  return false
}

/** `whole`: when it can only be plain text, show that at once, because something depends on it. */
export const Markdown = memo(function Markdown({ text, whole }: { text: string; whole?: boolean }) {
  const plain = <Unshown text={() => text} opened={whole} />
  if (typeof text === 'string' && tooMuch(text)) return <div className="md">{plain}</div>
  return <Guard on={text} fallback={() => plain}><MarkdownImpl text={text} /></Guard>
})

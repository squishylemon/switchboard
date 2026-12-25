// What catches a bug while something is drawn, so it takes only that thing with it and never the whole
// window. The rest of the page, above all requests that wait for an answer, stays usable.
import { Component, useState, type ReactNode } from 'react'
import type { Block, TranscriptItem } from '../../../shared/types'
import type { ToolResult } from '../turns'

interface Props {
  /** What to show instead. Keep it simple: a bug in here goes on to the next guard. */
  fallback: (again: () => void) => ReactNode
  /** What it shows: when that changes, it gets another try. */
  on?: unknown
  children: ReactNode
}

export class Guard extends Component<Props, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidUpdate(before: Props) {
    if (this.state.failed && before.on !== this.props.on) this.again()
  }
  again = () => this.setState({ failed: false })
  render() {
    return this.state.failed ? this.props.fallback(this.again) : this.props.children
  }
}

export const UNSHOWABLE = '(can’t be shown)'
/** Anything as text, whatever it turns out to be. */
export function asText(v: unknown): string {
  if (typeof v === 'string') return v
  try {
    return JSON.stringify(v, null, 2) ?? String(v)
  } catch {
    return UNSHOWABLE
  }
}

export const Plain = ({ text }: { text: unknown }) => <pre className="tool-pre">{asText(text)}</pre>

const blockText = (b: Block, results?: Map<string, ToolResult>): string => {
  if (b?.kind === 'text' || b?.kind === 'thinking') return asText(b.text)
  if (b?.kind === 'tool_use') return [`${asText(b.name)}: ${asText(b.input)}`, asText(results?.get(b.id)?.content ?? '')].filter(Boolean).join('\n\n')
  if (b?.kind === 'tool_result') return asText(b.content)
  return `(${b?.kind === 'image' ? 'image' : b?.kind === 'file' ? asText(b.name) : 'something else'})`
}
/** A message without any formatting. */
export const plainOf = (item: TranscriptItem, results?: Map<string, ToolResult>): string =>
  Array.isArray(item?.blocks) ? item.blocks.map((b) => blockText(b, results)).filter(Boolean).join('\n\n') : asText(item)

/** Instead of a message that can't be drawn: says so, and has its plain text. */
export function Unshown({ what = 'This message', text, opened = false }: { what?: string; text: () => string; opened?: boolean }) {
  const [open, setOpen] = useState(opened)
  return (
    <div className="unshown">
      <p>
        {what} can’t be shown properly.{' '}
        <button className="link-btn" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? 'Hide plain text' : 'Show as plain text'}
        </button>
      </p>
      {open && <Plain text={text()} />}
    </div>
  )
}

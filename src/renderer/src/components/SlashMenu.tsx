// The "/" menu: commands and skills that match what's being typed at the start of a message.
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { SlashCommand } from '../../../shared/types'
import { api } from '../api'

const SHOWN = 50

/** The commands to offer for this text, best matches first. Null when it isn't a command being typed. */
function matches(text: string, all: SlashCommand[]): SlashCommand[] | null {
  const m = /^\/(\S*)$/.exec(text)
  if (!m) return null
  const q = m[1].toLowerCase()
  const rank = (c: SlashCommand) => {
    const n = c.name.toLowerCase()
    return n.startsWith(q) ? 0 : n.split(/[:-]/).some((part) => part.startsWith(q)) ? 1 : n.includes(q) ? 2 : 3
  }
  return all.map((c) => ({ c, r: rank(c) })).filter((x) => x.r < 3).sort((a, b) => a.r - b.r).slice(0, SHOWN).map((x) => x.c)
}

export interface Slash {
  /** Handles a key while the menu is open; true if it did something with it. */
  onKey: (e: KeyboardEvent) => boolean
  menu: React.ReactNode
}

export function useSlashMenu({ text, accountId, cwd, pick }: { text: string; accountId: string | null; cwd: string; pick: (text: string) => void }): Slash {
  const [lists, setLists] = useState<Record<string, SlashCommand[]>>({})
  const [closed, setClosed] = useState('')
  const [at, setAt] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  const typing = /^\/\S*$/.test(text) && closed !== text
  const key = `${accountId} ${cwd}`
  const all = lists[key]

  useEffect(() => {
    if (!typing || all) return
    let stale = false
    api.commands(accountId, cwd).then((c) => !stale && setLists((l) => ({ ...l, [key]: c })), () => !stale && setLists((l) => ({ ...l, [key]: [] })))
    return () => {
      stale = true
    }
  }, [typing, key, !all])
  // Ask again next time, so new commands and plugins show up.
  useEffect(() => {
    if (!typing) setLists({})
  }, [typing])
  useEffect(() => setAt(0), [text])
  // In braces: scrollIntoView returns a promise now, and React would take that for the clean-up.
  useEffect(() => { list.current?.children[at]?.scrollIntoView({ block: 'nearest' }) }, [at])

  const found = typing ? matches(text, all ?? []) : null
  if (!found || (all && !found.length)) return { onKey: () => false, menu: null }
  const choose = (c: SlashCommand) => pick(`/${c.name}${c.argumentHint ? ' ' : ''}`)

  return {
    onKey(e) {
      if (e.key === 'Escape') setClosed(text)
      else if (!found.length) return false
      else if (e.key === 'ArrowDown') setAt((at + 1) % found.length)
      else if (e.key === 'ArrowUp') setAt((at - 1 + found.length) % found.length)
      else if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) {
        // Enter on a command that's typed out sends it.
        if (e.key === 'Enter' && text === `/${found[at].name}`) return false
        choose(found[at])
      } else return false
      return true
    },
    menu: (
      <div className="menu slash-menu" role="listbox" aria-label="Commands and skills" ref={list} onMouseDown={(e) => e.preventDefault()}>
        {!all && <div className="menu-heading">Looking up commands…</div>}
        {found.map((c, i) => (
          <button key={c.name} role="option" aria-selected={i === at} className={`menu-item ${i === at ? 'on' : ''}`} onMouseMove={() => setAt(i)} onClick={() => choose(c)}>
            <span className="menu-label">
              <span>
                /{c.name} {c.argumentHint && <span className="faint">{c.argumentHint}</span>}
              </span>
              <span className="menu-desc">{c.description}</span>
            </span>
          </button>
        ))}
      </div>
    )
  }
}

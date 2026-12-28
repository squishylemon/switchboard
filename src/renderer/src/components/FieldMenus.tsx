// The menu of every text field, for a right click or the menu key: corrections for a misspelled word, and
// cut, copy and paste. What's under the pointer comes from the main process (spelling.ts), which also does
// what's chosen, so that Ctrl+Z takes it back.
import { useCallback, useEffect, useRef, useState } from 'react'
import { ClipboardPaste, Copy, BookPlus, Scissors, TextSelect } from 'lucide-react'
import type { EditAction, FieldMenu } from '../../../shared/types'
import { api } from '../api'
import { useApp } from '../state'
import { ContextMenu, MenuItem, MenuSeparator } from './Menu'

const KEY = navigator.userAgent.includes('Mac') ? '⌘' : 'Ctrl+'
const EDITS = [
  ['cut', 'Cut', 'X', Scissors],
  ['copy', 'Copy', 'C', Copy],
  ['paste', 'Paste', 'V', ClipboardPaste],
  ['selectAll', 'Select all', 'A', TextSelect]
] as const

const inMenu = (el: EventTarget | null) => el instanceof Element && !!el.closest('.menu.context')

/** Names of projects, studios and people aren't mistakes. */
function useNames(): void {
  const names = useApp((s) => [...s.projects.map((p) => p.name), ...(s.offices?.offices ?? []).map((o) => o.name), ...(s.office?.workers ?? []).map((w) => w.name)].join('\n'))
  useEffect(() => {
    if (names) api.spelling.names(names.split('\n')).catch(() => {})
  }, [names])
}

export function FieldMenus() {
  const [menu, setMenu] = useState<FieldMenu | null>(null)
  const field = useRef<HTMLElement | null>(null)
  useNames()

  useEffect(() => api.onEvent((ev) => {
    if (ev.type !== 'fieldMenu') return
    const at = document.activeElement
    if (!(at instanceof HTMLElement) || !at.matches('input, textarea, [contenteditable]')) return
    field.current = at
    setMenu(ev.menu)
  }), [])

  // For the field, going to its menu and back isn't leaving it: some fields save or close when they lose the focus.
  useEffect(() => {
    const quiet = (e: FocusEvent) => { if (inMenu(e.target) || inMenu(e.relatedTarget)) e.stopImmediatePropagation() }
    const events = ['focusin', 'focusout', 'focus', 'blur'] as const
    events.forEach((t) => window.addEventListener(t, quiet, true))
    return () => events.forEach((t) => window.removeEventListener(t, quiet, true))
  }, [])

  const close = useCallback(() => {
    if (field.current?.isConnected) field.current.focus({ preventScroll: true })
    setMenu(null)
  }, [])
  if (!menu) return null

  const act = (p: Promise<unknown>) => p.catch((e) => useApp.getState().showToast(e.message))
  const edit = (action: EditAction, word?: string) => {
    close()
    act(api.edit(action, word))
  }
  return (
    <ContextMenu x={menu.x} y={menu.y} label={menu.word ? `Corrections for ${menu.word}` : 'Edit'} onClose={close}>
      {menu.word && (
        <>
          {menu.suggestions.map((s) => <MenuItem key={s} strong onSelect={() => edit('replace', s)}>{s}</MenuItem>)}
          {!menu.suggestions.length && <MenuItem disabled onSelect={close}>No suggestions</MenuItem>}
          <MenuSeparator />
          <MenuItem icon={<BookPlus size={15} />} onSelect={() => { close(); act(api.spelling.learn(menu.word)) }}>Add to dictionary</MenuItem>
          <MenuSeparator />
        </>
      )}
      {EDITS.map(([action, label, key, Icon]) => (
        <MenuItem key={action} icon={<Icon size={15} />} hint={KEY + key} disabled={!menu.can[action]} onSelect={() => edit(action)}>{label}</MenuItem>
      ))}
    </ContextMenu>
  )
}

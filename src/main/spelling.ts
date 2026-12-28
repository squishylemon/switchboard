// Misspelled words in the text fields: Chromium's own checker, which works on this computer. Windows' and
// macOS' dictionaries are used where they know the language; for others, Electron gets a dictionary file
// from Google once. No text goes anywhere: Chromium's online spelling service isn't in Electron.
import { app, session, type WebContents } from 'electron'
import type { EditAction, Spelling } from '../shared/types'
import { emit } from './events'
import { log } from './log'
import { store } from './store'

/** Names nobody should have to add. */
const OURS = ['Switchboard', 'Claude', 'Anthropic', 'Opus', 'Sonnet', 'Haiku', 'GitHub', 'Paybook']
/** macOS finds the language by itself and only has one dictionary, for every program. */
const MAC = process.platform === 'darwin'

/** Dictionaries that couldn't be downloaded. */
const missing = new Set<string>()

/** The computer's languages that there's a dictionary for, or English. */
function systemLanguages(): string[] {
  const all = session.defaultSession.availableSpellCheckerLanguages
  const found = app.getPreferredSystemLanguages().flatMap((tag) => {
    const [base] = tag.split('-')
    return all.find((l) => l.toLowerCase() === tag.toLowerCase()) ?? all.find((l) => l === base) ?? []
  })
  return found.length ? [...new Set(found)] : ['en-US']
}

function languages(): string[] {
  const { spellCheck, spellLanguage } = store.data.settings
  if (!spellCheck) return []
  return session.defaultSession.availableSpellCheckerLanguages.includes(spellLanguage) ? [spellLanguage] : systemLanguages()
}

export function applySpelling(): void {
  const ses = session.defaultSession
  missing.clear()
  if (MAC) return ses.setSpellCheckerEnabled(store.data.settings.spellCheck)
  ses.setSpellCheckerLanguages(languages())
}

export function startSpelling(): void {
  const ses = session.defaultSession
  ses.on('spellcheck-dictionary-download-failure', (_e, language) => {
    if (missing.has(language)) return
    missing.add(language)
    log({ kind: 'info', summary: `The ${language} dictionary couldn’t be downloaded, so words in that language aren’t checked for now` })
    emit({ type: 'spelling' })
  })
  ses.on('spellcheck-dictionary-initialized', (_e, language) => {
    if (missing.delete(language)) emit({ type: 'spelling' })
  })
  applySpelling()
  void learnNames([])
}

export function spelling(): Spelling {
  return { available: MAC ? [] : session.defaultSession.availableSpellCheckerLanguages, system: MAC ? [] : systemLanguages(), missing: [...missing] }
}

/**
 * Put words in Switchboard's own dictionary. On Windows, Electron would write them into Windows' one as
 * well, for every language in use; with no language on, there is none to write to. Afterwards Chromium
 * checks a text again once something in it changes.
 */
function add(words: string[]): void {
  const ses = session.defaultSession
  const off = process.platform === 'win32'
  if (off) ses.setSpellCheckerLanguages([])
  try {
    for (const w of words) ses.addWordToSpellCheckerDictionary(w)
  } finally {
    if (off) ses.setSpellCheckerLanguages(languages())
  }
}

export function learnWord(word: string): void {
  if (typeof word !== 'string' || !word.trim() || word.length > 99) throw new Error('That word can’t be added.')
  add([word.trim()])
}

/** Names of projects, studios and the people in them. */
export async function learnNames(names: string[]): Promise<void> {
  if (MAC) return
  const known = new Set(await session.defaultSession.listWordsInSpellCheckerDictionary())
  const words = names.filter((n) => typeof n === 'string').slice(0, 500).flatMap((n) => n.slice(0, 200).match(/\p{L}[\p{L}\p{M}'’]*/gu) ?? [])
  const fresh = [...new Set([...OURS, ...words])].filter((w) => w.length > 1 && w.length < 99 && !known.has(w))
  if (fresh.length) add(fresh)
}

/** Tell the window about a right click or the menu key in a text field. It draws the menu itself. */
export function watchFields(contents: WebContents): void {
  contents.on('context-menu', (_e, p) => {
    if (!p.isEditable) return
    const zoom = contents.getZoomFactor()
    const { canCut, canCopy, canPaste, canSelectAll } = p.editFlags
    emit({
      type: 'fieldMenu',
      menu: { x: p.x / zoom, y: p.y / zoom, word: p.misspelledWord, suggestions: p.dictionarySuggestions.slice(0, 5), can: { cut: canCut, copy: canCopy, paste: canPaste, selectAll: canSelectAll } }
    })
  })
}

/** Done by Chromium in the field that has the focus, so that Ctrl+Z takes it back. */
export function edit(contents: WebContents, action: EditAction, word?: string): void {
  if (action === 'replace') {
    if (typeof word === 'string') contents.replaceMisspelling(word)
  } else if (['cut', 'copy', 'paste', 'selectAll'].includes(action)) contents[action]()
}

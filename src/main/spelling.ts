// Misspelled words in the text fields: Chromium's own checker, which works on this computer. Windows' and
// macOS' dictionaries are used where they know the language; for others, Electron gets a dictionary file
// from Google once. No text goes anywhere: Chromium's online spelling service isn't in Electron.
import { app, session, type Session, type WebContents } from 'electron'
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

const kind = (word: string) => (Object.hasOwn(store.data.spellWords, word) ? store.data.spellWords[word] : undefined)
const listed = (word: string) => kind(word) === 'user' || (!kind(word) && !OURS.includes(word))

export async function spelling(): Promise<Spelling> {
  const words = (await session.defaultSession.listWordsInSpellCheckerDictionary()).filter(listed)
  return { available: MAC ? [] : session.defaultSession.availableSpellCheckerLanguages, system: MAC ? [] : systemLanguages(), missing: [...missing], words }
}

/**
 * Change Switchboard's own dictionary. On Windows, Electron would change Windows' one as well, for every
 * language in use; with no language on, there is none to write to. Afterwards Chromium checks a text
 * again once something in it changes.
 */
function change(what: (ses: Session) => void): void {
  const ses = session.defaultSession
  const off = process.platform === 'win32'
  if (off) ses.setSpellCheckerLanguages([])
  try {
    what(ses)
  } finally {
    if (off) ses.setSpellCheckerLanguages(languages())
  }
}

export function learnWord(word: string): void {
  if (typeof word !== 'string' || !word.trim() || word.length > 99) throw new Error('That word can’t be added.')
  const w = word.trim()
  change((ses) => ses.addWordToSpellCheckerDictionary(w))
  store.data.spellWords[w] = 'user'
  store.save()
  emit({ type: 'spelling' })
}

export function forgetWord(word: string): void {
  if (typeof word !== 'string' || !listed(word)) throw new Error('That word can’t be removed.')
  change((ses) => ses.removeWordFromSpellCheckerDictionary(word))
  delete store.data.spellWords[word]
  store.save()
  emit({ type: 'spelling' })
}

/** Names of projects, studios and the people in them. */
export async function learnNames(names: string[]): Promise<void> {
  if (MAC) return
  const known = new Set(await session.defaultSession.listWordsInSpellCheckerDictionary())
  const words = names.filter((n) => typeof n === 'string').slice(0, 500).flatMap((n) => n.slice(0, 200).match(/\p{L}[\p{L}\p{M}'’]*/gu) ?? [])
  const all = [...new Set([...OURS, ...words])].filter((w) => w.length > 1 && w.length < 99)
  // Also those that are in it already: 0.4.4 didn't write down which ones are names.
  const unmarked = all.filter((w) => !kind(w))
  for (const w of unmarked) store.data.spellWords[w] = 'name'
  if (unmarked.length) store.save()
  const fresh = all.filter((w) => !known.has(w))
  if (fresh.length) change((ses) => fresh.forEach((w) => ses.addWordToSpellCheckerDictionary(w)))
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

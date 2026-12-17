// Custom themes are plain JSON files in <data folder>/themes. The in-app editor reads and writes
// the same files, so a theme can be edited in the app or in any text editor, and shared by
// copying the file. The folder is watched: saving a file in an editor updates the app at once.
import { dialog, shell, type BrowserWindow } from 'electron'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, watch, writeFileSync, type FSWatcher } from 'node:fs'
import { basename, join } from 'node:path'
import type { ThemeFileEntry } from '../shared/types'
import { emit } from './events'
import { dataDir } from './paths'

export function themesDir(): string {
  const dir = join(dataDir(), 'themes')
  mkdirSync(dir, { recursive: true })
  return dir
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'theme'

/** The file behind a 'file:<name>' id. basename() keeps it inside the themes folder. */
function fileFor(id: string): string {
  if (!id.startsWith('file:')) throw new Error('Built-in themes have no file.')
  const name = basename(id.slice(5))
  if (!name.toLowerCase().endsWith('.json')) throw new Error('Theme files end in .json.')
  return join(themesDir(), name)
}

function uniqueName(name: string): string {
  const base = slug(name)
  let file = `${base}.json`
  for (let i = 2; existsSync(join(themesDir(), file)); i++) file = `${base}-${i}.json`
  return file
}

function parseTheme(text: string): Record<string, unknown> {
  const data = JSON.parse(text.replace(/^﻿/, ''))
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('A theme file holds one JSON object, like { "name": "My theme", "colors": { … } }.')
  return data
}

const pretty = (data: unknown) => JSON.stringify(data, null, 2) + '\n'

export function listThemes(): ThemeFileEntry[] {
  const dir = themesDir()
  let names: string[] = []
  try {
    names = readdirSync(dir).filter((f) => f.toLowerCase().endsWith('.json'))
  } catch {
    return []
  }
  return names.sort().map((f) => {
    const file = join(dir, f)
    let data: unknown = null
    let error: string | null = null
    let mtime = 0
    try {
      mtime = statSync(file).mtimeMs
      data = parseTheme(readFileSync(file, 'utf8'))
    } catch (e) {
      error = (e as Error).message
    }
    return { id: `file:${f}`, file, data, error, mtime }
  })
}

/** Write a theme. With no id, a new file is named after the theme. Returns the theme's id. */
export function saveTheme(id: string | null, data: unknown): string {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('A theme is one JSON object.')
  const name = id ? basename(fileFor(id)) : uniqueName(String((data as { name?: unknown }).name ?? 'theme'))
  writeFileSync(join(themesDir(), name), pretty(data))
  return `file:${name}`
}

/** Moves the file to the Recycle Bin / Trash rather than deleting it. */
export async function deleteTheme(id: string): Promise<void> {
  const file = fileFor(id)
  if (existsSync(file)) await shell.trashItem(file)
}

export async function importTheme(win: BrowserWindow | undefined): Promise<string | null> {
  const opts = { title: 'Import a theme', filters: [{ name: 'Theme (JSON)', extensions: ['json'] }], properties: ['openFile' as const] }
  const r = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
  const src = r.filePaths[0]
  if (r.canceled || !src) return null
  let data: Record<string, unknown>
  try {
    data = parseTheme(readFileSync(src, 'utf8'))
  } catch (e) {
    throw new Error(`Couldn't import ${basename(src)}: ${(e as Error).message}`)
  }
  const name = uniqueName(typeof data.name === 'string' && data.name ? data.name : basename(src, '.json'))
  writeFileSync(join(themesDir(), name), pretty(data))
  return `file:${name}`
}

export async function exportTheme(win: BrowserWindow | undefined, data: unknown, suggestedName: string): Promise<boolean> {
  const opts = { title: 'Export theme', defaultPath: `${slug(suggestedName)}.json`, filters: [{ name: 'Theme (JSON)', extensions: ['json'] }] }
  const r = win ? await dialog.showSaveDialog(win, opts) : await dialog.showSaveDialog(opts)
  if (r.canceled || !r.filePath) return false
  writeFileSync(r.filePath, pretty(data))
  return true
}

let watcher: FSWatcher | null = null
let timer: NodeJS.Timeout | null = null

/** Tell the UI whenever a theme file is added, changed or removed. */
export function watchThemes(): void {
  if (watcher) return
  try {
    watcher = watch(themesDir(), () => {
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => emit({ type: 'themes', themes: listThemes() }), 120)
    })
    watcher.on('error', () => {
      watcher?.close()
      watcher = null
    })
  } catch {
    watcher = null
  }
}

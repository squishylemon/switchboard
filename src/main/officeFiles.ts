// The files next to a studio's own, for going back to an older version and coming again:
//
//   <office>-before-0.4.1.json     as an older version left it, from before this one changed it
//   <office>.json.broken-<time>    put aside because it couldn't be read, maybe by an older version that didn't know everything in it
//   <office>.json.kept-<time>      a studio that was closed or that another one was preferred to: it stays here and nobody asks again
import { constants, copyFileSync, existsSync, readdirSync, readFileSync, renameSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { ROLE } from '../shared/office'
import { log } from './log'
import { asSaved, fresh, type Saved } from './officeSave'

const ASIDE = /^(.+)\.json\.broken-(\d+)$/

/** The offices in a folder that have a file put aside. */
export const officesAside = (dir: string): string[] => (existsSync(dir) ? [...new Set(readdirSync(dir).flatMap((f) => ASIDE.exec(f)?.[1] ?? []))] : [])

/** What was put aside for an office's file. */
function asides(file: string): { path: string; at: number }[] {
  const dir = dirname(file)
  if (!existsSync(dir)) return []
  return readdirSync(dir).flatMap((f) => { const m = ASIDE.exec(f); return m && `${m[1]}.json` === basename(file) ? [{ path: join(dir, f), at: Number(m[2]) }] : [] })
}

/** Another program may have a file open for a moment, like one that looks for viruses. Null: longer than that. */
function readPatiently(path: string): string | null {
  for (let i = 0; i < 6; i++) {
    if (i) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100)
    try {
      return readFileSync(path, 'utf8')
    } catch {
      /* once more */
    }
  }
  return null
}

/**
 * The studio in a file. Null for a damaged one, and for one with people or books this version doesn't know. Things it
 * doesn't know are no reason: they get a stand-in (see strangerOf) and are saved as they were.
 */
function complete(text: string): Saved | null {
  try {
    const raw = JSON.parse(text)
    if (![undefined, 1, 2].includes(raw.version)) return null
    const now = Date.now()
    const d = asSaved(raw, now, [])
    const like = (v: unknown, as: unknown) => as === null || (typeof v === typeof as && v !== null && Array.isArray(v) === Array.isArray(as))
    if (!d.founded || !Object.entries(fresh(now)).every(([k, v]) => like(d[k as keyof Saved], v))) return null
    const people = d.workers.every((w) => typeof w.id === 'string' && Object.hasOwn(ROLE, w.role) && Array.isArray(w.feedback))
    return people && d.items.every((i) => typeof i?.id === 'string' && typeof i.item === 'string' && Number.isInteger(i.x) && Number.isInteger(i.y)) && d.jobs.every((j) => typeof j.id === 'string') ? d : null
  } catch {
    return null
  }
}

export interface Aside {
  path: string
  at: number
  studio: Saved
}

/** Which of two states of the same studio came later. These only ever go up; the time in a name is wrong when the clock was set back. */
function later(a: Aside, b: Aside): number {
  const counts = ({ studio: s }: Aside) => [s.hired, s.manager.jobs, s.manager.tokens]
  const [x, y] = [counts(a), counts(b)]
  const i = x.findIndex((n, k) => n !== y[k])
  return i < 0 ? a.at - b.at : x[i] - y[i]
}

/**
 * The studios that were put aside for an office, each as it was last, newest first. `locked`: files that
 * can't be opened right now. As long as there's one, nobody knows whether it has the latest state.
 */
export function studiosAside(file: string): { studios: Aside[]; locked: string[] } {
  const last = new Map<number, Aside>()
  const locked: string[] = []
  for (const a of asides(file)) {
    const text = readPatiently(a.path)
    if (text === null) locked.push(a.path)
    const studio = text === null ? null : complete(text)
    if (!studio) continue
    const is = { ...a, studio }
    const was = last.get(studio.founded)
    if (!was || later(is, was) > 0) last.set(studio.founded, is)
  }
  return { studios: [...last.values()].sort((a, b) => b.at - a.at), locked }
}

/** Where an office has no file: the newest studio that was put aside is copied there. */
export function bringBack(file: string): Aside | null {
  if (existsSync(file)) return null
  const { studios: [a], locked } = studiosAside(file)
  if (locked.length) log({ kind: 'warn', summary: `Can’t open ${locked.join(', ')} right now, so no studio is brought back. The next start tries again` })
  if (!a || locked.length) return null
  try {
    copyFileSync(a.path, file, constants.COPYFILE_EXCL)
    return a
  } catch (e) {
    log({ kind: 'warn', summary: `Couldn’t bring back the studio in ${a.path}: ${(e as Error).message}` })
    return null
  }
}

/** A name for a file that's kept. Never one that's there already. */
export function keptAs(file: string, at = Date.now()): string {
  while (existsSync(`${file}.kept-${at}`)) at++
  return `${file}.kept-${at}`
}

/**
 * A studio was closed or moved, or the user wants another one: what was put aside of it stays, but doesn't
 * come back by itself. `founded` says which one. Others, and what can't be opened right now, stay as they are.
 */
export function retire(file: string, founded?: number): void {
  for (const a of asides(file)) {
    try {
      if (founded !== undefined) {
        const text = readPatiently(a.path)
        const of = text === null ? null : complete(text)?.founded
        if (of === null || (of !== undefined && of !== founded)) continue
      }
      renameSync(a.path, keptAs(file, a.at))
    } catch (e) {
      log({ kind: 'warn', summary: `Couldn’t rename ${a.path}: ${(e as Error).message}` })
    }
  }
}

/** Put another studio's file where the present one is, which is kept beside it. Says where. */
export function exchange(file: string, a: Aside): string {
  const kept = keptAs(file)
  renameSync(file, kept)
  try {
    copyFileSync(a.path, file, constants.COPYFILE_EXCL)
  } catch (e) {
    renameSync(kept, file)
    throw e
  }
  return kept
}

/** Copy the file of an older version before anything touches it. A copy that's there already is never written over. */
export function keepBefore(file: string, version: string): void {
  const to = file.replace(/\.json$/, `-before-${version}.json`)
  try {
    if (existsSync(to) && readFileSync(to).equals(readFileSync(file))) return
    copyFileSync(file, existsSync(to) ? to.replace(/\.json$/, `-${Date.now()}.json`) : to, constants.COPYFILE_EXCL)
  } catch (e) {
    // No reason to start with an empty studio.
    log({ kind: 'warn', summary: `Couldn’t copy the studio’s file from before: ${(e as Error).message}` })
  }
}

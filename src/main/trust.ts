// Whether the programs a folder brings along may run (see folderPrograms.ts). Claude Code asks that in a
// terminal, but not when another program runs it. The answer is Switchboard's own: Claude Code's files are
// only read, for a folder that was trusted there.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { folderKey } from '../shared/projects'
import type { FolderLook } from '../shared/types'
import { broughtBy, stateOf, type Brought, type FolderRecord } from './folderPrograms'
import { log } from './log'
import { sharedConfigFile } from './mcp'
import { isOutside } from './outside'
import { listSessions } from './sessions'
import { store } from './store'

const keyOf = (cwd: string): string => folderKey(resolve(cwd))

/** The first time, every folder the user has worked in with Switchboard is trusted as it is: nothing changes there. */
export function folders(): Record<string, FolderRecord> {
  if (store.data.folders) return store.data.folders
  const all: Record<string, FolderRecord> = {}
  if (!store.isNew) {
    const { sessionAccounts, modes, continuing, queues } = store.data
    const add = (cwd: string) => { if (cwd) all[keyOf(cwd)] = { ok: true, print: null } }
    for (const s of listSessions()) if ((Object.hasOwn(sessionAccounts, s.id) || Object.hasOwn(modes, s.id)) && !isOutside(s.id, s.cwd)) add(s.cwd)
    for (const [id, w] of Object.entries(continuing)) if (!isOutside(id, w.cwd)) add(w.cwd)
    for (const [id, q] of Object.entries(queues)) for (const m of q.messages) if (!isOutside(id, m.cwd)) add(m.cwd)
  }
  store.data.folders = all
  store.save()
  return all
}

/** Whether the user said yes to exactly this folder in Claude Code's own question. One above it doesn't count. */
function trustedThere(key: string): boolean {
  try {
    const { projects } = JSON.parse(readFileSync(sharedConfigFile(), 'utf8'))
    return Object.entries(projects ?? {}).some(([dir, p]) => folderKey(dir) === key && (p as any)?.hasTrustDialogAccepted === true)
  } catch {
    return false
  }
}

function look(cwd: string): { key: string; b: Brought; rec: FolderRecord | undefined } {
  const all = folders(), key = keyOf(cwd)
  const b = broughtBy(cwd, [store.data.settings.sharedDir, ...store.data.accounts.map((a) => a.dir)])
  let rec: FolderRecord | undefined = Object.hasOwn(all, key) ? all[key] : undefined
  if (rec ? rec.print === null : !!b.print && trustedThere(key)) {
    // From here on, a change is asked about.
    all[key] = rec = { ok: true, print: b.print }
    store.save()
  }
  return { key, b, rec }
}

export function folderLook(cwd: string, sessionId: string | null = null): FolderLook {
  // They always start without them (see outside.ts).
  if (isOutside(sessionId ?? '', cwd)) return { state: 'none', items: [], print: '', changed: false }
  const { b, rec } = look(cwd)
  const state = stateOf(b, rec)
  return { state, items: b.items, print: b.print, changed: state === 'ask' && !!rec }
}

/** The user's answer, for what they were shown. If it's something else by now, it's asked again. */
export function folderDecide(cwd: string, ok: boolean, print: string): void {
  folders()[keyOf(cwd)] = { ok: ok === true, print: String(print) }
  store.flush()
  log({ kind: 'info', summary: `${ok === true ? 'Trusted' : 'Set to start without its own programs'}: ${cwd}` })
}

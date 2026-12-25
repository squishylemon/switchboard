// All the studios, and which one a session belongs to. With "separate" every project has its own, and
// so has every session without one; with "shared" there's one for everything.
//
//   office.json, office/           the shared office: also the only one there was before 0.4.0
//   offices/<id>.json, <id>/       the others: p-<project>, s-<session>, and draft for the next session
//   offices/index.json             which sessions stay where, and the names for the list
//
// Changing the setting only changes where sessions go. No office is ever merged, moved or emptied.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DRAFT, MAIN, OFFICE_ID, officeOf, type OfficeList, type OfficeMode } from '../shared/office'
import { projectFinder } from '../shared/projects'
import type { AgentRun, SessionRuntime, TranscriptItem } from '../shared/types'
import type { AccountManager } from './accounts'
import { emit } from './events'
import { log } from './log'
import { Office, type OfficePlace, type OfficeWorld } from './office'
import type { Studio, Team } from './officeTeam'
import { dataDir } from './paths'
import { listSessions } from './sessions'
import { store } from './store'

interface Index {
  version: 1
  /** Sessions that stay with an office whatever the setting says: the ones from before there was one. */
  homes: Record<string, string>
  /** The office whose team worked on a session last. */
  last: Record<string, string>
  names: Record<string, { name: string; founded: number; people: number }>
}

export class Offices implements Studio {
  private open = new Map<string, Office>()
  private index: Index = { version: 1, homes: {}, last: {}, names: {} }
  private dir = join(dataDir(), 'offices')
  /** Where each session that's working is, until it's through: nothing may change offices halfway. */
  private bound = new Map<string, string>()
  private busy = new Set<string>()
  private cwds = new Map<string, string>()
  private listed = ''
  private world: OfficeWorld

  constructor(accounts: AccountManager, claudePath: () => string | null) {
    this.world = {
      accounts, claudePath, changed: () => this.tell(),
      sessionsOf: (id) => {
        const where = this.finder()
        return listSessions().filter((s) => (this.cwds.set(s.id, s.cwd), where(s.id, s.cwd) === id)).map((s) => s.id)
      },
      allSessions: () => listSessions().map((s) => s.id),
      cwdOf: (sessionId) => this.cwdOf(sessionId)
    }
    const file = join(this.dir, 'index.json')
    let known = existsSync(file)
    if (known) {
      try {
        const { homes, last, names } = JSON.parse(readFileSync(file, 'utf8'))
        this.index = { version: 1, homes: homes ?? {}, last: last ?? {}, names: names ?? {} }
      } catch (e) {
        known = false
        log({ kind: 'warn', summary: `Office: the list of offices couldn’t be read, so it’s made again (${(e as Error).message})` })
        try {
          renameSync(file, `${file}.broken-${Date.now()}`)
        } catch {
          /* it's written over */
        }
      }
    }
    if (known) return
    const main = this.peek(MAIN)
    // The office from before stays the office of the sessions it has.
    if (main?.founded) for (const s of main.worked) this.index.homes[s] = this.index.last[s] = MAIN
    // Without a list, the files say which offices there are.
    if (existsSync(this.dir)) for (const f of readdirSync(this.dir)) if (f.endsWith('.json') && OFFICE_ID.test(f.slice(0, -5))) this.at(f.slice(0, -5))
    if (!this.open.size) return
    main?.flush()
    this.write()
    this.tell()
  }

  /* ---------- Which office ---------- */

  private get mode(): OfficeMode {
    return store.data.settings.officeMode === 'shared' ? 'shared' : 'separate'
  }

  /** Says where sessions go by the rules: their home, the setting and their project. */
  private finder(): (sessionId: string, cwd: string) => string {
    const project = projectFinder(store.data.projects)
    return (id, cwd) => officeOf({ mode: this.mode, homes: this.index.homes }, id, project(store.data.sessionProjects[id], cwd)?.id)
  }

  private cwdOf(sessionId: string): string {
    if (!this.cwds.has(sessionId)) this.cwds.set(sessionId, listSessions().find((s) => s.id === sessionId)?.cwd ?? '')
    return this.cwds.get(sessionId)!
  }

  private of(sessionId: string): string {
    return this.bound.get(sessionId) ?? this.finder()(sessionId, this.cwdOf(sessionId))
  }

  private place(id: string): OfficePlace {
    return id === MAIN ? { id, file: join(dataDir(), 'office.json'), thoughts: join(dataDir(), 'office') } : { id, file: join(this.dir, `${id}.json`), thoughts: join(this.dir, id) }
  }

  /** The office with this id, opened if it has to be. */
  at(id: string): Office {
    if (typeof id !== 'string' || !OFFICE_ID.test(id)) throw new Error('There’s no such office.')
    let o = this.open.get(id)
    if (!o) this.open.set(id, (o = new Office(this.place(id), this.world)))
    return o
  }

  /** The same, but null when nobody ever opened it. */
  private peek(id: string): Office | null {
    return this.open.get(id) ?? (existsSync(this.place(id).file) ? this.at(id) : null)
  }

  private for(sessionId: string): Office | null {
    return this.peek(this.of(sessionId))
  }

  /* ---------- The list ---------- */

  list(): OfficeList {
    const homes = { ...this.index.homes }
    for (const s of this.busy) if (this.bound.has(s)) homes[s] = this.bound.get(s)!
    return { mode: this.mode, homes, offices: Object.entries(this.index.names).map(([id, n]) => ({ id, ...n, working: this.open.get(id)?.summary.working ?? 0 })) }
  }

  /** Send the list to the window when something in it changed. */
  private tell(): void {
    const before = JSON.stringify(this.index.names)
    for (const [id, o] of this.open) {
      const { working: _w, ...s } = o.summary
      if (s.founded) this.index.names[id] = s
      else delete this.index.names[id]
    }
    if (JSON.stringify(this.index.names) !== before) this.write()
    const list = this.list()
    const key = JSON.stringify(list)
    if (key === this.listed) return
    this.listed = key
    emit({ type: 'offices', list })
  }

  private write(): void {
    try {
      mkdirSync(this.dir, { recursive: true })
      const file = join(this.dir, 'index.json')
      writeFileSync(file + '.tmp', JSON.stringify(this.index))
      renameSync(file + '.tmp', file)
    } catch (e) {
      log({ kind: 'warn', summary: `Couldn’t save the list of offices: ${(e as Error).message}` })
    }
  }

  /** The setting changed. Sessions that are working follow with their next message. */
  modeChanged(): void {
    this.tell()
  }

  /** The office on screen; '' for none. */
  watch(id: string, on: boolean): void {
    if (on) this.at(id).watch(true)
    for (const [k, o] of this.open) if (k !== id || !on) o.watch(false)
  }

  /* ---------- For the session runner ---------- */

  bind(sessionId: string, cwd: string, isNew: boolean): void {
    this.cwds.set(sessionId, cwd)
    if (this.busy.has(sessionId)) return
    this.bound.delete(sessionId)
    const to = this.of(sessionId)
    // The office that was opened while this session was still being written is its office now.
    if (isNew && to === `s-${sessionId}` && this.peek(DRAFT)?.founded) {
      const draft = this.open.get(DRAFT)!
      this.open.delete(DRAFT)
      delete this.index.names[DRAFT]
      draft.moveTo(this.place(to))
      this.open.set(to, draft)
    }
    this.bound.set(sessionId, to)
    const from = this.index.last[sessionId]
    if (from && from !== to && this.peek(from)?.has(sessionId)) {
      // The new office's team takes over. When there is none, Claude has to hear that it's alone.
      const next = this.at(to)
      if (next.founded) this.assign(sessionId, true)
      else {
        next.goodbye(sessionId)
        this.lastIn(sessionId, to) // once is enough
      }
    } else if (from !== to && this.peek(to)?.has(sessionId)) this.lastIn(sessionId, to)
    this.tell()
  }

  assign(sessionId: string, on: boolean): void {
    const id = this.of(sessionId)
    const o = this.peek(id)
    o?.assign(sessionId, on)
    if (o?.has(sessionId)) this.lastIn(sessionId, id)
  }

  private lastIn(sessionId: string, id: string): void {
    if (this.index.last[sessionId] === id) return
    this.index.last[sessionId] = id
    this.write()
  }

  team(sessionId: string): Team | null {
    return this.for(sessionId)?.team(sessionId) ?? null
  }

  joined(sessionId: string): void {
    this.for(sessionId)?.joined(sessionId)
  }

  knows(sessionId: string, types: string[]): void {
    this.for(sessionId)?.knows(sessionId, types)
  }

  called(sessionId: string, type: string): string {
    return this.for(sessionId)?.called(sessionId, type) ?? type
  }

  hook(sessionId: string, id: string, input: any): Record<string, unknown> {
    return this.for(sessionId)?.hook(sessionId, id, input) ?? {}
  }

  compacted(sessionId: string): void {
    this.for(sessionId)?.compacted(sessionId)
  }

  run(sessionId: string, a: AgentRun, input?: any): void {
    this.for(sessionId)?.run(sessionId, a, input)
  }

  item(sessionId: string, item: TranscriptItem, agent?: string): void {
    this.for(sessionId)?.item(sessionId, item, agent)
  }

  usage(sessionId: string, messageId: string, u: any, agent?: string): void {
    this.for(sessionId)?.usage(sessionId, messageId, u, agent)
  }

  runtime(rt: SessionRuntime): void {
    const id = rt.sessionId
    const busy = ['starting', 'running', 'waiting'].includes(rt.status) || rt.backgroundTasks > 0
    if (busy && !this.bound.has(id)) this.bound.set(id, this.of(id))
    if (busy) this.busy.add(id)
    this.for(id)?.runtime(rt)
    if (busy === this.busy.has(id)) return
    this.busy.delete(id)
    this.bound.delete(id)
    this.tell()
  }

  stop(): void {
    for (const o of this.open.values()) o.stop()
  }
}

// All the studios, and which one a session belongs to. With "separate" every project has its own, and
// so has every session without one; with "shared" there's one for everything.
//
//   office.json, office/           the shared office: also the only one there was before 0.4.0
//   offices/<id>.json, <id>/       the others: p-<project>, s-<session>, and draft for the next session
//   offices/index.json             which sessions stay where, and the names for the list
//
// Changing the setting only changes where sessions go. No office is ever merged, moved or emptied.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { DRAFT, MAIN, MANAGER, OFFICE_ID, officeOf, type OfficeList, type OfficeMode } from '../shared/office'
import { folderKey, projectFinder } from '../shared/projects'
import type { Role as OutreachRole } from '../shared/outreach'
import type { AgentRun, SessionRuntime, TranscriptItem } from '../shared/types'
import type { AccountManager } from './accounts'
import { emit } from './events'
import { log } from './log'
import type { Network } from './network'
import { Office, type OfficePlace, type OfficeWorld } from './office'
import { exchange, keptAs, officesAside, retire, studiosAside, type Aside } from './officeFiles'
import { GUARDED, type Studio, type Team } from './officeTeam'
import { mentions, SHELLS, trace, type FileChange, type Where } from './officeTrace'
import { dataDir } from './paths'
import { listSessions, sessionFile } from './sessions'
import { BOARD_SERVER, isBoard, type BoardTools } from './board/tools'
import { SERVER, whenBroken, type OutreachAgents } from './outreach/agents'
import type { DutyWorld, Finished, Person } from './outreach/duty'
import { isOutside } from './outside'
import { guardStrangers, strangersIn } from './strangers'
import { store } from './store'

interface Index {
  version: 1
  /** Sessions that stay with an office whatever the setting says: the ones from before there was one. */
  homes: Record<string, string>
  /** The office whose team worked on a session last. */
  last: Record<string, string>
  names: Record<string, { name: string; founded: number; people: number }>
}

const LOOK_BACK_MS = 20_000

export class Offices implements Studio {
  private open = new Map<string, Office>()
  private index: Index = { version: 1, homes: {}, last: {}, names: {} }
  private dir = join(dataDir(), 'offices')
  /** Where each session that's working is, until it's through: nothing may change offices halfway. */
  private bound = new Map<string, string>()
  private busy = new Set<string>()
  private cwds = new Map<string, string>()
  private listed = ''
  /** The office on screen. */
  private watched = ''
  private world: OfficeWorld
  network?: Network
  /** A command of a session went on in the background. */
  onBackground?: () => void

  constructor(accounts: AccountManager, claudePath: () => string | null, private outreach: OutreachAgents, private board: BoardTools) {
    this.world = {
      outreach, board, projectOf: (sessionId) => projectFinder(store.data.projects)(store.data.sessionProjects[sessionId], this.cwdOf(sessionId)),
      accounts, claudePath, changed: () => this.tell(),
      sessionsOf: (id) => {
        const where = this.finder()
        return listSessions().filter((s) => (this.cwds.set(s.id, s.cwd), where(s.id, s.cwd) === id)).map((s) => s.id)
      },
      allSessions: () => listSessions().map((s) => s.id),
      cwdOf: (sessionId) => this.cwdOf(sessionId)
    }
    trace.heard = (list) => this.traced(list)
    setTimeout(() => void this.lookBack(), LOOK_BACK_MS).unref()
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
    // Those an older version put aside have no file, so nothing else would open them.
    const aside = this.withAside().filter((id) => !existsSync(this.place(id).file)).filter((id) => this.returns(id))
    if (known) {
      this.openAll()
      if (aside.length) this.tell()
      return
    }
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

  /** Pay and rent run in every studio while somebody works in it, whether anybody looks at it or not. */
  private openAll(): void {
    for (const id of Object.keys(this.index.names)) {
      try {
        this.peek(id)
      } catch (e) {
        log({ kind: 'warn', summary: `Couldn’t open the studio ${id}: ${(e as Error).message}` })
      }
    }
  }

  /** Files that commands changed, for every studio whose people it could have been. */
  private traced(list: FileChange[]): void {
    const by = new Map<Office, (FileChange & { people: { who: string; name: string }[] })[]>()
    for (const c of list) {
      const offices = c.who.map((d) => this.for(d.sessionId))
      const people = [...new Map(c.who.map((d, i) => offices[i]?.personOf(d) ?? { who: MANAGER, name: 'Claude' }).map((p) => [p.who, p])).values()]
      for (const o of new Set(offices)) if (o) { const own = by.get(o) ?? []; own.push({ ...c, people }); by.set(o, own) }
    }
    for (const [o, own] of by) o.traced(own)
  }

  /** Once for every studio, when the app has had time to start. */
  private async lookBack(): Promise<void> {
    for (const o of [...this.open.values()]) await o.lookBack(sessionFile).catch((e) => log({ kind: 'warn', summary: `Office: ${(e as Error).message}` }))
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

  /** Open an office whose file was put aside. Whatever is wrong with it, Switchboard has to start, this time and the next. */
  private returns(id: string): boolean {
    try {
      return !!this.at(id).founded
    } catch (e) {
      const { file } = this.place(id)
      log({ kind: 'warn', summary: `Couldn’t bring back the studio in ${file}: ${(e as Error).message}` })
      retire(file)
      if (existsSync(file)) renameSync(file, keptAs(file))
      return false
    }
  }

  private withAside(): string[] {
    return [...officesAside(dataDir()).filter((id) => id === 'office').map(() => MAIN), ...officesAside(this.dir).filter((id) => OFFICE_ID.test(id) && id !== MAIN)]
  }

  /**
   * Studios that were put aside while another one is open in their place. The user says which one stays.
   * `locked`: files that can't be opened right now. Nothing is asked about their offices until the next start.
   */
  choices(): { open: { id: string; now: Office['summary']; before: Aside; file: string }[]; locked: string[] } {
    const all = this.withAside().map((id) => ({ id, file: this.place(id).file, ...studiosAside(this.place(id).file) }))
    return {
      open: all.filter((x) => !x.locked.length && x.studios.length).flatMap(({ id, file, studios }) => {
        const now = this.at(id).summary
        return now.founded ? studios.filter((s) => s.studio.founded !== now.founded).map((before) => ({ id, now, before, file })) : []
      }),
      locked: all.flatMap((x) => x.locked)
    }
  }

  /** The answer about the studio put aside that was founded then. The other one is kept as a file and not asked about again. Says where that file is. */
  choose(id: string, founded: number, back: boolean): string {
    const { file } = this.place(id)
    if (!back) {
      retire(file, founded)
      return dirname(file)
    }
    const { studios, locked } = studiosAside(file)
    const before = studios.find((s) => s.studio.founded === founded)
    const o = this.at(id)
    const now = o.founded
    if (!before || locked.length) throw new Error('Its file can’t be read right now. Start Switchboard again to try once more.')
    if (o.summary.working || [...this.bound.values()].includes(id)) throw new Error('Someone is still working in this studio. Start Switchboard again when they’re done, and it asks once more.')
    o.leave()
    this.open.delete(id)
    try {
      const kept = exchange(file, before)
      retire(file, now)
      return kept
    } finally {
      const is = this.at(id)
      if (this.watched === id) is.watch(true)
      emit({ type: 'office', office: id, state: is.state() })
      emit({ type: 'officeLive', office: id, live: is.liveNow() })
      this.tell()
    }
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

  /** Sessions that work on something from outside have none: what's said there reaches nobody else. */
  private for(sessionId: string): Office | null {
    if (isOutside(sessionId, this.cwdOf(sessionId))) return null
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

  seasonChanged(): void {
    for (const o of this.open.values()) o.seasonChanged()
  }

  /** The office on screen; '' for none. */
  watch(id: string, on: boolean): void {
    this.watched = on ? id : ''
    if (on) this.at(id).watch(true)
    for (const [k, o] of this.open) if (k !== id || !on) o.watch(false)
  }

  /* ---------- For the session runner ---------- */

  bind(sessionId: string, cwd: string, isNew: boolean): void {
    this.cwds.set(sessionId, cwd)
    if (isOutside(sessionId, cwd)) return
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
    if (isOutside(sessionId, this.cwdOf(sessionId))) return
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
    return this.for(sessionId)?.team(sessionId) ?? (strangersIn(sessionId).length ? GUARDED : null)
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
    const o = this.for(sessionId)
    // Without an office nobody can say who's asking.
    let answer: Record<string, unknown>
    try {
      answer = o?.hook(sessionId, id, input) ?? guardStrangers(sessionId, id, input) ?? whenBroken(id, input)
    } catch (e) {
      log({ kind: 'warn', sessionId, summary: `Office: ${(e as Error).message}` })
      answer = whenBroken(id, input)
    }
    // The studio's rule for the network counts in every mode, and also when the office above went wrong.
    if (id === 'before' && (answer.hookSpecificOutput as any)?.permissionDecision !== 'deny') {
      const why = this.network?.refuse(sessionId, input)
      if (why) answer = { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: why } }
      // The board is kept here in any case. What this person may not do is publish.
      else if (isBoard(String(input?.tool_name))) {
        const quiet = this.network?.refuse(sessionId, { ...input, tool_name: `mcp__${SERVER}__post`, tool_input: {} })
        if (quiet) this.board.quiet(input.tool_use_id, quiet)
      }
    }
    if ((answer.hookSpecificOutput as any)?.permissionDecision === 'deny' && input?.tool_use_id) o?.hold(sessionId, String(input.tool_use_id))
    return answer
  }

  before(sessionId: string, id: string, input: any): Promise<void> | null {
    if (id !== 'before' || !SHELLS.has(String(input?.tool_name)) || !input.tool_use_id || !this.for(sessionId)?.has(sessionId)) return null
    const command = String(input.tool_input?.command ?? '')
    return trace.before(String(input.tool_use_id), this.where(sessionId, String(input.cwd ?? ''), command), command)
  }

  /** Where a call works: its session's folder, and those of other sessions that it's in or names. */
  private where(sessionId: string, cwd: string, command: string): Where {
    const home = this.cwdOf(sessionId)
    const inside = (folder: string, path: string) => `${folderKey(path)}/`.startsWith(`${folderKey(folder)}/`)
    // An agent with a git worktree of its own works in there.
    const own = /^.*[\\/]\.claude[\\/]worktrees[\\/][^\\/]+/.exec(cwd)?.[0]
    const folder = own && inside(home, own) ? own : home
    const others = home ? [...new Set(this.cwds.values())].filter((f) => f && !inside(home, f) && !inside(f, home) && ((cwd && inside(f, cwd)) || mentions(command, f))) : []
    return { cwd: cwd || folder, folders: [folder, ...others.slice(0, 3)].filter(Boolean) }
  }

  /** The studio whose people work in a session. Null when they don't. */
  studioOf(sessionId: string): string | null {
    return this.for(sessionId)?.has(sessionId) ? this.of(sessionId) : null
  }

  /** Who makes a call in there. */
  whoIs(sessionId: string, input: any): string | null {
    return input?.agent_id ? this.for(sessionId)?.whoIs(sessionId, input)?.id ?? null : MANAGER
  }

  command(id: string, sessionId: string, on: boolean): void {
    if (on) this.onBackground?.()
    trace.background(id, on, sessionId, id.startsWith('own-') ? this.cwdOf(sessionId) : '')
  }

  gone(sessionId: string): void {
    trace.gone(sessionId)
  }

  broken = whenBroken

  tools(sessionId: string, server: string, message: any): Promise<Record<string, unknown>> | null {
    return server === SERVER ? this.outreach.answer(sessionId, message) : server === BOARD_SERVER ? this.board.answer(sessionId, message) : null
  }

  /** The office a project's new sessions go to. */
  ofProject(projectId: string): string {
    return officeOf({ mode: this.mode, homes: this.index.homes }, null, projectId)
  }

  /** Whether somebody for this works in a project's office. */
  staffed(projectId: string, role: OutreachRole): boolean {
    return !!this.peek(officeOf({ mode: this.mode, homes: this.index.homes }, null, projectId))?.outreach.includes(role)
  }

  person(projectId: string, role: OutreachRole, not: string[]): Person | 'busy' | null {
    return this.peek(officeOf({ mode: this.mode, homes: this.index.homes }, null, projectId))?.person(role, not) ?? null
  }

  /** What their agent is called. */
  agentOf(projectId: string, worker: string): string | null {
    return this.peek(officeOf({ mode: this.mode, homes: this.index.homes }, null, projectId))?.agentOf(worker) ?? null
  }

  finished(projectId: string, since: number): Finished[] {
    const jobs = this.peek(officeOf({ mode: this.mode, homes: this.index.homes }, null, projectId))?.finished(since) ?? []
    return jobs.filter((j) => this.world.projectOf(j.sessionId)?.id === projectId).map((j) => ({ who: j.who, title: j.title, at: j.endedAt!, report: j.report, files: j.files.map((f) => f.path) }))
  }

  outcome(sessionId: string): ReturnType<DutyWorld['outcome']> {
    const office = this.for(sessionId)
    const j = office?.outreachJob(sessionId)
    return j ? { status: j.status, result: j.report, cut: office!.ranOut(sessionId) } : null
  }

  allowed(sessionId: string, toolUseId: string): void {
    trace.allowed(toolUseId)
    this.for(sessionId)?.allowed(sessionId, toolUseId)
  }

  compacted(sessionId: string): void {
    this.for(sessionId)?.compacted(sessionId)
  }

  run(sessionId: string, a: AgentRun, input?: any): void {
    this.for(sessionId)?.run(sessionId, a, input)
  }

  item(sessionId: string, item: TranscriptItem, agent?: string): void {
    const office = this.for(sessionId)
    // Whoever's call it is: it could change the same files as somebody else's.
    for (const b of item.blocks) {
      const doer = { sessionId, agent: agent ?? null }
      if (b.kind === 'tool_use') trace.begin(b.id, doer, this.where(sessionId, '', SHELLS.has(b.name) ? String((b.input as any)?.command ?? '') : ''), b.name, b.input, !!office?.founded)
      else if (b.kind === 'tool_result') {
        const path = trace.end(b.toolUseId, b.isError)
        if (path) office?.edited(doer, path)
      }
    }
    office?.item(sessionId, item, agent)
  }

  usage(sessionId: string, messageId: string, u: any, agent?: string): void {
    this.for(sessionId)?.usage(sessionId, messageId, u, agent)
  }

  runtime(rt: SessionRuntime): void {
    const id = rt.sessionId
    for (const p of rt.pending) if (p.toolUseId) trace.hold(p.toolUseId)
    if (rt.outside) return
    const busy = ['starting', 'running', 'waiting'].includes(rt.status) || rt.backgroundTasks > 0
    if (busy && !this.bound.has(id)) this.bound.set(id, this.of(id))
    if (busy) this.busy.add(id)
    const mine = this.for(id)
    mine?.runtime(rt)
    // It may have waited in another studio before.
    for (const o of this.open.values()) if (o !== mine) o.paidFor(id, null)
    if (busy === this.busy.has(id)) return
    this.busy.delete(id)
    this.bound.delete(id)
    this.tell()
  }

  /** Its first message may be the one that waits: then only the message knows the folder. */
  queued(sessionId: string, cwd: string | null): void {
    const mine = cwd === null || isOutside(sessionId, cwd) ? null : this.peek(this.bound.get(sessionId) ?? this.finder()(sessionId, cwd))
    for (const o of this.open.values()) o.queued(sessionId, o === mine)
  }

  stop(): void {
    for (const o of this.open.values()) o.stop()
  }
}

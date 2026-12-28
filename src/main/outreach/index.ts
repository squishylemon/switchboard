// The outreach of all projects, and the one switch that stops everything. Each project has its own
// accounts, so nothing can go out on another project's.
//
//   outreach/<project>.bin   everything of one project, encrypted (see vault.ts)
//   outreach/all.bin         whether the user stopped everything
import { clipboard, shell } from 'electron'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { CHANNELS } from '../../shared/channels'
import type { DraftInput, Item, OutreachState, ReportInput, Role } from '../../shared/outreach'
import type { SessionRuntime } from '../../shared/types'
import { emit } from '../events'
import { log } from '../log'
import { dataDir } from '../paths'
import { store } from '../store'
import { madeDir, type VideoShelf } from '../video/shelf'
import { ProjectOutreach } from './project'
import type { DutyWorld } from './duty'
import { forget, lock, noVault, unlock } from './vault'
import type { Sessions } from './work'

export interface OutreachOptions {
  /** For the work on reports. */
  sessions?: Sessions
  /** For what Marketing and Support begin by themselves. */
  duty?: DutyWorld
  open?(url: string): unknown
  copy?(text: string): void
  /** Leads requests somewhere else. Only for tests: nothing in the app sets it. */
  to?(url: string): string
}

export class Outreach {
  private open = new Map<string, ProjectOutreach>()
  private dir = join(dataDir(), 'outreach')
  /** Until it's known, nothing goes out. */
  private stopped = true
  private timer: NodeJS.Timeout | null = null
  private ticking = false
  /** One write of the switch at a time. */
  private writing: Promise<unknown> = Promise.resolve()
  private wanted: { on: boolean } | null = null
  /** Where the Marketer's videos are made and kept. */
  videos: VideoShelf | null = null

  constructor(private options: OutreachOptions = {}) {}

  private file(id: string): string {
    return join(this.dir, `${id}.bin`)
  }

  /** The outreach of a project. */
  at(id: string): ProjectOutreach {
    const project = () => store.data.projects.find((p) => p.id === id)
    // The id becomes a file name, so it has to be a project's.
    if (typeof id !== 'string' || !/^[\w-]+$/.test(id) || !project()) throw new Error('That project no longer exists.')
    let o = this.open.get(id)
    if (!o) {
      o = new ProjectOutreach(id, {
        project: () => ({ name: project()?.name ?? '', folders: project()?.folders ?? [] }),
        file: this.file(id),
        videos: madeDir(id),
        open: this.options.open ?? ((url) => shell.openExternal(url)),
        copy: this.options.copy ?? ((text) => clipboard.writeText(text)),
        emit: (state) => emit({ type: 'outreach', state }),
        log: (kind, summary) => log({ kind, summary }),
        stopped: () => this.stopped,
        usedBy: async (channel, only) => {
          for (const p of store.data.projects) if (p.id !== id && (await this.at(p.id).uses(channel, only))) return p.name
          return null
        },
        begin: () => this.begin(),
        sessions: this.options.sessions,
        duty: this.options.duty,
        taken: () => [...this.open.values()].flatMap((p) => p.duty.workers()),
        windowShot: (paths) => this.videos?.fromWindow(id, paths) ?? false,
        to: this.options.to
      })
      this.open.set(id, o)
    }
    return o
  }

  /** Open the page of a channel where the user posts without a draft: ones that have only a checklist. */
  async page(channel: string): Promise<void> {
    const url = CHANNELS[channel]?.submitUrl
    if (!url || url.includes('{')) throw new Error('There’s no page to open.')
    await (this.options.open ?? shell.openExternal)(url)
  }

  /** Once the app is ready. */
  async start(): Promise<void> {
    try {
      const kept = (await noVault()) ? { stopped: false } : await unlock<{ stopped: boolean }>(this.file('all'))
      // It's written before the first project's. So when only it is gone, nobody can say what it said.
      const lost = !kept && existsSync(this.dir) && readdirSync(this.dir).some((f) => f.endsWith('.bin'))
      this.stopped = kept ? kept.stopped !== false : lost
      if (lost) log({ kind: 'warn', summary: 'Outreach: the file that says whether you stopped everything is gone, so nothing goes out until you let it go on.' })
    } catch {
      log({ kind: 'warn', summary: 'Outreach: it can’t be read whether you stopped everything, so nothing goes out until you let it go on.' })
    }
    for (const p of store.data.projects) if (existsSync(this.file(p.id))) void this.at(p.id).lookBack().catch(() => {})
    for (const o of this.open.values()) o.stopChanged()
    this.timer = setInterval(() => void this.tick(), 60_000)
    void this.tick()
  }

  private async tick(): Promise<void> {
    if (this.ticking) return
    this.ticking = true
    try {
      // A project without a file has no accounts.
      for (const p of store.data.projects) {
        if (existsSync(this.file(p.id))) await this.at(p.id).tick().catch((e) => log({ kind: 'error', summary: `Outreach: ${(e as Error).message}` }))
      }
    } finally {
      this.ticking = false
    }
  }

  /** The switch: nothing more goes out, in any project, until it's turned off. */
  async stop(on: boolean): Promise<void> {
    // Stopping counts right away. Going on only counts once it's saved, and when nobody stopped it since.
    const want = (this.wanted = { on })
    if (on) this.stopped = true
    try {
      await this.write(on)
      if (this.wanted === want) this.stopped = on
    } finally {
      for (const o of this.open.values()) o.stopChanged()
    }
  }

  private write(stopped: boolean): Promise<void> {
    const now = this.writing.then(() => lock(this.file('all'), { stopped }))
    this.writing = now.catch(() => {})
    return now
  }

  /** The first file of a project is about to be written: from now on, a missing switch means something. */
  private async begin(): Promise<void> {
    await this.writing
    if (!existsSync(this.file('all'))) await this.write(this.stopped)
  }

  /** The project was removed: end its sign-ins and delete everything of it. */
  async removed(id: string): Promise<void> {
    if (!/^[\w-]+$/.test(id) || store.data.projects.some((p) => p.id === id)) return
    await this.open.get(id)?.close().catch(() => {})
    this.open.delete(id)
    forget(this.file(id))
  }

  /* ---------- For the agents of Marketing and Support ---------- */

  // Everything an agent can do is here. None of it approves, connects, changes a mode or shows a key.
  // Whoever builds tools on it says which project, role and worker it is; the agent doesn't.

  /** What came in, newest first. The texts are somebody else's words, in their box. */
  async incoming(project: string): Promise<Item[]> {
    return (await this.at(project).state()).items
  }

  propose(project: string, role: Role, by: string, input: Omit<DraftInput, 'role'>, shown = ''): ReturnType<ProjectOutreach['propose']> {
    return this.at(project).propose(by, { ...input, role }, shown)
  }

  /** One post for many channels, by the Marketer. */
  proposeGroup(project: string, by: string, input: Parameters<ProjectOutreach['proposeGroup']>[1]): ReturnType<ProjectOutreach['proposeGroup']> {
    return this.at(project).proposeGroup(by, input)
  }

  /** Write a report about a problem. It waits for the user, unless they agreed to automatic ones. */
  report(project: string, by: string, input: ReportInput): ReturnType<ProjectOutreach['report']> {
    return this.at(project).report(by, input)
  }

  state(project: string): Promise<OutreachState> {
    return this.at(project).state()
  }

  /** Why a folder or file in the copies for reports had better not be opened, or null. */
  async shut(path: string): Promise<string | null> {
    for (const p of store.data.projects) {
      if (!existsSync(this.file(p.id))) continue
      const why = await this.at(p.id).shut(path).catch(() => undefined)
      if (why !== undefined) return why
    }
    return 'This is in a copy of a project that Claude works in for a stranger’s report. Only the copy’s own folder can be opened, and only while the report is there.'
  }

  /** Something changed in a session that works on something from outside. */
  session(rt: SessionRuntime): void {
    for (const o of this.open.values()) if (o.session(rt)) return
  }

  /** The same for a session of Marketing or Support that began by itself. */
  own(sessionId: string): void {
    for (const o of this.open.values()) if (o.duty.follow(sessionId)) return
  }

  /** The files in the drafts of every project, whatever became of them. Null when one of the projects can't be read. */
  async needed(): Promise<Set<string> | null> {
    const files = new Set<string>()
    for (const p of store.data.projects) {
      if (!existsSync(this.file(p.id))) continue
      const { blocked, drafts } = await this.at(p.id).state()
      if (blocked) return null
      for (const d of drafts) for (const f of d.files) files.add(f.path)
    }
    return files
  }

  /** Before Switchboard ends. What's going out right now is "sending" on the disk already. */
  end(): void {
    if (this.timer) clearInterval(this.timer)
    this.stopped = true
  }
}

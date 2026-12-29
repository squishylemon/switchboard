// The boards of all projects.
//
//   outreach/<project>.board        encrypted, like the project's channels: whether it goes to GitHub is in
//                                   it, and an agent that can write files must not be able to say so
//   outreach/<project>.board.json   the same where this computer has no safe place for keys. No account can
//                                   be connected there, so such a board never leaves it.
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import type { BoardMode, BoardState } from '../../shared/board'
import { AI_NOTE_FULL } from '../../shared/outreach'
import { emit } from '../events'
import { log } from '../log'
import { git } from '../officeRepo'
import type { Outreach } from '../outreach'
import { forget, lock, noVault, unlock } from '../outreach/vault'
import { dataDir } from '../paths'
import { listSessions } from '../sessions'
import { store } from '../store'
import { Board, type SavedBoard } from './board'

export interface BoardsWorld {
  outreach: Outreach
  /** Why the studio of a project may not publish anything, by its rule for the network. */
  shut(project: string): string | null
}

export class Boards {
  private open = new Map<string, Board>()
  private timer: NodeJS.Timeout | null = null

  constructor(private world: BoardsWorld) {}

  private file(id: string): string {
    return join(dataDir(), 'outreach', `${id}.board`)
  }

  at(id: string): Board {
    // The id becomes a file name, so it has to be a project's.
    const project = () => store.data.projects.find((p) => p.id === id)
    if (typeof id !== 'string' || !/^[\w-]+$/.test(id) || !project()) throw new Error('That project no longer exists.')
    let b = this.open.get(id)
    if (b) return b
    const file = this.file(id), plain = `${file}.json`
    const out = () => this.world.outreach.at(id)
    b = new Board(id, {
      load: async () => {
        const saved = (await noVault()) ? null : await unlock<SavedBoard>(file)
        if (saved) return saved
        if (existsSync(file)) throw new Error('It can’t be read.')
        // Anybody can write into this one, so it can't say that something goes out.
        const open = existsSync(plain) ? (JSON.parse(readFileSync(plain, 'utf8')) as SavedBoard) : null
        return open && { ...open, mode: open.mode === 'off' ? 'off' : 'here', agreed: null }
      },
      save: async (data) => {
        if (!store.data.projects.some((p) => p.id === id)) return
        if (!(await noVault())) {
          await lock(file, data)
          return rmSync(plain, { force: true })
        }
        mkdirSync(dirname(plain), { recursive: true })
        writeFileSync(`${plain}.tmp`, JSON.stringify(data), { mode: 0o600 })
        renameSync(`${plain}.tmp`, plain)
      },
      github: () => out().github(),
      ask: (path, o) => out().askGithub(path, o),
      known: async (repo) => {
        const all = await Promise.all(store.data.projects.map((p) => this.world.outreach.at(p.id).inside()))
        const accounts = store.data.accounts.flatMap((a) => [a.label, a.organization, a.email]).filter((x): x is string => !!x)
        return {
          folders: [homedir(), dataDir(), ...store.data.projects.flatMap((p) => p.folders)], accounts, sessions: listSessions().map((s) => s.title),
          repos: all.flatMap((x) => x.repos).filter((r) => r.toLowerCase() !== repo?.toLowerCase()), secrets: all.flatMap((x) => x.secrets)
        }
      },
      shut: () => (out().isStopped() ? 'You stopped everything under “Marketing & support”, so nothing goes to GitHub until you let it go on.' : this.world.shut(id)),
      commit: async (hash) => {
        const folders = project()?.folders ?? []
        for (const f of folders) {
          const all = (await git(f, folders, ['rev-parse', '--verify', '-q', `${hash}^{commit}`]))?.trim()
          if (all && /^[\da-f]{40,64}$/.test(all)) return all
        }
        return null
      },
      emit: (state: BoardState) => emit({ type: 'board', state }),
      log: (kind, summary) => log({ kind, summary }),
      note: AI_NOTE_FULL,
      wait: (ms) => new Promise((done) => setTimeout(done, ms))
    })
    this.open.set(id, b)
    return b
  }

  /** Whether Claude keeps one for a project. */
  mode(id: string): BoardMode {
    return this.open.get(id)?.mode ?? 'off'
  }

  /** Once the app is ready. */
  async start(): Promise<void> {
    await this.tick()
    this.timer = setInterval(() => void this.tick(), 60_000)
  }

  /** Something that keeps them from sending may have changed. */
  wake(): void {
    for (const b of this.open.values()) void b.tick().catch(() => {})
  }

  private async tick(): Promise<void> {
    for (const p of store.data.projects) if (existsSync(this.file(p.id)) || existsSync(`${this.file(p.id)}.json`)) await this.at(p.id).tick().catch((e) => log({ kind: 'warn', summary: `Board: ${(e as Error).message}` }))
  }

  /** The project was removed. What's on GitHub stays there. */
  async removed(id: string): Promise<void> {
    if (!/^[\w-]+$/.test(id) || store.data.projects.some((p) => p.id === id)) return
    const b = this.open.get(id)
    this.open.delete(id)
    await b?.close().catch(() => {})
    forget(this.file(id))
    rmSync(`${this.file(id)}.json`, { force: true })
  }

  end(): void {
    if (this.timer) clearInterval(this.timer)
  }
}

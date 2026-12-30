import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Account, AccountUsage, DayStats, PermissionMode, Project, Settings } from '../shared/types'
import { AS_COMPUTER, cleanFormats } from '../shared/format'
import { dataDir, defaultSharedDir } from './paths'
import { cleanSettings } from './settings'
import { homedir } from 'node:os'
import type { Waiting } from './continuing'
import type { FolderRecord } from './folderPrograms'
import type { OwnWork } from './ownWork'
import type { StoredQueue } from './queue'
import type { Resetting } from './accounts'
import { tokens } from './tokens'

interface Persisted {
  version: 1
  settings: Settings
  accounts: Account[]
  /** Sticky session → account assignment. */
  sessionAccounts: Record<string, string>
  projects: Project[]
  /** Sessions put in a project by hand: session → project ('' = kept out of every project). */
  sessionProjects: Record<string, string>
  /** Agents that read what strangers wrote: session → their ids (see strangers.ts). */
  strangers: Record<string, string[]>
  /** Sessions that work on something from outside: session → its folder (see outside.ts). */
  outside: Record<string, string>
  /** The permission mode each session was in last, for when it's opened again. */
  modes: Record<string, PermissionMode>
  /** Sessions Switchboard started by itself, until the user writes in them (see ownWork.ts). */
  ownWork: Record<string, OwnWork>
  /** Whether what a folder brings along may run (see trust.ts). Missing until the first look after 0.4.4. */
  folders?: Record<string, FolderRecord>
  usage: Record<string, AccountUsage>
  /** Accounts with a free reset under way: accountId → what is known of it. Nobody can start a second one meanwhile. */
  resetting: Record<string, Resetting>
  /** Sessions that wait for a usage limit to reset. */
  continuing: Record<string, Waiting>
  /** Messages that wait for their turn, by session (see queue.ts). */
  queues: Record<string, StoredQueue>
  /** accountId → YYYY-MM-DD → stats */
  stats: Record<string, Record<string, DayStats>>
  rr: number
  /** Words in the spelling dictionary: added by the user, or a name that Switchboard put there. */
  spellWords: Record<string, 'user' | 'name'>
  /** The version of Switchboard that ran last. Missing in what 0.2.1 and older saved. */
  lastVersion?: string
  /** The update that was started last, to notice when it didn't install. */
  updateTried?: { version: string; at: number }
  /** Window chrome colours from the last theme, so the next launch opens in the right colours. */
  ui: { background: string; titleBar: { color: string; symbolColor: string } }
}

export const defaults = (): Persisted => ({
  version: 1,
  settings: {
    claudePath: '',
    sharedDir: defaultSharedDir(),
    strategy: 'session-least-used',
    autoFailover: true,
    keepAgents: true,
    autoContinue: true,
    defaultModel: 'default',
    defaultEffort: 'default',
    defaultPermissionMode: 'default',
    autoAllow: { edits: false, reads: false, commands: false, web: false, mcp: false, other: false },
    allowRules: [],
    denyRules: [],
    notifyOnPermission: true,
    usagePollMinutes: 5,
    lastCwd: homedir(),
    theme: 'builtin:dark',
    themeLight: 'builtin:light',
    themeDark: 'builtin:dark',
    voice: { speakReplies: false, voiceName: '', rate: 1 },
    keepAwake: true,
    keepAwakeWaiting: false,
    updateChannel: 'stable',
    autoUpdate: true,
    autoUpdateClaude: true,
    officeMode: 'separate',
    officeSeason: 'auto',
    officeSnow: true,
    spellCheck: true,
    spellLanguage: '',
    formats: AS_COMPUTER
  },
  accounts: [],
  sessionAccounts: {},
  projects: [],
  sessionProjects: {},
  strangers: {},
  outside: {},
  modes: {},
  ownWork: {},
  usage: {},
  resetting: {},
  continuing: {},
  queues: {},
  stats: {},
  rr: 0,
  spellWords: {},
  ui: { background: '#181818', titleBar: { color: '#181818', symbolColor: '#e8e8e8' } }
})

class Store {
  data: Persisted
  /** Switchboard hasn't run with this data folder before. */
  readonly isNew: boolean
  private file: string
  private timer: NodeJS.Timeout | null = null

  constructor() {
    const dir = dataDir()
    mkdirSync(dir, { recursive: true })
    this.file = join(dir, 'state.json')
    this.data = defaults()
    this.isNew = !existsSync(this.file)
    // The copy from the last good start is for when the file got damaged.
    const copy = join(dir, 'state-last.json')
    for (const file of this.isNew ? [] : [this.file, copy]) {
      try {
        const loaded = JSON.parse(readFileSync(file, 'utf8')) as Partial<Persisted>
        const d = defaults()
        this.data = {
          ...d,
          ...loaded,
          settings: {
            ...d.settings,
            ...(loaded.settings || {}),
            ...cleanSettings(loaded.settings, d.settings),
            autoAllow: { ...d.settings.autoAllow, ...(loaded.settings?.autoAllow || {}) },
            voice: { ...d.settings.voice, ...(loaded.settings?.voice || {}) },
            formats: cleanFormats(loaded.settings?.formats)
          },
          ui: { ...d.ui, ...(loaded.ui || {}) }
        } as Persisted
        if (file === this.file) this.keep(file, copy)
        // Those may have gone on since the copy was made, or been called off.
        else {
          this.data.continuing = {}
          for (const q of Object.values(this.data.queues)) for (const m of q.messages) m.held ??= 'unsure'
        }
        break
      } catch (e) {
        console.error(`${file} unreadable`, e)
        if (file === this.file) this.keep(file, `${file}.broken-${Date.now()}`)
      }
    }
  }

  private keep(file: string, to: string): void {
    try {
      copyFileSync(file, to)
    } catch (e) {
      console.error(`couldn't copy ${file}`, e)
    }
  }

  save(within = 300): void {
    if (this.timer) return
    this.timer = setTimeout(() => {
      this.timer = null
      this.flush()
    }, within)
  }

  flush(): void {
    const tmp = this.file + '.tmp'
    // On Windows, a virus scanner or a backup can hold the file for a moment.
    for (let left = 5; ; left--) {
      try {
        writeFileSync(tmp, JSON.stringify(this.data, null, 2))
        return renameSync(tmp, this.file)
      } catch (e) {
        if (!left) {
          console.error('state.json couldn’t be saved, trying again soon', e)
          return this.save(5000)
        }
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20)
      }
    }
  }

  addStats(accountId: string, delta: Partial<DayStats>): void {
    const day = new Date().toISOString().slice(0, 10)
    const byDay = (this.data.stats[accountId] ||= {})
    tokens.add(accountId, delta, byDay)
    const s = (byDay[day] ||= { turns: 0, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, estCostUsd: 0 })
    for (const [k, v] of Object.entries(delta) as [keyof DayStats, number][]) s[k] += v || 0
    // keep ~90 days
    const days = Object.keys(byDay).sort()
    while (days.length > 90) delete byDay[days.shift()!]
    this.save()
  }
}

export const store = new Store()

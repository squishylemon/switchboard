import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Account, AccountUsage, DayStats, Project, Settings } from '../shared/types'
import { dataDir, defaultSharedDir } from './paths'
import { homedir } from 'node:os'

interface Persisted {
  version: 1
  settings: Settings
  accounts: Account[]
  /** Sticky session → account assignment. */
  sessionAccounts: Record<string, string>
  projects: Project[]
  /** Sessions put in a project by hand: session → project ('' = kept out of every project). */
  sessionProjects: Record<string, string>
  usage: Record<string, AccountUsage>
  /** accountId → YYYY-MM-DD → stats */
  stats: Record<string, Record<string, DayStats>>
  rr: number
  /** The version of Switchboard that ran last. Missing in what 0.2.1 and older saved. */
  lastVersion?: string
  /** The update that was started last, to notice when it didn't install. */
  updateTried?: { version: string; at: number }
  /** Window chrome colours from the last theme, so the next launch opens in the right colours. */
  ui: { background: string; titleBar: { color: string; symbolColor: string } }
}

const defaults = (): Persisted => ({
  version: 1,
  settings: {
    claudePath: '',
    sharedDir: defaultSharedDir(),
    strategy: 'session-least-used',
    autoFailover: true,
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
    updateChannel: 'stable',
    autoUpdate: true,
    autoUpdateClaude: true
  },
  accounts: [],
  sessionAccounts: {},
  projects: [],
  sessionProjects: {},
  usage: {},
  stats: {},
  rr: 0,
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
    if (!this.isNew) {
      try {
        const loaded = JSON.parse(readFileSync(this.file, 'utf8')) as Partial<Persisted>
        const d = defaults()
        this.data = {
          ...d,
          ...loaded,
          settings: {
            ...d.settings,
            ...(loaded.settings || {}),
            autoAllow: { ...d.settings.autoAllow, ...(loaded.settings?.autoAllow || {}) },
            voice: { ...d.settings.voice, ...(loaded.settings?.voice || {}) }
          },
          ui: { ...d.ui, ...(loaded.ui || {}) }
        } as Persisted
      } catch (e) {
        console.error('state.json unreadable, starting fresh', e)
      }
    }
  }

  save(): void {
    if (this.timer) return
    this.timer = setTimeout(() => {
      this.timer = null
      this.flush()
    }, 300)
  }

  flush(): void {
    const tmp = this.file + '.tmp'
    writeFileSync(tmp, JSON.stringify(this.data, null, 2))
    renameSync(tmp, this.file)
  }

  addStats(accountId: string, delta: Partial<DayStats>): void {
    const day = new Date().toISOString().slice(0, 10)
    const byDay = (this.data.stats[accountId] ||= {})
    const s = (byDay[day] ||= { turns: 0, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, estCostUsd: 0 })
    for (const [k, v] of Object.entries(delta) as [keyof DayStats, number][]) s[k] += v || 0
    // keep ~90 days
    const days = Object.keys(byDay).sort()
    while (days.length > 90) delete byDay[days.shift()!]
    this.save()
  }
}

export const store = new Store()

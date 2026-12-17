import { create } from 'zustand'
import type {
  AccountView, AppInfo, Effort, InstallState, LogEntry, MainEvent, ModelOption, PermissionMode, SessionRuntime, SessionSummary, Settings, TranscriptItem
} from '../../shared/types'
import { DEFAULT_MODELS } from '../../shared/types'
import { api } from './api'

export interface ComposerPrefs {
  model: string
  effort: Effort
  permissionMode: PermissionMode
  /** null = automatic (balanced) */
  accountId: string | null
}

export type SettingsTab = 'accounts' | 'usage' | 'permissions' | 'general'

interface State {
  ready: boolean
  info: AppInfo | null
  install: InstallState | null
  settings: Settings | null
  accounts: AccountView[]
  sessions: SessionSummary[]
  models: ModelOption[]
  /** null = composing a new session */
  activeId: string | null
  draftCwd: string
  transcripts: Record<string, TranscriptItem[]>
  loading: Record<string, boolean>
  runtimes: Record<string, SessionRuntime>
  logs: LogEntry[]
  prefs: Record<string, ComposerPrefs>
  settingsOpen: boolean
  settingsTab: SettingsTab
  logOpen: boolean
  toast: { text: string; level: 'error' | 'info' } | null

  init(): Promise<void>
  openSession(id: string | null): Promise<void>
  setDraftCwd(cwd: string): void
  prefsFor(key: string): ComposerPrefs
  setPrefs(key: string, patch: Partial<ComposerPrefs>): void
  send(text: string): Promise<void>
  openSettings(tab?: SettingsTab): void
  closeSettings(): void
  toggleLog(): void
  showToast(text: string, level?: 'error' | 'info'): void
}

const MAX_LOGS = 2000

export const useApp = create<State>((set, get) => ({
  ready: false,
  info: null,
  install: null,
  settings: null,
  accounts: [],
  sessions: [],
  models: DEFAULT_MODELS,
  activeId: null,
  draftCwd: '',
  transcripts: {},
  loading: {},
  runtimes: {},
  logs: [],
  prefs: {},
  settingsOpen: false,
  settingsTab: 'accounts',
  logOpen: true,
  toast: null,

  async init() {
    api.onEvent((ev: MainEvent) => handleEvent(ev))
    const [info, install, settings, accounts, sessions, models, runtimes, logs] = await Promise.all([
      api.info(), api.installState(), api.settings(), api.accounts(), api.sessions(), api.models(), api.runtimes(), api.logs()
    ])
    const rt: Record<string, SessionRuntime> = {}
    for (const r of runtimes) rt[r.sessionId] = r
    set({ info, install, settings, accounts, sessions, models, runtimes: rt, logs: logs.slice(-MAX_LOGS), draftCwd: settings.lastCwd, ready: true })
    // First run: get the CLI installed before anything else, then add accounts.
    if (info.claudePath && !accounts.length) set({ settingsOpen: true, settingsTab: 'accounts' })
  },

  async openSession(id) {
    set({ activeId: id })
    if (!id || get().transcripts[id] || get().loading[id]) return
    set((s) => ({ loading: { ...s.loading, [id]: true } }))
    try {
      const items = await api.load(id)
      set((s) => ({ transcripts: { ...s.transcripts, [id]: items } }))
    } catch (e) {
      get().showToast((e as Error).message)
    } finally {
      set((s) => ({ loading: { ...s.loading, [id]: false } }))
    }
  },

  setDraftCwd(cwd) {
    set({ draftCwd: cwd })
  },

  prefsFor(key) {
    const p = get().prefs[key]
    if (p) return p
    const st = get().settings
    return {
      model: st?.defaultModel ?? 'default',
      effort: st?.defaultEffort ?? 'default',
      permissionMode: st?.defaultPermissionMode ?? 'default',
      accountId: null
    }
  },

  setPrefs(key, patch) {
    set((s) => ({ prefs: { ...s.prefs, [key]: { ...s.prefsFor(key), ...patch } } }))
  },

  async send(text) {
    const s = get()
    const id = s.activeId
    const key = id ?? '__new'
    const prefs = s.prefsFor(key)
    const cwd = id ? s.sessions.find((x) => x.id === id)?.cwd || s.draftCwd : s.draftCwd
    try {
      const sessionId = await api.send({ sessionId: id, cwd, text, ...prefs })
      if (!id) {
        set((st) => ({
          activeId: sessionId,
          transcripts: { ...st.transcripts, [sessionId]: st.transcripts[sessionId] ?? [] },
          prefs: { ...st.prefs, [sessionId]: prefs },
          sessions: st.sessions.some((x) => x.id === sessionId)
            ? st.sessions
            : [{ id: sessionId, cwd, title: text.split('\n')[0].slice(0, 90), updatedAt: Date.now(), file: '', accountId: prefs.accountId }, ...st.sessions]
        }))
      }
    } catch (e) {
      s.showToast((e as Error).message)
      throw e
    }
  },

  openSettings(tab) {
    set({ settingsOpen: true, settingsTab: tab ?? get().settingsTab })
  },
  closeSettings() {
    set({ settingsOpen: false })
  },
  toggleLog() {
    set((s) => ({ logOpen: !s.logOpen }))
  },
  showToast(text, level = 'error') {
    set({ toast: { text, level } })
    setTimeout(() => {
      if (get().toast?.text === text) set({ toast: null })
    }, 6000)
  }
}))

function handleEvent(ev: MainEvent): void {
  const set = useApp.setState
  switch (ev.type) {
    case 'accounts':
      set({ accounts: ev.accounts })
      break
    case 'sessions': {
      // Keep optimistic entries for brand-new sessions until their transcript file shows up.
      const cur = useApp.getState().sessions
      const known = new Set(ev.sessions.map((s) => s.id))
      const pending = cur.filter((s) => !s.file && !known.has(s.id))
      set({ sessions: [...pending, ...ev.sessions] })
      break
    }
    case 'item':
      set((s) => ({ transcripts: { ...s.transcripts, [ev.sessionId]: [...(s.transcripts[ev.sessionId] ?? []), ev.item] } }))
      break
    case 'runtime':
      set((s) => ({ runtimes: { ...s.runtimes, [ev.runtime.sessionId]: ev.runtime } }))
      break
    case 'log':
      set((s) => {
        const logs = s.logs.length >= MAX_LOGS ? s.logs.slice(-MAX_LOGS + 1) : s.logs.slice()
        logs.push(ev.entry)
        return { logs }
      })
      break
    case 'settings':
      set({ settings: ev.settings })
      break
    case 'models':
      set({ models: ev.models })
      break
    case 'focusSession':
      set({ settingsOpen: false })
      useApp.getState().openSession(ev.sessionId)
      break
    case 'install':
      set({ install: ev.state })
      break
    case 'info': {
      const before = useApp.getState().info
      set({ info: ev.info })
      // Just installed: move on to adding accounts.
      if (!before?.claudePath && ev.info.claudePath && !useApp.getState().accounts.length) {
        set({ settingsOpen: true, settingsTab: 'accounts' })
      }
      break
    }
  }
}

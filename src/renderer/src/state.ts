import { create } from 'zustand'
import type {
  AccountView, AgentRun, AppInfo, Effort, InstallState, LogEntry, MainEvent, ModelOption, PermissionMode, SessionRuntime, SessionSummary, Settings, ThemeFileEntry, TranscriptItem, UpdateState
} from '../../shared/types'
import { DEFAULT_MODELS, NEWEST_MODELS } from '../../shared/types'
import { api } from './api'
import type { PendingAttachment } from './attachments'
import { maxUsage } from './util'
import type { ThemeData } from './theme'
import { speak, stopSpeaking } from './voice'

export interface ComposerPrefs {
  model: string
  effort: Effort
  permissionMode: PermissionMode
  /** null = automatic (balanced) */
  accountId: string | null
  fast: boolean
}

export interface Draft {
  text: string
  attachments: PendingAttachment[]
}

export interface QueuedMessage {
  id: string
  text: string
  attachments: PendingAttachment[]
  /** Being sent right now (so it isn't sent twice). */
  sending: boolean
}

export type SettingsTab = 'accounts' | 'usage' | 'permissions' | 'themes' | 'general'

/** Whether the model (or the model an alias resolves to) offers fast mode. */
export function supportsFast(models: ModelOption[], value: string): boolean {
  return !!models.find((m) => m.value === value)?.fast
}

interface State {
  ready: boolean
  info: AppInfo | null
  install: InstallState | null
  /** `claude update` is running. */
  claudeUpdating: boolean
  settings: Settings | null
  accounts: AccountView[]
  sessions: SessionSummary[]
  models: ModelOption[]
  /** null = composing a new session */
  activeId: string | null
  draftCwd: string
  transcripts: Record<string, TranscriptItem[]>
  loading: Record<string, boolean>
  /** What sub-agents did: session → the Agent tool call that started one → its messages. */
  agentItems: Record<string, Record<string, TranscriptItem[]>>
  /** Agents by session and tool call. An unchanged run keeps its identity between updates. */
  agentRuns: Record<string, Record<string, AgentRun>>
  runtimes: Record<string, SessionRuntime>
  logs: LogEntry[]
  prefs: Record<string, ComposerPrefs>
  drafts: Record<string, Draft>
  /** Messages written while Claude was working, per session, sent in order when it finishes. */
  queues: Record<string, QueuedMessage[]>
  themes: ThemeFileEntry[]
  update: UpdateState | null
  /** A theme being edited, shown live in place of the chosen one. */
  themePreview: { id: string; data: ThemeData } | null
  settingsOpen: boolean
  settingsTab: SettingsTab
  logOpen: boolean
  /** Watch the session as a pixel-art room instead of a transcript. */
  roomOpen: boolean
  toast: { text: string; level: 'error' | 'info' } | null

  init(): Promise<void>
  openSession(id: string | null): Promise<void>
  /** Update the Claude Code CLI, which brings new models. */
  updateClaude(): Promise<void>
  /** Read a finished agent's messages from disk. */
  loadAgent(sessionId: string, toolUseId: string): Promise<void>
  setDraftCwd(cwd: string): void
  prefsFor(key: string): ComposerPrefs
  setPrefs(key: string, patch: Partial<ComposerPrefs>): void
  setDraft(key: string, patch: Partial<Draft>): void
  /** Send to the open session, or to `target.sessionId` (used for queued messages). */
  send(text: string, attachments: PendingAttachment[], target?: { sessionId: string; interject?: boolean }): Promise<void>
  /** Hold a message until the session's turn finishes. */
  enqueue(sessionId: string, text: string, attachments: PendingAttachment[]): void
  removeQueued(sessionId: string, id: string): void
  /** Send a queued message: `now` puts it into the running turn instead of waiting. */
  sendQueued(sessionId: string, id: string, now: boolean): Promise<void>
  openSettings(tab?: SettingsTab): void
  closeSettings(): void
  toggleLog(): void
  toggleRoom(): void
  showToast(text: string, level?: 'error' | 'info'): void
}

const MAX_LOGS = 2000

export const useApp = create<State>((set, get) => ({
  ready: false,
  info: null,
  install: null,
  claudeUpdating: false,
  settings: null,
  accounts: [],
  sessions: [],
  models: DEFAULT_MODELS,
  activeId: null,
  draftCwd: '',
  transcripts: {},
  loading: {},
  agentItems: {},
  agentRuns: {},
  runtimes: {},
  logs: [],
  prefs: {},
  drafts: {},
  queues: {},
  themes: [],
  update: null,
  themePreview: null,
  settingsOpen: false,
  settingsTab: 'accounts',
  logOpen: true,
  roomOpen: false,
  toast: null,

  async init() {
    api.onEvent((ev: MainEvent) => handleEvent(ev))
    const [info, install, settings, accounts, sessions, models, runtimes, logs, themes, update] = await Promise.all([
      api.info(), api.installState(), api.settings(), api.accounts(), api.sessions(), api.models(), api.runtimes(), api.logs(), api.themes(), api.updateState()
    ])
    const rt: Record<string, SessionRuntime> = {}
    const agentRuns: State['agentRuns'] = {}
    for (const r of runtimes) {
      rt[r.sessionId] = r
      agentRuns[r.sessionId] = mergeRuns(undefined, r.agents)
    }
    set({ info, install, settings, accounts, sessions, models, themes, update, runtimes: rt, agentRuns, logs: logs.slice(-MAX_LOGS), draftCwd: settings.lastCwd, ready: true })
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

  async updateClaude() {
    if (get().claudeUpdating) return
    set({ claudeUpdating: true })
    try {
      const version = await api.updateClaude()
      const info = await api.info()
      set({ info })
      get().showToast(
        info.claudeOutdated
          ? `Claude Code is on ${version}, the newest its update channel offers. ${NEWEST_MODELS.names} need ${NEWEST_MODELS.since} or later.`
          : `Claude Code is on ${version}.`,
        'info'
      )
    } catch (e) {
      get().showToast((e as Error).message)
    } finally {
      set({ claudeUpdating: false })
    }
  },

  async loadAgent(sessionId, toolUseId) {
    if (get().agentItems[sessionId]?.[toolUseId]) return
    const items = await api.loadAgent(sessionId, toolUseId).catch(() => [])
    if (items.length) set((s) => ({ agentItems: { ...s.agentItems, [sessionId]: { ...s.agentItems[sessionId], [toolUseId]: items } } }))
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
      accountId: null,
      fast: false
    }
  },

  setPrefs(key, patch) {
    set((s) => ({ prefs: { ...s.prefs, [key]: { ...s.prefsFor(key), ...patch } } }))
  },

  setDraft(key, patch) {
    set((s) => {
      const cur: Draft = s.drafts[key] ?? { text: '', attachments: [] }
      return { drafts: { ...s.drafts, [key]: { ...cur, ...patch } } }
    })
  },

  enqueue(sessionId, text, attachments) {
    const msg: QueuedMessage = { id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, text, attachments, sending: false }
    set((s) => ({ queues: { ...s.queues, [sessionId]: [...(s.queues[sessionId] ?? []), msg] } }))
  },

  removeQueued(sessionId, id) {
    set((s) => ({ queues: { ...s.queues, [sessionId]: (s.queues[sessionId] ?? []).filter((m) => m.id !== id) } }))
  },

  async sendQueued(sessionId, id, now) {
    const msg = get().queues[sessionId]?.find((m) => m.id === id)
    if (!msg || msg.sending) return
    const mark = (sending: boolean) =>
      set((s) => ({ queues: { ...s.queues, [sessionId]: (s.queues[sessionId] ?? []).map((m) => (m.id === id ? { ...m, sending } : m)) } }))
    mark(true)
    try {
      const rt = get().runtimes[sessionId]
      const running = !!rt && ['starting', 'running', 'waiting'].includes(rt.status)
      await get().send(msg.text, msg.attachments, { sessionId, interject: now && running })
      get().removeQueued(sessionId, id)
    } catch {
      mark(false) // the toast says why; it stays queued
    }
  },

  async send(text, attachments, target) {
    const s = get()
    const id = target ? target.sessionId : s.activeId
    const key = id ?? '__new'
    const prefs = s.prefsFor(key)
    const cwd = id ? s.sessions.find((x) => x.id === id)?.cwd || s.draftCwd : s.draftCwd
    stopSpeaking()
    try {
      const sessionId = await api.send({
        sessionId: id,
        cwd,
        text,
        attachments: attachments.map((a) => a.att),
        model: prefs.model,
        effort: prefs.effort,
        permissionMode: prefs.permissionMode,
        accountId: prefs.accountId,
        fast: prefs.fast && supportsFast(s.models, prefs.model),
        interject: !!target?.interject
      })
      const title = (text.split('\n')[0] || attachments[0]?.name || 'New session').slice(0, 90)
      if (!id) {
        set((st) => ({
          activeId: sessionId,
          transcripts: { ...st.transcripts, [sessionId]: st.transcripts[sessionId] ?? [] },
          prefs: { ...st.prefs, [sessionId]: prefs },
          sessions: st.sessions.some((x) => x.id === sessionId)
            ? st.sessions
            : [{ id: sessionId, cwd, title, updatedAt: Date.now(), file: '', accountId: prefs.accountId }, ...st.sessions]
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
  toggleRoom() {
    set((s) => ({ roomOpen: !s.roomOpen }))
  },
  showToast(text, level = 'error') {
    set({ toast: { text, level } })
    setTimeout(() => {
      if (get().toast?.text === text) set({ toast: null })
    }, 6000)
  }
}))

/** Index agents by tool call, reusing objects that didn't change (and the whole index if none did). */
function mergeRuns(prev: Record<string, AgentRun> | undefined, agents: AgentRun[]): Record<string, AgentRun> {
  let changed = !prev || Object.keys(prev).length !== agents.length
  const out: Record<string, AgentRun> = {}
  for (const a of agents) {
    const old = prev?.[a.toolUseId]
    const same = !!old && (Object.keys(a) as (keyof AgentRun)[]).every((k) => a[k] === old[k])
    out[a.toolUseId] = same ? old : a
    if (!same) changed = true
  }
  return changed ? out : prev!
}

const newLogs: LogEntry[] = []
let logTimer: ReturnType<typeof setTimeout> | null = null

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
      if (ev.agent) {
        const id = ev.agent
        set((s) => {
          const mine = s.agentItems[ev.sessionId] ?? {}
          return { agentItems: { ...s.agentItems, [ev.sessionId]: { ...mine, [id]: [...(mine[id] ?? []), ev.item] } } }
        })
        break
      }
      set((s) => ({ transcripts: { ...s.transcripts, [ev.sessionId]: [...(s.transcripts[ev.sessionId] ?? []), ev.item] } }))
      break
    case 'usage':
      // Final counts for a message already shown (they arrive after its content).
      set((s) => {
        const items = s.transcripts[ev.sessionId]
        if (!items?.some((it) => it.id === ev.messageId)) return {}
        return {
          transcripts: {
            ...s.transcripts,
            [ev.sessionId]: items.map((it) => (it.role === 'assistant' && it.id === ev.messageId ? { ...it, usage: maxUsage(it.usage, ev.usage) } : it))
          }
        }
      })
      break
    case 'runtime': {
      const before = useApp.getState().runtimes[ev.runtime.sessionId]
      set((s) => {
        const runs = mergeRuns(s.agentRuns[ev.runtime.sessionId], ev.runtime.agents)
        return {
          runtimes: { ...s.runtimes, [ev.runtime.sessionId]: ev.runtime },
          ...(runs === s.agentRuns[ev.runtime.sessionId] ? {} : { agentRuns: { ...s.agentRuns, [ev.runtime.sessionId]: runs } })
        }
      })
      const wasBusy = !!before && ['starting', 'running', 'waiting'].includes(before.status)
      if (wasBusy && ev.runtime.status === 'idle') {
        readReplyAloud(ev.runtime.sessionId)
        // The turn finished: send the next queued message, if any.
        const next = useApp.getState().queues[ev.runtime.sessionId]?.find((m) => !m.sending)
        if (next) void useApp.getState().sendQueued(ev.runtime.sessionId, next.id, false)
      }
      break
    }
    case 'log':
      // Many can arrive at once while Claude works: add them in batches.
      newLogs.push(ev.entry)
      logTimer ??= setTimeout(() => {
        logTimer = null
        const add = newLogs.splice(0)
        set((s) => ({ logs: [...s.logs, ...add].slice(-MAX_LOGS) }))
      }, 150)
      break
    case 'settings':
      set({ settings: ev.settings })
      break
    case 'models':
      set({ models: ev.models })
      break
    case 'themes':
      set({ themes: ev.themes })
      break
    case 'update':
      set({ update: ev.state })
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

/** With "Read replies aloud" on, speak the reply that just finished in the session on screen. */
function readReplyAloud(sessionId: string): void {
  const s = useApp.getState()
  if (!s.settings?.voice.speakReplies || s.activeId !== sessionId) return
  const items = s.transcripts[sessionId] ?? []
  const parts: string[] = []
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i]
    if (it.role === 'user' && it.blocks.some((b) => b.kind === 'text' || b.kind === 'image' || b.kind === 'file')) break
    if (it.role !== 'assistant' || it.apiError) continue
    const text = it.blocks.map((b) => (b.kind === 'text' ? b.text : '')).filter(Boolean).join('\n\n')
    if (text) {
      parts.unshift(text)
      break // the last text block is the answer; earlier ones narrate tool use
    }
  }
  if (parts.length) speak(parts.join('\n\n'), s.settings.voice)
}

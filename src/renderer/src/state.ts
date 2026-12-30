import { create } from 'zustand'
import type {
  AccountView, AgentRun, AppInfo, Effort, ExtensionsState, InstallState, LogEntry, MainEvent, ModelOption, PermissionMode, Project, QueuedMessage, SessionQueue, SessionRuntime, SessionSummary, Settings, ThemeFileEntry, TranscriptItem, UpdateState
} from '../../shared/types'
import { DEFAULT_MODELS, NEWEST_MODELS } from '../../shared/types'
import { APP_NAME, LITE } from '../../shared/edition'
import { formatsKey, setFormats } from '../../shared/format'
import { officeOf, type Live, type OfficeList, type OfficeState, type RoleId } from '../../shared/office'
import type { BoardState } from '../../shared/board'
import { OUTREACH_TASKS, type OutreachState, type OutreachTask } from '../../shared/outreach'
import { projectFinder } from '../../shared/projects'
import { api } from './api'
import type { PendingAttachment } from './attachments'
import { newChanges } from './changelog'
import { folderAsked } from './components/FolderAsk'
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

/** Message box keys for sessions that haven't started: on the New session page, and on a project's page. */
export const NEW_SESSION = '__new'
export const newInProject = (projectId: string) => `${NEW_SESSION}:${projectId}`

/** How sessions are shown: the conversation, one session as a room, or everything as the studio's office. Lite only has the first. */
export type View = 'chat' | 'office'

export type SettingsTab = 'accounts' | 'usage' | 'permissions' | 'extensions' | 'channels' | 'themes' | 'general'

/** The pages of the Marketing & support window. */
export type OutreachTab = 'outbox' | 'videos' | 'inbox' | 'reports' | 'log' | 'duty' | 'modes' | 'channels'

/** What can't go on without the user: drafts to approve, post or look after, and reports to let through or whose changes wait. */
export function waitsIn(o: OutreachState | undefined): { drafts: number; reports: number } {
  return {
    // A post for many platforms counts once.
    drafts: new Set(o?.drafts.filter((d) => d.status === 'draft' || d.status === 'failed' || d.status === 'unknown' || (d.status === 'approved' && d.way === 'hand')).map((d) => d.group?.id ?? d.id)).size,
    reports: o?.reports.filter((r) => r.status === 'waiting' || (r.work && (r.work.needsYou || r.work.state === 'ready' || r.work.state === 'none'))).length ?? 0
  }
}

/** Whether the model (or the model an alias resolves to) offers fast mode. */
export function supportsFast(models: ModelOption[], value: string): boolean {
  return !!models.find((m) => m.value === value)?.fast
}

/** The message box shows what a session goes on with: the mode it changed to, and what it's going to continue with after a limit. */
function followMode(s: Pick<State, 'prefs' | 'prefsFor' | 'runtimes'>, rt: SessionRuntime): State['prefs'] {
  const before = s.runtimes[rt.sessionId]
  const c = !before?.continuing && rt.continuing
  if (!c && (!rt.mode || rt.mode === before?.mode)) return s.prefs
  const { model, effort, permissionMode, fast } = c || { ...s.prefsFor(rt.sessionId), permissionMode: rt.mode! }
  return { ...s.prefs, [rt.sessionId]: { ...s.prefsFor(rt.sessionId), model, effort, permissionMode, fast } }
}

function withQueue(s: Pick<State, 'queues' | 'queueWaits'>, id: string, q: SessionQueue | null): Pick<State, 'queues' | 'queueWaits'> {
  const { [id]: _, ...queues } = s.queues
  const { [id]: __, ...queueWaits } = s.queueWaits
  return q ? { queues: { ...queues, [id]: q.messages }, queueWaits: { ...queueWaits, [id]: q.waits } } : { queues, queueWaits }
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
  projects: Project[]
  /** Sessions put in a project by hand: session → project ('' = kept out of every project). */
  sessionProjects: Record<string, string>
  models: ModelOption[]
  /** null = composing a new session, or looking at a project */
  activeId: string | null
  /** The project whose page is open. */
  projectPage: string | null
  /** That project's office is shown instead of its page. `view` alone can't say it: opening a project always shows the page first. */
  projectOffice: boolean
  /** The folder picked for new sessions on a project's page. */
  projectFolders: Record<string, string>
  /** The project picked on the New session page ('' = none). Undefined: its folder decides. */
  draftProject: string | undefined
  /** Open to edit the project `id`, or to make one: for the message box `for`, starting with `folder`. */
  projectDialog: { id: string | null; for?: string; folder?: string } | null
  /** Marketing and Support, by project. Empty in Lite. */
  outreach: Record<string, OutreachState>
  /** By project, once somebody looked at it. */
  boards: Record<string, BoardState>
  /** The Marketing & support window: whose, which page, and what's picked in the outbox. */
  outreachPage: { project: string; tab: OutreachTab; draft?: string; /** The storyboard being changed, or 'new'. */ video?: string } | null
  /** The office opens the page to hire somebody with this main skill. */
  hiring: RoleId | null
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
  /** Messages that wait for Claude to finish or for a usage limit, per session. The main process sends them, in order. */
  queues: Record<string, QueuedMessage[]>
  /** The limits they wait for. */
  queueWaits: Record<string, SessionQueue['waits']>
  /** Sessions whose accounts are being asked whether they're still at their limit. '' is a new one. */
  checkingUsage: Record<string, boolean>
  themes: ThemeFileEntry[]
  /** Plugins and connectors of the folder and account looked at last. */
  extensions: ExtensionsState | null
  update: UpdateState | null
  /** The list of what changed is open: since the version `from` ('' when that isn't known), or all of it. */
  whatsNew: { from: string | null } | null
  /** A theme being edited, shown live in place of the chosen one. */
  themePreview: { id: string; data: ThemeData } | null
  settingsOpen: boolean
  settingsTab: SettingsTab
  logOpen: boolean
  view: View
  offices: OfficeList | null
  /** The office of what's open: the session, the project's page or the new session. Kept up to date by `followOffice`. */
  officeId: string | null
  office: OfficeState | null
  /** What everybody in the office is doing: worker → now. */
  officeLive: Record<string, Live>
  /** Goes up whenever somebody in this office changes a file: time to ask for the repo again. */
  officeEdits: number
  toast: { text: string; level: 'error' | 'info' } | null

  init(): Promise<void>
  openSession(id: string | null): Promise<void>
  openProject(id: string): void
  /** Update the Claude Code CLI, which brings new models. */
  updateClaude(): Promise<void>
  /** Restart into the downloaded update, or open its release page when this build can't install it. */
  installUpdate(): Promise<void>
  /** Read a finished agent's messages from disk. */
  loadAgent(sessionId: string, toolUseId: string): Promise<void>
  setDraftCwd(cwd: string): void
  prefsFor(key: string): ComposerPrefs
  setPrefs(key: string, patch: Partial<ComposerPrefs>): void
  setDraft(key: string, patch: Partial<Draft>): void
  /** Send to the open session, or to `target.sessionId`. If it can't go out yet, it waits in the queue. */
  send(text: string, attachments: PendingAttachment[], target?: { sessionId: string; interject?: boolean; office?: boolean }): Promise<void>
  /** Have Marketing or Support begin in a project, without a message from the user. Opens the new session. */
  startOutreach(project: string, task: OutreachTask): Promise<void>
  /** Hold a message until the session's turn finishes. */
  enqueue(sessionId: string, text: string, attachments: PendingAttachment[]): void
  openSettings(tab?: SettingsTab): void
  closeSettings(): void
  /** Without a page: where something waits, or where to begin. */
  openOutreach(project: string, tab?: OutreachTab, draft?: string): void
  /** To the studio a project's new conversations get, at the page where somebody for this is hired. */
  hireFor(project: string, role: RoleId): void
  toggleLog(): void
  setView(view: View): void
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
  projects: [],
  sessionProjects: {},
  models: DEFAULT_MODELS,
  activeId: null,
  projectPage: null,
  projectOffice: false,
  projectFolders: {},
  draftProject: undefined,
  projectDialog: null,
  outreach: {},
  boards: {},
  outreachPage: null,
  hiring: null,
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
  queueWaits: {},
  checkingUsage: {},
  themes: [],
  extensions: null,
  update: null,
  whatsNew: null,
  themePreview: null,
  settingsOpen: false,
  settingsTab: 'accounts',
  logOpen: true,
  view: 'chat',
  offices: null,
  officeId: null,
  office: null,
  officeLive: {},
  officeEdits: 0,
  toast: null,

  async init() {
    api.onEvent((ev: MainEvent) => handleEvent(ev))
    const [info, install, settings, accounts, sessions, projects, models, runtimes, logs, themes, update, offices, queues] = await Promise.all([
      api.info(), api.installState(), api.settings(), api.accounts(), api.sessions(), api.projects(), api.models(), api.runtimes(), api.logs(), api.themes(), api.updateState(), LITE ? null : api.offices(), api.queue.all()
    ])
    const rt: Record<string, SessionRuntime> = {}
    const agentRuns: State['agentRuns'] = {}
    for (const r of runtimes) {
      rt[r.sessionId] = r
      agentRuns[r.sessionId] = mergeRuns(undefined, r.agents)
    }
    set({ info, install, settings, accounts, sessions, projects: projects.projects, sessionProjects: projects.assigned, models, themes, update, offices, runtimes: rt, agentRuns, logs: logs.slice(-MAX_LOGS), draftCwd: settings.lastCwd, ready: true })
    for (const r of runtimes) set((s) => ({ prefs: followMode({ ...s, runtimes: {} }, r) }))
    for (const [id, q] of Object.entries(queues)) set((s) => withQueue(s, id, q))
    loadOutreach()
    // First run: get the CLI installed before anything else, then add accounts.
    if (info.claudePath && !accounts.length) set({ settingsOpen: true, settingsTab: 'accounts' })
    const from = await api.updatedFrom()
    if (from === null) return
    if (newChanges(from, update.currentVersion).length) set({ whatsNew: { from } })
    else get().showToast(`${APP_NAME} was updated to ${update.currentVersion}.`, 'info') // a nightly build
  },

  async openSession(id) {
    set({ activeId: id, projectPage: null })
    if (!id || get().transcripts[id] || get().loading[id]) return
    set((s) => ({ loading: { ...s.loading, [id]: true } }))
    try {
      const items = await api.load(id)
      set((s) => ({ transcripts: { ...s.transcripts, [id]: [...items, ...(unopened.get(id) ?? [])] } }))
      unopened.delete(id)
    } catch (e) {
      get().showToast((e as Error).message)
    } finally {
      set((s) => ({ loading: { ...s.loading, [id]: false } }))
    }
  },

  openProject(id) {
    set({ activeId: null, projectPage: id, projectOffice: false })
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

  async installUpdate() {
    const { update, runtimes } = get()
    const busy = Object.values(runtimes).some((r) => ['starting', 'running', 'waiting'].includes(r.status))
    if (update?.status === 'ready' && busy && !confirm('A session is still working. Restarting to update stops it. Restart anyway?')) return
    await api.installUpdate().catch((e) => get().showToast(e.message))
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
    // A session goes on in the mode it was in, also after a restart.
    const was = get().sessions.find((x) => x.id === key)
    return {
      model: st?.defaultModel ?? 'default',
      effort: st?.defaultEffort ?? 'default',
      permissionMode: was?.outside ? 'default' : was?.mode ?? st?.defaultPermissionMode ?? 'default',
      accountId: null,
      fast: false
    }
  },

  setPrefs(key, patch) {
    set((s) => ({ prefs: { ...s.prefs, [key]: { ...s.prefsFor(key), ...patch } } }))
    if (key.startsWith(NEW_SESSION)) return
    const p = get().prefsFor(key)
    void api.setPrefs(key, { ...patch, ...('model' in patch || 'fast' in patch ? { fast: p.fast && supportsFast(get().models, p.model) } : {}) }).catch((e) => get().showToast(e.message))
  },

  setDraft(key, patch) {
    set((s) => {
      const cur: Draft = s.drafts[key] ?? { text: '', attachments: [] }
      return { drafts: { ...s.drafts, [key]: { ...cur, ...patch } } }
    })
  },

  enqueue(sessionId, text, attachments) {
    get().send(text, attachments, { sessionId }).catch(() => {}) // the toast says why
  },

  async send(text, attachments, target) {
    const s = get()
    const id = target ? target.sessionId : s.activeId
    const page = id ? null : s.projectPage
    const prefs = s.prefsFor(id ?? (page ? newInProject(page) : NEW_SESSION))
    const cwd = id ? s.sessions.find((x) => x.id === id)?.cwd || s.draftCwd : page ? projectFolder(s, page) : s.draftCwd
    // In its office the box shows no folder then: the team would work in the one some other session used last.
    if (page && s.projectOffice && !ownFolder(s, page)) {
      const e = new Error('Choose a folder first: the team needs one to work in.')
      s.showToast(e.message)
      throw e
    }
    // Into a turn that's running, nothing new starts.
    if (!target?.interject) await folderAsked(cwd, id, prefs.permissionMode)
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
        projectId: id ? undefined : page ?? s.draftProject,
        interject: !!target?.interject,
        // What's asked in the office goes to its team.
        office: target?.office ?? s.view === 'office'
      })
      const title = (text.split('\n')[0] || attachments[0]?.name || 'New session').slice(0, 90)
      if (!id) set(started(sessionId, cwd, title, prefs))
      // What it runs with now is what the box shows, also when the defaults in Settings change.
      else if (!get().prefs[id]) set((x) => ({ prefs: { ...x.prefs, [id]: prefs } }))
    } catch (e) {
      s.showToast((e as Error).message)
      throw e
    }
  },

  // __LITE__ and not LITE, here and further down: through LITE, the lists of shared/office.ts stay in Lite’s build.
  async startOutreach(project, task) {
    if (__LITE__) return
    const s = get()
    const prefs = s.prefsFor(newInProject(project))
    const cwd = projectFolder(s, project)
    await folderAsked(cwd, null, prefs.permissionMode)
    try {
      const { model, effort, permissionMode, accountId } = prefs
      const sessionId = await api.outreach.start(project, task, { cwd, model, effort, permissionMode, accountId, fast: prefs.fast && supportsFast(s.models, model) })
      set(started(sessionId, cwd, OUTREACH_TASKS[task].text.slice(0, 90), prefs))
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
  openOutreach(project, tab, draft) {
    const o = get().outreach[project]
    const waits = waitsIn(o)
    set({ settingsOpen: false, outreachPage: { project, draft, tab: tab ?? (!waits.drafts && waits.reports ? 'reports' : o && !o.connections.length && !o.drafts.length ? 'channels' : 'outbox') } })
  },
  hireFor(project, role) {
    if (__LITE__) return
    const s = get()
    // What's open stays when it has the right studio. Else the project's page shows it.
    const stay = !s.projectPage && (!s.offices || s.officeId === officeOf(s.offices, null, project))
    set({ ...(stay ? {} : { activeId: null, projectPage: project, projectOffice: true }), outreachPage: null, view: 'office', hiring: role })
  },
  toggleLog() {
    set((s) => ({ logOpen: !s.logOpen }))
  },
  setView(view) {
    set((s) => ({ view, projectOffice: view === 'office' && !s.activeId && !!s.projectPage }))
  },
  showToast(text, level = 'error') {
    set({ toast: { text, level } })
    setTimeout(() => {
      if (get().toast?.text === text) set({ toast: null })
    }, 6000)
  }
}))

/** The project of what's open: the session, the project's page or the new session. */
export function openProjectOf(s: Pick<State, 'activeId' | 'sessions' | 'draftCwd' | 'sessionProjects' | 'projectPage' | 'draftProject' | 'projects'>): string | undefined {
  const cwd = s.activeId ? s.sessions.find((x) => x.id === s.activeId)?.cwd ?? s.draftCwd : s.draftCwd
  const project = s.activeId ? s.sessionProjects[s.activeId] : s.projectPage ?? s.draftProject
  return projectFinder(s.projects)(project, cwd)?.id
}

/** Marketing and Support of the projects that aren't here yet, so what waits in them can be counted. */
function loadOutreach(): void {
  if (LITE) return
  const { projects, outreach } = useApp.getState()
  for (const { id } of projects) {
    if (outreach[id]) continue
    api.outreach.state(id).then((o) => useApp.setState((s) => ({ outreach: { ...s.outreach, [id]: o } }))).catch(() => {}) // its window asks again, and says why
  }
}

/** Show the office that belongs to what's open. */
function followOffice(s: State): void {
  if (!s.offices) return
  const id = officeOf(s.offices, s.activeId, openProjectOf(s))
  if (id === s.officeId) return
  useApp.setState({ officeId: id, office: null, officeLive: {} })
  void Promise.all([api.office.state(id), api.office.live(id)])
    .then(([office, officeLive]) => { if (useApp.getState().officeId === id) useApp.setState({ office, officeLive }) })
    .catch((e) => s.showToast((e as Error).message))
}
if (!__LITE__) {
  useApp.subscribe((s, was) => {
    const same = (['offices', 'activeId', 'projectPage', 'draftProject', 'draftCwd', 'projects', 'sessionProjects', 'sessions'] as const).every((k) => s[k] === was[k])
    if (!same) followOffice(s)
  })
}

/** A new session was sent off: show it. */
const started = (sessionId: string, cwd: string, title: string, prefs: ComposerPrefs) => (st: State): Partial<State> => ({
  activeId: sessionId,
  projectPage: null,
  draftProject: undefined,
  transcripts: { ...st.transcripts, [sessionId]: st.transcripts[sessionId] ?? [] },
  prefs: { ...st.prefs, [sessionId]: prefs },
  sessions: st.sessions.some((x) => x.id === sessionId)
    ? st.sessions
    : [{ id: sessionId, cwd, title, updatedAt: Date.now(), file: '', accountId: prefs.accountId }, ...st.sessions]
})

/** The folder picked on a project's page, else its first one. Undefined when it has none. */
export function ownFolder(s: State, id: string): string | undefined {
  return s.projectFolders[id] ?? s.projects.find((p) => p.id === id)?.folders[0]
}

/** Where a project's new sessions start. */
export function projectFolder(s: State, id: string): string {
  return ownFolder(s, id) ?? s.draftCwd
}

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

/** Notices for sessions that weren't opened yet: the rest of the conversation is read from its file, but they aren't in there. */
const unopened = new Map<string, TranscriptItem[]>()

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
    case 'projects': {
      const exists = (id: string | null | undefined) => ev.projects.some((p) => p.id === id)
      set((s) => ({
        projects: ev.projects,
        sessionProjects: ev.assigned,
        projectPage: exists(s.projectPage) ? s.projectPage : null,
        draftProject: s.draftProject === '' || exists(s.draftProject) ? s.draftProject : undefined,
        outreach: Object.fromEntries(Object.entries(s.outreach).filter(([id]) => exists(id))),
        outreachPage: exists(s.outreachPage?.project) ? s.outreachPage : null
      }))
      loadOutreach()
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
      if (!useApp.getState().transcripts[ev.sessionId] && useApp.getState().sessions.some((s) => s.id === ev.sessionId && s.file)) {
        if (ev.item.role === 'notice') unopened.set(ev.sessionId, [...(unopened.get(ev.sessionId) ?? []), ev.item])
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
          prefs: followMode(s, ev.runtime),
          ...(runs === s.agentRuns[ev.runtime.sessionId] ? {} : { agentRuns: { ...s.agentRuns, [ev.runtime.sessionId]: runs } })
        }
      })
      const wasBusy = !!before && ['starting', 'running', 'waiting'].includes(before.status)
      if (wasBusy && ev.runtime.status === 'idle') readReplyAloud(ev.runtime.sessionId)
      break
    }
    case 'queue': {
      set((s) => withQueue(s, ev.sessionId, ev.queue))
      if (!ev.gone) break
      // Its first message was taken back before it went out.
      set((s) => ({ sessions: s.sessions.filter((x) => x.id !== ev.sessionId) }))
      if (useApp.getState().activeId === ev.sessionId) void useApp.getState().openSession(null)
      break
    }
    case 'checkingUsage':
      set((s) => ({ checkingUsage: { ...s.checkingUsage, [ev.sessionId]: ev.on } }))
      break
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
    case 'extensions':
      set({ extensions: ev.state })
      break
    case 'offices':
      set({ offices: ev.list })
      break
    case 'office':
      if (ev.office === useApp.getState().officeId) set({ office: ev.state })
      break
    case 'officeRepo':
      if (ev.office === useApp.getState().officeId) set((s) => ({ officeEdits: s.officeEdits + 1 }))
      break
    case 'officeLive':
      if (ev.office === useApp.getState().officeId) set({ officeLive: ev.live })
      break
    case 'outreach':
      set((s) => ({ outreach: { ...s.outreach, [ev.state.project]: ev.state } }))
      break
    case 'board':
      set((s) => ({ boards: { ...s.boards, [ev.state.project]: ev.state } }))
      break
    case 'notice':
      useApp.getState().showToast(ev.text, 'info')
      break
    case 'focusSession':
      set({ settingsOpen: false, outreachPage: null })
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

// Before anything is drawn with them: this listener is the first one.
useApp.subscribe((s, before) => {
  if (s.settings && s.info && (s.settings !== before.settings || s.info !== before.info)) setFormats(s.settings.formats, s.info.region)
})
/** Draws a component again when times, dates or amounts are to be written differently. App has it, so only those in `memo` need it. */
export const useFormats = (): string => useApp(formatsKey)

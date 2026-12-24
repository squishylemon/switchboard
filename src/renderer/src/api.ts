import type { Candidate, Feedback, Item, Job, Live, LookSpec, OfficeState, Placed, Thought, Worker } from '../../shared/office'
import type {
  AccountView, AppInfo, ConnectorInput, Effort, InstallState, LogEntry, MainEvent, ModelOption, PermissionDecision, PluginOffer, Project, ProjectInput, ProjectList, SendRequest, SessionRuntime, SessionSummary, Settings, SlashCommand, ThemeFileEntry, TranscriptItem, UpdateState
} from '../../shared/types'

declare global {
  interface Window {
    switchboard: {
      invoke(channel: string, ...args: unknown[]): Promise<{ ok: boolean; value?: unknown; error?: string }>
      onEvent(cb: (ev: MainEvent) => void): () => void
      pathForFile(file: File): string
    }
  }
}

async function call<T>(channel: string, ...args: unknown[]): Promise<T> {
  const r = await window.switchboard.invoke(channel, ...args)
  if (!r.ok) throw new Error(r.error || `${channel} failed`)
  return r.value as T
}

export const api = {
  info: () => call<AppInfo>('app:info'),
  detectClaude: () => call<AppInfo>('cli:detect'),
  installState: () => call<InstallState>('cli:installState'),
  updateClaude: () => call<string>('cli:update'),
  installClaude: () => call<void>('cli:install'),
  settings: () => call<Settings>('settings:get'),
  setSettings: (patch: Partial<Settings>) => call<Settings>('settings:set', patch),
  models: () => call<ModelOption[]>('models:list'),

  accounts: () => call<AccountView[]>('accounts:list'),
  addAccount: (label: string) => call<string>('accounts:add', label),
  login: (id: string) => call<void>('accounts:login', id),
  logout: (id: string) => call<void>('accounts:logout', id),
  removeAccount: (id: string) => call<void>('accounts:remove', id),
  updateAccount: (id: string, patch: { label?: string; enabled?: boolean }) => call<void>('accounts:update', id, patch),
  moveAccount: (id: string, delta: number) => call<void>('accounts:move', id, delta),
  refreshAccounts: (id?: string) => call<void>('accounts:refresh', id),

  sessions: () => call<SessionSummary[]>('sessions:list'),
  load: (id: string) => call<TranscriptItem[]>('sessions:load', id),
  loadAgent: (id: string, toolUseId: string) => call<TranscriptItem[]>('sessions:loadAgent', id, toolUseId),
  stopAgent: (id: string, toolUseId: string) => call<void>('sessions:stopAgent', id, toolUseId),
  send: (req: SendRequest) => call<string>('sessions:send', req),
  interrupt: (id: string) => call<void>('sessions:interrupt', id),
  permission: (sessionId: string, requestId: string, decision: PermissionDecision) => call<void>('sessions:permission', sessionId, requestId, decision),
  runtimes: () => call<SessionRuntime[]>('sessions:runtimes'),

  projects: () => call<ProjectList>('projects:list'),
  /** Add a project (id null) or change one. */
  saveProject: (id: string | null, input: ProjectInput) => call<Project>('projects:save', id, input),
  removeProject: (id: string) => call<void>('projects:remove', id),
  /** Put a session in a project, or in none (''). */
  assignProject: (sessionId: string, projectId: string) => call<void>('projects:assign', sessionId, projectId),

  /** Look at the plugins and connectors sessions in a folder get. The answer comes as `extensions` events until it's closed. */
  openExtensions: (accountId: string, cwd: string, sessionId?: string) => call<void>('extensions:open', accountId, cwd, sessionId),
  closeExtensions: () => call<void>('extensions:close'),
  toggleConnector: (name: string, on: boolean) => call<void>('extensions:toggle', name, on),
  signInConnector: (name: string) => call<void>('extensions:signIn', name),
  signOutConnector: (name: string) => call<void>('extensions:signOut', name),
  reconnectConnector: (name: string) => call<void>('extensions:reconnect', name),
  addConnector: (input: ConnectorInput) => call<void>('extensions:add', input),
  removeConnector: (name: string) => call<void>('extensions:remove', name),
  changePlugin: (action: 'install' | 'uninstall' | 'enable' | 'disable' | 'update', id: string) => call<void>('extensions:plugin', action, id),
  searchPlugins: (query: string) => call<{ offers: PluginOffer[]; total: number }>('extensions:search', query),
  addMarketplace: (source: string) => call<void>('extensions:addMarketplace', source),
  /** What "/" offers in a folder. */
  commands: (accountId: string | null, cwd: string) => call<SlashCommand[]>('extensions:commands', accountId, cwd),

  /** The studio of the office view. What changes comes back as `office` and `officeLive` events. */
  office: {
    state: () => call<OfficeState>('office:state'),
    live: () => call<Record<string, Live>>('office:live'),
    found: (name: string) => call<void>('office:found', name),
    reset: () => call<void>('office:reset'),
    change: (patch: { name?: string; control?: 'auto' | 'manual'; payEvery?: number; ownDesks?: boolean; you?: LookSpec }) => call<void>('office:change', patch),
    /** Give a session to the team, or take it away. */
    assign: (sessionId: string, on: boolean) => call<void>('office:assign', sessionId, on),
    /** While the office is on screen its people carry the money themselves. */
    watch: (on: boolean) => call<void>('office:watch', on),
    buy: (p: Pick<Placed, 'item' | 'x' | 'y' | 'turn' | 'tint'>) => call<Placed>('office:buy', p),
    move: (id: string, x: number, y: number, turn: number, tint: number) => call<void>('office:move', id, x, y, turn, tint),
    sell: (id: string) => call<void>('office:sell', id),
    decorate: (what: 'wall' | 'floor', n: number) => call<void>('office:decorate', what, n),
    expand: () => call<void>('office:expand'),
    hire: (c: Candidate, o: { model: string; effort: Effort }) => call<string>('office:hire', c, o),
    worker: (id: string, patch: Partial<Pick<Worker, 'name' | 'role' | 'model' | 'effort' | 'look' | 'car'>>) => call<void>('office:worker', id, patch),
    letGo: (id: string) => call<void>('office:letGo', id),
    /** Says how it gets to them. `redo`: about a finished job that will be picked up again right away. */
    feedback: (id: string, kind: Feedback['kind'], text: string, jobId: string | null, redo = false) => call<Feedback['reached']>('office:feedback', id, kind, text, jobId, redo),
    forget: (id: string, feedbackId: string) => call<void>('office:forget', id, feedbackId),
    thoughts: (id: string) => call<Thought[]>('office:thoughts', id),
    /** Clear the papers off somebody's desk. */
    papers: (id: string) => call<void>('office:papers', id),
    /** A job with its whole brief and report. */
    job: (id: string) => call<Job | null>('office:job', id),
    did: (id: string, gives: NonNullable<Item['gives']>) => call<void>('office:did', id, gives),
    collect: () => call<number>('office:collect'),
    pay: (id: string) => call<number>('office:pay', id),
    bills: () => call<number>('office:bills')
  },

  lineCounts: (paths: string[]) => call<(number | null)[]>('files:lineCounts', paths),
  logs: () => call<LogEntry[]>('log:list'),
  pickFolder: (defaultPath?: string) => call<string | null>('dialog:folder', defaultPath),
  pickFile: () => call<string | null>('dialog:file'),
  openPath: (p: string) => call<string>('shell:openPath', p),
  pathForFile: (file: File) => window.switchboard.pathForFile(file),

  setWindowChrome: (c: { background: string; color: string; symbolColor: string }) => call<void>('win:chrome', c),
  themes: () => call<ThemeFileEntry[]>('themes:list'),
  saveTheme: (id: string | null, data: unknown) => call<string>('themes:save', id, data),
  deleteTheme: (id: string) => call<void>('themes:delete', id),
  importTheme: () => call<string | null>('themes:import'),
  exportTheme: (data: unknown, name: string) => call<boolean>('themes:export', data, name),
  themesFolder: () => call<string>('themes:folder'),
  updateState: () => call<UpdateState>('update:state'),
  checkForUpdates: () => call<void>('update:check'),
  installUpdate: () => call<void>('update:install'),
  /** While Switchboard starts: open the window now instead of waiting for the update. */
  skipUpdate: () => call<void>('update:skip'),
  /** The version before an update that was just installed ('' when it isn't known). Null: no update, or already asked. */
  updatedFrom: () => call<string | null>('update:from'),
  startDictation: () => call<void>('dictation:start'),
  onEvent: (cb: (ev: MainEvent) => void) => window.switchboard.onEvent(cb)
}

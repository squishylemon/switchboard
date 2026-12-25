import type { Answer, Candidate, CarMods, CarSpec, Feedback, Hours, Item, Job, Live, LookSpec, NetEntry, OfficeList, OfficeState, Piece, Placed, Portfolio, Repo, RepoText, Thought, Worker, Workspace } from '../../shared/office'
import type {
  AccountView, AppInfo, ConnectorInput, Effort, InstallState, LogEntry, MainEvent, ModelOption, PermissionDecision, PluginOffer, Project, ProjectInput, ProjectList, SendRequest, SessionPrefs, SessionRuntime, SessionSummary, Settings, SlashCommand, ThemeFileEntry, TranscriptItem, UpdateState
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
  /** Something was changed in the message box: what Claude Code goes on with by itself has to know. */
  setPrefs: (sessionId: string, patch: Partial<SessionPrefs>) => call<void>('sessions:prefs', sessionId, patch),
  /** For a session that waits for a usage limit (SessionRuntime.continuing): carry on now, or not at all. */
  continueNow: (sessionId: string) => call<void>('sessions:continueNow', sessionId),
  cancelContinue: (sessionId: string) => call<void>('sessions:cancelContinue', sessionId),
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

  /** Which offices there are. `officeOf` in shared/office.ts says which one a session has. Changes come as `offices` events. */
  offices: () => call<OfficeList>('offices:list'),
  /**
   * A studio of the office view. The first argument is always the office's id (OfficeState.id), except
   * for `assign`. What changes comes back as `office` and `officeLive` events, which carry the id.
   */
  office: {
    state: (office: string) => call<OfficeState>('office:state', office),
    live: (office: string) => call<Record<string, Live>>('office:live', office),
    /** Takes a moment for sessions that exist already: their tokens so far go in the safe. */
    found: (office: string, name: string) => call<void>('office:found', office, name),
    reset: (office: string) => call<void>('office:reset', office),
    change: (office: string, patch: { name?: string; control?: 'auto' | 'manual'; payEvery?: number; ownDesks?: boolean; you?: LookSpec; hours?: Hours }) => call<void>('office:change', office, patch),
    /** Give a session to the team of its office, or take it away. */
    assign: (sessionId: string, on: boolean) => call<void>('office:assign', sessionId, on),
    /** While an office is on screen its people carry the money themselves. */
    watch: (office: string, on: boolean) => call<void>('office:watch', office, on),
    /** Press a full safe's tokens into silver, gold, diamonds. See canCompact. */
    compact: (office: string) => call<void>('office:compact', office),
    buy: (office: string, p: Pick<Placed, 'item' | 'x' | 'y' | 'turn' | 'tint'>) => call<Placed>('office:buy', office, p),
    move: (office: string, id: string, x: number, y: number, turn: number, tint: number) => call<void>('office:move', office, id, x, y, turn, tint),
    sell: (office: string, id: string) => call<void>('office:sell', office, id),
    decorate: (office: string, what: 'wall' | 'floor', n: number) => call<void>('office:decorate', office, what, n),
    expand: (office: string) => call<void>('office:expand', office),
    /** A piece for the player's desk or Claude's, the way `look` has it, for pieceCost(piece, look). New colours are free. */
    gear: (office: string, who: 'you' | 'manager', piece: Piece, look: Partial<Workspace>) => call<void>('office:gear', office, who, piece, look),
    /** Another car (its price in CARS), or the same one in another colour. */
    car: (office: string, who: 'you' | 'manager', car: Pick<CarSpec, 'model' | 'color'>) => call<void>('office:car', office, who, car),
    /** Extras for that car, at modPrice each. */
    tune: (office: string, who: 'you' | 'manager', mods: Partial<CarMods>) => call<void>('office:tune', office, who, mods),
    /** `pay`: the day rate that was agreed on (see applicantAnswer). Left out, it's what they ask. */
    hire: (office: string, c: Candidate, o: { model: string; effort: Effort; pay?: number }) => call<string>('office:hire', office, c, o),
    worker: (office: string, id: string, patch: Partial<Pick<Worker, 'name' | 'role' | 'model' | 'effort' | 'look'>>) => call<void>('office:worker', office, id, patch),
    /** Answer somebody who asked for a raise (Worker.raise). Says what they think of it, and their day rate now. */
    raise: (office: string, id: string, answer: 'accept' | 'refuse' | 'counter', offer?: number) => call<Answer & { rate: number }>('office:raise', office, id, answer, offer),
    letGo: (office: string, id: string) => call<void>('office:letGo', office, id),
    /** Says how it gets to them. `redo`: about a finished job that will be picked up again right away. */
    feedback: (office: string, id: string, kind: Feedback['kind'], text: string, jobId: string | null, redo = false) => call<Feedback['reached']>('office:feedback', office, id, kind, text, jobId, redo),
    forget: (office: string, id: string, feedbackId: string) => call<void>('office:forget', office, id, feedbackId),
    thoughts: (office: string, id: string) => call<Thought[]>('office:thoughts', office, id),
    /** Clear the papers off somebody's desk. */
    papers: (office: string, id: string) => call<void>('office:papers', office, id),
    /** A job with its whole brief and report. */
    job: (office: string, id: string) => call<Job | null>('office:job', office, id),
    did: (office: string, id: string, gives: NonNullable<Item['gives']>) => call<void>('office:did', office, id, gives),
    collect: (office: string) => call<number>('office:collect', office),
    pay: (office: string, id: string) => call<number>('office:pay', office, id),
    bills: (office: string) => call<number>('office:bills', office),
    /** What somebody used the network for since Switchboard started, newest first. `who`: a worker or MANAGER. */
    net: (office: string, who: string) => call<NetEntry[]>('office:net', office, who),
    /** Two people had a chat. `fact`: what one of them told the other. `used`: the id of a fact that came up again. */
    talked: (office: string, a: string, b: string, o: { points: number; fact?: { id: string; teller: string }; used?: string }) => call<void>('office:talked', office, a, b, o),
    /** Plug in the router, the switch or a desk (the id of its item). */
    wire: (office: string, what: string) => call<void>('office:wire', office, what),
    /** What the studio did in its folders. `officeRepo` events, and state's officeEdits, say when it changed. */
    repo: (office: string) => call<Repo>('office:repo', office),
    /** One file of it: `${folder.path}/${file.path}`. */
    repoFile: (office: string, path: string) => call<RepoText>('office:repoFile', office, path),
    portfolio: (office: string, who: string) => call<Portfolio>('office:portfolio', office, who)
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

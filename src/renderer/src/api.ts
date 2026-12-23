import type {
  AccountView, AppInfo, InstallState, LogEntry, MainEvent, ModelOption, PermissionDecision, SendRequest, SessionRuntime, SessionSummary, Settings, ThemeFileEntry, TranscriptItem, UpdateState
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
  startDictation: () => call<void>('dictation:start'),
  onEvent: (cb: (ev: MainEvent) => void) => window.switchboard.onEvent(cb)
}

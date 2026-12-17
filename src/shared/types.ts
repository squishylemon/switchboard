// Types shared by the Electron main process, the preload bridge and the React UI.

export type PermissionMode = 'default' | 'acceptEdits' | 'plan' | 'auto' | 'bypassPermissions'
export type Effort = 'default' | 'low' | 'medium' | 'high' | 'xhigh' | 'max'

/**
 * How the app picks an account for a turn.
 * - session-least-used: a new session goes to the least-used account and stays there (keeps the prompt cache warm).
 * - message-least-used: every message goes to whichever account is least used right now.
 * - fill-first: use accounts in list order; move on when one is near its limit.
 */
export type Strategy = 'session-least-used' | 'message-least-used' | 'fill-first'

export interface RateWindow {
  /** Percent of the window used, 0-100. */
  utilization: number | null
  /** ISO timestamp when the window resets. */
  resetsAt: string | null
}

export interface AccountUsage {
  fetchedAt: number
  subscriptionType: string | null
  /** False when plan limits don't apply or couldn't be read. */
  available: boolean
  fiveHour: RateWindow | null
  sevenDay: RateWindow | null
  sevenDayOpus: RateWindow | null
  sevenDaySonnet: RateWindow | null
  modelScoped: { name: string; utilization: number | null; resetsAt: string | null }[]
  extra: {
    enabled: boolean
    monthlyLimit: number | null
    usedCredits: number | null
    utilization: number | null
    currency: string | null
  } | null
  error?: string
}

export interface DayStats {
  turns: number
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
  /** Estimated API-equivalent cost of these tokens (not what a subscription bills). */
  estCostUsd: number
}

export interface Account {
  id: string
  label: string
  /** Per-account CLAUDE_CONFIG_DIR (holds this account's login). */
  dir: string
  enabled: boolean
  createdAt: number
  loggedIn: boolean
  email: string | null
  organization: string | null
  subscriptionType: string | null
  /** Epoch ms until which the account is rate-limited (from a rejected rate_limit_event). */
  limitedUntil: number | null
  limitedReason: string | null
  lastError: string | null
}

export interface AccountView extends Account {
  usage: AccountUsage | null
  stats: Record<string, DayStats>
  liveSessions: number
  loginInProgress: boolean
}

/** A Claude Code permission rule: a tool name, optionally followed by a pattern in brackets. */
export const RULE_RE = /^[A-Za-z_][\w.-]*(\(.+\))?$/

export interface AutoAllow {
  /** Edit/Write/MultiEdit/NotebookEdit on files inside the session's folder. */
  edits: boolean
  /** Read/Glob/Grep outside the session's folder. */
  reads: boolean
  /** Bash, PowerShell and their helpers. */
  commands: boolean
  /** WebFetch and WebSearch. */
  web: boolean
  /** Tools from MCP servers (mcp__…). */
  mcp: boolean
  /** Everything else that asks: sub-agents, skills and so on. */
  other: boolean
}

export interface Settings {
  /** Path to the claude executable. Empty = auto-detect. */
  claudePath: string
  /** Folder whose sessions, settings and plugins every account shares (normally ~/.claude). */
  sharedDir: string
  strategy: Strategy
  autoFailover: boolean
  defaultModel: string
  defaultEffort: Effort
  defaultPermissionMode: PermissionMode
  /** Kinds of request Switchboard approves without asking (safety checks still ask). */
  autoAllow: AutoAllow
  /** Claude Code permission rules passed to every account as --allowedTools / --disallowedTools. */
  allowRules: string[]
  denyRules: string[]
  /** Desktop notification when a session needs approval and the window isn't in front. */
  notifyOnPermission: boolean
  usagePollMinutes: number
  /** Last working folder used for a new session. */
  lastCwd: string
}

export interface SessionSummary {
  id: string
  cwd: string
  title: string
  updatedAt: number
  file: string
  accountId: string | null
}

export type Block =
  | { kind: 'text'; text: string }
  | { kind: 'thinking'; text: string }
  | { kind: 'tool_use'; id: string; name: string; input: unknown }
  | { kind: 'tool_result'; toolUseId: string; content: string; isError: boolean }
  | { kind: 'image'; mediaType: string }

export interface TranscriptItem {
  /** Message id (assistant blocks with the same id are merged in the UI). */
  id: string
  role: 'user' | 'assistant' | 'notice'
  blocks: Block[]
  ts: number
  accountId?: string | null
  level?: 'info' | 'warn' | 'error'
  /** For a turn that failed at the API (auth, rate limit…). */
  apiError?: string | null
}

export interface PermissionSuggestion {
  type: string
  [k: string]: unknown
}

export interface PermissionRequest {
  requestId: string
  sessionId: string
  toolName: string
  toolUseId: string | null
  input: Record<string, unknown>
  suggestions: PermissionSuggestion[]
  reason: string | null
  blockedPath: string | null
  /** The CLI's own wording, when it gives one. */
  title: string | null
  displayName: string | null
  description: string | null
  /** Why the CLI is asking: mode, rule, safetyCheck, workingDir, hook, classifier, other… */
  decisionType: string | null
  mcpServer: string | null
  createdAt: number
}

export type PermissionDecision =
  | { behavior: 'allow'; always?: boolean; updatedInput?: Record<string, unknown> }
  | { behavior: 'deny'; message?: string }

export type RuntimeStatus = 'idle' | 'starting' | 'running' | 'waiting' | 'error'

export interface SessionRuntime {
  sessionId: string
  status: RuntimeStatus
  accountId: string | null
  model: string | null
  procId: string | null
  /** Text streamed so far for the assistant block being written. */
  partial: string
  pending: PermissionRequest[]
  startedAt: number | null
}

export interface LogEntry {
  id: number
  ts: number
  kind: 'spawn' | 'exit' | 'send' | 'recv' | 'stderr' | 'info' | 'warn' | 'error'
  procId: string | null
  accountId: string | null
  sessionId: string | null
  summary: string
  raw?: string
}

export interface SendRequest {
  sessionId: string | null
  cwd: string
  text: string
  model: string
  effort: Effort
  permissionMode: PermissionMode
  /** Force a specific account for this session (null = automatic). */
  accountId: string | null
}

export interface ModelOption {
  value: string
  label: string
  description: string
}

export interface AppInfo {
  claudePath: string | null
  claudeVersion: string | null
  dataDir: string
  platform: string
}

export interface InstallState {
  status: 'idle' | 'running' | 'done' | 'failed'
  /** The command shown to the user (what actually runs). */
  command: string
  /** Where the installer comes from. */
  source: string
  lines: string[]
  startedAt: number | null
  finishedAt: number | null
  error: string | null
}

export type MainEvent =
  | { type: 'install'; state: InstallState }
  | { type: 'focusSession'; sessionId: string }
  | { type: 'info'; info: AppInfo }
  | { type: 'accounts'; accounts: AccountView[] }
  | { type: 'sessions'; sessions: SessionSummary[] }
  | { type: 'item'; sessionId: string; item: TranscriptItem }
  | { type: 'runtime'; runtime: SessionRuntime }
  | { type: 'log'; entry: LogEntry }
  | { type: 'settings'; settings: Settings }
  | { type: 'models'; models: ModelOption[] }

export const DEFAULT_MODELS: ModelOption[] = [
  { value: 'default', label: 'Default', description: 'The CLI default model' },
  { value: 'opus', label: 'Opus', description: 'Most capable for everyday complex work' },
  { value: 'sonnet', label: 'Sonnet', description: 'Fast and capable' },
  { value: 'haiku', label: 'Haiku', description: 'Fastest, lightest' }
]

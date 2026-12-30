// Types shared by the Electron main process, the preload bridge and the React UI.

import type { Live, OfficeList, OfficeMode, OfficeState } from './office'
import type { NetworkState } from './network'
import type { SeasonChoice } from './season'
import type { BoardState } from './board'
import type { OutreachState } from './outreach'
import type { VideoProgress } from './video'
import { type Formats, type Region } from './format'
import type { TokenView } from './allowance'

export type PermissionMode = 'default' | 'acceptEdits' | 'plan' | 'auto' | 'bypassPermissions'
export type Effort = 'default' | 'low' | 'medium' | 'high' | 'xhigh' | 'max'

export const EFFORT_LABEL: Record<Effort, string> = {
  default: 'Default',
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  xhigh: 'Extra',
  max: 'Max'
}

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
  /** When Anthropic said this. Claude Code answers from its own copy for a minute, so that can be earlier than when it was asked. */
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
  /** Free limit resets the account can use, when the CLI reports them. */
  resets?: UsageReset[]
  /** Special events such as temporarily higher limits, in Anthropic's words. */
  notices?: UsageNotice[]
  error?: string
}

export interface UsageReset {
  label: string
  left: number
  total: number
  /** ISO timestamp after which it can't be used. */
  endsAt: string | null
  /** Limits it clears: five_hour, seven_day… */
  clears: string[]
  /** It can be used before a limit is reached. Claude Code refuses to use such a one once a limit is. */
  anytime?: boolean
}

/**
 * How it went once the terminal for a free reset was closed, going by the usage before and after:
 * a limit dropped, nothing changed, or nobody can tell. Then the account stays locked until the user has looked.
 */
export type ResetOutcome = 'used' | 'unchanged' | 'unknown'
/** Before that: the terminal is open, or it's closed and the usage of after that isn't known yet. */
export type ResetStep = 'open' | 'checking' | ResetOutcome

export interface UsageNotice {
  /** The limit it's about: five_hour, seven_day… */
  bar: string
  text: string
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
  /** When a limit was last hit: a reading from before says nothing about it. */
  limitedAt?: number
  lastError: string | null
}

export interface AccountView extends Account {
  usage: AccountUsage | null
  stats: Record<string, DayStats>
  /** Tokens used, and an estimate of what its limits allow. */
  tokens: TokenView
  liveSessions: number
  loginInProgress: boolean
  /** The free reset that's being used, or how the last one went since Switchboard started. */
  freeReset?: ResetStep
  /** While that is 'checking': no new usage can be read, for minutes already. */
  resetStalled?: boolean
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
  /** Do that without ending the CLI, so that agents at work go on. Windows only. */
  keepAgents: boolean
  /** Ask Claude to carry on by itself, once the limit that stopped a session has reset. */
  autoContinue: boolean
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
  /** Theme id ('builtin:dark', 'file:my-theme.json') or 'system' to follow the OS light/dark setting. */
  theme: string
  /** Themes used when `theme` is 'system'. */
  themeLight: string
  themeDark: string
  voice: VoiceSettings
  /** Stop the computer sleeping while a session is working. */
  keepAwake: boolean
  /** Also while a message or a session waits for something, such as a usage limit. */
  keepAwakeWaiting: boolean
  /** stable: tagged releases only. nightly: the newest build of main, released or not. */
  updateChannel: UpdateChannel
  /** Check for updates every few hours and download them in the background, and install one before the window opens. */
  autoUpdate: boolean
  /** Keep the Claude Code CLI up to date too. */
  autoUpdateClaude: boolean
  /** An office for each project, and each session without one, or one for everything. */
  officeMode: OfficeMode
  /** What the offices are decorated for, and whether there's snow at Christmas. */
  officeSeason: SeasonChoice
  officeSnow: boolean
  /** Underline misspelled words in text fields. */
  spellCheck: boolean
  /** The language they're checked in, such as 'en-GB'. '' for the computer's own ones. */
  spellLanguage: string
  /** How times, dates, measures and the studio's money are written. */
  formats: Formats
}

/** What there is to check spelling with. The lists are empty on macOS, which finds the language by itself. */
export interface Spelling {
  available: string[]
  /** What '' in `spellLanguage` stands for on this computer. */
  system: string[]
  /** Dictionaries that couldn't be downloaded. */
  missing: string[]
  /** Words the user added. */
  words: string[]
}

export type EditAction = 'cut' | 'copy' | 'paste' | 'selectAll' | 'replace'

/** A right click in a text field. `word`: the misspelled word there, or ''. */
export interface FieldMenu {
  x: number
  y: number
  word: string
  suggestions: string[]
  can: Record<Exclude<EditAction, 'replace'>, boolean>
}

export type UpdateChannel = 'stable' | 'nightly'

export interface UpdateState {
  status: 'idle' | 'checking' | 'up-to-date' | 'not-ready' | 'available' | 'downloading' | 'ready' | 'installing' | 'error'
  channel: UpdateChannel
  currentVersion: string
  /** Newest version on the channel, once checked. */
  latestVersion: string | null
  /** Release page for that version. */
  releaseUrl: string | null
  /** 0-100 while downloading. */
  progress: number | null
  /** False when this build can't replace itself (unsigned macOS, .deb, running from source): updates open the release page instead. */
  canInstall: boolean
  /** Switchboard is installed for everyone on this computer, so Windows asks for permission before an update installs. */
  asksWindows: boolean
  error: string | null
  checkedAt: number | null
}

export interface VoiceSettings {
  /** Read each finished reply aloud. */
  speakReplies: boolean
  /** speechSynthesis voice name; empty = system default. */
  voiceName: string
  /** 0.5 to 2. */
  rate: number
}

export interface SessionSummary {
  id: string
  cwd: string
  title: string
  updatedAt: number
  file: string
  accountId: string | null
  /** It works on something from outside, so it's locked down: always permission mode "default", and nothing is allowed for good. */
  outside?: boolean
  /** The permission mode it was in last. */
  mode?: PermissionMode
}

/**
 * Sessions kept together, with instructions they all start with. Projects are Switchboard's own;
 * one can link to a project on claude.ai, which other apps can't read.
 */
export interface Project {
  id: string
  name: string
  /** What each new session in the project is told, on top of Claude Code's own instructions. */
  instructions: string
  /** Sessions in these folders, and in folders inside them, belong to the project. New ones start in the first. */
  folders: string[]
  /** The project's page on claude.ai, if it has one. */
  url: string | null
  createdAt: number
}

export type ProjectInput = Pick<Project, 'name' | 'instructions' | 'folders' | 'url'>

export interface ProjectList {
  projects: Project[]
  /** Sessions put in a project by hand: session id → project id ('' = kept out of every project). */
  assigned: Record<string, string>
}

export type Block =
  | { kind: 'text'; text: string }
  | { kind: 'thinking'; text: string }
  | { kind: 'tool_use'; id: string; name: string; input: unknown }
  | { kind: 'tool_result'; toolUseId: string; content: string; isError: boolean; /** Screenshots and recordings the call returned or wrote to disk */ media?: MediaRef[] }
  | { kind: 'image'; mediaType: string; /** sb-media: or data: URL, when the transcript holds the image itself */ src?: string }
  | { kind: 'file'; name: string; mediaType: string }

/** An image or video the UI can load. */
export interface MediaRef {
  kind: 'image' | 'video'
  /** sb-media: URL (see main/media.ts), or data: if it couldn't be cached */
  src: string
  name: string
}

/** Tokens one API message used, as the API reports them. */
export interface TokenUsage {
  input: number
  output: number
  cacheRead: number
  cacheWrite: number
}

export interface TranscriptItem {
  /** Message id (assistant blocks with the same id are merged in the UI). */
  id: string
  role: 'user' | 'assistant' | 'notice'
  blocks: Block[]
  ts: number
  accountId?: string | null
  level?: 'info' | 'warn' | 'error'
  /** A notice about what this folder brings along: with a button to decide. */
  folder?: string
  /** For a turn that failed at the API (auth, rate limit…). */
  apiError?: string | null
  /** Assistant messages: the tokens this API message used. */
  usage?: TokenUsage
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
  /** That path is outside the session's folder. The CLI also names ones inside, such as a protected file. */
  blockedOutside?: boolean
  /** The CLI's own wording, when it gives one. */
  title: string | null
  displayName: string | null
  description: string | null
  /** Why the CLI is asking: mode, rule, safetyCheck, workingDir, hook, classifier, other… */
  decisionType: string | null
  mcpServer: string | null
  /** The agent that asks, when it isn't Claude itself. */
  agent: string | null
  /** A connector asks the user for something, instead of Claude asking to use a tool. */
  elicit?: Elicitation
  createdAt: number
}

/** What a connector asks for: a form to fill in, or a page to open. */
export interface Elicitation {
  server: string
  message: string
  mode: 'form' | 'url'
  url: string | null
  /** JSON schema of the form: an object with simple properties. */
  schema: { properties?: Record<string, any>; required?: string[] } | null
  /** The order to show the fields in. */
  order: string[]
}

export type PermissionDecision =
  | { behavior: 'allow'; always?: boolean; updatedInput?: Record<string, unknown> }
  | { behavior: 'deny'; message?: string }

export type RuntimeStatus = 'idle' | 'starting' | 'running' | 'waiting' | 'error'

export type ConnectorStatus = 'connected' | 'pending' | 'needs-auth' | 'failed' | 'disabled' | 'not-started'

/** A connector (MCP server), as sessions in one folder see it on one account. */
export interface Connector {
  /** The CLI's name for it. */
  name: string
  status: ConnectorStatus
  /**
   * Where it was set up: on claude.ai, by a plugin, in regular Claude Code for every folder or for
   * this one, in the folder's .mcp.json, or only in this account's own settings.
   */
  source: 'claude.ai' | 'plugin' | 'everywhere' | 'here' | 'folder' | 'account'
  /** The command or address behind it. */
  target: string
  tools: { name: string; readOnly: boolean }[]
  error: string | null
  /** Its sign-in page is open in the browser. */
  signingIn: boolean
}

export interface PluginInfo {
  /** name@marketplace */
  id: string
  name: string
  description: string
  version: string
  marketplace: string
  enabled: boolean
  /** Installed for every folder, so Switchboard can update and remove it. */
  managed: boolean
  /** What it adds: "2 commands, 1 connector". */
  adds: string
}

/** A plugin that can be installed. */
export interface PluginOffer {
  id: string
  name: string
  description: string
  version: string
  marketplace: string
  /** Its page, when the marketplace gives one. */
  url: string | null
  installed: boolean
}

/** Settings → Plugins & connectors: what sessions get in one folder on one account. */
/** Something a folder brings along that Claude Code would run (see main/folderPrograms.ts). */
export interface FolderProgram {
  kind: 'hook' | 'connector' | 'plugin' | 'setting' | 'text' | 'unread'
  name: string
  /** The command or address, or what there is to say about it. */
  run: string
  /** The file it's from. */
  file: string
}

export interface FolderLook {
  /** none: it brings nothing. ask: the user hasn't decided, or it's something else now. */
  state: 'none' | 'trusted' | 'without' | 'ask'
  items: FolderProgram[]
  /** Stands for exactly these programs. */
  print: string
  /** It was decided before, for other programs. */
  changed: boolean
}

export interface ExtensionsState {
  accountId: string | null
  cwd: string
  loading: boolean
  error: string | null
  connectors: Connector[]
  plugins: PluginInfo[]
  /** What the folder brings along, and whether it may run. */
  folder: FolderLook | null
  /** What's being installed, removed or changed right now. */
  busy: string | null
}

/** A connector to add for every account. */
export interface ConnectorInput {
  name: string
  kind: 'stdio' | 'http'
  /** stdio: the program and its arguments, one line. */
  command: string
  /** http: its address. */
  url: string
  /** Environment variables (stdio) or request headers (http), one NAME=value or Name: value per line. */
  extra: string
  /** Only in this folder; otherwise in every folder. */
  here: boolean
}

/** A command or skill a session can run with "/". */
export interface SlashCommand {
  name: string
  description: string
  argumentHint: string
}

/** A sub-agent Claude started with its Agent tool. */
export interface AgentRun {
  /** Id of the Agent tool call that started it; the agent's own messages are filed under it. */
  toolUseId: string
  /** The CLI's id for it, once known. Needed to stop it. */
  taskId: string | null
  description: string
  type: string
  status: 'running' | 'completed' | 'failed' | 'stopped'
  /** Keeps working after Claude's own turn ends. */
  background: boolean
  tokens: number
  toolUses: number
  startedAt: number
  endedAt: number | null
  /** The agent that started it (its tool call), when it wasn't Claude itself. */
  by?: string
}

/** What the message box sets for a session, apart from the message. */
export type SessionPrefs = Pick<SendRequest, 'model' | 'effort' | 'permissionMode' | 'accountId' | 'fast'>

/** A session that a usage limit stopped, and that gets a message to carry on when it has reset. */
export interface Continuing extends Omit<SessionPrefs, 'accountId'> {
  /** When the message goes out. */
  at: number
  accountId: string
  /** The limit, in the CLI's words: five_hour, seven_day… Or 'busy': Anthropic's servers have no room. Or 'closed': Switchboard was closed in the middle. */
  limit: string
  /** How often the message went out already and the limit was still there. */
  tries: number
}

/** A message that waits for its turn. What was picked for it stays as it was when it was sent off. */
export interface QueuedMessage extends SessionPrefs {
  id: string
  text: string
  /** The names of its attachments. */
  files: string[]
  /** When it was sent off. */
  at: number
  state: 'waiting' | 'sending'
  /**
   * Why it doesn't go out by itself any more, until the user says so: they pressed Stop or Pause, the turn before
   * it failed, going on after a limit is turned off, the limit reset too long ago, Switchboard was closed in
   * the middle of the turn before, or while this one was being sent.
   */
  held: 'stopped' | 'failed' | 'off' | 'late' | 'closed' | 'unsure' | null
  /** Why it can't go out. Unless it's held, it's tried again. */
  problem: string | null
}

export interface SessionQueue {
  messages: QueuedMessage[]
  /** The usage limit the next one waits for: when it goes out, on which account, and the limit in the CLI's words. */
  waits: { at: number; accountId: string; limit: string } | null
}

export interface SessionRuntime {
  sessionId: string
  /** See SessionSummary.outside. */
  outside?: boolean
  /** The permission mode it changed to on the way, by the user or by Claude Code (after a plan, for example). */
  mode?: PermissionMode | null
  status: RuntimeStatus
  accountId: string | null
  model: string | null
  procId: string | null
  /** Text streamed so far for the assistant block being written. */
  partial: string
  pending: PermissionRequest[]
  startedAt: number | null
  /** Agents Claude started in this session, oldest first: the ones working now and recent ones. */
  agents: AgentRun[]
  /** Background tasks (shells, agents) the CLI is still running, which can outlast its turn. */
  backgroundTasks: number
  /** Waiting for a usage limit to reset. */
  continuing: Continuing | null
}

export type TaskShell = 'bash' | 'powershell'

/** Something that runs in the background, in any session. */
export interface BackgroundTask {
  id: string
  /** The user started it in the panel; the others are Claude's. */
  own: boolean
  kind: 'shell' | 'agent'
  sessionId: string
  /** The session's folder, where a command of the user runs. */
  cwd: string
  /** Its session works on something from outside: nothing can be started there. */
  outside: boolean
  title: string
  /** Null for an agent, and for a command Switchboard didn't see start. */
  command: string | null
  shell: TaskShell | null
  startedAt: number
  endedAt: number | null
  status: 'running' | 'completed' | 'failed' | 'stopped'
  /** The user pressed Stop, and it hasn't ended yet. */
  stopping: boolean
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

/** A file or image sent with a message. */
export type Attachment =
  | { kind: 'image'; name: string; mediaType: string; /** base64, no data: prefix */ data: string }
  | { kind: 'pdf'; name: string; mediaType: 'application/pdf'; data: string }
  | { kind: 'text'; name: string; mediaType: string; text: string; path: string | null }
  /** Anything Claude can't read inline: passed as a path for Claude to open with its tools. */
  | { kind: 'path'; name: string; mediaType: string; path: string }

export interface SendRequest {
  sessionId: string | null
  cwd: string
  text: string
  attachments: Attachment[]
  model: string
  effort: Effort
  permissionMode: PermissionMode
  /** Force a specific account for this session (null = automatic). */
  accountId: string | null
  /** Fast mode (--settings fastMode), for models that support it. */
  fast: boolean
  /** New sessions: the project to put it in ('' = none). Left out, its folder decides. */
  projectId?: string
  /**
   * Send into the turn that's running instead of refusing: the CLI hands the message to
   * Claude at its next step, in the same turn.
   */
  interject?: boolean
  /** Give this session to the studio's workers, each part by their main skill. It stays with them until it's taken away. */
  office?: boolean
}

export interface ModelOption {
  value: string
  label: string
  description: string
  /** The model id an alias resolves to, e.g. opus → claude-opus-5-6. */
  resolved?: string
  /** Effort levels the model accepts; empty = no effort control. */
  efforts?: string[]
  fast?: boolean
}

/** A theme file in the themes folder. */
export interface ThemeFileEntry {
  /** 'file:<file name>' */
  id: string
  file: string
  /** Parsed JSON, or null when the file isn't valid JSON. */
  data: unknown
  error: string | null
  mtime: number
}

export interface AppInfo {
  claudePath: string | null
  claudeVersion: string | null
  /** The CLI is too old to offer NEWEST_MODELS. */
  claudeOutdated: boolean
  dataDir: string
  platform: string
  /** How this computer writes times, dates and money. */
  region: Region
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
  /** Something to say in the window, for a few seconds. */
  | { type: 'notice'; text: string }
  | { type: 'info'; info: AppInfo }
  | { type: 'fieldMenu'; menu: FieldMenu }
  /** A dictionary couldn't be downloaded, or is there after all. */
  | { type: 'spelling' }
  | { type: 'accounts'; accounts: AccountView[] }
  | { type: 'sessions'; sessions: SessionSummary[] }
  | ({ type: 'projects' } & ProjectList)
  /** `agent`: the message belongs to that sub-agent (its Agent tool call's id), not the main conversation. */
  | { type: 'item'; sessionId: string; item: TranscriptItem; agent?: string }
  /** Final token counts for an assistant message, which arrive after its content. */
  | { type: 'usage'; sessionId: string; messageId: string; usage: TokenUsage }
  | { type: 'runtime'; runtime: SessionRuntime }
  /** A session's waiting messages, null when there are none left. `gone`: it never began, so now there's no session either. */
  | { type: 'queue'; sessionId: string; queue: SessionQueue | null; gone: boolean }
  /** Before a message goes out, Switchboard looks whether accounts are still at their limit. '' for a new session. */
  | { type: 'checkingUsage'; sessionId: string; on: boolean }
  | { type: 'log'; entry: LogEntry }
  | { type: 'tasks'; tasks: BackgroundTask[] }
  | { type: 'settings'; settings: Settings }
  | { type: 'models'; models: ModelOption[] }
  | { type: 'themes'; themes: ThemeFileEntry[] }
  | { type: 'update'; state: UpdateState }
  | { type: 'extensions'; state: ExtensionsState }
  | { type: 'office'; office: string; state: OfficeState }
  /** What everybody in the studio is doing, by worker id; the manager is 'manager'. */
  | { type: 'officeLive'; office: string; live: Record<string, Live> }
  /** Somebody changed a file (its whole path): what api.office.repo() says is out of date. */
  | { type: 'officeRepo'; office: string; path: string }
  /** Which offices there are, and which sessions stay where. */
  | { type: 'offices'; list: OfficeList }
  /** What a studio may reach on the network, or something it was refused. The full edition only. */
  | { type: 'network'; state: NetworkState }
  /** A project's channels, comments and drafts. The full edition only. */
  | { type: 'outreach'; state: OutreachState }
  /** A project's milestones and issues. The full edition only. */
  | { type: 'board'; state: BoardState }
  /** The video being made; null when it's over, however it ended. The full edition only. */
  | { type: 'video'; progress: VideoProgress | null }
  /** Something in a project's list of videos changed (api.videos.list). The full edition only. */
  | { type: 'videos'; project: string }

/** The newest models, and the first Claude Code version that has them. Older versions can't list or run them. */
export const NEWEST_MODELS = { names: 'Opus 5.6 and Sonnet 5.6', since: '2.1.354' }

const ALL_EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max']

/** Shown until an account reports the CLI's own list. */
export const DEFAULT_MODELS: ModelOption[] = [
  { value: 'default', label: 'Default (recommended)', description: 'The CLI default model', efforts: ALL_EFFORTS },
  { value: 'opus', label: 'Opus', description: 'For complex work and everyday tasks', efforts: ALL_EFFORTS, fast: true },
  { value: 'fable', label: 'Fable', description: 'Most capable, for the hardest tasks', efforts: ALL_EFFORTS },
  { value: 'sonnet', label: 'Sonnet', description: 'Most efficient for simpler tasks', efforts: ALL_EFFORTS },
  { value: 'haiku', label: 'Haiku', description: 'Fastest for quick answers', efforts: ALL_EFFORTS }
]

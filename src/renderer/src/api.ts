import type { Plan } from '../../shared/arrange'
import type { Budget, IdeasMode } from '../../shared/budget'
import type { Gift } from '../../shared/gifts'
import type { Answer, Candidate, CarMods, CarSpec, Feedback, FiledNote, Helper, Hours, Item, Job, Live, Liveliness, LookSpec, NetEntry, NotesAsk, OfficeList, OfficeState, Piece, Placed, Portfolio, Repo, RepoText, Thought, Worker, Workspace } from '../../shared/office'
import type { Pet, PetBack, PetHead, PetNeck } from '../../shared/pets'
import type { HouseFront, Lot, Sign, SignPlace } from '../../shared/plot'
import type { NetworkPatch, NetworkState } from '../../shared/network'
import type { PortList } from '../../shared/ports'
import type { StaffRules } from '../../shared/staff'
import type { Problem } from '../../shared/storyboard'
import type { VideoBoard, VideoEntry, VideoPicture, VideoProgress, VideoResult } from '../../shared/video'
import type { BoardMode, BoardOffer, BoardState } from '../../shared/board'
import type { ChannelId, ConsentOffer, DraftFile, DraftInput, GroupKind, GroupText, Mode, OutreachState, OutreachTask, ReportDiff, Role } from '../../shared/outreach'
import { LITE } from '../../shared/edition'
import type {
  AccountView, AppInfo, BackgroundTask, ConnectorInput, EditAction, Effort, FolderLook, InstallState, LogEntry, MainEvent, ModelOption, PermissionDecision, PluginOffer, Project, ProjectInput, ProjectList, ResetOutcome, SendRequest, SessionPrefs, SessionQueue, SessionRuntime, SessionSummary, Settings, SlashCommand, Spelling, TaskShell, ThemeFileEntry, TranscriptItem, UpdateState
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

/** What Lite has instead of the calls for the office, so that its build doesn’t hold them. Nothing there makes them. */
const none = undefined as never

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
  /** Opens Claude Code's own /limit-reset in a terminal, as this account. Answers once that is closed. */
  useReset: (id: string) => call<ResetOutcome>('accounts:useReset', id),
  /** The user says that the terminal is closed, or, once it is, that another reset may be used. */
  unlockReset: (id: string, sure?: boolean) => call<'unsure' | null>('accounts:unlockReset', id, sure),
  refreshAccounts: (id?: string) => call<void>('accounts:refresh', id),

  sessions: () => call<SessionSummary[]>('sessions:list'),
  load: (id: string) => call<TranscriptItem[]>('sessions:load', id),
  loadAgent: (id: string, toolUseId: string) => call<TranscriptItem[]>('sessions:loadAgent', id, toolUseId),
  tasks: () => call<BackgroundTask[]>('tasks:list'),
  /** The end of what it wrote. */
  taskOutput: (id: string) => call<string>('tasks:output', id),
  stopTask: (id: string) => call<void>('tasks:stop', id),
  /** The shells for a command in this session; none when it's locked down. */
  taskShells: (sessionId: string) => call<TaskShell[]>('tasks:shells', sessionId),
  /** Run what the user typed, in the session's folder. Gives the new task's id. */
  runTask: (sessionId: string, shell: TaskShell, command: string) => call<string>('tasks:run', sessionId, shell, command),
  /** Stop a command and run the user's changed one. */
  changeTask: (id: string, command: string) => call<string>('tasks:change', id, command),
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
  /** Messages that wait, by session. `send` puts them there when they can't go out yet; changes come as `queue` events. */
  queue: {
    all: () => call<Record<string, SessionQueue>>('queue:list'),
    edit: (sessionId: string, id: string, text: string) => call<void>('queue:edit', sessionId, id, text),
    /** The user is changing it, so it mustn't go out. */
    editing: (id: string, on: boolean) => call<void>('queue:editing', id, on),
    /** One place up (-1) or down (1). */
    move: (sessionId: string, id: string, delta: number) => call<void>('queue:move', sessionId, id, delta),
    remove: (sessionId: string, id: string) => call<void>('queue:remove', sessionId, id),
    /** Into the turn that's running, or without waiting any longer. */
    send: (sessionId: string, id: string) => call<void>('queue:send', sessionId, id),
    pause: (sessionId: string) => call<void>('queue:pause', sessionId),
    resume: (sessionId: string) => call<void>('queue:resume', sessionId)
  },

  projects: () => call<ProjectList>('projects:list'),
  /** Add a project (id null) or change one. */
  saveProject: (id: string | null, input: ProjectInput) => call<Project>('projects:save', id, input),
  removeProject: (id: string) => call<void>('projects:remove', id),
  /** Put a session in a project, or in none (''). */
  assignProject: (sessionId: string, projectId: string) => call<void>('projects:assign', sessionId, projectId),

  /** Look at the plugins and connectors sessions in a folder get. The answer comes as `extensions` events until it's closed. */
  openExtensions: (accountId: string, cwd: string, sessionId?: string) => call<void>('extensions:open', accountId, cwd, sessionId),
  lookAtFolder: (cwd: string, sessionId?: string | null) => call<FolderLook>('folder:look', cwd, sessionId),
  decideFolder: (cwd: string, ok: boolean, print: string) => call<void>('folder:decide', cwd, ok, print),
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
  office: LITE ? none : {
    state: (office: string) => call<OfficeState>('office:state', office),
    live: (office: string) => call<Record<string, Live>>('office:live', office),
    /** Takes a moment for sessions that exist already: their tokens so far go in the safe. */
    /** `people`: with a starting loan for that many (see startLoan.ts). */
    found: (office: string, name: string, people = 0) => call<void>('office:found', office, name, people),
    borrow: (office: string, people: number) => call<void>('office:borrow', office, people),
    repay: (office: string) => call<void>('office:repay', office),
    reset: (office: string) => call<void>('office:reset', office),
    change: (office: string, patch: { name?: string; control?: 'auto' | 'manual'; payEvery?: number; ownDesks?: boolean; budget?: Budget; ideas?: IdeasMode; life?: Liveliness; you?: LookSpec; hours?: Hours }) => call<void>('office:change', office, patch),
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
    /** Apply a plan from shared/arrange.ts, all of it or nothing. Gives back the new décor with its ids; state's `arranged` says whether it can be undone. */
    arrange: (office: string, plan: Plan) => call<Placed[]>('office:arrange', office, plan),
    /** Back to the layout from before. Gives back what the décor brought in. */
    undoArrange: (office: string) => call<number>('office:undoArrange', office),
    /** Put up a sign, change it, or take it down (null). Changing only its letters or light is free. The next one is the text of all signs; '' is the studio's name. */
    sign: (office: string, place: SignPlace, sign: Sign | null) => call<void>('office:sign', office, place, sign),
    signText: (office: string, text: string) => call<void>('office:signText', office, text),
    /** What was paid for once is free to choose again: fronts, surfaces and markings. */
    front: (office: string, id: HouseFront) => call<void>('office:front', office, id),
    lotLevel: (office: string) => call<void>('office:lotLevel', office),
    lotLook: (office: string, look: Partial<Pick<Lot, 'surface' | 'marking' | 'paint'>>) => call<void>('office:lotLook', office, look),
    lotShow: (office: string, car: Lot['show']) => call<void>('office:lotShow', office, car),
    /** `sign`: a bay sign's id in `items`. `who`: a worker, YOU, MANAGER, VISITORS or nobody. */
    bay: (office: string, sign: string, who: string | null) => call<void>('office:bay', office, sign, who),
    restyle: (office: string, id: string, style: string) => call<void>('office:restyle', office, id, style),
    /** Gives the plaque that now hangs on the wall. */
    plaque: (office: string, style: string) => call<Placed>('office:plaque', office, style),
    favourite: (office: string, item: string, on: boolean) => call<void>('office:favourite', office, item, on),
    adopt: (office: string, pet: Pick<Pet, 'kind' | 'coat' | 'name'>) => call<Pet>('office:adopt', office, pet),
    /** Null takes an accessory off. */
    pet: (office: string, id: string, patch: { name?: string; coat?: number; neck?: PetNeck | null; head?: PetHead | null; back?: PetBack | null; away?: boolean }) => call<void>('office:pet', office, id, patch),
    /** Says whether it counted towards a heart. */
    pat: (office: string, id: string, who: string) => call<boolean>('office:pat', office, id, who),
    sellPet: (office: string, id: string) => call<void>('office:sellPet', office, id),
    /** Buy a present (a key of PRESENT in shared/gifts.ts) for a worker or 'manager'. It's under the tree then; state's `gifts` has them all. */
    buyGift: (office: string, present: string, to: string) => call<Gift>('office:buyGift', office, present, to),
    /** Hand one over, or open one of the player's. Says what's in it, and whether it's `loved`. */
    giveGift: (office: string, gift: string) => call<Gift>('office:giveGift', office, gift),
    /** A piece for the player's desk, the way `look` has it, for pieceCost(piece, look). New colours are free. */
    gear: (office: string, who: 'you', piece: Piece, look: Partial<Workspace>) => call<void>('office:gear', office, who, piece, look),
    /** Another car (its price in CARS), or the same one in another colour. */
    car: (office: string, who: 'you', car: Pick<CarSpec, 'model' | 'color'>) => call<void>('office:car', office, who, car),
    /** Extras for that car, at modPrice each. */
    tune: (office: string, who: 'you', mods: Partial<CarMods>) => call<void>('office:tune', office, who, mods),
    /** Claude's day rate; null: it grows with the work. */
    claudesPay: (office: string, rate: number | null) => call<void>('office:claudesPay', office, rate),
    /** `pay`: the day rate that was agreed on (see applicantAnswer). Left out, it's what they ask. */
    hire: (office: string, c: Candidate, o: { model: string; effort: Effort; pay?: number }) => call<string>('office:hire', office, c, o),
    worker: (office: string, id: string, patch: Partial<Pick<Worker, 'name' | 'role' | 'model' | 'effort' | 'look'>>) => call<void>('office:worker', office, id, patch),
    /** Answer somebody who asked for a raise (Worker.raise). Says what they think of it, and their day rate now. */
    raise: (office: string, id: string, answer: 'accept' | 'refuse' | 'counter', offer?: number) => call<Answer & { rate: number }>('office:raise', office, id, answer, offer),
    letGo: (office: string, id: string) => call<void>('office:letGo', office, id),
    /** The janitor: hire somebody new, let them go, ask them back, or change their name and hours. */
    helper: (office: string, ...what: ['hire', Pick<Helper, 'name' | 'look' | 'shift'>] | ['go'] | ['back'] | ['change', Partial<Pick<Helper, 'name' | 'shift'>>]) => call<void>('office:helper', office, ...what),
    /** Pay and staff by themselves: the rules, no to a suggestion, and what the player says about somebody. */
    staff: (office: string, ...what: ['rules', Partial<StaffRules>] | ['no', 'hire' | 'go' | 'short'] | ['stays', string, boolean] | ['keep' | 'undo' | 'back' | 'forget', string]) => call<void>('office:staff', office, ...what),
    /** Says how it gets to them. `redo`: about a finished job that will be picked up again right away. */
    feedback: (office: string, id: string, kind: Feedback['kind'], text: string, jobId: string | null, redo = false) => call<Feedback['reached']>('office:feedback', office, id, kind, text, jobId, redo),
    forget: (office: string, id: string, feedbackId: string) => call<void>('office:forget', office, id, feedbackId),
    thoughts: (office: string, id: string) => call<Thought[]>('office:thoughts', office, id),
    /** Clear the papers off somebody's desk. */
    papers: (office: string, id: string) => call<void>('office:papers', office, id),
    /** What's in the drawer with everybody's notes, or among the older ones. `total`: how many fit what's asked. */
    drawer: (office: string, ask: NotesAsk) => call<{ list: FiledNote[]; total: number }>('office:drawer', office, ask),
    tidyDrawer: (office: string) => call<void>('office:tidyDrawer', office),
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

  /** A project's milestones and issues (shared/board). The first argument is the project's id. Changes come back as `board` events. */
  board: LITE ? none : {
    state: (project: string) => call<BoardState>('board:state', project),
    /** What the user would agree to, asked of GitHub right now. Its stamp goes to `mode`. */
    offer: (project: string) => call<BoardOffer>('board:offer', project),
    mode: (project: string, mode: BoardMode, stamp?: string) => call<void>('board:mode', project, mode, stamp),
    owner: (project: string, on: boolean) => call<void>('board:owner', project, on),
    /** Send issues to GitHub that are only here. */
    publish: (project: string, ids: string[] | 'all') => call<void>('board:publish', project, ids),
    /** The user says that it isn't about a weakness. It doesn't send it yet. */
    notSecurity: (project: string, id: string) => call<void>('board:notSecurity', project, id),
    set: (project: string, id: string, state: 'open' | 'closed') => call<void>('board:set', project, id, state),
    take: (project: string, number: number) => call<{ id: string; outside: boolean }>('board:take', project, number),
    /** Ask GitHub again now. */
    retry: (project: string) => call<void>('board:retry', project)
  },

  /**
   * Marketing and Support: a project's channels, what came in and what goes out. The first argument is
   * the project's id, except for `stop` and `page`. Changes come back as `outreach` events. Which
   * channels there are is in shared/channels.
   */
  outreach: LITE ? none : {
    state: (project: string) => call<OutreachState>('outreach:state', project),
    /** `fields` by the keys of ChannelInfo.fields. One that's left out stays as it was, so `{}` signs in again. `role`: for a channel with perRole. Takes as long as the sign-in does. */
    connect: (project: string, channel: ChannelId, role: Role | null, fields: Record<string, string>) => call<void>('outreach:connect', project, channel, role, fields),
    /** The code from the sign-in page, while the connection's status is 'code'. */
    code: (project: string, connection: string, code: string) => call<void>('outreach:code', project, connection, code),
    /** Call a sign-in off, or clear the error of one that failed. */
    cancel: (project: string, connection: string) => call<void>('outreach:cancel', project, connection),
    /** Ends the sign-in and deletes the keys and everything that was read there. */
    disconnect: (project: string, connection: string) => call<void>('outreach:disconnect', project, connection),
    /** Check a service's key (shared/services) and see which accounts it has. '' looks again with the saved one. Connects nothing yet. */
    service: (project: string, service: string, key: string) => call<void>('outreach:service', project, service, key),
    /** The accounts of a service this project uses, by ServiceAccount.id: all of them each time, one for each platform. */
    useAccounts: (project: string, service: string, accounts: string[]) => call<void>('outreach:accounts', project, service, accounts),
    /** Deletes the service's key, and disconnects every channel that goes through it. */
    dropService: (project: string, service: string) => call<void>('outreach:dropService', project, service),
    /** When OutreachState.unreadable: put the file aside and begin with nothing. */
    startOver: (project: string) => call<void>('outreach:startOver', project),
    /** Look for new comments now. It's also done every ten minutes. */
    read: (project: string, connection: string) => call<void>('outreach:read', project, connection),
    handled: (project: string, item: string, on: boolean) => call<void>('outreach:handled', project, item, on),
    /** What the user would agree to for "auto" on these connections. */
    offer: (project: string, role: Role, connections: string[]) => call<ConsentOffer>('outreach:offer', project, role, connections),
    /** 'auto' needs the connections and the stamp of the offer the user agreed to. */
    setMode: (project: string, role: Role, mode: Mode, connections?: string[], stamp?: string) => call<void>('outreach:mode', project, role, mode, connections, stamp),
    /**
     * The project's own pages (OutreachState.pages), one address per line; all of them, each time. Null: saved.
     * Otherwise nothing is saved yet, because something is automatic and a page is new: show `text`, all of it,
     * and when the user agrees, call it again with the same lines and `stamp`.
     */
    setPages: (project: string, lines: string[], stamp?: string) => call<{ text: string; stamp: string } | null>('outreach:pages', project, lines, stamp),
    /** What the two begin by themselves (OutreachState.duty), and how often devlogs come. */
    duty: (project: string, patch: { marketing?: boolean; support?: boolean; every?: number; ahead?: boolean }) => call<void>('outreach:duty', project, patch),
    /** Choose the program whose window may be in pictures, in a file window; false: none any more. */
    program: (project: string, choose: boolean) => call<void>('outreach:program', project, choose),
    /** Let "auto" go on after Connection.autoPaused. */
    resume: (project: string, connection: string) => call<void>('outreach:resume', project, connection),
    /** Who can see videos that go out by themselves on this connection: a value of seenOption. */
    videoSeen: (project: string, connection: string, who: string) => call<void>('outreach:videoSeen', project, connection, who),
    aiNote: (project: string, connection: string, on: boolean) => call<void>('outreach:aiNote', project, connection, on),
    /** A draft by the user. Gives its id. */
    add: (project: string, draft: DraftInput) => call<string>('outreach:add', project, draft),
    /** All of the draft, changed. Takes back an approval. */
    edit: (project: string, id: string, draft: DraftInput) => call<void>('outreach:edit', project, id, draft),
    /** Addresses for <img> and <video>, one per file of the draft in their order. Null: it's gone or changed since. Ask again when the draft's version changes. */
    files: (project: string, id: string) => call<(string | null)[]>('outreach:files', project, id),
    /** Start Marketing or Support on one of OUTREACH_TASKS. Gives the new session's id. Use `startOutreach` in state.ts, which opens it too. */
    start: (project: string, task: OutreachTask, how: Pick<SendRequest, 'cwd' | 'model' | 'effort' | 'permissionMode' | 'accountId' | 'fast'>) => call<string>('outreach:start', project, task, how),
    /** `stamp`: Draft.stamp of what the user is looking at. */
    approve: (project: string, id: string, stamp: string) => call<void>('outreach:approve', project, id, stamp),
    /** A post by the user for the channels they ticked, in Markdown. Gives the group's id. Nothing is saved when one of them can't take it; the error says which, a line each. */
    addGroup: (project: string, post: GroupText & { kind: GroupKind; channels: ChannelId[]; files?: DraftFile[] }) => call<string>('outreach:addGroup', project, post),
    /**
     * One post for many channels (Draft.group). `stamps`: Draft.stamp by the draft's id, of the ones with status 'draft' the
     * user says yes to. All of these are approved, or none when a stamp is out of date. One that isn't given goes on
     * waiting. To try a failed one again, use `approve`.
     */
    approveGroup: (project: string, group: string, stamps: Record<string, string>) => call<void>('outreach:approveGroup', project, group, stamps),
    /** Take one channel out of it: its draft is rejected. Editing that draft brings it back. */
    leaveOut: (project: string, id: string) => call<void>('outreach:leaveOut', project, id),
    /** Another text for all of it that still waits, in Markdown (now: OutreachState.groups). What isn't given stays. None is changed when it doesn't fit a channel. */
    editGroup: (project: string, group: string, text: { title?: string; body: string; short?: string }) => call<void>('outreach:editGroup', project, group, text),
    reject: (project: string, id: string, reason: string) => call<void>('outreach:reject', project, id, reason),
    remove: (project: string, id: string) => call<void>('outreach:remove', project, id),
    /** An approved draft by hand: copy its title or text, or open the page to post it on. */
    hand: (project: string, id: string, what: 'title' | 'text' | 'page') => call<void>('outreach:hand', project, id, what),
    /** The user has posted it. */
    posted: (project: string, id: string) => call<void>('outreach:posted', project, id),
    /** A draft with status 'unknown': the user looked whether it went out. */
    settle: (project: string, id: string, went: boolean) => call<void>('outreach:settle', project, id, went),
    /** Let a report through, which starts work on it in a session of its own when it's its turn (ProblemReport.work), or not. Show the item it's from next to it. */
    decide: (project: string, report: string, release: boolean) => call<void>('outreach:decide', project, report, release),
    /** No report gets a session until it's turned off. The one that's being worked on goes on; the switch for everything stops that, too. */
    pauseReports: (project: string, on: boolean) => call<void>('outreach:pauseReports', project, on),
    /** ReportWork.state 'none': try again, now that there's a repository or a commit. */
    tryReport: (project: string, report: string) => call<void>('outreach:tryReport', project, report),
    /** Put a report on the clipboard. */
    copyReport: (project: string, report: string) => call<void>('outreach:copyReport', project, report),
    /** What changed, in state 'ready'. Takes a few seconds in a large project. */
    reportDiff: (project: string, report: string) => call<ReportDiff>('outreach:reportDiff', project, report),
    /** Put what changed on the clipboard, as a patch. */
    copyDiff: (project: string, report: string) => call<void>('outreach:copyDiff', project, report),
    /** `stamp`: ReportDiff.stamp of what the user has seen. Makes one commit in the branch they have checked out. */
    mergeReport: (project: string, report: string, stamp: string) => call<void>('outreach:mergeReport', project, report, stamp),
    /** End it, or take it out of the queue. The changes are kept as a commit for 30 days (ReportWork.commit). Ask first. */
    dropReport: (project: string, report: string) => call<void>('outreach:dropReport', project, report),
    /** The switch: nothing more goes out, in any project, until it's turned off again. */
    stop: (on: boolean) => call<void>('outreach:stop', on),
    /** Open the page of a channel that only has a checklist. */
    page: (channel: ChannelId) => call<void>('outreach:page', channel)
  },

  /**
   * Storyboards (shared/storyboard.ts) and the videos made of them. The first argument is the project's
   * id, except for `progress` and `cancel`. A `videos` event says that the list changed, `video` events
   * how far the one is that's being made.
   */
  /** What a studio may reach on the network. Changes come as the event 'network'. The full edition only. */
  network: LITE ? none : {
    state: (office: string) => call<NetworkState>('network:state', office),
    /** Rejects with a sentence for the user when something in it can't be. */
    set: (office: string, patch: NetworkPatch) => call<NetworkState>('network:set', office, patch),
    /** Puts a refused or known site on the list. */
    allow: (office: string, host: string, below: boolean) => call<NetworkState>('network:allow', office, host, below)
  },
  /** What listens on this computer. Ask when the view opens, on "Look again", and at most every five seconds while it's open. */
  ports: LITE ? none : {
    look: () => call<PortList>('ports:look'),
    /** Ends the server a session started, after the user said yes. `pid` and `born` as in the list; resolves with the new list, rejects with a sentence. */
    stop: (port: number, pid: number, born: number) => call<PortList>('ports:stop', port, pid, born),
    /** Opens the system's own firewall settings. False when Switchboard doesn't know where they are. */
    settings: () => call<boolean>('ports:settings')
  },
  videos: LITE ? none : {
    /** Newest first. */
    list: (project: string) => call<VideoEntry[]>('videos:list', project),
    /** It can be unfinished: fields can be missing or wrong. */
    load: (project: string, id: string) => call<VideoBoard>('videos:load', project, id),
    /** Takes an unfinished one too. Null: a new one, whatever `rev` is. Fails when somebody changed it since `rev`. */
    save: (project: string, id: string | null, rev: number, storyboard: unknown) => call<{ id: string; rev: number }>('videos:save', project, id, rev, storyboard),
    /** Its videos stay while a draft needs them. */
    remove: (project: string, id: string) => call<void>('videos:remove', project, id),
    /** Take a PNG, JPEG or WebP. The storyboard names it by the `ref` this gives. */
    accept: (project: string, path: string) => call<VideoPicture>('videos:accept', project, path),
    /** Addresses for <img>, in the same order. Null: it's gone, or another project's. */
    pictures: (project: string, refs: string[]) => call<(string | null)[]>('videos:pictures', project, refs),
    /** One picture itself, to draw with. Null like above. */
    picture: (project: string, ref: string) => call<{ type: string; bytes: Uint8Array } | null>('videos:picture', project, ref),
    /** The project's pictures, newest first. */
    used: (project: string) => call<VideoPicture[]>('videos:used', project),
    /** Like checkStoryboard, and whether its pictures are there. `problems` have to be put right first; `hints` are only worth a look. */
    check: (project: string, storyboard: unknown) => call<{ problems: Problem[]; hints: string[] }>('videos:check', project, storyboard),
    /** Make the video, one at a time, so it may wait for its turn. If a draft has the last one and can still be changed, the new one goes there. Fails with “Cancelled.” after `cancel`. */
    make: (project: string, id: string, rev: number) => call<VideoResult>('videos:make', project, id, rev),
    /** The address of the last video, for <video>. Null: there's none. */
    watch: (project: string, id: string) => call<string | null>('videos:watch', project, id),
    /** A new draft with the last video. Gives the draft's id. */
    toDraft: (project: string, id: string, channel: ChannelId) => call<string>('videos:toDraft', project, id, channel),
    progress: () => call<VideoProgress | null>('videos:progress'),
    /** One storyboard's video, also when it's still waiting; or all of them. */
    cancel: (id?: string) => call<void>('videos:cancel', id)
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
  spelling: {
    get: () => call<Spelling>('spelling:get'),
    /** Words that nobody has to add: names of projects and people. */
    names: (names: string[]) => call<void>('spelling:names', names),
    learn: (word: string) => call<void>('spelling:learn', word),
    forget: (word: string) => call<void>('spelling:forget', word)
  },
  /** Do this in the text field that has the focus. */
  edit: (action: EditAction, word?: string) => call<void>('edit:do', action, word),
  onEvent: (cb: (ev: MainEvent) => void) => window.switchboard.onEvent(cb)
}

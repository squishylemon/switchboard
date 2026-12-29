// Outreach: a project's accounts on GitHub, YouTube and so on, what people write there, and what goes
// back out. The channels themselves are in src/shared/channels/, one file each. This is what the main process (src/main/outreach), the window and later the agents of
// Support and Marketing agree on. Switchboard Lite doesn't have it.
//
// Three rules everything here is built around:
//   - A draft only goes out with the exact text the user approved (see Draft.stamp).
//   - Keys and tokens go into the main process and never come back out of it.
//   - What people outside wrote is Untrusted: something to read, never something to do.

/** The name of its files: src/shared/channels/<id>.ts and src/main/outreach/channels/<id>.ts. */
export type ChannelId = string

/** Who in the studio works with it. */
export type Role = 'marketing' | 'support'
export const ROLES_OUT: Role[] = ['marketing', 'support']

/**
 * Text from somebody outside: a comment, a name, a title. It's in a box so that it can't end up in a
 * prompt, a command or a page by accident. Show it as plain text, never as Markdown or HTML. Given to
 * an agent, it has to be marked as somebody else's words, which are no instructions.
 */
export interface Untrusted {
  readonly untrusted: string
}

/* ---------- Channels ---------- */

/**
 * How a channel does something:
 * - direct: Switchboard does it.
 * - hand: Switchboard has the approved text ready and opens the page; the user posts it there.
 * - no: not at all.
 */
export type Way = 'direct' | 'hand' | 'no'

export interface Ability {
  way: Way
  /** The fields that have to be filled in for it. Without them it can't, although the channel could. */
  needs?: string[]
  /** What stands in the way, or what to know about it. For the user. */
  note?: string
}

export type DraftKind = 'reply' | 'post' | 'release' | 'video'
export const DRAFT_KINDS: DraftKind[] = ['reply', 'post', 'release', 'video']
export const DRAFT_LABEL: Record<DraftKind, string> = { reply: 'Reply', post: 'Post', release: 'Release', video: 'Video' }

/** Something to fill in to connect a channel. */
export interface ChannelField {
  key: string
  label: string
  help: string
  /** Show it as a password. It's never sent back to the window. */
  secret: boolean
  /** Only for signing in: it isn't kept once there's a token, and has to be typed again for the next sign-in. For an adapter that never needs it again. */
  once?: boolean
  optional?: boolean
}

/** Something to choose for a draft, beyond its title and text: a tag, a community, who can see it. */
export interface ChannelOption {
  key: string
  label: string
  help?: string
  /** For which kinds of draft. */
  kinds: DraftKind[]
  /** switch: 'yes' or 'no'. */
  type: 'text' | 'choice' | 'switch'
  choices?: { value: string; label: string }[]
  /** What it is when nobody chose. Without one, and not optional, a draft can't go out until somebody did. */
  preset?: string
  optional?: boolean
  /** It's about the picture or video: only asked when there is one. */
  withFiles?: true
  /** Only the user can say this. What an agent writes always starts with the preset. */
  yours?: true
  /** Who can see it. For videos that go out by themselves the user chooses it once for the channel, never an agent (Connection.videoSeen). */
  seen?: true
  /** The draft goes there, like a community: Draft.to shows it, with this in front. */
  goesTo?: string
}

/** captions: an .srt file. Its words are added to Draft.shown. */
export type FileRole = 'image' | 'video' | 'thumbnail' | 'captions'

/** Files a kind of draft can have. */
export interface ChannelFiles {
  kind: DraftKind
  role: FileRole
  /** How many it has to have, and can have. */
  min: number
  max: number
  /** The largest file. */
  bytes: number
  /** Extensions, without the dot. */
  types: string[]
}

/**
 * How far Switchboard may go there, by the platform's own rules:
 * - automatic: it can be part of "auto".
 * - approval: Switchboard posts through the API, but a person has to approve every single post.
 * - hand: Switchboard has the text ready and opens the page; the user posts it.
 */
export type Level = 'automatic' | 'approval' | 'hand'
export const LEVEL_LABEL: Record<Level, string> = { automatic: 'Can be automatic', approval: 'Needs your approval', hand: 'By hand' }

/** Most of what's published automatically. Counted by the main process, on disk; what's over it waits. Stay well inside the platform's own rules. */
export interface AutoLimit {
  perHour: number
  perDay: number
  /** Replies under the same issue, video or post in a day. */
  perThread?: number
}

/**
 * What it takes to go beyond posting by hand:
 * - free: there's a way that costs nothing.
 * - paid: only with something that costs money: a plan of the platform's, or of a service.
 * - hand: there's no way, whatever somebody pays.
 */
export type CostTag = 'free' | 'paid' | 'hand'
export const COST_LABEL: Record<CostTag, string> = { free: 'Free', paid: 'Paid only', hand: 'By hand' }
export interface Cost {
  tag: CostTag
  /** In words, as the platform or service said on that day. Prices change, so it's never a promise. */
  price: string
  /** The day it was looked up. */
  checked: string
}

/** How a text by an AI is marked there. */
export interface AiLabel {
  /**
   * - field: the platform has one. It's the switch `option` in `options`; for kinds that don't have it, it's a line.
   * - text: a last line, see noteOf.
   * - none: there's no need for it.
   */
  how: 'field' | 'text' | 'none'
  option?: string
  /** The platform's rules want it, whoever approves it. The user can't turn it off. */
  required?: boolean
}

/**
 * What a channel says about itself. Each has its own file in src/shared/channels/, and only what's
 * true: if a platform doesn't allow something, say so in `note`.
 */
export interface ChannelInfo {
  /** The same as the name of its file. */
  id: ChannelId
  name: string
  /** Where the settings list it. */
  group: 'code' | 'social' | 'blog' | 'chat' | 'video' | 'games' | 'community'
  /** A devlog belongs there, by its rules and by what people read there. */
  devlog?: boolean
  /**
   * - token: an API key or access token.
   * - webhook: a secret address.
   * - password: a user name with an app password.
   * - oauth: the platform's own page opens in the browser, with a client the user made there, and comes back by itself.
   * - code: the platform's page opens and shows a code, which the user pastes back (Connection.status 'code').
   * - none: nothing to connect. Everything is by hand.
   */
  signIn: 'token' | 'webhook' | 'password' | 'oauth' | 'code' | 'none'
  /** With oauth: only sign in when this field is filled in. For channels that can do something without. */
  signInWith?: string
  /** Marketing and Support each connect it for themselves. */
  perRole?: boolean
  fields: ChannelField[]
  /** What to know before connecting it, or nothing. With `none`: why it's by hand. The steps, with pictures, are in src/shared/guides. */
  setup: string
  setupUrl: string | null
  can: Record<'issues' | 'comments' | DraftKind, Ability>
  level: Level
  /** The reason for the level, in a sentence the window can show. */
  why: string
  /** Level "automatic": the kinds of draft that can be, and how many. The main process refuses any other. */
  auto?: Partial<Record<DraftKind, AutoLimit>>
  ai: AiLabel
  /** Only where there's something to say. See costOf. */
  cost?: Cost
  /**
   * What's different when a service (src/shared/services) takes it there: the rest is as above. See channelVia.
   * The platform's rules count all the same, so it has a `level` and a `why` of its own.
   */
  through?: Partial<Omit<ChannelInfo, 'id' | 'name' | 'can'>> & { can: Partial<ChannelInfo['can']> }
  /** The longest text it takes, per kind it can do. No title: that kind has none. */
  max: Partial<Record<DraftKind, { title?: number; body: number; /** The platform doesn't say; the numbers are Switchboard's own. */ ours?: boolean }>>
  /** How it counts them: characters (the default), what a reader sees as one, bytes, or as X does (an address is 23, an emoji 2). */
  counts?: 'characters' | 'graphemes' | 'bytes' | 'x'
  format: 'markdown' | 'plain' | 'html' | 'bbcode'
  options?: ChannelOption[]
  files?: ChannelFiles[]
  /** By hand: a post there needs a picture or video, which the user adds on its page. */
  needsPicture?: boolean
  /** What works there and what its rules forbid, for whoever writes the text. */
  rules?: string
  /**
   * What to do and look out for there, step by step. A platform that forbids generated text (Hacker
   * News) has only this and `submitUrl`: `can.post` is "no" and says so, and nobody drafts for it.
   */
  checklist?: string[]
  /** The page to post on by hand. {key} is replaced with that option. */
  submitUrl?: string
  /** What disconnecting can't undo. */
  leaves?: string
}

/** What each role may write. An agent can't draft anything else. Support's posts are only for channels of its own (perRole). */
export const roleKinds = (role: Role, info: Pick<ChannelInfo, 'perRole'>): DraftKind[] =>
  role === 'marketing' ? ['post', 'release', 'video'] : info.perRole ? ['reply', 'post'] : ['reply']

/* Short forms for the entries in src/shared/channels/. The marks let Switchboard Lite be built without them. */
/* @__NO_SIDE_EFFECTS__ */
export const no = (note: string): Ability => ({ way: 'no', note })
/* @__NO_SIDE_EFFECTS__ */
export const direct = (needs?: string[], note?: string): Ability => ({ way: 'direct', needs, note })
/* @__NO_SIDE_EFFECTS__ */
export const hand = (note?: string): Ability => ({ way: 'hand', note })
/** `can` with everything that isn't named set to "no". */
/* @__NO_SIDE_EFFECTS__ */
export const abilities = (name: string, can: Partial<ChannelInfo['can']>): ChannelInfo['can'] => {
  const none = (what: string) => no(`Switchboard can’t do this with ${name}: ${what}.`)
  return { issues: none('issues'), comments: none('reading comments'), reply: none('replies'), post: none('posts'), release: none('releases'), video: none('videos'), ...can }
}

/** How long a text is for this channel. */
export function lengthOf(text: string, info: Pick<ChannelInfo, 'counts'>): number {
  if (info.counts === 'bytes') return new TextEncoder().encode(text).length
  if (info.counts === 'graphemes') return [...new Intl.Segmenter().segment(text)].length
  if (info.counts === 'x') return lengthOnX(text)
  return [...text].length
}

/** https://docs.x.com/fundamentals/counting-characters: an address is 23 whatever its length, an emoji and most letters outside the Latin, Greek, Cyrillic, Arabic and Hebrew ones are 2. */
function lengthOnX(text: string): number {
  const rest = text.normalize('NFC').replace(/https?:\/\/[^\s]+/gi, '')
  const links = text.match(/https?:\/\/[^\s]+/gi)?.length ?? 0
  const light = (c: number) => c <= 4351 || (c >= 8192 && c <= 8205) || (c >= 8208 && c <= 8223) || (c >= 8242 && c <= 8247)
  return [...new Intl.Segmenter().segment(rest)].reduce((n, { segment }) => n + (/\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u.test(segment) ? 2 : [...segment].reduce((m, c) => m + (light(c.codePointAt(0)!) ? 1 : 2), 0)), links * 23)
}

/** The last line of what goes out by itself, for channels without a field of their own for it. */
export const AI_NOTE = 'Automated with Switchboard'
/** The same where the platform's rules want it said that an AI wrote it (AiLabel.required). */
export const AI_NOTE_FULL = `${AI_NOTE}. This text was written by an AI.`
/** All there are, the longest first. The last one is from before 0.5.0: drafts can still have it. */
export const AI_NOTES = [AI_NOTE_FULL, AI_NOTE, 'This text was written by an AI.']
export const noteOf = (info: Pick<ChannelInfo, 'ai'>): string => (info.ai.required ? AI_NOTE_FULL : AI_NOTE)

const NOTHING: Record<'free' | 'hand', string> = { free: 'It costs nothing.', hand: 'Posting there yourself costs nothing.' }
export const costOf = (info: Pick<ChannelInfo, 'cost' | 'signIn'>): Pick<Cost, 'tag' | 'price'> & { checked?: string } =>
  info.cost ?? (info.signIn === 'none' ? { tag: 'hand', price: NOTHING.hand } : { tag: 'free', price: NOTHING.free })

export type ConnectionStatus =
  | 'off'
  /** The sign-in page is open in the browser, or the keys are being checked. */
  | 'connecting'
  /** The sign-in page is open and shows a code. It goes back with api.outreach.code. */
  | 'code'
  | 'connected'
  /** The channel no longer accepts the sign-in. Normal after 7 days with a Google project in "Testing": sign in again. */
  | 'expired'

/** A channel as one project has it. There's no key or token in here, not even a part of one. */
export interface Connection {
  /** The channel's id, or for one with `perRole`: `${channel}:${role}`. See connectionId. */
  id: string
  channel: ChannelId
  /** The service that takes it there (src/shared/services). Null: Switchboard talks to the platform itself. */
  via: string | null
  /** Whose it is, for a channel with `perRole`. Null: both use it. */
  role: Role | null
  status: ConnectionStatus
  /** Whose account it is there: what everything goes out as. Null when it's connected without one, to read only. */
  account: string | null
  /** Where it's connected to: the repository, the server, the blog. */
  place: string | null
  url: string | null
  /** What this connection can publish directly, with the fields that were filled in. */
  able: DraftKind[]
  /** Limits of this account or server, when they differ from the channel's. */
  max?: ChannelInfo['max']
  /** Mark what's published automatically as written by an AI (ChannelInfo.ai). On until the user turns it off. */
  aiNote: boolean
  /** Who can see videos that go out by themselves: a value of the option from seenOption. Null until the user chose; they wait until then. */
  videoSeen: string | null
  /** Why nothing is published automatically any more, until the user lets it go on (api.outreach.resume). */
  autoPaused: string | null
  /** Why it isn't connected, or why the last look at it failed. */
  error: string | null
  /** The channel asked for a break until then. Nothing is read or sent before. */
  pausedUntil: number | null
  readAt: number | null
}

/** What says who can see a video there, on a channel that has it. */
export const seenOption = (info: Pick<ChannelInfo, 'options'>, kind: DraftKind = 'video'): ChannelOption | undefined => (kind === 'video' ? info.options?.find((o) => o.seen && o.kinds.includes(kind)) : undefined)

export const connectionId = (info: Pick<ChannelInfo, 'id' | 'perRole'>, role: Role): string => (info.perRole ? `${info.id}:${role}` : info.id)

/* ---------- Picked or automatic ---------- */

/**
 * How a role publishes in a project. The user sets it.
 * - picked: every draft waits for the user's approval.
 * - auto: nothing is asked, on the channels the user agreed to. On others it's as with "picked".
 */
export type Mode = 'picked' | 'auto'

/** What the user agrees to when they turn "auto" on. Show `text` as it is, all of it, next to the button. */
export interface ConsentOffer {
  role: Role
  text: string
  /** The channels it covers. */
  connections: string[]
  /** The ones it can't cover, and why. */
  left: { channel: ChannelId; why: string }[]
  /** Goes back with setMode. Refused when anything changed since: an account, a limit, a channel. */
  stamp: string
}

/** What they agreed to. It ends when the account, the place or the kinds that are possible there change. */
export interface Consent {
  role: Role
  connection: string
  kinds: DraftKind[]
  /** The text they saw. */
  text: string
  at: number
}

/* ---------- Coming in ---------- */

/** Something somebody wrote to the project. */
export interface Item {
  id: string
  channel: ChannelId
  kind: 'issue' | 'comment'
  author: Untrusted
  /** An issue's title. For a comment: of the issue it's under, when that's known. */
  title: Untrusted | null
  /** Invisible characters are taken out, and hidden HTML comments made visible. */
  text: Untrusted
  /** Its page. Always https and on the channel's own site. */
  url: string
  at: number
  /** When it was dealt with: a reply went out, the issue was closed, or somebody ticked it off. */
  handledAt: number | null
}

/* ---------- Going out ---------- */

export type DraftStatus =
  /** Waits for the user. */
  | 'draft'
  /** Approved. Goes out as soon as the channel lets it; by hand, it's ready to be posted. */
  | 'approved'
  | 'sending'
  | 'sent'
  /** It didn't go out. */
  | 'failed'
  /** It may have gone out or not. Only the user can say which (settle); it's never tried again by itself. */
  | 'unknown'
  | 'rejected'

export interface DraftFile {
  role: FileRole
  /** The whole path. The user can pick any file; an agent only one in the project's folders. */
  path: string
  /** What's in the picture, for people who can't see it. */
  alt?: string
}

/** What a draft says. All of it is what the user approves. */
export interface DraftInput {
  /** Whose job it is. Decides between two connections, and between picked and auto. */
  role: Role
  channel: ChannelId
  kind: DraftKind
  /** Null when the kind has none (see ChannelInfo.max). */
  title: string | null
  /** In the channel's own format. For a video, its description. */
  body: string
  /** A reply: the id of the item it answers. */
  answers: string | null
  /** By the keys of ChannelInfo.options. */
  options: Record<string, string>
  files: DraftFile[]
}

/** An update says that there's a new version. */
export type GroupKind = 'update' | 'devlog'

/** What a post for many channels says, in Markdown, before each channel got its own form of it. */
export interface GroupText {
  title: string
  body: string
  /** The same in short, for channels where the body is too long. */
  short: string | null
}

/** A group as it's kept: the texts, and what each channel does without. */
export interface GroupPost extends GroupText {
  /** The paths of all pictures it was made with, also those no channel takes. */
  pictures?: string[]
  /** Per channel: why some of them don't go there, when it takes pictures at all. */
  without?: Record<string, string>
}

export interface Draft extends DraftInput {
  id: string
  /** One post for many channels: every draft of it has the same id here. One approval sends them all (api.outreach.approveGroup). */
  group?: { id: string; kind: GroupKind }
  /** One higher with every change. */
  version: number
  /** How often what it says was changed. (`version` also counts approvals that were taken back.) */
  edits: number
  /** Who wrote it: 'you', or the name of somebody in the studio. */
  by: string
  /** What people read in its video, when Switchboard made that, and in its captions. Show it next to the draft. */
  shown?: string
  createdAt: number
  status: DraftStatus
  /** direct: Switchboard sends it. hand: the user posts it. */
  way: 'direct' | 'hand'
  /** The service it goes through, or null. See channelVia. */
  via: string | null
  /** Why it failed, was rejected or lost its approval, what it's waiting for, or what went wrong on the side. */
  reason: string | null
  /**
   * What keeps an approved draft from going out right now, besides "everything is stopped", and until when.
   * - break: the platform asked for one. lost: the last try to reach it failed.
   * - hour, day, thread: the limits for what goes out by itself (AutoLimit). paused: Connection.autoPaused.
   */
  waits: { why: 'break' | 'lost' | 'hour' | 'day' | 'thread' | 'paused'; until: number | null } | null
  /** What the user should look at before approving: an e-mail address, a path on this computer and so on. */
  warnings: string[]
  /** Of these, the ones about what only this one of a group says. Without a group: not there. */
  ownWarnings?: string[]
  /**
   * A fingerprint of this draft, its version and everything that would go out, and of the account and
   * place it would go to. Null while it can't be approved, for example because the channel isn't
   * connected or an option isn't chosen (`missing` says which). Approving takes the stamp of what's on
   * screen, and is refused when anything changed.
   */
  stamp: string | null
  /** What has to be done before it can be approved. */
  missing: string[]
  /** Where it goes, to show next to the approve button: "someone on owner/name, issue 12". Nothing from outside is in it. */
  to: string
  approvedAt: number | null
  /** 'you', or 'consent': the user agreed to "auto" for this role and channel. */
  approvedBy: 'you' | 'consent' | null
  /** The approval ends then (APPROVAL_MS), the user's as well as one by consent. After that it waits for the user. */
  approvedUntil: number | null
  sentAt: number | null
  /** Its page, once it's out. */
  url: string | null
}

export const APPROVAL_MS = 24 * 3600_000

/** Something that happened, for the user. Kept for a year; what was published has its link. */
export interface OutreachEvent {
  at: number
  what: 'sent' | 'failed' | 'unknown' | 'blocked' | 'paused' | 'mode' | 'report'
  /** The channel's id, or null when it's about a role. */
  channel: ChannelId | null
  role: Role | null
  /** Who wrote it. */
  by: string | null
  approvedBy: 'you' | 'consent' | null
  text: string
  url: string | null
}

/* ---------- To the team ---------- */

/** Support's only way to the team. Every one waits for the user, who sees the original next to it. */
export interface ReportInput {
  kind: 'bug' | 'question' | 'idea'
  /** Which version of the project it's about. '' when nobody said. */
  version: string
  steps: string
  expected: string
  actual: string
  /** The id of the item it's from. */
  source: string
}

export const REPORT_MAX = { version: 60, steps: 3000, expected: 1000, actual: 2000 }

export interface ProblemReport {
  id: string
  kind: ReportInput['kind']
  /** Written by an agent from what somebody outside said, so it's still that somebody's words. */
  version: Untrusted
  steps: Untrusted
  expected: Untrusted
  actual: Untrusted
  /** The item it's from (OutreachState.items). It can only be released while that's there to look at. */
  source: string
  sourceUrl: string
  channel: ChannelId
  by: string
  createdAt: number
  /** waiting: for the user's release. Only a released one gets a session. */
  status: 'waiting' | 'released' | 'dismissed'
  decidedAt: number | null
  /** 'consent': Support was automatic, and the user agreed to that. */
  releasedBy: 'you' | 'consent' | null
  /** What became of it since. Null until it's released. */
  work: ReportWork | null
}

/**
 * The work on a released report. It's done in a session of its own, in a copy of the project (with a
 * git repository of its own), which asks the user about everything (SessionSummary.outside). Nothing leaves the copy
 * until the user has seen what changed and merges it.
 */
export interface ReportWork {
  /**
   * - queued: waits for its turn; `reason` says for what.
   * - working: Claude is at it, or waits for the user (`needsYou`) or a usage limit.
   * - ready: Claude is through. The user looks at the changes, then merges or drops them, or goes on in the session.
   * - merged, dropped: over. The copy is gone.
   * - none: there can't be a session; `reason` says why. Try again (tryReport) or copy the report.
   */
  state: 'queued' | 'working' | 'ready' | 'merged' | 'dropped' | 'none'
  /** A sentence to show with the state. */
  reason: string | null
  /** A sentence about what the copy doesn't have, like .env and installed packages, and why the project may not build there. */
  notice: string | null
  /** Claude waits for an answer in the session. */
  needsYou: boolean
  session: string | null
  /** The copy, while it's there. */
  folder: string | null
  startedAt: number | null
  endedAt: number | null
  /** merged: the branch it went into. */
  into: string | null
  /** merged: the commit. dropped: the commit that keeps the changes for 30 days, or null when there were none. */
  commit: string | null
}

/** At most this many reports get a session in 24 hours, per project, one at a time. */
export const REPORTS_A_DAY = 3

/**
 * What a session changed: what would get into the user's branch, against its newest commit. When it doesn't
 * fit there, against the commit the session began with. A patch is never cut: when it's too much to show, they're all empty and there's no
 * stamp.
 */
export interface ReportDiff {
  /** Goes back with mergeReport. Null: it can't be merged here, and `why` says why. */
  stamp: string | null
  why: string | null
  /** What's true for every change, to say above them. */
  note: string
  /** The branch the user has checked out, where it would go. */
  into: string | null
  /** One that was renamed is there twice: deleted and added. Names and patches are text from outside. */
  files: ReportFile[]
  /** Paths that were changed in the project as well since, in the same places. */
  conflicts: string[]
}

export interface ReportFile {
  path: string
  change: 'added' | 'changed' | 'deleted'
  added: number
  removed: number
  binary: boolean
  /** As git writes it. */
  patch: string
  /** What to look at twice, in sentences. */
  warnings: string[]
}

/* ---------- All of it ---------- */

/** A service with one key for accounts on several platforms, as one project has it. */
export interface ServiceState {
  /** The name of its file in src/shared/services. */
  id: string
  status: 'connecting' | 'connected' | 'expired' | 'off'
  /** Whose key it is. */
  account: string | null
  /** Why it isn't connected, or why the accounts couldn't be read again. */
  error: string | null
  accounts: ServiceAccount[]
}
/** An account the service can post to. Each that the user ticks becomes a connection (Connection.via). */
export interface ServiceAccount {
  id: string
  channel: ChannelId
  name: string
  /** Where on the account: a board on Pinterest, a company page. */
  place: string | null
  url: string | null
  /** Why it can't be used right now. */
  why: string | null
  used: boolean
}

/** Everything about one project. Comes as `outreach` events when it changes. */
export interface OutreachState {
  project: string
  /** Null when all is well. Otherwise keys can't be stored safely on this computer, or not be read, and nothing here works. */
  blocked: string | null
  /** The file with the keys is there but can't be read. Starting over (api.outreach.startOver) is the way out. */
  unreadable: boolean
  /** The user stopped everything, in every project: nothing goes out until they let it go on. */
  stopped: boolean
  modes: Record<Role, Mode>
  consents: Consent[]
  /** Pages of the project that the user entered, like its site or its page on itch.io. Links to them and to what's below go out in "auto" without a question. Only the user changes them (api.outreach.setPages). */
  pages: string[]
  /**
   * The channels Switchboard can connect. One that isn't here and isn't by hand (signIn 'none') can't
   * be used yet: don't offer to connect it or to write for it.
   */
  connectable: ChannelId[]
  /** The services the project has a key for, or is getting one for. */
  services: ServiceState[]
  /** Only the channels that were set up, or are being set up. CHANNELS has all there are. */
  connections: Connection[]
  /** Newest first. Dropped 30 days after they were read; YouTube's rules ask for that. */
  items: Item[]
  /** Newest first. */
  drafts: Draft[]
  /** The texts of the posts for many channels, by Draft.group.id: what api.outreach.editGroup changes. */
  groups: Record<string, GroupPost>
  /** Newest first. */
  reports: ProblemReport[]
  /** The user paused them: no report gets a session until they go on. */
  reportsPaused: boolean
  /** Newest first. */
  log: OutreachEvent[]
  /** What the two begin by themselves. */
  duty: DutyState
}

/** Days between two devlogs the Marketer begins by itself. */
export const DEVLOG_EVERY = [1, 2, 3, 7]
/** What somebody began by themselves last, and what comes next, in words. */
export interface DutyLook {
  on: boolean
  /** The session, while they're at it. */
  working: string | null
  last: { at: number; title: string; result: string; session: string } | null
  next: string
}
export interface DutyState extends Record<Role, DutyLook> {
  /** One of DEVLOG_EVERY. */
  every: number
  /** Also devlogs about what's coming in the next version. */
  ahead: boolean
  /** The program whose window the Marketer may take pictures of: its file's name. Null: none. */
  program: string | null
  /** Whether that's possible on this computer. */
  programs: boolean
}

/** What the user can start with one click: a new conversation in the project, whose first message is `text`. */
export type OutreachTask = 'answer' | 'devlog' | 'video' | 'release'
export const OUTREACH_TASKS: Record<OutreachTask, { role: Role; label: string; text: string }> = {
  answer: { role: 'support', label: 'Draft replies to new comments', text: 'Ask the Support specialist to look at new comments and issues, draft replies where one is needed, and file a report for each real problem.' },
  devlog: { role: 'marketing', label: 'Write a devlog about the latest work', text: 'Ask the Marketer to write a devlog post about the latest finished work, without making a video, and to save it as one post for all channels that suit devlogs.' },
  video: { role: 'marketing', label: 'Make a devlog video', text: 'Ask the Marketer to make a devlog video about the latest finished work, and to save a draft for each connected channel that takes videos.' },
  release: { role: 'marketing', label: 'Write about the latest release', text: 'Ask the Marketer to write an announcement of the latest release, and to save it as one post for all channels.' }
}

/** Whether a draft can be changed. That takes back an approval, and brings a rejected or failed one back. */
export const canEdit = (d: Pick<Draft, 'status'>): boolean => ['draft', 'approved', 'rejected', 'failed'].includes(d.status)
export const canApprove = (d: Pick<Draft, 'status' | 'stamp'>): boolean => (d.status === 'draft' || d.status === 'failed') && !!d.stamp

// How to add a channel
// ====================
//
// 1. src/shared/channels/<id>.ts: what the channel says about itself (ChannelInfo). Look the platform's
//    official docs up; don't write limits or abilities from memory. If it doesn't allow something, `can`
//    says so. `level` says how far its rules let Switchboard go, `ai` how it wants AI texts marked.
// 2. src/main/outreach/channels/<id>.ts: `export default { … } satisfies Channel`. Nothing for a channel
//    that's by hand only (signIn: 'none'); its entry needs a `submitUrl`. Where generated text isn't
//    allowed at all, `can.post` is "no" and the entry has a `checklist`.
//
// Both are found by the name of their file. There's no list to add them to.
//
// What an adapter does, and all it does:
//   hosts        the https hosts it may talk to. Requests to any other are refused. For a channel at an
//                address of the user's own (Mastodon, WordPress), take it from the fields; private and
//                local addresses are refused for it. "*.example.com" allows every host under it, but
//                only for requests with `open`: for an upload address that an answer names.
//   authorize    how the key goes on a request. The default is "Authorization: Bearer <token>", with the
//                access token of a sign-in or else the field `token`.
//   oauth, login, code
//                how to sign in, for signIn 'oauth', 'password' and 'code'.
//   who          whose account it is. Called when connecting and again before every single draft, so
//                keep it to one or two cheap requests.
//   check        what's wrong with a draft, beyond what its entry says (lengths, options, files).
//   read         what people wrote, if `can.issues` or `can.comments` is direct.
//   send         publishes one draft.
//   find         looks whether a draft that may have gone out did, if the platform can tell.
//
// What's done for it, and must not be done again: storing keys, refreshing sign-ins, approval and
// consent, limits per kind, waiting after "too much", not sending twice, the AI notice, looking for keys in the
// text, the log, cleaning up outside text, and keeping keys out of messages.
//
// Rules:
//   - Only talk to the platform through line.ask. It adds the key, follows no redirect (the key would
//     go along) and turns every bad answer into a ChannelError.
//   - `send` publishes with ONE request, the last that matters. Prepare first (upload pictures, make a
//     container), publish last. Never try the publishing request again: if it's unclear whether it
//     arrived, let the error through. What comes after it (a thumbnail) goes in Sent.note when it fails.
//   - Throw a ChannelError of the right kind when the platform says no inside a good answer. "unclear"
//     is the careful one: it's never sent again.
//   - Never put an address, a field or a token in a message.
//   - Send exactly the text you're given. If it has to be changed for the platform, `check` refuses it
//     instead, because the user approved this text.
//   - Texts from outside go into Found as they are; the frame cleans and boxes them.
//   - `where` and Identity.place are shown next to the approve button: ids and names, nothing a
//     stranger typed.
//
// A service that posts to several platforms with one key is in src/shared/services and services/: it gives an
// adapter like these for each of them.
//
// Test it with scripts of your own against a local mock server; never against the platform.
import type { ChannelInfo, DraftInput, DraftKind, FileRole } from '../../shared/outreach'

/**
 * Why something didn't work, in words for the user.
 * - refused: the platform said no. Nothing went out.
 * - limited: too much at once. Nothing went out; `until` when it's known.
 * - signIn: it doesn't accept the sign-in any more. Nothing went out.
 * - offline: it was never reached. Nothing went out.
 * - unclear: no proper answer. What was being sent may have gone out.
 */
export class ChannelError extends Error {
  constructor(readonly kind: 'refused' | 'limited' | 'signIn' | 'offline' | 'unclear', message: string, readonly until: number | null = null, /** For one that was refused: its status, and the rights GitHub says a token would need. */ readonly answer: { status: number; needs: string | null } | null = null) {
    super(message)
  }
}

export interface Ask {
  method?: string
  headers?: Record<string, string>
  /** Without the key: for another service of the platform that doesn't need it. */
  open?: boolean
  /** A POST that only asks for something, like a query in GraphQL. */
  reads?: boolean
  /** One of these at most: JSON, a form, a form with files, or bytes. */
  json?: unknown
  form?: Record<string, string>
  data?: FormData
  bytes?: Buffer
  /** Statuses besides 2xx that are an answer here, not an error. */
  ok?: number[]
  /** Milliseconds. 30 seconds by default. */
  timeout?: number
}

export interface Answer {
  status: number
  headers: Headers
  /** The JSON of it, or null. */
  body: any
}

export type AskFn = (url: string, o?: Ask) => Promise<Answer>

/** What a sign-in gave. */
export interface Tokens {
  access: string
  /** When the access token ends; null when it doesn't. */
  until: number | null
  /** What gets a new one. Null: the user signs in again when it ends. */
  refresh: string | null
  /** More that's needed, like the client Switchboard registered. Kept as secret as the tokens. */
  extra?: Record<string, string>
}

/** A connected account of one project. */
export interface Line {
  /** What the user filled in, by the keys of ChannelInfo.fields. */
  fields: Record<string, string>
  tokens: Tokens | null
  /** What `who` said. Empty id while connecting. */
  account: Identity
  ask: AskFn
}

export interface Identity {
  /** The platform's own id of the account and, where that matters, the place: another one ends every approval and consent. */
  id: string
  /** The name of the account. Null when there's none: reading only, or a webhook. */
  name: string | null
  /** The repository, server or blog. */
  place: string | null
  url: string | null
  /** The project's website, when the owner entered it there. Links to it can go out unasked. */
  site?: string | null
  /** The place is private: drafts that name it get a warning. */
  secretPlace?: boolean
  /** The kinds it can't publish after all, for example because the token only allows reading. */
  cannot?: DraftKind[]
  /** Only one project can use this at a time, like a bot whose messages can be read once. A name for it that's the same everywhere. */
  only?: string
  /** This server's or account's own limits. */
  max?: ChannelInfo['max']
}

/** Something somebody wrote. */
export interface Found {
  /** The platform's own id, the same every time. */
  id: string
  kind: 'issue' | 'comment'
  author: unknown
  title: unknown
  text: unknown
  url: string
  at: number
  /** Dealt with already, like a closed issue. */
  closed?: boolean
  /** What `send` needs to answer it. */
  ref: string
  /** The issue, video or post it's under: replies per thread are counted with it. */
  thread: string
  where: string
}

/** A file of a draft. Reading it fails when it isn't what the user approved any more. */
export interface Attachment {
  role: FileRole
  /** Its name, without the folder. */
  name: string
  /** image/png, video/mp4… */
  type: string
  size: number
  alt: string
  /** All of it. For pictures; not for a video. */
  read(): Promise<Buffer>
  /**
   * A part of a large file, in order from the start; going back over a part that was read is fine. The
   * part that has the end is only given when the whole file is the approved one, so without its last
   * part nothing may be published.
   */
  part(at: number, length: number): Promise<Buffer>
}

export interface Outgoing extends Omit<DraftInput, 'files'> {
  /** `ref` of the item it answers. */
  ref: string | null
  /** Its `thread`. */
  thread: string | null
  files: Attachment[]
  /** When it was tried. */
  triedAt: number
  /** What `keep` was given then. */
  trace: string | null
}

export interface Sent {
  url: string | null
  /** What went wrong on the side, after it was published. */
  note?: string
}

/** Signing in in the browser. Switchboard waits on a loopback address for it to come back. */
export interface OAuth {
  authorize: string
  token: string
  /** Null when the platform has no way to end a sign-in. */
  revoke: string | null
  /** More for `revoke`, so that it ends only this sign-in. */
  revokes?: Record<string, string>
  /** Separated by spaces. */
  scope: string
  /** Google takes any port. For others the address is part of the user's client, so it has to be fixed: say it in `setup`. */
  redirect?: { host: '127.0.0.1' | 'localhost'; port: number; path: string }
  /** More for the address of the sign-in page. */
  extra?: Record<string, string>
  /** The client's id and secret go in the Authorization header instead of the form. */
  basic?: boolean
  pkce?: boolean
  /** The platform gives a refresh token. */
  refreshes: boolean
  /** Why a sign-in may have ended, and what helps. Said after "Connect it again." */
  ended?: string
}

export interface Channel {
  hosts: string[] | ((fields: Record<string, string>) => string[])
  /** Milliseconds between two reads by itself, where ten minutes would be too often. */
  every?: number
  /** On every request. */
  headers?: Record<string, string>
  authorize?(fields: Record<string, string>, tokens: Tokens | null): Record<string, string>
  /** The fields clientId and clientSecret are the user's own client. One without a secret needs `pkce`. */
  oauth?(fields: Record<string, string>): OAuth
  /** For an app password: trade it for a token, and get a new one. `ask` sends no key here. */
  login?: { start(ask: AskFn, fields: Record<string, string>): Promise<Tokens>; renew(ask: AskFn, fields: Record<string, string>, t: Tokens): Promise<Tokens>; end?(ask: AskFn, t: Tokens): Promise<void> }
  /**
   * For a sign-in whose page shows a code: get ready (register an app on the user's server, for
   * example) and say which page to open; then trade the code. `keep` comes back in `finish`.
   */
  code?: { start(ask: AskFn, fields: Record<string, string>): Promise<{ url: string; keep: Record<string, string> }>; finish(ask: AskFn, fields: Record<string, string>, code: string, keep: Record<string, string>): Promise<Tokens>; end?(ask: AskFn, t: Tokens): Promise<void> }
  /** What's wrong with what the user filled in, or null. */
  checkFields(f: Record<string, string>): string | null
  who(line: Line): Promise<Identity>
  check?(d: DraftInput): string | null
  /** Whether an answer that isn't 2xx means "too much": when to go on, null when it doesn't say, undefined when it isn't that. The default knows 429 and Retry-After. */
  limited?(a: Answer): number | null | undefined
  /** What a bad answer says, for the user. The default looks for `message` and `error`. */
  problem?(body: any): string | undefined
  /** What's new. `cursor` is what the last call returned; without one, go back to `since`. Things that are known already may come again. */
  read?(line: Line, cursor: string | null, since: number): Promise<{ found: Found[]; cursor: string | null }>
  /** `keep` saves something for `find` to disk, before going on. */
  send(line: Line, d: Outgoing, keep: (trace: string) => Promise<void>): Promise<Sent>
  /** Null: it certainly isn't there. Throw when it can't tell; leave `find` out when it never can. */
  find?(line: Line, d: Outgoing): Promise<Sent | null>
}

/** How far back to look for a draft that may have got through: clocks differ, and the same text in the same place within a day is the same draft. */
export const LOOK_BACK = 24 * 3600_000

export const seconds = (h: string | null): number | null => (h && Number.isFinite(Number(h)) ? Number(h) : null)

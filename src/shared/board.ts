// A project's board: milestones and issues that Claude keeps for the studio. It lives on this computer
// and, once the user says so, on GitHub too. src/main/board keeps it, the project's page shows it.
// Switchboard Lite doesn't have it.
import type { LookSpec } from './office'

/** Claude doesn't use it, keeps it here only, or also sends it to the project's repository. */
export type BoardMode = 'off' | 'here' | 'github'

export type IssueKind = 'bug' | 'task' | 'idea'
export const ISSUE_KINDS: Record<IssueKind, { name: string; /** GitHub's own label for it, if there's one. */ label: string | null }> = {
  bug: { name: 'Bug', label: 'bug' },
  task: { name: 'Task', label: null },
  idea: { name: 'Idea', label: 'enhancement' }
}

/** Somebody of the studio, as they were when they got it: they may have left since. */
export interface BoardPerson {
  id: string
  name: string
  /** "Programmer" */
  role: string
  look: LookSpec
}

export interface BoardFix {
  note: string
  by: string | null
  commit: string | null
  pull: number | null
  /** The commit or pull request on GitHub, when it's there. */
  url: string | null
}

/**
 * Where an issue is.
 * - here: only on this computer.
 * - waits: on its way to GitHub, or a change of it is.
 * - sent: GitHub has all of it.
 * - held: it stays here, and `why` says what's in the way.
 */
export type BoardPlace = 'here' | 'waits' | 'sent' | 'held'

export interface BoardIssue {
  /** "B12". Not "#12", which GitHub would make a link to its own issue 12. */
  id: string
  title: string
  text: string
  kind: IssueKind
  labels: string[]
  milestone: string | null
  /** Who filed it: a name, or 'Claude'. */
  by: string
  who: BoardPerson | null
  state: 'open' | 'closed'
  /** Closed without being done. */
  dropped: boolean
  fix: BoardFix | null
  /** It's about a weakness somebody could use, so it stays here. */
  security: boolean
  /** From GitHub, not made here. `outside`: title and text are by somebody else, only ever something to read. */
  taken: boolean
  outside: boolean
  github: { number: number; url: string } | null
  place: BoardPlace
  why: string | null
  createdAt: number
  updatedAt: number
  closedAt: number | null
}

export interface BoardMilestone {
  id: string
  title: string
  text: string
  /** YYYY-MM-DD */
  due: string | null
  closed: boolean
  url: string | null
  /** Its issues, for the progress. */
  open: number
  done: number
  place: BoardPlace
  why: string | null
}

export interface BoardGithub {
  repo: string
  url: string | null
  private: boolean
  /** `text` says what to do about anything but 'ready'. */
  status: 'ready' | 'noKey' | 'expired' | 'rights' | 'limited' | 'offline' | 'stopped' | 'refused'
  text: string | null
  /** When it goes on by itself. */
  until: number | null
}

export interface BoardState {
  project: string
  mode: BoardMode
  /** The repository's owner is assigned to every issue. */
  owner: boolean
  /** Why the board can't be read, or null. */
  blocked: string | null
  /** Why sending ended by itself, until the user chose again. */
  notice: string | null
  milestones: BoardMilestone[]
  /** Newest first. */
  issues: BoardIssue[]
  /** The project's connection; null without one. */
  github: BoardGithub | null
}

/** What the user agrees to before anything goes to GitHub. The stamp is of exactly this. */
export interface BoardOffer {
  text: string
  stamp: string
  repo: string
  private: boolean
}

/** At most this many in an hour, per project. The rest waits and goes out later. */
export const BOARD_PER_HOUR = { issues: 10, changes: 60 }
/** And this many new ones on the board itself, wherever they go. */
export const BOARD_NEW_PER_HOUR = 40

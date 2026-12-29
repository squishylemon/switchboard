// Panels that can be opened from anywhere in the office: OfficeView shows them, and whoever clicks something asks for them.
// To add one, set its `view` below. While that's null, OfficeView opens the closest thing there is.
import { createContext, useContext, type ComponentType } from 'react'
import type { Live, OfficeState } from '../../../shared/office'
import type { PermissionRequest } from '../../../shared/types'
import type { OfficeSim } from '../office/sim'
import { ChatPanel } from './OfficeChat'
import { DesktopPanel, RequestsPanel, type Program } from './OfficeComputer'
import { TreePanel } from './OfficeGifts'
import { NetPanel } from './OfficeNet'
import { NotesPanel } from './OfficeNotes'
import type { PersonTab } from './OfficePeople'
import { OfficePortfolio } from './OfficePortfolio'
import { OfficeRepo } from './OfficeRepo'

export type Extra =
  /** The player's computer, without a program. */
  | { kind: 'desktop' }
  /** Permissions, on that computer: the requestId of the one to start with. With '' it stays open when all are answered. */
  | { kind: 'requests'; id: string }
  /** The chat, on that computer, with the question that waits there: its requestId, or '' to just have a look. */
  | { kind: 'teams'; id: string }
  /** What somebody uses the network for: a worker, MANAGER or YOU. With RACK it's the rack up close, and `port` is whose port is chosen there. With 'firewall', 'router' or 'ups' (Device in office/rack.ts) it's that device. */
  | { kind: 'network'; id: string; port?: string }
  /** What the studio changed in its folders. `file`: `${folder.path}/${file.path}`. */
  | { kind: 'repo'; file?: string; commit?: string }
  /** What somebody has made: a worker or MANAGER. */
  | { kind: 'portfolio'; id: string }
  /** The Christmas presents: the player's own, and who still gets some. */
  | { kind: 'presents' }
  /** Everybody's notes, in the drawer of the filing cabinet. */
  | { kind: 'notes' }

export interface ExtraProps<K extends Extra['kind']> {
  panel: Extract<Extra, { kind: K }>
  state: OfficeState
  live: Record<string, Live>
  sim: OfficeSim
  /** Questions and requests from this studio's conversations, the oldest first. */
  waiting: PermissionRequest[]
  /** Room for what's in it, in CSS pixels. */
  width: number
  onOpen: (p: Extra) => void
  onPerson: (id: string, tab?: PersonTab) => void
  onJob: (id: string) => void
  /** Another program on the player's computer. */
  onProgram: (p: Program) => void
  onClose: () => void
}

/** The id of the network rack, among those of people. */
export const RACK = 'rack'

export const EXTRAS: { [K in Extra['kind']]: { title: string; view: ComponentType<ExtraProps<K>> | null } } = {
  desktop: { title: 'Your computer', view: DesktopPanel },
  requests: { title: 'Requests', view: RequestsPanel },
  teams: { title: 'Chat', view: ChatPanel },
  network: { title: 'Network', view: NetPanel },
  repo: { title: 'Files', view: OfficeRepo },
  portfolio: { title: 'Portfolio', view: OfficePortfolio },
  presents: { title: 'Presents', view: TreePanel },
  notes: { title: 'Everybody’s notes', view: NotesPanel }
}

/** What components inside the office can reach without having it passed down. */
export const OfficeContext = createContext<{ sim: OfficeSim | null; open: (p: Extra) => void }>({ sim: null, open: () => {} })
export const useOffice = () => useContext(OfficeContext)

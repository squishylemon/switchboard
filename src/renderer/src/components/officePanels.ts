// Panels that can be opened from anywhere in the office: OfficeView shows them, and whoever clicks something asks for them.
// To add one, set its `view` below. While that's null, OfficeView opens the closest thing there is.
import { createContext, useContext, type ComponentType } from 'react'
import type { Live, OfficeState } from '../../../shared/office'
import type { OfficeSim } from '../office/sim'
import { ChatPanel } from './OfficeChat'
import { TreePanel } from './OfficeGifts'
import { NetPanel } from './OfficeNet'
import type { PersonTab } from './OfficePeople'
import { OfficePortfolio } from './OfficePortfolio'
import { OfficeRepo } from './OfficeRepo'

export type Extra =
  /** The player's computer, with the question that waits there: its requestId, or '' to just have a look. */
  | { kind: 'teams'; id: string }
  /** What somebody uses the network for: a worker, MANAGER or YOU. With RACK it's the rack up close, and `port` is whose port is chosen there. */
  | { kind: 'network'; id: string; port?: string }
  /** What the studio changed in its folders. `file`: `${folder.path}/${file.path}`. */
  | { kind: 'repo'; file?: string; commit?: string }
  /** What somebody has made: a worker or MANAGER. */
  | { kind: 'portfolio'; id: string }
  /** The Christmas presents: the player's own, and who still gets some. */
  | { kind: 'presents' }

export interface ExtraProps<K extends Extra['kind']> {
  panel: Extract<Extra, { kind: K }>
  state: OfficeState
  live: Record<string, Live>
  sim: OfficeSim
  /** Room for what's in it, in CSS pixels. */
  width: number
  onOpen: (p: Extra) => void
  onPerson: (id: string, tab?: PersonTab) => void
  onJob: (id: string) => void
  onClose: () => void
}

/** The id of the network rack, among those of people. */
export const RACK = 'rack'

/** `wide`: it can be made larger, with the button in its header. */
export const EXTRAS: { [K in Extra['kind']]: { title: string; wide?: true; view: ComponentType<ExtraProps<K>> | null } } = {
  teams: { title: 'Your computer', wide: true, view: ChatPanel },
  network: { title: 'Network', wide: true, view: NetPanel },
  repo: { title: 'Files', wide: true, view: OfficeRepo },
  portfolio: { title: 'Portfolio', wide: true, view: OfficePortfolio },
  presents: { title: 'Presents', view: TreePanel }
}

/** What components inside the office can reach without having it passed down. */
export const OfficeContext = createContext<{ sim: OfficeSim | null; open: (p: Extra) => void }>({ sim: null, open: () => {} })
export const useOffice = () => useContext(OfficeContext)

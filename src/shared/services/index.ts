// Services with one key for accounts on several platforms. A platform stays the channel: the service is only the
// way there (Connection.via), with the same approval, limits and rules. Each has a file here, for what it says
// about itself, and one in src/main/outreach/services/, for what talks to it.
import { connectionId, type ChannelField, type ChannelId, type ChannelInfo, type Connection, type Cost, type Role } from '../outreach'
import { CHANNELS } from '../channels'
import buffer from './buffer'
import zernio from './zernio'

export interface ServiceInfo {
  /** The same as the name of its file. */
  id: string
  name: string
  /** Where the key is made. How: src/shared/guides. */
  setupUrl: string
  cost: Cost
  /** The channels it takes something to, with what's different from ChannelInfo.through. */
  serves: Record<ChannelId, Partial<NonNullable<ChannelInfo['through']>>>
  /** What disconnecting can't undo. */
  leaves: string
}

export const SERVICES: Record<string, ServiceInfo> = /* @__PURE__ */ (() => ({ buffer, zernio }))()

/** What a connection through a service keeps, like the fields of any other. The user only types the key, once. */
const FIELDS: ChannelField[] = [
  { key: 'token', label: 'API key', help: '', secret: true },
  { key: 'account', label: 'Account', help: '', secret: false }
]

const made = new Map<string, ChannelInfo>()
/** A channel as it is on the way there: through a service, or as it is by itself. */
export function channelVia(channel: ChannelId, via: string | null | undefined): ChannelInfo | undefined {
  const own = Object.hasOwn(CHANNELS, channel) ? CHANNELS[channel] : undefined
  const more = via && Object.hasOwn(SERVICES, via) ? SERVICES[via].serves[channel] : undefined
  if (!own?.through || !more) return own
  const key = `${via} ${channel}`
  let info = made.get(key)
  if (!info) {
    const { checklist: _c, through: _t, ...rest } = own
    info = { ...rest, setupUrl: own.submitUrl ?? own.setupUrl, ...own.through, ...more, can: { ...own.can, ...own.through.can, ...more.can }, signIn: 'token', fields: FIELDS }
    made.set(key, info)
  }
  return info
}

/** A channel as a role in a project has it right now. */
export function channelIn(connections: Pick<Connection, 'id' | 'via'>[], channel: ChannelId, role: Role = 'marketing'): ChannelInfo | undefined {
  const own = channelVia(channel, null)
  return own && channelVia(channel, connections.find((c) => c.id === connectionId(own, role))?.via)
}
/** All of them. */
export const channelsIn = (connections: Pick<Connection, 'id' | 'via'>[], role: Role = 'marketing'): ChannelInfo[] => Object.keys(CHANNELS).map((id) => channelIn(connections, id, role)!)

/** The services that go to a channel. */
export const servicesFor = (channel: ChannelId): ServiceInfo[] => Object.values(SERVICES).filter((s) => channel in s.serves)

/** The most a channel can be, whichever way the user takes: for a list of what's possible. */
export const channelAtBest = (channel: ChannelId): ChannelInfo => {
  const own = CHANNELS[channel]
  const [first] = own.signIn === 'none' ? servicesFor(channel) : []
  return first ? channelVia(channel, first.id)! : own
}

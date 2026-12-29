// What a studio may reach on the network: the router in the rack. main/network.ts holds it, main/netProxy.ts
// is the way out it goes by.

/** all: as without any rule. sites: only what's on the list. none: only Claude itself and this computer. */
export type NetLevel = 'all' | 'sites' | 'none'
export const NET_LEVELS: readonly NetLevel[] = ['all', 'sites', 'none']

export interface Site {
  /** "github.com", without anything around it. */
  host: string
  /** And everything below it: api.github.com. */
  below: boolean
}
export const MAX_SITES = 300

export interface Refused {
  /** The last time. */
  at: number
  /** How often in a row. */
  times: number
  sessionId: string
  /** A worker's id, or 'manager'. Null when it's only known that a command of this session tried. */
  who: string | null
  /** What "Allow" would put on the list. '' when there's none: a search, a connector, or a command that doesn't say. */
  host: string
  /** In words, without anything secret: "git fetch", "github.com/a". */
  what: string
  /** Which rule said no. */
  level: Exclude<NetLevel, 'all'>
}

export interface NetworkState {
  /** The studio's id. */
  office: string
  level: NetLevel
  sites: Site[]
  /** Under "Only allowed sites": whether printers, routers and other computers at home count as allowed, see `isHome`. */
  home: boolean
  /** Workers with a rule of their own, by id. Only stricter than the studio's counts; see `ruleFor`. */
  people: Record<string, NetLevel>
  /** Newest first, since Switchboard started. */
  refused: Refused[]
  /** Sites the studio got an answer from since Switchboard started, and that aren't on the list. To tick, not to add unasked. */
  known: string[]
  /** Sessions that began under "Everything" and still run: for them only the first half of the rule counts, until Claude starts again with the next message. */
  partly: string[]
  /** Why sessions under a rule can't start or connect now. Null: all is well. */
  trouble: string | null
}

export interface NetworkPatch {
  level?: NetLevel
  /** The whole list. Addresses are fine too: they're made into names. */
  sites?: (Site | string)[]
  home?: boolean
  /** Null takes a worker's own rule away. */
  people?: Record<string, NetLevel | null>
}

export const NET_NAMES: Record<NetLevel, string> = { all: 'Everything', sites: 'Only allowed sites', none: 'No internet' }
/** What each position does, and what it doesn't. Measured, so don't make it sound better (see gus-net.mjs in the lab). */
export const NET_WORDS: Record<NetLevel, string> = {
  all: 'The team can use the web as far as the permissions allow.',
  sites: 'Switchboard refuses web tools, connectors and commands it recognises, unless the site is on your list. A command can still find a way around this. It’s a rule for Claude, not a lock.',
  none: 'Switchboard refuses web tools, connectors and commands it recognises. A command can still find a way around this. It’s a rule for Claude, not a lock. Claude itself still needs its connection.'
}
/** For one person: the second half, the way out through Switchboard, only exists for a whole studio. */
export const NET_PERSON = 'For one person, Switchboard only checks what they’re about to do. That holds back less than a rule for the whole studio.'
export const NET_PARTLY = 'Claude was already running, so until the next message only part of the rule counts.'

const RANK: Record<NetLevel, number> = { all: 0, sites: 1, none: 2 }
/** The stricter of the two. */
export const ruleFor = (studio: NetLevel, own: NetLevel | undefined): NetLevel => (own && RANK[own] > RANK[studio] ? own : studio)

/** A name the way URLs have it: lower case, no dot at the end, numbers as plain addresses. Null when it isn't one. */
export function hostOf(authority: string): string | null {
  try {
    return new URL(`http://${authority}`).hostname.toLowerCase().replace(/\.$/, '') || null
  } catch {
    return null
  }
}

/** What somebody typed or pasted as a site. Null when it can't be one. */
export function toSite(raw: unknown): Site | null {
  const text = typeof raw === 'string' ? raw : (raw as Site | null)?.host
  if (typeof text !== 'string' || text.length > 2000 || /\s/.test(text.trim())) return null
  const typed = /^(?:[a-z][a-z\d+.-]*:\/\/)?(?:[^/@\s]*@)?(\*\.)?([^/?#\s]+)/i.exec(text.trim())
  const host = typed && hostOf(typed[2])
  if (!host || host.length > 253 || !/^(?:\[[\da-f:.]+\]|[\w-]+(?:\.[\w-]+)*)$/.test(host)) return null
  const number = host.startsWith('[') || /^[\d.]+$/.test(host)
  const below = !!typed[1] || (typeof raw === 'object' && (raw as Site).below === true)
  // "Everything below com" is most of the internet.
  if (below && !number && !host.includes('.')) return null
  return { host, below: below && !number }
}

/** This computer, by any of its names. */
export const isHere = (host: string): boolean => /^(?:localhost|.*\.localhost|127(?:\.\d+){3}|0\.0\.0\.0|\[::1?\]|\[::ffff:7f[\da-f]{2}:[\da-f]{1,4}\])$/.test(host)

/** Where a cloud computer asks for its keys, by the names and the addresses that look like ones at home. */
const CLOUD = /^(?:metadata|instance-data|(?:.*\.)?(?:metadata|instance-data)\..*internal|\[fd00:ec2::[\da-f:]+\]|\[fd20:ce::254\])$/

/**
 * Something in the user's own network: a private address, a name without a dot, or an ending that only counts at home.
 * Not 169.254.…, where a cloud computer keeps its keys. "fritz.box" has become a name on the internet, so it isn't here either.
 */
export const isHome = (host: string): boolean =>
  /^(?:10(?:\.\d+){3}|192\.168(?:\.\d+){2}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d+){2}|\[f[cd][\da-f]{2}:[\da-f:]+\]|(?!\d+$)[\w-]+|[\w-]+(?:\.[\w-]+)*\.(?:local|lan|home|internal|home\.arpa))$/.test(host) && !isHere(host) && !CLOUD.test(host)

export const onList = (host: string, sites: readonly Site[]): boolean => sites.some((s) => host === s.host || (s.below && host.endsWith(`.${s.host}`)))

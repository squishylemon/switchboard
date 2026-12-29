// Which ports listen on this computer, as main/ports.ts reads them, and how to say it in plain words.

/** What Windows calls the kinds of networks a computer is in. */
export type NetworkKind = 'domain' | 'private' | 'public'

export interface PortFirewall {
  /** unknown: it can't be told without administrator rights, or a rule has a condition that can't be checked. */
  verdict: 'open' | 'closed' | 'unknown'
  /** When open. near: only for devices in the same network. listed: only for certain addresses. */
  from?: 'anywhere' | 'near' | 'listed'
  /** When it's open in only some of the networks this computer is in now: these. */
  only?: NetworkKind[]
  /** When it's open only through these of this computer's addresses, as VPNs like Tailscale set it up. */
  through?: string[]
}

export interface Port {
  port: number
  addresses: string[]
  /** self: only programs on this computer. address: only through these addresses of it. all: through every network it's in. */
  reach: 'self' | 'address' | 'all'
  /** Null when the system doesn't tell: on macOS and Linux, programs of other users and of the system. */
  pid: number | null
  program: string | null
  path: string | null
  /** Windows services that run in this process. */
  services: string[]
  /** Null when only this computer reaches it, because the firewall has no part in that. */
  firewall: PortFirewall | null
  /** The session whose commands started it. Null: not known to be from one, which isn't the same as "it's not". */
  session: string | null
  /** When its program started (ms), if `ports.stop` can end it: only what a session started, never Claude Code itself. Null: no "Stop". */
  born: number | null
}

export interface PortList {
  at: number
  ports: Port[]
  /** The system's own firewall. partly: off in some of the networks this computer is in now. */
  firewall: 'on' | 'off' | 'partly' | 'unknown'
  /** Whether programs and firewall could be read. The ports themselves are right either way. */
  details: boolean
}

/** What usually listens there. Only a habit: any program can use any port. */
const USUAL: Record<number, string> = {
  22: 'remote login (SSH)', 53: 'name lookups (DNS)', 80: 'a website', 135: 'Windows services', 139: 'Windows file sharing', 443: 'a website', 445: 'Windows file sharing', 631: 'printing',
  1433: 'a SQL Server database', 2375: 'Docker’s control', 3306: 'a MySQL database', 3389: 'Remote Desktop', 5432: 'a PostgreSQL database', 5900: 'screen sharing (VNC)', 6379: 'a Redis database', 9200: 'an Elasticsearch database', 9222: 'a browser’s remote control', 9229: 'Node’s debugger', 11434: 'Ollama', 27017: 'a MongoDB database'
}
/** Often without a password, and made for one's own computer only. */
const PRIVATE = new Set([1433, 2375, 3306, 5432, 6379, 9200, 9222, 9229, 11434, 27017])

export const usually = (port: number): string | null => USUAL[port] ?? null

export interface PortWords {
  /** Who can reach it, in one sentence. */
  who: string
  /** What to do about it. Only when there's a reason to look. */
  tip: string | null
}

const KIND: Record<NetworkKind, string> = { domain: 'work', private: 'private', public: 'public' }

/** Says what is known and nothing more: an open port is ordinary, and "closed" is never "safe". */
export function portWords(p: Port): PortWords {
  if (p.reach === 'self') return { who: 'Only programs on this computer can reach it.', tip: null }
  const f = p.firewall
  if (f?.verdict === 'closed') return { who: 'It listens to the network, but the firewall doesn’t let other devices in.', tip: null }
  const where = f?.only?.length ? ` while you’re in a ${f.only.map((k) => KIND[k]).join(' or ')} network` : ''
  const who = f?.verdict !== 'open' ? 'It listens to the network. Whether the firewall lets other devices in can’t be told from here.'
    : f.through ? `Other devices can reach it only through this computer’s address ${f.through.join(' or ')}, usually that of a VPN.`
      : f.from === 'near' ? `Devices in the same network can reach it${where}.`
        : f.from === 'listed' ? `Certain devices can reach it${where}.`
          : `Other devices in your network can reach it${where}.`
  const tip = p.session ? 'Claude started this. If only you need it, ask Claude to let it listen on 127.0.0.1.'
    : PRIVATE.has(p.port) ? `This port is usually ${USUAL[p.port]}, which is mostly meant for this computer only. Worth a look at its settings.`
      : null
  return { who, tip }
}

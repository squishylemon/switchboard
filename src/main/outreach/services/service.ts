// A service that posts to several platforms with one key (src/shared/services). It gives a Channel for each of
// them, so everything project.ts does for a channel is done for these too: approval, consent, limits, the switch
// that stops everything. The connection's fields are the key and one of the ids that `accounts` gave.
import type { ChannelId, DraftInput, ServiceAccount } from '../../../shared/outreach'
import type { AskFn, Channel, Sent } from '../channel'

export interface Service {
  hosts: string[]
  /** What's wrong with a key before anybody is asked, or null. */
  checkKey(key: string): string | null
  /** What a bad answer says, for the user. */
  problem(body: any): string | undefined
  /** Whose key it is, and what it can post to, only on channels the service serves. */
  accounts(ask: AskFn): Promise<{ who: string; accounts: Omit<ServiceAccount, 'used'>[] }>
  channel(id: ChannelId): Channel
}

const sleep = (s: number) => new Promise<void>((done) => setTimeout(done, s * 1000).unref())

/**
 * The service has taken a post, and passes it on by itself. Wait a little for what becomes of it. `whereIs` says
 * where it is, null while it's on its way, and throws "refused" when the platform didn't take it.
 */
export async function passedOn(name: string, look: () => Promise<unknown>, whereIs: (post: any) => Sent | null, video: boolean): Promise<Sent> {
  for (const s of video ? [3, 5, 10, 15, 20, 30, 30] : [1, 2, 3, 5, 10, 15]) {
    await sleep(s)
    // Trouble with looking says nothing about the post, which is there already.
    const post = await look().catch(() => null)
    const got = post ? whereIs(post) : null
    if (got) return got
  }
  return { url: null, note: `${name} has it, but hasn’t said yet whether it’s out. Look there.` }
}

/** Platforms that count in UTF-16, where a list of characters looks shorter. */
export function tooLongThere(d: Pick<DraftInput, 'channel' | 'body'>, most: Record<ChannelId, number>): string | null {
  const n = d.body.length
  return n > most[d.channel] ? `The text can have ${most[d.channel]} characters at most, and has ${n}. An emoji counts as two or more.` : null
}
export const UTF16: Record<ChannelId, number> = { linkedin: 3000, facebook: 5000, instagram: 2200, tiktok: 2200, pinterest: 500 }

/** An https address, or null. */
export const httpsOf = (u: unknown): string | null => (typeof u === 'string' && URL.canParse(u) && new URL(u).protocol === 'https:' ? u : null)

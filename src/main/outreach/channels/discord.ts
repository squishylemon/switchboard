// Discord: posts to one channel of the user's own server, through a webhook.
// https://docs.discord.com/developers/resources/webhook
import { ChannelError, seconds, type Channel } from '../channel'
import { retryAfter } from '../http'

const HOOK = /^https:\/\/(?:(?:canary|ptb)\.)?discord(?:app)?\.com\/api\/(?:v\d+\/)?webhooks\/(\d{15,25})\/([\w-]{30,120})\/?$/

/** The address is made again from its parts, so it's always Discord's. */
function hook(fields: Record<string, string>): string {
  const [, id, token] = HOOK.exec(fields.webhook) ?? []
  if (!id) throw new ChannelError('refused', 'That isn’t the address of a Discord webhook.')
  return `https://discord.com/api/v10/webhooks/${id}/${token}`
}

export default {
  hosts: ['discord.com'],
  // The key is a part of the address.
  authorize: () => ({}),
  checkFields: (f) => (HOOK.test(f.webhook) ? null : 'The address has to look like https://discord.com/api/webhooks/…'),

  limited(a) {
    if (a.status !== 429) return undefined
    const wait = seconds(String(a.body?.retry_after ?? ''))
    return wait === null ? retryAfter(a.headers) : Date.now() + Math.ceil(wait * 1000)
  },

  async who(line) {
    const { status, body } = await line.ask(hook(line.fields), { ok: [404] })
    if (status === 404) throw new ChannelError('signIn', 'This webhook isn’t on Discord any more. Make a new one.')
    return {
      id: `${body?.id}@${body?.channel_id}`, name: null, place: `webhook “${String(body?.name).slice(0, 80)}”`,
      url: body?.guild_id && body?.channel_id ? `https://discord.com/channels/${encodeURIComponent(body.guild_id)}/${encodeURIComponent(body.channel_id)}` : null
    }
  },

  async send(line, d) {
    // wait: only then does Discord say whether it was posted.
    const { body } = await line.ask(`${hook(line.fields)}?wait=true`, { method: 'POST', json: { content: d.body, allowed_mentions: { parse: [] } } })
    if (!body?.id) throw new ChannelError('unclear', 'Discord didn’t say whether it was posted.')
    return { url: line.account.url && `${line.account.url}/${encodeURIComponent(body.id)}` }
  }
  // No `find`: a webhook can't read what's in the channel.
} satisfies Channel as Channel

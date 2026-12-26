// Telegram: posts in the user's channel and answers in its discussion group, through a bot of the user's.
// The token is part of every address, so no address may ever get into a message.
// https://core.telegram.org/bots/api
import { ChannelError, type Attachment, type Channel, type Found, type Line, type Outgoing } from '../channel'
import { cleanPicture, cleanVideo } from '../site'

/** With a picture or video the text is a caption, and those are shorter. */
const TEXT = 4096
const CAPTION = 1024
/** After a week without a message, Telegram starts to count anywhere, also lower. Then the old number would throw new ones away. */
const COUNTS = 5 * 24 * 3600_000

const at = (line: Pick<Line, 'fields'>, method: string, q: Record<string, string> = {}): string => `https://api.telegram.org/bot${line.fields.token}/${method}?${new URLSearchParams(q)}`

/** @name, a link to the channel, or the number of a private one. */
function chatOf(typed: string | undefined): string | null {
  const t = (typed ?? '').trim()
  if (/^-100\d{5,15}$/.test(t)) return t
  const name = /^(?:@|(?:https:\/\/)?t\.me\/)?([a-z]\w{3,31})\/?$/i.exec(t)?.[1]
  return name ? `@${name}` : null
}

/** What Identity.id is made of. Another discussion group ends every approval, too: replies go there. */
function ids(line: Line): { bot: string; chat: string; group: string } {
  const [, bot = '', chat = '', group = ''] = /^(\d+)@(-?\d+)\/(-?\d*)$/.exec(line.account.id) ?? []
  return { bot, chat, group }
}

const linkTo = (chat: { id: number | string; username?: string }, message: unknown): string => `https://t.me/${chat.username ?? `c/${String(chat.id).replace(/^-100/, '')}`}/${message}`

/** What a bot may do in a chat. Null when it isn't in there. */
async function member(line: Line, chat: string, bot: number): Promise<any> {
  const { body } = await line.ask(at(line, 'getChatMember', { chat_id: chat, user_id: String(bot) }), { ok: [400, 403] })
  const m = body?.result
  return m && !['left', 'kicked'].includes(m.status) ? m : null
}

/** Without what a camera wrote into it: Telegram keeps a video as it is. */
async function picture(f: Attachment): Promise<Blob> {
  const { bytes, type } = await cleanPicture(f)
  return new Blob([new Uint8Array(bytes)], { type })
}
async function video(f: Attachment): Promise<{ file: Blob; w: number; h: number }> {
  const { bytes, w, h } = await cleanVideo(f)
  return { file: new Blob([new Uint8Array(bytes)], { type: f.type }), w, h }
}

/** The request that publishes it, and the only one. */
async function request(d: Outgoing, chat: string): Promise<{ method: string; json?: unknown; data?: FormData }> {
  const quiet = d.options.silent === 'yes'
  if (d.kind === 'reply') {
    const [group, message] = d.ref!.split('/')
    return { method: 'sendMessage', json: { chat_id: group, text: d.body, reply_parameters: { message_id: Number(message) } } }
  }
  if (!d.files.length) return { method: 'sendMessage', json: { chat_id: chat, text: d.body, disable_notification: quiet } }
  const data = new FormData()
  data.append('chat_id', chat)
  data.append('disable_notification', String(quiet))
  const name = (f: Attachment, n: number) => `file${n}${/\.\w+$/.exec(f.name)?.[0].toLowerCase() ?? ''}`
  if (d.files.length > 1) {
    // The text of the first one is shown under all of them.
    data.append('media', JSON.stringify(d.files.map((_, n) => ({ type: 'photo', media: `attach://file${n}`, ...(n || !d.body ? {} : { caption: d.body }) }))))
    for (const [n, f] of d.files.entries()) data.append(`file${n}`, await picture(f), name(f, n))
    return { method: 'sendMediaGroup', data }
  }
  const [f] = d.files
  if (d.body) data.append('caption', d.body)
  if (f.role !== 'video') {
    data.append('photo', await picture(f), name(f, 0))
    return { method: 'sendPhoto', data }
  }
  const { file, w, h } = await video(f)
  data.append('supports_streaming', 'true')
  data.append('width', String(w))
  data.append('height', String(h))
  data.append('video', file, name(f, 0))
  return { method: 'sendVideo', data }
}

export default {
  hosts: ['api.telegram.org'],
  // It's in the address.
  authorize: () => ({}),

  checkFields(f) {
    if (!chatOf(f.channel)) return 'The channel has to look like @yourchannel, or like -1001234567890 for a private one.'
    return /^\d{5,20}:[\w-]{30,80}$/.test(f.token) ? null : 'That isn’t a bot token. It’s a number, a colon and a long row of letters.'
  },

  check(d) {
    const most = d.files.length ? CAPTION : TEXT
    return d.body.length > most ? `The text can have ${most} characters at most${d.files.length ? ' next to a picture or video' : ''}, and has ${d.body.length}. An emoji counts as two or more.` : null
  },

  limited: (a) => (a.status === 429 ? (Number(a.body?.parameters?.retry_after) > 0 ? Date.now() + Number(a.body.parameters.retry_after) * 1000 : null) : undefined),
  problem: (body) => (typeof body?.description === 'string' ? body.description : undefined),

  async who(line) {
    const bot = (await line.ask(at(line, 'getMe'))).body?.result
    const chat = (await line.ask(at(line, 'getChat', { chat_id: chatOf(line.fields.channel)! }))).body?.result
    if (!Number.isSafeInteger(bot?.id) || !Number.isSafeInteger(chat?.id)) throw new ChannelError('refused', 'Telegram didn’t say which bot and channel this is.')
    if (chat.type !== 'channel') throw new ChannelError('refused', 'That’s a group or a person, not a channel.')
    const group: number | null = Number.isSafeInteger(chat.linked_chat_id) ? chat.linked_chat_id : null
    const who = {
      id: `${bot.id}@${chat.id}/${group ?? ''}`, name: `@${bot.username}`, place: chat.username ? `@${chat.username}` : `private channel ${chat.id}`,
      url: chat.username ? `https://t.me/${chat.username}` : null, only: String(bot.id)
    }
    // Before a draft goes out, only the ids count. What the bot may do is looked up once, when connecting.
    if (line.account.id) return who
    const here = await member(line, String(chat.id), bot.id)
    const posts = here?.status === 'administrator' && here.can_post_messages !== false
    const there = group && (await member(line, String(group), bot.id))
    // Any other member doesn't get to see the comments.
    const replies = !!there && (there.status === 'administrator' || !!bot.can_read_all_group_messages)
    if (!posts && !replies) throw new ChannelError('refused', 'The bot can’t post there yet. Add it to the channel as an administrator who may post messages.')
    return { ...who, cannot: [...(posts ? [] : ['post' as const, 'video' as const]), ...(replies ? [] : ['reply' as const])] }
  },

  /** Asking from a number on makes Telegram forget everything before it, so it's always the number that was saved the last time. */
  async read(line, cursor, since) {
    const { bot, chat, group } = ids(line)
    if (!group) return { found: [], cursor }
    const [next, when] = (cursor ?? '').split('@').map(Number)
    const { status, body } = await line.ask(at(line, 'getUpdates', { limit: '100', timeout: '0', allowed_updates: '["message"]', ...(when > Date.now() - COUNTS ? { offset: String(next) } : {}) }), { ok: [409] })
    if (status === 409) throw new ChannelError('refused', 'Another program reads this bot’s messages. Use a bot that’s only for Switchboard.')
    const got: any[] = Array.isArray(body?.result) ? body.result : []
    const found = got.flatMap(({ message: m }): Found[] => {
      const text = m?.text ?? m?.caption
      // Not the channel's own posts, which Telegram puts into the group, nor what its admins write as the group.
      if (!text || String(m.chat?.id) !== group || String(m.from?.id) === bot || m.is_automatic_forward || [group, chat].includes(String(m.sender_chat?.id)) || m.date * 1000 < since) return []
      if (!Number.isSafeInteger(m.message_id)) return []
      const by = m.sender_chat?.title ?? [m.from?.first_name, m.from?.last_name].filter(Boolean).join(' ')
      return [{
        id: `message-${m.message_id}`, kind: 'comment', author: by, title: null, text, url: linkTo(m.chat, m.message_id), at: m.date * 1000,
        ref: `${group}/${m.message_id}`, thread: String(m.message_thread_id ?? m.message_id), where: `message ${m.message_id} in the discussion group`
      }]
    })
    const last = Math.max(...got.map((u) => Number(u.update_id)).filter(Number.isSafeInteger))
    return { found, cursor: Number.isFinite(last) ? `${last + 1}@${Date.now()}` : cursor }
  },

  async send(line, d) {
    const { method, ...o } = await request(d, ids(line).chat)
    const { body } = await line.ask(at(line, method), { method: 'POST', ...o, ...(o.data ? { timeout: 10 * 60_000 } : {}) })
    const m = Array.isArray(body?.result) ? body.result[0] : body?.result
    if (!m?.message_id) throw new ChannelError('unclear', 'Telegram didn’t say whether it’s there.')
    return { url: linkTo(m.chat ?? { id: ids(line).chat }, m.message_id) }
  }
  // No `find`: a bot can't look at what's in a channel.
} satisfies Channel as Channel

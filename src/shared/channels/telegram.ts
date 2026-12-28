// Checked on 25 December 2026:
//   https://core.telegram.org/bots/api (version 10.5: sendMessage, sendPhoto, sendMediaGroup, sendVideo, getUpdates)
//   https://core.telegram.org/bots/features (BotFather, /newbot, privacy mode)
//   https://core.telegram.org/bots/faq (one message a second per chat, 20 a minute in a group, 50 MB)
//   https://telegram.org/faq_channels (administrators, discussion group)
//   https://telegram.org/tos/bot-developers
// A text next to a picture or video is a caption and can only have 1,024 characters. `max` can't say
// that for a post with pictures: the code has to check it.
// Not confirmed: whether Telegram counts an emoji as one character or two, which kinds of picture
// sendPhoto takes, the names of the buttons in each app, and a rule about marking AI texts.
import { abilities, direct, type ChannelInfo } from '../outreach'

export default {
  id: 'telegram',
  name: 'Telegram',
  group: 'chat',
  devlog: true,
  signIn: 'token',
  fields: [
    { key: 'channel', label: 'Channel', help: 'Like @yourchannel. A private channel has a number instead, which starts with -100', secret: false },
    { key: 'token', label: 'Bot token', help: 'From @BotFather: a number, a colon and a long row of letters', secret: true }
  ],
  setup: /* @__PURE__ */ [
    '1. In Telegram, open the chat with @BotFather and send it /newbot.',
    '2. Choose a name for the bot, then a user name. BotFather answers with the token: copy it.',
    '3. Open your channel’s settings, add the bot as an administrator and let it post messages.',
    '4. Paste the token here, with the name of the channel.',
    '5. To answer comments too, your channel needs a discussion group. Make the bot an administrator of that group as well, or it won’t see the comments.',
    'Use this bot only here: if another program or project reads its messages too, each gets only some of them.'
  ].join('\n'),
  setupUrl: 'https://t.me/BotFather',
  can: abilities('Telegram', {
    comments: direct([], 'Only from the channel’s discussion group, and only from when the bot joined it. Telegram keeps them for 24 hours: if Switchboard is closed for longer, it misses some.'),
    reply: direct(['channel', 'token'], 'In the discussion group.'),
    post: direct(['channel', 'token'], 'With up to ten pictures. With a picture, the text can only have 1,024 characters.'),
    video: direct(['channel', 'token'], 'One MP4 of up to 50 MB.')
  }),
  level: 'automatic',
  why: 'It’s your own channel, and Telegram makes bots for exactly this.',
  auto: { post: { perHour: 1, perDay: 3 }, reply: { perHour: 5, perDay: 20, perThread: 2 }, video: { perHour: 1, perDay: 1 } },
  ai: { how: 'text' },
  max: { post: { body: 4_096 }, reply: { body: 4_096 }, video: { body: 1_024 } },
  format: 'plain',
  options: [{ key: 'silent', label: 'Without a sound', help: 'People get it, but their phone stays quiet', kinds: ['post', 'video'], type: 'switch', preset: 'no' }],
  files: [
    { kind: 'post', role: 'image', min: 0, max: 10, bytes: 10_000_000, types: ['png', 'jpg', 'jpeg'] },
    { kind: 'video', role: 'video', min: 1, max: 1, bytes: 50_000_000, types: ['mp4'] }
  ],
  rules: 'Every post can make a phone ring, so only write when there’s something to say. With a picture, 1,024 characters at most. Telegram has no place for descriptions of pictures, so say in the text what matters.',
  leaves: 'The token still works until you take it back with /revoke in the chat with @BotFather. The bot stays in your channel until you remove it.'
} satisfies ChannelInfo as ChannelInfo

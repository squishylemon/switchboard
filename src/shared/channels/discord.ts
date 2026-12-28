// Files: 20 MiB each without boosts, which a webhook can't see (https://docs.discord.com/developers/reference,
// read on 28 December 2026). Ten in a message is what Discord's own apps allow.
import { abilities, direct, no, type ChannelInfo } from '../outreach'

export default {
  id: 'discord',
  name: 'Discord',
  group: 'chat',
  devlog: true,
  signIn: 'webhook',
  perRole: true,
  fields: [{ key: 'webhook', label: 'Webhook address', help: 'Whoever has it can post in that channel, so it’s kept like a password', secret: true }],
  setup: 'On your server, open the settings of the channel the posts should go to, then Integrations → Webhooks → New Webhook → Copy Webhook URL. The Marketer and the Support specialist each have their own, so they can write in different channels.',
  setupUrl: null,
  can: abilities('Discord', {
    comments: no('A webhook can only write. What people say on your server can’t be read here.'),
    reply: no('A webhook can only write new messages, not answer one.'),
    post: direct(['webhook'], 'Text in one channel of your server, with up to ten pictures, or nine and a video of up to 20 MB. It never notifies people, whatever it mentions. Forum channels don’t work.')
  }),
  level: 'automatic',
  why: 'It’s your own server, and webhooks are made for automated messages.',
  auto: { post: { perHour: 3, perDay: 10 } },
  ai: { how: 'text' },
  max: { post: { body: 2_000 } },
  format: 'markdown',
  files: [
    { kind: 'post', role: 'image', min: 0, max: 10, bytes: 20 * 1024 ** 2, types: ['png', 'jpg', 'jpeg', 'gif', 'webp'] },
    { kind: 'post', role: 'video', min: 0, max: 1, bytes: 20 * 1024 ** 2, types: ['mp4'] }
  ],
  rules: 'A video can have 20 MB, which is about 25 seconds. For a longer one, make a short cut, or link to it where it is public.',
  leaves: 'The webhook still works until you delete it on your server.'
} satisfies ChannelInfo as ChannelInfo

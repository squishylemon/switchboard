// Checked on 25 December 2026:
//   https://atproto.com/guides/bot-tutorial (app password, tags and links, replies, only answer when tagged)
//   https://bsky.network/docs/rate-limits (30 sign-ins in 5 minutes, 300 a day: keep the session)
//   github.com/bluesky-social/atproto, lexicons app/bsky/feed/post.json and app/bsky/embed (300 graphemes,
//   3,000 bytes, 4 images of 2,000,000 bytes, video of 300,000,000 bytes)
//   github.com/bluesky-social/social-app, src/routes.ts and AddAppPasswordDialog.tsx (page and buttons for app passwords)
// A text has to stay under 3,000 bytes as well as 300 graphemes. A server takes files of up to 50 MB;
// a larger video goes through https://video.bsky.app.
// Not confirmed: a rule about marking AI texts, and which kinds of picture every app shows.
import { abilities, direct, type ChannelInfo } from '../outreach'

export default {
  id: 'bluesky',
  name: 'Bluesky',
  group: 'social',
  signIn: 'password',
  fields: [
    { key: 'user', label: 'Handle', help: 'Like name.bsky.social, without the @', secret: false },
    { key: 'password', label: 'App password', help: 'Not the password of your account. You make one for Switchboard.', secret: true }
  ],
  setup: /* @__PURE__ */ [
    '1. Sign in to Bluesky in your browser and open Settings → Privacy and Security → App passwords.',
    '2. Click “Add App Password” and give it a name, like “Switchboard”.',
    '3. Leave “Allow access to your direct messages” off and click “Next”.',
    '4. Copy the password it shows. You only see it once.',
    '5. Paste it here, with your handle. If you haven’t confirmed your e-mail address on Bluesky yet, do that too: videos need it.'
  ].join('\n'),
  setupUrl: 'https://bsky.app/settings/app-passwords',
  can: abilities('Bluesky', {
    comments: direct([], 'Answers to your posts, and posts that mention you.'),
    reply: direct(['user', 'password']),
    post: direct(['user', 'password'], 'With up to four pictures. Text in a picture can’t be read by everybody, so describe it.'),
    video: direct(['user', 'password'], 'One MP4 with a short text. Bluesky limits how much an account can upload in a day.')
  }),
  level: 'automatic',
  why: 'Bluesky is open to bots that post on their own account and only answer people who wrote to them.',
  auto: { post: { perHour: 1, perDay: 3 }, reply: { perHour: 5, perDay: 20, perThread: 2 }, video: { perHour: 1, perDay: 1 } },
  ai: { how: 'text' },
  max: { post: { body: 300 }, reply: { body: 300 }, video: { body: 300 } },
  counts: 'graphemes',
  format: 'plain',
  files: [
    { kind: 'post', role: 'image', min: 0, max: 4, bytes: 2_000_000, types: ['png', 'jpg', 'jpeg', 'webp'] },
    { kind: 'video', role: 'video', min: 1, max: 1, bytes: 300_000_000, types: ['mp4'] }
  ],
  rules: 'One thought per post, and one or two tags at most. Only answer people who answered or mentioned this account.',
  leaves: 'The app password still works until you delete it on Bluesky.'
} satisfies ChannelInfo as ChannelInfo

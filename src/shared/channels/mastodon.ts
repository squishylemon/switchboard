// Checked on 25 December 2026:
//   https://docs.joinmastodon.org/methods/statuses/ (visibility, content warning, answers, Idempotency-Key)
//   https://docs.joinmastodon.org/methods/apps/ and /methods/oauth/ (an app registers itself on the user's
//   server; urn:ietf:wg:oauth:2.0:oob shows the code; /oauth/revoke)
//   https://docs.joinmastodon.org/api/rate-limits/ and /api/oauth-scopes/
//   mastodon.social and mastodon.gamedev.place, /api/v2/instance and their rules
//   github.com/mastodon/mastodon, app/validators/status_length_validator.rb (counts graphemes, the content
//   warning too, and every link as 23)
// `max` and `files` are those of the two servers above. Each server sets its own: read them from
// /api/v2/instance when connecting (Identity.max).
// ai.required: mastodon.social wants AI use to be said. Other servers differ, so it's for all of them.
import { abilities, direct, type ChannelInfo } from '../outreach'

export default {
  id: 'mastodon',
  name: 'Mastodon',
  group: 'social',
  signIn: 'code',
  fields: [{ key: 'server', label: 'Server', help: 'Where your account is, like mastodon.social', secret: false }],
  setup: /* @__PURE__ */ [
    '1. Read the rules of your server first, on its “About” page. Some don’t want advertising or bots.',
    '2. Type the address of your server here and connect. There’s no key to make: your server’s own page opens in the browser.',
    '3. Sign in there if it asks, and allow Switchboard to use your account.',
    '4. The page then shows a long code. Copy it and paste it here.'
  ].join('\n'),
  setupUrl: null,
  can: abilities('Mastodon', {
    comments: direct([], 'Public posts that answer or mention you. Private messages aren’t read.'),
    reply: direct(['server'], 'The answer has to name the person, like @name@server. Otherwise they don’t hear of it.'),
    post: direct(['server'], 'With up to four pictures.'),
    video: direct(['server'], 'One video with a short text.')
  }),
  level: 'automatic',
  why: 'Mastodon’s API is made for it, but every server has rules of its own that you should read first.',
  auto: { post: { perHour: 1, perDay: 3 }, reply: { perHour: 5, perDay: 20, perThread: 2 }, video: { perHour: 1, perDay: 1 } },
  ai: { how: 'text', required: true },
  max: { post: { body: 500 }, reply: { body: 500 }, video: { body: 500 } },
  counts: 'graphemes',
  format: 'plain',
  options: [
    { key: 'visibility', label: 'Who can see it', kinds: ['post', 'video'], type: 'choice', seen: true, preset: 'public', choices: [{ value: 'public', label: 'Everybody' }, { value: 'unlisted', label: 'Everybody, but not in the public timelines' }, { value: 'private', label: 'Only followers' }] },
    { key: 'warning', label: 'Content warning', help: 'Shown instead of the text until somebody opens it. It counts as part of the length.', kinds: ['post', 'video'], type: 'text', optional: true }
  ],
  files: [
    { kind: 'post', role: 'image', min: 0, max: 4, bytes: 16_777_216, types: ['png', 'jpg', 'jpeg', 'gif', 'webp'] },
    { kind: 'video', role: 'video', min: 1, max: 1, bytes: 103_809_024, types: ['mp4', 'mov'] }
  ],
  rules: 'People there don’t like advertising. Write as a person who made something, describe every picture, and only answer people who wrote to this account. Servers can forbid accounts that post nothing but AI texts, so write some posts yourself too.'
} satisfies ChannelInfo as ChannelInfo

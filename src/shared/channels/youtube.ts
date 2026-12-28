// Uploads need no audit: since 2 November 2026, videos from unverified API projects are no longer
// locked to private, and one without a privacy status becomes public. So "Who can see it" has no preset
// and always has to be chosen. Uploads have their own quota since 1 June 2026: 100 a day, apart from the
// 10,000 units a day for the rest, of which a reply costs 50. Captions need no other scope than comments
// (.../docs/captions/insert). Read on 25 December 2026:
// https://developers.google.com/youtube/v3/revision_history, .../determine_quota_cost,
// .../guides/quota_and_compliance_audits
// "Testing" needs the user's own account as a test user and ends the sign-in after 7 days. Personal mode has
// neither, but only lets in the account that made the project, and an existing project can't be switched to
// it. Google doesn't say whether that covers a channel of a Brand Account. Read on 26 December 2026:
// https://support.google.com/cloud/answer/15549945, .../15544987#personal-mode-onboarding
import { abilities, direct, hand, type ChannelInfo } from '../outreach'

export default {
  id: 'youtube',
  name: 'YouTube',
  group: 'video',
  signIn: 'oauth',
  signInWith: 'clientId',
  fields: [
    { key: 'channel', label: 'Channel', help: '@handle, only needed with an API key', secret: false, optional: true },
    { key: 'apiKey', label: 'API key', help: 'Enough for reading public comments', secret: true, optional: true },
    { key: 'clientId', label: 'Client ID', help: 'For replying and uploading. Ends with .apps.googleusercontent.com', secret: false, optional: true },
    { key: 'clientSecret', label: 'Client secret', help: 'Belongs to the same OAuth client', secret: true, optional: true }
  ],
  setup: 'To only read comments, make a project in Google Cloud, turn on the YouTube Data API v3 and make an API key. To reply and upload as well, open console.cloud.google.com/auth/overview/personal with your channel’s Google account and make a client of the type “Desktop app”. Then turn on the YouTube Data API v3 in that project. If you use a project that’s “External” and in “Testing” instead, add your own Google account as a test user first. Google then ends the sign-in after 7 days, and you sign in again.\nYour video goes to YouTube exactly as the file is, also with hidden data in it, such as the place a phone wrote into it.',
  setupUrl: 'https://console.cloud.google.com/apis/credentials',
  can: abilities('YouTube', {
    comments: direct([], 'Published comments on the channel’s videos. Later replies to an old comment can be missed, and comments held for review aren’t read.'),
    reply: direct(['clientId', 'clientSecret']),
    post: hand('YouTube doesn’t let apps write community posts yet.'),
    video: direct(['clientId', 'clientSecret'], 'Playlists and scheduling have to be done on YouTube.')
  }),
  level: 'automatic',
  why: 'YouTube allows it with your express consent beforehand, for exactly these actions.',
  auto: { reply: { perHour: 3, perDay: 10, perThread: 2 }, video: { perHour: 1, perDay: 2 } },
  ai: { how: 'field', option: 'synthetic' },
  max: { reply: { body: 10_000 }, video: { title: 100, body: 5_000 }, post: { body: 5_000 } },
  format: 'plain',
  options: [
    { key: 'privacy', label: 'Who can see it', kinds: ['video'], type: 'choice', seen: true, choices: [{ value: 'private', label: 'Only you' }, { value: 'unlisted', label: 'Everybody with the link' }, { value: 'public', label: 'Everybody' }] },
    { key: 'captions', label: 'Language of the captions', help: 'As YouTube writes it, like en or pt-BR. Only counts when the video has captions', kinds: ['video'], type: 'text', preset: 'en', optional: true },
    { key: 'kids', label: 'Made for children', help: 'YouTube wants you to say so', kinds: ['video'], type: 'switch' },
    { key: 'synthetic', label: 'Shows something realistic that was altered or made with AI', kinds: ['video'], type: 'switch' }
  ],
  files: [
    { kind: 'video', role: 'video', min: 1, max: 1, bytes: 256 * 1024 ** 3, types: ['mp4', 'mov', 'webm', 'mkv', 'avi', 'm4v', 'mpg', 'mpeg'] },
    { kind: 'video', role: 'thumbnail', min: 0, max: 1, bytes: 50 * 1024 ** 2, types: ['png', 'jpg', 'jpeg'] },
    { kind: 'video', role: 'captions', min: 0, max: 1, bytes: 1_000_000, types: ['srt'] }
  ],
  rules: 'No < or > in a title or description.',
  submitUrl: 'https://studio.youtube.com/'
} satisfies ChannelInfo as ChannelInfo

// Read on 26 December 2026:
//   https://developer.vimeo.com/api/upload/videos, .../api/upload/thumbnails, .../api/reference/videos (name 128,
//   description 5,000, privacy.view; a reply to a comment needs the scope "interact")
//   https://developer.vimeo.com/guidelines/rate-limiting
//   https://help.vimeo.com/hc/en-us/articles/12427789081745 (a token of one's own), .../12427803706001 (free accounts
//   have to ask for upload access), .../12426199699985 (who can watch; "Unlisted" needs a paid plan),
//   .../25551485186833 and .../40699250643345 (what needs the AI label, and where to set it)
//   https://vimeo.com/legal/policies/community-guidelines (1.8, and bots count as spam)
// The API has no field for the AI label, so `check` in the adapter only lets such a video go up private.
// A video's file can have 300 GB there. 32 GB are Switchboard's own limit, for a sensible number of parts.
// Vimeo takes captions as WebVTT only, and doesn't say how long a comment can be.
import { abilities, direct, type ChannelInfo } from '../outreach'

export default {
  id: 'vimeo',
  name: 'Vimeo',
  group: 'video',
  signIn: 'token',
  fields: [{ key: 'token', label: 'Access token', help: 'From your own app on developer.vimeo.com', secret: true }],
  setup: /* @__PURE__ */ [
    '1. Sign in to developer.vimeo.com/apps with the account the videos go to, and click “Create an app”.',
    '2. Only with a free account: open the app, find “Upload Access” under “Permissions” and ask for it. Vimeo looks at that by hand, which can take five working days. Paid plans have it already.',
    '3. In the app, go to “Generate Access Token” and choose “Authenticated (you)”.',
    '4. Tick “Private”, “Upload” and “Edit”, and “Interact” to answer comments. Leave the others off.',
    '5. Click “Generate”, copy the token and paste it here. Vimeo shows it only once.',
    'Your video goes to Vimeo exactly as the file is, also with hidden data in it, such as the place a phone wrote into it.'
  ].join('\n'),
  setupUrl: 'https://developer.vimeo.com/apps',
  can: abilities('Vimeo', {
    comments: direct([], 'Comments on your newest 100 videos. Where there are many, older ones can be missed.'),
    reply: direct(['token'], 'Only with a token that has “Interact”.'),
    video: direct(['token'], 'Captions and Vimeo’s AI label have to be added on Vimeo.')
  }),
  level: 'approval',
  why: 'Vimeo counts comments and uploads by bots as spam, so you approve every single one. Vimeo also wants a label on videos that look real but were altered or made with AI: a real person saying or doing something they didn’t, changed footage of a real event or place, or a lifelike scene that never happened. A cloned voice counts, too. The label is a checkbox on Vimeo itself, so such a video goes up for “Only you” first. “Everybody with the link” needs a paid plan.',
  ai: { how: 'text' },
  max: { reply: { body: 2_000, ours: true }, video: { title: 128, body: 5_000 } },
  format: 'plain',
  options: [
    { key: 'privacy', label: 'Who can see it', help: '“Everybody with the link” needs a paid plan', kinds: ['video'], type: 'choice', choices: [{ value: 'nobody', label: 'Only you' }, { value: 'unlisted', label: 'Everybody with the link' }, { value: 'anybody', label: 'Everybody' }] },
    { key: 'realistic', label: 'Shows something realistic that was altered or made with AI', help: 'Vimeo wants a label then, and it can only be set there. So the video goes up for “Only you” first', kinds: ['video'], type: 'switch' }
  ],
  files: [
    { kind: 'video', role: 'video', min: 1, max: 1, bytes: 32 * 1024 ** 3, types: ['mp4', 'mov', 'webm', 'mkv', 'avi', 'm4v', 'mpg', 'mpeg'] },
    { kind: 'video', role: 'thumbnail', min: 0, max: 1, bytes: 10 * 1024 ** 2, types: ['png', 'jpg', 'jpeg'] }
  ],
  rules: 'Videos that look real but were altered or made with AI need Vimeo’s label. Set “Shows something realistic that was altered or made with AI” to yes for them, and “Who can see it” to “Only you”: the user sets the label on Vimeo and opens the video to others afterwards. Animation, obvious effects and small edits don’t need it.',
  leaves: 'The token still works until you delete it in your app on developer.vimeo.com.'
} satisfies ChannelInfo as ChannelInfo

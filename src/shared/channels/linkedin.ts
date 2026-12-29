// By hand: LinkedIn's API terms forbid using the API "to automate posting".
// Checked on 25 December 2026:
//   https://www.linkedin.com/legal/l/api-terms-of-use (section 3.1)
//   https://www.linkedin.com/help/linkedin/answer/a528176 (3,000 characters, “Start a post” on the homepage)
// Not confirmed: whether LinkedIn wants texts by an AI to be marked.
import { abilities, direct, hand, type ChannelInfo } from '../outreach'

export default {
  id: 'linkedin',
  name: 'LinkedIn',
  group: 'social',
  signIn: 'none',
  fields: [],
  setup: 'Nothing to set up. LinkedIn doesn’t allow automated posting, so you post there yourself: Switchboard has the text ready and opens your homepage.',
  setupUrl: null,
  can: abilities('LinkedIn', { post: hand('On your own profile, or on a company page you manage.') }),
  level: 'hand',
  why: 'LinkedIn’s terms don’t let apps automate posting, so the last click is yours.',
  ai: { how: 'none' },
  max: { post: { body: 3_000 } },
  format: 'plain',
  rules: 'Plain text without Markdown. Say in the first lines what was made and who it’s for. Write in the voice of the person who posts it. No made-up numbers or praise.',
  checklist: [
    'Choose “Start a post” at the top of your homepage.',
    'Check whether it goes out as you or as a company page.',
    'Paste the text and read it once more: it goes out under your name.',
    'Add a picture or a link if it helps, then post it.'
  ],
  submitUrl: 'https://www.linkedin.com/feed/',
  cost: { tag: 'free', price: 'Free through a service for a few accounts, more accounts cost money there.', checked: '28 December 2026' },
  through: {
    can: {
      comments: direct([], 'Comments under what was posted through the service.'),
      reply: direct(),
      post: direct([], 'On your profile or a company page, with up to nine pictures.'),
      video: direct([], 'One video with a text.')
    },
    level: 'approval',
    why: 'LinkedIn’s terms don’t let apps automate posting. Switchboard can send a post there, but only one you approved yourself.',
    ai: { how: 'text' },
    max: { post: { body: 3_000 }, reply: { body: 1_250, ours: true }, video: { body: 3_000 } },
    files: [
      { kind: 'post', role: 'image', min: 0, max: 9, bytes: 5_000_000, types: ['jpg', 'jpeg', 'png'] },
      { kind: 'video', role: 'video', min: 1, max: 1, bytes: 100_000_000, types: ['mp4', 'mov'] }
    ]
  }
} satisfies ChannelInfo as ChannelInfo

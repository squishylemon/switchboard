// By hand: the API has nothing for devlogs. Its permissions cover the profile, games and collections.
// Checked on 25 December 2026:
//   https://itch.io/docs/api/oauth (the permissions)
//   https://itch.io/docs/creators/quality-guidelines (AI has to be disclosed on the project's page)
//   https://itch.io/docs/general/community-rules (no advertising in comments and communities)
//   https://itch.io/post/6938357 (the address of the posts; it sends signed-out visitors to the sign-in,
//   while a made-up one next to it isn't found)
// Not confirmed: the longest title and text, so `max` is Switchboard's own limit.
import { abilities, hand, type ChannelInfo } from '../outreach'

export default {
  id: 'itchio',
  name: 'itch.io',
  group: 'games',
  devlog: true,
  signIn: 'none',
  fields: [],
  setup: 'Nothing to set up. itch.io has no way for apps to write a devlog, so you post it yourself: Switchboard has the text ready and opens your posts there.',
  setupUrl: null,
  can: abilities('itch.io', { post: hand('A devlog of one of your projects.') }),
  level: 'hand',
  why: 'itch.io’s API can’t write devlogs, so you add this one yourself.',
  ai: { how: 'none' },
  max: { post: { title: 100, body: 10_000, ours: true } },
  format: 'plain',
  rules: 'For players and other makers: what’s new, why it was made that way and what to try first. Name the version. Plain text; headings and pictures are added on itch.io. The length limits here are Switchboard’s own.',
  checklist: [
    'Open the “New devlog” menu and choose the project. A post without a project works, too.',
    'Paste the title and the text, and add a picture.',
    'If the project uses generative AI, check that its page says so under “AI Disclosure”.',
    'Look at the preview, then publish it.'
  ],
  submitUrl: 'https://itch.io/dashboard/posts'
} satisfies ChannelInfo as ChannelInfo

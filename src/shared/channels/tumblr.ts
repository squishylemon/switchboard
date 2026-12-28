// By hand: Tumblr has an API for posts, but its guidelines say not to "post content automatically,
// systematically, or programmatically".
// Checked on 25 December 2026:
//   https://www.tumblr.com/policy/en/community (last changed 9 January 2026)
//   https://www.tumblr.com/docs/en/api/v2 (limits per day)
// Not confirmed: the longest text, so `max` is Switchboard's own limit. Also the address of the page for a
// new post: tumblr.com/new sends everybody to the sign-in, as any other address there does.
import { abilities, hand, type ChannelInfo } from '../outreach'

export default {
  id: 'tumblr',
  name: 'Tumblr',
  group: 'blog',
  devlog: true,
  signIn: 'none',
  fields: [],
  setup: 'Nothing to set up. Tumblr doesn’t want automated posts, so you post there yourself: Switchboard has the text ready and opens Tumblr’s start page, because the address for a new post isn’t confirmed.',
  setupUrl: null,
  can: abilities('Tumblr', { post: hand('Tags are added on Tumblr.') }),
  level: 'hand',
  why: 'Tumblr’s guidelines ask people not to post automatically, so the last click is yours.',
  ai: { how: 'none' },
  max: { post: { body: 10_000, ours: true } },
  format: 'plain',
  rules: 'Write like a person with a blog, not like an advert. Only suggest tags that really fit: misleading tags and too many of them count as spam. The length limit here is Switchboard’s own.',
  checklist: [
    'Start a new text post on the blog it belongs to.',
    'Paste the text. A title and pictures are up to you.',
    'Add a few tags that really fit.',
    'Look at the preview, then post it.'
  ],
  submitUrl: 'https://www.tumblr.com/'
} satisfies ChannelInfo as ChannelInfo

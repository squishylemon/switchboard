// By hand, or through a service. X's own API has no free tier any more: it's paid per request, $0.015 for a post
// and $0.20 for one with a link.
// Checked on 28 December 2026:
//   https://docs.x.com/x-api/getting-started/pricing
//   https://docs.x.com/developer-guidelines (an automated account says so with X's label and in its bio, with who
//   runs it; it only answers people who wrote to it, once each; only through the API)
//   https://docs.x.com/fundamentals/counting-characters
//   https://docs.x.com/x-api/media/quickstart/media-upload-chunked and /x-api/posts/create-post (made_with_ai is about media)
// Not confirmed: whether X wants texts by an AI to be marked. Its label is for pictures and videos.
import { abilities, direct, hand, type ChannelInfo } from '../outreach'

export default {
  id: 'x',
  name: 'X (Twitter)',
  group: 'social',
  signIn: 'none',
  fields: [],
  setup: 'Nothing to set up to post by hand: Switchboard has the text ready and opens the page for a new post.',
  setupUrl: null,
  can: abilities('X', { post: hand('Switchboard has the text. You can add pictures or a video on X.') }),
  level: 'hand',
  why: 'X’s own API has no free tier, so without a service you post there yourself.',
  ai: { how: 'none' },
  cost: { tag: 'free', price: 'Free through Buffer for a few accounts. Zernio charges what X does: about $0.015 a post, or $0.20 with a link in it.', checked: '28 December 2026' },
  max: { post: { body: 280 } },
  counts: 'x',
  format: 'plain',
  rules: 'One thought per post. A link counts as 23 characters and an emoji as two. One or two hashtags at most.',
  checklist: ['Check that you’re signed in with the right account.', 'Paste the text, and add pictures or a video if they help.', 'Read it once more, then post it.'],
  submitUrl: 'https://x.com/compose/post',
  through: {
    can: {
      comments: direct([], 'Answers to your posts, and posts that mention you.'),
      reply: direct(),
      post: direct([], 'With up to four pictures.'),
      video: direct([], 'One video with a short text.')
    },
    level: 'automatic',
    why: 'X allows accounts that post by themselves, if they say so: turn on X’s label for automated accounts, and write in the bio that it’s automated and who runs it. It may only answer people who wrote to it, once each.',
    auto: { post: { perHour: 1, perDay: 3 }, reply: { perHour: 5, perDay: 20, perThread: 1 }, video: { perHour: 1, perDay: 1 } },
    ai: { how: 'text' },
    max: { post: { body: 280 }, reply: { body: 280 }, video: { body: 280 } },
    options: [{ key: 'ai', label: 'The picture or video was made with AI', help: 'Then X’s own label is turned on', kinds: ['post', 'video'], type: 'switch', withFiles: true }],
    files: [
      { kind: 'post', role: 'image', min: 0, max: 4, bytes: 5_000_000, types: ['png', 'jpg', 'jpeg', 'webp'] },
      { kind: 'video', role: 'video', min: 1, max: 1, bytes: 100_000_000, types: ['mp4', 'mov'] }
    ],
    rules: 'One thought per post. A link counts as 23 characters and an emoji as two. One or two hashtags at most, and none only because it’s trending. Never mention somebody who didn’t write to this account. Answer each person once, and not at all when they ask for that.'
  }
} satisfies ChannelInfo as ChannelInfo

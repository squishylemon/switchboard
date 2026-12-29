// By hand: Instagram's API fetches every picture from an address: "We will cURL the image using the URL that you
// specify so the image must be on a public server." Switchboard has no server.
// Checked on 26 December 2026:
//   https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media
//     (the server; a caption of 2,200 characters, 30 hashtags and 20 @ tags)
//   https://transparency.meta.com/enforcement/taking-action/transparency-for-ai-generated-media/ (2 December 2026)
// Instagram's help pages can only be read in a search:
//   https://help.instagram.com/1631821640426723/ (photos 1080 pixels wide, from 1.91:1 to 3:4)
//   https://help.instagram.com/225190788256708 (on a computer: Create, Post, Select from computer)
// They contradict each other: another one says 4:5 where this one says 3:4, and older ones say that photos can't
// be uploaded from a computer. The checklist only has what's true for both shapes, and names the app as the other way.
// Not confirmed: that the 2,200 count in the app as well, as they're from the API. Also what the tool for AI
// content is called when you post: Meta's page only says "the disclosure tool".
import { abilities, direct, hand, type ChannelInfo } from '../outreach'

export default {
  id: 'instagram',
  name: 'Instagram',
  group: 'social',
  signIn: 'none',
  fields: [],
  setup: 'Nothing to set up. Instagram only takes pictures from an app if they’re on a public web server first, and Switchboard has none. So you post there yourself: Switchboard has the caption ready and opens Instagram.',
  setupUrl: null,
  can: abilities('Instagram', { post: hand('The caption. You add the picture or video on Instagram: a post needs one.') }),
  level: 'hand',
  why: 'Instagram only takes pictures from an app if they’re on a public web server first, so you post this one yourself.',
  ai: { how: 'field', option: 'ai' },
  max: { post: { body: 2_200 } },
  format: 'plain',
  needsPicture: true,
  options: [{ key: 'ai', label: 'The picture, video or sound is realistic and was made or changed a lot with AI', help: 'Then Meta requires you to say so when you post', kinds: ['post'], type: 'switch' }],
  rules: 'This is the caption under a picture or video, so start with what makes people look twice, and don’t describe what they see anyway. 30 hashtags and 20 mentions at most, but a few that really fit are better.',
  checklist: [
    'Have the picture ready: best 1080 pixels wide, and between 1.91:1 (wide) and 4:5 (tall). Instagram crops shapes it doesn’t take.',
    'Check that you’re signed in with the right account.',
    'Click “Create”, then “Post”, and choose the picture or video from your computer. If that isn’t there, use the app on your phone.',
    'Paste the caption.',
    'If a realistic picture, video or sound was made or changed a lot with AI, say so with Instagram’s own tool for it. Meta requires that, and stops recommending posts that don’t. Drawings, cartoons and small edits don’t need it.',
    'Look at it once more, then share it.'
  ],
  submitUrl: 'https://www.instagram.com/',
  cost: { tag: 'free', price: 'Free through a service for a few accounts, more accounts cost money there.', checked: '28 December 2026' },
  through: {
    can: {
      comments: direct([], 'Comments under your posts.'),
      reply: direct(),
      post: direct([], 'One to ten pictures with a caption. The account has to be a professional one.'),
      video: direct([], 'A Reel with a caption. The account has to be a professional one.')
    },
    level: 'automatic',
    why: 'Meta lets apps it has reviewed post on a professional account and answer comments there, and these services have been.',
    auto: { post: { perHour: 1, perDay: 3 }, reply: { perHour: 5, perDay: 20, perThread: 2 }, video: { perHour: 1, perDay: 1 } },
    ai: { how: 'text' },
    max: { post: { body: 2_200 }, reply: { body: 2_200, ours: true }, video: { body: 2_200 } },
    needsPicture: false,
    options: [{ key: 'ai', label: 'The picture, video or sound is realistic and was made or changed a lot with AI', kinds: ['post', 'video'], type: 'switch', withFiles: true }],
    files: [
      { kind: 'post', role: 'image', min: 1, max: 10, bytes: 8_000_000, types: ['jpg', 'jpeg', 'png'] },
      { kind: 'video', role: 'video', min: 1, max: 1, bytes: 100_000_000, types: ['mp4', 'mov'] }
    ],
    rules: 'This is the caption under a picture or video, so start with what makes people look twice, and don’t describe what they see anyway. 30 hashtags and 20 mentions at most, but a few that really fit are better. Pictures between 1.91:1 (wide) and 4:5 (tall). Links in a caption can’t be clicked.'
  }
} satisfies ChannelInfo as ChannelInfo

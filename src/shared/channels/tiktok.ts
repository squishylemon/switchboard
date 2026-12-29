// By hand: until TikTok has audited an app, its posts stay private, and the audit's rules don't accept
// "a utility tool to help upload contents to the account(s) you or your team manages".
// Checked on 25 December 2026:
//   https://developers.tiktok.com/doc/content-sharing-guidelines (30 November 2026)
//   https://developers.tiktok.com/doc/content-posting-api-reference-direct-post (22 December 2026: 2,200 for a caption)
//   https://support.tiktok.com/en/using-tiktok/creating-videos/ai-generated-content (the AI label; read in a search)
// The 2,200 are for apps. On the website it can be more, but TikTok's own figure for it wasn't found.
// Not confirmed: the largest video on the website, so there are no `files` here.
import { abilities, direct, hand, type ChannelInfo } from '../outreach'

export default {
  id: 'tiktok',
  name: 'TikTok',
  group: 'video',
  signIn: 'none',
  fields: [],
  setup: 'Nothing to set up. TikTok doesn’t accept apps that only post to your own account, so you upload the video yourself: Switchboard has the caption ready and opens the upload page.',
  setupUrl: null,
  can: abilities('TikTok', { video: hand('Switchboard has the caption. You choose the video on TikTok.') }),
  level: 'hand',
  why: 'TikTok doesn’t accept tools made for posting to your own account, so you upload the video yourself.',
  ai: { how: 'field', option: 'ai' },
  max: { video: { body: 2_200 } },
  format: 'plain',
  options: [{ key: 'ai', label: 'The video was made or changed a lot with AI', help: 'Then turn on TikTok’s label for it when you post', kinds: ['video'], type: 'switch' }],
  rules: 'This is the caption under a video, so keep it short and start with what people will see. Hashtags work with a space between them. No text or logo that only advertises, and nothing the video doesn’t show.',
  checklist: [
    'Choose the video on the upload page.',
    'Paste the caption.',
    'Choose who can see it.',
    'If it was made or changed a lot with AI, turn on the label for AI-generated content.',
    'If it advertises something, say so in TikTok’s own setting for it.',
    'Watch it once more, then post it.'
  ],
  submitUrl: 'https://www.tiktok.com/upload',
  cost: { tag: 'free', price: 'Free through a service for a few accounts, more accounts cost money there.', checked: '28 December 2026' },
  through: {
    can: {
      comments: direct([], 'Comments under videos that were posted through the service.'),
      reply: direct(),
      video: direct([], 'One video with its caption.')
    },
    level: 'approval',
    why: 'TikTok wants a person to agree to every single upload. Switchboard can send a video there, but only one you approved yourself.',
    ai: { how: 'text' },
    max: { video: { body: 2_200 }, reply: { body: 150, ours: true } },
    options: [
      { key: 'ai', label: 'It has realistic pictures or sound made or changed a lot with AI', help: 'TikTok requires its label for that', kinds: ['video'], type: 'switch' },
      { key: 'promotes', label: 'It promotes you, your project or your business', help: 'TikTok requires you to say so, and shows “Promotional content”', kinds: ['video'], type: 'switch' }
    ],
    files: [{ kind: 'video', role: 'video', min: 1, max: 1, bytes: 100_000_000, types: ['mp4', 'mov'] }]
  }
} satisfies ChannelInfo as ChannelInfo

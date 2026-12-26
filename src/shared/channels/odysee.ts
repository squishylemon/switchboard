// By hand: no official API for uploads was found.
// Checked on 25 December 2026 (the pages have no date):
//   https://help.odysee.tv/category-uploading/category-fileuploads/settings/ (fields, thumbnail, 5 tags)
//   https://help.odysee.tv/category-uploading/category-textuploads/settings (posts, in Markdown)
//   https://help.odysee.tv/communityguidelines/ (AI is fine, but not in bulk or with little effort)
// Not confirmed: the longest title and text, so `max` is Switchboard's own limit, the largest video, so there
// are no `files` here, and the address of the upload page: every address on odysee.com seems to exist.
import { abilities, hand, type ChannelInfo } from '../outreach'

export default {
  id: 'odysee',
  name: 'Odysee',
  group: 'video',
  signIn: 'none',
  fields: [],
  setup: 'Nothing to set up. You upload there yourself: Switchboard has the text ready and opens Odysee’s start page, because the address of its upload page isn’t confirmed.',
  setupUrl: null,
  can: abilities('Odysee', {
    post: hand('A text post on your channel.'),
    video: hand('Switchboard has the title and the description. You choose the video on Odysee.')
  }),
  level: 'hand',
  why: 'Odysee has no official way for apps to upload that we know of, so you do that part yourself.',
  ai: { how: 'none' },
  max: { post: { title: 100, body: 10_000, ours: true }, video: { title: 100, body: 5_000, ours: true } },
  format: 'markdown',
  rules: 'A title that says what it’s about and makes people curious. For a video, explain what’s in it in as few or as many words as it needs; a list of search words doesn’t help. Work made with AI needs a real idea and care: mass-produced posts are held back or removed. The length limits here are Switchboard’s own.',
  checklist: [
    'Sign in and choose the channel it belongs to.',
    'Start a new upload, or a new post for a text.',
    'Paste the title and the text.',
    'For a video, add a thumbnail of 1280 × 720 or 1920 × 1080 pixels.',
    'Add up to 5 tags and choose the language.',
    'If you see a network error, wait a few minutes and look under “Uploads” before you try again. It may be there already.'
  ],
  submitUrl: 'https://odysee.com/'
} satisfies ChannelInfo as ChannelInfo

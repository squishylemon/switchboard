// By hand: posting to a Page needs an app of Meta's, and Meta's own pages contradict each other on whether
// what an app posts is public before Meta has reviewed it.
// Checked on 26 December 2026:
//   https://developers.facebook.com/documentation/pages-api/overview (permissions for Pages need App Review; read in a search)
//   https://developers.facebook.com/support/faq/ (without a review, an app reaches what its own people own; read in a search)
//   https://www.facebook.com/help/121317464722113 (pictures: JPEG, BMP, PNG, GIF or TIFF under 15 MB, PNG best below 1 MB)
//   https://transparency.meta.com/enforcement/taking-action/transparency-for-ai-generated-media/ (2 December 2026)
// How to switch into a Page was only read in a search of facebook.com/help.
// Not confirmed: the longest text, so `max` is Switchboard's own limit. Also what the tool for AI content is
// called in the post window: Meta's page only says "the disclosure tool". The address of a page for a new post
// isn't documented either, so `submitUrl` is the start page.
import { abilities, hand, type ChannelInfo } from '../outreach'

export default {
  id: 'facebook',
  name: 'Facebook',
  group: 'social',
  signIn: 'none',
  fields: [],
  setup: 'Nothing to set up. Meta’s own pages contradict each other on whether everybody can see what an app posts before Meta has reviewed the app. So you post there yourself: Switchboard has the text ready and opens Facebook’s start page.',
  setupUrl: null,
  can: abilities('Facebook', { post: hand('On your Page or your own profile. You can add pictures or a video on Facebook.') }),
  level: 'hand',
  why: 'It isn’t clear whether everybody could see what an app posts to your Page before Meta has reviewed the app, so the last click is yours.',
  ai: { how: 'field', option: 'ai' },
  max: { post: { body: 5_000, ours: true } },
  format: 'plain',
  options: [{ key: 'ai', label: 'It has a realistic picture, video or sound made or changed a lot with AI', help: 'Then Meta requires you to say so when you post', kinds: ['post'], type: 'switch' }],
  rules: 'Plain text without Markdown. Say in the first sentence what’s new, and write like somebody who talks to people who already follow the project. The length limit here is Switchboard’s own.',
  checklist: [
    'To post as your Page, click your profile picture at the top right and switch to the Page first.',
    'Click the box for a new post at the top of your Feed, and paste the text.',
    'Add pictures if they help. They have to be under 15 MB each, and a PNG looks best below 1 MB.',
    'If a realistic picture, video or sound was made or changed a lot with AI, say so with Facebook’s own tool for it. Meta requires that, and stops recommending posts that don’t. Drawings, cartoons and small edits don’t need it.',
    'Check who can see it and whether it goes out as you or as the Page.',
    'Read it once more, then post it.'
  ],
  submitUrl: 'https://www.facebook.com/'
} satisfies ChannelInfo as ChannelInfo

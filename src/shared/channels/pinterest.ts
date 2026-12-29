// By hand: Pins that an app makes are only visible to their creator until Pinterest has let the app in twice, first
// for a trial and then for "Standard access", with a video of its sign-in. That's too much for a tool everybody
// sets up for themselves.
// Checked on 26 December 2026:
//   https://developers.pinterest.com/docs/key-concepts/access-tiers/ (read in a search)
//   https://help.pinterest.com/en/article/review-pin-specs (title 100, description 800, picture 20 MB on the web, videos)
//   https://help.pinterest.com/en/article/create-a-pin-from-an-image-or-video (the steps, and “Mark as AI-Modified”)
//   https://help.pinterest.com/en/article/gen-ai-labels (Pinterest also adds the label by itself)
//   https://policy.pinterest.com/en/commercial-and-branded-content-guidelines (read in a search)
// Not confirmed: that Pins made with AI must be marked. Also the address of the page for a new Pin: signed out,
// pinterest.com sends everybody to its start page, whatever the address. So `submitUrl` is the start page.
import { abilities, direct, hand, type ChannelInfo } from '../outreach'

export default {
  id: 'pinterest',
  name: 'Pinterest',
  group: 'social',
  signIn: 'none',
  fields: [],
  setup: 'Nothing to set up. Pinterest only shows an app’s Pins to everybody after two reviews, so you make the Pin yourself: Switchboard has the title and the description ready and opens Pinterest’s start page, because the address for a new Pin isn’t confirmed.',
  setupUrl: null,
  can: abilities('Pinterest', { post: hand('The title and description of a Pin. You add the picture or video on Pinterest: a Pin needs one.') }),
  level: 'hand',
  why: 'Pinterest only shows an app’s Pins to everybody after two reviews, so you make this one yourself.',
  ai: { how: 'field', option: 'ai' },
  max: { post: { title: 100, body: 800 } },
  format: 'plain',
  needsPicture: true,
  options: [
    { key: 'ai', label: 'The picture or video was made or changed with AI', help: 'Then turn on “Mark as AI-Modified” when you make the Pin', kinds: ['post'], type: 'switch' },
    { key: 'link', label: 'Link', help: 'Where the Pin leads to', kinds: ['post'], type: 'text', optional: true }
  ],
  rules: 'The picture does most of the work, so say in the text what it shows and what people find behind the link. People don’t see the description while they scroll, so the title has to work alone. Nothing the picture or the link doesn’t show.',
  checklist: [
    'Have the picture ready: JPEG, PNG or WebP, up to 20 MB. A video has to be an MP4 or M4V of 4 seconds to 5 minutes.',
    'Click “Create” at the top left. With a business account, open the menu there and choose “Create Pin”.',
    'Add the picture, then paste the title and the description.',
    'Add the link if there is one, and choose a board.',
    'If AI made or changed any of it, turn on “Mark as AI-Modified”. Pinterest can also add its AI label by itself.',
    'If somebody pays you for it, say so with Pinterest’s paid partnership tool.',
    'Look at it once more, then publish it.'
  ],
  submitUrl: 'https://www.pinterest.com/',
  cost: { tag: 'free', price: 'Free through a service for a few accounts, more accounts cost money there.', checked: '28 December 2026' },
  through: {
    can: { post: direct([], 'One picture with a title and a description, on the board you chose.') },
    level: 'approval',
    why: 'Pinterest wants a person to choose every Pin. Switchboard can make one there, but only one you approved yourself.',
    ai: { how: 'text' },
    max: { post: { title: 100, body: 500 } },
    needsPicture: false,
    options: [
      { key: 'ai', label: 'The picture was made or changed with AI', help: 'Then Pinterest’s own label is turned on', kinds: ['post'], type: 'switch' },
      { key: 'link', label: 'Link', help: 'Where the Pin leads to', kinds: ['post'], type: 'text', optional: true }
    ],
    files: [{ kind: 'post', role: 'image', min: 1, max: 1, bytes: 20_000_000, types: ['jpg', 'jpeg', 'png', 'webp'] }]
  }
} satisfies ChannelInfo as ChannelInfo

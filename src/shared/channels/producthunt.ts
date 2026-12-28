// By hand: apps can only read, unless Product Hunt gives them more, and never for commercial purposes.
// Checked on 25 December 2026:
//   https://help.producthunt.com/en/articles/17834537-4-build-your-product-page (1 November 2026: all the limits)
//   https://help.producthunt.com/en/articles/479557-how-to-post-a-product (1 November 2026: accounts, “Submit”)
//   https://help.producthunt.com/en/articles/10030102-commenting-guidelines (28 July 2025: comments by an AI)
//   https://api.producthunt.com/v2/docs
// The title is the tagline. The name (40 characters) and the first comment (5,000) have no place in a
// draft: the user writes the comment, as Product Hunt may remove comments made by an AI.
// Not confirmed: the address of the form, so this opens the start page, where “Submit” is.
import { abilities, hand, no, type ChannelInfo } from '../outreach'

export default {
  id: 'producthunt',
  name: 'Product Hunt',
  group: 'community',
  signIn: 'none',
  fields: [],
  setup: 'Nothing to set up here, but you need a personal account on Product Hunt, and a new one has to get access to posting first. Switchboard has the tagline and the description ready and opens the start page, because the address of the form isn’t confirmed. Choose “Submit” there.',
  setupUrl: null,
  can: abilities('Product Hunt', {
    comments: no('Switchboard doesn’t read comments there. Answer them yourself: people want to talk to who made it.'),
    reply: no('Product Hunt may remove comments written by an AI, so the answers are yours to write.'),
    post: hand('A launch: the title is the tagline, the text is the description.')
  }),
  level: 'hand',
  why: 'Product Hunt doesn’t let apps launch a product, and it wants to hear from the people who made it.',
  ai: { how: 'none' },
  max: { post: { title: 60, body: 500 } },
  format: 'plain',
  needsPicture: true,
  rules: 'The title is the tagline: say exactly what the product does, without “the best” or “#1”. The text is the description: first what it’s good for, then the features that do it. Only what people can use today. Don’t write the first comment or any answers: the user does that.',
  checklist: [
    'Sign in with your personal account and choose “Submit” at the top right.',
    'Enter the name, up to 40 characters, without a slogan or emoji.',
    'Paste the title as the tagline and the text as the description.',
    'Add a square logo, 240 × 240 pixels and up to 2 MB.',
    'Add at least one picture of the product in use. 1270 × 760 pixels works best, and three or more are better.',
    'Write the first comment yourself, up to 5,000 characters: why you made it, and what you’d like to hear.',
    'Don’t ask people for votes.',
    'Be there on the day to answer comments in your own words.'
  ],
  submitUrl: 'https://www.producthunt.com/'
} satisfies ChannelInfo as ChannelInfo

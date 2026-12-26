import { abilities, hand, no, type ChannelInfo } from '../outreach'

export default {
  id: 'reddit',
  name: 'Reddit',
  group: 'community',
  signIn: 'none',
  fields: [],
  setup: 'Nothing to set up. Reddit has closed its API to new apps, so you post there yourself: Switchboard has the text ready and opens the page.',
  setupUrl: null,
  can: abilities('Reddit', {
    comments: no('Reddit has closed its API to new apps, so its comments can’t be read here.'),
    reply: no('Without reading comments, there’s nothing to answer here.'),
    post: hand('Many communities have rules about advertising. Read them before you post.')
  }),
  level: 'hand',
  why: 'Reddit has closed its API to new apps and blocks automated posting without it.',
  ai: { how: 'none' },
  max: { post: { title: 300, body: 40_000 } },
  format: 'markdown',
  options: [{ key: 'community', label: 'Community', help: 'Without r/', kinds: ['post'], type: 'text', goesTo: 'r/' }],
  rules: 'Write as a person who made something, not as an advert. The title can’t be changed later.',
  submitUrl: 'https://www.reddit.com/r/{community}/submit'
} satisfies ChannelInfo as ChannelInfo

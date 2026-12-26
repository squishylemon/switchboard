// Only a checklist: Hacker News wants no generated text and no automated posts, so nobody drafts for it.
// Checked on 25 December 2026 (the pages have no date):
//   https://news.ycombinator.com/newsguidelines.html
//   https://news.ycombinator.com/showhn.html
import { abilities, no, type ChannelInfo } from '../outreach'

const OWN_WORDS = 'Hacker News doesn’t allow generated text, so this one is yours to write.'

export default {
  id: 'hackernews',
  name: 'Hacker News',
  group: 'community',
  signIn: 'none',
  fields: [],
  setup: 'Nothing to set up. Hacker News is for people talking to people: it allows no generated text and no automated posts. Switchboard only has a checklist and opens the page. The words are yours.',
  setupUrl: null,
  can: abilities('Hacker News', { reply: no(OWN_WORDS), post: no(OWN_WORDS) }),
  level: 'hand',
  why: 'Hacker News asks people to write everything themselves and not to automate posting.',
  ai: { how: 'none' },
  max: {},
  format: 'plain',
  checklist: [
    'Write everything yourself, also the comments. Don’t let an AI edit them either.',
    'Is it something people can try? Then start the title with “Show HN”. It should be your own work, and easy to try without signing up.',
    'A blog post, a newsletter or a sign-up page isn’t a Show HN. Submit it as a normal link.',
    'A small new version usually isn’t enough for a Show HN. A major overhaul probably is.',
    'Keep the title plain: no capitals for effect, no exclamation marks, no praise. For an article, use its own title.',
    'Link to the original source. Add [video] or [pdf] to the title if it’s one.',
    'Don’t ask anybody for votes or comments.',
    'Take time to answer questions, and stay kind and curious.',
    'Don’t delete it to post it again, and don’t use the site mainly to promote something.'
  ],
  submitUrl: 'https://news.ycombinator.com/submit'
} satisfies ChannelInfo as ChannelInfo

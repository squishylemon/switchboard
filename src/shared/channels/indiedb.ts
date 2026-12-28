// By hand: no API for news was found, only old posts by the staff that one is planned.
// Checked on 25 December 2026, but only through a search, because the site blocks being read by programs:
//   https://www.moddb.com/forum/thread/is-there-a-moddb-api/ (2016)
//   https://www.moddb.com/tutorials/using-moddb (news that ignore the guidelines are deleted)
//   https://www.moddb.com/news/introducing-indiedb (IndieDB and ModDB share what's posted)
// Not confirmed: the rules for titles, texts, pictures and AI, and the address of the form. `max` is
// Switchboard's own limit.
import { abilities, hand, type ChannelInfo } from '../outreach'

export default {
  id: 'indiedb',
  name: 'IndieDB',
  group: 'games',
  devlog: true,
  signIn: 'none',
  fields: [],
  setup: 'Nothing to set up. You post there yourself: Switchboard has the text ready and opens IndieDB’s start page, because the address of its form isn’t confirmed.',
  setupUrl: null,
  can: abilities('IndieDB', { post: hand('A news article on the page of your game.') }),
  level: 'hand',
  why: 'IndieDB has no way for apps to post news that we know of, so you add this one yourself.',
  ai: { how: 'none' },
  max: { post: { title: 100, body: 10_000, ours: true } },
  format: 'plain',
  rules: 'A real article, not a short note: what’s new in the game, with details players care about. Plain text; formatting and pictures are added on IndieDB. The length limits here are Switchboard’s own. IndieDB’s rules couldn’t be read, so the user checks them in the form.',
  checklist: [
    'Sign in and open the page of your game.',
    'Start a news article there, and read the guidelines next to the form: articles that don’t follow them can be deleted.',
    'Paste the title and the text, and add pictures.',
    'Look at ModDB before you post the same there: the two sites share articles, so it may be there already.'
  ],
  submitUrl: 'https://www.indiedb.com/'
} satisfies ChannelInfo as ChannelInfo

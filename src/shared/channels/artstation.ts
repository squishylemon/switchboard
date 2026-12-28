// By hand: no API for uploads was found.
// Checked on 25 December 2026, but only through a search, because the site blocks being read by programs:
//   https://80.lv/articles/artstation-adds-ai-declarations-default-ai-filtering-for-artwork/
//   https://www.tutkit.com/en/news/1027-artstation-ai-declaration-filter (9 November 2026: every new or edited
//   project has to say whether generative AI was used)
// Not confirmed: ArtStation's own text about it, all limits (`max` is Switchboard's own) and the address
// of the form.
import { abilities, hand, type ChannelInfo } from '../outreach'

export default {
  id: 'artstation',
  name: 'ArtStation',
  group: 'community',
  signIn: 'none',
  fields: [],
  setup: 'Nothing to set up. You upload the work yourself: Switchboard has the title and the description ready and opens ArtStation’s start page, because the address of its form isn’t confirmed.',
  setupUrl: null,
  can: abilities('ArtStation', { post: hand('The title and description of a project. You add the pictures on ArtStation.') }),
  level: 'hand',
  why: 'ArtStation has no way for apps to upload work that we know of, so you add this one yourself.',
  ai: { how: 'field', option: 'ai' },
  max: { post: { title: 100, body: 5_000, ours: true } },
  format: 'plain',
  needsPicture: true,
  options: [{ key: 'ai', label: 'Generative AI was used for the work', help: 'ArtStation asks this about every project. Such work is hidden from most visitors at first', kinds: ['post'], type: 'switch' }],
  rules: 'For other artists: what the piece is, what it was made for, and which tools and steps were used. Name everybody who worked on it. Never leave out that AI was used. The length limits here are Switchboard’s own.',
  checklist: [
    'Only upload work you made, or may show.',
    'Start a new project and add the pictures.',
    'Paste the title and the text.',
    'Answer truthfully under “Created with Generative AI”.',
    'Name the software you used and the people who worked on it, then publish it.'
  ],
  submitUrl: 'https://www.artstation.com/'
} satisfies ChannelInfo as ChannelInfo

// By hand: Newgrounds.io is an API for games, and nothing for news or uploads was found in it.
// Checked on 25 December 2026:
//   https://www.newgrounds.io/help/
//   https://www.newgrounds.com/wiki/help-information/terms-of-use/art-guidelines (no AI art in the Art Portal,
//   the blog is the place for it; only read in a search, because the site blocks being read by programs)
// Not confirmed: whether there are rules for texts by an AI, or for AI in games and sounds, all limits
// (`max` is Switchboard's own) and the address of the form.
import { abilities, hand, type ChannelInfo } from '../outreach'

export default {
  id: 'newgrounds',
  name: 'Newgrounds',
  group: 'games',
  devlog: true,
  signIn: 'none',
  fields: [],
  setup: 'Nothing to set up. You post there yourself: Switchboard has the text ready and opens Newgrounds’ start page, because the address of its form isn’t confirmed. Art made with AI is not allowed in the Art Portal.',
  setupUrl: null,
  can: abilities('Newgrounds', { post: hand('A news post on your own page. Never upload art made with AI to the Art Portal: Newgrounds doesn’t allow it.') }),
  level: 'hand',
  why: 'Newgrounds only has an API for games, so you write news there yourself.',
  ai: { how: 'none' },
  max: { post: { title: 100, body: 5_000, ours: true } },
  format: 'plain',
  rules: 'A news post for players and other makers, in a relaxed and personal voice: what’s new and where to play it. Never suggest uploading pictures made with AI: art made with AI isn’t allowed in the Art Portal. The length limits here are Switchboard’s own.',
  checklist: [
    'Art made with AI is not allowed in the Art Portal. Only upload art that people made.',
    'Sign in and start a news post on your own page.',
    'Paste the title and the text, and change what doesn’t sound like you.',
    'If you add a picture, check that no AI made it.',
    'Look at the preview, then post it.'
  ],
  submitUrl: 'https://www.newgrounds.com/'
} satisfies ChannelInfo as ChannelInfo

// By hand: only the game API was found, for trophies and scores.
// Checked on 25 December 2026, but only through a search, because the site's pages come out empty:
//   https://ssr.gamejolt.net/p/i-ve-seen-quite-the-amount-of-people-joining-gamejolt-lately-so-i-qbbziaid (255
//   characters, and an article under it with much more; by a member, about two years old)
// Not confirmed: the 255 by Game Jolt itself, its rules, also about AI, and the address of the form.
import { abilities, hand, type ChannelInfo } from '../outreach'

export default {
  id: 'gamejolt',
  name: 'Game Jolt',
  group: 'games',
  devlog: true,
  signIn: 'none',
  fields: [],
  setup: 'Nothing to set up. You post there yourself: Switchboard has the text ready and opens Game Jolt’s start page, because the address of its form isn’t confirmed.',
  setupUrl: null,
  can: abilities('Game Jolt', { post: hand('A short post. For more, Game Jolt has an article under it, which you write there.') }),
  level: 'hand',
  why: 'Game Jolt only has an API for things inside a game, so you write posts there yourself.',
  ai: { how: 'none' },
  max: { post: { body: 255 } },
  format: 'plain',
  rules: 'One short, lively post for players: what’s new, and why to try it now. It works best with a picture or a GIF, so suggest one. Game Jolt’s own rules couldn’t be read.',
  checklist: [
    'Sign in and start a post on your game’s page.',
    'Paste the text, and add a picture, a GIF or a video.',
    'If there’s more to say, add it as an article under the post.',
    'Look for rules next to the form, also about AI, then post it.'
  ],
  submitUrl: 'https://gamejolt.com/'
} satisfies ChannelInfo as ChannelInfo

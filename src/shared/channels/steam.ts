// By hand: the web API can only read a game's news (ISteamNews). Events are written in Steamworks.
// Checked on 25 December 2026 (the pages have no date):
//   https://partner.steamgames.com/doc/marketing/event_tools (who can post, categories, pictures, rules)
//   https://partner.steamgames.com/doc/store/assets/eventassets (sizes of the pictures)
//   https://partner.steamgames.com/doc/webapi/ISteamNews
// Not confirmed: the longest title and text, so `max` is Switchboard's own limit, and whether texts by an
// AI have to be marked. Steam's own format is BBCode. It isn't confirmed that
// its editor takes it pasted, so this stays 'plain'.
import { abilities, hand, type ChannelInfo } from '../outreach'

export default {
  id: 'steam',
  name: 'Steam',
  group: 'games',
  devlog: true,
  signIn: 'none',
  fields: [],
  setup: 'Nothing to set up here, but your Steam account needs access to the game in Steamworks. Steam has no way for apps to post news: Switchboard has the text ready and opens the start page of Steamworks. From there you go to your game.',
  setupUrl: null,
  can: abilities('Steam', { post: hand('An event or announcement for your game.') }),
  level: 'hand',
  why: 'Steam only lets apps read a game’s news, so you write announcements in Steamworks yourself.',
  ai: { how: 'none' },
  max: { post: { title: 80, body: 8_000, ours: true } },
  format: 'plain',
  rules: 'For people who own or follow the game: what changed and why it matters to them, the biggest thing first. Only about this game, and nothing about a better version elsewhere. Suitable for everybody the game is for. Plain text; headings and lists are added in Steam’s editor. The length limits here are Switchboard’s own.',
  checklist: [
    'Open your game’s page in Steamworks, then its Hub Admin panel.',
    'Create an event and choose the category that fits best. It decides where players see it.',
    'Paste the title and the text.',
    'Add the cover picture, 800 × 450 pixels. A header of 1920 × 622 is optional.',
    'Look at the preview and check when it becomes visible, then publish it.',
    'It can take about an hour until it’s in the Steam library.'
  ],
  submitUrl: 'https://partner.steamgames.com/'
} satisfies ChannelInfo as ChannelInfo

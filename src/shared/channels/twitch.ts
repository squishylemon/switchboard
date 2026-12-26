// By hand: the API can change a stream's title and schedule, make clips and write in the chat. It has
// nothing for news. So this is only the message people get when a stream starts.
// Checked on 25 December 2026:
//   https://dev.twitch.tv/docs/api/reference (what the API can do)
//   https://blog.twitch.tv/en/2017/11/09/customize-your-go-live-notifications-8701515652a4 (140 characters, once in
//   four hours; read in a search, and from 2017)
//   https://www.twitch.tv/creatorcamp/en/level1/going-live/stream-manager (the address of the dashboard)
// Not confirmed: whether the 140 characters and the four hours are still right.
import { abilities, hand, type ChannelInfo } from '../outreach'

export default {
  id: 'twitch',
  name: 'Twitch',
  group: 'video',
  signIn: 'none',
  fields: [],
  setup: 'Nothing to set up. Twitch has no place for news posts. Switchboard can have the message ready that your followers get when you go live, and opens your dashboard, where you paste it.',
  setupUrl: null,
  can: abilities('Twitch', { post: hand('The message your followers get when you go live.') }),
  level: 'hand',
  why: 'Twitch has no news posts that an app could write, so you add the message to your stream yourself.',
  ai: { how: 'none' },
  max: { post: { body: 140 } },
  format: 'plain',
  rules: 'One short line for people who follow the channel: what happens in this stream, and why it’s worth joining now. Only for a stream that’s really planned.',
  checklist: [
    'Do this before you go live: the message goes out when the stream starts.',
    'Open the Stream Manager in your dashboard and choose “Edit Stream Info”.',
    'Paste the text into the Go Live notification.',
    'Check the stream’s title and category as well, then save.'
  ],
  submitUrl: 'https://dashboard.twitch.tv/'
} satisfies ChannelInfo as ChannelInfo

// By hand: Threads gives an app a token only through its sign-in page, which sends the browser back to an
// https address that isn't on this computer (github.com/fbsamples/threads_api, README), and trading what comes
// back needs the app secret. Meta wants that done on a server and says about the secret: “Do not share your app
// secret with anyone, expose it in code, send it to a client, or store it in a device.” Switchboard has no server.
// Checked on 26 December 2026:
//   https://developers.facebook.com/documentation/threads/get-started
//   https://developers.facebook.com/documentation/threads/get-started/long-lived-tokens
//   https://developers.facebook.com/documentation/threads/get-started/get-access-tokens-and-permissions
//   https://developers.facebook.com/documentation/threads/threads-web-intents (the page for a new post)
//   https://developers.facebook.com/documentation/threads/posts (500 characters, 5 links, the AI label)
// Renewing a token of 60 days needs no secret. Meta's dashboard is said to have a button that makes a token, but
// Meta's documentation doesn't mention it, and reports differ on whether it lasts an hour or 60 days.
// Not confirmed: whether Threads wants texts by an AI to be marked. Its label exists for posts of all kinds.
import { abilities, hand, type ChannelInfo } from '../outreach'

export default {
  id: 'threads',
  name: 'Threads',
  group: 'social',
  signIn: 'none',
  fields: [],
  setup: 'Nothing to set up. Threads only lets apps sign in that have a server of their own, so you post there yourself: Switchboard has the text ready and opens the page for a new post.',
  setupUrl: null,
  can: abilities('Threads', { post: hand('Switchboard has the text. You can add pictures or a video on Threads.') }),
  level: 'hand',
  why: 'Threads only lets apps sign in that have a server of their own, so the last click is yours.',
  ai: { how: 'field', option: 'ai' },
  max: { post: { body: 500 } },
  format: 'plain',
  options: [{ key: 'ai', label: 'Made with AI', help: 'Then turn on the AI label on Threads when you post', kinds: ['post'], type: 'switch' }],
  rules: 'Short and personal. Five links at most, or Threads refuses it. An emoji counts as several characters.',
  checklist: [
    'Check that you’re signed in with the right account.',
    'Paste the text, and add pictures or a video if they help.',
    'Add a topic if one fits.',
    'If it was made with AI, turn on the AI label.',
    'Read it once more, then post it.'
  ],
  submitUrl: 'https://www.threads.com/intent/post'
} satisfies ChannelInfo as ChannelInfo

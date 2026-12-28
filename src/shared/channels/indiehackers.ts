// By hand: no API for posts was found.
// Checked on 25 December 2026, but only through a search, because the site blocks being read by programs:
//   https://www.indiehackers.com/post/how-do-i-post-a-link-fe6c23dca0 (a text or a link; some new accounts can't post links)
//   https://www.indiehackers.com/post/how-to-go-viral-on-indiehackers-2e134e33f7 (Markdown, short posts, clear titles)
// Both are by members, not by the site. Not confirmed: its own rules, also about texts by an AI, all limits
// (`max` is Switchboard's own) and the address of the form.
import { abilities, hand, type ChannelInfo } from '../outreach'

export default {
  id: 'indiehackers',
  name: 'Indie Hackers',
  group: 'community',
  devlog: true,
  signIn: 'none',
  fields: [],
  setup: 'Nothing to set up. You post there yourself: Switchboard has the text ready and opens the start page of Indie Hackers, because the address of its form isn’t confirmed.',
  setupUrl: null,
  can: abilities('Indie Hackers', { post: hand('A new account may have to wait before it can post links.') }),
  level: 'hand',
  why: 'Indie Hackers has no way for apps to post that we know of, so you share this one yourself.',
  ai: { how: 'none' },
  max: { post: { title: 100, body: 5_000, ours: true } },
  format: 'markdown',
  rules: 'Write to other makers, as one of them: what was tried, what worked, what didn’t. A clear title that says what it’s about. Keep it short, and don’t just point to the product. Only numbers the user gave you. The length limits here are Switchboard’s own, and the site’s rules couldn’t be read.',
  checklist: [
    'Sign in and start a new post.',
    'Look for rules next to the form, also about texts written with AI.',
    'Paste the title and the text, and change what doesn’t sound like you.',
    'Post it, and stay around to answer.'
  ],
  submitUrl: 'https://www.indiehackers.com/'
} satisfies ChannelInfo as ChannelInfo

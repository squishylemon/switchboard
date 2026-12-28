// Checked on 25 December 2026:
//   https://developer.wordpress.org/rest-api/using-the-rest-api/authentication/ (application passwords, since 5.6)
//   https://developer.wordpress.org/rest-api/reference/posts/ and /reference/comments/
//   https://wordpress.org/documentation/article/users-your-profile-screen/ (the steps in `setup`)
//   https://wordpress.com/support/security/two-step-authentication/application-specific-passwords/
//   (WordPress.com: only sites on a paid plan with hosting features have them)
// Not confirmed: a longest title and text, and the largest picture (every site sets that one itself).
// The numbers here are Switchboard's own.
import { abilities, direct, type ChannelInfo } from '../outreach'

export default {
  id: 'wordpress',
  name: 'WordPress',
  group: 'blog',
  devlog: true,
  signIn: 'password',
  fields: [
    { key: 'site', label: 'Address of the site', help: 'Like https://example.com. It has to start with https', secret: false },
    { key: 'user', label: 'User name', help: 'The one you sign in to WordPress with', secret: false },
    { key: 'password', label: 'Application password', help: 'Not the password you sign in with. You make one for Switchboard.', secret: true }
  ],
  setup: /* @__PURE__ */ [
    '1. Sign in to your WordPress site, and in the menu on the left open Users → Profile.',
    '2. Scroll down to “Application Passwords”.',
    '3. Type a name for it, like “Switchboard”, and click “Add Application Password”.',
    '4. Copy the password it shows. You only see it once. Spaces in it don’t matter.',
    '5. Paste it here, with the address of the site and your user name.',
    'If “Application Passwords” isn’t there, the site has no https or it’s turned off. A blog on WordPress.com only has it with a paid plan and hosting features turned on.'
  ].join('\n'),
  setupUrl: null,
  can: abilities('WordPress', {
    comments: direct([], 'Published comments. Ones that wait to be allowed aren’t read.'),
    reply: direct(['site', 'user', 'password']),
    post: direct(['site', 'user', 'password'], 'A blog post, with one main picture if you like. Your user must be allowed to publish.')
  }),
  level: 'automatic',
  why: 'It’s your own site, and WordPress has application passwords for programs like this one.',
  auto: { post: { perHour: 1, perDay: 1 }, reply: { perHour: 5, perDay: 20, perThread: 2 } },
  ai: { how: 'text' },
  max: { post: { title: 200, body: 100_000, ours: true }, reply: { body: 10_000, ours: true } },
  format: 'html',
  options: [{ key: 'tags', label: 'Tags', help: 'Separated by commas. Only ones the site has already', kinds: ['post'], type: 'text', optional: true }],
  files: [{ kind: 'post', role: 'image', min: 0, max: 1, bytes: 10_000_000, types: ['png', 'jpg', 'jpeg', 'gif', 'webp'] }],
  rules: 'The text is HTML: paragraphs, headings from h2 down, lists and links. No scripts or styles, WordPress may take them out.',
  leaves: 'The application password still works until you revoke it in your WordPress profile.'
} satisfies ChannelInfo as ChannelInfo

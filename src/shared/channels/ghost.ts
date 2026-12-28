// Checked on 25 December 2026:
//   https://docs.ghost.org/admin-api (custom integration, Admin API key, and what an integration can reach: no comments)
//   https://docs.ghost.org/admin-api/posts/creating-a-post (HTML with ?source=html, tags by name)
//   https://docs.ghost.org/admin-api/images/uploading-an-image (kinds of picture)
//   https://ghost.org/pricing/ (no custom integrations on the smallest plan)
//   github.com/TryGhost/Ghost, ghost/core/server/data/schema/schema.ts (title: 255)
// Not confirmed: the largest picture. The number here is Switchboard's own, and so is the one for the
// text (the database takes a thousand million characters).
import { abilities, direct, no, type ChannelInfo } from '../outreach'

export default {
  id: 'ghost',
  name: 'Ghost',
  group: 'blog',
  devlog: true,
  signIn: 'token',
  fields: [
    { key: 'site', label: 'API URL', help: 'Next to the key in Ghost. Starts with https', secret: false },
    { key: 'key', label: 'Admin API key', help: 'The long one with a colon in it, not the Content API key', secret: true }
  ],
  setup: /* @__PURE__ */ [
    '1. Sign in to the admin of your Ghost site and open Settings. Search there for “integrations”.',
    '2. Add a custom integration and give it a name, like “Switchboard”.',
    '3. It shows two keys and an address. Copy the “Admin API key” and the “API URL”.',
    '4. Paste both here.',
    'On Ghost’s own hosting, the smallest plan has no custom integrations.'
  ].join('\n'),
  setupUrl: null,
  can: abilities('Ghost', {
    comments: no('Ghost doesn’t let integrations read comments.'),
    reply: no('Ghost doesn’t let integrations read or write comments.'),
    post: direct(['site', 'key'], 'A blog post, with one main picture if you like. It’s only published on the site, never sent out as a newsletter.')
  }),
  level: 'automatic',
  why: 'It’s your own site, and Ghost has integrations for programs like this one.',
  auto: { post: { perHour: 1, perDay: 1 } },
  ai: { how: 'text' },
  max: { post: { title: 255, body: 100_000, ours: true } },
  format: 'html',
  options: [
    { key: 'visibility', label: 'Who can read it', kinds: ['post'], type: 'choice', preset: 'public', choices: [{ value: 'public', label: 'Everybody' }, { value: 'members', label: 'Members' }, { value: 'paid', label: 'Paying members' }] },
    { key: 'tags', label: 'Tags', help: 'Separated by commas. Ghost adds the ones it doesn’t have yet', kinds: ['post'], type: 'text', optional: true }
  ],
  files: [{ kind: 'post', role: 'image', min: 0, max: 1, bytes: 10_000_000, types: ['png', 'jpg', 'jpeg', 'gif', 'webp'] }],
  rules: 'The text is HTML: paragraphs, headings from h2 down, lists and links. Ghost turns it into its own format, and may change what it doesn’t know.',
  leaves: 'The key still works until you delete the integration in Ghost.'
} satisfies ChannelInfo as ChannelInfo

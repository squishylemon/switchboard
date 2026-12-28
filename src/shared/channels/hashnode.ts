// Checked on 26 December 2026:
//   github.com/Hashnode/gql-skill, skills/gql-api (address, key, schema, what needs Pro, limits)
//   https://hashnode.com/changelog/2026-05-13-graphql-api-paid-access (every use of the API needs the Pro plan)
//   https://hashnode.com/agents (links to the page for tokens, /settings/developer)
//   https://hashnode.com/terms ("solely responsible for reviewing, editing, and approving any AI-generated content
//   before publishing"; no bulk messages)
//   https://hashnode.com/code-of-conduct (AI texts are "permitted, but you must review and take responsibility";
//   spam is "automated or bulk posting", "SEO abuse" and "primarily for self-promotion without contributing")
// The API's address is https://gql-beta.hashnode.com. A whole request can have 100 KB, so the text is
// counted in bytes and leaves some room. Its schema has no field that says a text is by an AI, so the line in
// the text is the only way, and nothing that writes a comment.
// Pictures aren't uploaded: where the bucket for them is, the docs don't say.
// Not confirmed: the longest title (the number here is Switchboard's own), and whether a cover may be on any
// site. The docs only show one that was uploaded to Hashnode.
import { abilities, direct, hand, type ChannelInfo } from '../outreach'

export default {
  id: 'hashnode',
  name: 'Hashnode',
  group: 'blog',
  devlog: true,
  signIn: 'token',
  fields: [
    { key: 'blog', label: 'Address of the blog', help: 'Like yourname.hashnode.dev', secret: false },
    { key: 'token', label: 'Personal access token', help: 'It can change and delete everything on your blog, so give it to nobody else', secret: true }
  ],
  setup: /* @__PURE__ */ [
    '1. Your blog needs the paid Pro plan: Hashnode has no free access for programs any more. You can see the price in the dashboard of your blog, under Billing.',
    '2. Sign in to Hashnode, open the settings of your account and go to “Developer”.',
    '3. Make a new token there and copy it.',
    '4. Paste it here, with the address of your blog.'
  ].join('\n'),
  setupUrl: 'https://hashnode.com/settings/developer',
  can: abilities('Hashnode', {
    comments: direct([], 'Comments on the posts of your blog, and answers to them.'),
    reply: hand('Hashnode’s API can’t write comments. Open the comment and paste the answer there.'),
    post: direct(['blog', 'token'], 'A blog post. Pictures can’t be added here, only the address of one that’s online already. The blog needs the Pro plan, and you have to be its owner or an editor.')
  }),
  level: 'approval',
  why: 'Hashnode allows texts by an AI only if a person has reviewed them and takes responsibility. Automated or bulk posting counts as spam there.',
  ai: { how: 'text' },
  max: { post: { title: 200, body: 90_000, ours: true }, reply: { body: 10_000, ours: true } },
  counts: 'bytes',
  format: 'markdown',
  options: [
    { key: 'tags', label: 'Tags', help: 'Up to 15, separated by commas, with letters, digits and hyphens, like “cpp” for C++', kinds: ['post'], type: 'text', optional: true },
    { key: 'cover', label: 'Address of a cover picture', help: 'Starts with https', kinds: ['post'], type: 'text', optional: true },
    { key: 'original', label: 'Where it was published first', help: 'If it’s on your own site already: the address there', kinds: ['post'], type: 'text', optional: true }
  ],
  rules: 'Write for developers, about something they can learn from or use. Never write only to promote something, to be found by search engines or to place links: Hashnode counts that as spam, like many posts in a row. No misleading title. Say so where something isn’t certain. A person has to review everything before it’s published.',
  submitUrl: 'https://hashnode.com/',
  leaves: 'The token still works until you delete it on Hashnode.'
} satisfies ChannelInfo as ChannelInfo

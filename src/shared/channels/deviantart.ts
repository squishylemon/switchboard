// Checked on 26 December 2026:
//   https://deviantart.readme.io/docs/authentication (a “Public” client for desktop programs, without a secret;
//   PKCE; tokens of an hour, renewing for 3 months)
//   https://github.com/wix-incubator/DeviantArt-API/issues/1304 (DeviantArt's own tracker, November 2026:
//   http://127.0.0.1 is accepted, and the port has to match) and /issues/1181 (an own application per user is fine)
//   https://deviantart.readme.io/reference/stash_submit and /reference/stash_publish (upload, then publish)
//   https://deviantart.readme.io/reference/comments_deviation and /reference/comments_post_deviation
//   https://www.deviantart.com/about/policy/service (section 31: art made with AI has to be marked when it's sold,
//   and should be otherwise), /policy/etiquette (no spam, no “artificially” posted repetitive comments), /policy/api
//   https://www.deviantartsupport.com/en/article/what-file-types-can-i-submit-to-deviantart (pictures up to 80 MB)
// Nothing there forbids or allows automatic posts or texts by an AI, so everything waits for the user.
// ai is 'text' and not the platform's field: `is_ai_generated` is about the artwork, and an AI that wrote
// the description needn't have made the picture. That's the option `generated`, which somebody has to answer.
// Port 47813 is Switchboard's choice. The code has to use exactly http://127.0.0.1:47813/deviantart.
// Not confirmed: the longest title, description and comment (the numbers are Switchboard's own), whether a
// comment may have HTML (so it's plain text here), and the names of the buttons.
import { abilities, direct, type ChannelInfo } from '../outreach'

export default {
  id: 'deviantart',
  name: 'DeviantArt',
  group: 'community',
  signIn: 'oauth',
  fields: [{ key: 'clientId', label: 'Client ID', help: 'A number, next to your application', secret: false }],
  setup: /* @__PURE__ */ [
    '1. Sign in to DeviantArt and open its page for developers. Register a new application there and give it a name, like “Switchboard”.',
    '2. For the type of client, choose “Public”. That’s the one for programs on a computer, and it has no secret.',
    '3. In the list of allowed redirect addresses, add exactly this: http://127.0.0.1:47813/deviantart',
    '4. Save it, copy the client ID and paste it here.',
    '5. Connect. DeviantArt opens in your browser: allow it there.',
    'Every three months, DeviantArt asks you to sign in again.'
  ].join('\n'),
  setupUrl: 'https://www.deviantart.com/developers/register',
  can: abilities('DeviantArt', {
    comments: direct([], 'Comments on your 120 newest works.'),
    reply: direct(),
    post: direct([], 'One picture with a title and a description. It goes to your Sta.sh first; if DeviantArt then refuses it, it stays there until you delete it. Journals and videos can’t be posted here.')
  }),
  level: 'approval',
  why: 'DeviantArt’s rules say nothing about automatic posts and forbid artificial comments, so you approve each one.',
  ai: { how: 'text' },
  max: { post: { title: 50, body: 10_000, ours: true }, reply: { body: 2_000, ours: true } },
  format: 'html',
  options: [
    { key: 'generated', label: 'The picture was made with AI', help: 'About the picture, not the text. DeviantArt shows it', kinds: ['post'], type: 'switch' },
    { key: 'mature', label: 'Mature content', kinds: ['post'], type: 'choice', choices: [{ value: 'no', label: 'No' }, { value: 'moderate', label: 'Yes, moderate' }, { value: 'strict', label: 'Yes, strict' }] },
    { key: 'tags', label: 'Tags', help: 'Separated by commas. Only letters, numbers and _', kinds: ['post'], type: 'text', optional: true }
  ],
  files: [{ kind: 'post', role: 'image', min: 1, max: 1, bytes: 80_000_000, types: ['png', 'jpg', 'jpeg', 'gif'] }],
  rules: 'Only publish work that’s yours. Say truthfully whether an AI made the picture. Write about how it was made, not an advert. A reply is plain text without HTML, and never the same one twice.',
  leaves: 'DeviantArt still lists the application under your settings until you remove it there.'
} satisfies ChannelInfo as ChannelInfo

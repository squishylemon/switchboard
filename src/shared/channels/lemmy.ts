// Checked on 26 December 2026:
//   github.com/LemmyNet/lemmy, branch release/v0.19: crates/utils/src/utils/validation.rs (title 3 to 200
//   characters on one line, text 50,000, comment 10,000), crates/api_common/src/person.rs and claims.rs
//   (sign-in with the password, code for two-factor sign-in, a token that doesn't end), src/api_routes_http.rs
//   https://legal.lemmy.world/tos/ (no bots for advertising; a bot has to say so and needs the
//   community's leave; accounts that mostly promote paid things can be banned)
// Lemmy has no app passwords and no other sign-in. This is written for /api/v3 of
// Lemmy 0.19. Version 1, in beta now, answers only a part of it, and not the part with people's answers.
// Not confirmed: rules about AI texts. Each server and community has its own.
import { abilities, direct, type ChannelInfo } from '../outreach'

export default {
  id: 'lemmy',
  name: 'Lemmy',
  group: 'community',
  signIn: 'password',
  fields: [
    { key: 'server', label: 'Server', help: 'Where your account is, like lemmy.world', secret: false },
    { key: 'user', label: 'User name', help: 'Without the @ and the server', secret: false },
    { key: 'password', label: 'Password of the account', help: 'The real one: Lemmy has no app passwords', secret: true, once: true },
    { key: 'code', label: 'Two-factor code', help: 'Only if your account uses it: the six digits your app shows right now', secret: true, once: true, optional: true }
  ],
  setup: 'Lemmy has no app passwords, so Switchboard needs the real password of your account. Anybody who has it could take the account over. Switchboard only sends it to your server to sign in, and doesn’t keep it. It keeps the sign-in instead, encrypted on this computer.',
  setupUrl: null,
  can: abilities('Lemmy', {
    comments: direct([], 'Answers to your posts and comments. Private messages aren’t read.'),
    reply: direct(['server', 'user', 'password']),
    post: direct(['server', 'user', 'password'], 'Text and a link, in one community. Pictures can’t be added here.')
  }),
  level: 'approval',
  why: 'Many Lemmy servers and communities forbid bots that advertise, so you look at every post first.',
  ai: { how: 'text' },
  max: { post: { title: 200, body: 50_000 }, reply: { body: 10_000 } },
  format: 'markdown',
  options: [
    { key: 'community', label: 'Community', help: 'With its server, like name@lemmy.world', kinds: ['post'], type: 'text', goesTo: '' },
    { key: 'link', label: 'Link', help: 'What the title leads to', kinds: ['post'], type: 'text', optional: true }
  ],
  rules: 'Write as a person who made something, and say that it’s yours. Only post where it fits and the community’s rules allow it, and never the same text in several communities. The title is one line of 3 to 200 characters.',
  leaves: 'Your password still works on your server. If you think somebody else knows it, change it there.'
} satisfies ChannelInfo as ChannelInfo

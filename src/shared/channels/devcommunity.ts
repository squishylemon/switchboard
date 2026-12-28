// Checked on 26 December 2026:
//   https://developers.forem.com/api/v1 (articles, reading comments; nothing writes a comment)
//   https://dev.to/guidelines-for-ai-assisted-articles-on-dev (say that it's AI; no promotion, "including your
//   own", and not mainly to build a brand or get attention; no AI comments)
//   https://dev.to/terms (nothing that's mainly for promotion or backlinks)
//   github.com/forem/forem, the software DEV runs on: app/models/article.rb (title 128, text 800 KB, 4 tags),
//   app/controllers/concerns/api/articles_controller.rb (ai_disclosure_level), config/locales/views/settings/en.yml,
//   app/controllers/users_controller.rb (the page for keys, /settings/extensions)
//   https://dev.to/llms.txt (what the levels of ai_disclosure_level mean)
// ai: the line in the text is what the guidelines ask for. DEV also has a label of its own. Its
// "fully_autonomous" is a text mostly or all by a model, "even when a human requested or approved it", so that's
// the preset. "some_ai" is for a text by a person, or one they meaningfully rewrote. "no_ai" is only for what the
// user wrote here themselves (see `check` in the adapter).
// The docs also have POST /api/images by now. Pictures of a draft aren't uploaded yet.
// Not confirmed: that dev.to runs exactly this code, and how its page for keys looks today
// (it's only there once you're signed in).
import { abilities, direct, no, type ChannelInfo } from '../outreach'

export default {
  id: 'devcommunity',
  name: 'DEV',
  group: 'blog',
  devlog: true,
  signIn: 'token',
  fields: [{ key: 'token', label: 'API key', help: 'From the settings of your DEV account', secret: true }],
  setup: /* @__PURE__ */ [
    '1. Sign in to dev.to, click your picture and open Settings → Extensions.',
    '2. Scroll down to “DEV Community API Keys”.',
    '3. Under “Generate a new Key”, type what it’s for, like “Switchboard”, and click “Generate API Key”.',
    '4. Open the new key in the list, copy it and paste it here.'
  ].join('\n'),
  setupUrl: 'https://dev.to/settings/extensions',
  can: abilities('DEV', {
    comments: direct([], 'Comments on your own articles.'),
    reply: no('DEV doesn’t want comments written by an AI, and its API can’t write any. Answer there yourself.'),
    post: direct(['token'], 'An article. Pictures can’t be added here, only the address of one that’s online already.')
  }),
  level: 'approval',
  why: 'DEV wants a person to check every AI text before it’s published. AI texts there must not promote a business, a program or a course, your own included, and must not be there mainly to get attention or links.',
  ai: { how: 'text', required: true },
  max: { post: { title: 128, body: 100_000, ours: true } },
  format: 'markdown',
  options: [
    {
      key: 'ai', label: 'AI label on DEV', kinds: ['post'], type: 'choice', preset: 'fully_autonomous', yours: true,
      help: 'Readers see it on the article. Fully Autonomous: an AI wrote most or all of it, even if you asked for it and approved it. AI-assisted: you wrote it with an AI’s help, or really rewrote its text. No AI: you wrote it without an AI.',
      choices: [{ value: 'fully_autonomous', label: 'Fully Autonomous' }, { value: 'some_ai', label: 'AI-assisted' }, { value: 'no_ai', label: 'No AI' }]
    },
    { key: 'tags', label: 'Tags', help: 'Up to four, separated by commas', kinds: ['post'], type: 'text', optional: true },
    { key: 'cover', label: 'Address of a cover picture', help: 'Starts with https', kinds: ['post'], type: 'text', optional: true },
    { key: 'original', label: 'Where it was published first', help: 'If it’s on your own blog already: the address there', kinds: ['post'], type: 'text', optional: true }
  ],
  rules: 'Write about how something was built: the problem, what was tried, what went wrong and what others can learn from it. Never write a product post, an announcement or a call to buy, sign up or download. If that’s all there is to say, don’t write for DEV. Articles an AI helped with must not promote a business, a program or a course, your own included, or be there mainly for attention or links. Articles that are mainly there for links to another site can get the account banned. Everything in it has to be checked by somebody who knows the subject. Don’t start the text with a block between lines of ---: DEV reads that as settings.',
  leaves: 'The key still works until you revoke it on DEV.'
} satisfies ChannelInfo as ChannelInfo

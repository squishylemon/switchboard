import { bars, button, field, here, page, text, title, withMenu, POSTED, saySo, takeText, type Guide } from '../guide'

export default {
  checked: '29 December 2026',
  sources: ['https://support.reddithelp.com/hc/en-us/articles/360060422572-How-do-I-post-and-comment-on-Reddit'],
  before: 'We could only read this platform’s help through a search, so a name can be a little different on your screen.',
  steps: [
    ...takeText('title'),
    { text: 'Read the rules of the community first.', note: 'They’re at the side of its page. Many don’t want advertising, or only on some days.', pic: withMenu('reddit.com/r/community', [title('r/community'), bars(), here(text('Rules'))], bars(5)) },
    { text: 'On the page for a new post, paste the title.', pic: page('reddit.com/r/community/submit', title('Create post'), here(field('Title', 'Your title')), field('Body text')) },
    { text: 'Paste the text below it.', unsure: 'the name of this field.', pic: page('reddit.com/r/community/submit', title('Create post'), field('Title', 'Your title'), here(field('Body text', 'Your text'))) },
    { text: 'If the community wants it, choose a flair under “Add flair and tags”.', pic: page('reddit.com/r/community/submit', field('Body text', 'Your text'), here(button('Add flair and tags'))) },
    { text: 'Click “Post”.', pic: page('reddit.com/r/community/submit', field('Body text', 'Your text'), here(button('Post'))) },
    saySo
  ],
  works: POSTED,
  problems: [
    { see: 'The post disappears at once', fix: 'A filter or a moderator removed it. Read the rules again, and write to the moderators instead of posting it twice.' },
    { see: 'You can’t post there', fix: 'Some communities want an older account, or one that has taken part before.' }
  ]
} satisfies Guide as Guide

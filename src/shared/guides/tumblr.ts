import { bars, box, button, field, here, item, page, row, withMenu, POSTED, saySo, takeText, type Guide } from '../guide'

export default {
  checked: '29 December 2026',
  sources: ['https://help.tumblr.com/knowledge-base/writing-posts/'],
  steps: [
    ...takeText(),
    { text: 'On Tumblr, click “Create”, the pencil at the bottom left.', url: 'https://www.tumblr.com/', pic: withMenu('tumblr.com', [item('Home'), here(button('Create'))], bars(4)) },
    { text: 'Choose “Text”, the icon with Aa.', pic: page('tumblr.com', box(row(here(button('Aa Text')), button('Photo'), button('Link')))) },
    { text: 'Paste the text.', note: 'A title is up to you. If you have several blogs, check at the top which one it goes to.', pic: page('tumblr.com', box(field('Title'), here(field('Your post', 'Your text')), field('Tags'))) },
    { text: 'Add a few tags that fit.', note: 'Press Enter after each one.', pic: page('tumblr.com', box(bars(3), here(field('Tags', '#devlog')), button('Post now'))) },
    { text: 'Click “Post now”.', unsure: 'whether it says “Post now” or only “Post”.', pic: page('tumblr.com', box(bars(3), field('Tags', '#devlog'), here(button('Post now')))) },
    saySo
  ],
  works: POSTED,
  problems: [
    { see: 'Stars and brackets show up in the text', fix: 'The text was in Markdown. Click the gear wheel in the post and change the text editor to Markdown.' },
    { see: 'It’s on the wrong account', fix: 'Delete it there, switch the account and post it again. The text is still in Switchboard.' }
  ]
} satisfies Guide as Guide

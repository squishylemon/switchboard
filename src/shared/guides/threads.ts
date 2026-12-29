import { box, button, field, here, page, title, POSTED, saySo, throughService, takeText, type Guide } from '../guide'

export default {
  checked: '29 December 2026',
  sources: ['https://help.threads.com/1217144552251333/'],
  before: 'We could only read this platform’s help through a search, so a name can be a little different on your screen.',
  steps: [
    ...takeText(),
    { text: 'Paste the text into the new post.', url: 'https://www.threads.com/intent/post', note: 'If Threads asks, sign in first and then open the page from Switchboard again.', pic: page('threads.com/intent/post', box(title('New thread'), here(field('What’s new?', 'Your text')), button('Post'))) },
    { text: 'Click “Post”.', note: 'Before that, you can add pictures, and a topic with #.', pic: page('threads.com/intent/post', box(title('New thread'), field('What’s new?', 'Your text'), here(button('Post')))) },
    saySo
  ],
  through: throughService('Threads'),
  works: POSTED,
  problems: [
    { see: 'The text doesn’t fit', fix: '500 characters fit. Use “Add to thread” for the rest.' },
    { see: 'It’s on the wrong account', fix: 'Delete it there, switch the account and post it again. The text is still in Switchboard.' }
  ]
} satisfies Guide as Guide

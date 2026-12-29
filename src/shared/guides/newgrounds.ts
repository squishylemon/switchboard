import { bars, button, field, here, page, row, tab, text, title, POSTED, saySo, takeText, type Guide } from '../guide'

export default {
  checked: '29 December 2026',
  sources: ['https://www.newgrounds.com/wiki/help-information/terms-of-use/art-guidelines'],
  noHelp: true,
  steps: [
    ...takeText('text'),
    { text: 'Sign in to Newgrounds and open your own page.', url: 'https://www.newgrounds.com/', pic: page('newgrounds.com', row(text('Search'), here(button('Your name'))), bars(3)) },
    { text: 'Start a news post.', note: 'Not in the Art Portal: art made with AI isn’t allowed there.', unsure: 'the names on this page. The site has no help about it that we could read.', pic: page('newgrounds.com', title('Your page'), row(tab('Main'), tab('News')), here(button('New post'))) },
    { text: 'Paste the text, then the title.', unsure: 'the names on this page. The site has no help about it that we could read.', pic: page('newgrounds.com', title('News post'), field('Title', 'Your title'), here(field('Your post', 'Your text'))) },
    { text: 'Look at the preview, then post it.', unsure: 'the names on this page. The site has no help about it that we could read.', pic: page('newgrounds.com', title('News post'), bars(3), here(button('Post'))) },
    saySo
  ],
  works: POSTED,
  problems: [
    { see: 'A picture was removed', fix: 'Newgrounds doesn’t allow art made with AI in the Art Portal. Only add pictures that people made.' },
    { see: 'It’s on the wrong account', fix: 'Delete it there, switch the account and post it again. The text is still in Switchboard.' }
  ]
} satisfies Guide as Guide

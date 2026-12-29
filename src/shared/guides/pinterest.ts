import { bars, button, field, here, page, row, title, toggle, POSTED, saySo, throughService, takeText, type Guide } from '../guide'

export default {
  checked: '29 December 2026',
  sources: ['https://help.pinterest.com/en/article/create-a-pin-from-an-image-or-video'],
  before: 'You need a picture or a video.',
  steps: [
    ...takeText('text'),
    { text: 'Click “Create” at the top left.', url: 'https://www.pinterest.com/', note: 'With a business account, open the menu at the top left and choose “Create Pin”.', pic: page('pinterest.com', row(button('Home'), here(button('Create'))), bars(3)) },
    { text: 'Click the arrow and choose your picture or video.', note: 'A picture can have up to 20 MB.', pic: page('pinterest.com', title('Create Pin'), here(button('Choose a file')), field('Title')) },
    { text: 'Paste the text under “Description”.', note: 'Then copy the title in Switchboard and paste it under “Title”.', pic: page('pinterest.com', title('Create Pin'), field('Title', 'Your title'), here(field('Description', 'Your text')), field('Link')) },
    { text: 'Choose a “Board”.', note: '“Create board” makes a new one.', pic: page('pinterest.com', field('Description', 'Your text'), field('Link'), here(field('Board', 'Tiny Farm'))) },
    { text: 'If AI made or changed any of it, turn on “Mark as AI-Modified”.', pic: page('pinterest.com', field('Board', 'Tiny Farm'), here(toggle('Mark as AI-Modified', true))) },
    { text: 'Click “Publish”.', pic: page('pinterest.com', field('Board', 'Tiny Farm'), here(button('Publish'))) },
    saySo
  ],
  through: throughService('Pinterest', [], 'You need at least one board, because every Pin goes on one.'),
  works: POSTED,
  problems: [
    { see: 'Your Pin has another picture than you wanted', fix: 'Delete it and make a new one. Check the preview before you publish.' },
    { see: 'It’s on the wrong account', fix: 'Delete it there, switch the account and post it again. The text is still in Switchboard.' }
  ]
} satisfies Guide as Guide

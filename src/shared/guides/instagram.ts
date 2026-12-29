import { bars, box, button, choice, field, here, item, page, row, text, title, toggle, withMenu, POSTED, saySo, throughService, takeText, type Guide } from '../guide'

export default {
  checked: '29 December 2026',
  sources: ['https://help.instagram.com/225190788256708', 'https://help.instagram.com/502981923235522'],
  before: 'You need a picture or a video. We could only read this platform’s help through a search, so a name can be a little different on your screen.',
  steps: [
    ...takeText(),
    { text: 'On Instagram, click “Create”, then “Post”.', url: 'https://www.instagram.com/', pic: withMenu('instagram.com', [item('Home'), item('Create'), here(item('Post'))], bars(4)) },
    { text: 'Click “Select from computer” and choose the picture or video.', note: 'Best 1080 pixels wide. If the button isn’t there, use the app on your phone.', pic: page('instagram.com', box(title('Create new post'), bars(1), here(button('Select from computer')))) },
    { text: 'Click “Next” until you see the field for the caption.', pic: page('instagram.com', box(row(title('Edit'), here(button('Next'))), bars(4))) },
    { text: 'Paste the text as the caption.', pic: page('instagram.com', box(title('Create new post'), here(field('Caption', 'Your text')), button('Share'))) },
    { text: 'If a realistic picture, video or sound was made with AI, turn on the platform’s own label for it.', note: 'Meta requires it. Drawings and small edits don’t need it.', unsure: 'where the switch is and what it’s called.', pic: page('instagram.com', title('New post'), here(toggle('AI label', true))) },
    { text: 'Click “Share”.', pic: page('instagram.com', box(title('Create new post'), field('Caption', 'Your text'), here(button('Share')))) },
    saySo
  ],
  through: throughService('Instagram'),
  more: [
    { title: 'Switch to a professional account (needed for Buffer and Zernio)', steps: [
      { text: 'On instagram.com, open “Settings”, then “Account type and tools”.', note: 'A private account becomes public with this.', pic: withMenu('instagram.com', [text('For professionals'), here(item('Account type and tools'))], title('Settings'), bars(3)) },
      { text: 'Click “Switch to professional account”.', pic: page('instagram.com', title('Account type and tools'), here(item('Switch to professional account'))) },
      { text: 'Choose “Creator” or “Business” and follow the page to the end.', pic: page('instagram.com', here(choice('Creator', true)), choice('Business', false), button('Next')) }
    ] }
  ],
  works: POSTED,
  problems: [
    { see: 'A part of the picture is missing', fix: 'Instagram crops shapes it doesn’t take. Use one between 1.91:1 (wide) and 4:5 (tall).' },
    { see: 'It’s on the wrong account', fix: 'Delete it there, switch the account and post it again. The text is still in Switchboard.' }
  ]
} satisfies Guide as Guide

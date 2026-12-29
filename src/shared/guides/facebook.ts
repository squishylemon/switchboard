import { bars, box, button, field, here, item, page, row, text, title, toggle, POSTED, saySo, throughService, takeText, type Guide } from '../guide'

export default {
  checked: '29 December 2026',
  sources: ['https://www.facebook.com/business/help/571062040244333', 'https://www.facebook.com/help/120939471321735'],
  before: 'We could only read this platform’s help through a search, so a name can be a little different on your screen.',
  steps: [
    ...takeText(),
    { text: 'To post as your Page, click your profile picture at the top right and then “See all profiles”.', url: 'https://www.facebook.com/', note: 'To post as yourself, go on with the next step but one.', pic: page('facebook.com', row(text('Search'), here(button('Your picture'))), box(item('Your name'), button('See all profiles'))) },
    { text: 'Choose the Page.', pic: page('facebook.com', box(title('Your profiles'), item('Your name'), here(item('Your Page')))) },
    { text: 'Click the box at the top of your Feed and paste the text.', unsure: 'the words in the box. They can be different for a Page.', pic: page('facebook.com', here(field('What’s on your mind?', 'Your text')), bars(3)) },
    { text: 'If a realistic picture, video or sound was made with AI, turn on the platform’s own label for it.', note: 'Meta requires it. Drawings and small edits don’t need it.', unsure: 'where the switch is and what it’s called.', pic: page('facebook.com', title('New post'), here(toggle('AI label', true))) },
    { text: 'Check who can see it, then click “Post”.', note: 'If it says “Next” first, click that.', pic: page('facebook.com', box(title('Create post'), field('Who can see it', 'Public'), bars(), here(button('Post')))) },
    saySo
  ],
  through: throughService('Facebook', [], 'Leave everything on, and choose your Page. A profile or a group can’t be connected.'),
  works: POSTED,
  problems: [
    { see: 'It’s on the wrong account', fix: 'Delete it there, switch the account and post it again. The text is still in Switchboard.' },
    { see: 'Nobody sees it', fix: 'Look at the choice below your name. “Public” is for everybody.' }
  ]
} satisfies Guide as Guide

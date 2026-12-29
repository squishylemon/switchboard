import { bars, box, button, field, here, item, page, row, title, withMenu, POSTED, saySo, throughService, takeText, type Guide } from '../guide'

export default {
  checked: '29 December 2026',
  sources: ['https://help.x.com/en/using-x/how-to-post', 'https://docs.x.com/developer-guidelines'],
  before: 'We could only read this platform’s help through a search, so a name can be a little different on your screen.',
  steps: [
    ...takeText(),
    { text: 'Paste the text into the box.', url: 'https://x.com/compose/post', note: 'If X asks, sign in first and then open the page from Switchboard again.', pic: page('x.com/compose/post', box(here(field('What’s happening?', 'Your text')), button('Post'))) },
    { text: 'Add a picture with the photo icon, if you have one.', note: 'Up to four.', pic: page('x.com/compose/post', box(field('What’s happening?', 'Your text'), row(here(button('Photo')), button('Post')))) },
    { text: 'Click “Post”.', pic: page('x.com/compose/post', box(field('What’s happening?', 'Your text'), row(button('Photo'), here(button('Post'))))) },
    saySo
  ],
  through: throughService('X'),
  more: [
    { title: 'Say that the account is automated (needed before posts go out by themselves)', steps: [
      { text: 'On X, open “Settings”, then “Your account”.', url: 'https://x.com/settings/account', pic: withMenu('x.com/settings', [here(item('Your account')), item('Privacy and safety')], title('Settings'), bars(3)) },
      { text: 'Choose “Automation”.', pic: page('x.com/settings/account', title('Your account'), item('Account information'), here(item('Automation'))) },
      { text: 'Link the account of the person who runs it.', note: 'X then shows “Automated” on the profile.', unsure: 'the name of this field. X’s guide only says “link your managing account”.', pic: page('x.com/settings', title('Automation'), here(field('Managing account', '@you'))) },
      { text: 'In your profile, write in the bio that the account is automated and who runs it.', pic: page('x.com', title('Edit profile'), here(field('Bio', 'Automated. Run by @you.')), button('Save')) }
    ] }
  ],
  works: POSTED,
  problems: [
    { see: 'The button “Post” can’t be clicked', fix: 'The text is too long. 280 characters fit; a link counts as 23 and an emoji as 2.' },
    { see: 'It’s on the wrong account', fix: 'Delete it there, switch the account and post it again. The text is still in Switchboard.' }
  ]
} satisfies Guide as Guide

import { bars, box, button, choice, field, here, item, page, POSTED, saySo, throughService, takeText, type Guide } from '../guide'

export default {
  checked: '29 December 2026',
  sources: ['https://www.linkedin.com/help/linkedin/answer/a528176'],
  steps: [
    ...takeText(),
    { text: 'Click “Start a post” at the top of your homepage.', url: 'https://www.linkedin.com/feed/', note: 'If LinkedIn asks, sign in first and then open the page from Switchboard again.', pic: page('linkedin.com/feed', here(button('Start a post')), bars(3)) },
    { text: 'Click your name and choose who can see it.', pic: page('linkedin.com/feed', box(here(item('Your name')), choice('Anyone', true), choice('Connections only', false))) },
    { text: 'Paste the text.', pic: page('linkedin.com/feed', box(item('Your name'), here(field('What do you want to talk about?', 'Your text')), button('Post'))) },
    { text: 'Click “Post”.', pic: page('linkedin.com/feed', box(item('Your name'), field('What do you want to talk about?', 'Your text'), here(button('Post')))) },
    saySo
  ],
  through: throughService('LinkedIn', [], 'Choose your profile or a company page you manage.'),
  works: POSTED,
  problems: [
    { see: 'The text doesn’t fit', fix: '3,000 characters fit. Ask for a shorter one.' },
    { see: 'Few people see it', fix: 'LinkedIn shows posts less that look automated. Change what doesn’t sound like you.' }
  ]
} satisfies Guide as Guide

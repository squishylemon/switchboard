import { bars, button, field, here, link, page, row, tab, text, POSTED, saySo, takeText, type Guide } from '../guide'

export default {
  checked: '29 December 2026',
  sources: ['https://www.indiehackers.com/'],
  noHelp: true,
  steps: [
    ...takeText('text'),
    { text: 'Sign in to Indie Hackers.', url: 'https://www.indiehackers.com/sign-in', pic: page('indiehackers.com', row(here(link('Sign in')), button('Join')), bars(3)) },
    { text: 'Start a new post.', url: 'https://www.indiehackers.com/new-post', unsure: 'the names on this page. The site has no help about it that we could read.', pic: page('indiehackers.com', row(tab('Community'), tab('Products')), here(button('New post'))) },
    { text: 'Read the rules next to the form, also about texts by an AI.', unsure: 'the names on this page. The site has no help about it that we could read.', pic: page('indiehackers.com/new-post', here(text('Guidelines')), field('Title'), field('Body')) },
    { text: 'Paste the text, then the title, and change what doesn’t sound like you.', unsure: 'the names on this page. The site has no help about it that we could read.', pic: page('indiehackers.com/new-post', field('Title', 'Your title'), here(field('Body', 'Your text'))) },
    { text: 'Publish it.', unsure: 'the names on this page. The site has no help about it that we could read.', pic: page('indiehackers.com/new-post', field('Body', 'Your text'), here(button('Post'))) },
    saySo
  ],
  works: POSTED,
  problems: [
    { see: 'You can’t add a link', fix: 'New accounts may have to wait. Take part in a few talks first.' },
    { see: 'Nobody answers', fix: 'Ask something at the end, and answer others as well.' }
  ]
} satisfies Guide as Guide

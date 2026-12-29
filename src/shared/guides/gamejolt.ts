import { bars, box, button, field, here, item, page, title, POSTED, saySo, takeText, type Guide } from '../guide'

export default {
  checked: '29 December 2026',
  sources: ['https://gamejolt.com/'],
  noHelp: true,
  steps: [
    ...takeText(),
    { text: 'Sign in and open the page of your game.', url: 'https://gamejolt.com/', pic: page('gamejolt.com', here(item('Your game')), bars(3)) },
    { text: 'Start a new post there.', unsure: 'the names on this page. The site has no help about it that we could read.', pic: page('gamejolt.com', title('Your game'), here(button('New post'))) },
    { text: 'Paste the text.', note: 'If there’s more to say, add it as an article under the post.', unsure: 'the names on this page. The site has no help about it that we could read.', pic: page('gamejolt.com', box(title('New post'), here(field('Your post', 'Your text')), button('Article'))) },
    { text: 'Add a picture, a GIF or a video.', unsure: 'the names on this page. The site has no help about it that we could read.', pic: page('gamejolt.com', box(field('Your post', 'Your text'), here(button('Picture')))) },
    { text: 'Publish it.', unsure: 'the names on this page. The site has no help about it that we could read.', pic: page('gamejolt.com', box(field('Your post', 'Your text'), here(button('Post')))) },
    saySo
  ],
  works: POSTED,
  problems: [
    { see: 'The text doesn’t fit', fix: 'The post itself is short, about 255 characters. The rest goes in the article under it.' },
    { see: 'It’s on your profile and not on the page of the game', fix: 'Start the post on the page of the game.' }
  ]
} satisfies Guide as Guide

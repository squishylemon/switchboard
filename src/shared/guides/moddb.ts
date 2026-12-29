import { bars, button, field, here, item, page, row, tab, text, title, POSTED, saySo, takeText, type Guide } from '../guide'

export default {
  checked: '29 December 2026',
  sources: ['https://www.moddb.com/tutorials/using-moddb'],
  noHelp: true,
  steps: [
    ...takeText('text'),
    { text: 'Sign in to ModDB and open the page of your mod or game.', url: 'https://www.moddb.com/', pic: page('moddb.com', here(item('Your game')), bars(3)) },
    { text: 'Start a news article there.', unsure: 'the names on this page. The site has no help about it that we could read.', pic: page('moddb.com', title('Your game'), row(tab('Summary'), tab('News'), tab('Images')), here(button('Post news'))) },
    { text: 'Read the guidelines next to the form.', note: 'Articles that don’t follow them can be deleted.', pic: page('moddb.com', title('Post news'), here(text('Guidelines')), bars(3)) },
    { text: 'Paste the text, then the title.', unsure: 'the names on this page. The site has no help about it that we could read.', pic: page('moddb.com', title('Post news'), field('Name', 'Your title'), here(field('Article', 'Your text'))) },
    { text: 'Add a picture and publish it.', unsure: 'the names on this page. The site has no help about it that we could read.', pic: page('moddb.com', title('Post news'), field('Image'), here(button('Save'))) },
    saySo
  ],
  works: POSTED,
  problems: [
    { see: 'It isn’t public at once', fix: 'Somebody at the site may look at it first. Wait a day before you ask.' },
    { see: 'It’s on IndieDB as well', fix: 'That’s normal: the two sites share articles. Don’t post it there again.' }
  ]
} satisfies Guide as Guide

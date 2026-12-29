import { bars, button, choice, field, here, page, row, text, title, POSTED, saySo, takeText, type Guide } from '../guide'

export default {
  checked: '29 December 2026',
  sources: ['https://www.artstation.com/'],
  before: 'You need at least one picture.',
  noHelp: true,
  steps: [
    ...takeText('text'),
    { text: 'Sign in to ArtStation and start a new project.', url: 'https://www.artstation.com/', unsure: 'the names on this page. The site has no help about it that we could read.', pic: page('artstation.com', row(text('Search'), here(button('Upload'))), bars(3)) },
    { text: 'Add your pictures.', unsure: 'the names on this page. The site has no help about it that we could read.', pic: page('artstation.com', title('New project'), here(button('Upload images'))) },
    { text: 'Paste the text, then the title.', unsure: 'the names on this page. The site has no help about it that we could read.', pic: page('artstation.com', title('New project'), field('Title', 'Your title'), here(field('Description', 'Your text'))) },
    { text: 'Answer truthfully under “Created with Generative AI”.', note: 'The name of the section is from a report about it, and so are the three answers. Work with AI is hidden from most visitors at first.', unsure: 'the exact words of the answers.', pic: page('artstation.com', here(title('Created with Generative AI')), choice('No generative AI', false), choice('A mix', false), choice('Mostly generative AI', false)) },
    { text: 'Publish it.', unsure: 'the names on this page. The site has no help about it that we could read.', pic: page('artstation.com', title('New project'), bars(3), here(button('Publish'))) },
    saySo
  ],
  works: POSTED,
  problems: [
    { see: 'Others can’t find the work', fix: 'Work with generative AI is hidden until a visitor turns it on. That’s how ArtStation does it.' },
    { see: 'It can’t be published', fix: 'A picture, the title or the answer about AI is missing.' }
  ]
} satisfies Guide as Guide

import { bars, box, button, field, here, item, page, row, text, title, POSTED, saySo, takeText, type Guide } from '../guide'

export default {
  checked: '29 December 2026',
  sources: ['https://help.behance.net/hc/en-us/articles/204483684-Guide-Create-Publish-A-Project', 'https://help.behance.net/hc/en-us/articles/204483534-FAQ-I-m-unable-to-publish-what-should-I-do'],
  before: 'You need at least one picture of your own work. We could only read this platform’s help through a search, so a name can be a little different on your screen.',
  steps: [
    ...takeText('title'),
    { text: 'Sign in to Behance, click “Share Your Work” at the top and choose “Project”.', url: 'https://www.behance.net/', pic: page('behance.net', row(text('Search'), here(button('Share Your Work'))), box(item('Project'))) },
    { text: 'Add your pictures.', note: 'Behance doesn’t save by itself. Click “Save” now and then.', pic: page('behance.net', title('New project'), here(button('Image')), button('Text')) },
    { text: 'Add a text and paste yours.', pic: page('behance.net', title('New project'), button('Image'), here(field('Text', 'Your text'))) },
    { text: 'Click “Continue”.', pic: page('behance.net', title('New project'), bars(3), here(button('Continue'))) },
    { text: 'Paste the title under “Project Title”.', pic: page('behance.net', here(field('Project Title', 'Your title')), field('Creative Fields')) },
    { text: 'Add a “Cover Image” and choose at least one of the “Creative Fields”.', note: 'Without them it can’t be published. Under “Tools Used”, also name AI tools.', pic: page('behance.net', here(button('Cover Image')), here(field('Creative Fields', 'Game Design')), field('Tools Used')) },
    { text: 'Click “Publish”.', pic: page('behance.net', bars(3), row(button('Save'), here(button('Publish')))) },
    saySo
  ],
  works: POSTED,
  problems: [
    { see: 'It can’t be published', fix: 'Something required is missing: a picture in the project, the cover, the title or a creative field.' },
    { see: 'Nobody sees it', fix: 'Look at who can see it, in the settings of the project.' }
  ]
} satisfies Guide as Guide

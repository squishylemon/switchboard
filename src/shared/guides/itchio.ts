import { bars, button, field, here, item, page, title, withMenu, POSTED, saySo, takeText, type Guide } from '../guide'

export default {
  checked: '29 December 2026',
  sources: ['https://itch.io/t/2480029/top-level-blogging-available-for-all', 'https://itch.io/docs/creators/quality-guidelines'],
  before: 'If the game uses generative AI, its page has to say so.',
  steps: [
    ...takeText('text'),
    { text: 'Open your posts on itch.io.', url: 'https://itch.io/dashboard/posts', pic: withMenu('itch.io/dashboard', [item('Projects'), here(item('Posts'))], title('Creator Dashboard'), bars(3)) },
    { text: 'Open the menu “New devlog” and choose your project.', unsure: 'this name. It’s from a guide by a user of itch.io, not by itch.io itself.', pic: page('itch.io/dashboard/posts', title('Posts'), here(button('New devlog')), item('Your game')) },
    { text: 'Paste the text, then the title.', pic: page('itch.io', title('New devlog'), field('Title', 'Your title'), here(field('Your post', 'Your text'))) },
    { text: 'Look at the preview, then publish it.', unsure: 'the name of the button.', pic: page('itch.io', title('New devlog'), bars(3), here(button('Publish'))) },
    saySo
  ],
  works: POSTED,
  problems: [
    { see: 'The post isn’t on the page of your game', fix: 'It was written without a project. Edit it and click “Convert to Devlog”.' },
    { see: 'Nobody can open it', fix: 'The project itself is still a draft. Make it public first.' }
  ]
} satisfies Guide as Guide

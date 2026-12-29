import { bars, button, field, here, item, page, row, title, POSTED, saySo, takeText, type Guide } from '../guide'

export default {
  checked: '29 December 2026',
  sources: ['https://partner.steamgames.com/doc/marketing/event_tools'],
  steps: [
    ...takeText('text'),
    { text: 'Sign in to Steamworks and open the page of your game.', url: 'https://partner.steamgames.com/', note: 'Your Steam account needs access to the game there.', pic: page('partner.steamgames.com', title('Dashboard'), here(item('Your game'))) },
    { text: 'Click “Hub Admin”.', pic: page('partner.steamgames.com', title('Your game'), item('Store Page Admin'), here(item('Hub Admin'))) },
    { text: 'Start a new event or announcement.', unsure: 'the exact words here. Steam’s guide shows them only in a picture.', pic: page('partner.steamgames.com', title('Hub Admin'), here(button('Create an event or announcement'))) },
    { text: 'Choose the category that fits best.', note: 'It decides where players see it. Move the mouse over one to see where.', unsure: 'how the categories are named.', pic: page('partner.steamgames.com', title('Category'), here(item('A game update')), item('News')) },
    { text: 'Paste the text, then the title.', pic: page('partner.steamgames.com', field('Title', 'Your title'), here(field('Description', 'Your text'))) },
    { text: 'Add the cover picture.', note: '800 × 450 pixels.', pic: page('partner.steamgames.com', title('Pictures'), here(button('Upload'))) },
    { text: 'Look at the preview, then click “Publish”.', pic: page('partner.steamgames.com', row(button('Save'), button('Preview'), here(button('Publish'))), bars(3)) },
    saySo
  ],
  works: POSTED,
  problems: [
    { see: 'There’s no “Hub Admin”', fix: 'Your Steam account has no access to the game. Whoever runs the partner account can give it to you.' },
    { see: 'It isn’t in the Steam library yet', fix: 'Steam looks at posts first. That can take about an hour.' }
  ]
} satisfies Guide as Guide

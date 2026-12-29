import { button, field, here, item, ours, page, secret, text, tick, title, withMenu, type Guide } from '../guide'

export default {
  checked: '29 December 2026',
  sources: ['https://developers.buffer.com/guides/getting-started.md', 'https://developers.buffer.com/guides/authentication.md', 'https://support.buffer.com/article/564-connecting-your-channels-to-buffer'],
  steps: [
    { text: 'Make an account on Buffer.', url: 'https://buffer.com/signup', note: 'The free plan is enough for three accounts.', pic: page('buffer.com/signup', title('Sign up'), field('Email'), secret('Password'), here(button('Sign up'))) },
    { text: 'In Buffer’s settings, open “Channels” and connect your accounts on the platforms.', url: 'https://publish.buffer.com/settings/channels', note: 'Be signed in to the right account on each platform first: Buffer takes the one that’s open in your browser.', unsure: 'the name of the button there. We could only read Buffer’s help through a search.', pic: withMenu('publish.buffer.com/settings/channels', [here(item('Channels')), item('API')], title('Channels'), item('Instagram'), item('LinkedIn')) },
    { text: 'Open “API” in the settings and create a new API key.', url: 'https://publish.buffer.com/settings/api', unsure: 'the name of the button. Buffer’s guide only says “Create a new API key”.', pic: withMenu('publish.buffer.com/settings/api', [item('Channels'), here(item('API'))], title('API'), button('Create a new API key')) },
    { text: 'Let the key read and write posts, media and comments, and read your account.', unsure: 'how these are named on the page. In Buffer’s guide, media is “assets”.', pic: page('publish.buffer.com/settings/api', title('New API key'), here(tick('Posts: read and write', true)), here(tick('Media: read and write', true)), here(tick('Comments: read and write', true)), here(tick('Account: read', true))) },
    { text: 'Copy the key.', pic: page('publish.buffer.com/settings/api', title('API'), here(field('Your key', '••••••••••••'))) },
    { text: 'Paste it in Switchboard under “API key”.', pic: ours(title('Buffer'), here(secret('API key')), button('Check the key')) },
    { text: 'Click “Check the key”.', pic: ours(title('Buffer'), secret('API key'), here(button('Check the key'))) },
    { text: 'Tick the accounts this project uses.', note: 'One for each platform.', pic: ours(title('Buffer'), text('Which accounts does this project use?'), here(tick('Instagram: your account', true)), tick('LinkedIn: your account', false), button('Use these accounts')) },
    { text: 'Click “Use these accounts”.', pic: ours(title('Buffer'), tick('Instagram: your account', true), here(button('Use these accounts'))) }
  ],
  works: 'Next to Buffer it says “Connected”, and each platform you ticked says “Connected” further down, under its own name.',
  problems: [
    { see: '“That doesn’t look like a key from Buffer.”', fix: 'Only a part was copied. Copy all of it.' },
    { see: 'An account is missing from the list', fix: 'Connect it in Buffer, then click “Look again” in Switchboard.' },
    { see: 'Pictures don’t go out', fix: 'The key can’t upload media. Keys from before 3 December 2026 can’t. Make a new one.' }
  ]
} satisfies Guide as Guide

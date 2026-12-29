import { bars, box, button, field, here, item, ours, page, secret, title, withMenu, type Guide } from '../guide'

export default {
  checked: '29 December 2026',
  sources: ['https://docs.ghost.org/admin-api', 'https://ghost.org/integrations/custom-integrations/'],
  steps: [
    { text: 'Sign in to Ghost Admin: the address of your site with /ghost after it.', pic: page('yourblog.example/ghost', title('Sign in'), field('Email address'), secret('Password'), here(button('Sign in'))) },
    { text: 'Open the settings and search for “integrations”.', pic: withMenu('yourblog.example/ghost', [here(field('Search', 'integrations')), item('Integrations')], title('Settings'), bars(3)) },
    { text: 'Click “Add custom integration”.', pic: page('yourblog.example/ghost', title('Integrations'), bars(), here(button('Add custom integration'))) },
    { text: 'Type a name, like “Switchboard”, and confirm it.', unsure: 'the name of the button in this window.', pic: page('yourblog.example/ghost', box(title('Add integration'), here(field('Name', 'Switchboard')), button('Add'))) },
    { text: 'Copy the “Admin API key”.', note: 'Not the “Content API key” above it: that one can only read.', pic: page('yourblog.example/ghost', box(title('Switchboard'), field('Content API key', '••••••••'), here(field('Admin API key', '••••••••:••••••••')), field('API URL', 'https://yourblog.example'))) },
    { text: 'Paste it in Switchboard under “Admin API key”.', pic: ours(title('Ghost'), field('API URL', 'https://yourblog.example'), here(secret('Admin API key')), button('Connect')) },
    { text: 'Copy the “API URL” from the same window, and paste it under “API URL”.', pic: ours(title('Ghost'), here(field('API URL', 'https://yourblog.example')), secret('Admin API key'), button('Connect')) },
    { text: 'Click “Connect”.', pic: ours(title('Ghost'), field('API URL', 'https://yourblog.example'), secret('Admin API key'), here(button('Connect'))) }
  ],
  works: 'Next to Ghost it says “Connected”, and “Where” shows your site.',
  problems: [
    { see: '“That isn’t an Admin API key.”', fix: 'You copied the “Content API key”, or only a part. The right one has a colon in it.' },
    { see: '“There’s no Ghost at this address.”', fix: 'Use the “API URL” from the same window. It can be another address than the one your readers use.' },
    { see: 'There’s no “Add custom integration”', fix: 'On Ghost’s own hosting, the smallest plan has none.' }
  ]
} satisfies Guide as Guide

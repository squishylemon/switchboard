import { bars, button, field, here, item, ours, page, secret, text, title, withMenu, type Guide } from '../guide'

export default {
  checked: '29 December 2026',
  sources: ['https://github.com/forem/forem (config/locales/views/settings/en.yml)', 'https://developers.forem.com/api/v1'],
  steps: [
    { text: 'Sign in to DEV and open “Settings”, then “Extensions”.', url: 'https://dev.to/settings/extensions', pic: withMenu('dev.to/settings', [item('Profile'), item('Account'), here(item('Extensions'))], title('Settings'), bars(3)) },
    { text: 'Scroll down to “DEV Community API Keys”. Under “Generate a new Key”, type a name, like “Switchboard”.', pic: page('dev.to/settings/extensions', title('DEV Community API Keys'), text('Generate a new Key'), here(field('Description', 'Switchboard')), button('Generate API Key')) },
    { text: 'Click “Generate API Key”.', pic: page('dev.to/settings/extensions', title('DEV Community API Keys'), field('Description', 'Switchboard'), here(button('Generate API Key'))) },
    { text: 'Open the new key under “Active API keys” and copy it.', unsure: 'how the list looks. The names come from the software DEV runs on, not from its live page.', pic: page('dev.to/settings/extensions', title('Active API keys'), item('Switchboard'), here(field('Key', '••••••••••••')), button('Revoke')) },
    { text: 'Paste it in Switchboard under “API key”.', pic: ours(title('DEV'), here(secret('API key')), button('Connect')) },
    { text: 'Click “Connect”.', pic: ours(title('DEV'), secret('API key'), here(button('Connect'))) }
  ],
  works: 'Next to DEV it says “Connected”, and “Goes out as” shows your name there.',
  problems: [
    { see: '“That isn’t an API key.”', fix: 'Only a part was copied. Open the key again and copy all of it.' },
    { see: '“DEV doesn’t accept the API key.”', fix: 'It was revoked, or belongs to another account. Make a new one.' }
  ]
} satisfies Guide as Guide

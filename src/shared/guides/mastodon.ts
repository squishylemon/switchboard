import { bars, button, field, here, item, ours, page, secret, text, title, type Guide } from '../guide'

export default {
  checked: '29 December 2026',
  sources: ['https://docs.joinmastodon.org/methods/oauth/', 'https://github.com/mastodon/mastodon (config/locales/doorkeeper.en.yml)'],
  before: 'There’s no key to make. You allow Switchboard on your own server’s page.',
  steps: [
    { text: 'Open your server in the browser, click “About” and read its “Server rules”.', note: 'Some servers don’t want advertising or bots.', pic: page('mastodon.example/about', title('About'), here(item('Server rules')), bars(3)) },
    { text: 'In Switchboard, type the address of your server.', note: 'It’s the part after the second @ of your name: @you@mastodon.example.', pic: ours(title('Mastodon'), here(field('Server', 'mastodon.example')), button('Sign in with your browser')) },
    { text: 'Click “Sign in with your browser”.', pic: ours(title('Mastodon'), field('Server', 'mastodon.example'), here(button('Sign in with your browser'))) },
    { text: 'Your server’s page opens. Sign in if it asks, then click “Authorize”.', pic: page('mastodon.example/oauth/authorize', title('Authorization required'), text('Switchboard would like permission to access your account'), bars(), here(button('Authorize'))) },
    { text: 'Copy the code it shows.', pic: page('mastodon.example/oauth/authorize', text('Copy this authorization code and paste it to the application.'), here(field('Code', '••••••••••••'))) },
    { text: 'Paste it in Switchboard within ten minutes.', pic: ours(text('Paste the code from Mastodon.'), here(secret('Code')), button('Connect')) },
    { text: 'Click “Connect”.', pic: ours(text('Paste the code from Mastodon.'), secret('Code'), here(button('Connect'))) }
  ],
  works: 'Next to Mastodon it says “Connected”, and “Goes out as” shows your name.',
  problems: [
    { see: '“There’s no Mastodon at this address.”', fix: 'Type only the server, like mastodon.social, without your name. Your name can be on another address than the server itself: use the one you sign in on.' },
    { see: '“Mastodon gave no key for this code.”', fix: 'The code was too old, or a part was missing. Start again and copy all of it.' }
  ]
} satisfies Guide as Guide

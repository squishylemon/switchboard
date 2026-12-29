import { bars, button, choice, field, here, ours, page, title, type Guide } from '../guide'

export default {
  checked: '29 December 2026',
  sources: ['https://deviantart.readme.io/docs/authentication'],
  steps: [
    { text: 'Sign in to DeviantArt and open the page for a new application.', url: 'https://www.deviantart.com/developers/register', unsure: 'the exact name on this form. DeviantArt only shows it when you’re signed in.', pic: page('deviantart.com/developers', title('Applications'), here(button('Register your Application'))) },
    { text: 'Type a name, like “Switchboard”.', unsure: 'the exact name on this form. DeviantArt only shows it when you’re signed in.', pic: page('deviantart.com/developers/register', here(field('Application name', 'Switchboard')), field('Client type', 'Public')) },
    { text: 'As the type of client, choose “Public”.', note: 'That’s the one for programs on a computer. It has no secret.', pic: page('deviantart.com/developers/register', field('Application name', 'Switchboard'), choice('Confidential', false), here(choice('Public', true))) },
    { text: 'As the redirect address, enter exactly this: http://127.0.0.1:47813/deviantart', note: 'Every character counts, also the http without an s.', pic: page('deviantart.com/developers/register', choice('Public', true), here(field('Redirect URI', 'http://127.0.0.1:47813/deviantart'))) },
    { text: 'Save it and copy the client ID.', note: 'It’s a number.', pic: page('deviantart.com/developers', title('Switchboard'), here(field('client_id', '00000'))) },
    { text: 'Paste it in Switchboard under “Client ID”.', pic: ours(title('DeviantArt'), here(field('Client ID', '00000')), button('Sign in with your browser')) },
    { text: 'Click “Sign in with your browser”.', pic: ours(title('DeviantArt'), field('Client ID', '00000'), here(button('Sign in with your browser'))) },
    { text: 'Allow Switchboard on DeviantArt’s page.', unsure: 'the exact name on this form. DeviantArt only shows it when you’re signed in.', pic: page('deviantart.com', title('Allow access?'), bars(3), here(button('Authorize'))) }
  ],
  works: 'The browser says you can close the page. Next to DeviantArt it says “Connected”, and “Goes out as” shows your name.',
  problems: [
    { see: 'DeviantArt says the redirect address is wrong', fix: 'It isn’t exactly the one above. Look for a missing letter, a space or a slash at the end.' },
    { see: 'DeviantArt wants a secret', fix: 'The application is “Confidential”. Register a new one as “Public”.' },
    { see: 'It asks you to sign in again', fix: 'DeviantArt wants that every three months. Click “Sign in again”.' }
  ]
} satisfies Guide as Guide

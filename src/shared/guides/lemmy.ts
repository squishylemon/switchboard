import { bars, button, field, here, ours, page, row, secret, text, tick, title, withMenu, type Guide } from '../guide'

export default {
  checked: '29 December 2026',
  sources: ['https://join-lemmy.org/docs/users/01-getting-started.html', 'https://github.com/LemmyNet/lemmy-translations (translations/en.json)'],
  steps: [
    { text: 'On your server, make a separate account for this: click “Sign Up”.', note: 'Use a password you use nowhere else. Some servers let you in only after somebody has looked at your request.', pic: page('lemmy.example', row(button('Login'), here(button('Sign Up'))), bars(3)) },
    { text: 'Read the rules of your server and of each community you want to post in.', note: 'They’re at the side of the page. Some don’t want advertising.', pic: withMenu('lemmy.example/c/community', [title('Community'), button('Create a post'), here(text('Rules'))], bars(4)) },
    { text: 'If your server wants it, open “Settings” there and tick “Bot Account”.', pic: page('lemmy.example/settings', title('Settings'), here(tick('Bot Account', true)), button('Save')) },
    { text: 'In Switchboard, type the server.', pic: ours(title('Lemmy'), here(field('Server', 'lemmy.example')), field('User name', 'your-name'), secret('Password of the account'), button('Connect')) },
    { text: 'Type the user name, without the @ and the server.', pic: ours(title('Lemmy'), field('Server', 'lemmy.example'), here(field('User name', 'your-name')), secret('Password of the account'), button('Connect')) },
    { text: 'Type the password of the account.', note: 'If the account uses two-factor sign-in, also type the code your app shows right now.', pic: ours(title('Lemmy'), field('Server', 'lemmy.example'), field('User name', 'your-name'), here(secret('Password of the account')), button('Connect')) },
    { text: 'Click “Connect”.', pic: ours(title('Lemmy'), field('Server', 'lemmy.example'), field('User name', 'your-name'), secret('Password of the account'), here(button('Connect'))) }
  ],
  works: 'Next to Lemmy it says “Connected”, and “Goes out as” shows your name.',
  problems: [
    { see: '“Lemmy didn’t accept the user name and password.”', fix: 'Try both on the server’s own page first. Type the user name, not your e-mail address.' },
    { see: '“The server hasn’t let this account in yet.”', fix: 'Somebody there still has to approve the account. Try again tomorrow.' },
    { see: '“This server has another version of Lemmy than Switchboard knows.”', fix: 'It needs version 0.19. The number is at the bottom of the server’s pages. Use an account on another server.' }
  ]
} satisfies Guide as Guide

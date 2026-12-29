import { bars, box, button, field, here, item, ours, page, secret, tick, throughService, title, withMenu, type Guide } from '../guide'

const at = 'bsky.app/settings/app-passwords'
export default {
  checked: '29 December 2026',
  sources: ['https://github.com/bluesky-social/social-app'],
  before: 'An app password is a second password only for Switchboard. It can’t change your account, and you can delete it at any time.',
  steps: [
    { text: 'Sign in to Bluesky in your browser and open “Settings”, then “Privacy and Security”.', url: 'https://bsky.app/settings/privacy-and-security', pic: withMenu('bsky.app/settings', [item('Home'), item('Profile'), item('Settings')], title('Settings'), item('Account'), here(item('Privacy and Security')), item('Moderation')) },
    { text: 'Choose “App passwords”.', url: 'https://bsky.app/settings/app-passwords', pic: page('bsky.app/settings/privacy-and-security', title('Privacy and Security'), here(item('App passwords')), bars()) },
    { text: 'Click “Add App Password”.', pic: page(at, title('App Passwords'), bars(), here(button('Add App Password'))) },
    { text: 'Give it a name, like “Switchboard”.', note: 'Leave “Allow access to your direct messages” off. Switchboard doesn’t need it.', pic: page(at, box(title('Add App Password'), here(field('Name', 'Switchboard')), tick('Allow access to your direct messages', false), button('Next'))) },
    { text: 'Click “Next”.', pic: page(at, box(title('Add App Password'), field('Name', 'Switchboard'), tick('Allow access to your direct messages', false), here(button('Next')))) },
    { text: 'Copy the password it shows.', note: 'You only see it once. If you lose it, delete it there and make a new one.', pic: page(at, box(bars(1), here(field('App password', 'xxxx-xxxx-xxxx-xxxx')), button('Done'))) },
    { text: 'In Switchboard, type your handle.', note: 'It’s the name with the dots on your profile, like name.bsky.social.', pic: ours(title('Bluesky'), here(field('Handle', 'name.bsky.social')), secret('App password'), button('Connect')) },
    { text: 'Paste the password under “App password”.', pic: ours(title('Bluesky'), field('Handle', 'name.bsky.social'), here(secret('App password')), button('Connect')) },
    { text: 'Click “Connect”.', pic: ours(title('Bluesky'), field('Handle', 'name.bsky.social'), secret('App password'), here(button('Connect'))) }
  ],
  through: throughService('Bluesky', [], 'Buffer and Zernio may ask for your handle and an app password instead. You make one on Bluesky under Settings → Privacy and Security → App passwords.'),
  works: 'Next to Bluesky it says “Connected”, and “Goes out as” shows your handle.',
  problems: [
    { see: '“That isn’t an app password.”', fix: 'You pasted the password of your account, or only a part of the app password. It has four groups of four characters, with hyphens.' },
    { see: '“Bluesky doesn’t know this handle with this app password.”', fix: 'Type the whole handle, with everything after the first dot. If that’s right, make a new app password.' },
    { see: '“Bluesky only takes videos when your e-mail address is confirmed.”', fix: 'On Bluesky, open Settings → Account and confirm your e-mail address there. Everything else works without it.' }
  ]
} satisfies Guide as Guide

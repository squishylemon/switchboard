import { bars, button, choice, field, here, item, link, ours, page, secret, text, tick, title, withMenu, type Guide } from '../guide'

export default {
  checked: '29 December 2026',
  sources: ['https://help.vimeo.com/hc/en-us/articles/12427789081745-How-to-generate-a-personal-access-token', 'https://help.vimeo.com/hc/en-us/articles/12427803706001-How-to-request-API-upload-access'],
  steps: [
    { text: 'Sign in with the account the videos go to, and open your apps.', url: 'https://developer.vimeo.com/apps', pic: page('developer.vimeo.com/apps', title('My Apps'), here(button('Create an app'))) },
    { text: 'Click “Create an app”, give it a name, like “Switchboard”, and save it.', unsure: 'the names on this form.', pic: page('developer.vimeo.com/apps', title('Create an app'), here(field('App name', 'Switchboard')), button('Create App')) },
    { text: 'Only with a free account: under “Permissions”, find “Upload Access” and click “Request Additional Access”.', note: 'Vimeo looks at that by hand. It can take five working days. Paid plans have it already.', pic: page('developer.vimeo.com/apps', title('Permissions'), text('Upload Access'), here(link('Request Additional Access'))) },
    { text: 'Choose “Generate Access Token” at the side, under “Authentication”.', pic: withMenu('developer.vimeo.com/apps', [text('Authentication'), here(item('Generate Access Token'))], title('Switchboard'), bars(3)) },
    { text: 'Choose “Authenticated (you)”.', pic: page('developer.vimeo.com/apps', title('Generate Access Token'), choice('Unauthenticated', false), here(choice('Authenticated (you)', true))) },
    { text: 'Under “Scopes”, tick “Private”, “Upload”, “Edit” and “Interact”.', note: '“Interact” is for answering comments. Leave the others off.', pic: page('developer.vimeo.com/apps', title('Scopes'), here(tick('Private', true)), here(tick('Upload', true)), here(tick('Edit', true)), here(tick('Interact', true)), tick('Delete', false)) },
    { text: 'Click “Generate”.', pic: page('developer.vimeo.com/apps', title('Scopes'), bars(), here(button('Generate'))) },
    { text: 'Copy the token under “Personal Access Tokens”.', note: 'You only see it once.', pic: page('developer.vimeo.com/apps', title('Personal Access Tokens'), here(field('Token', '••••••••••••'))) },
    { text: 'Paste it in Switchboard under “Access token”.', pic: ours(title('Vimeo'), here(secret('Access token')), button('Connect')) },
    { text: 'Click “Connect”.', pic: ours(title('Vimeo'), secret('Access token'), here(button('Connect'))) }
  ],
  works: 'Next to Vimeo it says “Connected”, and “Goes out as” shows your account.',
  problems: [
    { see: '“This Vimeo account can’t upload through an app yet.”', fix: 'Do step 3 and wait for Vimeo’s answer. Then make a new token: an old one doesn’t get the permission.' },
    { see: '“The access token is missing…”', fix: 'A box in step 6 wasn’t ticked. Make a new token with all four.' }
  ]
} satisfies Guide as Guide

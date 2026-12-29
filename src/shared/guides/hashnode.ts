import { bars, button, field, here, item, ours, page, secret, title, withMenu, type Guide } from '../guide'

export default {
  checked: '29 December 2026',
  sources: ['https://github.com/Hashnode/gql-skill', 'https://hashnode.com/agents'],
  before: 'Your blog needs Hashnode’s paid Pro plan first. Without it, no program gets in.',
  steps: [
    { text: 'Sign in to Hashnode and open “Account Settings”, then “Developer”.', url: 'https://hashnode.com/settings/developer', pic: withMenu('hashnode.com/settings', [item('Profile'), here(item('Developer'))], title('Account Settings'), bars(3)) },
    { text: 'Click the button for a new token.', unsure: 'the name of the button. Hashnode’s own help only names the page; “Generate New Token” is from other people’s guides.', pic: page('hashnode.com/settings/developer', title('Personal Access Tokens'), bars(), here(button('Generate New Token'))) },
    { text: 'Copy the new token.', note: 'It can change and delete everything on your blog, so give it to nobody else.', pic: page('hashnode.com/settings/developer', title('Personal Access Tokens'), here(field('Token', '••••••••••••'))) },
    { text: 'In Switchboard, type the address of your blog.', pic: ours(title('Hashnode'), here(field('Address of the blog', 'yourname.hashnode.dev')), secret('Personal access token'), button('Connect')) },
    { text: 'Paste the token under “Personal access token”.', pic: ours(title('Hashnode'), field('Address of the blog', 'yourname.hashnode.dev'), here(secret('Personal access token')), button('Connect')) },
    { text: 'Click “Connect”.', pic: ours(title('Hashnode'), field('Address of the blog', 'yourname.hashnode.dev'), secret('Personal access token'), here(button('Connect'))) }
  ],
  works: 'Next to Hashnode it says “Connected”, and “Where” shows your blog.',
  problems: [
    { see: '“This blog has no Pro plan…”', fix: 'Get it in the dashboard of your blog, under Billing, or post there yourself.' },
    { see: '“That isn’t an access token.”', fix: 'Only a part was copied. Copy the whole token.' },
    { see: '“The address has to look like yourname.hashnode.dev.”', fix: 'Type the address of the blog, not of your profile.' }
  ]
} satisfies Guide as Guide

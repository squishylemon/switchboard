import { button, choice, field, here, item, ours, page, secret, text, tick, title, withMenu, type Guide } from '../guide'

export default {
  checked: '29 December 2026',
  sources: ['https://docs.zernio.com/quickstart', 'https://docs.zernio.com/for-you/connect-account.md', 'https://zernio.com/pricing'],
  steps: [
    { text: 'Make an account on Zernio.', url: 'https://zernio.com/signup', note: 'Two accounts are free. Zernio may want a payment method before it lets you post: its own pages contradict each other.', unsure: 'the names on this form.', pic: page('zernio.com/signup', title('Sign up'), field('Email'), here(button('Sign up'))) },
    { text: 'Open “Connections” in its dashboard and click “New connection”.', url: 'https://zernio.com/dashboard', pic: withMenu('zernio.com/dashboard', [here(item('Connections')), item('API keys')], title('Connections'), here(button('New connection'))) },
    { text: 'Click the platform, sign in there and allow the access.', note: 'Do this for each platform. The account then says “Connected” in the list.', pic: page('zernio.com/dashboard', title('New connection'), field('Profile', 'Default'), here(item('Instagram')), item('LinkedIn')) },
    { text: 'Open “API keys” and click “Create API key”.', url: 'https://zernio.com/dashboard/api-keys', pic: withMenu('zernio.com/dashboard/api-keys', [item('Connections'), item('API keys')], title('API keys'), here(button('Create API key'))) },
    { text: 'Let the key read and write.', unsure: 'what this choice is called.', pic: page('zernio.com/dashboard/api-keys', title('Create API key'), field('Name', 'Switchboard'), here(choice('Read and write', true))) },
    { text: 'Copy the key.', note: 'It starts with sk_. You only see it once.', pic: page('zernio.com/dashboard/api-keys', title('API keys'), here(field('Your key', 'sk_••••••••••••'))) },
    { text: 'Paste it in Switchboard under “API key”.', pic: ours(title('Zernio'), here(secret('API key')), button('Check the key')) },
    { text: 'Click “Check the key”.', pic: ours(title('Zernio'), secret('API key'), here(button('Check the key'))) },
    { text: 'Tick the accounts this project uses.', note: 'One for each platform.', pic: ours(title('Zernio'), text('Which accounts does this project use?'), here(tick('Instagram: your account', true)), tick('LinkedIn: your account', false), button('Use these accounts')) },
    { text: 'Click “Use these accounts”.', pic: ours(title('Zernio'), tick('Instagram: your account', true), here(button('Use these accounts'))) }
  ],
  works: 'Next to Zernio it says “Connected”, and each platform you ticked says “Connected” further down, under its own name.',
  problems: [
    { see: '“This key can only read.”', fix: 'Make a new key that can write as well.' },
    { see: '“That doesn’t look like a key from Zernio.”', fix: 'Only a part was copied. It starts with sk_ and is 67 characters long.' },
    { see: 'Posts are refused because of billing', fix: 'Add a payment method in Zernio, or use Buffer.' }
  ]
} satisfies Guide as Guide

import { bars, box, button, field, here, item, ours, page, secret, title, withMenu, type Guide } from '../guide'

export default {
  checked: '29 December 2026',
  sources: ['https://support.discord.com/hc/en-us/articles/228383668-Intro-to-Webhooks', 'https://support.discord.com/hc/en-us/articles/360045093012-Server-Integrations-Page'],
  before: 'We could only read Discord’s help through a search, so a name can be a little different on your screen.',
  steps: [
    { text: 'In Discord, open your server, click its name and choose “Server Settings”.', note: 'If you don’t see it, somebody with the permission “Manage Webhooks” has to do this.', pic: withMenu('Discord', [title('Your server'), item('announcements'), item('chat')], box(item('Invite People'), here(item('Server Settings')))) },
    { text: 'Choose “Integrations”.', pic: withMenu('Discord', [item('Overview'), item('Roles'), here(item('Integrations'))], title('Server Settings'), bars(3)) },
    { text: 'Click “Create Webhook”.', note: 'If your server has webhooks already, open “Webhooks” first.', pic: page('Discord', title('Integrations'), item('Webhooks'), here(button('Create Webhook'))) },
    { text: 'Open the new webhook and give it a name.', note: 'Your readers see this name on every post.', pic: page('Discord', title('Webhooks'), here(field('Name', 'Tiny Farm News')), field('Channel', '#announcements')) },
    { text: 'Choose the channel the posts should go to.', pic: page('Discord', title('Webhooks'), field('Name', 'Tiny Farm News'), here(field('Channel', '#announcements')), button('Copy Webhook URL')) },
    { text: 'Save it if Discord asks, then click “Copy Webhook URL”.', note: 'Whoever has this address can post in your channel. Keep it like a password.', pic: page('Discord', title('Webhooks'), field('Name', 'Tiny Farm News'), field('Channel', '#announcements'), here(button('Copy Webhook URL'))) },
    { text: 'Paste it in Switchboard under “Webhook address”.', note: 'The Marketer and the Support specialist have their own. Make a second webhook if both should write.', pic: ours(title('Discord'), here(secret('Webhook address')), button('Connect')) },
    { text: 'Click “Connect”.', pic: ours(title('Discord'), secret('Webhook address'), here(button('Connect'))) }
  ],
  works: 'Next to the Marketer or the Support specialist it says “Connected”. The first post you approve shows up in the channel.',
  problems: [
    { see: '“The address has to look like https://discord.com/api/webhooks/…”', fix: 'You copied the link of the channel or an invitation. Use “Copy Webhook URL”.' },
    { see: '“This webhook isn’t on Discord any more.”', fix: 'Somebody deleted it. Make a new one and connect again.' }
  ]
} satisfies Guide as Guide

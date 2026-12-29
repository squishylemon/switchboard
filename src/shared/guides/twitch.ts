import { bars, box, button, field, here, item, page, title, withMenu, POSTED, saySo, takeText, type Guide } from '../guide'

export default {
  checked: '29 December 2026',
  sources: ['https://help.twitch.tv/articles/en_US/Knowledge/how-to-use-go-live-notifications'],
  steps: [
    ...takeText(),
    { text: 'Open the “Stream Manager” in your dashboard.', url: 'https://dashboard.twitch.tv/', note: 'Do this before you go live.', pic: withMenu('dashboard.twitch.tv', [item('Home'), here(item('Stream Manager'))], bars(4)) },
    { text: 'Under “Quick Actions”, click “Edit Stream Info”.', pic: page('dashboard.twitch.tv', title('Quick Actions'), here(button('Edit Stream Info'))) },
    { text: 'Paste the text as the Go Live notification.', note: 'Check the title and the category of the stream as well.', pic: page('dashboard.twitch.tv', box(title('Edit Stream Info'), field('Title', 'Your stream'), here(field('Go Live Notification', 'Your text')))) },
    { text: 'Save it.', unsure: 'the name of the button on a computer. On the phone it’s “Done”.', pic: page('dashboard.twitch.tv', box(title('Edit Stream Info'), bars(3), here(button('Done')))) },
    saySo
  ],
  works: POSTED,
  problems: [
    { see: 'Followers only see “User is now live”', fix: 'The field was empty when the stream started. The message goes out once, so it’s for the next stream.' },
    { see: 'No message goes out', fix: 'Twitch sends only one in four hours.' }
  ]
} satisfies Guide as Guide

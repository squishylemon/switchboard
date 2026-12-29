import { bars, button, field, here, item, ours, page, secret, text, title, toggle, type Guide } from '../guide'

export default {
  checked: '29 December 2026',
  sources: ['https://core.telegram.org/bots/features', 'https://telegram.org/faq_channels', 'https://github.com/telegramdesktop/tdesktop (Telegram/Resources/langs/lang.strings)'],
  steps: [
    { text: 'Open the chat with @BotFather and send it /newbot.', url: 'https://t.me/BotFather', note: 'BotFather is Telegram’s own bot for making bots. Check that it has the blue tick.', pic: page('Telegram: BotFather', bars(), here(field('Message', '/newbot'))) },
    { text: 'Answer with a name for your bot, then with a user name.', note: 'The user name has to end with “bot” and must be free.', pic: page('Telegram: BotFather', text('Choose a name for your bot.'), here(field('Message', 'Tiny Farm'))) },
    { text: 'Copy the token from BotFather’s answer.', note: 'Whoever has it controls the bot. Keep it like a password.', pic: page('Telegram: BotFather', text('Done! Your new bot is ready.'), here(field('Token', '0000000000:••••••••••••'))) },
    { text: 'Open your channel, then “Manage Channel”, and choose “Administrators”.', note: 'These are the names in Telegram for Windows. On a phone, they can be a little different.', pic: page('Telegram: your channel', title('Manage Channel'), item('Discussion'), here(item('Administrators'))) },
    { text: 'Click “Add Administrator” and search for the user name of your bot.', pic: page('Telegram: your channel', title('Administrators'), bars(1), here(button('Add Administrator'))) },
    { text: 'Leave “Post messages” on and save.', pic: page('Telegram: your channel', title('Your bot'), here(toggle('Post messages', true)), toggle('Add new admins', false), button('Save')) },
    { text: 'In Switchboard, type the name of the channel, with the @.', note: 'A private channel has no name. It has a number that starts with -100 instead.', pic: ours(title('Telegram'), here(field('Channel', '@yourchannel')), secret('Bot token'), button('Connect')) },
    { text: 'Paste the token under “Bot token”.', pic: ours(title('Telegram'), field('Channel', '@yourchannel'), here(secret('Bot token')), button('Connect')) },
    { text: 'Click “Connect”.', pic: ours(title('Telegram'), field('Channel', '@yourchannel'), secret('Bot token'), here(button('Connect'))) }
  ],
  more: [
    { title: 'To answer comments too', steps: [
      { text: 'In “Manage Channel”, choose “Discussion”.', note: 'Comments need a group that belongs to the channel.', pic: page('Telegram: your channel', title('Manage Channel'), here(item('Discussion')), item('Administrators')) },
      { text: 'Choose a group, or click “Create a new group”.', pic: page('Telegram: your channel', title('Discussion'), here(button('Create a new group')), bars()) },
      { text: 'Open that group and make your bot an administrator there as well.', note: 'Otherwise it doesn’t see the comments.', pic: page('Telegram: your group', title('Administrators'), here(button('Add Administrator'))) }
    ] }
  ],
  works: 'Next to Telegram it says “Connected”, “Goes out as” shows your bot and “Where” your channel.',
  problems: [
    { see: '“The bot can’t post there yet.”', fix: 'It isn’t an administrator of the channel, or “Post messages” is off.' },
    { see: '“That’s a group or a person, not a channel.”', fix: 'Type the name of the channel, not of its discussion group.' },
    { see: '“Another program reads this bot’s messages.”', fix: 'Make a bot that only Switchboard uses.' }
  ]
} satisfies Guide as Guide

import { bars, box, button, field, here, item, ours, page, secret, tick, title, withMenu, type Guide } from '../guide'

export default {
  checked: '29 December 2026',
  sources: ['https://support.google.com/cloud/answer/15544987', 'https://support.google.com/cloud/answer/15549257', 'https://docs.cloud.google.com/docs/authentication/api-keys'],
  before: 'To reply and upload, you need a client ID and a secret from Google Cloud. It costs nothing. To only read comments, an API key is enough: see the end of the steps.',
  steps: [
    { text: 'Open Google’s page for personal use, signed in with the Google account of your channel.', url: 'https://console.cloud.google.com/auth/overview/personal', note: 'Only this Google account can sign in later. Google makes a project for you.', pic: page('console.cloud.google.com/auth/overview/personal', title('Personal mode'), here(field('Project', 'Create a new project'))) },
    { text: 'Under “Application type”, choose “Desktop app”.', pic: page('console.cloud.google.com', field('Project', 'personal-mode-app'), here(field('Application type', 'Desktop app'))) },
    { text: 'Tick the box for the Terms of Service.', pic: page('console.cloud.google.com', field('Application type', 'Desktop app'), here(tick('I agree to the Terms of Service', true)), button('Continue')) },
    { text: 'Click “Continue”.', pic: page('console.cloud.google.com', field('Application type', 'Desktop app'), tick('I agree to the Terms of Service', true), here(button('Continue'))) },
    { text: 'Copy the “Client ID” from the window “OAuth client created” and paste it in Switchboard.', note: 'Leave this window open until you have both. Google never shows the secret again.', pic: page('console.cloud.google.com', box(title('OAuth client created'), here(field('Client ID', '….apps.googleusercontent.com')), field('Client secret', '••••••••••••'))) },
    { text: 'Copy the “Client secret” and paste it as well.', pic: ours(title('YouTube'), field('Client ID', '….apps.googleusercontent.com'), here(secret('Client secret')), button('Sign in with your browser')) },
    { text: 'In the same project, open the YouTube Data API v3 and click “Enable”.', url: 'https://console.cloud.google.com/apis/library/youtube.googleapis.com', note: 'Check at the top that the project from step 1 is chosen.', pic: page('console.cloud.google.com/apis/library', title('YouTube Data API v3'), bars(), here(button('Enable'))) },
    { text: 'In Switchboard, click “Sign in with your browser”.', note: 'The fields “Channel” and “API key” can stay empty.', pic: ours(title('YouTube'), field('Client ID', '….apps.googleusercontent.com'), secret('Client secret'), here(button('Sign in with your browser'))) },
    { text: 'Choose your Google account and allow the access.', unsure: 'the names on this page. Google shows it in your language.', pic: page('accounts.google.com', title('Sign in with Google'), bars(3), here(button('Continue'))) }
  ],
  more: [
    { title: 'Only read comments, with an API key', steps: [
      { text: 'Open the YouTube Data API v3 in Google Cloud and click “Enable”.', url: 'https://console.cloud.google.com/apis/library/youtube.googleapis.com', note: 'If it asks for a project, make one first. The name doesn’t matter.', pic: page('console.cloud.google.com/apis/library', title('YouTube Data API v3'), bars(), here(button('Enable'))) },
      { text: 'Open “Credentials”, click “Create credentials” and choose “API key”.', url: 'https://console.cloud.google.com/apis/credentials', pic: withMenu('console.cloud.google.com/apis/credentials', [item('Library'), item('Credentials')], button('Create credentials'), here(item('API key'))) },
      { text: 'Limit the key to the YouTube Data API v3 and copy it.', note: 'Then nobody can use it for anything else.', pic: page('console.cloud.google.com/apis/credentials', title('API key'), here(field('API restrictions', 'YouTube Data API v3')), field('Key', '••••••••••••')) },
      { text: 'In Switchboard, type the name of your channel, with the @.', pic: ours(title('YouTube'), here(field('Channel', '@yourchannel')), secret('API key'), button('Connect')) },
      { text: 'Paste the key under “API key” and click “Connect”.', pic: ours(title('YouTube'), field('Channel', '@yourchannel'), here(secret('API key')), button('Connect')) }
    ] }
  ],
  works: 'The browser says you can close the page. Next to YouTube it says “Connected”, and “Goes out as” shows your channel.',
  problems: [
    { see: '“client_user_mismatch”', fix: 'You signed in with another Google account than the one that made the project. Use the same one.' },
    { see: '“This Google account has no YouTube channel.”', fix: 'Make a channel on YouTube first, or sign in with the account that has it.' },
    { see: 'It needs a new sign-in every 7 days', fix: 'The project is “External” and in “Testing”. Make a new one with the steps above: an old project can’t be switched.' }
  ]
} satisfies Guide as Guide

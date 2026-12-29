import { bars, button, field, here, item, ours, page, secret, title, withMenu, type Guide } from '../guide'

export default {
  checked: '29 December 2026',
  sources: ['https://wordpress.org/documentation/article/users-your-profile-screen/', 'https://developer.wordpress.org/advanced-administration/security/application-passwords/', 'https://wordpress.com/support/security/two-step-authentication/application-specific-passwords/'],
  steps: [
    { text: 'Sign in to your WordPress site and open “Users”, then “Profile”.', note: 'The address is the one of your site, with /wp-admin after it.', pic: withMenu('yoursite.example/wp-admin', [item('Posts'), item('Users'), here(item('Profile'))], title('Dashboard'), bars(3)) },
    { text: 'Scroll down to “Application Passwords” and type a name, like “Switchboard”.', pic: page('yoursite.example/wp-admin/profile.php', title('Application Passwords'), bars(1), here(field('New Application Password Name', 'Switchboard')), button('Add Application Password')) },
    { text: 'Click “Add Application Password”.', pic: page('yoursite.example/wp-admin/profile.php', title('Application Passwords'), field('New Application Password Name', 'Switchboard'), here(button('Add Application Password'))) },
    { text: 'Copy the password it shows.', note: 'You only see it once. The spaces in it don’t matter.', pic: page('yoursite.example/wp-admin/profile.php', title('Application Passwords'), here(field('Your new password', 'xxxx xxxx xxxx xxxx xxxx xxxx'))) },
    { text: 'In Switchboard, type the address of your site, with https:// in front.', pic: ours(title('WordPress'), here(field('Address of the site', 'https://yoursite.example')), field('User name', 'your-name'), secret('Application password'), button('Connect')) },
    { text: 'Type your user name.', note: 'The one you sign in to WordPress with. It’s on the same profile page.', pic: ours(title('WordPress'), field('Address of the site', 'https://yoursite.example'), here(field('User name', 'your-name')), secret('Application password'), button('Connect')) },
    { text: 'Paste the password under “Application password”.', pic: ours(title('WordPress'), field('Address of the site', 'https://yoursite.example'), field('User name', 'your-name'), here(secret('Application password')), button('Connect')) },
    { text: 'Click “Connect”.', pic: ours(title('WordPress'), field('Address of the site', 'https://yoursite.example'), field('User name', 'your-name'), secret('Application password'), here(button('Connect'))) }
  ],
  works: 'Next to WordPress it says “Connected”, “Goes out as” shows your user and “Where” your site.',
  problems: [
    { see: 'There’s no “Application Passwords” on the page', fix: 'The site has no https, or it’s turned off. A site on WordPress.com needs a paid plan with its hosting features turned on.' },
    { see: '“WordPress didn’t accept the user name and application password.”', fix: 'Make sure it’s the application password and not your normal one. If both are right, ask the support of your host.' },
    { see: '“There’s no WordPress at this address that programs can use.”', fix: 'A security plugin may block it. Look in its settings for “REST API”.' }
  ]
} satisfies Guide as Guide

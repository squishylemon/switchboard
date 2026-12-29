import { button, choice, field, here, item, ours, page, secret, title, withMenu, type Guide } from '../guide'

export default {
  checked: '29 December 2026',
  sources: ['https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens'],
  before: 'To only read public issues, you need no token: type the repository and connect.',
  steps: [
    { text: 'Sign in to GitHub and open the page for a new fine-grained token.', url: 'https://github.com/settings/personal-access-tokens/new', note: 'By hand, the way there is: your profile picture, “Settings”, “Developer settings”, “Personal access tokens”, “Fine-grained tokens”, “Generate new token”.', pic: withMenu('github.com/settings/personal-access-tokens', [item('GitHub Apps'), item('Personal access tokens'), here(item('Fine-grained tokens'))], title('Fine-grained personal access tokens'), button('Generate new token')) },
    { text: 'Under “Token name”, type a name, like “Switchboard”.', pic: page('github.com/settings/personal-access-tokens/new', title('New fine-grained personal access token'), here(field('Token name', 'Switchboard')), field('Expiration', '90 days')) },
    { text: 'Under “Expiration”, choose how long it’s valid.', note: 'After that you make a new one. If the repository belongs to an organization, choose it under “Resource owner”.', pic: page('github.com/settings/personal-access-tokens/new', field('Token name', 'Switchboard'), here(field('Expiration', '90 days')), field('Resource owner', 'your-name')) },
    { text: 'Under “Repository access”, choose “Only select repositories”.', pic: page('github.com/settings/personal-access-tokens/new', title('Repository access'), choice('Public repositories', false), choice('All repositories', false), here(choice('Only select repositories', true))) },
    { text: 'Under “Selected repositories”, choose the one of this project.', pic: page('github.com/settings/personal-access-tokens/new', title('Repository access'), choice('Only select repositories', true), here(field('Selected repositories', 'name/project'))) },
    { text: 'Under “Permissions”, set “Issues” to read and write.', note: 'For releases, set “Contents” to read and write as well. That also allows changes to the code, so leave it out if you don’t want releases to go out from here.', pic: page('github.com/settings/personal-access-tokens/new', title('Permissions'), here(field('Issues', 'Read and write')), field('Metadata', 'Read-only')) },
    { text: 'Click “Generate token”.', pic: page('github.com/settings/personal-access-tokens/new', title('Permissions'), field('Issues', 'Read and write'), here(button('Generate token'))) },
    { text: 'Copy the token.', note: 'You only see it once. If you lose it, make a new one.', pic: page('github.com/settings/personal-access-tokens', title('Fine-grained personal access tokens'), here(field('Switchboard', 'github_pat_…'))) },
    { text: 'In Switchboard, type the repository as owner/name.', note: 'It’s the last part of its address: github.com/owner/name.', pic: ours(title('GitHub'), here(field('Repository', 'name/project')), secret('Access token'), button('Connect')) },
    { text: 'Paste the token under “Access token”.', pic: ours(title('GitHub'), field('Repository', 'name/project'), here(secret('Access token')), button('Connect')) },
    { text: 'Click “Connect”.', pic: ours(title('GitHub'), field('Repository', 'name/project'), secret('Access token'), here(button('Connect'))) }
  ],
  works: 'Next to GitHub it says “Connected”, “Goes out as” shows your account and “Where” your repository.',
  problems: [
    { see: '“The repository has to look like owner/name.”', fix: 'Leave out https://github.com/ and everything after the name.' },
    { see: 'GitHub doesn’t find the repository, or refuses an answer', fix: 'The token was made for another repository, or a permission is missing. Open the token on GitHub and check “Repository access” and “Permissions”.' },
    { see: 'It worked and now it needs a new sign-in', fix: 'The token has expired. Make a new one in the same way.' }
  ]
} satisfies Guide as Guide

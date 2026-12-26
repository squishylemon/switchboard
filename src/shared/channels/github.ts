import { abilities, direct, no, type ChannelInfo } from '../outreach'

export default {
  id: 'github',
  name: 'GitHub',
  group: 'code',
  signIn: 'token',
  fields: [
    { key: 'repo', label: 'Repository', help: 'owner/name', secret: false },
    { key: 'token', label: 'Access token', help: 'A fine-grained token for only this repository. Public issues can be read without one.', secret: true, optional: true }
  ],
  setup: 'Make a fine-grained personal access token for only this repository. To read and answer issues it needs the permission “Issues: read and write”. For releases it also needs “Contents: read and write”; leave that out if you don’t want releases to go out from here, because it can change the code as well.',
  setupUrl: 'https://github.com/settings/personal-access-tokens/new',
  can: abilities('GitHub', {
    issues: direct(),
    comments: direct([], 'Comments on issues and pull requests. Code reviews and discussions aren’t read.'),
    reply: direct(['token'], 'Needs “Issues: read and write”.'),
    post: no('Switchboard doesn’t open issues or discussions.'),
    release: direct(['token'], 'Needs “Contents: read and write”. For a tag that’s on GitHub already and has no release yet. Files can’t be attached.')
  }),
  level: 'automatic',
  why: 'GitHub allows its API to be used like this, as long as it isn’t spam.',
  auto: { reply: { perHour: 5, perDay: 20, perThread: 2 }, release: { perHour: 1, perDay: 3 } },
  ai: { how: 'text' },
  max: { reply: { body: 65_536 }, release: { title: 255, body: 125_000 } },
  format: 'markdown',
  options: [
    { key: 'tag', label: 'Tag', help: 'Like v1.2.0', kinds: ['release'], type: 'text' },
    { key: 'prerelease', label: 'Pre-release', kinds: ['release'], type: 'switch', preset: 'no' }
  ],
  leaves: 'The token still works until you delete it on GitHub.'
} satisfies ChannelInfo as ChannelInfo

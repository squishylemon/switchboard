// By hand: the guidelines forbid "using automated or scripting processes (such as bulk or automated
// uploading of content through a script)".
// Checked on 25 December 2026:
//   https://www.behance.net/misc/community (no date)
//   https://help.behance.net/hc/en-us/articles/204483684-Guide-Create-Publish-A-Project (“Share Your Work”; read in a search)
//   https://help.behance.net/hc/en-us/articles/204483524-What-fields-are-required-before-publishing- (read in a search)
//   https://help.behance.net/hc/en-us/articles/13850092907931-Behance-and-Adobe-Firefly-FAQ (AI: name the tools; read in a search)
// Not confirmed: the longest title and text, so `max` is Switchboard's own limit, and the address of the form.
import { abilities, hand, type ChannelInfo } from '../outreach'

export default {
  id: 'behance',
  name: 'Behance',
  group: 'community',
  signIn: 'none',
  fields: [],
  setup: 'Nothing to set up. Behance doesn’t allow uploads by a script, so you add the project yourself: Switchboard has the title and the description ready and opens the start page, because the address of the form isn’t confirmed. Choose “Share Your Work” there.',
  setupUrl: null,
  can: abilities('Behance', { post: hand('The title and description of a project. You add the pictures on Behance.') }),
  level: 'hand',
  why: 'Behance doesn’t allow automated uploads, so you add the project yourself.',
  ai: { how: 'none' },
  max: { post: { title: 100, body: 5_000, ours: true } },
  format: 'plain',
  needsPicture: true,
  rules: 'Tell the story of the work: what was asked for, what was decided and why, and how it turned out. Name everybody who worked on it and the tools, also AI tools. The length limits here are Switchboard’s own.',
  checklist: [
    'Only add work you made yourself, or were part of.',
    'Choose “Share Your Work”, then “Project”, and add the pictures.',
    'Paste the text into the project, and the title into its settings.',
    'Add a cover picture and choose at least one creative field. Without them it can’t be published.',
    'Name the tools you used in the settings, also AI tools.',
    'Look at the preview, then publish it.'
  ],
  submitUrl: 'https://www.behance.net/'
} satisfies ChannelInfo as ChannelInfo

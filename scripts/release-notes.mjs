// The notes on a GitHub release: the downloads, and what changed (from CHANGELOG.md). The release
// workflow runs it, once for each edition.
//
//   node scripts/release-notes.mjs new <full|lite> <version> <stable|nightly> <commit>
//     The notes of a new release. So far it has the Windows installer.
//   node scripts/release-notes.mjs add <full|lite> <version> <Linux|macOS> < notes.md
//     The same notes with the files for one more system.
import { readFileSync } from 'node:fs'
import { readChangelog } from '../src/shared/changelog.ts'

const [what, edition, version, detail, commit] = process.argv.slice(2)
if (!['new', 'add'].includes(what) || !['full', 'lite'].includes(edition) || !version || !detail) {
  console.error('See the top of scripts/release-notes.mjs for how to use it.')
  process.exit(1)
}

const repo = `https://github.com/${process.env.GITHUB_REPOSITORY || 'squishylemon/switchboard'}`
const lite = edition === 'lite'
const tag = (l) => `${l ? 'lite-v' : 'v'}${version}`
const file = (end) => `${lite ? 'Switchboard-Lite' : 'Switchboard'}-${version}-${end}`
const link = (end) => `[${file(end)}](${repo}/releases/download/${tag(lite)}/${file(end)})`

const systems = {
  Windows: { 'Windows 10/11 (64-bit)': link('windows-x64-setup.exe') },
  macOS: { 'macOS, Apple silicon': link('macos-arm64.dmg'), 'macOS, Intel': link('macos-x64.dmg') },
  Linux: { 'Linux (64-bit)': `${link('linux-x86_64.AppImage')} or ${link('linux-amd64.deb')}` }
}
const row = (system, files) => `| ${system} | ${files} |`

if (what === 'add') {
  let notes = readFileSync(0, 'utf8')
  for (const [system, files] of Object.entries(systems[detail])) {
    const old = notes.split('\n').find((line) => line.startsWith(`| ${system} | `))
    if (!old) throw new Error(`The notes have no row for ${system}.`)
    notes = notes.replace(old, () => row(system, files))
  }
  process.stdout.write(notes)
} else {
  const later = 'Not ready yet. It’s added here when its build finishes.'
  const other = `[${lite ? 'Switchboard' : 'Switchboard Lite'} ${version}](${repo}/releases/tag/${tag(!lite)})`
  const changes = readChangelog(readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8'), lite).find((v) => v.version === version)
  if (!changes && detail === 'stable') console.error(`::warning title=Nothing in the changelog::CHANGELOG.md says nothing about ${version}, so neither do the notes and the window that opens after the update.`)
  const parts = [
    detail === 'nightly' && `> Nightly build of main at ${commit}. It may be unstable. The Nightly update channel installs these; Stable waits for full releases.`,
    lite
      ? `**Switchboard Lite** is Switchboard without the games: no room and no office. ${other} has everything.`
      : `**Switchboard** has everything. If you’d rather not have the room and the office, there’s ${other}.`,
    '## Downloads',
    [
      row('System', 'File'),
      row('---', '---'),
      ...Object.entries(systems.Windows).map(([system, files]) => row(system, files)),
      ...Object.keys({ ...systems.macOS, ...systems.Linux }).map((system) => row(system, later))
    ].join('\n'),
    'These builds aren’t signed with a paid certificate yet, so your system will warn you the first time:',
    [
      '- **Windows:** if SmartScreen says it protected your PC, choose **More info → Run anyway**.',
      `- **macOS:** open the app once, then go to **System Settings → Privacy & Security** and choose **Open Anyway**. Or run \`xattr -dr com.apple.quarantine "/Applications/${lite ? 'Switchboard Lite' : 'Switchboard'}.app"\`.`,
      `- **Linux:** make the AppImage executable with \`chmod +x\`, or install the .deb with \`sudo apt install ./${file('linux-amd64.deb')}\`.`
    ].join('\n'),
    'Switchboard needs Claude Code. If it isn’t installed, the app offers to install it on first launch.',
    changes && `## What’s new\n\n${changes.text}`
  ]
  console.log(parts.filter(Boolean).join('\n\n'))
}

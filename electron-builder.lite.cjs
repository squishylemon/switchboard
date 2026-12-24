// How Switchboard Lite is packaged: like Switchboard (under "build" in package.json), but with a name
// and an ID of its own, so the two install next to each other.
//   npm run dist:lite
const { build } = require('./package.json')

const name = 'Switchboard Lite'
// GitHub puts dots where a file name has spaces, so there are none.
const file = (system) => `Switchboard-Lite-\${version}-${system}`

module.exports = {
  ...build,
  appId: 'io.github.squishylemon.switchboard.lite', // APP_ID in src/shared/edition.ts
  productName: name,
  extraMetadata: { name: 'switchboard-lite', productName: name },
  directories: { ...build.directories, output: 'dist/lite' },
  nsis: { ...build.nsis, artifactName: `${file('windows')}-\${arch}-setup.\${ext}` },
  mac: { ...build.mac, artifactName: `${file('macos')}-\${arch}.\${ext}` },
  linux: { ...build.linux, artifactName: `${file('linux')}-\${arch}.\${ext}` }
}

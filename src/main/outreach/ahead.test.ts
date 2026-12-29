// node --test src/main/outreach/ahead.test.ts
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

// The app's imports leave out the ending, and there's no Electron here.
registerHooks({
  resolve(name, context, next) {
    if (name === 'electron') return { url: 'data:text/javascript,import { tmpdir } from "node:os"; export const app = { getPath: tmpdir }, protocol = {}, BrowserWindow = {}, shell = {}, dialog = {}', shortCircuit: true }
    if (/^\.{1,2}\//.test(name) && context.parentURL) for (const end of ['.ts', '/index.ts']) {
      const at = new URL(name + end, context.parentURL)
      if (existsSync(fileURLToPath(at))) return next(at.href, context)
    }
    return next(name, context)
  },
  // Vite puts the channels' files in there when it builds.
  load(url, context, next) {
    if (!/\/src\/shared\/(?:channels|services)\/index\.ts$/.test(url)) return next(url, context)
    const names = readdirSync(new URL('.', url)).filter((f) => f.endsWith('.ts') && f !== 'index.ts')
    const source = readFileSync(new URL(url), 'utf8').replace(/import\.meta\.glob(?:<[^(]*>)?\([\s\S]*?\}\)/, `({${names.map((f, i) => `'./${f}': c${i}`).join(', ')}})`)
    return { format: 'module-typescript', source: names.map((f, i) => `import c${i} from './${f}'\n`).join('') + source, shortCircuit: true }
  }
})
Object.assign(globalThis, { __LITE__: false })
const { aheadOf, newFiles, nextPart, unreleasedIn, wrongAhead } = await import('./ahead.ts')

const LOG = `# Changelog

What changed.

## [Unreleased]

### The pond (new)

- Ducks swim on the **pond**
  and quack.
  - They like bread.
- Geese, too.

### Fixes
- Closed a security hole in the login.
- The save file at C:\\Users\\me\\farm is smaller.
- The barn door opens again.
<!-- - A hidden plan -->

## 1.2.0 - 2026-12-01

- Old news.
`

test('the unreleased part, without security and private things', () => {
  assert.deepEqual(unreleasedIn(LOG, ['v1.2.0']), { version: null, points: [
    { about: 'The pond (new)', text: 'Ducks swim on the **pond** and quack. They like bread.' }, { about: 'The pond (new)', text: 'Geese, too.' }, { about: 'Fixes', text: 'The barn door opens again.' }
  ] })
})

test('a version counts as unreleased until it has a tag', () => {
  const log = '# Changes\n\n## 1.3.0\n\n- Bees.\n\n## 1.2.0\n\n- Old news.\n'
  assert.deepEqual(unreleasedIn(log, ['v1.2.0', 'v1.1']), { version: '1.3.0', points: [{ about: '', text: 'Bees.' }] })
  assert.equal(unreleasedIn(log, ['v1.3.0', 'v1.2.0']), null)
  assert.equal(unreleasedIn(log, ['lite-v1.3']), null)
  // Without a single tag nobody can tell.
  assert.equal(unreleasedIn(log, []), null)
  assert.equal(unreleasedIn('## Unreleased\n\n## 1.0\n- Old.\n', ['v1.0']), null)
  assert.equal(unreleasedIn('', ['v1.0']), null)
})

test('each part tells something new, and it ends when everything is told', () => {
  const { points } = unreleasedIn(LOG, ['v1.2.0'])!
  const told: string[] = [], parts: string[][] = []
  for (let part; (part = nextPart(points, told)).length; ) { parts.push(part.map((p) => p.about)); told.push(...part.map((p) => p.text)) }
  assert.deepEqual(parts, [['The pond (new)', 'The pond (new)'], ['Fixes']])
  // Said a little differently, it's still the same.
  assert.equal(nextPart([{ about: 'x', text: 'Ducks swim on the pond, and quack. They like bread!' }], told).length, 0)
  assert.equal(nextPart([{ about: 'x', text: 'A windmill grinds the corn.' }], told).length, 1)
})

test('what a post about it can’t say', () => {
  const ok = 'Ducks are coming to the pond. This isn’t out yet.'
  assert.equal(wrongAhead(ok), null)
  assert.equal(wrongAhead('In the next version, the pond freezes in the winter. It may take up to 3 hours in the game. Version 0.4.10 is what you have.'), null)
  assert.match(wrongAhead('Ducks swim on the pond.')!, /doesn’t say so/)
  for (const when of ['on January 5', 'on 5 January', 'in March', 'next week', 'tomorrow', 'by Friday', 'in two weeks', 'within the next few days', 'in 2027', '2027-01-05', '01/05/27', '5.1.2027', 'in Q1', 'this summer']) assert.match(wrongAhead(`${ok} It comes ${when}.`) ?? 'fine', /says when/, when)
  for (const weak of ['We fixed a vulnerability.', 'It closes a security hole.', 'XSS is gone.', 'Attackers can’t get in.']) assert.match(wrongAhead(`${ok} ${weak}`)!, /security/)
})

test('it reads a project as it is, with files nobody has committed', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ahead-'))
  try {
    const git = (...a: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { cwd: dir, windowsHide: true, stdio: 'pipe' })
    writeFileSync(join(dir, 'a.txt'), 'a'); git('init', '-q'); git('add', '-A'); git('commit', '-qm', 'a'); git('tag', 'v1.2.0')
    for (const [n, t] of [['CHANGELOG.md', LOG], ['pond.png', 'x'], ['ducks.ts', 'x'], ['.env', 'KEY=1'], ['security-fix.ts', 'x']]) writeFileSync(join(dir, n), t)
    const got = await aheadOf([dir], { [dir]: ['v1.2.0'] })
    assert.equal(got?.points.length, 3)
    const { files, pictures } = await newFiles([dir], { [dir]: ['v1.2.0'] })
    assert.deepEqual([pictures, files.includes('ducks.ts'), files.includes('.env'), files.includes('security-fix.ts')], [['pond.png'], true, false, false])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

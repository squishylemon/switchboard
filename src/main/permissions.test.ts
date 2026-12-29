// node --test src/main/permissions.test.ts
// Which paths are outside the session's folder, in a folder of its own among the temporary files.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { autoAllowCategory, leadsOutside } from './permissions.ts'

const win = process.platform === 'win32'
const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'switchboard-paths-')))
const shop = join(base, 'Shop')
for (const d of ['Shop/.claude', 'Shop/src', 'Shop/..notes', 'Shop-old', 'other']) mkdirSync(join(base, d), { recursive: true })
writeFileSync(join(shop, '.claude/settings.json'), '{}')
symlinkSync(join(base, 'other'), join(shop, 'away'), 'junction')
symlinkSync(shop, join(base, 'to-shop'), 'junction')
after(() => rmSync(base, { recursive: true, force: true }))

test('inside: the folder, what is in it, and what is not there yet', () => {
  for (const p of [shop, shop + '/', join(shop, '.claude/settings.json'), join(shop, 'new/deep/file.txt'), 'src/a.ts', '.', 'src/../src/a.ts', join(shop, '..notes/a.txt')]) assert.equal(leadsOutside(p, shop), false, p)
})

test('outside: above, beside and a name that starts the same', () => {
  for (const p of [base, '..', '../other/a.txt', `${shop}/src/../../other/a.txt`, join(base, 'Shop-old/a.txt'), join(base, 'gone/a.txt')]) assert.equal(leadsOutside(p, shop), true, p)
})

test('links count for where they lead', () => {
  assert.equal(leadsOutside(join(shop, 'away/new.txt'), shop), true)
  assert.equal(leadsOutside(join(base, 'to-shop/src/a.ts'), shop), false)
  assert.equal(leadsOutside(join(shop, 'src/a.ts'), join(base, 'to-shop')), false)
  assert.equal(leadsOutside(join(base, 'to-shop/new.txt'), join(base, 'to-shop')), false)
})

test('Windows: case, slashes and other ways to write a drive', { skip: !win }, () => {
  const slashes = shop.replaceAll('\\', '/')
  const bash = slashes.replace(/^(\w):/, (_, d) => '/' + d.toLowerCase())
  for (const p of [shop.toUpperCase(), shop.toLowerCase() + '\\NEW\\x', slashes + '/src/a.ts', bash + '/src/a.ts', `\\\\?\\${shop}\\src`]) assert.equal(leadsOutside(p, shop), false, p)
  assert.equal(leadsOutside(shop + '\\src', slashes.toLowerCase() + '/'), false)
  for (const p of ['Q:\\Shop\\a.txt', bash + '-old/a.txt', '\\\\server.invalid\\share\\a.txt', '//server.invalid/share/a.txt']) assert.equal(leadsOutside(p, shop), true, p)
  assert.equal(leadsOutside('\\\\server.invalid\\share\\shop\\a.txt', '\\\\SERVER.invalid\\share\\shop'), false)
})

test('edits without a question stay in the folder, whatever links the project brings along', () => {
  const auto = { edits: true, reads: false, commands: false, web: false, mcp: false, other: false }
  const may = (file: string) => autoAllowCategory({ toolName: 'Write', input: { file_path: file }, decisionType: 'mode', blockedPath: null } as any, shop, auto, false) !== null
  symlinkSync(join(shop, '.claude'), join(shop, 'docs'), 'junction')
  for (const f of ['src/a.ts', join(shop, 'new/b.ts')]) assert.equal(may(f), true, f)
  for (const f of ['away/a.txt', join(shop, 'away/new/a.txt'), 'docs/settings.json', '.claude/settings.json', '../other/a.txt']) assert.equal(may(f), false, f)
})

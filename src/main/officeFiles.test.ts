// node --experimental-transform-types --test src/main/officeFiles.test.ts
// A studio that was put aside comes back or is offered, whichever version it was saved by.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { fileURLToPath } from 'node:url'

const base = mkdtempSync(join(tmpdir(), 'switchboard-files-'))
process.env.SWITCHBOARD_DATA_DIR = join(base, 'data')
after(() => rmSync(base, { recursive: true, force: true, maxRetries: 5 }))

// The app's imports leave out the ending, and there's no Electron here.
registerHooks({
  resolve(name, context, next) {
    if (name === 'electron') return { url: 'data:text/javascript,export const app = { getPath: () => "", setPath() {} }, protocol = {}, BrowserWindow = {}, shell = {}, dialog = {}', shortCircuit: true }
    if (/^\.{1,2}\//.test(name) && context.parentURL) for (const end of ['.ts', '/index.ts']) {
      const at = new URL(name + end, context.parentURL)
      if (existsSync(fileURLToPath(at))) return next(at.href, context)
    }
    return next(name, context)
  }
})
Object.assign(globalThis, { __LITE__: false })
const { bringBack, retire, studiosAside } = await import('./officeFiles.ts')
const { asSaved, fresh } = await import('./officeSave.ts')

const T = 1_795_000_000_000
const now = () => ({ ...fresh(T), founded: T, name: 'Forty' })
let n = 0
/** An office's file that isn't there, with this put aside for it. */
function aside(studio: object): string {
  const dir = join(base, String(++n))
  mkdirSync(dir)
  writeFileSync(join(dir, `office.json.broken-${T}`), JSON.stringify(studio))
  return join(dir, 'office.json')
}

test('a studio comes back whichever of its fields its version didn’t have yet', () => {
  const whole = now()
  for (const key of Object.keys(whole).filter((k) => k !== 'founded')) {
    const { [key]: _, ...older } = whole as Record<string, unknown>
    assert.deepEqual(studiosAside(aside(older)).studios.map((s) => s.studio.founded), [T], `without ${key}`)
  }
})

test('one from before 0.5.1 comes back by itself, and its transcripts are still to be looked through', () => {
  const { lookedBack: _l, marks: _m, ...older } = now()
  const file = aside(older)
  assert.equal(bringBack(file)?.studio.name, 'Forty')
  const back = JSON.parse(readFileSync(file, 'utf8'))
  assert.deepEqual(back, JSON.parse(JSON.stringify(older)), 'copied as it was')
  assert.ok(!asSaved(back, T, []).lookedBack)
  assert.equal(asSaved(now(), T, []).lookedBack, true)
})

test('closing another studio leaves it where it is asked about', () => {
  const { lookedBack: _l, marks: _m, ...older } = now()
  const file = aside(older)
  retire(file, T + 1)
  assert.deepEqual(readdirSync(join(file, '..')), [`office.json.broken-${T}`])
})

test('a damaged file, or people this version doesn’t know, isn’t opened', () => {
  assert.deepEqual(studiosAside(aside({ ...now(), workers: 'x' })).studios, [])
  assert.deepEqual(studiosAside(aside({ ...now(), workers: [{ id: 'a', role: 'wizard', feedback: [] }] })).studios, [])
  assert.deepEqual(studiosAside(aside({ ...now(), version: 3 })).studios, [])
})

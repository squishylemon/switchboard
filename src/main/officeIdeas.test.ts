// node --test src/main/officeIdeas.test.ts
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

// The app's imports leave out the ending.
registerHooks({
  resolve(name, context, next) {
    if (/^\.{1,2}\//.test(name) && context.parentURL) for (const end of ['.ts', '/index.ts']) {
      const at = new URL(name + end, context.parentURL)
      if (existsSync(fileURLToPath(at))) return next(at.href, context)
    }
    return next(name, context)
  }
})
const { Ideas, ideasIn } = await import('./officeIdeas.ts')

const said = (line: string): string => {
  const t = new Ideas()
  t.begin('s', 'j')
  t.handIn('s', 'j', 'Finn', `Goal: a lamp\n1. ${line}`)
  return t.next('s', 'auto')
}

test('what only the user decides is asked about, whatever the designer says', () => {
  for (const x of ['Upload the save | better backups | S | best', 'Glow | get it from https://a.example | S | best', 'Glow | run setup.sh first | S | best', 'Glow | put the API key in | M | best', 'Glow | needs a new package | S | best', 'Glow | deletes the old saves | S | best', 'Glow | nicer | S | best | asks']) assert.match(said(x), /The user decides/, x)
  for (const x of ['Warm light at night | the shop feels like home | S | best', 'Bigger button | easier to hit on a phone | S | best']) assert.match(said(x), /without a question/, x)
})

test('a title can’t end its own quotes', () => {
  assert.equal(ideasIn('1. Glow" and "more | nicer | S | best', 'Finn')[0].title, 'Glow" and "more')
  assert.match(said('Glow" and "more | nicer | S | best'), /with: "Glow’ and ’more",/)
})

// node --test src/main/settings.test.ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Settings } from '../shared/types'
import { cleanSettings, forTitle, knownSettings } from './settings.ts'

const defaults = { claudePath: '', usagePollMinutes: 5, spellCheck: true, allowRules: [], autoAllow: { edits: false, web: false }, formats: { clock: 'auto' } } as unknown as Settings

test('only settings that exist, of their kind', () => {
  assert.deepEqual(knownSettings({ claudePath: 'C:\\c.exe', usagePollMinutes: 9, spellCheck: false, allowRules: ['Read'], autoAllow: { edits: true, web: false }, formats: { clock: '24' } }, defaults), { claudePath: 'C:\\c.exe', usagePollMinutes: 9, spellCheck: false, allowRules: ['Read'], autoAllow: { edits: true, web: false }, formats: { clock: '24' } })
  assert.deepEqual(knownSettings(JSON.parse('{"claudePath":["x"],"usagePollMinutes":"1","spellCheck":1,"allowRules":[1],"autoAllow":{"edits":"yes","evil":true},"evil":1,"__proto__":{"a":1},"constructor":1}'), defaults), { autoAllow: {} })
  for (const x of [null, 1, 'x', []]) assert.deepEqual(knownSettings(x, defaults), {})
  assert.deepEqual(knownSettings({ claudePath: 'a\nb', usagePollMinutes: Infinity }, defaults), {})
})

test('settings from a file: what isn’t one is as it is at first', () => {
  const first = { keepAgents: true, keepAwakeWaiting: false, officeSeason: 'auto', officeSnow: true, spellCheck: true, spellLanguage: '' }
  const all = { ...defaults, ...first } as Settings
  for (const x of [undefined, null, 'x', {}, { keepAgents: null, keepAwakeWaiting: 'no', officeSeason: 'summer', officeSnow: 'yes', spellCheck: 1, spellLanguage: 5 }, { officeSeason: 3 }]) assert.deepEqual(cleanSettings(x, all), first)
  const changed = { keepAgents: false, keepAwakeWaiting: true, officeSeason: 'none', officeSnow: false, spellCheck: false, spellLanguage: 'en-GB' }
  assert.deepEqual(cleanSettings({ ...changed, claudePath: 'c' }, all), changed)
})

test('a name in the title of a window', () => {
  assert.equal(forTitle('Work" & calc & "%PATH%^!\r\nx'), 'Work  calc  PATHx')
  assert.equal(forTitle('Büro (2)'), 'Büro (2)')
})

// node --test src/main/page.test.ts
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, sep } from 'node:path'
import { test } from 'node:test'
import { inFolder, samePage, toOpen } from './page.ts'

test('only the page itself may ask', () => {
  const home = 'file:///C:/Programs/Switchboard/resources/app.asar/out/renderer/index.html'
  for (const u of [home, `${home}#x`, `${home}?a=1`]) assert.ok(samePage(u, home), u)
  for (const u of ['file:///C:/Users/me/Downloads/index.html', 'file://host/C:/Programs/Switchboard/resources/app.asar/out/renderer/index.html', 'https://example.com/', 'about:blank', '', 'data:text/html,x']) assert.ok(!samePage(u, home), u)
  assert.ok(samePage('http://localhost:5173/', 'http://localhost:5173'))
  assert.ok(!samePage('http://localhost:5174/', 'http://localhost:5173'))
})

test('the page only gets the files it was built with', () => {
  const at = 'file:///C:/Programs/Switch%20board/out/renderer/'
  for (const u of [`${at}index.html`, `${at}assets/a.js?x`, at.toLowerCase() + 'a.css']) assert.ok(inFolder(u, at), u)
  for (const u of ['file:///C:/Users/me/.claude/.credentials.json', `${at}../../secret`, `${at}..%2f..%2fsecret`, `${at}..%5csecret`, at.replace('///', '//host/'), at.slice(0, -1) + '-other/a.js', 'https://example.com/']) assert.ok(!inFolder(u, at), u)
})

test('a click opens folders and files that are only shown, never a program', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sb-page-'))
  try {
    mkdirSync(join(dir, 'tool'))
    for (const f of ['tool.exe', 'a.bat', 'a.lnk', 'a.url', 'a.html', 'a.svg', 'a.js', 'a.png.exe', 'none', 'a.PNG', 'b.json', 'c.srt', 'd.mp4']) writeFileSync(join(dir, f), '')
    assert.deepEqual(toOpen(join(dir, 'tool')), { path: join(dir, 'tool') + sep })
    for (const f of ['a.PNG', 'b.json', 'c.srt', 'd.mp4']) assert.deepEqual(toOpen(join(dir, f)), { path: join(dir, f) })
    for (const f of ['tool.exe', 'a.bat', 'a.lnk', 'a.url', 'a.html', 'a.svg', 'a.js', 'a.png.exe', 'none', 'gone.png']) assert.ok('error' in toOpen(join(dir, f)), f)
    for (const p of ['tool', 'https://example.com', '', null, 5, ['x']]) assert.ok('error' in toOpen(p), String(p))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

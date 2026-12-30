// node --experimental-transform-types --test src/main/officeMarks.test.ts
// Names for the list of files that count as nobody's work, and what old transcripts say.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import type { SavedMark } from './officeMarks.ts'
import type { SavedEdit } from './officeSave.ts'

const base = mkdtempSync(join(tmpdir(), 'switchboard-marks-'))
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
const { asMarks, mark, writtenBefore } = await import('./officeMarks.ts')
const { portfolioOf, record, repoOf, textOf } = await import('./officeRepo.ts')

const omar = { who: 'w1', name: 'Omar' }
const suki = { who: 'w2', name: 'Suki' }
const dir = join(base, 'game')
mkdirSync(dir)
for (const f of ['a.ts', 'b.ts', 'c.ts', 'd.ts']) writeFileSync(join(dir, f), 'x\n')
const at = (f: string) => join(dir, f)

test('marks say who, and count for nobody', async () => {
  const marks: SavedMark[] = []
  mark(marks, [
    { path: at('a.ts'), at: 10, kind: 'team', who: [omar, suki] }, { path: at('a.ts'), at: 20, kind: 'team', who: [suki] }, { path: at('b.ts'), at: 5, kind: 'maybe', who: [omar] },
    { path: at('c.ts'), at: 7, kind: 'sure', who: [omar] }, { path: at('gone.ts'), at: 7, kind: 'sure', who: [omar] }, { path: at('lost.ts'), at: 7, kind: 'team', who: [] }
  ])
  assert.equal(marks.length, 5)
  const edits: SavedEdit[] = [{ path: at('a.ts'), at: 15, who: 'w1', name: 'Omar', commit: 'j', title: 'A job', added: 1, removed: 0 }]
  const repo = await repoOf(edits, marks, [dir], () => false)
  const files = Object.fromEntries(repo.folders[0].files.map((f) => [f.path, f]))
  assert.deepEqual(files['a.ts'].loose, { at: 20, kind: 'team', who: [suki] })
  assert.equal(files['a.ts'].by[0].name, 'Omar')
  assert.deepEqual([files['b.ts'].by, files['b.ts'].loose?.kind], [[], 'maybe'])
  assert.deepEqual(files['c.ts'].by, [{ ...omar, edits: 0, added: 0, removed: 0, at: 7 }])
  assert.deepEqual([files['d.ts'].by, files['d.ts'].loose], [[], undefined])
  assert.ok(files['lost.ts'].gone && !files['gone.ts'])
  assert.deepEqual([repo.people.length, repo.people[0].files, repo.commits.length, repo.commits[0].files.length], [1, 1, 1, 1])
  const p = await portfolioOf('w1', { jobs: 0, tokens: 0, feedback: [] }, [], edits, [dir])
  assert.equal(p.totals.files, 1)
  assert.equal((await textOf(at('lost.ts'), edits, marks, [dir])).text, null)
  await assert.rejects(textOf(at('never.ts'), edits, marks, [dir]))
})

test('an edit that’s too old to keep leaves its name', () => {
  const edits: SavedEdit[] = []
  const marks: SavedMark[] = []
  for (let i = 0; i < 1600; i++) {
    const old = record(edits, { path: at(`f${i}.ts`), at: i, who: 'w1', name: 'Omar', commit: `j${i}`, title: '', added: 2, removed: 1 }, [])
    mark(marks, old.map((e) => ({ path: e.path, at: e.at, kind: 'sure', who: [omar], edits: 1, added: e.added, removed: e.removed })))
  }
  assert.equal(edits.length, 1500)
  assert.equal(marks.length, 100)
  assert.equal(marks[0].path, at('f0.ts'))
})

test('a broken save, and one from before', () => {
  assert.deepEqual(asMarks(undefined), [])
  assert.equal(asMarks([null, { path: 'x' }, { path: 'x', at: 1, kind: 'sure', who: [] }, { path: 'x', at: 1, kind: 'team', who: [] }]).length, 1)
})

test('what old transcripts say clearly', async () => {
  const file = join(base, 's1.jsonl')
  let n = 0
  const call = (command: string, more: { error?: boolean; result?: object; name?: string; input?: object } = {}) => {
    const id = `t${++n}`
    return [
      { type: 'assistant', cwd: dir, timestamp: '2026-12-01T10:00:00Z', message: { content: [{ type: 'tool_use', id, name: more.name ?? 'Bash', input: more.input ?? { command } }] } },
      { type: 'user', cwd: dir, timestamp: '2026-12-01T10:00:01Z', toolUseResult: more.result, message: { content: [{ type: 'tool_result', tool_use_id: id, content: 'ok', is_error: more.error }] } }
    ].map((x) => JSON.stringify(x)).join('\n') + '\n'
  }
  writeFileSync(file, call("sed -i 's/x/y/' a.ts") + call('echo x > b.ts', { error: true }) + call('node build.js') + call('echo x > new.ts') + '{"type":"assistant","message":{"content":[{"type":"tool_use","na')
  const agents = join(base, 's1', 'subagents')
  mkdirSync(agents, { recursive: true })
  writeFileSync(join(agents, 'agent-1.jsonl'), call('', { name: 'Edit', input: { file_path: at('c.ts') } }))
  writeFileSync(join(agents, 'agent-1.meta.json'), JSON.stringify({ toolUseId: 'job1' }))
  writeFileSync(join(agents, 'agent-2.jsonl'), call('echo x > d.ts') + call('echo x > a.ts', { result: { backgroundTaskId: 'b' } }))
  const got = await writtenBefore(file, { who: 'manager', name: 'Claude' }, (c) => (c === 'job1' ? suki : null))
  assert.deepEqual(got.map((m) => `${m.path.slice(dir.length + 1)} ${m.kind} ${m.who.map((w) => w.name)}`), ['a.ts sure Claude', 'c.ts sure Suki', 'd.ts team '])
  assert.equal(got[0].at, Date.parse('2026-12-01T10:00:01Z'))
})

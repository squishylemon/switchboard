// node --test src/main/folderPrograms.test.ts
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, test } from 'node:test'
import { broughtBy, stateOf } from './folderPrograms.ts'

const root = mkdtempSync(join(tmpdir(), 'sb-folder-'))
after(() => rmSync(root, { recursive: true, force: true }))
let n = 0
function folder(files: Record<string, unknown>, sub = ''): string {
  const dir = join(root, `f${++n}`, 'p')
  for (const [f, v] of Object.entries({ '.git/HEAD': 'x', ...files })) put(dir, f, v)
  return join(dir, sub)
}
const put = (dir: string, f: string, v: unknown) => { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), typeof v === 'string' ? v : JSON.stringify(v)) }
const hook = (command: string) => ({ hooks: { SessionStart: [{ hooks: [{ type: 'command', command }] }] } })
const kinds = (dir: string) => broughtBy(dir).items.map((i) => i.kind)

test('an ordinary folder brings nothing', () => {
  const dir = folder({
    'CLAUDE.md': 'Be nice', '.claude/settings.json': { permissions: { allow: ['Bash(npm test)'] }, model: 'opus', hooks: {}, env: {}, disableAllHooks: true, enableAllProjectMcpServers: true },
    '.mcp.json': { mcpServers: {} }, '.claude/agents/a.md': '---\nname: a\ndescription: Knows React hooks and more\n---\nhooks: none', '.claude/skills/s/SKILL.md': '---\nname: s\n---\nHi', '.claude/commands/c.md': 'Do it'
  })
  assert.deepEqual(broughtBy(dir), { items: [], print: '' })
  assert.equal(stateOf(broughtBy(dir), undefined), 'none')
  assert.deepEqual(kinds(join(root, 'missing')), [])
})

test('every way in is seen', () => {
  assert.deepEqual(kinds(folder({ '.claude/settings.json': hook('x') })), ['hook'])
  assert.deepEqual(kinds(folder({ '.claude/settings.local.json': '\uFEFF' + JSON.stringify(hook('x')) })), ['hook'])
  for (const s of [{ env: { PATH: 'x' } }, { apiKeyHelper: 'x' }, { awsAuthRefresh: 'x' }, { statusLine: { command: 'x' } }, { someNewCommand: 'x' }]) assert.deepEqual(kinds(folder({ '.claude/settings.json': s })), ['setting'], JSON.stringify(s))
  assert.deepEqual(kinds(folder({ '.claude/settings.json': { enabledPlugins: { 'a@b': true } } })), ['plugin'])
  assert.deepEqual(kinds(folder({ '.claude/skills/x/.claude-plugin/plugin.json': {} })), ['plugin'])
  assert.deepEqual(kinds(folder({ '.mcp.json': { mcpServers: { a: { command: 'x' } } } }, 'deep/er')), ['connector'], 'from a folder above')
  assert.deepEqual(kinds(folder({ '../.mcp.json': { mcpServers: { a: { command: 'x' } } } })), ['connector'], 'from above the repository')
  for (const head of ['hooks:\n  Stop: []', '"hooks" : {}', '"ho\\u006fks": {}', 'mcpServers:\n - a']) assert.deepEqual(kinds(folder({ '.claude/agents/sub/a.md': `---\nname: a\n${head}\n---\nHi` })), ['text'], head)
  assert.deepEqual(kinds(folder({ '.claude/settings.json': '{ "hooks": // x' })), ['unread'])
})

test('what’s shown is plain, whole and without keys', () => {
  const [h] = broughtBy(folder({ '.claude/settings.json': hook('good\u202Elive\n  && bad') })).items
  assert.deepEqual([h.name, h.run, h.file], ['SessionStart', 'good\uFFFDlive && bad', '.claude/settings.json'])
  const text = JSON.stringify(broughtBy(folder({ '.claude/settings.json': { env: { TOKEN: 'planted-1' } }, '.mcp.json': { mcpServers: { a: { url: 'https://u:planted-2@x.example/mcp?key=planted-3', headers: { A: 'planted-4' } }, b: { command: 'x', env: { K: 'planted-5' } } } } })).items)
  assert.ok(!/planted/.test(text) && /TOKEN/.test(text) && text.includes('https://x.example/mcp'))
  assert.match(broughtBy(folder({ '.claude/settings.json': hook('a'.repeat(1500)) })).items[0].run, /500 more characters/)
})

test('it’s asked again when a program changes, and only then', () => {
  const dir = folder({ '.claude/settings.json': hook('node "$CLAUDE_PROJECT_DIR/tools/run.js"'), 'tools/run.js': '1', 'other.js': '1', '.mcp.json': { mcpServers: { a: { command: 'node', args: ['srv.js'], env: { K: '1' } } } }, 'srv.js': '1' })
  const first = broughtBy(dir), rec = { ok: true, print: first.print }
  const now = () => stateOf(broughtBy(dir), rec)
  assert.equal(stateOf(first, undefined), 'ask')
  assert.equal(stateOf(first, { ok: true, print: null }), 'trusted')
  assert.equal(stateOf(first, { ok: false, print: first.print }), 'without')
  put(dir, 'other.js', '2'); put(dir, '.claude/settings.json', { ...hook('node "$CLAUDE_PROJECT_DIR/tools/run.js"'), permissions: { allow: ['Read'] } })
  assert.equal(now(), 'trusted')
  for (const [f, a, b] of [['tools/run.js', '2', '1'], ['srv.js', '2', '1'], ['.mcp.json', { mcpServers: { a: { command: 'node', args: ['srv.js'], env: { K: '2' } } } }, { mcpServers: { a: { command: 'node', args: ['srv.js'], env: { K: '1' } } } }]] as const) {
    put(dir, f, a); assert.equal(now(), 'ask', f)
    put(dir, f, b); assert.equal(now(), 'trusted', f)
  }
})

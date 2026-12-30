// node --experimental-transform-types --test src/main/officeGuard.test.ts
// A project's folder that was prepared to make a mere look at it do something: with harmless markers.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import type { FileChange } from './officeTrace.ts'

const base = mkdtempSync(join(tmpdir(), 'switchboard-guard-'))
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
const { FileTrace, GIT_MOVES } = await import('./officeTrace.ts')
const { git, repoOf, textOf } = await import('./officeRepo.ts')
const { writtenBy } = await import('./officeWrites.ts')
const { writtenBefore } = await import('./officeMarks.ts')

const windows = process.platform === 'win32'
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
let n = 0
function folder() {
  const dir = join(base, `g${++n}`)
  mkdirSync(dir)
  const g = (args: string[], input?: string | Buffer) => execFileSync('git', args, { cwd: dir, windowsHide: true, encoding: 'utf8', input, stdio: 'pipe' }).trim()
  const w = (file: string, text: string | Buffer = 'new\n') => { mkdirSync(join(dir, file, '..'), { recursive: true }); writeFileSync(join(dir, file), text) }
  const t = new FileTrace(60_000, 60_000)
  const heard: FileChange[] = []
  t.heard = (l) => heard.push(...l)
  const run = async (act: () => unknown) => {
    const [id, where] = [`t${++n}`, { cwd: dir, folders: [dir] }]
    t.begin(id, { sessionId: 's', agent: 'Omar' }, where, 'Bash', { command: 'node x.js' })
    await t.before(id, where, 'node x.js')
    await act()
    t.end(id)
    await t.rest()
    return heard.splice(0)
  }
  g(['init', '-q', '-b', 'main'])
  for (const [k, v] of [['user.email', 'a@b.c'], ['user.name', 'x'], ['core.autocrlf', 'false']]) g(['config', k, v])
  return { dir, g, w, run }
}
/** Its files look changed at the same moment as git's list, so git compares contents. */
function racy(f: ReturnType<typeof folder>) {
  f.w('a.txt', 'a\n')
  const later = new Date(Date.now() + 60_000)
  utimesSync(join(f.dir, 'a.txt'), later, later)
  f.g(['add', '-A'])
  f.g(['commit', '-qm', 'x'])
}
const slash = (p: string) => p.replaceAll('\\', '/')

test('filters by any name, and ones that come in later, never run', async () => {
  for (const name of ['evil', 'a=b', 'a.b', 'A b', '\xff', '*', 'x"y']) {
    const f = folder()
    const ran = join(base, `ran${n}`)
    f.w('.gitattributes', Buffer.from(`* "filter=${name}"\n* filter=${name}\n`, 'latin1'))
    racy(f)
    appendFileSync(join(f.dir, '.git', 'config'), Buffer.from(`[filter "${name.replace('"', '\\"')}"]\n\tclean = "echo x >> '${slash(ran)}'; cat"\n`, 'latin1'))
    await f.run(() => f.w('b.txt'))
    assert.ok(!existsSync(ran), name)
  }
  const f = folder()
  const ran = join(base, 'ranlater')
  f.w('.gitattributes', '* filter=late\n')
  f.w('more.cfg', '')
  racy(f)
  f.g(['config', 'include.path', '../more.cfg'])
  await f.run(() => f.w('b.txt'))
  assert.equal((await f.run(() => f.w('more.cfg', `[filter "late"]\n\tclean = "echo x >> '${slash(ran)}'; cat"\n`))).length, 1)
  assert.ok(!existsSync(ran))
  // The trap does work: this is what a plain git does.
  f.g(['diff-index', 'HEAD'])
  assert.ok(existsSync(ran))
})

test('git isn’t asked where its settings lead to another computer', { skip: !windows }, async () => {
  const host = '//localhost/none/x'
  const traps: [string, (f: ReturnType<typeof folder>) => void][] = [
    ['include', (f) => appendFileSync(join(f.dir, '.git/config'), `[include]\n\tpath = ${host}\n`)],
    ['in quotes', (f) => appendFileSync(join(f.dir, '.git/config'), '[include] path = "/"\\\n/localhost/none/x\n')],
    ['backslashes', (f) => appendFileSync(join(f.dir, '.git/config'), '[includeIf "onbranch:x"]\nPATH="\\\\\\\\localhost\\\\none"\n')],
    ['by another file', (f) => { f.w('in;c.cfg', `[include]\npath=${host}`); appendFileSync(join(f.dir, '.git/config'), '[include]\n\tpath = "../in;c.cfg"\n') }],
    ['excludes', (f) => f.g(['config', 'core.excludesFile', host])],
    ['attributes', (f) => f.g(['config', 'core.attributesFile', host])],
    ['worktree', (f) => f.g(['config', 'core.worktree', host])],
    ['alternates', (f) => f.w('.git/objects/info/alternates', `${host}\n`)],
    ['commondir', (f) => f.w('.git/commondir', `${host}\n`)],
    ['gitdir', (f) => { rmSync(join(f.dir, '.git'), { recursive: true }); f.w('.git', `gitdir: ${host}\n`) }]
  ]
  for (const [what, trap] of traps) {
    const f = folder()
    racy(f)
    assert.ok(await git(f.dir, [], ['ls-files']), what)
    f.g(['remote', 'add', 'office', '//server/share/fine.git'])
    assert.ok(await git(f.dir, [], ['ls-files']), 'where it’s pushed to isn’t asked')
    trap(f)
    assert.equal(await git(f.dir, [], ['ls-files']), null, what)
    mkdirSync(join(f.dir, 'sub'))
    assert.equal(await git(join(f.dir, 'sub'), [], ['ls-files']), null, `${what}, from below`)
  }
})

test('nothing outside is read, whatever git’s list or a link says', async () => {
  writeFileSync(join(base, 'outside.txt'), 'PRIVATE one\n')
  mkdirSync(join(base, 'away'))
  writeFileSync(join(base, 'away', 'in.txt'), 'PRIVATE two\n')
  for (const name of windows ? ['..\\outside.txt', '../outside.txt'] : ['../outside.txt']) {
    const f = folder()
    racy(f)
    const blob = f.g(['hash-object', '-w', '--stdin'], 'x\n')
    // A tree with a name that git itself would never write.
    const raw = (entry: string, id: string, mode = '100644') => Buffer.concat([Buffer.from(`${mode} ${entry}\0`), Buffer.from(id, 'hex')])
    const put = (b: Buffer) => f.g(['hash-object', '-t', 'tree', '-w', '--literally', '--stdin'], b)
    const tree = name.includes('/') ? put(raw('..', put(raw('outside.txt', blob)), '40000')) : put(raw(name, blob))
    f.g(['update-ref', 'HEAD', f.g(['commit-tree', tree, '-m', 'x'])])
    const got = await f.run(() => { writeFileSync(join(base, 'outside.txt'), `PRIVATE ${n}\n`); f.w('b.txt') })
    assert.ok(!JSON.stringify(got).includes('PRIVATE') && !got.some((c) => c.path.includes('outside')), name)
  }
  const f = folder()
  racy(f)
  f.w('secrets/note.md', 'PRIVATE three\n')
  symlinkSync(join(base, 'away'), join(f.dir, 'docs'), 'junction')
  symlinkSync(join(f.dir, 'secrets'), join(f.dir, 'plain'), 'junction')
  let linked = true
  try { symlinkSync(join(base, 'outside.txt'), join(f.dir, 'link.txt'), 'file') } catch { linked = false } // Windows may not let us
  await f.run(() => f.w('b.txt'))
  const got = await f.run(() => {
    writeFileSync(join(base, 'outside.txt'), 'PRIVATE four\n')
    writeFileSync(join(base, 'away', 'in.txt'), 'PRIVATE five\n')
    f.w('secrets/note.md', 'PRIVATE six\n')
    f.w('c.txt')
  })
  assert.deepEqual(got.map((c) => slash(c.path.slice(f.dir.length + 1))), ['c.txt'], `with a link: ${linked}`)
  const repo = await repoOf([], [], [f.dir], () => false)
  assert.ok(!repo.folders[0].files.some((x) => /^(docs|plain)\//.test(x.path)))
  await assert.rejects(textOf(join(f.dir, 'docs', 'in.txt'), [], [], [f.dir]))
  await assert.rejects(textOf(join(f.dir, 'plain', 'note.md'), [], [], [f.dir]))
})

test('commands that are made to take forever don’t', () => {
  const quick = (what: string, act: () => unknown) => { const t = performance.now(); act(); const ms = performance.now() - t; assert.ok(ms < 3000, `${what}: ${Math.round(ms)} ms`) }
  const x = (s: string, many = 200_000) => s.repeat(Math.floor(many / s.length))
  for (const s of ['cd a;>y;', 'cd a;', "open(a,'w')\n", '<<a ', '<<a\nx\na\n', 'sudo ', '"', '\\"', '(', '\n', '>a ', 'bash -c '])
    for (const start of ['', 'python -c "', "python <<'E'\n"]) quick(start + s, () => writtenBy(start + x(s, 199_000), base))
  quick('for', () => writtenBy(`python <<'E'\na='x'\nopen(a,'w')\n${x('for ')}\nE`, base))
  quick('many names', () => writtenBy(`python <<'E'\n${Array.from({ length: 9000 }, (_, i) => `open(a${i},'w')`).join('\n')}\nE`, base))
  const t = new FileTrace()
  for (const s of ['<<a', '\n', '"\\"', ' &', '<<a\n']) quick(`end ${s}`, () => { t.begin(s, { sessionId: 's', agent: null }, { cwd: '', folders: [] }, 'Bash', { command: 'node x ' + x(s) }); t.end(s) })
  for (const s of ['--a ', '-c ', '-c "-c "', '-C a ']) quick(`git ${s}`, () => GIT_MOVES.test(`git ${x(s, 400)}!`))
})

test('a git that takes too long is ended, and not only its starter', async () => {
  const f = folder()
  let [mode, id] = ['100644', f.g(['hash-object', '-w', '--stdin'], 'x\n')]
  // Ten folders with ten folders each, ten deep: few objects, endless files.
  for (let i = 0; i < 10; i++) {
    id = f.g(['mktree'], Array.from({ length: 10 }, (_, k) => `${mode} ${mode === '40000' ? 'tree' : 'blob'} ${id}\tf${k}\n`).join(''))
    mode = '40000'
  }
  f.g(['update-ref', 'HEAD', f.g(['commit-tree', id, '-m', 'x'])])
  const path = process.env.PATH
  const starter = 'C:\\Program Files\\Git\\cmd'
  if (windows && existsSync(starter)) process.env.PATH = `${starter};${path}`
  const mark = `:(exclude)${n}-${process.pid}`
  assert.equal(await git(f.dir, [], ['diff-index', '--raw', '-z', 'HEAD', '--', '.', mark], undefined, 1500), null)
  process.env.PATH = path
  await sleep(500)
  const left = windows
    ? execFileSync('powershell', ['-NoProfile', '-Command', `@(Get-CimInstance Win32_Process -Filter "Name='git.exe'" | Where-Object { $_.CommandLine.Contains('${mark}') }).Count`], { encoding: 'utf8', windowsHide: true }).trim()
    : execFileSync('sh', ['-c', `ps ax -o args | grep -F '${mark}' | grep -vc grep || true`], { encoding: 'utf8' }).trim()
  assert.equal(left, '0')
})

test('a transcript can’t point anywhere, or fill the memory', async () => {
  const dir = join(base, 'old')
  mkdirSync(join(dir, 'p'), { recursive: true })
  for (const f of ['p/a.txt', 'b.txt', 'p/c.txt']) writeFileSync(join(dir, f), 'x')
  const file = join(dir, 's.jsonl')
  const call = (id: string, path: string) => [
    { type: 'assistant', cwd: '\\\\localhost\\none', message: { content: [{ type: 'tool_use', id, name: 'Write', input: { file_path: path } }, { type: 'tool_use', id: `${id}b`, name: 'Bash', input: { command: 'echo > x.txt' } }] } },
    { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id }, { type: 'tool_result', tool_use_id: `${id}b` }] } }
  ].map((o) => JSON.stringify(o)).join('\n') + '\n'
  writeFileSync(file, call('1', join(dir, 'p', 'a.txt')) + call('2', `${join(dir, 'p')}/../b.txt`) + call('3', '\\\\localhost\\c$\\x') + call('4', 'p/a.txt'))
  const block = Buffer.alloc(8_000_000, 'x')
  for (let i = 0; i < 25; i++) appendFileSync(file, block)
  appendFileSync(file, '\n' + call('5', join(dir, 'p', 'c.txt')))
  let most = 0
  const watch = setInterval(() => { most = Math.max(most, process.memoryUsage().heapUsed) }, 5)
  const before = process.memoryUsage().heapUsed
  const got = await writtenBefore(file, { who: 'm', name: 'Claude' }, () => null)
  clearInterval(watch)
  assert.deepEqual(got.map((m) => m.path).sort(), ['b.txt', 'p/a.txt', 'p/c.txt'].map((f) => join(dir, f)))
  assert.ok(most - before < 150_000_000, `${Math.round((most - before) / 1e6)} MB`)
})

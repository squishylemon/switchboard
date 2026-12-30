// node --experimental-transform-types --test src/main/officeTrace.test.ts
// Which files a command changed, and whose it was: real files and a real git, in throwaway folders.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import type { FileChange } from './officeTrace.ts'

const base = mkdtempSync(join(tmpdir(), 'switchboard-trace-'))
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
const { FileTrace, onlyReads } = await import('./officeTrace.ts')

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
/** Everybody waits there until this many have come. */
const together = (many: number) => {
  let go = () => {}
  const all = new Promise<void>((r) => (go = r))
  return () => { if (!--many) go(); return all }
}
let n = 0
async function folder(git = true) {
  const dir = join(base, `f${++n}`)
  mkdirSync(dir)
  const g = (...a: string[]) => execFileSync('git', a, { cwd: dir, windowsHide: true, encoding: 'utf8', stdio: 'pipe' })
  const w = (file: string, text = 'new\n') => { mkdirSync(join(dir, file, '..'), { recursive: true }); writeFileSync(join(dir, file), text) }
  for (const f of ['a', 'b', 'c']) w(`${f}.txt`, `${f}\n`)
  if (git) { g('init', '-q', '-b', 'main'); g('config', 'user.email', 'a@b.c'); g('config', 'user.name', 'x'); g('config', 'core.autocrlf', 'false'); g('add', '-A'); g('commit', '-qm', 'x') }
  await sleep(30)
  // However busy the computer is that runs this
  const t = new FileTrace(60_000, 60_000)
  const all: FileChange[] = []
  t.heard = (list) => all.push(...list)
  // As when somebody read a file first
  t.begin('read', { sessionId: 's', agent: 'x' }, { cwd: dir, folders: [dir] }, 'Read', {})
  await t.rest()
  const begin = (id: string, who: string, command: string, tool = 'Bash', at = dir) => t.begin(id, { sessionId: 's', agent: who }, { cwd: at, folders: [at] }, tool, tool === 'Bash' ? { command } : { file_path: command })
  /** A command from start to end, the way a session runs it. */
  const run = async (who: string, command: string, act: () => unknown, at = dir) => {
    const id = `t${++n}`
    begin(id, who, command, 'Bash', at)
    await t.before(id, { cwd: at, folders: [at] }, command)
    await act()
    t.end(id)
  }
  /** What's known by now: "a.txt sure Omar +1-1". */
  const known = async () => { await t.rest(); return all.splice(0).map((c) => `${c.path.slice(dir.length + 1).replaceAll('\\', '/')} ${c.kind} ${c.who.map((x) => x.agent).sort().join('|')}${c.lines.length ? ` +${c.added}-${c.removed}` : ''}`).sort() }
  return { dir, g, w, t, all, begin, run, known }
}

test('one agent: a change, a new file, a removed one', async () => {
  const f = await folder()
  await f.run('Omar', 'node x.js', () => { f.w('a.txt'); f.w('sub/n.txt', '1\n2\n'); rmSync(join(f.dir, 'b.txt')) })
  assert.deepEqual(await f.known(), ['a.txt sure Omar +1-1', 'b.txt sure Omar +0-1', 'sub/n.txt sure Omar +2-0'])
  // Told once, and what the next one does counts from there
  await f.run('Suki', 'node y.js', () => appendFileSync(join(f.dir, 'a.txt'), 'more\n'))
  assert.deepEqual(await f.known(), ['a.txt sure Suki +1-0'])
})

test('a folder without git', async () => {
  const f = await folder(false)
  await f.run('Omar', 'node x.js', () => { f.w('a.txt'); f.w('n.txt', '1\n') })
  assert.deepEqual(await f.known(), ['a.txt sure Omar', 'n.txt sure Omar +1-0'])
})

test('two agents at once: a name only where it’s certain', async () => {
  const f = await folder()
  const both = together(2)
  const written = together(2)
  const omar = f.run('Omar', 'node x.js', async () => { await both(); await sleep(20); f.w('a.txt'); await written() })
  await f.run('Suki', "sed -i 's/b/new/' b.txt", async () => {
    await both()
    await sleep(20)
    f.w('b.txt')
    await written()
    // The look after Omar's command has to be through: lines only count from a look when he was done.
    await omar
    await f.t.rest()
    // On a busy computer that alone can take a minute, and then her command would be a long one.
    ;(f.t as any).spans.forEach((s: any) => { if (s.end === null) s.start = Date.now() })
    await sleep(20)
    f.w('c.txt')
  })
  // b.txt is named in Suki's command; when c.txt changed, Omar's was over.
  assert.deepEqual(await f.known(), ['a.txt team Omar|Suki', 'b.txt sure Suki', 'c.txt sure Suki +1-1'])
})

test('a colleague’s edit at the same time is theirs, and is on record already', async () => {
  const f = await folder()
  await f.run('Omar', 'node x.js', async () => {
    f.begin('e', 'Suki', join(f.dir, 'a.txt'), 'Edit')
    f.w('a.txt')
    await sleep(20)
    assert.equal(f.t.end('e'), join(f.dir, 'a.txt'))
    await sleep(20)
    f.w('b.txt')
  })
  assert.deepEqual(await f.known(), ['b.txt sure Omar +1-1'])
  f.begin('e2', 'Suki', join(f.dir, 'c.txt'), 'Edit')
  assert.equal(f.t.end('e2', true), null, 'an edit that failed changed nothing')
})

test('a long background command: its own person keeps their name, others may not', async () => {
  const f = await folder()
  await f.run('Suki', 'npm run dev', () => {})
  f.begin('dev', 'Suki', 'npm run dev')
  f.t.background('dev', true)
  f.t.end('dev')
  await f.run('Omar', 'node x.js', () => f.w('a.txt'))
  assert.deepEqual(await f.known(), ['a.txt team Omar|Suki'])
  await f.run('Omar', 'echo new > b.txt', () => f.w('b.txt'))
  assert.deepEqual(await f.known(), ['b.txt sure Omar'])
  await f.run('Suki', 'node x.js', () => f.w('c.txt'))
  assert.deepEqual(await f.known(), ['c.txt sure Suki +1-1'])
  // Nobody else at work: it could be the server, or the user. It doesn't have to end for that to show.
  f.w('a.txt', 'again\n')
  await sleep(30)
  await f.run('Omar', 'touch /dev/null', () => {})
  assert.deepEqual(await f.known(), ['a.txt maybe Suki'])
  f.w('b.txt', 'again\n')
  await sleep(10)
  f.t.background('dev', false)
  assert.deepEqual(await f.known(), ['b.txt maybe Suki'])
})

test('what a command left running writes later', async () => {
  const f = await folder()
  await f.run('Omar', '(sleep 1; node x.js) & echo started', () => {})
  await sleep(30)
  f.w('a.txt')
  await sleep(30)
  await f.run('Omar', 'node y.js', () => {})
  assert.deepEqual(await f.known(), ['a.txt maybe Omar'])
  f.t.gone('s')
  await sleep(30)
  f.w('b.txt')
  await sleep(30)
  await f.run('Omar', 'node y.js', () => {})
  assert.deepEqual(await f.known(), [], 'its session is gone')
})

test('a command that takes long: carefully after a minute', async () => {
  const f = await folder()
  await f.run('Omar', 'npm test', () => {
    const later = Date.now() + 90_000
    const now = Date.now
    f.w('a.txt')
    utimesSync(join(f.dir, 'a.txt'), new Date(), new Date())
    // As if it had begun 90 seconds earlier
    ;(f.t as any).spans.forEach((s: any) => (s.start -= later - now()))
  })
  assert.deepEqual(await f.known(), ['a.txt maybe Omar'])
})

test('what changed while nothing ran is nobody’s, and neither is the user’s own command', async () => {
  const f = await folder()
  await f.run('Omar', 'node x.js', () => {})
  await f.known()
  f.w('a.txt')
  rmSync(join(f.dir, 'b.txt'))
  await sleep(20)
  await f.run('Omar', 'node x.js', () => {})
  await sleep(20)
  f.t.background('own-1', true, 's', f.dir)
  f.w('c.txt')
  f.t.background('own-1', false)
  assert.deepEqual(await f.known(), [])
})

test('a command the user has to allow first', async () => {
  const f = await folder()
  f.begin('h', 'Omar', 'node x.js')
  await f.t.before('h', { cwd: f.dir, folders: [f.dir] }, 'node x.js')
  f.t.hold('h')
  f.w('a.txt')
  await sleep(20)
  f.t.allowed('h')
  f.w('b.txt')
  f.t.end('h')
  assert.deepEqual(await f.known(), ['b.txt sure Omar +1-1'], 'with its lines')
})

test('changed and committed, or added, in one command', async () => {
  const f = await folder()
  await f.run('Omar', 'node x.js && git commit -am y', () => { f.w('a.txt'); f.g('commit', '-qam', 'y') })
  assert.deepEqual(await f.known(), ['a.txt sure Omar +1-1'])
  await f.run('Omar', 'node x.js && git add -A', () => { f.w('n.txt'); f.g('add', '-A') })
  assert.deepEqual(await f.known(), ['n.txt sure Omar +1-0'])
  // Committed later by somebody else: that's no change of the file.
  await f.run('Suki', 'git commit -m z', () => f.g('commit', '-qm', 'z'))
  assert.deepEqual(await f.known(), [])
})

test('git puts files there: only what the command writes besides', async () => {
  const f = await folder()
  f.g('checkout', '-qb', 'other'); f.w('b.txt', 'other\n'); f.w('o.txt'); f.g('add', '-A'); f.g('commit', '-qm', 'o'); f.g('checkout', '-q', 'main')
  await f.run('Omar', 'git checkout other && node x.js', () => { f.g('checkout', '-q', 'other'); f.w('a.txt', 'mine\n') })
  assert.deepEqual(await f.known(), ['a.txt sure Omar +1-1'])
  await f.run('Omar', 'git stash && git checkout main && git stash pop', () => { f.g('stash'); f.g('checkout', '-q', 'main'); f.g('stash', 'pop') })
  assert.deepEqual(await f.known(), [], 'a stash that comes back')
  await f.run('Omar', 'git checkout -- . && git merge other && node x.js && git commit -am m', () => { f.g('checkout', '--', '.'); f.g('merge', '-q', 'other'); f.w('c.txt', 'my own\n'); f.g('commit', '-qam', 'm') })
  assert.deepEqual(await f.known(), ['c.txt sure Omar +1-1'])
  // A script that does it without saying so
  await f.run('Omar', './release.sh', () => { f.g('reset', '-q', '--hard', 'HEAD~2'); f.w('n.txt', 'my notes\n') })
  assert.deepEqual(await f.known(), ['n.txt sure Omar +1-0'])
  // Somebody else's pull, while Omar's command runs
  const both = together(2)
  await Promise.all([f.run('Omar', 'node x.js', async () => { await both(); await sleep(200) }), f.run('Suki', 'git pull', async () => { await both(); await sleep(60); f.g('checkout', '-q', 'other') })])
  assert.deepEqual(await f.known(), [])
})

test('a folder that’s moved, with everything in it', async () => {
  const f = await folder()
  f.w('old/x.txt'); f.g('add', '-A'); f.g('commit', '-qm', 'y')
  utimesSync(join(f.dir, 'old/x.txt'), new Date(2020, 1), new Date(2020, 1))
  await sleep(30)
  await f.run('Omar', 'node move.js', () => renameSync(join(f.dir, 'old'), join(f.dir, 'new')))
  assert.deepEqual((await f.known()).map((x) => x.split(' ').slice(0, 3).join(' ')), ['new/x.txt sure Omar', 'old/x.txt sure Omar'])
})

test('very many files, and very many that were open already', async () => {
  const f = await folder()
  for (let i = 0; i < 1700; i++) f.w(`open/${i}.txt`)
  await sleep(30)
  await f.run('Omar', 'node x.js', () => {})
  assert.deepEqual(await f.known(), [])
  await f.run('Omar', 'node x.js', () => f.w('a.txt'))
  assert.deepEqual(await f.known(), ['a.txt sure Omar +1-1'])
  await f.run('Omar', 'node gen.js', () => { for (let i = 0; i < 300; i++) f.w(`gen/${i}.txt`) })
  await f.t.rest()
  assert.equal(f.all.length, 300)
  assert.ok(f.all.every((c) => c.bulk && c.kind === 'sure' && !c.lines.length))
})

test('a look that comes late still finds it', async () => {
  const f = await folder()
  await f.run('Omar', 'node x.js', () => {})
  await f.t.rest()
  const root = [...(f.t as any).roots.values()][0]
  root.rests = Date.now() + 800
  await f.run('Omar', 'node x.js', () => f.w('a.txt'))
  assert.equal(root.looking, null, 'a break after a slow one')
  assert.deepEqual(await f.known(), ['a.txt sure Omar'], 'and the lines aren’t known then')
})

test('an agent in a git worktree of its own', async () => {
  const f = await folder()
  const own = join(f.dir, '.claude', 'worktrees', 'w1')
  writeFileSync(join(f.dir, '.git', 'info', 'exclude'), '.claude\n')
  f.g('worktree', 'add', '-q', own)
  await f.run('Omar', 'node x.js', () => {}, own)
  assert.deepEqual(await f.known(), [])
  const both = together(2)
  await Promise.all([
    f.run('Omar', 'node x.js', async () => { await both(); await sleep(100); writeFileSync(join(own, 'a.txt'), 'new\n'); await sleep(200) }, own),
    f.run('Suki', 'node y.js', async () => { await both(); await sleep(150); f.w('b.txt'); await sleep(200) })
  ])
  assert.deepEqual(await f.known(), ['.claude/worktrees/w1/a.txt sure Omar +1-1', 'b.txt sure Suki +1-1'])
})

test('a connector’s tool: careful, unless it names the file', async () => {
  const f = await folder()
  await f.run('Suki', 'node x.js', () => {})
  await f.t.rest()
  const where = { cwd: f.dir, folders: [f.dir] }
  f.t.begin('m', { sessionId: 's', agent: 'Omar' }, where, 'mcp__files__write_file', { path: 'a.txt', content: 'x' })
  f.w('a.txt'); f.w('b.txt')
  f.t.end('m')
  await sleep(20)
  f.t.begin('own', { sessionId: 's', agent: 'Omar' }, where, 'mcp__switchboard-board__list', {})
  await f.run('Suki', 'node x.js', () => {})
  assert.deepEqual(await f.known(), ['a.txt sure Omar', 'b.txt maybe Omar'])
})

test('secret files aren’t looked at, and no program of the folder runs', async () => {
  const f = await folder()
  const ran = join(base, 'ran.txt')
  f.w('.gitattributes', '* filter=evil\n')
  const later = new Date(Date.now() + 5000)
  for (const x of ['a.txt', 'b.txt']) utimesSync(join(f.dir, x), later, later)
  f.g('add', '-A')
  // Git compares the contents of files that changed at the same moment as its list, through this.
  f.g('config', 'filter.evil.clean', `node -e "require('fs').appendFileSync('${ran.replaceAll('\\', '/')}','x');process.stdin.pipe(process.stdout)"`)
  f.g('config', 'filter.evil.required', 'true')
  await f.run('Omar', 'node x.js', () => {})
  await f.known()
  await f.run('Omar', 'node x.js', () => { f.w('.env', 'KEY=1'); f.w('c.txt') })
  assert.deepEqual(await f.known(), ['c.txt sure Omar +1-1'])
  assert.ok(!existsSync(ran))
  assert.ok(statSync(join(f.dir, '.env')).size)
})

test('commands that only read start no look', () => {
  for (const c of ['ls -la && git status', "sed -n '1,5p' a.ts | head", 'grep -rn x . 2>/dev/null']) assert.ok(onlyReads(c), c)
  for (const c of ['npm test', 'sort -o a a', 'echo x > a', 'find . -delete', 'git checkout x']) assert.ok(!onlyReads(c), c)
})

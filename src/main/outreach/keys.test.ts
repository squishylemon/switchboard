// node --test src/main/outreach/keys.test.ts
// Keys of services, in a folder of its own. Requests go to a server in this process and nowhere else.
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { registerHooks, stripTypeScriptTypes } from 'node:module'
import type { AddressInfo } from 'node:net'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { fileURLToPath } from 'node:url'

const ELECTRON = `
export const safeStorage = { isAsyncEncryptionAvailable: async () => true, getSelectedStorageBackend: () => 'test', encryptStringAsync: async (s) => Buffer.from(s), decryptStringAsync: async (b) => ({ result: b.toString() }) }
const none = new Proxy(function () {}, { get: (_, k) => (k === 'getPath' ? () => process.env.TEMP ?? '/tmp' : k === 'then' ? undefined : none), apply: () => none, construct: () => none })
export const app = none, shell = none, clipboard = none, nativeImage = none, BrowserWindow = none, session = none, net = none, dialog = none, desktopCapturer = none, screen = none, protocol = none, ipcMain = none, Notification = none, Menu = none
export default none
`
registerHooks({
  resolve(name, context, next) {
    if (name === 'electron') return { url: 'test:electron', format: 'module', shortCircuit: true }
    if (/^\.{1,2}\//.test(name) && context.parentURL) for (const end of ['.ts', '/index.ts']) {
      const at = new URL(name + end, context.parentURL)
      if (existsSync(fileURLToPath(at))) return next(at.href, context)
    }
    return next(name, context)
  },
  load(url, context, next) {
    if (url === 'test:electron') return { format: 'module', source: ELECTRON, shortCircuit: true }
    if (!url.startsWith('file:') || !url.endsWith('.ts') || url.includes('/node_modules/')) return next(url, context)
    // What Vite does when it builds.
    let source = readFileSync(new URL(url), 'utf8')
    const all = /import\.meta\.glob(?:<[^(]*>)?\(\s*\[?\s*'([^']+)'[^)]*\)/.exec(source)
    if (all) {
      const dir = all[1].replace(/\/\*\.ts$/, '')
      const names = readdirSync(new URL(`${dir}/`, url)).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts') && f !== 'index.ts')
      source = names.map((f, i) => `import c${i} from '${dir}/${f}'\n`).join('') + source.replace(all[0], `({${names.map((f, i) => `'${dir}/${f}': c${i}`).join(', ')}})`)
    }
    return { format: 'module', source: stripTypeScriptTypes(source, { mode: 'transform' }), shortCircuit: true }
  }
})
Object.assign(globalThis, { __LITE__: false })
const { ProjectOutreach } = await import('./project.ts')
const { forget } = await import('./vault.ts')

const KEY = 'planted-key-0123456789abcdef'
const dir = mkdtempSync(join(tmpdir(), 'sb-keys-'))
/** Holds the next answer to a path back until it's let go. */
let hold: { path: string; asked: () => void; go: Promise<void> } | null = null
const accounts = [{ id: 'a1', platform: 'bluesky', displayName: 'Lamps', isActive: true, platformUserId: 'u1' }, { id: 'a2', platform: 'bluesky', displayName: 'Other', isActive: true, platformUserId: 'u2' }]
const server = createServer(async (req, res) => {
  const path = (req.url ?? '').split('?')[0]
  if (hold && path.endsWith(hold.path)) {
    const h = hold
    hold = null
    h.asked()
    await h.go
  }
  const one = accounts.find((a) => path.endsWith(`/accounts/${a.id}`))
  res.setHeader('content-type', 'application/json')
  res.end(JSON.stringify(path.endsWith('/auth/verify') ? { user: { name: 'Mia' } } : path.endsWith('/accounts') ? { data: accounts } : one ?? { data: [] }))
})
await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
const port = (server.address() as AddressInfo).port
after(() => { server.close(); server.closeAllConnections(); rmSync(dir, { recursive: true, force: true }) })

/** Until somebody asks for this path; `go` lets the answer out. */
function held(path: string): { asked: Promise<void>; go: () => void } {
  let go = () => {}, asked = () => {}
  const at = new Promise<void>((done) => (asked = done))
  hold = { path, asked, go: new Promise<void>((done) => (go = done)) }
  return { asked: at, go }
}
let n = 0
function project() {
  const file = join(dir, `p${++n}.bin`), said: string[] = []
  const o = new ProjectOutreach(`p${n}`, {
    project: () => ({ name: 'Lamps', folders: [dir] }), file, videos: dir, open: () => {}, copy: () => {}, emit: (s) => said.push(JSON.stringify(s)), log: (_l, t) => said.push(t), stopped: () => false,
    to: (u) => { const x = new URL(u); return `http://127.0.0.1:${port}${x.pathname}${x.search}` }
  })
  return { o, file, said, text: () => (existsSync(file) ? readFileSync(file, 'utf8') : '') }
}
const quiet = () => new Promise((done) => setTimeout(done, 200))

test('a service that was removed while its key was checked stays removed', async () => {
  const { o, text, said } = project()
  const h = held('/auth/verify')
  const first = o.connectService('zernio', KEY).catch(() => {})
  await h.asked
  await o.disconnectService('zernio')
  h.go()
  await first
  await quiet()
  assert.ok(!text().includes(KEY))
  assert.deepEqual((await o.state()).services, [])
  await o.connectService('zernio', KEY)
  await quiet()
  assert.ok(text().includes(KEY), 'and it can be connected again')
  await o.useAccounts('zernio', ['a1'])
  await o.disconnectService('zernio')
  await quiet()
  assert.ok(!text().includes(KEY))
  assert.ok(!said.join('\n').includes(KEY), 'neither the page nor the log gets it')
})

test('one connection for each platform, also when it’s chosen twice at once', async () => {
  const { o } = project()
  await o.connectService('zernio', KEY)
  await Promise.allSettled([o.useAccounts('zernio', ['a1']), o.useAccounts('zernio', ['a2'])])
  assert.equal((await o.state()).connections.length, 1)
})

test('nothing of a removed project comes back', async () => {
  const { o, file } = project()
  await o.connectService('zernio', KEY)
  await quiet()
  const h = held('/accounts/a1')
  const late = o.useAccounts('zernio', ['a1']).catch(() => {})
  await h.asked
  await o.close()
  writeFileSync(`${file}.tmp`, KEY)
  writeFileSync(`${file}.broken-1`, KEY)
  writeFileSync(join(dir, 'p33.bin.broken-1'), 'another project')
  forget(file)
  h.go()
  await late
  await o.aiNote('bluesky', true).catch(() => {})
  await o.setMode('marketing', 'picked').catch(() => {})
  await quiet()
  assert.deepEqual(readdirSync(dir).filter((f) => f.startsWith(file.split(/[\\/]/).pop()!)), [])
  assert.ok(existsSync(join(dir, 'p33.bin.broken-1')))
})

test('what goes out by itself says nothing private, and nothing about a weakness', async () => {
  const { o } = project()
  await o.connectService('zernio', KEY)
  await o.useAccounts('zernio', ['a1'])
  await o.setMode('marketing', 'auto', ['bluesky'], (await o.offer('marketing', ['bluesky'])).stamp)
  const write = (body: string) => o.propose('Hugo', { role: 'marketing', channel: 'bluesky', kind: 'post', title: null, body, answers: null, options: {}, files: [] })
  const good = await write('The lamps in the shop glow at night now.')
  assert.deepEqual([good.status, good.why], ['goes out', null])
  for (const t of ['We closed a hole where anybody could read other people’s orders.', 'Fixed an XSS in the search box of the shop.', `Saves now land in ${homedir().split(/[\\/]/).slice(-2).join('\\')} on every computer.`, 'The password for the beta is Lamplight2026 for all of you.', 'Write to mia [at] lamps [dot] example about the garden.']) {
    const r = await write(t)
    assert.equal(r.status, 'waits for the user', t)
  }
})

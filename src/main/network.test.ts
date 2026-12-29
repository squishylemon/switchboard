// node --test src/main/network.test.ts
// The rules for the network and the proxy, with servers of our own on this computer only.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, request } from 'node:http'
import { connect, createServer as createNet, type AddressInfo, type Server } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { isHere, isHome, onList, ruleFor, toSite, type NetLevel, type NetworkState } from '../shared/network.ts'
import { against, Network, remotesIn } from './network.ts'
import { bareEnv, proxyVars, upstreamOf, WayOut, without } from './netProxy.ts'

const dir = mkdtempSync(join(tmpdir(), 'sb-net-'))
const ends: (() => void)[] = []
after(() => { for (const e of ends) e(); rmSync(dir, { recursive: true, force: true }) })
const listen = async (s: Server | ReturnType<typeof createServer>): Promise<number> => {
  await new Promise<void>((r) => s.listen(0, '127.0.0.1', r))
  ends.push(() => s.close())
  return (s.address() as AddressInfo).port
}
const S = [{ host: 'github.com', below: true }, { host: 'example.org', below: false }]

test('sites', () => {
  assert.deepEqual(toSite('https://me:pw@GitHub.com:443/a?b#c'), { host: 'github.com', below: false })
  assert.deepEqual(toSite('*.github.com'), { host: 'github.com', below: true })
  assert.deepEqual(toSite({ host: 'münchen.de', below: true }), { host: 'xn--mnchen-3ya.de', below: true })
  assert.deepEqual(toSite({ host: '10.0.0.1', below: true }), { host: '10.0.0.1', below: false })
  assert.deepEqual(toSite('nas'), { host: 'nas', below: false })
  for (const x of ['', ' ', 'a b', '*', '*.com', { host: 'com', below: true }, null, 5, '*.*.com', 'a..b', 'x'.repeat(3000)]) assert.equal(toSite(x), null, String(x))
  for (const [h, yes] of [['github.com', true], ['api.github.com', true], ['notgithub.com', false], ['github.com.evil.test', false], ['example.org', true], ['a.example.org', false]] as const) assert.equal(onList(h, S), yes, h)
  for (const h of ['localhost', '127.0.0.1', '127.9.9.9', '[::1]', 'a.localhost', '0.0.0.0']) assert.ok(isHere(h), h)
  for (const h of ['127.0.0.1.evil.test', 'localhost.evil.test', '10.0.0.1', '1127.0.0.1']) assert.ok(!isHere(h), h)
  assert.deepEqual([ruleFor('sites', 'all'), ruleFor('sites', 'none'), ruleFor('all', 'sites'), ruleFor('none', undefined)], ['sites', 'none', 'sites', 'none'])
})

test('what a tool call goes against', () => {
  const repo = join(dir, 'repo')
  mkdirSync(join(repo, '.git'), { recursive: true })
  mkdirSync(join(repo, 'deep'))
  writeFileSync(join(repo, '.git', 'config'), '[core]\n\tx = 1\n[remote "origin"]\n\turl = git@github.com:a/b.git\n\tfetch = +refs/*\n[remote "other"]\n\turl = ssh://git@evil.test/a.git\n[remote "web"]\n\turl = https://evil.test/a.git\n[remote "disk"]\n\turl = C:\\repos\\a\n')
  assert.deepEqual(remotesIn(join(repo, 'deep'), 'other'), [{ host: 'evil.test', ssh: true }])
  assert.deepEqual(remotesIn(repo, 'disk'), [])
  const no = (level: NetLevel, tool: string, input: any, behind = true) => against(level, S, tool, input, repo, behind)
  const sh = (command: string, level: NetLevel = 'sites', behind = true) => no(level, 'Bash', { command }, behind)
  // Under "Everything" nothing is looked at.
  for (const t of ['WebFetch', 'WebSearch', 'mcp__x__y']) assert.equal(no('all', t, { url: 'http://evil.test' }), null)
  for (const level of ['sites', 'none'] as const) {
    for (const [t, i] of [['WebFetch', { url: 'https://evil.test/a' }], ['WebFetch', {}], ['WebSearch', { query: 'abc' }], ['mcp__x__y', {}], ['PowerShell', { command: 'iwr https://evil.test' }], ['Monitor', { command: 'curl https://evil.test' }]] as const) assert.ok(no(level, t, i), `${level} ${t}`)
    for (const c of ['curl https://evil.test/a', 'cd x && wget evil.test', 'curl https://github.com https://evil.test', 'git push other', 'ssh evil.test', 'bash -c "curl https://evil.test"', `${'curl http://github.com; '.repeat(12)}curl https://evil.test`]) assert.ok(sh(c, level), `${level} ${c}`)
    for (const c of ['npm test', 'curl http://localhost:3000/a', 'curl http://127.0.0.1:5173', 'git status', 'git push disk', 'ls']) assert.equal(sh(c, level), null, `${level} ${c}`)
    assert.equal(no(level, 'Read', { file_path: 'https://evil.test' }), null)
  }
  for (const c of ['curl https://api.github.com/a', 'git push', 'git fetch origin', 'npm install', 'git push web']) assert.equal(sh(c), null, c)
  assert.equal(no('sites', 'WebFetch', { url: 'https://github.com/a' }), null)
  for (const c of ['curl https://github.com', 'git push', 'npm install', 'gh pr list']) assert.ok(sh(c, 'none'), c)
  // Without the proxy behind it, for one person: what can't be told is a no, with a site to put on the list.
  assert.equal(sh('npm install', 'sites', false)?.host, 'registry.npmjs.org')
  assert.equal(sh('git push web', 'sites', false)?.host, 'evil.test')
  assert.equal(sh('git push', 'sites', false), null)
  // Our own tools: looking is fine, publishing isn't.
  assert.ok(no('none', 'mcp__switchboard-outreach__draft_all', {}))
  assert.equal(no('none', 'mcp__switchboard-outreach__messages', {}), null)
  assert.equal(no('sites', 'mcp__switchboard-outreach__draft', {}), null)
})

/** One request through the proxy. */
const through = (url: string, to: string, more: { key?: string | null; headers?: Record<string, string> } = {}): Promise<{ status: number; body: string }> => new Promise((done, fail) => {
  const p = new URL(url)
  const auth: Record<string, string> = more.key === null ? {} : { 'proxy-authorization': `Basic ${Buffer.from(`${p.username}:${more.key ?? p.password}`).toString('base64')}` }
  const r = request({ host: p.hostname, port: p.port, path: to, headers: { host: 'other.test', ...auth, ...more.headers }, agent: false }, (res) => { let body = ''; res.on('data', (d) => (body += d)).on('end', () => done({ status: res.statusCode!, body })) })
  r.on('error', fail).end()
})
const tunnel = (url: string, to: string, key?: string): Promise<{ status: number; socket: import('node:net').Socket }> => new Promise((done, fail) => {
  const p = new URL(url)
  const s = connect(Number(p.port), '127.0.0.1', () => s.write(`CONNECT ${to} HTTP/1.1\r\nHost: ${to}\r\nProxy-Authorization: Basic ${Buffer.from(`${p.username}:${key ?? p.password}`).toString('base64')}\r\n\r\n`))
  s.once('data', (d) => done({ status: Number(String(d).split(' ')[1]), socket: s })).once('error', fail)
})

test('the proxy', async () => {
  const seen: { host?: string; auth?: string }[] = []
  const web = await listen(createServer((q, r) => { seen.push({ host: q.headers.host, auth: q.headers['proxy-authorization'] }); r.end(`web ${q.url}`) }))
  const echo = await listen(createNet((s) => { s.on('error', () => {}); s.pipe(s) }))
  // The user's own proxy, so that names that don't exist lead somewhere.
  const asked: string[] = []
  const theirs = createServer((q, r) => { asked.push(`${q.url} ${q.headers['proxy-authorization'] ?? ''}`); r.end('theirs') })
  theirs.on('connect', (q, s) => { asked.push(q.url!); const t = connect(echo, '127.0.0.1', () => { s.write('HTTP/1.1 200 OK\r\n\r\n'); t.pipe(s); s.pipe(t) }); t.on('error', () => {}); s.on('error', () => {}) })
  const up = { url: `http://me:pw@127.0.0.1:${await listen(theirs)}`, except: 'direct.test' }
  let allowed = ['good.test', 'localhost']
  const troubles: (string | null)[] = []
  const w = new WayOut({ refuses: (_s, h) => (allowed.includes(h) ? null : `no ${h}`), trouble: (t) => troubles.push(t) })
  ends.push(() => w.stop())
  assert.throws(() => w.open('s', null))
  await Promise.all([w.start(), w.start()])
  const { url, key } = w.open('s', up)
  assert.equal(new URL(url).hostname, '127.0.0.1')

  // Nobody else gets in: not without a key, with a wrong one, or as a web page that just asks.
  for (const k of [null, 'x', '']) assert.equal((await through(url, 'http://good.test/', { key: k })).status, 407)
  assert.equal((await tunnel(url, 'good.test:443', 'x')).status, 407)
  assert.equal((await through(url, '/', { headers: { origin: 'https://evil.test' } })).status, 400)

  assert.deepEqual(await through(url, 'http://good.test/a'), { status: 200, body: 'theirs' })
  assert.equal(asked[0], `http://good.test/a Basic ${Buffer.from('me:pw').toString('base64')}`)
  assert.deepEqual(await through(url, 'http://evil.test/a'), { status: 403, body: 'no evil.test' })
  assert.equal((await through(url, 'http://good.test.evil.test/')).status, 403)
  // This computer goes direct, with the right name and without our key.
  assert.deepEqual(await through(url, `http://localhost:${web}/x?y=1`), { status: 200, body: 'web /x?y=1' })
  assert.deepEqual(seen, [{ host: `localhost:${web}`, auth: undefined }])
  assert.equal((await through(url, 'https://good.test/')).status, 400)

  for (const [to, status] of [['evil.test:443', 403], ['good.test:0', 400], ['good.test', 400], ['a@evil.test:443', 403]] as const) assert.equal((await tunnel(url, to)).status, status, to)
  const t = await tunnel(url, 'good.test:443')
  assert.equal(t.status, 200)
  t.socket.write('hello')
  assert.equal(String(await new Promise((r) => t.socket.once('data', r))), 'hello')
  // A stricter rule cuts what's open; and a key ends with its process.
  allowed = ['localhost']
  const cut = new Promise((r) => t.socket.once('close', r))
  w.recheck()
  await cut
  assert.equal((await tunnel(url, `localhost:${echo}`)).status, 200)
  assert.equal((await tunnel(url, 'localhost:1')).status, 502)
  w.close(key)
  assert.equal((await through(url, `http://localhost:${web}/`)).status, 407)
  w.stop()
  await assert.rejects(through(url, `http://localhost:${web}/`))
  await assert.rejects(w.start())
  assert.deepEqual(troubles, [null])
})

test('servers that answer oddly', async () => {
  const w = new WayOut({ refuses: () => null, trouble: () => {} })
  ends.push(() => w.stop())
  await w.start()
  const { url } = w.open('s', null)
  assert.equal(w.serves(url), true)
  // The first would throw in Switchboard itself, the second leave the program waiting for good.
  for (const line of ['050 Odd\r\ncontent-length: 0', '101 Other\r\nupgrade: x\r\nconnection: upgrade']) {
    const web = await listen(createNet((s) => { s.on('error', () => {}); s.once('data', () => s.write(`HTTP/1.1 ${line}\r\n\r\n`)) }))
    assert.equal((await through(url, `http://localhost:${web}/`)).status, 502, line)
  }
  w.stop()
  assert.equal(w.serves(url), false)
})

test('variables', () => {
  const env = { Https_Proxy: 'http://corp:1', no_proxy: '*', npm_config_proxy: 'x', PATH: 'p', GIT_CONFIG_COUNT: '1' }
  assert.deepEqual(bareEnv(env), { PATH: 'p', GIT_CONFIG_COUNT: '1' })
  const v = proxyVars('http://a', env)
  assert.deepEqual([v.HTTPS_PROXY, v.GIT_CONFIG_COUNT, v.GIT_CONFIG_KEY_1, v.GIT_CONFIG_VALUE_1], ['http://a', '2', 'http.proxy', 'http://a'])
  assert.deepEqual(upstreamOf(env, {}), { url: 'http://corp:1/', except: '*' })
  assert.equal(upstreamOf(env, { HTTPS_PROXY: 'other:8080' })?.url, 'http://other:8080/')
  assert.equal(upstreamOf({}, {}), null)
  assert.throws(() => upstreamOf({ HTTPS_PROXY: 'socks5://x:1' }, {}))
  assert.throws(() => upstreamOf({ HTTPS_PROXY: 'http://%zz:a@x:1' }, {}))
  assert.deepEqual([without('a.test, .b.test', 'x.a.test', '1'), without('*.b.test', 'x.b.test', '1'), without('a.test:80', 'a.test', '443'), without('a.test', 'xa.test', '1'), without('', 'a', '1')], [true, true, false, false, false])
})

test('rules, kept and applied', async () => {
  const home = join(dir, 'data')
  mkdirSync(home)
  const told: NetworkState[] = [], warned: string[] = []
  const host = { studioOf: (s: string) => (s.startsWith('s') ? 'main' : null), whoIs: (_s: string, i: any) => (i.agent_id === 'broken' ? (() => { throw new Error('x') })() : i.agent_id === 'unknown' ? null : i.agent_id ?? 'manager'), known: () => ['a.test', 'GitHub.com:443', 'localhost:3000'], running: () => ['s1', 's9', 'other'], changed: (s: NetworkState) => void told.push(s), warn: (t: string) => void warned.push(t) }
  const make = () => { const n = new Network(home, host); ends.push(() => n.stop()); return n }
  let n = make()
  const fetching = (agent_id?: string, url = 'https://evil.test/a?key=secret') => ({ tool_name: 'WebFetch', tool_input: { url }, cwd: dir, ...(agent_id ? { agent_id } : {}) })
  // "Everything": nothing at all happens to a session, and nothing is written.
  assert.equal(n.needs('s1'), false)
  assert.equal(n.begin('s1', {}), null)
  assert.equal(n.refuse('s1', fetching()), null)
  await n.ready('s1')
  assert.deepEqual([existsSync(join(home, 'network.json')), existsSync(join(home, 'network')), (n as any).wayOut.listening], [false, false, false])

  let s = await n.set('main', { level: 'sites', sites: ['https://github.com/x', { host: 'example.org', below: true }], people: { w1: 'none', w2: 'all' } })
  assert.deepEqual([s.level, s.sites, s.partly, s.known], ['sites', [{ host: 'example.org', below: true }, { host: 'github.com', below: false }], ['s1', 's9'], ['a.test']])
  assert.match(n.refuse('s1', fetching())!, /“Only allowed sites”.*evil\.test/)
  assert.equal(n.refuse('s1', fetching(undefined, 'https://github.com')), null)
  assert.match(n.refuse('s1', fetching('w1', 'https://github.com'))!, /“No internet”/)
  // Nobody gets more than the studio, and somebody unknown gets the least.
  assert.ok(n.refuse('s1', fetching('w2')))
  assert.ok(n.refuse('s1', fetching('unknown', 'https://github.com')))
  assert.ok(n.refuse('s1', { ...fetching('broken'), tool_name: 'Read' }))
  assert.equal(n.refuse('other', fetching()), null)
  n.refuse('s1', fetching())
  s = n.state('main')
  assert.deepEqual([s.refused[0].who, s.refused[0].host, s.refused[0].times, s.refused[0].level], ['manager', 'evil.test', 2, 'sites'])
  assert.ok(!JSON.stringify(s).includes('secret'))

  const run = n.begin('s1', { CLAUDE_CONFIG_DIR: home, PATH: 'p', HTTPS_PROXY: 'http://127.0.0.1:9' })!
  assert.deepEqual([run.env.PATH, run.env.HTTPS_PROXY, n.state('main').partly], ['p', run.vars.HTTPS_PROXY, ['s9']])
  assert.equal(n.begin('other', {}), null)
  assert.equal((await through(run.vars.HTTPS_PROXY, 'http://evil.test/')).status, 403)
  assert.equal((await through(run.vars.HTTPS_PROXY, 'http://api.anthropic.com/')).status, 502)
  assert.equal((await through(run.vars.HTTPS_PROXY, 'http://statsig.anthropic.com/')).status, 403)
  assert.deepEqual(n.state('main').refused.map((r) => [r.who, r.host]).slice(0, 2), [[null, 'evil.test'], ['manager', 'evil.test']])
  // The way out breaks: it comes back at the same place, and until then nothing gets through.
  const server = (n as any).wayOut.server
  server.close(); server.closeAllConnections()
  await new Promise((r) => setTimeout(r, 300))
  assert.equal((await through(run.vars.HTTPS_PROXY, 'http://evil.test/')).status, 403)
  assert.equal(n.state('main').trouble, null)
  run.over()
  assert.equal((await through(run.vars.HTTPS_PROXY, 'http://evil.test/')).status, 407)

  for (const bad of [{ level: 'x' }, { sites: ['*'] }, { sites: 'a' }, { people: { '../x': 'none' } }, { people: { w1: 'x' } }, null]) await assert.rejects(n.set('main', bad as any))
  n.stop()
  // After a restart it's all there.
  n = make()
  assert.deepEqual([n.state('main').level, n.state('main').people], ['sites', { w1: 'none', w2: 'all' }])
  await n.set('main', { people: { w1: null } })
  assert.deepEqual(n.state('main').people, { w2: 'all' })
  // It can't start: a clear error, and no process without its rule.
  n.stop()
  await assert.rejects(n.ready('s1'), /network rule can’t be applied/)
  assert.throws(() => n.begin('s1', {}), /network rule can’t be applied/)
  // A file nobody can read isn't "Everything".
  for (const broken of ['{', '{"version":1,"others":"all","studios":{"main":{"level":"maybe","sites":[],"people":{}}}}', '[]']) {
    writeFileSync(join(home, 'network.json'), broken)
    n = make()
    assert.equal(n.state('main').level, 'none')
    assert.ok(n.refuse('s1', fetching()))
    n.stop()
  }
  n = make()
  await n.set('main', { level: 'all' })
  assert.equal(JSON.parse(readFileSync(join(home, 'network.json'), 'utf8')).others, 'none')
  assert.equal(n.needs('s1'), false)
  assert.ok(warned.length >= 4 && told.length > 0)
})

test('things at home', async () => {
  for (const h of ['192.168.1.20', '10.0.0.1', '172.31.0.9', 'nas', 'printer.local', 'a.b.home.arpa', '[fd12:3456::1]']) assert.equal(isHome(h), true, h)
  for (const h of ['8.8.8.8', '172.32.0.1', '169.254.169.254', '192.168.1.20.nip.io', 'fritz.box', 'local.com', 'localhost', '127.0.0.1', '[2001:db8::1]', '10.evil.com']) assert.equal(isHome(h), false, h)
  // Where a cloud computer keeps its keys.
  for (const h of ['metadata', 'metadata.google.internal', 'instance-data', 'instance-data.ec2.internal', '[fd00:ec2::254]', '[fd20:ce::254]']) assert.equal(isHome(h), false, h)
  const ask = (level: NetLevel, home: boolean, cmd: string) => against(level, [], 'Bash', { command: cmd }, tmpdir(), true, home)
  assert.equal(ask('sites', false, 'curl http://192.168.1.20/')?.host, '192.168.1.20')
  assert.equal(ask('sites', true, 'curl http://192.168.1.20/'), null)
  // A number written in another way is still the same address, and a site isn't at home because of its name.
  assert.equal(ask('sites', true, 'curl http://3232235796/'), null)
  assert.equal(ask('sites', true, 'curl http://192.168.1.20.nip.io/')?.host, '192.168.1.20.nip.io')
  assert.equal(ask('none', true, 'curl http://192.168.1.20/')?.host, '192.168.1.20')
  const dir = mkdtempSync(join(tmpdir(), 'home-'))
  const make = () => new Network(dir, { studioOf: () => 'o', whoIs: () => null, known: () => ['nas:80', 'x.com'], running: () => [], changed: () => {}, warn: () => {} })
  const n = make()
  try {
    assert.deepEqual([n.state('o').home, n.state('o').known], [false, ['nas', 'x.com']])
    await n.set('o', { level: 'sites', home: true })
    assert.deepEqual([n.state('o').home, n.state('o').known, (n as any).outside('s', 'nas'), typeof (n as any).outside('s', 'x.com')], [true, ['x.com'], null, 'string'])
    const again = make()
    assert.equal(again.state('o').home, true)
    await again.set('o', { sites: ['a.com'] })
    assert.equal(again.state('o').home, true)
    again.stop()
  } finally {
    n.stop()
    rmSync(dir, { recursive: true, force: true })
  }
})

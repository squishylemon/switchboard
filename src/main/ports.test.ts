// node --test src/main/ports.test.ts
// Made-up texts for each system, and at the end this computer's own list (only read) with a server of its own.
import assert from 'node:assert/strict'
import { execFile, spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { test } from 'node:test'
import { portWords } from '../shared/ports.ts'
import { Family, Ports, familyOf, readLsof, readMacFirewall, readMacNetstat, readNetstat, readProcNet, readPs, readRule, readSs, readWindows, splitAddress, verdict, type Firewall, type Proc, type Run } from './ports.ts'

const rule = (s: string) => readRule(`v2.33|Action=Allow|Active=TRUE|Dir=In|${s}|Name=x|`)!
const wall = (rules: string[], more: Partial<Firewall['profiles'][number]> = {}): Firewall => ({ profiles: [{ kind: 'private', on: true, allowsUnlisted: false, blocksAll: false, ...more }], rules: rules.map(rule) })
const node = { port: 3000, addresses: ['0.0.0.0'], pid: 50, name: 'node', path: 'C:\\Program Files\\nodejs\\node.exe', services: [] as string[] }
const APP = 'App=C:\\Program Files\\nodejs\\node.exe'

test('addresses', () => {
  assert.deepEqual(splitAddress('[fe80::1%12]:80'), { address: 'fe80::1', port: 80 })
  assert.deepEqual(splitAddress('*.8080'), { address: '*', port: 8080 })
  assert.deepEqual(splitAddress('127.0.0.1.631'), { address: '127.0.0.1', port: 631 })
  assert.deepEqual(splitAddress('[::ffff:127.0.0.1]:9'), { address: '127.0.0.1', port: 9 })
  for (const x of ['*:*', '0.0.0.0:0', '1.2.3.4:99999', 'x']) assert.equal(splitAddress(x), null)
})

test('netstat in any language, without connections and UDP', () => {
  const out = '  TCP    0.0.0.0:135            0.0.0.0:0              ABHÖREN         1234\r\n  TCP    [::1]:3000             [::]:0                 À L’ÉCOUTE      9\r\n  TCP    10.0.0.2:5000          1.2.3.4:443            HERGESTELLT     77\r\n  UDP    0.0.0.0:5353           *:*                                    5\r\n'
  assert.deepEqual(readNetstat(out).map((l) => [l.address, l.port, l.pids[0]]), [['0.0.0.0', 135, 1234], ['::1', 3000, 9]])
})

test('macOS and Linux lists', () => {
  assert.deepEqual(readLsof('p50\ncnode\nf20\nn*:3000\nf21\nn[::1]:3001\np60\ncpostgres\nn127.0.0.1:5432\n').map((l) => [l.pids[0], l.program, l.address, l.port]), [[50, 'node', '*', 3000], [50, 'node', '::1', 3001], [60, 'postgres', '127.0.0.1', 5432]])
  assert.deepEqual(readMacNetstat('tcp4       0      0  127.0.0.1.631          *.*                    LISTEN\ntcp46      0      0  *.3000                 *.*                    LISTEN\ntcp4       0      0  10.0.0.2.5000          1.2.3.4.443            ESTABLISHED\n').map((l) => [l.address, l.port]), [['127.0.0.1', 631], ['*', 3000]])
  assert.deepEqual(readSs('LISTEN 0      511          *:3000       *:*    users:(("node",pid=50,fd=20),("node",pid=51,fd=20))\nLISTEN 0 4096 127.0.0.53%lo:53 0.0.0.0:*\n').map((l) => [l.address, l.port, l.pids, l.program]), [['*', 3000, [50, 51], 'node'], ['127.0.0.53', 53, [], null]])
  const row = (a: string, st: string) => `   0: ${a} 00000000:0000 ${st} 00000000:00000000 00:00000000 00000000  1000        0 1 1\n`
  assert.deepEqual(readProcNet(row('0100007F:0BB8', '0A') + row('0100007F:0BB9', '01') + row('00000000000000000000000001000000:0016', '0A') + row('0000000000000000FFFF00000100007F:0050', '0A')).map((l) => [l.address, l.port]), [['127.0.0.1', 3000], ['::1', 22], ['127.0.0.1', 80]])
  assert.deepEqual(readPs('   50     1 Mon Dec 28 21:00:01 2026 /Applications/My App.app/Contents/MacOS/My App\n').map((p) => [p.pid, p.parent, p.born, p.name]), [[50, 1, Date.parse('Dec 28 21:00:01 2026'), 'My App']])
})

test('firewall rules', () => {
  const v = (rules: string[], l = node, more = {}) => { const x = verdict(wall(rules, more), l); return x.from ? `${x.verdict} ${x.from}` : x.verdict }
  assert.equal(v([]), 'closed')
  assert.equal(v([`Protocol=6|${APP}`]), 'open anywhere')
  assert.equal(v([`Profile=Public|Protocol=6|${APP}`]), 'closed')
  assert.equal(v([`Protocol=6|LPort=80|LPort2_10=2990-3010|${APP}`]), 'open anywhere')
  assert.equal(v(['Protocol=6|LPort=80']), 'closed')
  assert.equal(v([`Protocol=6|RA4=LocalSubnet|RA6=LocalSubnet|${APP}`]), 'open near')
  assert.equal(v([`Protocol=6|RA4=10.0.0.9|${APP}`]), 'open listed')
  assert.equal(v([], node, { on: false }), 'open anywhere')
  assert.equal(v([`Protocol=6|${APP}`], node, { blocksAll: true }), 'closed')
  assert.equal(v([], node, { allowsUnlisted: true }), 'open anywhere')
  // A rule that blocks wins.
  const block = readRule(`v2|Action=Block|Active=TRUE|Dir=In|Protocol=6|${APP}|`)!
  assert.equal(verdict({ ...wall([]), rules: [rule(APP), block] }, node).verdict, 'closed')
  // A rule for one Store app says nothing about others: the interface most programs use hides that.
  assert.equal(v(['PFN=Some.App_abc|LUOwn=S-1-5']), 'closed')
  assert.equal(v(['PFN=Some.App_abc'], { ...node, path: 'C:\\Program Files\\WindowsApps\\Some.App_1.0_x64__abc\\a.exe' }), 'open anywhere')
  assert.equal(familyOf(node.path), null)
  // A condition nobody checks: unknown for what it's about, and nothing for the rest.
  assert.equal(v([`Protocol=6|LUAuth=O:LS|${APP}`]), 'unknown')
  assert.equal(v(['Protocol=6|LPort=80|LUAuth=O:LS']), 'closed')
  assert.equal(v([`Protocol=6|LPort=Strange|${APP}`]), 'unknown')
  assert.equal(v(['Protocol=6|LPort=IPHTTPSIn']), 'closed')
  assert.equal(v(['App=System|LPort=3000']), 'closed')
  assert.equal(v(['Svc=Dnscache|Protocol=6']), 'closed')
  assert.equal(v(['Svc=dnscache|Protocol=6'], { ...node, services: ['Dnscache'] }), 'open anywhere')
  for (const s of ['Active=FALSE|Dir=In', 'Active=TRUE|Dir=Out', 'Active=TRUE|Dir=In|Protocol=17']) assert.equal(readRule(`v2|Action=Allow|${s}|`), null)
  // Wi-Fi Direct isn't the network. Other marks of that kind aren't known.
  assert.equal(readRule('v2|Action=Allow|Active=TRUE|Dir=In|Protocol=6|App=System|TTK2_27=WFDKmDriver|'), null)
  assert.equal(v([`Protocol=6|${APP}|TTK2_27=UPnP`]), 'unknown')
  // A VPN's rule for its own address.
  assert.deepEqual(verdict(wall(['LA4=100.1.2.3', 'LA6=fd7a::1']), node), { verdict: 'open', from: 'anywhere', through: ['100.1.2.3'] })
  assert.deepEqual(verdict(wall(['LA4=100.1.2.3']), { ...node, addresses: ['100.1.2.3'] }), { verdict: 'open', from: 'anywhere' })
  assert.equal(v(['LA4=100.1.2.3'], { ...node, addresses: ['10.0.0.2'] }), 'closed')
  assert.equal(v(['LA4=10.0.0.0-10.0.0.9'], { ...node, addresses: ['10.0.0.2'] }), 'unknown')
  assert.deepEqual(verdict(wall(['LA4=100.1.2.3', APP]), node), { verdict: 'open', from: 'anywhere' })
  // In two networks at once.
  const two: Firewall = { ...wall([`Profile=Private|${APP}`]), profiles: [...wall([]).profiles, { kind: 'public', on: true, allowsUnlisted: false, blocksAll: false }] }
  assert.deepEqual(verdict(two, node), { verdict: 'open', from: 'anywhere', only: ['private'] })
  const vpn: Firewall = { ...two, rules: [rule('Profile=Private|LA4=100.1.2.3')] }
  assert.deepEqual(verdict(vpn, node), { verdict: 'open', from: 'anywhere', through: ['100.1.2.3'], only: ['private'] })
  assert.equal(verdict({ ...vpn, rules: [...vpn.rules, rule(`Profile=Public|TTK2_27=UPnP|${APP}`)] }, node).verdict, 'unknown')
  assert.equal(verdict(null, node).verdict, 'unknown')
})

test('half an answer from Windows is "unknown", never "closed"', () => {
  const text = 'P\t50\t4\t1000\tnode.exe\tC:\\n.exe\nF\t2\t1\t0\t0\nR\tv2|Action=Allow|Active=TRUE|Dir=In|Protocol=6|LPort=80|\n'
  assert.equal(readWindows(text).of(node).verdict, 'unknown')
  assert.equal(readWindows(`${text}.\r\n`).of(node).verdict, 'closed')
})

test('macOS firewall', () => {
  const list = '1 : /Applications/A.app \n\t ( Allow incoming connections ) \n\n2 : /usr/local/bin/node \n\t ( Block incoming connections ) \n'
  const on = readMacFirewall(`Firewall is enabled. (State = 1)\nFirewall has block all state set to disabled.\n${list}`)
  assert.deepEqual(['/Applications/A.app/Contents/MacOS/A', '/usr/local/bin/node', '/x', null].map((p) => on.of(p).verdict), ['open', 'closed', 'unknown', 'unknown'])
  assert.equal(readMacFirewall('Firewall is enabled. (State = 2)').of('/x').verdict, 'closed')
  assert.equal(readMacFirewall('Firewall is disabled. (State = 0)').of('/x').verdict, 'open')
  assert.equal(readMacFirewall('').of('/x').verdict, 'unknown')
})

test('what a session started', () => {
  const p = (pid: number, parent: number, born: number): Proc => ({ pid, parent, born, name: 'x', path: null })
  const cli = p(10, 1, 100), shell = p(11, 10, 200), server = p(12, 11, 300), roots = [{ pid: 10, session: 's' }]
  const f = new Family()
  f.update([server, shell, cli, p(90, 1, 50)], roots, 1000)
  assert.deepEqual([server, p(90, 1, 50)].map((x) => f.of(x)), ['s', null])
  // The shell is gone, and the CLI too: the server is still known.
  f.update([server], [], 2000)
  assert.equal(f.of(server), 's')
  // Its number is given to somebody else, whose child isn't Claude's. Nor is a child older than its "parent".
  f.update([server, p(11, 1, 2500), p(20, 11, 2600), p(21, 12, 250)], [], 3000)
  assert.deepEqual([p(11, 1, 2500), p(20, 11, 2600), p(21, 12, 250)].map((x) => f.of(x)), [null, null, null])
  // Started by the shell while it lived, but seen only later.
  const g = new Family()
  g.update([cli, shell], roots, 1000)
  g.update([cli, p(13, 11, 900), p(14, 11, 1900)], roots, 1500)
  assert.deepEqual([p(13, 11, 900), p(14, 11, 1900)].map((x) => g.of(x)), ['s', null])
  // Nobody looked for hours. The shell's number was somebody else's by then, who started a program and ended, too.
  const h = new Family(), later = 5 * 3600_000
  h.update([cli, shell], roots, 1000)
  h.update([cli, p(15, 11, later - 1000), p(16, 11, 60_000)], roots, later)
  assert.deepEqual([p(15, 11, later - 1000), p(16, 11, 60_000)].map((x) => h.of(x)), [null, 's'])
})

test('asks no more than needed, and a failure is asked again', async () => {
  let now = 1e6, lists = 0, details = 0, broken = true, ports = '  TCP    0.0.0.0:3000   0.0.0.0:0   LISTENING   50\n'
  const run: Run = async (file) => {
    if (/netstat/.test(file)) { lists++; return ports }
    details++
    if (broken) throw new Error('no')
    return 'P\t50\t4\t1000\tnode.exe\tC:\\n.exe\nF\t2\t1\t0\t0\nR\tv2|Action=Allow|Active=TRUE|Dir=In|Protocol=6|App=C:\\n.exe|\n.\n'
  }
  const p = new Ports('win32', run, () => now)
  const first = await p.look([])
  assert.deepEqual([first.details, first.firewall, first.ports[0].firewall?.verdict, first.ports[0].program], [false, 'unknown', 'unknown', null])
  broken = false; now += 5000
  const [a, b] = await Promise.all([p.look([]), p.look([])])
  assert.equal(a, b)
  assert.deepEqual([a.details, a.ports[0].program, a.ports[0].firewall?.verdict], [true, 'node', 'open'])
  now += 5000; await p.look([]); now += 100; await p.look([])
  assert.deepEqual([lists, details], [3, 2])
  ports += '  TCP    [::]:3000   [::]:0   LISTENING   50\n  TCP    127.0.0.1:3001   0.0.0.0:0   LISTENING   50\n'; now += 5000
  const c = await p.look([])
  assert.deepEqual([details, c.ports.map((x) => [x.port, x.reach, x.addresses.length, x.firewall === null])], [3, [[3000, 'all', 2, false], [3001, 'self', 1, true]]])
})

test('words', () => {
  const p = { port: 5432, addresses: ['0.0.0.0'], reach: 'all', pid: 1, program: 'x', path: null, services: [], firewall: { verdict: 'open', from: 'anywhere', only: ['private'] }, session: null, born: null } as const
  const port = { ...p, addresses: ['0.0.0.0'], services: [], firewall: { verdict: 'open' as const, from: 'anywhere' as const, only: ['private' as const] } }
  assert.equal(portWords(port).who, 'Other devices in your network can reach it while you’re in a private network.')
  assert.match(portWords(port).tip!, /PostgreSQL/)
  assert.match(portWords({ ...port, session: 's' }).tip!, /127\.0\.0\.1/)
  assert.equal(portWords({ ...port, firewall: { verdict: 'closed' } }).tip, null)
  assert.match(portWords({ ...port, firewall: { verdict: 'unknown' } }).who, /can’t be told/)
})

test('this computer, with a server of our own', { timeout: 240_000 }, async () => {
  const mine = createServer().listen(0, '127.0.0.1')
  await new Promise((r) => mine.once('listening', r))
  // As a command of Claude's does it: a shell, and a server in it that also listens only to this computer.
  const child = spawn(process.execPath, ['-e', 'const c=require("child_process").spawn(process.execPath,["-e","require(\'net\').createServer().listen(0,\'127.0.0.1\',function(){console.log(this.address().port)});process.stdin.resume().on(\'end\',()=>process.exit())"],{stdio:"inherit"});c.on("exit",()=>process.exit())'], { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true })
  try {
    const port = Number(await new Promise<string>((r) => child.stdout.once('data', (d) => r(String(d)))))
    // On a busy computer Windows can take longer to answer than Switchboard waits. Then it's asked again, as in the app.
    const ports = new Ports(), look = () => ports.look([{ pid: child.pid!, session: 'test' }])
    let at = Date.now(), list = await look()
    for (let i = 0; i < 4 && !list.details; i++) { await new Promise((r) => setTimeout(r, 2100)); at = Date.now(); list = await look() }
    const own = list.ports.find((p) => p.port === (mine.address() as { port: number }).port), theirs = list.ports.find((p) => p.port === port)
    console.log(`${list.ports.length} ports in ${Date.now() - at} ms, firewall ${list.firewall}`)
    assert.deepEqual([own?.pid, own?.reach, own?.session, own?.program], [process.pid, 'self', null, 'node'])
    assert.deepEqual([theirs?.reach, theirs?.session, list.details], ['self', 'test', true])
  } finally {
    child.stdin.end()
    mine.close()
  }
})

// Each reading starts a program. With all processors busy one takes 10 s and more instead of 1, so the limits here are only for one that hangs.
const patient: Run = (file, args) => new Promise((resolve, reject) => {
  execFile(file, args, { windowsHide: true, timeout: 100_000, maxBuffer: 32 * 1024 * 1024, env: { ...process.env, LC_ALL: 'C' } }, (e, out) => (e && (typeof e.code !== 'number' || e.killed) ? reject(e) : resolve(out)))
})

test('Stop: only what a session started, and only the very same program', { timeout: 240_000 }, async () => {
  // A shell with a server in it, which has a child of its own.
  const code = 'const n=require("net").createServer().listen(0,"127.0.0.1",function(){const k=require("child_process").spawn(process.execPath,["-e","setInterval(()=>{},1e3)"],{stdio:"ignore"});console.log(this.address().port+" "+k.pid)})'
  const shell = spawn(process.execPath, ['-e', `require("child_process").spawn(process.execPath,["-e",${JSON.stringify(code)}],{stdio:["ignore","inherit","ignore"]});process.stdin.resume().on("end",()=>process.exit())`], { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true })
  const mine = createServer().listen(0, '127.0.0.1')
  const lives = (pid: number) => { try { process.kill(pid, 0); return true } catch { return false } }
  let left: number[] = []
  try {
    const [port, kid] = String(await new Promise((r) => shell.stdout.once('data', r))).trim().split(' ').map(Number)
    const roots = [{ pid: shell.pid!, session: 's' }], ports = new Ports(process.platform, patient)
    const list = await ports.look(roots), it = list.ports.find((p) => p.port === port)!, own = list.ports.find((p) => p.pid === process.pid)!
    left = [it.pid!, kid]
    assert.deepEqual([typeof it.born, own.born], ['number', null])
    // Asked at the same time, so that they share one new reading.
    const wrong = [[port, it.pid!, it.born! - 1000], [own.port, own.pid!, 1], [port + 1, it.pid!, it.born!], [port, it.pid!, null as never]]
    await Promise.all(wrong.map(([p, pid, born]) => assert.rejects(ports.stop(p, pid, born, roots), /Nothing was stopped/)))
    // Somebody nobody knows a session for: a new list that never saw the shell.
    await assert.rejects(new Ports(process.platform, patient).stop(port, it.pid!, it.born!, []), /Nothing was stopped/)
    assert.deepEqual(left.map(lives), [true, true])
    const after = await ports.stop(port, it.pid!, it.born!, roots)
    assert.equal(after.ports.some((p) => p.port === port), false)
    assert.equal(lives(it.pid!), false)
    if (process.platform === 'win32') assert.equal(lives(kid), false)
    assert.equal(lives(shell.pid!), true)
    // Claude Code itself is never one to stop, even when it listens.
    const self = (await new Ports(process.platform, patient).look([{ pid: process.pid, session: 'cli' }])).ports.find((p) => p.pid === process.pid)!
    assert.deepEqual([self.session, self.born], ['cli', null])
  } finally {
    shell.stdin.end()
    mine.close()
    for (const p of left) if (lives(p)) process.kill(p)
  }
})

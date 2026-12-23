// Takes the README screenshots: seeds demo data, opens the built app against it with a fake
// `claude`, drives the UI over the Chrome DevTools Protocol and saves PNGs to docs/screenshots.
//   npm run screenshots
import { spawn, execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '../..')
const demoFolder = join(root, '.demo')
const outDir = join(root, 'docs', 'screenshots')
const PORT = 9333
const WIDTH = 1280
const HEIGHT = 800
const SCALE = 2

rmSync(demoFolder, { recursive: true, force: true })
mkdirSync(demoFolder, { recursive: true })
mkdirSync(outDir, { recursive: true })

// Paths show up in the UI. On Windows, map the demo folder to a spare drive letter so they read
// "S:\.claude" instead of giving away the folder the repo happens to be cloned into.
let demo = demoFolder
let drive = null
if (process.platform === 'win32') {
  drive = ['S', 'W', 'X', 'Y', 'Z'].map((d) => `${d}:`).find((d) => !existsSync(`${d}\\`)) ?? null
  if (drive) {
    execFileSync('subst', [drive, demoFolder])
    demo = `${drive}\\`
  }
}
const unmap = () => {
  if (drive) execFileSync('subst', [drive, '/D'])
  drive = null
}
process.on('exit', unmap)

execFileSync(process.execPath, [join(import.meta.dirname, 'seed.mjs'), demo], { stdio: 'inherit' })

const electron = join(root, 'node_modules', 'electron', 'dist', process.platform === 'win32' ? 'electron.exe' : 'electron')
const env = { ...process.env, SWITCHBOARD_DATA_DIR: demo }
delete env.ELECTRON_RUN_AS_NODE
const app = spawn(electron, [root, `--remote-debugging-port=${PORT}`], { env, stdio: 'inherit' })

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function pageTarget() {
  for (let i = 0; i < 100; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
      const page = list.find((t) => t.type === 'page' && !t.url.startsWith('devtools://'))
      if (page) return page
    } catch {
      /* not up yet */
    }
    await sleep(200)
  }
  throw new Error('The app did not open a debuggable window')
}

const target = await pageTarget()
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((r, j) => {
  ws.onopen = r
  ws.onerror = j
})
let nextId = 0
const waiting = new Map()
ws.onmessage = (e) => {
  const m = JSON.parse(e.data)
  if (m.id && waiting.has(m.id)) {
    const { resolve, reject } = waiting.get(m.id)
    waiting.delete(m.id)
    m.error ? reject(new Error(m.error.message)) : resolve(m.result)
  }
}
const cdp = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++nextId
    waiting.set(id, { resolve, reject })
    ws.send(JSON.stringify({ id, method, params }))
  })

async function evaluate(expression) {
  const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
  return r.result.value
}

async function waitFor(expression, what, timeout = 20000) {
  const end = Date.now() + timeout
  while (Date.now() < end) {
    if (await evaluate(`!!(${expression})`)) return
    await sleep(150)
  }
  throw new Error(`Timed out waiting for ${what}`)
}

/** Click the first element matching `selector` whose text contains `text`. */
async function click(selector, text = '') {
  const js = `(() => {
    const el = [...document.querySelectorAll(${JSON.stringify(selector)})].find((e) => e.textContent.includes(${JSON.stringify(text)}))
    if (!el) return false
    el.click()
    return true
  })()`
  await waitFor(js, `${selector} "${text}"`)
}

async function type(selector, value) {
  await evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)})
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(el, ${JSON.stringify(value)})
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)
}

async function shot(name) {
  await sleep(500) // let transitions and fonts settle
  const { data } = await cdp('Page.captureScreenshot', { format: 'png' })
  writeFileSync(join(outDir, `${name}.png`), Buffer.from(data, 'base64'))
  console.log(`saved docs/screenshots/${name}.png`)
}

try {
  await cdp('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: SCALE, mobile: false })
  await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })

  // Wait until every account has reported in through the fake CLI.
  await waitFor(`document.querySelector('.usage-widget')?.textContent.includes('3 of 3')`, 'accounts to sign in')
  // The command log starts open; close it for the first shots.
  if (await evaluate(`!!document.querySelector('.workspace.with-log')`)) await click('.topbar button[aria-label="Command log"]')

  // 1. A finished session with tool calls and a Markdown answer.
  await click('.session-row', 'Add CSV export')
  // Finished turns are folded to a summary; open this one to show its steps.
  await click('.turn-summary')
  await waitFor(`document.querySelectorAll('.msg.assistant').length > 2`, 'the transcript')
  await click('.tool-head', 'Edit')
  await evaluate(`document.querySelector('.transcript').scrollTop = 1e6`)
  await shot('session')

  // 2. Settings: accounts and usage. Taken before the live turn so its popup isn't in the way.
  await click('.sidebar-row', 'Settings')
  await click('.modal-nav button', 'Accounts')
  await waitFor(`document.querySelector('.acct-card-head')`, 'the accounts tab')
  await shot('accounts')
  await click('.modal-nav button', 'Usage')
  await waitFor(`document.querySelector('.breakdown-row')`, 'the usage tab')
  await shot('usage')
  await click('.modal-close')
  await waitFor(`!document.querySelector('.modal')`, 'settings to close')

  // 3. A live turn waiting on a permission prompt, then the same moment with the command log.
  await click('.session-row', 'Fix proration')
  await waitFor(`document.querySelector('.topbar-title')?.textContent.includes('proration')`, 'the proration session')
  await type('.composer textarea', 'Go ahead and run them.')
  await click('.send-btn')
  await waitFor(`document.querySelector('.perm-dock-wrap')`, 'the permission prompt')
  await shot('permission')
  await click('.topbar button[aria-label="Command log"]')
  await waitFor(`document.querySelector('.workspace.with-log')`, 'the command log')
  await shot('command-log')
  await click('.topbar button[aria-label="Command log"]')
  await waitFor(`!document.querySelector('.workspace.with-log')`, 'the command log to close')

  // 4. The model menu, on a new session. Hide the other session's permission popup first.
  await click('.new-session-btn')
  await click('.perm-alert button[title^="Hide"]')
  await waitFor(`document.querySelector('.new-session h1')`, 'the new session view')
  await type('.composer textarea', 'Add a dark mode toggle to the settings page')
  await click('.composer-foot .chip-btn', 'Opus 5.5')
  await waitFor(`document.querySelector('.menu[aria-label="Model"]')`, 'the model menu')
  await shot('composer')
  await evaluate(`document.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))`)

  // 5. Settings: themes.
  await click('.sidebar-row', 'Settings')
  await click('.modal-nav button', 'Themes')
  await waitFor(`document.querySelectorAll('.theme-card').length >= 5`, 'the themes tab')
  await shot('themes')
} finally {
  ws.close()
  app.kill()
  await new Promise((r) => (app.exitCode !== null ? r() : app.once('exit', r)))
  await sleep(500) // let Windows release the folder before the drive is unmapped
  unmap()
}

// Takes the README's pictures: seeds demo data, opens the built app against it with a fake `claude`,
// drives the UI over the Chrome DevTools Protocol and saves WebP files to docs/screenshots.
//   npm run screenshots                  all of them
//   npm run screenshots -- usage office  only these
import { spawn, execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import extra from './extra.mjs'
import { animate, record } from './film.mjs'

const root = resolve(import.meta.dirname, '../..')
const work = join(root, '.demo')
const data = join(work, 'data')
const outDir = join(root, 'docs', 'screenshots')
const PORT = 9333

/** An ordinary Tuesday, dry and without a season, so that the pictures look the same whenever this runs. */
const DAY = '2026-06-09T10:57:00Z'
/** Pictures that need another day or another studio. Each is taken by a run of its own, before the others. */
const APART = {
  'office-season': { DEMO_DAY: '2026-12-15T11:12:00Z' },
  'office-rack': {},
  'office-decorate': { DEMO_PLAIN: '1' }
}
const only = process.argv.slice(2)
const apart = !!process.env.DEMO_APART
if (!apart) {
  for (const [name, env] of Object.entries(APART)) {
    if (!only.length || only.includes(name)) execFileSync(process.execPath, [import.meta.filename, name], { env: { ...process.env, ...env, DEMO_APART: '1' }, stdio: 'inherit' })
  }
  if (only.length && only.every((n) => n in APART)) process.exit()
}
process.env.DEMO_SHIFT = String(Date.parse(process.env.DEMO_DAY ?? DAY) - Date.now())
const { page } = createRequire(import.meta.url)('./date.cjs')

/** The version the pictures show: the latest in the changelog, also when package.json is still behind. */
const version = readFileSync(join(root, 'CHANGELOG.md'), 'utf8').match(/^## (\d+\.\d+\.\d+)/m)[1]
/** It's always eleven in the morning, wherever and whenever this runs. */
const zoneAt = (hour) => {
  const east = ((hour - new Date().getUTCHours() + 36) % 24) - 12
  return `Etc/GMT${east > 0 ? '-' : '+'}${Math.abs(east)}`
}
process.env.TZ = zoneAt(11)
// Nothing of yours gets in: not your settings for Claude Code, and not your home folder.
for (const k of Object.keys(process.env)) if (/^(CLAUDE|ANTHROPIC|MCP)/i.test(k)) delete process.env[k]

/** Whether any of these pictures is wanted from this run. */
const wants = (...names) => names.some((n) => (only.length ? only.includes(n) : true) && (apart || !(n in APART)))

rmSync(work, { recursive: true, force: true })
mkdirSync(data, { recursive: true })
mkdirSync(outDir, { recursive: true })
// What's in out/, as the version in the changelog
const demoApp = join(work, 'app')
mkdirSync(demoApp, { recursive: true })
writeFileSync(join(demoApp, 'package.json'), JSON.stringify({ name: 'switchboard', productName: 'Switchboard', version, main: '../../out/main/index.js' }))

// Paths show up in the UI. On Windows, map the demo folder to a spare drive letter so they read
// "S:\.claude" instead of giving away the folder the repo happens to be cloned into.
let demo = data
let drive = null
if (process.platform === 'win32') {
  drive = ['S', 'W', 'X', 'Y', 'Z'].map((d) => `${d}:`).find((d) => !existsSync(`${d}\\`)) ?? null
  if (drive) {
    execFileSync('subst', [drive, data])
    demo = `${drive}\\`
  }
}
const unmap = () => {
  if (drive) execFileSync('subst', [drive, '/D'])
  drive = null
}
process.on('exit', unmap)

execFileSync(process.execPath, ['-r', join(import.meta.dirname, 'date.cjs'), join(import.meta.dirname, 'seed.mjs'), demo], { stdio: 'inherit' })

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// --- The app, and what to do with it ---------------------------------------------------------

let app = null
let ws = null
let size = {}
const waiting = new Map()

/** Start the app that's in `folder` and connect to its window. */
async function open(folder) {
  const electron = join(root, 'node_modules', 'electron', 'dist', process.platform === 'win32' ? 'electron.exe' : 'electron')
  const { ELECTRON_RUN_AS_NODE: _, ...env } = process.env
  if (drive) Object.assign(env, { USERPROFILE: demo, HOME: demo })
  // The two switches keep the office moving while nobody can see the window.
  const flags = ['--disable-backgrounding-occluded-windows', '--disable-features=CalculateNativeWinOcclusion', `--remote-debugging-port=${PORT}`]
  app = spawn(electron, ['-r', join(import.meta.dirname, 'date.cjs'), '-r', join(import.meta.dirname, 'away.cjs'), folder, ...flags], { env: { ...env, SWITCHBOARD_DATA_DIR: demo }, stdio: 'inherit' })
  let target
  for (let i = 0; i < 100 && !target; i++) {
    await sleep(200)
    try {
      target = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === 'page' && !t.url.startsWith('devtools://'))
    } catch {
      /* not up yet */
    }
  }
  if (!target) throw new Error('The app did not open a debuggable window')
  ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((r, j) => {
    ws.onopen = r
    ws.onerror = j
  })
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data)
    const w = waiting.get(m.id)
    waiting.delete(m.id)
    clearTimeout(w?.late)
    if (m.error) w?.reject(new Error(m.error.message))
    else w?.resolve(m.result)
  }
  // Once more from the start, on the day the pictures show
  await cdp('Page.enable')
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: page })
  await cdp('Page.reload')
  await sleep(1500)
  await resize(1280, 800)
  await clock(11)
  await motion(false)
  await cdp('Emulation.setFocusEmulationEnabled', { enabled: true })
  // Wait until every account has reported in through the fake CLI.
  await waitFor(`document.querySelector('.usage-widget')?.textContent.includes('3 of 3')`, 'accounts to sign in')
}

async function close() {
  if (!app) return
  ws?.close()
  app.kill()
  await new Promise((r) => (app.exitCode !== null ? r() : app.once('exit', r)))
  app = ws = null
  await sleep(500) // let Windows release the folder
}

let nextId = 0
const cdp = (method, params = {}, patience = 30_000) =>
  new Promise((resolve, reject) => {
    const id = ++nextId
    // An app that crashed shows a message and doesn't answer any more.
    const late = setTimeout(() => reject(new Error(`No answer to ${method}`)), patience)
    waiting.set(id, { resolve, reject, late })
    ws.send(JSON.stringify({ id, method, params }))
  })

const resize = (width, height) => cdp('Emulation.setDeviceMetricsOverride', { ...(size = { width, height }), deviceScaleFactor: 2, mobile: false })
const motion = (on) => cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: on ? 'no-preference' : 'reduce' }] })
/** Move the app to where it's this hour now. The office gets dark in the evening. */
async function clock(hour) {
  await cdp('Emulation.setTimezoneOverride', { timezoneId: zoneAt(hour) })
}

async function evaluate(expression, patience) {
  const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, patience)
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
  return r.result.value
}

async function waitFor(expression, what, timeout = 20000) {
  const end = Date.now() + timeout
  while (Date.now() < end) {
    if (await evaluate(`!!(${expression})`)) return
    await sleep(100)
  }
  throw new Error(`Timed out waiting for ${what}`)
}

/** Click the first element matching `selector` whose text contains `text`. */
const click = (selector, text = '') =>
  waitFor(
    `(() => {
      const el = [...document.querySelectorAll(${JSON.stringify(selector)})].find((e) => e.textContent.includes(${JSON.stringify(text)}) && !e.disabled)
      el?.click()
      return el
    })()`,
    `${selector} "${text}"`
  )

/** Choose from a list the way a click does. */
const choose = (selector, value) =>
  evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)})
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, ${JSON.stringify(value)})
    el.dispatchEvent(new Event('change', { bubbles: true }))
  })()`)

/** Have what a click rolls come out the same each time. Another number for `roll` (0 to 1) gives something else. */
async function dice(roll, then) {
  await evaluate(`(() => { const real = Math.random; const click = HTMLElement.prototype.click; HTMLElement.prototype.click = function () { Math.random = () => ${roll}; try { click.call(this) } finally { Math.random = real; HTMLElement.prototype.click = click } } })()`)
  await then()
}
const APPLICANTS = 0.4321

/** Fill in a text field the way typing does. */
const type = (selector, value) =>
  evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)})
    el.focus()
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, ${JSON.stringify(value)})
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)

const press = (key) => evaluate(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(key)}, bubbles: true, cancelable: true }))`)
const gone = (selector) => waitFor(`!document.querySelector(${JSON.stringify(selector)})`, `${selector} to go`)
const shown = (selector, count = 1) => waitFor(`document.querySelectorAll(${JSON.stringify(selector)}).length >= ${count}`, selector)
const scrollTo = (selector, block = 'center') => evaluate(`[...document.querySelectorAll(${JSON.stringify(selector)})].at(-1).scrollIntoView({ block: '${block}' })`)

function save(name, file) {
  writeFileSync(join(outDir, name), file)
  console.log(`docs/screenshots/${name}  ${Math.round(file.length / 1024)} kB`)
}
async function shot(name) {
  if (!wants(name)) return
  if (await evaluate(`!!document.querySelector('.office')`)) await evaluate(`document.activeElement.blur()`) // no cursor in the message box
  await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: size.width - 4, y: size.height - 4 }) // nothing should light up under your mouse
  await evaluate(`document.documentElement.style.caretColor = 'transparent'`) // it blinks
  await sleep(500) // let transitions and fonts settle
  if (name.startsWith('office')) {
    // The job board stays on its other side, with the employee of the hour. In front of the chat there are no bubbles.
    if (name === 'office') await evaluate('sim.board.turns = sim.scene.flip = 1')
    if (name === 'office-chat') await evaluate(`sim.say = () => {}; for (const a of sim.actors.values()) a.say = null`)
    // No bubble that's just fading in or out
    await evaluate(`for (const a of sim.actors.values()) if (a.say) a.say.t = a.say.secs * 0.4`)
    await sleep(120)
  }
  // Grass and pixel art make big files, so those get a little less quality.
  let data
  for (let quality = 90; quality >= 82; quality -= 2) {
    data = (await cdp('Page.captureScreenshot', { format: 'webp', quality })).data
    if (data.length * 0.75 < 398_000) break
  }
  save(`${name}.webp`, Buffer.from(data, 'base64'))
}

/**
 * Record `secs` of a canvas that shows its pixel art `zoom` times as big. It plays back a little faster.
 * The still is how it ends, for people who don't want things to move.
 */
async function film(name, selector, box, zoom, secs) {
  const [every, scale] = [120, 2]
  const watch = (count) =>
    evaluate(`(${record})(document.querySelector(${JSON.stringify(selector)}), ${JSON.stringify(box)}, ${zoom}, ${every}, ${count})`, count * every + 30_000)
  save(`${name}.png`, animate(await watch((secs * 1000) / every), scale, 84, 2500))
  save(`${name}-still.png`, animate(await watch(1), scale, 84, 0))
}

/** Puts the office's simulation in `sim`, by way of React's own records. No firm comes to mow or plough unasked. */
const grab = () =>
  waitFor(
    `(() => {
      const world = document.querySelector('.o-world')
      const key = Object.keys(world).find((k) => k.startsWith('__reactFiber'))
      for (let f = world[key]; f; f = f.return)
        for (let h = f.memoizedState; h && typeof h === 'object' && 'next' in h; h = h.next)
          if (h.memoizedState?.actors instanceof Map) {
            window.sim = h.memoizedState
            sim.firmAt = 1e9
            sim.board.turns = sim.scene.flip = 1
            return true
          }
    })()`,
    'the simulation'
  )
const DARK = 'Add a dark mode to the settings page, with a toggle, an icon and a help page.'
/** A new session in the office, with `text` as its first message. */
async function studio(text) {
  await motion(true)
  await resize(1440, 900)
  await clock(11)
  await closeLog()
  await click('.new-session-btn')
  await click('.view-switch button[aria-label="Office"]')
  await shown('.o-tools')
  await grab()
  await sleep(300)
  await evaluate('sim.fitZoom()') // it opened before it knew how wide the team's list is
  if (text) await send(text)
}
/** By now the others are at work, and only Mia is still thinking out loud. */
const busy = () => waitFor(`document.querySelector('.o-team').innerHTML.includes('Run the settings tests')`, 'the team to get to work')

async function session(title) {
  await click('.session-row', title)
  await waitFor(`document.querySelector('.topbar-title')?.textContent.includes(${JSON.stringify(title)})`, title)
}
async function send(text) {
  await type('.composer textarea', text)
  await click('.send-btn')
}
/** The command log starts open. */
async function closeLog() {
  if (await evaluate(`!!document.querySelector('.workspace.with-log')`)) await click('.topbar button[aria-label="Command log"]')
  await gone('.workspace.with-log')
}
/** The office's panel, with room for more. */
async function larger() {
  if (await evaluate(`!!document.querySelector('.o-panel button[aria-label="Larger"][aria-pressed="false"]')`)) await click('.o-panel button[aria-label="Larger"]')
}
async function settings(tab) {
  if (!(await evaluate(`!!document.querySelector('.modal')`))) await click('.sidebar-row', 'Settings')
  await click('.modal-nav button', tab)
}
async function closeSettings() {
  await click('.modal-close')
  await gone('.modal')
}

// --- The pictures ------------------------------------------------------------------------------

try {
  await open(demoApp)

  await closeLog()

  if (wants('session')) {
    await session('Add CSV export')
    // Finished turns are folded to a summary; open this one to show its steps.
    await click('.turn-summary')
    await waitFor(`document.querySelectorAll('.msg.assistant').length > 2`, 'the transcript')
    await click('.tool-head', 'Edit')
    // From the edit down to the answer
    await sleep(300)
    await evaluate(`(() => {
      const [box, edit] = [document.querySelector('.transcript'), document.querySelector('.transcript .code-count').closest('.code')]
      box.scrollTop += edit.getBoundingClientRect().top - box.getBoundingClientRect().top - 72
    })()`)
    await shot('session')
  }

  if (wants('media')) {
    await session('Dark mode for the invoices page')
    await shown('.media-strip img', 3)
    await sleep(1500) // the recording has to load
    await shot('media')
  }

  if (wants('accounts', 'usage', 'permission-rules', 'connectors', 'plugins', 'themes', 'theme-editor')) {
    await session('Add CSV export')
    await settings('Accounts')
    await shown('.acct-card-head')
    await shot('accounts')
    await settings('Usage')
    await shown('.breakdown-row')
    await shot('usage')
    await settings('Permissions')
    await sleep(300)
    await shot('permission-rules')
    await settings('Plugins')
    await shown('.ext-row', 4)
    await shot('connectors')
    if (wants('plugins')) {
      await evaluate(`document.querySelector('.ext-search input').focus()`)
      await shown('.ext-offer')
      await type('.ext-search input', 'test')
      await scrollTo('.ext-offer', 'end')
      await shot('plugins')
    }
    await settings('Themes')
    await shown('.theme-card', 5)
    await shot('themes')
    if (wants('theme-editor')) {
      await click('button[aria-label="Edit Harbour"]')
      await shown('.theme-editor')
      await shot('theme-editor')
      await click('.theme-editor .btn', 'Done')
      await click('.theme-pick[title="Use Dark"]')
    }
    await closeSettings()
  }

  if (wants('marketing')) {
    await click('.project-open', 'Spring launch')
    await click('.project-title .btn', 'Marketing & support')
    await click('.out .nav-item', 'Channels')
    await click('.out .ext-open', 'Mastodon')
    await shown('.guide-steps .pic')
    await evaluate(`document.querySelector('.guide').style.scrollMarginTop = '20px'`)
    await scrollTo('.guide', 'start')
    await shot('marketing')
    await click('.out .modal-close')
    await gone('.modal.out')
  }

  if (wants('commands', 'composer')) {
    await click('.new-session-btn')
    await shown('.new-session h1')
    if (wants('commands')) {
      await type('.composer textarea', '/re')
      await shown('.slash-menu')
      await shot('commands')
    }
    await type('.composer textarea', 'Add a dark mode toggle to the settings page')
    await click('.composer-foot .chip-btn', 'Opus 5.6')
    await shown('.menu[aria-label="Model"]')
    await shot('composer')
    await evaluate(`document.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))`)
    await type('.composer textarea', '')
  }

  if (wants('limit')) {
    // The account this session runs on has nothing left halfway. The next one finishes the job.
    await session('Upgrade guide for version 3')
    await send('Go ahead, a page for each.')
    await waitFor(`document.querySelector('.transcript')?.textContent.includes('The upgrade guide is written')`, 'the other account to finish')
    await shot('limit')
  }

  if (wants('question', 'plan')) {
    await click('.new-session-btn')
    await shown('.new-session h1')
    await send('Let customers sign in and see their own invoices.')
    await shown('.q-option', 3)
    await click('.q-option', 'A link by email')
    await shot('question')
    await click('.perm-actions .btn.primary', 'Send')
    await shown('.plan-body')
    await shot('plan')
    await click('.perm-actions .btn.primary')
    await gone('.perm-dock-wrap')
  }

  if (wants('permission', 'command-log', 'agents', 'project')) {
    await session('Fix proration')
    await send('Go ahead and run them.')
    await shown('.perm-dock-wrap')
    await shot('permission')
    await click('.topbar button[aria-label="Command log"]')
    await shown('.workspace.with-log')
    await resize(1440, 900)
    await shot('command-log')
    await resize(1280, 800)
    await closeLog()

    if (wants('agents', 'project')) {
      await click('.new-session-btn')
      await shown('.new-session h1')
      await click('.perm-alert button[aria-label^="Hide"]')
      await send('Make the whole app work with a keyboard and a screen reader. Split it up.')
      await waitFor(`document.querySelector('.transcript')?.textContent.includes('real label')`, 'the agents')
      await sleep(1500)
      await shot('agents')

      await click('.project-open', 'Spring launch')
      await shown('.pb-list')
      await shot('project')
    }
    await session('Fix proration')
    await sleep(800) // a request can't be answered right after it comes up
    await click('.perm-actions .btn', 'Allow once')
    await gone('.perm-dock-wrap')
  }

  if (wants('office', 'office-worker', 'office-shop', 'office-hire', 'office-files', 'office-chat', 'office-night')) {
    await studio(DARK)
    await busy()
    await shot('office')
    await click('.o-team button', 'Mia')
    await sleep(1500)
    await shot('office-worker')
    for (const [name, tool] of [['office-shop', 'Build'], ['office-hire', 'Hire'], ['office-files', 'Files']]) {
      if (!wants(name)) continue
      await click('.o-tools button', tool)
      if (tool === 'Build') await click('.c-tabs [role=tab]', 'Fun')
      // Always the same three: no legends, who are often real people
      if (tool === 'Hire') {
        await shown('.o-people button', 3)
        await dice(APPLICANTS, () => click('.o-panel button', 'Others'))
      }
      if (tool === 'Files') {
        await larger()
        for (const folder of ['src', 'pages', 'lib', 'components']) await click('.rp-row[aria-expanded="false"]', folder)
      }
      await sleep(1000)
      await shot(name)
    }
    if (wants('office-night')) {
      if (await evaluate(`!!document.querySelector('.o-panel')`)) await click('.o-panel button[aria-label="Close"]')
      await clock(21)
      await click('.o-zoom button[aria-label="Zoom out"]')
      await sleep(2500)
      await shot('office-night')
      await click('.o-zoom button[aria-label="Show the whole office"]')
      await clock(11)
    }
    if (wants('office-chat')) {
      // Claude has a question, and it's on the monitor of your own desk.
      await click('.new-session-btn')
      await shown('.composer textarea')
      await send('Make a page where customers sign in to pay their invoices.')
      await shown('.o-dot.asking')
      if (!(await evaluate(`!!document.querySelector('.hw')`))) await click('.o-tools button', 'Chat')
      await shown('.hw .q-option', 3)
      await larger()
      await sleep(1500)
      await shot('office-chat')
    }
  }
  await extra({ wants, studio, DARK, busy, click, choose, dice, resize, evaluate, waitFor, shot, sleep, larger })
  await close()

  if (wants('office-arrive')) {
    // It's before nine, so everybody is at home. There's a job already, and when the studio opens they all drive in.
    const file = join(demo, 'office.json')
    const studio = JSON.parse(readFileSync(file, 'utf8'))
    for (const w of studio.workers) w.lastWorkAt = Date.now() - 3 * 3_600_000
    writeFileSync(file, JSON.stringify(studio))
    await open(demoApp)
    await motion(true)
    await resize(1440, 900)
    await clock(8)
    await closeLog()
    await click('.new-session-btn')
    await click('.view-switch button[aria-label="Office"]')
    await shown('.o-tools')
    await click('.o-zoom button[aria-label="Zoom out"]')
    await sleep(1000)
    await send('Add a dark mode to the settings page, with a toggle, tests and a help page.')
    await waitFor(`document.querySelector('.topbar').textContent.includes('5 agents')`, 'the jobs to be given out')
    await clock(10)
    await sleep(400)
    await film('office-arrive', '.o-world', { x: 270, y: 210, w: 690, h: 530 }, 2, 18)
    await close()
  }

  if (wants('lite')) {
    // The other edition, on the same data, with a light theme
    const lite = join(work, 'lite')
    execFileSync(process.execPath, [join(root, 'node_modules', 'electron-vite', 'bin', 'electron-vite.js'), 'build', '--mode', 'lite', '--outDir', join(lite, 'out')], { cwd: root, stdio: 'ignore' })
    const { main } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
    writeFileSync(join(lite, 'package.json'), JSON.stringify({ name: 'switchboard-lite', productName: 'Switchboard Lite', version, main }))
    const state = join(demo, 'state.json')
    const saved = JSON.parse(readFileSync(state, 'utf8'))
    writeFileSync(state, JSON.stringify({ ...saved, settings: { ...saved.settings, theme: 'builtin:light' } }))
    await open(lite)
    await session('Add CSV export')
    await closeLog()
    await shot('lite')
  }
} catch (e) {
  // What it looked like when it got stuck
  const seen = await cdp('Page.captureScreenshot', { format: 'png' }).catch(() => null)
  if (seen) writeFileSync(join(work, 'stopped.png'), Buffer.from(seen.data, 'base64'))
  throw e
} finally {
  await close()
  unmap()
}

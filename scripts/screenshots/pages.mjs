// The screenshots and the recording that Claude "took" in the demo sessions: page.html in light, in
// dark and on a phone, a video of its switch, and the icon the studio's artist draws. seed.mjs runs this.
//   npx electron scripts/screenshots/pages.mjs <folder>
import { app, BrowserWindow } from 'electron'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const out = resolve(process.argv.at(-1))
const page = join(import.meta.dirname, 'page.html')
app.commandLine.appendSwitch('force-device-scale-factor', '1')
app.commandLine.appendSwitch('disable-lcd-text')
app.setPath('userData', join(out, 'browser'))
app.on('window-all-closed', () => {}) // the next one is about to open

const ICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="256" height="256" shape-rendering="crispEdges">
  <path fill="#7cc4ea" d="M0 0h8v16H0z"/><path fill="#1b2a45" d="M8 0h8v16H8z"/>
  <path fill="#f6c945" d="M6 4h2v8H6v-1H5v-1H4V6h1V5h1zM7 1h1v2H7zM7 13h1v2H7zM1 7h2v2H1zM3 3h1v1H3zM3 12h1v1H3z"/><path fill="#fff0b0" d="M6 5h1v1H6zM5 6h1v2H5z"/>
  <path fill="#dfe8ff" d="M8 4h2v1h1v1h1v4h-1v1h-1v1H8zM13 3h1v1h-1zM14 9h1v1h-1zM12 13h1v1h-1z"/><path fill="#aebde4" d="M9 6h1v1H9zM10 8h1v1h-1zM8 9h1v1H8z"/>
</svg>`

const open = async (width, height, load) => {
  const win = new BrowserWindow({ width, height, useContentSize: true, frame: false, show: false, webPreferences: { offscreen: true } })
  await load(win)
  await new Promise((r) => setTimeout(r, 300))
  return win
}

async function draw() {
  mkdirSync(out, { recursive: true })
  const shots = {}
  for (const [name, w, h, theme] of [['light', 1120, 700, 'light'], ['dark', 1120, 700, 'dark'], ['phone', 390, 700, 'dark']]) {
    const win = await open(w, h, (x) => x.loadFile(page, { hash: theme }))
    const picture = await win.webContents.capturePage()
    shots[name] = picture.toDataURL()
    writeFileSync(join(out, `${name}.png`), picture.toPNG())
    win.destroy()
  }

  const win = await open(256, 256, (x) => x.loadURL('about:blank'))
  // The dark page spreads out from the switch, the way the app itself would do it.
  const video = await win.webContents.executeJavaScript(`(async () => {
    const load = (src) => new Promise((done) => { const i = new Image(); i.onload = () => done(i); i.src = src })
    const [light, dark] = [await load(${JSON.stringify(shots.light)}), await load(${JSON.stringify(shots.dark)})]
    const c = Object.assign(document.createElement('canvas'), { width: 1120, height: 700 })
    const g = c.getContext('2d')
    const paint = (k) => {
      g.drawImage(light, 0, 0)
      if (!k) return
      g.save(); g.beginPath(); g.arc(1059, 31, 1290 * k, 0, 7); g.clip(); g.drawImage(dark, 0, 0); g.restore()
    }
    paint(0)
    const film = new MediaRecorder(c.captureStream(30), { mimeType: 'video/webm;codecs=vp8', videoBitsPerSecond: 3e6 })
    const parts = []
    film.ondataavailable = (e) => parts.push(e.data)
    const ended = new Promise((done) => (film.onstop = done))
    film.start()
    const from = performance.now()
    await new Promise((done) => {
      const t = setInterval(() => {
        const s = (performance.now() - from) / 1000
        const k = Math.max(0, Math.min(1, (s - 0.7) / 0.8))
        paint(k * k * (3 - 2 * k))
        if (s > 2.2) { clearInterval(t); done() }
      }, 33)
    })
    film.stop()
    await ended
    return [...new Uint8Array(await new Blob(parts).arrayBuffer())]
  })()`)
  writeFileSync(join(out, 'dark-mode.webm'), Buffer.from(video))
  const icon = await win.webContents.executeJavaScript(`new Promise((done) => {
    const i = new Image()
    i.onload = () => { const c = Object.assign(document.createElement('canvas'), { width: 256, height: 256 }); c.getContext('2d').drawImage(i, 0, 0); done(c.toDataURL()) }
    i.src = ${JSON.stringify(`data:image/svg+xml,${encodeURIComponent(ICON)}`)}
  })`)
  writeFileSync(join(out, 'icon.png'), Buffer.from(icon.split(',')[1], 'base64'))
  win.destroy()
}

// Not awaited here: Electron only gets ready when this file has run to its end.
app.whenReady().then(draw).then(() => app.quit(), (e) => {
  console.error(e)
  app.exit(1)
})

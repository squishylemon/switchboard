// The card that the Windows installer shows while an update installs (build/installer.nsh), as pictures
// for screens at 100, 125, 150 and 200%: npx electron scripts/update-card.mjs
// Each edition has its own, with its name. It's the window of src/renderer/splash.html, which is on the screen right before it.
import { app, BrowserWindow } from 'electron'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')
const [W, H] = [400, 176]
app.commandLine.appendSwitch('force-device-scale-factor', '1')
app.commandLine.appendSwitch('disable-lcd-text')
app.on('window-all-closed', () => {}) // the next one is about to open

/** An 8-bit BMP out of BGRA pixels. */
function bmp(pixels, w, h) {
  const colours = new Map()
  const at = (x, y) => pixels.readUInt32LE((y * w + x) * 4) & 0xffffff
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) colours.set(at(x, y), (colours.get(at(x, y)) ?? 0) + 1)
  const palette = [...colours].sort((a, b) => b[1] - a[1]).slice(0, 256).map(([c]) => c)
  const parts = (c) => [c & 255, (c >> 8) & 255, c >> 16]
  // With more than 256 colours, the rare ones become the nearest that's left.
  const index = new Map([...colours.keys()].map((c) => {
    const p = parts(c)
    const far = (d) => parts(d).reduce((sum, v, i) => sum + (v - p[i]) ** 2, 0)
    return [c, palette.includes(c) ? palette.indexOf(c) : palette.reduce((best, d, i) => (far(d) < far(palette[best]) ? i : best), 0)]
  }))
  const row = (w + 3) & ~3
  const start = 54 + 1024
  const out = Buffer.alloc(start + row * h)
  out.write('BM')
  out.writeUInt32LE(out.length, 2)
  out.writeUInt32LE(start, 10)
  out.writeUInt32LE(40, 14)
  out.writeInt32LE(w, 18)
  out.writeInt32LE(h, 22)
  out.writeUInt16LE(1, 26)
  out.writeUInt16LE(8, 28)
  out.writeUInt32LE(row * h, 34)
  out.writeUInt32LE(256, 46)
  palette.forEach((c, i) => out.writeUInt32LE(c, 54 + i * 4))
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[start + (h - 1 - y) * row + x] = index.get(at(x, y))
  return out
}

async function draw() {
  const html = readFileSync(join(root, 'src/renderer/splash.html'), 'utf8').replace(/<script[^]*?<\/script>/, '').replace(/<meta\s+http-equiv[^>]*>/, '')
  for (const [name, dir] of [['Switchboard', 'build/update'], ['Switchboard Lite', 'build/update/lite']]) for (const percent of [100, 125, 150, 200]) {
    const [w, h] = [(W * percent) / 100, (H * percent) / 100]
    const win = new BrowserWindow({ width: w, height: h, useContentSize: true, frame: false, show: false, webPreferences: { offscreen: true } })
    await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
    win.webContents.setZoomFactor(percent / 100)
    await win.webContents.executeJavaScript(`
      document.querySelector('#title').textContent = 'Updating ${name}'
      document.querySelector('#detail').textContent = 'Installing the update. It opens again by itself.'
      document.querySelector('.bar').className = 'bar'
      document.querySelector('.bar').style = 'width: 100%; transition: none'
      document.querySelector('#skip').hidden = true
      new Promise((done) => setTimeout(done, 300))`)
    const picture = await win.webContents.capturePage()
    const size = picture.getSize()
    if (size.width !== w || size.height !== h) throw new Error(`${size.width}×${size.height} instead of ${w}×${h}`)
    mkdirSync(join(root, dir), { recursive: true })
    const file = join(root, `${dir}/${percent}.bmp`)
    writeFileSync(file, bmp(picture.toBitmap(), w, h))
    if (process.argv.includes('--png')) writeFileSync(file.replace('.bmp', '.png'), picture.toPNG())
    console.log(`${name} ${percent}%: ${w}×${h}`)
    win.destroy()
  }
}

// Not awaited here: Electron only gets ready when this file has run to its end.
app.whenReady().then(draw).then(() => app.quit(), (e) => {
  console.error(e)
  app.exit(1)
})

// The small window that shows an update while Switchboard starts (src/renderer/splash.html).
import { BrowserWindow } from 'electron'
import { join } from 'node:path'
import { APP_NAME } from '../shared/edition'
import { standIn } from './lab'
import { store } from './store'
import windowIcon from './assets/icon.png?asset'

export function openSplash(): BrowserWindow {
  const { background, titleBar } = store.data.ui
  const win = new BrowserWindow({
    width: 400,
    height: 176,
    frame: false,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    show: false,
    title: APP_NAME,
    icon: windowIcon,
    backgroundColor: background,
    webPreferences: { preload: join(__dirname, '../preload/index.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  })
  win.once('ready-to-show', () => win.show())
  const query = { background, text: titleBar.symbolColor }
  const dev = standIn('ELECTRON_RENDERER_URL')
  if (dev) void win.loadURL(`${dev}/splash.html?${new URLSearchParams(query)}`)
  else void win.loadFile(join(__dirname, '../renderer/splash.html'), { query })
  return win
}

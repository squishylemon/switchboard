// capture.mjs has Electron load this before the app. It keeps the windows off the screen and without the focus, so you
// can go on working while the pictures are taken, and keeps what's on your computer out of them.
const { app, clipboard, dialog, ipcMain, Notification, shell } = require('electron')
app.on('browser-window-created', (_e, win) => {
  win.setPosition(-20_000, -20_000)
  win.setSkipTaskbar(true)
  win.show = () => win.showInactive()
  win.focus = () => {}
  win.flashFrame = () => {}
  win.blur()
})
// Nothing opens on your screen, and your clipboard stays as it is.
dialog.showMessageBox = async (...a) => ({ response: a.at(-1).cancelId ?? 0, checkboxChecked: false })
dialog.showErrorBox = (title, text) => console.error(title, text)
shell.openExternal = async () => {}
shell.openPath = async () => ''
Notification.prototype.show = () => {}
clipboard.writeText = () => {}

// The firewall in the office's rack lists the programs on this computer. In the pictures it's a list of made-up ones.
const port = (port, program, reach, verdict) => ({
  port, program, path: null, addresses: [reach === 'self' ? '127.0.0.1' : '0.0.0.0'], reach, pid: 4000 + port, services: [], session: null, born: null,
  firewall: reach === 'self' ? null : { verdict, ...(verdict === 'open' ? { from: 'near' } : {}) }
})
const ports = [port(5173, 'node', 'self'), port(5432, 'postgres', 'self'), port(8080, 'node', 'all', 'closed'), port(445, 'System', 'all', 'closed')]
const handle = ipcMain.handle.bind(ipcMain)
ipcMain.handle = (channel, answer) => handle(channel, channel === 'ports:look' ? () => ({ at: Date.now(), firewall: 'on', details: true, ports }) : answer)

// capture.mjs has Electron load this before the app: it keeps the windows off the screen, so you can
// go on working while the pictures are taken.
const { app } = require('electron')
app.on('browser-window-created', (_e, win) => {
  win.setPosition(-20_000, -20_000)
  win.blur()
})

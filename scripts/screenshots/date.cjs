// Loaded first by everything that takes part in the pictures: moves the clock by DEMO_SHIFT milliseconds, so they
// always show the same day, with its season and weather. The page also hears when the lawn was last mown.
const shift = Number(process.env.DEMO_SHIFT) || 0
const mown = Number(process.env.DEMO_MOWN) || 28

function move(shift) {
  const Real = Date
  globalThis.Date = class Date extends Real {
    constructor(...args) {
      if (args.length) super(...args)
      else super(Real.now() + shift)
    }
    static now() {
      return Real.now() + shift
    }
  }
}
function mow(minutes) {
  const read = Storage.prototype.getItem
  Storage.prototype.getItem = function (key) {
    const value = read.call(this, key)
    if (value !== null || !String(key).startsWith('office-outside-since:')) return value
    return JSON.stringify({ mown: Date.now() - minutes * 60_000, ploughed: Date.now() - 12 * 60_000, bins: Date.now() - 10 * 60_000 })
  }
}

move(shift)
/** For the page, which capture.mjs loads again with this. */
exports.page = `(${move})(${shift});(${mow})(${mown})`

if (process.versions.electron && process.type === 'browser') {
  // The app says only once that it was updated, and the page has to hear it again.
  const { ipcMain } = require('electron')
  const handle = ipcMain.handle.bind(ipcMain)
  let from = null
  ipcMain.handle = (channel, answer) => handle(channel, channel !== 'update:from' ? answer : async (...args) => (from ??= await answer(...args)))
}

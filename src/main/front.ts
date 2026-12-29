// Other programs keep the focus: a window of ours only comes to the front after the user's own click or start.
import type { BrowserWindow } from 'electron'

/** Whether one of our CLI processes, or something an agent ran there, started this Switchboard. */
export const startedByAgent = !!process.env.SWITCHBOARD_CLI

/** The user asked for it just now. */
export function toFront(win: BrowserWindow): void {
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}

/** The user may be busy elsewhere: it opens, and what they type goes on to where it went. */
export const showQuietly = (win: BrowserWindow): void => win.showInactive()

/** For what an agent starts. Development servers open their page in the browser by themselves, unless this says not to. */
export const QUIET_ENV = { BROWSER: 'none' }

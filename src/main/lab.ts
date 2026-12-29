// Some environment variables put a stand-in in place of something Switchboard trusts: the server for
// updates, the installer of Claude Code, the page in the window. Any program of the user can set a
// variable for good, so an installed Switchboard doesn't look at them. A test that needs one in an app
// that counts as installed builds it with `electron-vite build --mode lab` (or `lite-lab`). Releases
// are never built that way.
import { app } from 'electron'

declare global {
  /** Set by electron.vite.config.ts. */
  const __LAB__: boolean
}

type StandIn = 'SWITCHBOARD_UPDATE_API' | 'SWITCHBOARD_UPDATE_DOWNLOADS' | 'SWITCHBOARD_TEST_INSTALL_SCRIPT' | 'ELECTRON_RENDERER_URL'

export const standIn = (name: StandIn): string | undefined => (__LAB__ || !app.isPackaged ? process.env[name] : undefined) || undefined

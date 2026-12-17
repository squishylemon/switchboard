import { BrowserWindow } from 'electron'
import type { MainEvent } from '../shared/types'

/** Broadcast an event to every renderer window. */
export function emit(ev: MainEvent): void {
  for (const w of BrowserWindow.getAllWindows()) {
    if (!w.isDestroyed()) w.webContents.send('event', ev)
  }
}

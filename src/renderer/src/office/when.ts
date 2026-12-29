/** Which season it is in the offices: the calendar's, or what the user chose. Kept in the settings of this computer, for all studios, because the main process looks after the presents. */
import { seasonOf, type Season } from '../../../shared/season'
import { api } from '../api'
import { useApp } from '../state'

// Until 0.4.4 there was only a switch, kept in the page.
const OLD = 'office-seasons'
if (localStorage.getItem(OLD) === 'off') void api.setSettings({ officeSeason: 'none' }).then(() => localStorage.removeItem(OLD), () => {})

/** An open office follows within a second. */
export const seasonNow = (d = new Date()): Season | null => seasonOf(d, useApp.getState().settings?.officeSeason)
/** Whether there's snow at Christmas. */
export const snows = (): boolean => useApp.getState().settings?.officeSnow !== false

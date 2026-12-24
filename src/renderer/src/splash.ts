// The window that shows an update while Switchboard starts (opened by src/main/splash.ts).
import { APP_NAME } from '../../shared/edition'
import type { UpdateState } from '../../shared/types'
import { api } from './api'

const el = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!

// The colours the window opens with are the ones of the last theme.
const query = new URLSearchParams(location.search)
for (const name of ['background', 'text']) document.documentElement.style.setProperty(`--${name}`, query.get(name))
document.title = APP_NAME

function show(u: UpdateState): void {
  const installing = u.status === 'installing'
  const progress = installing ? 100 : u.progress
  el('#title').textContent = `Updating ${APP_NAME}`
  // On Windows the installer goes on with a picture of this (scripts/update-card.mjs).
  el('#detail').textContent = installing
    ? u.asksWindows ? 'Windows asks if it may install the update.' : 'Installing the update. It opens again by itself.'
    : progress === null ? `Getting version ${u.latestVersion}` : `Getting version ${u.latestVersion}: ${progress}%`
  const bar = el('.bar')
  bar.classList.toggle('busy', progress === null)
  bar.style.width = progress === null ? '' : `${progress}%`
  const track = el('.track')
  if (progress === null) track.removeAttribute('aria-valuenow')
  else track.setAttribute('aria-valuenow', String(progress))
  el('#skip').hidden = installing
}

el('#skip').addEventListener('click', () => void api.skipUpdate())
api.onEvent((ev) => ev.type === 'update' && show(ev.state))
void api.updateState().then(show)

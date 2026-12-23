// Updates from the GitHub releases the release workflow publishes.
//
//   stable   the newest full release (a version bump in package.json)
//   nightly  the newest release of any kind, including the pre-release built from every push to main
//
// Switchboard picks the release itself from the GitHub API, then points electron-updater's generic
// provider at that release's files (latest.yml and the installer) to download and install it.
// Builds that can't replace themselves (macOS without a Developer ID signature, the .deb, running
// from source) only say an update exists and link to its release page.
import { app, shell } from 'electron'
import { autoUpdater } from 'electron-updater'
import semver from 'semver'
import type { UpdateChannel, UpdateState } from '../shared/types'
import { emit } from './events'
import { log } from './log'
import { store } from './store'

const REPO = 'squishylemon/switchboard'
// Overridable so the update flow can be tested against a local server.
const API = process.env.SWITCHBOARD_UPDATE_API || 'https://api.github.com'
const DOWNLOADS = process.env.SWITCHBOARD_UPDATE_DOWNLOADS || 'https://github.com'
const CHECK_EVERY_MS = 6 * 60 * 60 * 1000
/** Sooner, while a release is out but this system's files are still being built. */
const NOT_READY_MS = 30 * 60 * 1000
const FIRST_CHECK_MS = 15 * 1000

interface Release {
  tag_name: string
  html_url: string
  draft: boolean
  prerelease: boolean
}

function canInstall(): boolean {
  if (!app.isPackaged) return false
  if (process.platform === 'win32') return true
  if (process.platform === 'linux') return !!process.env.APPIMAGE
  return false
}

const versionOf = (tag: string) => semver.valid(semver.clean(tag) ?? '')

export class Updater {
  private state: UpdateState
  private timer: NodeJS.Timeout | null = null
  private checking: Promise<void> | null = null

  constructor() {
    this.state = {
      status: 'idle',
      channel: store.data.settings.updateChannel,
      currentVersion: app.getVersion(),
      latestVersion: null,
      releaseUrl: null,
      progress: null,
      canInstall: canInstall(),
      error: null,
      checkedAt: null
    }
    autoUpdater.autoDownload = true
    autoUpdater.autoInstallOnAppQuit = true
    autoUpdater.logger = {
      info: (m: unknown) => log({ kind: 'info', summary: `Updater: ${String(m)}` }),
      warn: (m: unknown) => log({ kind: 'warn', summary: `Updater: ${String(m)}` }),
      error: (m: unknown) => log({ kind: 'error', summary: `Updater: ${String(m)}` }),
      debug: () => {}
    }
    autoUpdater.on('download-progress', (p) => this.set({ status: 'downloading', progress: Math.round(p.percent) }))
    autoUpdater.on('update-downloaded', (info) => this.set({ status: 'ready', progress: 100, latestVersion: info.version }))
    autoUpdater.on('error', (e) => this.set({ status: 'error', progress: null, error: e?.message ?? String(e) }))
  }

  get(): UpdateState {
    return this.state
  }

  private set(patch: Partial<UpdateState>): void {
    this.state = { ...this.state, ...patch }
    emit({ type: 'update', state: this.state })
  }

  /** Start (or restart) the background checks, following the current settings. */
  schedule(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    if (!store.data.settings.autoUpdate) return
    const run = (delay: number) => {
      this.timer = setTimeout(() => {
        this.check().finally(() => run(this.state.status === 'not-ready' ? NOT_READY_MS : CHECK_EVERY_MS))
      }, delay)
      this.timer.unref()
    }
    run(FIRST_CHECK_MS)
  }

  /** The channel changed: forget what the old one found and look again. */
  setChannel(channel: UpdateChannel): void {
    if (this.state.status === 'downloading' || this.state.status === 'ready') {
      // An update from the other channel is already on its way; keep it rather than throw it away.
      this.set({ channel })
      return
    }
    this.set({ channel, status: 'idle', latestVersion: null, releaseUrl: null, error: null })
    void this.check()
  }

  check(): Promise<void> {
    if (this.state.status === 'downloading' || this.state.status === 'ready') return Promise.resolve()
    this.checking ??= this.doCheck().finally(() => (this.checking = null))
    return this.checking
  }

  private async doCheck(): Promise<void> {
    const channel = store.data.settings.updateChannel
    this.set({ status: 'checking', channel, error: null })
    try {
      const release = await this.latestRelease(channel)
      const latest = release ? versionOf(release.tag_name) : null
      const current = this.state.currentVersion
      if (!release || !latest || !semver.gt(latest, current)) {
        this.set({ status: 'up-to-date', latestVersion: latest, releaseUrl: release?.html_url ?? null, checkedAt: Date.now() })
        return
      }
      const files = `${DOWNLOADS}/${REPO}/releases/download/${encodeURIComponent(release.tag_name)}`
      if (!(await this.hasFiles(files))) {
        log({ kind: 'info', summary: `${latest} is out on the ${channel} channel, but its files for this system aren't up yet` })
        this.set({ status: 'not-ready', latestVersion: latest, releaseUrl: release.html_url, checkedAt: Date.now() })
        return
      }
      log({ kind: 'info', summary: `Update available on the ${channel} channel: ${current} → ${latest}` })
      this.set({ status: 'available', latestVersion: latest, releaseUrl: release.html_url, checkedAt: Date.now() })
      if (!this.state.canInstall) return
      autoUpdater.setFeedURL({ provider: 'generic', url: files })
      autoUpdater.allowPrerelease = true
      autoUpdater.allowDowngrade = false
      await autoUpdater.checkForUpdates()
    } catch (e) {
      this.set({ status: 'error', error: (e as Error).message, checkedAt: Date.now() })
    }
  }

  /** Releases start with the Windows files; Linux and macOS are added when their builds finish. */
  private async hasFiles(files: string): Promise<boolean> {
    const name = process.platform === 'darwin' ? 'latest-mac.yml' : process.platform === 'linux' ? 'latest-linux.yml' : 'latest.yml'
    const res = await fetch(`${files}/${name}`, { method: 'HEAD' })
    return res.status !== 404
  }

  private async latestRelease(channel: UpdateChannel): Promise<Release | null> {
    const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'Switchboard-updater' }
    const url = channel === 'stable' ? `${API}/repos/${REPO}/releases/latest` : `${API}/repos/${REPO}/releases?per_page=30`
    const res = await fetch(url, { headers })
    if (res.status === 404) {
      // Either nothing is released yet, or the repository is private (GitHub hides it entirely).
      const repo = await fetch(`${API}/repos/${REPO}`, { headers })
      if (repo.status === 404) throw new Error('Can’t see the Switchboard repository on GitHub. Updates only work while it’s public.')
      return null
    }
    if (res.status === 403 || res.status === 429) throw new Error('GitHub is rate-limiting update checks. Try again later.')
    if (!res.ok) throw new Error(`GitHub answered ${res.status} when checking for updates.`)
    if (channel === 'stable') return (await res.json()) as Release
    const list = ((await res.json()) as Release[]).filter((r) => !r.draft && versionOf(r.tag_name))
    list.sort((a, b) => semver.rcompare(versionOf(a.tag_name)!, versionOf(b.tag_name)!))
    return list[0] ?? null
  }

  /** Restart into the downloaded update, or open the release page when this build can't install it. */
  install(): void {
    if (this.state.status === 'ready') {
      log({ kind: 'info', summary: `Restarting to install ${this.state.latestVersion}` })
      setImmediate(() => autoUpdater.quitAndInstall())
      return
    }
    if (this.state.releaseUrl) void shell.openExternal(this.state.releaseUrl)
  }
}

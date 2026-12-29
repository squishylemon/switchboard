// Updates from the GitHub releases the release workflow publishes.
//
//   stable   the newest full release (a version bump in package.json)
//   nightly  the newest release of any kind, including the pre-release built from every push to main
//
// Each edition has its own: v0.3.0 is Switchboard, lite-v0.3.0 is Switchboard Lite.
//
// Switchboard picks the release itself from the GitHub API, then points electron-updater's generic
// provider at that release's files (latest.yml and the installer) to download it. It installs without
// any of the installer's windows (build/installer.nsh): from the "Restart and update" button, or before
// the window opens the next time Switchboard starts. Builds that can't replace themselves (macOS
// without a Developer ID signature, the .deb, running from source) only say an update exists and link
// to its release page.
import { app, shell, type BrowserWindow } from 'electron'
import { autoUpdater } from 'electron-updater'
import { execFile, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { rm } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import semver from 'semver'
import { APP_ID, APP_NAME, LITE, TAG_PREFIX } from '../shared/edition'
import type { UpdateChannel, UpdateState } from '../shared/types'
import { emit } from './events'
import { standIn } from './lab'
import { log } from './log'
import { store } from './store'

const REPO = 'squishylemon/switchboard'
// Tests put a local server here. An installed Switchboard doesn't.
const API = standIn('SWITCHBOARD_UPDATE_API') || 'https://api.github.com'
const DOWNLOADS = standIn('SWITCHBOARD_UPDATE_DOWNLOADS') || 'https://github.com'
const CHECK_EVERY_MS = 6 * 60 * 60 * 1000
/** Sooner, while a release is out but this system's files are still being built. */
const NOT_READY_MS = 30 * 60 * 1000
const FIRST_CHECK_MS = 15 * 1000
/** How long the window waits, when Switchboard starts, to hear whether there's an update. */
const LAUNCH_CHECK_MS = 3000
/** While it waits for a download: give up when nothing has arrived for this long. */
const STALLED_MS = 20 * 1000
/** How long Switchboard stays after it started the installer, which then has its own card on the screen. */
const HAND_OVER_MS = 1000
/** An update that didn't install isn't tried again at launch for a day. The button always works. */
const RETRY_MS = 24 * 60 * 60 * 1000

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

/** The version in a release's tag, or null when it's the other edition's (or no version at all). */
const versionOf = (tag: string) => (tag.startsWith(TAG_PREFIX) ? semver.valid(tag.slice(TAG_PREFIX.length)) : null)

const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))

/**
 * Whether this copy was installed for everybody on the computer. Only an administrator can change it
 * then. The installer keeps where it put the app under a UUID that electron-builder makes from the ID.
 */
function installedForAll(): Promise<boolean> {
  if (process.platform !== 'win32' || !app.isPackaged) return Promise.resolve(false)
  const h = createHash('sha1').update(Buffer.from('50e065bc313411e69bab38c9862bdaf3', 'hex')).update(APP_ID).digest()
  h[6] = (h[6] & 0x0f) | 0x50
  h[8] = (h[8] & 0x3f) | 0x80
  const guid = h.toString('hex').slice(0, 32).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5')
  const here = dirname(process.execPath).toLowerCase()
  return new Promise((done) => {
    execFile(join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'reg.exe'), ['query', `HKLM\\Software\\${guid}`, '/v', 'InstallLocation', '/reg:64'], { windowsHide: true }, (e, out) => {
      done(!e && out.toLowerCase().split(/\r?\n/).some((line) => line.trim().endsWith(here)))
    })
  })
}

async function isOneOf(file: string, sums: string[]): Promise<boolean> {
  try {
    const h = createHash('sha512')
    for await (const part of createReadStream(file)) h.update(part as Buffer)
    return sums.includes(h.digest('base64'))
  } catch {
    return false
  }
}

export class Updater {
  private state: UpdateState
  private timer: NodeJS.Timeout | null = null
  private checking: Promise<void> | null = null
  /** The installer that was downloaded. */
  private file: string | null = null
  /** What the release says it should be (SHA-512). */
  private sums: string[] = []
  private watching = new Set<(s: UpdateState) => void>()
  private skipped: (() => void) | null = null

  constructor() {
    this.state = {
      status: 'idle',
      channel: store.data.settings.updateChannel,
      currentVersion: app.getVersion(),
      latestVersion: null,
      releaseUrl: null,
      progress: null,
      canInstall: canInstall(),
      asksWindows: false,
      error: null,
      checkedAt: null
    }
    void installedForAll().then((asksWindows) => asksWindows && this.set({ asksWindows }))
    autoUpdater.autoDownload = true
    // Not when Switchboard quits: that can be because the computer is shutting down, which would stop
    // the installer halfway. The next start does it.
    autoUpdater.autoInstallOnAppQuit = false
    autoUpdater.logger = {
      info: (m: unknown) => log({ kind: 'info', summary: `Updater: ${String(m)}` }),
      warn: (m: unknown) => log({ kind: 'warn', summary: `Updater: ${String(m)}` }),
      error: (m: unknown) => log({ kind: 'error', summary: `Updater: ${String(m)}` }),
      debug: () => {}
    }
    autoUpdater.on('download-progress', (p) => this.set({ status: 'downloading', progress: Math.round(p.percent) }))
    autoUpdater.on('update-downloaded', (info) => {
      this.file = info.downloadedFile
      this.sums = info.files.map((f) => f.sha512)
      this.set({ status: 'ready', progress: 100, latestVersion: info.version })
    })
    autoUpdater.on('error', (e) => this.set({ status: 'error', progress: null, error: e?.message ?? String(e) }))
  }

  get(): UpdateState {
    return this.state
  }

  private set(patch: Partial<UpdateState>): void {
    this.state = { ...this.state, ...patch }
    emit({ type: 'update', state: this.state })
    for (const look of [...this.watching]) look(this.state)
  }

  /** Start (or restart) the background checks, following the current settings. */
  schedule(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    if (!store.data.settings.autoUpdate) return
    const next = () => (this.state.status === 'not-ready' ? NOT_READY_MS : CHECK_EVERY_MS)
    const run = (delay: number) => {
      this.timer = setTimeout(() => {
        this.check().finally(() => run(next()))
      }, delay)
      this.timer.unref()
    }
    const justChecked = !!this.state.checkedAt && Date.now() - this.state.checkedAt < 60 * 1000
    run(justChecked ? next() : FIRST_CHECK_MS)
  }

  /** The channel changed: forget what the old one found and look again. */
  setChannel(channel: UpdateChannel): void {
    if (['downloading', 'ready', 'installing'].includes(this.state.status)) {
      // An update from the other channel is already on its way; keep it rather than throw it away.
      this.set({ channel })
      return
    }
    this.set({ channel, status: 'idle', latestVersion: null, releaseUrl: null, error: null })
    void this.check()
  }

  check(): Promise<void> {
    if (['downloading', 'ready', 'installing'].includes(this.state.status)) return Promise.resolve()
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
    // What GitHub calls the latest release is always the full edition's.
    const latest = channel === 'stable' && !LITE
    const url = latest ? `${API}/repos/${REPO}/releases/latest` : `${API}/repos/${REPO}/releases?per_page=50`
    const res = await fetch(url, { headers })
    if (res.status === 404) {
      // Either nothing is released yet, or the repository is private (GitHub hides it entirely).
      const repo = await fetch(`${API}/repos/${REPO}`, { headers })
      if (repo.status === 404) throw new Error('Can’t see the Switchboard repository on GitHub. Updates only work while it’s public.')
      return null
    }
    if (res.status === 403 || res.status === 429) throw new Error('GitHub is rate-limiting update checks. Try again later.')
    if (!res.ok) throw new Error(`GitHub answered ${res.status} when checking for updates.`)
    if (latest) return (await res.json()) as Release
    const list = ((await res.json()) as Release[]).filter((r) => !r.draft && versionOf(r.tag_name) && (channel === 'nightly' || !r.prerelease))
    list.sort((a, b) => semver.rcompare(versionOf(a.tag_name)!, versionOf(b.tag_name)!))
    return list[0] ?? null
  }

  /** The user went on with something else while the small window was open. */
  leftAlone = false

  /**
   * While Switchboard starts: when there's a newer version, install it before the window opens.
   * `open` shows how far it is. Resolves to true when Switchboard is about to quit for it.
   */
  async atLaunch(open: () => BrowserWindow): Promise<boolean> {
    // Right after an update there's nothing newer, and no reason to wait.
    if (!store.data.settings.autoUpdate || !this.state.canInstall || process.argv.includes('--updated')) return false
    await Promise.race([this.check(), sleep(LAUNCH_CHECK_MS)])
    const { status, latestVersion } = this.state
    if (!['available', 'downloading', 'ready'].includes(status)) return false
    const tried = store.data.updateTried
    if (tried?.version === latestVersion && Date.now() - tried!.at < RETRY_MS) {
      log({ kind: 'warn', summary: `${latestVersion} didn’t install last time, so Switchboard starts without it` })
      return false
    }
    const win = open()
    const skipped = new Promise<false>((done) => (this.skipped = () => done(false)))
    // Closing it closes Switchboard, whose own window hasn't opened yet.
    win.once('closed', () => this.skipped && app.quit())
    let going = false
    try {
      if (await Promise.race([this.downloaded(), skipped])) {
        await this.install()
        going = true
      }
    } catch (e) {
      log({ kind: 'warn', summary: (e as Error).message })
    }
    this.skipped = null
    if (!going && !win.isDestroyed()) {
      this.leftAlone = !win.isFocused()
      win.destroy()
    }
    return going
  }

  /** Somebody would rather have the window now. The download carries on, and the button installs it. */
  skip(): void {
    this.skipped?.()
  }

  /** Whether the download that's under way gets here. */
  private downloaded(): Promise<boolean> {
    return new Promise((done) => {
      let stalled: NodeJS.Timeout | undefined
      const finish = (ok: boolean) => {
        clearTimeout(stalled)
        this.watching.delete(look)
        done(ok)
      }
      const look = (s: UpdateState) => {
        clearTimeout(stalled)
        if (s.status === 'available' || s.status === 'downloading') stalled = setTimeout(() => finish(false), STALLED_MS)
        else finish(s.status === 'ready')
      }
      this.watching.add(look)
      look(this.state)
    })
  }

  /**
   * Quit, install the downloaded update without any windows, and start again. When this build can't do
   * that, open the release page. Throws, with Switchboard still running, when the installer can't start.
   */
  async install(): Promise<void> {
    if (this.state.status !== 'ready' || !this.file) {
      if (this.state.releaseUrl) void shell.openExternal(this.state.releaseUrl)
      return
    }
    const version = this.state.latestVersion!
    // It can have been lying there for hours, in a folder any program of the user can write to.
    if (!(await isOneOf(this.file, this.sums))) {
      await rm(this.file, { force: true }).catch(() => {})
      this.file = null
      const error = 'The downloaded update changed after the download, so Switchboard didn’t install it. Check for updates to download it again.'
      this.set({ status: 'error', progress: null, error })
      throw new Error(error)
    }
    log({ kind: 'info', summary: `Restarting to install ${version}` })
    store.data.updateTried = { version, at: Date.now() }
    store.flush()
    this.set({ status: 'installing' })
    try {
      if (process.platform === 'win32') await this.runInstaller(this.file)
    } catch (e) {
      this.set({ status: 'ready' })
      throw e
    }
    if (process.platform === 'win32') {
      await sleep(HAND_OVER_MS)
      return app.quit()
    }
    // The new AppImage starts before this one is gone.
    app.releaseSingleInstanceLock()
    autoUpdater.quitAndInstall(true, true)
  }

  private async runInstaller(file: string): Promise<void> {
    const args = ['--updated', '/S', '--force-run']
    if (await installedForAll()) {
      // Ask for permission while Switchboard is still open, so it can stay open when the answer is no.
      const allowed = await new Promise<boolean>((done) => execFile(join(process.resourcesPath, 'elevate.exe'), [file, ...args], { windowsHide: true }, (e) => done(!e)))
      if (!allowed) throw new Error(`${APP_NAME} is installed for everyone on this computer, so Windows has to allow the update. It didn’t, so nothing changed.`)
      return
    }
    await new Promise<void>((done, fail) => {
      const p = spawn(file, args, { detached: true, stdio: 'ignore' })
      p.once('error', (e) => fail(new Error(`The update couldn’t start: ${e.message}`)))
      p.once('spawn', () => {
        p.unref()
        done()
      })
    })
  }
}

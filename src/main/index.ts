import { app, BrowserWindow, dialog, ipcMain, Notification, powerSaveBlocker, shell } from 'electron'
import { basename, join } from 'node:path'
import { APP_ID, APP_NAME, LITE } from '../shared/edition'
import { toolSummary } from '../shared/tools'
import { existsSync } from 'node:fs'
import { connectorLabel, toolLabel } from '../shared/connectors'
import type { Candidate } from '../shared/office'
import { DEFAULT_MODELS, NEWEST_MODELS, type ConnectorInput, type Effort, type ModelOption, type PermissionDecision, type ProjectInput, type SendRequest, type SessionPrefs, type Settings } from '../shared/types'
import { AccountManager } from './accounts'
import { emit } from './events'
import { Extensions } from './extensions'
import { allLogs, log } from './log'
import { claudeVersion, dataDir, findClaude } from './paths'
import semver from 'semver'
import { Installer, updateClaude } from './installer'
import { clearMcpConfigFiles } from './mcp'
import { lineCounts, pruneMediaCache, registerMediaScheme, serveMedia } from './media'
import { assignProject, listProjects, removeProject, saveProject } from './projects'
import { NoOffice } from './noOffice'
import type { Office } from './office'
import { Offices } from './offices'
import { SessionRunner } from './runner'
import { listSessions, loadAgentTranscript, loadTranscript } from './sessions'
import { openSplash } from './splash'
import { store } from './store'
import { deleteTheme, exportTheme, importTheme, listThemes, saveTheme, themesDir, watchThemes } from './themes'
import { startDictation, stopDictationHelper } from './dictation'
import { Updater } from './updater'
// electron-vite copies the file into out/ (which is what gets packaged) and resolves this to its path
// there. Keep it out of resources/: electron-vite treats that as a public dir and leaves files in place.
import windowIcon from './assets/icon.png?asset'

// Two at a time would overwrite each other's data. That goes for the two editions as well, because
// they keep it in the same folder.
const alone = app.requestSingleInstanceLock({ app: APP_NAME })
if (!alone) {
  console.log(`Switchboard is already open with the data in ${dataDir()}. Set SWITCHBOARD_DATA_DIR to open another one with data of its own.`)
  app.exit()
}

// Windows takes the taskbar icon and the name on notifications from the Start menu shortcut with this
// ID, so it has to be the one the installer gave it. Electron adds a shortcut for any app that shows a
// notification, so running from source needs another ID: with the same one, the installed app would
// get the icon of node_modules' electron.exe.
if (process.platform === 'win32') app.setAppUserModelId(app.isPackaged ? APP_ID : `${APP_ID}.dev`)

registerMediaScheme()

let claudePath: string | null = null
let claudeVer: string | null = null
let models: ModelOption[] = DEFAULT_MODELS

const outdated = () => {
  const v = semver.coerce(claudeVer)
  return !!v && semver.lt(v, NEWEST_MODELS.since)
}
const appInfo = () => ({ claudePath, claudeVersion: claudeVer, claudeOutdated: outdated(), dataDir: dataDir(), platform: process.platform })

function detectClaude(): void {
  claudePath = findClaude(store.data.settings.claudePath)
  claudeVer = claudeVersion(claudePath)
  log({ kind: claudePath ? 'info' : 'error', summary: claudePath ? `Using ${claudePath} (${claudeVer ?? 'version unknown'})` : 'Claude Code CLI not found' })
  emit({ type: 'info', info: appInfo() })
}

const installer = new Installer((ok) => {
  detectClaude()
  if (!claudePath) {
    return ok
      ? 'The installer finished, but Switchboard still can’t find claude. Use “Locate claude…” to point to it.'
      : null
  }
  accounts.refreshAll()
  return null
})

let updatingClaude: Promise<string> | null = null
/** Update the CLI, then ask each account again which models it offers. Returns the version now installed. */
function runClaudeUpdate(): Promise<string> {
  if (!claudePath) return Promise.reject(new Error('Claude Code isn’t installed.'))
  const before = claudeVer
  updatingClaude ??= updateClaude(claudePath)
    .then(() => {
      detectClaude()
      if (claudeVer !== before) accounts.refreshAll()
      return claudeVer ?? 'version unknown'
    })
    .finally(() => (updatingClaude = null))
  return updatingClaude
}

const CLAUDE_UPDATE_EVERY_MS = 6 * 60 * 60 * 1000
const CLAUDE_UPDATE_BUSY_MS = 10 * 60 * 1000
let claudeUpdateTimer: NodeJS.Timeout | null = null
/** Check for a newer Claude Code soon after startup and every 6 hours, but never while a session is working. */
function scheduleClaudeUpdates(delay = 20 * 1000): void {
  if (claudeUpdateTimer) clearTimeout(claudeUpdateTimer)
  claudeUpdateTimer = null
  // Respect Claude Code's own switch for turning updates off.
  if (!store.data.settings.autoUpdateClaude || process.env.DISABLE_AUTOUPDATER || process.env.DISABLE_UPDATES) return
  claudeUpdateTimer = setTimeout(() => {
    if (runner.anyWorking()) return scheduleClaudeUpdates(CLAUDE_UPDATE_BUSY_MS)
    // A failure is in the command log; there's nothing for the user to do about it now.
    void (claudePath ? runClaudeUpdate().catch(() => {}) : Promise.resolve()).finally(() => scheduleClaudeUpdates(CLAUDE_UPDATE_EVERY_MS))
  }, delay)
}

const accounts = new AccountManager(() => claudePath)
const runner = new SessionRunner(accounts, () => claudePath, () => claudeVer)
const offices = LITE ? null : new Offices(accounts, () => claudePath)
runner.office = offices ?? new NoOffice()
const extensions = new Extensions(accounts, runner, () => claudePath)
const updater = new Updater()
accounts.onModels = (m) => {
  if (!m.length) return
  models = m
  emit({ type: 'models', models })
}

// While Claude is working, stop the computer sleeping: sleep drops the CLI's connection
// mid-turn and long jobs fail. The screen can still turn off.
let awakeBlocker: number | null = null
function updateKeepAwake(working: boolean): void {
  const want = working && store.data.settings.keepAwake
  if (want && awakeBlocker === null) {
    awakeBlocker = powerSaveBlocker.start('prevent-app-suspension')
    log({ kind: 'info', summary: 'Keeping the computer awake while Claude works' })
  } else if (!want && awakeBlocker !== null) {
    powerSaveBlocker.stop(awakeBlocker)
    awakeBlocker = null
    log({ kind: 'info', summary: 'Nothing running; the computer can sleep again' })
  }
}
runner.onWorkingChange = updateKeepAwake

// Tell the user when a session needs approval and Switchboard isn't in front.
const activeNotes = new Set<Notification>()
runner.onPermissionRequest = (pr, cwd) => {
  const win = BrowserWindow.getAllWindows()[0]
  if (!win || (win.isFocused() && !win.isMinimized())) return
  win.flashFrame(true)
  if (!store.data.settings.notifyOnPermission || !Notification.isSupported()) return
  const title = listSessions().find((s) => s.id === pr.sessionId)?.title ?? basename(cwd)
  const what =
    pr.elicit ? `${connectorLabel(pr.elicit.server)} has a question for you`
      : pr.toolName === 'AskUserQuestion' ? 'Claude has a question for you'
      : pr.toolName === 'ExitPlanMode' ? 'Claude wants you to approve a plan'
      : `Allow ${pr.displayName ?? toolLabel(pr.toolName)}${toolSummary(pr.toolName, pr.input) ? ': ' + toolSummary(pr.toolName, pr.input).slice(0, 120) : ''}?`
  const note = new Notification({ title: `${title} needs your approval`, body: what, silent: false })
  activeNotes.add(note) // keep a reference so the click handler isn't garbage-collected
  const done = () => activeNotes.delete(note)
  note.on('click', () => {
    done()
    if (win.isMinimized()) win.restore()
    win.show()
    win.focus()
    emit({ type: 'focusSession', sessionId: pr.sessionId })
  })
  note.on('close', done)
  note.show()
}

const TITLEBAR_HEIGHT = 40

let mainWindow: BrowserWindow | null = null
/** False while an update installs before the window opens. */
let opened = false

app.on('second-instance', (_e, _argv, _cwd, other) => {
  if (opened && !mainWindow) return createWindow(true)
  const win = opened ? mainWindow : BrowserWindow.getAllWindows().find((w) => w.isVisible())
  if (!win) return
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
  const name = (other as { app?: string } | null)?.app
  if (name && name !== APP_NAME) emit({ type: 'notice', text: `${name} uses the same accounts and sessions, so only one of the two can be open. Close ${APP_NAME} first.` })
})

function createWindow(show: boolean): void {
  // No system title bar: the app draws its own top bar and the theme colours the window buttons.
  const chrome =
    process.platform === 'darwin'
      ? { titleBarStyle: 'hiddenInset' as const, trafficLightPosition: { x: 14, y: 13 } }
      : { titleBarStyle: 'hidden' as const, titleBarOverlay: { ...store.data.ui.titleBar, height: TITLEBAR_HEIGHT } }
  // Installed Windows and macOS builds take the icon from the .exe / .app. Linux windows, and the
  // dev electron.exe on Windows, would otherwise show the default Electron icon.
  const icon = process.platform === 'linux' || (process.platform === 'win32' && !app.isPackaged) ? { icon: windowIcon } : {}
  const win = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 960,
    minHeight: 600,
    show,
    title: APP_NAME,
    backgroundColor: store.data.ui.background,
    autoHideMenuBar: true,
    ...chrome,
    ...icon,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (e, url) => {
    if (url !== win.webContents.getURL()) {
      e.preventDefault()
      if (/^https?:\/\//.test(url)) shell.openExternal(url)
    }
  })
  win.on('focus', () => win.flashFrame(false))
  win.on('closed', () => mainWindow === win && (mainWindow = null))
  mainWindow = win
  if (process.env.ELECTRON_RENDERER_URL) win.loadURL(process.env.ELECTRON_RENDERER_URL)
  else win.loadFile(join(__dirname, '../renderer/index.html'))
}

function handle(channel: string, fn: (...args: any[]) => any): void {
  ipcMain.handle(channel, async (_e, ...args) => {
    try {
      return { ok: true, value: await fn(...args) }
    } catch (err) {
      return { ok: false, error: (err as Error).message }
    }
  })
}

/** What the office view asks for; every call says about which office. Switchboard Lite has none. */
function registerOffice(offices: Offices): void {
  handle('offices:list', () => offices.list())
  handle('office:assign', (sessionId: string, on: boolean) => offices.assign(sessionId, on === true))
  handle('office:watch', (id: string, on: boolean) => offices.watch(id, on === true))
  const on = (channel: string, fn: (o: Office, ...args: any[]) => unknown) => handle(`office:${channel}`, (id: string, ...args: any[]) => fn(offices.at(id), ...args))
  on('state', (o) => o.state())
  on('live', (o) => o.liveNow())
  on('found', (o, name: string) => o.found(name))
  on('reset', (o) => o.reset())
  on('change', (o, patch: Parameters<Office['change']>[0]) => o.change(patch))
  on('compact', (o) => o.compact())
  on('buy', (o, p: Parameters<Office['buy']>[0]) => o.buy(p))
  on('move', (o, item: string, x: number, y: number, turn: number, tint?: number) => o.move(item, x, y, turn, tint))
  on('sell', (o, item: string) => o.sell(item))
  on('decorate', (o, what: 'wall' | 'floor', n: number) => o.decorate(what, n))
  on('expand', (o) => o.expand())
  on('gear', (o, ...a: Parameters<Office['gear']>) => o.gear(...a))
  on('car', (o, ...a: Parameters<Office['car']>) => o.car(...a))
  on('tune', (o, ...a: Parameters<Office['tune']>) => o.tune(...a))
  on('hire', (o, c: Candidate, terms: { model: string; effort: Effort; pay?: number }) => o.hire(c, terms))
  on('worker', (o, id: string, patch: Parameters<Office['changeWorker']>[1]) => o.changeWorker(id, patch))
  on('raise', (o, id: string, answer: 'accept' | 'refuse' | 'counter', offer?: number) => o.answerRaise(id, answer, offer))
  on('letGo', (o, id: string) => o.letGo(id))
  on('feedback', (o, id: string, kind: 'applause' | 'criticism', text: string, jobId: string | null, redo?: boolean) => o.feedback(id, kind, text, jobId, redo))
  on('forget', (o, id: string, feedbackId: string) => o.forget(id, feedbackId))
  on('thoughts', (o, id: string) => o.thoughtsOf(id))
  on('papers', (o, id: string) => o.filePapers(id))
  on('job', (o, id: string) => o.job(id))
  on('did', (o, id: string, gives: Parameters<Office['did']>[1]) => o.did(id, gives))
  on('collect', (o) => o.collect())
  on('pay', (o, id: string) => o.pay(id))
  on('bills', (o) => o.payBills())
  on('net', (o, who: string) => o.net.of(who))
  on('talked', (o, ...a: Parameters<Office['talked']>) => o.talked(...a))
  on('wire', (o, what: string) => o.wire(what))
  on('repo', (o) => o.repo())
  on('repoFile', (o, path: string) => o.repoFile(path))
  on('portfolio', (o, who: string) => o.portfolio(who))
}

function registerIpc(): void {
  handle('app:info', () => appInfo())
  handle('cli:detect', () => {
    detectClaude()
    if (claudePath) accounts.refreshAll()
    return appInfo()
  })
  handle('cli:installState', () => installer.state)
  handle('cli:install', () => installer.run())
  handle('cli:update', () => runClaudeUpdate())
  handle('settings:get', () => store.data.settings)
  handle('settings:set', (patch: Partial<Settings>) => {
    const before = store.data.settings
    if (patch.officeMode !== 'separate' && patch.officeMode !== 'shared') delete patch.officeMode
    store.data.settings = { ...before, ...patch }
    store.save()
    if (patch.claudePath !== undefined && patch.claudePath !== before.claudePath) detectClaude()
    if (patch.usagePollMinutes !== undefined) accounts.startPolling()
    if (patch.autoAllow) runner.applyAutoAllowToPending()
    if (patch.autoContinue === false) runner.cancelContinuing()
    if (patch.keepAwake !== undefined) updateKeepAwake(runner.anyWorking())
    if (patch.updateChannel !== undefined && patch.updateChannel !== before.updateChannel) updater.setChannel(patch.updateChannel)
    if (patch.autoUpdate !== undefined && patch.autoUpdate !== before.autoUpdate) updater.schedule()
    if (patch.autoUpdateClaude !== undefined && patch.autoUpdateClaude !== before.autoUpdateClaude) scheduleClaudeUpdates()
    if (patch.officeMode && patch.officeMode !== before.officeMode) offices?.modeChanged()
    if (patch.sharedDir !== undefined && patch.sharedDir !== before.sharedDir) {
      for (const a of accounts.accounts) accounts.prepare(a)
      runner.emitSessions()
    }
    emit({ type: 'settings', settings: store.data.settings })
    return store.data.settings
  })
  handle('models:list', () => models)
  handle('update:state', () => updater.get())
  handle('update:check', () => updater.check())
  handle('update:install', () => updater.install())
  handle('update:skip', () => updater.skip())
  handle('update:from', () => {
    const v = updatedFrom
    updatedFrom = null
    return v
  })

  handle('accounts:list', () => accounts.views())
  handle('accounts:add', (label: string) => {
    const acc = accounts.add(label)
    accounts.login(acc.id)
    return acc.id
  })
  handle('accounts:login', (id: string) => accounts.login(id))
  handle('accounts:logout', (id: string) => accounts.logout(id))
  handle('accounts:remove', async (id: string) => {
    runner.leaveAccount(id)
    await accounts.remove(id)
  })
  handle('accounts:update', (id: string, patch: { label?: string; enabled?: boolean }) => accounts.update(id, patch))
  handle('accounts:move', (id: string, delta: number) => accounts.move(id, delta))
  handle('accounts:refresh', (id?: string) => (id ? accounts.refresh(id) : accounts.refreshAll()))

  handle('sessions:list', () => listSessions())
  handle('sessions:load', (id: string) => loadTranscript(id))
  handle('sessions:loadAgent', (id: string, toolUseId: string) => loadAgentTranscript(id, toolUseId))
  handle('sessions:stopAgent', (id: string, toolUseId: string) => runner.stopAgent(id, toolUseId))
  handle('sessions:send', (req: SendRequest) => {
    store.data.settings.lastCwd = req.cwd
    store.save()
    return runner.send(req)
  })
  handle('sessions:interrupt', (id: string) => runner.interrupt(id))
  handle('sessions:prefs', (id: string, patch: Partial<SessionPrefs>) => runner.setPrefs(id, patch))
  handle('sessions:continueNow', (id: string) => runner.continueNow(id))
  handle('sessions:cancelContinue', (id: string) => runner.cancelContinue(id))
  handle('sessions:permission', (sid: string, rid: string, decision: PermissionDecision) => runner.respondPermission(sid, rid, decision))
  handle('sessions:runtimes', () => runner.runtimes())

  handle('projects:list', () => listProjects())
  handle('projects:save', (id: string | null, input: ProjectInput) => saveProject(id, input))
  handle('projects:remove', (id: string) => removeProject(id))
  handle('projects:assign', (sessionId: string, projectId: string) => assignProject(sessionId, projectId))

  handle('extensions:open', (accountId: string, cwd: string, sessionId?: string) => extensions.open(accountId, cwd, sessionId))
  handle('extensions:close', () => extensions.close())
  handle('extensions:toggle', (name: string, on: boolean) => extensions.toggle(name, on))
  handle('extensions:signIn', (name: string) => extensions.signIn(name))
  handle('extensions:signOut', (name: string) => extensions.signOut(name))
  handle('extensions:reconnect', (name: string) => extensions.reconnect(name))
  handle('extensions:add', (input: ConnectorInput) => extensions.add(input))
  handle('extensions:remove', (name: string) => extensions.remove(name))
  handle('extensions:plugin', (action: 'install' | 'uninstall' | 'enable' | 'disable' | 'update', id: string) => extensions.plugin(action, id))
  handle('extensions:search', (query: string) => extensions.search(query))
  handle('extensions:addMarketplace', (source: string) => extensions.addMarketplace(source))
  handle('extensions:commands', (accountId: string | null, cwd: string) => extensions.commands(accountId, cwd))

  if (offices) registerOffice(offices)

  handle('files:lineCounts', (paths: string[]) => lineCounts(paths))
  handle('log:list', () => allLogs())
  handle('dialog:folder', async (defaultPath?: string) => {
    const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
    const r = await dialog.showOpenDialog(win, {
      properties: ['openDirectory'],
      defaultPath: defaultPath && existsSync(defaultPath) ? defaultPath : undefined
    })
    return r.canceled ? null : r.filePaths[0]
  })
  handle('dialog:file', async () => {
    const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
    const r = await dialog.showOpenDialog(win, { properties: ['openFile'] })
    return r.canceled ? null : r.filePaths[0]
  })
  handle('shell:openPath', (p: string) => shell.openPath(p))

  // Window chrome follows the theme: the window buttons' colours and the background shown while loading.
  handle('win:chrome', (c: { background: string; color: string; symbolColor: string }) => {
    const hex = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i
    if (![c.background, c.color, c.symbolColor].every((v) => hex.test(v))) return
    store.data.ui = { background: c.background, titleBar: { color: c.color, symbolColor: c.symbolColor } }
    store.save()
    for (const win of BrowserWindow.getAllWindows()) {
      win.setBackgroundColor(c.background)
      if (process.platform !== 'darwin') {
        try {
          win.setTitleBarOverlay({ color: c.color, symbolColor: c.symbolColor, height: TITLEBAR_HEIGHT })
        } catch {
          /* no overlay on this platform */
        }
      }
    }
  })

  const focused = () => BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
  handle('themes:list', () => listThemes())
  handle('themes:save', (id: string | null, data: unknown) => saveTheme(id, data))
  handle('themes:delete', (id: string) => deleteTheme(id))
  handle('themes:import', () => importTheme(focused()))
  handle('themes:export', (data: unknown, name: string) => exportTheme(focused(), data, name))
  handle('themes:folder', () => themesDir())

  handle('dictation:start', () => startDictation())
}

/** After an update, the version before it, for the list of what's new. '' for 0.2.1 and older, which didn't note theirs. */
let updatedFrom: string | null = null
const ranBefore = store.data.lastVersion ?? (store.isNew ? app.getVersion() : '')
if (!semver.valid(ranBefore) || semver.gt(app.getVersion(), ranBefore)) updatedFrom = ranBefore

app.whenReady().then(async () => {
  if (!alone) return
  registerIpc()
  serveMedia()
  // A newer version installs before the window opens. The window loads in the meantime, so looking for
  // one takes no extra time. Claude Code has to wait: an update would stop it halfway.
  const updating = updater.atLaunch(openSplash)
  detectClaude()
  pruneMediaCache()
  clearMcpConfigFiles()
  createWindow(false)
  if (await updating) return
  opened = true
  mainWindow?.show()
  store.data.lastVersion = app.getVersion()
  store.save()
  void accounts.finishRemoving()
  for (const a of accounts.accounts) {
    try {
      accounts.prepare(a)
    } catch (e) {
      log({ kind: 'error', accountId: a.id, summary: (e as Error).message })
    }
  }
  if (claudePath) accounts.refreshAll()
  accounts.startPolling()
  setTimeout(() => runner.startContinuing(), 10_000)
  watchThemes()
  updater.schedule()
  scheduleClaudeUpdates()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow(true)
  })
})

app.on('before-quit', () => {
  if (claudeUpdateTimer) clearTimeout(claudeUpdateTimer)
  stopDictationHelper()
  extensions.stop()
  offices?.stop()
  runner.shutdown()
  store.flush()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

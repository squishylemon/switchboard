import { app, BrowserWindow, dialog, ipcMain, Notification, powerSaveBlocker, session, shell, type IpcMainInvokeEvent } from 'electron'
import { basename, dirname, isAbsolute, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { APP_ID, APP_NAME, LITE } from '../shared/edition'
import { OUTSIDE, toolSummary } from '../shared/tools'
import { existsSync, statSync } from 'node:fs'
import { connectorLabel, toolLabel } from '../shared/connectors'
import type { Candidate, NotesAsk } from '../shared/office'
import { DEFAULT_MODELS, NEWEST_MODELS, type ConnectorInput, type EditAction, type Effort, type ModelOption, type PermissionDecision, type ProjectInput, type SendRequest, type SessionPrefs, type TaskShell } from '../shared/types'
import { AccountManager } from './accounts'
import { endAllProcesses } from './cli'
import { emit } from './events'
import { Extensions } from './extensions'
import { standIn } from './lab'
import { allLogs, log } from './log'
import { dropLogins } from './logins'
import { isOutside } from './outside'
import { inFolder, samePage, toOpen } from './page'
import { claudeVersion, dataDir, findClaude } from './paths'
import semver from 'semver'
import { Installer, updateClaude } from './installer'
import { clearMcpConfigFiles } from './mcp'
import { lineCounts, pruneMediaCache, registerMediaScheme, serveMedia } from './media'
import { showQuietly, startedByAgent, toFront } from './front'
import { endOwnWork, ownText, setOwnWork } from './ownWork'
import { assignProject, listProjects, removeProject, saveProject } from './projects'
import { NoOffice } from './noOffice'
import type { Office } from './office'
import { Offices } from './offices'
import { Network } from './network'
import { Ports } from './ports'
import type { NetworkPatch } from '../shared/network'
import { cleanFormats, fmtDate, setFormats } from '../shared/format'
import { SEASON_CHOICES } from '../shared/season'
import { OUTREACH_TASKS, type OutreachTask } from '../shared/outreach'
import { Boards } from './board'
import { BoardTools } from './board/tools'
import { Outreach } from './outreach'
import { OutreachAgents } from './outreach/agents'
import { SessionRunner } from './runner'
import { listSessions, loadAgentTranscript, loadTranscript } from './sessions'
import { openSplash } from './splash'
import { applySpelling, edit, forgetWord, learnNames, learnWord, spelling, startSpelling, watchFields } from './spelling'
import { readRegion, region } from './region'
import { knownSettings } from './settings'
import { defaults, store } from './store'
import { tokens } from './tokens'
import { shells } from './tasks'
import { folderDecide, folderLook } from './trust'
import { deleteTheme, exportTheme, importTheme, listThemes, saveTheme, themesDir, watchThemes } from './themes'
import { startDictation, stopDictationHelper } from './dictation'
import { Updater } from './updater'
import { Videos } from './video'
import { VideoShelf } from './video/shelf'
import { canShootWindows } from './video/shots'
// electron-vite copies the file into out/ (which is what gets packaged) and resolves this to its path
// there. Keep it out of resources/: electron-vite treats that as a public dir and leaves files in place.
import windowIcon from './assets/icon.png?asset'

// Two at a time would overwrite each other's data. That goes for the two editions as well, because
// they keep it in the same folder.
const alone = app.requestSingleInstanceLock({ app: APP_NAME, byAgent: startedByAgent })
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
const appInfo = () => ({ claudePath, claudeVersion: claudeVer, claudeOutdated: outdated(), dataDir: dataDir(), platform: process.platform, region: region() })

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
const outreach: Outreach | null = LITE ? null : new Outreach({
  sessions: {
    // Locked down by its folder, whatever is set here (see outside.ts).
    start: (project, cwd, text) => runner.send({ sessionId: null, cwd, text, attachments: [], model: store.data.settings.defaultModel, effort: store.data.settings.defaultEffort, permissionMode: 'default', accountId: null, fast: false, projectId: project }),
    stop: (id) => runner.interrupt(id),
    end: (id) => runner.end(id),
    now: (id) => runner.runtime(id)
  },
  duty: {
    person: (project, role, not) => offices?.person(project, role, not) ?? null,
    finished: (project, since) => offices?.finished(project, since) ?? [],
    outcome: (id) => offices?.outcome(id) ?? null,
    room: () => accounts.room(),
    start: async ({ session, project, role, worker, cwd, account, title, job }) => {
      const agent = offices?.agentOf(project, worker)
      if (!agent) throw new Error('They no longer work here.')
      setOwnWork(session, { role, worker, title, job })
      try {
        assignProject(session, project)
        await runner.send({ sessionId: session, cwd, text: ownText(title, agent), attachments: [], model: store.data.settings.defaultModel, effort: store.data.settings.defaultEffort, permissionMode: 'default', accountId: null, fast: false, projectId: project, office: true }, { own: true, fresh: true, account })
      } catch (e) {
        endOwnWork(session)
        throw e
      }
    },
    stop: (id) => runner.interrupt(id),
    going: (id) => {
      const rt = runner.runtime(id)
      return runner.goesOn(id) || (!!rt && (['starting', 'running', 'waiting'].includes(rt.status) || rt.backgroundTasks > 0))
    },
    busy: (id) => ['starting', 'running'].includes(runner.runtime(id)?.status ?? '') && !runner.goesOn(id),
    asks: (id) => !!runner.runtime(id)?.pending.length
  }
})
const videos = LITE ? null : (outreach!.videos = new VideoShelf(new Videos(), outreach!))
const boards: Boards | null = LITE ? null : new Boards({
  outreach: outreach!,
  shut: (project) => (offices && network?.state(offices.ofProject(project)).level === 'none' ? 'The studio’s network rule is “No internet”, so nothing goes to GitHub until you change it.' : null)
})
const offices: Offices | null = LITE ? null : new Offices(accounts, () => claudePath, new OutreachAgents(outreach!), new BoardTools(boards!))
runner.office = offices ?? new NoOffice()
// These ask for LITE as well: without it, the build can’t tell that Lite never gets here, and keeps the code.
const network = !LITE && offices && alone ? (offices.network = new Network(dataDir(), {
  studioOf: (id) => offices.studioOf(id), whoIs: (id, input) => offices.whoIs(id, input), known: (office) => offices.at(office).net.hosts(),
  running: () => runner.clis().map((c) => c.session), changed: (state) => { emit({ type: 'network', state }); boards!.wake() }, warn: (summary) => log({ kind: 'warn', summary })
})) : null
const ports = !LITE && offices ? new Ports() : null
if (!LITE && offices) {
  // Seen once while its shell still runs, a server is known to be Claude's from then on (see Ports.look).
  let soon: NodeJS.Timeout | null = null
  offices.onBackground = () => { soon ??= setTimeout(() => { soon = null; void ports!.look(runner.clis()).catch(() => { /* it's asked again when somebody looks */ }) }, 1500) }
}
runner.onOutside = (rt) => outreach?.session(rt)
runner.onOwn = (id) => outreach?.own(id)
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
  const { keepAwake, keepAwakeWaiting } = store.data.settings
  const want = (working && keepAwake) || (keepAwakeWaiting && (working || runner.anyWaiting()))
  if (want && awakeBlocker === null) {
    awakeBlocker = powerSaveBlocker.start('prevent-app-suspension')
    log({ kind: 'info', summary: `Keeping the computer awake while ${working ? 'Claude works' : 'messages wait'}` })
  } else if (!want && awakeBlocker !== null) {
    powerSaveBlocker.stop(awakeBlocker)
    awakeBlocker = null
    log({ kind: 'info', summary: runner.runtimes().some((r) => r.pending.length) ? 'Waiting for your answer; the computer can sleep until then' : 'Nothing running; the computer can sleep again' })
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
    toFront(win)
    emit({ type: 'focusSession', sessionId: pr.sessionId })
  })
  note.on('close', done)
  note.show()
}

const TITLEBAR_HEIGHT = 40

let mainWindow: BrowserWindow | null = null
/** False while an update installs before the window opens. */
let opened = false

app.on('second-instance', (_e, _argv, _cwd, data) => {
  const other = data as { app?: string; byAgent?: boolean } | null
  if (other?.byAgent) return
  if (closing) return void (openAgain = true)
  if (opened && !mainWindow) return createWindow(true)
  const win = opened ? mainWindow : BrowserWindow.getAllWindows().find((w) => w.isVisible())
  if (!win) return
  toFront(win)
  const name = other?.app
  if (name && name !== APP_NAME) emit({ type: 'notice', text: `${name} uses the same accounts and sessions, so only one of the two can be open. Close ${APP_NAME} first.` })
})

let asking = false
/** What the user chose last in the system's own window for files. */
let picked: string | null = null
/** Every session starts this program, so the page alone can't say which one it is: the user chose it in the system's window, or is asked. */
async function mayRun(path: string): Promise<void> {
  if (path === picked) return
  if (!isAbsolute(path) || !existsSync(path) || !statSync(path).isFile()) throw new Error('There’s no such file. Give the whole path to claude, or use “Browse”.')
  if (asking) throw new Error('Answer the other question first.')
  asking = true
  const { response } = await dialog.showMessageBox(mainWindow!, { type: 'question', title: APP_NAME, message: 'Start this program as Claude Code from now on?', detail: path, buttons: ['Use this program', 'Cancel'], defaultId: 1, cancelId: 1, noLink: true }).finally(() => (asking = false))
  if (response !== 0) throw new Error('The path to claude stays as it was.')
}

/** Open a page in the browser. `ask`: the link was in a text, so its words can say something else than its address. */
async function openPage(win: BrowserWindow, url: string, ask: boolean): Promise<void> {
  const u = URL.parse(url)
  if (!u || !['https:', 'http:'].includes(u.protocol)) return
  if (ask) {
    if (asking) return
    asking = true
    // The end counts as well: that's where a long address could hide something.
    const all = u.href.length > 1500 ? `${u.href.slice(0, 1000)}\n… ${u.href.length - 1400} more characters …\n${u.href.slice(-400)}` : u.href
    const { response } = await dialog.showMessageBox(win, { type: 'question', title: APP_NAME, message: `Open a page on ${u.host} in your browser?`, detail: all, buttons: ['Open the page', 'Don’t open'], defaultId: 1, cancelId: 1, noLink: true }).finally(() => (asking = false))
    if (response !== 0) return
  }
  await shell.openExternal(u.href)
}

const PAGE = standIn('ELECTRON_RENDERER_URL') ?? pathToFileURL(join(__dirname, '../renderer/index.html')).href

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
  win.webContents.setWindowOpenHandler(({ url, frameName, disposition }) => {
    // A middle click or a click with a key held down doesn't say where the link was, so these ask too.
    void openPage(win, url, frameName === OUTSIDE || disposition !== 'foreground-tab')
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (e, url) => {
    if (url !== win.webContents.getURL()) {
      e.preventDefault()
      void openPage(win, url, true)
    }
  })
  watchFields(win.webContents)
  win.on('focus', () => win.flashFrame(false))
  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null
    // Its hidden window would keep the app open.
    videos?.stop()
  })
  mainWindow = win
  void win.loadURL(PAGE)
}

/** Only the page of the main window itself may ask, not a page in it or one it was led to. */
const fromPage = ({ sender, senderFrame }: IpcMainInvokeEvent) => !!mainWindow && sender === mainWindow.webContents && senderFrame === sender.mainFrame && samePage(senderFrame.url, PAGE)

/** `splash`: the small window that shows an update may ask this, too. */
function handle(channel: string, fn: (...args: any[]) => any, splash = false): void {
  ipcMain.handle(channel, async (e, ...args) => {
    try {
      if (!fromPage(e) && !(splash && e.senderFrame === e.sender.mainFrame)) throw new Error('Only Switchboard’s own window can do that.')
      return { ok: true, value: await fn(...args) }
    } catch (err) {
      return { ok: false, error: (err as Error).message }
    }
  })
}

/** An older version put a studio aside and a new one was founded since: only the user knows which one they want. */
async function chooseStudios(offices: Offices): Promise<void> {
  const day = (t: number) => fmtDate(t, { month: 'long', year: true })
  // On Windows, & underlines the next letter of a button.
  const label = (s: string) => (process.platform === 'win32' ? s.replaceAll('&', '&&') : s)
  const people = (n: number) => (n === 1 ? '1 person' : `${n} people`)
  const { locked } = offices.choices()
  if (locked.length && mainWindow) {
    await dialog.showMessageBox(mainWindow, {
      type: 'warning', title: APP_NAME, message: 'A studio’s file can’t be opened right now',
      detail: `Another program may be using it:\n${locked.join('\n')}\n\nNothing is lost, and Switchboard hasn’t changed anything. It tries again the next time it starts. If you can’t see your studio until then, there’s no need to start a new one.`, buttons: ['Close'], noLink: true
    })
  }
  // One after the other. An answer can change what's open, so it looks again each time.
  const asked = new Set<string>()
  const key = (c: { id: string; before: { studio: { founded: number } } }) => `${c.id} ${c.before.studio.founded}`
  for (;;) {
    const next = offices.choices().open.find((c) => !asked.has(key(c)))
    if (!next || !mainWindow) return
    asked.add(key(next))
    const { id, now, before, file } = next
    const { name, workers, founded } = before.studio
    const { response } = await dialog.showMessageBox(mainWindow, {
      type: 'question', title: APP_NAME, message: `Nothing is lost: you can bring back your studio “${name}”`,
      detail: `An older Switchboard couldn’t read “${name}” (${people(workers.length)}) and put it aside on ${day(before.at)}. “${now.name}” (${people(now.people)}) is open in its place. Only one of them can be open here.\n\n• Bring back “${name}”: it opens again, and “${now.name}” is put aside.\n• Keep “${now.name}”: it stays open, and “${name}” stays aside.\n• Decide later: “${now.name}” stays open for now. Switchboard asks again the next time it starts.\n\nThe studio you don’t choose isn’t deleted. It stays as a file in ${dirname(file)}, but Switchboard won’t ask about it again.`,
      buttons: [label(`Bring back “${name}”`), label(`Keep “${now.name}”`), 'Decide later'], defaultId: 2, cancelId: 2, noLink: true
    })
    if (response === 2) continue
    try {
      const kept = offices.choose(id, founded, response === 0)
      log({ kind: 'info', summary: response === 0 ? `Office: “${name}” is back. “${now.name}” is kept in ${kept}` : `Office: “${now.name}” stays. “${name}” is kept in ${kept}` })
    } catch (e) {
      if (mainWindow) await dialog.showMessageBox(mainWindow, { type: 'warning', title: APP_NAME, message: `“${name}” couldn’t be brought back`, detail: `${(e as Error).message}\n\nNothing is lost. “${now.name}” stays open.`, buttons: ['Close'], noLink: true })
    }
  }
}

/** What the office view asks for; every call says about which office. Switchboard Lite has none. */
function registerOffice(offices: Offices): void {
  handle('offices:list', () => offices.list())
  handle('office:assign', (sessionId: string, on: boolean) => offices.assign(sessionId, on === true))
  handle('office:watch', (id: string, on: boolean) => offices.watch(id, on === true))
  const on = (channel: string, fn: (o: Office, ...args: any[]) => unknown) => handle(`office:${channel}`, (id: string, ...args: any[]) => fn(offices.at(id), ...args))
  on('state', (o) => o.state())
  on('live', (o) => o.liveNow())
  on('found', (o, name: string, people?: number) => o.found(name, people))
  on('borrow', (o, people: number) => o.borrow(people))
  on('repay', (o) => o.repay())
  on('reset', (o) => o.reset())
  on('change', (o, patch: Parameters<Office['change']>[0]) => o.change(patch))
  on('compact', (o) => o.compact())
  on('buy', (o, p: Parameters<Office['buy']>[0]) => o.buy(p))
  on('move', (o, item: string, x: number, y: number, turn: number, tint?: number) => o.move(item, x, y, turn, tint))
  on('sell', (o, item: string) => o.sell(item))
  on('decorate', (o, what: 'wall' | 'floor', n: number) => o.decorate(what, n))
  on('expand', (o) => o.expand())
  on('arrange', (o, plan: unknown) => o.arrange(plan))
  on('undoArrange', (o) => o.undoArrange())
  for (const k of ['sign', 'signText', 'front', 'lotLevel', 'lotLook', 'lotShow', 'bay', 'restyle', 'plaque', 'favourite', 'adopt', 'pet', 'pat', 'sellPet'] as const) {
    on(k, (o, a?: unknown, b?: unknown) => (o.extras[k] as (a?: unknown, b?: unknown) => unknown)(a, b))
  }
  on('buyGift', (o, present: unknown, to: unknown) => o.buyGift(present, to))
  on('giveGift', (o, gift: unknown) => o.giveGift(gift))
  on('gear', (o, ...a: Parameters<Office['gear']>) => o.gear(...a))
  on('car', (o, ...a: Parameters<Office['car']>) => o.car(...a))
  on('tune', (o, ...a: Parameters<Office['tune']>) => o.tune(...a))
  on('hire', (o, c: Candidate, terms: { model: string; effort: Effort; pay?: number }) => o.hire(c, terms))
  on('worker', (o, id: string, patch: Parameters<Office['changeWorker']>[1]) => o.changeWorker(id, patch))
  on('raise', (o, id: string, answer: 'accept' | 'refuse' | 'counter', offer?: number) => o.answerRaise(id, answer, offer))
  on('letGo', (o, id: string) => o.letGo(id))
  on('helper', (o, what: unknown, raw?: unknown) => o.helper(what, raw))
  on('staff', (o, what: unknown, a?: unknown, b?: unknown) => o.staffing(what, a, b))
  on('feedback', (o, id: string, kind: 'applause' | 'criticism', text: string, jobId: string | null, redo?: boolean) => o.feedback(id, kind, text, jobId, redo))
  on('forget', (o, id: string, feedbackId: string) => o.forget(id, feedbackId))
  on('thoughts', (o, id: string) => o.thoughtsOf(id))
  on('papers', (o, id: string) => o.filePapers(id))
  on('drawer', (o, ask: NotesAsk) => o.drawer(ask))
  on('tidyDrawer', (o) => o.tidyDrawer())
  on('job', (o, id: string) => o.job(id))
  on('did', (o, id: string, gives: Parameters<Office['did']>[1]) => o.did(id, gives))
  on('collect', (o) => o.collect())
  on('pay', (o, id: string) => o.pay(id))
  on('bills', (o) => o.payBills())
  on('claudesPay', (o, rate: unknown) => o.claudesPay(rate))
  on('net', (o, who: string) => o.net.of(who))
  on('talked', (o, ...a: Parameters<Office['talked']>) => o.talked(...a))
  on('wire', (o, what: string) => o.wire(what))
  on('repo', (o) => o.repo())
  on('repoFile', (o, path: string) => o.repoFile(path))
  on('portfolio', (o, who: string) => o.portfolio(who))
}

/** Videos from storyboards. Only the user gets here, so any picture will do. */
function registerVideos(videos: VideoShelf): void {
  const on = (channel: string, fn: (project: string, ...args: any[]) => unknown) => handle(`videos:${channel}`, fn)
  on('list', (p) => videos.list(p))
  on('load', (p, id: string) => videos.board(p, id))
  on('save', (p, id: string | null, rev: number, storyboard: unknown) => videos.save(p, id, rev, storyboard))
  on('remove', (p, id: string) => videos.remove(p, id))
  on('accept', (p, path: unknown) => videos.accept(p, path))
  on('pictures', (p, refs: string[]) => videos.pictures(p, refs))
  on('picture', (p, ref: string) => videos.picture(p, ref))
  on('used', (p) => videos.used(p))
  on('check', (p, raw: unknown) => videos.check(p, raw))
  on('make', (p, id: string, rev: number) => videos.make(p, id, rev))
  on('watch', (p, id: string) => videos.watch(p, id))
  on('toDraft', (p, id: string, channel: string) => videos.toDraft(p, id, channel))
  handle('videos:progress', () => videos.videos.progress)
  handle('videos:cancel', (id?: string) => videos.videos.cancel(id))
}

/** A project's milestones and issues. Claude has tools of its own (board/tools.ts); this is what the user does there. */
function registerBoards(boards: Boards): void {
  const on = (channel: string, fn: (b: ReturnType<Boards['at']>, ...args: any[]) => unknown) => handle(`board:${channel}`, (project: string, ...args: any[]) => fn(boards.at(project), ...args))
  on('state', (b) => b.state())
  on('offer', (b) => b.offer())
  on('mode', (b, mode: Parameters<typeof b.setMode>[0], stamp?: string) => b.setMode(mode, String(stamp ?? '')))
  on('owner', (b, own: boolean) => b.setOwner(own === true))
  on('publish', (b, ids: unknown) => b.publish(ids === 'all' ? 'all' : Array.isArray(ids) ? ids.map(String) : []))
  on('notSecurity', (b, id: string) => b.notSecurity(id))
  on('set', (b, id: string, state: 'open' | 'closed') => b.setState(id, state))
  on('take', (b, number: number) => b.take(Number(number)))
  on('retry', (b) => b.retry())
}

/** A project's channels, comments and drafts; every call says which project. Nothing here gives a key back. */
function registerOutreach(outreach: Outreach, offices: Offices): void {
  // The user starts Marketing or Support without writing a message: a new conversation in the project, for its team.
  handle('outreach:start', async (project: string, task: OutreachTask, how: Pick<SendRequest, 'cwd' | 'model' | 'effort' | 'permissionMode' | 'accountId' | 'fast'>) => {
    outreach.at(project)
    if (!Object.hasOwn(OUTREACH_TASKS, task)) throw new Error('Switchboard doesn’t know this task.')
    const { role, text } = OUTREACH_TASKS[task]
    if (!offices.staffed(project, role)) throw new Error(`Hire a ${role === 'marketing' ? 'Marketer' : 'Support specialist'} for this project’s studio first.`)
    return runner.submit({ sessionId: null, cwd: how.cwd, model: how.model, effort: how.effort, permissionMode: how.permissionMode, accountId: how.accountId, fast: how.fast, text, attachments: [], projectId: project, office: true })
  })
  handle('outreach:stop', (on: boolean) => outreach.stop(on === true).finally(() => boards?.wake()))
  handle('outreach:page', (channel: string) => outreach.page(channel))
  const on = (channel: string, fn: (o: ReturnType<Outreach['at']>, ...args: any[]) => unknown) => handle(`outreach:${channel}`, (project: string, ...args: any[]) => fn(outreach.at(project), ...args))
  on('state', (o) => o.state())
  on('connect', (o, ...a: Parameters<typeof o.connect>) => o.connect(...a))
  on('code', (o, id: string, code: string) => o.code(id, code))
  on('cancel', (o, id: string) => o.cancel(id))
  on('disconnect', (o, id: string) => o.disconnect(id))
  on('service', (o, id: string, key: string) => o.connectService(id, key))
  on('accounts', (o, id: string, accounts: string[]) => o.useAccounts(id, accounts))
  on('dropService', (o, id: string) => o.disconnectService(id))
  on('startOver', (o) => o.startOver())
  on('read', (o, id: string) => o.read(id))
  on('handled', (o, item: string, done: boolean) => o.handled(item, done === true))
  on('offer', (o, ...a: Parameters<typeof o.offer>) => o.offer(...a))
  on('mode', (o, ...a: Parameters<typeof o.setMode>) => o.setMode(...a))
  on('resume', (o, id: string) => o.resume(id))
  on('duty', (o, patch: Parameters<typeof o.setDuty>[0]) => o.setDuty(patch))
  // The path comes from this window, never from the page: only what the user chose here can be in a picture.
  on('program', async (o, choose: boolean) => {
    if (choose !== true) return o.setProgram(null)
    const win = mainWindow
    if (!win || !canShootWindows) return
    const { canceled, filePaths } = await dialog.showOpenDialog(win, { title: 'Which program may the Marketer take pictures of?', buttonLabel: 'Choose', filters: [{ name: 'Programs', extensions: ['exe'] }], properties: ['openFile', 'dontAddToRecent'] })
    if (!canceled && filePaths[0]) await o.setProgram(filePaths[0])
  })
  on('videoSeen', (o, id: string, who: unknown) => o.videoSeen(id, who))
  on('aiNote', (o, id: string, note: boolean) => o.aiNote(id, note === true))
  on('add', (o, draft: Parameters<typeof o.add>[0]) => o.add(draft))
  on('files', (o, id: string) => o.files(id))
  on('edit', (o, ...a: Parameters<typeof o.edit>) => o.edit(...a))
  on('approve', (o, id: string, stamp: string) => o.approve(id, stamp))
  on('addGroup', (o, post: Parameters<typeof o.addGroup>[0]) => o.addGroup(post))
  on('approveGroup', (o, ...a: Parameters<typeof o.approveGroup>) => o.approveGroup(...a))
  on('leaveOut', (o, id: string) => o.leaveOut(id))
  on('editGroup', (o, ...a: Parameters<typeof o.editGroup>) => o.editGroup(...a))
  on('reject', (o, id: string, reason: string) => o.reject(id, reason))
  on('remove', (o, id: string) => o.remove(id))
  on('hand', (o, ...a: Parameters<typeof o.hand>) => o.hand(...a))
  on('posted', (o, id: string) => o.posted(id))
  on('settle', (o, id: string, went: boolean) => o.settle(id, went === true))
  on('decide', (o, report: string, release: boolean) => o.decide(report, release === true))
  on('pauseReports', (o, on: boolean) => o.pauseReports(on === true))
  on('tryReport', (o, report: string) => o.tryReport(report))
  on('copyReport', (o, report: string) => o.copyReport(report))
  on('reportDiff', (o, report: string) => o.reportDiff(report))
  on('copyDiff', (o, report: string) => o.copyDiff(report))
  on('pages', (o, lines: string[], stamp?: string) => o.setPages(lines, stamp))
  on('mergeReport', (o, report: string, stamp: string) => o.mergeReport(report, stamp))
  on('dropReport', (o, report: string) => o.dropReport(report))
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
  handle('settings:set', async (raw: unknown) => {
    const patch = knownSettings(raw, defaults().settings)
    if (patch.claudePath && patch.claudePath !== store.data.settings.claudePath) await mayRun(patch.claudePath)
    const before = store.data.settings
    if (patch.autoAllow) patch.autoAllow = { ...before.autoAllow, ...patch.autoAllow }
    if (patch.voice) patch.voice = { ...before.voice, ...patch.voice }
    if (patch.officeMode !== 'separate' && patch.officeMode !== 'shared') delete patch.officeMode
    if (!SEASON_CHOICES.includes(patch.officeSeason!)) delete patch.officeSeason
    if (patch.formats) setFormats((patch.formats = cleanFormats(patch.formats)), region())
    store.data.settings = { ...before, ...patch }
    store.save()
    if (patch.claudePath !== undefined && patch.claudePath !== before.claudePath) detectClaude()
    if (patch.usagePollMinutes !== undefined) accounts.startPolling()
    if (patch.autoAllow) runner.applyAutoAllowToPending()
    if (patch.autoContinue === false) runner.cancelContinuing()
    else if (patch.autoContinue) runner.resumeAfterLimits()
    if (patch.keepAwake !== undefined || patch.keepAwakeWaiting !== undefined) updateKeepAwake(runner.anyWorking())
    if (patch.updateChannel !== undefined && patch.updateChannel !== before.updateChannel) updater.setChannel(patch.updateChannel)
    if (patch.autoUpdate !== undefined && patch.autoUpdate !== before.autoUpdate) updater.schedule()
    if (patch.autoUpdateClaude !== undefined && patch.autoUpdateClaude !== before.autoUpdateClaude) scheduleClaudeUpdates()
    if (patch.officeMode && patch.officeMode !== before.officeMode) offices?.modeChanged()
    if (patch.officeSeason && patch.officeSeason !== before.officeSeason) offices?.seasonChanged()
    if ((patch.spellCheck ?? before.spellCheck) !== before.spellCheck || (patch.spellLanguage ?? before.spellLanguage) !== before.spellLanguage) applySpelling()
    if (patch.sharedDir !== undefined && patch.sharedDir !== before.sharedDir) {
      for (const a of accounts.accounts) accounts.prepare(a)
      runner.emitSessions()
    }
    emit({ type: 'settings', settings: store.data.settings })
    return store.data.settings
  })
  handle('spelling:get', () => spelling())
  handle('spelling:names', (names: string[]) => learnNames(Array.isArray(names) ? names : []))
  handle('models:list', () => models)
  handle('update:state', () => updater.get(), true)
  handle('update:check', () => updater.check())
  handle('update:install', () => updater.install())
  handle('update:skip', () => updater.skip(), true)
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
  handle('accounts:useReset', (id: string) => accounts.useReset(id))
  handle('accounts:unlockReset', (id: string, sure?: boolean) => accounts.unlockReset(id, sure === true))
  handle('accounts:refresh', (id?: string) => (id ? accounts.refresh(id) : accounts.refreshAll()))

  handle('sessions:list', () => runner.sessions())
  handle('sessions:load', (id: string) => loadTranscript(id))
  handle('sessions:loadAgent', (id: string, toolUseId: string) => loadAgentTranscript(id, toolUseId))
  handle('sessions:stopAgent', (id: string, toolUseId: string) => runner.stopAgent(id, toolUseId))
  handle('sessions:send', (req: SendRequest) => {
    store.data.settings.lastCwd = req.cwd
    store.save()
    return runner.submit(req)
  })
  handle('queue:list', () => runner.queues())
  handle('queue:edit', (sid: string, id: string, text: string) => runner.editQueued(sid, id, String(text)))
  handle('queue:editing', (id: string, on: boolean) => runner.editingQueued(id, on))
  handle('queue:move', (sid: string, id: string, delta: number) => runner.moveQueued(sid, id, delta))
  handle('queue:remove', (sid: string, id: string) => runner.removeQueued(sid, id))
  handle('queue:send', (sid: string, id: string) => runner.sendQueued(sid, id))
  handle('queue:pause', (sid: string) => runner.pauseQueue(sid))
  handle('queue:resume', (sid: string) => runner.resumeQueue(sid))
  handle('sessions:interrupt', (id: string) => runner.interrupt(id))
  handle('sessions:prefs', (id: string, patch: Partial<SessionPrefs>) => runner.setPrefs(id, patch))
  handle('sessions:continueNow', (id: string) => runner.continueNow(id))
  handle('sessions:cancelContinue', (id: string) => runner.cancelContinue(id))
  handle('sessions:permission', (sid: string, rid: string, decision: PermissionDecision) => runner.respondPermission(sid, rid, decision))
  handle('sessions:runtimes', () => runner.runtimes())

  handle('projects:list', () => listProjects())
  handle('projects:save', (id: string | null, input: ProjectInput) => saveProject(id, input))
  handle('projects:remove', async (id: string) => {
    removeProject(id)
    await boards?.removed(id)
    await outreach?.removed(id)
    await videos?.removed(id)
  })
  handle('projects:assign', (sessionId: string, projectId: string) => assignProject(sessionId, projectId))

  handle('extensions:open', (accountId: string, cwd: string, sessionId?: string) => extensions.open(accountId, cwd, sessionId))
  handle('folder:look', (cwd: string, sessionId?: string | null) => folderLook(String(cwd), sessionId ?? null))
  handle('folder:decide', (cwd: string, ok: boolean, print: string) => folderDecide(String(cwd), ok, print))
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

  if (!LITE && offices) registerOffice(offices)
  if (!LITE && outreach && offices) registerOutreach(outreach, offices)
  if (!LITE && boards) registerBoards(boards)
  if (!LITE && videos) registerVideos(videos)

  handle('files:lineCounts', (paths: string[]) => lineCounts(paths))
  handle('log:list', () => allLogs())
  handle('tasks:list', () => runner.tasks.list())
  handle('tasks:output', (id: string) => runner.tasks.output(id))
  handle('tasks:stop', (id: string) => runner.tasks.stop(id))
  handle('tasks:shells', (sessionId: string) => runner.tasks.shells(sessionId))
  if (!LITE && network && ports) {
    handle('network:state', (office: string) => network.state(offices!.at(office).id))
    handle('network:set', (office: string, patch: NetworkPatch) => network.set(offices!.at(office).id, patch))
    handle('network:allow', (office: string, host: string, below: boolean) => network.set(offices!.at(office).id, { sites: [...network.state(office).sites, { host, below: below === true }] }))
    handle('ports:look', () => ports.look(runner.clis()))
    handle('ports:stop', (port: number, pid: number, born: number) => ports.stop(port, pid, born, runner.clis()))
    handle('ports:settings', async () => {
      const at = process.platform === 'win32' ? 'windowsdefender://network' : process.platform === 'darwin' ? 'x-apple.systempreferences:com.apple.Network-Settings.extension?Firewall' : null
      if (at) await shell.openExternal(at)
      return !!at
    })
  }
  handle('tasks:run', (sessionId: string, shell: TaskShell, command: string) => runner.tasks.run(sessionId, shell, command))
  handle('tasks:change', (id: string, command: string) => runner.tasks.change(id, command))
  handle('spelling:learn', (word: string) => learnWord(word))
  handle('spelling:forget', (word: string) => forgetWord(word))
  handle('edit:do', (action: EditAction, word?: string) => edit(mainWindow!.webContents, action, word))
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
    picked = r.canceled ? null : r.filePaths[0]
    return picked
  })
  handle('shell:openPath', async (p: string) => {
    const to = toOpen(p)
    if ('error' in to) return to.error
    // What's in there comes from a stranger's report.
    const why = isOutside('', p) ? (outreach ? await outreach.shut(p) : 'This is a copy of a project for a stranger’s report. Only the full Switchboard can check whether it’s safe to open.') : null
    return why ?? shell.openPath(to.path)
  })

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
/** The installer started it, after a while in which the user may have gone on with something else. */
const justUpdated = process.argv.includes('--updated') || (updatedFrom !== null && store.data.updateTried?.version === app.getVersion())

app.whenReady().then(async () => {
  if (!alone) return
  setFormats(store.data.settings.formats, region())
  void readRegion().then((r) => { setFormats(store.data.settings.formats, r); emit({ type: 'info', info: appInfo() }) })
  registerIpc()
  // Electron says yes to everything a page asks for: camera, microphone, where the computer is. The page only copies.
  const copies = (what: string) => what === 'clipboard-sanitized-write' || what === 'fullscreen'
  session.defaultSession.setPermissionRequestHandler((_w, what, done) => done(copies(what)))
  session.defaultSession.setPermissionCheckHandler((_w, what) => copies(what))
  // A page from a file may read every other file. Ours only needs the ones it was built with; pictures come as sb-media.
  const built = pathToFileURL(join(__dirname, '../renderer/')).href
  session.defaultSession.webRequest.onBeforeRequest({ urls: ['file://*/*'] }, (d, done) => done({ cancel: !inFolder(d.url, built) }))
  serveMedia()
  startSpelling()
  // A newer version installs before the window opens. The window loads in the meantime, so looking for
  // one takes no extra time. Claude Code has to wait: an update would stop it halfway.
  const updating = updater.atLaunch(openSplash)
  detectClaude()
  pruneMediaCache()
  clearMcpConfigFiles()
  createWindow(false)
  if (await updating) return
  opened = true
  const quiet = startedByAgent || justUpdated || updater.leftAlone
  if (mainWindow) quiet ? showQuietly(mainWindow) : mainWindow.show()
  // A question would come to the front as well, so it waits until they're here.
  if (!LITE && offices) {
    if (quiet && mainWindow && !mainWindow.isFocused()) mainWindow.once('focus', () => void chooseStudios(offices))
    else void chooseStudios(offices)
  }
  store.data.lastVersion = app.getVersion()
  store.save()
  dropLogins(24 * 60 * 60_000)
  void accounts.finishRemoving()
  for (const a of accounts.accounts) {
    try {
      accounts.prepare(a)
    } catch (e) {
      log({ kind: 'error', accountId: a.id, summary: (e as Error).message })
    }
  }
  accounts.resumeResets()
  if (claudePath) accounts.refreshAll()
  accounts.startPolling()
  // Something may have waited while Switchboard was closed.
  updateKeepAwake(runner.anyWorking())
  setTimeout(() => runner.startContinuing(), 10_000)
  void outreach?.start()
  void boards?.start()
  videos?.start()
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
  boards?.end()
  outreach?.end()
  videos?.stop(true)
  runner.shutdown()
  network?.stop()
  store.flush()
  tokens.flush()
})

/** The windows are gone, and the CLI processes are ending. */
let closing = false
/** It was started again in the meantime. */
let openAgain = false
app.on('will-quit', (e) => {
  e.preventDefault()
  if (closing) return
  closing = true
  void Promise.race([endAllProcesses(shells(dataDir()).bash), new Promise((r) => setTimeout(r, 10_000))])
    .catch((err) => log({ kind: 'error', summary: `Closing: ${(err as Error).message}` }))
    .then(() => {
      dropLogins()
      store.flush()
      tokens.flush()
      if (openAgain) app.relaunch(process.env.APPIMAGE ? { execPath: process.env.APPIMAGE } : undefined)
    })
    .finally(() => app.exit())
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

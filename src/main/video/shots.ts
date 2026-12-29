// Pictures for posts and videos, taken for the Marketer: of a page, and of one program's window.
//
// A page is opened in a window nobody sees, in a session of its own that is gone afterwards: no cookies,
// no sign-ins, no node, no preload. A page of the project gets the project's files and nothing else, not
// even the web. One on this computer's own server reaches this computer and nothing else.
//
// A window is only taken of the program the user chose for the project. It's asked for its own picture,
// so nothing that lies over it, and no other window or part of the screen, is ever read.
import { execFile } from 'node:child_process'
import { readFile, realpath } from 'node:fs/promises'
import { extname, join, resolve } from 'node:path'
import { BrowserWindow, session, type Session } from 'electron'
import { cleanEnv, inside } from '../paths'
import { refusal } from '../outreach/agents'
import { isSecret } from '../officeRepo'

/** `live`: of something that runs on this computer, so anything can be in it. The user looks at it before others do. */
export type Shot = Buffer & { live?: true }
const live = (bytes: Buffer): Shot => Object.assign(bytes, { live: true as const })

export interface PageShot { page: string; width: number; height: number; wait: number; scroll: number; dark: boolean }

const LONGEST = 30_000
const MAX_BYTES = 50e6
const ORIGIN = 'https://project.switchboard'
const LOCAL = new Set(['localhost', '127.0.0.1', '[::1]'])
/**
 * WebRTC, WebTransport and looking up names go past the check of requests (see `lock`), but not past a
 * proxy. So everything has to go through one that isn't there, and only this computer's own names don't.
 */
const NOWHERE = { mode: 'fixed_servers', proxyRules: 'http://127.0.0.1:1' } as const
const TYPES: Record<string, string> = {
  html: 'text/html; charset=utf-8', htm: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', svg: 'image/svg+xml', wasm: 'application/wasm',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', ico: 'image/x-icon', woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf', mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav', mp4: 'video/mp4', webm: 'video/webm'
}
/** Scripts run, but no message boxes, no print window, no new windows, no downloads. */
const SANDBOX = 'sandbox allow-scripts allow-same-origin allow-forms'

/** A web address on this computer, or null. */
export function localUrl(page: string): URL | null {
  const u = URL.canParse(page) ? new URL(page) : null
  return u && /^https?:$/.test(u.protocol) && LOCAL.has(u.hostname) && !u.username && !u.password ? u : null
}

/** Why an agent can't have this file, or null. */
const closed = (path: string, folders: string[]) => refusal('marketing', 'Read', { file_path: path }, folders, folders[0] ?? '', isSecret)

let last: Promise<unknown> = Promise.resolve()

/** One at a time: each is a browser of its own. */
export function shootPage(o: PageShot, folders: string[]): Promise<Shot> {
  const next = last.then(() => shoot(o, folders))
  last = next.catch(() => {})
  return next
}

async function shoot(o: PageShot, folders: string[]): Promise<Shot> {
  const local = localUrl(o.page)
  let url = local?.href
  let root = ''
  if (!url) {
    if (/^[a-z][a-z\d+.-]+:/i.test(o.page)) throw new Error('Only pages in the project’s folders, and on this computer (http://localhost:…), can be opened.')
    const why = closed(o.page, folders)
    if (why) throw new Error(why)
    if (!/\.html?$/i.test(o.page)) throw new Error('Give the whole path of an .html file, or an address on this computer.')
    const file = await realpath(o.page).catch(() => { throw new Error('This page isn’t there.') })
    for (const f of folders) {
      const real = await realpath(f).catch(() => null)
      if (real && inside(real, file) && real.length > root.length) root = real
    }
    if (!root) throw new Error('You can only look at files in the project’s folders.')
    url = `${ORIGIN}/${file.slice(root.length).split(/[\\/]/).filter(Boolean).map(encodeURIComponent).join('/')}`
  }
  // Without "persist:", nothing of it is on the disk. Sessions are never let go, so it's the same one each time, emptied before.
  const own = session.fromPartition('shot')
  await Promise.all([own.clearStorageData(), own.clearCache(), own.clearAuthCache(), own.setProxy({ ...NOWHERE, proxyBypassRules: ['<-loopback>', ...(local ? LOCAL : [])].join(';') })])
  await own.closeAllConnections()
  lock(own, local ? null : { root, folders })
  // Offscreen, because a hidden window stops drawing after a moment, and then a picture never comes.
  const win = new BrowserWindow({
    show: false, width: 800, height: 600, skipTaskbar: true, focusable: false,
    webPreferences: { session: own, offscreen: true, sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: false, backgroundThrottling: false, spellcheck: false, focusOnNavigation: false, disableDialogs: true }
  })
  const page = win.webContents
  let timer: NodeJS.Timeout | undefined
  try {
    page.setAudioMuted(true)
    page.setWindowOpenHandler(() => ({ action: 'deny' }))
    page.setWebRTCIPHandlingPolicy('disable_non_proxied_udp')
    const late = new Promise<never>((_ok, fail) => {
      timer = setTimeout(() => fail(new Error('The page took too long.')), LONGEST)
      page.once('render-process-gone', () => fail(new Error('The page crashed.')))
    })
    return await Promise.race([late, (async () => {
      // Without a page, it doesn't answer.
      await page.loadURL('about:blank')
      page.debugger.attach('1.3')
      const cdp = (method: string, params = {}) => page.debugger.sendCommand(method, params)
      await cdp('Emulation.setDeviceMetricsOverride', { width: o.width, height: o.height, deviceScaleFactor: 1, mobile: o.width < 600 })
      await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: o.dark ? 'dark' : 'light' }] })
      await page.loadURL(url).catch((e) => { throw new Error(`The page didn’t open (${(e as Error).message.replace(/ loading .*/, '')}).${local ? ' Is the server running?' : ''}`) })
      if (o.scroll) await cdp('Runtime.evaluate', { expression: `window.scrollTo(0, ${o.scroll})` })
      await new Promise((r) => setTimeout(r, o.wait * 1000))
      const { data } = await cdp('Page.captureScreenshot', { format: 'png' })
      const bytes = Buffer.from(data, 'base64')
      return local ? live(bytes) : bytes
    })()])
  } finally {
    clearTimeout(timer)
    win.destroy()
  }
}

function lock(own: Session, files: { root: string; folders: string[] } | null): void {
  own.setPermissionRequestHandler((_w, _p, done) => done(false))
  own.setPermissionCheckHandler(() => false)
  own.removeAllListeners('will-download').on('will-download', (e) => e.preventDefault())
  if (own.protocol.isProtocolHandled('https')) own.protocol.unhandle('https')
  if (files) own.protocol.handle('https', (req) => serve(req, files.root, files.folders).catch(() => new Response(null, { status: 404 })))
  // Every request comes by here, also of frames, workers and sockets, and each step of a redirect.
  own.webRequest.onBeforeRequest((d, done) => {
    const u = URL.canParse(d.url) ? new URL(d.url) : null
    const plain = u?.protocol === 'data:' || u?.protocol === 'blob:'
    done({ cancel: !u || !(plain || (files ? u.origin === ORIGIN : /^(https?|wss?):$/.test(u.protocol) && LOCAL.has(u.hostname))) })
  })
  own.webRequest.onHeadersReceived(files ? null : (d, done) => done({ responseHeaders: { ...d.responseHeaders, ...(/Frame$/.test(d.resourceType) ? { 'Content-Security-Policy': [...(d.responseHeaders?.['Content-Security-Policy'] ?? d.responseHeaders?.['content-security-policy'] ?? []), SANDBOX] } : {}) } }))
}

/** One of the project's files, as far as the Marketer could read it. */
async function serve(req: Request, root: string, folders: string[]): Promise<Response> {
  const no = new Response(null, { status: 404 })
  const { origin, pathname } = new URL(req.url)
  if (origin !== ORIGIN || req.method !== 'GET') return no
  const parts = pathname.split('/').map(decodeURIComponent)
  if (parts.some((p) => /[\\/:\0]/.test(p) || p === '..')) return no
  const path = resolve(root, ...parts.filter(Boolean), ...(pathname.endsWith('/') ? ['index.html'] : []))
  if (!inside(root, path) || closed(path, folders)) return no
  const bytes = await readFile(path)
  if (bytes.length > MAX_BYTES) return no
  return new Response(new Uint8Array(bytes), { headers: { 'content-type': TYPES[extname(path).slice(1).toLowerCase()] ?? 'application/octet-stream', 'content-security-policy': SANDBOX } })
}

/* ---------- A program's window ---------- */

export const canShootWindows = process.platform === 'win32'

/** Asks the largest window of exactly this program to draw itself. The path comes in the environment, so nothing in it can become a command. */
const SCRIPT = `
$ErrorActionPreference = 'Stop'
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System; using System.Drawing; using System.Drawing.Imaging; using System.IO; using System.Runtime.InteropServices; using System.Text;
public static class WindowShot {
  [StructLayout(LayoutKind.Sequential)] struct Rect { public int L, T, R, B; }
  delegate bool Each(IntPtr h, IntPtr p);
  [DllImport("user32.dll")] static extern bool EnumWindows(Each f, IntPtr p);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out Rect r);
  [DllImport("user32.dll")] static extern bool PrintWindow(IntPtr h, IntPtr dc, uint how);
  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr c);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out Rect r, int n);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int n);
  [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint a, bool i, uint pid);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool QueryFullProcessImageName(IntPtr h, uint f, StringBuilder s, ref uint n);
  static string PathOf(IntPtr w) {
    uint pid; GetWindowThreadProcessId(w, out pid);
    IntPtr p = OpenProcess(0x1000, false, pid);
    if (p == IntPtr.Zero) return null;
    try { uint n = 32000; StringBuilder s = new StringBuilder((int)n); return QueryFullProcessImageName(p, 0, s, ref n) ? s.ToString() : null; } finally { CloseHandle(p); }
  }
  public static string Take(string program) {
    try { SetThreadDpiAwarenessContext(new IntPtr(-4)); } catch (EntryPointNotFoundException) { }
    IntPtr best = IntPtr.Zero; long most = 0; bool small = false;
    EnumWindows(delegate(IntPtr h, IntPtr _) {
      if (!IsWindowVisible(h) || !string.Equals(PathOf(h), program, StringComparison.OrdinalIgnoreCase)) return true;
      if (IsIconic(h)) { small = true; return true; }
      int hidden; if (DwmGetWindowAttribute(h, 14, out hidden, 4) == 0 && hidden != 0) return true;
      Rect r; GetWindowRect(h, out r); long area = (long)(r.R - r.L) * (r.B - r.T);
      if (area > most) { most = area; best = h; }
      return true;
    }, IntPtr.Zero);
    if (best == IntPtr.Zero || most < 10000) return small ? "small" : "none";
    Rect all, shown; GetWindowRect(best, out all);
    if (DwmGetWindowAttribute(best, 9, out shown, 16) != 0) shown = all;
    using (Bitmap b = new Bitmap(all.R - all.L, all.B - all.T, PixelFormat.Format32bppRgb)) {
      bool ok; using (Graphics g = Graphics.FromImage(b)) { IntPtr dc = g.GetHdc(); ok = PrintWindow(best, dc, 2); g.ReleaseHdc(dc); }
      if (!ok || !string.Equals(PathOf(best), program, StringComparison.OrdinalIgnoreCase)) return "none";
      Rectangle part = Rectangle.Intersect(new Rectangle(shown.L - all.L, shown.T - all.T, shown.R - shown.L, shown.B - shown.T), new Rectangle(0, 0, b.Width, b.Height));
      bool empty = true; int first = b.GetPixel(part.X + part.Width / 2, part.Y + part.Height / 2).ToArgb();
      for (int y = 1; y < 24 && empty; y++) for (int x = 1; x < 24 && empty; x++) empty = b.GetPixel(part.X + part.Width * x / 24, part.Y + part.Height * y / 24).ToArgb() == first;
      if (empty) return "empty";
      using (Bitmap c = b.Clone(part, PixelFormat.Format24bppRgb)) using (MemoryStream m = new MemoryStream()) { c.Save(m, ImageFormat.Png); return "png " + Convert.ToBase64String(m.ToArray()); }
    }
  }
}
'@
[Console]::Out.Write([WindowShot]::Take($env:SWITCHBOARD_SHOT_OF))
`
const WHY: Record<string, string> = {
  none: 'The program the user chose has no window open. Say in your report that they should start it.',
  small: 'The program’s window is minimized. Say in your report that the user should open it.',
  empty: 'The program’s window can’t be drawn this way: the picture came out in one colour. Take a page, or a picture from the project.'
}

export async function shootWindow(program: string): Promise<Shot> {
  if (!canShootWindows) throw new Error('Pictures of a program’s window are only possible on Windows.')
  const path = await realpath(program).catch(() => { throw new Error('The program the user chose isn’t there any more.') })
  const shell = join(process.env.SystemRoot || 'C:\\Windows', 'System32\\WindowsPowerShell\\v1.0\\powershell.exe')
  const out = await new Promise<string>((ok, fail) => execFile(shell, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(SCRIPT, 'utf16le').toString('base64')],
    { env: { ...cleanEnv(), SWITCHBOARD_SHOT_OF: path }, windowsHide: true, timeout: LONGEST, maxBuffer: 200e6 }, (e, text) => (e ? fail(new Error('The picture couldn’t be taken.')) : ok(text.trim()))))
  if (!out.startsWith('png ')) throw new Error(WHY[out] ?? 'The picture couldn’t be taken.')
  return live(Buffer.from(out.slice(4), 'base64'))
}

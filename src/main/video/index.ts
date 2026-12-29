// Makes a video from a storyboard, on this computer: a hidden window draws and encodes it, and this
// puts the file together. Nothing is uploaded and nothing is loaded from anywhere.
//
// The window has no node, no preload and no network: it's in a session of its own, where every
// address is answered right here (Render.answer) and only the ones it needs exist.
import { BrowserWindow, net, session, type Session } from 'electron'
import { randomUUID } from 'node:crypto'
import { appendFile, mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { FPS, picturesOf, secondsOf, SIZE, srtOf, type PictureRef, type Problem, type Storyboard } from '../../shared/storyboard'
import type { EncodedInfo, SampleInfo, VideoProgress, VideoResult } from '../../shared/video'
import { emit } from '../events'
import { standIn } from '../lab'
import { log } from '../log'
import { dataDir } from '../paths'
import { writeMp4 } from './mp4'
import { pictureFile, readPicture } from './pictures'

const ORIGIN = 'https://video.invalid'
/** The rate of the sound, as in renderer/src/video/music.ts. */
const RATE = 48_000
/** The largest video. The bitrate keeps the longest one well under it. */
const MAX_BYTES = 300e6
/** Without a sign of life for this long, it's given up. */
const QUIET_MS = 90_000
const CSP = "default-src 'none'; script-src 'self'; connect-src 'self'"

const workDir = () => join(dataDir(), 'video-work')

/** What went wrong, in words for the user. */
class Stop extends Error {}

/** What a video is made from, and the folder it goes to. */
export interface From { project: string; storyboard: string; to: string }

export class Videos {
  private now: Render | null = null
  /** The next one begins when this is over. */
  private line: Promise<unknown> = Promise.resolve()
  private waiting = new Set<{ from: From; stopped: boolean }>()

  /** Throw away what a crash left behind. Only once it's certain that no other Switchboard uses the folder. */
  start(): void {
    void rm(workDir(), { recursive: true, force: true }).catch(() => {})
  }

  get progress(): VideoProgress | null {
    return this.now?.progress ?? null
  }

  /** One at a time: this waits for its turn. */
  async render(s: Storyboard, from: From): Promise<VideoResult> {
    const me = { from, stopped: false }
    this.waiting.add(me)
    const mine = this.line.then(() => {
      this.waiting.delete(me)
      if (me.stopped) throw new Error('Cancelled.')
      return this.begin(s, from)
    })
    this.line = mine.catch(() => {})
    return mine
  }

  private async begin(s: Storyboard, from: From): Promise<VideoResult> {
    const render = (this.now = new Render(s, from))
    try {
      const done = await render.run()
      log({ kind: 'info', summary: `Made the video “${done.title}”: ${done.seconds} seconds, ${(done.bytes / 1e6).toFixed(1)} MB, in ${Math.round(done.took / 1000)} seconds` })
      return done
    } catch (e) {
      if (!render.cancelled) log({ kind: 'warn', summary: `Couldn’t make the video “${s.title}”: ${(e as Error).message}` })
      throw e
    } finally {
      this.now = null
      emit({ type: 'video', progress: null })
    }
  }

  /** The one of this storyboard, whether it's being made or waits; without one, all of them. */
  cancel(storyboard?: string): void {
    for (const w of this.waiting) if (!storyboard || w.from.storyboard === storyboard) w.stopped = true
    if (!storyboard || this.now?.progress.storyboard === storyboard) this.now?.cancel()
  }
}

/** Pictures that aren't there. `may`: whether the storyboard can use one. */
export function missing(s: Storyboard, may: (p: PictureRef) => boolean): Problem[] {
  const gone = new Set(picturesOf(s).filter((p) => !may(p) || !pictureFile(p)))
  const at = (p: PictureRef | null, ...path: Problem['path']): Problem[] => (p && gone.has(p) ? [{ text: `The picture of ${path[0] === 'scenes' ? `scene ${Number(path[1]) + 1}` : 'the thumbnail'} (${p}) isn’t there. Choose it again.`, path }] : [])
  return [
    ...at(s.thumbnail.picture, 'thumbnail', 'picture'),
    ...s.scenes.flatMap((x, i) => (x.kind === 'compare' ? [...at(x.before, 'scenes', i, 'before'), ...at(x.after, 'scenes', i, 'after')] : x.kind === 'title' || x.kind === 'picture' ? at(x.picture, 'scenes', i, 'picture') : []))
  ]
}

const fileName = (title: string) => title.normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase().slice(0, 60).replace(/-$/, '') || 'video'

class Render {
  readonly progress: VideoProgress
  cancelled = false
  private id = `${new Date().toISOString().slice(0, 10)}-${randomUUID().slice(0, 8)}`
  private dir = join(workDir(), this.id)
  private win: BrowserWindow | null = null
  private video: SampleInfo[] = []
  private audio: SampleInfo[] = []
  private bytes = 0
  /** The two pictures that come with it. */
  private pictures = new Set<string>()
  private finish!: { ok: (i: EncodedInfo) => void; fail: (e: Error) => void }
  private encoded = new Promise<EncodedInfo>((ok, fail) => (this.finish = { ok, fail }))
  private timer: NodeJS.Timeout | null = null
  private told = 0
  /** What's still being written of what the page sent. */
  private taking: Promise<void> = Promise.resolve()

  constructor(private s: Storyboard, private from: From) {
    this.progress = { id: this.id, project: from.project, storyboard: from.storyboard, title: s.title, phase: 'drawing', frame: 0, frames: s.scenes.reduce((n, x) => n + Math.round(x.seconds * FPS), 0) }
    // It can be cancelled before anybody waits for it.
    this.encoded.catch(() => {})
  }

  cancel(): void {
    // Once it's drawn there's only the file to write, which looks at this before it's moved to its place.
    this.cancelled = true
    this.finish.fail(new Stop('Cancelled.'))
  }

  async run(): Promise<VideoResult> {
    const start = Date.now()
    try {
      await mkdir(this.dir, { recursive: true })
      this.alive()
      // It can also fail while the window is still opening.
      const info = await Promise.race([this.encoded, this.open().then(() => this.encoded)])
      this.close()
      this.progress.phase = 'writing'
      this.tell(true)
      return await this.write(info, start)
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code
      throw this.cancelled ? new Error('Cancelled.') : code === 'ENOSPC' ? new Error('There’s no room left on the disk for the video.') : e
    } finally {
      this.close()
      await this.taking.catch(() => {})
      await rm(this.dir, { recursive: true, force: true, maxRetries: 5 }).catch(() => {})
    }
  }

  private close(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    if (this.win && !this.win.isDestroyed()) this.win.destroy()
    this.win = null
  }

  private alive(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => this.finish.fail(new Stop('Making the video got stuck, so it was stopped.')), QUIET_MS)
  }

  private tell(now = false): void {
    if (!now && Date.now() - this.told < 200) return
    this.told = Date.now()
    emit({ type: 'video', progress: { ...this.progress } })
  }

  private async open(): Promise<void> {
    // Not on disk. Sessions are never let go, so it's the same one each time.
    const own = session.fromPartition('video')
    this.lock(own)
    const win = (this.win = new BrowserWindow({
      show: false, width: 400, height: 300, skipTaskbar: true, focusable: false,
      webPreferences: { session: own, sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: false, backgroundThrottling: false, spellcheck: false, focusOnNavigation: false }
    }))
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    win.webContents.on('will-navigate', (e) => e.preventDefault())
    win.webContents.on('render-process-gone', (_e, d) => this.finish.fail(new Stop(`Making the video stopped: ${d.reason === 'oom' ? 'there wasn’t enough memory' : 'its window crashed'}.`)))
    win.webContents.on('did-fail-load', (_e, _code, text) => this.finish.fail(new Stop(`The page that makes videos didn’t open: ${text}`)))
    win.webContents.setWebRTCIPHandlingPolicy('disable_non_proxied_udp')
    this.tell(true)
    await win.loadURL(`${ORIGIN}/video.html`).catch((e) => { if (!this.cancelled) throw e })
  }

  private lock(own: Session): void {
    if (own.protocol.isProtocolHandled('https')) own.protocol.unhandle('https')
    own.protocol.handle('https', (req) => this.answer(req).catch((e) => {
      this.finish.fail(e as Error)
      return new Response(null, { status: 500 })
    }))
    own.webRequest.onBeforeRequest((d, done) => done({ cancel: !d.url.startsWith(`${ORIGIN}/`) }))
    own.setPermissionRequestHandler((_w, _p, done) => done(false))
    own.setPermissionCheckHandler(() => false)
    own.removeAllListeners('will-download').on('will-download', (e) => e.preventDefault())
  }

  private async answer(req: Request): Promise<Response> {
    const { origin, pathname: path } = new URL(req.url)
    if (origin !== ORIGIN) return new Response(null, { status: 404 })
    if (req.method === 'POST') {
      this.alive()
      const body = Buffer.from(await req.arrayBuffer())
      await (this.taking = this.take(path, body))
      return new Response(null, { status: 204 })
    }
    if (path === '/storyboard') return Response.json(this.s)
    const ref = /^\/picture\/([0-9a-f]{16})$/.exec(path)?.[1]
    if (ref) {
      const p = picturesOf(this.s).includes(ref) ? await readPicture(ref) : null
      return p ? new Response(new Uint8Array(p.bytes), { headers: { 'content-type': p.type } }) : new Response(null, { status: 404 })
    }
    const dev = standIn('ELECTRON_RENDERER_URL')
    if (dev) return net.fetch(new URL(path + new URL(req.url).search, dev).href)
    if (path !== '/video.html' && !/^\/assets\/[\w.-]+\.js$/.test(path)) return new Response(null, { status: 404 })
    const file = await readFile(join(__dirname, '../renderer', path))
    return new Response(new Uint8Array(file), { headers: { 'content-type': path.endsWith('.js') ? 'text/javascript' : 'text/html; charset=utf-8', 'content-security-policy': CSP } })
  }

  /** What the page sends. */
  private async take(path: string, body: Buffer): Promise<void> {
    if (path === '/failed') return this.finish.fail(new Stop(body.toString('utf8').slice(0, 300) || 'Making the video failed.'))
    if (path === '/thumbnail' || path === '/sheet') {
      if (body.length > 2e6 || body.readUInt16BE(0) !== 0xffd8) throw new Stop('The thumbnail didn’t turn out.')
      await writeFile(join(this.dir, path.slice(1)), body)
      return void this.pictures.add(path)
    }
    if (path === '/done') return this.finish.ok(JSON.parse(body.toString('utf8')) as EncodedInfo)
    if (path !== '/video' && path !== '/audio') throw new Stop('Making the video failed.')
    const head = 4 + body.readUInt32BE(0)
    const infos = JSON.parse(body.toString('utf8', 4, head)) as SampleInfo[]
    if (infos.reduce((n, [size]) => n + size, 0) !== body.length - head) throw new Stop('A part of the video got lost.')
    this.bytes += body.length - head
    if (this.bytes > MAX_BYTES) throw new Stop(`The video got larger than ${MAX_BYTES / 1e6} MB.`)
    await appendFile(join(this.dir, path.slice(1)), body.subarray(head))
    if (path === '/audio') return void this.audio.push(...infos)
    this.video.push(...infos)
    this.progress.frame = this.video.length
    this.tell()
  }

  private async write(info: EncodedInfo, start: number): Promise<VideoResult> {
    const { s, dir } = this
    if (this.video.length !== this.progress.frames || !this.audio.length || this.pictures.size < 2 || !info.video.description) throw new Stop('A part of the video got lost.')
    const name = fileName(s.title)
    await mkdir(join(dir, 'out'))
    const at = (ending: string) => join(dir, 'out', `${name}.${ending}`)
    await writeMp4(at('mp4'), { ...SIZE[s.shape], fps: FPS, rate: RATE, info, video: { file: join(dir, 'video'), samples: this.video }, audio: { file: join(dir, 'audio'), samples: this.audio } })
    await rename(join(dir, 'thumbnail'), at('jpg'))
    await rename(join(dir, 'sheet'), join(dir, 'out', 'scenes.jpg'))
    const srt = srtOf(s)
    if (srt) await writeFile(at('srt'), srt)
    const { size } = await stat(at('mp4'))
    if (this.cancelled) throw new Stop('Cancelled.')
    // All of it at once, so there's never half a video.
    const to = join(this.from.to, this.id)
    await mkdir(this.from.to, { recursive: true })
    await rename(join(dir, 'out'), to)
    return {
      id: this.id, title: s.title, video: join(to, `${name}.mp4`), thumbnail: join(to, `${name}.jpg`), captions: srt ? join(to, `${name}.srt`) : null,
      sheet: join(to, 'scenes.jpg'), seconds: secondsOf(s), bytes: size, took: Date.now() - start,
      notes: info.audio.codec === 'opus' ? ['This computer has no AAC encoder, so the sound is Opus. YouTube takes that, but some other places may play the video without sound.'] : []
    }
  }
}

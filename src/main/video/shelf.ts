// The storyboards of each project, the videos made of them, and what may be thrown away again.
//
//   videos/<project>/boards/<id>.json   a storyboard, also an unfinished one, and the videos made of it
//   videos/<project>/made/<video>/      a finished video with its thumbnail and captions
//   videos/<project>/project.json       the project's pictures, and when the Marketer made videos
//   video-pictures/<ref>.<ending>       the pictures themselves (see pictures.ts), shared by all projects
import { createHash, randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { statfs } from 'node:fs/promises'
import { join } from 'node:path'
import { channelIn, channelVia } from '../../shared/services'
import { canEdit, type ChannelInfo, type Draft, type DraftFile, type DraftInput, type DraftKind } from '../../shared/outreach'
import { checkStoryboard, isPictureRef, picturesOf, shownIn, tooFast, type PictureRef, type Problem, type Storyboard } from '../../shared/storyboard'
import type { VideoBoard, VideoEntry, VideoPicture, VideoResult } from '../../shared/video'
import { emit } from '../events'
import { log } from '../log'
import { checkedUrl } from '../media'
import { real } from '../ours'
import type { Outreach } from '../outreach'
import { dataDir, inside } from '../paths'
import { store } from '../store'
import { missing, type Videos } from './index'
import { acceptPicture, pictureFile, prunePictures, readPicture } from './pictures'
import type { Shot } from './shots'

const DAY = 24 * 3600_000
/** How many storyboards and pictures a project can have, and how many videos the Marketer can make for it a day. */
const BOARDS = 200
const PICTURES = 500
export const PER_DAY = 10
/** Pictures it can take of pages and windows for a project a day. */
const SHOTS_PER_DAY = 60
/** A storyboard the check would accept is much smaller. */
const BOARD_BYTES = 200_000
/** Videos no draft needs are kept this long, and a project's take up no more than this. */
const KEEP_VIDEOS = 30 * DAY
const KEEP_BYTES = 3e9
/** Pictures in no storyboard. */
const KEEP_PICTURES = 14 * DAY
/** What has to be left on the disk to begin. */
const FREE = 1e9

/** A finished video, and what its storyboard said then. */
export interface Made extends VideoResult {
  at: number
  rev: number
  description: string
  /** What people read in it. */
  shown: string
}
interface Board {
  id: string
  rev: number
  by: string
  updatedAt: number
  storyboard: unknown
  /** Newest last. */
  videos: Made[]
}
interface Own {
  pictures: (VideoPicture & { at: number })[]
  /** When the Marketer began one, for the limit. */
  made: number[]
  /** When it took pictures, for theirs. */
  shots: number[]
  /** What shows a program's window, or a page of a server on this computer: folders in `made`, and pictures. It never goes out unseen, so this is kept for good. */
  windows: string[]
}
interface Shelf { boards: Map<string, Board>; own: Own; broken: boolean }

const root = () => join(dataDir(), 'videos')
/**
 * Where a project's finished videos are. Agents may put files from here into drafts, and from nowhere
 * else in Switchboard's data. The real place, as drafts have it: compared with another name of the same
 * folder, a video would look as if no draft needed it.
 */
export const madeDir = (project: string): string => real(join(root(), project, 'made'))

const read = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8')) as T
function write(file: string, what: unknown): void {
  mkdirSync(join(file, '..'), { recursive: true })
  writeFileSync(`${file}.tmp`, JSON.stringify(what))
  renameSync(`${file}.tmp`, file)
}
const sizeOf = (dir: string): number => readdirSync(dir).reduce((n, f) => n + statSync(join(dir, f)).size, 0)
const part = (v: unknown, key: string): any => (v && typeof v === 'object' ? (v as Record<string, unknown>)[key] : undefined)
const text = (v: unknown): string => (typeof v === 'string' ? v : '')

/** How a channel takes a video: as one, or in a post. Null when it doesn't. */
export const videoKind = (info: ChannelInfo | undefined): DraftKind | null =>
  (['video', 'post'] as const).find((k) => info?.max[k] && info.can[k].way !== 'no' && info.files?.some((f) => f.kind === k && f.role === 'video')) ?? null

export class VideoShelf {
  private open = new Map<string, Shelf>()
  private timer: NodeJS.Timeout | null = null
  /** Storyboards that are being made into a video, or wait for it. */
  private making = new Map<string, Promise<Made>>()

  constructor(readonly videos: Videos, private outreach: Outreach) {}

  /** Once the app is ready. */
  start(): void {
    this.videos.start()
    this.timer = setInterval(() => void this.clean(), DAY / 4)
    setTimeout(() => void this.clean(), 5 * 60_000).unref()
  }

  /** Before Switchboard ends, or when its window closes. */
  stop(ending = false): void {
    if (ending && this.timer) clearInterval(this.timer)
    this.videos.cancel()
  }

  /* ---------- What's saved ---------- */

  private at(project: string): Shelf {
    // The id becomes a folder's name, so it has to be a project's.
    if (typeof project !== 'string' || !/^[\w-]+$/.test(project) || !store.data.projects.some((p) => p.id === project)) throw new Error('That project no longer exists.')
    let s = this.open.get(project)
    if (!s) this.open.set(project, (s = this.load(project)))
    return s
  }

  private load(project: string): Shelf {
    const s: Shelf = { boards: new Map(), own: { pictures: [], made: [], shots: [], windows: [] }, broken: false }
    const dir = join(root(), project)
    const attempt = (file: string, take: () => void) => {
      try {
        take()
      } catch (e) {
        // Nothing is thrown away while it isn't known what this needs.
        s.broken = true
        log({ kind: 'warn', summary: `Videos: ${file} can’t be read (${(e as Error).message})` })
      }
    }
    if (existsSync(join(dir, 'project.json'))) attempt('project.json', () => { s.own = { ...s.own, ...read<Own>(join(dir, 'project.json')) } })
    if (existsSync(join(dir, 'boards'))) for (const f of readdirSync(join(dir, 'boards')).filter((x) => x.endsWith('.json'))) attempt(f, () => { const b = read<Board>(join(dir, 'boards', f)); s.boards.set(b.id, b) })
    return s
  }

  private keep(project: string, b: Board): void {
    write(join(root(), project, 'boards', `${b.id}.json`), b)
    emit({ type: 'videos', project })
  }

  private keepOwn(project: string): void {
    write(join(root(), project, 'project.json'), this.at(project).own)
  }

  private find(project: string, id: unknown): Board {
    const b = this.at(project).boards.get(String(id))
    if (!b) throw new Error('There’s no storyboard with this id.')
    return b
  }

  private last(b: Board): Made | null {
    return b.videos.findLast((v) => existsSync(v.video)) ?? null
  }

  /** The newest draft with one of its videos in it. */
  private draftOf(project: string, b: Board, drafts: Draft[]): Draft | null {
    return drafts.find((d) => d.files.some((f) => b.videos.some((v) => inside(join(madeDir(project), v.id), f.path)))) ?? null
  }

  private async drafts(project: string): Promise<Draft[]> {
    return (await this.outreach.state(project)).drafts
  }

  private entry(project: string, b: Board, drafts: Draft[]): VideoEntry {
    const v = this.last(b)
    const scenes: unknown[] = Array.isArray(part(b.storyboard, 'scenes')) ? part(b.storyboard, 'scenes') : []
    return {
      id: b.id, title: text(part(b.storyboard, 'title')), shape: part(b.storyboard, 'shape') === 'short' ? 'short' : 'wide', scenes: scenes.length,
      seconds: Math.round(scenes.reduce((n: number, x) => n + (Number(part(x, 'seconds')) || 0), 0) * 10) / 10,
      updatedAt: b.updatedAt, by: b.by, draft: this.draftOf(project, b, drafts)?.id ?? null, video: v && shape(v), stale: !!v && v.rev !== b.rev
    }
  }

  /** Newest first. */
  async list(project: string): Promise<VideoEntry[]> {
    const { boards } = this.at(project)
    const drafts = await this.drafts(project)
    return [...boards.values()].sort((a, b) => b.updatedAt - a.updatedAt).map((b) => this.entry(project, b, drafts))
  }

  async board(project: string, id: unknown): Promise<VideoBoard> {
    const b = this.find(project, id)
    const { draft, video, stale } = this.entry(project, b, await this.drafts(project))
    return { id: b.id, rev: b.rev, storyboard: b.storyboard as Storyboard, draft, video, stale }
  }

  /** Save one, unfinished or not. `rev`: the one it was changed from. */
  save(project: string, id: string | null, rev: number, storyboard: unknown, by = 'you'): { id: string; rev: number } {
    const s = this.at(project)
    if (!storyboard || typeof storyboard !== 'object' || Array.isArray(storyboard)) throw new Error('That isn’t a storyboard.')
    const said = JSON.stringify(storyboard)
    if (said.length > BOARD_BYTES) throw new Error('This storyboard is too large to save.')
    if (id === null) {
      if (s.boards.size >= BOARDS) throw new Error(`This project has ${BOARDS} storyboards, which is the most. Remove one first.`)
      const b: Board = { id: randomUUID().slice(0, 8), rev: 1, by, updatedAt: Date.now(), storyboard: JSON.parse(said), videos: [] }
      this.keep(project, b)
      s.boards.set(b.id, b)
      return { id: b.id, rev: 1 }
    }
    const b = this.find(project, id)
    if (b.rev !== rev) throw new Error(`${b.by === 'you' ? 'The user' : b.by} changed this storyboard in the meantime.`)
    if (JSON.stringify(b.storyboard) === said) return { id, rev }
    const next: Board = { ...b, rev: rev + 1, by, updatedAt: Date.now(), storyboard: JSON.parse(said) }
    this.keep(project, next)
    s.boards.set(id, next)
    return { id, rev: next.rev }
  }

  /** Its videos stay as long as a draft needs them. */
  remove(project: string, id: string): void {
    const b = this.find(project, id)
    if (this.making.has(b.id)) throw new Error('A video is being made of it. Wait until it’s done, or cancel it.')
    rmSync(join(root(), project, 'boards', `${b.id}.json`), { force: true })
    this.at(project).boards.delete(b.id)
    emit({ type: 'videos', project })
  }

  /** The project was removed. */
  async removed(project: string): Promise<void> {
    if (!/^[\w-]+$/.test(project) || store.data.projects.some((p) => p.id === project)) return
    this.open.delete(project)
    await this.clean()
  }

  /* ---------- Pictures ---------- */

  /** Take a picture for a project's storyboards. `only`: the folders an agent may take it from; null for the user. */
  async accept(project: string, path: unknown, only: string[] | null = null): Promise<VideoPicture> {
    const { own } = this.at(project)
    if (own.pictures.length >= PICTURES) throw new Error(`This project has ${PICTURES} pictures for videos, which is the most. Ones that no storyboard uses go away after two weeks.`)
    const p = await acceptPicture(path, only)
    own.pictures = [{ ...p, at: Date.now() }, ...own.pictures.filter((x) => x.ref !== p.ref)]
    this.keepOwn(project)
    return p
  }

  /** Take a picture for posts and videos, and keep it with what was made. `window`: it shows a program's window. One of a server's page says so itself. */
  async shot(project: string, name: string, window: boolean, take: () => Promise<Shot>): Promise<{ path: string; picture: VideoPicture; bytes: Buffer }> {
    const s = this.at(project)
    if (s.broken) throw new Error('What was made for this project can’t be read right now, so no picture is taken.')
    s.own.shots = s.own.shots.filter((at) => at > Date.now() - DAY)
    if (s.own.shots.length >= SHOTS_PER_DAY) throw new Error(`${SHOTS_PER_DAY} pictures were taken for this project within a day, which is the most.`)
    s.own.shots.push(Date.now())
    this.keepOwn(project)
    const bytes = await take()
    const id = `shot-${randomUUID()}`
    const path = join(madeDir(project), id, `${name}.png`)
    // Known before it's there: nobody can use it without that.
    if (window || bytes.live) this.mark(project, id, createHash('sha256').update(bytes).digest('hex').slice(0, 16))
    mkdirSync(join(path, '..'), { recursive: true })
    writeFileSync(path, bytes)
    return { path, picture: await this.accept(project, path, [madeDir(project)]), bytes }
  }

  private mark(project: string, ...ids: string[]): void {
    this.at(project).own.windows.push(...ids)
    this.keepOwn(project)
  }

  /** Whether one of these files shows a program's window or a server's page, by itself or in a video. When that can't be told, it does. */
  fromWindow(project: string, paths: string[]): boolean {
    const dir = madeDir(project)
    const mine = paths.filter((p) => inside(dir, p))
    const { own, broken } = this.at(project)
    return mine.length > 0 && (broken || own.windows.some((id) => mine.some((p) => inside(join(dir, id), p))))
  }

  /** The project's pictures, newest first. */
  used(project: string): VideoPicture[] {
    return this.at(project).own.pictures.filter((p) => pictureFile(p.ref)).map(({ at: _, ...p }) => p)
  }

  /** Addresses for the window; null for one that's gone or isn't this project's. */
  pictures(project: string, refs: PictureRef[]): (string | null)[] {
    const { own } = this.at(project)
    return refs.map((r) => {
      const file = own.pictures.some((p) => p.ref === r) ? pictureFile(r) : null
      return file && checkedUrl(file, r)
    })
  }

  /** A picture itself, for whoever draws with it: a canvas can't be read again after drawing one from its address. */
  async picture(project: string, ref: PictureRef): Promise<{ type: string; bytes: Uint8Array } | null> {
    return this.at(project).own.pictures.some((p) => p.ref === ref) ? readPicture(ref) : null
  }

  /** The address of the last video that was made. */
  watch(project: string, id: string): string | null {
    const v = this.last(this.find(project, id))
    return v && checkedUrl(v.video, v.id)
  }

  /* ---------- Making one ---------- */

  /** What's wrong with a storyboard, and what's only worth a second look. Its pictures have to be this project's. */
  check(project: string, raw: unknown): { problems: Problem[]; hints: string[] } {
    const r = checkStoryboard(raw)
    if ('problems' in r) return { problems: r.problems, hints: [] }
    const { own } = this.at(project)
    return { problems: missing(r.storyboard, (p) => own.pictures.some((x) => x.ref === p)), hints: tooFast(r.storyboard) }
  }

  /**
   * Make a video of a saved storyboard. If one of its videos is in a draft that can still be changed, the
   * new one takes its place there, and the draft needs a new approval. `by`: the Marketer's name, who has a limit.
   */
  async make(project: string, id: string, rev: number | null, by: string | null = null): Promise<VideoResult> {
    const b = this.find(project, id)
    if (rev !== null && b.rev !== rev) throw new Error('This storyboard changed in the meantime.')
    const going = this.making.get(b.id)
    if (going) return shape(await going)
    const { problems } = this.check(project, b.storyboard)
    if (problems.length) throw new Error(problems.map((p) => p.text).join('\n'))
    const { own } = this.at(project)
    own.made = own.made.filter((at) => at > Date.now() - DAY)
    if (by && own.made.length >= PER_DAY) throw new Error(`The Marketer has made ${PER_DAY} videos for this project within a day, which is the most. The user can still make this one, under “Marketing & support”.`)
    const now = this.begin(project, b, by)
    this.making.set(b.id, now)
    try {
      return shape(await now)
    } finally {
      this.making.delete(b.id)
      emit({ type: 'videos', project })
    }
  }

  private async begin(project: string, b: Board, by: string | null): Promise<Made> {
    mkdirSync(madeDir(project), { recursive: true })
    const disk = await statfs(root())
    if (disk.bavail * disk.bsize < FREE) throw new Error('There’s less than 1 GB left on the disk, so no video is made.')
    if (by) {
      this.at(project).own.made.push(Date.now())
      this.keepOwn(project)
    }
    const r = checkStoryboard(b.storyboard)
    if ('problems' in r) throw new Error(r.problems[0].text)
    const { storyboard } = r
    const made: Made = { ...(await this.videos.render(storyboard, { project, storyboard: b.id, to: madeDir(project) })), at: Date.now(), rev: b.rev, description: storyboard.description, shown: shownIn(storyboard) }
    if (picturesOf(storyboard).some((p) => this.at(project).own.windows.includes(p))) this.mark(project, made.id)
    // It can have been changed or removed since.
    const now = this.at(project).boards.get(b.id)
    if (now) {
      const before = this.last(now)
      const next = { ...now, videos: [...now.videos.filter((v) => existsSync(v.video)), made] }
      this.at(project).boards.set(b.id, next)
      this.keep(project, next)
      await this.replace(project, now, before, made, by).catch((e) => log({ kind: 'warn', summary: `Videos: the new video isn’t in its draft (${(e as Error).message})` }))
    }
    void this.clean()
    return made
  }

  /** The new video into the draft that has the old one. What the user wrote there stays, unless the storyboard says something else now. */
  private async replace(project: string, b: Board, before: Made | null, v: Made, by: string | null): Promise<void> {
    const d = this.draftOf(project, b, await this.drafts(project))
    // One the user turned down stays that way, unless they made the new video.
    if (!d || !canEdit(d) || (by && d.status === 'rejected')) return
    await this.outreach.at(project).edit(d.id, {
      role: d.role, channel: d.channel, kind: d.kind, answers: d.answers, options: d.options,
      title: d.title !== null && before && before.title !== v.title ? v.title : d.title,
      // A post for many channels has words and pictures of its own.
      body: !d.group && before && before.description !== v.description ? v.description : d.body,
      files: [...(d.group ? d.files.filter((f) => f.role === 'image') : []), ...filesFor(channelVia(d.channel, d.via)!, d.kind, v)]
    }, v.shown)
  }

  /** Its last video, when that's what the storyboard says now. */
  finished(project: string, id: string): Made {
    const b = this.find(project, id)
    const v = this.last(b)
    if (!v) throw new Error('There’s no video of this storyboard yet.')
    if (v.rev !== b.rev) throw new Error('The storyboard was changed since its video was made. Make it again first.')
    return v
  }

  /** What a draft with its last video would be. `more`: what the Marketer wrote for this channel. */
  async draftFor(project: string, id: string, channel: string, more: { title?: string; body?: string; options?: Record<string, string> } = {}): Promise<{ input: DraftInput; shown: string }> {
    const v = this.finished(project, id)
    const info = channelIn((await this.outreach.state(project)).connections, channel)
    const kind = videoKind(info)
    if (!info || !kind) throw new Error(`${info?.name ?? 'This channel'} takes no videos.`)
    const title = more.title || v.title
    return {
      input: { role: 'marketing', channel: info.id, kind, answers: null, options: more.options ?? {}, title: info.max[kind]?.title ? title : null, body: more.body || v.description || title, files: filesFor(info, kind, v) },
      shown: v.shown
    }
  }

  /** The user puts a video into a new draft. */
  async toDraft(project: string, id: string, channel: string): Promise<string> {
    const { input, shown } = await this.draftFor(project, id, channel)
    const draft = await this.outreach.at(project).add(input, shown)
    emit({ type: 'videos', project })
    return draft
  }

  /* ---------- Throwing away ---------- */

  /** Old videos no draft needs, and pictures no storyboard has. When it isn't certain what's needed, nothing goes. */
  async clean(): Promise<void> {
    if (!existsSync(root())) return
    try {
      const needed = await this.outreach.needed()
      if (!needed) return
      const keep = new Set<PictureRef>()
      let sure = true
      const now = Date.now()
      for (const project of readdirSync(root())) {
        const gone = !store.data.projects.some((p) => p.id === project)
        const s = gone ? { boards: new Map<string, Board>(), own: { pictures: [], made: [], shots: [], windows: [] }, broken: false } as Shelf : this.at(project)
        if (s.broken) { sure = false; continue }
        this.cleanVideos(project, s, needed, now, gone)
        if (gone) {
          if (!existsSync(madeDir(project)) || !readdirSync(madeDir(project)).length) rmSync(join(root(), project), { recursive: true, force: true })
          continue
        }
        const inUse = new Set([...s.boards.values()].flatMap((b) => [...JSON.stringify(b.storyboard).matchAll(/"([0-9a-f]{16})"/g)].map((m) => m[1])))
        const left = s.own.pictures.filter((p) => inUse.has(p.ref) || p.at > now - KEEP_PICTURES)
        if (left.length < s.own.pictures.length) {
          s.own.pictures = left
          this.keepOwn(project)
        }
        for (const r of [...inUse, ...left.map((p) => p.ref)]) if (isPictureRef(r)) keep.add(r)
      }
      if (sure) prunePictures(keep, now - DAY)
    } catch (e) {
      log({ kind: 'warn', summary: `Videos: couldn’t clean up (${(e as Error).message})` })
    }
  }

  private cleanVideos(project: string, s: Shelf, needed: Set<string>, now: number, gone: boolean): void {
    const dir = madeDir(project)
    if (!existsSync(dir)) return
    const kept = new Set([...s.boards.values()].flatMap((b) => b.videos.map((v) => v.id)))
    const spare = readdirSync(dir).map((id) => ({ id, path: join(dir, id), at: statSync(join(dir, id)).mtimeMs }))
      // A draft may just be being written, so a new one always stays.
      .filter((v) => v.at < now - DAY && ![...needed].some((f) => inside(v.path, f)))
      .sort((a, b) => b.at - a.at)
    let bytes = 0
    let n = 0
    for (const v of spare) {
      bytes += sizeOf(v.path)
      if (!gone && kept.has(v.id) && v.at > now - KEEP_VIDEOS && bytes <= KEEP_BYTES) continue
      rmSync(v.path, { recursive: true, force: true })
      n++
    }
    if (!n) return
    log({ kind: 'info', summary: `Deleted ${n} old video${n === 1 ? '' : 's'} that no draft uses` })
    if (gone) return
    for (const b of s.boards.values()) if (b.videos.some((v) => !existsSync(v.video))) {
      b.videos = b.videos.filter((v) => existsSync(v.video))
      write(join(root(), project, 'boards', `${b.id}.json`), b)
    }
    emit({ type: 'videos', project })
  }
}

const shape = ({ at: _a, rev: _r, description: _d, shown: _s, ...v }: Made): VideoResult => v

/** The files of a video that a channel takes. */
function filesFor(info: ChannelInfo, kind: DraftKind, v: Made): DraftFile[] {
  const all = [{ role: 'video', path: v.video }, { role: 'thumbnail', path: v.thumbnail }, ...(v.captions ? [{ role: 'captions', path: v.captions }] : [])]
  return all.filter((f) => info.files?.some((r) => r.kind === kind && r.role === f.role)) as DraftFile[]
}

// How the Marketer makes videos: pictures of the project, a storyboard, a render, a draft. Making one
// isn't posting it, so nobody has to approve that; the draft at the end waits like any other. The
// calls go through the same gate as the rest (see agents.ts).
//
// The guide to storyboards is long, so it's the answer of a tool: only who makes a video reads it.
import { readFile } from 'node:fs/promises'
import { isAbsolute } from 'node:path'
import { CHANNELS } from '../../shared/channels'
import { LONGEST } from '../../shared/storyboard'
import { storyboardGuide } from '../../shared/storyboardGuide'
import type { VideoResult } from '../../shared/video'
import { isSecret } from '../officeRepo'
import { store } from '../store'
import { PER_DAY, videoKind, type VideoShelf } from '../video/shelf'
import { open, quoted, refusal, type Tool } from './agents'
import type { Outreach } from './index'
import { hasSecret } from './text'

const id = { type: 'string', description: 'The storyboard’s id' }
const object = (properties: Record<string, unknown>, required: string[] = []) => ({ type: 'object', properties, required, additionalProperties: false })
const str = (v: unknown): string => (typeof v === 'string' ? v : '')
const MOST = 30
/** A render can outlast this. Longer, and what the agent said so far would have to be read again at the full price. */
const WAIT_MS = 4 * 60_000

const shelfOf = (o: Outreach): VideoShelf => {
  if (!o.videos) throw new Error('Videos can’t be made here.')
  return o.videos
}
const words = (text: string) => ({ type: 'text', text })
const secrets = 'There’s something in it that looks like a key or a password, so it wasn’t saved. Take it out.'

/** What's said about a video, without the paths in Switchboard's own folder. */
const about = (v: VideoResult) => ({ seconds: v.seconds, megabytes: Math.round(v.bytes / 1e5) / 10, captions: !!v.captions, notes: v.notes })

const how = (): string => `
# How to do it here

1. Look at "channels" to see where the video can go, and at "videos" for earlier ones. In a series, keep style, theme, accent and music.
2. Find pictures in the project with Glob (PNG, JPEG or WebP, up to 25 MB), and look at the likely ones with Read. Give the good ones to video_pictures, which answers with their references. It also lists those you gave it before.
3. Give the storyboard to video_save. If something is wrong with it, nothing is saved, and you're told what and where. Put only that right.
4. Make the video with video_render, and look at the picture it answers with: one frame of each scene. Is everything readable, and does each picture show what it should? Put everything right in one go, save it and render again. You have ${PER_DAY} renders a day.
5. Put it into a draft with video_draft. Title, description, thumbnail and captions come with it.

The user decides whether it's published. Even in automatic mode, a draft waits for them when there's a web address (also one like "itch.io") or an @ in any text or code of the video. Use one only where it's worth that.

Without pictures to use, make no video, and say so in your report: text alone is rarely worth watching.
`

// Pure, so that Switchboard Lite is built without it.
export const VIDEO_TOOLS: Tool[] = /* @__PURE__ */ (() => [
  {
    name: 'video_guide', role: 'marketing', ready: true,
    description: 'For the studio’s Marketer only. How to make a devlog video or a Short. Read it once, before the first storyboard of a job. Without a video to make, leave it alone.',
    inputSchema: object({}),
    run: async () => [words(storyboardGuide() + how())]
  },
  {
    name: 'video_pictures', role: 'marketing',
    description: 'For the studio’s Marketer only. The project’s pictures for videos, with the references a storyboard names them by. With `add`: takes these files first.',
    inputSchema: object({ add: { type: 'array', items: { type: 'string' }, description: 'Whole paths of PNG, JPEG or WebP files in the project’s folders' } }),
    async run(o, p, a) {
      const shelf = shelfOf(o)
      const folders = store.data.projects.find((x) => x.id === p.project)?.folders ?? []
      const added: unknown[] = []
      for (const path of (Array.isArray(a.add) ? a.add : []).slice(0, MOST)) {
        const why = typeof path !== 'string' || !isAbsolute(path) ? 'Give the whole path.' : refusal('marketing', 'Read', { file_path: path }, folders, folders[0] ?? '', isSecret)
        try {
          if (why) throw new Error(why)
          const { ref, w, h } = await shelf.accept(p.project, path, folders)
          added.push({ path, ref, size: `${w}×${h}` })
        } catch (e) {
          added.push({ path, refused: (e as Error).message })
        }
      }
      const all = shelf.used(p.project)
      return { ...(added.length ? { added } : {}), pictures: all.slice(0, MOST * 2).map((x) => ({ ref: x.ref, name: x.name, size: `${x.w}×${x.h}` })), ...(all.length > MOST * 2 ? { more: all.length - MOST * 2 } : {}) }
    }
  },
  {
    name: 'videos', role: 'marketing',
    description: 'For the studio’s Marketer only. The project’s storyboards, newest first, and which have a video or a draft. With an id: that storyboard in full, to change it.',
    inputSchema: object({ id }),
    async run(o, p, a) {
      const shelf = shelfOf(o)
      if (a.id) {
        const { video, ...b } = await shelf.board(p.project, a.id)
        return { ...b, video: video && about(video) }
      }
      return { storyboards: (await shelf.list(p.project)).slice(0, MOST).map(({ video, ...b }) => ({ ...b, updatedAt: new Date(b.updatedAt).toISOString(), video: video && about(video) })) }
    }
  },
  {
    name: 'video_save', role: 'marketing',
    description: 'For the studio’s Marketer only. Check a storyboard and save it with the project. Without an id it’s a new one. The format is in video_guide.',
    inputSchema: object({ storyboard: { type: 'object', description: `The whole storyboard, at most ${LONGEST.wide} seconds long` }, id, rev: { type: 'number', description: 'With an id: the "rev" you last saw. If somebody changed it since, it isn’t saved.' } }, ['storyboard']),
    async run(o, p, a) {
      const shelf = shelfOf(o)
      const { problems, hints } = shelf.check(p.project, a.storyboard)
      if (problems.length) return { saved: false, problems: problems.map((x) => x.text) }
      if (hasSecret(texts(a.storyboard), [])) throw new Error(secrets)
      return { saved: true, ...shelf.save(p.project, a.id ? str(a.id) : null, Number(a.rev), a.storyboard, p.name), ...(hints.length ? { hints } : {}) }
    }
  },
  {
    name: 'video_render', role: 'marketing', ready: true,
    description: 'For the studio’s Marketer only. Make the video of a saved storyboard, and see a frame of each scene. It answers when the video is done, which takes about as long as the video. If it says that it isn’t done yet, call it again with the same id; it goes on where it was.',
    inputSchema: object({ id }, ['id']),
    async run(o, p, a) {
      const shelf = shelfOf(o)
      let timer: NodeJS.Timeout | undefined
      const late = new Promise<null>((done) => { timer = setTimeout(() => done(null), WAIT_MS) })
      try {
        const v = await Promise.race([shelf.make(p.project, str(a.id), null, p.name), late])
        if (!v) return [words('It isn’t done yet. Call video_render again with the same id.')]
        return [words(quoted({ done: true, ...about(v), next: 'Look at the frames below. Then video_draft, or change the storyboard.' })), { type: 'image', data: (await readFile(v.sheet)).toString('base64'), mimeType: 'image/jpeg' }]
      } finally {
        clearTimeout(timer)
      }
    }
  },
  {
    name: 'video_draft', role: 'marketing',
    description: 'For the studio’s Marketer only. Put the finished video of a storyboard into a draft for one channel, with its thumbnail and captions where the channel takes them. The user decides whether it goes out. After a new render, a draft that still waits gets the new video by itself.',
    inputSchema: object({
      id, channel: { type: 'string', description: 'The channel’s id. Look at it with "channels" first' }, title: { type: 'string', description: 'Empty: the storyboard’s' }, text: { type: 'string', description: 'The description, or the post. Empty: the storyboard’s description' },
      options: { type: 'object', description: 'The channel’s own options, by their key. A switch is "yes" or "no"', additionalProperties: { type: 'string' } }
    }, ['id', 'channel']),
    async run(o, p, a, done) {
      const info = CHANNELS[str(a.channel)]
      const kind = videoKind(info)
      if (!info || !kind || !open(await o.state(p.project), info, 'marketing').includes(kind)) {
        const state = await o.state(p.project)
        const where = Object.values(CHANNELS).filter((c) => { const k = videoKind(c); return k && open(state, c, 'marketing').includes(k) }).map((c) => c.id)
        throw new Error(where.length ? `This project can’t publish a video there. It can on: ${where.join(', ')}.` : 'No channel of this project takes videos yet. The user can connect one, such as YouTube, under “Marketing & support”. The video stays with its storyboard until then; say so in your report.')
      }
      const options = Object.fromEntries(Object.entries(a.options && typeof a.options === 'object' ? a.options : {}).filter((e): e is [string, string] => typeof e[1] === 'string'))
      const { input, shown } = shelfOf(o).draftFor(p.project, str(a.id), info.id, { title: str(a.title), body: str(a.text), options })
      const r = await o.propose(p.project, 'marketing', p.name, input, shown)
      done.drafts.push({ id: r.id, out: r.status === 'goes out' })
      return r
    }
  }
])()

/** All texts in it, whatever they're called. */
const texts = (v: unknown): string => (typeof v === 'string' ? v : v && typeof v === 'object' ? Object.values(v).map(texts).join('\n') : '')

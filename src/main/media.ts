import { protocol } from 'electron'
import { createHash } from 'node:crypto'
import { createReadStream, existsSync, mkdirSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { basename, extname, isAbsolute, join, resolve } from 'node:path'
import { Readable } from 'node:stream'
import type { MediaRef } from '../shared/types'
import { dataDir } from './paths'

/**
 * Screenshots and recordings, served to the UI as sb-media://m/<token>. Image data from
 * transcripts is written to a cache folder instead of being kept in the UI as base64, which
 * makes long sessions with many screenshots slow. Only files registered here can be loaded:
 * the token isn't a path.
 */
const SCHEME = 'sb-media'
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000

const TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime'
}
/** 3D models people in the office make. */
export const MODEL_EXTS = ['glb', 'gltf', 'obj', 'fbx', 'stl', 'ply', 'dae', '3mf', 'usdz', 'blend']
export const IMAGE_EXTS = ['png', 'jpg', 'jpeg', 'webp', 'gif']
const EXT_FOR: Record<string, string> = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/gif': '.gif' }

const files = new Map<string, string>()
const cacheDir = () => join(dataDir(), 'media-cache')

/** Must run before the app is ready. */
export function registerMediaScheme(): void {
  protocol.registerSchemesAsPrivileged([{ scheme: SCHEME, privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true } }])
}

export function serveMedia(): void {
  protocol.handle(SCHEME, async (req) => {
    const file = files.get(new URL(req.url).pathname.slice(1))
    if (!file) return new Response(null, { status: 404 })
    try {
      const { size } = await stat(file)
      const headers: Record<string, string> = {
        'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
        'accept-ranges': 'bytes'
      }
      // Videos seek with range requests.
      const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') ?? '')
      let start = 0
      let end = size - 1
      if (m && (m[1] || m[2])) {
        start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]))
        if (m[1] && m[2]) end = Math.min(end, Number(m[2]))
        if (start > end) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } })
        headers['content-range'] = `bytes ${start}-${end}/${size}`
      }
      headers['content-length'] = String(Math.max(0, end - start + 1))
      if (!size) return new Response(null, { status: 200, headers })
      const body = Readable.toWeb(createReadStream(file, { start, end })) as unknown as ReadableStream
      return new Response(body, { status: headers['content-range'] ? 206 : 200, headers })
    } catch {
      return new Response(null, { status: 404 })
    }
  })
}

/** Drop cached images nobody has needed for a week; they're rewritten when a session is opened. */
export function pruneMediaCache(): void {
  try {
    for (const f of readdirSync(cacheDir())) {
      const p = join(cacheDir(), f)
      if (Date.now() - statSync(p).mtimeMs > MAX_AGE_MS) unlinkSync(p)
    }
  } catch {
    /* no cache yet */
  }
}

function register(file: string, version = ''): string {
  const token = createHash('sha1').update(`${file}\0${version}`).digest('hex')
  files.set(token, file)
  return `${SCHEME}://m/${token}`
}

/** URL for a file somebody is to look at. A new version of it gets a new one. */
export const checkedUrl = (file: string, version: string): string => register(file, version)

/** URL for an image held as base64 in a message. Falls back to a data: URL if it can't be cached. */
export function imageUrl(mediaType: string, data: string): string {
  const ext = EXT_FOR[mediaType]
  if (ext) {
    try {
      const file = join(cacheDir(), createHash('sha1').update(data).digest('hex') + ext)
      if (!existsSync(file)) {
        mkdirSync(cacheDir(), { recursive: true })
        writeFileSync(file, Buffer.from(data, 'base64'))
      }
      return register(file)
    } catch {
      /* fall through */
    }
  }
  return `data:${mediaType};base64,${data}`
}

const MEDIA_EXTS = [...IMAGE_EXTS, 'mp4', 'webm', 'mov']
const pathsWith = (exts: string[]): RegExp[] => [
  new RegExp(`["'\`]([^"'\`\\r\\n]{1,400}?\\.(?:${exts.join('|')}))["'\`]`, 'gi'),
  // Only from the start of a word: trying every letter of a long one takes seconds.
  new RegExp(`((?:[A-Za-z]:[\\\\/]|(?<![\\w.~@/\\\\-])[\\w.~@/\\\\-])[\\w.~@/\\\\+-]*\\.(?:${exts.join('|')}))\\b`, 'gi')
]
/** Tools that only look at or edit files: paths they mention weren't produced by them. */
const NOT_PRODUCERS = new Set(['Read', 'Grep', 'Glob', 'Edit', 'MultiEdit', 'Write', 'NotebookEdit', 'TodoWrite', 'WebSearch', 'WebFetch', 'Task', 'Agent'])

function localPath(p: string, cwd: string): string | null {
  // Never touch network paths: looking at \\host\share makes Windows send credentials there.
  if (/^[\\/]{2}/.test(p)) return null
  if (p.startsWith('~')) p = join(homedir(), p.slice(1))
  if (process.platform === 'win32') {
    if (/^\/[a-z]\//i.test(p)) p = `${p[1]}:${p.slice(2)}` // Git Bash's /c/Users/…
    else if (p.startsWith('/tmp/')) p = join(tmpdir(), p.slice(5))
  }
  const full = isAbsolute(p) ? p : resolve(cwd, p)
  return /^[\\/]{2}/.test(full) ? null : full
}

/**
 * Files with these extensions that a tool call wrote to disk: paths in its input or output whose
 * file changed while it ran. The time check keeps `ls assets/` from showing every image there.
 */
export function producedFiles(tool: { name: string; input: unknown; ts: number }, output: string, endTs: number, cwd: string, exts: string[]): { file: string; mtimeMs: number }[] {
  if (NOT_PRODUCERS.has(tool.name) || !cwd || !tool.ts) return []
  const input = tool.input as any
  const text = `${typeof input?.command === 'string' ? input.command : JSON.stringify(input ?? '')}\n${output}`.slice(0, 60_000)
  const candidates = new Set<string>()
  for (const re of pathsWith(exts)) for (const m of text.matchAll(re)) candidates.add(m[1])
  const out: { file: string; mtimeMs: number }[] = []
  const seen = new Set<string>()
  let checked = 0
  for (const c of candidates) {
    if (++checked > 60 || out.length >= 12) break
    const file = localPath(c.replace(/\\\\/g, '\\'), cwd)
    if (!file || seen.has(file)) continue
    seen.add(file)
    try {
      const st = statSync(file)
      if (!st.isFile() || !st.size || st.mtimeMs < tool.ts - 2000 || st.mtimeMs > endTs + 2000) continue
      out.push({ file, mtimeMs: st.mtimeMs })
    } catch {
      /* not a real file */
    }
  }
  return out
}

/** Screenshots and recordings a tool call wrote to disk. */
export function producedMedia(tool: { name: string; input: unknown; ts: number }, output: string, endTs: number, cwd: string, videosOnly: boolean): MediaRef[] {
  return producedFiles(tool, output, endTs, cwd, videosOnly ? MEDIA_EXTS.filter((x) => !IMAGE_EXTS.includes(x)) : MEDIA_EXTS)
    .map(({ file, mtimeMs }) => ({ kind: TYPES[extname(file).toLowerCase()].startsWith('video/') ? 'video' : 'image', src: register(file, String(mtimeMs)), name: basename(file) }))
}

/** An address for a file the caller has checked, or null when it's gone or isn't a picture or model. */
export function fileUrl(file: string): string | null {
  if (![...IMAGE_EXTS, ...MODEL_EXTS].includes(extname(file).slice(1).toLowerCase())) return null
  try {
    const st = statSync(file)
    return st.isFile() && st.size ? register(file, String(st.mtimeMs)) : null
  } catch {
    return null
  }
}

/** Line counts for files Claude edited (null when a file can't be read or is too big to matter). */
export async function lineCounts(paths: string[]): Promise<(number | null)[]> {
  return Promise.all(
    paths.slice(0, 50).map(async (p) => {
      try {
        if (typeof p !== 'string' || !isAbsolute(p) || /^[\\/]{2}/.test(p)) return null
        if ((await stat(p)).size > 5_000_000) return null
        const text = await readFile(p, 'utf8')
        return text ? text.split('\n').length - (text.endsWith('\n') ? 1 : 0) : 0
      } catch {
        return null
      }
    })
  )
}

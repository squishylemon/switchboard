// The pictures of storyboards. Each is copied when it's accepted, under the start of its own hash, so
// a storyboard can name it without a path and the video can be made again when the original is gone.
// Which project has which is in shelf.ts.
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, rmSync, statSync } from 'node:fs'
import { mkdir, open, readFile, realpath, rename, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { isPictureRef, type PictureRef } from '../../shared/storyboard'
import type { VideoPicture } from '../../shared/video'
import { dataDir, inside } from '../paths'

const MAX_BYTES = 25e6
const MAX_SIDE = 16_000
const MAX_PIXELS = 50e6

const folder = () => join(dataDir(), 'video-pictures')
const ENDINGS: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }
export const pictureFile = (ref: PictureRef): string | null =>
  isPictureRef(ref) ? Object.values(ENDINGS).map((e) => join(folder(), `${ref}.${e}`)).find((f) => existsSync(f)) ?? null : null

/** Delete all but these, if they've been there since before `old`. */
export function prunePictures(keep: Set<PictureRef>, old: number): void {
  if (!existsSync(folder())) return
  for (const f of readdirSync(folder())) if (!keep.has(f.split('.')[0]) && statSync(join(folder(), f)).mtimeMs < old) rmSync(join(folder(), f), { force: true })
}

/** What a PNG, JPEG or WebP says about itself, or null for anything else. Nothing is decoded here. */
export function measure(b: Buffer): { type: string; w: number; h: number } | null {
  const text = (at: number, n: number) => b.toString('latin1', at, at + n)
  try {
    if (text(0, 8) === '\x89PNG\r\n\x1a\n' && text(12, 4) === 'IHDR') return { type: 'image/png', w: b.readUInt32BE(16), h: b.readUInt32BE(20) }
    if (text(0, 4) === 'RIFF' && text(8, 4) === 'WEBP') {
      const kind = text(12, 4)
      if (kind === 'VP8X') return { type: 'image/webp', w: b.readUIntLE(24, 3) + 1, h: b.readUIntLE(27, 3) + 1 }
      if (kind === 'VP8 ') return { type: 'image/webp', w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff }
      if (kind === 'VP8L') { const n = b.readUInt32LE(21); return { type: 'image/webp', w: (n & 0x3fff) + 1, h: ((n >>> 14) & 0x3fff) + 1 } }
    }
    if (b.readUInt16BE(0) === 0xffd8) {
      for (let at = 2; at + 9 < b.length;) {
        if (b[at] !== 0xff) return null
        const m = b[at + 1]
        if (m === 0xff) { at++; continue }
        // The frame header, which has the size: C0 to CF without C4, C8 and CC
        if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { type: 'image/jpeg', w: b.readUInt16BE(at + 7), h: b.readUInt16BE(at + 5) }
        at += 2 + b.readUInt16BE(at + 2)
      }
    }
  } catch {
    /* shorter than it says */
  }
  return null
}

/** Take a picture for storyboards. `only`: the folders an agent may take it from; null for the user, who may pick any. */
export async function acceptPicture(path: unknown, only: string[] | null): Promise<VideoPicture> {
  // Looking at \\host\share makes Windows send credentials there.
  if (typeof path !== 'string' || !path || /^[\\/]{2}/.test(path)) throw new Error('That isn’t a file on this computer.')
  const name = basename(path)
  let bytes: Buffer
  let real: string
  try {
    real = await realpath(path)
    if (/^[\\/]{2}/.test(real)) throw new Error()
    if (only) {
      const roots = await Promise.all(only.map((o) => realpath(o).catch(() => null)))
      if (!roots.some((r) => r && inside(r, real))) throw new RangeError(`${name} isn’t in one of the project’s folders.`)
    }
    const file = await open(real, 'r')
    try {
      const st = await file.stat()
      if (!st.isFile()) throw new Error()
      if (st.size > MAX_BYTES) throw new RangeError(`${name} is larger than ${MAX_BYTES / 1e6} MB.`)
      bytes = await file.readFile()
    } finally {
      await file.close()
    }
  } catch (e) {
    throw e instanceof RangeError ? new Error(e.message) : new Error(`${name} isn’t a file that can be read.`)
  }
  const m = measure(bytes)
  if (!m) throw new Error(`${name} isn’t a PNG, JPEG or WebP picture.`)
  if (!m.w || !m.h || m.w > MAX_SIDE || m.h > MAX_SIDE || m.w * m.h > MAX_PIXELS) throw new Error(`${name} is ${m.w}×${m.h}, which is too large for a video.`)
  const ref = createHash('sha256').update(bytes).digest('hex').slice(0, 16)
  const to = join(folder(), `${ref}.${ENDINGS[m.type]}`)
  if (!existsSync(to)) {
    await mkdir(folder(), { recursive: true })
    await writeFile(`${to}.tmp`, bytes)
    await rename(`${to}.tmp`, to)
  }
  return { ref, name, w: m.w, h: m.h }
}

/** Its bytes for the page, only while they're still the ones that were accepted. */
export async function readPicture(ref: PictureRef): Promise<{ type: string; bytes: Buffer } | null> {
  const file = pictureFile(ref)
  if (!file) return null
  const bytes = await readFile(file).catch(() => null)
  if (!bytes || createHash('sha256').update(bytes).digest('hex').slice(0, 16) !== ref) return null
  const m = measure(bytes)
  return m && { type: m.type, bytes }
}

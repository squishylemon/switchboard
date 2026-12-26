// The files of a draft: a fingerprint of each when the draft is written, and the same file or none
// when it goes out.
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { open, readFile, realpath, stat, type FileHandle } from 'node:fs/promises'
import { basename, extname, resolve } from 'node:path'
import type { ChannelInfo, DraftFile, DraftKind } from '../../shared/outreach'
import { inside } from '../paths'
import { ChannelError, type Attachment } from './channel'

/** A file as it was when it was put in the draft. */
export interface KnownFile extends DraftFile {
  size: number
  sha256: string
}

const TYPES: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif',
  mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mkv: 'video/x-matroska', avi: 'video/x-msvideo', mpg: 'video/mpeg', mpeg: 'video/mpeg',
  srt: 'application/x-subrip'
}
const extension = (path: string) => extname(path).slice(1).toLowerCase()

async function hashOf(path: string): Promise<string> {
  const hash = createHash('sha256')
  for await (const part of createReadStream(path)) hash.update(part)
  return hash.digest('hex')
}

/** Check a draft's files against the channel's rules. `only`: the folders an agent may take them from. */
export async function takeFiles(files: DraftFile[], kind: DraftKind, info: ChannelInfo, only: string[] | null): Promise<KnownFile[]> {
  const known: KnownFile[] = []
  for (const f of files) {
    const rule = info.files?.find((r) => r.kind === kind && r.role === f.role)
    if (!rule) throw new Error(`${info.name} takes no ${f.role} with this.`)
    if (files.filter((x) => x.role === f.role).length > rule.max) throw new Error(`${info.name} takes ${rule.max} of ${f.role} at most.`)
    const name = basename(f.path)
    // Only looking at \\host\share would make Windows send credentials there.
    // (A link in the project that leads to a server is followed all the same: the project is the user's own.)
    if (only && /^[\\/]{2}/.test(f.path) && !only.some((o) => inside(resolve(o), resolve(f.path)))) throw new Error(`${name} isn’t in one of the project’s folders.`)
    let path: string
    let size: number
    try {
      // Where it really is: a link in the project's folder could lead anywhere.
      path = await realpath(f.path)
      const st = await stat(path)
      if (!st.isFile()) throw new Error()
      size = st.size
    } catch {
      throw new Error(`${name} isn’t a file that can be read.`)
    }
    if (only) {
      const roots = await Promise.all(only.map((o) => realpath(o).catch(() => null)))
      if (!roots.some((r) => r && inside(r, path))) throw new Error(`${name} isn’t in one of the project’s folders.`)
    }
    if (!rule.types.includes(extension(path))) throw new Error(`${info.name} takes ${rule.types.join(', ')} for this, not ${extension(path) || 'a file without an ending'}.`)
    if (!size || size > rule.bytes) throw new Error(`${name} is ${size ? 'too large' : 'empty'}.`)
    known.push({ role: f.role, path, ...(f.alt ? { alt: f.alt } : {}), size, sha256: await hashOf(path) })
  }
  return known
}

/** The words of an .srt file, without its numbers and times. */
export async function captionsOf(f: KnownFile): Promise<string> {
  const bytes = await readFile(f.path)
  // The very bytes that would go out.
  if (createHash('sha256').update(bytes).digest('hex') !== f.sha256) throw new Error(`${basename(f.path)} changed just now. Try again.`)
  const text = bytes.toString('utf8')
  if (text.includes('\ufffd') || text.includes('\0')) throw new Error(`${basename(f.path)} isn’t a text file with captions.`)
  // Characters nobody can see stay in, because they go out as well. The first one can only say that it's UTF-8.
  return text.replace(/^\ufeff/, '').replace(/\r\n/g, '\n').split(/\n{2,}/).map((cue) => {
    const lines = cue.replace(/^[ \t\n]+|[ \t\n]+$/g, '').split('\n')
    const at = lines.findIndex((l) => l.includes('-->'))
    // Only the usual shape is left out; anything else is shown.
    return (at >= 0 && at < 2 && /^[\d:,. ]+-->[\d:,. ]+$/.test(lines[at]) && (!at || /^\d+$/.test(lines[0])) ? lines.slice(at + 1) : lines).join('\n')
  }).filter(Boolean).join('\n')
}

/** Whether it's still the file that was put in the draft. */
export async function unchanged(f: KnownFile): Promise<boolean> {
  try {
    return (await stat(f.path)).size === f.size && (await hashOf(f.path)) === f.sha256
  } catch {
    return false
  }
}

/** A file is checked in blocks of this size. */
const BLOCK = 256 * 1024

const CHANGED = 'has changed since it was approved, so nothing was published.'

/** The files for the adapter. Call `close` when it's through. */
export function attach(files: KnownFile[]): { list: Attachment[]; close(): Promise<void> } {
  const handles: FileHandle[] = []
  const list = files.map((f): Attachment => {
    const name = basename(f.path)
    let handle: FileHandle | null = null
    const hash = createHash('sha256')
    /** Fingerprints of the blocks that were read, from the start. One that's read again has to be the same. */
    const blocks: string[] = []
    const part = async (at: number, length: number): Promise<Buffer> => {
      if (at > blocks.length * BLOCK) throw new Error('Parts of a file have to be read in order.')
      try {
        if (!handle) handles.push((handle = await open(f.path, 'r')))
        const end = Math.min(at + length, f.size)
        // Whole blocks, so that each can be compared.
        const from = Math.floor(at / BLOCK) * BLOCK
        const buffer = Buffer.alloc(Math.min(Math.ceil(end / BLOCK) * BLOCK, f.size) - from)
        const { bytesRead } = await handle.read(buffer, 0, buffer.length, from)
        if (bytesRead !== buffer.length) throw new ChannelError('refused', `${name} ${CHANGED}`)
        for (let i = 0; i < buffer.length; i += BLOCK) {
          const block = buffer.subarray(i, i + BLOCK)
          const print = createHash('sha256').update(block).digest('hex')
          const n = (from + i) / BLOCK
          if (n === blocks.length) {
            hash.update(block)
            blocks.push(print)
          } else if (blocks[n] !== print) throw new ChannelError('refused', `${name} ${CHANGED}`)
        }
        if (from + buffer.length === f.size && hash.copy().digest('hex') !== f.sha256) throw new ChannelError('refused', `${name} ${CHANGED}`)
        return buffer.subarray(at - from, end - from)
      } catch (e) {
        throw e instanceof ChannelError ? e : new ChannelError('refused', `${name} can’t be read any more, so nothing was published.`)
      }
    }
    return { role: f.role, name, type: TYPES[extension(f.path)] ?? 'application/octet-stream', size: f.size, alt: f.alt ?? '', part, read: () => part(0, f.size) }
  })
  return { list, close: async () => void (await Promise.all(handles.map((h) => h.close()))) }
}

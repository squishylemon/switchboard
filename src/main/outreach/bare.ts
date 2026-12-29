// Pictures and videos without what cameras, phones and editors write into them: where it was taken, the
// device, names, earlier versions. For channels that publish a file as it is. What's seen stays the same.
import { measure } from '../video/pictures'

export interface Bare {
  bytes: Buffer
  type: string
  w: number
  h: number
}

/** The Exif value that says which way up the picture is. Without it, a photo could lie on its side. */
function turnOf(exif: Buffer): number {
  try {
    const at = 6
    const little = exif.toString('latin1', at, at + 2) === 'II'
    const u16 = (i: number) => (little ? exif.readUInt16LE(at + i) : exif.readUInt16BE(at + i))
    const first = little ? exif.readUInt32LE(at + 4) : exif.readUInt32BE(at + 4)
    for (let i = 0; i < u16(first); i++) {
      const entry = first + 2 + i * 12
      if (u16(entry) === 0x112) return u16(entry + 8) >= 1 && u16(entry + 8) <= 8 ? u16(entry + 8) : 1
    }
  } catch {
    /* it's cut off */
  }
  return 1
}

const onlyTurn = (n: number) => Buffer.from([0xff, 0xe1, 0, 34, ...Buffer.from('Exif\0\0MM\0*'), 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, n, 0, 0, 0, 0, 0, 0])

/** Up to the end of the picture: phones put a second picture or a short video behind it. */
function jpeg(b: Buffer): { bytes: Buffer; turn: number } | null {
  const parts: Buffer[] = []
  let turn = 1
  let at = 2
  while (at + 1 < b.length) {
    if (b[at] !== 0xff) return null
    const m = b[at + 1]
    if (m === 0xff) { at++; continue }
    if (m === 0xd9) return { bytes: Buffer.concat([b.subarray(0, 2), ...(turn > 1 ? [onlyTurn(turn)] : []), ...parts, b.subarray(at, at + 2)]), turn }
    if (at + 4 > b.length) return null
    let end = at + 2 + b.readUInt16BE(at + 2)
    const name = b.toString('latin1', at + 4, at + 16)
    if (m === 0xe1 && name.startsWith('Exif\0')) turn = turnOf(b.subarray(at + 4, end))
    // After the start of a scan, its data goes on until the next real marker.
    if (m === 0xda) while (end + 1 < b.length && (b[end] !== 0xff || b[end + 1] === 0 || b[end + 1] === 0xff || (b[end + 1] >= 0xd0 && b[end + 1] <= 0xd7))) end++
    // Of the parts for apps and comments, only what the colours need.
    if (!((m >= 0xe0 && m <= 0xef) || m === 0xfe) || (m === 0xe0 && name.startsWith('JFIF\0')) || (m === 0xe2 && name.startsWith('ICC_PROFILE\0')) || (m === 0xee && name.startsWith('Adobe'))) parts.push(b.subarray(at, end))
    at = end
  }
  return null
}

const PNG = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'cHRM', 'gAMA', 'iCCP', 'sBIT', 'sRGB', 'cICP', 'mDCV', 'cLLI', 'bKGD', 'pHYs', 'acTL', 'fcTL', 'fdAT'])

function png(b: Buffer): Buffer | null {
  const parts = [b.subarray(0, 8)]
  for (let at = 8; at + 12 <= b.length; ) {
    const end = at + 12 + b.readUInt32BE(at)
    const kind = b.toString('latin1', at + 4, at + 8)
    if (end > b.length) return null
    if (PNG.has(kind)) parts.push(b.subarray(at, end))
    if (kind === 'IEND') return Buffer.concat(parts)
    at = end
  }
  return null
}

const WEBP = new Set(['VP8X', 'VP8 ', 'VP8L', 'ALPH', 'ANIM', 'ANMF', 'ICCP'])

function webp(b: Buffer): Buffer | null {
  const parts: Buffer[] = []
  const all = Math.min(b.length, 8 + b.readUInt32LE(4))
  for (let at = 12; at + 8 <= all; ) {
    const size = b.readUInt32LE(at + 4)
    const kind = b.toString('latin1', at, at + 4)
    if (at + 8 + size > b.length) return null
    const part = Buffer.from(b.subarray(at, at + 8 + size))
    // It says in front whether there's Exif and XMP.
    if (kind === 'VP8X') part[8] &= ~0x0c
    if (WEBP.has(kind)) parts.push(size % 2 ? Buffer.concat([part, Buffer.alloc(1)]) : part)
    at += 8 + size + (size % 2)
  }
  const body = Buffer.concat([Buffer.from('WEBP'), ...parts])
  const head = Buffer.from('RIFF\0\0\0\0')
  head.writeUInt32LE(body.length, 4)
  return Buffer.concat([head, body])
}

/** Where a row of blocks with a length in front ends. */
function blocksEnd(b: Buffer, at: number): number {
  while (b.readUInt8(at)) at += 1 + b[at]
  return at + 1
}

/** Only its pictures, how long each stays and how often it plays: no comments, and nothing that programs keep in it. */
function gif(b: Buffer): Buffer | null {
  const colours = (flags: number) => (flags & 0x80 ? 3 * 2 ** ((flags & 7) + 1) : 0)
  let at = 13 + colours(b.readUInt8(10))
  const parts = [b.subarray(0, at)]
  /** How long the next picture stays. It counts for that one only. */
  let control: Buffer | null = null
  let pictures = 0
  while (at < b.length && b[at] !== 0x3b) {
    const from = at
    if (b[at] === 0x2c) {
      at = blocksEnd(b, at + 11 + colours(b.readUInt8(at + 9)))
      if (at > b.length) return null
      if (control) parts.push(control)
      parts.push(b.subarray(from, at))
      control = null
      pictures++
    } else if (b[at] === 0x21) {
      const kind = b.readUInt8(at + 1)
      at = blocksEnd(b, at + 2)
      if (at > b.length) return null
      if (kind === 0xf9 && at - from === 8) control = b.subarray(from, at)
      else if (kind === 0x01) control = null
      // How often it plays, and nothing else that stands behind it.
      else if (kind === 0xff && /^\x0b(?:NETSCAPE2\.0|ANIMEXTS1\.0)\x03\x01$/.test(b.toString('latin1', from + 2, from + 16))) parts.push(b.subarray(from, from + 18), Buffer.alloc(1))
    } else return null
  }
  // Some have no end mark. Every program plays them all the same.
  return pictures ? Buffer.concat([...parts, Buffer.from([0x3b])]) : null
}

/** Null when it isn't a whole PNG, JPEG, WebP or GIF, whatever its name says. */
export function barePicture(b: Buffer): Bare | null {
  try {
    if (/^GIF8[79]a$/.test(b.toString('latin1', 0, 6))) {
      const [bytes, w, h] = [gif(b), b.readUInt16LE(6), b.readUInt16LE(8)]
      return bytes && w && h ? { bytes, type: 'image/gif', w, h } : null
    }
    const is = measure(b)
    if (!is?.w || !is.h) return null
    if (is.type === 'image/jpeg') {
      const j = jpeg(b)
      return j && { bytes: j.bytes, type: is.type, ...(j.turn > 4 ? { w: is.h, h: is.w } : { w: is.w, h: is.h }) }
    }
    const bytes = is.type === 'image/png' ? png(b) : is.type === 'image/webp' ? webp(b) : null
    return bytes && { bytes, type: is.type, w: is.w, h: is.h }
  } catch {
    return null
  }
}

/* ---------- Videos ---------- */

type Range = [from: number, to: number]
interface Box { kind: string; at: number; from: number; to: number }

function* boxes(b: Buffer, from: number, to: number): Generator<Box> {
  for (let at = from; at + 8 <= to; ) {
    const n = b.readUInt32BE(at)
    const head = n === 1 ? 16 : 8
    const end = n === 0 ? to : at + (n === 1 ? Number(b.readBigUInt64BE(at + 8)) : n)
    if (end < at + head || end > to) throw new Error('Not whole')
    yield { kind: b.toString('latin1', at + 4, at + 8), at, from: at + head, to: end }
    at = end
  }
}
/** The first box at the end of a path, like mdia, minf, stbl. */
function inBox(b: Buffer, box: Box, ...path: string[]): Box | undefined {
  let now: Box | undefined = box
  for (const kind of path) now = now && [...boxes(b, now.from, now.to)].find((x) => x.kind === kind)
  return now
}

/** Where in the file a track's pictures, sound or data are. `even`: every sample has the same size, as it says. */
function placesOf(b: Buffer, trak: Box, length: number): { places: Range[]; even: boolean } {
  const table = inBox(b, trak, 'mdia', 'minf', 'stbl')
  if (!table) throw new Error('Not whole')
  const [sizes, runs, near, far] = ['stsz', 'stsc', 'stco', 'co64'].map((k) => inBox(b, table, k))
  const chunks = near ?? far
  if (!sizes || !runs || !chunks) throw new Error('Not whole')
  const [size, samples, count, rows] = [b.readUInt32BE(sizes.from + 4), b.readUInt32BE(sizes.from + 8), b.readUInt32BE(chunks.from + 4), b.readUInt32BE(runs.from + 4)]
  if ((!size && sizes.from + 12 + samples * 4 > sizes.to) || chunks.from + 8 + count * (near ? 4 : 8) > chunks.to || runs.from + 8 + rows * 12 > runs.to || (count && !rows)) throw new Error('Not whole')
  const places: Range[] = []
  let sample = 0
  for (let c = 0, row = 0; c < count && sample < samples; c++) {
    while (row + 1 < rows && b.readUInt32BE(runs.from + 8 + (row + 1) * 12) <= c + 1) row++
    const n = Math.min(b.readUInt32BE(runs.from + 12 + row * 12), samples - sample)
    const from = near ? b.readUInt32BE(chunks.from + 8 + c * 4) : Number(b.readBigUInt64BE(chunks.from + 8 + c * 8))
    let to = from + n * size
    if (!size) for (let i = 0; i < n; i++) to += b.readUInt32BE(sizes.from + 12 + (sample + i) * 4)
    if (to > length) throw new Error('Not whole')
    places.push([from, to])
    sample += n
  }
  return { places, even: size > 0 }
}

/** What's changed in a file, which keeps its size: `name` a box as free space, and empty what's between. */
interface Change { name?: number; from: number; to: number }
interface Plan { w: number; h: number; changes: Change[] }

const HIDDEN = ['udta', 'meta', 'uuid', 'free', 'skip']
const WHY = 'has a track with other data in it, such as places from GPS, that Switchboard can’t take out. Save the video again with a video editor, without that track.'

/**
 * What has to go from an MP4 or MOV. Only pictures and sound stay: cameras write the way they went into a
 * track of its own, into subtitles, or between the pictures. `top`: the boxes of the file, `m`: what's in
 * its moov, which begins at `base`.
 */
function planOf(top: Box[], m: Buffer, base: number, length: number): Plan | { why: string } | null {
  const changes: Change[] = []
  // As free space, everything else stays where the file says it is.
  const blank = (x: Box, by = base) => changes.push({ name: x.at + 4 + by, from: x.from + by, to: x.to + by })
  const inside = [...boxes(m, 0, m.length)]
  const tracks = inside.filter((x) => x.kind === 'trak').map((trak) => {
    const [head, handler] = [inBox(m, trak, 'tkhd'), inBox(m, trak, 'mdia', 'hdlr')]
    if (!head || !handler) throw new Error('Not whole')
    return { trak, head, stays: ['vide', 'soun'].includes(m.toString('latin1', handler.from + 8, handler.from + 12)) }
  })
  let size: { w: number; h: number } | null = null
  for (const { head: { to }, stays } of tracks) {
    const [w, h] = [m.readUInt32BE(to - 8) >>> 16, m.readUInt32BE(to - 4) >>> 16]
    // The first number of the matrix is 0 for a video that's turned on its side.
    if (stays && w && h) size ??= m.readInt32BE(to - 44) === 0 ? { w: h, h: w } : { w, h }
  }
  if (!size) return null

  const goes = tracks.some((t) => !t.stays)
  const known = ['mvhd', 'trak', 'mvex', 'iods', 'wide']
  // Dashcams have a list of their own there, of places between the pictures.
  const listed = inside.some((x) => !known.includes(x.kind) && !HIDDEN.includes(x.kind))
  // In pieces, as for streaming: which piece is whose stands somewhere else.
  if (top.some((x) => x.kind === 'moof')) {
    if (goes || listed) return { why: WHY }
  } else {
    const all = tracks.map((t) => ({ ...t, ...placesOf(m, t.trak, length) }))
    const kept = all.filter((t) => t.stays).flatMap((t) => t.places).sort((x, y) => x[0] - y[0])
    // Some sound says 1 for the size of a sample, whatever it is. Then nobody knows what's between.
    const sure = !all.some((t) => t.stays && t.even)
    if (!sure && listed) return { why: WHY }
    if (!sure) for (const t of all) for (const [from, to] of t.stays ? [] : t.places) changes.push({ from, to })
    if (sure) for (const box of top) if (box.kind === 'mdat') {
      let at = box.from
      for (const [from, to] of kept) {
        if (to <= at || from >= box.to) continue
        if (from > at) changes.push({ from: at, to: from })
        at = Math.min(to, box.to)
      }
      if (at < box.to) changes.push({ from: at, to: box.to })
    }
  }
  for (const x of top) if (HIDDEN.includes(x.kind)) blank(x, 0)
  for (const x of inside) if (!known.includes(x.kind)) blank(x)
  for (const { trak, stays } of tracks) {
    if (!stays) blank(trak)
    // What points to a track that's gone leads nowhere.
    else for (const x of boxes(m, trak.from, trak.to)) if (HIDDEN.includes(x.kind) || (goes && x.kind === 'tref')) blank(x)
  }
  return { ...size, changes }
}

/** `b`: the part of the file that begins at `at`. */
function change(b: Buffer, at: number, changes: Change[]): void {
  const end = at + b.length
  for (const { name, from, to } of changes) {
    if (name !== undefined) for (let i = 0; i < 4; i++) if (name + i >= at && name + i < end) b[name + i - at] = 'free'.charCodeAt(i)
    if (from < end && to > at) b.fill(0, Math.max(from, at) - at, Math.min(to, end) - at)
  }
}

/** Changes `b` itself, because it's large. Null when it isn't an MP4 with a picture, and `why` when something is in it that has to go and can't. */
export function bareVideo(b: Buffer): { w: number; h: number } | { why: string } | null {
  try {
    if (b.toString('latin1', 4, 8) !== 'ftyp') return null
    const top = [...boxes(b, 0, b.length)]
    const [moov, ...more] = top.filter((x) => x.kind === 'moov')
    const plan = moov && !more.length ? planOf(top, b.subarray(moov.from, moov.to), moov.from, b.length) : null
    if (!plan || 'why' in plan) return plan
    change(b, 0, plan.changes)
    return { w: plan.w, h: plan.h }
  } catch {
    return null
  }
}

/** Parts of a file have to be read in order the first time (see files.ts). */
const STEP = 8 * 1024 * 1024
const MOST_ABOUT = 200e6

/** The same for a file that's too large to have in memory: it gives its parts without what has to go. */
export async function bareFile<T extends { size: number; part(at: number, length: number): Promise<Buffer> }>(f: T): Promise<T | { why: string } | null> {
  const top: Box[] = []
  let moov: Buffer | null = null
  for (let at = 0, read = 0; at + 8 <= f.size; ) {
    while (read < at) read += (await f.part(read, Math.min(STEP, at - read))).length
    const head = await f.part(at, Math.min(16, f.size - at))
    const n = head.readUInt32BE(0)
    if (n === 1 && head.length < 16) return null
    const from = at + (n === 1 ? 16 : 8)
    const to = n === 0 ? f.size : at + (n === 1 ? Number(head.readBigUInt64BE(8)) : n)
    const kind = head.toString('latin1', 4, 8)
    if (to < from || to > f.size || (!at && kind !== 'ftyp')) return null
    top.push({ kind, at, from, to })
    if (kind === 'moov') {
      if (moov || to - from > MOST_ABOUT) return null
      moov = Buffer.from(await f.part(from, to - from))
    }
    at = to
  }
  try {
    const plan = moov && planOf(top, moov, top.find((x) => x.kind === 'moov')!.from, f.size)
    if (!plan || 'why' in plan) return plan
    return { ...f, part: async (at: number, length: number) => {
      const b = Buffer.from(await f.part(at, length))
      change(b, at, plan.changes)
      return b
    } }
  } catch {
    return null
  }
}

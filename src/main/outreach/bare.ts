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

/** Null when it isn't a whole PNG, JPEG or WebP, whatever its name says. */
export function barePicture(b: Buffer): Bare | null {
  try {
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

/** Changes `b` itself, because it's large. Null when it isn't an MP4 with a picture. */
export function bareVideo(b: Buffer): { w: number; h: number } | null {
  let size: { w: number; h: number } | null = null
  const inside = (from: number, to: number): void => {
    for (let at = from; at + 8 <= to; ) {
      const n = b.readUInt32BE(at)
      const kind = b.toString('latin1', at + 4, at + 8)
      const head = n === 1 ? 16 : 8
      const end = n === 0 ? to : at + (n === 1 ? Number(b.readBigUInt64BE(at + 8)) : n)
      if (end < at + head || end > to) throw new Error('Not whole')
      // As free space of the same size, everything else stays where the file says it is.
      if (kind === 'udta' || kind === 'meta' || kind === 'uuid') {
        b.write('free', at + 4, 'latin1')
        b.fill(0, at + head, end)
      } else if (kind === 'moov' || kind === 'trak') inside(at + head, end)
      else if (kind === 'tkhd' && !size) {
        const [w, h] = [b.readUInt32BE(end - 8) >>> 16, b.readUInt32BE(end - 4) >>> 16]
        // The first number of the matrix is 0 for a video that's turned on its side.
        if (w && h) size = b.readInt32BE(end - 44) === 0 ? { w: h, h: w } : { w, h }
      }
      at = end
    }
  }
  try {
    if (b.toString('latin1', 4, 8) !== 'ftyp') return null
    inside(0, b.length)
    return size
  } catch {
    return null
  }
}

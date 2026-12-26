// Puts encoded video and sound into an MP4 file. Only what our own encoder makes: H.264 without
// reordered frames, and AAC or Opus. The index comes first, so a player can start before it has it all.
import { createReadStream } from 'node:fs'
import { open } from 'node:fs/promises'
import type { EncodedInfo, SampleInfo } from '../../shared/video'

export interface Track {
  /** The encoded bytes, one sample after the other. */
  file: string
  samples: SampleInfo[]
}

const u8 = (...n: number[]) => Buffer.from(n)
const u16 = (...n: number[]) => { const b = Buffer.alloc(n.length * 2); n.forEach((v, i) => b.writeUInt16BE(v, i * 2)); return b }
const u32 = (...n: number[]) => { const b = Buffer.alloc(n.length * 4); n.forEach((v, i) => b.writeUInt32BE(v >>> 0, i * 4)); return b }
const box = (type: string, ...parts: Buffer[]): Buffer => {
  const body = Buffer.concat(parts)
  return Buffer.concat([u32(body.length + 8), Buffer.from(type, 'latin1'), body])
}
/** A box with a version and flags. */
const full = (type: string, flags: number, ...parts: Buffer[]) => box(type, u32(flags), ...parts)
const MATRIX = /* @__PURE__ */ u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000)

/** A run of equal values as [how often, value]. */
function runs(list: number[]): number[] {
  const out: number[] = []
  for (const v of list) if (out.length && out.at(-1) === v) out[out.length - 2]++
  else out.push(1, v)
  return out
}

function colour(c: EncodedInfo['video']['color']): Buffer[] {
  if (!c) return []
  const pick = (of: Record<string, number>, v: string | null) => (v && of[v]) || 2
  return [box('colr', Buffer.from('nclx'), u16(
    pick({ bt709: 1, bt470bg: 5, smpte170m: 6 }, c.primaries),
    pick({ bt709: 1, smpte170m: 6, linear: 8, 'iec61966-2-1': 13 }, c.transfer),
    pick({ bt709: 1, bt470bg: 5, smpte170m: 6 }, c.matrix)
  ), u8(c.fullRange ? 0x80 : 0))]
}

function videoEntry(w: number, h: number, info: EncodedInfo['video']): Buffer {
  return box('avc1', Buffer.alloc(6), u16(1), Buffer.alloc(16), u16(w, h), u32(0x480000, 0x480000, 0), u16(1), Buffer.alloc(32), u16(24, 0xffff), box('avcC', Buffer.from(info.description, 'base64')), ...colour(info.color))
}

function soundEntry(info: EncodedInfo['audio'], rate: number): Buffer {
  const given = Buffer.from(info.description, 'base64')
  const head = [Buffer.alloc(6), u16(1), Buffer.alloc(8), u16(2, 16, 0, 0), u32(rate * 65536)]
  if (info.codec === 'opus') {
    // What stands in OpusHead, with the numbers the other way round
    return box('Opus', ...head, box('dOps', u8(0, 2), u16(given.length >= 12 ? given.readUInt16LE(10) : 312), u32(rate), u16(0), u8(0)))
  }
  const part = (tag: number, ...b: Buffer[]) => { const body = Buffer.concat(b); return Buffer.concat([u8(tag, 0x80, 0x80, 0x80, body.length), body]) }
  const config = given.length ? given : u8(0x11, 0x90)
  return box('mp4a', ...head, full('esds', 0, part(3, u16(2), u8(0), part(4, u8(0x40, 0x15, 0, 0, 0), u32(192_000, 160_000), part(5, config)), part(6, u8(2)))))
}

/** Write the file. The two take turns every half second, so that a player never has to look far for one of them. */
export async function writeMp4(to: string, o: { w: number; h: number; fps: number; rate: number; video: Track; audio: Track; info: EncodedInfo }): Promise<void> {
  const long = o.video.samples.length / o.fps
  const [v, a] = ([[o.video, o.fps], [o.audio, o.rate]] as const).map(([t, scale]) => {
    /** Chunks: which samples, how many bytes. */
    const chunks: { n: number; bytes: number }[] = []
    let time = 0
    for (const [size, , d] of t.samples) {
      const nth = Math.floor(time / scale / 0.5)
      const c = (chunks[nth] ??= { n: 0, bytes: 0 })
      c.n++
      c.bytes += size
      time += d
    }
    return { ...t, scale, time, chunks: chunks.filter(Boolean), offsets: [] as number[] }
  })
  const order = Array.from({ length: Math.max(v.chunks.length, a.chunks.length) }, (_, i) => [v, a].flatMap((t) => (t.chunks[i] ? [{ t, c: t.chunks[i] }] : []))).flat()

  const table = (t: typeof v, entry: Buffer) => box('stbl',
    full('stsd', 0, u32(1), entry),
    ((r) => full('stts', 0, u32(r.length / 2, ...r)))(runs(t.samples.map((s) => s[2]))),
    ...(t === v ? [((k) => full('stss', 0, u32(k.length, ...k)))(t.samples.flatMap((s, i) => (s[1] ? [i + 1] : [])))] : []),
    ((c) => full('stsc', 0, u32(c.length / 3, ...c)))(t.chunks.flatMap((c, i) => (i && t.chunks[i - 1].n === c.n ? [] : [i + 1, c.n, 1]))),
    full('stsz', 0, u32(0, t.samples.length), u32(...t.samples.map((s) => s[0]))),
    full('stco', 0, u32(t.chunks.length), u32(...(t.offsets.length ? t.offsets : t.chunks.map(() => 0))))
  )
  const ms = Math.round(long * 1000)
  const track = (id: number, t: typeof v, entry: Buffer) => box('trak',
    full('tkhd', 3, u32(0, 0, id, 0, ms, 0, 0), u16(0, 0, t === a ? 0x100 : 0, 0), MATRIX, u32(t === v ? o.w * 65536 : 0, t === v ? o.h * 65536 : 0)),
    // Nothing is heard after the last picture.
    box('edts', full('elst', 0, u32(1, ms, 0, 0x10000))),
    box('mdia',
      full('mdhd', 0, u32(0, 0, t.scale, t.time), u16(0x55c4, 0)),
      full('hdlr', 0, u32(0), Buffer.from(t === v ? 'vide' : 'soun'), Buffer.alloc(12), Buffer.from(t === v ? 'Video\0' : 'Sound\0')),
      box('minf', t === v ? full('vmhd', 1, Buffer.alloc(8)) : full('smhd', 0, Buffer.alloc(4)), box('dinf', full('dref', 0, u32(1), full('url ', 1))), table(t, entry))))
  const moov = () => box('moov', full('mvhd', 0, u32(0, 0, 1000, ms, 0x10000), u16(0x100, 0), u32(0, 0), MATRIX, Buffer.alloc(24), u32(3)), track(1, v, videoEntry(o.w, o.h, o.info.video)), track(2, a, soundEntry(o.info.audio, o.rate)))

  const ftyp = box('ftyp', Buffer.from('isom'), u32(0x200), Buffer.from('isomiso2avc1mp41'))
  // Its length doesn't depend on the numbers in it.
  let at = ftyp.length + moov().length + 8
  const from = at
  for (const { t, c } of order) { t.offsets.push(at); at += c.bytes }

  const out = await open(to, 'w')
  const [vIn, aIn] = [v, a].map((t) => reader(t.file))
  try {
    await out.writeFile(Buffer.concat([ftyp, moov(), u32(at - from + 8), Buffer.from('mdat')]))
    for (const { t, c } of order) for await (const b of (t === v ? vIn : aIn).take(c.bytes)) await out.writeFile(b)
    await out.sync()
  } finally {
    vIn.close()
    aIn.close()
    await out.close()
  }
}

/** Reads a file from front to back, so many bytes at a time. */
function reader(file: string): { take(n: number): AsyncGenerator<Buffer>; close(): void } {
  const stream = createReadStream(file, { highWaterMark: 1 << 20 })
  const parts = stream[Symbol.asyncIterator]() as AsyncIterator<Buffer>
  let left: Buffer = Buffer.alloc(0)
  return {
    async *take(n) {
      while (n > 0) {
        if (!left.length) {
          const next = await parts.next()
          if (next.done) throw new Error('A part of the video is missing.')
          left = next.value
        }
        const b = left.subarray(0, n)
        left = left.subarray(b.length)
        n -= b.length
        yield b
      }
    },
    close: () => void stream.destroy()
  }
}

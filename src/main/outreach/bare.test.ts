// node --test src/main/outreach/bare.test.ts
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

// The app's imports leave out the ending, and there's no Electron here.
registerHooks({
  resolve(name, context, next) {
    if (name === 'electron') return { url: 'data:text/javascript,export const app = {}, protocol = {}, BrowserWindow = {}, shell = {}, dialog = {}', shortCircuit: true }
    if (/^\.{1,2}\//.test(name) && context.parentURL) for (const end of ['.ts', '/index.ts']) {
      const at = new URL(name + end, context.parentURL)
      if (existsSync(fileURLToPath(at))) return next(at.href, context)
    }
    return next(name, context)
  }
})
Object.assign(globalThis, { __LITE__: false })
const { bareFile, barePicture, bareVideo } = await import('./bare.ts')

/* ---------- GIF ---------- */

const text = (s: string) => Buffer.from(s, 'latin1')
const row = (...parts: Buffer[]) => Buffer.concat([...parts.flatMap((p) => [Buffer.from([p.length]), p]), Buffer.from([0])])
const HEAD = Buffer.concat([text('GIF89a'), Buffer.from([2, 0, 1, 0, 0x80, 0, 0, 255, 0, 0, 0, 0, 255])])
const LOOP = Buffer.concat([Buffer.from([0x21, 0xff]), row(text('NETSCAPE2.0'), Buffer.from([1, 5, 0]))])
const STAYS = Buffer.from([0x21, 0xf9, 4, 4, 10, 0, 0, 0])
const PICTURE = Buffer.concat([Buffer.from([0x2c, 0, 0, 0, 0, 2, 0, 1, 0, 0, 2]), row(Buffer.from([0x44, 0x0a]))])
const note = (s: string) => Buffer.concat([Buffer.from([0x21, 0xfe]), row(text(s))])
const app = (name: string, s: string) => Buffer.concat([Buffer.from([0x21, 0xff]), row(text(name), text(s))])
const END = Buffer.from([0x3b])

test('a GIF keeps its pictures, times and loop, and nothing else', () => {
  const got = barePicture(Buffer.concat([HEAD, note('SECRET home'), LOOP, app('XMP DataXMP', 'SECRET <x:xmpmeta>'), STAYS, PICTURE, note('SECRET'), STAYS, app('ICCRGBG1012', 'SECRET'), PICTURE, END, text('SECRET behind it')]))
  assert.deepEqual(got, { bytes: Buffer.concat([HEAD, LOOP, STAYS, PICTURE, STAYS, PICTURE, END]), type: 'image/gif', w: 2, h: 1 })
  const smuggled = Buffer.concat([Buffer.from([0x21, 0xff]), row(text('NETSCAPE2.0'), Buffer.from([1, 5, 0]), text('SECRET'))])
  assert.deepEqual(barePicture(Buffer.concat([HEAD, smuggled, PICTURE]))?.bytes, Buffer.concat([HEAD, LOOP, PICTURE, END]))
})

test('a broken GIF is refused', () => {
  const whole = Buffer.concat([HEAD, LOOP, STAYS, PICTURE])
  for (let n = 0; n < whole.length; n++) assert.equal(barePicture(whole.subarray(0, n)), null, `${n} bytes`)
  assert.equal(barePicture(Buffer.concat([HEAD, text('nonsense'), PICTURE, END])), null)
})

/* ---------- Video ---------- */

const u32 = (...n: number[]) => { const b = Buffer.alloc(n.length * 4); n.forEach((x, i) => b.writeUInt32BE(x, i * 4)); return b }
const box = (kind: string, ...parts: Buffer[]) => { const inner = Buffer.concat(parts); return Buffer.concat([u32(inner.length + 8), text(kind), inner]) }
interface Made { kind: string; chunks: Buffer[]; /** What it says about the size of a sample. */ size?: number }
const trak = (t: Made, at: number[], more: Buffer[]) => box('trak',
  box('tkhd', Buffer.alloc(40), u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000), u32(t.kind === 'vide' ? 640 << 16 : 0, t.kind === 'vide' ? 360 << 16 : 0)), ...more,
  box('mdia', box('hdlr', u32(0, 0), text(t.kind), Buffer.alloc(12), text('Name\0')), box('minf', box('stbl', box('stsd', u32(0, 0)),
    box('stsc', u32(0, 1, 1, 1, 1)), box('stsz', u32(0, t.size ?? 0, t.chunks.length), ...(t.size ? [] : [u32(...t.chunks.map((c) => c.length))])), box('stco', u32(0, at.length, ...at))))))
/** The parts of each track take turns, with `between` in the middle, as a camera writes them. */
function mp4(tracks: Made[], o: { between?: string; moov?: Buffer[]; more?: Buffer[]; front?: boolean } = {}): Buffer {
  const make = (base: number) => {
    const data: Buffer[] = [], at: number[][] = tracks.map(() => [])
    let now = base
    const put = (b: Buffer) => { data.push(b); now += b.length }
    for (let c = 0; c < Math.max(...tracks.map((t) => t.chunks.length)); c++) tracks.forEach((t, i) => { if (t.chunks[c]) { at[i].push(now); put(t.chunks[c]); if (o.between) put(text(o.between)) } })
    return { data: box('mdat', ...data), moov: box('moov', box('mvhd', Buffer.alloc(100)), ...tracks.map((t, i) => trak(t, at[i], o.more ?? [])), ...(o.moov ?? [])) }
  }
  const ftyp = box('ftyp', text('isom'), u32(0))
  if (!o.front) { const { data, moov } = make(ftyp.length + 8); return Buffer.concat([ftyp, data, moov]) }
  const { data, moov } = make(ftyp.length + make(0).moov.length + 8)
  return Buffer.concat([ftyp, moov, data])
}
const PIC = { kind: 'vide', chunks: [text('PICTURE-ONE'), text('PICTURE-TWO')] }, SOUND = { kind: 'soun', chunks: [text('SOUND-ONE'), text('SOUND-TWO')] }
const GPS = { kind: 'meta', chunks: [text('SECRET 47.1,15.4'), text('SECRET 47.2,15.5')] }
const has = (b: Buffer, s: string) => b.includes(s, 0, 'latin1')

/** Both ways: the whole file at once, and in parts, which have to say the same. */
async function clean(b: Buffer, step = 7): Promise<Buffer | string | null> {
  const parts = await bareFile({ size: b.length, part: async (at: number, n: number) => Buffer.from(b.subarray(at, at + n)) })
  const own = Buffer.from(b)
  const got = bareVideo(own)
  if (!got || 'why' in got) { assert.deepEqual(parts, got); return got && got.why }
  assert.deepEqual(got, { w: 640, h: 360 })
  assert.ok(parts && !('why' in parts))
  const all: Buffer[] = []
  for (let at = 0; at < b.length; at += step) all.push(await parts.part(at, step))
  assert.ok(Buffer.concat(all).equals(own))
  assert.equal(own.length, b.length)
  return own
}

test('a video goes out without its GPS track, and plays as before', async () => {
  for (const kind of ['meta', 'text', 'sbtl', 'tmcd', 'camm', 'data']) for (const front of [false, true]) {
    const film = mp4([PIC, { ...GPS, kind }, SOUND], { front, more: [box('tref', box('cdsc', u32(2)))], moov: [box('udta', box('\xa9xyz', text('SECRET+47')))] })
    const got = await clean(film)
    assert.ok(Buffer.isBuffer(got) && !has(got, 'SECRET') && !has(got, kind) && !has(got, 'tref') && !has(got, 'udta'), kind)
    // Pictures and sound are where they were.
    for (const s of ['PICTURE-ONE', 'PICTURE-TWO', 'SOUND-ONE', 'SOUND-TWO']) assert.equal(got.indexOf(s), film.indexOf(s))
  }
})

test('what a dashcam puts between the pictures goes, too', async () => {
  const got = await clean(mp4([PIC, SOUND], { between: 'freeGPS SECRET', moov: [box('gps ', u32(1, 2, 3))] }))
  assert.ok(Buffer.isBuffer(got) && !has(got, 'SECRET') && !has(got, 'gps ') && has(got, 'PICTURE-TWO') && has(got, 'SOUND-TWO'))
})

test('a video without anything of that stays as it is', async () => {
  const film = mp4([PIC, SOUND])
  assert.ok((await clean(film) as Buffer).equals(film))
})

test('sound that doesn’t say how long its samples are stays whole', async () => {
  const pcm = { ...SOUND, size: 1 }
  const film = mp4([PIC, pcm])
  assert.ok((await clean(film) as Buffer).equals(film))
  const got = await clean(mp4([PIC, GPS, pcm]))
  assert.ok(Buffer.isBuffer(got) && !has(got, 'SECRET') && has(got, 'SOUND-ONE') && has(got, 'SOUND-TWO'))
  assert.match(String(await clean(mp4([PIC, pcm], { between: 'SECRET', moov: [box('gps ', u32(1))] }))), /GPS/)
})

test('one in pieces is refused with the reason when there’s such a track', async () => {
  const piece = box('moof', box('mfhd', u32(0, 1)), box('traf', box('tfhd', u32(0, 1))))
  assert.match(String(await clean(Buffer.concat([mp4([PIC, GPS]), piece]))), /GPS/)
  assert.ok(Buffer.isBuffer(await clean(Buffer.concat([mp4([PIC, SOUND]), piece]))))
})

test('a broken video is refused', async () => {
  const film = mp4([PIC, GPS, SOUND])
  for (let n = 0; n < film.length; n++) assert.equal(await clean(film.subarray(0, n)), null, `${n} bytes`)
  assert.equal(await clean(text('not a video at all, only words')), null)
  assert.equal(await clean(mp4([GPS, SOUND])), null)
  // A list that leads out of the file, or is longer than its box.
  for (const [name, by] of [['stco', 12], ['stsz', 12], ['stsz', 16], ['stsc', 8], ['stco', 8]] as const) {
    const bad = Buffer.from(film)
    bad.writeUInt32BE(0x7fffffff, bad.indexOf(name) + by)
    assert.equal(await clean(bad), null, `${name} ${by}`)
  }
})

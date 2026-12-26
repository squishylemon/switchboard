/**
 * The hidden page that makes a video. It gets a storyboard and its pictures from the main process,
 * draws and encodes every frame as fast as the computer can, and sends the result back in pieces.
 * All it can reach is the main process (src/main/video), which answers these few addresses.
 */
import { FPS, picturesOf, placeOf, secondsOf, type PictureRef, type Storyboard } from '../../../shared/storyboard'
import type { EncodedInfo, SampleInfo } from '../../../shared/video'
import { Glance } from './colours'
import { drawThumbnail, Film, picturesIn } from './draw'
import { compose, RATE } from './music'

const send = async (path: string, body: BodyInit): Promise<void> => {
  const r = await fetch(path, { method: 'POST', body })
  if (!r.ok) throw new Error('Stopped')
}
const base64 = (b: AllowSharedBufferSource | undefined): string => {
  if (!b) return ''
  const bytes = ArrayBuffer.isView(b) ? new Uint8Array(b.buffer, b.byteOffset, b.byteLength) : new Uint8Array(b)
  return btoa(String.fromCharCode(...bytes))
}

/** Collects encoded pieces and sends them on in order. */
class Outbox {
  private parts: Uint8Array<ArrayBuffer>[] = []
  private infos: SampleInfo[] = []
  private size = 0
  private last: Promise<void> = Promise.resolve()
  /** Pieces on their way. */
  going = 0
  error: unknown = null

  constructor(private path: string) {}

  add(chunk: EncodedVideoChunk | EncodedAudioChunk, long: number): void {
    const b = new Uint8Array(chunk.byteLength)
    chunk.copyTo(b)
    this.parts.push(b)
    this.infos.push([b.length, chunk.type === 'key' ? 1 : 0, long])
    this.size += b.length
    if (this.infos.length >= 30 || this.size > 2e6) this.flush()
  }

  /** The length of the list, the list, then all the bytes. */
  flush(): void {
    if (!this.infos.length) return
    const list = new TextEncoder().encode(JSON.stringify(this.infos))
    const head = new Uint8Array(4)
    new DataView(head.buffer).setUint32(0, list.length)
    const body = new Blob([head, list, ...this.parts])
    this.parts = []
    this.infos = []
    this.size = 0
    this.going++
    this.last = this.last.then(() => send(this.path, body)).catch((e) => void (this.error ??= e)).finally(() => this.going--)
  }

  async done(): Promise<void> {
    this.flush()
    await this.last
    if (this.error) throw this.error
  }
}

/** Pictures larger than this are scaled down first; no video shows more of them. */
const PIXELS = 12e6
async function load(s: Storyboard, ref: PictureRef): Promise<ImageBitmap> {
  const r = await fetch(`/picture/${ref}`)
  if (!r.ok) throw new Error(`The picture of ${placeOf(s, ref)} isn’t there any more, or its file was changed. Choose it again.`)
  try {
    const p = await createImageBitmap(await r.blob())
    const k = Math.sqrt(PIXELS / (p.width * p.height))
    if (k >= 1) return p
    const small = await createImageBitmap(p, { resizeWidth: Math.max(1, Math.round(p.width * k)), resizeHeight: Math.max(1, Math.round(p.height * k)), resizeQuality: 'high' })
    p.close()
    return small
  } catch {
    throw new Error(`The picture of ${placeOf(s, ref)} can’t be read. Its file may be damaged.`)
  }
}

async function sound(s: Storyboard): Promise<EncodedInfo['audio']> {
  const out = new Outbox('/audio')
  let failed: unknown = null
  let description = ''
  const encoder = new AudioEncoder({
    output: (chunk, meta) => {
      if (meta?.decoderConfig?.description) description = base64(meta.decoderConfig.description)
      out.add(chunk, Math.round(((chunk.duration ?? 0) * RATE) / 1e6))
    },
    error: (e) => (failed = e)
  })
  const base = { sampleRate: RATE, numberOfChannels: 2, bitrate: 160_000 }
  // Windows without its media package, and most Linuxes, have no AAC.
  const aac = (await AudioEncoder.isConfigSupported({ ...base, codec: 'mp4a.40.2' }).catch(() => null))?.supported
  encoder.configure({ ...base, codec: aac ? 'mp4a.40.2' : 'opus' })
  const [left, right] = compose(s.music, secondsOf(s))
  for (let at = 0; at < left.length; at += RATE) {
    const n = Math.min(RATE, left.length - at)
    const data = new Float32Array(n * 2)
    data.set(left.subarray(at, at + n))
    data.set(right.subarray(at, at + n), n)
    const a = new AudioData({ format: 'f32-planar', sampleRate: RATE, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((at / RATE) * 1e6), data })
    encoder.encode(a)
    a.close()
    if (failed) throw failed
  }
  await encoder.flush()
  if (failed) throw failed
  encoder.close()
  await out.done()
  return { codec: aac ? 'aac' : 'opus', description }
}

async function pictures(s: Storyboard): Promise<EncodedInfo['video']> {
  const have = new Map<PictureRef, ImageBitmap>()
  /** Only the pictures of these scenes stay in memory. */
  const need = async (refs: PictureRef[]) => {
    for (const [ref, p] of have) if (!refs.includes(ref)) { p.close(); have.delete(ref) }
    for (const ref of refs) if (!have.has(ref)) have.set(ref, await load(s, ref))
  }
  // Colours and backgrounds come from the project's pictures, so a few are looked at before the first scene.
  const glance = new Glance()
  for (const ref of picturesOf(s).slice(0, Glance.MOST)) { const p = await load(s, ref); glance.add(ref, p); p.close() }
  const film = new Film(s, (ref) => have.get(ref)!, glance)
  const canvas = new OffscreenCanvas(film.w, film.h)
  const g = canvas.getContext('2d', { willReadFrequently: true, alpha: false })!
  g.imageSmoothingQuality = 'high'

  const out = new Outbox('/video')
  let failed: unknown = null
  let config: VideoDecoderConfig | undefined
  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      if (meta?.decoderConfig) config = meta.decoderConfig
      out.add(chunk, 1)
    },
    error: (e) => (failed = e)
  })
  // In software, which every computer can and which looks the same on all of them.
  const base = { width: film.w, height: film.h, framerate: FPS, bitrate: 6e6, avc: { format: 'avc' as const }, latencyMode: 'quality' as const }
  let chosen: VideoEncoderConfig | null = null
  for (const hardwareAcceleration of ['prefer-software', 'no-preference'] as const) for (const codec of ['avc1.640028', 'avc1.4d0028', 'avc1.42e028']) {
    chosen ??= (await VideoEncoder.isConfigSupported({ ...base, codec, hardwareAcceleration }).catch(() => null))?.supported ? { ...base, codec, hardwareAcceleration } : null
  }
  if (!chosen) throw new Error('This computer can’t encode H.264 video.')
  encoder.configure(chosen)

  // A frame from each scene, so that all of it can be looked at in one go
  const across = Math.min(film.w > film.h ? 3 : 6, s.scenes.length)
  const [tw, th] = film.w > film.h ? [480, 270] : [216, 384]
  const sheet = new OffscreenCanvas(across * tw, Math.ceil(s.scenes.length / across) * th)
  let start = 0
  const middle = s.scenes.map((x) => { const n = Math.round(x.seconds * FPS); start += n; return start - Math.floor(n / 3) })

  let scene = -1
  for (let i = 0; i < film.frames; i++) {
    const now = film.sceneAt(i)
    const first = now !== scene
    if (first) {
      scene = now
      await need([...(now ? picturesIn(s.scenes[now - 1]) : []), ...picturesIn(s.scenes[now])])
    }
    film.draw(g, i)
    if (i === middle[now]) sheet.getContext('2d')!.drawImage(canvas, (now % across) * tw, Math.floor(now / across) * th, tw, th)
    const frame = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / FPS), duration: Math.round(1e6 / FPS) })
    encoder.encode(frame, { keyFrame: first || i % (FPS * 2) === 0 })
    frame.close()
    while ((encoder.encodeQueueSize > 6 || out.going > 3) && !failed && !out.error) await new Promise((r) => setTimeout(r, 2))
    if (failed || out.error) throw failed ?? out.error
  }
  await encoder.flush()
  if (failed) throw failed
  encoder.close()
  await out.done()

  await need(s.thumbnail.picture ? [s.thumbnail.picture] : [])
  const image = drawThumbnail(s, (ref) => have.get(ref)!, glance)
  let jpeg = await image.convertToBlob({ type: 'image/jpeg', quality: 0.92 })
  for (let q = 0.8; jpeg.size > 1.9e6 && q > 0.2; q -= 0.15) jpeg = await image.convertToBlob({ type: 'image/jpeg', quality: q })
  await send('/thumbnail', jpeg)
  await send('/sheet', await sheet.convertToBlob({ type: 'image/jpeg', quality: 0.8 }))
  const c = config?.colorSpace
  return { description: base64(config?.description), color: c ? { primaries: c.primaries ?? null, transfer: c.transfer ?? null, matrix: c.matrix ?? null, fullRange: c.fullRange ?? null } : null }
}

void (async () => {
  try {
    const s = (await (await fetch('/storyboard')).json()) as Storyboard
    const audio = await sound(s)
    const video = await pictures(s)
    await send('/done', JSON.stringify({ video, audio } satisfies EncodedInfo))
  } catch (e) {
    await send('/failed', e instanceof Error ? e.message : String(e)).catch(() => {})
  }
})()

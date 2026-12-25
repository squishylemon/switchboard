// A moving picture of a pixel-art canvas, as an animated PNG. A frame holds only the pixels that
// changed, so even a busy scene stays small, and every pixel stays sharp.
import { crc32, deflateSync, gunzipSync } from 'node:zlib'

/**
 * Runs in the page: watch a part of `canvas` for `count` frames, `every` ms apart. The canvas shows its
 * art enlarged by `zoom`; `box` and the frames are in the art's own pixels. Resolves to a list of
 * { x, y, w, h, rgba }, with null where nothing changed. Pixels that stayed the same are see-through.
 */
export function record(canvas, box, zoom, every, count) {
  const small = Object.assign(document.createElement('canvas'), { width: box.w, height: box.h })
  const look = small.getContext('2d', { willReadFrequently: true })
  look.imageSmoothingEnabled = false
  const frames = []
  const watched = new Promise((done, fail) => {
    const start = performance.now()
    const step = () => {
      try {
        if (performance.now() - start >= frames.length * every) {
          look.drawImage(canvas, box.x * zoom, box.y * zoom, box.w * zoom, box.h * zoom, 0, 0, box.w, box.h)
          frames.push(new Uint32Array(look.getImageData(0, 0, box.w, box.h).data.buffer))
        }
      } catch (e) {
        return fail(e) // a canvas that shows a picture from outside the page can't be read
      }
      if (frames.length < count) requestAnimationFrame(step)
      else done()
    }
    step()
  })
  const pack = async (now, before) => {
    let [left, top, right, bottom] = [box.w, box.h, -1, -1]
    for (let i = 0; i < now.length; i++) {
      if (now[i] === before?.[i]) continue
      const x = i % box.w
      const y = (i - x) / box.w
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = y
    }
    if (right < 0) return null
    const [w, h] = [right - left + 1, bottom - top + 1]
    const part = new Uint32Array(w * h)
    for (let i = 0; i < part.length; i++) {
      const at = (top + Math.floor(i / w)) * box.w + left + (i % w)
      if (now[at] !== before?.[at]) part[i] = now[at]
    }
    const bytes = new Uint8Array(await new Response(new Blob([part]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer())
    let text = ''
    for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
    return { x: left, y: top, w, h, rgba: btoa(text) }
  }
  return watched.then(() => Promise.all(frames.map((f, i) => pack(f, frames[i - 1]))))
}

const numbers = (...values) => {
  const b = Buffer.alloc(values.length * 4)
  values.forEach((v, i) => b.writeUInt32BE(v, i * 4))
  return b
}
const chunk = (name, ...parts) => {
  const body = Buffer.concat([Buffer.from(name, 'latin1'), ...parts])
  return Buffer.concat([numbers(body.length - 4), body, numbers(crc32(body))])
}

/** The rows of a frame, every pixel `scale` times as big, packed the way PNG wants them. */
function rows({ w, h, rgba }, scale) {
  const from = gunzipSync(Buffer.from(rgba, 'base64'))
  const row = w * scale * 4 + 1
  const out = Buffer.alloc(row * h * scale)
  for (let y = 0; y < h; y++) {
    const at = y * scale * row
    for (let x = 0; x < w * scale; x++) from.copy(out, at + 1 + x * 4, (y * w + Math.floor(x / scale)) * 4, (y * w + Math.floor(x / scale)) * 4 + 4)
    for (let n = 1; n < scale; n++) out[at + n * row] = 2 // the same as the row above
  }
  return deflateSync(out, { level: 9, memLevel: 9 })
}

/** Turn the frames of `record` into a PNG that plays forever: `ms` for each, and `hold` more for the last one. */
export function animate(frames, scale, ms, hold) {
  const shown = []
  for (const f of frames) {
    if (f) shown.push({ ...f, ms })
    else shown.at(-1).ms += ms
  }
  shown.at(-1).ms += hold
  let order = 0
  const parts = shown.flatMap((f, i) => {
    const time = Buffer.from([f.ms >> 8, f.ms & 255, 1000 >> 8, 1000 & 255, 0, i ? 1 : 0]) // over what's there already
    const control = chunk('fcTL', numbers(order++, f.w * scale, f.h * scale, f.x * scale, f.y * scale), time)
    const data = rows(f, scale)
    return [control, i ? chunk('fdAT', numbers(order++), data) : chunk('IDAT', data)]
  })
  return Buffer.concat([
    Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'),
    chunk('IHDR', numbers(shown[0].w * scale, shown[0].h * scale), Buffer.from([8, 6, 0, 0, 0])),
    chunk('acTL', numbers(shown.length, 0)),
    ...parts,
    chunk('IEND')
  ])
}

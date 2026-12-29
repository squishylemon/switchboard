// Stills of a storyboard, drawn with the very code that makes the video (video/draw.ts), so they show what comes out.
import { useEffect, useReducer, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { FPS, MAX, picturesOf, SIZE, type PictureRef, type Scene, type Storyboard } from '../../../shared/storyboard'
import { fmtNumber } from '../../../shared/format'
import { api } from '../api'
import { Glance } from '../video/colours'
import { drawThumbnail, Film } from '../video/draw'
import { clock } from './videoProblems'

/* ---------- Pictures ---------- */

interface Known { url: string | null; image: ImageBitmap | null }
const known = new Map<PictureRef, Known>()
const asked = new Set<PictureRef>()
const listeners = new Set<() => void>()
/** No scene shows more of a picture than this. */
const WIDEST = 2200

async function look(project: string, refs: PictureRef[]): Promise<void> {
  const urls = await api.videos.pictures(project, refs).catch(() => null)
  // It couldn't be asked, which says nothing about the pictures.
  if (!urls) return refs.forEach((r) => asked.delete(r))
  await Promise.all(refs.map(async (ref, i) => {
    const url = urls[i]
    let image: ImageBitmap | null = null
    if (url) {
      try {
        // Its bytes, not its address: the renderer reads the colours of the pictures, which it can't from an address.
        const p = await api.videos.picture(project, ref)
        if (p) image = await createImageBitmap(new Blob([p.bytes as Uint8Array<ArrayBuffer>], { type: p.type }))
        const k = image ? WIDEST / Math.max(image.width, image.height) : 1
        if (image && k < 1) {
          const all = image
          image = await createImageBitmap(all, { resizeWidth: Math.max(1, Math.round(all.width * k)), resizeHeight: Math.max(1, Math.round(all.height * k)), resizeQuality: 'high' })
          all.close()
        }
      } catch { /* shown as gone */ }
    }
    known.set(ref, { url: image ? url : null, image })
  }))
  listeners.forEach((f) => f())
}

/** The pictures of these references: undefined while they load. */
export function usePictures(project: string, refs: PictureRef[]): Map<PictureRef, Known> {
  const [, tell] = useReducer((n: number) => n + 1, 0)
  useEffect(() => { listeners.add(tell); return () => { listeners.delete(tell) } }, [])
  const list = refs.filter(Boolean).join()
  useEffect(() => {
    const fresh = list.split(',').filter((r) => r && !asked.has(r))
    if (!fresh.length) return
    fresh.forEach((r) => asked.add(r))
    void look(project, fresh)
  }, [list])
  return known
}
/** Whether it was looked for and isn't there. */
export const isGone = (ref: PictureRef): boolean => known.get(ref)?.url === null
/** After one was accepted again. */
export function forgetPicture(ref: PictureRef): void {
  asked.delete(ref)
  known.delete(ref)
}

let blank: ImageBitmap | null = null
/** What stands in for a picture that isn't chosen, isn't there or is still loading. */
function noPicture(): ImageBitmap {
  if (blank) return blank
  const c = new OffscreenCanvas(1280, 720)
  const g = c.getContext('2d')!
  g.fillStyle = '#6a6d78'
  g.fillRect(0, 0, 1280, 720)
  g.strokeStyle = 'rgba(255,255,255,0.45)'
  g.lineWidth = 8
  g.setLineDash([36, 26])
  g.strokeRect(60, 60, 1160, 600)
  g.setLineDash([])
  g.beginPath(); g.moveTo(440, 480); g.lineTo(580, 300); g.lineTo(680, 420); g.lineTo(750, 350); g.lineTo(850, 480); g.closePath(); g.stroke()
  g.beginPath(); g.arc(760, 260, 34, 0, 7); g.stroke()
  return (blank = c.transferToImageBitmap())
}
const pictures = (ref: PictureRef): ImageBitmap => known.get(ref)?.image ?? noPicture()

/* ---------- Drawing ---------- */

export type Shown = number | 'thumbnail'
/** While it's being typed, a number can be anything. */
const long = (n: number): number => Math.min(MAX.most, Math.max(MAX.least, n || MAX.least))
/** The moment that shows most of a scene: everything has appeared, or the wipe is halfway. */
const best = (x: Scene): number => long(x.seconds) * (x.kind === 'compare' ? 0.45 : 0.7)

/** The pictures a storyboard's colours come from, and whether they're there yet. */
const glanced = (s: Storyboard): PictureRef[] => picturesOf(s).filter(Boolean).slice(0, Glance.MOST)
let glance = { of: '', it: new Glance() }
function glanceOf(s: Storyboard): Glance {
  const refs = glanced(s).filter((r) => known.get(r)?.image)
  const of = refs.join()
  if (glance.of !== of) {
    glance = { of, it: new Glance() }
    for (const r of refs) glance.it.add(r, known.get(r)!.image!)
  }
  return glance.it
}

/** One for all stills of a storyboard. It's the whole video, so that a scene looks as it does there. */
let film: { s: Storyboard; have: string; it: Film } | null = null
function filmOf(s: Storyboard): Film {
  const have = picturesOf(s).filter((r) => known.get(r)?.image).join()
  if (film?.s !== s || film.have !== have) film = { s, have, it: new Film({ ...s, scenes: s.scenes.map((x) => ({ ...x, seconds: long(x.seconds) })) }, pictures, glanceOf(s)) }
  return film.it
}
/** A scene at this moment of it. Nothing is thrown: what's being typed can be anything. */
function paint(g: CanvasRenderingContext2D, s: Storyboard, i: number, t: number): boolean {
  g.save()
  try {
    g.imageSmoothingQuality = 'high'
    const f = filmOf(s)
    const frames = s.scenes.map((x) => Math.round(long(x.seconds) * FPS))
    const start = frames.slice(0, i).reduce((n, x) => n + x, 0)
    f.draw(g, start + Math.max(0, Math.min(frames[i] - 1, Math.round(t * FPS))))
    return true
  } catch {
    return false
  } finally {
    g.restore()
  }
}

/** Small stills are drawn one after the other when there's time, so that a long list doesn't hold up typing. */
const waiting: (() => void)[] = []
let working = false
function later(job: () => void): () => void {
  waiting.push(job)
  const next = () => {
    const j = waiting.shift()
    working = !!j
    if (!j) return
    j()
    setTimeout(next)
  }
  if (!working) { working = true; setTimeout(next) }
  return () => { const i = waiting.indexOf(job); if (i >= 0) waiting.splice(i, 1) }
}
let big: HTMLCanvasElement | null = null

/** A small still for a list. */
export function SmallStill({ project, s, shown, size = 160 }: { project: string; s: Storyboard; shown: Shown; size?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const scene = shown === 'thumbnail' ? null : s.scenes[shown]
  const refs = scene ? refsOf(scene) : s.thumbnail.picture ? [s.thumbnail.picture] : []
  const have = usePictures(project, [...refs, ...glanced(s)])
  const { shape, theme, style, accent } = s
  const what = JSON.stringify([scene ?? s.thumbnail, shape, theme, style, accent, s.project, s.title, shown, glanced(s), [...refs, ...glanced(s)].map((r) => !!have.get(r)?.image)])
  const { w, h } = scene ? SIZE[shape] : { w: 1280, h: 720 }
  useEffect(() => {
    let stop = () => {}
    const t = setTimeout(() => {
      stop = later(() => {
        const g = canvas.current?.getContext('2d')
        if (!g) return
        g.imageSmoothingQuality = 'high'
        try {
          if (!scene) return void g.drawImage(drawThumbnail(s, pictures, glanceOf(s)), 0, 0, g.canvas.width, g.canvas.height)
          big ??= document.createElement('canvas')
          big.width = w
          big.height = h
          if (paint(big.getContext('2d')!, s, shown as number, best(scene))) g.drawImage(big, 0, 0, g.canvas.width, g.canvas.height)
        } catch { /* it stays as it was */ }
      })
    }, 150)
    return () => { clearTimeout(t); stop() }
  }, [what])
  const k = size / Math.max(w, h)
  return <canvas ref={canvas} className="vid-small" width={Math.round(w * k)} height={Math.round(h * k)} aria-hidden />
}

export const refsOf = (x: Scene): PictureRef[] => (x.kind === 'compare' ? [x.before, x.after] : x.kind === 'title' || x.kind === 'picture' ? [x.picture ?? ''] : []).filter(Boolean)

/** The chosen scene, large, with a slider through its time. */
export function BigStill({ project, s, shown, label }: { project: string; s: Storyboard; shown: Shown; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const scene = shown === 'thumbnail' ? null : s.scenes[shown]
  const have = usePictures(project, picturesOf(s))
  const loaded = picturesOf(s).map((r) => !!have.get(r)?.image).join()
  /** null: the moment that shows most. */
  const [at, setAt] = useState<number | null>(null)
  const [playing, setPlaying] = useState(false)
  const [fails, setFails] = useState(false)
  const seconds = scene ? long(scene.seconds) : 0
  const t = Math.min(at ?? (scene ? best(scene) : 0), seconds)
  const now = useRef(t)
  now.current = t
  const { w, h } = scene ? SIZE[s.shape] : { w: 1280, h: 720 }

  // Another scene starts with its best moment.
  useEffect(() => { setAt(null); setPlaying(false) }, [shown])
  useEffect(() => {
    const f = requestAnimationFrame(() => {
      const g = canvas.current?.getContext('2d')
      if (!g) return
      if (!scene) {
        try { g.drawImage(drawThumbnail(s, pictures, glanceOf(s)), 0, 0); setFails(false) } catch { setFails(true) }
        return
      }
      setFails(!paint(g, s, shown as number, now.current))
    })
    return () => cancelAnimationFrame(f)
  }, [s, shown, loaded])
  useEffect(() => {
    const g = canvas.current?.getContext('2d')
    if (g && scene) paint(g, s, shown as number, t)
  }, [t])
  useEffect(() => {
    if (!playing) return
    const start = performance.now()
    const from = now.current >= seconds - 0.1 ? 0 : now.current
    let f = requestAnimationFrame(function step(time) {
      const next = from + Math.max(0, time - start) / 1000
      setAt(Math.min(next, seconds))
      if (next >= seconds) return setPlaying(false)
      f = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(f)
  }, [playing])

  return (
    <div className="vid-stage">
      <div className={`vid-screen ${scene && s.shape === 'short' ? 'short' : ''}`}>
        <canvas ref={canvas} width={w} height={h} role="img" aria-label={label} />
        {fails && <p className="vid-fails">This can’t be shown right now.</p>}
      </div>
      {scene ? (
        <div className="vid-time">
          <button type="button" className="icon-btn" onClick={() => { if (!playing && at === null) { now.current = 0; setAt(0) } setPlaying(!playing) }} aria-label={playing ? 'Pause' : 'Play this scene'} title={playing ? 'Pause' : 'Play this scene, without sound'}>{playing ? <Pause size={15} /> : <Play size={15} />}</button>
          <input type="range" min={0} max={seconds} step={0.1} value={t} aria-label="Moment in this scene" aria-valuetext={`${fmtNumber(t, 1)} of ${seconds} seconds`} onChange={(e) => { setPlaying(false); setAt(Number(e.target.value)) }} />
          <span className="hint">{clock(t)} / {clock(seconds)}</span>
        </div>
      ) : <p className="hint">What people see before they click. It’s always 1280 × 720.</p>}
    </div>
  )
}

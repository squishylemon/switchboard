// The pictures and videos of a draft: only shown while they're the very files the draft was written with.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Captions, FileVideo, FolderOpen, Image as ImageIcon, LoaderCircle, TriangleAlert } from 'lucide-react'
import type { Draft, DraftFile, FileRole } from '../../../shared/outreach'
import { api } from '../api'
import { useApp } from '../state'
import { basename } from '../util'
import { visible } from './requests'

export const FILE_NAME: Record<FileRole, string> = { image: 'Picture', video: 'Video', thumbnail: 'Thumbnail', captions: 'Captions' }

/** An address for each file; null: it's gone, or another one by now. Undefined while that isn't known. */
export type FileUrls = (string | null)[] | undefined
const AGAIN = 3000

/** Asks again and again while the draft is on screen, because a file can be swapped at any time. */
export function useFiles(project: string, d: Draft): { urls: FileUrls; error: string | null; check(): Promise<boolean> } {
  const key = `${project} ${d.id} ${d.version}`
  const [got, setGot] = useState<{ key: string; urls: FileUrls; error: string | null }>({ key, urls: undefined, error: null })
  const now = useRef(key)
  now.current = key
  const some = d.files.length > 0
  const ask = useCallback(async (): Promise<boolean> => {
    let next: typeof got
    try {
      next = { key, urls: await api.outreach.files(project, d.id), error: null }
    } catch (e) {
      // What was shown before may not be true any more.
      next = { key, urls: undefined, error: (e as Error).message }
    }
    if (now.current === key) setGot((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next))
    return !!next.urls?.every(Boolean)
  }, [key])
  useEffect(() => {
    if (!some) return
    let live = true
    let busy = false
    let t: ReturnType<typeof setTimeout>
    const go = async () => {
      if (busy) return
      busy = true
      clearTimeout(t)
      const start = performance.now()
      await ask()
      busy = false
      // The whole file is read each time, which takes a while for a long video.
      if (live) t = setTimeout(go, Math.max(AGAIN, (performance.now() - start) * 20))
    }
    void go()
    window.addEventListener('focus', go)
    return () => { live = false; clearTimeout(t); window.removeEventListener('focus', go) }
  }, [ask, some])
  if (!some) return { urls: [], error: null, check: async () => true }
  return { ...(got.key === key ? got : { urls: undefined, error: null }), check: ask }
}

const openFile = (path: string) => void api.openPath(path).then((e) => e && useApp.getState().showToast(e))

/** One file by its name and path. `children`: instead of the button that opens it. */
export function FileLine({ f, children }: { f: DraftFile; children?: ReactNode }) {
  const Icon = f.role === 'video' ? FileVideo : f.role === 'captions' ? Captions : ImageIcon
  return (
    <div className="out-file">
      <Icon size={16} />
      <div>
        <span>{FILE_NAME[f.role]}: {visible(basename(f.path))}</span>
        <span className="out-path">{visible(f.path)}</span>
        {f.role === 'image' && !children && <span className="hint">{f.alt ? `Description: ${visible(f.alt)}` : 'No description for people who can’t see it'}</span>}
      </div>
      {children ?? <button className="btn small" onClick={() => openFile(f.path)}><FolderOpen size={13} /> Open the file</button>}
    </div>
  )
}

const Gone = ({ out }: { out: boolean }) => (
  <div className="out-media-gone">
    <TriangleAlert size={18} />
    <p><strong>{out ? 'This file is gone or has changed since.' : 'This file is gone or was changed.'}</strong> {out ? 'So Switchboard can’t show what was published.' : 'It isn’t the one this draft was saved with, so it isn’t shown and can’t go out.'}</p>
  </div>
)

/** The file itself, as it goes out, with its line below. */
export function FileView({ f, url, out }: { f: DraftFile; url: string | null | undefined; out: boolean }) {
  return (
    <figure className="out-media">
      {url === null ? (
        <Gone out={out} />
      ) : url === undefined ? (
        <div className="out-media-wait"><LoaderCircle size={16} className="spin" /> Checking the file…</div>
      ) : <Media key={url} f={f} url={url} />}
      <FileLine f={f} />
    </figure>
  )
}

/** The captions of a video. What they say is in the text people read, which the outbox shows whole. */
export function CaptionsView({ f, url, out }: { f: DraftFile; url: string | null | undefined; out: boolean }) {
  return (
    <figure className="out-media">
      {url === null && <Gone out={out} />}
      <FileLine f={f} />
    </figure>
  )
}

function Media({ f, url }: { f: DraftFile; url: string }) {
  const [state, setState] = useState<'loading' | 'ready' | 'broken'>('loading')
  const [size, setSize] = useState('')
  const name = `${FILE_NAME[f.role]}: ${visible(basename(f.path))}`
  if (state === 'broken') return <div className="out-media-wait"><TriangleAlert size={16} /> Switchboard can’t show this kind of {f.role === 'video' ? 'video' : 'picture'}. Open the file to see what goes out.</div>
  return (
    <div className="out-media-box" data-state={state}>
      {f.role === 'video' ? (
        <video
          src={url} controls preload="metadata" aria-label={name} controlsList="nodownload" disablePictureInPicture
          onLoadedMetadata={(e) => { setState('ready'); setSize(`${e.currentTarget.videoWidth} × ${e.currentTarget.videoHeight}, ${length(e.currentTarget.duration)}`) }} onError={() => setState('broken')}
        />
      ) : (
        <img src={url} alt={f.alt ? visible(f.alt) : name} decoding="async" onLoad={(e) => { setState('ready'); setSize(`${e.currentTarget.naturalWidth} × ${e.currentTarget.naturalHeight}`) }} onError={() => setState('broken')} />
      )}
      {state === 'loading' ? <span className="out-media-size"><LoaderCircle size={13} className="spin" /> Loading…</span> : <span className="out-media-size">{size}</span>}
    </div>
  )
}

/** 75 → "1:15", and with hours "1:02:05". */
function length(s: number): string {
  if (!Number.isFinite(s)) return 'unknown length'
  const [h, m, sec] = [Math.floor(s / 3600), Math.floor(s / 60) % 60, Math.floor(s) % 60]
  const two = (n: number) => String(n).padStart(2, '0')
  return h ? `${h}:${two(m)}:${two(sec)}` : `${m}:${two(sec)}`
}

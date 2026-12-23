import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ImageOff } from 'lucide-react'
import type { MediaRef } from '../../../shared/types'

/** Full-size image over the whole window. Click or press Escape to close. */
export function Lightbox({ src, onClose }: { src: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return createPortal(
    <div className="lightbox" onClick={onClose} role="dialog" aria-label="Image">
      <img src={src} alt="" />
    </div>,
    document.body
  )
}

function Item({ m, onZoom }: { m: MediaRef; onZoom: (src: string) => void }) {
  const [failed, setFailed] = useState(false)
  if (failed) {
    return (
      <div className="media-item missing" title={m.name}>
        <ImageOff size={16} /> <span>{m.name} is no longer available</span>
      </div>
    )
  }
  if (m.kind === 'video') return <video className="media-item" src={m.src} controls muted preload="metadata" aria-label={m.name} title={m.name} onError={() => setFailed(true)} />
  return (
    <button className="media-item" onClick={() => onZoom(m.src)} title={m.name} aria-label={`View ${m.name}`}>
      <img src={m.src} alt={m.name} loading="lazy" decoding="async" onError={() => setFailed(true)} />
    </button>
  )
}

const SHOWN = 12

/** Screenshots and recordings from tool calls. */
export function MediaStrip({ media }: { media: MediaRef[] }) {
  const [zoom, setZoom] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  // Show the latest: the last screenshots are the ones of the finished work.
  const shown = all ? media : media.slice(-SHOWN)
  return (
    <div className="media-strip">
      {shown.length < media.length && (
        <button className="media-item more" onClick={() => setAll(true)}>
          Show {media.length - shown.length} earlier
        </button>
      )}
      {shown.map((m, i) => (
        <Item key={media.length - shown.length + i} m={m} onZoom={setZoom} />
      ))}
      {zoom && <Lightbox src={zoom} onClose={() => setZoom(null)} />}
    </div>
  )
}

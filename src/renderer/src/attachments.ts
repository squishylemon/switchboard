// Turning picked, dropped and pasted files into attachments for a message.
// Images go to Claude as images (large ones are scaled down first), PDFs and text files as
// documents, and anything else by its path so Claude can open it with its own tools.
import type { Attachment } from '../../shared/types'
import { fmtNumber } from '../../shared/format'
import { api } from './api'
import { basename } from './util'

export interface PendingAttachment {
  id: string
  name: string
  size: number
  /** data: URL for image thumbnails */
  preview: string | null
  att: Attachment
}

export const MAX_ATTACHMENTS = 20
const MAX_IMAGE_SIDE = 2000
const MAX_IMAGE_BYTES = 3.5 * 1024 * 1024
const MAX_PDF_BYTES = 32 * 1024 * 1024
const MAX_TEXT_BYTES = 1024 * 1024
const API_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp'])

const MIME_BY_EXT: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', svg: 'image/svg+xml',
  pdf: 'application/pdf'
}

function mimeFor(name: string, type: string): string {
  if (type) return type
  const ext = name.split('.').pop()?.toLowerCase() ?? ''
  return Object.hasOwn(MIME_BY_EXT, ext) ? MIME_BY_EXT[ext] : ''
}

export function fmtBytes(n: number): string {
  if (n >= 1024 * 1024) return `${fmtNumber(n / 1024 / 1024, 1)} MB`
  if (n >= 1024) return `${Math.round(n / 1024)} KB`
  return `${n} B`
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).replace(/^data:[^,]*,/, ''))
    r.onerror = () => reject(r.error ?? new Error('Could not read the file'))
    r.readAsDataURL(blob)
  })
}

/** Scale an image down to what Claude can take, re-encoding when it's too big or in a format the API doesn't accept. */
async function prepareImage(file: File, type: string): Promise<{ mediaType: string; data: string }> {
  const needsWork = !API_IMAGE_TYPES.has(type) || file.size > MAX_IMAGE_BYTES
  let bitmap: ImageBitmap | null = null
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    if (!API_IMAGE_TYPES.has(type)) throw new Error(`${file.name || 'That image'} isn't an image format Claude can read.`)
  }
  const tooLarge = !!bitmap && Math.max(bitmap.width, bitmap.height) > MAX_IMAGE_SIDE
  if (!bitmap || (!needsWork && !tooLarge)) {
    bitmap?.close()
    return { mediaType: type, data: await blobToBase64(file) }
  }
  const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height))
  const w = Math.max(1, Math.round(bitmap.width * scale))
  const h = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = new OffscreenCanvas(w, h)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, w, h)
  bitmap.close()
  const blob = await canvas.convertToBlob({ type: 'image/webp', quality: 0.9 })
  return { mediaType: 'image/webp', data: await blobToBase64(blob) }
}

function looksLikeText(bytes: Uint8Array): boolean {
  const n = Math.min(bytes.length, 8000)
  for (let i = 0; i < n; i++) if (bytes[i] === 0) return false
  return true
}

let counter = 0

export async function toAttachment(file: File): Promise<PendingAttachment> {
  const path = api.pathForFile(file) || null
  const name = file.name || (path ? basename(path) : 'pasted file')
  const type = mimeFor(name, file.type)
  const id = `att-${++counter}`

  if (type.startsWith('image/')) {
    const img = await prepareImage(file, type)
    const preview = `data:${img.mediaType};base64,${img.data}`
    return { id, name: name === 'image.png' && !path ? 'Pasted image' : name, size: file.size, preview, att: { kind: 'image', name, mediaType: img.mediaType, data: img.data } }
  }
  if (type === 'application/pdf') {
    if (file.size > MAX_PDF_BYTES) {
      if (path) return { id, name, size: file.size, preview: null, att: { kind: 'path', name, mediaType: type, path } }
      throw new Error(`${name} is ${fmtBytes(file.size)}. PDFs can be up to 32 MB.`)
    }
    return { id, name, size: file.size, preview: null, att: { kind: 'pdf', name, mediaType: 'application/pdf', data: await blobToBase64(file) } }
  }
  if (file.size <= MAX_TEXT_BYTES) {
    const bytes = new Uint8Array(await file.arrayBuffer())
    if (looksLikeText(bytes)) {
      const text = new TextDecoder('utf-8').decode(bytes)
      return { id, name, size: file.size, preview: null, att: { kind: 'text', name, mediaType: type || 'text/plain', text, path } }
    }
  }
  if (path) return { id, name, size: file.size, preview: null, att: { kind: 'path', name, mediaType: type, path } }
  throw new Error(`Can't attach ${name}. Claude reads images, PDFs and text files directly; other files need to come from a folder so Claude can open them.`)
}

// What the page in the window may ask for. It shows texts from strangers, so nothing here relies on it
// being only our own code.
import { statSync } from 'node:fs'
import { extname, isAbsolute, sep } from 'node:path'

/** Whether an address is the page at `home`, or a place in it. */
export function samePage(url: string, home: string): boolean {
  const [u, h] = [URL.parse(url), URL.parse(home)]
  if (!u || !h) return false
  return u.protocol === h.protocol && u.host === h.host && (h.protocol === 'file:' ? u.pathname.toLowerCase() === h.pathname.toLowerCase() : true)
}

/** Whether a file's address is in the folder at `folder`, which ends in a slash. */
export function inFolder(url: string, folder: string): boolean {
  const [u, f] = [URL.parse(url), URL.parse(folder)]
  return !!u && !!f && u.protocol === 'file:' && u.host === f.host && !/%2f|%5c/i.test(u.pathname) && u.pathname.toLowerCase().startsWith(f.pathname.toLowerCase())
}

/** What a click may open besides folders: files a program shows. Anything else could be one that runs. */
const SHOWN = new Set('png jpg jpeg gif webp avif mp4 m4v mov webm mkv avi mpg mpeg srt json'.split(' '))
/** Folders that macOS starts like a program. */
const BUNDLE = /\.[a-z]*(?:app|pkg|action|workflow|prefpane|plugin|bundle|command|terminal|tool|scptd|saver|component|kext|qlgenerator|xpc)$/i

/** The path to hand to the system, or an error in words. */
export function toOpen(path: unknown): { path: string } | { error: string } {
  if (typeof path !== 'string' || !isAbsolute(path) || path.includes('\0')) return { error: 'That isn’t the full path of a file or folder.' }
  let folder: boolean
  try {
    folder = statSync(path).isDirectory()
  } catch {
    return { error: 'That file or folder isn’t there any more.' }
  }
  const plain = path.replace(/[\\/]+$/, '')
  // With the separator Windows can't take "tool" for the "tool.exe" next to it.
  if (folder && !(process.platform === 'darwin' && BUNDLE.test(plain))) return { path: plain + sep }
  if (!folder && SHOWN.has(extname(path).slice(1).toLowerCase())) return { path }
  return { error: 'Switchboard only opens folders, pictures, videos, captions and themes. Open this one yourself if you trust it.' }
}

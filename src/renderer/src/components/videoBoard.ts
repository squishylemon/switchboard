// A storyboard while it's being changed: saved by itself, kept in step with what others change, and made into a video.
import { useEffect, useReducer, useRef } from 'react'
import { create } from 'zustand'
import type { Storyboard } from '../../../shared/storyboard'
import type { VideoBoard, VideoProgress } from '../../../shared/video'
import { api } from '../api'
import { useApp } from '../state'
import { newStoryboard, whole } from './videoProblems'

/* ---------- Videos being made ---------- */

interface Making {
  progress: VideoProgress | null
  /** What was asked for in this window, by storyboard. It goes on when the window is closed. */
  asked: Record<string, 'busy' | { error: string }>
}
export const useMaking = create<Making>(() => ({ progress: null, asked: {} }))
const put = (id: string, v?: Making['asked'][string]) => useMaking.setState((s) => {
  const { [id]: _, ...rest } = s.asked
  return { asked: v ? { ...rest, [id]: v } : rest }
})
/** Whether the page with the videos is open, which says it itself. */
const seen = () => useApp.getState().outreachPage?.tab === 'videos'
let watching = false
/** Once is enough: it's about all projects. */
export function watchMaking(): void {
  if (watching) return
  watching = true
  api.onEvent((e) => { if (e.type === 'video') useMaking.setState({ progress: e.progress }) })
  void api.videos.progress().then((progress) => useMaking.setState({ progress })).catch(() => {})
}
export async function make(project: string, id: string, rev: number, title: string): Promise<void> {
  if (useMaking.getState().asked[id] === 'busy') return
  put(id, 'busy')
  try {
    await api.videos.make(project, id, rev)
    put(id)
    if (!seen()) useApp.getState().showToast(`The video “${title}” is ready. It’s under “Marketing & support”.`, 'info')
  } catch (e) {
    const error = (e as Error).message
    put(id, error.includes('Cancelled') ? undefined : { error })
    if (!error.includes('Cancelled') && !seen()) useApp.getState().showToast(`The video “${title}” couldn’t be made: ${error}`)
  }
}
export const forgetError = (id: string) => { if (useMaking.getState().asked[id] !== 'busy') put(id) }

/* ---------- One storyboard ---------- */

export type Saved = 'saved' | 'saving' | { error: string }
export interface Work {
  s: Storyboard
  /** One per scene, so that a scene stays itself when it moves. */
  keys: number[]
  /** Null until a new one is saved for the first time. */
  id: string | null
  rev: number
  meta: Pick<VideoBoard, 'draft' | 'video' | 'stale'>
}
interface Live extends Work {
  /** What's on the disk, or null while nothing is. */
  disk: Storyboard | null
  saved: Saved
  /** Somebody else's, while there are changes here that aren't saved. */
  theirs: { board: VideoBoard; by: string } | null
  removed: boolean
  /** Whose changes were taken over just now. */
  took: string | null
}
let last = 0
export const newKey = () => ++last
const SOON = 600

export function useBoard(project: string, picked: string, name: string) {
  const [, draw] = useReducer((n: number) => n + 1, 0)
  const live = useRef<Live | null>(null)
  const failed = useRef<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const going = useRef<Promise<void> | null>(null)
  const gone = useRef(false)
  const set = (p: Partial<Live>) => { if (live.current) Object.assign(live.current, p); if (!gone.current) draw() }
  const from = (b: VideoBoard): Live => {
    const s = whole(b.storyboard)
    return { s, disk: s, keys: s.scenes.map(newKey), id: b.id, rev: b.rev, meta: b, saved: 'saved', theirs: null, removed: false, took: null }
  }
  const whoChanged = async (id: string) => (await api.videos.list(project)).find((e) => e.id === id)?.by ?? 'Somebody'

  /** What's there now, compared with what's here. */
  const look = async () => {
    await going.current
    const l = live.current
    if (!l?.id) return
    try {
      const b = await api.videos.load(project, l.id)
      if (going.current) return // that looks again itself
      if (b.rev === l.rev) return set({ meta: b, theirs: null })
      const by = await whoChanged(l.id)
      if (going.current || live.current !== l || b.rev < l.rev) return
      if (l.s !== l.disk) return set({ theirs: { board: b, by } })
      live.current = { ...from(b), took: by === 'you' ? null : by }
      draw()
    } catch {
      const still = await api.videos.list(project).then((all) => all.some((e) => e.id === l.id), () => true)
      if (!still) set({ removed: true })
    }
  }
  const save = async () => {
    for (let l = live.current; l && l.s !== l.disk && !l.theirs && !l.removed; l = live.current) {
      const s = l.s
      set({ saved: 'saving' })
      try {
        const r = await api.videos.save(project, l.id, l.rev, s)
        set({ ...r, disk: s, saved: 'saved' })
      } catch (e) {
        set({ saved: { error: (e as Error).message } })
        if (gone.current) useApp.getState().showToast(`The last changes to “${s.title || 'your video'}” weren’t saved: ${(e as Error).message}`)
        return
      }
    }
  }
  /** Saves now. False when that didn't work. */
  const flush = async (): Promise<boolean> => {
    clearTimeout(timer.current)
    if (!going.current) {
      going.current = save().finally(() => { going.current = null })
      await going.current
      // It failed because of somebody else's change, or because it's gone.
      if (typeof live.current?.saved === 'object') await look()
    } else await going.current
    const l = live.current
    return !!l && l.s === l.disk
  }
  const change = (what: (w: Work) => Partial<Pick<Work, 's' | 'keys'>>) => {
    const l = live.current
    if (!l) return
    set({ ...what(l), took: null })
    clearTimeout(timer.current)
    timer.current = setTimeout(() => void flush(), SOON)
  }

  const load = () => {
    failed.current = null
    draw()
    api.videos.load(project, picked).then((b) => { live.current = from(b); if (!gone.current) draw() }, (e: Error) => { failed.current = e.message; if (!gone.current) draw() })
  }
  useEffect(() => {
    gone.current = false
    if (picked === 'new') {
      const s = newStoryboard(name)
      live.current = { s, disk: s, keys: s.scenes.map(newKey), id: null, rev: 0, meta: { draft: null, video: null, stale: false }, saved: 'saved', theirs: null, removed: false, took: null }
      draw()
    } else load()
    const off = api.onEvent((e) => { if ((e.type === 'videos' && e.project === project) || (e.type === 'outreach' && e.state.project === project)) void look() })
    const leave = () => { void flush() }
    window.addEventListener('beforeunload', leave)
    return () => {
      gone.current = true
      off()
      window.removeEventListener('beforeunload', leave)
      void flush()
    }
  }, [])

  return {
    live: live.current, failed: failed.current, load, change, flush,
    /** When both changed it. */
    keepMine: () => { const l = live.current; if (!l?.theirs) return; set({ rev: l.theirs.board.rev, meta: l.theirs.board, theirs: null }); void flush() },
    takeTheirs: () => { const l = live.current; if (!l?.theirs) return; live.current = from(l.theirs.board); draw() },
    /** After it was removed elsewhere: as a new one. */
    saveAsNew: () => { set({ id: null, rev: 0, disk: null, removed: false, meta: { draft: null, video: null, stale: false } }); void flush() }
  }
}

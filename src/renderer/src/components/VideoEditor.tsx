// Changing a video: its scenes on the left, how the chosen one looks in the middle, and what's in it on the right.
import { useEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent } from 'react'
import { ArrowDown, ArrowLeft, ArrowUp, Clapperboard, Copy, FolderOpen, GripVertical, Image as ImageIcon, LoaderCircle, Play, Plus, Settings2, Trash2, TriangleAlert, X } from 'lucide-react'
import { channelsIn } from '../../../shared/services'
import { canEdit, type ChannelInfo, type Draft, type OutreachState } from '../../../shared/outreach'
import { LONGEST, MAX, picturesOf, secondsOf, type Scene, type SceneKind, type Storyboard } from '../../../shared/storyboard'
import { fmtNumber } from '../../../shared/format'
import { api } from '../api'
import { useApp } from '../state'
import { isReady, isSetUp, nameOf, Problem, useRun } from './outreachParts'
import { visible } from './requests'
import { KIND, SceneFields, ThumbnailFields, VideoFields } from './VideoFields'
import { forgetError, make, newKey, useBoard, useMaking, type Work } from './videoBoard'
import { clock, hurried, isMissing, newScene, problemsOf } from './videoProblems'
import { BigStill, isGone, SmallStill, usePictures, type Shown } from './videoStill'

const back = (project: string) => useApp.setState({ outreachPage: { project, tab: 'videos' } })
type Picked = 'video' | Shown

export function VideoEditor({ state, id }: { state: OutreachState; id: string }) {
  const { project } = state
  const name = useApp((s) => s.projects.find((p) => p.id === project)?.name ?? '')
  const board = useBoard(project, id, name)
  const { live } = board
  if (board.failed) return <div className="center"><div className="out-blocked"><Problem text={board.failed} /><div className="out-actions"><button className="btn" onClick={() => back(project)}>All videos</button><button className="btn" onClick={board.load}>Try again</button></div></div></div>
  if (!live) return <div className="center"><p className="muted">Loading…</p></div>
  return <Open state={state} board={board} live={live} fresh={id === 'new'} />
}

type Board = ReturnType<typeof useBoard>
function Open({ state, board, live, fresh }: { state: OutreachState; board: Board; live: NonNullable<Board['live']>; fresh: boolean }) {
  const { project } = state
  const { s, keys } = live
  const [picked, setPicked] = useState<Picked>(fresh ? 'video' : s.scenes.length ? 0 : 'video')
  // The page about the whole video still shows a scene, so that a change of style can be seen.
  const scene = useRef(0)
  if (typeof picked === 'number') scene.current = picked
  /** What isn't filled in yet is only pointed out once the user wants the video. */
  const [tried, setTried] = useState(!fresh)
  const [watch, setWatch] = useState(false)
  const [removed, setRemoved] = useState<{ x: Scene; i: number } | null>(null)
  const [said, setSaid] = useState('')
  const [used, setUsed] = useState<string[]>([])
  const root = useRef<HTMLDivElement>(null)
  const goTo = useRef<string | null>(null)

  const refs = useMemo(() => picturesOf(s).filter(Boolean), [s])
  const have = usePictures(project, refs)
  const gone = refs.filter(isGone).join()
  const every = useMemo(() => problemsOf(s, (r) => gone.split(',').includes(r)), [s, gone, have])
  const problems = useMemo(() => (tried ? every : new Map([...every].filter(([, t]) => !isMissing(t)))), [every, tried])
  const needs = useMemo(() => hurried(s), [s])
  useEffect(() => { let on = true; void api.videos.used(project).then((l) => on && setUsed(l.map((p) => p.ref)), () => {}); return () => { on = false } }, [refs.join(), picked])
  const around = { project, problems, used: [...new Set([...refs, ...used])] }

  // Somebody else's version can have fewer scenes.
  const shown: Picked = typeof picked === 'number' && picked >= s.scenes.length ? (s.scenes.length ? s.scenes.length - 1 : 'video') : picked
  const still: Shown = shown === 'video' ? (s.scenes.length ? Math.min(scene.current, s.scenes.length - 1) : 'thumbnail') : shown

  const setBoard = (p: Partial<Storyboard>) => board.change((w) => ({ s: { ...w.s, ...p } }))
  const setScene = (i: number, p: Partial<Scene>) => board.change((w) => ({ s: { ...w.s, scenes: w.s.scenes.map((x, k) => (k === i ? { ...x, ...p } as Scene : x)) } }))
  const scenes = (w: Work, change: <T>(list: T[], one: (scene: Scene, key: number) => T) => T[]) => ({
    s: { ...w.s, scenes: change(w.s.scenes, (x) => x) }, keys: change(w.keys, (_, k) => k)
  })
  const choose = (p: Picked) => { setPicked(p); setWatch(false) }
  const nameAt = (i: number) => `Scene ${i + 1}`

  const add = (list: Scene[], at?: number, focus = true) => {
    const room = list.slice(0, MAX.scenes - s.scenes.length)
    if (!room.length) return
    const lastIsEnd = s.scenes.at(-1)?.kind === 'end'
    const i = at ?? (typeof shown === 'number' && !(shown === s.scenes.length - 1 && lastIsEnd) ? shown + 1 : s.scenes.length - (lastIsEnd ? 1 : 0))
    const fresh = room.map(newKey)
    board.change((w) => scenes(w, (l, one) => [...l.slice(0, i), ...room.map((x, k) => one(x, fresh[k])), ...l.slice(i)]))
    choose(i)
    if (focus) goTo.current = `scenes.${i}.`
    setSaid(`${nameAt(i)} added`)
  }
  const move = (from: number, to: number) => {
    if (to < 0 || to >= s.scenes.length || from === to) return
    board.change((w) => scenes(w, (l) => { const n = [...l]; const [x] = n.splice(from, 1); n.splice(to, 0, x); return n }))
    setPicked((p) => (p === from ? to : typeof p === 'number' && from < p && to >= p ? p - 1 : typeof p === 'number' && from > p && to <= p ? p + 1 : p))
    setSaid(`${nameAt(from)} is now scene ${to + 1} of ${s.scenes.length}`)
  }
  const remove = (i: number) => {
    setRemoved({ x: s.scenes[i], i })
    board.change((w) => scenes(w, (l) => l.filter((_, k) => k !== i)))
    choose(s.scenes.length > 1 ? Math.min(i, s.scenes.length - 2) : 'video')
    setSaid(`${nameAt(i)} removed`)
  }
  const undo = () => { if (removed) { add([removed.x], Math.min(removed.i, s.scenes.length), false); setRemoved(null) } }

  /** To the first field that has something wrong. */
  const jump = () => {
    setTried(true)
    const key = [...every.keys()].sort((a, b) => order(a) - order(b))[0]
    if (key === undefined) return
    const [top, i] = key.split('.')
    choose(top === 'scenes' ? Number(i) : top === 'thumbnail' ? 'thumbnail' : key ? 'video' : shown)
    goTo.current = key
  }
  useEffect(() => {
    const key = goTo.current
    if (key === null) return
    goTo.current = null
    const fields = [...root.current!.querySelectorAll<HTMLElement>('.vid-fields [data-at]')]
    const f = fields.find((e) => e.dataset.at === key) ?? fields.find((e) => e.dataset.at!.startsWith(key))
    f?.focus()
    f?.scrollIntoView({ block: 'nearest' })
  })

  const title = shown === 'video' ? 'The whole video' : shown === 'thumbnail' ? 'Thumbnail' : `${nameAt(shown)}: ${KIND[s.scenes[shown].kind].name}`
  return (
    <div className="vid-edit" ref={root}>
      <header className="vid-head">
        <button className="btn small ghost" data-home onClick={() => back(project)}><ArrowLeft size={14} /> All videos</button>
        <h2>{visible(s.title) || 'New video'}</h2>
        <SaveState live={live} again={() => void board.flush()} />
      </header>
      {live.theirs && (
        <div className="out-stopped vid-bar" role="alert">
          <TriangleAlert size={18} />
          <p><strong>{live.theirs.by === 'you' ? 'This video was' : `${live.theirs.by}`} changed {live.theirs.by === 'you' ? 'somewhere else' : 'this video'} while you were working on it.</strong> Only one version can stay.</p>
          <button className="btn small" onClick={board.takeTheirs}>Take {live.theirs.by === 'you' ? 'that one' : 'theirs'}</button>
          <button className="btn small" onClick={board.keepMine}>Keep mine</button>
        </div>
      )}
      {live.removed && (
        <div className="out-stopped vid-bar" role="alert">
          <TriangleAlert size={18} />
          <p><strong>This video was removed.</strong> You can still save what you see here as a new one.</p>
          <button className="btn small" onClick={board.saveAsNew}>Save as a new one</button>
        </div>
      )}
      <div className="vid-cols">
        <SceneList project={project} s={s} keys={keys} shown={shown} problems={problems} needs={needs} choose={choose} move={move} remove={remove} add={add} removed={removed && <button className="link-btn" onClick={undo}>Undo</button>} removedAt={removed?.i ?? 0} />
        <section className="vid-middle" aria-label="Preview">
          {watch && live.id && live.meta.video ? <Watch project={project} id={live.id} video={live.meta.video} stale={live.meta.stale || s !== live.disk} close={() => setWatch(false)} /> : (
            <BigStill project={project} s={s} shown={still} label={still === 'thumbnail' ? 'How the thumbnail looks' : `How scene ${still + 1} looks`} />
          )}
        </section>
        <section className="vid-fields" aria-label={title} key={shown === 'video' || shown === 'thumbnail' ? shown : keys[shown]}>
          <div className="vid-fields-head">
            <h3>{title}</h3>
            {typeof shown === 'number' && (
              <div>
                <button className="icon-btn" aria-label="Move this scene up" title="Up (Alt+↑ in the list)" disabled={shown === 0} onClick={() => move(shown, shown - 1)}><ArrowUp size={15} /></button>
                <button className="icon-btn" aria-label="Move this scene down" title="Down (Alt+↓ in the list)" disabled={shown === s.scenes.length - 1} onClick={() => move(shown, shown + 1)}><ArrowDown size={15} /></button>
                <button className="icon-btn" aria-label="Copy this scene" title="Copy" disabled={s.scenes.length >= MAX.scenes} onClick={() => add([structuredClone(s.scenes[shown])], shown + 1, false)}><Copy size={14} /></button>
                <button className="icon-btn" aria-label="Remove this scene" title="Remove (Del in the list)" onClick={() => remove(shown)}><Trash2 size={14} /></button>
              </div>
            )}
          </div>
          {shown === 'video' ? <VideoFields s={s} problems={problems} onChange={setBoard} />
            : shown === 'thumbnail' ? <ThumbnailFields s={s} around={around} onChange={(p) => setBoard({ thumbnail: { ...s.thumbnail, ...p } })} />
              : <SceneFields scene={s.scenes[shown]} i={shown} needs={needs.get(shown)} around={around} onChange={(p) => setScene(shown, p)} />}
        </section>
      </div>
      <Foot state={state} board={board} live={live} left={tried ? every.size : 0} general={problems.get('')} blocked={every.size > 0} jump={jump} watch={() => setWatch(true)} />
      <span className="visually-hidden" role="status">{said}</span>
    </div>
  )
}

/** The scenes first, as they're listed; then what's about all of it. */
const order = (key: string): number => { const [top, i] = key.split('.'); return key === '' ? 100 : top === 'scenes' ? Number(i) : top === 'thumbnail' ? -1 : -2 }

function SaveState({ live, again }: { live: NonNullable<Board['live']>; again(): void }) {
  if (live.theirs || live.removed) return null
  if (typeof live.saved === 'object') return <span className="vid-saved bad" role="alert">Not saved: {live.saved.error} <button className="link-btn" onClick={again}>Try again</button></span>
  if (live.took) return <span className="vid-saved" role="status">Just changed by {live.took}</span>
  return <span className="vid-saved">{live.s !== live.disk || live.saved === 'saving' ? 'Saving…' : live.id ? 'Saved' : ''}</span>
}

/* ---------- The scenes ---------- */

interface ListProps {
  project: string; s: Storyboard; keys: number[]; shown: Picked; problems: Map<string, string>; needs: Map<number, number>
  choose(p: Picked): void; move(from: number, to: number): void; remove(i: number): void; add(l: Scene[], at?: number): void
  removed: React.ReactNode; removedAt: number
}
function SceneList({ project, s, keys, shown, problems, needs, choose, move, remove, add, removed, removedAt }: ListProps) {
  const list = useRef<HTMLOListElement>(null)
  const [drag, setDrag] = useState<{ from: number | null; to: number } | null>(null)
  const { error, run } = useRun()
  const refocus = useRef(false)
  const wrong = (at: string) => [...problems.keys()].some((k) => k.startsWith(at))
  useEffect(() => {
    const e = list.current?.querySelector<HTMLElement>('[aria-current]')
    e?.scrollIntoView({ block: 'nearest' })
    if (refocus.current) e?.focus()
    refocus.current = false
  }, [shown, keys])
  const onKey = (e: KeyboardEvent, i: number) => {
    const by = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0
    if (by) {
      e.preventDefault()
      const to = i + by
      if (to < 0 || to >= s.scenes.length) return
      refocus.current = true
      if (e.altKey) { move(i, to); choose(to) }
      else choose(to)
    }
    if (e.key === 'Delete') { e.preventDefault(); refocus.current = true; remove(i) }
  }
  /** Before which scene it would land. */
  const place = (e: DragEvent): number => {
    const rows = [...list.current!.children] as HTMLElement[]
    const i = rows.findIndex((r) => { const b = r.getBoundingClientRect(); return e.clientY < b.top + b.height / 2 })
    return i < 0 ? s.scenes.length : i
  }
  const over = (e: DragEvent) => {
    if (drag?.from == null && !e.dataTransfer.types.includes('Files')) return
    e.preventDefault()
    e.stopPropagation()
    const to = place(e)
    if (drag?.to !== to) setDrag({ from: drag?.from ?? null, to })
  }
  const drop = (e: DragEvent) => {
    if (!drag) return
    e.preventDefault()
    e.stopPropagation()
    const { from, to } = drag
    setDrag(null)
    if (from !== null) return move(from, to > from ? to - 1 : to)
    const paths = [...e.dataTransfer.files].map((f) => api.pathForFile(f)).filter(Boolean)
    void run(async () => {
      const got: Scene[] = []
      let failed: unknown = null
      for (const p of paths) try { got.push({ ...newScene('picture'), picture: (await api.videos.accept(project, p)).ref } as Scene) } catch (x) { failed = x }
      if (got.length) add(got, to)
      if (failed) throw failed
    })
  }
  const row = (p: 'video' | 'thumbnail', icon: React.ReactNode, label: string) => (
    <button className={`vid-item ${shown === p ? 'on' : ''}`} aria-current={shown === p ? 'true' : undefined} onClick={() => choose(p)}>
      {icon}<span><b>{label}</b></span>{(p === 'thumbnail' ? wrong('thumbnail') : ['title', 'description', 'project', 'accent'].some(wrong)) && <Dot />}
    </button>
  )
  return (
    <nav className="vid-list" aria-label="Parts of the video" onDragOver={over} onDrop={drop} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrag((d) => (d?.from == null ? null : d)) }}>
      <div className="vid-list-body">
        {row('video', <span className="vid-icon"><Settings2 size={16} /></span>, 'The whole video')}
        {row('thumbnail', <SmallStill project={project} s={s} shown="thumbnail" />, 'Thumbnail')}
        <h3>Scenes <span className="faint">{s.scenes.length}</span></h3>
        <ol ref={list} onDragEnd={() => setDrag(null)}>
          {s.scenes.map((x, i) => (
            <li key={keys[i]} className={drag ? `${drag.to === i ? 'before' : ''} ${drag.to === s.scenes.length && i === s.scenes.length - 1 ? 'after' : ''} ${drag.from === i ? 'moving' : ''}` : ''}>
              <button
                className={`vid-item ${shown === i ? 'on' : ''}`} aria-current={shown === i ? 'true' : undefined} draggable
                aria-label={`Scene ${i + 1}, ${KIND[x.kind].name}: ${visible(x.heading || x.caption) || 'no text'}, ${x.seconds} seconds${wrong(`scenes.${i}.`) ? ', something to put right' : ''}`} aria-describedby="vid-keys"
                onClick={() => choose(i)} onKeyDown={(e) => onKey(e, i)} onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/x-scene', ''); setDrag({ from: i, to: i }) }}
              >
                <GripVertical size={12} className="vid-grip" aria-hidden />
                <SmallStill project={project} s={s} shown={i} />
                <span><b>{visible(x.heading || x.caption) || KIND[x.kind].name}</b><small>{x.seconds} s{needs.has(i) && <em title="There’s more text than people can read in that time"> · too short</em>}</small></span>
                {wrong(`scenes.${i}.`) && <Dot />}
              </button>
            </li>
          ))}
        </ol>
        <span id="vid-keys" className="visually-hidden">Arrow keys go through the scenes, with Alt they move this one, Delete removes it.</span>
      </div>
      <div className="vid-list-foot">
        {removed && <p className="hint">Scene {removedAt + 1} removed. {removed}</p>}
        <Problem text={error} />
        <AddScene full={s.scenes.length >= MAX.scenes} add={(k) => add([newScene(k)])} />
      </div>
    </nav>
  )
}
const Dot = () => <i className="vid-dot" title="Something to put right" />

function AddScene({ full, add }: { full: boolean; add(k: SceneKind): void }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    box.current?.querySelector<HTMLElement>('.menu-item')?.focus()
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    window.addEventListener('mousedown', away)
    return () => window.removeEventListener('mousedown', away)
  }, [open])
  const onKey = (e: KeyboardEvent) => {
    if (!open) return
    if (e.key === 'Escape') { e.preventDefault(); e.nativeEvent.stopImmediatePropagation(); setOpen(false); button.current?.focus() }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const all = [...box.current!.querySelectorAll<HTMLElement>('.menu-item')]
      all[(all.indexOf(document.activeElement as HTMLElement) + (e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length]?.focus()
    }
  }
  return (
    <div className="menu-anchor vid-add" ref={box} onKeyDown={onKey} onBlur={(e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}>
      {open && (
        <div className="menu left" role="menu" aria-label="Kind of scene">
          {(Object.keys(KIND) as SceneKind[]).map((k) => (
            <button key={k} className="menu-item" role="menuitem" tabIndex={-1} onClick={() => { setOpen(false); add(k) }}><span className="menu-label"><span>{KIND[k].name}</span><span className="menu-desc">{KIND[k].what}</span></span></button>
          ))}
        </div>
      )}
      <button ref={button} className="btn small" aria-haspopup="menu" aria-expanded={open} disabled={full} title={full ? `${MAX.scenes} scenes is the most` : undefined} onClick={() => setOpen(!open)}><Plus size={13} /> Add a scene</button>
    </div>
  )
}

/* ---------- The finished video ---------- */

const folderOf = (path: string) => path.replace(/[\\/][^\\/]*$/, '')
function Watch({ project, id, video, stale, close }: { project: string; id: string; video: NonNullable<Work['meta']['video']>; stale: boolean; close(): void }) {
  const [url, setUrl] = useState<string | null>()
  const [broken, setBroken] = useState(false)
  const [upright, setUpright] = useState(false)
  useEffect(() => { let on = true; setUrl(undefined); setBroken(false); api.videos.watch(project, id).then((u) => on && setUrl(u), () => on && setUrl(null)); return () => { on = false } }, [video.id])
  return (
    <div className="vid-stage">
      <div className={`vid-screen ${upright ? 'short' : ''}`}>
        {url && !broken ? <video key={url} src={url} controls autoPlay controlsList="nodownload" disablePictureInPicture aria-label={`The video “${visible(video.title)}”`} onLoadedMetadata={(e) => setUpright(e.currentTarget.videoHeight > e.currentTarget.videoWidth)} onError={() => setBroken(true)} /> : <p className="vid-fails">{url === undefined ? 'Loading…' : 'The video’s file is gone or can’t be played. Make it again.'}</p>}
      </div>
      {stale && <p className="field-warn"><TriangleAlert size={14} /> This is the last video, without the latest changes.</p>}
      {video.notes.map((n) => <p className="hint" key={n}>{visible(n)}</p>)}
      <div className="vid-row">
        <button className="btn small" onClick={close}><X size={13} /> Back to the scenes</button>
        <button className="btn small" onClick={() => void api.openPath(folderOf(video.video)).then((e) => e && useApp.getState().showToast(e))}><FolderOpen size={13} /> Show the files</button>
        <span className="hint">{clock(video.seconds)}, {fmtNumber(video.bytes / 1e6, 1)} MB</span>
      </div>
    </div>
  )
}

/** Channels that take a video, as one or in a post. */
const takesVideo = (i: ChannelInfo) => (['video', 'post'] as const).some((k) => i.max[k] && i.can[k].way !== 'no' && i.files?.some((f) => f.kind === k && f.role === 'video'))

function Foot({ state, board, live, left, general, blocked, jump, watch }: { state: OutreachState; board: Board; live: NonNullable<Board['live']>; left: number; general?: string; blocked: boolean; jump(): void; watch(): void }) {
  const { project } = state
  const { s, id } = live
  const { video, draft: draftId } = live.meta
  const asked = useMaking((m) => (id ? m.asked[id] : undefined))
  const progress = useMaking((m) => m.progress)
  const mine = progress && progress.storyboard === id ? progress : null
  const [cancelling, setCancelling] = useState(false)
  const [choosing, setChoosing] = useState(false)
  const { busy, error, run } = useRun()
  const total = secondsOf(s)
  const most = LONGEST[s.shape]
  const stale = !!video && (live.meta.stale || s !== live.disk)
  const draft = state.drafts.find((d) => d.id === draftId)
  const working = asked === 'busy' || !!mine
  useEffect(() => { if (!working) setCancelling(false) }, [working])
  const begin = async () => {
    if (blocked) return jump()
    if (!(await board.flush()) || !live.id) return
    await make(project, live.id, live.rev, s.title)
  }
  const failed = typeof asked === 'object' ? asked.error : null
  const share = mine ? (mine.phase === 'writing' ? 1 : mine.frame / Math.max(1, mine.frames)) : 0
  return (
    <footer className="out-foot vid-foot">
      {failed && <div className="vid-row"><Problem text={`The video couldn’t be made. ${failed}`} /><button className="link-btn" onClick={() => forgetError(id!)}>Close</button></div>}
      <Problem text={error} />
      {general && <p className="field-error" role="alert">{general}</p>}
      {choosing && video && !stale ? <PickChannel state={state} busy={busy} cancel={() => setChoosing(false)} pick={(channel) => run(async () => useApp.setState({ outreachPage: { project, tab: 'outbox', draft: await api.videos.toDraft(project, id!, channel) } }))} /> : (
        <div className="vid-foot-row">
          <span className={`out-count ${total > most ? 'over' : ''}`} title="How long the video is, and how long it can be">{clock(total)} of {clock(most)}</span>
          {working ? (
            <>
              <div className="vid-making">
                <span role="status">{cancelling ? 'Stopping…' : !mine ? (progress ? 'Waiting until another video is done' : 'Starting…') : mine.phase === 'writing' ? 'Putting the file together' : 'Making the video'}</span>
                <progress max={1} value={mine ? share : undefined} aria-label="Making the video" />
                <span className="hint">{mine ? `${Math.floor(share * 100)} %` : ''}</span>
              </div>
              <button className="btn" disabled={cancelling} onClick={() => { setCancelling(true); void api.videos.cancel(id!).catch(() => setCancelling(false)) }}>Cancel</button>
            </>
          ) : (
            <>
              <div className="vid-state">
                {left > 0 ? <button className="link-btn" onClick={jump}><TriangleAlert size={13} /> {left === 1 ? 'One thing to put right' : `${left} things to put right`}</button>
                  : !video ? <span className="hint">Making it doesn’t publish anything.</span>
                    : stale ? <span className="hint">Changed since the last video.{draft && canEdit(draft) ? ` The draft for ${nameOf(draft.channel)} gets the new one, and then needs your approval.` : ''}</span>
                      : <span className="hint">{draft ? inDraft(draft) : 'The video is ready. It isn’t in a draft yet.'}</span>}
              </div>
              {video && <button className="btn" onClick={watch}><Play size={14} /> {stale ? 'Watch the last one' : 'Watch it'}</button>}
              {video && !stale ? (
                <>
                  {draft && !canEdit(draft) && <button className="btn" onClick={() => setChoosing(true)}>Put it in a new draft…</button>}
                  {draft ? <button className="btn primary" onClick={() => useApp.getState().openOutreach(project, 'outbox', draft.id)}>Go to the draft</button> : <button className="btn primary" onClick={() => setChoosing(true)}>Put it in a draft…</button>}
                </>
              ) : <button className="btn primary" onClick={() => void begin()}><Clapperboard size={14} /> {video ? 'Make it again' : 'Make the video'}</button>}
            </>
          )}
        </div>
      )}
    </footer>
  )
}
const inDraft = (d: Draft): string => {
  const where = nameOf(d.channel)
  return d.status === 'sent' ? `This video is out on ${where}.` : d.status === 'approved' || d.status === 'sending' ? `It’s in the draft for ${where}, which is approved.` : d.status === 'rejected' ? `It’s in the draft for ${where}, which you rejected.` : `It’s in the draft for ${where}, which needs your approval.`
}

function PickChannel({ state, busy, cancel, pick }: { state: OutreachState; busy: boolean; cancel(): void; pick(channel: string): void }) {
  const all = channelsIn(state.connections).filter((i) => takesVideo(i) && isReady(state, i.id))
  const ready = all.filter((i) => i.signIn === 'none' || state.connections.some((c) => c.channel === i.id && isSetUp(c)))
  const [id, setId] = useState((ready[0] ?? all[0])?.id)
  const options = (l: ChannelInfo[]) => l.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)
  if (!id) return <div className="vid-foot-row"><p>None of the channels takes a video.</p><button className="btn" onClick={cancel}>Close</button></div>
  return (
    <form className="vid-foot-row" onSubmit={(e) => { e.preventDefault(); pick(id) }}>
      <label htmlFor="vid-channel"><ImageIcon size={14} aria-hidden /> A draft for</label>
      <select id="vid-channel" className="select" autoFocus value={id} onChange={(e) => setId(e.target.value)}>
        {ready.length > 0 && <optgroup label="Ready">{options(ready)}</optgroup>}
        {ready.length < all.length && <optgroup label="Not connected yet">{options(all.filter((i) => !ready.includes(i)))}</optgroup>}
      </select>
      <span className="hint vid-state">You can still change its text, and it waits for your approval.</span>
      <button type="button" className="btn ghost" onClick={cancel}>Cancel</button>
      <button className="btn primary" disabled={busy}>{busy ? <LoaderCircle size={14} className="spin" /> : null} Write the draft</button>
    </form>
  )
}

// The project page: the folders the team works in, told the way a code host would. Who changed which
// file last, what a job changed, and who does how much. All of it is Switchboard's own record.
import { memo, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { dayOf, MANAGER, type OfficeState, type Repo, type RepoCommit, type RepoEdit, type RepoFile, type RepoFolder, type RepoText } from '../../../shared/office'
import { fmtDate, fmtNumber } from '../../../shared/format'
import { api } from '../api'
import { langOfFile } from '../code/langs'
import { paint } from '../room/art'
import { useApp } from '../state'
import { fmtRel } from '../util'
import { CodeBlock, EditDiff } from './Code'
import type { ExtraProps } from './officePanels'
import { Btn, Face, lookOf, Pic, titleOf, useNow } from './OfficeUi'
import '../office/repo.css'

/* ---------- Shared with the portfolio ---------- */

/**
 * What `load` says about `key`, asked again when `changed` does. One question at a time, so a busy
 * team can't hold it up, and the old answer stays until the new one is there.
 */
export function useFresh<T>(key: string, changed: unknown, load: () => Promise<T>): { data: T | null; error: string } {
  const [got, setGot] = useState<{ key: string; data: T | null; error: string } | null>(null)
  const run = useRef({ asking: null as string | null, again: false, on: true, key, load })
  Object.assign(run.current, { key, load })
  const ask = useCallback(() => {
    const r = run.current
    const k = r.key
    if (r.asking === k) { r.again = true; return }
    r.asking = k
    r.again = false
    const done = (data: T | null, error: string) => {
      if (!r.on || r.key !== k) return
      setGot((g) => (error && g?.key === k ? { ...g, error } : { key: k, data, error }))
      setTimeout(() => {
        if (r.asking !== k) return
        r.asking = null
        if (r.again && r.on) ask()
      }, 400)
    }
    r.load().then((d) => done(d, ''), (e: Error) => done(null, e.message))
  }, [])
  useEffect(() => ask(), [key, changed, ask])
  useEffect(() => {
    const r = run.current
    r.on = true
    return () => { r.on = false; r.asking = null }
  }, [])
  return got?.key === key ? got : { data: null, error: '' }
}

/** How wide an element is. */
export function useWidth<T extends HTMLElement>(): [RefObject<T | null>, number] {
  const ref = useRef<T>(null)
  const [w, setW] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current!
    const look = () => setW(el.clientWidth)
    look()
    const o = new ResizeObserver(look)
    o.observe(el)
    return () => o.disconnect()
  }, [])
  return [ref, w]
}

/** "5m ago", or the day when it's longer ago. */
export const ago = (t: number): string => { const s = fmtRel(t); return s === 'now' ? 'just now' : /^\d+[mhd]$/.test(s) ? `${s} ago` : s }

export const many = (n: number, one: string, more = `${one}s`): string => `${fmtNumber(n)} ${n === 1 ? one : more}`
export const Lines = ({ added, removed }: { added: number; removed: number }) => (
  <span className="rp-lines"><span className="visually-hidden">{many(added, 'line')} added, {fmtNumber(removed)} removed</span><span className="add" aria-hidden>+{fmtNumber(added)}</span> <span className="del" aria-hidden>−{fmtNumber(removed)}</span></span>
)

/** 0 for nothing, then 1 to 4. */
export const levelFor = (n: number, most: number): number => (n <= 0 ? 0 : Math.min(4, Math.ceil((n / Math.max(4, most)) * 4)))
export const Scale = () => <span className="rp-scale" aria-hidden>Less {[0, 1, 2, 3, 4].map((l) => <i key={l} className={`rp-cell l${l}`} />)} More</span>

/** Somebody's face. Whoever left has none any more, so they get a letter. */
export function Who({ id, name, state, scale = 0.5 }: { id: string; name: string; state: OfficeState; scale?: number }) {
  return id === MANAGER || state.workers.some((w) => w.id === id) ? <Face look={lookOf(id, state)} scale={scale} /> : <span className="rp-left" style={{ '--k': scale } as CSSProperties} aria-hidden>{[...name][0] ?? '?'}</span>
}

/** Tabs that the arrow keys go through. */
export function RpTabs<T extends string>({ label, list, on, id, onPick }: { label: string; list: [T, ReactNode][]; on: T; id: string; onPick: (t: T) => void }) {
  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    const at = list.findIndex(([t]) => t === on)
    const to = { ArrowRight: (at + 1) % list.length, ArrowLeft: (at + list.length - 1) % list.length, Home: 0, End: list.length - 1 }[e.key]
    if (to === undefined) return
    e.preventDefault()
    onPick(list[to][0])
    ;(e.currentTarget.children[to] as HTMLElement).focus()
  }
  return (
    <div className="rp-tabs" role="tablist" aria-label={label} onKeyDown={keys}>
      {list.map(([t, text]) => <button key={t} type="button" role="tab" id={`${id}-${t}`} aria-controls={id} aria-selected={t === on} tabIndex={t === on ? 0 : -1} onClick={() => onPick(t)}>{text}</button>)}
    </div>
  )
}

/* ---------- Little pictures ---------- */

const art = (rows: string[], key: Record<string, string>) => paint(rows[0].length, rows.length, (px) => rows.forEach((r, y) => [...r].forEach((c, x) => key[c] && px(x, y, 1, 1, key[c]))))
const DIR = ['.oooo......', 'oyyyyo.....', 'oyyyyyoooo.', 'oyyyyyyyyyo', 'oYYYYYYYYYo', 'oyyyyyyyyyo', 'oyyyyyyyyyo', 'oyyyyyyyyyo', '.ooooooooo.']
const DOC = ['.oooooo..', 'oppppooo.', 'oppppoppo', 'oppppoooo', 'opiiipppo', 'opppppppo', 'opiiiiipo', 'opppppppo', 'opiiiippo', 'opppppppo', '.ooooooo.']
let icons: { dir: HTMLCanvasElement; doc: HTMLCanvasElement } | null = null
const pics = () => (icons ??= { dir: art(DIR, { o: '#8a5a1e', y: '#e8b64c', Y: '#f8dc8a' }), doc: art(DOC, { o: '#7a5236', p: '#fffaf0', i: '#b58f58' }) })

/* ---------- Files as a tree ---------- */

type By = RepoFile['by'][number]
type Loose = NonNullable<RepoFile['loose']>
/** The last change: somebody's, or one nobody can be named for. */
type Last = By | Loose
interface Dir { path: string; name: string; dirs: Dir[]; files: RepoFile[]; last: Last | null }
type Row = { key: string; level: number; pos: number; size: number } & ({ dir: Dir; file?: undefined } | { file: RepoFile; dir?: undefined })

const nameOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1)
const parentOf = (path: string): string => path.slice(0, Math.max(0, path.lastIndexOf('/')))
const later = (a: Last | null, b: Last | null | undefined): Last | null => (!b || (a && a.at >= b.at) ? a : b)
const lastOf = (f: RepoFile): Last | null => later(f.by[0] ?? null, f.loose)

/** "Omar, Suki or Ayla" */
const oneOf = (who: { name: string }[]): string => {
  const names = [...new Set(who.map((w) => w.name))]
  return names.length > 4 ? `${names.slice(0, 3).join(', ')} or somebody else` : names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names.at(-1)}` : names[0] ?? ''
}
/** What's known about a change that nobody can be named for. */
const looseText = (l: Loose): string => {
  const names = oneOf(l.who)
  if (l.kind === 'team') return names ? `By ${names}: their commands ran at the same time, so it isn’t certain who it was` : 'A command of the team wrote to it. It isn’t known whose'
  return `Changed while a command${names ? ` of ${names}` : ''} ran. That can have been the command, you or another program`
}

function plant(files: RepoFile[]): Dir {
  const root: Dir = { path: '', name: '', dirs: [], files: [], last: null }
  const all = new Map([['', root]])
  const dirOf = (path: string): Dir => {
    let d = all.get(path)
    if (!d) {
      all.set(path, (d = { path, name: nameOf(path), dirs: [], files: [], last: null }))
      dirOf(parentOf(path)).dirs.push(d)
    }
    return d
  }
  for (const f of files) dirOf(parentOf(f.path)).files.push(f)
  const order = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }).compare
  const settle = (d: Dir): Last | null => {
    d.dirs.sort((a, b) => order(a.name, b.name))
    d.files.sort((a, b) => order(a.path, b.path))
    for (const f of d.files) d.last = later(d.last, lastOf(f))
    for (const x of d.dirs) d.last = later(d.last, settle(x))
    return d.last
  }
  settle(root)
  return root
}

function flatten(root: Dir, open: Set<string>): Row[] {
  const out: Row[] = []
  const go = (d: Dir, level: number) => {
    const size = d.dirs.length + d.files.length
    d.dirs.forEach((dir, i) => {
      out.push({ key: `${dir.path}/`, dir, level, pos: i + 1, size })
      if (open.has(dir.path)) go(dir, level + 1)
    })
    d.files.forEach((file, i) => out.push({ key: file.path, file, level, pos: d.dirs.length + i + 1, size }))
  }
  go(root, 1)
  return out
}

/** Files with all of these words in their path; the ones with them in their name first. */
function search(files: RepoFile[], text: string): RepoFile[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean)
  const inName: RepoFile[] = []
  const inPath: RepoFile[] = []
  for (const f of files) {
    const p = f.path.toLowerCase()
    if (!words.every((w) => p.includes(w))) continue
    const n = nameOf(p)
    ;(words.every((w) => n.includes(w)) ? inName : inPath).push(f)
  }
  return [...inName, ...inPath]
}

/* ---------- The page ---------- */

type Tab = 'files' | 'changes' | 'people'
interface Place { tab: Tab; folder: string; /** From the folder. */ file: string | null; commit: string | null }
/** Where somebody was in the tree, so that they come back to the same spot. */
interface Spot { open: Set<string>; top: number; active: string | null; query: string; ours: boolean }

/** From this width on, a file opens beside the list. */
const SPLIT = 900

/** `panel` says where to begin: at a file, or at what a job changed. */
export function OfficeRepo({ panel, state, onPerson, onJob }: ExtraProps<'repo'>) {
  const edits = useApp((s) => s.officeEdits)
  // A job that ends isn't an edit, but its commit isn't open any more.
  const running = state.jobs.filter((j) => j.status === 'running').length
  const { data: repo, error } = useFresh(state.id, `${edits} ${running}`, () => api.office.repo(state.id))
  const [place, setPlace] = useState<Place>({ tab: panel.commit ? 'changes' : 'files', folder: '', file: null, commit: panel.commit ?? null })
  const spots = useRef(new Map<string, Spot>())
  const [back, setBack] = useState(false)
  // With enough room, the list of files stays beside the file.
  const [box, wide] = useWidth<HTMLDivElement>()
  const split = wide >= SPLIT
  /** The list starts over when a file is chosen somewhere else. */
  const [tree, setTree] = useState(0)
  const spotOf = (folder: string): Spot => {
    let s = spots.current.get(folder)
    if (!s) spots.current.set(folder, (s = { open: new Set<string>(), top: 0, active: null, query: '', ours: false }))
    return s
  }
  /** Let the list show where a file is. */
  const point = (folder: string, path: string) => {
    const s = spotOf(folder)
    s.open = new Set(s.open)
    for (let d = parentOf(path); d; d = parentOf(d)) s.open.add(d)
    Object.assign(s, { active: path, query: '', ours: false })
    setTree((n) => n + 1)
  }
  // Asked for from outside, also while this is open.
  const wanted = useRef<string | undefined>(undefined)
  useEffect(() => {
    wanted.current = panel.file
    const { commit } = panel
    if (commit) setPlace((p) => ({ ...p, tab: 'changes', commit }))
  }, [panel])
  useEffect(() => {
    if (!repo || !wanted.current) return
    const path = wanted.current.replace(/\\/g, '/')
    wanted.current = undefined
    const f = repo.folders.find((x) => path.toLowerCase().startsWith(x.path.toLowerCase() + '/'))
    if (!f) return
    const file = path.slice(f.path.length + 1).replace(/^\.claude\/worktrees\/[^/]+\//, '')
    point(f.path, file)
    setPlace((p) => ({ ...p, tab: 'files', folder: f.path, file }))
  }, [repo, panel])

  const folder = repo?.folders.find((f) => f.path === place.folder) ?? repo?.folders[0]
  if (!repo || !folder) {
    return (
      <div className="rp" ref={box}>
        <div className="rp-empty" role="status">
          {error ? <><b className="o-text">That didn’t work</b><p>{error}</p></>
            : !repo ? <p>Opening the project…</p>
            : <><b className="o-text">No project yet</b><p>The folders your team works in show up here, as soon as somebody has a job.</p></>}
        </div>
      </div>
    )
  }
  const go = (p: Partial<Place>) => { setBack(!!place.file && p.file === null); setPlace({ ...place, folder: folder.path, ...p }) }
  const seeCommit = (id: string) => go({ tab: 'changes', commit: id })
  const spot = spotOf(folder.path)
  const shown = place.commit ? repo.commits.find((c) => c.id === place.commit) : undefined
  return (
    <div className="rp" ref={box}>
      <header className="rp-head">
        <h2 className="o-text big" title={repo.folders.map((f) => f.path).join('\n')}>{repo.folders.length > 1 ? 'Project' : folder.name}</h2>
        <p className="rp-note"><b>Switchboard’s own record</b> of what your team edited here. It isn’t the git history. What a command changed has a name when it’s certain whose it was. Otherwise it says <b>Claude’s team</b>, and counts for nobody. Your own changes aren’t in it.</p>
        <RpTabs
          label="Project" id="rp-main" on={place.tab} onPick={(tab) => go({ tab, ...(tab === place.tab ? { file: null, commit: null } : {}) })}
          list={[['files', 'Files'], ['changes', <>Changes <small>{fmtNumber(repo.commits.length)}</small></>], ['people', <>People <small>{repo.people.length}</small></>]]}
        />
      </header>
      {error && <p className="rp-warn" role="alert">This may be out of date: {error}</p>}
      <div className="rp-main" id="rp-main" role="tabpanel" aria-labelledby={`rp-main-${place.tab}`}>
        {place.tab === 'files' && repo.folders.length > 1 && place.file === null && (
          <RpTabs label="Folders" id="rp-tree" on={folder.path} list={repo.folders.map((f) => [f.path, <span title={f.path}>{f.name}</span>])} onPick={(path) => go({ folder: path })} />
        )}
        {place.tab === 'files' ? (
          <div className={`rp-both ${split && place.file !== null ? 'split' : ''}`}>
            {(split || place.file === null) && (
              <div className="rp-side" key="list">
                <Tree key={`${folder.path} ${tree}`} state={state} repo={repo} folder={folder} spot={spot} focus={back} onOpen={(path) => { spot.active = path; go({ file: path }) }} onCommit={seeCommit} />
              </div>
            )}
            {place.file !== null && <FilePage key={`${folder.path}/${place.file}`} state={state} repo={repo} folder={folder} path={place.file} onCommit={seeCommit}
                onUp={(dir) => { if (dir !== null) { for (let d = dir; d; d = parentOf(d)) spot.open.add(d); spot.active = dir ? `${dir}/` : null; spot.query = '' } setTree((n) => n + 1); go({ file: null }) }} />}
          </div>
        ) : place.tab === 'changes' ? (
          shown ? <CommitPage key={shown.id} state={state} repo={repo} c={shown} onBack={() => go({ commit: null })} onFile={(f, path) => { point(f, path); go({ tab: 'files', folder: f, file: path }) }} onPerson={onPerson} onJob={onJob} />
            : <Commits state={state} list={repo.commits} missing={!!place.commit} onOpen={seeCommit} />
        ) : <People state={state} repo={repo} onPerson={onPerson} />}
      </div>
    </div>
  )
}

/* ---------- The list of files ---------- */

/** Who made the last change, as far as that's known. */
function Whose({ last, state }: { last: Last; state: OfficeState }) {
  if (!('kind' in last)) return <><Who id={last.who} name={last.name} state={state} scale={0.5} /><span>{last.name}</span></>
  return <span className="rp-loose" data-short={last.kind === 'team' ? 'Team' : 'Maybe'} title={looseText(last)}>{last.kind === 'team' ? 'Claude’s team' : 'While a command ran'}</span>
}

const ROW = 34
const FRESH = 4000

/** Lights up what has just changed. */
const Flash = ({ at }: { at: number | undefined }) => (at && Date.now() - at < FRESH ? <i key={at} className="rp-flash" aria-hidden /> : null)

function Tree({ state, repo, folder, spot, focus, onOpen, onCommit }: { state: OfficeState; repo: Repo; folder: RepoFolder; spot: Spot; focus: boolean; onOpen: (path: string) => void; onCommit: (id: string) => void }) {
  const [open, setOpen] = useState(spot.open)
  const [query, setQuery] = useState(spot.query)
  const [ours, setOurs] = useState(spot.ours)
  const [active, setActive] = useState(spot.active)
  Object.assign(spot, { open, query, ours, active })
  useNow(30_000)
  const find = useDeferredValue(query.trim())
  const changed = useMemo(() => folder.files.filter((f) => f.by.length || f.loose), [folder])
  const perhaps = useMemo(() => changed.filter((f) => !f.by.length && f.loose?.kind === 'maybe').length, [changed])
  const files = ours ? changed : folder.files
  const root = useMemo(() => plant(files), [files])
  const rows = useMemo((): Row[] => {
    if (!find) return flatten(root, open)
    const hits = search(files, find)
    return hits.map((file, i) => ({ key: file.path, file, level: 1, pos: i + 1, size: hits.length }))
  }, [root, open, find, files])
  /** What the last change of each file was about. */
  const about = useMemo(() => {
    const m = new Map<string, RepoCommit>()
    for (const c of repo.commits) for (const f of c.files) if (f.folder === folder.path && !m.has(`${f.path}\n${c.who}`)) m.set(`${f.path}\n${c.who}`, c)
    return m
  }, [repo, folder.path])
  const last = root.last
  const newest = last && !('kind' in last) && repo.commits.find((c) => c.who === last.who && c.files.some((f) => f.folder === folder.path))

  const box = useRef<HTMLDivElement>(null)
  const [view, setView] = useState({ from: 0, to: 40 })
  const look = useCallback(() => {
    const el = box.current!
    const from = Math.max(0, Math.floor(el.scrollTop / ROW) - 8)
    const to = Math.ceil((el.scrollTop + el.clientHeight) / ROW) + 8
    setView((v) => (v.from === from && v.to === to ? v : { from, to }))
  }, [])
  /** The row at the top, to keep it there when others come in above it. */
  const top = useRef<{ key: string; at: number } | null>(null)
  const was = useRef({ find, ours })
  useLayoutEffect(() => {
    const el = box.current!
    if (was.current.find !== find || was.current.ours !== ours) {
      was.current = { find, ours }
      el.scrollTop = 0
    } else if (!top.current) el.scrollTop = spot.top
    else {
      const at = rows.findIndex((r) => r.key === top.current!.key)
      if (at >= 0 && at !== top.current.at) el.scrollTop += (at - top.current.at) * ROW
    }
    const at = Math.min(rows.length - 1, Math.floor(el.scrollTop / ROW))
    top.current = { key: rows[at]?.key ?? '', at }
    look()
  }, [rows, find, ours, look, spot])
  useLayoutEffect(() => {
    const o = new ResizeObserver(look)
    o.observe(box.current!)
    return () => o.disconnect()
  }, [look])
  const scrolled = () => {
    const el = box.current!
    spot.top = el.scrollTop
    const at = Math.min(rows.length - 1, Math.floor(el.scrollTop / ROW))
    top.current = { key: rows[at]?.key ?? '', at }
    look()
  }
  const at = active === null ? -1 : rows.findIndex((r) => r.key === active)
  const reveal = (i: number) => {
    const el = box.current!
    if (i * ROW < el.scrollTop) el.scrollTop = i * ROW
    else if ((i + 1) * ROW > el.scrollTop + el.clientHeight) el.scrollTop = (i + 1) * ROW - el.clientHeight
  }
  // Back from a file, or down from a breadcrumb
  useLayoutEffect(() => {
    if (at >= 0) reveal(at)
    if (focus) box.current!.focus({ preventScroll: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const toggle = (path: string, on = !open.has(path)) => {
    const next = new Set(open)
    if (on) next.add(path)
    else next.delete(path)
    setOpen(next)
  }
  const press = (r: Row) => { setActive(r.key); if (r.dir) toggle(r.dir.path); else onOpen(r.file.path) }
  const keys = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    const r = rows[at]
    const page = Math.max(1, Math.floor(box.current!.clientHeight / ROW) - 1)
    const to = (i: number) => {
      const n = Math.max(0, Math.min(rows.length - 1, i))
      if (!rows[n]) return
      setActive(rows[n].key)
      reveal(n)
    }
    const above = () => { for (let i = at - 1; i >= 0; i--) if (rows[i].level < r.level) return to(i) }
    if (e.key === 'ArrowDown') to(at + 1)
    else if (e.key === 'ArrowUp') to(at < 0 ? 0 : at - 1)
    else if (e.key === 'PageDown') to(at + page)
    else if (e.key === 'PageUp') to(at - page)
    else if (e.key === 'Home') to(0)
    else if (e.key === 'End') to(rows.length - 1)
    else if ((e.key === 'Enter' || e.key === ' ') && r) press(r)
    else if (e.key === 'ArrowRight' && r) { if (r.dir) { if (open.has(r.dir.path)) to(at + 1); else toggle(r.dir.path, true) } }
    else if (e.key === 'ArrowLeft' && r) { if (r.dir && open.has(r.dir.path)) toggle(r.dir.path, false); else above() }
    else return
    e.preventDefault()
    // WASD and the arrows also move the player.
    e.stopPropagation()
  }
  const crumbs = active === null ? '' : active.endsWith('/') ? active.slice(0, -1) : active
  const toDir = (dir: string) => {
    const next = new Set(open)
    for (let d = dir; d; d = parentOf(d)) next.add(d)
    setOpen(next)
    setQuery('')
    setActive(dir ? `${dir}/` : null)
    if (!dir) box.current!.scrollTop = 0
    else requestAnimationFrame(() => box.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }))
    box.current!.focus({ preventScroll: true })
  }
  // The active row is always there, so that a screen reader finds it.
  const shown = rows.slice(view.from, view.to).map((r, i) => [r, view.from + i] as const)
  if (at >= 0 && (at < view.from || at >= view.to)) shown.push([rows[at], at])
  return (
    <div className="rp-files">
      <div className="rp-bar">
        <input
          className="o-field" type="search" value={query} spellCheck={false} placeholder="Find a file" aria-label="Find a file" aria-controls="rp-tree"
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || (e.key === 'Enter' && query)) {
              e.preventDefault()
              if (e.key === 'Enter' && rows[0]?.file) return onOpen(rows[0].file.path)
              if (at < 0 && rows[0]) setActive(rows[0].key)
              box.current!.focus()
            } else if (e.key === 'Escape' && query) { e.stopPropagation(); setQuery('') }
          }}
        />
        <Btn aria-pressed={ours} title="Only files somebody in your team changed" onClick={() => setOurs(!ours)}>Changed</Btn>
      </div>
      <Crumbs folder={folder.name} path={find ? '' : crumbs} onDir={toDir} />
      <div className="rp-last">
        {last && 'kind' in last ? (
          <>
            <span className="rp-what" title={looseText(last)}>{last.kind === 'team' ? <><b>Claude’s team</b> changed a file</> : 'A file changed while a command ran'}</span>
            <time>{ago(last.at)}</time>
          </>
        ) : last ? (
          <>
            <Who id={last.who} name={last.name} state={state} />
            <span className="rp-what"><b>{last.name}</b> {newest ? <button type="button" className="o-link" onClick={() => onCommit(newest.id)}>{newest.title}</button> : 'changed a file'}</span>
            <time>{ago(last.at)}</time>
          </>
        ) : <span className="rp-what">Nobody in your team has changed a file here yet.</span>}
        <span className="rp-count" role="status">{find ? many(rows.length, 'match', 'matches') : `${many(folder.files.length, 'file')}, ${fmtNumber(changed.length - perhaps)} changed by the team${perhaps ? `, ${fmtNumber(perhaps)} perhaps` : ''}`}</span>
      </div>
      <div className="rp-scroll" id="rp-tree" ref={box} role="tree" tabIndex={0} aria-label={`Files in ${folder.name}`} aria-activedescendant={at >= 0 ? 'rp-row-active' : undefined} onScroll={scrolled} onKeyDown={keys}>
        <div role="presentation" style={{ height: rows.length * ROW }}>
          {shown.map(([r, i]) => {
            const by = r.dir ? r.dir.last : lastOf(r.file)
            const c = !r.dir && by && !('kind' in by) && about.get(`${r.file.path}\n${by.who}`)
            const names = !r.dir && by && 'kind' in by ? oneOf(by.who) : ''
            const what = c ? c.title : names && (by as Loose).kind === 'maybe' ? `Perhaps ${names}` : names
            return (
              <div
                key={r.key} id={i === at ? 'rp-row-active' : undefined} role="treeitem" aria-level={r.level} aria-posinset={r.pos} aria-setsize={r.size} aria-expanded={r.dir ? open.has(r.dir.path) : undefined} aria-selected={i === at}
                className={`rp-row ${r.dir ? 'dir' : ''} ${r.file?.gone ? 'gone' : ''}`} style={{ top: i * ROW, '--level': r.level - 1 } as CSSProperties} onClick={() => press(r)}
              >
                <Flash at={by?.at} />
                <span className="rp-name" title={r.dir ? r.dir.path : r.file.path}>
                  <i className={`rp-twist ${r.dir ? (open.has(r.dir.path) ? 'open' : 'shut') : ''}`} aria-hidden />
                  <Pic img={r.dir ? pics().dir : pics().doc} scale={0.75} />
                  <span>{r.dir ? r.dir.name : find && parentOf(r.file.path) ? <><i>{parentOf(r.file.path)}/</i>{nameOf(r.file.path)}</> : nameOf(r.file.path)}</span>
                </span>
                <span className="rp-title" title={what || undefined}>{r.file?.gone ? 'Not in the folder now' : what}</span>
                <span className="rp-by">{by ? <Whose last={by} state={state} /> : r.file && <span className="rp-unknown" title="Nobody in your team changed this file, so Switchboard doesn’t know who did">Author not known</span>}</span>
                <span className="rp-when">{by ? ago(by.at) : ''}</span>
              </div>
            )
          })}
        </div>
        {!rows.length && <p className="rp-none">{find ? `No file here has “${find}” in its path.` : ours ? 'Nobody in your team has changed a file here yet.' : 'This folder has no files yet.'}</p>}
      </div>
      {(folder.more || !folder.git) && <p className="rp-foot">{folder.more ? `Only the first ${fmtNumber(folder.files.length)} files are listed. ` : ''}{folder.git ? '' : 'This folder isn’t a git repository, so its files are listed as they are.'}</p>}
    </div>
  )
}

function Crumbs({ folder, path, onDir, head }: { folder: string; path: string; onDir: (dir: string) => void; /** The last part is the page's title. */ head?: RefObject<HTMLHeadingElement | null> }) {
  const parts = path ? path.split('/') : []
  return (
    <nav className="rp-crumbs" aria-label="Where you are">
      <ol>
        <li>{parts.length ? <button type="button" className="o-link" onClick={() => onDir('')}>{folder}</button> : <b>{folder}</b>}</li>
        {parts.map((p, i) => <li key={i}>{i < parts.length - 1 ? <button type="button" className="o-link" onClick={() => onDir(parts.slice(0, i + 1).join('/'))}>{p}</button> : head ? <h3 ref={head} tabIndex={-1}>{p}</h3> : <b aria-current="true">{p}</b>}</li>)}
      </ol>
    </nav>
  )
}

/** A new page's heading takes the focus when what was clicked is gone, but not from the tabs. */
function useHeading(): RefObject<HTMLHeadingElement | null> {
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => { if (document.activeElement === document.body) ref.current?.focus({ preventScroll: true }) }, [])
  return ref
}

/* ---------- One file ---------- */

interface Mark { from: number; to: number; edit: RepoEdit }

/**
 * Which lines are in the text because of which edit. The record has the lines but not their places, so
 * they're looked up: what could be in more than one place isn't marked at all.
 */
export function marksOf(lines: string[], edits: RepoEdit[]): Mark[] {
  // As the record cuts them short
  const cut = (l: string) => { const s = `+${l}`; return s.length > 160 ? s.slice(0, 159) + '…' : s }
  const text = lines.map(cut)
  const places = new Map<string, number[]>()
  text.forEach((l, i) => { const p = places.get(l); if (p) p.push(i); else places.set(l, [i]) })
  const whose: (RepoEdit | undefined)[] = Array(lines.length)
  for (const edit of edits) {
    const added: string[][] = [[]]
    for (const l of edit.lines ?? []) if (l[0] === '+') added[added.length - 1].push(l.replace(/\r$/, '')); else if (added[added.length - 1].length) added.push([])
    for (const block of added) {
      const key = block.reduce((best, l, i) => (l.trim().length > (block[best] ?? '').trim().length ? i : best), 0)
      if (!block.length || block[key].trim().length < 4) continue
      const fits = (places.get(block[key]) ?? []).map((p) => p - key).filter((s) => s >= 0 && block.every((l, i) => text[s + i] === l && !whose[s + i]))
      if (fits.length === 1) block.forEach((_, i) => { whose[fits[0] + i] = edit })
      // Changed again since: what's left of it, line by line
      else if (!fits.length) for (const l of block) {
        // An edit can also have changed only a part of the line.
        const p = l.trim().length < 6 ? undefined : places.get(l) ?? (l.trim().length < 13 ? undefined : text.flatMap((t, i) => (t.includes(l.slice(1)) ? [i] : [])))
        if (p?.length === 1 && !whose[p[0]]) whose[p[0]] = edit
      }
    }
  }
  const out: Mark[] = []
  whose.forEach((edit, i) => {
    const m = out[out.length - 1]
    if (edit && m?.edit === edit && m.to === i - 1) m.to = i
    else if (edit) out.push({ from: i, to: i, edit })
  })
  return out
}

const sizeText = (n: number): string => (n < 1024 ? many(n, 'byte') : n < 1024 * 1024 ? `${fmtNumber(n / 1024, n < 10_240 ? 1 : 0)} KB` : `${fmtNumber(n / 1024 / 1024, 1)} MB`)

function FilePage({ state, repo, folder, path, onUp, onCommit }: { state: OfficeState; repo: Repo; folder: RepoFolder; path: string; onUp: (dir: string | null) => void; onCommit: (id: string) => void }) {
  const file = folder.files.find((f) => f.path === path) ?? folder.files.find((f) => f.path.toLowerCase() === path.toLowerCase())
  const by = file?.by[0]
  const loose = file?.loose && file.loose.at >= (by?.at ?? 0) ? file.loose : undefined
  const last = loose ?? by
  const { data, error } = useFresh(`${folder.path}/${path}`, `${last?.at} ${file?.gone}`, () => api.office.repoFile(state.id, `${folder.path}/${path}`))
  const [tab, setTab] = useState<'code' | 'edits'>('code')
  const head = useHeading()
  useNow(30_000)
  const text = useMemo(() => data?.text?.replace(/\r\n?/g, '\n') ?? null, [data])
  const marks = useMemo(() => (text === null || !data ? [] : marksOf(text.split('\n'), data.edits)), [text, data])
  const titleFor = (id: string) => repo.commits.find((c) => c.id === id)?.title ?? 'A change'
  return (
    <div className="rp-page rp-filepage" onKeyDown={(e) => { if (e.key === 'Backspace') { e.preventDefault(); onUp(null) } }}>
      <div className="rp-pagehead">
        <Btn icon="left" aria-label="Back to the files" title="Back to the files" onClick={() => onUp(null)} />
        <Crumbs folder={folder.name} path={path} onDir={onUp} head={head} />
      </div>
      <div className="rp-last">
        <Flash at={last?.at} />
        {loose ? (
          <>
            <span className="rp-what">{loose.kind === 'team' ? <><b>Changed by Claude’s team.</b> </> : null}{looseText(loose)}.{by ? ` Before that, ${by.name} changed it.` : ''}</span>
            <time>{ago(loose.at)}</time>
          </>
        ) : by ? (
          <>
            <Who id={by.who} name={by.name} state={state} />
            <span className="rp-what"><b>{by.name}</b> changed it last{file!.by.length > 1 ? `, after ${file!.by.slice(1).map((b) => b.name).slice(0, 3).join(', ')}${file!.by.length > 4 ? ' and others' : ''}` : ''}</span>
            <time>{ago(by.at)}</time>
          </>
        ) : <span className="rp-what rp-unknown">Author not known: nobody in your team changed this file.</span>}
        {data && data.size > 0 && <span className="rp-count">{sizeText(data.size)}</span>}
      </div>
      {error && <p className="rp-warn" role="alert">{error}</p>}
      {data && (
        <>
          <RpTabs label="This file" id="rp-file" on={tab} onPick={setTab} list={[['code', 'File'], ['edits', <>Changes <small>{data.edits.length === 30 ? 'last 30' : data.edits.length}</small></>]]} />
          <div id="rp-file" role="tabpanel" aria-labelledby={`rp-file-${tab}`}>
            {tab === 'edits' ? (
              data.edits.length ? <ul className="rp-edits">{data.edits.map((e, i) => (
                <li key={`${e.at} ${data.edits.length - i}`}>
                  <div className="rp-edit">
                    <Who id={e.who} name={e.name} state={state} />
                    <span className="rp-what"><b>{e.name}</b> <button type="button" className="o-link" onClick={() => onCommit(e.commit)}>{titleFor(e.commit)}</button></span>
                    <Lines added={e.added} removed={e.removed} /><time>{ago(e.at)}</time>
                  </div>
                  <Diff path={path} edits={[e]} />
                </li>
              ))}</ul> : <p className="rp-none">{last ? 'It isn’t on record which lines changed.' : 'Nobody in your team has changed this file.'}</p>
            ) : text === null ? <p className="rp-none">{data.why}</p>
              : text === '' ? <p className="rp-none">This file is empty.</p> : (
                <>
                  <div className={`rp-code ${marks.length ? 'marked' : ''}`}>
                    {marks.length > 0 && <div className="rp-marks" role="group" aria-label="Who changed which lines">{marks.map((m) => (
                      <button
                        key={m.from} type="button" style={{ '--at': m.from, '--n': m.to - m.from + 1 } as CSSProperties} title={`${m.edit.name}, ${ago(m.edit.at)}: ${titleFor(m.edit.commit)}`}
                        aria-label={`${m.to > m.from ? `Lines ${m.from + 1} to ${m.to + 1}` : `Line ${m.from + 1}`}: ${m.edit.name}, ${ago(m.edit.at)}, ${titleFor(m.edit.commit)}`} onClick={() => onCommit(m.edit.commit)}
                      >
                        <Flash at={m.edit.at} /><span className="n">{m.edit.name}</span><span className="t">{ago(m.edit.at)}</span>
                      </button>
                    ))}</div>}
                    <CodeBlock code={text} lang={langOfFile(path)} name={nameOf(path)} title={path} />
                  </div>
                  <p className="rp-foot">{marks.length ? 'Marked lines come from your team’s newest edits. For the others, Switchboard doesn’t know who wrote them.' : last ? 'None of these lines could be matched to one of your team’s newest edits.' : ''}</p>
                </>
              )}
          </div>
        </>
      )}
      {!data && !error && <p className="rp-none" role="status">Opening the file…</p>}
    </div>
  )
}

/** The lines of some edits, as far as they were kept. */
const Diff = memo(function Diff({ path, edits }: { path: string; edits: RepoEdit[] }) {
  const parts = useMemo(() => edits.filter((e) => e.lines?.length).map((e) => {
    const side = (skip: string) => e.lines!.filter((l) => l[0] !== skip).map((l) => l.slice(1)).join('\n')
    return { before: side('+'), after: side('-') }
  }), [edits])
  const lost = edits.length - parts.length
  return (
    <>
      {parts.length > 0 && <EditDiff path={path} edits={parts} />}
      {lost > 0 && <p className="rp-foot">{parts.length ? `${many(lost, 'older edit')} without lines: ` : 'No lines to show: '}only the newest edits keep them.</p>}
    </>
  )
}, (a, b) => a.path === b.path && a.edits.length === b.edits.length && a.edits.every((e, i) => e.at === b.edits[i].at && !e.lines === !b.edits[i].lines))

/* ---------- Changes ---------- */

const SHOW = 50
const dayText = (day: string): string => {
  const d = new Date(`${day}T12:00:00`)
  const today = dayOf(Date.now())
  return day === today ? 'Today' : day === dayOf(Date.now() - 864e5) ? 'Yesterday' : fmtDate(d, { weekday: 'long', month: 'long', year: day.slice(0, 4) !== today.slice(0, 4) })
}

function Commits({ state, list, missing, onOpen }: { state: OfficeState; list: RepoCommit[]; missing: boolean; onOpen: (id: string) => void }) {
  const [n, setN] = useState(SHOW)
  useNow(30_000)
  const days = useMemo(() => {
    const out: [string, RepoCommit[]][] = []
    for (const c of list.slice(0, n)) {
      const d = dayOf(c.at)
      if (out[out.length - 1]?.[0] === d) out[out.length - 1][1].push(c)
      else out.push([d, [c]])
    }
    return out
  }, [list, n])
  return (
    <div className="rp-page">
      {missing && <p className="rp-warn" role="status">There’s no record of files changed in that job.</p>}
      {!list.length && <div className="rp-empty"><b className="o-text">No changes yet</b><p>Everything a job changes shows up here, while it’s being written.</p></div>}
      {days.map(([day, commits]) => (
        <section key={day}>
          <h3 className="o-text">{dayText(day)}</h3>
          <ul className="rp-commits">
            {commits.map((c) => (
              <li key={c.id}>
                <button type="button" onClick={() => onOpen(c.id)}>
                  <Flash at={c.at} />
                  <Who id={c.who} name={c.name} state={state} scale={1} />
                  <span className="rp-commit">
                    <b>{c.title}</b>
                    <span>{c.name}, {c.open ? 'still working on it' : ago(c.at)}, {many(c.files.length, 'file')}</span>
                  </span>
                  {c.open && <span className="o-stamp running">Open</span>}
                  <Lines added={c.added} removed={c.removed} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {list.length > n && <Btn onClick={() => setN(n + SHOW)}>Show {Math.min(SHOW, list.length - n)} older</Btn>}
    </div>
  )
}

function CommitPage({ state, repo, c, onBack, onFile, onPerson, onJob }: { state: OfficeState; repo: Repo; c: RepoCommit; onBack: () => void; onFile: (folder: string, path: string) => void; onPerson: (id: string) => void; onJob: (id: string) => void }) {
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const [n, setN] = useState(SHOW)
  const head = useHeading()
  useNow(30_000)
  const here = c.who === MANAGER || state.workers.some((w) => w.id === c.who)
  return (
    <div className="rp-page">
      <div className="rp-pagehead">
        <Btn icon="left" aria-label="All changes" title="All changes" onClick={onBack} />
        <h3 className="rp-h" ref={head} tabIndex={-1}>{c.title}</h3>
      </div>
      <div className="rp-last">
        <Flash at={c.at} />
        <Who id={c.who} name={c.name} state={state} />
        <span className="rp-what">{here ? <button type="button" className="o-link" onClick={() => onPerson(c.who)}>{c.name}</button> : <b>{c.name}</b>}{c.open ? ' is still working on it' : ''}</span>
        <time>{ago(c.at)}</time>
        <span className="rp-count">{many(c.files.length, 'file')}</span> <Lines added={c.added} removed={c.removed} />
      </div>
      {state.jobs.some((j) => j.id === c.id) && <Btn icon="jobs" className="rp-start" onClick={() => onJob(c.id)}>Open the job</Btn>}
      <ul className="rp-diffs">
        {c.files.slice(0, n).map((f, i) => {
          const key = `${f.folder}/${f.path}`
          const on = open[key] ?? i === 0
          return (
            <li key={key}>
              <div className="rp-diffhead">
                <button type="button" aria-expanded={on} onClick={() => setOpen((o) => ({ ...o, [key]: !on }))}>
                  <i className={`rp-twist ${on ? 'open' : 'shut'}`} aria-hidden />
                  <span title={key}>{repo.folders.length > 1 && <i>{nameOf(f.folder)}/</i>}{f.path}</span>
                  <Lines added={f.added} removed={f.removed} />
                </button>
                <Btn icon="eye" aria-label={`Open ${f.path}`} title="Open the file" onClick={() => onFile(f.folder, f.path)} />
              </div>
              {on && <FileDiff office={state.id} path={key} commit={c} changed={`${f.added} ${f.removed}`} />}
            </li>
          )
        })}
      </ul>
      {c.files.length > n && <Btn onClick={() => setN(n + SHOW)}>Show {Math.min(SHOW, c.files.length - n)} more</Btn>}
    </div>
  )
}

function FileDiff({ office, path, commit, changed }: { office: string; path: string; commit: RepoCommit; changed: string }) {
  const { data, error } = useFresh<RepoText>(path, changed, () => api.office.repoFile(office, path))
  const edits = useMemo(() => data?.edits.filter((e) => e.commit === commit.id).reverse() ?? [], [data, commit.id])
  if (!data) return <p className={error ? 'rp-warn' : 'rp-none'} role="status">{error || 'Opening the changes…'}</p>
  if (!edits.length) return <p className="rp-foot">These edits are too old to show: a file keeps its last 30.</p>
  return <Diff path={path} edits={edits} />
}

/* ---------- People ---------- */

const CELL = 16

function People({ state, repo, onPerson }: { state: OfficeState; repo: Repo; onPerson: (id: string) => void }) {
  const [ref, w] = useWidth<HTMLDivElement>()
  const names = w < 420 ? 84 : 130
  const days = useMemo(() => {
    const n = Math.max(7, Math.min(60, Math.floor((w - names - 20) / CELL)))
    const noon = new Date().setHours(12, 0, 0, 0)
    return Array.from({ length: n }, (_, i) => dayOf(noon - (n - 1 - i) * 864e5))
  }, [w, names, repo])
  const most = Math.max(1, ...days.map((d) => Math.max(0, ...Object.values(repo.days[d]?.by ?? {}))))
  const top = Math.max(1, ...repo.people.map((p) => p.added + p.removed))
  const short = (d: string) => fmtDate(`${d}T12:00:00`)
  return (
    <div className="rp-page" ref={ref}>
      {!repo.people.length && <div className="rp-empty"><b className="o-text">Nobody yet</b><p>Whoever changes a file gets a place here.</p></div>}
      {repo.people.length > 0 && (
        <>
          <section>
            <div className="rp-sechead"><h3 className="o-text">Edits per day</h3><Scale /></div>
            <table className="rp-heat" style={{ '--names': `${names}px` } as CSSProperties}>
              <caption className="visually-hidden">Edits per person in the last {days.length} days</caption>
              <thead><tr><th scope="col"><span className="visually-hidden">Person</span></th>{days.map((d, i) => <th key={d} scope="col"><span className="visually-hidden">{short(d)}</span>{(days.length - 1 - i) % 7 === 0 && i > 1 && <span aria-hidden>{short(d)}</span>}</th>)}</tr></thead>
              <tbody>
                {repo.people.slice(0, 40).map((p) => (
                  <tr key={p.who}>
                    <th scope="row"><span title={p.name}>{p.name}</span></th>
                    {days.map((d) => {
                      const n = repo.days[d]?.by[p.who] ?? 0
                      return <td key={d} title={`${p.name}, ${dayText(d)}: ${many(n, 'edit')}`}><i className={`rp-cell l${levelFor(n, most)}`} /><span className="visually-hidden">{n}</span></td>
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <section>
            <h3 className="o-text">Who changed the most</h3>
            <ul className="rp-people">
              {repo.people.map((p) => {
                const here = p.who === MANAGER || state.workers.some((x) => x.id === p.who)
                const body = (
                  <>
                    <Who id={p.who} name={p.name} state={state} scale={1} />
                    <span className="rp-person">
                      <b>{p.name}</b>
                      <span>{here ? titleOf(p.who, state) : 'Doesn’t work here any more'}</span>
                      <span>{many(p.commits, 'change')}, {many(p.edits, 'edit')}, {many(p.files, 'file')}</span>
                      <span className="rp-share" aria-hidden><i style={{ width: `${Math.max(1, ((p.added + p.removed) / top) * 100)}%` }} /></span>
                    </span>
                    <Lines added={p.added} removed={p.removed} />
                  </>
                )
                return <li key={p.who}>{here ? <button type="button" onClick={() => onPerson(p.who)}>{body}</button> : <div>{body}</div>}</li>
              })}
            </ul>
          </section>
          <p className="rp-foot">When there are very many edits, the oldest are kept together, so long-gone days can look quieter than they were.</p>
        </>
      )}
    </div>
  )
}

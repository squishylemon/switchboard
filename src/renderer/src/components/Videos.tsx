// The videos of a project: a storyboard each, by the Marketer or by the user, and the video made of it.
import { useEffect, useState } from 'react'
import { Clapperboard, Plus, Trash2 } from 'lucide-react'
import type { Draft, OutreachState } from '../../../shared/outreach'
import type { Storyboard } from '../../../shared/storyboard'
import type { VideoEntry } from '../../../shared/video'
import { api } from '../api'
import { useApp } from '../state'
import { ago, nameOf, Problem, useRun } from './outreachParts'
import { StartTasks } from './OutreachStart'
import { visible } from './requests'
import { VideoEditor } from './VideoEditor'
import { useMaking, watchMaking } from './videoBoard'
import { clock, whole } from './videoProblems'
import { SmallStill } from './videoStill'
import './Videos.css'

const open = (project: string, video: string) => useApp.setState({ outreachPage: { project, tab: 'videos', video } })
const SHOWN = 24
/** The one looked at last, where the keyboard goes on in the list. */
let last = ''

/** The list, and again whenever something in it changes. */
function useVideos(project: string): { list?: VideoEntry[]; error: string | null; again(): void } {
  const [got, setGot] = useState<{ list?: VideoEntry[]; error: string | null }>({ error: null })
  const ask = () => { api.videos.list(project).then((list) => setGot({ list, error: null }), (e: Error) => setGot({ error: e.message })) }
  useEffect(() => {
    ask()
    return api.onEvent((e) => { if ((e.type === 'videos' && e.project === project) || (e.type === 'outreach' && e.state.project === project)) ask() })
  }, [project])
  return { ...got, again: ask }
}

export function VideosPage({ state, picked }: { state: OutreachState; picked?: string }) {
  useEffect(watchMaking, [])
  return picked ? <VideoEditor key={picked} state={state} id={picked} /> : <List state={state} />
}

function List({ state }: { state: OutreachState }) {
  const { project } = state
  const { list, error, again } = useVideos(project)
  const [all, setAll] = useState(false)
  const start = <button className="btn primary" onClick={() => open(project, 'new')}><Plus size={14} /> Make a video</button>
  if (!list) return <div className="center">{error ? <div className="out-blocked"><Problem text={error} /><button className="btn" onClick={again}>Try again</button></div> : <p className="muted">Loading…</p>}</div>
  return (
    <div className="modal-body">
      <div className="tab wide vid-page">
        <header className="vid-page-head">
          <div><h2>Videos</h2><p className="hint">Short devlogs with your pictures, text and music, made on this computer. A video only goes out in a draft, once you approve it or automatic mode allows it.</p></div>
          {list.length > 0 && start}
        </header>
        <StartTasks project={project} role="marketing" />
        {!list.length ? (
          <div className="out-blocked vid-empty">
            <Clapperboard size={28} aria-hidden />
            <h3>No videos yet</h3>
            <p>Have the Marketer make one, or put one together yourself. A few pictures and a line of text are enough.</p>
            {start}
          </div>
        ) : (
          <ul className="vid-cards">{(all ? list : list.slice(0, SHOWN)).map((e) => <Card key={e.id} project={project} e={e} draft={state.drafts.find((d) => d.id === e.draft)} />)}</ul>
        )}
        {!all && list.length > SHOWN && <button className="btn out-start" onClick={() => setAll(true)}>Show {list.length - SHOWN} more</button>}
      </div>
    </div>
  )
}

function Card({ project, e, draft }: { project: string; e: VideoEntry; draft?: Draft }) {
  const [s, setS] = useState<Storyboard>()
  const [sure, setSure] = useState(false)
  const { busy, error, run } = useRun()
  const making = useMaking((m) => (m.progress?.storyboard === e.id ? m.progress : null))
  const waits = useMaking((m) => m.asked[e.id] === 'busy')
  useEffect(() => { let on = true; api.videos.load(project, e.id).then((b) => on && setS(whole(b.storyboard)), () => {}); return () => { on = false } }, [e.updatedAt])
  const title = visible(e.title) || 'No title yet'
  const [tone, status] = making ? ['info', making.phase === 'writing' ? 'Almost done' : `Being made, ${Math.floor((making.frame / Math.max(1, making.frames)) * 100)} %`] : waits ? ['info', 'Waits for its turn']
    : !e.video ? ['muted', 'Not made yet'] : e.stale ? ['warn', 'Changed since it was made']
      : draft ? (draft.status === 'sent' ? ['ok', `Out on ${nameOf(draft.channel)}`] : ['ok', `In a draft for ${nameOf(draft.channel)}`]) : ['ok', 'Ready']
  return (
    <li className="vid-card">
      <button className="vid-card-open" data-home={e.id === last ? '' : undefined} onClick={() => { last = e.id; open(project, e.id) }} aria-label={`${title}. ${status}`}>
        <span className="vid-card-pic">{s && <SmallStill project={project} s={s} shown="thumbnail" size={480} />}<span className="out-media-size">{clock(e.seconds)}{e.shape === 'short' && ', upright'}</span></span>
        <b>{title}</b>
        <span className="hint">{e.scenes === 1 ? '1 scene' : `${e.scenes} scenes`}, by {e.by}, {ago(e.updatedAt)}</span>
      </button>
      <div className="vid-card-foot">
        {sure ? (
          <>
            <span>Remove it?{e.draft && ' Its draft stays.'}</span>
            <button className="btn small ghost" autoFocus onClick={() => setSure(false)}>Keep</button>
            <button className="btn small danger" disabled={busy} onClick={() => run(() => api.videos.remove(project, e.id)).then((ok) => ok || setSure(false))}>Remove</button>
          </>
        ) : (
          <>
            <span className={`pill ${tone}`}>{status}</span>
            <button className="icon-btn" aria-label={`Remove “${title}”`} title="Remove" disabled={!!making || waits} onClick={() => setSure(true)}><Trash2 size={14} /></button>
          </>
        )}
      </div>
      <Problem text={error} />
    </li>
  )
}

/** On a draft with a video that has a storyboard: the way to changing it. */
export function ChangeVideo({ project, d }: { project: string; d: Draft }) {
  const { list } = useVideos(project)
  const file = d.files.find((f) => f.role === 'video')
  const e = file && list?.find((x) => x.draft === d.id || x.video?.video === file.path)
  return e ? <button className="btn" onClick={() => open(project, e.id)}><Clapperboard size={14} /> Change the video</button> : null
}

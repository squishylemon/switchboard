// The board on a project's page: milestones with their progress, and issues with who has them. Claude
// keeps it; here the user says whether it does, whether it goes to GitHub, and looks at it. Titles and
// texts are only ever plain text: some of them are by strangers.
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { ChevronRight, CircleCheck, CircleDot, CircleSlash, CloudUpload, ExternalLink, GitBranch, Laptop, Lock, Milestone, Power, RefreshCw, Settings2 } from 'lucide-react'
import { ISSUE_KINDS, type BoardIssue, type BoardMilestone, type BoardMode, type BoardOffer, type BoardPerson, type BoardState } from '../../../shared/board'
import { fmtDate, fmtTime } from '../../../shared/format'
import { api } from '../api'
import { portrait } from '../office/people'
import { useApp } from '../state'
import { ago, Problem, useCalm, useRun } from './outreachParts'
import { visible } from './requests'
import './ProjectBoard.css'

const SHOWN = 12

/** A small portrait. The name is always next to it. */
function Head({ who }: { who: BoardPerson | null }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const c = ref.current
    if (!c || !who) return
    const img = portrait(who.look, 'plain')
    c.width = img.width
    c.height = img.height
    c.getContext('2d')!.drawImage(img, 0, 0)
  }, [who])
  return who ? <canvas ref={ref} className="pb-face" aria-hidden /> : <span className="pb-face none" aria-hidden />
}

export default function ProjectBoard({ project }: { project: string }) {
  const state = useApp((s) => s.boards[project])
  // A new connection, or an ended one, changes what the board can do.
  const link = useApp((s) => JSON.stringify(s.outreach[project]?.connections.filter((c) => c.channel === 'github').map((c) => [c.status, c.place, c.able]) ?? null))
  const [failed, setFailed] = useState<string | null>(null)
  useEffect(() => {
    let here = true
    api.board.state(project).then((b) => { if (here) { setFailed(null); useApp.setState((s) => ({ boards: { ...s.boards, [project]: b } })) } }, (e) => { if (here) setFailed((e as Error).message) })
    return () => { here = false }
  }, [project, link])
  if (failed || state?.blocked) return <section className="project-group pb" aria-label="Board"><h2 className="project-label">Board</h2><Problem text={failed ?? state!.blocked} /></section>
  return state ? <Shown key={project} state={state} /> : null
}

function Shown({ state }: { state: BoardState }) {
  const [setup, setSetup] = useState(false)
  const [closed, setClosed] = useState(false)
  const [all, setAll] = useState(false)
  const gear = useRef<HTMLButtonElement>(null)
  const id = useId()
  const { busy, error, run } = useRun()
  const open = state.issues.filter((i) => i.state === 'open')
  const list = closed ? state.issues.filter((i) => i.state === 'closed') : open
  const local = state.mode === 'github' ? open.filter((i) => i.place === 'here' && !i.taken).length : 0
  const milestones = state.milestones.filter((m) => closed || !m.closed)
  const none = !state.issues.length && !state.milestones.length
  const done = () => { setSetup(false); gear.current?.focus() }
  return (
    <section className="pb" aria-labelledby={`${id}-h`}>
      <div className="pb-head">
        <h2 id={`${id}-h`} className="project-label">Board {open.length > 0 && <span className="group-count">{open.length}</span>}</h2>
        <span className="pb-where">{state.mode === 'github' ? (state.github ? `On GitHub: ${state.github.repo}, ${state.github.private ? 'private' : 'public'}` : 'GitHub isn’t connected') : state.mode === 'here' ? 'Only on this computer' : 'Off'}</span>
        {!none && (
          <div className="seg pb-seg" role="group" aria-label="Which issues">
            <button aria-pressed={!closed} onClick={() => { setClosed(false); setAll(false) }}>Open</button>
            <button aria-pressed={closed} onClick={() => { setClosed(true); setAll(false) }}>Closed</button>
          </div>
        )}
        <button ref={gear} className="btn small" aria-expanded={setup} aria-controls={`${id}-s`} onClick={() => setSetup(!setup)}><Settings2 size={13} /> {state.mode === 'off' ? 'Turn on…' : 'Set up'}</button>
      </div>
      {state.notice && <p className="pb-note warn" role="status">{state.notice}</p>}
      <div id={`${id}-s`}>{setup && <Setup state={state} done={done} />}</div>
      {state.mode === 'github' && <Trouble state={state} />}
      <Problem text={error} />
      {local > 0 && (
        <div className="pb-note">
          <span>{local === 1 ? 'One open issue is' : `${local} open issues are`} only on this computer.</span>
          <button className="btn small" disabled={busy} onClick={() => void run(() => api.board.publish(state.project, 'all'))}><CloudUpload size={13} /> Send {local === 1 ? 'it' : 'them'} to GitHub</button>
        </div>
      )}
      {milestones.length > 0 && <ul className="pb-miles">{milestones.map((m) => <Mile key={m.id} m={m} />)}</ul>}
      {list.length > 0 ? (
        <ul className="pb-list">{(all ? list : list.slice(0, SHOWN)).map((i) => <Issue key={i.id} i={i} state={state} />)}</ul>
      ) : (
        <p className="empty-card">{none ? (state.mode === 'off' ? 'Claude can keep milestones and issues here: your testers file what they find, and each problem goes to somebody who can fix it.' : 'Nothing here yet. Issues appear once Claude or your team files one.') : closed ? 'No issue is closed yet.' : 'No open issues.'}</p>
      )}
      {!all && list.length > SHOWN && <button className="show-more" onClick={() => setAll(true)}>Show {list.length - SHOWN} more</button>}
    </section>
  )
}

function Trouble({ state }: { state: BoardState }) {
  const { busy, error, run } = useRun()
  const g = state.github
  const channels = () => useApp.getState().openOutreach(state.project, 'channels')
  if (!g) return <div className="pb-note warn"><span>This project isn’t connected with GitHub any more. Everything stays here until it is.</span><button className="btn small" onClick={channels}>Open Channels</button></div>
  if (g.status === 'ready') return null
  return (
    <div className="pb-note warn" role="status">
      <span>{g.text}{g.until && g.until > Date.now() ? ` It tries again at ${fmtTime(g.until)}.` : ''}</span>
      {g.status === 'noKey' || g.status === 'expired' ? <button className="btn small" onClick={channels}>Open Channels</button> : g.status !== 'stopped' && <button className="btn small" disabled={busy} onClick={() => void run(() => api.board.retry(state.project))}><RefreshCw size={13} /> Try again</button>}
      <Problem text={error} />
    </div>
  )
}

const MODES: { id: BoardMode; title: string; text: string; Icon: typeof Power }[] = [
  { id: 'off', title: 'Off', text: 'Claude doesn’t use the board. What’s on it stays.', Icon: Power },
  { id: 'here', title: 'Only here', text: 'Claude keeps milestones and issues on this computer. Nobody else sees them.', Icon: Laptop },
  { id: 'github', title: 'Also on GitHub', text: 'The same, and Claude keeps them in the project’s repository too, without asking.', Icon: GitBranch }
]

function Setup({ state, done }: { state: BoardState; done(): void }) {
  const id = useId()
  const [offer, setOffer] = useState<BoardOffer | null>(null)
  const { busy, error, run } = useRun()
  const ask = useRef<HTMLDivElement>(null)
  const calm = useCalm(offer?.stamp ?? '')
  useEffect(() => { if (offer) ask.current?.focus() }, [offer])
  const pick = (m: BoardMode) => {
    setOffer(null)
    if (m === state.mode) return
    void run(async () => (m === 'github' ? setOffer(await api.board.offer(state.project)) : api.board.mode(state.project, m)))
  }
  const now = offer ? 'github' : state.mode
  return (
    <div className="pb-setup">
      <div className="pb-modes" role="radiogroup" aria-label="Who the board is for">
        {MODES.map(({ id: m, title, text, Icon }) => {
          const no = m === 'github' && !state.github
          return (
            <label key={m} className={`radio-card ${now === m ? 'on' : ''}`}>
              <input type="radio" name={`${id}-m`} checked={now === m} disabled={busy || no} onChange={() => pick(m)} />
              <span><strong><Icon size={14} /> {title}</strong><span className="hint">{no ? 'Connect the project’s repository first.' : text}</span></span>
            </label>
          )
        })}
      </div>
      {!state.github && <button className="btn small pb-start" onClick={() => useApp.getState().openOutreach(state.project, 'channels')}>Connect GitHub under Channels</button>}
      <Problem text={error} />
      {offer && (
        <div className="pb-agree" ref={ask} tabIndex={-1} role="group" aria-labelledby={`${id}-a`} aria-describedby={`${id}-t`} onClickCapture={calm}>
          <h3 id={`${id}-a`}>{offer.private ? 'What you agree to' : 'This is public'}</h3>
          <p id={`${id}-t`}>{offer.text}</p>
          <div className="pb-actions">
            <button className="btn ghost" disabled={busy} onClick={() => setOffer(null)}>Cancel</button>
            <button className="btn primary" data-calm disabled={busy} onClick={() => void run(() => api.board.mode(state.project, 'github', offer.stamp)).then((ok) => (ok ? done() : setOffer(null)))}>I agree, use {offer.repo}</button>
          </div>
        </div>
      )}
      {state.mode === 'github' && !offer && (
        <div className="pb-owner">
          <button role="switch" className="switch" aria-checked={state.owner} aria-labelledby={`${id}-o`} aria-describedby={`${id}-p`} disabled={busy} onClick={() => void run(() => api.board.owner(state.project, !state.owner))} />
          <div><strong id={`${id}-o`}>Assign the issues to you as well</strong><p id={`${id}-p`} className="hint">GitHub only assigns real accounts, so your employees are on an issue with a label and a line in the text. With this, the repository’s owner is assigned to each one that somebody works on, and GitHub may send you a notice.</p></div>
        </div>
      )}
      {state.mode === 'github' && !offer && <Take project={state.project} />}
    </div>
  )
}

function Take({ project }: { project: string }) {
  const id = useId()
  const [n, setN] = useState('')
  const { busy, error, run, clear } = useRun()
  return (
    <form className="pb-take" onSubmit={(e) => { e.preventDefault(); if (/^#?\d+$/.test(n.trim())) void run(() => api.board.take(project, Number(n.trim().replace('#', '')))).then((ok) => { if (ok) setN('') }) }}>
      <label htmlFor={id}>Put an issue from GitHub on the board</label>
      <div><input id={id} className="input" inputMode="numeric" placeholder="Its number, like 12" value={n} disabled={busy} aria-invalid={!!error} onChange={(e) => { setN(e.target.value); clear() }} /><button className="btn" disabled={busy || !/^#?\d+$/.test(n.trim())}>Add it</button></div>
      <Problem text={error} />
    </form>
  )
}

function Mile({ m }: { m: BoardMilestone }) {
  const all = m.open + m.done
  const share = all ? Math.round((m.done / all) * 100) : 0
  return (
    <li className={m.closed ? 'pb-over' : ''}>
      <div className="pb-mile-top">
        <Milestone size={14} aria-hidden />
        {m.url ? <a href={m.url} target="_blank" rel="noreferrer">{visible(m.title)}</a> : <strong>{visible(m.title)}</strong>}
        <span className="hint">{m.closed ? 'closed' : m.due ? `due ${fmtDate(`${m.due}T12:00`, { year: true })}` : ''}</span>
        <span className="pb-count">{all ? `${m.done} of ${all} done` : 'no issues yet'}</span>
      </div>
      <div className="pb-bar" role="progressbar" aria-label={`Progress of ${m.title}`} aria-valuenow={share} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${share}%` }} /></div>
      {m.why && <p className="hint">{m.why}</p>}
    </li>
  )
}

const PLACE = { here: 'Only here', waits: 'On its way', sent: 'On GitHub', held: 'Stays here' }

function Issue({ i, state }: { i: BoardIssue; state: BoardState }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const { busy, error, run } = useRun()
  const mile = state.milestones.find((m) => m.id === i.milestone)
  const Icon = i.state === 'open' ? CircleDot : i.dropped ? CircleSlash : CircleCheck
  const stateName = i.state === 'open' ? 'Open' : i.dropped ? 'Closed, not done' : 'Done'
  return (
    <li className={`pb-issue ${i.state === 'closed' ? 'pb-over' : ''}`}>
      <div className="pb-row">
        <button className="pb-open" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
          <ChevronRight size={14} className={open ? 'turned' : ''} aria-hidden />
          <Head who={i.who} />
          <span className="pb-words">
            <span className="pb-title"><Icon size={14} className="pb-state" aria-label={stateName} role="img" /> {visible(i.title)}</span>
            <span className="pb-meta">
              <span>{i.who ? `${i.who.name}, ${i.who.role}` : 'Nobody has it yet'}</span>
              <span>{ISSUE_KINDS[i.kind].name}</span>
              {mile && <span>{visible(mile.title)}</span>}
              {i.labels.map((l) => <span key={l} className="pb-label">{visible(l)}</span>)}
            </span>
          </span>
        </button>
        {i.github ? (
          <a className="pb-link" href={i.github.url} target="_blank" rel="noreferrer" aria-label={`Issue ${i.github.number} on GitHub${i.place === 'waits' ? ', a change is on its way' : ''}`}>#{i.github.number} <ExternalLink size={12} aria-hidden /></a>
        ) : state.mode === 'github' || i.place === 'held' ? <span className={`pb-place ${i.place === 'held' ? 'pb-held' : ''}`}>{i.place === 'held' && <Lock size={12} aria-hidden />} {PLACE[i.place]}</span> : null}
      </div>
      <div id={id} className="pb-more" hidden={!open}>
        {open && (
          <>
            {i.why && <p className="pb-why">{i.why}</p>}
            {i.outside && <p className="hint">Written by {visible(i.by)} on GitHub. Claude and your team don’t get these words, only the issue’s number.</p>}
            {i.text && <p className="pb-text">{visible(i.text)}</p>}
            {i.fix && <p className="pb-fix"><strong>{i.state === 'closed' ? 'Done' : 'Latest'}{i.fix.by ? ` by ${i.fix.by}` : ''}:</strong> {visible(i.fix.note)}{(i.fix.commit || i.fix.pull) && <> {i.fix.url ? <a href={i.fix.url} target="_blank" rel="noreferrer">{i.fix.pull ? `Pull request ${i.fix.pull}` : `Commit ${i.fix.commit!.slice(0, 7)}`}</a> : i.fix.commit ? <code>{i.fix.commit.slice(0, 7)}</code> : `Pull request ${i.fix.pull}`}</>}</p>}
            <p className="hint">{i.id} · {i.outside ? 'taken from GitHub' : `filed by ${i.by}`} {ago(i.createdAt)}{i.closedAt ? ` · closed ${ago(i.closedAt)}` : ''}</p>
            <Problem text={error} />
            <div className="pb-actions start">
              <button className="btn small" disabled={busy} onClick={() => void run(() => api.board.set(state.project, i.id, i.state === 'open' ? 'closed' : 'open'))}>{i.state === 'open' ? 'Close it' : 'Open it again'}</button>
              {i.security && !i.github && <button className="btn small" disabled={busy} onClick={() => void run(() => api.board.notSecurity(state.project, i.id))}>It’s not a security problem</button>}
              {state.mode === 'github' && i.place === 'here' && !i.taken && <button className="btn small" disabled={busy} onClick={() => void run(() => api.board.publish(state.project, [i.id]))}><CloudUpload size={13} /> Send to GitHub</button>}
            </div>
          </>
        )}
      </div>
    </li>
  )
}

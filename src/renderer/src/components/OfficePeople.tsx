// The office's panels about people: what somebody is doing, thinking and has done, what you think of
// it, and hiring.
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  BUILDINGS, HIRE_FEE, ITEM, levelOf, MANAGER, moodOf, pieceName, PIECE_PRICE, PIECES, rollCandidate, ROLE, ROLES, TRAITS,
  type Candidate, type Feedback, type HairStyle, type Hat, type Job, type Live, type LookSpec, type OfficeState, type Outfit, type RoleId, type Thought, type Worker
} from '../../../shared/office'
import { EFFORT_LABEL, type Effort } from '../../../shared/types'
import { api } from '../api'
import { HAIR, HATS, PANTS, SKIN, TOPS } from '../office/people'
import type { OfficeSim } from '../office/sim'
import { amountText } from '../room/safe'
import { useApp } from '../state'
import { fmtDuration } from '../turns'
import { fmtRel } from '../util'
import { Markdown } from './Markdown'
import { Btn, CarPic, DeskCam, Face, Figure, Ico, levelColor, lookOf, Meter, Pick, Stepper, Sure, titleOf, useNow } from './OfficeUi'

export type PersonTab = 'now' | 'thoughts' | 'jobs' | 'about'

export const oops = (e: unknown): void => useApp.getState().showToast((e as Error).message)
export const ago = (t: number): string => (Date.now() - t < 60_000 ? 'just now' : /^\d/.test(fmtRel(t)) ? `${fmtRel(t)} ago` : fmtRel(t))
const clock = (t: number): string => new Date(t).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' })
const say = (v: number, list: [number, string][]): string => (list.find(([max]) => v < max) ?? list[list.length - 1])[1]
const nameOf = (id: string, s: OfficeState): string => (id === MANAGER ? 'Claude' : s.workers.find((w) => w.id === id)?.name ?? 'Somebody')

const STATUS: Record<Job['status'], string> = { running: 'Working on it', done: 'Done', failed: 'Failed', stopped: 'Stopped' }

/* ---------- Somebody ---------- */

interface PersonProps {
  id: string
  tab: PersonTab
  state: OfficeState
  live: Live
  doing: string
  sim: OfficeSim
  /** Room for pictures, in CSS pixels. */
  width: number
  onTab: (t: PersonTab) => void
  onJob: (id: string) => void
}

export function PersonPanel(p: PersonProps) {
  const { id, tab, state, onTab } = p
  const w = state.workers.find((x) => x.id === id)
  const boss = id === MANAGER
  const papers = boss ? state.manager.papers : w?.papers ?? 0
  const tabs: [PersonTab, string][] = [['now', 'Now'], ['thoughts', papers ? `Thoughts (${papers})` : 'Thoughts'], ['jobs', 'Jobs'], ...(boss ? [] : ([['about', 'About']] as [PersonTab, string][]))]
  return (
    <>
      <div className="o-id">
        <Face look={lookOf(id, state)} scale={1.5} />
        <div>
          <h2 className="o-text big">{nameOf(id, state)}</h2>
          <div>{boss ? 'Manager. Splits up what you ask for and hands out the jobs' : w && `${titleOf(id, state)}, level ${levelOf(w)}`}</div>
          {w && <div className="o-dim">{w.traits.map((t) => TRAITS[t]).join(', ')}</div>}
        </div>
      </div>
      <div className="o-tabs" role="tablist">
        {tabs.map(([t, label]) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => onTab(t)}>{label}</button>
        ))}
      </div>
      <div className="o-scroll" role="tabpanel">
        {tab === 'now' ? <Now {...p} w={w} /> : tab === 'thoughts' ? <Thoughts id={id} name={nameOf(id, state)} at={p.live.thoughtAt} papers={papers} /> : tab === 'jobs' ? <PersonJobs {...p} /> : w ? <About w={w} state={state} working={p.live.working} /> : null}
      </div>
    </>
  )
}

function Now({ id, state, live, doing, sim, width, onJob, w }: PersonProps & { w: Worker | undefined }) {
  const now = useNow(1000)
  const name = nameOf(id, state)
  const job = state.jobs.find((j) => j.id === live.jobId)
  const last = w ? state.jobs.findLast((j) => j.worker === id) : undefined
  const about = live.working ? job : last
  const mood = w && moodOf(w, state, now)
  return (
    <>
      <DeskCam sim={sim} id={id} width={width} label={`${name}’s desk`} />
      <section className="o-now">
        <h3 className="o-text">{live.asking ? 'Waits for your answer' : live.working ? live.label || 'Working' : doing || 'Taking a break'}</h3>
        {live.working ? (
          <p>
            {job ? <button className="o-link" onClick={() => onJob(job.id)}>{job.title}</button> : live.job || (id === MANAGER ? 'Your message' : '')}
            <span className="o-dim"> for {fmtDuration(now - live.since)}{live.tokens ? `, ${amountText(live.tokens)} tokens` : ''}</span>
          </p>
        ) : last ? (
          <p>
            Last job: <button className="o-link" onClick={() => onJob(last.id)}>{last.title}</button>
            <span className="o-dim"> ({STATUS[last.status].toLowerCase()} {ago(last.endedAt ?? last.startedAt)})</span>
          </p>
        ) : (
          <p className="o-dim">{id === MANAGER ? 'Write below, and Claude hands out the jobs.' : 'Hasn’t had a job yet. Claude hands them out by main skill when you ask for something.'}</p>
        )}
        {live.thought && live.working && <blockquote className="o-thought">{live.thought.replace(/[*_`#]/g, '')}</blockquote>}
        {live.working && live.context !== null && (
          <Meter label="Memory" value={live.context * 100} color={levelColor(live.context * 100, 'bad')} title="How much of their context window this job has filled">{Math.round(live.context * 100)}% full</Meter>
        )}
      </section>
      <GiveFeedback key={id} id={id} name={name} job={about} working={live.working} free={!live.working} sim={sim} notes={w?.feedback ?? state.manager.feedback} />
      {w && mood && (
        <section>
          <h3 className="o-text">How {name} feels</h3>
          <Meter label="Hunger" value={w.hunger} color={levelColor(w.hunger, 'bad')}>{say(w.hunger, [[25, 'Full'], [50, 'Fine'], [75, 'Peckish'], [101, 'Starving']])}</Meter>
          <Meter label="Thirst" value={w.thirst} color={levelColor(w.thirst, 'bad')}>{say(w.thirst, [[25, 'Fine'], [55, 'Could drink'], [80, 'Thirsty'], [101, 'Parched']])}</Meter>
          <Meter label="Overwork" value={100 - w.energy} color={levelColor(100 - w.energy, 'bad')}>{say(100 - w.energy, [[25, 'Fresh'], [50, 'Fine'], [75, 'Tired'], [101, 'Overworked']])}</Meter>
          <Meter label="Fun" value={w.fun} color={levelColor(w.fun, 'good')}>{say(w.fun, [[25, 'Bored'], [50, 'So-so'], [75, 'Good'], [101, 'Great']])}</Meter>
          <Meter label="Mood" value={mood.mood} color={levelColor(mood.mood, 'good')}>{say(mood.mood, [[25, 'Miserable'], [45, 'Grumpy'], [65, 'Okay'], [85, 'Happy'], [101, 'Thrilled']])}</Meter>
          {mood.why.length > 0 && <p className="o-dim">{mood.why.join(', ')}</p>}
        </section>
      )}
    </>
  )
}

const REACHED = (f: Feedback, name: string): string =>
  ({ waiting: `${name} hears it at the next step`, now: `${name} has heard it`, redo: `Sent back to ${name}`, next: `${name} gets it with the next job` })[f.reached]

/** `working`: on this very job. `free`: on none at all, so it can be picked up again. */
function GiveFeedback({ id, name, job, working, free, sim, notes }: { id: string; name: string; job: Job | undefined; working: boolean; free: boolean; sim: OfficeSim; notes: Feedback[] }) {
  const [text, setText] = useState('')
  const [empty, setEmpty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [redo, setRedo] = useState(true)
  const field = useRef<HTMLTextAreaElement>(null)
  const known = useApp((s) => !!job && s.sessions.some((x) => x.id === job.sessionId))
  const canRedo = free && !!job?.agentId && known
  const give = async (kind: Feedback['kind']) => {
    const words = text.trim()
    if (kind === 'criticism' && !words) {
      setEmpty(true)
      field.current?.focus()
      return
    }
    setBusy(true)
    try {
      const again = kind === 'criticism' && canRedo && redo
      await api.office.feedback(id, kind, words, working ? null : job?.id ?? null, again)
      sim.cheer(id, kind)
      setText('')
      if (again) {
        const s = useApp.getState()
        const status = s.runtimes[job!.sessionId]?.status
        await s.send(`About “${job!.title}” by ${name}: ${words}\n\nSend this back to ${name} to fix now.`, [], { sessionId: job!.sessionId, interject: status === 'running' || status === 'waiting', office: true }).catch(() => {})
      }
    } catch (e) {
      oops(e)
    } finally {
      setBusy(false)
    }
  }
  const recent = notes.slice(-3).reverse()
  return (
    <section>
      <h3 className="o-text">What do you think?</h3>
      <textarea
        ref={field}
        className="o-field"
        rows={2}
        value={text}
        aria-label={`Tell ${name}`}
        placeholder={job ? `Tell ${name} about “${job.title}”` : `Tell ${name} something`}
        onChange={(e) => { setText(e.target.value); setEmpty(false) }}
      />
      {empty && <p className="o-bad" role="alert">Say what should be better, so {name} knows how to improve.</p>}
      <div className="o-row">
        <Btn look="go" icon="thumb" disabled={busy} title="You’re on the right track: carry on like this" onClick={() => give('applause')}>Applaud</Btn>
        <Btn look="bad" icon="storm" disabled={busy} title="This has to change" onClick={() => give('criticism')}>Criticise</Btn>
      </div>
      {canRedo && (
        <label className="o-check">
          <input type="checkbox" checked={redo} onChange={(e) => setRedo(e.target.checked)} /> When I criticise, have {name} fix it right away
        </label>
      )}
      {recent.length > 0 ? (
        <ul className="o-notes">
          {recent.map((f) => <Note key={f.id} f={f} name={name} />)}
        </ul>
      ) : (
        <p className="o-dim">{name} remembers what you say, and works that way from then on.</p>
      )}
    </section>
  )
}

function Note({ f, name, onForget }: { f: Feedback; name: string; onForget?: () => void }) {
  return (
    <li className={f.kind}>
      <Ico name={f.kind === 'applause' ? 'thumb' : 'storm'} scale={0.75} />
      <div>
        <div>{f.text ? `“${f.text}”` : 'On the right track'}</div>
        <div className="o-dim">{[f.job, ago(f.at), REACHED(f, name)].filter(Boolean).join(', ')}</div>
      </div>
      {onForget && <Btn icon="close" aria-label="Take it back" title={`Take it back: ${name} won’t be told again`} onClick={onForget} />}
    </li>
  )
}

/* ---------- Their papers ---------- */

const SHOW = 25

/** Everything somebody thought, by job, with what they did next. */
function Thoughts({ id, name, at, papers }: { id: string; name: string; at: number; papers: number }) {
  const [list, setList] = useState<Thought[] | null>(null)
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const [more, setMore] = useState<Record<string, number>>({})
  useEffect(() => {
    let on = true
    const t = setTimeout(() => api.office.thoughts(id).then((l) => on && setList(l)).catch(oops), list ? 400 : 0)
    return () => { on = false; clearTimeout(t) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, at])
  // Newest first, like the pile on the desk
  const groups = useMemo(() => {
    const out: { key: string; job: string; list: Thought[] }[] = []
    for (const t of [...(list ?? [])].reverse()) {
      const g = out.find((x) => x.key === t.jobId)
      if (g) g.list.push(t)
      else out.push({ key: t.jobId, job: t.job, list: [t] })
    }
    return out
  }, [list])
  if (!list) return <p className="o-dim">Picking up the papers…</p>
  if (!list.length) return <p className="o-dim">Nothing written down yet. While {name} thinks, the papers pile up here.</p>
  return (
    <>
      <div className="o-row spread">
        <span className="o-dim">{list.length === 1 ? 'One thought' : `${list.length} thoughts, newest first`}</span>
        {papers > 0 && <Btn icon="papers" title="Clears the desk. They stay in this report" onClick={() => api.office.papers(id).catch(oops)}>Tidy the pile</Btn>}
      </div>
      {groups.map((g, i) => {
        const on = open[g.key] ?? i === 0
        const n = more[g.key] ?? SHOW
        return (
          <section key={g.key} className="o-pile">
            <button className="o-pile-head" aria-expanded={on} onClick={() => setOpen({ ...open, [g.key]: !on })}>
              <Ico name={on ? 'minus' : 'plus'} />
              <span className="o-text">{g.job}</span>
              <span className="o-dim">{g.list.length}, {ago(g.list[0].at)}</span>
            </button>
            {on && g.list.slice(0, n).map((t, k) => (
              <article key={`${t.at} ${k}`} className="o-paper">
                <time>{clock(t.at)}</time>
                <Markdown text={t.text} />
                {t.then && <p className="o-then"><Ico name="right" /> {t.then}</p>}
              </article>
            ))}
            {on && g.list.length > n && <Btn onClick={() => setMore({ ...more, [g.key]: n + SHOW })}>Show {Math.min(SHOW, g.list.length - n)} older</Btn>}
          </section>
        )
      })}
    </>
  )
}

/* ---------- Jobs ---------- */

function PersonJobs({ id, state, onJob }: PersonProps) {
  const running = useApp((s) => s.runtimes)
  if (id === MANAGER) {
    const busy = Object.values(running).filter((r) => ['starting', 'running', 'waiting'].includes(r.status))
    return (
      <>
        <p>{busy.length ? `Looking after ${busy.length} ${busy.length === 1 ? 'conversation' : 'conversations'} right now.` : 'Nothing on the desk right now.'}</p>
        <p className="o-dim">{amountText(state.manager.tokens)} tokens and {state.manager.jobs} {state.manager.jobs === 1 ? 'message' : 'messages'} so far. The jobs Claude handed out are on the job board.</p>
        <JobList jobs={state.jobs} state={state} onJob={onJob} />
      </>
    )
  }
  return <JobList jobs={state.jobs.filter((j) => j.worker === id)} state={state} onJob={onJob} />
}

export function JobList({ jobs, state, onJob }: { jobs: Job[]; state: OfficeState; onJob: (id: string) => void }) {
  if (!jobs.length) return <p className="o-dim">No jobs yet.</p>
  return (
    <ul className="o-jobs">
      {[...jobs].reverse().slice(0, 80).map((j) => (
        <li key={j.id}>
          <button onClick={() => onJob(j.id)}>
            <Face look={lookOf(j.worker, state)} />
            <span className="o-job">
              <b>{j.title}</b>
              <span className="o-dim">{j.who}, {j.status === 'running' ? `for ${fmtDuration(Date.now() - j.startedAt)}` : ago(j.endedAt ?? j.startedAt)}, {amountText(j.tokens)} tokens</span>
            </span>
            <span className={`o-stamp ${j.status}`}>{j.verdict === 'applause' ? 'Applauded' : STATUS[j.status]}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

/** One job from start to finish. */
export function JobPanel({ id, state, live, sim, onPerson }: { id: string; state: OfficeState; live: Record<string, Live>; sim: OfficeSim; onPerson: (id: string) => void }) {
  const short = state.jobs.find((j) => j.id === id)
  const [full, setFull] = useState<Job | null>(null)
  useEffect(() => {
    api.office.job(id).then(setFull).catch(oops)
  }, [id, short?.status])
  const known = useApp((s) => !!short && s.sessions.some((x) => x.id === short.sessionId))
  const j = short && { ...full, ...short, brief: full?.brief ?? '', report: full?.report ?? short.report }
  if (!j) return <p className="o-dim o-scroll">This job isn’t in the books any more.</p>
  const w = state.workers.find((x) => x.id === j.worker)
  const l = live[j.worker]
  const working = !!l?.working && l.jobId === j.id
  return (
    <div className="o-scroll">
      <h2 className="o-text big">{j.title}</h2>
      <p>
        {w ? <button className="o-link" onClick={() => onPerson(j.worker)}>{j.who}</button> : j.who}, <span className={`o-stamp ${j.status}`}>{STATUS[j.status]}</span>
      </p>
      <dl className="o-facts">
        <dt>Started</dt><dd>{new Date(j.startedAt).toLocaleString(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' })}{j.rounds > 1 ? `, picked up ${j.rounds} times` : ''}</dd>
        <dt>{j.endedAt ? 'Took' : 'At it for'}</dt><dd>{fmtDuration((j.endedAt ?? Date.now()) - j.startedAt)}</dd>
        <dt>Wages</dt><dd>{amountText(j.tokens)} tokens</dd>
        <dt>Steps</dt><dd>{j.tools}{j.errors ? `, ${j.errors} went wrong` : ''}</dd>
      </dl>
      {known && <Btn icon="chat" onClick={() => { useApp.getState().setView('chat'); void useApp.getState().openSession(j.sessionId) }}>Open the conversation</Btn>}
      {j.files.length > 0 && (
        <section>
          <h3 className="o-text">Files</h3>
          <ul className="o-files">
            {j.files.map((f) => (
              <li key={f.path} title={f.path}>
                <span>{f.path.split(/[\\/]/).pop()}</span>
                <span className="add">+{f.added}</span>
                <span className="del">−{f.removed}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {j.report && (
        <section>
          <h3 className="o-text">Report</h3>
          <div className="o-paper"><Markdown text={j.report} /></div>
        </section>
      )}
      {j.brief && (
        <details className="o-details">
          <summary className="o-text">What {j.who} was asked to do</summary>
          <div className="o-paper"><Markdown text={j.brief} /></div>
        </details>
      )}
      {w && <GiveFeedback key={id} id={w.id} name={w.name} job={short} working={working} free={!l?.working} sim={sim} notes={w.feedback.filter((f) => f.jobId === j.id)} />}
    </div>
  )
}

/* ---------- Their contract ---------- */

function ModelAndEffort({ model, effort, onChange }: { model: string; effort: Effort; onChange: (p: { model?: string; effort?: Effort }) => void }) {
  const models = useApp((s) => s.models)
  const m = models.find((x) => x.value === model)
  const efforts = (m?.efforts?.length ? m.efforts : ['low', 'medium', 'high', 'xhigh', 'max']) as Effort[]
  return (
    <>
      <label className="o-label">
        Model
        <Pick value={model} onChange={(e) => onChange({ model: e.target.value })}>
          <option value="">Same as the message box</option>
          {models.filter((x) => x.value !== 'default').map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
          {model && !m && <option value={model}>{model}</option>}
        </Pick>
      </label>
      <label className="o-label">
        Effort
        <Pick value={effort} onChange={(e) => onChange({ effort: e.target.value as Effort })}>
          <option value="default">Same as the message box</option>
          {efforts.map((x) => <option key={x} value={x}>{EFFORT_LABEL[x]}</option>)}
        </Pick>
      </label>
    </>
  )
}

function About({ w, state, working }: { w: Worker; state: OfficeState; working: boolean }) {
  const [name, setName] = useState(w.name)
  const [looks, setLooks] = useState(false)
  useEffect(() => setName(w.name), [w.name])
  const change = (patch: Parameters<typeof api.office.worker>[1]) => api.office.worker(w.id, patch).catch(oops)
  const next = PIECES.find((p) => !w.bought.includes(p))
  const have = PIECES.filter((p) => w.bought.includes(p) && !(p === 'plant' && w.wish.plant === 'none') && !(p === 'lamp' && w.wish.lamp === 'none') && !(p === 'strip' && !w.wish.strip))
  const facts: [string, string][] = [
    ['Jobs', `${w.jobs} done${w.failed ? `, ${w.failed} failed` : ''}`],
    ['Files', `${w.files} changed, +${w.added.toLocaleString()} −${w.removed.toLocaleString()} lines`],
    ['Steps', `${w.tools.toLocaleString()}${w.errors ? `, ${w.errors} went wrong` : ''}`],
    ['Thoughts', w.thoughts.toLocaleString()],
    ['At work', w.workMs ? fmtDuration(w.workMs) : 'not yet'],
    ['Used', `${amountText(w.tokens)} tokens`],
    ['Paid', `${amountText(w.paid)} tokens${w.owed ? `, ${amountText(w.owed)} to come` : ''}`],
    ['Hired', new Date(w.hiredAt).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })]
  ]
  return (
    <>
      <section>
        <h3 className="o-text">Contract</h3>
        <label className="o-label">
          Name
          <input className="o-field" value={name} maxLength={16} onChange={(e) => setName(e.target.value)} onBlur={() => { if (name.trim() && name.trim() !== w.name) void change({ name }); else setName(w.name) }} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
        </label>
        <label className="o-label">
          Main skill
          <Pick value={w.role} onChange={(e) => change({ role: e.target.value as RoleId })}>
            {ROLES.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}
          </Pick>
        </label>
        <p className="o-dim">Gets the jobs about {ROLE[w.role].skill}.</p>
        <ModelAndEffort model={w.model} effort={w.effort} onChange={(p) => change({ ...p, ...(p.model !== undefined ? { effort: 'default' as Effort } : {}) })} />
        <p className="o-dim">Changes count from the next job on.</p>
      </section>
      <section>
        <h3 className="o-text">The desk</h3>
        <p>
          {w.ownDesign ? `${w.name} designed this desk` : `${w.name} picked this desk`} and pays for it from their wages
          {have.length ? `. So far: ${have.map((p) => pieceName(p, w.wish)).join(', ')}.` : '.'}
        </p>
        {next && (
          <Meter label="Saving up" value={(w.savings / PIECE_PRICE[next]) * 100} color="#e0a83c">{amountText(w.savings)} of {amountText(PIECE_PRICE[next])}</Meter>
        )}
        {next && <p className="o-dim">Next: {pieceName(next, w.wish)}.</p>}
      </section>
      <section>
        <h3 className="o-text">So far</h3>
        <dl className="o-facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      </section>
      <section>
        <h3 className="o-text">What {w.name} knows from you</h3>
        {w.feedback.length ? (
          <ul className="o-notes">{[...w.feedback].reverse().map((f) => <Note key={f.id} f={f} name={w.name} onForget={() => api.office.forget(w.id, f.id).catch(oops)} />)}</ul>
        ) : (
          <p className="o-dim">Nothing yet. Applaud or criticise what they do.</p>
        )}
      </section>
      <section>
        <h3 className="o-text">Looks</h3>
        <div className="o-row">
          <Figure look={w.look} box={[60, 84]} />
          <CarPic car={w.car} box={[120, 70]} />
          <Btn onClick={() => setLooks(!looks)} aria-expanded={looks}>{looks ? 'Done' : 'Change'}</Btn>
        </div>
        {looks && <LookEditor look={w.look} onChange={(look) => change({ look })} />}
      </section>
      <Sure ask={`Let ${w.name} go? Their papers and what you taught them go too.`} yes={`Let ${w.name} go`} onYes={() => api.office.letGo(w.id).catch(oops)} disabled={working}>
        {(ask) => <Btn look="bad" disabled={working} title={working ? `${w.name} is in the middle of a job` : undefined} onClick={ask}>Let {w.name} go…</Btn>}
      </Sure>
      {state.workers.length === 1 && <p className="o-dim">{w.name} is the only one here. Without a team, Claude does the work alone.</p>}
    </>
  )
}

const STYLES: [HairStyle, string][] = [['short', 'Short'], ['long', 'Long'], ['bun', 'Bun'], ['curly', 'Curly'], ['spiky', 'Spiky'], ['bald', 'None'], ['ponytail', 'Ponytail'], ['bob', 'Bob']]
const OUTFITS: [Outfit, string][] = [['overalls', 'Overalls'], ['tee', 'T-shirt'], ['hoodie', 'Hoodie'], ['blazer', 'Blazer'], ['dress', 'Dress'], ['stripes', 'Stripes']]
const HAT: [Hat, string][] = [['none', 'None'], ['straw', 'Straw hat'], ['cap', 'Cap'], ['beanie', 'Beanie'], ['beret', 'Beret']]

/** Hair, clothes and so on, one step at a time. */
export function LookEditor({ look, onChange }: { look: LookSpec; onChange: (l: LookSpec) => void }) {
  const cycle = (n: number, by: number, of: number) => (n + by + of) % of
  const list = <T extends string>(label: string, key: keyof LookSpec, all: [T, string][]) => {
    const i = Math.max(0, all.findIndex(([v]) => v === look[key]))
    return <Stepper key={key} label={label} value={all[i][1]} onStep={(by) => onChange({ ...look, [key]: all[cycle(i, by, all.length)][0] })} />
  }
  const color = (label: string, key: 'hair' | 'skin' | 'top' | 'pants' | 'hatColor', all: string[]) => (
    <Stepper key={key} label={label} value={<span className="o-color" style={{ background: all[look[key] % all.length].split(' ')[0] }} aria-label={`${(look[key] % all.length) + 1} of ${all.length}`} />} onStep={(by) => onChange({ ...look, [key]: cycle(look[key], by, all.length) })} />
  )
  return (
    <div className="o-looks">
      {color('Skin', 'skin', SKIN)}
      {list('Hair', 'style', STYLES)}
      {look.style !== 'bald' && color('Hair colour', 'hair', HAIR)}
      {list('Clothes', 'outfit', OUTFITS)}
      {color('Top', 'top', TOPS)}
      {color('Trousers', 'pants', PANTS)}
      {list('Hat', 'hat', HAT)}
      {look.hat !== 'none' && color('Hat colour', 'hatColor', HATS)}
      <Stepper label="Glasses" value={look.glasses ? 'Yes' : 'No'} onStep={() => onChange({ ...look, glasses: !look.glasses })} />
      <Stepper label="Beard" value={look.beard ? 'Yes' : 'No'} onStep={() => onChange({ ...look, beard: !look.beard })} />
    </div>
  )
}

/* ---------- Hiring ---------- */

export function HirePanel({ state, onHired, onShop }: { state: OfficeState; onHired: (id: string) => void; onShop: () => void }) {
  const missing = ROLES.find((r) => !state.workers.some((w) => w.role === r.id))?.id ?? 'programmer'
  const [role, setRole] = useState<RoleId>(missing)
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e9))
  const [which, setWhich] = useState(0)
  const [name, setName] = useState<string | null>(null)
  const [terms, setTerms] = useState<{ model: string; effort: Effort }>({ model: '', effort: 'default' })
  const [busy, setBusy] = useState(false)
  const names = state.workers.map((w) => w.name).join()
  const candidates = useMemo<Candidate[]>(() => {
    const out: Candidate[] = []
    for (let i = 0; i < 3; i++) out.push(rollCandidate(seed + i * 7919 + ROLES.findIndex((r) => r.id === role) * 104729, role, [...names.split(','), ...out.map((c) => c.name)]))
    return out
  }, [seed, role, names])
  const c = candidates[which]
  const b = BUILDINGS[state.tier]
  const full = state.workers.length >= b.staff
  const desk = state.items.some((i) => i.item === 'desk' && !i.worker)
  const price = HIRE_FEE + (desk ? 0 : ITEM.desk.price)
  const hire = async () => {
    setBusy(true)
    try {
      const id = await api.office.hire({ ...c, name: name?.trim() || c.name }, terms)
      setSeed(Math.floor(Math.random() * 1e9))
      setName(null)
      onHired(id)
    } catch (e) {
      oops(e)
    } finally {
      setBusy(false)
    }
  }
  if (full) {
    return (
      <div className="o-scroll">
        <p>The {b.name.toLowerCase()} is full: it has room for {b.staff} people. Move to a bigger building to hire more.</p>
        <Btn icon="home" onClick={onShop}>Look at bigger buildings</Btn>
      </div>
    )
  }
  return (
    <div className="o-scroll">
      <section>
        <h3 className="o-text">Main skill</h3>
        <div className="o-roles">
          {ROLES.map((r) => (
            <button key={r.id} aria-pressed={r.id === role} onClick={() => { setRole(r.id); setWhich(0); setName(null) }}>
              {r.title}
              {state.workers.some((w) => w.role === r.id) && <Ico name="check" scale={0.75} />}
            </button>
          ))}
        </div>
        <p className="o-dim">Gets every job about {ROLE[role].skill}.</p>
      </section>
      <section>
        <div className="o-row spread">
          <h3 className="o-text">Who applied</h3>
          <Btn icon="dice" onClick={() => { setSeed(Math.floor(Math.random() * 1e9)); setWhich(0); setName(null) }}>Others</Btn>
        </div>
        <div className="o-people">
          {candidates.map((x, i) => (
            <button key={x.seed} aria-pressed={i === which} onClick={() => { setWhich(i); setName(null) }}>
              <Figure look={x.look} box={[60, 84]} />
              <b className="o-text">{x.name}</b>
              <span className="o-dim">{x.traits.map((t) => TRAITS[t]).join(', ')}</span>
            </button>
          ))}
        </div>
      </section>
      <section>
        <label className="o-label">
          Name
          <input className="o-field" value={name ?? c.name} maxLength={16} onChange={(e) => setName(e.target.value)} />
        </label>
        <ModelAndEffort {...terms} onChange={(p) => setTerms({ ...terms, ...p, ...(p.model !== undefined ? { effort: 'default' as Effort } : {}) })} />
      </section>
      <div className="o-foot">
        <Btn look="go" icon="hire" disabled={busy || state.funds < price} onClick={hire}>Hire for {amountText(price)}</Btn>
        {state.funds < price ? <span className="o-bad">There’s only {amountText(state.funds)} in the safe.</span> : <span className="o-dim">{desk ? 'A desk is free.' : 'With a new desk.'} Wages are the tokens they use.</span>}
      </div>
    </div>
  )
}

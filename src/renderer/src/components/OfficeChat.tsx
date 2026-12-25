// Hallway: the team's chat on the player's own computer. What people write to Claude comes from the
// studio's record; a question from Claude is the real one, answered the way its card in the chat is.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { MANAGER, YOU, type OfficeState } from '../../../shared/office'
import type { PermissionRequest, TranscriptItem } from '../../../shared/types'
import { colorOf, nameIn, wordsOf } from '../office/backstage'
import { drawPiece } from '../office/desk'
import { useApp } from '../state'
import { Markdown } from './Markdown'
import { answering } from './answering'
import type { ExtraProps } from './officePanels'
import { headline, isQuestion, QuestionAnswer } from './PermissionCard'
import { Face, lookOf, Pic, useNow, wallOf } from './OfficeUi'
import '../office/screens.css'

const ALL = 'all'
const NONE: never[] = []
const LONG = 600

/** When each conversation was last looked at. What came before the app started isn't new. */
const read = new Map<string, number>()
const STARTED = Date.now()

const time = (at: number): string => new Date(at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
const day = (at: number): string => {
  const d = new Date(at)
  return d.toDateString() === new Date().toDateString() ? 'Today' : d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })
}

interface Line { id: string; at: number; from: string; name: string; body: ReactNode }

/** The words of a conversation with Claude: what was typed, and what came back. */
function spoken(items: TranscriptItem[], name: string): Line[] {
  const out: Line[] = []
  for (let i = items.length - 1; i >= 0 && out.length < 30; i--) {
    const it = items[i]
    if (it.role === 'notice') continue
    const text = it.blocks.flatMap((b) => (b.kind === 'text' ? [b.text.trim()] : b.kind === 'image' ? ['(a picture)'] : b.kind === 'file' ? [`(${b.name})`] : [])).filter(Boolean).join('\n\n')
    if (text) out.push({ id: `${it.id} ${i}`, at: it.ts, from: it.role === 'user' ? YOU : MANAGER, name: it.role === 'user' ? 'You' : name, body: <Long text={text} rich={it.role !== 'user'} /> })
  }
  return out.reverse()
}

function Long({ text, rich }: { text: string; rich: boolean }) {
  const [all, setAll] = useState(false)
  const cut = text.length > LONG && !all
  const shown = cut ? text.slice(0, LONG).replace(/\s+\S*$/, '') + ' …' : text
  return (
    <>
      {rich ? <Markdown text={shown} /> : <p>{shown}</p>}
      {text.length > LONG && <button className="hw-link" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show less' : 'Show all of it'}</button>}
    </>
  )
}

/** Everything that waits for the player in this studio's conversations. */
function useWaiting(state: OfficeState): PermissionRequest[] {
  const runtimes = useApp((s) => s.runtimes)
  const activeId = useApp((s) => s.activeId)
  return useMemo(() => Object.values(runtimes).filter((r) => r.sessionId === activeId || state.sessions.includes(r.sessionId)).flatMap((r) => r.pending), [runtimes, activeId, state.sessions])
}

export function ChatPanel({ panel, state, live, sim, onPerson }: Pick<ExtraProps<'teams'>, 'panel' | 'state' | 'live' | 'sim' | 'onPerson'>) {
  useNow(30_000)
  const waiting = useWaiting(state)
  const activeId = useApp((s) => s.activeId)
  const items = useApp((s) => (s.activeId ? s.transcripts[s.activeId] : undefined)) ?? NONE
  /** Whose question it is: a worker's when their job asked it. */
  const asker = (q: PermissionRequest): string => {
    const id = q.agent && state.jobs.findLast((j) => j.agentId === q.agent)?.worker
    return id && state.workers.some((w) => w.id === id) ? id : MANAGER
  }
  const first = waiting.find((q) => q.requestId === panel.id) ?? waiting.find(isQuestion)
  const [picked, setPicked] = useState<string>(first ? asker(first) : MANAGER)
  const conv = picked === MANAGER || picked === ALL || state.workers.some((w) => w.id === picked) ? picked : MANAGER

  // Reading it is seeing it.
  const key = (c: string) => `${state.id} ${c}`
  useEffect(() => { read.set(key(conv), Date.now()) }, [conv, state.chat])
  const fresh = (c: string): number => {
    if (c === conv) return 0
    const since = read.get(key(c)) ?? STARTED
    const asked = waiting.filter((q) => asker(q) === c && isQuestion(q)).length
    return asked + (c === MANAGER ? 0 : state.chat.filter((m) => m.at > since && (c === ALL || m.from === c)).length)
  }

  const team = useMemo(() => state.chat.filter((m) => conv === ALL || m.from === conv).map((m): Line => ({ id: m.id, at: m.at, from: m.from, name: nameIn(state, m.from), body: <p>{wordsOf(m)}</p> })), [state.chat, state.workers, conv])
  const talk = useMemo(() => (conv === MANAGER ? spoken(items, 'Claude') : NONE), [items, conv])
  const lines = conv === MANAGER ? talk : team
  const asked = waiting.filter((q) => asker(q) === conv)

  const title = conv === MANAGER ? 'Claude' : conv === ALL ? 'Everyone' : nameIn(state, conv)
  const about = conv === MANAGER ? 'Your conversation with Claude' : conv === ALL ? 'What the team writes to Claude' : `What ${title} writes to Claude`
  const ws = sim.workspace(YOU)
  const [wall] = wallOf(state.wall)
  return (
    <div className="hw-desk" style={{ background: `linear-gradient(${wall} calc(100% - 46px), #3a1c14 0 calc(100% - 44px), ${ws.desk.color} 0)` }}>
      <div className="hw-monitor">
        <div className="hw">
          <div className="hw-bar"><b>Hallway</b><span>{state.name}</span></div>
          <div className="hw-body">
          <nav className="hw-list" aria-label="Conversations">
            <Entry id={MANAGER} name="Claude" note={waiting.some(isQuestion) ? 'Has a question for you' : live[MANAGER]?.working ? live[MANAGER].label || 'Working' : 'Manager'} on={conv === MANAGER} fresh={fresh(MANAGER)} onPick={setPicked} face={<Face look={lookOf(MANAGER, state)} />} />
            <Entry id={ALL} name="Everyone" note={state.workers.length === 1 ? '1 person' : `${state.workers.length} people`} on={conv === ALL} fresh={fresh(ALL)} onPick={setPicked} face={<span className="hw-all" aria-hidden>#</span>} />
            {state.workers.map((w) => (
              <Entry key={w.id} id={w.id} name={w.name} note={live[w.id]?.working ? live[w.id].label || 'Working' : 'Not working'} on={conv === w.id} fresh={fresh(w.id)} onPick={setPicked} face={<Face look={w.look} />} />
            ))}
          </nav>
          <section className="hw-talk" aria-label={title}>
            <header><b>{title}</b><span>{about}</span></header>
            <Messages key={conv} state={state} lines={lines} asked={asked} empty={conv === MANAGER ? 'You haven’t talked with Claude here yet.' : conv === ALL ? 'Nobody has written anything yet. Messages come when somebody starts a job, gets stuck or finishes.' : `${title} hasn’t written anything yet.`} />
            {conv === MANAGER ? asked.some(isQuestion) ? <p className="hw-foot">Claude waits for your answer. <button className="hw-link" onClick={() => document.querySelector('.hw-ask')?.scrollIntoView({ block: 'start' })}>Go to the question</button></p> : <Write sessionId={activeId} /> : (
              <p className="hw-foot">You’re reading along: this goes to Claude. {conv === ALL ? 'To say something to somebody, open their panel in the office.' : <button className="hw-link" onClick={() => onPerson(conv)}>Open {title}’s panel to say something</button>}</p>
            )}
          </section>
          </div>
        </div>
      </div>
      <div className="hw-stand" aria-hidden />
      <div className="hw-things" aria-hidden><Pic img={drawPiece('keyboard', ws)} box={[150, 40]} /><Pic img={drawPiece('mouse', ws)} box={[30, 34]} /></div>
    </div>
  )
}

function Entry({ id, name, note, on, fresh, face, onPick }: { id: string; name: string; note: string; on: boolean; fresh: number; face: ReactNode; onPick: (id: string) => void }) {
  return (
    <button aria-current={on ? 'true' : undefined} aria-label={`${name}, ${note}${fresh ? `, ${fresh} new` : ''}`} title={`${name}: ${note}`} onClick={() => onPick(id)}>
      {face}
      <span className="hw-who"><b>{name}</b><span>{note}</span></span>
      {fresh > 0 && <span className="hw-new">{fresh > 99 ? '99+' : fresh}</span>}
    </button>
  )
}

function Messages({ state, lines, asked, empty }: { state: OfficeState; lines: Line[]; asked: PermissionRequest[]; empty: string }) {
  const box = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  /** What stays in view: the end, the beginning of a question, or whatever the player scrolled to. */
  const at = useRef<'end' | 'ask' | 'free'>('end')
  /** Where place() left it, to tell its scrolling from the player's. */
  const put = useRef(-1)
  const had = useRef(new Set<string>())
  const [closed, setClosed] = useState(0)
  const place = () => {
    const e = box.current!
    if (at.current === 'free') return
    const asks = e.querySelectorAll<HTMLElement>('.hw-ask')
    if (!asks.length) at.current = 'end'
    e.scrollTop = at.current === 'ask' ? asks[asks.length - 1].offsetTop - 12 : e.scrollHeight
    put.current = e.scrollTop
  }
  const atEnd = () => { const e = box.current!; return e.scrollHeight - e.scrollTop - e.clientHeight < 4 }
  const questions = asked.filter(isQuestion).map((a) => a.requestId).join(' ')
  useLayoutEffect(() => {
    const now = new Set(questions.split(' ').filter(Boolean))
    if (at.current !== 'free' && [...now].some((id) => !had.current.has(id))) at.current = 'ask'
    place()
    // Answered, here or in the chat. The keyboard mustn't fall out of the window with it.
    const e = box.current!
    if ([...had.current].some((id) => !now.has(id))) { setClosed(Date.now()); if (!e.contains(document.activeElement)) e.focus({ preventScroll: true }) }
    had.current = now
  }, [lines, questions, asked.length, closed])
  useEffect(() => {
    const e = box.current!
    let size = `${e.clientWidth} ${e.clientHeight}`
    const o = new ResizeObserver(() => {
      const now = `${e.clientWidth} ${e.clientHeight}`
      if (now !== size) { size = now; place() }
      // Somebody opened a long message: leave them where they are.
      else if (at.current === 'end' && !atEnd()) at.current = 'free'
    })
    o.observe(e)
    o.observe(inner.current!)
    return () => o.disconnect()
  }, [])
  const scrolled = () => {
    if (at.current !== 'free' && Math.abs(box.current!.scrollTop - put.current) < 2) return
    at.current = atEnd() ? 'end' : 'free'
  }
  let last: Line | null = null
  return (
    <div className="hw-messages" ref={box} tabIndex={0} role="log" aria-label="Messages" onScroll={scrolled}>
      <div ref={inner}>
      {!lines.length && !asked.length && <p className="hw-empty">{empty}</p>}
      {lines.map((m) => {
        const newDay = !last || day(last.at) !== day(m.at)
        const go = !newDay && last?.from === m.from && m.at - last.at < 300_000
        last = m
        return (
          <div key={m.id}>
            {newDay && <p className="hw-day"><span>{day(m.at)}</span></p>}
            <Message state={state} from={m.from} name={m.name} at={m.at} go={go}>{m.body}</Message>
          </div>
        )
      })}
      {closed > 0 && !asked.some(isQuestion) && <p className="hw-note" role="status">The question is closed. Claude goes on.</p>}
      {asked.map((q) => <Asked key={q.requestId} state={state} q={q} />)}
      </div>
    </div>
  )
}

function Message({ state, from, name, at, go, children }: { state: OfficeState; from: string; name: string; at: number; go?: boolean; children: ReactNode }) {
  const known = from === YOU || from === MANAGER || state.workers.some((w) => w.id === from)
  return (
    <div className={`hw-msg ${from === YOU ? 'mine' : ''} ${go ? 'go' : ''}`}>
      {!go && from !== YOU && (known ? <Face look={from === YOU ? state.you : lookOf(from, state)} /> : <span className="hw-all" aria-hidden>?</span>)}
      <div>
        {!go && <p className="hw-by"><b style={from === YOU || from === MANAGER ? undefined : { color: colorOf(from) }}>{name}</b> <time dateTime={new Date(at).toISOString()} title={new Date(at).toLocaleString()}>{time(at)}</time></p>}
        <div className="hw-bubble">{children}</div>
      </div>
    </div>
  )
}

/** Something that waits for the player: a question to answer, or a permission, which is given in the chat only. */
function Asked({ state, q }: { state: OfficeState; q: PermissionRequest }) {
  const activeId = useApp((s) => s.activeId)
  const title = useApp((s) => s.sessions.find((x) => x.id === q.sessionId)?.title)
  const agent = useApp((s) => s.runtimes[q.sessionId]?.agents.find((a) => a.taskId === q.agent)?.description)
  const id = q.agent ? state.jobs.findLast((j) => j.agentId === q.agent)?.worker : undefined
  const from = id && state.workers.some((w) => w.id === id) ? id : MANAGER
  const question = isQuestion(q)
  useEffect(() => (question ? answering(q.requestId) : undefined), [question, q.requestId])
  const where = q.sessionId !== activeId && title ? `About “${title}”` : q.agent && from === MANAGER && agent ? `Asked by an agent: ${agent}` : ''
  if (!question) {
    return (
      <div className="hw-note">
        <p><b>{headline(q)}</b></p>
        <p>Permissions are given in the chat, not here.{q.sessionId === activeId ? ' The request waits above the message box.' : ''}</p>
        {q.sessionId !== activeId && <button className="btn" onClick={() => void useApp.getState().openSession(q.sessionId)}>Open that conversation</button>}
      </div>
    )
  }
  return (
    <div className="hw-ask" role="group" aria-label={headline(q)}>
      <Message state={state} from={from} name={nameIn(state, from)} at={q.createdAt}>
        {where && <p className="hw-where">{where}</p>}
        {q.elicit && <p><b>{headline(q)}</b></p>}
        <QuestionAnswer req={q} />
      </Message>
    </div>
  )
}

/** A normal message to Claude, just like one from the box below the office. */
function Write({ sessionId }: { sessionId: string | null }) {
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const busy = useApp((s) => !!sessionId && ['starting', 'running', 'waiting'].includes(s.runtimes[sessionId]?.status ?? ''))
  const queued = useApp((s) => (sessionId ? s.queues[sessionId]?.length : 0) ?? 0)
  const send = async () => {
    const t = text.trim()
    if (!t || sending) return
    const s = useApp.getState()
    if (busy && sessionId) { s.enqueue(sessionId, t, []); setText(''); return }
    setSending(true)
    try { await s.send(t, []); setText('') } catch { /* the toast says why */ } finally { setSending(false) }
  }
  return (
    <form className="hw-write" onSubmit={(e) => { e.preventDefault(); void send() }}>
      <label htmlFor="hw-text">{sessionId ? 'A real message to Claude, in the conversation that’s open.' : 'A real message to Claude. It starts a new conversation.'}{queued ? ` ${queued} waiting until Claude is finished.` : ''}</label>
      <div>
        <textarea id="hw-text" className="input" rows={2} value={text} placeholder="Write to Claude" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send() } }} />
        <button className="btn primary" disabled={!text.trim() || sending}>{busy ? 'Send when finished' : 'Send'}</button>
      </div>
    </form>
  )
}


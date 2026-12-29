import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Bot, Check, CircleAlert, LoaderCircle, Pencil, Play, Square, TriangleAlert, X } from 'lucide-react'
import type { BackgroundTask, TaskShell } from '../../../shared/types'
import { fmtTime } from '../../../shared/format'
import { api } from '../api'
import { useApp } from '../state'
import { openTasks, useTasks } from '../tasks'
import { visible } from './requests'

const STATE: Record<BackgroundTask['status'], string> = { running: 'Running', completed: 'Finished', failed: 'Failed', stopped: 'Stopped' }
const SHELL: Record<TaskShell, string> = { powershell: 'PowerShell', bash: 'Bash' }
const POLL_MS = 1000

const failed = (e: unknown) => useApp.getState().showToast(String((e as Error)?.message ?? e))
const time = (t: number) => fmtTime(t)

function Icon({ task }: { task: BackgroundTask }) {
  if (task.status === 'running') return task.kind === 'agent' ? <Bot size={14} /> : <LoaderCircle size={14} className="spin" />
  if (task.status === 'failed') return <CircleAlert size={14} />
  return task.status === 'completed' ? <Check size={14} /> : <Square size={12} />
}

/** The end of what it wrote, asked again while it runs. */
function Output({ task }: { task: BackgroundTask }) {
  const [text, setText] = useState<string | null>(null)
  const box = useRef<HTMLPreElement>(null)
  const follow = useRef(true)
  useEffect(() => {
    let on = true
    let timer: ReturnType<typeof setTimeout> | undefined
    const ask = async () => {
      const t = await api.taskOutput(task.id).catch(() => null)
      if (!on) return
      if (t !== null) setText(t)
      if (task.status === 'running') timer = setTimeout(ask, POLL_MS)
    }
    void ask()
    // Its last words are fetched when it ends, which can take a moment longer.
    const last = task.status === 'running' ? undefined : setTimeout(ask, 700)
    return () => {
      on = false
      clearTimeout(timer)
      clearTimeout(last)
    }
  }, [task.id, task.status])
  useLayoutEffect(() => {
    if (box.current && follow.current) box.current.scrollTop = box.current.scrollHeight
  }, [text])
  return (
    <pre
      className="task-output" ref={box} tabIndex={0} aria-label="Output"
      onScroll={(e) => { follow.current = e.currentTarget.scrollHeight - e.currentTarget.scrollTop - e.currentTarget.clientHeight < 24 }}
    >
      {text || (text === null ? '' : task.status === 'running' ? 'No output yet.' : 'No output.')}
    </pre>
  )
}

/** A command with characters nobody can see does something else than it seems to. */
function Unseen({ text }: { text: string }) {
  const shown = visible(text)
  if (shown === text) return null
  return (
    <div role="alert">
      <p className="field-warn"><TriangleAlert size={14} /> There are characters in this command that nobody can see. Here they’re shown as codes, such as \u200b.</p>
      <pre>{shown}</pre>
    </div>
  )
}

function Detail({ task, onNew, onEdit }: { task: BackgroundTask; onNew: (id: string) => void; onEdit: () => void }) {
  const [edit, setEdit] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const running = task.status === 'running'
  // Claude wrote the command, so the user has to know when a part of it is out of sight.
  const area = useRef<HTMLTextAreaElement>(null)
  const [more, setMore] = useState(false)
  useLayoutEffect(() => {
    const el = area.current
    if (!el) return setMore(false)
    const look = () => setMore(el.scrollHeight > el.clientHeight + 2)
    look()
    const o = new ResizeObserver(look)
    o.observe(el)
    return () => o.disconnect()
  }, [edit])
  // Stop goes away when the task has ended. Whoever pressed it goes on at its last words.
  const stop = useRef<HTMLButtonElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const onStop = useRef(false)
  useEffect(() => {
    if (!running && onStop.current && document.activeElement === document.body) root.current?.querySelector<HTMLElement>('.task-output')?.focus()
    onStop.current = false
  }, [running])
  useEffect(() => { if (task.stopping) onStop.current = document.activeElement === stop.current }, [task.stopping])
  const act = async (what: () => Promise<unknown>) => {
    setBusy(true)
    await what().catch(failed)
    setBusy(false)
  }
  return (
    <div className="task-detail" ref={root}>
      <div className="task-command">
        {edit !== null ? (
          <form onSubmit={(e) => {
            e.preventDefault()
            void act(async () => {
              onNew(await api.changeTask(task.id, edit))
              setEdit(null)
            })
          }}>
            <textarea ref={area} className="input" aria-label="Command" rows={Math.min(10, edit.split('\n').length + 1)} spellCheck={false} autoFocus value={edit} onChange={(e) => setEdit(e.target.value)} />
            {more && <p className="field-warn"><TriangleAlert size={14} /> This command is longer than what you see here ({edit.length} characters). Scroll through all of it before you run it.</p>}
            <Unseen text={edit} />
            {!task.own && <p className="task-note">Switchboard runs the changed command, not Claude. Claude hears that its own was stopped, but not about yours.</p>}
            <div className="task-actions">
              <button className="btn small primary" disabled={busy || !edit.trim()}>{running ? 'Stop and run this' : 'Run this'}</button>
              <button type="button" className="btn small ghost" onClick={() => setEdit(null)}>Cancel</button>
            </div>
          </form>
        ) : (
          <>
            {task.command && <pre>{visible(task.command)}</pre>}
            <div className="task-actions">
              {running && (
                <button ref={stop} className="btn small danger" aria-disabled={busy || task.stopping} onClick={() => { if (!busy && !task.stopping) void act(() => api.stopTask(task.id)) }}>
                  <Square size={12} />{task.stopping ? 'Stopping…' : 'Stop'}
                </button>
              )}
              {task.command && !task.outside && <button className="btn small" disabled={busy || task.stopping} onClick={() => { onEdit(); setEdit(task.command) }}><Pencil size={13} />Edit command</button>}
            </div>
          </>
        )}
      </div>
      <Output task={task} />
    </div>
  )
}

/** One line for a command in a session's folder. */
function CommandLine({ sessionId, title, cwd, prefer, onNew }: { sessionId: string; title: string; cwd: string; prefer: TaskShell | null; onNew: (id: string) => void }) {
  const [shells, setShells] = useState<TaskShell[] | null>(null)
  const [picked, setPicked] = useState<TaskShell | null>(null)
  const [text, setText] = useState('')
  useEffect(() => {
    let on = true
    api.taskShells(sessionId).then((s) => on && setShells(s), () => on && setShells([]))
    return () => { on = false }
  }, [sessionId])
  if (!shells) return null
  if (!shells.length) return <div className="task-run"><p className="task-note">Commands can’t be run in this session.</p></div>
  const shell = [picked, prefer].find((s) => s && shells.includes(s)) ?? shells[0]
  return (
    <div className="task-run">
      <p className="task-note" title={cwd}>Runs in {cwd || title}</p>
      <form onSubmit={(e) => {
        e.preventDefault()
        if (text.trim()) api.runTask(sessionId, shell, text).then((id) => { setText(''); onNew(id) }, failed)
      }}>
        {shells.length > 1 && (
          <select className="select" aria-label="Shell" value={shell} onChange={(e) => setPicked(e.target.value as TaskShell)}>
            {shells.map((s) => <option key={s} value={s}>{SHELL[s]}</option>)}
          </select>
        )}
        <input className="input small" aria-label={`Command to run in ${title}`} placeholder="Type a command" spellCheck={false} autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn small" disabled={!text.trim()}><Play size={12} />Run</button>
      </form>
      <Unseen text={text} />
    </div>
  )
}

export default function TaskPanel() {
  const all = useTasks((s) => s.tasks)
  const sessions = useApp((s) => s.sessions)
  const activeId = useApp((s) => s.activeId)
  const active = useApp((s) => (s.activeId ? s.runtimes[s.activeId] : undefined))
  // The task on screen stays there when others start or end. One the user didn't pick makes room when they go to another session.
  const [picked, setPicked] = useState<{ id: string; user: boolean; at: string | null } | null>(null)
  const last = useRef<BackgroundTask | undefined>(undefined)
  const pick = (id: string) => setPicked({ id, user: true, at: null })
  const tasks = [...all].sort((a, b) => Number(b.status === 'running') - Number(a.status === 'running') || b.startedAt - a.startedAt)
  const stays = picked && (picked.user || picked.at === activeId) ? picked.id : null
  // The list only keeps the latest: one that's no longer in it is shown as it was, with what's being typed.
  const held = tasks.find((t) => t.id === stays) ?? (stays && last.current?.id === stays ? last.current : undefined)
  // One the user just started isn't in the list yet: until it is, the panel stays as it was.
  const coming = !!picked?.user && !held
  const shown = coming ? tasks.find((t) => t.id === last.current?.id) ?? last.current : undefined
  const task = held ?? shown ?? tasks.find((t) => t.sessionId === activeId) ?? tasks[0]
  const name = (id: string) => sessions.find((s) => s.id === id)?.title ?? 'Session'
  const at = task?.sessionId ?? (active ? activeId : null)
  useLayoutEffect(() => {
    last.current = task
    if (task && !held && !coming) setPicked({ id: task.id, user: false, at: activeId })
  })
  return (
    <section className="cmdlog" aria-label="Background tasks">
      <div className="cmdlog-head">
        <span className="cmdlog-title">Background tasks</span>
        <div className="spacer" />
        <button className="icon-btn" title="Hide" aria-label="Hide background tasks" onClick={() => openTasks(false)}><X size={14} /></button>
      </div>
      {tasks.length ? (
        <ul className="tasks-list">
          {tasks.map((t) => (
            <li key={t.id}>
              <button className={`task-row ${t.status}`} aria-current={t.id === task?.id} onClick={() => pick(t.id)}>
                <Icon task={t} />
                <span className="task-name" title={visible(t.command ?? t.title)}>{visible(t.title || t.command || 'Task')}</span>
                <span className="task-meta">{t.stopping ? 'Stopping…' : STATE[t.status]} {t.stopping ? '' : t.status === 'running' ? `since ${time(t.startedAt)}` : `at ${time(t.endedAt!)}`} · {t.own ? 'yours, in ' : t.kind === 'agent' ? 'agent in ' : ''}{name(t.sessionId)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : <div className="empty-hint">Nothing runs in the background. Commands and agents that Claude leaves running show up here.</div>}
      {task ? <Detail key={task.id} task={task} onNew={pick} onEdit={() => pick(task.id)} /> : <div className="spacer" />}
      {at && <CommandLine key={at} sessionId={at} title={name(at)} cwd={task?.cwd ?? sessions.find((s) => s.id === at)?.cwd ?? ''} prefer={task?.shell ?? null} onNew={pick} />}
    </section>
  )
}

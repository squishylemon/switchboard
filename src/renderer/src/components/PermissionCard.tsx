import { useState } from 'react'
import { ExternalLink, MessageCircleQuestion, ShieldQuestion, SlidersHorizontal, X } from 'lucide-react'
import { connectorLabel } from '../../../shared/connectors'
import type { Elicitation, PermissionDecision, PermissionRequest } from '../../../shared/types'
import { api } from '../api'
import { useApp } from '../state'
import { basename, toolSummary } from '../util'
import { Markdown } from './Markdown'
import { ToolInput } from './Transcript'

function respond(req: PermissionRequest, decision: PermissionDecision) {
  api.permission(req.sessionId, req.requestId, decision).catch((e) => useApp.getState().showToast(e.message))
}

const isQuestion = (r: PermissionRequest) => r.toolName === 'AskUserQuestion' || !!r.elicit
const isPlan = (r: PermissionRequest) => r.toolName === 'ExitPlanMode'

/** Which agent is asking, when it isn't Claude itself. */
function AskedBy({ req }: { req: PermissionRequest }) {
  const agent = useApp((s) => s.runtimes[req.sessionId]?.agents.find((a) => a.taskId === req.agent))
  if (!req.agent) return null
  return <div className="perm-desc">Asked by an agent{agent ? `: ${agent.description}` : ''}</div>
}

/** "Allow Claude to …?" in plain words for the common tools. */
export function headline(r: PermissionRequest): string {
  if (r.elicit) return `${connectorLabel(r.elicit.server)} ${r.elicit.mode === 'url' ? 'wants you to open a page' : 'has a question for you'}`
  if (isQuestion(r)) return 'Claude has a question for you'
  if (isPlan(r)) return 'Claude is ready to start on this plan'
  const i = r.input as Record<string, any>
  const file = basename(String(i.file_path ?? i.notebook_path ?? i.path ?? ''))
  switch (r.toolName) {
    case 'Bash':
    case 'PowerShell':
      return 'Allow Claude to run this command?'
    case 'Edit':
    case 'MultiEdit':
    case 'NotebookEdit':
      return `Allow Claude to edit ${file || 'this file'}?`
    case 'Write':
      return `Allow Claude to write ${file || 'this file'}?`
    case 'Read':
      return `Allow Claude to read ${file || 'this file'}?`
    case 'Glob':
    case 'Grep':
      return 'Allow Claude to search these files?'
    case 'WebFetch': {
      let host = ''
      try {
        host = new URL(String(i.url)).host
      } catch {
        /* not a URL */
      }
      return `Allow Claude to fetch ${host || 'this page'}?`
    }
    case 'WebSearch':
      return 'Allow Claude to search the web?'
  }
  const mcp = /^mcp__(.+?)__(.+)$/.exec(r.toolName)
  if (mcp) return `Allow Claude to use “${mcp[2].replace(/_+/g, ' ')}” from ${connectorLabel(r.mcpServer ?? mcp[1])}?`
  return `Allow Claude to use ${r.displayName ?? r.toolName}?`
}

interface Question {
  question: string
  header?: string
  multiSelect?: boolean
  options: { label: string; description?: string }[]
}

function AskQuestions({ req }: { req: PermissionRequest }) {
  const questions = (req.input.questions as Question[] | undefined) ?? []
  const [picked, setPicked] = useState<Record<string, string[]>>({})
  const [other, setOther] = useState<Record<string, string>>({})
  const toggle = (q: Question, label: string) =>
    setPicked((p) => {
      const cur = p[q.question] ?? []
      if (q.multiSelect) return { ...p, [q.question]: cur.includes(label) ? cur.filter((x) => x !== label) : [...cur, label] }
      return { ...p, [q.question]: [label] }
    })
  const answers: Record<string, string> = {}
  for (const q of questions) {
    const vals = [...(picked[q.question] ?? [])]
    if (other[q.question]?.trim()) vals.push(other[q.question].trim())
    if (vals.length) answers[q.question] = vals.join(', ')
  }
  const complete = questions.every((q) => answers[q.question])
  return (
    <>
      {questions.map((q) => (
        <fieldset key={q.question} className="q">
          <legend>{q.question}</legend>
          <div className="q-options">
            {q.options.map((o) => {
              const on = (picked[q.question] ?? []).includes(o.label)
              return (
                <button key={o.label} className={`q-option ${on ? 'on' : ''}`} onClick={() => toggle(q, o.label)} aria-pressed={on}>
                  <span className="q-label">{o.label}</span>
                  {o.description && <span className="q-desc">{o.description}</span>}
                </button>
              )
            })}
          </div>
          <input
            className="input"
            placeholder="Other answer (optional)"
            aria-label={`Other answer for: ${q.question}`}
            value={other[q.question] ?? ''}
            onChange={(e) => setOther((x) => ({ ...x, [q.question]: e.target.value }))}
          />
        </fieldset>
      ))}
      <div className="perm-actions">
        <button className="btn primary" disabled={!complete} onClick={() => respond(req, { behavior: 'allow', updatedInput: { ...req.input, answers } })}>
          Send answers
        </button>
        <button className="btn" onClick={() => respond(req, { behavior: 'deny', message: 'The user declined to answer.' })}>
          Skip
        </button>
      </div>
    </>
  )
}

/** The choices of a form field, whichever way the schema spells them. */
function choices(p: any): { value: string; label: string }[] | null {
  const list = p?.oneOf ?? p?.anyOf
  if (Array.isArray(list)) return list.map((o: any) => ({ value: String(o.const), label: String(o.title ?? o.const) }))
  if (Array.isArray(p?.enum)) return p.enum.map((v: any, i: number) => ({ value: String(v), label: String(p.enumNames?.[i] ?? v) }))
  return null
}

const INPUT_TYPE: Record<string, string> = { email: 'email', uri: 'url', date: 'date', 'date-time': 'datetime-local' }

/** A connector asks for something: fill in its form. */
function ConnectorForm({ req, ask }: { req: PermissionRequest; ask: Elicitation }) {
  const props = ask.schema?.properties ?? {}
  const names = [...new Set([...ask.order.filter((n) => n in props), ...Object.keys(props)])]
  const required = new Set(ask.schema?.required ?? [])
  const [values, setValues] = useState<Record<string, any>>(() => Object.fromEntries(names.map((n) => [n, props[n].default ?? (props[n].type === 'boolean' ? false : props[n].type === 'array' ? [] : '')])))
  const [problem, setProblem] = useState('')
  const set = (n: string, v: unknown) => {
    setValues((all) => ({ ...all, [n]: v }))
    setProblem('')
  }
  const send = () => {
    const out: Record<string, unknown> = {}
    for (const n of names) {
      const p = props[n]
      const label = p.title ?? n
      const v = values[n]
      if (v === '' || (Array.isArray(v) && !v.length)) {
        if (required.has(n)) return setProblem(`${label} is needed.`)
        continue
      }
      if (p.type === 'number' || p.type === 'integer') {
        const x = Number(v)
        if (!Number.isFinite(x) || (p.type === 'integer' && !Number.isInteger(x))) return setProblem(`${label} has to be a ${p.type === 'integer' ? 'whole ' : ''}number.`)
        if ((p.minimum != null && x < p.minimum) || (p.maximum != null && x > p.maximum)) {
          return setProblem(`${label} has to be ${p.minimum == null ? `at most ${p.maximum}` : p.maximum == null ? `at least ${p.minimum}` : `from ${p.minimum} to ${p.maximum}`}.`)
        }
        out[n] = x
      } else out[n] = p.format === 'date-time' && typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : v
    }
    respond(req, { behavior: 'allow', updatedInput: out })
  }
  return (
    <form
      className="ask-form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        send()
      }}
    >
      <div className="perm-desc">{ask.message}</div>
      {names.map((n) => {
        const p = props[n]
        const id = `ask-${req.requestId}-${n}`
        const many = p.type === 'array' ? choices(p.items) : null
        const one = choices(p)
        const label = `${p.title ?? n}${required.has(n) || p.type === 'boolean' ? '' : ' (optional)'}`
        if (p.type === 'boolean') {
          return (
            <label key={n} className="check">
              <input type="checkbox" checked={!!values[n]} onChange={(e) => set(n, e.target.checked)} /> {label}
              {p.description && <span className="hint">{p.description}</span>}
            </label>
          )
        }
        return (
          <div key={n} className="field" role={many ? 'group' : undefined} aria-label={many ? label : undefined}>
            {many ? <span className="field-label">{label}</span> : <label htmlFor={id}>{label}</label>}
            {many ? (
              many.map((o) => (
                <label key={o.value} className="check">
                  <input type="checkbox" checked={values[n].includes(o.value)} onChange={(e) => set(n, e.target.checked ? [...values[n], o.value] : values[n].filter((x: string) => x !== o.value))} /> {o.label}
                </label>
              ))
            ) : one ? (
              <select id={id} className="select" value={String(values[n])} onChange={(e) => set(n, e.target.value)}>
                <option value="">Choose…</option>
                {one.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            ) : (
              <input
                id={id}
                className="input"
                type={p.type === 'number' || p.type === 'integer' ? 'number' : INPUT_TYPE[p.format] ?? 'text'}
                step={p.type === 'number' ? 'any' : undefined}
                min={p.minimum}
                max={p.maximum}
                maxLength={p.maxLength}
                value={values[n]}
                onChange={(e) => set(n, e.target.value)}
              />
            )}
            {p.description && <span className="hint">{p.description}</span>}
          </div>
        )
      })}
      {problem && (
        <p className="field-error" role="alert">
          {problem}
        </p>
      )}
      <div className="perm-actions">
        <button type="submit" className="btn primary">
          Send
        </button>
        <button type="button" className="btn" onClick={() => respond(req, { behavior: 'deny' })}>
          Decline
        </button>
        <span className="hint">Your answer goes to this connector, not to Claude.</span>
      </div>
    </form>
  )
}

/** A connector wants a page opened, for example to pay or to confirm something. */
function ConnectorPage({ req, ask }: { req: PermissionRequest; ask: Elicitation }) {
  return (
    <>
      <div className="perm-desc">{ask.message}</div>
      <div className="perm-path ask-url">{ask.url}</div>
      <div className="perm-actions">
        <button
          className="btn primary"
          onClick={() => {
            window.open(ask.url!)
            respond(req, { behavior: 'allow' })
          }}
        >
          <ExternalLink size={14} /> Open {new URL(ask.url!).host}
        </button>
        <button className="btn" onClick={() => respond(req, { behavior: 'deny' })}>
          Decline
        </button>
      </div>
    </>
  )
}

function PlanApproval({ req }: { req: PermissionRequest }) {
  const plan = String(req.input.plan ?? '')
  const [feedback, setFeedback] = useState('')
  return (
    <>
      <div className="plan-body">
        <Markdown text={plan || '(no plan text)'} />
      </div>
      <div className="perm-actions">
        <button className="btn primary" onClick={() => respond(req, { behavior: 'allow' })}>
          Approve plan
        </button>
        <input
          className="input perm-feedback"
          placeholder="Or say what to change, then press Enter"
          aria-label="What to change in the plan"
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && feedback.trim()) respond(req, { behavior: 'deny', message: `The user wants changes to the plan: ${feedback.trim()}` })
          }}
        />
        <button className="btn" onClick={() => respond(req, { behavior: 'deny', message: feedback.trim() ? `The user wants changes to the plan: ${feedback.trim()}` : 'The user wants to keep planning. Ask what to change.' })}>
          Keep planning
        </button>
      </div>
    </>
  )
}

/** What "always" does, in words, from the CLI's suggestions. */
function alwaysLabel(req: PermissionRequest): { label: string; title: string } {
  const s = req.suggestions as any[]
  if (s.some((x) => x?.type === 'setMode' && x.mode === 'acceptEdits')) {
    return { label: 'Allow all edits this session', title: 'Switches this session to “Accept edits”: file edits in its folder go ahead without asking.' }
  }
  if (s.some((x) => x?.type === 'addDirectories')) return { label: 'Allow this folder', title: 'Lets Claude work in this folder from now on.' }
  const dest = s.find((x) => x?.type === 'addRules')?.destination
  if (dest === 'session') return { label: 'Allow for this session', title: 'Won’t ask again for this in this session.' }
  if (dest === 'localSettings' || dest === 'projectSettings') {
    return { label: 'Always allow in this project', title: 'Saves a rule in the project’s .claude settings, which every account reads.' }
  }
  return { label: 'Always allow', title: 'Saves the rule Claude Code suggests, so it won’t ask again for this.' }
}

function ToolApproval({ req }: { req: PermissionRequest }) {
  const [feedback, setFeedback] = useState('')
  const [showRaw, setShowRaw] = useState(false)
  const file = String((req.input as any).file_path ?? (req.input as any).notebook_path ?? '')
  const deny = () =>
    respond(req, { behavior: 'deny', message: feedback.trim() ? `The user denied this and said: ${feedback.trim()}` : undefined })
  const always = alwaysLabel(req)
  const allowAlways = () => {
    respond(req, { behavior: 'allow', always: true })
    // Keep the composer's mode menu truthful when the suggestion switches the session's mode.
    const mode = (req.suggestions as any[]).find((x) => x?.type === 'setMode')?.mode
    if (mode) useApp.getState().setPrefs(req.sessionId, { permissionMode: mode })
  }
  // The CLI often repeats the file name as the description; skip it then.
  const description = req.description && !(file && file.endsWith(req.description)) ? req.description : null
  return (
    <>
      {description && <div className="perm-desc">{description}</div>}
      {file && <div className="perm-path" title={file}>{file}</div>}
      <div className="perm-body">
        <ToolInput name={req.toolName} input={req.input} />
      </div>
      {req.reason && <div className="perm-reason">{req.reason}</div>}
      {req.blockedPath && <div className="perm-reason">Outside the session’s folder: {req.blockedPath}</div>}
      {showRaw && <pre className="tool-pre">{JSON.stringify(req.input, null, 2)}</pre>}
      <div className="perm-actions">
        <button className="btn primary" onClick={() => respond(req, { behavior: 'allow' })}>
          Allow once
        </button>
        {req.suggestions.length > 0 && (
          <button className="btn" onClick={allowAlways} title={always.title}>
            {always.label}
          </button>
        )}
        <button className="btn danger" onClick={deny}>
          Deny
        </button>
        <input
          className="input perm-feedback"
          placeholder="Or tell Claude what to do instead, then press Enter"
          aria-label="Tell Claude what to do instead"
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && feedback.trim() && deny()}
        />
      </div>
      <div className="perm-links">
        <button className="link-btn" onClick={() => setShowRaw(!showRaw)}>
          {showRaw ? 'Hide raw request' : 'Show raw request'}
        </button>
        <button className="link-btn" onClick={() => useApp.getState().openSettings('permissions')}>
          <SlidersHorizontal size={12} /> Choose what’s allowed without asking
        </button>
      </div>
    </>
  )
}

/** The approval popup docked above the message box for the session on screen. */
export function PermissionDock({ pending }: { pending: PermissionRequest[] }) {
  const req = pending[0]
  if (!req) return null
  const kind = isQuestion(req) ? 'question' : isPlan(req) ? 'plan' : 'tool'
  return (
    <div className="perm-dock-wrap">
      <section className={`perm-dock ${kind}`} role="region" aria-label="Permission request" aria-live="assertive" key={req.requestId}>
        <div className="perm-head">
          {kind === 'question' ? <MessageCircleQuestion size={16} /> : <ShieldQuestion size={16} />}
          <span className="perm-headline">{headline(req)}</span>
          {pending.length > 1 && <span className="pill plain muted">1 of {pending.length}</span>}
        </div>
        <AskedBy req={req} />
        {req.elicit ? req.elicit.mode === 'url' ? <ConnectorPage req={req} ask={req.elicit} /> : <ConnectorForm req={req} ask={req.elicit} /> : kind === 'question' ? <AskQuestions req={req} /> : kind === 'plan' ? <PlanApproval req={req} /> : <ToolApproval req={req} />}
      </section>
    </div>
  )
}

/** Popups for requests from sessions that aren't on screen (or hidden behind Settings). */
export function PermissionAlerts() {
  const runtimes = useApp((s) => s.runtimes)
  const activeId = useApp((s) => s.activeId)
  const settingsOpen = useApp((s) => s.settingsOpen)
  const sessions = useApp((s) => s.sessions)
  const [hidden, setHidden] = useState<Record<string, true>>({})

  const waiting = Object.values(runtimes)
    .flatMap((rt) => rt.pending)
    .filter((p) => (settingsOpen || p.sessionId !== activeId) && !hidden[p.requestId])
    .sort((a, b) => a.createdAt - b.createdAt)
  if (!waiting.length) return null
  const shown = waiting.slice(0, 3)

  const open = (p: PermissionRequest) => {
    useApp.setState({ settingsOpen: false })
    useApp.getState().openSession(p.sessionId)
  }

  return (
    <div className="perm-alerts" role="region" aria-label="Requests from other sessions">
      {shown.map((p) => {
        const title = sessions.find((s) => s.id === p.sessionId)?.title ?? 'New session'
        const summary = toolSummary(p.toolName, p.input)
        const needsView = isQuestion(p) || isPlan(p)
        return (
          <div key={p.requestId} className="perm-alert" role="alert">
            <div className="perm-alert-head">
              <ShieldQuestion size={14} />
              <span className="perm-alert-session" title={title}>
                {title}
              </span>
              <button className="icon-btn" aria-label="Hide this popup (the request keeps waiting)" title="Hide (the request keeps waiting)" onClick={() => setHidden((h) => ({ ...h, [p.requestId]: true }))}>
                <X size={13} />
              </button>
            </div>
            <div className="perm-alert-title">{headline(p)}</div>
            {summary && !needsView && <pre className="perm-alert-summary">{summary}</pre>}
            <div className="perm-actions">
              {!needsView && (
                <>
                  <button className="btn primary small" onClick={() => respond(p, { behavior: 'allow' })}>
                    Allow once
                  </button>
                  <button className="btn danger small" onClick={() => respond(p, { behavior: 'deny' })}>
                    Deny
                  </button>
                </>
              )}
              <button className={`btn small ${needsView ? 'primary' : ''}`} onClick={() => open(p)}>
                <ExternalLink size={12} /> {needsView ? 'Open to answer' : 'Open'}
              </button>
            </div>
          </div>
        )
      })}
      {waiting.length > shown.length && <div className="perm-alert-more">{waiting.length - shown.length} more waiting</div>}
    </div>
  )
}

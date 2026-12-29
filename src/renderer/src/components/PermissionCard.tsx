import { useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { ExternalLink, MessageCircleQuestion, ShieldQuestion, SlidersHorizontal, X } from 'lucide-react'
import { connectorLabel } from '../../../shared/connectors'
import type { Elicitation, PermissionDecision, PermissionRequest } from '../../../shared/types'
import { api } from '../api'
import { useApp } from '../state'
import { atDesk, forgetDraft, isQuestion, useAnswering, useDraft, useOfficeDesk } from './answering'
import { basename, own, toolSummary } from '../util'
import { pickMode } from './BypassAsk'
import { CodeBlock } from './Code'
import { Guard, Plain, UNSHOWABLE } from './Guard'
import { fieldText, fitsPopup, jsonOf, leftOut, visible, visibleIn } from './requests'
import { Markdown } from './Markdown'
import { ToolInput } from './Transcript'

function respond(req: PermissionRequest, decision: PermissionDecision) {
  api.permission(req.sessionId, req.requestId, decision).then(() => forgetDraft(req.requestId), (e) => useApp.getState().showToast(e.message))
}

/**
 * For what holds the buttons that answer a request. Right after it has come up they do nothing: whoever
 * clicks then meant what was in that place before. The same goes for the second half of a double click.
 */
function useCalm(id: string) {
  const since = useRef(Infinity)
  useLayoutEffect(() => {
    since.current = Infinity
    let t: ReturnType<typeof setTimeout>
    // From when it can be seen, however long it takes to draw.
    const f = requestAnimationFrame(() => { t = setTimeout(() => { since.current = performance.now() }) })
    return () => { cancelAnimationFrame(f); clearTimeout(t) }
  }, [id])
  return (e: MouseEvent) => {
    if (!(e.target as Element).closest('.perm-actions button')) return
    if (e.timeStamp - since.current >= 500 && e.detail < 2) return
    e.preventDefault()
    e.stopPropagation()
  }
}

/** From a session that works on a stranger's report. Nothing there is to be allowed by habit. */
const useOutside = (r: PermissionRequest): boolean => useApp((s) => !!(s.runtimes[r.sessionId]?.outside || s.sessions.find((x) => x.id === r.sessionId)?.outside))
const CHANGES = new Set(['Edit', 'MultiEdit', 'Write', 'NotebookEdit', 'Bash', 'PowerShell'])
/** What `respond` and runner.ts say when the user denies something. The output of a command that failed starts with its exit code. */
const DENIED = /^The user denied this( action\.$| and said: )/
/** Whether something that can change files has run there already. */
function useChanged(r: PermissionRequest): boolean {
  const items = useApp((s) => s.transcripts[r.sessionId])
  return useMemo(() => {
    const did = new Map<string, string>()
    for (const i of items ?? []) for (const b of i.blocks) {
      if (b.kind === 'tool_use' && CHANGES.has(b.name)) did.set(b.id, b.name)
      if (b.kind !== 'tool_result' || !did.has(b.toolUseId)) continue
      // A command can fail and still have changed something, unless it was denied and never ran. An edit that failed hasn't.
      if (!b.isError || (/^(Bash|PowerShell)$/.test(did.get(b.toolUseId)!) && !DENIED.test(b.content))) return true
    }
    return false
  }, [items])
}

/** Above every request of such a session. */
function FromOutside({ req }: { req: PermissionRequest }) {
  const changed = useChanged(req)
  const runs = req.toolName === 'Bash' || req.toolName === 'PowerShell'
  return (
    <div className="perm-outside">
      <p><strong>From a stranger’s report.</strong> {isQuestion(req) ? 'Don’t give away anything private in your answer.' : 'Somebody outside caused this request. Allow it only if you understand what it does.'}</p>
      {runs && changed && <p><strong>This can run code that Claude changed here.</strong> Look at what the command starts.</p>}
    </div>
  )
}

const isPlan = (r: PermissionRequest) => r.toolName === 'ExitPlanMode'

/** Which agent is asking, when it isn't Claude itself. */
function AskedBy({ req }: { req: PermissionRequest }) {
  const agent = useApp((s) => s.runtimes[req.sessionId]?.agents.find((a) => a.taskId === req.agent))
  if (!req.agent) return null
  return <div className="perm-desc">Asked by an agent{agent ? `: ${jsonOf(agent.description)}` : ''}</div>
}

/** "Allow Claude to …?" in plain words for the common tools. */
export const headline = (r: PermissionRequest): string => visible(headlineOf(r))
function headlineOf(r: PermissionRequest): string {
  if (r.elicit) return `${connectorLabel(r.elicit.server)} ${r.elicit.mode === 'url' ? 'wants you to open a page' : 'has a question for you'}`
  if (isQuestion(r)) return isIdeas((r.input.questions as Question[] | undefined) ?? []) ? 'Ideas from your designers' : 'Claude has a question for you'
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
  return `Allow Claude to use ${jsonOf(r.displayName ?? r.toolName)}?`
}

interface Question {
  question: string
  header?: string
  multiSelect?: boolean
  options: { label: string; description?: string }[]
}

const AS_SAID = 'As I said it'
const BEST = / \(Recommended\)$/
/** Suggestions from the studio's designers, as officeIdeas.ts writes them: the last choice is to go without. */
const isIdeas = (q: Question[]): boolean => q.length === 1 && q[0].header === 'Ideas' && !!q[0].multiSelect && q[0].options.length > 1 && q[0].options.at(-1)!.label === AS_SAID

/** Which of the designers' suggestions go in. The ones they recommend are ticked. */
function AskIdeas({ req, q }: { req: PermissionRequest; q: Question }) {
  const ideas = q.options.slice(0, -1)
  const [on, setOn] = useDraft<string[]>(req.requestId, 'ideas', ideas.filter((o) => BEST.test(o.label)).map((o) => o.label))
  const [words, setWords] = useDraft(req.requestId, 'words', '')
  const said = words.trim()
  const send = (list: string[]) => respond(req, { behavior: 'allow', updatedInput: { ...req.input, answers: { [q.question]: [...list, said].filter(Boolean).join(', ') } } })
  return (
    <>
      <fieldset className="q">
        <legend>{visible(q.question)}</legend>
        <div className="q-options">
          {ideas.map((o) => (
            <label key={o.label} className={`q-option idea ${on.includes(o.label) ? 'on' : ''}`}>
              <input type="checkbox" checked={on.includes(o.label)} onChange={() => setOn((l) => (l.includes(o.label) ? l.filter((x) => x !== o.label) : [...l, o.label]))} />
              <span>
                <span className="q-label">{visible(o.label.replace(BEST, ''))}</span>
                {BEST.test(o.label) && <span className="pill plain muted">Recommended</span>}
                <span className="q-desc">{visible(o.description ?? '')}</span>
              </span>
            </label>
          ))}
        </div>
        <input className="input" placeholder="In your own words (optional)" aria-label="Your own words about it" value={words} onChange={(e) => setWords(() => e.target.value)} />
      </fieldset>
      <div className="perm-actions">
        <button className="btn primary" disabled={!on.length && !said} onClick={() => send(ideas.map((o) => o.label).filter((l) => on.includes(l)))}>Build with these</button>
        <button className="btn" onClick={() => send([AS_SAID])}>{AS_SAID}</button>
        <span className="perm-desc">The work starts after your answer.</span>
      </div>
    </>
  )
}

function AskQuestions({ req }: { req: PermissionRequest }) {
  const questions = (req.input.questions as Question[] | undefined) ?? []
  const [picked, setPicked] = useDraft<Record<string, string[]>>(req.requestId, 'picked', {})
  const [other, setOther] = useDraft<Record<string, string>>(req.requestId, 'other', {})
  const toggle = (q: Question, label: string) =>
    setPicked((p) => {
      const cur = own(p, q.question) ?? []
      if (q.multiSelect) return { ...p, [q.question]: cur.includes(label) ? cur.filter((x) => x !== label) : [...cur, label] }
      return { ...p, [q.question]: [label] }
    })
  const given = questions.map((q) => [q.question, [...(own(picked, q.question) ?? []), own(other, q.question)?.trim()].filter(Boolean).join(', ')])
  const answers: Record<string, string> = Object.fromEntries(given.filter(([, a]) => a))
  const complete = given.every(([, a]) => a)
  if (isIdeas(questions)) return <AskIdeas req={req} q={questions[0]} />
  return (
    <>
      {questions.map((q) => (
        <fieldset key={q.question} className="q">
          <legend>{visible(q.question)}</legend>
          <div className="q-options">
            {q.options.map((o) => {
              const on = (own(picked, q.question) ?? []).includes(o.label)
              return (
                <button key={o.label} className={`q-option ${on ? 'on' : ''}`} onClick={() => toggle(q, o.label)} aria-pressed={on}>
                  <span className="q-label">{visible(o.label)}</span>
                  {o.description && <span className="q-desc">{visible(o.description)}</span>}
                </button>
              )
            })}
          </div>
          <input
            className="input"
            placeholder="Other answer (optional)"
            aria-label={`Other answer for: ${q.question}`}
            value={own(other, q.question) ?? ''}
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
  const names = [...new Set([...ask.order.filter((n) => Object.hasOwn(props, n)), ...Object.keys(props)])]
  const required = new Set(ask.schema?.required ?? [])
  const [values, setValues] = useDraft<Record<string, any>>(req.requestId, 'values', Object.fromEntries(names.map((n) => [n, props[n].default ?? (props[n].type === 'boolean' ? false : props[n].type === 'array' ? [] : '')])))
  const [problem, setProblem] = useState('')
  const set = (n: string, v: unknown) => {
    setValues((all) => ({ ...all, [n]: v }))
    setProblem('')
  }
  const send = () => {
    const out: [string, unknown][] = []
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
        out.push([n, x])
      } else out.push([n, p.format === 'date-time' && typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : v])
    }
    respond(req, { behavior: 'allow', updatedInput: Object.fromEntries(out) })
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
      <div className="perm-desc">{jsonOf(ask.message)}</div>
      {names.map((n) => {
        const p = props[n]
        const id = `ask-${req.requestId}-${n}`
        const many = p.type === 'array' ? choices(p.items) : null
        const one = choices(p)
        const label = `${jsonOf(p.title ?? n)}${required.has(n) || p.type === 'boolean' ? '' : ' (optional)'}`
        if (p.type === 'boolean') {
          return (
            <label key={n} className="check">
              <input type="checkbox" checked={!!values[n]} onChange={(e) => set(n, e.target.checked)} /> {label}
              {p.description && <span className="hint">{jsonOf(p.description)}</span>}
            </label>
          )
        }
        return (
          <div key={n} className="field" role={many ? 'group' : undefined} aria-label={many ? label : undefined}>
            {many ? <span className="field-label">{label}</span> : <label htmlFor={id}>{label}</label>}
            {many ? (
              many.map((o) => (
                <label key={o.value} className="check">
                  <input type="checkbox" checked={values[n].includes(o.value)} onChange={(e) => set(n, e.target.checked ? [...values[n], o.value] : values[n].filter((x: string) => x !== o.value))} /> {visible(o.label)}
                </label>
              ))
            ) : one ? (
              <select id={id} className="select" value={String(values[n])} onChange={(e) => set(n, e.target.value)}>
                <option value="">Choose…</option>
                {one.map((o) => (
                  <option key={o.value} value={o.value}>
                    {visible(o.label)}
                  </option>
                ))}
              </select>
            ) : (
              <input
                id={id}
                className="input"
                type={p.type === 'number' || p.type === 'integer' ? 'number' : own(INPUT_TYPE, p.format) ?? 'text'}
                step={p.type === 'number' ? 'any' : undefined}
                min={p.minimum}
                max={p.maximum}
                maxLength={p.maxLength}
                value={values[n]}
                onChange={(e) => set(n, e.target.value)}
              />
            )}
            {p.description && <span className="hint">{jsonOf(p.description)}</span>}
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
      <div className="perm-desc">{jsonOf(ask.message)}</div>
      <div className="perm-path ask-url">{jsonOf(ask.url)}</div>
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
  const seen = useMemo(() => visibleIn(req), [req])
  const rest = leftOut('ExitPlanMode', req.input)
  const [feedback, setFeedback] = useDraft(req.requestId, 'feedback', '')
  return (
    <>
      <div className="plan-body">
        {rest ? <Markdown text={String(seen.input.plan) || '(no plan text)'} whole /> : <Plain text={jsonOf(req.input)} />}
      </div>
      <Rest fields={rest} />
      <div className="perm-actions">
        <button className="btn primary" onClick={() => respond(req, { behavior: 'allow' })}>
          Approve plan
        </button>
        <input
          className="input perm-feedback"
          placeholder="Or say what to change, then press Enter"
          aria-label="What to change in the plan"
          value={feedback}
          onChange={(e) => { const text = e.target.value; setFeedback(() => text) }}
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

/** What a request says besides what its view shows. */
function Rest({ fields }: { fields: [string, unknown][] | null }) {
  if (!fields?.length) return null
  return (
    <ul className="perm-rest" aria-label="Also in this request">
      {fields.map(([k, v]) => {
        const f = fieldText(k, v)
        return <li key={k} className={f.warn ? 'warn' : ''}>{f.text}</li>
      })}
    </ul>
  )
}

/** Why it asks, and where. */
function Why({ req }: { req: PermissionRequest }) {
  return (
    <>
      {req.reason && <div className="perm-reason">{jsonOf(req.reason)}</div>}
      {req.blockedPath && <div className="perm-reason">{req.blockedOutside ? 'Outside the session’s folder' : 'File or folder'}: {jsonOf(req.blockedPath)}</div>}
    </>
  )
}

function ToolApproval({ req }: { req: PermissionRequest }) {
  const [feedback, setFeedback] = useDraft(req.requestId, 'feedback', '')
  const [showRaw, setShowRaw] = useState(false)
  const seen = useMemo(() => visibleIn(req), [req])
  const fields = useMemo(() => leftOut(req.toolName, req.input), [req])
  const { file_path, notebook_path, description: about } = seen.input as Record<string, unknown>
  const file = fields ? String(file_path ?? notebook_path ?? '') : ''
  const deny = () =>
    respond(req, { behavior: 'deny', message: feedback.trim() ? `The user denied this and said: ${feedback.trim()}` : undefined })
  const always = alwaysLabel(req)
  const outside = useOutside(req)
  const allowAlways = () => {
    const mode = (req.suggestions as any[]).find((x) => x?.type === 'setMode')?.mode
    pickMode(mode, useApp.getState().prefsFor(req.sessionId).permissionMode, () => {
      respond(req, { behavior: 'allow', always: true })
      // Keep the composer's mode menu truthful when the suggestion switches the session's mode.
      if (mode) useApp.getState().setPrefs(req.sessionId, { permissionMode: mode })
    })
  }
  // The CLI often repeats the file name as the description; skip it then.
  const said = seen.description ?? (fields && typeof about === 'string' ? about : null)
  const description = said && !(file && file.endsWith(said)) ? said : null
  const rest = fields && fields.filter(([k]) => !(k === 'description' && description === about))
  return (
    <>
      {description && <div className="perm-desc">{description}</div>}
      {file && <div className="perm-path" title={file}>{file}</div>}
      <div className="perm-body">
        {fields ? <ToolInput name={req.toolName} input={seen.input} /> : <CodeBlock code={jsonOf(req.input)} lang="json" first={null} wrap />}
      </div>
      <Rest fields={rest} />
      <Why req={req} />
      {showRaw && <pre className="tool-pre">{jsonOf(req.input)}</pre>}
      <div className="perm-actions">
        <button className={`btn ${outside ? '' : 'primary'}`} onClick={() => respond(req, { behavior: 'allow' })}>
          Allow once
        </button>
        {req.suggestions.length > 0 && !outside && (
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
          onChange={(e) => { const text = e.target.value; setFeedback(() => text) }}
          onKeyDown={(e) => e.key === 'Enter' && feedback.trim() && deny()}
        />
      </div>
      <div className="perm-links">
        <button className="link-btn" onClick={() => setShowRaw(!showRaw)}>
          {showRaw ? 'Hide raw request' : 'Show raw request'}
        </button>
        {!outside && <button className="link-btn" onClick={() => useApp.getState().openSettings('permissions')}>
          <SlidersHorizontal size={12} /> Choose what’s allowed without asking
        </button>}
      </div>
    </>
  )
}

/** What answers a question, from Claude or from a connector. Also on the player's computer in the office. */
export function QuestionAnswer({ req }: { req: PermissionRequest }) {
  const calm = useCalm(req.requestId)
  return (
    <div className="ask" onClickCapture={calm}>
      {!req.elicit ? <AskQuestions req={req} /> : req.elicit.mode === 'url' ? <ConnectorPage req={req} ask={req.elicit} /> : <ConnectorForm req={req} ask={req.elicit} />}
    </div>
  )
}

/** A request for a permission or a plan on the player's computer in the office: all that its card in the conversation has. */
export function RequestCard({ req, children }: { req: PermissionRequest; /** Who asks, on top of it. */ children?: ReactNode }) {
  return <Guard key={req.requestId} fallback={() => <>{children}<PlainRequest req={req} /></>}><Request req={req}>{children}</Request></Guard>
}

function Request({ req, children }: { req: PermissionRequest; children?: ReactNode }) {
  const calm = useCalm(req.requestId)
  const outside = useOutside(req)
  return (
    <section className={`perm-dock ${isPlan(req) ? 'plan' : 'tool'} ${outside ? 'outside' : ''}`} aria-label={headline(req)} onClickCapture={calm}>
      {children}
      <div className="perm-head">
        <ShieldQuestion size={16} />
        <span className="perm-headline">{headline(req)}</span>
      </div>
      {outside && <FromOutside req={req} />}
      <AskedBy req={req} />
      {isPlan(req) ? <PlanApproval req={req} /> : <ToolApproval req={req} />}
    </section>
  )
}

/** The approval popup docked above the message box for the session on screen. */
export function PermissionDock({ pending }: { pending: PermissionRequest[] }) {
  const req = pending[0]
  return req ? <Guard key={req.requestId} fallback={() => <PlainRequest req={req} />}><Dock pending={pending} /></Guard> : null
}

/** A request that can't be drawn still has to be answered: what it is as plain text, and the buttons. */
function PlainRequest({ req }: { req: PermissionRequest }) {
  const question = isQuestion(req)
  const calm = useCalm(req.requestId)
  const outside = useOutside(req)
  const shown = jsonOf(req.elicit ?? req.input)
  // Nobody should allow what they can't see.
  const allow = !question && typeof req.toolName === 'string' && !!req.input && typeof req.input === 'object' && shown !== UNSHOWABLE
  return (
    <div className="perm-dock-wrap">
      <section className="perm-dock tool" onClickCapture={calm} role="region" aria-label="Permission request" aria-live="assertive">
        <div className="perm-head">
          <ShieldQuestion size={16} />
          <span className="perm-headline">{question ? 'Claude has a question for you' : `Allow Claude to use ${jsonOf(req.toolName)}?`}</span>
        </div>
        {outside && <FromOutside req={req} />}
        <div className="perm-desc">This request can’t be shown properly. {shown === UNSHOWABLE ? 'So it can’t be allowed.' : 'Here it is as plain text.'}</div>
        <AskedBy req={req} />
        <Plain text={shown} />
        <Why req={req} />
        <div className="perm-actions">
          {allow && <button className={`btn ${outside ? '' : 'primary'}`} onClick={() => respond(req, { behavior: 'allow' })}>Allow once</button>}
          <button className={`btn ${question ? '' : 'danger'}`} onClick={() => respond(req, { behavior: 'deny', message: question && !req.elicit ? 'The question could not be shown to the user. Ask it in a message instead.' : undefined })}>{question ? 'Skip' : 'Deny'}</button>
        </div>
      </section>
    </div>
  )
}

function Dock({ pending }: { pending: PermissionRequest[] }) {
  const req = pending[0]
  const elsewhere = useAnswering((s) => !!req && s.ids.includes(req.requestId))
  const view = useApp((s) => s.view)
  /** The question that's answered here all the same, and in which view. */
  const [here, setHere] = useState('')
  const mine = `${req.requestId} ${view}`
  const folded = elsewhere && here !== mine && isQuestion(req)
  const kind = isQuestion(req) ? 'question' : isPlan(req) ? 'plan' : 'tool'
  const calm = useCalm(`${req?.requestId} ${folded}`)
  const outside = useOutside(req)
  return (
    <div className="perm-dock-wrap">
      <section
        className={`perm-dock ${kind} ${outside ? 'outside' : ''}`}
        role="region"
        aria-label="Permission request"
        aria-live="assertive"
        key={req.requestId}
        onClickCapture={calm}
        // Whoever has begun here isn't interrupted when it opens in the office too.
        onFocus={() => kind === 'question' && !folded && setHere(mine)}
      >
        <div className="perm-head">
          {kind === 'question' ? <MessageCircleQuestion size={16} /> : <ShieldQuestion size={16} />}
          <span className="perm-headline">{headline(req)}</span>
          {pending.length > 1 && <span className="pill plain muted">1 of {pending.length}</span>}
        </div>
        {outside && !folded && <FromOutside req={req} />}
        {folded ? (
          <div className="perm-actions">
            <span className="perm-desc">It’s open on your computer in the office.</span>
            <button className="btn small" onClick={() => setHere(mine)}>Answer it here</button>
          </div>
        ) : <AskedBy req={req} />}
        {folded ? null : kind === 'question' ? <QuestionAnswer req={req} /> : kind === 'plan' ? <PlanApproval req={req} /> : <ToolApproval req={req} />}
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
  const desk = useOfficeDesk((s) => s.sessions)
  // Under a page or a window, nobody sees the office's own sign.
  const covered = useApp((s) => settingsOpen || !!s.outreachPage || !!s.projectDialog || !!s.whatsNew)

  const waiting = Object.values(runtimes)
    .flatMap((rt) => rt.pending)
    .filter((p) => (settingsOpen || p.sessionId !== activeId) && !hidden[p.requestId] && (covered || !atDesk(p, desk)))
    .sort((a, b) => a.createdAt - b.createdAt)
  const shown = waiting.slice(0, 3)
  // When one goes or comes, the others move.
  const calm = useCalm(shown.map((p) => p.requestId).join(' '))
  if (!waiting.length) return null

  const open = (p: PermissionRequest) => {
    useApp.setState({ settingsOpen: false })
    useApp.getState().openSession(p.sessionId)
  }

  return (
    <div className="perm-alerts" onClickCapture={calm} role="region" aria-label="Requests from other sessions">
      {shown.map((p) => {
        const alert = { p, title: sessions.find((s) => s.id === p.sessionId)?.title ?? 'New session', onHide: () => setHidden((h) => ({ ...h, [p.requestId]: true })), onOpen: () => open(p) }
        return <Guard key={p.requestId} fallback={() => <Alert {...alert} plain />}><Alert {...alert} /></Guard>
      })}
      {waiting.length > shown.length && <div className="perm-alert-more">{waiting.length - shown.length} more waiting</div>}
    </div>
  )
}

/** One of the popups. `plain` is for a request that can't be drawn: it can only be opened. */
function Alert({ p, title, plain, onHide, onOpen }: { p: PermissionRequest; title: string; plain?: boolean; onHide: () => void; onOpen: () => void }) {
  const outside = useOutside(p)
  // What a stranger's report leads to is only allowed where all of it can be read.
  const needsView = plain || outside || !fitsPopup(p.toolName, p.input)
  const summary = plain || isQuestion(p) || isPlan(p) ? '' : visible(toolSummary(p.toolName, p.input))
  return (
    <div className="perm-alert" role="alert">
      <div className="perm-alert-head">
        <ShieldQuestion size={14} />
        <span className="perm-alert-session" title={title}>
          {title}
        </span>
        <button className="icon-btn" aria-label="Hide this popup (the request keeps waiting)" title="Hide (the request keeps waiting)" onClick={onHide}>
          <X size={13} />
        </button>
      </div>
      {outside && <div className="perm-alert-outside">From a stranger’s report</div>}
      <div className="perm-alert-title">{plain ? 'Claude is waiting for your answer' : headline(p)}</div>
      {!plain && <AskedBy req={p} />}
      {summary && <pre className={`perm-alert-summary ${needsView ? '' : 'whole'}`}>{summary}</pre>}
      {!needsView && <Why req={p} />}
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
        <button className={`btn small ${needsView ? 'primary' : ''}`} onClick={onOpen}>
          <ExternalLink size={12} /> {needsView ? 'Open to answer' : 'Open'}
        </button>
      </div>
    </div>
  )
}

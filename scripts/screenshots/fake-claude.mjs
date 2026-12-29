// A stand-in for the `claude` CLI, used only to take README screenshots with made-up data.
// It speaks just enough of the stream-json protocol for Switchboard: initialize, get_usage,
// mcp_status, interrupt, and scripted turns. What the message says decides which one plays (see the
// end of the file). `plugin list` prints what seed.mjs made up.
import './date.cjs'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { createInterface } from 'node:readline'

const args = process.argv.slice(2)
if (args.includes('--version')) {
  console.log('2.3.0 (Claude Code)')
  process.exit(0)
}

// seed.mjs writes each demo account's identity, plan usage, connectors and plugins into its config folder.
const seeded = (name, or) => {
  try {
    return JSON.parse(readFileSync(join(process.env.CLAUDE_CONFIG_DIR ?? '', name), 'utf8'))
  } catch {
    return or
  }
}
const profile = { email: 'demo@example.com', organization: null, subscriptionType: 'max', fiveHour: 20, sevenDay: 30, ...seeded('demo-account.json', {}) }
const extensions = seeded('demo-extensions.json', { connectors: [], plugins: [], offers: [], commands: [] })
if (args[0] === 'plugin') {
  console.log(JSON.stringify(args.includes('--available') ? { installed: extensions.plugins, available: extensions.offers } : extensions.plugins))
  process.exit(0)
}

const flag = (name) => {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : null
}
const sessionId = flag('--resume') ?? flag('--session-id') ?? randomUUID()
const permissionMode = flag('--permission-mode') ?? 'default'
const model = 'claude-opus-5-6'

const out = (o) => process.stdout.write(JSON.stringify(o) + '\n')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const inHours = (h) => new Date(Date.now() + h * 3600_000).toISOString()

const waiting = new Map()
let inited = false
/** The studio's people, when a session belongs to the office. */
let team = []

function respond(requestId, response) {
  out({ type: 'control_response', response: { subtype: 'success', request_id: requestId, response } })
}

function ask(request) {
  const request_id = randomUUID()
  out({ type: 'control_request', request_id, request })
  return new Promise((resolve) => waiting.set(request_id, resolve))
}

function init() {
  if (inited) return
  inited = true
  out({ type: 'system', subtype: 'init', model, permissionMode, session_id: sessionId, tools: [], cwd: process.cwd() })
}

async function streamText(text) {
  out({ type: 'stream_event', session_id: sessionId, parent_tool_use_id: null, event: { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } } })
  for (const word of text.split(/(?<= )/)) {
    out({ type: 'stream_event', session_id: sessionId, parent_tool_use_id: null, event: { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: word } } })
    await sleep(15)
  }
}

const usage = { input_tokens: 2400, output_tokens: 610, cache_read_input_tokens: 48200, cache_creation_input_tokens: 1900 }
const ev = (event) => out({ type: 'stream_event', session_id: sessionId, parent_tool_use_id: null, event })
const system = (subtype, extra = {}) => out({ type: 'system', subtype, session_id: sessionId, ...extra })

/**
 * One API message, in the order the real CLI sends it: message_start, the streamed text,
 * the assistant message (whose usage only has partial output counts), then message_delta
 * with the final usage.
 */
async function apiMessage(content, text, outputTokens = usage.output_tokens) {
  const id = `msg_${randomUUID()}`
  ev({ type: 'message_start', message: { id, role: 'assistant', model, usage: { ...usage, output_tokens: 1 } } })
  if (text) await streamText(text)
  out({ type: 'assistant', session_id: sessionId, parent_tool_use_id: null, message: { id, role: 'assistant', model, content, usage: { ...usage, output_tokens: 5 } } })
  ev({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: outputTokens } })
}

const WEB = 'C:\\code\\acme-web\\src'
const newId = () => `toolu_${randomUUID().slice(0, 12)}`
/** What a tool call came back with. */
const got = (id, content, agent = null, extra = {}, failed = false) => out({ type: 'user', session_id: sessionId, parent_tool_use_id: agent, uuid: randomUUID(), message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content, is_error: failed }] }, ...extra })
const finish = (result, started, extra = {}) => out({ type: 'result', subtype: 'success', is_error: false, duration_ms: Date.now() - started, num_turns: 2, result, session_id: sessionId, ...extra })

/** Say something, use a tool and get its result. Without a result Claude is still at it. */
async function step(words, name, input, result, outputTokens) {
  const id = newId()
  await apiMessage([...(words ? [{ type: 'text', text: words }] : []), { type: 'tool_use', id, name, input }], words, outputTokens)
  if (result === null) return
  await sleep(700)
  got(id, result)
}

/** Do what an edit says, in the demo's own files only. */
function save(name, { file_path, content, old_string, new_string }) {
  if (!seeded('demo-account.json', null) || !['Write', 'Edit'].includes(name)) return
  try {
    mkdirSync(dirname(file_path), { recursive: true })
    writeFileSync(file_path, name === 'Write' ? content : readFileSync(file_path, 'utf8').replace(old_string, new_string))
  } catch {
    /* then the picture does without */
  }
}

/** Something agents do: a thought, a tool, and what came back (null: they're still at it). */
/** Whether the studio's router has a rule, which Switchboard then checks before each call. */
const ruled = !!(process.env.HTTPS_PROXY ?? process.env.https_proxy)
const refused = async ({ type, task }, name, input) => {
  if (!ruled || !name.startsWith('Web')) return null
  const said = await ask({ subtype: 'hook_callback', callback_id: 'before', input: { hook_event_name: 'PreToolUse', tool_name: name, tool_input: input, agent_type: type, agent_id: task, cwd: process.cwd() } })
  return said?.hookSpecificOutput?.permissionDecision === 'deny' ? said.hookSpecificOutput.permissionDecisionReason : null
}
async function work(agent, steps, { wait, context, write = false, job = {}, seen = () => {} }) {
  let uses = 0
  const from = (content) => out({ type: 'assistant', session_id: sessionId, parent_tool_use_id: agent, uuid: randomUUID(), message: { id: `msg_${randomUUID()}`, role: 'assistant', model, content, usage: { input_tokens: 4, output_tokens: 420, cache_read_input_tokens: (context += 5200), cache_creation_input_tokens: 2600 } } })
  for (const [thought, name, input, result] of steps) {
    await sleep(wait)
    from([{ type: 'thinking', thinking: thought }])
    await sleep(1300)
    const id = newId()
    from([{ type: 'tool_use', id, name, input }])
    seen(++uses, context)
    const no = await refused(job, name, input)
    if (no) {
      got(id, no, agent, {}, true)
      continue
    }
    if (result === null) return false
    await sleep(700)
    if (write) save(name, input)
    got(id, result, agent)
  }
  return true
}

/** A picture that pages.mjs made. */
const picture = (name) => {
  try {
    return [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: readFileSync(join(process.env.CLAUDE_CONFIG_DIR ?? '', '../../pages', `${name}.png`)).toString('base64') } }]
  } catch {
    return 'Saved.'
  }
}

/** A turn that starts a background shell, ends, then carries on by itself when it finishes. */
async function backgroundTurn() {
  init()
  const started = Date.now()
  system('session_state_changed', { state: 'running' })
  const toolId = `toolu_${randomUUID().slice(0, 12)}`
  await apiMessage([{ type: 'tool_use', id: toolId, name: 'Bash', input: { command: 'npm run build', run_in_background: true } }], '', 120)
  const taskId = `b${randomUUID().slice(0, 8)}`
  system('background_tasks_changed', { tasks: [{ task_id: taskId, description: 'npm run build' }] })
  system('task_started', { task_id: taskId, description: 'npm run build', is_backgrounded: true })
  out({ type: 'user', session_id: sessionId, parent_tool_use_id: null, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: toolId, content: `Command running in background with ID: ${taskId}` }] } })
  await apiMessage([{ type: 'text', text: 'STARTED' }], 'STARTED', 300)
  out({ type: 'result', subtype: 'success', is_error: false, duration_ms: Date.now() - started, num_turns: 2, result: 'STARTED', session_id: sessionId })
  system('session_state_changed', { state: 'idle' })
  await sleep(Number(process.env.FAKE_BG_MS || 3000))
  system('task_notification', { task_id: taskId, status: 'completed', summary: 'Build finished' })
  system('background_tasks_changed', { tasks: [] })
  system('session_state_changed', { state: 'running' })
  const again = Date.now()
  await apiMessage([{ type: 'text', text: 'FINISHED' }], 'FINISHED', 200)
  out({ type: 'result', subtype: 'success', is_error: false, duration_ms: Date.now() - again, num_turns: 1, result: 'FINISHED', session_id: sessionId })
  system('session_state_changed', { state: 'idle' })
}

/**
 * The studio at work: the manager hands out jobs, and five people think, write and run things. The
 * last step of each never ends, so they're still at it when the picture is taken.
 */
async function officeTurn(team, text) {
  init()
  // The project page looks at the real files, so these are where the session works.
  const SRC = join(process.cwd(), 'src')
  const HELP = join(process.cwd(), 'help', 'dark-mode.md')
  const cast = [
    ['programmer', 'Write the dark mode switch', [
      ['The theme has to be set before the first paint, or the page flashes white. So a small script in `index.html` sets it, and React only reads it.', 'Read', { file_path: `${SRC}\\pages\\Settings.tsx` }, '1\texport function Settings() {\n2\t  const user = useUser()\n3\t  return <Page title="Settings">…</Page>\n4\t}'],
      ['One hook for all of it: read the stored choice, fall back to the system, write it back.', 'Write', { file_path: `${SRC}\\hooks\\useTheme.ts`, content: "import { useEffect, useState } from 'react'\n\nexport type Theme = 'light' | 'dark' | 'system'\n\nexport function useTheme() {\n  const [theme, setTheme] = useState<Theme>(load)\n  useEffect(() => {\n    localStorage.setItem('theme', theme)\n    apply(theme)\n  }, [theme])\n  return [theme, setTheme] as const\n}\n" }, 'File created successfully.'],
      ['Three choices, not two: people who follow the system want to keep doing that.', 'Edit', { file_path: `${SRC}\\pages\\Settings.tsx`, old_string: '  return <Page title="Settings">', new_string: '  const [theme, setTheme] = useTheme()\n  return <Page title="Settings">\n    <ThemePicker value={theme} onChange={setTheme} />' }, 'The file has been updated.'],
      ['Now I want to see it work before I say it does.', 'Bash', { command: 'npm run typecheck && npm test -- settings', description: 'Run the settings tests' }, null]
    ]],
    ['ui', 'Pick the dark colours', [
      ['Dark isn’t light turned around. Surfaces get lighter as they come forward, and the accent needs less colour.', 'Write', { file_path: `${SRC}\\styles\\dark.css`, content: ":root[data-theme='dark'] {\n  --bg: #16181d;\n  --surface: #1e2128;\n  --raised: #282c35;\n  --text: #e6e8ec;\n  --muted: #7d8593;\n  --accent: #7aa2f7;\n}\n" }, 'File created successfully.'],
      ['The grey text is at 4.1 to 1. It needs 4.5, so a little lighter.', 'Edit', { file_path: `${SRC}\\styles\\dark.css`, old_string: '  --muted: #7d8593;', new_string: '  --muted: #949cab;' }, 'The file has been updated.'],
      ['Borders should be quiet. One step above the surface is enough.', 'Edit', { file_path: `${SRC}\\styles\\dark.css`, old_string: '  --text: #e6e8ec;', new_string: '  --line: #2c313b;\n  --text: #e6e8ec;' }, null]
    ]],
    ['artist2d', 'Draw the sun and moon icon', [
      ['It has to read at 16 pixels: one round shape for both, half sun and half moon.', 'Write', { file_path: `${SRC}\\icons\\sun-moon.svg`, content: '<svg viewBox="0 0 16 16" fill="none">\n  <circle cx="8" cy="8" r="3.5" fill="#f6c945"/>\n  <path d="M8 1v2M8 13v2M1 8h2M13 8h2" stroke="#f6c945"/>\n</svg>\n' }, 'File created successfully.'],
      ['Let me look at it sixteen times as big.', 'mcp__browser__take_screenshot', { url: 'sun-moon.svg', width: 256 }, picture('icon')],
      ['The rays blur at this size. Four instead of eight, each on a whole pixel.', 'Edit', { file_path: `${SRC}\\icons\\sun-moon.svg`, old_string: '  <path d="M8 1v2M8 13v2M1 8h2M13 8h2" stroke="#f6c945"/>', new_string: '  <path d="M7 1h1v2H7zM7 13h1v2H7zM1 7h2v2H1z" fill="#f6c945"/>' }, null]
    ]],
    ['writer', 'Explain dark mode in the help', [
      ['People look for this under “appearance”, so that word goes in the first line.', 'Write', { file_path: HELP, content: '# Dark mode\n\nChange the appearance of Acme under\n**Settings > Appearance**.\n\n- **Light** and **Dark** stay as they are.\n- **System** follows your computer.\n' }, 'File created successfully.'],
      ['Say what “System” does with an example. Nobody guesses it from the name.', 'Edit', { file_path: HELP, old_string: '- **System** follows your computer.', new_string: '- **System** follows your computer: if it\n  turns dark at sunset, so does Acme.' }, null]
    ]],
    ['researcher', 'Look up the contrast rules', [
      ['Small text needs 4.5 to 1 and large text 3 to 1. Do icons count?', 'WebFetch', { url: 'https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum' }, 'Contrast (Minimum), level AA\n\nText: at least 4.5:1\nLarge text: at least 3:1\nLogos: no requirement'],
      ['They do: 3 to 1 for everything you need to understand the page. Noor should know that.', 'WebSearch', { query: 'WCAG non-text contrast icons 3:1' }, null]
    ]],
    ['tester', 'Test the dark mode switch', [
      ['What breaks first? Reloading the page. The choice has to survive that.', 'Write', { file_path: `${SRC}\\hooks\\useTheme.test.ts`, content: "import { renderHook, act } from '@testing-library/react'\nimport { useTheme } from './useTheme'\n\ntest('remembers the choice', () => {\n  const first = renderHook(useTheme)\n  act(() => first.result.current[1]('dark'))\n  const second = renderHook(useTheme)\n  expect(second.result.current[0]).toBe('dark')\n})\n" }, 'File created successfully.'],
      ['And once with a system that turns dark while the page is open.', 'Bash', { command: 'npm test -- useTheme', description: 'Run the theme tests' }, null]
    ]]
  ]
  if (ruled) {
    // The router lets nobody go everywhere, so these two hear a no and go on without it.
    const steps = (role) => cast.find(([r]) => r === role)[2]
    steps('writer').unshift(['How do others explain it?', 'WebFetch', { url: 'https://plain-words.example/dark-mode' }, ''])
    steps('researcher').splice(1, 1, ['Somebody measured this for icons.', 'WebFetch', { url: 'https://contrast-lab.example/icons' }, ''], ['Then the rules themselves again, about everything that isn’t text.', 'WebFetch', { url: 'https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast' }, null])
  }
  const asked = { artist2d: /icon/, tester: /tests/ }
  const jobs = cast.filter(([role]) => asked[role]?.test(text) ?? true).map(([role, description, steps]) => ({ type: team.find((t) => t.endsWith(`-${role}`)), description, steps, id: newId() })).filter((j) => j.type)
  system('session_state_changed', { state: 'running' })
  const plan = asked.tester.test(text)
    ? 'Mia writes the switch, Noor picks the colours, Tomás writes the help page, Ines looks up the rules and Ada tests it all.'
    : 'Mia writes the switch, Noor picks the colours, Léo draws the icon, Tomás writes the help page and Ines looks up the rules. Ada tests it once it’s all in.'
  await apiMessage([{ type: 'text', text: plan }, ...jobs.map((j) => ({ type: 'tool_use', id: j.id, name: 'Agent', input: { subagent_type: j.type, description: j.description, prompt: `${j.description} for the settings page.` } }))], plan, 480)
  await Promise.all(jobs.map(async (j, n) => {
    // The studio only counts a job once its hook let it through.
    const input = { subagent_type: j.type, description: j.description, prompt: j.description }
    await ask({ subtype: 'hook_callback', callback_id: 'before', tool_use_id: j.id, input: { hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_use_id: j.id, tool_input: input, cwd: process.cwd() } })
    j.task = `a${randomUUID().slice(0, 8)}`
    system('task_started', { task_id: j.task, tool_use_id: j.id, description: j.description, subagent_type: j.type, is_backgrounded: false })
    // Mia, who comes first, takes longest.
    return work(j.id, j.steps, { wait: n ? 600 + n * 100 : 1700, context: 21_000 + n * 4000, write: true, job: j })
  }))
}

/** Three agents look for problems while Claude fixes what they find. Two of them, and Claude, never get done. */
async function agentsTurn() {
  init()
  system('session_state_changed', { state: 'running' })
  const agents = [
    ['Walk through the pages with a keyboard', 'Go through every page with only the keyboard. List where focus gets lost, stuck or can’t be seen.', [
      ['The dialogs first: that’s where focus usually gets out.', 'Grep', { pattern: 'role="dialog"', path: WEB }, `${WEB}\\components\\Modal.tsx\n${WEB}\\components\\Drawer.tsx`],
      ['Tab leaves the dialog and lands on the page behind it.', 'Read', { file_path: `${WEB}\\components\\Modal.tsx` }, 'export function Modal({ open, children }) {']
    ]],
    ['Check labels and errors in the forms', 'Find inputs without a label, and errors that a screen reader doesn’t announce.', [
      ['Every input should have a label, not only a placeholder.', 'Grep', { pattern: '<input', path: `${WEB}\\components` }, `${WEB}\\components\\Field.tsx\n${WEB}\\components\\SearchBox.tsx`],
      ['The search box only has a placeholder.', 'Read', { file_path: `${WEB}\\components\\SearchBox.tsx` }, 'export function SearchBox() {\n  return <input placeholder="Search" />\n}'],
      ['Now the errors: do they reach a screen reader?', 'Grep', { pattern: 'role="alert"', path: `${WEB}\\components` }, null]
    ]],
    ['Measure the contrast of every colour', 'Open each page in light and dark, and list text below 4.5 to 1.', [
      ['The dashboard has the most colours, so I start there.', 'mcp__playwright__browser_navigate', { url: 'http://localhost:5173/invoices' }, 'Opened http://localhost:5173/invoices'],
      ['The grey dates look faint.', 'mcp__playwright__browser_take_screenshot', { filename: 'contrast-invoices.png' }, picture('light')],
      ['4.4 to 1 for the dates. Just under.', 'mcp__playwright__browser_take_screenshot', { filename: 'contrast-dark.png' }, null]
    ]]
  ].map(([description, prompt, steps]) => ({ description, prompt, steps, id: newId(), task: `a${randomUUID().slice(0, 8)}` }))
  const intro = 'Three agents go through the pages, the forms and the colours. I’ll fix what they find as it comes in.'
  await apiMessage([{ type: 'text', text: intro }, ...agents.map((a) => ({ type: 'tool_use', id: a.id, name: 'Agent', input: { subagent_type: 'general-purpose', description: a.description, prompt: a.prompt, run_in_background: true } }))], intro, 410)
  const tasks = new Map(agents.map((a) => [a.task, a.description]))
  const list = () => system('background_tasks_changed', { tasks: [...tasks].map(([task_id, description]) => ({ task_id, description })) })
  for (const a of agents) {
    got(a.id, `Async agent launched successfully.\nagentId: ${a.task}`, null, { tool_use_result: { status: 'async_launched', agentId: a.task } })
    system('task_started', { task_id: a.task, tool_use_id: a.id, description: a.description, subagent_type: 'general-purpose', is_backgrounded: true })
  }
  list()
  agents.forEach((a, n) => {
    const usage = (uses, tokens) => ({ usage: { total_tokens: tokens * uses, tool_uses: uses } })
    work(a.id, a.steps, { wait: 500 + n * 350, context: 18_000 + n * 3000, seen: (uses, tokens) => system('task_progress', { task_id: a.task, tool_use_id: a.id, description: a.description, ...usage(uses, tokens) }) }).then((done) => {
      if (!done) return
      tasks.delete(a.task)
      system('task_notification', { task_id: a.task, tool_use_id: a.id, status: 'completed', summary: `${a.description}: done`, ...usage(a.steps.length, 28_400) })
      list()
    })
  })
  await sleep(5500)
  await step('The dialog lets go of the keyboard. It should keep focus inside, and give it back when it closes.', 'Edit', { file_path: `${WEB}\\components\\Modal.tsx`, old_string: '  return open ? <div role="dialog">{children}</div> : null', new_string: "  const ref = useFocusTrap(open)\n  return open ? (\n    <div role=\"dialog\" aria-modal=\"true\" ref={ref}>\n      {children}\n    </div>\n  ) : null" }, 'The file has been updated.')
  await step('', 'Write', { file_path: `${WEB}\\hooks\\useFocusTrap.ts`, content: "import { useEffect, useRef } from 'react'\n\nexport function useFocusTrap(on: boolean) {\n  const ref = useRef<HTMLDivElement>(null)\n  useEffect(() => {\n    if (!on) return\n    const before = document.activeElement as HTMLElement\n    ref.current?.focus()\n    return () => before?.focus()\n  }, [on])\n  return ref\n}\n" }, 'File created successfully.')
  await step('Next, the search box gets a real label.', 'Edit', { file_path: `${WEB}\\components\\SearchBox.tsx`, old_string: '  return <input placeholder="Search" />', new_string: '  return <input aria-label="Search invoices" placeholder="Search" />' }, null)
}

/** Claude asks something, then shows its plan. */
async function questionTurn() {
  init()
  const started = Date.now()
  const askFor = async (words, name, input) => {
    const id = newId()
    await apiMessage([...(words ? [{ type: 'text', text: words }] : []), { type: 'tool_use', id, name, input }], words, 380)
    const answer = await ask({ subtype: 'can_use_tool', tool_name: name, tool_use_id: id, input, requires_user_interaction: true })
    got(id, answer?.behavior === 'allow' ? 'The user agreed.' : 'The user wants something else.')
  }
  await askFor('Your staff can sign in, but customers can’t yet. One question before I plan this.', 'AskUserQuestion', {
    questions: [
      { question: 'How should customers sign in?', header: 'Sign-in', options: [
        { label: 'A link by email', description: 'No password to forget: they open it and are in.' },
        { label: 'Email and password', description: 'Familiar, but you look after the passwords.' },
        { label: 'Google or Microsoft', description: 'One click for most offices.' }
      ] }
    ]
  })
  await askFor('', 'ExitPlanMode', {
    plan: '### Customers sign in with a link\n\n1. **The link.** `POST /sign-in` makes a token that works once and for 15 minutes, and emails it. Only its hash is stored.\n2. **The session.** Opening the link trades the token for a cookie that lasts 30 days.\n3. **Their invoices.** `/my/invoices` uses the table you have. The server only ever looks up the customer’s own.\n4. **Tests.** Used, old and made-up links, and one customer asking for another’s invoice.\n\nNothing changes for your staff. About nine files, no new packages.'
  })
  const answer = 'Customers can sign in with a link from their email.'
  await apiMessage([{ type: 'text', text: answer }], answer, 200)
  finish(answer, started)
}

const GUIDE = 'C:\\code\\docs-site\\guides\\v3'
/** Two pages into the job, the account has nothing left. Switchboard goes on with another one: carryOnTurn. */
async function limitTurn() {
  init()
  const started = Date.now()
  system('session_state_changed', { state: 'running' })
  await step('Sign-in first: every app has to change that.', 'Write', { file_path: `${GUIDE}\\sign-in-tokens.md`, content: '# Sign-in tokens\n\nTokens now last an hour instead of a year.\n\n## Before\n\n    Authorization: Token abc\n\n## After\n\n    Authorization: Bearer abc\n\nAsk for a new one with `POST /tokens/refresh`.\n' }, 'File created successfully.')
  await step('', 'Write', { file_path: `${GUIDE}\\webhook-signatures.md`, content: '# Webhook signatures\n\nEvery webhook is signed. Check the signature\nbefore you trust what’s in it.\n\n    Acme-Signature: t=1766000000,v1=5257a8…\n' }, 'File created successfully.')
  await sleep(500)
  const resetsAt = Math.ceil(Date.now() / 3600_000 + 1) * 3600
  const words = `You've hit your limit · resets ${new Date(resetsAt * 1000).toLocaleTimeString('en-US', { hour: 'numeric' }).toLowerCase().replace(' ', '')}`
  out({ type: 'rate_limit_event', session_id: sessionId, rate_limit_info: { status: 'rejected', resetsAt, rateLimitType: 'five_hour' } })
  out({ type: 'assistant', session_id: sessionId, parent_tool_use_id: null, error: 'rate_limit', message: { id: `msg_${randomUUID()}`, role: 'assistant', model: '<synthetic>', content: [{ type: 'text', text: words }], usage: {} } })
  finish(words, started, { is_error: true })
}

async function carryOnTurn() {
  init()
  const started = Date.now()
  system('session_state_changed', { state: 'running' })
  await step('Two pages are done. That leaves the error codes.', 'Write', { file_path: `${GUIDE}\\error-codes.md`, content: '# Error codes\n\nErrors have a code you can rely on, next to\nthe text for people.\n\n    { "code": "invoice_not_found",\n      "message": "There is no invoice 2041." }\n\nThe texts can change. The codes won’t.\n' }, 'File created successfully.')
  await step('', 'Edit', { file_path: `${GUIDE}\\index.md`, old_string: '## Breaking changes\n', new_string: '## Breaking changes\n\n- [Sign-in tokens](sign-in-tokens.md)\n- [Webhook signatures](webhook-signatures.md)\n- [Error codes](error-codes.md)\n' }, 'The file has been updated.')
  const answer = 'The upgrade guide is written: a page each for **sign-in tokens**, **webhook signatures** and **error codes**, all with a before and an after. The overview links to them.'
  await apiMessage([{ type: 'text', text: answer }], answer, 260)
  finish(answer, started)
  system('session_state_changed', { state: 'idle' })
}

/** Somebody in the office thinks up their desk. {} leaves it the way the dice had it. */
function deskTurn() {
  out({ type: 'result', subtype: 'success', is_error: false, duration_ms: 10, num_turns: 1, result: '{}', session_id: sessionId, usage: { input_tokens: 700, output_tokens: 300 } })
}

async function turn() {
  init()
  const started = Date.now()
  const intro = "I'll run the test suite first to see what's failing."
  const toolId = `toolu_${randomUUID().slice(0, 12)}`
  const input = { command: 'npm test -- --run src/billing', description: 'Run the billing tests' }
  await apiMessage([{ type: 'text', text: intro }, { type: 'tool_use', id: toolId, name: 'Bash', input }], intro, 610)
  const decision = await ask({
    subtype: 'can_use_tool',
    tool_name: 'Bash',
    tool_use_id: toolId,
    input,
    description: 'Run the billing tests',
    permission_suggestions: [{ type: 'addRules', rules: [{ toolName: 'Bash', ruleContent: 'npm test:*' }], behavior: 'allow', destination: 'localSettings' }]
  })
  const allowed = decision?.behavior === 'allow'
  out({
    type: 'user',
    session_id: sessionId,
    parent_tool_use_id: null,
    message: {
      role: 'user',
      content: [
        {
          type: 'tool_result',
          tool_use_id: toolId,
          is_error: !allowed,
          content: allowed
            ? ' ✓ src/billing/invoice.test.ts (14 tests)\n ✗ src/billing/proration.test.ts (1 failed)\n\n  Expected 1666, received 1667'
            : 'The user denied this command.'
        }
      ]
    }
  })
  const answer = allowed
    ? 'One failure: `prorate()` rounds half-cents up, so a mid-cycle upgrade bills one cent too much. Switching it to banker\'s rounding fixes the test.'
    : "OK, I won't run the tests. Tell me how you'd like to check the change instead."
  await apiMessage([{ type: 'text', text: answer }], answer, 240)
  out({ type: 'result', subtype: 'success', is_error: false, duration_ms: Date.now() - started, num_turns: 2, result: answer, session_id: sessionId })
}

const rl = createInterface({ input: process.stdin })
rl.on('line', (line) => {
  let m
  try {
    m = JSON.parse(line)
  } catch {
    return
  }
  if (m.type === 'control_response') {
    const r = m.response ?? {}
    waiting.get(r.request_id)?.(r.response)
    waiting.delete(r.request_id)
    return
  }
  if (m.type === 'control_request') {
    const sub = m.request?.subtype
    if (sub === 'initialize') {
      team = Object.keys(m.request.agents ?? {})
      respond(m.request_id, {
        commands: extensions.commands,
        account: { email: profile.email, organization: profile.organization, subscriptionType: profile.subscriptionType, tokenSource: 'claude.ai' },
        models: [
          { value: 'default', resolvedModel: 'claude-opus-5-6', displayName: 'Default (recommended)', description: 'Opus 5.6 for most work', supportsEffort: true, supportedEffortLevels: ['low', 'medium', 'high', 'xhigh', 'max'], supportsFastMode: true },
          { value: 'opus', resolvedModel: 'claude-opus-5-6', displayName: 'Opus 5.6', description: 'Most capable for complex work', supportsEffort: true, supportedEffortLevels: ['low', 'medium', 'high', 'xhigh', 'max'], supportsFastMode: true },
          { value: 'sonnet', resolvedModel: 'claude-sonnet-5-6', displayName: 'Sonnet 5.6', description: 'Fast and capable for everyday work', supportsEffort: true, supportedEffortLevels: ['low', 'medium', 'high', 'xhigh', 'max'] },
          { value: 'claude-fable-5-2', resolvedModel: 'claude-fable-5-2', displayName: 'Fable 5.2', description: 'For the hardest problems', supportsEffort: true, supportedEffortLevels: ['low', 'medium', 'high', 'xhigh', 'max'] },
          { value: 'haiku', resolvedModel: 'claude-haiku-5-5', displayName: 'Haiku 5.5', description: 'Fastest for quick answers', supportsEffort: true, supportedEffortLevels: ['low', 'medium', 'high', 'xhigh', 'max'] },
          { value: 'claude-opus-5-5', resolvedModel: 'claude-opus-5-5', displayName: 'Opus 5.5', description: 'Previous Opus', supportsEffort: true, supportedEffortLevels: ['low', 'medium', 'high', 'xhigh', 'max'] }
        ]
      })
    } else if (sub === 'get_usage') {
      respond(m.request_id, {
        subscription_type: profile.subscriptionType,
        rate_limits_available: true,
        rate_limits: {
          five_hour: { utilization: profile.fiveHour, resets_at: inHours(2.4) },
          seven_day: { utilization: profile.sevenDay, resets_at: inHours(80) }
        }
      })
    } else if (sub === 'mcp_status') {
      respond(m.request_id, { mcpServers: extensions.connectors })
    } else {
      respond(m.request_id, {})
    }
    return
  }
  if (m.type === 'user') {
    const c = m.message?.content
    const text = typeof c === 'string' ? c : (c ?? []).map((b) => b.text ?? '').join(' ')
    if (/^Design the desk/.test(text)) deskTurn()
    else if (team.length && !/customers sign in/i.test(text)) officeTurn(team, text)
    else if (/^Continue from where you left off/.test(text)) carryOnTurn()
    else if (/a page for each/i.test(text)) limitTurn()
    else if (/split it up/i.test(text)) agentsTurn()
    else if (/customers sign in/i.test(text)) questionTurn()
    else if (/background/i.test(text)) backgroundTurn()
    else turn()
  }
})
rl.on('close', () => process.exit(0))

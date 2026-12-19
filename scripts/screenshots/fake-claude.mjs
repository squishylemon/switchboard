// A stand-in for the `claude` CLI, used only to take README screenshots with made-up data.
// It speaks just enough of the stream-json protocol for Switchboard: initialize, get_usage,
// interrupt, and one scripted turn that asks for permission to run a command.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { createInterface } from 'node:readline'

const args = process.argv.slice(2)
if (args.includes('--version')) {
  console.log('2.3.0 (Claude Code)')
  process.exit(0)
}

// seed.mjs writes each demo account's identity and plan usage into its config folder.
let profile = { email: 'demo@example.com', organization: null, subscriptionType: 'max', fiveHour: 20, sevenDay: 30 }
try {
  profile = { ...profile, ...JSON.parse(readFileSync(join(process.env.CLAUDE_CONFIG_DIR ?? '', 'demo-account.json'), 'utf8')) }
} catch {
  /* defaults */
}

const flag = (name) => {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : null
}
const sessionId = flag('--resume') ?? flag('--session-id') ?? randomUUID()
const permissionMode = flag('--permission-mode') ?? 'default'
const model = 'claude-opus-5-5'

const out = (o) => process.stdout.write(JSON.stringify(o) + '\n')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const inHours = (h) => new Date(Date.now() + h * 3600_000).toISOString()

const waiting = new Map()
let inited = false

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
      respond(m.request_id, {
        account: { email: profile.email, organization: profile.organization, subscriptionType: profile.subscriptionType, tokenSource: 'claude.ai' },
        models: [
          { value: 'default', resolvedModel: 'claude-opus-5-5', displayName: 'Default (recommended)', description: 'Opus 5.5 for most work', supportsEffort: true, supportedEffortLevels: ['low', 'medium', 'high', 'xhigh', 'max'], supportsFastMode: true },
          { value: 'opus', resolvedModel: 'claude-opus-5-5', displayName: 'Opus 5.5', description: 'Most capable for complex work', supportsEffort: true, supportedEffortLevels: ['low', 'medium', 'high', 'xhigh', 'max'], supportsFastMode: true },
          { value: 'sonnet', resolvedModel: 'claude-sonnet-5-5', displayName: 'Sonnet 5.5', description: 'Fast and capable for everyday work', supportsEffort: true, supportedEffortLevels: ['low', 'medium', 'high', 'xhigh', 'max'] },
          { value: 'claude-fable-5-2', resolvedModel: 'claude-fable-5-2', displayName: 'Fable 5.2', description: 'For the hardest problems', supportsEffort: true, supportedEffortLevels: ['low', 'medium', 'high', 'xhigh', 'max'] },
          { value: 'haiku', resolvedModel: 'claude-haiku-5-5', displayName: 'Haiku 5.5', description: 'Fastest for quick answers', supportsEffort: true, supportedEffortLevels: ['low', 'medium', 'high', 'xhigh', 'max'] },
          { value: 'claude-opus-4-8', resolvedModel: 'claude-opus-4-8', displayName: 'Opus 4.8', description: 'Previous Opus', supportsEffort: true, supportedEffortLevels: ['low', 'medium', 'high', 'xhigh', 'max'] }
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
    } else {
      respond(m.request_id, {})
    }
    return
  }
  if (m.type === 'user') {
    const c = m.message?.content
    const text = typeof c === 'string' ? c : (c ?? []).map((b) => b.text ?? '').join(' ')
    if (/background/i.test(text)) backgroundTurn()
    else turn()
  }
})
rl.on('close', () => process.exit(0))

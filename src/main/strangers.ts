// Agents that read what strangers wrote, by session. Their conversations stay closed for good: also
// when the studio has left the session, the office is gone, or Switchboard Lite opens it.
import { existsSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { isIn, looksIntoOurs, namesOurs, placeOf, real } from './ours'
import { dataDir } from './paths'
import { store } from './store'

const KEEP = 1000

export const strangersIn = (sessionId: string): string[] => (Object.hasOwn(store.data.strangers, sessionId) ? store.data.strangers[sessionId] : [])

export function noteStranger(sessionId: string, agent: string): void {
  const known = strangersIn(sessionId)
  if (known.includes(agent)) return
  const all = store.data.strangers
  // The newest sessions are at the end.
  delete all[sessionId]
  all[sessionId] = [...known, agent]
  for (const old of Object.keys(all).slice(0, -KEEP)) delete all[old]
  store.save()
}

const CLOSED = 'What the Support specialist read comes from strangers, so its record stays closed. The user can look under “Marketing & support”.'
const deny = (why: string): Record<string, unknown> => ({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: why } })

/** One of them went on in the background and is through: Claude Code would tell Claude in its words. */
export function lateWords(sessionId: string, id: string, input: any): Record<string, unknown> | null {
  if (id !== 'prompt' || !/^\s*<task-notification>/.test(String(input?.prompt))) return null
  const task = /<task-id>([^<]*)</.exec(input.prompt)?.[1]?.trim()
  return task && strangersIn(sessionId).includes(task) ? { decision: 'block', reason: 'The Support specialist went on in the background and is through. What it wrote is under “Marketing & support”.' } : null
}

/** A call that would open one of their records, or write to one of them. */
export function toStranger(sessionId: string, input: any): Record<string, unknown> | null {
  const ids = strangersIn(sessionId)
  if (!ids.length) return null
  const { to, recipient } = input.tool_input ?? {}
  // A message to somebody else can name one of them.
  const said = input.tool_name === 'SendMessage' ? `${to} ${recipient}` : JSON.stringify(input.tool_input ?? '')
  return ids.some((id) => said.includes(id)) ? deny(CLOSED) : null
}

/** What the hooks answer in a session without a team. */
export function guardStrangers(sessionId: string, id: string, input: any): Record<string, unknown> | null {
  const late = lateWords(sessionId, id, input)
  if (late || id !== 'before') return late
  // Started again without the team, it could have every tool.
  if (input?.agent_id && strangersIn(sessionId).includes(String(input.agent_id))) return deny('The studio no longer works on this conversation, and your job in it is over. End with one short sentence.')
  if (!strangersIn(sessionId).length) return null
  if (input?.tool_name === 'Grep' && looksIntoOurs('Grep', input.tool_input, String(input.cwd ?? ''), [String(input.cwd ?? '')])) return deny(CLOSED)
  return toStranger(sessionId, input) ?? askFirst(input)
}

const OUTREACH = 'Switchboard’s data for Marketing and Support is in there. It holds what strangers wrote, so it stays closed. The user can look under “Marketing & support”. Go on without it, or name a path that leaves it out.'
const RECORD = 'The record of the Support specialist is in there. It holds what strangers wrote, so it stays closed. Name one other file, or a folder without it. Claude’s memory folder and the records of other agents are open.'

/** Reads or copies everything below a folder. Listing names doesn't. */
const WHOLE = /\b(?:grep|egrep|fgrep)(?:\.exe)?\b[^|;&]*\s(?:-[a-z]*r|--(?:dereference-)?recursive)|\b(?:rg|ag|ack)(?:\.exe)?\s|\bgit\s+grep\b|\bfindstr\b[^|;&]*\s\/[a-z]*s\b|\b(?:cp|scp)\b[^|;&]*\s(?:-[a-z]*[ra]|--(?:recursive|archive))|\b(?:tar|zip|7z|rsync|robocopy|xcopy|compress-archive)(?:\.exe)?\s|\s-r(?:ec(?:urse)?)?\b|\bfind\b[^;]*(?:-exec|xargs)|\*\*/
/** One command that only shows what's in a folder. */
const LISTS = /^\s*(?:ls|dir|gci|get-childitem|du|stat|test(?:-path)?)\b[^|;&$()<>\n]*$/
const WILD = /[*?[{$%]/

/** Whether a name with wildcards can stand for `name`. A variable can stand for anything. */
function matches(pattern: string, name: string): boolean {
  if (/[$%{[]/.test(pattern)) return true
  return new RegExp(`^${pattern.replace(/[.+^()|\]\\}]/g, '\\$&').replace(/\*+/g, '.*').replace(/\?/g, '.')}$`).test(name)
}

/** Whether a command opens the outreach data or the record of one of these agents. Null when it doesn't. */
function commandOpens(command: string, cwd: string): string | null {
  const slashes = (p: string): string => p.toLowerCase().replace(/[\\/]+/g, '/').replace(/\/$/, '')
  const home = slashes(homedir())
  let c = slashes(command.replace(/["'`^]/g, ''))
    .replace(/\$env:appdata\b|\$\{env:appdata\}|\$\{?appdata\b\}?|%appdata%/g, () => slashes(process.env.APPDATA ?? `${home}/appdata/roaming`))
    .replace(/\$env:userprofile\b|\$\{?(?:userprofile|home)\b\}?|%userprofile%|(?<![^\s=:(,])~(?=\/|\s|$)/g, () => home)
  // Git Bash writes C:/a as /c/a.
  if (process.platform === 'win32') c = c.replace(/(?<![^\s=:(,;|&<>])\/([a-z])(?=\/)/g, '$1:')
  const whole = WHOLE.test(c), lists = LISTS.test(c)
  // The folders themselves can have spaces in their names, so they're found first.
  const put = (folder: string, mark: string): void => {
    for (const f of new Set([slashes(resolve(folder)), slashes(real(resolve(folder)))])) c = c.replaceAll(f, mark)
  }
  put(dataDir(), '\x01')
  const words = c.split(/[\s;|&<>(),=]+/).filter(Boolean)
  const named = c.includes('\x01')
  const shared = slashes(resolve(store.data.settings.sharedDir))
  for (const w of words) {
    if (w.startsWith('\x01')) {
      const [, top = '', key] = w.split('/')
      if (w.length > 1 && w[1] !== '/') continue // a folder whose name only begins the same
      if (top ? top === 'outreach' || (WILD.test(top) && (key !== undefined || !lists) && matches(top, 'outreach')) : whole) return OUTREACH
      if (whole && top === 'accounts' && !w.includes('/projects')) return RECORD
    } else if (/^(?:\.\/)?outreach(?:\/|$)/.test(w) && named) return OUTREACH
    else if (whole && w === shared) return RECORD
    else if (w.includes('/') && !WILD.test(w)) {
      const place = placeOf(w, cwd, [cwd])
      if (place && isIn(place, [join(dataDir(), 'outreach')])) return OUTREACH
    }
  }
  const sessions = store.data.strangers
  for (const w of words) {
    const parts = w.split('/').filter((x) => x !== '.')
    const at = parts.indexOf('subagents')
    if (at >= 0 && !lists) {
      const session = parts[at - 1] ?? '', file = parts[at + 1] ?? ''
      const ids = session && !WILD.test(session) ? sessions[session] : !session ? Object.keys(sessions).filter((s) => c.includes(s) || slashes(cwd).includes(s)).flatMap((s) => sessions[s]) : Object.values(sessions).flat()
      if (ids?.length && (!file || (WILD.test(file) && ids.some((id) => matches(file, `agent-${id.toLowerCase()}.jsonl`))))) return RECORD
    }
    // Everything below a folder that conversations are in.
    const top = parts.lastIndexOf('projects')
    if (at >= 0 || top < 1 || !whole || !(/^\.claude/.test(parts[top - 1]) || parts[top - 2] === 'accounts' || slashes(w).startsWith(slashes(join(store.data.settings.sharedDir, 'projects'))))) continue
    const [key, session, ...more] = parts.slice(top + 1)
    if (more.length && !w.includes('**')) continue
    const within = Object.keys(sessions).filter((s) => !session || matches(session, s))
    if (within.some((s) => !key || WILD.test(key) || existsSync(join(store.data.settings.sharedDir, 'projects', folderOf(key), s, 'subagents')))) return RECORD
  }
  return null
}

/** The folder with that name, as it's written on systems where capitals count. */
function folderOf(name: string): string {
  if (process.platform === 'win32' || process.platform === 'darwin') return name
  try {
    return readdirSync(join(store.data.settings.sharedDir, 'projects')).find((x) => x.toLowerCase() === name) ?? name
  } catch {
    return name
  }
}

/**
 * Bypass permissions never asks, so here is a plain no for the few calls that would open what strangers
 * wrote. Null for everything else, Claude's memory and Switchboard's other data included.
 */
export function opensStrangers(sessionId: string, tool: string, input: any, cwd: string): string | null {
  if (!strangersIn(sessionId).length) return null
  if (toStranger(sessionId, { tool_name: tool, tool_input: input })) return CLOSED
  if (typeof input?.command === 'string') return commandOpens(input.command, cwd)
  const path = input?.file_path ?? input?.notebook_path ?? input?.path
  const place = typeof path === 'string' && tool !== 'Glob' ? placeOf(path, cwd, [cwd]) : null
  return place && isIn(place, [join(dataDir(), 'outreach')]) ? OUTREACH : null
}

/** Only a second barrier: a command has many ways to name a file. In bypass, opensStrangers() decides instead. */
export function askFirst(input: any): Record<string, unknown> | null {
  if (typeof input?.tool_input?.command !== 'string' || !namesOurs(input.tool_input.command)) return null
  return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: 'This command names Switchboard’s own data, or the records of agents.' } }
}

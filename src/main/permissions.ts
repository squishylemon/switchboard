import { basename, isAbsolute, relative, resolve, sep } from 'node:path'
import type { AutoAllow, PermissionRequest } from '../shared/types'

const EDIT_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit'])
const READ_TOOLS = new Set(['Read', 'Glob', 'Grep', 'LS', 'NotebookRead'])
const COMMAND_TOOLS = new Set(['Bash', 'PowerShell', 'BashOutput', 'KillBash', 'KillShell', 'Monitor'])
const WEB_TOOLS = new Set(['WebFetch', 'WebSearch'])
/** These need an answer from a person, never an automatic yes. */
const NEEDS_PERSON = new Set(['AskUserQuestion', 'ExitPlanMode'])

/**
 * Reasons the CLI asks that Switchboard may answer for you. Everything else (safety checks on
 * protected files, work outside the folder, a hook or an "ask" rule that wants a person, sandbox
 * overrides) always goes to you.
 */
const AUTO_OK_REASONS = new Set(['mode', 'other', 'subcommandResults', 'classifier', 'asyncAgent'])

/** Folders and files Switchboard never edits on its own, even with edits auto-allowed. */
const PROTECTED_DIRS = new Set(['.git', '.claude', '.vscode', '.idea', '.github', '.husky'])
const PROTECTED_FILES = new Set(['.mcp.json', '.gitconfig', '.gitmodules', '.gitattributes', '.npmrc', '.env'])

function insideFolder(file: string, folder: string): boolean {
  const abs = isAbsolute(file) ? file : resolve(folder, file)
  const rel = relative(folder, abs)
  return !!rel && !rel.startsWith('..') && !isAbsolute(rel)
}

function isProtected(file: string, folder: string): boolean {
  const abs = isAbsolute(file) ? file : resolve(folder, file)
  const rel = relative(folder, abs)
  const parts = rel.split(sep).flatMap((p) => p.split('/'))
  if (parts.some((p) => PROTECTED_DIRS.has(p.toLowerCase()))) return true
  const name = basename(abs).toLowerCase()
  return PROTECTED_FILES.has(name) || name.startsWith('.env')
}

/**
 * Returns the Settings → Permissions category that approves this request, or null to ask.
 */
export function autoAllowCategory(pr: PermissionRequest, cwd: string, auto: AutoAllow, requiresInteraction: boolean): string | null {
  if (NEEDS_PERSON.has(pr.toolName) || requiresInteraction) return null
  if (pr.decisionType && !AUTO_OK_REASONS.has(pr.decisionType)) return null
  if (pr.blockedPath) return null
  const name = pr.toolName

  if (EDIT_TOOLS.has(name)) {
    if (!auto.edits) return null
    const file = String(pr.input.file_path ?? pr.input.notebook_path ?? '')
    if (!file || !insideFolder(file, cwd) || isProtected(file, cwd)) return null
    return 'Edit and create files in the session’s folder'
  }
  if (READ_TOOLS.has(name)) return auto.reads ? 'Read files outside the session’s folder' : null
  if (COMMAND_TOOLS.has(name)) return auto.commands ? 'Run terminal commands' : null
  if (WEB_TOOLS.has(name)) return auto.web ? 'Fetch web pages and search the web' : null
  if (name.startsWith('mcp__') || pr.mcpServer) return auto.mcp ? 'Use tools from MCP servers' : null
  return auto.other ? 'Other tools' : null
}

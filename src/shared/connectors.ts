// Names people recognise for connectors (MCP servers) and their tools.

/**
 * "claude.ai Claude Docs" → "Claude Docs", "plugin:stripe:stripe" → "stripe". Tool names carry the
 * same names with everything but letters, digits and dashes turned into underscores.
 */
export function connectorLabel(name: string): string {
  let n = name.replace(/^claude(\.|_)ai[ _]/, '')
  if (/^plugin[:_]/.test(n)) {
    n = n.slice(7)
    const half = (n.length - 1) / 2
    // plugin:stripe:stripe: the plugin and its one server have the same name.
    n = Number.isInteger(half) && n.slice(0, half) === n.slice(half + 1) ? n.slice(0, half) : n.replace(':', ' ')
  }
  return n.replace(/_+/g, ' ').trim() || name
}

/** "mcp__claude_ai_Claude_Docs__get_page" → "Claude Docs: get page". Other tools keep their name. */
export function toolLabel(tool: string): string {
  const m = /^mcp__(.+?)__(.+)$/.exec(tool)
  if (m) return `${connectorLabel(m[1])}: ${m[2].replace(/_+/g, ' ').trim()}`
  return tool === 'AskUserQuestion' ? 'Question' : tool === 'ExitPlanMode' ? 'Plan' : tool
}

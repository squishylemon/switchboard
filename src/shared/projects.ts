// Which sessions belong to which project. The main process uses this to pass on a project's
// instructions, the UI to group sessions.
import type { Project } from './types'

/** The same limit claude.ai has. */
export const MAX_PROJECT_INSTRUCTIONS = 16_000

/** Where claude.ai lists your projects. */
export const CLAUDE_PROJECTS_URL = 'https://claude.ai/code/projects/browse'

/** The full address if the text is a page on claude.ai ("https://" may be left out), or null. */
export function claudeUrl(text: string): string | null {
  const t = text.trim()
  try {
    const u = new URL(/^[a-z][a-z\d+.-]*:/i.test(t) ? t : `https://${t}`)
    return u.protocol === 'https:' && /^(www\.)?claude\.ai$/.test(u.host) && !u.username && !u.password ? u.href : null
  } catch {
    return null
  }
}

/** A path in a form that can be compared: one kind of slash, none at the end, and no case on Windows. */
export function folderKey(path: string): string {
  const p = path.trim()
  const key = p.replace(/[\\/]+/g, '/').replace(/\/$/, '')
  return /^([a-z]:|\\\\)/i.test(p) ? key.toLowerCase() : key
}

/**
 * Finds a session's project: the one it was put in ('' = kept out of all of them), or else the
 * one that has its folder. The closest folder wins when projects are nested.
 */
export function projectFinder(projects: Project[]): (assigned: string | undefined, cwd: string) => Project | undefined {
  const byId = new Map(projects.map((p) => [p.id, p]))
  const folders = projects
    .flatMap((project) => project.folders.map((f) => ({ key: folderKey(f), project })))
    .sort((a, b) => b.key.length - a.key.length)
  const known = new Map<string, Project | undefined>()
  const byFolder = (cwd: string) => {
    if (!cwd || !folders.length) return undefined
    if (!known.has(cwd)) {
      const key = folderKey(cwd)
      known.set(cwd, folders.find((f) => key === f.key || key.startsWith(f.key + '/'))?.project)
    }
    return known.get(cwd)
  }
  return (assigned, cwd) => (assigned === '' ? undefined : ((assigned && byId.get(assigned)) || byFolder(cwd)))
}

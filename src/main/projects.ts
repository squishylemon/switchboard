// Projects: named groups of sessions with instructions they all start with. They live in
// state.json. A project can link to one on claude.ai, but Claude Code gives other apps no way to
// read those, so nothing here comes from there.
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fmtNumber } from '../shared/format'
import { MAX_PROJECT_INSTRUCTIONS, claudeUrl, folderKey, projectFinder } from '../shared/projects'
import type { Project, ProjectInput, ProjectList } from '../shared/types'
import { emit } from './events'
import { dataDir } from './paths'
import { store } from './store'

export function listProjects(): ProjectList {
  return { projects: store.data.projects, assigned: store.data.sessionProjects }
}

function changed(): void {
  store.save()
  emit({ type: 'projects', ...listProjects() })
}

/** Add a project (id null) or change one. */
export function saveProject(id: string | null, input: ProjectInput): Project {
  const old = store.data.projects.find((p) => p.id === id)
  if (id && !old) throw new Error('That project no longer exists.')
  const name = input.name.trim()
  if (!name) throw new Error('Give the project a name.')
  const instructions = input.instructions.trim()
  if (instructions.length > MAX_PROJECT_INSTRUCTIONS) throw new Error(`Instructions can be up to ${fmtNumber(MAX_PROJECT_INSTRUCTIONS)} characters.`)
  const url = input.url?.trim() ? claudeUrl(input.url) : null
  if (input.url?.trim() && !url) throw new Error('The link has to be a page on claude.ai.')
  const folders = new Map(input.folders.filter((f) => f.trim()).map((f) => [folderKey(f), f]))
  const project: Project = { id: old?.id ?? randomUUID(), name, instructions, folders: [...folders.values()], url, createdAt: old?.createdAt ?? Date.now() }
  store.data.projects = old ? store.data.projects.map((p) => (p === old ? project : p)) : [...store.data.projects, project]
  changed()
  return project
}

/** Remove a project. Its sessions stay, and go back under their folders. */
export function removeProject(id: string): void {
  if (!store.data.projects.some((p) => p.id === id)) return
  store.data.projects = store.data.projects.filter((p) => p.id !== id)
  store.data.sessionProjects = Object.fromEntries(Object.entries(store.data.sessionProjects).filter(([, p]) => p !== id))
  changed()
  try {
    rmSync(instructionsPath(id), { force: true })
  } catch {
    // In use: a leftover file does no harm.
  }
}

/** Put a session in a project, or in none (''). It stays there whatever its folder. */
export function assignProject(sessionId: string, projectId: string): void {
  if (projectId && !store.data.projects.some((p) => p.id === projectId)) throw new Error('That project no longer exists.')
  store.data.sessionProjects = { ...store.data.sessionProjects, [sessionId]: projectId }
  changed()
}

const instructionsPath = (id: string) => join(dataDir(), 'projects', `${id}.md`)

/**
 * A file with the instructions of the session's project, for --append-system-prompt-file, or
 * null when it has none. A file keeps line breaks and quotes away from cmd.exe.
 */
export function instructionsFile(sessionId: string, cwd: string): string | null {
  const p = projectFinder(store.data.projects)(store.data.sessionProjects[sessionId], cwd)
  if (!p?.instructions) return null
  const file = instructionsPath(p.id)
  const text = `# Project: ${p.name}\n\nThis session is part of the user's project "${p.name}". They wrote these instructions for every session in it:\n\n${p.instructions}\n`
  // Leave an up-to-date file alone: another session that is just starting may be reading it.
  if (!existsSync(file) || readFileSync(file, 'utf8') !== text) {
    mkdirSync(join(dataDir(), 'projects'), { recursive: true })
    writeFileSync(file, text)
  }
  return file
}

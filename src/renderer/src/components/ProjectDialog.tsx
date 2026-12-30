// The dialog that makes a project or changes one.
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Folder, FolderPlus, X } from 'lucide-react'
import { CLAUDE_PROJECTS_URL, MAX_PROJECT_INSTRUCTIONS, claudeUrl, folderKey } from '../../../shared/projects'
import { fmtNumber } from '../../../shared/format'
import { api } from '../api'
import { NEW_SESSION, useApp } from '../state'
import { basename } from '../util'

export default function ProjectDialog() {
  const { id, for: target, folder } = useApp((s) => s.projectDialog)!
  const projects = useApp((s) => s.projects)
  const project = projects.find((p) => p.id === id)
  const [name, setName] = useState(project?.name ?? '')
  const [url, setUrl] = useState(project?.url ?? '')
  const [folders, setFolders] = useState(project?.folders ?? (folder ? [folder] : []))
  const [instructions, setInstructions] = useState(project?.instructions ?? '')
  const [error, setError] = useState<{ in: 'name' | 'url' | 'instructions' | 'form'; text: string } | null>(null)
  const [removing, setRemoving] = useState(false)
  const [saving, setSaving] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const nameInput = useRef<HTMLInputElement>(null)
  const urlInput = useRef<HTMLInputElement>(null)

  const state = JSON.stringify([name, url, folders, instructions])
  const before = useRef(state)
  const close = () => useApp.setState({ projectDialog: null })
  /** Leave with Escape or X: these are easy to hit by accident. */
  const leave = () => {
    if (state === before.current || confirm('Close without saving your changes?')) close()
  }

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
    nameInput.current?.focus()
  }, [])
  // Take Escape before the browser does: it only sometimes lets a dialog refuse to close.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      leave()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      setError({ in: 'name', text: 'Give the project a name.' })
      return nameInput.current?.focus()
    }
    if (url.trim() && !claudeUrl(url)) {
      setError({ in: 'url', text: 'This isn’t a claude.ai address. It should start with https://claude.ai/' })
      return urlInput.current?.focus()
    }
    if (instructions.trim().length > MAX_PROJECT_INSTRUCTIONS) {
      return setError({ in: 'instructions', text: `Shorten these to ${fmtNumber(MAX_PROJECT_INSTRUCTIONS)} characters. They’re ${fmtNumber(instructions.trim().length)} now.` })
    }
    setSaving(true)
    try {
      const saved = await api.saveProject(id, { name, url, folders, instructions })
      // Forget a folder picked on its page: it may not be in the project any more.
      useApp.setState((s) => ({ projectFolders: { ...s.projectFolders, [saved.id]: saved.folders[0] } }))
      if (target === NEW_SESSION) useApp.setState({ draftProject: saved.id })
      else if (target) await api.assignProject(target, saved.id)
      // Changed from its page or its office: stay there.
      else if (useApp.getState().projectPage !== saved.id) useApp.getState().openProject(saved.id)
      close()
    } catch (err) {
      setError({ in: 'form', text: (err as Error).message })
      setSaving(false)
    }
  }

  const remove = async () => {
    try {
      await api.removeProject(id!)
      close()
    } catch (err) {
      setRemoving(false)
      setError({ in: 'form', text: (err as Error).message })
    }
  }

  const addFolder = async () => {
    const f = await api.pickFolder(folders[folders.length - 1] ?? useApp.getState().draftCwd)
    if (f) setFolders((all) => (all.some((x) => folderKey(x) === folderKey(f)) ? all : [...all, f]))
  }
  /** Another project that has the folder: sessions already there stay with the one that had it first. */
  const owner = (f: string) => projects.find((p) => p.id !== id && p.folders.some((x) => folderKey(x) === folderKey(f)))
  const problem = (field: string) => error?.in === field && <p className="field-error" role="alert">{error.text}</p>

  return (
    <dialog ref={dialog} className="dialog" aria-labelledby="project-dialog-title" onClose={close}>
      <form onSubmit={save} noValidate>
        <div className="dialog-head">
          <h2 id="project-dialog-title">{project ? 'Edit project' : 'New project'}</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={leave}>
            <X size={16} />
          </button>
        </div>

        <div className="dialog-body">
          <div className="field">
            <label htmlFor="project-name">Name</label>
            <input id="project-name" spellCheck={false} ref={nameInput} className={`input ${error?.in === 'name' ? 'invalid' : ''}`} value={name} maxLength={100} onChange={(e) => { setName(e.target.value); setError(null) }} />
            {problem('name')}
          </div>

          <div className="field">
            <label htmlFor="project-url">Link on claude.ai (optional)</label>
            <input id="project-url" ref={urlInput} className={`input ${error?.in === 'url' ? 'invalid' : ''}`} value={url} spellCheck={false} placeholder="https://claude.ai/…" onChange={(e) => { setUrl(e.target.value); setError(null) }} />
            {problem('url')}
            <p className="hint">
              For a project you made on claude.ai. Open it from <a href={CLAUDE_PROJECTS_URL} target="_blank" rel="noreferrer">your projects</a>, then copy its address.
            </p>
          </div>

          <div className="field" role="group" aria-labelledby="project-folders">
            <span id="project-folders" className="field-label">Folders</span>
            {folders.map((f) => (
              <div key={f} className="folder-line">
                <Folder size={15} />
                <div title={f}>
                  <span>{basename(f)}</span>
                  <span className="folder-path">{f}</span>
                  {owner(f) && <span className="hint">Also in “{owner(f)!.name}”, which keeps the sessions already there.</span>}
                </div>
                <button type="button" className="icon-btn" aria-label={`Remove ${f}`} title="Remove" onClick={() => setFolders(folders.filter((x) => x !== f))}>
                  <X size={14} />
                </button>
              </div>
            ))}
            <button type="button" className="btn small" onClick={addFolder}>
              <FolderPlus size={14} /> Add folder…
            </button>
            <p className="hint">Sessions in these folders show up under the project. New ones start in the first folder.</p>
          </div>

          <div className="field">
            <label htmlFor="project-instructions">Instructions (optional)</label>
            <textarea id="project-instructions" className={`input ${error?.in === 'instructions' ? 'invalid' : ''}`} rows={6} value={instructions} onChange={(e) => { setInstructions(e.target.value); setError(null) }} />
            {problem('instructions')}
            <p className="hint">Every new session in the project starts with these, for example which branch to use or how to check the work. Changes reach new sessions, not ones already started.</p>
          </div>
        </div>

        <div className="dialog-foot">
          {removing ? (
            <>
              <span className="dialog-ask">Remove this project? Its sessions stay, and nothing changes on claude.ai.</span>
              <button type="button" className="btn ghost" onClick={() => setRemoving(false)}>
                Keep project
              </button>
              <button type="button" className="btn danger" onClick={remove}>
                Remove project
              </button>
            </>
          ) : (
            <>
              {project && (
                <button type="button" className="btn ghost" onClick={() => setRemoving(true)}>
                  Remove…
                </button>
              )}
              {problem('form')}
              <div className="spacer" />
              <button type="button" className="btn ghost" onClick={close}>
                Cancel
              </button>
              <button type="submit" className="btn primary" disabled={saving}>
                {project ? 'Save changes' : 'Create project'}
              </button>
            </>
          )}
        </div>
      </form>
    </dialog>
  )
}

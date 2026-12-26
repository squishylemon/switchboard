// The Channels page in the settings: the same as in a project's Marketing & support window, for the project picked here.
import { useEffect, useState } from 'react'
import { api } from '../api'
import { openProjectOf, useApp } from '../state'
import { Channels } from './OutreachChannels'
import { LinkAsk, Problem, useRun } from './outreachParts'
import './Outreach.css'

export default function OutreachSettings() {
  const projects = useApp((s) => s.projects)
  const [picked, setPicked] = useState(() => openProjectOf(useApp.getState()) ?? projects[0]?.id)
  const id = projects.some((p) => p.id === picked) ? picked : projects[0]?.id
  const state = useApp((s) => (id ? s.outreach[id] : undefined))
  const { error, run } = useRun()
  useEffect(() => {
    if (id) void run(async () => { const o = await api.outreach.state(id); useApp.setState((s) => ({ outreach: { ...s.outreach, [id]: o } })) })
  }, [id])
  if (!id) {
    return (
      <div className="tab">
        <div className="tab-head"><h2>Channels</h2></div>
        <p className="muted">The Marketer publishes for a project and the Support specialist answers for it, on the project’s own accounts.</p>
        <div className="empty-card">
          Make a project first.{' '}
          <button className="link-btn" onClick={() => useApp.setState({ settingsOpen: false, projectDialog: { id: null } })}>New project</button>
        </div>
      </div>
    )
  }
  return (
    <>
      <div className="out-pick">
        <label htmlFor="out-pick">Project</label>
        <select id="out-pick" className="select" value={id} onChange={(e) => setPicked(e.target.value)}>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <button className="btn small" onClick={() => useApp.getState().openOutreach(id)}>Open Marketing & support</button>
      </div>
      {state?.blocked ? <div className="tab"><p className="acct-error">{state.blocked}</p></div> : state ? <Channels key={id} state={state} /> : <div className="tab"><Problem text={error} /></div>}
      <LinkAsk />
    </>
  )
}

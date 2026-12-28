// The drawer everybody carries their notes to when a job is done: all of them in one place, and the older ones that were tidied away.
import { useEffect, useState } from 'react'
import { DRAWER_FULL, drawerHas, MANAGER, type FiledNote } from '../../../shared/office'
import { api } from '../api'
import { nameOf, oops, Paper } from './OfficePeople'
import { dateOf } from './OfficeStudio'
import { Btn, Pick } from './OfficeUi'
import type { ExtraProps } from './officePanels'

const HANDFUL = 40
/** What was looked for, for when somebody comes back from a job or a person. */
let looked = { office: '', older: false, who: '', find: '', most: HANDFUL }

export function NotesPanel({ state, onPerson, onJob }: ExtraProps<'notes'>) {
  const [look, setLook] = useState(() => (looked.office === state.id ? looked : { office: state.id, older: false, who: '', find: '', most: HANDFUL }))
  const [found, setFound] = useState<{ list: FiledNote[]; total: number } | null>(null)
  const { older, find, most } = look
  const people = [{ id: MANAGER, name: 'Claude', papers: state.manager.papers }, ...state.workers]
  // They may have left meanwhile.
  const who = people.some((p) => p.id === look.who) ? look.who : ''
  const n = drawerHas(state)
  const full = n >= DRAWER_FULL
  const desks = people.filter((p) => p.papers > 0)
  const change = (to: Partial<typeof look>) => setLook({ ...look, most: HANDFUL, ...to })
  useEffect(() => { looked = look }, [look])
  useEffect(() => {
    let on = true
    const t = setTimeout(() => api.office.drawer(state.id, { older, who, find, most }).then((r) => on && setFound(r)).catch(oops), found ? 150 : 0)
    return () => { on = false; clearTimeout(t) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.id, n, state.workers.length, older, who, find, most])

  const days: { day: string; list: FiledNote[] }[] = []
  for (const t of found?.list ?? []) {
    const day = dateOf(t.at)
    if (days.at(-1)?.day === day) days.at(-1)!.list.push(t)
    else days.push({ day, list: [t] })
  }
  const asked = !!who || !!find.trim()
  return (
    <>
      <div className="o-tabs" role="tablist">
        {([[false, 'In the drawer'], [true, 'Older']] as const).map(([o, label]) => <button key={label} role="tab" aria-selected={older === o} onClick={() => { if (o !== older) { setFound(null); change({ older: o }) } }}>{label}</button>)}
      </div>
      <div className="o-scroll" role="tabpanel">
        {!older && (
          <div className="o-row spread">
            <span className="o-dim">{n} of {DRAWER_FULL} notes</span>
            {n > 0 && <Btn icon="papers" title="Puts them all under Older. Nothing is thrown away" onClick={() => api.office.tidyDrawer(state.id).catch(oops)}>Tidy the drawer</Btn>}
          </div>
        )}
        {!older && full && <p className="o-bad">The drawer is overflowing, so new notes stay on the desks. Tidy it to make room.</p>}
        {!older && desks.length > 0 && (
          <div className="o-row">
            <span className="o-dim">Still on desks:</span>
            {desks.map((p) => <button key={p.id} className="o-link" title={`Read ${p.name}’s notes`} onClick={() => onPerson(p.id, 'thoughts')}>{p.name} ({p.papers})</button>)}
          </div>
        )}
        <input className="o-field" type="search" value={find} placeholder="Find a word or a job" aria-label="Find a word or a job in the notes" onChange={(e) => change({ find: e.target.value })} />
        <Pick value={who} aria-label="Whose notes" onChange={(e) => change({ who: e.target.value })}>
          <option value="">Everybody</option>
          {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Pick>
        <p className="o-dim" role="status">
          {!found ? 'Looking through the papers…' : found.total ? `${found.total} ${found.total === 1 ? 'note' : 'notes'}, the newest first` : asked ? 'No notes like that here.' : older ? 'Nothing here yet. What you tidy out of the drawer goes here.' : 'The drawer is empty. When a job is done, everybody puts their notes in here.'}
        </p>
        {days.map(({ day, list }) => (
          <section key={day}>
            <h3 className="o-text">{day}</h3>
            {list.map((t, i) => (
              <Paper key={`${t.who} ${t.at} ${i}`} t={t}>
                <p>
                  <button className="o-link" onClick={() => onPerson(t.who, 'thoughts')}>{nameOf(t.who, state)}</button>
                  {', '}
                  {state.jobs.some((j) => j.id === t.jobId) ? <button className="o-link" onClick={() => onJob(t.jobId)}>{t.job}</button> : <span className="o-dim">{t.job}</span>}
                </p>
              </Paper>
            ))}
          </section>
        ))}
        {found && found.total > most && <Btn onClick={() => setLook({ ...look, most: most + HANDFUL })}>{`Show ${Math.min(HANDFUL, found.total - most)} more`}</Btn>}
      </div>
    </>
  )
}

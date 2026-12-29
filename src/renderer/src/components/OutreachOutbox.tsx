// The outbox: every draft, what it will look like, and what lets it out. A draft goes out exactly as
// it was on screen when the user approved it: approving hands over the stamp of what's shown.
import { useMemo, useState, type FormEvent } from 'react'
import { Check, LoaderCircle, Pencil, Plus, Send, Trash2, TriangleAlert } from 'lucide-react'
import { channelIn, channelVia, channelsIn } from '../../../shared/services'
import {
  DRAFT_KINDS, DRAFT_LABEL, canApprove, canEdit, lengthOf,
  type ChannelInfo, type Draft, type DraftFile, type DraftInput, type DraftKind, type OutreachState, type Role
} from '../../../shared/outreach'
import { api } from '../api'
import { useApp } from '../state'
import { useFiles } from './outreachFiles'
import { GROUP_LABEL, GroupView, NEW_GROUP, NewGroup, groupFlag, groupOf, textsOf, useGroupEdits, type Group } from './OutreachGroup'
import { Choices, Counter, Files, HandSteps, Looks, OptionField, byYou, pick, statusOf } from './OutreachLooks'
import { StartTasks } from './OutreachStart'
import { PageLink, Paused, Problem, ROLE_NAME, Said, SaidText, connectionOf, dropEdit, inputOf, isReady, isSetUp, keepEdit, nameOf, reasonOf, useCalm, useEdits, useRun, when, whyWaits, type Edit, ago } from './outreachParts'
import { visible } from './requests'
import { ChangeVideo } from './Videos'

const NEW = 'new'
const GROUPS: [string, (d: Draft) => boolean][] = [
  ['Did these go out?', (d) => d.status === 'unknown'],
  ['Waiting for you', (d) => d.status === 'draft' || d.status === 'failed'],
  ['For you to post', (d) => d.status === 'approved' && d.way === 'hand'],
  ['On the way', (d) => d.status === 'sending' || (d.status === 'approved' && d.way === 'direct')],
  ['Rejected', (d) => d.status === 'rejected'],
  ['Out', (d) => d.status === 'sent']
]
const SHOWN = 25

export function Outbox({ state, picked }: { state: OutreachState; picked?: string }) {
  const edits = useEdits((s) => s[state.project])
  const fresh = Object.entries(edits ?? {}).filter(([, e]) => !e.id)
  const posts = useGroupEdits((s) => s[state.project])
  // A post to all platforms is one entry, where its most pressing draft would be.
  const taken = new Set<string>()
  const groups = GROUPS.map(([label, has]) => [label, state.drafts.flatMap((d): (Draft | Group)[] => {
    if (!has(d) || (d.group && taken.has(d.group.id))) return []
    if (d.group) taken.add(d.group.id)
    return [groupOf(state.drafts, d.group?.id) ?? d]
  })] as const).filter(([, l]) => l.length)
  const first = groups[0]?.[1][0]
  const id = picked ?? (first && ('drafts' in first ? `group ${first.id}` : first.id))
  const draft = state.drafts.find((d) => d.id === id)
  const edit = id ? edits?.[id] : undefined
  const group = groupOf(state.drafts, id?.startsWith('group ') ? id.slice(6) : draft?.group?.id)
  const [all, setAll] = useState<Record<string, boolean>>({})
  // Where to go on after this one: the next that waits.
  const next = state.drafts.find((d) => d.id !== id && (!group || d.group?.id !== group.id) && (d.status === 'unknown' || d.status === 'failed' || d.status === 'draft' || (d.status === 'approved' && d.way === 'hand')))

  return (
    <div className="out-split">
      <div className="out-list">
        <div className="out-list-head">
          <h2>Outbox</h2>
          <button className="btn small" aria-pressed={id === NEW && !edit} onClick={() => pick(state.project, NEW)}><Plus size={13} /> Write a draft</button>
          <button className="btn small" aria-pressed={id === NEW_GROUP} onClick={() => pick(state.project, NEW_GROUP)}><Send size={13} /> Post to all platforms</button>
        </div>
        {state.connections.some(isSetUp) && <StartTasks project={state.project} role="marketing" />}
        <div className="out-list-body">
          {(fresh.length > 0 || posts?.new) && (
            <section aria-label="Not saved yet">
              <h3>Not saved yet</h3>
              {posts?.new && <ListRow on={id === NEW_GROUP} onPick={() => pick(state.project, NEW_GROUP)} channel={GROUP_LABEL[posts.new.kind]} what="To all platforms" text={posts.new.title || posts.new.body} foot="By you" />}
              {fresh.map(([key, e]) => <ListRow key={key} on={key === id} onPick={() => pick(state.project, key)} channel={nameOf(e.input.channel)} what={DRAFT_LABEL[e.input.kind]} text={e.input.title || e.input.body} foot="By you" />)}
            </section>
          )}
          {groups.map(([label, list]) => (
            <section key={label} aria-label={label}>
              <h3>{label} <span className="group-count faint">{list.length}</span></h3>
              {(all[label] ? list : list.slice(0, SHOWN)).map((d) => 'drafts' in d ? (
                <ListRow
                  key={d.id} on={group?.id === d.id} onPick={() => pick(state.project, `group ${d.id}`)} channel={GROUP_LABEL[d.kind]} what={d.drafts.length === 1 ? '1 platform' : `${d.drafts.length} platforms`} text={textsOf(state, d).title || textsOf(state, d).body}
                  foot={`By ${byYou(d.drafts[0].by)}, ${ago(d.drafts[0].createdAt)}`}
                  flag={posts?.[d.id] || d.drafts.some((x) => edits?.[x.id]) ? 'Unsaved changes' : groupFlag(d)}
                />
              ) : (
                <ListRow
                  key={d.id} on={d.id === id} onPick={() => pick(state.project, d.id)} channel={nameOf(d.channel)} what={DRAFT_LABEL[d.kind]} text={d.title || d.body}
                  foot={`By ${byYou(d.by)}, ${ago(d.sentAt ?? d.createdAt)}`}
                  flag={edits?.[d.id] ? 'Unsaved changes' : d.status === 'failed' ? 'Didn’t go out' : d.status === 'draft' && d.missing.length ? 'Not complete' : null}
                />
              ))}
              {!all[label] && list.length > SHOWN && <button className="show-more" onClick={() => setAll({ ...all, [label]: true })}>Show {list.length - SHOWN} more</button>}
            </section>
          ))}
        </div>
      </div>
      <div className="out-detail" key={id}>
        {edit ? <Editor state={state} id={id!} edit={edit} draft={draft} /> : id === NEW ? <NewDraft state={state} /> : id === NEW_GROUP ? <NewGroup state={state} /> : group ? <GroupView state={state} g={group} open={draft?.id} next={next?.id} /> : draft ? <DraftView state={state} d={draft} next={next?.id} /> : <Empty state={state} />}
      </div>
    </div>
  )
}

function ListRow({ on, onPick, channel, what, text, foot, flag }: { on: boolean; onPick(): void; channel: string; what: string; text: string; foot: string; flag?: string | null }) {
  return (
    <button className={`out-item ${on ? 'on' : ''}`} aria-current={on ? 'true' : undefined} onClick={onPick}>
      <span className="out-item-top"><b>{channel}</b> <span>{what}</span></span>
      <span className="out-item-text">{visible(text.split('\n').find((l) => l.trim()) ?? '') || 'No text yet'}</span>
      <span className="out-item-foot">{foot}{flag && <em>{flag}</em>}</span>
    </button>
  )
}

function Empty({ state }: { state: OutreachState }) {
  const some = state.connections.some(isSetUp)
  return (
    <div className="center">
      <div className="out-blocked">
        <h2>Nothing in the outbox</h2>
        <p>{some ? 'Drafts by the Marketer and the Support specialist appear here. They only go out once you approve them, or where you’ve agreed to automatic.' : 'Drafts by the Marketer and the Support specialist will appear here. First they need a channel to publish on.'}</p>
        <div className="out-actions">
          {!some && <button className="btn primary" onClick={() => useApp.getState().openOutreach(state.project, 'channels')}>Connect a channel</button>}
          <button className="btn" onClick={() => pick(state.project, NEW)}>Write a draft yourself</button>
          <button className="btn" onClick={() => pick(state.project, NEW_GROUP)}>Post to all platforms</button>
        </div>
      </div>
    </div>
  )
}

/* ---------- Looking at one ---------- */

/** "2 pictures", "a video and a thumbnail": below the fold, nobody would know. */
const amountOf = (files: DraftFile[]): string =>
  ([['image', 'picture'], ['video', 'video'], ['thumbnail', 'thumbnail'], ['captions', 'captions']] as const).map(([role, name]) => [files.filter((f) => f.role === role).length, name] as const)
    .filter(([n]) => n).map(([n, name]) => (name === 'captions' ? name : n === 1 ? `a ${name}` : `${n} ${name}s`)).join(', ').replace(/, ([^,]*)$/, ' and $1')

function DraftView({ state, d, next }: { state: OutreachState; d: Draft; next?: string }) {
  const info = channelVia(d.channel, d.via)
  const c = connectionOf(state, d.channel, d.role)
  const item = d.answers ? state.items.find((i) => i.id === d.answers) : undefined
  const [asking, setAsking] = useState<'reject' | 'delete' | null>(null)
  const [reason, setReason] = useState('')
  const { busy, error, run } = useRun()
  const calm = useCalm(`${d.id} ${d.version} ${d.stamp} ${d.status}`)
  const { project } = state
  const [tone, status] = statusOf(d)
  const startEdit = () => keepEdit(project, d.id, { id: d.id, version: d.version, input: inputOf(d) })
  const approve = d.status === 'draft' || d.status === 'failed'
  const files = useFiles(project, d)
  const lost = !!files.urls?.includes(null)

  return (
    <>
      <div className="out-scroll">
        <header className="out-head">
          <h2>{DRAFT_LABEL[d.kind]} on {nameOf(d.channel)}</h2>
          <span className={`pill ${tone}`}>{status}</span>
          <p className="hint">Written by {byYou(d.by)}, {when(d.createdAt)}{d.edits > 0 && `. Changed ${d.edits} ${d.edits === 1 ? 'time' : 'times'}`}</p>
        </header>

        {d.status === 'unknown' && (
          <div className="out-note warn" onClickCapture={calm}>
            <p><strong>Did this go out?</strong> {d.reason} If you say it isn’t there, the draft waits for your approval again. Only say so if you’re sure: otherwise it could be published twice. Where to look: {c?.url ? <PageLink url={c.url}>{c.place ?? nameOf(d.channel)}</PageLink> : nameOf(d.channel)}.</p>
            <div className="out-actions">
              <button className="btn small" data-calm disabled={busy} onClick={() => run(() => api.outreach.settle(project, d.id, false))}>No, it isn’t there</button>
              <button className="btn small" data-calm disabled={busy} onClick={() => run(() => api.outreach.settle(project, d.id, true))}>Yes, it’s there</button>
            </div>
          </div>
        )}
        {d.status !== 'unknown' && reasonOf(d) && <div className={`out-note ${d.status === 'failed' ? 'bad' : ''}`}><p>{d.status === 'rejected' && <strong>Why: </strong>}{visible(reasonOf(d)!)}</p></div>}
        {c?.autoPaused && d.status !== 'sent' && state.modes[d.role] === 'auto' && <Paused project={project} c={c} />}
        {d.status === 'sent' && <p className="out-note">Out since {d.sentAt ? when(d.sentAt) : 'some time ago'}, {d.approvedBy === 'consent' ? 'automatically, as you agreed' : 'approved by you'}. {d.url && <PageLink url={d.url}>See it there</PageLink>}</p>}

        {d.status === 'approved' && d.way === 'hand' && <HandSteps d={d} info={info} project={project} />}
        {d.kind === 'reply' && (
          <section className="out-original" aria-label="What it answers">
            <h3>What it answers</h3>
            {item ? (
              <>
                <p className="hint"><b><Said text={item.author} /></b>{item.title && <>, “<Said text={item.title} />”</>}, {ago(item.at)} <PageLink url={item.url}>Open it</PageLink></p>
                <SaidText text={item.text} />
              </>
            ) : <p className="muted">The original is no longer here. Switchboard deletes what it read after 30 days, or when the channel is disconnected.</p>}
          </section>
        )}
        <Looks key={`${d.id} ${d.version}`} d={d} info={info} account={c?.account ?? null} place={d.way === 'hand' ? null : c?.place ?? null} urls={files.urls} />
        <Choices d={d} info={info} />
      </div>

      <footer className="out-foot" onClickCapture={calm}>
        {d.warnings.length > 0 && canEdit(d) && (
          <ul className="out-warnings" aria-label="Look at this first">{d.warnings.map((w) => <li key={w}><TriangleAlert size={14} /> {visible(w)}</li>)}</ul>
        )}
        {lost && ['draft', 'failed', 'approved'].includes(d.status) && (
          <div className="out-missing" role="alert"><b>{d.status === 'approved' ? 'This can’t go out as you approved it.' : 'You can’t approve this now.'}</b> A file is gone or was changed. Put the original back, or edit the draft and save it to use the file as it is now.</div>
        )}
        {files.error && approve && <Problem text={`Switchboard couldn’t check the files: ${files.error}`} />}
        {approve && d.missing.length > 0 && (
          <div className="out-missing"><b>Before you can approve it:</b><ul>{d.missing.map((m) => <li key={m}>{m}</li>)}</ul></div>
        )}
        {approve && info?.level === 'approval' && <p className="out-rule"><strong>{info.name} is never automatic.</strong> {info.why}</p>}
        {d.status !== 'sent' && d.status !== 'rejected' && <p className="out-to"><span>{d.way === 'hand' ? 'You post it on' : 'Goes to'}</span> <b>{d.to}</b>{d.files.length > 0 && <span>with {amountOf(d.files)}</span>}</p>}
        {approve && state.stopped && !d.missing.length && <p className="hint">Everything is stopped, so Switchboard sends nothing, even after you approve it.</p>}
        {!state.stopped && c?.pausedUntil && d.way === 'direct' && approve && <p className="hint">{nameOf(d.channel)} asked for a break, so the draft goes out after {when(c.pausedUntil)} at the earliest.</p>}
        {d.status === 'approved' && (
          <p className="hint">
            {d.approvedBy === 'consent' ? 'Goes out automatically, as you agreed.' : 'You approved it.'} {d.way === 'direct' && (whyWaits(state, d) ?? 'It goes out as soon as it can.')} {d.approvedUntil && `The approval ends ${when(d.approvedUntil)}. After that, the draft waits for you.`}
          </p>
        )}
        {asking === 'reject' && (
          <div className="field">
            <label htmlFor="out-reason">What’s wrong with it? (optional, for whoever wrote it)</label>
            <textarea id="out-reason" className="input" rows={2} maxLength={1000} autoFocus value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
        )}
        {asking === 'delete' && <p>Delete this draft? {d.status === 'sent' ? 'It only goes from the outbox. What’s published stays published, and the log keeps its entry.' : 'It can’t be brought back.'}</p>}
        <Problem text={error} />
        <div className="out-actions">
          {asking ? (
            <>
              <button className="btn ghost" onClick={() => setAsking(null)}>Cancel</button>
              {asking === 'reject'
                ? <button className="btn danger" disabled={busy} onClick={() => run(() => api.outreach.reject(project, d.id, reason.trim())).then((ok) => ok && setAsking(null))}>Reject the draft</button>
                : <button className="btn danger" disabled={busy} onClick={() => run(() => api.outreach.remove(project, d.id)).then((ok) => ok && pick(project))}>Delete the draft</button>}
            </>
          ) : (
            <>
              {['draft', 'approved', 'failed'].includes(d.status) && <button className="btn danger" disabled={busy} onClick={() => setAsking('reject')}>Reject…</button>}
              {(d.status === 'rejected' || d.status === 'sent') && <button className="btn ghost" disabled={busy} onClick={() => setAsking('delete')}><Trash2 size={14} /> Delete…</button>}
              <div className="spacer" />
              {canEdit(d) && d.files.some((f) => f.role === 'video') && <ChangeVideo project={project} d={d} />}
              {canEdit(d) && <button className="btn" data-home disabled={busy} onClick={startEdit}><Pencil size={14} /> Edit</button>}
              {d.status === 'approved' && d.way === 'direct' && <button className="btn" disabled={busy} onClick={() => run(() => api.outreach.edit(project, d.id, inputOf(d)))}>Take back the approval</button>}
              {approve && (
                <button className="btn primary" data-calm disabled={busy || !canApprove(d) || !files.urls || lost} onClick={() => d.stamp && run(async () => {
                  if (!(await files.check())) throw new Error('A file is gone or was changed, so this isn’t approved.')
                  await api.outreach.approve(project, d.id, d.stamp!)
                })}>
                  <Check size={14} /> {d.way === 'hand' || state.stopped ? 'Approve' : d.status === 'failed' ? 'Approve and try again' : 'Approve and publish'}
                </button>
              )}
              {!approve && next && !(d.status === 'approved' && d.way === 'hand') && d.status !== 'unknown' && <button className="btn primary" onClick={() => pick(project, next)}>Go to the next one that waits</button>}
            </>
          )}
        </div>
      </footer>
    </>
  )
}

/* ---------- Writing ---------- */

/** What can be written there without answering somebody. */
const kindsOf = (info: ChannelInfo) => DRAFT_KINDS.filter((k) => k !== 'reply' && info.max[k] && info.can[k].way !== 'no')

function NewDraft({ state }: { state: OutreachState }) {
  const all = channelsIn(state.connections).filter((i) => kindsOf(i).length && isReady(state, i.id))
  const ready = all.filter((i) => i.signIn === 'none' || state.connections.some((c) => c.channel === i.id && isSetUp(c)))
  const [id, setId] = useState((ready[0] ?? all[0])?.id)
  const [kind, setKind] = useState<DraftKind | null>(null)
  const [role, setRole] = useState<Role>('marketing')
  const info = all.find((i) => i.id === id)
  if (!info) return <Empty state={state} />
  const kinds = kindsOf(info)
  const chosen = kind && kinds.includes(kind) ? kind : kinds[0]
  const begin = (e: FormEvent) => {
    e.preventDefault()
    const key = `${NEW} ${Date.now()}`
    const options = Object.fromEntries((info.options ?? []).filter((o) => o.kinds.includes(chosen) && o.preset).map((o) => [o.key, o.preset!]))
    keepEdit(state.project, key, { id: null, version: 0, input: { role: info.perRole ? role : 'marketing', channel: id, kind: chosen, title: info.max[chosen]?.title ? '' : null, body: '', answers: null, options, files: [] } })
    pick(state.project, key)
  }
  const options = (list: ChannelInfo[]) => list.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)
  return (
    <form className="out-scroll" onSubmit={begin}>
      <header className="out-head"><h2>Write a draft yourself</h2><p className="hint">To answer somebody, start from their comment in the inbox.</p></header>
      <div className="field narrow">
        <label htmlFor="out-new-channel">Channel</label>
        <select id="out-new-channel" className="select" autoFocus value={id} onChange={(e) => setId(e.target.value)}>
          {ready.length > 0 && <optgroup label="Ready">{options(ready)}</optgroup>}
          {ready.length < all.length && <optgroup label="Not connected yet">{options(all.filter((i) => !ready.includes(i)))}</optgroup>}
        </select>
      </div>
      {kinds.length > 1 && (
        <div className="seg out-start" role="group" aria-label="Kind of draft">{kinds.map((k) => <button type="button" key={k} aria-pressed={k === chosen} onClick={() => setKind(k)}>{DRAFT_LABEL[k]}</button>)}</div>
      )}
      {info.perRole && (
        <div className="seg out-start" role="group" aria-label="With whose connection">{(['marketing', 'support'] as Role[]).map((r) => <button type="button" key={r} aria-pressed={r === role} onClick={() => setRole(r)}>{ROLE_NAME[r]}’s</button>)}</div>
      )}
      {info.can[chosen].note && <p className="hint">{info.can[chosen].note}</p>}
      <div className="out-actions"><button className="btn primary">Start writing</button></div>
    </form>
  )
}

function Editor({ state, id, edit, draft }: { state: OutreachState; id: string; edit: Edit; draft?: Draft }) {
  const { project } = state
  const { input } = edit
  const info = channelIn(state.connections, input.channel, input.role)
  const c = connectionOf(state, input.channel, input.role)
  const { busy, error, run } = useRun()
  const max = useMemo(() => ({ ...info?.max[input.kind], ...c?.max?.[input.kind] }), [info, c, input.kind])
  const change = (patch: Partial<DraftInput>) => keepEdit(project, id, { ...edit, input: { ...input, ...patch } })
  const item = input.answers ? state.items.find((i) => i.id === input.answers) : undefined
  const over = !!info && ((!!max.title && lengthOf(input.title ?? '', info) > max.title) || (!!max.body && lengthOf(input.body, info) > max.body))
  const gone = !!edit.id && !draft
  const changed = !!draft && draft.version !== edit.version
  const locked = !!draft && !canEdit(draft)
  const untouched = draft ? JSON.stringify(inputOf(draft)) === JSON.stringify(input) : !input.body && !input.title && !input.files.length

  const save = (e: FormEvent) => {
    e.preventDefault()
    if (busy || over || locked) return
    void run(async () => {
      const to = edit.id && !gone ? (await api.outreach.edit(project, edit.id, input), edit.id) : await api.outreach.add(project, input)
      dropEdit(project, id)
      pick(project, to)
    })
  }
  const leave = () => {
    if (!untouched && !confirm(edit.id ? 'Throw away your changes?' : 'Throw away this draft?')) return
    dropEdit(project, id)
    pick(project, edit.id && !gone ? edit.id : undefined)
  }
  if (!info) return <div className="center"><button className="btn" onClick={leave}>Switchboard no longer has this channel. Throw away this text</button></div>

  return (
    <form className="out-edit" onSubmit={save} noValidate>
      <div className="out-scroll">
        <header className="out-head">
          <h2>{edit.id ? 'Edit' : 'Write'}: {DRAFT_LABEL[input.kind].toLowerCase()} on {info.name}</h2>
          {info.perRole && <p className="hint">With the {ROLE_NAME[input.role]}’s connection</p>}
        </header>
        {gone && <p className="field-warn"><TriangleAlert size={14} /> This draft was deleted in the meantime. Saving makes a new one.</p>}
        {locked && <p className="field-warn"><TriangleAlert size={14} /> This draft is going out or may be out already, so it can’t be changed any more.</p>}
        {changed && !locked && <p className="field-warn"><TriangleAlert size={14} /> Somebody changed this draft since you began. Saving replaces their version.</p>}
        {draft?.status === 'approved' && <p className="hint">This draft is approved and can go out until you save. Saving takes back the approval.</p>}
        {item && <section className="out-original" aria-label="What it answers"><h3>What it answers</h3><p className="hint"><b><Said text={item.author} /></b>, {ago(item.at)}</p><SaidText text={item.text} /></section>}
        {info.rules && <p className="out-note"><strong>On {info.name}:</strong> {info.rules}</p>}
        {!!max.title && (
          <div className="field">
            <label htmlFor="out-title">Title</label>
            <input id="out-title" className="input" value={input.title ?? ''} aria-describedby="out-title-n" onChange={(e) => change({ title: e.target.value })} />
            <Counter id="out-title-n" text={input.title ?? ''} max={max.title} info={info} ours={max.ours} />
          </div>
        )}
        <div className="field">
          <label htmlFor="out-body">{input.kind === 'video' ? 'Description' : 'Text'}</label>
          <textarea id="out-body" className="input out-body" autoFocus rows={input.kind === 'reply' ? 8 : 12} value={input.body} aria-describedby="out-body-n" onChange={(e) => change({ body: e.target.value })} />
          <div className="out-under">
            <span className="hint">{{ markdown: 'Markdown works here.', html: 'Written as HTML.', bbcode: 'Written as BBCode, for example [b]bold[/b].', plain: 'Plain text, without formatting.' }[info.format]}</span>
            {!!max.body && <Counter id="out-body-n" text={input.body} max={max.body} info={info} ours={max.ours} />}
          </div>
        </div>
        {info.options?.filter((o) => o.kinds.includes(input.kind) && (!o.withFiles || input.files.length > 0)).map((o) => <OptionField key={o.key} o={o} value={input.options[o.key] ?? ''} onChange={(v) => change({ options: { ...input.options, [o.key]: v } })} />)}
        {info.files?.filter((f) => f.kind === input.kind).map((rule) => (
          <Files key={rule.role} rule={rule} files={input.files} onChange={(files) => change({ files })} />
        ))}
      </div>
      <footer className="out-foot">
        <Problem text={error} />
        <div className="out-actions">
          <span className="hint">Saving doesn’t publish anything.</span>
          <div className="spacer" />
          <button type="button" className="btn ghost" disabled={busy} onClick={leave}>{edit.id ? 'Cancel' : 'Throw away the draft'}</button>
          <button className="btn primary" disabled={busy || over || locked}>{busy ? <><LoaderCircle size={14} className="spin" /> Saving…</> : 'Save draft'}</button>
        </div>
      </footer>
    </form>
  )
}

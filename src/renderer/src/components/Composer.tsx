// The message box and the controls under it, laid out like Claude's own: + for files on the
// left; dictation, voice replies and send on the right; folder, account and permission mode
// below on the left; model, effort and fast mode below on the right.
import { memo, useEffect, useRef, useState } from 'react'
import { ArrowUp, AudioLines, CircleUserRound, Copy, FileText, Folder, FolderOpen, LoaderCircle, Mic, Plus, Settings2, ShieldCheck, Square, X } from 'lucide-react'
import { EFFORT_LABEL, NEWEST_MODELS, type Effort, type ModelOption, type PermissionMode } from '../../../shared/types'
import { api } from '../api'
import { MAX_ATTACHMENTS, fmtBytes, toAttachment, type PendingAttachment } from '../attachments'
import { supportsFast, useApp, type ComposerPrefs, type Draft } from '../state'
import { accountColor, basename, fmtPct, isLimited, usageScore } from '../util'
import { stopSpeaking } from '../voice'
import { Dropdown, MenuHeading, MenuItem, MenuSeparator, SubMenu } from './Menu'

export const MODES: { value: PermissionMode; label: string; desc: string }[] = [
  { value: 'default', label: 'Ask before acting', desc: 'Asks before edits, commands and web access' },
  { value: 'acceptEdits', label: 'Accept edits', desc: 'Edits go ahead; commands still ask' },
  { value: 'plan', label: 'Plan mode', desc: 'Reads and plans, then asks to start' },
  { value: 'auto', label: 'Auto mode', desc: 'Routine actions go ahead; risky ones ask' },
  { value: 'bypassPermissions', label: 'Bypass permissions', desc: 'Nothing asks. Sandboxes only' }
]

const EFFORT_DESC: Record<Effort, string> = {
  default: 'The model’s own default',
  low: 'Quickest replies',
  medium: 'Balanced speed and depth',
  high: 'More thorough',
  xhigh: 'Deeper reasoning for hard problems',
  max: 'Most thorough, slowest'
}

const EMPTY: Draft = { text: '', attachments: [] }
const isWin = navigator.userAgent.includes('Windows')

/** The model shown for a preference: "default" is shown as the model it resolves to. */
export function displayModel(models: ModelOption[], value: string): ModelOption | undefined {
  const m = models.find((x) => x.value === value)
  if (value === 'default' && m?.resolved) return models.find((x) => x.value !== 'default' && x.resolved === m.resolved) ?? m
  return m
}

function ModelMenu({ prefs, set }: { prefs: ComposerPrefs; set: (p: Partial<ComposerPrefs>) => void }) {
  const models = useApp((s) => s.models)
  const outdated = useApp((s) => !!s.info?.claudeOutdated)
  const updating = useApp((s) => s.claudeUpdating)
  const primary = models.filter((m) => m.value !== 'default').slice(0, 4)
  const more = models.filter((m) => !primary.includes(m))
  const shown = displayModel(models, prefs.model)
  const label = shown ? shown.label.replace(/ \(recommended\)$/, '') : prefs.model
  const efforts = (shown?.efforts?.length ? shown.efforts : ['low', 'medium', 'high', 'xhigh', 'max']) as Effort[]
  const isChecked = (m: ModelOption) => m.value === prefs.model || (prefs.model === 'default' && m === shown && m.value !== 'default')

  const pick = (m: ModelOption) => {
    const ok = !m.efforts?.length || prefs.effort === 'default' || m.efforts.includes(prefs.effort)
    set({ model: m.value, ...(ok ? {} : { effort: 'default' as Effort }) })
  }

  return (
    <Dropdown
      label="Model"
      align="right"
      buttonTitle={shown?.description ? `${label}: ${shown.description}` : 'Model and effort'}
      button={
        <>
          <span>{label}</span>
          {prefs.effort !== 'default' && <span className="sub">{EFFORT_LABEL[prefs.effort]}</span>}
        </>
      }
      onKey={(key, close) => {
        const n = Number(key)
        if (n >= 1 && n <= primary.length) {
          pick(primary[n - 1])
          close()
          return true
        }
        return false
      }}
    >
      {(close) => (
        <>
          {primary.map((m, i) => (
            <MenuItem key={m.value} checked={isChecked(m)} hint={i + 1} title={m.description} onSelect={() => { pick(m); close() }}>
              {m.label}
            </MenuItem>
          ))}
          {outdated && (
            <MenuItem disabled={updating} description={`Update Claude Code to get ${NEWEST_MODELS.names}`} onSelect={() => { useApp.getState().updateClaude(); close() }}>
              {updating ? 'Updating Claude Code…' : 'Get the newest models'}
            </MenuItem>
          )}
          <MenuSeparator />
          <SubMenu label="Effort" value={EFFORT_LABEL[prefs.effort]}>
            {(['default', ...efforts] as Effort[]).map((e) => (
              <MenuItem key={e} checked={prefs.effort === e} description={EFFORT_DESC[e]} onSelect={() => { set({ effort: e }); close() }}>
                {EFFORT_LABEL[e]}
              </MenuItem>
            ))}
          </SubMenu>
          {more.length > 0 && (
            <>
              <MenuSeparator />
              <SubMenu label="More models">
                {more.map((m) => (
                  <MenuItem key={m.value} checked={m.value === prefs.model} description={m.description} onSelect={() => { pick(m); close() }}>
                    {m.label}
                  </MenuItem>
                ))}
              </SubMenu>
            </>
          )}
        </>
      )}
    </Dropdown>
  )
}

function FastSwitch({ prefs, set }: { prefs: ComposerPrefs; set: (p: Partial<ComposerPrefs>) => void }) {
  const models = useApp((s) => s.models)
  const ok = supportsFast(models, prefs.model)
  const on = ok && prefs.fast
  const name = displayModel(models, prefs.model)?.label ?? 'This model'
  const title = !ok
    ? `Fast mode isn’t available for ${name}`
    : on
      ? 'Fast mode is on: quicker replies, billed as extra usage on Claude plans'
      : 'Fast mode: quicker replies, billed as extra usage on Claude plans'
  return <button role="switch" aria-checked={on} aria-label="Fast mode" title={title} className="switch" disabled={!ok} onClick={() => set({ fast: !prefs.fast })} />
}

function FolderChip({ sessionKey, cwd }: { sessionKey: string; cwd: string }) {
  const sessions = useApp((s) => s.sessions)
  const isNew = sessionKey === '__new'
  const recent = [...new Set(sessions.map((s) => s.cwd).filter(Boolean))].filter((c) => c !== cwd).slice(0, 8)
  const reveal = isWin ? 'Open in File Explorer' : navigator.userAgent.includes('Mac') ? 'Show in Finder' : 'Open folder'
  return (
    <Dropdown
      label="Folder"
      buttonTitle={cwd || 'Choose a folder'}
      button={
        <>
          <Folder size={15} />
          <span>{cwd ? basename(cwd) : 'Choose a folder'}</span>
        </>
      }
    >
      {(close) =>
        isNew ? (
          <>
            {recent.length > 0 && <MenuHeading>Recent folders</MenuHeading>}
            {recent.map((c) => (
              <MenuItem key={c} icon={<Folder size={15} />} description={c} onSelect={() => { useApp.getState().setDraftCwd(c); close() }}>
                {basename(c)}
              </MenuItem>
            ))}
            {recent.length > 0 && <MenuSeparator />}
            <MenuItem
              icon={<FolderOpen size={15} />}
              onSelect={async () => {
                close()
                const p = await api.pickFolder(cwd)
                if (p) useApp.getState().setDraftCwd(p)
              }}
            >
              Choose a folder…
            </MenuItem>
          </>
        ) : (
          <>
            <MenuHeading>{cwd}</MenuHeading>
            <MenuItem icon={<FolderOpen size={15} />} onSelect={() => { api.openPath(cwd); close() }}>
              {reveal}
            </MenuItem>
            <MenuItem icon={<Copy size={15} />} onSelect={() => { navigator.clipboard.writeText(cwd); close() }}>
              Copy path
            </MenuItem>
          </>
        )
      }
    </Dropdown>
  )
}

function AccountChip({ prefs, set, current }: { prefs: ComposerPrefs; set: (p: Partial<ComposerPrefs>) => void; current: string | null }) {
  const accounts = useApp((s) => s.accounts)
  const signedIn = accounts.filter((a) => a.loggedIn)
  const pinned = accounts.find((a) => a.id === prefs.accountId)
  const live = accounts.find((a) => a.id === current)
  const shownId = pinned?.id ?? live?.id ?? null
  const label = pinned ? pinned.label : live ? live.label : 'Automatic'
  const title = pinned
    ? `This session uses ${pinned.label}`
    : live
      ? `Automatic: on ${live.label} now. Switchboard picks the account with the most headroom.`
      : 'Automatic: Switchboard picks the account with the most headroom'
  return (
    <Dropdown
      label="Account"
      buttonTitle={title}
      button={
        <>
          {shownId ? <span className="dot" style={{ background: accountColor(shownId) }} /> : <CircleUserRound size={15} />}
          <span>{label}</span>
          {!pinned && live && <span className="sub">auto</span>}
        </>
      }
    >
      {(close) => (
        <>
          <MenuItem checked={!prefs.accountId} description="Balances usage across your accounts" onSelect={() => { set({ accountId: null }); close() }}>
            Automatic
          </MenuItem>
          {signedIn.length > 0 && <MenuSeparator />}
          {signedIn.map((a) => {
            const used = usageScore(a.usage)
            return (
              <MenuItem
                key={a.id}
                checked={prefs.accountId === a.id}
                icon={<span className="dot" style={{ background: accountColor(a.id) }} />}
                description={isLimited(a) ? 'At its usage limit' : used != null ? `${fmtPct(used)} of plan used` : a.email ?? undefined}
                onSelect={() => { set({ accountId: a.id }); close() }}
              >
                {a.label}
              </MenuItem>
            )
          })}
          <MenuSeparator />
          <MenuItem icon={<Settings2 size={15} />} onSelect={() => { close(); useApp.getState().openSettings('accounts') }}>
            Manage accounts…
          </MenuItem>
        </>
      )}
    </Dropdown>
  )
}

function ModeChip({ prefs, set }: { prefs: ComposerPrefs; set: (p: Partial<ComposerPrefs>) => void }) {
  const mode = MODES.find((m) => m.value === prefs.permissionMode) ?? MODES[0]
  return (
    <Dropdown
      label="Permission mode"
      buttonTitle="Permission mode: what Claude may do without asking"
      button={
        <>
          <ShieldCheck size={15} />
          <span>{mode.label}</span>
        </>
      }
    >
      {(close) => (
        <>
          {MODES.map((m) => (
            <MenuItem key={m.value} checked={prefs.permissionMode === m.value} description={m.desc} onSelect={() => { set({ permissionMode: m.value }); close() }}>
              {m.label}
            </MenuItem>
          ))}
          <MenuSeparator />
          <MenuItem icon={<Settings2 size={15} />} onSelect={() => { close(); useApp.getState().openSettings('permissions') }}>
            Permission settings…
          </MenuItem>
        </>
      )}
    </Dropdown>
  )
}

function AttachmentChip({ a, onRemove, onOpen }: { a: PendingAttachment; onRemove: () => void; onOpen: (src: string) => void }) {
  if (a.preview) {
    return (
      <div className="attach-item image" title={`${a.name} · ${fmtBytes(a.size)}`}>
        <img src={a.preview} alt={a.name} onClick={() => onOpen(a.preview!)} />
        <button className="attach-remove" aria-label={`Remove ${a.name}`} onClick={onRemove}>
          <X size={12} />
        </button>
      </div>
    )
  }
  return (
    <div className="attach-item" title={a.att.kind === 'path' ? `${a.att.path}\nSent as a path; Claude opens it with its own tools.` : a.name}>
      <FileText size={18} className="attach-icon" />
      <div className="attach-meta">
        <span className="attach-name">{a.name}</span>
        <span className="attach-size">{a.att.kind === 'path' ? 'Sent as a path' : a.att.kind === 'pdf' ? `PDF · ${fmtBytes(a.size)}` : fmtBytes(a.size)}</span>
      </div>
      <button className="attach-remove" aria-label={`Remove ${a.name}`} onClick={onRemove}>
        <X size={12} />
      </button>
    </div>
  )
}

/** Messages written while Claude was working. Each sends when the turn ends, or now on request. */
function QueuedMessages({ sessionKey, busy }: { sessionKey: string; busy: boolean }) {
  const queue = useApp((s) => s.queues[sessionKey])
  if (!queue?.length) return null
  return (
    <div className="queue" aria-label="Queued messages">
      {queue.map((m, i) => {
        const files = m.attachments.length
        return (
          <div key={m.id} className="queued">
            <div className="queued-body">
              <div className="queued-text">{m.text || `${files} ${files === 1 ? 'attachment' : 'attachments'}`}</div>
              <div className="queued-meta">
                {m.sending ? (
                  'Sending…'
                ) : (
                  <>
                    {busy ? (i === 0 ? 'Sends when Claude finishes. ' : 'Queued. ') : 'Queued. '}
                    {m.text && files > 0 && `${files} ${files === 1 ? 'attachment' : 'attachments'}. `}
                    <button
                      className="link-btn"
                      onClick={() => useApp.getState().sendQueued(sessionKey, m.id, true)}
                      title={busy ? 'Give this to Claude now; it reads it at its next step' : 'Send this now'}
                    >
                      You can send now
                    </button>
                  </>
                )}
              </div>
            </div>
            <button className="icon-btn" aria-label="Remove queued message" title="Remove" disabled={m.sending} onClick={() => useApp.getState().removeQueued(sessionKey, m.id)}>
              <X size={14} />
            </button>
          </div>
        )
      })}
    </div>
  )
}

export const Composer = memo(function Composer({ sessionKey, cwd, busy, onStop, currentAccount }: { sessionKey: string; cwd: string; busy: boolean; onStop: () => void; currentAccount: string | null }) {
  const draft = useApp((s) => s.drafts[sessionKey]) ?? EMPTY
  const prefs = useApp((s) => s.prefs[sessionKey]) ?? useApp.getState().prefsFor(sessionKey)
  const voice = useApp((s) => s.settings?.voice)
  const [sending, setSending] = useState(false)
  const [reading, setReading] = useState(0)
  const [dragging, setDragging] = useState(false)
  const [lightbox, setLightbox] = useState<string | null>(null)
  const ta = useRef<HTMLTextAreaElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const set = (patch: Partial<ComposerPrefs>) => useApp.getState().setPrefs(sessionKey, patch)
  const setDraft = (patch: Partial<Draft>) => useApp.getState().setDraft(sessionKey, patch)
  const toast = (m: string) => useApp.getState().showToast(m)

  useEffect(() => {
    ta.current?.focus()
  }, [sessionKey])
  useEffect(() => {
    const el = ta.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 300) + 'px'
  }, [draft.text])

  const addFiles = (files: File[]) => {
    if (!files.length) return
    const room = MAX_ATTACHMENTS - (useApp.getState().drafts[sessionKey]?.attachments.length ?? 0)
    if (files.length > room) toast(`You can attach up to ${MAX_ATTACHMENTS} files to one message.`)
    const jobs = files.slice(0, Math.max(0, room)).map((f) => toAttachment(f))
    if (!jobs.length) return
    setReading((n) => n + jobs.length)
    // Add them together, in the order they were picked, once all are read.
    Promise.allSettled(jobs).then((results) => {
      const ok: PendingAttachment[] = []
      for (const r of results) {
        if (r.status === 'fulfilled') ok.push(r.value)
        else toast(r.reason?.message ?? String(r.reason))
      }
      if (ok.length) setDraft({ attachments: [...(useApp.getState().drafts[sessionKey]?.attachments ?? []), ...ok] })
      setReading((n) => n - jobs.length)
    })
  }

  // Drop files anywhere in the window.
  useEffect(() => {
    let depth = 0
    const hasFiles = (e: DragEvent) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files')
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return
      depth++
      setDragging(true)
    }
    const over = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      e.dataTransfer!.dropEffect = 'copy'
    }
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return
      depth = Math.max(0, depth - 1)
      if (!depth) setDragging(false)
    }
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      depth = 0
      setDragging(false)
      if (useApp.getState().settingsOpen) return
      addFiles([...e.dataTransfer!.files])
      ta.current?.focus()
    }
    window.addEventListener('dragenter', enter)
    window.addEventListener('dragover', over)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragenter', enter)
      window.removeEventListener('dragover', over)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
    }
  }, [sessionKey])

  const hasContent = !!draft.text.trim() || draft.attachments.length > 0
  const submit = async () => {
    if (!hasContent || sending || reading) return
    if (busy) {
      // Claude is mid-turn: hold the message and send it when the turn finishes.
      useApp.getState().enqueue(sessionKey, draft.text.trim(), draft.attachments)
      useApp.getState().setDraft(sessionKey, { text: '', attachments: [] })
      return
    }
    setSending(true)
    try {
      await useApp.getState().send(draft.text.trim(), draft.attachments)
      useApp.getState().setDraft(sessionKey, { text: '', attachments: [] })
    } catch {
      /* the toast says why */
    } finally {
      setSending(false)
    }
  }

  const speakOn = !!voice?.speakReplies
  const toggleSpeak = () => {
    if (!voice) return
    if (speakOn) stopSpeaking()
    api.setSettings({ voice: { ...voice, speakReplies: !speakOn } }).catch((e) => toast(e.message))
  }

  return (
    <div className="composer-area">
      <QueuedMessages sessionKey={sessionKey} busy={busy} />
      <div className="composer">
        {(draft.attachments.length > 0 || reading > 0) && (
          <div className="attach-tray">
            {draft.attachments.map((a) => (
              <AttachmentChip key={a.id} a={a} onOpen={setLightbox} onRemove={() => setDraft({ attachments: draft.attachments.filter((x) => x.id !== a.id) })} />
            ))}
            {reading > 0 && (
              <div className="attach-item busy">
                <LoaderCircle size={15} className="spin" /> Reading…
              </div>
            )}
          </div>
        )}
        <div className="composer-row">
          <button className="cbtn" title="Add files or images" aria-label="Add files or images" onClick={() => fileInput.current?.click()}>
            <Plus size={19} />
          </button>
          <input
            ref={fileInput}
            type="file"
            multiple
            hidden
            onChange={(e) => {
              addFiles([...(e.target.files ?? [])])
              e.target.value = ''
            }}
          />
          <textarea
            ref={ta}
            value={draft.text}
            rows={1}
            placeholder={busy ? 'Claude is working. You can write your next message.' : 'Ask Claude to do something'}
            aria-label="Message"
            onChange={(e) => setDraft({ text: e.target.value })}
            onPaste={(e) => {
              const files = [...e.clipboardData.files]
              if (files.length && !e.clipboardData.getData('text/plain')) {
                e.preventDefault()
                addFiles(files)
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                submit()
              }
            }}
          />
          {isWin && (
            <button
              className="cbtn"
              title="Dictate (Windows voice typing, Win + H)"
              aria-label="Dictate"
              onClick={() => {
                ta.current?.focus()
                api.startDictation().catch((e) => toast(e.message))
              }}
            >
              <Mic size={17} />
            </button>
          )}
          {busy ? (
            <>
              {hasContent && (
                <button className="send-btn" onClick={submit} disabled={reading > 0} aria-label="Queue message" title="Queue (Enter): sends when Claude finishes">
                  <ArrowUp size={17} strokeWidth={2.3} />
                </button>
              )}
              <button className="stop-btn" onClick={onStop} aria-label="Stop" title="Stop">
                <Square size={11} fill="currentColor" />
              </button>
            </>
          ) : hasContent ? (
            <button className="send-btn" onClick={submit} disabled={sending || reading > 0} aria-label="Send" title="Send (Enter)">
              {sending ? <LoaderCircle size={16} className="spin" /> : <ArrowUp size={17} strokeWidth={2.3} />}
            </button>
          ) : (
            <button className="cbtn" aria-pressed={speakOn} aria-label="Read replies aloud" title={speakOn ? 'Reading replies aloud. Click to stop.' : 'Read replies aloud'} onClick={toggleSpeak}>
              <AudioLines size={17} />
            </button>
          )}
        </div>
      </div>
      <div className="composer-foot">
        <FolderChip sessionKey={sessionKey} cwd={cwd} />
        <AccountChip prefs={prefs} set={set} current={currentAccount} />
        <ModeChip prefs={prefs} set={set} />
        <div className="spacer" />
        <ModelMenu prefs={prefs} set={set} />
        <FastSwitch prefs={prefs} set={set} />
      </div>
      {dragging && <div className="drop-overlay">Drop files to attach them</div>}
      {lightbox && (
        <div className="lightbox" onClick={() => setLightbox(null)} role="dialog" aria-label="Image">
          <img src={lightbox} alt="" />
        </div>
      )}
    </div>
  )
})

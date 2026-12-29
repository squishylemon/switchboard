// Settings → Plugins & connectors.
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { ChevronDown, ChevronRight, ExternalLink, LoaderCircle, LogIn, Plus, RefreshCw, Search, Trash2, TriangleAlert } from 'lucide-react'
import { connectorLabel } from '../../../shared/connectors'
import type { Connector, ConnectorInput, PluginInfo, PluginOffer } from '../../../shared/types'
import { fmtNumber } from '../../../shared/format'
import { api } from '../api'
import { useApp } from '../state'
import { basename } from '../util'
import { openFolderAsk } from './FolderAsk'

const toast = (e: unknown) => useApp.getState().showToast((e as Error).message)

export const CONNECTOR_STATUS: Record<Connector['status'], { text: string; tone: string }> = {
  connected: { text: 'Connected', tone: 'ok' },
  pending: { text: 'Connecting…', tone: 'info' },
  'needs-auth': { text: 'Needs sign-in', tone: 'warn' },
  failed: { text: 'Couldn’t connect', tone: 'hot' },
  disabled: { text: 'Off in this folder', tone: 'muted' },
  'not-started': { text: 'Not started', tone: 'muted' }
}

const FOLDER_STATE = {
  none: '',
  ask: 'Not started, because you haven’t decided yet',
  trusted: 'Trusted: they run in this folder’s sessions',
  without: 'Off: sessions start without them'
}

function sourceText(c: Connector): string {
  switch (c.source) {
    case 'claude.ai':
      return 'From claude.ai'
    case 'plugin':
      return `From the ${c.name.split(':')[1]} plugin`
    case 'everywhere':
      return 'Added for every folder'
    case 'here':
      return 'Added for this folder'
    case 'folder':
      return c.status === 'not-started' ? 'From this folder' : 'From this folder’s .mcp.json'
    case 'account':
      return 'Only on this account'
  }
}

/** A row that opens to show more. */
function Row({ title, sub, side, children }: { title: ReactNode; sub: ReactNode; side: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="ext-row">
      <div className="ext-head">
        <button className="ext-open" onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          <span className="ext-ident">
            <span className="ext-name">{title}</span>
            <span className="ext-sub">{sub}</span>
          </span>
        </button>
        {side}
      </div>
      {open && <div className="ext-body">{children}</div>}
    </div>
  )
}

function ConnectorRow({ c }: { c: Connector }) {
  const [busy, setBusy] = useState(false)
  const [removing, setRemoving] = useState(false)
  const name = connectorLabel(c.name)
  const status = CONNECTOR_STATUS[c.status]
  const run = (p: Promise<unknown>) => {
    setBusy(true)
    p.catch(toast).finally(() => setBusy(false))
  }
  const removable = c.source === 'everywhere' || c.source === 'here'
  return (
    <Row
      title={name}
      sub={
        <>
          {sourceText(c)}
          {c.status === 'connected' && ` · ${c.tools.length} ${c.tools.length === 1 ? 'tool' : 'tools'}`}
        </>
      }
      side={
        <>
          <span className={`pill ${c.signingIn ? 'info' : status.tone}`}>{c.signingIn ? 'Waiting for your browser…' : status.text}</span>
          {c.status === 'needs-auth' && (
            <button className="btn small primary" disabled={busy} onClick={() => run(api.signInConnector(c.name))}>
              <LogIn size={13} /> {c.signingIn ? 'Open again' : 'Sign in'}
            </button>
          )}
          {c.status === 'failed' && (
            <button className="btn small" disabled={busy} onClick={() => run(api.reconnectConnector(c.name))}>
              <RefreshCw size={13} className={busy ? 'spin' : ''} /> Try again
            </button>
          )}
          {c.status !== 'not-started' && <button
            role="switch"
            className="switch"
            aria-checked={c.status !== 'disabled'}
            aria-label={`Use ${name} in this folder`}
            title={c.status === 'disabled' ? 'Use it in this folder' : 'Don’t use it in this folder'}
            disabled={busy}
            onClick={() => run(api.toggleConnector(c.name, c.status === 'disabled'))}
          />}
        </>
      }
    >
      {c.error && <div className="acct-error">{c.error}</div>}
      {c.target && <code className="ext-target">{c.target}</code>}
      {c.tools.length > 0 && (
        <ul className="ext-tools">
          {c.tools.map((t) => (
            <li key={t.name} title={t.readOnly ? 'Only reads' : 'Can change things'}>
              {t.name.replace(/_+/g, ' ')}
              {t.readOnly && <span className="faint"> · only reads</span>}
            </li>
          ))}
        </ul>
      )}
      <div className="acct-actions">
        {c.status === 'connected' && (
          <button className="btn small" disabled={busy} onClick={() => run(api.reconnectConnector(c.name))}>
            <RefreshCw size={13} /> Reconnect
          </button>
        )}
        {c.status === 'connected' && /^https?:/.test(c.target) && c.source !== 'claude.ai' && (
          <button className="btn small" disabled={busy} onClick={() => run(api.signOutConnector(c.name))}>
            Sign out
          </button>
        )}
        {c.source === 'claude.ai' && (
          <a className="btn small" href="https://claude.ai/settings/connectors" target="_blank" rel="noreferrer">
            <ExternalLink size={13} /> Manage on claude.ai
          </a>
        )}
        {removable &&
          (removing ? (
            <span className="confirm">
              Remove {name} from {c.source === 'here' ? 'this folder' : 'every folder'}? Regular Claude Code loses it too.
              <button className="btn small danger" disabled={busy} onClick={() => run(api.removeConnector(c.name))}>
                Remove {name}
              </button>
              <button className="btn small" onClick={() => setRemoving(false)}>
                Keep it
              </button>
            </span>
          ) : (
            <button className="btn small ghost" onClick={() => setRemoving(true)}>
              <Trash2 size={13} /> Remove
            </button>
          ))}
      </div>
    </Row>
  )
}

const BLANK: ConnectorInput = { name: '', kind: 'http', command: '', url: '', extra: '', here: false }

function AddConnector({ cwd, onDone }: { cwd: string; onDone: () => void }) {
  const [form, setForm] = useState(BLANK)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (patch: Partial<ConnectorInput>) => {
    setForm((f) => ({ ...f, ...patch }))
    setError('')
  }
  const web = form.kind === 'http'
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      await api.addConnector(form)
      onDone()
    } catch (err) {
      setError((err as Error).message)
      setSaving(false)
    }
  }
  return (
    <form className="ext-form" onSubmit={submit}>
      <div className="seg" role="group" aria-label="Kind of connector">
        <button type="button" aria-pressed={web} onClick={() => set({ kind: 'http' })}>
          Web address
        </button>
        <button type="button" aria-pressed={!web} onClick={() => set({ kind: 'stdio' })}>
          Program on this computer
        </button>
      </div>
      <div className="field">
        <label htmlFor="ext-name">Name</label>
        <input id="ext-name" className="input" autoFocus value={form.name} maxLength={64} placeholder="github" spellCheck={false} onChange={(e) => set({ name: e.target.value })} />
      </div>
      <div className="field">
        <label htmlFor="ext-target">{web ? 'Address' : 'Command that starts it'}</label>
        <input
          id="ext-target"
          className="input"
          spellCheck={false}
          value={web ? form.url : form.command}
          placeholder={web ? 'https://example.com/mcp' : 'npx -y @modelcontextprotocol/server-filesystem C:\\Projects'}
          onChange={(e) => set(web ? { url: e.target.value } : { command: e.target.value })}
        />
      </div>
      <div className="field">
        <label htmlFor="ext-extra">{web ? 'Headers (optional)' : 'Environment variables (optional)'}</label>
        <textarea id="ext-extra" className="input rules" rows={2} spellCheck={false} value={form.extra} placeholder={web ? 'Authorization: Bearer …' : 'API_KEY=…'} onChange={(e) => set({ extra: e.target.value })} />
        <div className="hint">One per line. {web ? 'Leave this out when the connector has its own sign-in page.' : ''}</div>
      </div>
      <label className="check">
        <input type="checkbox" checked={form.here} onChange={(e) => set({ here: e.target.checked })} /> Only in {basename(cwd)}
      </label>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      <div className="acct-actions">
        <button type="submit" className="btn primary" disabled={saving}>
          {saving ? 'Adding…' : 'Add connector'}
        </button>
        <button type="button" className="btn ghost" onClick={onDone}>
          Cancel
        </button>
      </div>
    </form>
  )
}

function PluginRow({ p, busy }: { p: PluginInfo; busy: boolean }) {
  const [removing, setRemoving] = useState(false)
  const run = (action: 'uninstall' | 'enable' | 'disable' | 'update') => api.changePlugin(action, p.id).catch(toast)
  const from = p.marketplace === 'synced' ? 'From claude.ai' : p.marketplace === 'skills-dir' ? 'From a skills folder' : `From ${p.marketplace}`
  return (
    <Row
      title={
        <>
          {p.name} {p.version && <span className="faint">{p.version}</span>}
        </>
      }
      sub={[from, p.adds].filter(Boolean).join(' · ')}
      side={<button role="switch" className="switch" aria-checked={p.enabled} aria-label={`Use the ${p.name} plugin`} disabled={busy} onClick={() => run(p.enabled ? 'disable' : 'enable')} />}
    >
      {p.description && <div>{p.description}</div>}
      <div className="acct-actions">
        {p.managed && (
          <button className="btn small" disabled={busy} onClick={() => run('update')}>
            <RefreshCw size={13} /> Update
          </button>
        )}
        {p.managed &&
          (removing ? (
            <span className="confirm">
              Remove {p.name}?
              <button className="btn small danger" disabled={busy} onClick={() => run('uninstall')}>
                Remove {p.name}
              </button>
              <button className="btn small" onClick={() => setRemoving(false)}>
                Keep it
              </button>
            </span>
          ) : (
            <button className="btn small ghost" onClick={() => setRemoving(true)}>
              <Trash2 size={13} /> Remove
            </button>
          ))}
        {p.marketplace === 'synced' && <span className="hint">Add and remove these in your claude.ai settings.</span>}
      </div>
    </Row>
  )
}

function FindPlugins({ installed, busy }: { installed: PluginInfo[]; busy: boolean }) {
  const [query, setQuery] = useState('')
  const [found, setFound] = useState<{ offers: PluginOffer[]; total: number } | null>(null)
  const [state, setState] = useState<'idle' | 'loading' | 'failed'>('idle')
  const [active, setActive] = useState(false)
  const [source, setSource] = useState('')

  useEffect(() => {
    if (!active) return
    let stale = false
    setState('loading')
    const t = setTimeout(
      () =>
        api.searchPlugins(query).then(
          (r) => !stale && (setFound(r), setState('idle')),
          (e) => !stale && (setState('failed'), toast(e))
        ),
      found ? 150 : 0
    )
    return () => {
      stale = true
      clearTimeout(t)
    }
  }, [query, active])

  const have = new Set(installed.map((p) => p.id))
  return (
    <>
      <div className="search ext-search">
        <Search size={14} />
        <input spellCheck={false} placeholder="Find a plugin to install" aria-label="Find a plugin to install" value={query} onFocus={() => setActive(true)} onChange={(e) => setQuery(e.target.value)} />
        {state === 'loading' && <LoaderCircle size={14} className="spin" />}
      </div>
      {active && found && (
        <div className="ext-list">
          {found.offers.map((o) => (
            <div key={o.id} className="ext-row ext-offer">
              <div className="ext-ident">
                <span className="ext-name">
                  {o.name}
                  {o.url && (
                    <a href={o.url} target="_blank" rel="noreferrer" aria-label={`Open ${o.name}’s page`} title={o.url}>
                      <ExternalLink size={12} />
                    </a>
                  )}
                </span>
                <span className="ext-desc">{o.description || 'No description.'}</span>
              </div>
              {have.has(o.id) ? (
                <span className="pill muted">Installed</span>
              ) : (
                <button className="btn small" disabled={busy} onClick={() => api.changePlugin('install', o.id).catch(toast)}>
                  <Plus size={13} /> Install
                </button>
              )}
            </div>
          ))}
          {found.total === 0 && <div className="empty-card">No plugin matches “{query}”.</div>}
          {found.total > found.offers.length && <p className="hint">Showing {found.offers.length} of {fmtNumber(found.total)}. Type to narrow it down.</p>}
        </div>
      )}
      <p className="hint">A plugin can run programs on your computer, so install the ones you trust.</p>
      <details className="editor-section">
        <summary>
          <ChevronRight size={14} /> Add a marketplace
        </summary>
        <div className="editor-section-body">
          <div className="add-account">
            <input className="input" value={source} spellCheck={false} placeholder="owner/repository, an address or a folder" aria-label="Marketplace" onChange={(e) => setSource(e.target.value)} />
            <button className="btn" disabled={busy || !source.trim()} onClick={() => api.addMarketplace(source).then(() => { setSource(''); setFound(null); setActive(false) }, toast)}>
              Add
            </button>
          </div>
        </div>
      </details>
    </>
  )
}

export default function ExtensionsTab() {
  const ext = useApp((s) => s.extensions)
  const allAccounts = useApp((s) => s.accounts)
  const sessions = useApp((s) => s.sessions)
  const projects = useApp((s) => s.projects)
  const accounts = allAccounts.filter((a) => a.loggedIn)
  // Start with what's on screen: the open session's folder and account.
  const [cwd, setCwd] = useState(() => {
    const s = useApp.getState()
    return s.sessions.find((x) => x.id === s.activeId)?.cwd || s.draftCwd
  })
  const [picked, setPicked] = useState<string | null>(() => {
    const s = useApp.getState()
    return (s.activeId && (s.runtimes[s.activeId]?.accountId ?? s.sessions.find((x) => x.id === s.activeId)?.accountId)) || null
  })
  const [adding, setAdding] = useState(false)
  const [refreshing, setRefreshing] = useState(0)
  const account = accounts.find((a) => a.id === picked) ?? accounts[0]
  const folders = useMemo(() => [...new Set([cwd, ...projects.flatMap((p) => p.folders), ...sessions.map((s) => s.cwd)].filter(Boolean))].slice(0, 30), [cwd, projects, sessions])
  const accountId = account?.id

  useEffect(() => {
    if (!accountId) return
    api.openExtensions(accountId, cwd).catch(toast)
    return () => void api.closeExtensions().catch(() => {})
  }, [accountId, cwd, refreshing])

  if (!account) {
    return (
      <div className="tab">
        <h2>Plugins & connectors</h2>
        <div className="empty-card">Sign in to an account first. Connectors from claude.ai come with it.</div>
      </div>
    )
  }

  const mine = ext?.accountId === accountId && ext?.cwd === cwd ? ext : null
  const connectors = mine?.connectors ?? []
  const plugins = mine?.plugins ?? []
  const busy = !!mine?.busy
  return (
    <div className="tab">
      <div className="tab-head">
        <h2>Plugins & connectors</h2>
        {mine?.busy && (
          <span className="topbar-status" role="status">
            <LoaderCircle size={13} className="spin" /> {mine.busy}
          </span>
        )}
      </div>
      <p className="muted">
        Connectors let Claude use other apps and services. Plugins add commands, skills and connectors. What you add here works on every account, and in Claude Code itself.
      </p>
      <div className="grid2">
        <div className="field">
          <label htmlFor="ext-folder">Folder</label>
          <select
            id="ext-folder"
            className="select"
            value={cwd}
            onChange={async (e) => {
              if (e.target.value) return setCwd(e.target.value)
              const f = await api.pickFolder(cwd)
              if (f) setCwd(f)
            }}
          >
            {folders.map((f) => (
              <option key={f} value={f} title={f}>
                {basename(f)} ({f})
              </option>
            ))}
            <option value="">Choose another folder…</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="ext-account">Account</label>
          <select id="ext-account" className="select" value={accountId} onChange={(e) => setPicked(e.target.value)}>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {mine?.folder && mine.folder.state !== 'none' && (
        <div className="ext-list">
          <div className="ext-row ext-offer">
            <span className="ext-ident">
              <span className="ext-name">This folder’s own programs</span>
              <span className="ext-sub">{FOLDER_STATE[mine.folder.state]}</span>
            </span>
            <button className="btn small" onClick={() => void openFolderAsk(cwd).then((done) => done && setRefreshing((n) => n + 1))}>Look and decide…</button>
          </div>
        </div>
      )}

      <div className="tab-head ext-section">
        <h3>Connectors</h3>
        <button className="btn small ghost" title="Look again" onClick={() => setRefreshing((n) => n + 1)}>
          <RefreshCw size={13} className={mine?.loading ? 'spin' : ''} /> Refresh
        </button>
        <div className="spacer" />
        {!adding && (
          <button className="btn small" onClick={() => setAdding(true)}>
            <Plus size={13} /> Add connector
          </button>
        )}
      </div>
      {adding && <AddConnector cwd={cwd} onDone={() => setAdding(false)} />}
      {mine?.error && (
        <div className="field-warn">
          <TriangleAlert size={13} />
          <span>{mine.error}</span>
        </div>
      )}
      <div className="ext-list">
        {connectors.map((c) => (
          <ConnectorRow key={`${c.name} ${c.status === 'not-started'}`} c={c} />
        ))}
        {!connectors.length && !mine?.error && (
          <div className="empty-card">
            {!mine || mine.loading ? (
              'Looking for connectors…'
            ) : (
              <>
                No connectors here yet. Add one above, or{' '}
                <a href="https://claude.ai/settings/connectors" target="_blank" rel="noreferrer">
                  connect your apps on claude.ai
                </a>
                .
              </>
            )}
          </div>
        )}
      </div>
      <p className="hint">The switches are for this folder, on every account. Each account signs in to a connector by itself.</p>

      <h3>Plugins</h3>
      <div className="ext-list">
        {plugins.map((p) => (
          <PluginRow key={p.id} p={p} busy={busy} />
        ))}
        {!plugins.length && <div className="empty-card">No plugins installed.</div>}
      </div>
      <FindPlugins installed={plugins} busy={busy} />
    </div>
  )
}

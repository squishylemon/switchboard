import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, FolderOpen, Gauge, LogIn, LogOut, Megaphone, Palette, Play, Plug, RefreshCw, Settings as SettingsIcon, ShieldCheck, Trash2, TriangleAlert, Users, X } from 'lucide-react'
import { APP_NAME, LITE } from '../../../shared/edition'
import { EFFORT_LABEL, NEWEST_MODELS, RULE_RE, type AccountView, type AutoAllow, type Effort, type PermissionMode, type Settings, type Spelling, type Strategy, type UpdateChannel, type UpdateState } from '../../../shared/types'
import { CURRENCIES, currencyName, fmtDate, fmtMoney, fmtNumber, fmtTime, type Formats } from '../../../shared/format'
import { api } from '../api'
import { useApp, type SettingsTab } from '../state'
import {
  accountColor, addStats, combinedUsage, emptyStats, fmtReset, fmtTokens, fmtUsd, isLimited, planName, sumStats, totalTokens, usageScore, weekUsedUp
} from '../util'
import { LimitTokens, TotalTokens } from './TokenUse'
import { FiveHourAverage, UsageBar } from './UsageBar'
import { UsageEvents } from './UsageEvents'
import { pickMode } from './BypassAsk'
import { MODES } from './Composer'
import { SetupCard } from './SetupCard'
import { useModal } from './modal'
import ExtensionsTab from './ExtensionsTab'
import ThemesTab from './ThemesTab'
import { canSpeak, speak, stopSpeaking, voices } from '../voice'

// Switchboard Lite is built without it. (The constant itself, or the bundler puts it in after all.)
const ChannelsTab = __LITE__ ? null : lazy(() => import('./OutreachSettings'))

const TABS: { id: SettingsTab; label: string; icon: ReactNode }[] = [
  { id: 'accounts', label: 'Accounts', icon: <Users size={15} /> },
  { id: 'usage', label: 'Usage', icon: <Gauge size={15} /> },
  { id: 'permissions', label: 'Permissions', icon: <ShieldCheck size={15} /> },
  { id: 'extensions', label: 'Plugins & connectors', icon: <Plug size={15} /> },
  ...(LITE ? [] : [{ id: 'channels' as const, label: 'Channels', icon: <Megaphone size={15} /> }]),
  { id: 'themes', label: 'Themes', icon: <Palette size={15} /> },
  { id: 'general', label: 'General', icon: <SettingsIcon size={15} /> }
]

function act(p: Promise<unknown>) {
  p.catch((e) => useApp.getState().showToast(e.message))
}

function StatusPill({ a }: { a: AccountView }) {
  if (a.loginInProgress) return <span className="pill info">Signing in…</span>
  if (!a.loggedIn) return <span className="pill muted">Not signed in</span>
  if (!a.enabled) return <span className="pill muted">Off</span>
  if (isLimited(a)) return <span className="pill hot">Limited until {fmtReset(a.limitedUntil)}</span>
  return <span className="pill ok">Signed in</span>
}

function AccountCard({ a, index, count }: { a: AccountView; index: number; count: number }) {
  const [editing, setEditing] = useState(false)
  const [label, setLabel] = useState(a.label)
  const [confirming, setConfirming] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  useEffect(() => setLabel(a.label), [a.label])

  const saveLabel = () => {
    setEditing(false)
    if (label.trim() && label.trim() !== a.label) act(api.updateAccount(a.id, { label: label.trim() }))
    else setLabel(a.label)
  }

  return (
    <div className={`acct-card ${a.enabled ? '' : 'disabled'}`}>
      <div className="acct-card-head">
        <span className="dot big" style={{ background: accountColor(a.id) }} />
        <div className="acct-ident">
          {editing ? (
            <input
              className="input"
              autoFocus
              spellCheck={false}
              value={label}
              aria-label="Account name"
              onChange={(e) => setLabel(e.target.value)}
              onBlur={saveLabel}
              onKeyDown={(e) => {
                if (e.key === 'Enter') saveLabel()
                if (e.key === 'Escape') {
                  setLabel(a.label)
                  setEditing(false)
                }
              }}
            />
          ) : (
            <button className="acct-name" onClick={() => setEditing(true)} title="Rename">
              {a.label}
            </button>
          )}
          <div className="acct-sub">
            {a.email ?? 'No account signed in'}
            {a.subscriptionType ? ` · ${planName(a.subscriptionType)}` : ''}
            {a.organization ? ` · ${a.organization}` : ''}
          </div>
        </div>
        <StatusPill a={a} />
      </div>

      {a.loggedIn && a.usage?.available && (
        <div className="acct-usage">
          <UsageBar label="5-hour" value={a.usage.fiveHour?.utilization ?? null} resetsAt={a.usage.fiveHour?.resetsAt} />
          <UsageBar label="Weekly" value={a.usage.sevenDay?.utilization ?? null} resetsAt={a.usage.sevenDay?.resetsAt} />
        </div>
      )}
      <UsageEvents account={a} usage={a.loggedIn && a.usage?.available ? a.usage : null} />
      {a.lastError && <div className="acct-error">{a.lastError}</div>}

      <div className="acct-actions">
        {a.loggedIn ? (
          <button className="btn" onClick={() => act(api.logout(a.id))}>
            <LogOut size={14} /> Sign out
          </button>
        ) : (
          <button className="btn primary" disabled={a.loginInProgress} onClick={() => act(api.login(a.id))}>
            <LogIn size={14} /> {a.loginInProgress ? 'Waiting for sign-in…' : 'Sign in'}
          </button>
        )}
        <button
          className="btn"
          disabled={refreshing}
          onClick={() => {
            setRefreshing(true)
            api.refreshAccounts(a.id).catch((e) => useApp.getState().showToast(e.message)).finally(() => setRefreshing(false))
          }}
        >
          <RefreshCw size={14} className={refreshing ? 'spin' : ''} /> Refresh
        </button>
        <label className="check">
          <input type="checkbox" checked={a.enabled} onChange={(e) => act(api.updateAccount(a.id, { enabled: e.target.checked }))} /> Use for new sessions
        </label>
        <div className="spacer" />
        <button className="icon-btn" disabled={index === 0} onClick={() => act(api.moveAccount(a.id, -1))} title="Move up" aria-label="Move up">
          <ArrowUp size={14} />
        </button>
        <button className="icon-btn" disabled={index === count - 1} onClick={() => act(api.moveAccount(a.id, 1))} title="Move down" aria-label="Move down">
          <ArrowDown size={14} />
        </button>
        {confirming ? (
          <span className="confirm">
            Remove “{a.label}”? It is signed out and its login folder deleted. Shared sessions stay.
            <button className="btn danger" onClick={() => act(api.removeAccount(a.id))}>
              Remove {a.label}
            </button>
            <button className="btn" onClick={() => setConfirming(false)}>
              Cancel
            </button>
          </span>
        ) : (
          <button className="icon-btn" onClick={() => setConfirming(true)} title="Remove account" aria-label={`Remove ${a.label}`}>
            <Trash2 size={14} />
          </button>
        )}
      </div>
    </div>
  )
}

function AccountsTab() {
  const accounts = useApp((s) => s.accounts)
  const settings = useApp((s) => s.settings)!
  const info = useApp((s) => s.info)
  const [label, setLabel] = useState('')
  const [adding, setAdding] = useState(false)

  const add = async () => {
    setAdding(true)
    try {
      await api.addAccount(label || `Account ${accounts.length + 1}`)
      setLabel('')
    } catch (e) {
      useApp.getState().showToast((e as Error).message)
    } finally {
      setAdding(false)
    }
  }

  return (
    <div className="tab">
      <h2>Accounts</h2>
      <p className="muted">
        Each account signs in through the Claude Code CLI (<code>claude auth login</code>) and keeps its login in its own folder. Sessions, settings, skills and plugins are shared from{' '}
        <code>{settings.sharedDir}</code>, so any account can pick up any session.
      </p>
      {!info?.claudePath && <SetupCard compact />}

      <div className="add-account">
        <input
          className="input"
          placeholder={`Name, e.g. "Personal" or "Work"`}
          value={label}
          spellCheck={false}
          aria-label="New account name"
          onChange={(e) => setLabel(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
        />
        <button className="btn primary" onClick={add} disabled={adding || !info?.claudePath}>
          <LogIn size={14} /> Add and sign in
        </button>
      </div>
      <p className="hint">A terminal window opens and your browser goes to the Claude sign-in page. Sign in with the account you want to add; the window closes when you're done.</p>

      <div className="acct-list">
        {accounts.length === 0 && <div className="empty-card">No accounts yet. Add your first one above.</div>}
        {accounts.map((a, i) => (
          <AccountCard key={a.id} a={a} index={i} count={accounts.length} />
        ))}
      </div>
    </div>
  )
}

function UsageTab() {
  const accounts = useApp((s) => s.accounts)
  const [refreshing, setRefreshing] = useState(false)
  const combined = combinedUsage(accounts)
  const periods: [string, number][] = [['Today', 1], ['7 days', 7], ['30 days', 30]]
  const totals = periods.map(([, d]) => accounts.reduce((acc, a) => addStats(acc, sumStats(a.stats, d)), emptyStats()))
  const headroom = accounts
    .filter((a) => a.loggedIn && a.enabled && !isLimited(a) && !weekUsedUp(a) && usageScore(a.usage) != null)
    .sort((x, y) => (usageScore(x.usage) ?? 0) - (usageScore(y.usage) ?? 0))[0]

  return (
    <div className="tab">
      <div className="tab-head">
        <h2>Usage</h2>
        <button
          className="btn"
          disabled={refreshing}
          onClick={() => {
            setRefreshing(true)
            api.refreshAccounts().catch((e) => useApp.getState().showToast(e.message)).finally(() => setRefreshing(false))
          }}
        >
          <RefreshCw size={14} className={refreshing ? 'spin' : ''} /> Refresh all
        </button>
      </div>

      <h3>All accounts</h3>
      <div className="total-grid">
        <div className="stat-card">
          <FiveHourAverage label="5-hour limit, average" combined={combined} />
        </div>
        <div className="stat-card">
          <UsageBar label="Weekly limit, average" value={combined.sevenDay} />
        </div>
        <div className="stat-card">
          <div className="stat-label">Most headroom</div>
          <div className="stat-value">{headroom ? headroom.label : '–'}</div>
          <div className="stat-sub">{combined.counted} account{combined.counted === 1 ? '' : 's'} reporting plan limits</div>
        </div>
      </div>
      <table className="table">
        <thead>
          <tr>
            <th />
            <th>Turns</th>
            <th>Input</th>
            <th>Output</th>
            <th>Cache read</th>
            <th>Cache write</th>
            <th title="What these tokens would cost at API prices. Subscriptions don't bill this.">API-equivalent, in US dollars</th>
          </tr>
        </thead>
        <tbody>
          {periods.map(([name], i) => (
            <tr key={name}>
              <td>{name}</td>
              <td>{totals[i].turns}</td>
              <td>{fmtTokens(totals[i].inputTokens)}</td>
              <td>{fmtTokens(totals[i].outputTokens)}</td>
              <td>{fmtTokens(totals[i].cacheReadTokens)}</td>
              <td>{fmtTokens(totals[i].cacheWriteTokens)}</td>
              <td>{fmtUsd(totals[i].estCostUsd)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3>By account</h3>
      <div className="breakdown">
        {accounts.length === 0 && <div className="empty-card">No accounts yet.</div>}
        {accounts.map((a) => {
          const today = sumStats(a.stats, 1)
          const month = sumStats(a.stats, 30)
          const u = a.usage
          return (
            <div key={a.id} className="breakdown-row">
              <div className="breakdown-ident">
                <span className="dot big" style={{ background: accountColor(a.id) }} />
                <div>
                  <div className="acct-name static">{a.label}</div>
                  <div className="acct-sub">
                    {a.email ?? 'Not signed in'}
                    {a.subscriptionType ? ` · ${planName(a.subscriptionType)}` : ''}
                  </div>
                  <StatusPill a={a} />
                </div>
              </div>
              <div className="breakdown-bars">
                {u?.available ? (
                  <>
                    <UsageBar label="5-hour" value={u.fiveHour?.utilization ?? null} resetsAt={u.fiveHour?.resetsAt} />
                    <LimitTokens name="5-hour" use={a.tokens.five} blocked={!!weekUsedUp(a)} />
                    <UsageBar label="Weekly" value={u.sevenDay?.utilization ?? null} resetsAt={u.sevenDay?.resetsAt} />
                    <LimitTokens name="weekly" use={a.tokens.week} />
                    {u.sevenDayOpus?.utilization != null && <UsageBar label="Weekly · Opus" value={u.sevenDayOpus.utilization} resetsAt={u.sevenDayOpus.resetsAt} />}
                    {u.sevenDaySonnet?.utilization != null && <UsageBar label="Weekly · Sonnet" value={u.sevenDaySonnet.utilization} resetsAt={u.sevenDaySonnet.resetsAt} />}
                    {u.modelScoped.map((m) => (
                      <UsageBar key={m.name} label={`Weekly · ${m.name}`} value={m.utilization} resetsAt={m.resetsAt} />
                    ))}
                    <UsageEvents account={a} usage={u} check />
                    {u.extra?.enabled && (
                      <div className="stat-sub">
                        Extra usage: {u.extra.usedCredits ?? 0}
                        {u.extra.monthlyLimit != null ? ` of ${u.extra.monthlyLimit}` : ''} {u.extra.currency ?? ''}
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <div className="muted small">{a.loggedIn ? (u?.error ? `Couldn't read plan limits: ${u.error}` : 'No plan-limit data yet. Press Refresh.') : 'Sign in to see plan limits.'}</div>
                    <UsageEvents account={a} usage={null} />
                  </>
                )}
                {u?.fetchedAt ? <div className="stat-sub">Updated {fmtTime(u.fetchedAt)}</div> : null}
              </div>
              <div className="breakdown-stats">
                <div>
                  <span className="stat-label">Today</span> {today.turns} turns · {fmtTokens(totalTokens(today))} tokens · {fmtUsd(today.estCostUsd)}
                </div>
                <div>
                  <span className="stat-label">30 days</span> {month.turns} turns · {fmtTokens(totalTokens(month))} tokens · {fmtUsd(month.estCostUsd)}
                </div>
                <div>
                  <span className="stat-label">Live sessions</span> {a.liveSessions}
                </div>
                <TotalTokens view={a.tokens} />
              </div>
            </div>
          )
        })}
      </div>
      <p className="hint">
        Plan limits are each account's own figures, read from the CLI's usage data. Token counts cover turns that Switchboard ran. The API-equivalent figure estimates what the same tokens would cost on the API; it isn't what your plan charges.
      </p>
      <p className="hint">
        Anthropic only says how many percent of a limit are used. Switchboard compares that with the tokens used here to estimate how many the full limit allows. It depends on the model and the kind of work, because limits don’t count every kind of token the same, and most tokens are cache reads. Use outside Switchboard, for example on claude.ai or another computer, isn’t in the token counts. It’s left out of the estimate where it can be told apart; otherwise the estimate is too low.
      </p>
    </div>
  )
}

const STRATEGIES: { value: Strategy; label: string; desc: string }[] = [
  {
    value: 'session-least-used',
    label: 'Per session, least used (recommended)',
    desc: 'Each new session goes to the account with the most headroom and stays there, which keeps the prompt cache warm. It moves only when that account hits a limit.'
  },
  {
    value: 'message-least-used',
    label: 'Every message, least used',
    desc: 'Each message goes to whichever account has the most headroom right now. Evens usage out most tightly, but switching mid-session re-reads the whole conversation uncached.'
  },
  {
    value: 'fill-first',
    label: 'Fill one, then the next',
    desc: 'Use accounts in list order (reorder them under Accounts) and move on when one is nearly full.'
  }
]

const MODE_DESC: Record<PermissionMode, string> = {
  default: 'Claude asks before it edits files, runs commands or uses the web. Each request pops up for you to allow or deny.',
  auto: 'Claude Code decides: routine actions go ahead, and anything risky is checked or sent to you.',
  acceptEdits: 'File edits in the session’s folder go ahead without asking. Commands and web access still ask.',
  plan: 'Claude only reads and plans, then asks you to approve the plan before it changes anything.',
  bypassPermissions: 'Nothing asks: Claude runs commands and changes or deletes files anywhere on this computer. Only its own questions still come to you. Use it where nothing important can get lost.'
}

const AUTO_ALLOW: { key: keyof AutoAllow; label: string; desc: string; risky?: boolean }[] = [
  {
    key: 'edits',
    label: 'Edit and create files in the session’s folder',
    desc: 'Edit, Write and notebook edits. Files outside the folder, and folders such as .git, .claude and .vscode, still ask.'
  },
  { key: 'reads', label: 'Read files outside the session’s folder', desc: 'Read, Glob and Grep anywhere on this computer. Reading inside the folder never asks.' },
  { key: 'commands', label: 'Run terminal commands', desc: 'Bash and PowerShell. Claude can then run any command, including ones that delete files or push code.', risky: true },
  { key: 'web', label: 'Fetch web pages and search the web', desc: 'WebFetch and WebSearch.' },
  { key: 'mcp', label: 'Use connectors', desc: 'Any tool from a connector (MCP server). Some can send messages or change data in other services.', risky: true },
  { key: 'other', label: 'Other tools', desc: 'Sub-agents, skills and any other tool that asks.' }
]

const toLines = (text: string) => text.split('\n').map((s) => s.trim()).filter(Boolean)

function RuleList({ id, label, value, placeholder, onSave }: { id: string; label: string; value: string[]; placeholder: string; onSave: (rules: string[]) => void }) {
  const joined = value.join('\n')
  const [text, setText] = useState(joined)
  useEffect(() => setText(joined), [joined])
  const bad = toLines(text).filter((l) => !RULE_RE.test(l))
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <textarea
        id={id}
        className="input rules"
        rows={4}
        spellCheck={false}
        placeholder={placeholder}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={(e) => {
          const lines = toLines(e.target.value)
          if (lines.join('\n') !== joined) onSave(lines)
        }}
      />
      {bad.length > 0 && (
        <div className="field-warn">
          <TriangleAlert size={13} />
          <span>
            Skipped, not a rule: {bad.map((b) => `“${b}”`).join(', ')}. A rule is a tool name, optionally followed by a pattern in brackets.
          </span>
        </div>
      )}
    </div>
  )
}

function PermissionsTab() {
  const settings = useApp((s) => s.settings)!
  const save = (patch: Partial<Settings>) => api.setSettings(patch).catch((e) => useApp.getState().showToast(e.message))

  return (
    <div className="tab">
      <h2>Permissions</h2>
      <p className="muted">
        Claude asks before it edits files, runs commands or uses the web. Requests pop up for you to allow or deny, or you can choose what goes ahead without asking. These settings apply to every account.
      </p>

      <h3>Default mode for new sessions</h3>
      <div className="radio-list" role="radiogroup" aria-label="Default permission mode">
        {MODES.map((m) => (
          <label key={m.value} className={`radio-card ${settings.defaultPermissionMode === m.value ? 'on' : ''}`}>
            <input type="radio" name="perm-mode" checked={settings.defaultPermissionMode === m.value} onChange={() => pickMode(m.value, settings.defaultPermissionMode, () => save({ defaultPermissionMode: m.value }))} />
            <div>
              <div className="radio-label">{m.label}</div>
              <div className="hint">{MODE_DESC[m.value]}</div>
            </div>
          </label>
        ))}
      </div>
      <p className="hint">To change the mode for one session, use the shield menu under the message box.</p>

      <h3>Allow without asking</h3>
      <div className="auto-list">
        {AUTO_ALLOW.map((o) => (
          <label key={o.key} className={`auto-row ${settings.autoAllow[o.key] ? 'on' : ''}`}>
            <input type="checkbox" checked={settings.autoAllow[o.key]} onChange={(e) => save({ autoAllow: { ...settings.autoAllow, [o.key]: e.target.checked } })} />
            <div>
              <div className="radio-label">
                {o.label} {o.risky && <span className="pill warn">Use with care</span>}
              </div>
              <div className="hint">{o.desc}</div>
            </div>
          </label>
        ))}
      </div>
      <p className="hint">
        Some requests always come to you: Claude’s questions and plans, Claude Code’s safety checks (such as writes to settings or git files, or work outside the session’s folder), and anything a hook or an “ask” rule sends to you. Each automatic approval is listed in the Command log.
      </p>

      <h3>Rules</h3>
      <p className="muted small">
        One Claude Code permission rule per line, such as <code>Bash(npm run test:*)</code>, <code>Edit(src/**)</code> or <code>WebFetch(domain:github.com)</code>. Deny rules win over allow rules. Changes take effect on each session’s next message.
      </p>
      <div className="grid2">
        <RuleList id="allow-rules" label="Always allow" value={settings.allowRules} placeholder={'Bash(npm run test:*)\nBash(git status)'} onSave={(rules) => save({ allowRules: rules })} />
        <RuleList id="deny-rules" label="Always deny" value={settings.denyRules} placeholder={'Bash(git push:*)\nRead(./.env)'} onSave={(rules) => save({ denyRules: rules })} />
      </div>
      <p className="hint">
        “Always allow” in a popup saves the rule Claude Code suggests, usually in the project’s <code>.claude/settings.local.json</code>, which every account reads.
      </p>

      <h3>Notifications</h3>
      <label className="check">
        <input type="checkbox" checked={settings.notifyOnPermission} onChange={(e) => save({ notifyOnPermission: e.target.checked })} />
        Show a desktop notification when a session needs approval and Switchboard isn’t in front
      </label>
    </div>
  )
}

function updateStatusText(u: UpdateState): string {
  switch (u.status) {
    case 'idle':
      return 'Not checked yet.'
    case 'checking':
      return 'Checking…'
    case 'up-to-date':
      return `You’re on the newest ${u.channel} version.`
    case 'not-ready':
      return `Version ${u.latestVersion} is out, but the download for this system isn’t ready yet. Try again in a while.`
    case 'available':
      return u.canInstall ? `Version ${u.latestVersion} is available. Downloading…` : `Version ${u.latestVersion} is available.`
    case 'downloading':
      return `Downloading ${u.latestVersion}… ${u.progress ?? 0}%`
    case 'ready':
      return `Version ${u.latestVersion} is ready to install.`
    case 'installing':
      return `Installing ${u.latestVersion}…`
    case 'error':
      return u.error ?? 'Couldn’t check for updates.'
  }
}

function UpdatesSection() {
  const settings = useApp((s) => s.settings)!
  const u = useApp((s) => s.update)
  const save = (patch: Partial<Settings>) => api.setSettings(patch)
  return (
    <>
      <h3>Updates</h3>
      <div className="field narrow">
        <label htmlFor="update-channel">Update channel</label>
        <select id="update-channel" className="select" value={settings.updateChannel} onChange={(e) => save({ updateChannel: e.target.value as UpdateChannel })}>
          <option value="stable">Stable: full releases only</option>
          <option value="nightly">Nightly: the newest build of main</option>
        </select>
      </div>
      <label className="check">
        <input type="checkbox" checked={settings.autoUpdate} onChange={(e) => save({ autoUpdate: e.target.checked })} />
        Keep Switchboard up to date automatically
      </label>
      <p className="hint">New versions download in the background. They install when you choose Restart and update, or before the window opens the next time you start Switchboard.</p>
      {u && (
        <div className="update-status">
          <span className={u.status === 'error' ? 'danger-text' : ''}>
            {APP_NAME} {u.currentVersion}. {updateStatusText(u)}
          </span>
          <div className="update-actions">
            <button className="btn" onClick={() => useApp.setState({ whatsNew: { from: null } })}>
              What’s new
            </button>
            {u.status === 'ready' || u.status === 'installing' ? (
              <button className="btn primary" disabled={u.status === 'installing'} onClick={() => useApp.getState().installUpdate()}>
                <RefreshCw size={14} className={u.status === 'installing' ? 'spin' : ''} /> Restart and update
              </button>
            ) : u.status === 'available' && !u.canInstall ? (
              <button className="btn primary" onClick={() => useApp.getState().installUpdate()}>
                Open the release page
              </button>
            ) : (
              <button className="btn" disabled={u.status === 'checking' || u.status === 'downloading'} onClick={() => api.checkForUpdates()}>
                Check now
              </button>
            )}
          </div>
        </div>
      )}
      <p className="hint">
        Nightly builds come from every change merged into main and can break. Stable only moves when a version is released.
        {u && !u.canInstall && ' This build can’t replace itself, so updates open their release page for you to download.'}
      </p>
      {u?.asksWindows && (
        <p className="hint">
          Your copy is installed for everyone on this computer, so Windows asks for permission before each update. To avoid that, uninstall it and install it again with “Only for me”. Your accounts, sessions and settings stay.
        </p>
      )}
    </>
  )
}

function AboutSection() {
  const version = useApp((s) => s.update?.currentVersion)
  const link = (path: string, text: string) => <a className="link-btn" href={`https://github.com/squishylemon/switchboard${path}`} target="_blank" rel="noreferrer">{text}</a>
  return (
    <>
      <h3>About</h3>
      <p className="hint">
        {APP_NAME} {version} is fully open source under the {link('/blob/main/LICENSE', 'MIT license')}. The code is {link('', 'on GitHub')}.
      </p>
      <p className="hint">Forks are welcome. If you publish one, please credit {link('', 'Switchboard by squishylemon')} as the original project, with a link. The license notice has to stay in every copy.</p>
    </>
  )
}

function VoiceSection() {
  const settings = useApp((s) => s.settings)!
  const v = settings.voice
  const [list, setList] = useState<SpeechSynthesisVoice[]>(() => voices())
  useEffect(() => {
    if (!canSpeak()) return
    const on = () => setList(voices())
    window.speechSynthesis.addEventListener('voiceschanged', on)
    return () => window.speechSynthesis.removeEventListener('voiceschanged', on)
  }, [])
  const save = (patch: Partial<Settings['voice']>) => api.setSettings({ voice: { ...v, ...patch } }).catch((e) => useApp.getState().showToast(e.message))
  const isWin = navigator.userAgent.includes('Windows')
  return (
    <>
      <h3>Voice</h3>
      <label className="check">
        <input type="checkbox" checked={v.speakReplies} onChange={(e) => { if (!e.target.checked) stopSpeaking(); save({ speakReplies: e.target.checked }) }} />
        Read Claude’s replies aloud when they finish (the waveform button under the message box does the same)
      </label>
      <div className="grid2">
        <div className="field">
          <label htmlFor="voice-name">Voice</label>
          <select id="voice-name" className="select" value={v.voiceName} onChange={(e) => save({ voiceName: e.target.value })} disabled={!canSpeak()}>
            <option value="">System default</option>
            {list.map((x) => (
              <option key={x.name} value={x.name}>
                {x.name}
                {x.lang ? ` (${x.lang})` : ''}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="voice-rate">Speed</label>
          <div className="range-row">
            <input id="voice-rate" type="range" min={0.5} max={2} step={0.1} value={v.rate} onChange={(e) => save({ rate: Number(e.target.value) })} />
            <output htmlFor="voice-rate">{fmtNumber(v.rate, 1)}×</output>
            <button className="btn small" onClick={() => speak('This is how Claude’s replies will sound.', v)} disabled={!canSpeak()}>
              <Play size={13} /> Test
            </button>
          </div>
        </div>
      </div>
      <p className="hint">
        {isWin
          ? 'The mic button opens Windows voice typing (the same as Win + H), which types what you say into the message box. Code blocks are skipped when a reply is read aloud.'
          : 'Use your system’s dictation to talk to Claude. Code blocks are skipped when a reply is read aloud.'}
      </p>
    </>
  )
}

/** Each language once: these are the same as the plain language, or not clear about the country. */
const SAME = ['de-DE', 'en', 'es-ES', 'fr-FR', 'it-IT', 'pt']
const languageNames = new Intl.DisplayNames('en', { type: 'language', languageDisplay: 'standard' })
const languageName = (tag: string) => languageNames.of(tag) ?? tag

function SpellingSection() {
  const { spellCheck, spellLanguage } = useApp((s) => s.settings)!
  const [has, setHas] = useState<Spelling | null>(null)
  const toggle = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const load = () => api.spelling.get().then(setHas, () => {})
    load()
    return api.onEvent((ev) => { if (ev.type === 'spelling') load() })
  }, [spellCheck, spellLanguage])
  const words = [...(has?.words ?? [])].sort((a, b) => a.localeCompare(b))
  const list = useRef<HTMLUListElement>(null)
  // The button goes with its word: the focus moves on to the next one, or to the switch after the last.
  const next = useRef<number | null>(null)
  const forget = (word: string, i: number) => {
    next.current = i
    act(api.spelling.forget(word).catch((e) => { next.current = null; throw e }))
  }
  useEffect(() => {
    if (next.current === null) return
    const buttons = list.current?.querySelectorAll('button')
    const to = buttons?.length ? buttons[Math.min(next.current, buttons.length - 1)] : toggle.current
    next.current = null
    to?.focus()
  }, [words.length])
  const mac = navigator.userAgent.includes('Mac')
  const languages = (has?.available ?? []).filter((l) => !SAME.includes(l)).map((l) => [l, languageName(l)]).sort((a, b) => a[1].localeCompare(b[1]))
  return (
    <>
      <h3>Spelling</h3>
      <label className="check">
        <input ref={toggle} type="checkbox" checked={spellCheck} onChange={(e) => act(api.setSettings({ spellCheck: e.target.checked }))} />
        Underline misspelled words
      </label>
      {!!languages.length && (
        <div className="field narrow">
          <label htmlFor="spell-language">Language</label>
          <select id="spell-language" className="select" value={spellLanguage} disabled={!spellCheck} aria-describedby="spell-hint" onChange={(e) => act(api.setSettings({ spellLanguage: e.target.value }))}>
            <option value="">Same as this computer: {has!.system.map(languageName).join(', ')}</option>
            {languages.map(([l, name]) => <option key={l} value={l}>{name}</option>)}
          </select>
        </div>
      )}
      {spellCheck && !!has?.missing.length && (
        <p className="hint warn" role="status">The dictionary for {has.missing.map(languageName).join(' and ')} couldn’t be downloaded. Switchboard tries again the next time it starts.</p>
      )}
      <p className="hint" id="spell-hint">
        Right-click a word for corrections. Checking happens on this computer, and no text is sent anywhere for it.{' '}
        {mac
          ? 'macOS finds the language by itself, and words you add count in your other programs too.'
          : 'If this computer has no dictionary for the language, Switchboard downloads that one file from Google. Words you add are only for Switchboard.'}
      </p>
      {!!words.length && (
        <div className="field">
          <span className="field-label" id="spell-words">Words you added</span>
          <ul className="spell-words" aria-labelledby="spell-words" ref={list} tabIndex={-1}>
            {words.map((w, i) => (
              <li key={w}>
                <span>{w}</span>
                <button className="icon-btn" title={`Remove “${w}”`} aria-label={`Remove “${w}”`} onClick={() => forget(w, i)}><X size={13} /></button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  )
}

/** An example that tells the orders apart in every one of them. */
const EXAMPLE = new Date(2026, 11, 28, 14, 5)

function FormatsSection() {
  const { formats } = useApp((s) => s.settings)!
  const computer = useApp((s) => s.info)?.region
  if (!computer) return null
  const set = (patch: Partial<Formats>) => act(api.setSettings({ formats: { ...formats, ...patch } }))
  const clocks = { 24: '24 hours: 14:05', 12: '12 hours: 2:05 PM' }
  const dates = { dmy: '28 December 2026', mdy: 'December 28, 2026', ymd: '2026-12-28' }
  const units = { metric: 'Metric: metres, km/h, °C', imperial: 'Imperial: feet, mph, °F' }
  const money = Object.fromEntries([...CURRENCIES.map((c) => [c, currencyName(c)]).sort((a, b) => a[1].localeCompare(b[1])), ['none', currencyName('none')]])
  const field = (key: keyof Formats, label: string, own: string, all: Record<string, string>, hint?: string) => (
    <div className="field">
      <label htmlFor={`format-${key}`}>{label}</label>
      <select id={`format-${key}`} className="select" value={formats[key]} aria-describedby={hint} onChange={(e) => set({ [key]: e.target.value })}>
        <option value="auto">Same as this computer ({all[own]})</option>
        {Object.entries(all).map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
    </div>
  )
  return (
    <>
      <h3>Units, time and money</h3>
      <div className="format-grid">
        {field('clock', 'Time', computer.hour12 ? '12' : '24', clocks)}
        {field('dates', 'Dates', computer.dates, dates)}
        {field('units', 'Measures', computer.metric ? 'metric' : 'imperial', units, 'units-hint')}
        {!LITE && field('currency', 'Studio money', computer.currency, money, 'money-hint')}
      </div>
      <p className="hint" role="status">Now: {fmtDate(EXAMPLE, { weekday: 'long', month: 'long', year: true })}, {fmtTime(EXAMPLE)}{!LITE && <>, {fmtMoney(24_500)}</>}</p>
      <p className="hint" id="units-hint">Measures are for lengths, speeds and temperatures. Nothing in Switchboard shows one yet.</p>
      {LITE
        ? <p className="hint">API costs are always in US dollars, marked US$.</p>
        : <p className="hint" id="money-hint">Studio money isn’t real: the currency only changes its sign, never the amounts. API costs are always in US dollars, marked US$.</p>}
    </>
  )
}

function GeneralTab() {
  const updating = useApp((s) => s.claudeUpdating)
  const settings = useApp((s) => s.settings)!
  const info = useApp((s) => s.info)
  const models = useApp((s) => s.models)
  const save = (patch: Partial<Settings>) =>
    api
      .setSettings(patch)
      .then(async () => useApp.setState({ info: await api.info() }))
      .catch((e) => useApp.getState().showToast(e.message))

  return (
    <div className="tab">
      <h2>General</h2>

      <h3>Claude Code CLI</h3>
      <div className="field">
        <label htmlFor="claude-path">Path to claude</label>
        <div className="row">
          <input id="claude-path" className="input" spellCheck={false} placeholder="Auto-detect" defaultValue={settings.claudePath} onBlur={(e) => save({ claudePath: e.target.value.trim() })} />
          <button className="btn" onClick={async () => { const p = await api.pickFile(); if (p) save({ claudePath: p }) }}>
            <FolderOpen size={14} /> Browse
          </button>
        </div>
        <div className="hint">{info?.claudePath ? `Using ${info.claudePath} · ${info.claudeVersion ?? 'version unknown'}` : 'Not found.'}</div>
        {info?.claudePath && (
          <div className="row claude-update">
            <button className={`btn ${info.claudeOutdated ? 'primary' : ''}`} disabled={updating} onClick={() => useApp.getState().updateClaude()}>
              <RefreshCw size={14} className={updating ? 'spin' : ''} /> {updating ? 'Updating Claude Code…' : 'Update Claude Code'}
            </button>
            {info.claudeOutdated && <span className="hint">Update to get {NEWEST_MODELS.names}.</span>}
          </div>
        )}
        <label className="check">
          <input type="checkbox" checked={settings.autoUpdateClaude} onChange={(e) => save({ autoUpdateClaude: e.target.checked })} />
          Keep Claude Code up to date automatically, when no session is working
        </label>
        {!info?.claudePath && <SetupCard compact />}
      </div>
      <div className="field">
        <label htmlFor="shared-dir">Shared folder</label>
        <div className="row">
          <input id="shared-dir" className="input" spellCheck={false} defaultValue={settings.sharedDir} onBlur={(e) => e.target.value.trim() && save({ sharedDir: e.target.value.trim() })} />
          <button className="btn" onClick={async () => { const p = await api.pickFolder(settings.sharedDir); if (p) save({ sharedDir: p }) }}>
            <FolderOpen size={14} /> Browse
          </button>
        </div>
        <div className="hint">Sessions, settings, skills and plugins in this folder are shared by every account. Normally your Claude Code folder (~/.claude).</div>
      </div>

      <h3>Balancing</h3>
      <div className="radio-list" role="radiogroup" aria-label="Balancing strategy">
        {STRATEGIES.map((s) => (
          <label key={s.value} className={`radio-card ${settings.strategy === s.value ? 'on' : ''}`}>
            <input type="radio" name="strategy" checked={settings.strategy === s.value} onChange={() => save({ strategy: s.value })} />
            <div>
              <div className="radio-label">{s.label}</div>
              <div className="hint">{s.desc}</div>
            </div>
          </label>
        ))}
      </div>
      <label className="check">
        <input type="checkbox" checked={settings.autoFailover} onChange={(e) => save({ autoFailover: e.target.checked })} />
        Move a session to another account automatically when its account hits a usage limit
      </label>
      {info?.platform === 'win32' && settings.autoFailover && (
        <div className="check-more">
          <label className="check">
            <input type="checkbox" checked={settings.keepAgents} aria-describedby="keep-agents-hint" onChange={(e) => save({ keepAgents: e.target.checked })} />
            Keep agents working when that happens
          </label>
          <div className="hint" id="keep-agents-hint">
            Claude changes accounts without a restart while agents or commands run in the background, so they work on. With this off, or if it doesn’t work, Claude restarts on the other account and picks up what was cut off.
          </div>
        </div>
      )}
      <div className="check-more">
        <label className="check">
          <input type="checkbox" checked={settings.autoContinue} aria-describedby="auto-continue-hint" onChange={(e) => save({ autoContinue: e.target.checked })} />
          Continue by itself after a limit
        </label>
        <div className="hint" id="auto-continue-hint">
          When the 5-hour or weekly limit has reset, Switchboard sends Claude a message to continue, as if you had. Messages you send while every account is at its limit wait, and go out one after another after that. When Anthropic’s servers are busy, Switchboard tries again for up to 12 hours. All of this uses your plan. Your computer has to be awake and Switchboard open; if not, it goes on once they are again, unless the limit reset more than a day ago. If you close or update Switchboard while Claude or its agents are working, they also go on when it opens again, within a day. With this off, nothing goes out by itself after either: a message you send at a limit stays in the message box, and queued ones wait until you resume them.
        </div>
      </div>
      <div className="check-more">
        <label className="check">
          <input type="checkbox" checked={settings.keepAwakeWaiting} aria-describedby="awake-waiting-hint" onChange={(e) => save({ keepAwakeWaiting: e.target.checked })} />
          Keep this computer awake while messages wait
        </label>
        <div className="hint" id="awake-waiting-hint">
          Also while Claude is working or about to continue. The screen can still turn off. It doesn’t stop the computer from sleeping when you close a laptop or put it to sleep yourself.
        </div>
      </div>

      <h3>Defaults for new sessions</h3>
      <div className="grid2">
        <div className="field">
          <label htmlFor="def-model">Model</label>
          <select id="def-model" className="select" value={settings.defaultModel} onChange={(e) => save({ defaultModel: e.target.value })}>
            {models.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="def-effort">Effort</label>
          <select id="def-effort" className="select" value={settings.defaultEffort} onChange={(e) => save({ defaultEffort: e.target.value as Effort })}>
            {(['default', 'low', 'medium', 'high', 'xhigh', 'max'] as Effort[]).map((x) => (
              <option key={x} value={x}>
                {EFFORT_LABEL[x]}
              </option>
            ))}
          </select>
        </div>
      </div>
      <p className="hint">
        The default permission mode is under{' '}
        <button className="link-btn" onClick={() => useApp.setState({ settingsTab: 'permissions' })}>
          Permissions
        </button>
        .
      </p>

      <VoiceSection />

      <SpellingSection />

      <FormatsSection />

      <UpdatesSection />

      <AboutSection />

      {!LITE && (
        <>
          <h3>Offices</h3>
          <div className="field narrow">
            <label htmlFor="offices">Studios in the office view</label>
            <select id="offices" className="input" value={settings.officeMode} onChange={(e) => save({ officeMode: e.target.value as 'separate' | 'shared' })}>
              <option value="separate">One for each project</option>
              <option value="shared">One for everything</option>
            </select>
          </div>
          <p className="hint">With one for each project, a session without a project gets a studio of its own. Switching keeps every studio.</p>
        </>
      )}

      <h3>Power</h3>
      <label className="check">
        <input type="checkbox" checked={settings.keepAwake} onChange={(e) => save({ keepAwake: e.target.checked })} />
        Keep the computer awake while Claude is working
      </label>
      <p className="hint">If the computer sleeps during a long task, the connection drops and the task stops partway. The screen can still turn off.</p>

      <h3>Usage</h3>
      <div className="field narrow">
        <label htmlFor="poll">Refresh plan usage every (minutes)</label>
        <input id="poll" className="input" type="number" min={1} max={120} defaultValue={settings.usagePollMinutes} onBlur={(e) => save({ usagePollMinutes: Math.max(1, Number(e.target.value) || 5) })} />
      </div>

      <h3>Data</h3>
      <div className="field">
        <label>Switchboard data folder</label>
        <div className="row">
          <code className="path">{info?.dataDir}</code>
          <button className="btn" onClick={() => info && act(api.openPath(info.dataDir))}>
            <FolderOpen size={14} /> Open
          </button>
        </div>
        <div className="hint">Holds each account's login folder and Switchboard's own settings and usage history.</div>
      </div>
    </div>
  )
}

export default function SettingsModal() {
  const tab = useApp((s) => s.settingsTab)
  const box = useRef<HTMLDivElement>(null)
  useModal(box)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && useApp.getState().closeSettings()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && useApp.getState().closeSettings()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Settings" tabIndex={-1} ref={box}>
        <nav className="modal-nav" aria-label="Pages">
          <div className="modal-nav-title">Settings</div>
          {TABS.map((t) => (
            <button key={t.id} className={`nav-item ${tab === t.id ? 'on' : ''}`} aria-current={tab === t.id ? 'page' : undefined} onClick={() => useApp.setState({ settingsTab: t.id })}>
              {t.icon} {t.label}
            </button>
          ))}
        </nav>
        <div className="modal-body">
          <button className="icon-btn modal-close" onClick={() => useApp.getState().closeSettings()} aria-label="Close settings">
            <X size={16} />
          </button>
          {tab === 'accounts' && <AccountsTab />}
          {tab === 'usage' && <UsageTab />}
          {tab === 'permissions' && <PermissionsTab />}
          {tab === 'extensions' && <ExtensionsTab />}
          {tab === 'channels' && ChannelsTab && <Suspense><ChannelsTab /></Suspense>}
          {tab === 'themes' && <ThemesTab />}
          {tab === 'general' && <GeneralTab />}
        </div>
      </div>
    </div>
  )
}

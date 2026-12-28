// Settings → Themes: pick a theme, match the system's light/dark setting, and create, import,
// export and edit custom themes. Custom themes are JSON files; the editor writes them as you go
// and the whole app previews the theme live.
import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowUp, BookOpen, ChevronDown, ChevronRight, Copy, Download, ExternalLink, FolderOpen, Pencil, Plus, RotateCcw, Trash2, Upload, X } from 'lucide-react'
import guide from '../../../../docs/THEMES.md?raw'
import type { Settings } from '../../../shared/types'
import { api } from '../api'
import { useApp } from '../state'
import {
  BUILTINS, COLOR_GROUPS, activeThemeId, allThemes, findTheme, resolveTheme, themeToData, toHex,
  type ColorKey, type Density, type ResolvedTheme, type ThemeData
} from '../theme'
import { EditDiff } from './Code'
import { Markdown } from './Markdown'

const save = (patch: Partial<Settings>) => api.setSettings(patch).catch((e) => useApp.getState().showToast(e.message))
const fail = (e: Error) => useApp.getState().showToast(e.message)

function usePrefersDark(): boolean {
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

/** A tiny picture of the app in the theme's colours. */
function Preview({ t }: { t: ResolvedTheme }) {
  const c = t.colors
  return (
    <div className="theme-preview" style={{ background: c.background }} aria-hidden>
      <div className="tp-side" style={{ background: c.sidebar, borderRight: `1px solid ${c.border}` }}>
        <div className="tp-line" style={{ background: c.textMuted, width: '70%', opacity: 0.7 }} />
        <div className="tp-line" style={{ background: c.textFaint, width: '85%', opacity: 0.6 }} />
        <div className="tp-line" style={{ background: c.textFaint, width: '60%', opacity: 0.6 }} />
      </div>
      <div className="tp-main">
        <div className="tp-bubble" style={{ background: c.userBubble }} />
        <div className="tp-text" style={{ background: c.text, opacity: 0.75 }} />
        <div className="tp-text" style={{ background: c.textMuted, width: '55%', opacity: 0.6 }} />
        <div className="tp-box" style={{ background: c.composer, borderColor: c.composerBorder, borderRadius: Math.min(8, t.shape.radiusLarge) }}>
          <div className="tp-send" style={{ background: c.accent }} />
        </div>
      </div>
    </div>
  )
}

function ThemeCard({ t, on, slot, onPick, onEdit }: { t: ResolvedTheme; on: boolean; slot: string | null; onPick: () => void; onEdit: (id: string) => void }) {
  const themes = useApp((s) => s.themes)
  const [confirm, setConfirm] = useState(false)
  const file = themes.find((f) => f.id === t.id)
  const sub = t.builtin ? BUILTINS.find((b) => `builtin:${b.id}` === t.id)?.description : file?.file.split(/[\\/]/).pop()
  const duplicate = async () => {
    try {
      const id = await api.saveTheme(null, themeToData(t, `${t.name} copy`))
      onEdit(id)
    } catch (e) {
      fail(e as Error)
    }
  }
  return (
    <div className={`theme-card ${on ? 'on' : ''}`}>
      <button className="theme-pick" onClick={onPick} aria-pressed={on} title={`Use ${t.name}`}>
        <Preview t={t} />
      </button>
      {slot && <span className="theme-slot">{slot}</span>}
      <div className="theme-card-foot">
        {confirm ? (
          <>
            <span className="theme-card-name">
              <span>Delete {t.name}?</span>
              <span className="theme-card-sub">The file goes to the Recycle Bin.</span>
            </span>
            <button className="btn small danger" onClick={() => api.deleteTheme(t.id).catch(fail)}>
              Delete
            </button>
            <button className="icon-btn" aria-label="Keep the theme" title="Keep" onClick={() => setConfirm(false)}>
              <X size={14} />
            </button>
          </>
        ) : (
          <>
            <span className="theme-card-name">
              <span>{t.name}</span>
              {t.warnings.length ? (
                <span className="theme-card-sub warn">{t.warnings.length === 1 ? '1 problem' : `${t.warnings.length} problems`}. Edit to see.</span>
              ) : (
                <span className="theme-card-sub">{sub}</span>
              )}
            </span>
            {!t.builtin && (
              <button className="icon-btn" aria-label={`Edit ${t.name}`} title="Edit" onClick={() => onEdit(t.id)}>
                <Pencil size={14} />
              </button>
            )}
            <button className="icon-btn" aria-label={`Duplicate ${t.name}`} title="Duplicate and edit" onClick={duplicate}>
              <Copy size={14} />
            </button>
            <button className="icon-btn" aria-label={`Export ${t.name}`} title="Export as a file" onClick={() => api.exportTheme(themeToData(t), t.name).catch(fail)}>
              <Download size={14} />
            </button>
            {!t.builtin && (
              <button className="icon-btn" aria-label={`Delete ${t.name}`} title="Delete" onClick={() => setConfirm(true)}>
                <Trash2 size={14} />
              </button>
            )}
          </>
        )}
      </div>
    </div>
  )
}

export function GuidePanel({ onClose }: { onClose: () => void }) {
  const closeBtn = useRef<HTMLButtonElement>(null)
  useEffect(() => closeBtn.current?.focus(), [])
  return (
    <div
      className="doc-panel"
      role="dialog"
      aria-modal="true"
      aria-label="Theme guide"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          onClose()
        }
      }}
    >
      <div className="doc-panel-inner">
        <div className="doc-panel-head">
          <BookOpen size={16} /> Theme guide
          <div className="spacer" />
          <button ref={closeBtn} className="icon-btn" aria-label="Close the guide" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        <div className="doc-panel-body">
          <Markdown text={guide} />
        </div>
      </div>
    </div>
  )
}

export default function ThemesTab() {
  const settings = useApp((s) => s.settings)!
  const files = useApp((s) => s.themes)
  const [editing, setEditing] = useState<string | null>(null)
  const [showGuide, setShowGuide] = useState(false)
  const prefersDark = usePrefersDark()
  const themes = useMemo(() => allThemes(files), [files])
  const system = settings.theme === 'system'
  const activeId = activeThemeId(settings, prefersDark)

  if (editing) {
    return (
      <>
        <ThemeEditor id={editing} onDone={() => setEditing(null)} onGuide={() => setShowGuide(true)} />
        {showGuide && <GuidePanel onClose={() => setShowGuide(false)} />}
      </>
    )
  }

  const pick = (t: ResolvedTheme) => {
    if (!system) save({ theme: t.id })
    else save(t.scheme === 'light' ? { themeLight: t.id } : { themeDark: t.id })
  }
  const startEditing = (id: string) => {
    if (!system) save({ theme: id })
    setEditing(id)
  }
  const create = async () => {
    try {
      const base = findTheme(activeId, files)
      const id = await api.saveTheme(null, themeToData(base, base.builtin ? `My ${base.name.toLowerCase()} theme` : `${base.name} copy`))
      startEditing(id)
    } catch (e) {
      fail(e as Error)
    }
  }
  const importFile = async () => {
    try {
      const id = await api.importTheme()
      if (id && !system) save({ theme: id })
    } catch (e) {
      fail(e as Error)
    }
  }

  return (
    <div className="tab">
      <div className="tab-head">
        <h2>Themes</h2>
        <button className="btn" onClick={() => setShowGuide(true)}>
          <BookOpen size={14} /> Theme guide
        </button>
      </div>
      <p className="muted">
        Pick a theme, or make your own. A custom theme is a small JSON file: change any colour, the fonts, corner rounding, spacing and widths, and add your own CSS. Changes show up as you make them.
      </p>

      <div className="theme-mode">
        <div className="seg" role="group" aria-label="Theme mode">
          <button aria-pressed={!system} onClick={() => save({ theme: activeId })}>
            One theme
          </button>
          <button aria-pressed={system} onClick={() => save({ theme: 'system', ...(findTheme(activeId, files).scheme === 'light' ? { themeLight: activeId } : { themeDark: activeId }) })}>
            Match system light/dark
          </button>
        </div>
      </div>
      {system && (
        <div className="grid2">
          <div className="field">
            <label htmlFor="theme-light">When the system is light</label>
            <select id="theme-light" className="select" value={settings.themeLight} onChange={(e) => save({ themeLight: e.target.value })}>
              {themes.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="theme-dark">When the system is dark</label>
            <select id="theme-dark" className="select" value={settings.themeDark} onChange={(e) => save({ themeDark: e.target.value })}>
              {themes.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      <div className="theme-grid">
        {themes.map((t) => {
          const slot = system ? [t.id === settings.themeLight ? 'Light' : '', t.id === settings.themeDark ? 'Dark' : ''].filter(Boolean).join(' · ') || null : null
          return <ThemeCard key={t.id} t={t} on={t.id === activeId} slot={slot} onPick={() => pick(t)} onEdit={startEditing} />
        })}
      </div>

      <div className="theme-actions">
        <button className="btn primary" onClick={create}>
          <Plus size={14} /> New theme
        </button>
        <button className="btn" onClick={importFile}>
          <Upload size={14} /> Import…
        </button>
        <button className="btn" onClick={async () => api.openPath(await api.themesFolder()).catch(fail)}>
          <FolderOpen size={14} /> Open themes folder
        </button>
      </div>
      <p className="hint">
        New theme starts from the one you’re using. Theme files live in the themes folder: edit one in any text editor and the app updates when you save. To share a theme, export it or send the file.
      </p>
      {showGuide && <GuidePanel onClose={() => setShowGuide(false)} />}
    </div>
  )
}

const FONT_SUGGESTIONS = [
  "'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif",
  'system-ui, sans-serif',
  "Inter, 'Segoe UI', sans-serif",
  "Georgia, 'Times New Roman', serif",
  "'Cascadia Code', Consolas, monospace",
  "'JetBrains Mono', Consolas, monospace",
  "'Fira Code', Consolas, monospace",
  'Consolas, monospace'
]

function ColorRow({ k, label, help, cssVar, value, base, onChange }: { k: ColorKey; label: string; help: string; cssVar: string; value: string | undefined; base: string; onChange: (v: string | undefined) => void }) {
  const [text, setText] = useState(value ?? '')
  useEffect(() => setText(value ?? ''), [value])
  const valid = !text.trim() || CSS.supports('color', text.trim())
  const shown = value ?? base
  return (
    <div className="color-row">
      <div className="color-label">
        <span>
          {label}
          {value !== undefined && <span className="set-dot" title="Set in this theme" />}
        </span>
        <span className="color-help">
          {help} <code>{k}</code> <code>{cssVar}</code>
        </span>
      </div>
      <label className="swatch" title="Pick a colour">
        <span style={{ background: shown }} />
        <input type="color" value={toHex(shown)} onChange={(e) => onChange(e.target.value)} aria-label={`${label} colour`} />
      </label>
      <input
        className={`input ${valid ? '' : 'invalid'}`}
        value={text}
        placeholder={base}
        spellCheck={false}
        aria-label={`${label} value`}
        aria-invalid={!valid}
        title={valid ? 'Any CSS colour: #hex, rgb(), hsl(), a name, color-mix()…' : 'Not a CSS colour'}
        onChange={(e) => {
          setText(e.target.value)
          const v = e.target.value.trim()
          if (!v) onChange(undefined)
          else if (CSS.supports('color', v)) onChange(v)
        }}
        onBlur={() => setText(value ?? '')}
      />
      <button className="icon-btn" disabled={value === undefined} onClick={() => onChange(undefined)} aria-label={`Reset ${label}`} title={`Reset to the base theme (${base})`}>
        <RotateCcw size={13} />
      </button>
    </div>
  )
}

function NumberField({ id, label, value, base, min, max, step, unit, onChange }: { id: string; label: string; value: number | undefined; base: number; min: number; max: number; step: number; unit?: string; onChange: (v: number | undefined) => void }) {
  const shown = value ?? base
  return (
    <div className="field">
      <label htmlFor={id}>
        {label}
        {value !== undefined && <span className="set-dot" title="Set in this theme" />}
      </label>
      <div className="range-row">
        <input id={id} type="range" min={min} max={max} step={step} value={shown} onChange={(e) => onChange(Number(e.target.value))} />
        <output htmlFor={id}>
          {shown}
          {unit}
        </output>
        <button className="icon-btn" disabled={value === undefined} onClick={() => onChange(undefined)} aria-label={`Reset ${label}`} title={`Reset (${base}${unit ?? ''})`}>
          <RotateCcw size={13} />
        </button>
      </div>
    </div>
  )
}

const FORMAT = "return d.toLocaleDateString('en', { day: 'numeric', month: 'long' })"
const PREVIEW_EDIT = [{ before: `export function formatDate(d: Date) {\n  ${FORMAT}\n}`, after: `export function formatDay(d: Date) {\n  ${FORMAT}\n}` }]

/** A small conversation drawn with the app's real styles, so every colour shows up while editing. */
function LivePreview() {
  return (
    <div className="editor-section" aria-label="Preview">
      <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12, background: 'var(--bg)', borderRadius: 'var(--radius-lg)' }}>
        <div className="msg user">
          <div className="bubble">
            <div className="user-text">Rename the helper and run the tests.</div>
          </div>
        </div>
        <div className="msg assistant">
          <div className="md">
            <p>
              Renamed <code>formatDate</code> to <code>formatDay</code> in 3 files. <a href="#preview" onClick={(e) => e.preventDefault()}>A link</a> and <span className="muted">muted</span>, <span className="faint">faint</span> text.
            </p>
          </div>
          <div className="tool-card done">
            <div className="tool-head" style={{ cursor: 'default' }}>
              <ChevronDown size={13} />
              <span className="tool-name">Edit</span>
              <span className="tool-summary">src/dates.ts</span>
            </div>
            <div className="tool-body">
              <EditDiff path="src/dates.ts" edits={PREVIEW_EDIT} />
            </div>
          </div>
          <div className="notice warn">A warning notice</div>
        </div>
        <div className="composer">
          <div className="composer-row">
            <span className="cbtn">
              <Plus size={19} />
            </span>
            <span style={{ flex: 1, padding: '6px', color: 'var(--faint)' }}>Ask Claude to do something</span>
            <span className="send-btn">
              <ArrowUp size={17} strokeWidth={2.3} />
            </span>
          </div>
        </div>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <button className="btn primary small">Primary</button>
          <button className="btn small">Button</button>
          <button className="btn danger small">Deny</button>
          <span className="switch" role="presentation" aria-checked="true" style={{ display: 'inline-block' }} />
          <span className="pill ok">Signed in</span>
          <span className="pill warn">Near limit</span>
        </div>
      </div>
    </div>
  )
}

function ThemeEditor({ id, onDone, onGuide }: { id: string; onDone: () => void; onGuide: () => void }) {
  const entry = useApp((s) => s.themes.find((t) => t.id === id))
  const [draft, setDraft] = useState<ThemeData | null>(() => (entry?.data && typeof entry.data === 'object' ? (entry.data as ThemeData) : null))
  const lastSaved = useRef(JSON.stringify(entry?.data ?? null))
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pending = useRef<ThemeData | null>(null)

  // Show the draft across the whole app while editing; stop when leaving the editor.
  useEffect(() => {
    if (draft) useApp.setState({ themePreview: { id, data: draft } })
  }, [draft, id])
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
      if (pending.current) api.saveTheme(id, pending.current).catch(() => {})
      useApp.setState({ themePreview: null })
    },
    [id]
  )
  // The file changed outside the editor (a text editor, say): load it.
  useEffect(() => {
    const now = JSON.stringify(entry?.data ?? null)
    if (entry?.data && typeof entry.data === 'object' && now !== lastSaved.current && !pending.current) {
      lastSaved.current = now
      setDraft(entry.data as ThemeData)
    }
  }, [entry?.data])

  const resolved = useMemo(() => (draft ? resolveTheme(id, draft) : null), [draft, id])
  const base = useMemo(() => resolveTheme('builtin:base', { extends: draft?.extends }), [draft?.extends])

  if (!entry) {
    return (
      <div className="tab">
        <h2>Theme not found</h2>
        <p className="muted">The file was removed or renamed.</p>
        <div>
          <button className="btn" onClick={onDone}>
            <ArrowLeft size={14} /> Back to themes
          </button>
        </div>
      </div>
    )
  }
  if (!draft || !resolved) {
    return (
      <div className="tab">
        <div className="editor-head">
          <button className="icon-btn" onClick={onDone} aria-label="Back to themes">
            <ArrowLeft size={16} />
          </button>
          <h2>{entry.file.split(/[\\/]/).pop()}</h2>
        </div>
        <p className="muted">This file isn’t a theme Switchboard can read{entry.error ? `: ${entry.error}` : ''}. Fix it in a text editor and it loads here when you save.</p>
        <div className="row">
          <button className="btn" onClick={() => api.openPath(entry.file).catch(fail)}>
            <ExternalLink size={14} /> Open the file
          </button>
          <button className="btn" onClick={onGuide}>
            <BookOpen size={14} /> Theme guide
          </button>
        </div>
      </div>
    )
  }

  const update = (next: ThemeData) => {
    setDraft(next)
    pending.current = next
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      const data = pending.current
      pending.current = null
      if (!data) return
      lastSaved.current = JSON.stringify(data)
      api.saveTheme(id, data).catch(fail)
    }, 300)
  }
  const setSection = <K extends 'colors' | 'fonts' | 'shape' | 'layout'>(section: K, key: string, value: unknown) => {
    const cur = { ...((draft[section] as Record<string, unknown>) ?? {}) }
    if (value === undefined) delete cur[key]
    else cur[key] = value
    const next: ThemeData = { ...draft }
    if (Object.keys(cur).length) (next as Record<string, unknown>)[section] = cur
    else delete next[section]
    update(next)
  }
  const colors = draft.colors ?? {}
  const fonts = draft.fonts ?? {}
  const shape = draft.shape ?? {}
  const layout = draft.layout ?? {}

  return (
    <div className="tab theme-editor">
      <div className="editor-head">
        <button className="icon-btn" onClick={onDone} aria-label="Back to themes" title="Back to themes">
          <ArrowLeft size={16} />
        </button>
        <h2>Edit {resolved.name}</h2>
        <button className="btn" onClick={onGuide}>
          <BookOpen size={14} /> Guide
        </button>
        <button className="btn" onClick={() => api.openPath(entry.file).catch(fail)} title={entry.file}>
          <ExternalLink size={14} /> Open file
        </button>
        <button className="btn primary" onClick={onDone}>
          Done
        </button>
      </div>
      <p className="hint">
        Saved as you go to <code>{entry.file.split(/[\\/]/).pop()}</code>. Settings you leave empty come from the base theme. Values with a dot are set in this theme.
      </p>

      <div className="editor-meta">
        <div className="field">
          <label htmlFor="theme-name">Name</label>
          <input id="theme-name" className="input" spellCheck={false} value={draft.name ?? ''} onChange={(e) => update({ ...draft, name: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor="theme-base">Based on</label>
          <select id="theme-base" className="select" value={(draft.extends ?? 'dark').replace(/^builtin:/, '')} onChange={(e) => update({ ...draft, extends: e.target.value })}>
            {BUILTINS.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="theme-scheme">Light or dark</label>
          <select
            id="theme-scheme"
            className="select"
            value={draft.scheme ?? ''}
            onChange={(e) => {
              const next = { ...draft }
              if (e.target.value === 'light' || e.target.value === 'dark') next.scheme = e.target.value
              else delete next.scheme
              update(next)
            }}
          >
            <option value="">Same as base ({base.scheme})</option>
            <option value="dark">Dark</option>
            <option value="light">Light</option>
          </select>
        </div>
      </div>

      {resolved.warnings.length > 0 && (
        <ul className="warn-list" aria-label="Problems in this theme">
          {resolved.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}

      <LivePreview />

      {COLOR_GROUPS.map((g, i) => (
        <details key={g.title} className="editor-section" open={i < 2}>
          <summary>
            <ChevronRight size={15} /> {g.title}
          </summary>
          <div className="editor-section-body">
            {g.tokens.map((tok) => (
              <ColorRow key={tok.key} k={tok.key} label={tok.label} help={tok.help} cssVar={tok.cssVar} value={colors[tok.key]} base={base.colors[tok.key]} onChange={(v) => setSection('colors', tok.key, v)} />
            ))}
          </div>
        </details>
      ))}

      <details className="editor-section" open>
        <summary>
          <ChevronRight size={15} /> Typography
        </summary>
        <div className="editor-section-body">
          <datalist id="font-suggestions">
            {FONT_SUGGESTIONS.map((f) => (
              <option key={f} value={f} />
            ))}
          </datalist>
          <div className="grid2">
            <div className="field">
              <label htmlFor="font-ui">
                Interface font{fonts.ui !== undefined && <span className="set-dot" />}
              </label>
              <input id="font-ui" className="input" list="font-suggestions" spellCheck={false} placeholder={base.fonts.ui} value={fonts.ui ?? ''} onChange={(e) => setSection('fonts', 'ui', e.target.value.trim() ? e.target.value : undefined)} />
            </div>
            <div className="field">
              <label htmlFor="font-mono">
                Code font{fonts.mono !== undefined && <span className="set-dot" />}
              </label>
              <input id="font-mono" className="input" list="font-suggestions" spellCheck={false} placeholder={base.fonts.mono} value={fonts.mono ?? ''} onChange={(e) => setSection('fonts', 'mono', e.target.value.trim() ? e.target.value : undefined)} />
            </div>
          </div>
          <p className="hint">A CSS font list: the first font installed on this computer is used. Put a generic family (sans-serif, monospace) last.</p>
          <div className="field-grid">
            <NumberField id="font-size" label="Text size" value={fonts.size} base={base.fonts.size} min={11} max={20} step={0.5} unit="px" onChange={(v) => setSection('fonts', 'size', v)} />
            <NumberField id="code-size" label="Code size" value={fonts.codeSize} base={base.fonts.codeSize} min={10} max={20} step={0.5} unit="px" onChange={(v) => setSection('fonts', 'codeSize', v)} />
            <NumberField id="line-height" label="Line height" value={fonts.lineHeight} base={base.fonts.lineHeight} min={1.2} max={2} step={0.05} onChange={(v) => setSection('fonts', 'lineHeight', v)} />
          </div>
        </div>
      </details>

      <details className="editor-section" open>
        <summary>
          <ChevronRight size={15} /> Shape and layout
        </summary>
        <div className="editor-section-body">
          <div className="field-grid">
            <NumberField id="radius" label="Corner rounding" value={shape.radius} base={base.shape.radius} min={0} max={16} step={1} unit="px" onChange={(v) => setSection('shape', 'radius', v)} />
            <NumberField id="radius-lg" label="Large corner rounding" value={shape.radiusLarge} base={base.shape.radiusLarge} min={0} max={28} step={1} unit="px" onChange={(v) => setSection('shape', 'radiusLarge', v)} />
            <NumberField id="sidebar-w" label="Sidebar width" value={layout.sidebarWidth} base={base.layout.sidebarWidth} min={200} max={420} step={4} unit="px" onChange={(v) => setSection('layout', 'sidebarWidth', v)} />
            <NumberField id="content-w" label="Conversation width" value={layout.contentWidth} base={base.layout.contentWidth} min={560} max={1400} step={10} unit="px" onChange={(v) => setSection('layout', 'contentWidth', v)} />
          </div>
          <div className="field">
            <label>
              Spacing{layout.density !== undefined && <span className="set-dot" />}
            </label>
            <div className="seg" role="group" aria-label="Spacing">
              {(['compact', 'comfortable', 'spacious'] as Density[]).map((d) => (
                <button key={d} aria-pressed={(layout.density ?? 'comfortable') === d} onClick={() => setSection('layout', 'density', d === 'comfortable' ? undefined : d)}>
                  {d[0].toUpperCase() + d.slice(1)}
                </button>
              ))}
            </div>
          </div>
        </div>
      </details>

      <details className="editor-section" open={!!draft.css}>
        <summary>
          <ChevronRight size={15} /> Custom CSS
        </summary>
        <div className="editor-section-body">
          <p className="hint">
            Added after the app’s own styles, for anything the settings above don’t cover. Use the theme’s variables, such as <code>var(--accent)</code>. The guide lists them and the class names you can target.
          </p>
          <textarea
            className="input css-editor"
            spellCheck={false}
            aria-label="Custom CSS"
            placeholder={'/* Example: a thin accent line above the message box */\n.composer { border-top: 2px solid var(--accent); }'}
            value={draft.css ?? ''}
            onChange={(e) => {
              const next = { ...draft }
              if (e.target.value) next.css = e.target.value
              else delete next.css
              update(next)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Tab' && !e.shiftKey) {
                e.preventDefault()
                const el = e.currentTarget
                const { selectionStart: a, selectionEnd: b, value } = el
                const v = value.slice(0, a) + '  ' + value.slice(b)
                update({ ...draft, css: v })
                requestAnimationFrame(() => el.setSelectionRange(a + 2, a + 2))
              }
            }}
          />
        </div>
      </details>
    </div>
  )
}

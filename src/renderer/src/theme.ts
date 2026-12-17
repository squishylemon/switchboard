// Themes. A theme is a set of design tokens (colours, fonts, shape, layout) plus optional custom
// CSS. Built-in themes live here; custom themes are JSON files in the themes folder that extend a
// built-in one and override any subset of its tokens. docs/THEMES.md documents the format.
import type { Settings, ThemeFileEntry } from '../../shared/types'

export type ColorKey =
  | 'background' | 'sidebar' | 'surface' | 'raised' | 'menu' | 'hover' | 'border' | 'borderStrong'
  | 'text' | 'textMuted' | 'textFaint'
  | 'accent' | 'accentText' | 'control'
  | 'success' | 'warning' | 'danger'
  | 'userBubble' | 'userBubbleText' | 'composer' | 'composerBorder'
  | 'codeBackground' | 'codeText' | 'diffAddBackground' | 'diffAddText' | 'diffRemoveBackground' | 'diffRemoveText'
  | 'selection' | 'scrollbar' | 'overlay' | 'shadow'

export type Density = 'compact' | 'comfortable' | 'spacious'

export interface ThemeFonts { ui: string; mono: string; size: number; codeSize: number; lineHeight: number }
export interface ThemeShape { radius: number; radiusLarge: number }
export interface ThemeLayout { sidebarWidth: number; contentWidth: number; density: Density }

/** What a theme file holds. Everything but `name` is optional. */
export interface ThemeData {
  name?: string
  /** Built-in theme to start from: dark, light, paper, slate or contrast. Default dark. */
  extends?: string
  /** Light or dark. Picks native scrollbars and form controls, and which slot the theme fills under "Match system". Default: the base theme's. */
  scheme?: 'dark' | 'light'
  author?: string
  description?: string
  colors?: Partial<Record<ColorKey, string>>
  fonts?: Partial<ThemeFonts>
  shape?: Partial<ThemeShape>
  layout?: Partial<ThemeLayout>
  css?: string
}

export interface ResolvedTheme {
  id: string
  name: string
  scheme: 'dark' | 'light'
  builtin: boolean
  colors: Record<ColorKey, string>
  fonts: ThemeFonts
  shape: ThemeShape
  layout: ThemeLayout
  css: string
  /** Values that were ignored, in plain words. */
  warnings: string[]
}

interface ColorToken { key: ColorKey; cssVar: string; label: string; help: string }

export const COLOR_GROUPS: { title: string; tokens: ColorToken[] }[] = [
  {
    title: 'Surfaces',
    tokens: [
      { key: 'background', cssVar: '--bg', label: 'Background', help: 'Main area behind the conversation, and the top bar.' },
      { key: 'sidebar', cssVar: '--sidebar', label: 'Sidebar', help: 'Session list, command log and the settings menu.' },
      { key: 'surface', cssVar: '--surface', label: 'Surface', help: 'Cards: tool calls, account cards, the permission popup.' },
      { key: 'raised', cssVar: '--raised', label: 'Buttons and inputs', help: 'Fill of buttons, text fields and selects.' },
      { key: 'menu', cssVar: '--menu', label: 'Menus', help: 'Dropdown menus, tooltips-style popovers and dialogs.' },
      { key: 'hover', cssVar: '--hover', label: 'Hover', help: 'Highlight under the pointer. A see-through colour works on every surface.' },
      { key: 'border', cssVar: '--border', label: 'Border', help: 'Dividers and card outlines.' },
      { key: 'borderStrong', cssVar: '--border-strong', label: 'Strong border', help: 'Outlines of buttons and inputs.' }
    ]
  },
  {
    title: 'Text',
    tokens: [
      { key: 'text', cssVar: '--text', label: 'Text', help: 'Body text and headings.' },
      { key: 'textMuted', cssVar: '--muted', label: 'Muted text', help: 'Secondary text such as descriptions.' },
      { key: 'textFaint', cssVar: '--faint', label: 'Faint text', help: 'Hints, timestamps and placeholders.' }
    ]
  },
  {
    title: 'Accent',
    tokens: [
      { key: 'accent', cssVar: '--accent', label: 'Accent', help: 'Send button and primary buttons.' },
      { key: 'accentText', cssVar: '--accent-text', label: 'Text on accent', help: 'Icon and text colour on accent fills.' },
      { key: 'control', cssVar: '--control', label: 'Controls', help: 'Switches, checkboxes, selected items, links and the focus ring.' }
    ]
  },
  {
    title: 'Status',
    tokens: [
      { key: 'success', cssVar: '--ok', label: 'Success', help: 'Finished tool calls, "Signed in".' },
      { key: 'warning', cssVar: '--warn', label: 'Warning', help: 'Permission requests and usage near its limit.' },
      { key: 'danger', cssVar: '--danger', label: 'Danger', help: 'Errors, Stop and Deny.' }
    ]
  },
  {
    title: 'Conversation',
    tokens: [
      { key: 'userBubble', cssVar: '--user-bubble', label: 'Your messages', help: 'Background of the messages you send.' },
      { key: 'userBubbleText', cssVar: '--user-bubble-text', label: 'Your message text', help: 'Text colour in your messages.' },
      { key: 'composer', cssVar: '--composer', label: 'Message box', help: 'Background of the box you type in.' },
      { key: 'composerBorder', cssVar: '--composer-border', label: 'Message box border', help: 'Outline of the message box.' }
    ]
  },
  {
    title: 'Code',
    tokens: [
      { key: 'codeBackground', cssVar: '--code-bg', label: 'Code background', help: 'Code blocks, commands and tool output.' },
      { key: 'codeText', cssVar: '--code-text', label: 'Code text', help: 'Text in code blocks and tool output.' },
      { key: 'diffAddBackground', cssVar: '--diff-add-bg', label: 'Added line', help: 'Background of added lines in diffs.' },
      { key: 'diffAddText', cssVar: '--diff-add-text', label: 'Added line text', help: 'Text of added lines.' },
      { key: 'diffRemoveBackground', cssVar: '--diff-del-bg', label: 'Removed line', help: 'Background of removed lines in diffs.' },
      { key: 'diffRemoveText', cssVar: '--diff-del-text', label: 'Removed line text', help: 'Text of removed lines.' }
    ]
  },
  {
    title: 'Other',
    tokens: [
      { key: 'selection', cssVar: '--selection', label: 'Text selection', help: 'Highlight behind selected text.' },
      { key: 'scrollbar', cssVar: '--scrollbar', label: 'Scrollbar', help: 'Scrollbar thumb.' },
      { key: 'overlay', cssVar: '--overlay', label: 'Dialog backdrop', help: 'Dims the app behind Settings.' },
      { key: 'shadow', cssVar: '--shadow', label: 'Shadow', help: 'Shadow under menus and popups. Use transparent for none.' }
    ]
  }
]

export const COLOR_TOKENS: ColorToken[] = COLOR_GROUPS.flatMap((g) => g.tokens)

const SANS = "'Segoe UI Variable Text', 'Segoe UI', system-ui, -apple-system, 'Helvetica Neue', sans-serif"
const MONO = "'Cascadia Code', 'Cascadia Mono', Consolas, 'SF Mono', Menlo, monospace"

const BASE_FONTS: ThemeFonts = { ui: SANS, mono: MONO, size: 14, codeSize: 12.5, lineHeight: 1.55 }
const BASE_SHAPE: ThemeShape = { radius: 8, radiusLarge: 12 }
const BASE_LAYOUT: ThemeLayout = { sidebarWidth: 272, contentWidth: 820, density: 'comfortable' }

interface Builtin { id: string; name: string; scheme: 'dark' | 'light'; description: string; colors: Record<ColorKey, string>; fonts?: Partial<ThemeFonts>; shape?: Partial<ThemeShape> }

export const BUILTINS: Builtin[] = [
  {
    id: 'dark',
    name: 'Dark',
    scheme: 'dark',
    description: 'Neutral greys with a clay accent.',
    colors: {
      background: '#181818', sidebar: '#131313', surface: '#1f1f1f', raised: '#2a2a2a', menu: '#2f2f2f',
      hover: 'rgba(255, 255, 255, 0.06)', border: '#2a2a2a', borderStrong: '#3d3d3d',
      text: '#ececec', textMuted: '#a6a6a6', textFaint: '#767676',
      accent: '#c96442', accentText: '#ffffff', control: '#257de0',
      success: '#4cb782', warning: '#e0a030', danger: '#e5534b',
      userBubble: '#2a2a2a', userBubbleText: '#ececec', composer: '#303030', composerBorder: '#3f3f3f',
      codeBackground: '#141414', codeText: '#d6d6d6',
      diffAddBackground: 'rgba(76, 183, 130, 0.13)', diffAddText: '#8fd3ad', diffRemoveBackground: 'rgba(229, 83, 75, 0.13)', diffRemoveText: '#f0a29d',
      selection: 'rgba(37, 125, 224, 0.38)', scrollbar: '#3a3a3a', overlay: 'rgba(0, 0, 0, 0.55)', shadow: 'rgba(0, 0, 0, 0.45)'
    }
  },
  {
    id: 'light',
    name: 'Light',
    scheme: 'light',
    description: 'White and soft greys.',
    colors: {
      background: '#ffffff', sidebar: '#f6f6f5', surface: '#f8f8f7', raised: '#ffffff', menu: '#ffffff',
      hover: 'rgba(0, 0, 0, 0.05)', border: '#e7e7e4', borderStrong: '#d3d3cf',
      text: '#1d1d1b', textMuted: '#5c5c58', textFaint: '#8b8b86',
      accent: '#c96442', accentText: '#ffffff', control: '#1f6fd1',
      success: '#2f8f5b', warning: '#b7791f', danger: '#c93c37',
      userBubble: '#f0f0ee', userBubbleText: '#1d1d1b', composer: '#ffffff', composerBorder: '#d3d3cf',
      codeBackground: '#f6f6f5', codeText: '#2b2b29',
      diffAddBackground: 'rgba(47, 143, 91, 0.12)', diffAddText: '#1f6b42', diffRemoveBackground: 'rgba(201, 60, 55, 0.1)', diffRemoveText: '#9b2c28',
      selection: 'rgba(31, 111, 209, 0.22)', scrollbar: '#cfcfcb', overlay: 'rgba(20, 20, 18, 0.35)', shadow: 'rgba(0, 0, 0, 0.12)'
    }
  },
  {
    id: 'paper',
    name: 'Paper',
    scheme: 'light',
    description: 'Warm off-white, easy on the eyes in daylight.',
    colors: {
      background: '#faf8f3', sidebar: '#f2efe6', surface: '#f5f2ea', raised: '#fffdf8', menu: '#fffdf8',
      hover: 'rgba(70, 50, 20, 0.06)', border: '#e6e0d2', borderStrong: '#d3cbb8',
      text: '#2b2620', textMuted: '#6b6254', textFaint: '#988e7e',
      accent: '#b5532f', accentText: '#ffffff', control: '#2f6f9f',
      success: '#4d7c3a', warning: '#a86b12', danger: '#b23a2e',
      userBubble: '#eee8da', userBubbleText: '#2b2620', composer: '#fffdf8', composerBorder: '#d3cbb8',
      codeBackground: '#f2efe6', codeText: '#3a332a',
      diffAddBackground: 'rgba(77, 124, 58, 0.13)', diffAddText: '#3b6129', diffRemoveBackground: 'rgba(178, 58, 46, 0.11)', diffRemoveText: '#8e2c22',
      selection: 'rgba(181, 83, 47, 0.2)', scrollbar: '#d3cbb8', overlay: 'rgba(43, 38, 32, 0.3)', shadow: 'rgba(60, 40, 10, 0.12)'
    }
  },
  {
    id: 'slate',
    name: 'Slate',
    scheme: 'dark',
    description: 'Cool blue-grey with a blue accent.',
    colors: {
      background: '#1b1f27', sidebar: '#161a21', surface: '#20252e', raised: '#272d38', menu: '#272d38',
      hover: 'rgba(255, 255, 255, 0.06)', border: '#2a303b', borderStrong: '#3a4250',
      text: '#e4e8ef', textMuted: '#9aa3b2', textFaint: '#6b7485',
      accent: '#5b9cf5', accentText: '#0d1117', control: '#5b9cf5',
      success: '#5ec48c', warning: '#e2b54a', danger: '#ef6b6b',
      userBubble: '#272d38', userBubbleText: '#e4e8ef', composer: '#262c37', composerBorder: '#3a4250',
      codeBackground: '#161a21', codeText: '#d5dbe5',
      diffAddBackground: 'rgba(94, 196, 140, 0.13)', diffAddText: '#9adcb7', diffRemoveBackground: 'rgba(239, 107, 107, 0.13)', diffRemoveText: '#f4a7a7',
      selection: 'rgba(91, 156, 245, 0.32)', scrollbar: '#3a4250', overlay: 'rgba(5, 8, 12, 0.6)', shadow: 'rgba(0, 0, 0, 0.5)'
    }
  },
  {
    id: 'contrast',
    name: 'High contrast',
    scheme: 'dark',
    description: 'Black, white and strong outlines.',
    colors: {
      background: '#000000', sidebar: '#000000', surface: '#0a0a0a', raised: '#000000', menu: '#0a0a0a',
      hover: 'rgba(255, 255, 255, 0.16)', border: '#8a8a8a', borderStrong: '#ffffff',
      text: '#ffffff', textMuted: '#e6e6e6', textFaint: '#c2c2c2',
      accent: '#ffd60a', accentText: '#000000', control: '#4da3ff',
      success: '#3ddc84', warning: '#ffd60a', danger: '#ff6b6b',
      userBubble: '#1a1a1a', userBubbleText: '#ffffff', composer: '#000000', composerBorder: '#ffffff',
      codeBackground: '#0a0a0a', codeText: '#ffffff',
      diffAddBackground: 'rgba(61, 220, 132, 0.22)', diffAddText: '#b8ffd6', diffRemoveBackground: 'rgba(255, 107, 107, 0.22)', diffRemoveText: '#ffd0d0',
      selection: 'rgba(77, 163, 255, 0.55)', scrollbar: '#8a8a8a', overlay: 'rgba(0, 0, 0, 0.8)', shadow: 'transparent'
    },
    shape: { radius: 6, radiusLarge: 8 }
  }
]

export const BUILTIN_IDS = BUILTINS.map((b) => `builtin:${b.id}`)
export const DEFAULT_THEME_ID = 'builtin:dark'

const DENSITY_SCALE: Record<Density, number> = { compact: 0.82, comfortable: 1, spacious: 1.2 }

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const validColor = (v: unknown): v is string => typeof v === 'string' && v.length < 200 && CSS.supports('color', v)
const validFont = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0 && v.length < 400 && !/[;{}<>]/.test(v)

function builtinFor(ref: unknown): Builtin {
  const id = typeof ref === 'string' ? ref.replace(/^builtin:/, '') : 'dark'
  return BUILTINS.find((b) => b.id === id) ?? BUILTINS[0]
}

function num(v: unknown, min: number, max: number, path: string, warnings: string[]): number | undefined {
  if (v === undefined) return undefined
  if (typeof v !== 'number' || !Number.isFinite(v)) {
    warnings.push(`${path} should be a number`)
    return undefined
  }
  if (v < min || v > max) {
    warnings.push(`${path} is outside ${min}–${max}; using the nearest allowed value`)
    return Math.min(max, Math.max(min, v))
  }
  return v
}

const KNOWN_TOP = new Set(['name', 'extends', 'scheme', 'author', 'description', 'colors', 'fonts', 'shape', 'layout', 'css', '$schema'])
const COLOR_KEYS = new Set<string>(COLOR_TOKENS.map((t) => t.key))

/** Turn theme data (built-in or from a file) into a complete, checked theme. */
export function resolveTheme(id: string, data: unknown, fileError?: string | null): ResolvedTheme {
  const warnings: string[] = []
  if (fileError) warnings.push(fileError)
  const d: ThemeData = isObj(data) ? (data as ThemeData) : {}
  if (data !== undefined && data !== null && !isObj(data)) warnings.push('The file must hold one JSON object')
  const base = builtinFor(d.extends)
  if (d.extends !== undefined && !BUILTINS.some((b) => b.id === String(d.extends).replace(/^builtin:/, ''))) {
    warnings.push(`extends: no built-in theme called "${String(d.extends)}"; using Dark`)
  }
  for (const k of Object.keys(d)) if (!KNOWN_TOP.has(k)) warnings.push(`Unknown key "${k}"`)

  const colors = { ...base.colors }
  if (d.colors !== undefined) {
    if (!isObj(d.colors)) warnings.push('colors should be an object')
    else
      for (const [k, v] of Object.entries(d.colors)) {
        if (!COLOR_KEYS.has(k)) warnings.push(`colors.${k} isn't a colour setting`)
        else if (!validColor(v)) warnings.push(`colors.${k}: "${String(v)}" isn't a colour`)
        else colors[k as ColorKey] = v
      }
  }

  const fonts: ThemeFonts = { ...BASE_FONTS, ...base.fonts }
  if (isObj(d.fonts)) {
    const f = d.fonts as Record<string, unknown>
    if (f.ui !== undefined) validFont(f.ui) ? (fonts.ui = f.ui) : warnings.push('fonts.ui should be a CSS font list, like "Inter, sans-serif"')
    if (f.mono !== undefined) validFont(f.mono) ? (fonts.mono = f.mono) : warnings.push('fonts.mono should be a CSS font list, like "JetBrains Mono, monospace"')
    fonts.size = num(f.size, 11, 20, 'fonts.size', warnings) ?? fonts.size
    fonts.codeSize = num(f.codeSize, 10, 20, 'fonts.codeSize', warnings) ?? fonts.codeSize
    fonts.lineHeight = num(f.lineHeight, 1.2, 2, 'fonts.lineHeight', warnings) ?? fonts.lineHeight
  } else if (d.fonts !== undefined) warnings.push('fonts should be an object')

  const shape: ThemeShape = { ...BASE_SHAPE, ...base.shape }
  if (isObj(d.shape)) {
    const s = d.shape as Record<string, unknown>
    shape.radius = num(s.radius, 0, 16, 'shape.radius', warnings) ?? shape.radius
    shape.radiusLarge = num(s.radiusLarge, 0, 28, 'shape.radiusLarge', warnings) ?? shape.radiusLarge
  } else if (d.shape !== undefined) warnings.push('shape should be an object')

  const layout: ThemeLayout = { ...BASE_LAYOUT }
  if (isObj(d.layout)) {
    const l = d.layout as Record<string, unknown>
    layout.sidebarWidth = num(l.sidebarWidth, 200, 420, 'layout.sidebarWidth', warnings) ?? layout.sidebarWidth
    layout.contentWidth = num(l.contentWidth, 560, 1400, 'layout.contentWidth', warnings) ?? layout.contentWidth
    if (l.density !== undefined) {
      if (l.density === 'compact' || l.density === 'comfortable' || l.density === 'spacious') layout.density = l.density
      else warnings.push('layout.density should be "compact", "comfortable" or "spacious"')
    }
  } else if (d.layout !== undefined) warnings.push('layout should be an object')

  let css = ''
  if (d.css !== undefined) {
    if (typeof d.css === 'string') css = d.css.slice(0, 100_000)
    else warnings.push('css should be a string')
  }

  const scheme = d.scheme === 'light' || d.scheme === 'dark' ? d.scheme : base.scheme
  if (d.scheme !== undefined && d.scheme !== 'light' && d.scheme !== 'dark') warnings.push('scheme should be "light" or "dark"')

  const builtin = id.startsWith('builtin:')
  const name = typeof d.name === 'string' && d.name.trim() ? d.name.trim() : builtin ? base.name : id.replace(/^file:/, '').replace(/\.json$/i, '')
  return { id, name, scheme, builtin, colors, fonts, shape, layout, css, warnings }
}

export function builtinTheme(id: string): ResolvedTheme {
  const b = builtinFor(id)
  return resolveTheme(`builtin:${b.id}`, { name: b.name, extends: b.id })
}

/** Every theme the user can pick: built-in ones first, then files. */
export function allThemes(files: ThemeFileEntry[]): ResolvedTheme[] {
  return [...BUILTINS.map((b) => builtinTheme(b.id)), ...files.map((f) => resolveTheme(f.id, f.data, f.error))]
}

/** The theme id to show, given the settings and whether the OS is in dark mode. */
export function activeThemeId(settings: Settings | null, prefersDark: boolean): string {
  if (!settings) return DEFAULT_THEME_ID
  if (settings.theme === 'system') return prefersDark ? settings.themeDark || 'builtin:dark' : settings.themeLight || 'builtin:light'
  return settings.theme || DEFAULT_THEME_ID
}

export function findTheme(id: string, files: ThemeFileEntry[]): ResolvedTheme {
  if (id.startsWith('builtin:')) return builtinTheme(id)
  const f = files.find((x) => x.id === id)
  return f ? resolveTheme(f.id, f.data, f.error) : builtinTheme(DEFAULT_THEME_ID)
}

/** A full theme as JSON, every key filled in: a starting point for a new theme. */
export function themeToData(t: ResolvedTheme, name = t.name): ThemeData {
  const base = t.builtin ? t.id.replace(/^builtin:/, '') : t.scheme === 'light' ? 'light' : 'dark'
  const data: ThemeData = {
    name,
    extends: base,
    scheme: t.scheme,
    colors: { ...t.colors },
    fonts: { ...t.fonts },
    shape: { ...t.shape },
    layout: { ...t.layout }
  }
  if (t.css) data.css = t.css
  return data
}

let probe: CanvasRenderingContext2D | null = null

/** Any CSS colour as #rrggbb (alpha dropped), for the window buttons. */
export function toHex(color: string, fallback = '#000000'): string {
  probe ??= document.createElement('canvas').getContext('2d')
  if (!probe) return fallback
  probe.fillStyle = fallback
  probe.fillStyle = color
  const v = probe.fillStyle
  if (v.startsWith('#')) return v
  const m = v.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)/)
  if (!m) return fallback
  return '#' + m.slice(1, 4).map((n) => Math.round(Number(n)).toString(16).padStart(2, '0')).join('')
}

let lastChrome = ''

/** Put a theme on the page: CSS variables on <html>, the custom CSS, and the window buttons' colours. */
export function applyTheme(t: ResolvedTheme, setChrome?: (c: { background: string; color: string; symbolColor: string }) => void): void {
  const root = document.documentElement
  for (const tok of COLOR_TOKENS) root.style.setProperty(tok.cssVar, t.colors[tok.key])
  root.style.setProperty('--font-ui', t.fonts.ui)
  root.style.setProperty('--font-mono', t.fonts.mono)
  root.style.setProperty('--font-size', `${t.fonts.size}px`)
  root.style.setProperty('--font-size-code', `${t.fonts.codeSize}px`)
  root.style.setProperty('--line-height', String(t.fonts.lineHeight))
  root.style.setProperty('--radius', `${t.shape.radius}px`)
  root.style.setProperty('--radius-lg', `${t.shape.radiusLarge}px`)
  root.style.setProperty('--sidebar-width', `${t.layout.sidebarWidth}px`)
  root.style.setProperty('--content-width', `${t.layout.contentWidth}px`)
  root.style.setProperty('--density', String(DENSITY_SCALE[t.layout.density]))
  root.style.colorScheme = t.scheme
  root.dataset.theme = t.id
  root.dataset.scheme = t.scheme

  let style = document.getElementById('theme-css') as HTMLStyleElement | null
  if (!style) {
    style = document.createElement('style')
    style.id = 'theme-css'
    document.head.appendChild(style)
  }
  if (style.textContent !== t.css) style.textContent = t.css

  if (setChrome) {
    const bg = toHex(t.colors.background, '#181818')
    const chrome = { background: bg, color: bg, symbolColor: toHex(t.colors.text, '#e8e8e8') }
    const key = JSON.stringify(chrome)
    if (key !== lastChrome) {
      lastChrome = key
      setChrome(chrome)
    }
  }
}

import type { CustomTheme, Theme, ThemeTokenKey } from './types'

// The selectable presets. `bg`/`panel`/`accent` are only for the picker swatches —
// the real palettes live in index.css under [data-theme='<id>'].
export const THEMES: { id: Theme; label: string; bg: string; panel: string; accent: string }[] = [
  { id: 'sniper', label: 'Sniper', bg: '#1f1e1b', panel: '#2b2a26', accent: '#d97757' },
  { id: 'midnight', label: 'Midnight', bg: '#0e1525', panel: '#1a2438', accent: '#5b9bd5' },
  { id: 'ocean', label: 'Ocean', bg: '#0c1a1c', panel: '#163032', accent: '#2bb6a8' },
  { id: 'forest', label: 'Forest', bg: '#131a15', panel: '#1e2922', accent: '#5fbf8f' },
  { id: 'nord', label: 'Nord', bg: '#2e3440', panel: '#3b4252', accent: '#88c0d0' },
  { id: 'slate', label: 'Slate', bg: '#16181c', panel: '#23272e', accent: '#93a4bd' },
  { id: 'dracula', label: 'Dracula', bg: '#21222c', panel: '#2d2f3d', accent: '#bd93f9' },
  { id: 'rose', label: 'Rosé', bg: '#1d141a', panel: '#2e1f28', accent: '#e0698f' },
  { id: 'crimson', label: 'Crimson', bg: '#1a1213', panel: '#2b1d1e', accent: '#e0574f' },
  { id: 'light', label: 'Light', bg: '#faf9f5', panel: '#ffffff', accent: '#c4633f' },
  { id: 'sand', label: 'Sand', bg: '#f5efe4', panel: '#fbf7ef', accent: '#bf6a3a' },
]

export const THEME_IDS = THEMES.map((t) => t.id)

export const DEFAULT_THEME: Theme = 'sniper'

// The editable slots of a custom theme, grouped for the editor UI.
export const THEME_TOKENS: { key: ThemeTokenKey; var: string; label: string; group: string }[] = [
  { key: 'bg', var: '--bg', label: 'Background', group: 'Surfaces' },
  { key: 'bg2', var: '--bg-2', label: 'Background 2', group: 'Surfaces' },
  { key: 'panel', var: '--panel', label: 'Panel', group: 'Surfaces' },
  { key: 'panel2', var: '--panel-2', label: 'Panel 2', group: 'Surfaces' },
  { key: 'border', var: '--border', label: 'Border', group: 'Surfaces' },
  { key: 'userBubble', var: '--user-bubble', label: 'User bubble', group: 'Surfaces' },
  { key: 'text', var: '--text', label: 'Text', group: 'Text' },
  { key: 'textDim', var: '--text-dim', label: 'Text — dim', group: 'Text' },
  { key: 'textFaint', var: '--text-faint', label: 'Text — faint', group: 'Text' },
  { key: 'accent', var: '--accent', label: 'Accent', group: 'Accent' },
  { key: 'accent2', var: '--accent-2', label: 'Accent — hover', group: 'Accent' },
  { key: 'ok', var: '--ok', label: 'Success', group: 'Status' },
  { key: 'warn', var: '--warn', label: 'Warning', group: 'Status' },
  { key: 'err', var: '--err', label: 'Error', group: 'Status' },
]

export const THEME_GROUPS = ['Surfaces', 'Text', 'Accent', 'Status']

export function nextTheme(current: Theme): Theme {
  const i = THEME_IDS.indexOf(current)
  return THEME_IDS[(i + 1) % THEME_IDS.length]
}

export function normalizeTheme(value: unknown): Theme {
  // Migrate the old dark/light values and guard against unknowns.
  if (value === 'dark') return 'sniper'
  if (value === 'custom') return 'custom'
  return (THEME_IDS as string[]).includes(value as string) ? (value as Theme) : DEFAULT_THEME
}

// Coerce any computed color to a 6-digit hex (what <input type="color"> needs).
function toHex(v: string): string {
  const s = v.trim()
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toLowerCase()
  if (/^#[0-9a-fA-F]{3}$/.test(s)) return ('#' + s.slice(1).split('').map((c) => c + c).join('')).toLowerCase()
  const m = s.match(/rgba?\(([^)]+)\)/)
  if (m) {
    const [r, g, b] = m[1].split(',').map((n) => Math.round(parseFloat(n)))
    return '#' + [r, g, b].map((n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0')).join('')
  }
  return '#000000'
}

// Apply a preset (via data-theme) or a custom palette (via inline CSS vars).
export function applyTheme(root: HTMLElement, theme: Theme, custom?: CustomTheme): void {
  if (theme === 'custom' && custom) {
    root.setAttribute('data-theme', 'custom')
    for (const t of THEME_TOKENS) root.style.setProperty(t.var, custom.colors[t.key])
    root.style.colorScheme = custom.base
  } else {
    root.setAttribute('data-theme', theme)
    for (const t of THEME_TOKENS) root.style.removeProperty(t.var)
    root.style.removeProperty('color-scheme')
  }
}

// Snapshot the currently-applied palette into an editable CustomTheme.
export function readThemeTokens(root: HTMLElement, base: 'dark' | 'light'): CustomTheme {
  const cs = getComputedStyle(root)
  const colors = {} as Record<ThemeTokenKey, string>
  for (const t of THEME_TOKENS) colors[t.key] = toHex(cs.getPropertyValue(t.var))
  return { base, colors }
}

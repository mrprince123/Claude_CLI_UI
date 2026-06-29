// Global client preferences, persisted in localStorage.
import type { Settings } from './types'
import { DEFAULT_THEME, normalizeTheme } from './themes'

const KEY = 'claude-ui-settings'

const DEFAULTS: Settings = {
  theme: DEFAULT_THEME,
  defaultMode: 'smart',
  defaultModel: '',
  lastCwd: '',
}

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const parsed = { ...DEFAULTS, ...JSON.parse(raw) }
      parsed.theme = normalizeTheme(parsed.theme)
      return parsed
    }
  } catch {
    /* ignore */
  }
  return { ...DEFAULTS }
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
  } catch {
    /* ignore */
  }
}

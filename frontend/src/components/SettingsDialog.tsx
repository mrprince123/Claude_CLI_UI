import { useState } from 'react'
import type { CustomTheme, ModelInfo, Mode, Settings, Theme } from '../types'
import { applyTheme, readThemeTokens, THEMES } from '../themes'
import { ModeToggle } from './ModeToggle'
import { CustomThemeEditor } from './CustomThemeEditor'

// Global defaults: theme (applied live), default model, and default approval mode.
export function SettingsDialog({
  settings,
  models,
  theme,
  onTheme,
  customTheme,
  onCustomTheme,
  onClose,
  onSave,
}: {
  settings: Settings
  models: ModelInfo[]
  theme: Theme
  onTheme: (t: Theme) => void
  customTheme?: CustomTheme
  onCustomTheme: (ct: CustomTheme) => void
  onClose: () => void
  onSave: (s: { defaultMode: Mode; defaultModel: string }) => void
}) {
  const [defaultMode, setDefaultMode] = useState<Mode>(settings.defaultMode)
  const [defaultModel, setDefaultModel] = useState<string>(settings.defaultModel)

  // Reset the custom palette to a preset's colors by briefly applying that
  // preset, snapshotting its computed values, then switching back to custom.
  const startFrom = (preset: Theme) => {
    const root = document.documentElement
    applyTheme(root, preset)
    const base = preset === 'light' || preset === 'sand' ? 'light' : 'dark'
    onCustomTheme(readThemeTokens(root, base))
  }

  const customSwatch = customTheme
    ? { bg: customTheme.colors.bg, panel: customTheme.colors.panel, accent: customTheme.colors.accent }
    : { bg: 'conic-gradient(from 210deg, #e0574f, #d97757, #e0b341, #5fbf8f, #5b9bd5, #bd93f9, #e0698f, #e0574f)', panel: '#2b2a26', accent: '#fff' }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>Settings</h2>
        <p className="modal-sub">Theme applies instantly. Model &amp; mode are defaults for new chats.</p>

        <div className="settings-block">
          <label>Theme</label>
          <div className="theme-grid">
            {THEMES.map((t) => (
              <button
                key={t.id}
                className={`theme-card ${theme === t.id ? 'active' : ''}`}
                onClick={() => onTheme(t.id)}
              >
                <span className="theme-swatch" style={{ background: t.bg }}>
                  <span className="theme-panel" style={{ background: t.panel }} />
                  <span className="theme-accent" style={{ background: t.accent }} />
                </span>
                <span className="theme-name">{t.label}</span>
              </button>
            ))}
            <button className={`theme-card ${theme === 'custom' ? 'active' : ''}`} onClick={() => onTheme('custom')}>
              <span className="theme-swatch" style={{ background: customSwatch.bg }}>
                <span className="theme-panel" style={{ background: customSwatch.panel }} />
                <span className="theme-accent" style={{ background: customSwatch.accent }} />
              </span>
              <span className="theme-name">Custom</span>
            </button>
          </div>
        </div>

        {theme === 'custom' && customTheme && (
          <div className="settings-block">
            <label>Customize colors</label>
            <CustomThemeEditor value={customTheme} onChange={onCustomTheme} onStartFrom={startFrom} />
          </div>
        )}

        <div className="settings-row">
          <label>Default model</label>
          <select className="model-picker" value={defaultModel} onChange={(e) => setDefaultModel(e.target.value)}>
            {models.map((m) => (
              <option key={m.id || 'default'} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        <div className="settings-row">
          <label>Default approval mode</label>
          <ModeToggle mode={defaultMode} onChange={setDefaultMode} />
        </div>

        <div className="modal-actions">
          <button className="ghost" onClick={onClose}>Cancel</button>
          <button className="primary" onClick={() => onSave({ defaultMode, defaultModel })}>Save</button>
        </div>
      </div>
    </div>
  )
}

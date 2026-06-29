import { useEffect, useState } from 'react'
import type { CustomTheme, Theme, ThemeTokenKey } from '../types'
import { THEME_GROUPS, THEME_TOKENS, THEMES } from '../themes'

// A hex text field with a local buffer: the user can type freely, but the value
// is only committed (and applied to the live theme) once it's a valid 6-digit hex.
function HexField({ hex, onCommit }: { hex: string; onCommit: (v: string) => void }) {
  const [text, setText] = useState(hex)
  useEffect(() => setText(hex), [hex])
  return (
    <input
      className="ct-hex"
      value={text}
      spellCheck={false}
      onChange={(e) => {
        const v = e.target.value
        setText(v)
        if (/^#[0-9a-fA-F]{6}$/.test(v)) onCommit(v.toLowerCase())
      }}
      onBlur={() => setText(hex)}
    />
  )
}

// Per-token color editor for a custom theme. Every change is applied live by the
// parent (which writes the values as inline CSS vars on :root).
export function CustomThemeEditor({
  value,
  onChange,
  onStartFrom,
}: {
  value: CustomTheme
  onChange: (ct: CustomTheme) => void
  onStartFrom: (preset: Theme) => void
}) {
  const setColor = (key: ThemeTokenKey, hex: string) =>
    onChange({ ...value, colors: { ...value.colors, [key]: hex } })

  const setBase = (base: 'dark' | 'light') => onChange({ ...value, base })

  return (
    <div className="custom-editor">
      <div className="ct-head">
        <div className="seg">
          {(['dark', 'light'] as const).map((b) => (
            <button key={b} className={`seg-btn ${value.base === b ? 'active' : ''}`} onClick={() => setBase(b)}>
              {b === 'dark' ? 'Dark base' : 'Light base'}
            </button>
          ))}
        </div>
        <select
          className="model-picker"
          value=""
          title="Reset the colors to a preset's palette"
          onChange={(e) => {
            if (e.target.value) onStartFrom(e.target.value as Theme)
          }}
        >
          <option value="">Start from preset…</option>
          {THEMES.map((t) => (
            <option key={t.id} value={t.id}>{t.label}</option>
          ))}
        </select>
      </div>

      {THEME_GROUPS.map((group) => (
        <div key={group} className="ct-group">
          <div className="ct-group-label">{group}</div>
          <div className="ct-rows">
            {THEME_TOKENS.filter((t) => t.group === group).map((t) => {
              const hex = value.colors[t.key]
              return (
                <div key={t.key} className="ct-row" title={t.var}>
                  <span className="ct-swatch" style={{ background: hex }}>
                    <input type="color" value={hex} onChange={(e) => setColor(t.key, e.target.value)} />
                  </span>
                  <span className="ct-label">{t.label}</span>
                  <HexField hex={hex} onCommit={(v) => setColor(t.key, v)} />
                </div>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}

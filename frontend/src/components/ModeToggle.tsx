import type { Mode } from '../types'

const MODES: { value: Mode; label: string; hint: string }[] = [
  { value: 'ask', label: 'Ask', hint: 'Approve every tool' },
  { value: 'smart', label: 'Smart', hint: 'Auto-allow reads, ask on writes' },
  { value: 'yolo', label: 'Bypass', hint: 'Bypass all permissions — run everything, no prompts' },
]

export function ModeToggle({
  mode,
  onChange,
  disabled,
}: {
  mode: Mode
  onChange: (m: Mode) => void
  disabled?: boolean
}) {
  return (
    <div className="mode-toggle" role="radiogroup" aria-label="Approval mode">
      {MODES.map((m) => (
        <button
          key={m.value}
          className={`mode-btn ${mode === m.value ? 'active' : ''} mode-${m.value}`}
          title={m.hint}
          aria-pressed={mode === m.value}
          disabled={disabled}
          onClick={() => onChange(m.value)}
        >
          {m.label}
        </button>
      ))}
    </div>
  )
}

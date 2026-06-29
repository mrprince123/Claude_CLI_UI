import { useEffect, useMemo, useRef, useState } from 'react'

export interface PaletteAction {
  id: string
  label: string
  hint?: string
  group?: string
  run: () => void
}

export function CommandPalette({
  actions,
  onClose,
}: {
  actions: PaletteAction[]
  onClose: () => void
}) {
  const [q, setQ] = useState('')
  const [idx, setIdx] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase()
    if (!t) return actions
    return actions.filter(
      (a) => a.label.toLowerCase().includes(t) || a.hint?.toLowerCase().includes(t) || a.group?.toLowerCase().includes(t),
    )
  }, [q, actions])

  useEffect(() => {
    setIdx(0)
  }, [q])

  const run = (a?: PaletteAction) => {
    if (!a) return
    onClose()
    a.run()
  }

  return (
    <div className="palette-backdrop" onClick={onClose}>
      <div className="palette" onClick={(e) => e.stopPropagation()}>
        <input
          ref={inputRef}
          className="palette-input"
          placeholder="Type a command or search…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setIdx((i) => Math.min(i + 1, filtered.length - 1))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setIdx((i) => Math.max(i - 1, 0))
            } else if (e.key === 'Enter') {
              e.preventDefault()
              run(filtered[idx])
            } else if (e.key === 'Escape') {
              onClose()
            }
          }}
        />
        <div className="palette-list">
          {filtered.length === 0 && <div className="palette-empty">No matches</div>}
          {filtered.map((a, i) => (
            <button
              key={a.id}
              className={`palette-item ${i === idx ? 'active' : ''}`}
              onMouseEnter={() => setIdx(i)}
              onClick={() => run(a)}
            >
              <span className="palette-label">{a.label}</span>
              {a.group && <span className="palette-group">{a.group}</span>}
              {a.hint && <span className="palette-hint">{a.hint}</span>}
            </button>
          ))}
        </div>
        <div className="palette-foot">↑↓ navigate · ↵ run · esc close</div>
      </div>
    </div>
  )
}

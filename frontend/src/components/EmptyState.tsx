import type { ComponentType, ReactNode } from 'react'
import { SparkMark } from './Logo'
import { IconCode, IconLearn, IconLife, IconStrategize, IconWrite } from './icons'

function greeting(): string {
  const h = new Date().getHours()
  if (h < 5) return 'Working late?'
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  if (h < 22) return 'Good evening'
  return 'Coffee and Claude time?'
}

const CHIPS: { Icon: ComponentType<{ size?: number }>; label: string; prompt: string }[] = [
  { Icon: IconCode, label: 'Code', prompt: 'Help me write code to ' },
  { Icon: IconLearn, label: 'Learn', prompt: 'Explain how ' },
  { Icon: IconStrategize, label: 'Strategize', prompt: 'Help me plan ' },
  { Icon: IconWrite, label: 'Write', prompt: 'Help me write ' },
  { Icon: IconLife, label: 'Life stuff', prompt: '' },
]

export function EmptyState({ onChip, children }: { onChip: (prompt: string) => void; children: ReactNode }) {
  return (
    <div className="empty-state">
      <div className="empty-inner">
        <div className="empty-hero">
          <SparkMark size={34} className="hero-spark" />
          <h1 className="empty-greeting">{greeting()}</h1>
        </div>

        {children}

        <div className="chips">
          {CHIPS.map((c) => (
            <button key={c.label} className="chip" onClick={() => onChip(c.prompt)}>
              <span className="chip-ico"><c.Icon size={15} /></span>
              {c.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

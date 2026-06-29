import type { ModelInfo } from '../types'

export function ModelPicker({
  models,
  value,
  onChange,
  disabled,
}: {
  models: ModelInfo[]
  value: string
  onChange: (id: string) => void
  disabled?: boolean
}) {
  return (
    <select
      className="model-picker"
      value={value}
      disabled={disabled}
      title="Model"
      onChange={(e) => onChange(e.target.value)}
    >
      {models.map((m) => (
        <option key={m.id || 'default'} value={m.id}>
          {m.label}
        </option>
      ))}
    </select>
  )
}

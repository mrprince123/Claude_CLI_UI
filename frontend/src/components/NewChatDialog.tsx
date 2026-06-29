import { useState } from 'react'
import type { Mode, ModelInfo } from '../types'
import { ModeToggle } from './ModeToggle'
import { ModelPicker } from './ModelPicker'
import { FolderBrowser } from './FolderBrowser'

export function NewChatDialog({
  models,
  defaultMode,
  defaultModel,
  onCancel,
  onCreate,
}: {
  models: ModelInfo[]
  defaultMode: Mode
  defaultModel: string
  onCancel: () => void
  onCreate: (cwd: string, mode: Mode, model: string) => void
}) {
  const [cwd, setCwd] = useState<string | null>(null)
  const [mode, setMode] = useState<Mode>(defaultMode)
  const [model, setModel] = useState<string>(defaultModel)

  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>Start a new chat</h2>
        <p className="modal-sub">Pick the project folder Claude should work in.</p>

        <FolderBrowser onPathChange={setCwd} />

        <div className="modal-row">
          <label>Model</label>
          <ModelPicker models={models} value={model} onChange={setModel} />
        </div>

        <div className="modal-row">
          <label>Approval mode</label>
          <ModeToggle mode={mode} onChange={setMode} />
        </div>

        <div className="modal-actions">
          <button className="ghost" onClick={onCancel}>Cancel</button>
          <button className="primary" disabled={!cwd} onClick={() => cwd && onCreate(cwd, mode, model)}>
            Start in this folder
          </button>
        </div>
      </div>
    </div>
  )
}

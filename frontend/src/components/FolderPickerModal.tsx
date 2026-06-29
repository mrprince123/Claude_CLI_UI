import { useState } from 'react'
import { FolderBrowser } from './FolderBrowser'

// Lightweight folder chooser for the empty-state composer's folder chip.
// Selecting a folder just hands the path back — it does not create a session.
export function FolderPickerModal({
  initialPath,
  onClose,
  onSelect,
}: {
  initialPath?: string
  onClose: () => void
  onSelect: (path: string) => void
}) {
  const [cwd, setCwd] = useState<string | null>(initialPath ?? null)

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>Choose project folder</h2>
        <p className="modal-sub">Claude will work in this folder for the new chat.</p>

        <FolderBrowser initialPath={initialPath} onPathChange={setCwd} />

        <div className="modal-actions">
          <button className="ghost" onClick={onClose}>Cancel</button>
          <button
            className="primary"
            disabled={!cwd}
            onClick={() => {
              if (cwd) {
                onSelect(cwd)
                onClose()
              }
            }}
          >
            Use this folder
          </button>
        </div>
      </div>
    </div>
  )
}

import { useEffect, useState } from 'react'
import { api, type FsListing } from '../api'

// Reusable directory browser. Reports the folder currently being viewed via
// onPathChange — the consumer treats that path as the "selected" folder.
export function FolderBrowser({
  initialPath,
  onPathChange,
}: {
  initialPath?: string
  onPathChange: (path: string) => void
}) {
  const [listing, setListing] = useState<FsListing | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = (path: string) => {
    api
      .browse(path)
      .then((l) => {
        setListing(l)
        setError(null)
        onPathChange(l.path)
      })
      .catch((e) => setError(String(e.message || e)))
  }

  // Load once on mount. onPathChange / initialPath intentionally excluded so a
  // parent re-render doesn't reset the user's navigation.
  useEffect(() => {
    load(initialPath ?? '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="picker">
      <div className="picker-path">
        <span className="picker-current" title={listing?.path}>{listing?.path ?? '…'}</span>
        <button className="ghost" disabled={!listing?.parent} onClick={() => listing?.parent && load(listing.parent)}>
          ↑ Up
        </button>
      </div>
      <div className="picker-list">
        {listing?.dirs.length === 0 && <div className="picker-empty">No subfolders</div>}
        {listing?.dirs.map((d) => (
          <button key={d.path} className="picker-dir" onClick={() => load(d.path)}>
            <span className="folder-ico">📁</span> {d.name}
          </button>
        ))}
      </div>
      {error && <div className="picker-error">{error}</div>}
    </div>
  )
}

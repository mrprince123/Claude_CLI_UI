import { useEffect, useRef, useState } from 'react'
import { api } from '../api'
import type { SearchResult } from '../types'

function basename(p: string): string {
  const parts = p.replace(/\/+$/, '').split('/')
  return parts[parts.length - 1] || p
}

export function SearchModal({
  onClose,
  onOpen,
}: {
  onClose: () => void
  onOpen: (sessionId: string) => void
}) {
  const [q, setQ] = useState('')
  const [results, setResults] = useState<SearchResult[]>([])
  const [loading, setLoading] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  useEffect(() => {
    const t = q.trim()
    if (t.length < 2) {
      setResults([])
      return
    }
    setLoading(true)
    const id = setTimeout(() => {
      api
        .search(t)
        .then(setResults)
        .catch(() => setResults([]))
        .finally(() => setLoading(false))
    }, 200)
    return () => clearTimeout(id)
  }, [q])

  return (
    <div className="palette-backdrop" onClick={onClose}>
      <div className="palette" onClick={(e) => e.stopPropagation()}>
        <input
          ref={inputRef}
          className="palette-input"
          placeholder="Search all conversations…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && onClose()}
        />
        <div className="palette-list">
          {loading && <div className="palette-empty">Searching…</div>}
          {!loading && q.trim().length >= 2 && results.length === 0 && <div className="palette-empty">No matches</div>}
          {results.map((r, i) => (
            <button
              key={`${r.session_id}-${i}`}
              className="search-item"
              onClick={() => {
                onClose()
                onOpen(r.session_id)
              }}
            >
              <div className="search-top">
                <span className="search-title">{r.title}</span>
                <span className="search-proj">{basename(r.cwd)}</span>
              </div>
              <div className="search-snippet">
                <span className={`search-role ${r.role}`}>{r.role === 'user' ? 'You' : 'Claude'}</span>
                {r.snippet}
              </div>
            </button>
          ))}
        </div>
        <div className="palette-foot">Searches your chats + imported CLI history · esc close</div>
      </div>
    </div>
  )
}

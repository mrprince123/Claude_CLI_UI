import { useState } from 'react'
import type { CliSession, DiscoveryItem, McpItem, McpStatus, SessionMeta } from '../types'

function basename(p: string): string {
  const parts = p.replace(/\/+$/, '').split('/')
  return parts[parts.length - 1] || p
}

// --- Chats ----------------------------------------------------------------

export function ChatsSection({
  sessions,
  activeId,
  onSelect,
  onNew,
  onDelete,
  onRename,
}: {
  sessions: SessionMeta[]
  activeId: string | null
  onSelect: (id: string) => void
  onNew: () => void
  onDelete: (id: string) => void
  onRename: (id: string, title: string) => void
}) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState('')

  const commit = () => {
    if (editingId) onRename(editingId, draft.trim() || 'New chat')
    setEditingId(null)
  }

  return (
    <>
      <button className="new-chat" onClick={onNew}>+ New chat</button>
      <div className="section-list">
        {sessions.length === 0 && <p className="empty-hint">No conversations yet.</p>}
        {sessions.map((s) => (
          <div
            key={s.id}
            className={`session-item ${s.id === activeId ? 'active' : ''}`}
            onClick={() => onSelect(s.id)}
          >
            <div className="session-text">
              {editingId === s.id ? (
                <input
                  className="rename-input"
                  autoFocus
                  value={draft}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => setDraft(e.target.value)}
                  onBlur={commit}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commit()
                    if (e.key === 'Escape') setEditingId(null)
                  }}
                />
              ) : (
                <div
                  className="session-title"
                  title="Double-click to rename"
                  onDoubleClick={(e) => {
                    e.stopPropagation()
                    setEditingId(s.id)
                    setDraft(s.title)
                  }}
                >
                  {s.title}
                </div>
              )}
              <div className="session-cwd" title={s.cwd}>{basename(s.cwd)}</div>
            </div>
            <button
              className="session-del"
              title="Delete"
              onClick={(e) => {
                e.stopPropagation()
                onDelete(s.id)
              }}
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </>
  )
}

// --- Skills ---------------------------------------------------------------

export function SkillsSection({
  skills,
  onUse,
  disabled,
}: {
  skills: DiscoveryItem[]
  onUse: (item: DiscoveryItem) => void
  disabled?: boolean
}) {
  const [q, setQ] = useState('')
  const list = skills.filter(
    (s) => s.name.toLowerCase().includes(q.toLowerCase()) || s.description.toLowerCase().includes(q.toLowerCase()),
  )
  return (
    <>
      <input className="section-search" placeholder={`Search ${skills.length} skills…`} value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="section-list">
        {list.map((s) => (
          <div key={`${s.source}/${s.name}`} className="item-card">
            <div className="item-top">
              <span className="item-name">{s.name}</span>
              <button className="mini-btn" disabled={disabled} title="Ask Claude to use this skill" onClick={() => onUse(s)}>Use</button>
            </div>
            <div className="item-desc">{s.description}</div>
            <div className="item-source">{s.source}</div>
          </div>
        ))}
      </div>
    </>
  )
}

// --- MCPs -----------------------------------------------------------------

export function McpsSection({
  mcps,
  status,
  onToggle,
  onRefresh,
  disabled,
}: {
  mcps: McpItem[]
  status: Record<string, McpStatus>
  onToggle: (name: string, enabled: boolean) => void
  onRefresh: () => void
  disabled?: boolean
}) {
  return (
    <>
      <button className="new-chat" onClick={onRefresh} disabled={disabled}>↻ Refresh status</button>
      <div className="section-list">
        {mcps.length === 0 && <p className="empty-hint">No MCP servers configured.</p>}
        {mcps.map((m) => {
          const st = status[m.name]
          const connected = st?.status === 'connected'
          const enabled = st ? st.status !== 'disabled' : true
          return (
            <div key={`${m.source}/${m.name}`} className="item-card">
              <div className="item-top">
                <span className={`mcp-dot ${st?.status || 'unknown'}`} />
                <span className="item-name">{m.name}</span>
                <button
                  className="mini-btn"
                  disabled={disabled}
                  onClick={() => onToggle(m.name, !enabled)}
                >
                  {enabled ? 'Disable' : 'Enable'}
                </button>
              </div>
              <div className="item-source">
                {m.source}
                {st && ` · ${st.status}${connected ? ` · ${st.tools} tools` : ''}`}
              </div>
              {st?.error && <div className="item-err">{st.error}</div>}
            </div>
          )
        })}
      </div>
    </>
  )
}

// --- CLI History ----------------------------------------------------------

function relTime(mtimeSec: number): string {
  const diff = Date.now() / 1000 - mtimeSec
  if (diff < 60) return 'just now'
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
  if (diff < 86400 * 30) return `${Math.floor(diff / 86400)}d ago`
  return `${Math.floor(diff / (86400 * 30))}mo ago`
}

export function HistorySection({
  sessions,
  loading,
  busy,
  onOpen,
}: {
  sessions: CliSession[]
  loading: boolean
  busy: boolean
  onOpen: (sessionId: string) => void
}) {
  const [q, setQ] = useState('')
  const t = q.trim().toLowerCase()
  const filtered = sessions.filter(
    (s) => !t || s.preview.toLowerCase().includes(t) || s.cwd.toLowerCase().includes(t),
  )
  const groups = new Map<string, CliSession[]>()
  for (const s of filtered) {
    const arr = groups.get(s.cwd) || []
    arr.push(s)
    groups.set(s.cwd, arr)
  }

  return (
    <>
      <input
        className="section-search"
        placeholder={`Search ${sessions.length} CLI sessions…`}
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      {loading && <p className="empty-hint">Loading your CLI history…</p>}
      {!loading && sessions.length === 0 && <p className="empty-hint">No CLI sessions found.</p>}
      <div className="section-list">
        {[...groups.entries()].map(([cwd, items]) => (
          <div key={cwd} className="history-group">
            <div className="history-proj" title={cwd}>
              {basename(cwd)} <span className="history-count">{items.length}</span>
            </div>
            {items.map((s) => (
              <div key={s.session_id} className="item-card">
                <div className="item-top">
                  <span className="item-name">{s.preview || '(no preview)'}</span>
                  <button className="mini-btn primary-mini" disabled={busy} onClick={() => onOpen(s.session_id)}>
                    Open
                  </button>
                </div>
                <div className="item-source">{s.messages} msgs · {relTime(s.mtime)}</div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </>
  )
}

// --- Commands -------------------------------------------------------------

export function CommandsSection({
  commands,
  onRun,
  onInsert,
  disabled,
}: {
  commands: DiscoveryItem[]
  onRun: (name: string) => void
  onInsert: (name: string) => void
  disabled?: boolean
}) {
  const [q, setQ] = useState('')
  const list = commands.filter(
    (c) => c.name.toLowerCase().includes(q.toLowerCase()) || c.description.toLowerCase().includes(q.toLowerCase()),
  )
  return (
    <>
      <input className="section-search" placeholder={`Search ${commands.length} commands…`} value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="section-list">
        {list.map((c) => (
          <div key={`${c.source}/${c.name}`} className="item-card">
            <div className="item-top">
              <span className="item-name">/{c.name}</span>
              <div className="item-btns">
                <button className="mini-btn" title="Insert into input" disabled={disabled} onClick={() => onInsert(c.name)}>Insert</button>
                <button className="mini-btn primary-mini" title="Run now" disabled={disabled} onClick={() => onRun(c.name)}>Run</button>
              </div>
            </div>
            <div className="item-desc">{c.description}</div>
            <div className="item-source">{c.source}</div>
          </div>
        ))}
      </div>
    </>
  )
}

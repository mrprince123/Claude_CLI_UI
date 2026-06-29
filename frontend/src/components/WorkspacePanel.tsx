import { useState } from 'react'
import type { ContextUsage, Message, Part } from '../types'

type ToolPart = Extract<Part, { type: 'tool_use' }>
export type WorkspaceTab = 'logs' | 'context'

function toolSummary(p: ToolPart): string {
  const input = p.input || {}
  const s = (k: string) => (typeof input[k] === 'string' ? (input[k] as string) : '')
  return s('command') || s('file_path') || s('path') || s('pattern') || s('url') || s('query') || ''
}

function collectTools(messages: Message[]): ToolPart[] {
  const out: ToolPart[] = []
  for (const m of messages) for (const p of m.parts) if (p.type === 'tool_use') out.push(p)
  return out
}

function fmt(n?: number): string {
  if (n == null) return '–'
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`
  return String(n)
}

function ToolLogRow({ p }: { p: ToolPart }) {
  const [open, setOpen] = useState(false)
  const status = p.approval?.pending ? 'pending' : p.status || 'running'
  return (
    <div className={`log-row ${status}`}>
      <button className="log-head" onClick={() => setOpen((o) => !o)}>
        <span className={`tool-dot ${status}`} />
        <span className="log-name">{p.name}</span>
        <span className="log-summary">{toolSummary(p)}</span>
      </button>
      {open && (
        <div className="log-body">
          <pre>{JSON.stringify(p.input, null, 2)}</pre>
          {p.result != null && <pre className={p.isError ? 'err' : ''}>{p.result}</pre>}
        </div>
      )}
    </div>
  )
}

export function WorkspacePanel({
  tab,
  onTab,
  onClose,
  messages,
  context,
  onRefreshContext,
  onCompact,
  onClear,
}: {
  tab: WorkspaceTab
  onTab: (t: WorkspaceTab) => void
  onClose: () => void
  messages: Message[]
  context: ContextUsage | null
  onRefreshContext: () => void
  onCompact: () => void
  onClear: () => void
}) {
  const tools = collectTools(messages)

  return (
    <aside className="workspace">
      <div className="workspace-head">
        <div className="workspace-tabs">
          <button className={tab === 'logs' ? 'active' : ''} onClick={() => onTab('logs')}>
            Tool Logs {tools.length > 0 && <span className="count">{tools.length}</span>}
          </button>
          <button className={tab === 'context' ? 'active' : ''} onClick={() => onTab('context')}>
            Context
          </button>
        </div>
        <button className="icon-btn" title="Close panel" onClick={onClose}>✕</button>
      </div>

      <div className="workspace-body">
        {tab === 'logs' && (
          <div className="logs">
            {tools.length === 0 && <p className="empty-hint">No tool calls yet.</p>}
            {tools.map((p, i) => (
              <ToolLogRow key={`${p.id}-${i}`} p={p} />
            ))}
          </div>
        )}

        {tab === 'context' && (
          <div className="ctx">
            <div className="ctx-actions">
              <button className="ghost" onClick={onRefreshContext}>↻ Refresh</button>
              <button className="ghost" onClick={onCompact} title="Send /compact">Compact</button>
              <button className="ghost" onClick={onClear} title="Start a fresh chat">Clear</button>
            </div>
            {!context && <p className="empty-hint">Click Refresh to load context usage.</p>}
            {context?.error && <p className="picker-error">{context.error}</p>}
            {context && !context.error && (
              <>
                <div className="ctx-summary">
                  <span>{fmt(context.totalTokens)} / {fmt(context.maxTokens)} tokens</span>
                  <span className="ctx-pct">{Math.round(context.percentage ?? 0)}%</span>
                </div>
                <div className="ctx-bar">
                  <div className="ctx-fill" style={{ width: `${Math.min(100, context.percentage ?? 0)}%` }} />
                </div>
                {context.model && <div className="ctx-model">{context.model}</div>}
                <div className="ctx-cats">
                  {(context.categories || []).filter((c) => c.tokens > 0).map((c) => (
                    <div key={c.name} className="ctx-cat">
                      <span className="ctx-swatch" style={{ background: c.color || 'var(--accent)' }} />
                      <span className="ctx-cat-name">{c.name}</span>
                      <span className="ctx-cat-tok">{fmt(c.tokens)}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </aside>
  )
}

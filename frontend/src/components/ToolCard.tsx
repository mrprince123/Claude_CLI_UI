import { useState } from 'react'
import type { Part } from '../types'
import { DiffView, isDiffTool } from './DiffView'

type ToolPart = Extract<Part, { type: 'tool_use' }>

// Pull the most human-relevant field out of a tool's input for the summary line.
function summarize(name: string, input: Record<string, unknown>): string {
  const s = (k: string) => (typeof input[k] === 'string' ? (input[k] as string) : '')
  if (name === 'Bash') return s('command')
  if (name === 'Read' || name === 'Edit' || name === 'Write' || name === 'NotebookEdit')
    return s('file_path') || s('path')
  if (name === 'Glob' || name === 'Grep') return s('pattern')
  if (name === 'WebFetch' || name === 'WebSearch') return s('url') || s('query')
  const first = Object.values(input)[0]
  return typeof first === 'string' ? first : ''
}

export function ToolCard({
  part,
  onApprove,
  onDeny,
}: {
  part: ToolPart
  onApprove: () => void
  onDeny: () => void
}) {
  const [open, setOpen] = useState(false)
  const summary = summarize(part.name, part.input)
  const pending = part.approval?.pending
  const status = pending
    ? 'pending'
    : part.status === 'error' || part.isError
      ? 'error'
      : part.status === 'done'
        ? 'done'
        : 'running'

  return (
    <div className={`tool-card ${status}`}>
      <button className="tool-head" onClick={() => setOpen((o) => !o)}>
        <span className={`tool-dot ${status}`} />
        <span className="tool-name">{part.name}</span>
        {summary && <code className="tool-summary">{summary}</code>}
        <span className="tool-caret">{open ? '▾' : '▸'}</span>
      </button>

      {open && (
        <div className="tool-body">
          {isDiffTool(part.name) ? (
            <DiffView name={part.name} input={part.input} />
          ) : (
            <pre className="tool-input">{JSON.stringify(part.input, null, 2)}</pre>
          )}
          {part.result != null && (
            <pre className={`tool-result ${part.isError ? 'err' : ''}`}>{part.result}</pre>
          )}
        </div>
      )}

      {pending && (
        <div className="approval-bar">
          <span className="approval-q">Allow this {part.name} call?</span>
          <button className="deny" onClick={onDeny}>Deny</button>
          <button className="approve" onClick={onApprove}>Approve</button>
        </div>
      )}

      {part.approval && !pending && part.approval.approved === false && (
        <div className="approval-note denied">Denied</div>
      )}
    </div>
  )
}

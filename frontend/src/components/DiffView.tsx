// Renders a red/green diff for file-editing tool calls (Edit/Write/MultiEdit/…).

const DIFF_TOOLS = ['Edit', 'Write', 'MultiEdit', 'NotebookEdit', 'Update']

export function isDiffTool(name: string): boolean {
  return DIFF_TOOLS.includes(name)
}

function lines(s: unknown): string[] {
  const str = typeof s === 'string' ? s : ''
  if (!str) return []
  return str.split('\n')
}

function DiffBlock({ path, removed, added }: { path?: string; removed: string[]; added: string[] }) {
  return (
    <div className="diff">
      {path && <div className="diff-path">{path}</div>}
      <pre className="diff-body">
        {removed.map((l, i) => (
          <div key={`r${i}`} className="diff-line del">
            <span className="diff-gutter">-</span>{l || ' '}
          </div>
        ))}
        {added.map((l, i) => (
          <div key={`a${i}`} className="diff-line add">
            <span className="diff-gutter">+</span>{l || ' '}
          </div>
        ))}
      </pre>
    </div>
  )
}

export function DiffView({ name, input }: { name: string; input: Record<string, unknown> }) {
  const path = (input.file_path || input.notebook_path || input.path) as string | undefined

  if (name === 'Write' || name === 'NotebookEdit' || name === 'Update') {
    const content = input.content ?? input.new_source ?? input.new_string
    return <DiffBlock path={path} removed={[]} added={lines(content)} />
  }

  if (name === 'MultiEdit' && Array.isArray(input.edits)) {
    return (
      <>
        {(input.edits as Array<Record<string, unknown>>).map((e, i) => (
          <DiffBlock key={i} path={i === 0 ? path : undefined} removed={lines(e.old_string)} added={lines(e.new_string)} />
        ))}
      </>
    )
  }

  // Edit
  return <DiffBlock path={path} removed={lines(input.old_string)} added={lines(input.new_string)} />
}

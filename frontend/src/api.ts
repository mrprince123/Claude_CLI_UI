// Thin REST client for the FastAPI backend.
import type { Attachment, CliSession, DiscoveryItem, McpItem, Message, Mode, ModelInfo, SearchResult, SessionMeta } from './types'

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const detail = await res.text().catch(() => res.statusText)
    throw new Error(detail || `Request failed: ${res.status}`)
  }
  return res.json() as Promise<T>
}

export interface FsListing {
  path: string
  parent: string | null
  dirs: { name: string; path: string }[]
}

export const api = {
  listModels: () => fetch('/api/models').then(json<ModelInfo[]>),

  listSessions: () => fetch('/api/sessions').then(json<SessionMeta[]>),

  createSession: (cwd: string, mode: Mode, model: string) =>
    fetch('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cwd, mode, model }),
    }).then(json<SessionMeta>),

  getSession: (id: string) =>
    fetch(`/api/sessions/${id}`).then(json<SessionMeta & { messages: { role: 'user' | 'assistant'; content: unknown }[] }>),

  patchSession: (id: string, fields: { title?: string; mode?: Mode; model?: string }) =>
    fetch(`/api/sessions/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fields),
    }).then(json<SessionMeta>),

  deleteSession: (id: string) =>
    fetch(`/api/sessions/${id}`, { method: 'DELETE' }).then(json<{ ok: boolean }>),

  browse: (path: string) =>
    fetch(`/api/fs?path=${encodeURIComponent(path)}`).then(json<FsListing>),

  search: (q: string) => fetch(`/api/search?q=${encodeURIComponent(q)}`).then(json<SearchResult[]>),

  listCliSessions: () => fetch('/api/cli-sessions').then(json<CliSession[]>),
  openCliSession: (id: string) =>
    fetch(`/api/cli-sessions/${id}/open`, { method: 'POST' }).then(json<SessionMeta>),

  listSkills: () => fetch('/api/skills').then(json<DiscoveryItem[]>),
  listCommands: () => fetch('/api/commands').then(json<DiscoveryItem[]>),
  listMcps: () => fetch('/api/mcps').then(json<McpItem[]>),

  upload: (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return fetch('/api/upload', { method: 'POST', body: form }).then(json<Attachment>)
  },
}

// Rebuild rendered messages from the persisted transcript.
export function hydrateMessages(
  rows: { role: 'user' | 'assistant'; content: unknown }[],
): Message[] {
  return rows.map((row, i) => ({
    id: `h${i}`,
    role: row.role,
    parts: (Array.isArray(row.content) ? row.content : []) as Message['parts'],
  }))
}

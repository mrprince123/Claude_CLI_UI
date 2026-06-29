// Shared types between the UI components and the socket/API layer.

export type Mode = 'ask' | 'smart' | 'yolo'
export type Theme =
  | 'sniper'
  | 'midnight'
  | 'ocean'
  | 'forest'
  | 'nord'
  | 'slate'
  | 'dracula'
  | 'rose'
  | 'crimson'
  | 'light'
  | 'sand'
  | 'custom'

// One editable color slot of a custom theme.
export type ThemeTokenKey =
  | 'bg' | 'bg2' | 'panel' | 'panel2' | 'border' | 'userBubble'
  | 'text' | 'textDim' | 'textFaint'
  | 'accent' | 'accent2'
  | 'ok' | 'warn' | 'err'

// A user-built theme — a base light/dark mode plus a value for every token.
export interface CustomTheme {
  base: 'dark' | 'light'
  colors: Record<ThemeTokenKey, string>
}

export interface SessionMeta {
  id: string
  title: string
  cwd: string
  mode: Mode
  model: string
  sdk_session_id: string | null
  cost_usd: number
  tokens: number
  created_at: number
  updated_at: number
}

export interface Usage {
  cost: number
  input: number
  output: number
  total: number
}

export interface ModelInfo {
  id: string
  label: string
}

// Global client-side preferences (persisted in localStorage).
export interface Settings {
  theme: Theme
  defaultMode: Mode
  defaultModel: string
  /** Last folder a chat was started in — pre-fills the empty-state folder chip. */
  lastCwd: string
  /** The user-built palette, active when theme === 'custom'. */
  customTheme?: CustomTheme
}

export interface Attachment {
  name: string
  path: string
  url: string
  size: number
  is_image: boolean
}

export interface DiscoveryItem {
  name: string
  description: string
  source: string
  path: string
}

export interface McpItem {
  name: string
  source: string
}

export interface CliSession {
  session_id: string
  cwd: string
  project: string
  preview: string
  mtime: number
  messages: number
}

export interface SearchResult {
  session_id: string
  title: string
  cwd: string
  role: string
  snippet: string
  ts: number
}

export interface McpStatus {
  name: string
  status: string
  tools: number
  error?: string | null
}

export interface ContextUsage {
  totalTokens?: number
  maxTokens?: number
  percentage?: number
  model?: string
  isAutoCompactEnabled?: boolean
  categories?: { name: string; tokens: number; color: string }[]
  error?: string
}

// One renderable part of a message. The backend persists and streams the same
// shapes, so live and replayed messages render identically.
export type Part =
  | { type: 'text'; text: string }
  | { type: 'attachment'; name: string; url: string; path: string; is_image: boolean }
  | { type: 'thinking'; text: string }
  | {
      type: 'tool_use'
      id: string
      name: string
      input: Record<string, unknown>
      result?: string
      isError?: boolean
      status?: 'running' | 'done' | 'error'
      approval?: { requestId?: string; pending: boolean; approved?: boolean }
    }
  | { type: 'tool_result'; tool_use_id: string; content: string; is_error: boolean }

export interface Message {
  id: string
  role: 'user' | 'assistant'
  parts: Part[]
}

// Events received over the websocket.
export type ServerEvent =
  | { type: 'ready'; mode: Mode; cwd: string }
  | { type: 'turn_start' }
  | { type: 'text'; text: string }
  | { type: 'text_delta'; text: string }
  | { type: 'thinking'; text: string }
  | { type: 'thinking_delta'; text: string }
  | { type: 'tool_use'; id: string; name: string; input: Record<string, unknown> }
  | { type: 'tool_input'; id: string; input: Record<string, unknown> }
  | { type: 'tool_result'; tool_use_id: string; content: string; is_error: boolean }
  | {
      type: 'permission_request'
      request_id: string
      tool_use_id: string | null
      tool_name: string
      input: Record<string, unknown>
      title: string | null
    }
  | { type: 'permission_resolved'; request_id: string; tool_use_id: string | null; approved: boolean }
  | { type: 'context'; usage: ContextUsage }
  | { type: 'mcp_status'; servers: McpStatus[] }
  | { type: 'done'; is_error: boolean; result: string | null; usage?: Usage }
  | { type: 'error'; message: string }

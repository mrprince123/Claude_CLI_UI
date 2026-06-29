# Claude Code Web UI — Design Spec

**Date:** 2026-06-25
**Status:** Approved (build streamlined per user request)

## Goal
A polished, claude.ai-style **browser UI** that drives the user's existing **Claude Code CLI** agent (tools, file edits, everything) instead of the terminal. Local, single-user.

## Stack
- **Backend:** Python **FastAPI**, wrapping the official **Python Claude Agent SDK** (`claude_agent_sdk`).
- **Frontend:** **React + TypeScript** (Vite), plain CSS, `react-markdown` for assistant output.
- **Transport:** one **WebSocket** per active session (bidirectional — required for tool approval pause/resume).
- **Storage:** **SQLite** (session metadata + transcripts).
- **Auth:** reuses existing Claude Code CLI auth automatically. No login screen, no separate API key.

## Must-have features (v1)
1. Streaming chat (assistant text + tool-call cards stream live).
2. Pick the working directory (server-folder browser) when starting a chat.
3. Tool approval UI with a per-session mode toggle: **Ask / Smart / YOLO**.
4. Session history sidebar (list, open, resume, delete).
5. claude.ai-like look & feel.

## Backend components
- `config.py` — paths, DB location, constants.
- `store.py` — SQLite access: `sessions(id, title, cwd, mode, sdk_session_id, created_at, updated_at)`, `messages(id, session_id, role, content_json, ts)`.
- `permission_gate.py` — builds a **PreToolUse hook** for a session's mode. Read-only tools list. When it must ask, emits `permission_request` over the WS and awaits an `asyncio.Future` resolved by the browser's `permission_response`. (A PreToolUse hook is used instead of the SDK's `can_use_tool` callback: the callback only fires when the CLI decides a tool needs a prompt — and is skipped entirely in permission-bypassed environments — whereas the hook fires for every tool in every mode. Verified during implementation.)
- `session_manager.py` — owns live `ClaudeSDKClient` instances keyed by our session id; creates/resumes them with the right `cwd`, mode, and permission callback; tears them down.
- `agent_runner.py` — runs a turn: send user text to the SDK client, iterate streamed messages, translate SDK message/block types into WS events, persist them.
- `ws.py` — `WS /ws/{session_id}` endpoint: receive `user_message` / `permission_response`; send `assistant_delta`, `tool_use`, `tool_result`, `permission_request`, `done`, `error`.
- `routes.py` — REST: `GET/POST/DELETE /api/sessions`, `GET /api/sessions/{id}/messages`, `GET /api/fs?path=` (folder browser), `GET /api/health`.
- `main.py` — FastAPI app, mounts routes + WS, serves built frontend in prod.

## Frontend components
- `App` — layout shell (sidebar + main).
- `Sidebar` — session list, "New chat".
- `NewChatDialog` — working-directory picker (browses `/api/fs`).
- `ChatView` — message list; renders user bubbles, assistant markdown, `ToolCard`s.
- `ToolCard` — shows a tool call (command / file + diff-ish input) and its result; in Ask/Smart it shows inline **Approve / Deny** when pending.
- `Composer` — textarea + send (Enter to send, Shift+Enter newline).
- `ModeToggle` — Ask / Smart / YOLO segmented control (per session).
- `useSocket` — WebSocket hook: connect, send, dispatch incoming events, auto-reconnect.

## Permission modes
- **Ask** → every tool prompts.
- **Smart** → read-only tools (Read, Glob, Grep, NotebookRead, WebSearch, WebFetch, TodoWrite, etc.) auto-allow; everything else (Edit, Write, Bash, …) prompts.
- **YOLO** → allow all.

Implemented purely in `permission_gate` via the SDK's `can_use_tool` callback (so the SDK still executes tools; we only gate them).

## A turn, end to end
1. Browser sends `user_message` over WS.
2. `agent_runner` feeds it to the session's `ClaudeSDKClient`.
3. SDK streams assistant blocks + tool uses → translated to `assistant_delta` / `tool_use` events.
4. A gated tool hits `permission_gate` → `permission_request` event → browser shows Approve/Deny → `permission_response` resolves the future → SDK proceeds or receives a denial.
5. Tool result → `tool_result` event.
6. Turn ends (ResultMessage) → `done` event; transcript persisted.

## Session resume
Persist the SDK's `session_id`. To reopen, recreate the client with `resume=<sdk_session_id>` + stored `cwd`; re-hydrate the visible transcript from SQLite.

## Errors
SDK/process errors → `error` event → toast; session survives. WS disconnect → frontend auto-reconnect. Pending approvals auto-deny after a timeout.

## Testing
- pytest: `permission_gate` mode→decision mapping; `store` CRUD; `agent_runner` event translation against a mocked SDK client.
- frontend: component tests for `ToolCard` (approve/deny) + message rendering; light Playwright e2e against a mocked backend.

## Out of scope (v1)
Multi-user/auth, remote deploy, mobile, MCP-management UI, billing/usage. (A simple model dropdown is included.)

## Run
- Dev: backend `uvicorn` + Vite dev server (proxy `/api` + `/ws` to backend).
- One `run.sh` / README command to start both.

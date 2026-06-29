# 🎯 Sniper Code

A clean, claude.ai-style **browser UI** for your local **Claude Code** agent — chat, file edits, shell, and all of its tools, without the terminal.

It wraps the official **Python Claude Agent SDK**, so it reuses your existing Claude Code login. **No API key needed.**

![Sniper Code](docs/screenshots/wider-chat.png)

---

## 🚀 Run it

```bash
cd ~/Music/claude-ai
./run.sh
```

Then open **http://127.0.0.1:8810**

The first run sets up the Python venv and builds the frontend; later runs start instantly. Override the port with `PORT=9000 ./run.sh`.

**Dev mode** (hot reload): `./dev.sh`, then open **http://127.0.0.1:5173**.

> Requirements: the `claude` CLI installed & logged in, plus Python 3.10+ and Node 18+.

---

## ✨ Features

- **claude.ai-style interface** — a fresh start screen with a time-aware greeting and an **inline composer**: just type and send, and your chat is created in the chosen folder on the spot. Right-aligned message bubbles, serif assistant replies, and starter chips.
- **Streaming chat** — responses stream token-by-token, with live tool-call cards and results.
- **Pick any project folder** right from the composer's folder chip (remembers your last one).
- **Approval modes** (live toggle): **Ask** / **Smart** / **Bypass**.
- **11 themes + a custom theme builder** — Sniper, Midnight, Ocean, Forest, Nord, Slate, Dracula, Rosé, Crimson, Light, Sand — or **build your own** with a per-color editor (every surface, text, accent & status color), applied live (Settings → Theme, or tap 🎨).
- **Custom branding** — a bespoke "Precision Spark" logo, matching line-icon set, and a gradient app-icon favicon.
- **Model picker** — Opus / Sonnet / Haiku / 1M-context, switch per chat right in the composer.
- **Skills · MCPs · Commands** — browse & manage from the sidebar.
- **CLI History** — open and **resume** any of your past terminal sessions.
- **Command palette** (`Ctrl/⌘+K`), global search (`Ctrl/⌘+Shift+F`).
- **Syntax highlighting**, **file-edit diffs**, **file/image upload**, **export to Markdown**.
- **Usage & cost** per session, **Stop**/**Regenerate**, **copy** buttons.

---

## 📸 Screenshots

**Pick a theme** (11 built in + a custom per-color builder, applied live)

![Themes](docs/screenshots/theme-picker.png)

**Resume your CLI sessions**

![CLI History](docs/screenshots/cli-history.png)

**Command palette** (`Ctrl+K`)

![Command palette](docs/screenshots/palette.png)

**Tool approval gate**

![Approval](docs/screenshots/approval-gate.png)

**File-edit diffs**

![Diff view](docs/screenshots/diff-view.png)

---

## 🧩 How it works

```
React (Vite) ──WebSocket──► FastAPI ──► claude_agent_sdk ──► claude CLI (your agent)
     ▲                        │
     └──── REST /api ─────────┘   SQLite stores sessions + transcripts
```

- `backend/app/` — `ws.py`, `session_manager.py`, `agent_runner.py` (streaming), `permission_gate.py` (PreToolUse approval hook), `discovery.py` (skills/commands/MCPs), `cli_sessions.py` (read CLI history), `store.py`, `routes.py`.
- `frontend/src/` — `App.tsx` + components (sidebar, empty-state start screen, chat, composer, tool cards, palette, workspace panel, custom-theme editor, `Logo`/`icons`) + `themes.ts` (presets + custom-palette helpers).

## ⚙️ Configuration (env vars)

| Var | Default | Meaning |
|-----|---------|---------|
| `PORT` | `8810` | Server port |
| `CLAUDE_UI_DEFAULT_CWD` | your home dir | Starting folder in the picker |
| `CLAUDE_UI_MODEL` | CLI default | Force a model |
| `CLAUDE_UI_APPROVAL_TIMEOUT` | `300` | Seconds before a pending approval auto-denies |
| `CLAUDE_UI_DATA_DIR` | `backend/data` | Where the SQLite DB + uploads live |


Note: 

will add some more commands here which will be very useful to run the claude cli
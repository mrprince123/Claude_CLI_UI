"""App-wide configuration and constants."""
from __future__ import annotations

import os
from pathlib import Path

# Where to store the SQLite DB. Lives next to the backend package by default.
BACKEND_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = Path(os.environ.get("CLAUDE_UI_DATA_DIR", BACKEND_DIR / "data"))
DATA_DIR.mkdir(parents=True, exist_ok=True)
DB_PATH = DATA_DIR / "claude_ui.db"

# Uploaded files are stored here; Claude reads them by absolute path.
UPLOAD_DIR = DATA_DIR / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".svg"}

# Default working directory offered in the folder picker.
DEFAULT_CWD = os.environ.get("CLAUDE_UI_DEFAULT_CWD", str(Path.home()))

# Permission modes exposed in the UI.
MODE_ASK = "ask"
MODE_SMART = "smart"
MODE_YOLO = "yolo"
MODES = (MODE_ASK, MODE_SMART, MODE_YOLO)
DEFAULT_MODE = MODE_SMART

# Tools considered read-only / side-effect-free. In "smart" mode these run
# without asking; everything else prompts for approval.
READ_ONLY_TOOLS = {
    "Read",
    "Glob",
    "Grep",
    "NotebookRead",
    "WebSearch",
    "WebFetch",
    "TodoWrite",
    "Task",
    "ListMcpResources",
    "ReadMcpResource",
}

# Seconds to wait for a browser approval before auto-denying a tool call.
APPROVAL_TIMEOUT_SECONDS = float(os.environ.get("CLAUDE_UI_APPROVAL_TIMEOUT", "300"))

# Default model (None = let Claude Code pick its configured default).
DEFAULT_MODEL = os.environ.get("CLAUDE_UI_MODEL") or None

# Models offered in the picker. An empty id means "use the CLI's configured
# default". Aliases (opus/sonnet/haiku, with optional [1m]) are resolved by the CLI.
MODELS = [
    {"id": "", "label": "Default (CLI setting)"},
    {"id": "opus", "label": "Opus 4.8"},
    {"id": "opus[1m]", "label": "Opus 4.8 · 1M context"},
    {"id": "sonnet", "label": "Sonnet 4.6"},
    {"id": "sonnet[1m]", "label": "Sonnet 4.6 · 1M context"},
    {"id": "haiku", "label": "Haiku 4.5"},
    {"id": "claude-fable-5", "label": "Fable 5"},
]

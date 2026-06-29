#!/usr/bin/env bash
# Dev mode with hot reload: FastAPI (--reload) on :8810 + Vite dev server on :5173.
# Open http://127.0.0.1:5173  (Vite proxies /api and /ws to the backend).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PORT="${PORT:-8810}"

cleanup() { kill 0 2>/dev/null || true; }
trap cleanup EXIT

( cd "$ROOT/backend" && venv/bin/python -m uvicorn app.main:app --reload --host 127.0.0.1 --port "$PORT" ) &
npm run dev --prefix "$ROOT/frontend"

#!/usr/bin/env bash
# Launch the Claude Code UI (production-style: backend serves the built frontend).
# Usage:  ./run.sh            # builds frontend if needed, serves on :8810
#         PORT=9000 ./run.sh  # custom port
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PORT="${PORT:-8810}"
HOST="${HOST:-127.0.0.1}"   # set HOST=0.0.0.0 to expose on your LAN IP

# 1. Ensure the Python venv exists (this machine lacks ensurepip, so bootstrap pip).
if [ ! -x "$ROOT/backend/venv/bin/python" ]; then
  echo "Creating backend venv..."
  python3 -m venv --without-pip "$ROOT/backend/venv"
  curl -sS https://bootstrap.pypa.io/get-pip.py -o /tmp/get-pip.py
  "$ROOT/backend/venv/bin/python" /tmp/get-pip.py -q
  "$ROOT/backend/venv/bin/pip" install -q -r "$ROOT/backend/requirements.txt"
fi

# 2. Build the frontend if it hasn't been built yet.
if [ ! -d "$ROOT/frontend/dist" ]; then
  echo "Building frontend..."
  npm install --prefix "$ROOT/frontend"
  npm run build --prefix "$ROOT/frontend"
fi

# 3. Serve. The backend mounts ../frontend/dist, so the whole app is on one port.
if [ "$HOST" = "0.0.0.0" ]; then
  LAN_IP="$(hostname -I 2>/dev/null | awk '{print $1}')"
  echo "Claude Code UI → http://${LAN_IP:-<your-ip>}:$PORT  (reachable on your LAN)"
else
  echo "Claude Code UI → http://$HOST:$PORT"
fi
cd "$ROOT/backend"
exec venv/bin/python -m uvicorn app.main:app --host "$HOST" --port "$PORT"

"""SQLite persistence for sessions and message transcripts.

Async access via aiosqlite. One small module, single responsibility: read/write
session metadata and message rows. No knowledge of the SDK or websockets.
"""
from __future__ import annotations

import json
import time
from typing import Any, Optional

import aiosqlite

from . import config

_SCHEMA = """
CREATE TABLE IF NOT EXISTS sessions (
    id              TEXT PRIMARY KEY,
    title           TEXT NOT NULL,
    cwd             TEXT NOT NULL,
    mode            TEXT NOT NULL,
    model           TEXT NOT NULL DEFAULT '',
    sdk_session_id  TEXT,
    cost_usd        REAL NOT NULL DEFAULT 0,
    tokens          INTEGER NOT NULL DEFAULT 0,
    created_at      REAL NOT NULL,
    updated_at      REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS messages (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id  TEXT NOT NULL,
    role        TEXT NOT NULL,
    content     TEXT NOT NULL,
    ts          REAL NOT NULL,
    FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_messages_session ON messages(session_id, id);
"""


async def init_db() -> None:
    async with aiosqlite.connect(config.DB_PATH) as db:
        await db.executescript(_SCHEMA)
        # Migrate older DBs that predate the `model` column.
        cur = await db.execute("PRAGMA table_info(sessions)")
        cols = {row[1] for row in await cur.fetchall()}
        if "model" not in cols:
            await db.execute("ALTER TABLE sessions ADD COLUMN model TEXT NOT NULL DEFAULT ''")
        if "cost_usd" not in cols:
            await db.execute("ALTER TABLE sessions ADD COLUMN cost_usd REAL NOT NULL DEFAULT 0")
        if "tokens" not in cols:
            await db.execute("ALTER TABLE sessions ADD COLUMN tokens INTEGER NOT NULL DEFAULT 0")
        await db.commit()


async def _connect() -> aiosqlite.Connection:
    db = await aiosqlite.connect(config.DB_PATH)
    db.row_factory = aiosqlite.Row
    await db.execute("PRAGMA foreign_keys = ON")
    return db


# --- sessions -------------------------------------------------------------

async def create_session(session_id: str, title: str, cwd: str, mode: str, model: str = "") -> dict:
    now = time.time()
    db = await _connect()
    try:
        await db.execute(
            "INSERT INTO sessions (id, title, cwd, mode, model, sdk_session_id, created_at, updated_at)"
            " VALUES (?, ?, ?, ?, ?, NULL, ?, ?)",
            (session_id, title, cwd, mode, model, now, now),
        )
        await db.commit()
    finally:
        await db.close()
    return await get_session(session_id)


async def list_sessions() -> list[dict]:
    db = await _connect()
    try:
        cur = await db.execute(
            "SELECT * FROM sessions ORDER BY updated_at DESC"
        )
        rows = await cur.fetchall()
        return [dict(r) for r in rows]
    finally:
        await db.close()


async def get_session(session_id: str) -> Optional[dict]:
    db = await _connect()
    try:
        cur = await db.execute("SELECT * FROM sessions WHERE id = ?", (session_id,))
        row = await cur.fetchone()
        return dict(row) if row else None
    finally:
        await db.close()


async def get_session_by_sdk(sdk_session_id: str) -> Optional[dict]:
    db = await _connect()
    try:
        cur = await db.execute(
            "SELECT * FROM sessions WHERE sdk_session_id = ? LIMIT 1", (sdk_session_id,)
        )
        row = await cur.fetchone()
        return dict(row) if row else None
    finally:
        await db.close()


async def update_session(session_id: str, **fields: Any) -> None:
    if not fields:
        return
    fields["updated_at"] = time.time()
    cols = ", ".join(f"{k} = ?" for k in fields)
    values = list(fields.values()) + [session_id]
    db = await _connect()
    try:
        await db.execute(f"UPDATE sessions SET {cols} WHERE id = ?", values)
        await db.commit()
    finally:
        await db.close()


async def add_usage(session_id: str, cost_usd: float, tokens: int) -> None:
    """Accumulate a turn's cost + token count onto the session totals."""
    db = await _connect()
    try:
        await db.execute(
            "UPDATE sessions SET cost_usd = cost_usd + ?, tokens = tokens + ? WHERE id = ?",
            (cost_usd or 0, tokens or 0, session_id),
        )
        await db.commit()
    finally:
        await db.close()


async def delete_session(session_id: str) -> None:
    db = await _connect()
    try:
        await db.execute("DELETE FROM sessions WHERE id = ?", (session_id,))
        await db.commit()
    finally:
        await db.close()


# --- messages -------------------------------------------------------------

async def add_message(session_id: str, role: str, content: Any) -> dict:
    ts = time.time()
    payload = json.dumps(content)
    db = await _connect()
    try:
        cur = await db.execute(
            "INSERT INTO messages (session_id, role, content, ts) VALUES (?, ?, ?, ?)",
            (session_id, role, payload, ts),
        )
        await db.execute(
            "UPDATE sessions SET updated_at = ? WHERE id = ?", (ts, session_id)
        )
        await db.commit()
        msg_id = cur.lastrowid
    finally:
        await db.close()
    return {"id": msg_id, "session_id": session_id, "role": role, "content": content, "ts": ts}


def _snippet(content_json: str, query: str) -> str:
    """Pull a short text snippet around the query match from a message's parts."""
    try:
        parts = json.loads(content_json)
    except Exception:
        return ""
    texts = []
    for p in parts if isinstance(parts, list) else []:
        if isinstance(p, dict) and p.get("type") in ("text", "thinking"):
            texts.append(p.get("text", ""))
        elif isinstance(p, dict) and p.get("type") == "tool_result":
            texts.append(str(p.get("content", "")))
    joined = " ".join(t for t in texts if t)
    low = joined.lower()
    i = low.find(query.lower())
    if i < 0:
        return joined[:140]
    start = max(0, i - 50)
    return ("…" if start else "") + joined[start : start + 160].strip() + "…"


async def search_messages(query: str, limit: int = 60) -> list[dict]:
    like = f"%{query}%"
    db = await _connect()
    try:
        cur = await db.execute(
            "SELECT m.session_id, s.title, s.cwd, m.role, m.content, m.ts "
            "FROM messages m JOIN sessions s ON s.id = m.session_id "
            "WHERE m.content LIKE ? ORDER BY m.ts DESC LIMIT ?",
            (like, limit),
        )
        rows = await cur.fetchall()
        return [
            {
                "session_id": r["session_id"],
                "title": r["title"],
                "cwd": r["cwd"],
                "role": r["role"],
                "snippet": _snippet(r["content"], query),
                "ts": r["ts"],
            }
            for r in rows
        ]
    finally:
        await db.close()


async def get_messages(session_id: str) -> list[dict]:
    db = await _connect()
    try:
        cur = await db.execute(
            "SELECT * FROM messages WHERE session_id = ? ORDER BY id", (session_id,)
        )
        rows = await cur.fetchall()
        out = []
        for r in rows:
            d = dict(r)
            d["content"] = json.loads(d["content"])
            out.append(d)
        return out
    finally:
        await db.close()

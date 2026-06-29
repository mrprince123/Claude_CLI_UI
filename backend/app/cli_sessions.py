"""Read Claude Code CLI session transcripts so a web UI can list and replay them.

Claude Code stores CLI sessions as JSONL at:
    ~/.claude/projects/<project-slug>/<session-id>.jsonl

Each line is a JSON object. The entries we care about are ``user`` and
``assistant`` turns, each carrying a ``message`` object with ``role`` and
``content`` (a string, or a list of blocks). Other entry types
(``summary``, ``system``, hook/attachment/meta records) are skipped, as are
sidechain/subagent transcripts.

This module never raises: every file read and ``json.loads`` is guarded, and
malformed lines/files are skipped. On failure ``list_cli_sessions`` returns
``[]`` and ``load_cli_session`` returns ``None``.
"""

from __future__ import annotations

import json
import os
from pathlib import Path

# Root directory that holds one folder per project.
PROJECTS_DIR = os.path.expanduser("~/.claude/projects")

# Only scan this many leading lines of a file when building the list view.
_LIST_SCAN_LINES = 40

# Clamp very large strings so payloads stay sane.
_MAX_STR = 5000
_TRUNC_SUFFIX = "… (truncated)"

# Preview length limit.
_PREVIEW_MAX = 120


def _iter_session_files():
    """Yield ``Path`` objects for real session transcripts.

    Real transcripts live directly at ``projects/<slug>/<session-id>.jsonl``.
    Subagent/sidechain transcripts live deeper (e.g.
    ``projects/<slug>/<session-id>/subagents/agent-*.jsonl``) and are excluded
    by globbing only the single nested level.
    """
    root = Path(PROJECTS_DIR)
    try:
        if not root.is_dir():
            return
        for project_dir in root.iterdir():
            try:
                if not project_dir.is_dir():
                    continue
                for path in project_dir.glob("*.jsonl"):
                    try:
                        if path.is_file():
                            yield path
                    except OSError:
                        continue
            except OSError:
                continue
    except OSError:
        return


def _clamp(text: str) -> str:
    """Clamp a string to ``_MAX_STR`` chars, appending a truncation marker."""
    if not isinstance(text, str):
        text = str(text)
    if len(text) > _MAX_STR:
        return text[:_MAX_STR] + _TRUNC_SUFFIX
    return text


def _decode_slug(slug: str) -> str:
    """Best-effort fallback decode of a project-folder slug into a path.

    The slug is a lossy encoding (spaces, dots and other separators all become
    ``-``), so this is only used when no entry carries a ``cwd`` field.
    """
    if not slug:
        return ""
    s = slug.lstrip("-")
    return "/" + s.replace("-", "/")


def _normalize_result_content(content) -> str:
    """Normalize a ``tool_result`` block's content to a single string.

    - string -> unchanged
    - list -> join the ``text`` fields of ``{type: text, text: ...}`` items
      (other item types are ignored)
    - anything else -> JSON-encoded, falling back to ``str``
    """
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        parts = []
        for item in content:
            if isinstance(item, dict) and item.get("type") == "text":
                parts.append(str(item.get("text", "")))
            elif isinstance(item, str):
                parts.append(item)
        if parts:
            return "\n".join(parts)
        # No text items: fall through to a JSON representation so nothing is lost.
        try:
            return json.dumps(content, ensure_ascii=False)
        except (TypeError, ValueError):
            return str(content)
    try:
        return json.dumps(content, ensure_ascii=False)
    except (TypeError, ValueError):
        return str(content)


def _is_skippable(entry: dict) -> bool:
    """True if this entry should never be turned into a rendered message."""
    if not isinstance(entry, dict):
        return True
    if entry.get("isSidechain") is True:
        return True
    if entry.get("isMeta") is True:
        return True
    if not isinstance(entry.get("message"), dict):
        return True
    return False


def _parts_from_user(message: dict) -> list:
    """Build render parts from a CLI ``user`` entry's message."""
    content = message.get("content")
    parts = []
    if isinstance(content, str):
        text = content.strip()
        if text:
            parts.append({"type": "text", "text": _clamp(content)})
        return parts
    if isinstance(content, list):
        for block in content:
            if not isinstance(block, dict):
                continue
            btype = block.get("type")
            if btype == "text":
                text = block.get("text", "")
                if str(text).strip():
                    parts.append({"type": "text", "text": _clamp(text)})
            elif btype == "tool_result":
                normalized = _normalize_result_content(block.get("content", ""))
                parts.append(
                    {
                        "type": "tool_result",
                        "tool_use_id": block.get("tool_use_id", ""),
                        "content": _clamp(normalized),
                        "is_error": bool(block.get("is_error", False)),
                    }
                )
            # Other block types (e.g. images) are ignored.
    return parts


def _parts_from_assistant(message: dict) -> list:
    """Build render parts from a CLI ``assistant`` entry's message."""
    content = message.get("content")
    parts = []
    if isinstance(content, str):
        if content.strip():
            parts.append({"type": "text", "text": _clamp(content)})
        return parts
    if isinstance(content, list):
        for block in content:
            if not isinstance(block, dict):
                continue
            btype = block.get("type")
            if btype == "text":
                text = block.get("text", "")
                if str(text).strip():
                    parts.append({"type": "text", "text": _clamp(text)})
            elif btype == "thinking":
                # The thinking text lives under the "thinking" key.
                text = block.get("thinking", block.get("text", ""))
                if str(text).strip():
                    parts.append({"type": "thinking", "text": _clamp(text)})
            elif btype == "tool_use":
                inp = block.get("input")
                if not isinstance(inp, dict):
                    inp = {}
                parts.append(
                    {
                        "type": "tool_use",
                        "id": block.get("id", ""),
                        "name": block.get("name", ""),
                        "input": inp,
                    }
                )
    return parts


def _entry_to_message(entry: dict):
    """Convert a single transcript entry into a render message or ``None``."""
    if _is_skippable(entry):
        return None
    etype = entry.get("type")
    message = entry.get("message")
    if etype == "user":
        parts = _parts_from_user(message)
        role = "user"
    elif etype == "assistant":
        parts = _parts_from_assistant(message)
        role = "assistant"
    else:
        return None
    if not parts:
        return None
    return {"role": role, "content": parts}


def _first_user_text(entry: dict):
    """Extract first user message text (string content or first text block)."""
    if _is_skippable(entry) or entry.get("type") != "user":
        return None
    content = entry["message"].get("content")
    if isinstance(content, str):
        text = content.strip()
        return text or None
    if isinstance(content, list):
        for block in content:
            if isinstance(block, dict) and block.get("type") == "text":
                text = str(block.get("text", "")).strip()
                if text:
                    return text
    return None


def _collapse_preview(text: str) -> str:
    """Collapse whitespace to one line and clamp to the preview length."""
    one_line = " ".join(text.split())
    if len(one_line) > _PREVIEW_MAX:
        return one_line[:_PREVIEW_MAX]
    return one_line


def list_cli_sessions() -> list[dict]:
    """Return one dict per session transcript, sorted by mtime descending.

    Each dict::

        {
            "session_id": str,
            "cwd": str,
            "project": str,        # basename of cwd
            "preview": str,        # first user message, one line, <=120 chars
            "mtime": float,        # file st_mtime
            "messages": int,       # count of user+assistant turns
        }

    For speed only the file's first ~40 lines are scanned to recover ``cwd``
    and the preview; the full file is not parsed here.
    """
    sessions = []
    for path in _iter_session_files():
        try:
            stat = path.stat()
        except OSError:
            continue

        session_id = path.stem
        cwd = ""
        preview = ""
        message_count = 0

        try:
            with path.open("r", encoding="utf-8", errors="replace") as fh:
                for idx, line in enumerate(fh):
                    line = line.strip()
                    if not line:
                        continue
                    try:
                        entry = json.loads(line)
                    except (ValueError, TypeError):
                        continue
                    if not isinstance(entry, dict):
                        continue
                    # cwd + preview only need the first handful of lines; once
                    # both are known we stop looking for them.
                    if idx < _LIST_SCAN_LINES:
                        if not cwd:
                            entry_cwd = entry.get("cwd")
                            if isinstance(entry_cwd, str) and entry_cwd:
                                cwd = entry_cwd
                        if not preview:
                            text = _first_user_text(entry)
                            if text:
                                preview = _collapse_preview(text)
                    # The turn count must reflect the whole transcript and stay
                    # consistent with what load_cli_session renders, so only
                    # entries that yield a non-empty message are counted.
                    if entry.get("type") in ("user", "assistant"):
                        if _entry_to_message(entry) is not None:
                            message_count += 1
        except OSError:
            # Could not read the file body; still surface what we have.
            pass

        if not cwd:
            cwd = _decode_slug(path.parent.name)

        sessions.append(
            {
                "session_id": session_id,
                "cwd": cwd,
                "project": os.path.basename(cwd) if cwd else "",
                "preview": preview,
                "mtime": float(stat.st_mtime),
                "messages": message_count,
            }
        )

    sessions.sort(key=lambda s: s["mtime"], reverse=True)
    return sessions


def load_cli_session(session_id: str) -> dict | None:
    """Locate and fully parse the transcript whose filename stem matches.

    Returns::

        {
            "session_id": str,
            "cwd": str,
            "preview": str,
            "messages": [ {"role": ..., "content": [parts...]}, ... ],
        }

    or ``None`` if no matching transcript is found / it cannot be read.
    """
    if not session_id:
        return None

    target = None
    for path in _iter_session_files():
        if path.stem == session_id:
            target = path
            break
    if target is None:
        return None

    cwd = ""
    preview = ""
    messages: list[dict] = []

    try:
        with target.open("r", encoding="utf-8", errors="replace") as fh:
            for line in fh:
                line = line.strip()
                if not line:
                    continue
                try:
                    entry = json.loads(line)
                except (ValueError, TypeError):
                    continue
                if not isinstance(entry, dict):
                    continue

                if not cwd:
                    entry_cwd = entry.get("cwd")
                    if isinstance(entry_cwd, str) and entry_cwd:
                        cwd = entry_cwd
                if not preview:
                    text = _first_user_text(entry)
                    if text:
                        preview = _collapse_preview(text)

                message = _entry_to_message(entry)
                if message is not None:
                    messages.append(message)
    except OSError:
        return None

    if not cwd:
        cwd = _decode_slug(target.parent.name)

    return {
        "session_id": session_id,
        "cwd": cwd,
        "preview": preview,
        "messages": messages,
    }

"""Discover Claude Code Skills, slash Commands, and MCP servers on this machine.

Scans the user's ``~/.claude`` tree (and ``~/.claude.json``) so a web UI can list
what is installed. Every public function is defensive: it never raises, skips
unreadable entries, returns ``[]`` on total failure, sorts by name, and
de-duplicates by ``(name, source)``.

Public API:
    list_commands() -> list[dict]   # {"name", "description", "source", "path"}
    list_skills()   -> list[dict]   # {"name", "description", "source", "path"}
    list_mcps()     -> list[dict]   # {"name", "source"}

``source`` is one of: "user", "project", or "plugin:<plugin-name>".
"""
from __future__ import annotations

import json
import re
from pathlib import Path

# Root of the Claude Code configuration tree.
CLAUDE_HOME = Path.home() / ".claude"
CLAUDE_JSON = Path.home() / ".claude.json"

# Cap descriptions so the UI never gets a wall of text.
_MAX_DESC = 200

# Heuristic for "this path segment is a version" (e.g. "6.0.3", "5.1.0", "v2").
_VERSION_RE = re.compile(r"^v?\d+(\.\d+)*$")


# --------------------------------------------------------------------------- #
# Helpers
# --------------------------------------------------------------------------- #
def _read_text(path: Path) -> str:
    """Read a file as text, returning "" on any error (never raises)."""
    try:
        return path.read_text(encoding="utf-8", errors="replace")
    except Exception:
        return ""


def _strip_quotes(value: str) -> str:
    """Remove a single matching pair of surrounding quotes, if present."""
    value = value.strip()
    if len(value) >= 2 and value[0] == value[-1] and value[0] in ("'", '"'):
        return value[1:-1]
    return value


def parse_frontmatter(text: str) -> dict[str, str]:
    """Extract simple ``key: value`` pairs from leading ``---`` YAML frontmatter.

    No external YAML library: a plain line parser that handles the flat
    ``key: value`` shape used by Claude command/skill frontmatter. Returns an
    empty dict when there is no frontmatter block.
    """
    lines = text.splitlines()
    # Frontmatter must start on the very first line with a "---" fence.
    if not lines or lines[0].strip() != "---":
        return {}

    fields: dict[str, str] = {}
    for line in lines[1:]:
        if line.strip() == "---":  # closing fence -> done
            break
        # Only parse top-level "key: value" lines; ignore list items / nesting.
        if ":" not in line or line[:1] in (" ", "\t", "-"):
            continue
        key, _, raw = line.partition(":")
        key = key.strip()
        if not key:
            continue
        fields[key.lower()] = _strip_quotes(raw)
    return fields


def _clean_desc(value: str) -> str:
    """Collapse whitespace, trim, and clamp a description to one short line."""
    value = " ".join(value.split())
    if len(value) > _MAX_DESC:
        value = value[:_MAX_DESC].rstrip()
    return value


def _first_body_line(text: str) -> str:
    """First non-empty, non-heading line of the body (after any frontmatter)."""
    lines = text.splitlines()
    idx = 0
    # Skip a leading frontmatter block if present.
    if lines and lines[0].strip() == "---":
        idx = 1
        while idx < len(lines) and lines[idx].strip() != "---":
            idx += 1
        idx += 1  # move past the closing fence
    for line in lines[idx:]:
        stripped = line.strip()
        if not stripped or stripped.startswith("#"):
            continue
        return stripped
    return ""


def _describe(text: str, frontmatter: dict[str, str]) -> str:
    """Pick a description: frontmatter ``description`` else first body line."""
    desc = frontmatter.get("description", "")
    if not desc:
        desc = _first_body_line(text)
    return _clean_desc(desc)


def _plugin_name_from_path(path: Path) -> str:
    """Derive the owning plugin name from a command/skill file path.

    The plugin directory is the segment immediately before ``commands`` or
    ``skills``; if that segment looks like a version number, fall back to the
    segment before it (handles ``.../<plugin>/<version>/skills/...`` layouts).
    """
    parts = path.parts
    for anchor in ("commands", "skills"):
        if anchor in parts:
            i = parts.index(anchor)
            if i >= 1:
                candidate = parts[i - 1]
                # Skip a version dir like "6.0.3" -> use the dir above it.
                if _VERSION_RE.match(candidate) and i >= 2:
                    return parts[i - 2]
                return candidate
    return "unknown"


def _finalize(items: list[dict], has_path: bool = True) -> list[dict]:
    """De-duplicate by (name, source) and sort by name (then source)."""
    seen: set[tuple[str, str]] = set()
    unique: list[dict] = []
    for item in items:
        key = (item.get("name", ""), item.get("source", ""))
        if key in seen:
            continue
        seen.add(key)
        unique.append(item)
    unique.sort(key=lambda d: (d.get("name", ""), d.get("source", "")))
    return unique


# --------------------------------------------------------------------------- #
# Commands
# --------------------------------------------------------------------------- #
def list_commands() -> list[dict]:
    """List slash commands (user-level and plugin-provided)."""
    results: list[dict] = []
    try:
        # User commands: ~/.claude/commands/*.md
        user_dir = CLAUDE_HOME / "commands"
        if user_dir.is_dir():
            for md in sorted(user_dir.glob("*.md")):
                entry = _command_entry(md, source="user")
                if entry:
                    results.append(entry)

        # Plugin commands: any */commands/*.md anywhere under ~/.claude/plugins
        plugins_dir = CLAUDE_HOME / "plugins"
        if plugins_dir.is_dir():
            for md in plugins_dir.rglob("commands/*.md"):
                plugin = _plugin_name_from_path(md)
                entry = _command_entry(md, source=f"plugin:{plugin}")
                if entry:
                    results.append(entry)
    except Exception:
        return _finalize(results)

    return _finalize(results)


def _command_entry(md: Path, source: str) -> dict | None:
    """Build a single command record, or None if the file is unreadable."""
    try:
        text = _read_text(md)
        frontmatter = parse_frontmatter(text)
        return {
            "name": md.stem,  # slash-command name without extension
            "description": _describe(text, frontmatter),
            "source": source,
            "path": str(md),
        }
    except Exception:
        return None


# --------------------------------------------------------------------------- #
# Skills
# --------------------------------------------------------------------------- #
def list_skills() -> list[dict]:
    """List skills (user-level and plugin-provided) via their SKILL.md files."""
    results: list[dict] = []
    try:
        # User skills: ~/.claude/skills/*/SKILL.md
        user_dir = CLAUDE_HOME / "skills"
        if user_dir.is_dir():
            for skill_md in sorted(user_dir.glob("*/SKILL.md")):
                entry = _skill_entry(skill_md, source="user")
                if entry:
                    results.append(entry)

        # Plugin skills: any SKILL.md anywhere under ~/.claude/plugins
        plugins_dir = CLAUDE_HOME / "plugins"
        if plugins_dir.is_dir():
            for skill_md in plugins_dir.rglob("SKILL.md"):
                plugin = _plugin_name_from_path(skill_md)
                entry = _skill_entry(skill_md, source=f"plugin:{plugin}")
                if entry:
                    results.append(entry)
    except Exception:
        return _finalize(results)

    return _finalize(results)


def _skill_entry(skill_md: Path, source: str) -> dict | None:
    """Build a single skill record, or None if the file is unreadable."""
    try:
        text = _read_text(skill_md)
        frontmatter = parse_frontmatter(text)
        # name from frontmatter, fallback to the skill's directory name.
        name = frontmatter.get("name", "") or skill_md.parent.name
        return {
            "name": name,
            "description": _describe(text, frontmatter),
            "source": source,
            "path": str(skill_md),
        }
    except Exception:
        return None


# --------------------------------------------------------------------------- #
# MCP servers
# --------------------------------------------------------------------------- #
def list_mcps() -> list[dict]:
    """List MCP servers from ~/.claude.json (top-level + per-project)."""
    results: list[dict] = []
    try:
        raw = _read_text(CLAUDE_JSON)
        if not raw:
            return []
        data = json.loads(raw)
        if not isinstance(data, dict):
            return []

        # Top-level mcpServers -> source "user".
        for name in _mcp_keys(data.get("mcpServers")):
            results.append({"name": name, "source": "user"})

        # Per-project mcpServers -> source "project".
        projects = data.get("projects")
        if isinstance(projects, dict):
            for proj in projects.values():
                if isinstance(proj, dict):
                    for name in _mcp_keys(proj.get("mcpServers")):
                        results.append({"name": name, "source": "project"})
    except Exception:
        return _finalize(results, has_path=False)

    return _finalize(results, has_path=False)


def _mcp_keys(value: object) -> list[str]:
    """Return the server-name keys of an mcpServers dict (empty if invalid)."""
    if isinstance(value, dict):
        return [str(k) for k in value.keys()]
    return []


# --------------------------------------------------------------------------- #
# Manual check
# --------------------------------------------------------------------------- #
if __name__ == "__main__":
    print("commands", len(list_commands()))
    print("skills", len(list_skills()))
    print("mcps", list_mcps())

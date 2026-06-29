"""Tool-permission policy, implemented as a PreToolUse hook.

A PreToolUse hook fires before *every* tool call and can allow/deny it, which
works regardless of the CLI's permission mode (unlike the `can_use_tool`
callback, which only fires when the CLI itself decides a tool needs a prompt —
and is skipped entirely in permission-bypassed environments).

The hook applies the session's current mode (ask / smart / yolo). When it must
ask, it delegates to the runtime's `request_approval`, which pauses until the
browser answers. Single responsibility: map (mode, tool) -> allow | deny.
"""
from __future__ import annotations

from . import config


def is_read_only(tool_name: str) -> bool:
    return tool_name in config.READ_ONLY_TOOLS


def _decision(decision: str, reason: str) -> dict:
    return {
        "hookSpecificOutput": {
            "hookEventName": "PreToolUse",
            "permissionDecision": decision,  # "allow" | "deny"
            "permissionDecisionReason": reason,
        }
    }


def make_pre_tool_hook(runtime):
    """Return an async PreToolUse hook bound to the given session runtime."""

    async def pre_tool_use(input_data, tool_use_id, context):
        tool_name = input_data.get("tool_name", "")
        tool_input = input_data.get("tool_input", {}) or {}
        mode = runtime.mode

        # YOLO: allow everything.
        if mode == config.MODE_YOLO:
            return _decision("allow", "YOLO mode")

        # SMART: read-only tools run without asking.
        if mode == config.MODE_SMART and is_read_only(tool_name):
            return _decision("allow", "Read-only tool")

        # ASK (or SMART on a writing tool): pause and ask the browser.
        result = await runtime.request_approval(
            tool_name=tool_name,
            tool_input=tool_input,
            tool_use_id=tool_use_id,
            title=None,
        )
        if result.get("approved"):
            return _decision("allow", "Approved by user")
        return _decision("deny", result.get("reason") or "Denied by user.")

    return pre_tool_use

"""Runs a single conversation turn and streams SDK output to the UI.

With partial-message streaming on, assistant text/thinking arrive as token
deltas via StreamEvent; tool calls and tool results come as AssistantMessage /
UserMessage. We translate everything into UI "part" events (the same shapes used
by the history API so live and replayed messages render identically), assemble
the assistant message, and persist it. The final ResultMessage carries usage/cost.
"""
from __future__ import annotations

from typing import Any

from claude_agent_sdk import (
    AssistantMessage,
    ResultMessage,
    ServerToolUseBlock,
    StreamEvent,
    SystemMessage,
    ToolResultBlock,
    ToolUseBlock,
    UserMessage,
)

from . import store


def _normalize_content(content: Any) -> str:
    if content is None:
        return ""
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        chunks = []
        for item in content:
            if isinstance(item, dict):
                chunks.append(item.get("text", "") if item.get("type") == "text" else str(item.get("text", item)))
            else:
                chunks.append(str(item))
        return "\n".join(c for c in chunks if c)
    return str(content)


def _usage(message: ResultMessage) -> dict:
    u = message.usage or {}
    in_tok = u.get("input_tokens", 0) or 0
    out_tok = u.get("output_tokens", 0) or 0
    cache = (u.get("cache_read_input_tokens", 0) or 0) + (u.get("cache_creation_input_tokens", 0) or 0)
    return {
        "cost": message.total_cost_usd or 0,
        "input": in_tok,
        "output": out_tok,
        "total": in_tok + out_tok + cache,
    }


async def run_turn(runtime, user_text: str) -> None:
    await runtime.send_event({"type": "turn_start"})
    await runtime.client.query(user_text)

    parts: list[dict] = []
    block_part: dict[int, dict] = {}  # stream block index -> its part (for deltas)

    async for message in runtime.client.receive_response():
        if isinstance(message, StreamEvent):
            ev = message.event or {}
            etype = ev.get("type")

            if etype == "content_block_start":
                idx = ev.get("index")
                cb = ev.get("content_block") or {}
                ctype = cb.get("type")
                if ctype == "text":
                    part = {"type": "text", "text": ""}
                    parts.append(part)
                    block_part[idx] = part
                elif ctype == "thinking":
                    part = {"type": "thinking", "text": ""}
                    parts.append(part)
                    block_part[idx] = part
                elif ctype in ("tool_use", "server_tool_use"):
                    part = {"type": "tool_use", "id": cb.get("id"), "name": cb.get("name", "tool"), "input": {}}
                    parts.append(part)
                    block_part[idx] = part
                    await runtime.send_event({"type": "tool_use", "id": part["id"], "name": part["name"], "input": {}})

            elif etype == "content_block_delta":
                idx = ev.get("index")
                d = ev.get("delta") or {}
                dtype = d.get("type")
                part = block_part.get(idx)
                if dtype == "text_delta" and part is not None and part["type"] == "text":
                    part["text"] += d.get("text", "")
                    await runtime.send_event({"type": "text_delta", "text": d.get("text", "")})
                elif dtype == "thinking_delta" and part is not None and part["type"] == "thinking":
                    part["text"] += d.get("thinking", "")
                    await runtime.send_event({"type": "thinking_delta", "text": d.get("thinking", "")})

        elif isinstance(message, AssistantMessage):
            # Fill in complete tool-call inputs (text/thinking already streamed).
            for block in message.content:
                if isinstance(block, (ToolUseBlock, ServerToolUseBlock)):
                    tid = getattr(block, "id", None)
                    inp = getattr(block, "input", {}) or {}
                    existing = next((p for p in parts if p["type"] == "tool_use" and p.get("id") == tid), None)
                    if existing is not None:
                        existing["input"] = inp
                        await runtime.send_event({"type": "tool_input", "id": tid, "input": inp})
                    else:
                        part = {"type": "tool_use", "id": tid, "name": getattr(block, "name", "tool"), "input": inp}
                        parts.append(part)
                        await runtime.send_event({"type": "tool_use", "id": tid, "name": part["name"], "input": inp})

        elif isinstance(message, UserMessage):
            blocks = message.content if isinstance(message.content, list) else []
            for block in blocks:
                if isinstance(block, ToolResultBlock):
                    part = {
                        "type": "tool_result",
                        "tool_use_id": block.tool_use_id,
                        "content": _normalize_content(block.content),
                        "is_error": bool(block.is_error),
                    }
                    parts.append(part)
                    await runtime.send_event(part)

        elif isinstance(message, SystemMessage):
            await runtime.capture_sdk_session_id(message.data.get("session_id"))

        elif isinstance(message, ResultMessage):
            await runtime.capture_sdk_session_id(message.session_id)
            # Drop empty streamed text/thinking parts before persisting.
            clean = [p for p in parts if not (p["type"] in ("text", "thinking") and not p["text"].strip())]
            if clean:
                await store.add_message(runtime.session_id, "assistant", clean)
            usage = _usage(message)
            await store.add_usage(runtime.session_id, usage["cost"], usage["total"])
            await runtime.send_event(
                {"type": "done", "is_error": bool(message.is_error), "result": message.result, "usage": usage}
            )
            return

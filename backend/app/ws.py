"""WebSocket endpoint: one connection drives one session.

Incoming: user_message, permission_response, set_mode, interrupt.
Outgoing (via SessionRuntime/agent_runner): ready, turn_start, text, thinking,
tool_use, tool_result, permission_request, permission_resolved, done, error.

The reader loop and the turn task run concurrently so a tool-approval reply can
arrive while a turn is mid-stream (the SDK callback awaits it).
"""
from __future__ import annotations

import asyncio

from fastapi import WebSocket, WebSocketDisconnect

from . import agent_runner, config, store
from .session_manager import SessionRuntime


async def _run_turn_guarded(runtime: SessionRuntime, text: str) -> None:
    async with runtime.turn_lock:
        try:
            await agent_runner.run_turn(runtime, text)
        except Exception as exc:  # noqa: BLE001 — surface any SDK/runtime failure
            await runtime.send_event({"type": "error", "message": str(exc)})
            await runtime.send_event({"type": "done", "is_error": True, "result": None})


async def _maybe_autotitle(session_id: str, row: dict, text: str) -> None:
    """Give a fresh 'New chat' a title from its first user message."""
    if row.get("title") and row["title"] != "New chat":
        return
    title = text.strip().splitlines()[0][:60] if text.strip() else "New chat"
    row["title"] = title
    await store.update_session(session_id, title=title)


async def websocket_endpoint(websocket: WebSocket, session_id: str) -> None:
    await websocket.accept()
    row = await store.get_session(session_id)
    if row is None:
        await websocket.send_json({"type": "error", "message": "Unknown session."})
        await websocket.close()
        return

    runtime = SessionRuntime(row, websocket)
    try:
        await runtime.connect()
    except Exception as exc:  # noqa: BLE001
        await websocket.send_json(
            {"type": "error", "message": f"Failed to start Claude: {exc}"}
        )
        await websocket.close()
        return

    await websocket.send_json(
        {"type": "ready", "mode": runtime.mode, "cwd": runtime.cwd}
    )

    turn_task: asyncio.Task | None = None
    try:
        while True:
            data = await websocket.receive_json()
            kind = data.get("type")

            if kind == "user_message":
                text = (data.get("text") or "").strip()
                attachments = data.get("attachments") or []
                if not text and not attachments:
                    continue
                parts: list[dict] = []
                if text:
                    parts.append({"type": "text", "text": text})
                for a in attachments:
                    parts.append(
                        {
                            "type": "attachment",
                            "name": a.get("name"),
                            "url": a.get("url"),
                            "path": a.get("path"),
                            "is_image": bool(a.get("is_image")),
                        }
                    )
                await store.add_message(session_id, "user", parts)
                await _maybe_autotitle(session_id, row, text or "Attachment")
                # Reference attached file paths so the agent can read them.
                prompt = text
                if attachments:
                    refs = "\n".join(f"- {a.get('path')}" for a in attachments)
                    prompt = (
                        f"{text}\n\n[The user attached these files — read them with your "
                        f"tools if relevant:\n{refs}\n]"
                    ).strip()
                turn_task = asyncio.create_task(_run_turn_guarded(runtime, prompt))

            elif kind == "permission_response":
                runtime.resolve_approval(
                    data.get("request_id"),
                    bool(data.get("approved")),
                    data.get("reason"),
                )

            elif kind == "set_mode":
                mode = data.get("mode")
                if mode in config.MODES:
                    runtime.set_mode(mode)
                    await store.update_session(session_id, mode=mode)

            elif kind == "set_model":
                model = data.get("model") or ""
                await runtime.set_model(model)
                await store.update_session(session_id, model=model)

            elif kind == "get_context":
                usage = await runtime.context_usage()
                await runtime.send_event({"type": "context", "usage": usage})

            elif kind == "get_mcp_status":
                servers = await runtime.mcp_status()
                await runtime.send_event({"type": "mcp_status", "servers": servers})

            elif kind == "toggle_mcp":
                await runtime.toggle_mcp(data.get("server"), bool(data.get("enabled")))
                servers = await runtime.mcp_status()
                await runtime.send_event({"type": "mcp_status", "servers": servers})

            elif kind == "interrupt":
                await runtime.interrupt()

    except WebSocketDisconnect:
        pass
    finally:
        if turn_task is not None and not turn_task.done():
            turn_task.cancel()
        await runtime.disconnect()

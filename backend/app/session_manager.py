"""Live session runtime: owns one ClaudeSDKClient and its approval plumbing.

One SessionRuntime per open websocket. It connects to the SDK (resuming the
stored Claude session when present), serializes outbound websocket sends, and
brokers tool-approval requests between the SDK callback and the browser.
"""
from __future__ import annotations

import asyncio
import uuid
from typing import Any, Optional

from claude_agent_sdk import ClaudeAgentOptions, ClaudeSDKClient, HookMatcher

from . import config, store
from .permission_gate import make_pre_tool_hook


class SessionRuntime:
    def __init__(self, session_row: dict, websocket):
        self.session_id: str = session_row["id"]
        self.cwd: str = session_row["cwd"]
        self.mode: str = session_row["mode"]
        self.model: str = session_row.get("model") or ""
        self.sdk_session_id: Optional[str] = session_row.get("sdk_session_id")
        self._ws = websocket
        self._send_lock = asyncio.Lock()
        self._pending: dict[str, asyncio.Future] = {}
        self.turn_lock = asyncio.Lock()
        self.client: Optional[ClaudeSDKClient] = None

    # --- lifecycle --------------------------------------------------------

    async def connect(self) -> None:
        options = ClaudeAgentOptions(
            cwd=self.cwd,
            permission_mode="default",
            # Gate tools with a PreToolUse hook (fires for every tool, in every
            # permission mode) rather than can_use_tool.
            hooks={"PreToolUse": [HookMatcher(matcher=None, hooks=[make_pre_tool_hook(self)])]},
            resume=self.sdk_session_id or None,
            model=self.model or config.DEFAULT_MODEL,
            include_partial_messages=True,  # token-by-token streaming
        )
        self.client = ClaudeSDKClient(options=options)
        await self.client.connect()

    async def disconnect(self) -> None:
        # Fail any approvals still in flight so awaiting callbacks unblock.
        for fut in list(self._pending.values()):
            if not fut.done():
                fut.set_result({"approved": False, "reason": "Disconnected."})
        self._pending.clear()
        if self.client is not None:
            try:
                await self.client.disconnect()
            except Exception:
                pass

    async def interrupt(self) -> None:
        if self.client is not None:
            try:
                await self.client.interrupt()
            except Exception:
                pass

    # --- websocket send (serialized) -------------------------------------

    async def send_event(self, event: dict[str, Any]) -> None:
        async with self._send_lock:
            await self._ws.send_json(event)

    # --- mode & session id -----------------------------------------------

    def set_mode(self, mode: str) -> None:
        self.mode = mode

    async def set_model(self, model: str) -> None:
        self.model = model or ""
        if self.client is not None:
            try:
                await self.client.set_model(model or None)
            except Exception:
                pass

    # --- context window & MCP management ---------------------------------

    async def context_usage(self) -> dict:
        if self.client is None:
            return {}
        try:
            u = await self.client.get_context_usage()
        except Exception as exc:  # noqa: BLE001
            return {"error": str(exc)}
        if not u:
            return {}
        cats = [
            {"name": c.get("name"), "tokens": c.get("tokens"), "color": c.get("color")}
            for c in (u.get("categories") or [])
        ]
        return {
            "totalTokens": u.get("totalTokens"),
            "maxTokens": u.get("maxTokens"),
            "percentage": u.get("percentage"),
            "model": u.get("model"),
            "isAutoCompactEnabled": u.get("isAutoCompactEnabled"),
            "categories": cats,
        }

    async def mcp_status(self) -> list[dict]:
        if self.client is None:
            return []
        try:
            r = await self.client.get_mcp_status()
        except Exception:  # noqa: BLE001
            return []
        out = []
        for s in (r.get("mcpServers") if isinstance(r, dict) else []) or []:
            out.append(
                {
                    "name": s.get("name"),
                    "status": s.get("status"),
                    "tools": len(s.get("tools") or []),
                    "error": s.get("error"),
                }
            )
        return out

    async def toggle_mcp(self, name: str, enabled: bool) -> None:
        if self.client is not None:
            try:
                await self.client.toggle_mcp_server(name, enabled)
            except Exception:  # noqa: BLE001
                pass

    async def capture_sdk_session_id(self, sid: Optional[str]) -> None:
        if sid and sid != self.sdk_session_id:
            self.sdk_session_id = sid
            await store.update_session(self.session_id, sdk_session_id=sid)

    # --- approval brokering ----------------------------------------------

    async def request_approval(
        self,
        tool_name: str,
        tool_input: dict,
        tool_use_id: Optional[str],
        title: Optional[str],
    ) -> dict:
        request_id = uuid.uuid4().hex
        loop = asyncio.get_event_loop()
        fut: asyncio.Future = loop.create_future()
        self._pending[request_id] = fut
        await self.send_event(
            {
                "type": "permission_request",
                "request_id": request_id,
                "tool_use_id": tool_use_id,
                "tool_name": tool_name,
                "input": tool_input,
                "title": title,
            }
        )
        try:
            decision = await asyncio.wait_for(
                fut, timeout=config.APPROVAL_TIMEOUT_SECONDS
            )
        except asyncio.TimeoutError:
            decision = {"approved": False, "reason": "Approval timed out."}
        finally:
            self._pending.pop(request_id, None)

        await self.send_event(
            {
                "type": "permission_resolved",
                "request_id": request_id,
                "tool_use_id": tool_use_id,
                "approved": bool(decision.get("approved")),
            }
        )
        return decision

    def resolve_approval(self, request_id: str, approved: bool, reason: Optional[str] = None) -> None:
        fut = self._pending.get(request_id)
        if fut is not None and not fut.done():
            fut.set_result({"approved": approved, "reason": reason})

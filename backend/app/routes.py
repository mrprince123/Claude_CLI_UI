"""REST API: sessions CRUD, transcript, and a server-folder browser."""
from __future__ import annotations

import uuid
from pathlib import Path

from fastapi import APIRouter, File, HTTPException, Query, UploadFile

from . import cli_sessions, config, discovery, store
from .schemas import SessionCreate, SessionPatch, normalize_mode

router = APIRouter(prefix="/api")


@router.get("/health")
async def health() -> dict:
    return {"ok": True}


@router.get("/search")
async def search(q: str = Query(default="")) -> list[dict]:
    q = q.strip()
    if len(q) < 2:
        return []
    return await store.search_messages(q)


@router.get("/models")
async def list_models() -> list[dict]:
    return config.MODELS


# --- skills / commands / mcps (discovery) ---------------------------------

@router.get("/skills")
async def list_skills() -> list[dict]:
    return discovery.list_skills()


@router.get("/commands")
async def list_commands() -> list[dict]:
    return discovery.list_commands()


@router.get("/mcps")
async def list_mcps() -> list[dict]:
    return discovery.list_mcps()


# --- CLI session history (browse + resume) --------------------------------

@router.get("/cli-sessions")
async def cli_sessions_list() -> list[dict]:
    return cli_sessions.list_cli_sessions()


@router.post("/cli-sessions/{session_id}/open")
async def cli_sessions_open(session_id: str) -> dict:
    # Reuse an already-imported session if present (so resuming twice is idempotent).
    existing = await store.get_session_by_sdk(session_id)
    if existing:
        return existing
    data = cli_sessions.load_cli_session(session_id)
    if not data:
        raise HTTPException(status_code=404, detail="CLI session not found")
    new_id = uuid.uuid4().hex
    preview = (data.get("preview") or "CLI session").strip()[:60] or "CLI session"
    cwd = data.get("cwd") or config.DEFAULT_CWD
    await store.create_session(new_id, preview, cwd, config.DEFAULT_MODE, "")
    # Resuming the real CLI session: point our sdk_session_id at the CLI id.
    await store.update_session(new_id, sdk_session_id=session_id)
    for m in data.get("messages", []):
        await store.add_message(new_id, m.get("role", "assistant"), m.get("content", []))
    return await store.get_session(new_id)


# --- file/image upload ----------------------------------------------------

@router.post("/upload")
async def upload(file: UploadFile = File(...)) -> dict:
    safe = Path(file.filename or "file").name
    dest = config.UPLOAD_DIR / f"{uuid.uuid4().hex}_{safe}"
    data = await file.read()
    dest.write_bytes(data)
    return {
        "name": safe,
        "path": str(dest),
        "url": f"/api/upload/{dest.name}",
        "size": len(data),
        "is_image": dest.suffix.lower() in config.IMAGE_EXTS,
    }


@router.get("/upload/{stored_name}")
async def serve_upload(stored_name: str):
    from fastapi.responses import FileResponse

    target = (config.UPLOAD_DIR / Path(stored_name).name).resolve()
    if not str(target).startswith(str(config.UPLOAD_DIR.resolve())) or not target.is_file():
        raise HTTPException(status_code=404, detail="Not found")
    return FileResponse(target)


# --- sessions -------------------------------------------------------------

@router.get("/sessions")
async def list_sessions() -> list[dict]:
    return await store.list_sessions()


@router.post("/sessions")
async def create_session(body: SessionCreate) -> dict:
    cwd = body.cwd or config.DEFAULT_CWD
    if not Path(cwd).is_dir():
        raise HTTPException(status_code=400, detail=f"Not a directory: {cwd}")
    session_id = uuid.uuid4().hex
    title = (body.title or "New chat").strip() or "New chat"
    mode = normalize_mode(body.mode)
    model = body.model or ""
    return await store.create_session(session_id, title, str(Path(cwd).resolve()), mode, model)


@router.get("/sessions/{session_id}")
async def get_session(session_id: str) -> dict:
    session = await store.get_session(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="Session not found")
    session["messages"] = await store.get_messages(session_id)
    return session


@router.patch("/sessions/{session_id}")
async def patch_session(session_id: str, body: SessionPatch) -> dict:
    session = await store.get_session(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="Session not found")
    fields: dict = {}
    if body.title is not None:
        fields["title"] = body.title.strip() or "New chat"
    if body.mode is not None:
        fields["mode"] = normalize_mode(body.mode)
    if body.model is not None:
        fields["model"] = body.model
    if fields:
        await store.update_session(session_id, **fields)
    return await store.get_session(session_id)


@router.delete("/sessions/{session_id}")
async def delete_session(session_id: str) -> dict:
    await store.delete_session(session_id)
    return {"ok": True}


# --- folder browser (for the working-directory picker) --------------------

@router.get("/fs")
async def browse(path: str = Query(default="")) -> dict:
    target = Path(path).expanduser() if path else Path(config.DEFAULT_CWD)
    try:
        target = target.resolve()
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid path")
    if not target.is_dir():
        raise HTTPException(status_code=400, detail="Not a directory")

    dirs = []
    try:
        for entry in sorted(target.iterdir(), key=lambda p: p.name.lower()):
            if entry.name.startswith("."):
                continue
            try:
                if entry.is_dir():
                    dirs.append({"name": entry.name, "path": str(entry)})
            except OSError:
                continue
    except PermissionError:
        raise HTTPException(status_code=403, detail="Permission denied")

    parent = str(target.parent) if target.parent != target else None
    return {"path": str(target), "parent": parent, "dirs": dirs}

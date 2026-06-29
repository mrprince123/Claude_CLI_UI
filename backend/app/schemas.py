"""Request/response models for the REST API."""
from __future__ import annotations

from typing import Optional

from pydantic import BaseModel

from . import config


class SessionCreate(BaseModel):
    cwd: str
    title: Optional[str] = None
    mode: Optional[str] = None
    model: Optional[str] = None


class SessionPatch(BaseModel):
    title: Optional[str] = None
    mode: Optional[str] = None
    model: Optional[str] = None


def normalize_mode(mode: Optional[str]) -> str:
    return mode if mode in config.MODES else config.DEFAULT_MODE

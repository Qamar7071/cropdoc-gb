"""My Farm sync API (records written offline on the phone, synced here; see services/farm.py)."""

from __future__ import annotations

import json
from datetime import datetime
from typing import Any

from fastapi import APIRouter, Depends, File, Header, HTTPException, Response, UploadFile
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from app.api.deps import get_session, get_settings
from app.api.predict import read_upload
from app.config import Settings
from app.services import farm
from app.services.images import ImageRejected, load_clean_image

router = APIRouter(tags=["farm"])


class FarmRecordIn(BaseModel):
    id: str = Field(..., min_length=8, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")
    kind: str
    data: dict[str, Any]
    updated_at: datetime
    deleted: bool = False

    @field_validator("kind")
    @classmethod
    def known_kind(cls, kind: str) -> str:
        if kind not in farm.KINDS:
            raise ValueError(f"kind must be one of {sorted(farm.KINDS)}")
        return kind

    @field_validator("data")
    @classmethod
    def small(cls, data: dict[str, Any]) -> dict[str, Any]:
        if len(json.dumps(data, ensure_ascii=False).encode()) > farm.MAX_RECORD_BYTES:
            raise ValueError("record too large")
        return data


class SyncRequest(BaseModel):
    since: datetime | None = None
    records: list[FarmRecordIn] = Field(default_factory=list, max_length=farm.MAX_RECORDS)


def _owner(key: str | None) -> str:
    try:
        return farm.owner_of(key)
    except farm.FarmKeyError as exc:
        raise HTTPException(401, str(exc)) from exc


def _storage_ok(settings: Settings) -> None:
    if settings.temporary_storage:
        raise HTTPException(
            409, "This server keeps data only temporarily, so farm records stay on your phone (no sync here)."
        )


@router.post("/farm/sync")
def sync(
    body: SyncRequest,
    x_farm_key: str | None = Header(None),
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> dict:
    """Send the phone's changed records, receive the records changed on the server since ``since``."""
    owner = _owner(x_farm_key)
    _storage_ok(settings)
    return farm.sync(session, owner, [r.model_dump() for r in body.records], body.since)


@router.post("/farm/photos")
async def upload_photo(
    image: UploadFile = File(...),
    x_farm_key: str | None = Header(None),
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> dict:
    owner = _owner(x_farm_key)
    _storage_ok(settings)
    data = await read_upload(image, settings.max_upload_bytes)
    try:
        clean = load_clean_image(data, settings.max_upload_bytes, settings.max_image_pixels)
    except ImageRejected as exc:
        raise HTTPException(exc.status_code, str(exc)) from exc
    return {"id": farm.save_photo(session, owner, clean)}


@router.get("/farm/photos/{photo_id}")
def get_photo(photo_id: str, x_farm_key: str | None = Header(None), session: Session = Depends(get_session)):
    owner = _owner(x_farm_key)
    data = farm.get_photo(session, owner, photo_id)
    if data is None:
        raise HTTPException(404, "Photo not found.")
    return Response(data, media_type="image/jpeg", headers={"Cache-Control": "private, max-age=86400"})

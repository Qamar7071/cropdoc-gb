"""My Farm storage: records written on the phone (offline first) and synced when the internet is back.

Intuition:
  * Each phone makes a secret "farm key" (a long random code). The server never stores the key itself, only
    its SHA-256 fingerprint, and keeps the farm's records under that fingerprint. Whoever has the key (the
    farmer, or a second phone after entering the recovery code) can read and update the records.
  * Every record carries the time of its last edit on the phone (``updated_at``). When two copies disagree,
    the newer edit wins ("last write wins"); deleting is just an edit with ``deleted: true``.
  * A sync sends the phone's changed records and receives everything that changed on the server since the
    phone's last sync (the ``since`` cursor), so two phones end up with the same records.
"""

from __future__ import annotations

import hashlib
import io
import re
import uuid
from datetime import UTC, datetime
from typing import Any

from PIL import Image
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import FarmPhoto, FarmRecord
from app.services.images import downscale

KEY_PATTERN = re.compile(r"^[A-Za-z0-9_-]{32,128}$")
KINDS = {"profile", "field", "activity"}
MAX_RECORDS = 500
MAX_RECORD_BYTES = 16_000
PHOTO_SIDE = 1280


class FarmKeyError(ValueError):
    """Missing or malformed farm key."""


def owner_of(key: str | None) -> str:
    """SHA-256 fingerprint of a farm key (the only form in which the server keeps it)."""
    if not key or not KEY_PATTERN.match(key):
        raise FarmKeyError("A valid farm key is required (X-Farm-Key header).")
    return hashlib.sha256(key.encode("ascii")).hexdigest()


def _aware(moment: datetime) -> datetime:
    return moment if moment.tzinfo else moment.replace(tzinfo=UTC)


def record_out(row: FarmRecord) -> dict[str, Any]:
    return {
        "id": row.id,
        "kind": row.kind,
        "data": row.data,
        "updated_at": _aware(row.updated_at).isoformat(),
        "deleted": row.deleted,
    }


def sync(
    session: Session, owner: str, records: list[dict[str, Any]], since: datetime | None
) -> dict[str, Any]:
    """Store the phone's changes (newest edit wins) and return what changed on the server since ``since``."""
    now = datetime.now(UTC)
    stored = 0
    for item in records:
        incoming = _aware(item["updated_at"])
        row = session.get(FarmRecord, (owner, item["id"]))
        if row is not None and _aware(row.updated_at) >= incoming:
            continue  # the server already has this edit or a newer one
        if row is None:
            row = FarmRecord(owner=owner, id=item["id"])
            session.add(row)
        row.kind = item["kind"]
        row.data = item["data"]
        row.updated_at = incoming
        row.deleted = bool(item.get("deleted", False))
        row.received_at = now
        stored += 1
    session.commit()
    query = select(FarmRecord).where(FarmRecord.owner == owner)
    if since is not None:
        query = query.where(FarmRecord.received_at > _aware(since))
    changed = [record_out(r) for r in session.scalars(query.order_by(FarmRecord.received_at))]
    return {"stored": stored, "records": changed, "server_time": now.isoformat()}


def save_photo(session: Session, owner: str, image: Image.Image) -> str:
    """Keep an EXIF-free copy (at most 1280 px) of a crop photo; return its id."""
    buffer = io.BytesIO()
    downscale(image, PHOTO_SIDE).save(buffer, "JPEG", quality=85, optimize=True)
    photo = FarmPhoto(id=uuid.uuid4().hex, owner=owner, image_jpeg=buffer.getvalue())
    session.add(photo)
    session.commit()
    return photo.id


def get_photo(session: Session, owner: str, photo_id: str) -> bytes | None:
    photo = session.get(FarmPhoto, photo_id)
    return photo.image_jpeg if photo is not None and photo.owner == owner else None

"""Reviewed interface strings for local languages (translator workflow; see db.Translation)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import get_session
from app.db import Translation

router = APIRouter(tags=["i18n"])

# Urdu (corrections to the machine-written Urdu), Shina (ISO 639-3 scl) and Balti (bft)
LOCAL_LANGS = {"ur": "Urdu", "scl": "Shina", "bft": "Balti"}


@router.get("/i18n/{lang}")
def strings(lang: str, session: Session = Depends(get_session)) -> dict:
    """Only strings a reviewer approved. An empty list means: no reviewed translation yet (the app falls back)."""
    if lang not in LOCAL_LANGS:
        raise HTTPException(404, "Unknown language.")
    rows = session.scalars(
        select(Translation).where(Translation.lang == lang, Translation.status == "reviewed")
    )
    drafts = session.scalar(
        select(func.count())
        .select_from(Translation)
        .where(Translation.lang == lang, Translation.status == "draft")
    )
    reviewed = {row.key: row.value for row in rows}
    return {
        "lang": lang,
        "language": LOCAL_LANGS[lang],
        "strings": reviewed,
        "reviewed": len(reviewed),
        "drafts": drafts,
    }

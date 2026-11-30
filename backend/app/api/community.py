"""Public market prices, the verified expert directory, and farmers' questions to experts.

Nothing here is invented: prices and experts exist only when staff entered them with a source or a
verification note; empty lists mean "none verified yet" and the app says exactly that."""

from __future__ import annotations

import io
import uuid

from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, Request, Response, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_session, get_settings
from app.api.predict import read_upload
from app.config import Settings
from app.db import Consultation, ConsultationPhoto, Expert, MarketPrice
from app.services import auth, farm
from app.services.images import ImageRejected, downscale, load_clean_image

router = APIRouter(tags=["community"])
MAX_PHOTOS = 3


def price_out(row: MarketPrice) -> dict:
    return {
        "id": row.id,
        "crop": row.crop,
        "market": row.market,
        "district": row.district,
        "price": row.price,
        "unit": row.unit,
        "currency": row.currency,
        "observed_on": row.observed_on.date().isoformat(),
        "source": row.source,
        "source_url": row.source_url,
    }


@router.get("/market")
def market(
    crop: str | None = None, district: str | None = None, session: Session = Depends(get_session)
) -> dict:
    """Latest verified price per crop and market, plus the full history for the price-history view."""
    query = select(MarketPrice).order_by(MarketPrice.observed_on.desc(), MarketPrice.id.desc())
    if crop:
        query = query.where(MarketPrice.crop == crop.strip().lower())
    if district:
        query = query.where(MarketPrice.district == district)
    rows = list(session.scalars(query))
    latest: dict[tuple[str, str, str], dict] = {}
    for row in rows:
        latest.setdefault((row.crop, row.market, row.unit), price_out(row))
    return {
        "latest": list(latest.values()),
        "history": [price_out(r) for r in rows[:500]],
        "crops": sorted({r.crop for r in session.scalars(select(MarketPrice))}),
        "note": "Prices are entered by CropDoc staff from the named source; they are not live market data.",
    }


def expert_out(row: Expert) -> dict:
    return {
        "id": row.id,
        "name": row.name,
        "title": row.title,
        "organisation": row.organisation,
        "district": row.district,
        "phone": row.phone,
        "email": row.email,
        "languages": row.languages,
        "verification": row.verification,
        "verified_on": row.verified_on.date().isoformat(),
    }


@router.get("/experts")
def experts(district: str | None = None, session: Session = Depends(get_session)) -> dict:
    query = select(Expert).where(Expert.active.is_(True)).order_by(Expert.district, Expert.name)
    if district:
        query = query.where(Expert.district == district)
    return {"items": [expert_out(e) for e in session.scalars(query)]}


def consultation_out(row: Consultation, photo_ids: list[str], staff: bool = False) -> dict:
    out = {
        "id": row.id,
        "district": row.district,
        "crop": row.crop,
        "question": row.question,
        "status": row.status,
        "answer": row.answer,
        "answered_by": row.answered_by,
        "created_at": row.created_at.isoformat(),
        "answered_at": row.answered_at.isoformat() if row.answered_at else None,
        "photos": photo_ids,
    }
    if staff:
        out["contact"] = row.contact
    return out


def _photo_ids(session: Session, consultation_id: str) -> list[str]:
    return list(
        session.scalars(
            select(ConsultationPhoto.id).where(ConsultationPhoto.consultation_id == consultation_id)
        )
    )


def _owner(key: str | None) -> str:
    try:
        return farm.owner_of(key)
    except farm.FarmKeyError as exc:
        raise HTTPException(401, str(exc)) from exc


@router.post("/consultations")
async def ask_expert(
    request: Request,
    question: str = Form(..., min_length=5, max_length=2000),
    crop: str = Form("", max_length=40),
    district: str = Form("", max_length=40),
    contact: str = Form("", max_length=80),
    photos: list[UploadFile] = File(default_factory=list),
    x_farm_key: str | None = Header(None),
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> dict:
    """A farmer sends a question (and up to 3 photos) to the experts; the farm key lets them read the answer."""
    owner = _owner(x_farm_key)
    if len(photos) > MAX_PHOTOS:
        raise HTTPException(422, f"At most {MAX_PHOTOS} photos.")
    images: list[bytes] = []
    for upload in photos:
        data = await read_upload(upload, settings.max_upload_bytes)
        try:
            clean = load_clean_image(data, settings.max_upload_bytes, settings.max_image_pixels)
        except ImageRejected as exc:
            raise HTTPException(exc.status_code, str(exc)) from exc
        buffer = io.BytesIO()
        downscale(clean, 1280).save(buffer, "JPEG", quality=85)
        images.append(buffer.getvalue())
    row = Consultation(
        id=uuid.uuid4().hex,
        owner=owner,
        question=question.strip(),
        crop=crop.strip(),
        district=district.strip(),
        contact=contact.strip(),
    )
    session.add(row)
    for data in images:
        session.add(ConsultationPhoto(id=uuid.uuid4().hex, consultation_id=row.id, image_jpeg=data))
    session.commit()
    request.app.state.metrics.add("consultations.asked")
    return consultation_out(row, _photo_ids(session, row.id))


@router.get("/consultations")
def my_consultations(x_farm_key: str | None = Header(None), session: Session = Depends(get_session)) -> dict:
    owner = _owner(x_farm_key)
    rows = session.scalars(
        select(Consultation).where(Consultation.owner == owner).order_by(Consultation.created_at.desc())
    )
    return {"items": [consultation_out(r, _photo_ids(session, r.id)) for r in rows]}


@router.get("/consultations/{consultation_id}/photos/{photo_id}")
def consultation_photo(
    consultation_id: str,
    photo_id: str,
    request: Request,
    x_farm_key: str | None = Header(None),
    session: Session = Depends(get_session),
):
    """The farmer who asked (farm key) or signed-in staff may see the photos."""
    row = session.get(Consultation, consultation_id)
    photo = session.get(ConsultationPhoto, photo_id)
    if row is None or photo is None or photo.consultation_id != consultation_id:
        raise HTTPException(404, "Photo not found.")
    staff = auth.user_for_token(session, request.cookies.get(auth.COOKIE))
    if staff is None:
        try:
            allowed = farm.owner_of(x_farm_key) == row.owner
        except farm.FarmKeyError:
            allowed = False
        if not allowed:
            raise HTTPException(404, "Photo not found.")
    return Response(
        photo.image_jpeg, media_type="image/jpeg", headers={"Cache-Control": "private, max-age=3600"}
    )

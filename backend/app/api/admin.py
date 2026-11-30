"""Admin API for signed-in staff. Each route states which roles may use it (administrators may use all).

admin       staff accounts, everything below
editor      market prices, experts, content reviews, approving translations
expert      answering farmers' questions
translator  proposing Shina, Balti and Urdu text (drafts)
"""

from __future__ import annotations

from datetime import UTC, date, datetime, time, timedelta

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.auth import require
from app.api.community import consultation_out, expert_out, price_out
from app.api.deps import get_diseases, get_session
from app.api.i18n import LOCAL_LANGS
from app.db import (
    Consultation,
    ConsultationPhoto,
    ContentReview,
    Expert,
    Feedback,
    MarketPrice,
    Scan,
    Translation,
    User,
)
from app.services import auth
from app.services.diseases import DiseaseLibrary

router = APIRouter(prefix="/admin", tags=["admin"])


# ------------------------------------------------------------------------------------------------ users
class NewUser(BaseModel):
    username: str = Field(..., min_length=3, max_length=40, pattern=r"^[A-Za-z0-9_.-]+$")
    name: str = Field("", max_length=80)
    role: str
    password: str = Field(..., min_length=auth.MIN_PASSWORD, max_length=200)

    @field_validator("role")
    @classmethod
    def known(cls, role: str) -> str:
        if role not in auth.ROLES:
            raise ValueError(f"role must be one of {sorted(auth.ROLES)}")
        return role


@router.get("/users")
def users(_: User = Depends(require("admin")), session: Session = Depends(get_session)) -> dict:
    return {
        "items": [auth.user_out(u) for u in session.scalars(select(User).order_by(User.username))],
        "roles": auth.ROLES,
    }


@router.post("/users")
def add_user(
    body: NewUser, _: User = Depends(require("admin")), session: Session = Depends(get_session)
) -> dict:
    if session.scalar(select(User).where(User.username == body.username.lower())):
        raise HTTPException(409, "This username exists already.")
    return auth.user_out(auth.create_user(session, body.username, body.password, body.role, body.name))


class UserChange(BaseModel):
    active: bool | None = None
    password: str | None = Field(None, min_length=auth.MIN_PASSWORD, max_length=200)


@router.post("/users/{user_id}")
def change_user(
    user_id: int,
    body: UserChange,
    me: User = Depends(require("admin")),
    session: Session = Depends(get_session),
) -> dict:
    user = session.get(User, user_id)
    if user is None:
        raise HTTPException(404, "User not found.")
    if body.active is not None:
        if user.id == me.id and not body.active:
            raise HTTPException(400, "You cannot switch off your own account.")
        user.active = body.active
    if body.password:
        user.password_hash = auth.hash_password(body.password)
    session.commit()
    return auth.user_out(user)


# ------------------------------------------------------------------------------------------------ market
class PriceIn(BaseModel):
    crop: str = Field(..., min_length=2, max_length=40)
    market: str = Field(..., min_length=2, max_length=80)
    district: str = Field("", max_length=40)
    price: float = Field(..., gt=0, lt=10_000_000)
    unit: str = Field(..., min_length=2, max_length=40)
    observed_on: date
    source: str = Field(..., min_length=3, max_length=200, description="Who published or reported this price")
    source_url: str = Field("", max_length=300)

    @field_validator("observed_on")
    @classmethod
    def not_future(cls, day: date) -> date:
        if day > date.today() + timedelta(days=1):
            raise ValueError("the date cannot be in the future")
        return day

    @field_validator("source_url")
    @classmethod
    def http_only(cls, url: str) -> str:
        if url and not url.startswith(("https://", "http://")):
            raise ValueError("the source link must start with https://")
        return url


@router.post("/market")
def add_price(
    body: PriceIn, me: User = Depends(require("editor")), session: Session = Depends(get_session)
) -> dict:
    row = MarketPrice(
        crop=body.crop.strip().lower(),
        market=body.market.strip(),
        district=body.district.strip(),
        price=body.price,
        unit=body.unit.strip(),
        observed_on=datetime.combine(body.observed_on, time(12, 0), tzinfo=UTC),
        source=body.source.strip(),
        source_url=body.source_url.strip(),
        entered_by=me.id,
    )
    session.add(row)
    session.commit()
    return price_out(row)


@router.delete("/market/{price_id}")
def delete_price(
    price_id: int, _: User = Depends(require("editor")), session: Session = Depends(get_session)
) -> dict:
    row = session.get(MarketPrice, price_id)
    if row is None:
        raise HTTPException(404, "Price not found.")
    session.delete(row)
    session.commit()
    return {"ok": True}


# ------------------------------------------------------------------------------------------------ experts
class ExpertIn(BaseModel):
    name: str = Field(..., min_length=3, max_length=80)
    title: str = Field("", max_length=120)
    organisation: str = Field("", max_length=120)
    district: str = Field(..., min_length=2, max_length=40)
    phone: str = Field("", max_length=40)
    email: str = Field("", max_length=120)
    languages: str = Field("", max_length=80)
    verification: str = Field(..., min_length=10, max_length=300, description="How the profile was verified")


@router.post("/experts")
def add_expert(
    body: ExpertIn, me: User = Depends(require("editor")), session: Session = Depends(get_session)
) -> dict:
    if not (body.phone or body.email):
        raise HTTPException(422, "Give at least a phone number or an e-mail address.")
    row = Expert(**body.model_dump(), verified_by=me.id)
    session.add(row)
    session.commit()
    return expert_out(row)


@router.delete("/experts/{expert_id}")
def remove_expert(
    expert_id: int, _: User = Depends(require("editor")), session: Session = Depends(get_session)
) -> dict:
    row = session.get(Expert, expert_id)
    if row is None:
        raise HTTPException(404, "Expert not found.")
    row.active = False  # kept for the record, hidden from farmers
    session.commit()
    return {"ok": True}


# ------------------------------------------------------------------------------------------------ consultations
@router.get("/consultations")
def consultations(
    status: str | None = None, _: User = Depends(require("expert")), session: Session = Depends(get_session)
) -> dict:
    query = select(Consultation).order_by(Consultation.created_at.desc()).limit(200)
    if status:
        query = query.where(Consultation.status == status)
    rows = list(session.scalars(query))
    photos: dict[str, list[str]] = {}
    for pid, cid in session.execute(
        select(ConsultationPhoto.id, ConsultationPhoto.consultation_id).where(
            ConsultationPhoto.consultation_id.in_([r.id for r in rows] or [""])
        )
    ):
        photos.setdefault(cid, []).append(pid)
    return {"items": [consultation_out(r, photos.get(r.id, []), staff=True) for r in rows]}


class AnswerIn(BaseModel):
    answer: str = Field(..., min_length=5, max_length=4000)


@router.post("/consultations/{consultation_id}/answer")
def answer(
    consultation_id: str,
    body: AnswerIn,
    request: Request,
    me: User = Depends(require("expert")),
    session: Session = Depends(get_session),
) -> dict:
    row = session.get(Consultation, consultation_id)
    if row is None:
        raise HTTPException(404, "Question not found.")
    row.answer = body.answer.strip()
    row.answered_by = me.name or me.username
    row.status = "answered"
    row.answered_at = datetime.now(UTC)
    session.commit()
    request.app.state.metrics.add("consultations.answered")
    return consultation_out(row, [], staff=True)


# ------------------------------------------------------------------------------------------------ translations
class TranslationIn(BaseModel):
    lang: str
    key: str = Field(..., min_length=2, max_length=120, pattern=r"^[A-Za-z0-9_.-]+$")
    value: str = Field(..., min_length=1, max_length=2000)

    @field_validator("lang")
    @classmethod
    def local(cls, lang: str) -> str:
        if lang not in LOCAL_LANGS:
            raise ValueError(f"lang must be one of {sorted(LOCAL_LANGS)}")
        return lang


@router.get("/translations/{lang}")
def translations(
    lang: str, _: User = Depends(require("translator", "editor")), session: Session = Depends(get_session)
) -> dict:
    if lang not in LOCAL_LANGS:
        raise HTTPException(404, "Unknown language.")
    rows = session.scalars(select(Translation).where(Translation.lang == lang).order_by(Translation.key))
    return {
        "items": [
            {"key": r.key, "value": r.value, "status": r.status, "author": r.author, "reviewer": r.reviewer}
            for r in rows
        ]
    }


@router.post("/translations")
def propose(
    body: TranslationIn,
    me: User = Depends(require("translator", "editor")),
    session: Session = Depends(get_session),
) -> dict:
    """A proposal is always a draft, even from a reviewer: approving is a separate step."""
    row = session.get(Translation, (body.lang, body.key)) or Translation(lang=body.lang, key=body.key)
    row.value = body.value.strip()
    row.status = "draft"
    row.author = me.username
    row.reviewer = None
    row.updated_at = datetime.now(UTC)
    session.merge(row)
    session.commit()
    return {"lang": body.lang, "key": body.key, "status": "draft"}


class ReviewIn(BaseModel):
    lang: str
    key: str
    approve: bool


@router.post("/translations/review")
def review(
    body: ReviewIn, me: User = Depends(require("editor")), session: Session = Depends(get_session)
) -> dict:
    row = session.get(Translation, (body.lang, body.key))
    if row is None:
        raise HTTPException(404, "Translation not found.")
    if row.author == me.username:
        raise HTTPException(403, "Someone else must review your own translation.")
    if body.approve:
        row.status, row.reviewer = "reviewed", me.username
    else:
        session.delete(row)
    session.commit()
    return {"lang": body.lang, "key": body.key, "status": "reviewed" if body.approve else "rejected"}


# ------------------------------------------------------------------------------------------------ content reviews
class ContentReviewIn(BaseModel):
    item: str = Field(..., pattern=r"^(disease|crop):[A-Za-z0-9_(),. -]+$")
    note: str = Field("", max_length=500)


@router.get("/content")
def content(
    _: User = Depends(require("editor", "expert")),
    session: Session = Depends(get_session),
    diseases: DiseaseLibrary = Depends(get_diseases),
) -> dict:
    reviews = {r.item: r for r in session.scalars(select(ContentReview))}
    items = []
    for class_id in diseases.entries:
        entry = diseases.get(class_id) or {}
        review_row = reviews.get(f"disease:{class_id}")
        items.append(
            {
                "item": f"disease:{class_id}",
                "title": f"{entry.get('disease', class_id)} ({entry.get('crop', '')})",
                "sources": entry.get("sources", []),
                "needs_review": entry.get("needs_review", True),
                "reviewed_by": review_row.reviewer if review_row else None,
                "reviewed_at": review_row.reviewed_at.isoformat() if review_row else None,
                "note": review_row.note if review_row else "",
            }
        )
    return {"items": items}


@router.post("/content/review")
def review_content(
    body: ContentReviewIn,
    me: User = Depends(require("editor", "expert")),
    session: Session = Depends(get_session),
) -> dict:
    row = session.get(ContentReview, body.item) or ContentReview(item=body.item)
    row.reviewer = me.name or me.username
    row.note = body.note.strip()
    row.reviewed_at = datetime.now(UTC)
    session.merge(row)
    session.commit()
    return {"item": body.item, "reviewed_by": row.reviewer}


# ------------------------------------------------------------------------------------------------ monitoring
@router.get("/stats")
def stats(
    request: Request, _: User = Depends(require("editor", "expert")), session: Session = Depends(get_session)
) -> dict:
    """Usage and quality signals. Database numbers are lasting; 'live' counters restart with the server."""
    since = datetime.now(UTC) - timedelta(days=30)
    per_day = session.execute(
        select(func.date(Scan.created_at), func.count())
        .where(Scan.created_at >= since)
        .group_by(func.date(Scan.created_at))
    ).all()
    by_status = dict(session.execute(select(Scan.status, func.count()).group_by(Scan.status)).all())
    feedback = dict(session.execute(select(Feedback.correct, func.count()).group_by(Feedback.correct)).all())
    consult = dict(
        session.execute(select(Consultation.status, func.count()).group_by(Consultation.status)).all()
    )
    return {
        "saved_scans": sum(by_status.values()),
        "saved_scans_by_status": by_status,
        "saved_scans_per_day": [{"day": str(day), "count": n} for day, n in per_day],
        "feedback": {"correct": feedback.get(True, 0), "incorrect": feedback.get(False, 0)},
        "consultations": consult,
        "market_prices": session.scalar(select(func.count()).select_from(MarketPrice)),
        "experts": session.scalar(select(func.count()).select_from(Expert).where(Expert.active.is_(True))),
        "translations": dict(
            session.execute(select(Translation.status, func.count()).group_by(Translation.status)).all()
        ),
        "live": request.app.state.metrics.snapshot(),
    }

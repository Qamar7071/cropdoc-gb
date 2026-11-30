"""Staff sign-in (administrators, editors, experts, translators). Farmers never need an account.

Intuition:
  * Passwords are never stored. We store a scrypt hash: a slow, salted one-way function, so even someone who
    copies the database cannot read passwords or test guesses quickly.
  * After sign-in the browser gets a long random session cookie (httpOnly, SameSite=Strict). The database keeps
    only its SHA-256, so a leaked database does not let anyone sign in.
  * Every request that changes something must also carry the header ``X-Requested-With: CropDoc``. Other web
    sites cannot add that header to a request, which blocks cross-site request forgery.
  * Roles decide what a person may do (see ROLES).
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import secrets
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.db import StaffSession, User

ROLES = {
    "admin": "Administrator: everything, including staff accounts",
    "editor": "Editor: market prices, experts, content reviews, approves translations",
    "expert": "Agriculture expert: answers farmers' questions",
    "translator": "Translator: proposes Shina, Balti and Urdu text (approved by an editor or administrator)",
}
SCRYPT = {"n": 2**14, "r": 8, "p": 1}
SESSION_DAYS = 7
COOKIE = "cropdoc_session"
CSRF_HEADER = "x-requested-with"
CSRF_VALUE = "CropDoc"
MIN_PASSWORD = 10


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, dklen=32, **SCRYPT)
    b64 = base64.b64encode
    return f"scrypt${SCRYPT['n']}${SCRYPT['r']}${SCRYPT['p']}${b64(salt).decode()}${b64(digest).decode()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        _, n, r, p, salt, digest = stored.split("$")
        expected = base64.b64decode(digest)
        actual = hashlib.scrypt(
            password.encode(), salt=base64.b64decode(salt), dklen=len(expected), n=int(n), r=int(r), p=int(p)
        )
    except (ValueError, TypeError):
        return False
    return hmac.compare_digest(actual, expected)


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def create_user(session: Session, username: str, password: str, role: str, name: str = "") -> User:
    if role not in ROLES:
        raise ValueError(f"role must be one of {sorted(ROLES)}")
    if len(password) < MIN_PASSWORD:
        raise ValueError(f"password must have at least {MIN_PASSWORD} characters")
    user = User(
        username=username.strip().lower(), name=name.strip(), role=role, password_hash=hash_password(password)
    )
    session.add(user)
    session.commit()
    return user


def authenticate(session: Session, username: str, password: str) -> User | None:
    user = session.scalar(select(User).where(User.username == username.strip().lower()))
    if user is None:
        verify_password(password, hash_password("timing-equaliser"))  # similar time for unknown users
        return None
    return user if user.active and verify_password(password, user.password_hash) else None


def start_session(session: Session, user: User) -> str:
    token = secrets.token_urlsafe(32)
    now = datetime.now(UTC)
    session.execute(delete(StaffSession).where(StaffSession.expires_at < now))  # tidy expired sessions
    session.add(
        StaffSession(
            token_hash=_token_hash(token), user_id=user.id, expires_at=now + timedelta(days=SESSION_DAYS)
        )
    )
    session.commit()
    return token


def user_for_token(session: Session, token: str | None) -> User | None:
    if not token:
        return None
    row = session.get(StaffSession, _token_hash(token))
    if row is None:
        return None
    expires = row.expires_at if row.expires_at.tzinfo else row.expires_at.replace(tzinfo=UTC)
    if expires < datetime.now(UTC):
        return None
    user = session.get(User, row.user_id)
    return user if user is not None and user.active else None


def end_session(session: Session, token: str | None) -> None:
    if token:
        session.execute(delete(StaffSession).where(StaffSession.token_hash == _token_hash(token)))
        session.commit()


def ensure_bootstrap_admin(session: Session, username: str | None, password: str | None) -> bool:
    """Create the first administrator from settings, only while there is no staff account at all."""
    if not username or not password or session.scalar(select(User.id).limit(1)) is not None:
        return False
    create_user(session, username, password, "admin", name="Administrator")
    return True


def user_out(user: User) -> dict:
    return {
        "id": user.id,
        "username": user.username,
        "name": user.name,
        "role": user.role,
        "active": user.active,
    }

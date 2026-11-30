"""Staff sign-in and the role checks used by the admin API (see services/auth.py)."""

from __future__ import annotations

from collections.abc import Callable

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.deps import get_session
from app.db import User
from app.services import auth

router = APIRouter(tags=["auth"])


def current_user(request: Request, session: Session = Depends(get_session)) -> User:
    user = auth.user_for_token(session, request.cookies.get(auth.COOKIE))
    if user is None:
        raise HTTPException(401, "Please sign in.")
    if request.method not in ("GET", "HEAD") and request.headers.get(auth.CSRF_HEADER) != auth.CSRF_VALUE:
        raise HTTPException(403, "Missing X-Requested-With header.")
    return user


def require(*roles: str) -> Callable[..., User]:
    """Dependency: the signed-in user must have one of ``roles`` (administrators may do everything)."""

    def check(user: User = Depends(current_user)) -> User:
        if user.role != "admin" and user.role not in roles:
            raise HTTPException(403, "Your role does not allow this.")
        return user

    return check


class Login(BaseModel):
    username: str = Field(..., min_length=1, max_length=40)
    password: str = Field(..., min_length=1, max_length=200)


@router.post("/auth/login")
def login(body: Login, request: Request, response: Response, session: Session = Depends(get_session)) -> dict:
    user = auth.authenticate(session, body.username, body.password)
    if user is None:
        raise HTTPException(401, "Wrong username or password.")
    token = auth.start_session(session, user)
    response.set_cookie(
        auth.COOKIE,
        token,
        max_age=auth.SESSION_DAYS * 86400,
        httponly=True,
        samesite="strict",
        secure=request.url.scheme == "https",
        path="/api",
    )
    return {"user": auth.user_out(user)}


@router.post("/auth/logout")
def logout(request: Request, response: Response, session: Session = Depends(get_session)) -> dict:
    auth.end_session(session, request.cookies.get(auth.COOKIE))
    response.delete_cookie(auth.COOKIE, path="/api")
    return {"ok": True}


@router.get("/auth/me")
def me(user: User = Depends(current_user)) -> dict:
    return {"user": auth.user_out(user), "roles": auth.ROLES}

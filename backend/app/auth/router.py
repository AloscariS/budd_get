"""Login, logout and appearance preferences."""

import secrets
import time
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.auth.models import LoginAttempt, LoginSession, User
from app.auth.service import DUMMY_HASH, current_user, digest, passwords
from app.budgeting.defaults import initialize_account
from app.core.config import settings
from app.core.database import get_db

router = APIRouter(prefix="/api/auth", tags=["account"])


class Credentials(BaseModel):
    username: str = Field(min_length=1, max_length=80)
    password: str = Field(min_length=1, max_length=1024)


class Appearance(BaseModel):
    theme: Literal["light", "dark", "system"]


@router.post("/login")
def login(
    data: Credentials,
    request: Request,
    response: Response,
    db: Session = Depends(get_db, scope="function"),
):
    """Create a revocable session after verifying credentials."""
    if request.headers.get("origin") != settings.app_origin:
        raise HTTPException(403, "Origine non consentita")
    now = int(time.time())
    # Account-based limiting cannot be bypassed by spoofing proxy headers.
    key = digest(data.username.lower())
    attempt = db.get(LoginAttempt, key)
    if attempt and now - attempt.window_start < 900 and attempt.count >= 10:
        raise HTTPException(429, "Troppi tentativi. Riprova tra 15 minuti.")
    if not attempt:
        attempt = LoginAttempt(key=key, count=0, window_start=now)
        db.add(attempt)
    if now - attempt.window_start >= 900:
        attempt.count, attempt.window_start = 0, now
    user = db.scalar(select(User).where(User.username == data.username))
    valid = passwords.verify(data.password, user.password_hash if user else DUMMY_HASH)
    if not user or not valid:
        attempt.count += 1
        db.commit()  # Persist failed attempts even though the request fails.
        raise HTTPException(401, "Nome utente o password errati")
    attempt.count = 0
    example_year = initialize_account(db, user.id)
    token, csrf = secrets.token_urlsafe(32), secrets.token_urlsafe(32)
    db.execute(delete(LoginSession).where(LoginSession.expires_at <= now))
    db.add(
        LoginSession(
            token_hash=digest(token),
            user_id=user.id,
            csrf_token=csrf,
            expires_at=now + 604800,
        )
    )
    response.set_cookie(
        "session",
        token,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        max_age=604800,
    )
    return {
        "username": user.username,
        "theme": user.theme,
        "csrf": csrf,
        "example_year": example_year,
    }


@router.get("/me")
def me(
    request: Request,
    user: User = Depends(current_user),
    db: Session = Depends(get_db, scope="function"),
):
    """Return account preferences and this session's CSRF token."""
    session = db.get(LoginSession, digest(request.cookies["session"]))
    return {"username": user.username, "theme": user.theme, "csrf": session.csrf_token}


@router.post("/logout")
def logout(
    request: Request,
    response: Response,
    user: User = Depends(current_user),
    db: Session = Depends(get_db, scope="function"),
):
    """Revoke the current session."""
    db.execute(
        delete(LoginSession).where(LoginSession.token_hash == digest(request.cookies["session"]))
    )
    response.delete_cookie("session")
    return {"ok": True}


@router.patch("/appearance")
def appearance(data: Appearance, user: User = Depends(current_user)):
    """Persist the account's theme across devices."""
    user.theme = data.theme
    return {"theme": user.theme}

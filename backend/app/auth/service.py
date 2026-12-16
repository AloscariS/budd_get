"""Password verification and authenticated request dependencies."""

import hashlib
import time

from fastapi import Depends, HTTPException, Request
from pwdlib import PasswordHash
from sqlalchemy.orm import Session

from app.auth.models import LoginSession, User
from app.core.config import settings
from app.core.database import get_db

passwords = PasswordHash.recommended()
DUMMY_HASH = passwords.hash("unused-timing-placeholder")


def digest(token: str) -> str:
    """Return a nonreversible identifier for a random session token."""
    return hashlib.sha256(token.encode()).hexdigest()


def current_user(request: Request, db: Session = Depends(get_db, scope="function")) -> User:
    """Authenticate a session and check origin and CSRF on mutations.

    Args:
        request: Incoming HTTP request.
        db: Request-scoped database session.

    Returns:
        The authenticated account.
    """
    session = db.get(LoginSession, digest(request.cookies.get("session", "")))
    if not session or session.expires_at <= int(time.time()):
        raise HTTPException(401, "Accedi per continuare")
    if request.method not in {"GET", "HEAD", "OPTIONS"}:
        if (
            request.headers.get("origin") != settings.app_origin
            or request.headers.get("x-csrf-token") != session.csrf_token
        ):
            raise HTTPException(403, "Richiesta non valida. Ricarica la pagina.")
    return db.get(User, session.user_id)

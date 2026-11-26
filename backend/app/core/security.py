"""Passwords, login tokens and "who is calling?" checks."""

import secrets
import time
from datetime import timedelta

import bcrypt
import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app import config
from app.core.clock import utcnow
from app.database import get_db
from app.models import User

bearer = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(password: str, password_hash: str) -> bool:
    return bcrypt.checkpw(password.encode(), password_hash.encode())


def create_token(user: User) -> str:
    """A login token, valid for JWT_HOURS hours."""
    payload = {
        "sub": str(user.id),
        "typ": "access",
        "exp": utcnow() + timedelta(hours=config.JWT_HOURS),
    }
    return jwt.encode(payload, config.JWT_SECRET, algorithm="HS256")


def create_ws_ticket(user: User) -> str:
    """A short-lived ticket for opening the live WebSocket.

    The browser puts it in the socket address, so it must not be the real login
    token (addresses can end up in server logs). It works once and only for a minute.
    """
    payload = {
        "sub": str(user.id),
        "typ": "ws",
        "jti": secrets.token_urlsafe(12),
        "exp": utcnow() + timedelta(seconds=config.WS_TICKET_SECONDS),
    }
    return jwt.encode(payload, config.JWT_SECRET, algorithm="HS256")


def read_token(token: str, kind: str = "access") -> int | None:
    """Return the user id inside a token, or None if the token is bad, expired or the wrong kind."""
    try:
        payload = jwt.decode(token, config.JWT_SECRET, algorithms=["HS256"])
        if payload.get("typ", "access") != kind:
            return None
        if kind == "ws":
            if payload["jti"] in _used_tickets:
                return None
            _used_tickets[payload["jti"]] = payload["exp"]
            _forget_old_tickets()
        return int(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        return None


_used_tickets: dict[str, int] = {}  # ticket id -> expiry, so a ticket works only once


def _forget_old_tickets():
    now = time.time()
    for key in [k for k, exp in _used_tickets.items() if exp < now]:
        _used_tickets.pop(key, None)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> User:
    """Used by routes that need a logged-in user."""
    if credentials is None:
        raise HTTPException(401, "Please log in")
    user_id = read_token(credentials.credentials)
    user = db.get(User, user_id) if user_id else None
    if user is None or not user.is_active:
        raise HTTPException(401, "Please log in again")
    if not user.is_approved:
        raise HTTPException(403, "Your trader account is waiting for admin approval")
    return user


def require_roles(*roles: str):
    """Make a dependency that only lets the given roles in."""

    def checker(user: User = Depends(get_current_user)) -> User:
        if user.role not in roles:
            raise HTTPException(403, "You are not allowed to do this")
        return user

    return checker

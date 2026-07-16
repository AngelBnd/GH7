"""Authentication: password hashing, opaque tokens, request dependencies.

Tokens are random and opaque; only sha256(token) is ever stored. Lookups are
by hash, so an attacker with DB read access cannot replay a session.
"""

from __future__ import annotations

import hashlib
import os
import secrets
import time
from collections import defaultdict, deque
from datetime import timedelta
from typing import Optional

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError, VerificationError, InvalidHashError
from fastapi import Cookie, Depends, Header, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from db import AuthSession, DeviceToken, SessionLocal, User, utcnow

SESSION_COOKIE = "safesignal_session"
SESSION_TTL = timedelta(days=30)
DEVICE_TOKEN_HEADER = "X-Device-Token"

COOKIE_SECURE = os.getenv("COOKIE_SECURE", "true").lower() != "false"

_hasher = PasswordHasher()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# --------------------------------------------------------------------------
# Passwords
# --------------------------------------------------------------------------

def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password_hash: str, password: str) -> bool:
    try:
        _hasher.verify(password_hash, password)
        return True
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


# A hash of a throwaway password. Verified against when an email doesn't exist
# so that sign-in takes the same time either way and can't be used to
# enumerate accounts by timing.
_DUMMY_HASH = _hasher.hash("safesignal-timing-equalizer")


def dummy_verify() -> None:
    try:
        _hasher.verify(_DUMMY_HASH, "wrong")
    except Exception:
        pass


# --------------------------------------------------------------------------
# Tokens
# --------------------------------------------------------------------------

def new_token() -> str:
    return secrets.token_urlsafe(32)


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def issue_auth_session(db: Session, user: User) -> str:
    token = new_token()
    db.add(
        AuthSession(
            token_hash=token_hash(token),
            user_id=user.id,
            expires_at=utcnow().replace(tzinfo=None) + SESSION_TTL,
        )
    )
    db.commit()
    return token


def issue_device_token(db: Session, user: User, label: str = "this browser") -> str:
    token = new_token()
    db.add(DeviceToken(token_hash=token_hash(token), user_id=user.id, label=label))
    db.commit()
    return token


# --------------------------------------------------------------------------
# Dependencies
# --------------------------------------------------------------------------

def _load_user(db: Session, user_id: int) -> Optional[User]:
    user = db.get(User, user_id)
    if user is None or user.deleted_at is not None:
        return None
    return user


def current_user(
    session_token: Optional[str] = Cookie(default=None, alias=SESSION_COOKIE),
    db: Session = Depends(get_db),
) -> User:
    if not session_token:
        raise HTTPException(status_code=401, detail="Not signed in")

    row = db.scalar(
        select(AuthSession).where(AuthSession.token_hash == token_hash(session_token))
    )
    now = utcnow().replace(tzinfo=None)
    if row is None or row.revoked_at is not None or row.expires_at < now:
        raise HTTPException(status_code=401, detail="Not signed in")

    user = _load_user(db, row.user_id)
    if user is None:
        raise HTTPException(status_code=401, detail="Not signed in")
    return user


def trigger_user(
    device_token: Optional[str] = Header(default=None, alias=DEVICE_TOKEN_HEADER),
    db: Session = Depends(get_db),
) -> Optional[User]:
    """Resolve the user for POST /trigger — WITHOUT requiring a sign-in.

    Returning None is a valid, supported outcome: an unpaired browser still
    triggers, and falls back to the default crisis resources. Someone in crisis
    must never hit a login wall. See flag 3.
    """
    if not device_token:
        return None
    row = db.scalar(
        select(DeviceToken).where(DeviceToken.token_hash == token_hash(device_token))
    )
    if row is None or row.revoked_at is not None:
        return None
    return _load_user(db, row.user_id)


# --------------------------------------------------------------------------
# Rate limiting
#
# In-memory sliding window. Adequate for a single-process deployment; it does
# NOT survive a restart and does NOT coordinate across workers. Move to Redis
# before running more than one uvicorn worker.
# --------------------------------------------------------------------------

_hits: dict[str, deque] = defaultdict(deque)


def rate_limit(key: str, limit: int, window_s: int) -> None:
    now = time.monotonic()
    q = _hits[key]
    while q and now - q[0] > window_s:
        q.popleft()
    if len(q) >= limit:
        raise HTTPException(
            status_code=429, detail="Too many attempts. Please wait a moment."
        )
    q.append(now)


def rate_limit_auth(request: Request, email: str) -> None:
    ip = request.client.host if request.client else "unknown"
    rate_limit(f"ip:{ip}", limit=20, window_s=300)
    rate_limit(f"email:{email.lower()}", limit=8, window_s=300)

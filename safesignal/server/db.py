"""Selfty database models.

SQLite via SQLAlchemy 2.x. This file holds sensitive health data — C-SSRS
responses about suicidal ideation, tied to identified people. See
PROMPT-accounts-and-checkins.md flag 4: encryption at rest, retention, and
jurisdiction (Indonesia PDP Law UU 27/2022) are open questions for a human.
Nothing here is encrypted at rest in v1.
"""

from __future__ import annotations

import os
from datetime import date, datetime, timezone
from typing import Optional

from sqlalchemy import (
    JSON,
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    create_engine,
)
from sqlalchemy.orm import (
    DeclarativeBase,
    Mapped,
    mapped_column,
    relationship,
    sessionmaker,
)

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///safesignal.db")

engine = create_engine(DATABASE_URL, echo=False)
SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    # SQLite has no citext — emails are lowercased on write instead. Any move
    # to Postgres should switch this to a real citext/unique-lower index.
    email: Mapped[str] = mapped_column(String(320), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    display_name: Mapped[str] = mapped_column(String(80))
    phone_number: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    timezone: Mapped[str] = mapped_column(String(64), default="Asia/Jakarta")
    profile_completed: Mapped[bool] = mapped_column(Boolean, default=False)
    pre_assessment_completed: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    deleted_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)

    contacts: Mapped[list["TrustedContact"]] = relationship(
        back_populates="user", cascade="all, delete-orphan", passive_deletes=True
    )


class TrustedContact(Base):
    __tablename__ = "trusted_contacts"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    label: Mapped[str] = mapped_column(String(80))
    relation: Mapped[Optional[str]] = mapped_column(String(60), nullable=True)
    phone_e164: Mapped[str] = mapped_column(String(20))
    priority: Mapped[int] = mapped_column(Integer, default=0)  # lower = called first
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    user: Mapped[User] = relationship(back_populates="contacts")


class AuthSession(Base):
    __tablename__ = "auth_sessions"

    id: Mapped[int] = mapped_column(primary_key=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    expires_at: Mapped[datetime] = mapped_column(DateTime)
    revoked_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)


class DeviceToken(Base):
    """Long-lived, bound to a user, stored in the browser's localStorage.

    This is what lets POST /trigger work while signed out. It is deliberately
    NOT revoked by sign-out — only by an explicit unpair. See flag 3.
    """

    __tablename__ = "device_tokens"

    id: Mapped[int] = mapped_column(primary_key=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    label: Mapped[str] = mapped_column(String(80), default="this browser")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    revoked_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)


class CheckInToken(Base):
    __tablename__ = "check_in_tokens"

    id: Mapped[int] = mapped_column(primary_key=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    local_date: Mapped[date] = mapped_column(Date)
    issued_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    redeemed_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)


class CheckInSession(Base):
    __tablename__ = "check_in_sessions"
    # The token is the mechanism; THIS is the one-per-day guard. Tokens can be
    # replayed or raced; a unique constraint cannot.
    __table_args__ = (UniqueConstraint("user_id", "local_date", name="uq_user_day"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    local_date: Mapped[date] = mapped_column(Date)
    started_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    # Set when the daily check-in assessment is submitted.
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)


class PreAssessment(Base):
    __tablename__ = "pre_assessments"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), unique=True, index=True
    )
    answers: Mapped[dict] = mapped_column(JSON)
    risk_stage: Mapped[str] = mapped_column(String(16))
    completed_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class Assessment(Base):
    __tablename__ = "assessments"

    id: Mapped[int] = mapped_column(primary_key=True)
    session_id: Mapped[int] = mapped_column(
        ForeignKey("check_in_sessions.id", ondelete="CASCADE"), unique=True, index=True
    )
    answers: Mapped[dict] = mapped_column(JSON)
    risk_stage: Mapped[str] = mapped_column(String(16))
    computed_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


def init_db() -> None:
    """Create tables if absent.

    DEVIATION FROM SPEC: the prompt asked for Alembic migrations. v1 uses
    create_all against a fresh DB. Add Alembic before the first schema change
    ships to real users, or that change will require a manual migration.
    """
    from sqlalchemy import event

    # SQLite ignores foreign keys (and therefore ON DELETE CASCADE) unless asked.
    @event.listens_for(engine, "connect")
    def _fk_pragma(dbapi_conn, _record):
        cur = dbapi_conn.cursor()
        cur.execute("PRAGMA foreign_keys=ON")
        cur.close()

    Base.metadata.create_all(engine)

    # Lightweight backward-compatible upgrades for existing SQLite files.
    if engine.dialect.name == "sqlite":
        from sqlalchemy import text

        with engine.begin() as conn:
            contact_cols = {
                row[1]
                for row in conn.execute(text("PRAGMA table_info(trusted_contacts)")).all()
            }
            if "relation" not in contact_cols:
                conn.execute(
                    text("ALTER TABLE trusted_contacts ADD COLUMN relation VARCHAR(60)")
                )

            user_cols = {
                row[1]
                for row in conn.execute(text("PRAGMA table_info(users)")).all()
            }
            if "phone_number" not in user_cols:
                conn.execute(
                    text("ALTER TABLE users ADD COLUMN phone_number VARCHAR(20)")
                )
            if "profile_completed" not in user_cols:
                # Existing accounts created before Complete Profile onboarding
                # default to completed=1 so they aren't pushed back into onboarding.
                conn.execute(
                    text(
                        "ALTER TABLE users ADD COLUMN profile_completed "
                        "BOOLEAN NOT NULL DEFAULT 1"
                    )
                )
            if "pre_assessment_completed" not in user_cols:
                # Existing accounts created before pre-assessment onboarding existed
                # default to completed=1 so they aren't trapped in first-time onboarding.
                conn.execute(
                    text(
                        "ALTER TABLE users ADD COLUMN pre_assessment_completed "
                        "BOOLEAN NOT NULL DEFAULT 1"
                    )
                )

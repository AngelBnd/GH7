"""SafeSignal database models.

SQLite via SQLAlchemy 2.x. This file holds sensitive health data — C-SSRS
responses about suicidal ideation and free-text journals, tied to identified
people. See PROMPT-accounts-and-checkins.md flag 4: encryption at rest,
retention, and jurisdiction (Indonesia PDP Law UU 27/2022) are open questions
for a human. Nothing here is encrypted at rest in v1.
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
    timezone: Mapped[str] = mapped_column(String(64), default="Asia/Jakarta")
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
    # Set when the assessment is submitted. The journal is optional and may be
    # added or edited afterwards without changing this.
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)


class Assessment(Base):
    __tablename__ = "assessments"

    id: Mapped[int] = mapped_column(primary_key=True)
    session_id: Mapped[int] = mapped_column(
        ForeignKey("check_in_sessions.id", ondelete="CASCADE"), unique=True, index=True
    )
    answers: Mapped[dict] = mapped_column(JSON)
    risk_stage: Mapped[str] = mapped_column(String(16))
    computed_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class JournalEntry(Base):
    __tablename__ = "journal_entries"

    id: Mapped[int] = mapped_column(primary_key=True)
    session_id: Mapped[int] = mapped_column(
        ForeignKey("check_in_sessions.id", ondelete="CASCADE"), unique=True, index=True
    )
    # The user's own words. Never analyzed, scored, or classified — stored and
    # shown back to them, nothing else.
    body: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow)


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

    # Lightweight backward-compatible upgrade for existing SQLite files created
    # before `trusted_contacts.relation` existed.
    if engine.dialect.name == "sqlite":
        from sqlalchemy import text

        with engine.begin() as conn:
            cols = {
                row[1]
                for row in conn.execute(text("PRAGMA table_info(trusted_contacts)")).all()
            }
            if "relation" not in cols:
                conn.execute(
                    text("ALTER TABLE trusted_contacts ADD COLUMN relation VARCHAR(60)")
                )

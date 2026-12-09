"""Selfty backend.

Crisis path (must never regress):
  POST /trigger  — log, then call + SMS the caller's contacts via Twilio.
                   Works SIGNED OUT via a device token. ACKs immediately.
  POST /cancel   — log a cancellation; safe after the alert completed.
  WS   /ws       — live status lines pushed to the web app.

Accounts / daily check-in:
  /auth/*, /me/*, /dashboard, /checkin/*, /sessions/*

Design notes:
  * The web app shows grounding content locally and never waits on this
    server; /trigger ACKs immediately and does Twilio work in the background.
  * Missing Twilio credentials => SIMULATION mode: everything logs and streams,
    no real calls. Keeps end-to-end testing possible without credentials.
"""

from __future__ import annotations

import asyncio
import calendar
import json
import os
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Optional
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from datetime import datetime, timezone
UTC = timezone.utc

from dotenv import load_dotenv
from email_validator import EmailNotValidError, validate_email
from fastapi import Depends, FastAPI, HTTPException, Request, Response, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

import sys
print("Python executable:", sys.executable)

import auth as auth_mod
from assessment import (
    QUESTIONS,
    Q6_FOLLOW_UP,
    RESULT_COPY,
    Answers,
    applicable_questions,
    risk_stage,
)
from db import (
    Assessment,
    AuthSession,
    CheckInSession,
    CheckInToken,
    DeviceToken,
    PreAssessment,
    SessionLocal,
    TrustedContact,
    User,
    init_db,
    utcnow,
)
from phone import InvalidPhoneNumber, normalize_e164

load_dotenv()

EVENTS_LOG = Path(os.getenv("EVENTS_LOG_PATH", "events.log"))

TWILIO_ACCOUNT_SID = os.getenv("TWILIO_ACCOUNT_SID", "").strip()
TWILIO_AUTH_TOKEN = os.getenv("TWILIO_AUTH_TOKEN", "").strip()
TWILIO_FROM_NUMBER = os.getenv("TWILIO_FROM_NUMBER", "").strip()


def _twilio_configured() -> bool:
    """All three present, and the from-number is actually dialable.

    A junk from-number (e.g. a stray dotenv comment) must degrade to simulation
    mode rather than firing real calls from a nonsense caller ID.
    """
    if not (TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN and TWILIO_FROM_NUMBER):
        return False
    try:
        normalize_e164(TWILIO_FROM_NUMBER)
        return True
    except InvalidPhoneNumber:
        return False


SIMULATION_MODE = not _twilio_configured()

# ---------------------------------------------------------------------------
# Crisis resources
#
# 119 ext. 8 (Kemenkes / SEJIWA) is DISPLAYED for the user to dial from their
# own handset — it is deliberately NOT dialed by Twilio. Three reasons, any one
# of which is disqualifying:
#   1. `119` is a national short code, not an E.164 number. Twilio Programmable
#      Voice dials E.164 destinations.
#   2. Twilio blocks emergency-services dialing outside separately-provisioned
#      products with registered-address requirements. 119 is Indonesia's health
#      emergency line.
#   3. `ext. 8` is a DTMF tone sent after an IVR answers, not part of the
#      number — it would need <Play digits="8"/> timed against a menu we
#      neither control nor can test without calling a live emergency line.
# Routing it through the user's own dialer sidesteps all three.
#
# UNVERIFIED: 119 ext. 8 launched as SEJIWA, a COVID-era psychological support
# line. Its current availability and hours must be confirmed against a current
# Kemenkes source before this ships. See flag 1.
# ---------------------------------------------------------------------------
CRISIS_LINE_DISPLAY = os.getenv("CRISIS_LINE_DISPLAY", "119 ext. 8")
CRISIS_LINE_TEL = os.getenv("CRISIS_LINE_TEL", "119")
CRISIS_LINE_NOTE = os.getenv(
    "CRISIS_LINE_NOTE",
    "Kemenkes crisis support — press 8 after the call connects.",
)


def crisis_resources() -> list[dict]:
    """Shown on every assessment result and in the grounding overlay.

    Every stage sees these, including "none". Only prominence changes.
    """
    return [
        {
            "label": CRISIS_LINE_DISPLAY,
            "tel": CRISIS_LINE_TEL,
            "note": CRISIS_LINE_NOTE,
        }
    ]


# Spoken on the outbound call. Keep this plain-language, calm, and
# non-clinical. Any wording change should be a deliberate, reviewed decision.
VOICE_MESSAGE = (
    "Hello. This is an automated message from Selfty. "
    "Someone who trusts you pressed their Selfty button just now, "
    "and could use your support. Please reach out to them as soon as you can. "
    "Repeating: your contact pressed their Selfty button and could use "
    "your support. Please reach out to them soon."
)

SMS_MESSAGE = (
    "Selfty: your contact pressed their Selfty button at {time} "
    "and could use your support. Please reach out to them soon.{location}"
)


def contact_list(user: Optional[User]) -> list[dict]:
    """Who gets called, in order.

    DELIBERATE ORDERING DECISION — do not change silently.

    Current behavior, per "if not, then the call defaults to the Indonesian
    hotline": the user's trusted contacts in priority order; and ONLY if they
    have none do we fall back to CRISIS_LINE_NUMBER (an optional, dialable
    E.164 line). This is "fallback" semantics, not "always also call the crisis
    line" — the two are meaningfully different products and this one is a
    reviewable choice, not an accident. See flag 2.

    Note the fallback is usually EMPTY: 119 is not Twilio-dialable (see above),
    so a user with no trusted contacts gets crisis_resources() on screen rather
    than a placed call. That is the intended graceful degradation.

    Direct emergency-services dialing stays out: VoIP emergency calling carries
    legal/regulatory requirements (registered address, callback number) that
    must be a visible, reviewed decision.
    """
    contacts: list[dict] = []

    if user is not None:
        with SessionLocal() as db:
            rows = db.scalars(
                select(TrustedContact)
                .where(TrustedContact.user_id == user.id)
                .order_by(TrustedContact.priority, TrustedContact.id)
            ).all()
        contacts = [{"label": r.label, "number": r.phone_e164} for r in rows]

    if not contacts:
        fallback = (os.getenv("CRISIS_LINE_NUMBER") or "").strip()
        if fallback:
            # Never hand an unvalidated env var to the dialer. A malformed
            # value here is a config error, not a number — fail loudly in the
            # log rather than calling something nonsensical.
            try:
                contacts.append(
                    {"label": "the crisis line", "number": normalize_e164(fallback)}
                )
            except InvalidPhoneNumber:
                log_event(
                    "config_error",
                    {
                        "error": "CRISIS_LINE_NUMBER is not a dialable E.164 number",
                        "value": fallback,
                    },
                )

    return contacts


# --------------------------------------------------------------------------
# Audit log (JSON lines)
# --------------------------------------------------------------------------

def log_event(kind: str, detail: dict) -> None:
    record = {"ts": datetime.now(timezone.utc).isoformat(), "kind": kind, **detail}
    with EVENTS_LOG.open("a", encoding="utf-8") as f:
        f.write(json.dumps(record, ensure_ascii=False, default=str) + "\n")


def purge_user_from_log(user_id: int) -> None:
    """Rewrite events.log without this user's records (account deletion)."""
    if not EVENTS_LOG.exists():
        return
    kept = []
    with EVENTS_LOG.open("r", encoding="utf-8") as f:
        for line in f:
            try:
                if json.loads(line).get("user_id") == user_id:
                    continue
            except json.JSONDecodeError:
                pass
            kept.append(line)
    with EVENTS_LOG.open("w", encoding="utf-8") as f:
        f.writelines(kept)


# --------------------------------------------------------------------------
# WebSocket fan-out
# --------------------------------------------------------------------------

class ConnectionManager:
    def __init__(self) -> None:
        self.active: list[WebSocket] = []

    async def connect(self, ws: WebSocket) -> None:
        await ws.accept()
        self.active.append(ws)

    def disconnect(self, ws: WebSocket) -> None:
        if ws in self.active:
            self.active.remove(ws)

    async def broadcast(self, text: str) -> None:
        for ws in list(self.active):
            try:
                await ws.send_text(text)
            except Exception:
                self.disconnect(ws)


manager = ConnectionManager()

# Set by /cancel; checked between contact attempts so a fast cancel can stop
# contacts that haven't been reached yet. One alert at a time is assumed
# (single-user device); a multi-tenant version would key this per alert_id.
cancel_requested = asyncio.Event()


# --------------------------------------------------------------------------
# Twilio
# --------------------------------------------------------------------------

def _twilio_client():
    from twilio.rest import Client  # lazy: simulation mode needs no package config
    return Client(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN)


def place_call(number: str) -> str:
    client = _twilio_client()
    twiml = f'<Response><Say voice="alice">{VOICE_MESSAGE}</Say></Response>'
    return client.calls.create(to=number, from_=TWILIO_FROM_NUMBER, twiml=twiml).sid


def send_sms(number: str, body: str) -> str:
    client = _twilio_client()
    return client.messages.create(to=number, from_=TWILIO_FROM_NUMBER, body=body).sid


def build_sms(trigger: "TriggerPayload") -> str:
    when = trigger.triggered_at or datetime.now(timezone.utc).isoformat()
    location = ""
    if trigger.location and "lat" in trigger.location and "lon" in trigger.location:
        lat, lon = trigger.location["lat"], trigger.location["lon"]
        location = f" Approximate location: https://maps.google.com/?q={lat},{lon}"
    return SMS_MESSAGE.format(time=when, location=location)


# --------------------------------------------------------------------------
# Alert worker
# --------------------------------------------------------------------------

async def notify_contacts(trigger: "TriggerPayload", user_id: Optional[int]) -> None:
    """Call + SMS every configured contact, continuing past failures."""
    user = None
    if user_id is not None:
        with SessionLocal() as db:
            user = db.get(User, user_id)

    contacts = contact_list(user)
    if not contacts:
        await manager.broadcast(
            f"No trusted contacts are set up yet. You can call "
            f"{CRISIS_LINE_DISPLAY} from this screen right now."
        )
        log_event("no_contacts", {"alert_id": trigger.alert_id, "user_id": user_id})
        return

    if SIMULATION_MODE:
        await manager.broadcast(
            "Server is in simulation mode (no Twilio credentials) — "
            "no real calls will be placed."
        )

    sms_body = build_sms(trigger)
    any_success = False

    for contact in contacts:
        if cancel_requested.is_set():
            await manager.broadcast(f"Alert cancelled — skipping {contact['label']}.")
            log_event(
                "contact_skipped",
                {
                    "alert_id": trigger.alert_id,
                    "user_id": user_id,
                    "contact": contact["label"],
                    "reason": "cancelled",
                },
            )
            continue

        await manager.broadcast(f"Reaching out to {contact['label']}…")

        for channel, action in (
            ("call", place_call),
            ("sms", lambda n: send_sms(n, sms_body)),
        ):
            try:
                if SIMULATION_MODE:
                    sid = f"SIMULATED-{channel}"
                    await asyncio.sleep(0.5)  # keep the status feed readable
                else:
                    # Twilio SDK is blocking — keep it off the event loop.
                    sid = await asyncio.to_thread(action, contact["number"])
                any_success = True
                log_event(
                    f"{channel}_placed",
                    {
                        "alert_id": trigger.alert_id,
                        "user_id": user_id,
                        "contact": contact["label"],
                        "sid": sid,
                    },
                )
                verb = "Phone call placed to" if channel == "call" else "Text message sent to"
                await manager.broadcast(f"{verb} {contact['label']}.")
            except Exception as exc:  # noqa: BLE001 — one failure must never
                                      # stop the remaining contacts/channels
                log_event(
                    f"{channel}_failed",
                    {
                        "alert_id": trigger.alert_id,
                        "user_id": user_id,
                        "contact": contact["label"],
                        "error": str(exc),
                    },
                )
                noun = "phone call to" if channel == "call" else "text message to"
                await manager.broadcast(
                    f"Couldn't complete the {noun} {contact['label']} — "
                    "trying the next step."
                )

    if any_success:
        await manager.broadcast("All contact steps finished.")
    else:
        await manager.broadcast(
            f"None of the contact steps went through. If you can, please call "
            f"someone you trust, or {CRISIS_LINE_DISPLAY}, directly."
        )
    log_event(
        "alert_finished",
        {
            "alert_id": trigger.alert_id,
            "user_id": user_id,
            "any_success": any_success,
            "cancelled": cancel_requested.is_set(),
        },
    )


# --------------------------------------------------------------------------
# Schemas
# --------------------------------------------------------------------------

class ContactIn(BaseModel):
    label: str = Field(min_length=1, max_length=80)
    phone: str
    relation: Optional[str] = Field(default=None, max_length=60)
    priority: int = 0


class ContactUpdate(BaseModel):
    label: Optional[str] = Field(default=None, min_length=1, max_length=80)
    phone: Optional[str] = None
    relation: Optional[str] = Field(default=None, max_length=60)
    priority: Optional[int] = None


class ContactReorderPayload(BaseModel):
    contact_ids: list[int]


class ProfileUpdatePayload(BaseModel):
    display_name: Optional[str] = Field(default=None, min_length=1, max_length=80)
    phone_number: Optional[str] = Field(default=None, max_length=30)
    timezone: Optional[str] = Field(default=None, min_length=1, max_length=64)


class SignupPayload(BaseModel):
    email: str
    password: str
    display_name: str = Field(min_length=1, max_length=80)
    phone_number: Optional[str] = Field(default=None, max_length=30)
    timezone: str = "Asia/Jakarta"
    contacts: list[ContactIn] = []   # skippable — see /auth/signup


class SigninPayload(BaseModel):
    email: str
    password: str


class TriggerPayload(BaseModel):
    alert_id: Optional[str] = None
    source: Optional[str] = None          # "button" | "manual"
    triggered_at: Optional[str] = None
    location: Optional[dict] = None       # {lat, lon, accuracy_m} or null


class CancelPayload(BaseModel):
    alert_id: Optional[str] = None


class CheckInPayload(BaseModel):
    token: str


class AssessmentPayload(BaseModel):
    q1: bool
    q2: bool
    q3: Optional[bool] = None
    q4: Optional[bool] = None
    q5: Optional[bool] = None
    q6: Optional[bool] = None
    q6_past_3_months: Optional[bool] = None


# --------------------------------------------------------------------------
# App
# --------------------------------------------------------------------------

app = FastAPI(title="Selfty server")

# Cookie auth means credentials cross the origin boundary, so "*" cannot ship.
# Serve the PWA and this API from the same registrable domain.
_origins = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", "http://localhost:8080").split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_origins,
    allow_credentials=True,
    # Please do not modify the options here, keep the allowed methods always a *, PLEASE.
    allow_methods=["*"], 
    allow_headers=["*"],
)

@app.options("/{path:path}")
async def options_handler(request: Request):
    return Response(status_code=200)


@app.on_event("startup")
def _startup() -> None:
    init_db()


def user_local_date(user: User) -> date:
    try:
        tz = ZoneInfo(user.timezone)
    except (ZoneInfoNotFoundError, ValueError):
        tz = UTC
    return datetime.now(tz).date()

def _set_session_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        auth_mod.SESSION_COOKIE,
        token,
        httponly=True,
        secure=auth_mod.COOKIE_SECURE,
        samesite="lax",
        max_age=int(auth_mod.SESSION_TTL.total_seconds()),
        path="/",
    )


# ---- Auth -----------------------------------------------------------------

def _add_months(d: date, months: int) -> date:
    """Add calendar months while clamping day-of-month (e.g. Jan 31 + 1m -> Feb 28/29)."""
    total = (d.year * 12 + (d.month - 1)) + months
    year, month_zero = divmod(total, 12)
    month = month_zero + 1
    last_day = calendar.monthrange(year, month)[1]
    return date(year, month, min(d.day, last_day))


def _subscription_for(user: User) -> dict:
    """Netflix-style active subscription metadata derived from account creation date.

    All registered/signed-in Selfty accounts are assumed to hold an active,
    on-time monthly subscription.
    """
    try:
        tz = ZoneInfo(user.timezone)
    except (ZoneInfoNotFoundError, ValueError):
        tz = UTC

    created = user.created_at or utcnow()
    if created.tzinfo is None:
        created = created.replace(tzinfo=UTC)
    member_since = created.astimezone(tz).date()
    today = user_local_date(user)

    # Advance monthly cycle until strictly after today (at least +1 month from member_since).
    months = 1
    next_billing = _add_months(member_since, months)
    while next_billing <= today:
        months += 1
        next_billing = _add_months(member_since, months)

    return {
        "status": "active",
        "is_active": True,
        "plan_name": "Selfty Basic",
        "billing_cycle": "Monthly Plan",
        "member_since": str(member_since),
        "next_billing_date": str(next_billing),
    }


def _user_public(user: User) -> dict:
    return {
        "id": user.id,
        "email": user.email,
        "display_name": user.display_name,
        "phone_number": user.phone_number,
        "timezone": user.timezone,
        "created_at": user.created_at.isoformat() if user.created_at else None,
        "profile_completed": bool(user.profile_completed),
        "pre_assessment_completed": bool(user.pre_assessment_completed),
        "subscription": _subscription_for(user),
    }


def _auth_error(status_code: int, code: str, detail: str) -> JSONResponse:
    return JSONResponse(status_code=status_code, content={"code": code, "detail": detail})


def _validate_and_normalize_email(raw: str) -> Optional[str]:
    cleaned = (raw or "").strip()
    if not cleaned:
        return None
    try:
        return validate_email(cleaned, check_deliverability=False).normalized.lower()
    except EmailNotValidError:
        return None


def _validate_password_rules(password: str) -> Optional[str]:
    if (
        not password
        or len(password) < 8
        or len(password) > 200
        or not any(ch.isdigit() for ch in password)
        or not any(not ch.isalnum() and not ch.isspace() for ch in password)
    ):
        return (
            "Password must be at least 8 characters and include at least "
            "1 number and 1 symbol."
        )
    return None


@app.post("/auth/signup")
def signup(
    payload: SignupPayload,
    request: Request,
    response: Response,
    db: Session = Depends(auth_mod.get_db),
):
    email = _validate_and_normalize_email(payload.email)
    if not email:
        return _auth_error(422, "invalid_email", "Please enter a valid e-mail address.")

    auth_mod.rate_limit_auth(request, email)

    pw_err = _validate_password_rules(payload.password)
    if pw_err:
        return _auth_error(422, "weak_password", pw_err)

    if db.scalar(select(User).where(User.email == email)):
        return _auth_error(
            409,
            "email_already_registered",
            "This e-mail is already registered. Please log in instead.",
        )

    try:
        ZoneInfo(payload.timezone)
    except (ZoneInfoNotFoundError, ValueError):
        raise HTTPException(status_code=422, detail="Unknown timezone.")

    normalized_user_phone = None
    if payload.phone_number is not None and payload.phone_number.strip():
        try:
            normalized_user_phone = normalize_e164(payload.phone_number)
        except InvalidPhoneNumber as e:
            raise HTTPException(status_code=422, detail=str(e))

    # Normalize every contact before creating anything, so a bad number doesn't
    # leave a half-made account behind.
    normalized = []
    for c in payload.contacts:
        try:
            rel = c.relation.strip() if c.relation else None
            normalized.append((c.label, normalize_e164(c.phone), rel or None, c.priority))
        except InvalidPhoneNumber as e:
            raise HTTPException(status_code=422, detail=str(e))

    user = User(
        email=email,
        password_hash=auth_mod.hash_password(payload.password),
        display_name=payload.display_name,
        phone_number=normalized_user_phone,
        timezone=payload.timezone,
        profile_completed=bool(normalized_user_phone),
        pre_assessment_completed=False,
    )
    db.add(user)
    db.flush()

    for label, e164, rel, priority in normalized:
        db.add(
            TrustedContact(
                user_id=user.id,
                label=label,
                relation=rel,
                phone_e164=e164,
                priority=priority,
            )
        )
    db.commit()

    token = auth_mod.issue_auth_session(db, user)
    _set_session_cookie(response, token)
    device_token = auth_mod.issue_device_token(db, user)

    log_event("signup", {"user_id": user.id, "contacts": len(normalized)})
    return {
        "user": _user_public(user),
        "device_token": device_token,
        "contacts_configured": len(normalized),
    }


@app.post("/auth/signin")
def signin(
    payload: SigninPayload,
    request: Request,
    response: Response,
    db: Session = Depends(auth_mod.get_db),
):
    email = _validate_and_normalize_email(payload.email)
    if not email:
        return _auth_error(422, "invalid_email", "Please enter a valid e-mail address.")

    auth_mod.rate_limit_auth(request, email)

    user = db.scalar(select(User).where(User.email == email))
    if user is None or user.deleted_at is not None:
        auth_mod.dummy_verify()
        return _auth_error(
            401,
            "account_not_registered",
            "No account is registered with this e-mail address.",
        )
    if not auth_mod.verify_password(user.password_hash, payload.password):
        return _auth_error(
            401,
            "incorrect_password",
            "The password you entered is incorrect. Please try again.",
        )

    token = auth_mod.issue_auth_session(db, user)   # fresh token on every sign-in
    _set_session_cookie(response, token)
    device_token = auth_mod.issue_device_token(db, user)

    return {
        "user": _user_public(user),
        "device_token": device_token,
    }


@app.post("/auth/signout")
def signout(
    response: Response,
    db: Session = Depends(auth_mod.get_db),
    user: User = Depends(auth_mod.current_user),
):
    # Revoke auth sessions only. Device tokens deliberately survive sign-out —
    # the panic button must keep working. Unpair explicitly to revoke those.
    for row in db.scalars(
        select(AuthSession).where(
            AuthSession.user_id == user.id, AuthSession.revoked_at.is_(None)
        )
    ).all():
        row.revoked_at = utcnow().replace(tzinfo=None)
    db.commit()
    response.delete_cookie(auth_mod.SESSION_COOKIE, path="/")
    return {"status": "signed_out"}


@app.get("/me")
def me(user: User = Depends(auth_mod.current_user)):
    return _user_public(user)


@app.patch("/me")
def update_me(
    payload: ProfileUpdatePayload,
    db: Session = Depends(auth_mod.get_db),
    user: User = Depends(auth_mod.current_user),
):
    if payload.display_name is not None:
        cleaned = payload.display_name.strip()
        if not cleaned:
            raise HTTPException(status_code=422, detail="Display name cannot be empty.")
        user.display_name = cleaned
    if payload.phone_number is not None:
        if not payload.phone_number.strip():
            raise HTTPException(
                status_code=422,
                detail="Phone number is required and cannot be blank.",
            )
        try:
            user.phone_number = normalize_e164(payload.phone_number)
        except InvalidPhoneNumber as e:
            raise HTTPException(status_code=422, detail=str(e))
    if payload.timezone is not None:
        try:
            ZoneInfo(payload.timezone)
        except (ZoneInfoNotFoundError, ValueError):
            raise HTTPException(status_code=422, detail="Unknown timezone.")
        user.timezone = payload.timezone
    if user.display_name and user.display_name.strip() and user.phone_number:
        user.profile_completed = True
    db.commit()
    return _user_public(user)


@app.delete("/me")
def delete_me(
    response: Response,
    db: Session = Depends(auth_mod.get_db),
    user: User = Depends(auth_mod.current_user),
):
    """Real deletion, not a soft delete — rows are gone, log lines are gone."""
    user_id = user.id
    db.delete(user)   # cascades to contacts, pre-assessment, sessions, assessments
    db.commit()
    purge_user_from_log(user_id)
    response.delete_cookie(auth_mod.SESSION_COOKIE, path="/")
    return {"status": "deleted"}


@app.post("/me/device-token")
def mint_device_token(
    db: Session = Depends(auth_mod.get_db), user: User = Depends(auth_mod.current_user)
):
    return {"device_token": auth_mod.issue_device_token(db, user)}


@app.post("/me/unpair")
def unpair(
    db: Session = Depends(auth_mod.get_db), user: User = Depends(auth_mod.current_user)
):
    for row in db.scalars(
        select(DeviceToken).where(
            DeviceToken.user_id == user.id, DeviceToken.revoked_at.is_(None)
        )
    ).all():
        row.revoked_at = utcnow().replace(tzinfo=None)
    db.commit()
    return {"status": "unpaired"}


# ---- Contacts --------------------------------------------------------------

def _contacts_of(db: Session, user: User) -> list[dict]:
    rows = db.scalars(
        select(TrustedContact)
        .where(TrustedContact.user_id == user.id)
        .order_by(TrustedContact.priority, TrustedContact.id)
    ).all()
    return [
        {
            "id": r.id,
            "label": r.label,
            "relation": r.relation or "",
            "phone_e164": r.phone_e164,
            "priority": r.priority,
        }
        for r in rows
    ]


@app.get("/me/contacts")
def list_contacts(
    db: Session = Depends(auth_mod.get_db), user: User = Depends(auth_mod.current_user)
):
    return {"contacts": _contacts_of(db, user)}


@app.post("/me/contacts")
def add_contact(
    payload: ContactIn,
    db: Session = Depends(auth_mod.get_db),
    user: User = Depends(auth_mod.current_user),
):
    try:
        e164 = normalize_e164(payload.phone)
    except InvalidPhoneNumber as e:
        raise HTTPException(status_code=422, detail=str(e))
    rel = payload.relation.strip() if payload.relation else None
    row = TrustedContact(
        user_id=user.id,
        label=payload.label.strip(),
        relation=rel or None,
        phone_e164=e164,
        priority=payload.priority,
    )
    db.add(row)
    db.commit()
    # Echo the normalized number back so the user can see what we'll actually dial.
    return {
        "id": row.id,
        "label": row.label,
        "relation": row.relation or "",
        "phone_e164": e164,
        "priority": row.priority,
    }


@app.put("/me/contacts/reorder")
def reorder_contacts(
    payload: ContactReorderPayload,
    db: Session = Depends(auth_mod.get_db),
    user: User = Depends(auth_mod.current_user),
):
    rows = db.scalars(
        select(TrustedContact).where(TrustedContact.user_id == user.id)
    ).all()
    by_id = {r.id: r for r in rows}

    # Verify every requested ID belongs to this user; return 404 (not 403) so
    # existence of another user's contact row is never confirmed.
    seen = set()
    ordered_ids: list[int] = []
    for cid in payload.contact_ids:
        if cid not in by_id:
            raise HTTPException(status_code=404, detail="Not found")
        if cid not in seen:
            seen.add(cid)
            ordered_ids.append(cid)

    # Preserve any remaining contacts belonging to this user at the end.
    remaining = sorted(
        (r for r in rows if r.id not in seen),
        key=lambda r: (r.priority, r.id),
    )
    for idx, cid in enumerate(ordered_ids + [r.id for r in remaining]):
        by_id[cid].priority = idx

    db.commit()
    return {"contacts": _contacts_of(db, user)}


@app.patch("/me/contacts/{contact_id}")
def update_contact(
    contact_id: int,
    payload: ContactUpdate,
    db: Session = Depends(auth_mod.get_db),
    user: User = Depends(auth_mod.current_user),
):
    row = db.get(TrustedContact, contact_id)
    if row is None or row.user_id != user.id:
        raise HTTPException(status_code=404, detail="Not found")

    if payload.label is not None:
        cleaned = payload.label.strip()
        if not cleaned:
            raise HTTPException(status_code=422, detail="Contact name cannot be empty.")
        row.label = cleaned
    if payload.relation is not None:
        row.relation = payload.relation.strip() or None
    if payload.phone is not None:
        try:
            row.phone_e164 = normalize_e164(payload.phone)
        except InvalidPhoneNumber as e:
            raise HTTPException(status_code=422, detail=str(e))
    if payload.priority is not None:
        row.priority = payload.priority

    db.commit()
    return {
        "id": row.id,
        "label": row.label,
        "relation": row.relation or "",
        "phone_e164": row.phone_e164,
        "priority": row.priority,
    }


@app.delete("/me/contacts/{contact_id}")
def delete_contact(
    contact_id: int,
    db: Session = Depends(auth_mod.get_db),
    user: User = Depends(auth_mod.current_user),
):
    row = db.get(TrustedContact, contact_id)
    # 404 (not 403) on someone else's row — a 403 would confirm it exists.
    if row is None or row.user_id != user.id:
        raise HTTPException(status_code=404, detail="Not found")
    db.delete(row)
    db.commit()
    return {"status": "deleted"}


# ---- Pre-assessment (first-time onboarding after Sign Up) ------------------

@app.get("/pre-assessment")
def get_pre_assessment(
    db: Session = Depends(auth_mod.get_db),
    user: User = Depends(auth_mod.current_user),
):
    existing = db.scalar(select(PreAssessment).where(PreAssessment.user_id == user.id))
    return {
        "completed": bool(user.pre_assessment_completed),
        "completed_at": str(existing.completed_at) if existing else None,
    }


@app.post("/pre-assessment")
def submit_pre_assessment(
    payload: AssessmentPayload,
    db: Session = Depends(auth_mod.get_db),
    user: User = Depends(auth_mod.current_user),
):
    existing = db.scalar(select(PreAssessment).where(PreAssessment.user_id == user.id))
    if existing is not None:
        if not user.pre_assessment_completed:
            user.pre_assessment_completed = True
            db.commit()
        copy = RESULT_COPY[existing.risk_stage]
        return {
            "stage": existing.risk_stage,
            "headline": copy["headline"],
            "body": copy["body"],
            "next_step": copy["next_step"],
            "offer_reach_button": copy["offer_reach_button"],
            "resources": crisis_resources(),
            "pre_assessment_completed": True,
            "already_completed": True,
        }

    answers = Answers(**payload.model_dump())
    stage = risk_stage(answers)

    db.add(
        PreAssessment(
            user_id=user.id,
            answers=payload.model_dump(),
            risk_stage=stage,
        )
    )
    user.pre_assessment_completed = True
    db.commit()

    log_event("pre_assessment", {"user_id": user.id, "stage": stage})

    copy = RESULT_COPY[stage]
    return {
        "stage": stage,                       # routing only — never shown as text
        "headline": copy["headline"],
        "body": copy["body"],
        "next_step": copy["next_step"],       # "collect_contact" | "professional_help"
        "offer_reach_button": copy["offer_reach_button"],
        "resources": crisis_resources(),      # every stage, including "none"
        "pre_assessment_completed": True,
        "already_completed": False,
    }


# ---- Check-in --------------------------------------------------------------

@app.get("/checkin/today")
def checkin_today(
    db: Session = Depends(auth_mod.get_db), user: User = Depends(auth_mod.current_user)
):
    today = user_local_date(user)
    existing = db.scalar(
        select(CheckInSession).where(
            CheckInSession.user_id == user.id, CheckInSession.local_date == today
        )
    )
    if existing:
        return {"status": "completed", "session_id": existing.id, "local_date": str(today)}

    token = auth_mod.new_token()
    db.add(
        CheckInToken(
            token_hash=auth_mod.token_hash(token), user_id=user.id, local_date=today
        )
    )
    db.commit()
    return {"status": "available", "token": token, "local_date": str(today)}


@app.post("/checkin")
def checkin(
    payload: CheckInPayload,
    db: Session = Depends(auth_mod.get_db),
    user: User = Depends(auth_mod.current_user),
):
    today = user_local_date(user)
    row = db.scalar(
        select(CheckInToken).where(
            CheckInToken.token_hash == auth_mod.token_hash(payload.token)
        )
    )
    if row is None or row.user_id != user.id or row.local_date != today:
        raise HTTPException(status_code=400, detail="That check-in link isn't valid today.")
    if row.redeemed_at is not None:
        # Already used. Hand back the session it made rather than erroring —
        # a double-submit from a flaky connection isn't the user's problem.
        existing = db.scalar(
            select(CheckInSession).where(
                CheckInSession.user_id == user.id, CheckInSession.local_date == today
            )
        )
        if existing:
            return {"session_id": existing.id, "already_checked_in": True}
        raise HTTPException(status_code=400, detail="That check-in link isn't valid today.")

    row.redeemed_at = utcnow().replace(tzinfo=None)
    session = CheckInSession(user_id=user.id, local_date=today)
    db.add(session)
    try:
        db.commit()
    except IntegrityError:
        # UNIQUE(user_id, local_date) fired — a concurrent request won the race.
        # Idempotent: return the session that exists, not a 500.
        db.rollback()
        existing = db.scalar(
            select(CheckInSession).where(
                CheckInSession.user_id == user.id, CheckInSession.local_date == today
            )
        )
        if existing is None:
            raise HTTPException(status_code=500, detail="Could not start check-in.")
        return {"session_id": existing.id, "already_checked_in": True}

    log_event("checkin_started", {"user_id": user.id, "session_id": session.id})
    return {"session_id": session.id, "already_checked_in": False}


@app.get("/assessment/questions")
def assessment_questions():
    return {"questions": QUESTIONS, "q6_follow_up": Q6_FOLLOW_UP}


@app.get("/assessment/result-copy/{stage}")
def assessment_result_copy(stage: str):
    """Result copy for a stage, so the standalone /help page can reuse the
    exact wording rather than keeping a second copy of it.

    Public and read-only: it returns no user data, and someone who wants the
    professional-help page shouldn't need an account to see it.
    """
    copy = RESULT_COPY.get(stage)
    if copy is None:
        raise HTTPException(status_code=404, detail="Not found")
    return {**copy, "resources": crisis_resources()}


def _owned_session(db: Session, user: User, session_id: int) -> CheckInSession:
    row = db.get(CheckInSession, session_id)
    # 404, never 403 — a 403 confirms the session exists and leaks that
    # someone else checked in. This is an assessment of suicidality.
    if row is None or row.user_id != user.id:
        raise HTTPException(status_code=404, detail="Not found")
    return row


@app.post("/sessions/{session_id}/assessment")
def submit_assessment(
    session_id: int,
    payload: AssessmentPayload,
    db: Session = Depends(auth_mod.get_db),
    user: User = Depends(auth_mod.current_user),
):
    session = _owned_session(db, user, session_id)

    if db.scalar(select(Assessment).where(Assessment.session_id == session.id)):
        raise HTTPException(status_code=409, detail="Already answered for this session.")

    answers = Answers(**payload.model_dump())
    stage = risk_stage(answers)

    db.add(
        Assessment(
            session_id=session.id, answers=payload.model_dump(), risk_stage=stage
        )
    )
    session.completed_at = utcnow().replace(tzinfo=None)
    db.commit()

    # The stage is logged for auditing but never rendered to the user as a
    # label, score, or level.
    log_event(
        "assessment", {"user_id": user.id, "session_id": session.id, "stage": stage}
    )

    copy = RESULT_COPY[stage]
    return {
        "stage": stage,                       # routing only — never shown as text
        "headline": copy["headline"],
        "body": copy["body"],
        "next_step": copy["next_step"],       # "collect_contact" | "professional_help"
        "offer_reach_button": copy["offer_reach_button"],
        "resources": crisis_resources(),      # every stage, including "none"
    }


@app.get("/sessions/{session_id}")
def get_session(
    session_id: int,
    db: Session = Depends(auth_mod.get_db),
    user: User = Depends(auth_mod.current_user),
):
    session = _owned_session(db, user, session_id)
    a = db.scalar(select(Assessment).where(Assessment.session_id == session.id))
    result = None
    if a is not None:
        copy = RESULT_COPY[a.risk_stage]
        result = {
            "stage": a.risk_stage,
            "headline": copy["headline"],
            "body": copy["body"],
            "next_step": copy["next_step"],
            "offer_reach_button": copy["offer_reach_button"],
            "resources": crisis_resources(),
        }
    return {
        "id": session.id,
        "local_date": str(session.local_date),
        "completed": session.completed_at is not None,
        "has_assessment": a is not None,
        "result": result,
    }


@app.get("/dashboard")
def dashboard(
    db: Session = Depends(auth_mod.get_db), user: User = Depends(auth_mod.current_user)
):
    today = user_local_date(user)
    today_session = db.scalar(
        select(CheckInSession).where(
            CheckInSession.user_id == user.id, CheckInSession.local_date == today
        )
    )
    recent = db.scalars(
        select(CheckInSession)
        .where(CheckInSession.user_id == user.id)
        .order_by(CheckInSession.local_date.desc())
        .limit(14)
    ).all()

    sessions = [{"id": s.id, "local_date": str(s.local_date)} for s in recent]

    # No streaks, no "you missed 3 days". A missed day is not a failure state.
    return {
        "user": _user_public(user),
        "today": {
            "local_date": str(today),
            "checked_in": today_session is not None,
            "session_id": today_session.id if today_session else None,
        },
        "contacts": _contacts_of(db, user),
        "recent_sessions": sessions,
        "resources": crisis_resources(),
    }


# ---- Crisis path (unchanged contract) --------------------------------------

@app.post("/trigger")
async def trigger(
    payload: TriggerPayload,
    user: Optional[User] = Depends(auth_mod.trigger_user),
):
    # No sign-in required, by design. An unpaired browser still triggers and
    # still gets the resources back.
    cancel_requested.clear()
    detail = payload.model_dump()
    detail["user_id"] = user.id if user else None
    log_event("trigger", detail)

    # ACK immediately; Twilio work happens in the background and streams
    # progress over /ws. The web app never blocks on this response.
    asyncio.create_task(notify_contacts(payload, user.id if user else None))
    return {
        "status": "received",
        "simulation": SIMULATION_MODE,
        "resources": crisis_resources(),
    }


@app.post("/cancel")
async def cancel(payload: CancelPayload):
    # Must never throw, even if called after the alert already completed.
    cancel_requested.set()
    log_event("cancel", payload.model_dump())
    await manager.broadcast("Cancellation received.")
    return {"status": "cancelled"}


@app.websocket("/ws")
async def websocket_endpoint(ws: WebSocket):
    await manager.connect(ws)
    try:
        while True:
            await ws.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(ws)


@app.get("/health")
async def health():
    return {"status": "ok", "simulation": SIMULATION_MODE}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=int(os.getenv("PORT", "8000")))

"""SafeSignal test suite — covers the prompt's testing checklist.

Run from server/:  python -m pytest test_safesignal.py -v
"""

from __future__ import annotations

import os
import tempfile
from datetime import date, datetime, timedelta

import pytest

# Point at throwaway storage BEFORE importing the app.
_tmp = tempfile.mkdtemp()
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp}/test.db"
os.environ["EVENTS_LOG_PATH"] = f"{_tmp}/events.log"
os.environ["ALLOWED_ORIGINS"] = "http://localhost:8080"
os.environ["COOKIE_SECURE"] = "false"
os.environ.pop("CRISIS_LINE_NUMBER", None)
for _k in ("TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_FROM_NUMBER"):
    os.environ.pop(_k, None)

from fastapi.testclient import TestClient  # noqa: E402

import auth as auth_mod  # noqa: E402
import main  # noqa: E402
from assessment import Answers, risk_stage  # noqa: E402
from db import Base, CheckInSession, SessionLocal, engine, init_db  # noqa: E402
from phone import InvalidPhoneNumber, normalize_e164  # noqa: E402


@pytest.fixture(autouse=True)
def fresh_db():
    Base.metadata.drop_all(engine)
    init_db()
    # The rate limiter is process-global by design; clear it so tests don't
    # trip each other's limits.
    auth_mod._hits.clear()
    # main.py calls load_dotenv() at import, so a developer's real .env can
    # leak into these tests. Keep them deterministic.
    os.environ.pop("CRISIS_LINE_NUMBER", None)
    yield


@pytest.fixture
def client():
    with TestClient(main.app) as c:
        yield c


def signup(client, email="a@example.com", contacts=None, tz="Asia/Jakarta", password="CorrectHorse1!"):
    return client.post(
        "/auth/signup",
        json={
            "email": email,
            "password": password,
            "display_name": "Ana",
            "timezone": tz,
            "contacts": contacts if contacts is not None else [],
        },
    )


# ---------------------------------------------------------------------------
# Risk staging — the clinical logic
# ---------------------------------------------------------------------------

@pytest.mark.parametrize(
    "answers,expected",
    [
        # Nothing endorsed
        (dict(q1=False, q2=False, q6=False), "none"),
        # Q1/Q2 -> low
        (dict(q1=True, q2=False, q6=False), "low"),
        (dict(q1=False, q2=True, q3=False, q4=False, q5=False, q6=False), "low"),
        # Q3 -> moderate
        (dict(q1=True, q2=True, q3=True, q4=False, q5=False, q6=False), "moderate"),
        # Q4/Q5 -> high
        (dict(q1=True, q2=True, q3=False, q4=True, q5=False, q6=False), "high"),
        (dict(q1=True, q2=True, q3=False, q4=False, q5=True, q6=False), "high"),
        # Q6 splits on recency — the distinction the spec collapsed
        (dict(q1=False, q2=False, q6=True, q6_past_3_months=True), "high"),
        (dict(q1=False, q2=False, q6=True, q6_past_3_months=False), "moderate"),
        # Recent behavior outranks a bare Q1
        (dict(q1=True, q2=False, q6=True, q6_past_3_months=True), "high"),
    ],
)
def test_risk_staging(answers, expected):
    assert risk_stage(Answers(**answers)) == expected


def test_q6_recency_distinction_is_not_collapsed():
    """A lifetime-only attempt must not stage the same as a recent one."""
    recent = risk_stage(Answers(q1=False, q2=False, q6=True, q6_past_3_months=True))
    lifetime = risk_stage(Answers(q1=False, q2=False, q6=True, q6_past_3_months=False))
    assert recent == "high"
    assert lifetime == "moderate"
    assert recent != lifetime


# ---------------------------------------------------------------------------
# Phone normalization
# ---------------------------------------------------------------------------

@pytest.mark.parametrize(
    "raw,expected",
    [
        ("08123456789", "+628123456789"),
        ("0812 3456 7890", "+6281234567890"),
        ("+628123456789", "+628123456789"),
        ("628123456789", "+628123456789"),
        ("0062812345678", "+62812345678"),
        ("+62 812-3456-789", "+628123456789"),
    ],
)
def test_normalize_e164(raw, expected):
    assert normalize_e164(raw) == expected


@pytest.mark.parametrize("raw", ["", "   ", "abc", "12"])
def test_normalize_rejects_junk(raw):
    with pytest.raises(InvalidPhoneNumber):
        normalize_e164(raw)


def test_malformed_crisis_line_env_is_never_dialed(client, monkeypatch):
    """Regression: python-dotenv parses `FOO=   # note` as the literal "# note".
    A stray comment in .env must not become a phone call."""
    signup(client)
    monkeypatch.setenv("CRISIS_LINE_NUMBER", "# E.164")
    with SessionLocal() as db:
        from db import User
        from sqlalchemy import select

        user = db.scalar(select(User))
    assert main.contact_list(user) == []   # dropped, not dialed


# ---------------------------------------------------------------------------
# Auth
# ---------------------------------------------------------------------------

def test_signup_signin_dashboard_roundtrip(client):
    r = signup(client)
    assert r.status_code == 200
    assert r.json()["device_token"]

    r = client.post(
        "/auth/signin",
        json={"email": "a@example.com", "password": "CorrectHorse1!"},
    )
    assert r.status_code == 200

    r = client.get("/dashboard")
    assert r.status_code == 200
    body = r.json()
    assert body["user"]["display_name"] == "Ana"
    assert body["today"]["checked_in"] is False
    assert body["resources"]        # resources always present


def test_signin_returns_specific_error_codes(client):
    signup(client, email="real@example.com")

    bad_email = client.post(
        "/auth/signin", json={"email": "not-an-email", "password": "CorrectHorse1!"}
    )
    assert bad_email.status_code == 422
    assert bad_email.json()["code"] == "invalid_email"

    unknown = client.post(
        "/auth/signin", json={"email": "nobody@example.com", "password": "CorrectHorse1!"}
    )
    assert unknown.status_code == 401
    assert unknown.json()["code"] == "account_not_registered"

    wrong_pw = client.post(
        "/auth/signin", json={"email": "real@example.com", "password": "WrongPassword1!"}
    )
    assert wrong_pw.status_code == 401
    assert wrong_pw.json()["code"] == "incorrect_password"


@pytest.mark.parametrize(
    "weak_pw",
    [
        "Ab1!",             # fewer than 8 characters
        "AllLetters!",      # missing a number
        "NoSymbol1234",     # missing a symbol
        "onlyletters",      # missing both number and symbol
    ],
)
def test_signup_rejects_weak_passwords(client, weak_pw):
    r = signup(client, email="weak@example.com", password=weak_pw)
    assert r.status_code == 422
    assert r.json()["code"] == "weak_password"


def test_signup_rejects_invalid_email_with_specific_code(client):
    r = signup(client, email="bad-email")
    assert r.status_code == 422
    assert r.json()["code"] == "invalid_email"


def test_dashboard_requires_auth(client):
    assert client.get("/dashboard").status_code == 401


def test_signup_normalizes_contacts(client):
    signup(client, contacts=[{"label": "Sister", "phone": "08123456789", "priority": 0}])
    contacts = client.get("/me/contacts").json()["contacts"]
    assert contacts[0]["phone_e164"] == "+628123456789"


def test_signup_with_bad_contact_creates_no_account(client):
    r = signup(client, contacts=[{"label": "X", "phone": "nonsense", "priority": 0}])
    assert r.status_code == 422
    # The half-made account must not exist.
    r = client.post(
        "/auth/signin", json={"email": "a@example.com", "password": "CorrectHorse1!"}
    )
    assert r.status_code == 401
    assert r.json()["code"] == "account_not_registered"


def test_duplicate_email_rejected(client):
    signup(client)
    dup = signup(client)
    assert dup.status_code == 409
    assert dup.json()["code"] == "email_already_registered"


def test_signout_revokes_session(client):
    signup(client)
    assert client.get("/me").status_code == 200
    client.post("/auth/signout")
    client.cookies.clear()
    assert client.get("/me").status_code == 401


# ---------------------------------------------------------------------------
# Contact resolution — the ordering decision
# ---------------------------------------------------------------------------

def test_contacts_used_in_priority_order(client):
    signup(
        client,
        contacts=[
            {"label": "Brother", "phone": "08111111111", "priority": 1},
            {"label": "Sister", "phone": "08222222222", "priority": 0},
        ],
    )
    with SessionLocal() as db:
        from db import User
        from sqlalchemy import select

        user = db.scalar(select(User))
    resolved = main.contact_list(user)
    assert [c["label"] for c in resolved] == ["Sister", "Brother"]


def test_no_trusted_contacts_falls_back_to_crisis_line_env(client, monkeypatch):
    signup(client)
    monkeypatch.setenv("CRISIS_LINE_NUMBER", "+628000000000")
    with SessionLocal() as db:
        from db import User
        from sqlalchemy import select

        user = db.scalar(select(User))
    resolved = main.contact_list(user)
    assert [c["label"] for c in resolved] == ["the crisis line"]


def test_crisis_line_is_fallback_not_always_appended(client, monkeypatch):
    """"Defaults to" semantics: with trusted contacts, the fallback stays out."""
    signup(client, contacts=[{"label": "Sister", "phone": "08222222222", "priority": 0}])
    monkeypatch.setenv("CRISIS_LINE_NUMBER", "+628000000000")
    with SessionLocal() as db:
        from db import User
        from sqlalchemy import select

        user = db.scalar(select(User))
    resolved = main.contact_list(user)
    assert [c["label"] for c in resolved] == ["Sister"]


def test_119_is_never_a_dialable_contact(client):
    """119 is a short code on an emergency line — Twilio must never be handed it."""
    signup(client)
    with SessionLocal() as db:
        from db import User
        from sqlalchemy import select

        user = db.scalar(select(User))
    for c in main.contact_list(user):
        assert "119" != c["number"]
        assert c["number"].startswith("+")   # E.164 only
    # It appears as a tap-to-dial resource instead.
    assert main.crisis_resources()[0]["tel"] == "119"


# ---------------------------------------------------------------------------
# Check-in: one per day, token-gated
# ---------------------------------------------------------------------------

def test_checkin_flow(client):
    signup(client)
    today = client.get("/checkin/today").json()
    assert today["status"] == "available"
    r = client.post("/checkin", json={"token": today["token"]})
    assert r.status_code == 200
    assert r.json()["already_checked_in"] is False

    after = client.get("/checkin/today").json()
    assert after["status"] == "completed"


def test_second_checkin_same_day_is_idempotent_not_500(client):
    signup(client)
    token = client.get("/checkin/today").json()["token"]
    first = client.post("/checkin", json={"token": token})
    second = client.post("/checkin", json={"token": token})
    assert second.status_code == 200
    assert second.json()["already_checked_in"] is True
    assert second.json()["session_id"] == first.json()["session_id"]


def test_replaying_redeemed_token_does_not_create_second_session(client):
    signup(client)
    token = client.get("/checkin/today").json()["token"]
    client.post("/checkin", json={"token": token})
    client.post("/checkin", json={"token": token})
    with SessionLocal() as db:
        assert db.query(CheckInSession).count() == 1


def test_fresh_token_same_day_still_yields_one_session(client):
    """The UNIQUE constraint — not the token — is the real guard."""
    signup(client)
    t1 = client.get("/checkin/today").json()["token"]
    client.post("/checkin", json={"token": t1})
    # /checkin/today now reports completed and mints no token, so forge one.
    from db import CheckInToken, User
    from sqlalchemy import select
    import auth as auth_mod

    forged = auth_mod.new_token()
    with SessionLocal() as db:
        user = db.scalar(select(User))
        db.add(
            CheckInToken(
                token_hash=auth_mod.token_hash(forged),
                user_id=user.id,
                local_date=main.user_local_date(user),
            )
        )
        db.commit()
    r = client.post("/checkin", json={"token": forged})
    assert r.status_code == 200
    assert r.json()["already_checked_in"] is True
    with SessionLocal() as db:
        assert db.query(CheckInSession).count() == 1


def test_another_users_token_rejected(client):
    signup(client, email="a@example.com")
    token_a = client.get("/checkin/today").json()["token"]
    client.post("/auth/signout")
    client.cookies.clear()

    signup(client, email="b@example.com")
    r = client.post("/checkin", json={"token": token_a})
    assert r.status_code == 400


def test_day_rollover_uses_user_timezone_not_utc(client):
    """A Jakarta user rolls over at midnight WIB (UTC+7), not midnight UTC."""
    from db import User
    from sqlalchemy import select

    signup(client, tz="Asia/Jakarta")
    with SessionLocal() as db:
        user = db.scalar(select(User))

    # 23:59 WIB on the 1st == 16:59 UTC on the 1st.
    # 00:01 WIB on the 2nd == 17:01 UTC on the 1st — same UTC day, different
    # local day. Using UTC dates here would wrongly merge them.
    class FakeDT(datetime):
        _now = None

        @classmethod
        def now(cls, tz=None):
            return cls._now.astimezone(tz) if tz else cls._now

    late = datetime(2026, 3, 1, 16, 59, tzinfo=__import__("zoneinfo").ZoneInfo("UTC"))
    early = datetime(2026, 3, 1, 17, 1, tzinfo=__import__("zoneinfo").ZoneInfo("UTC"))

    import main as main_mod

    orig = main_mod.datetime
    try:
        FakeDT._now = late
        main_mod.datetime = FakeDT
        d_late = main_mod.user_local_date(user)
        FakeDT._now = early
        d_early = main_mod.user_local_date(user)
    finally:
        main_mod.datetime = orig

    assert d_late == date(2026, 3, 1)
    assert d_early == date(2026, 3, 2)   # rolled over locally
    assert late.date() == early.date()   # ...but not in UTC


# ---------------------------------------------------------------------------
# Assessment + journal
# ---------------------------------------------------------------------------

def start_session(client):
    token = client.get("/checkin/today").json()["token"]
    return client.post("/checkin", json={"token": token}).json()["session_id"]


def test_assessment_returns_copy_and_resources_for_every_stage(client):
    signup(client)
    sid = start_session(client)
    r = client.post(
        f"/sessions/{sid}/assessment",
        json={"q1": False, "q2": False, "q6": False},
    )
    assert r.status_code == 200
    body = r.json()
    assert body["stage"] == "none"
    assert body["resources"]          # even "none" sees the crisis line
    assert body["headline"] and body["body"]


def test_result_copy_never_renders_a_stage_label(client):
    """No score, no level, no "high risk" in anything the user reads."""
    signup(client)
    sid = start_session(client)
    r = client.post(
        f"/sessions/{sid}/assessment",
        json={"q1": True, "q2": True, "q3": True, "q4": True, "q5": False, "q6": False},
    ).json()
    assert r["stage"] == "high"
    user_visible = (r["headline"] + " " + r["body"]).lower()
    for banned in ("high", "moderate", "risk", "score", "level", "stage"):
        assert banned not in user_visible


def test_high_branches_to_professional_help(client):
    signup(client)
    sid = start_session(client)
    r = client.post(
        f"/sessions/{sid}/assessment",
        json={"q1": True, "q2": True, "q3": True, "q4": True, "q5": False, "q6": False},
    ).json()
    assert r["stage"] == "high"
    assert r["next_step"] == "professional_help"
    # Honest about limits, but never a dead end: the crisis line is still there.
    assert r["resources"]


@pytest.mark.parametrize(
    "answers,stage",
    [
        ({"q1": False, "q2": False, "q6": False}, "none"),
        ({"q1": True, "q2": False, "q6": False}, "low"),
        (
            {"q1": True, "q2": True, "q3": True, "q4": False, "q5": False, "q6": False},
            "moderate",
        ),
    ],
)
def test_non_high_branches_to_contact_collection(client, answers, stage):
    signup(client, email=f"{stage}@example.com")
    sid = start_session(client)
    r = client.post(f"/sessions/{sid}/assessment", json=answers).json()
    assert r["stage"] == stage
    assert r["next_step"] == "collect_contact"


def test_high_copy_admits_the_limit_without_naming_a_stage(client):
    signup(client)
    sid = start_session(client)
    r = client.post(
        f"/sessions/{sid}/assessment",
        json={"q1": True, "q2": True, "q3": True, "q4": True, "q5": True, "q6": False},
    ).json()
    visible = (r["headline"] + " " + r["body"]).lower()
    # Says plainly that the app isn't the right tool (using Selfty branding)...
    assert "more than selfty is built to hold" in visible
    assert "isn't a substitute" in visible
    assert "safesignal" not in visible
    assert "safe signal" not in visible
    # ...without ever labelling the person.
    for banned in ("high risk", "score", "level", "stage"):
        assert banned not in visible


def test_result_copy_endpoint_is_public(client):
    """The /help page must work signed out and offline-fallback to its own copy."""
    r = client.get("/assessment/result-copy/high")
    assert r.status_code == 200
    body = r.json()
    assert body["next_step"] == "professional_help"
    assert body["resources"][0]["tel"] == "119"
    assert client.get("/assessment/result-copy/nonsense").status_code == 404


def test_assessment_is_once_per_session(client):
    signup(client)
    sid = start_session(client)
    payload = {"q1": False, "q2": False, "q6": False}
    assert client.post(f"/sessions/{sid}/assessment", json=payload).status_code == 200
    assert client.post(f"/sessions/{sid}/assessment", json=payload).status_code == 409


def test_user_a_gets_404_not_403_on_user_b_session(client):
    """An IDOR here leaks someone's suicidality assessment. 403 would confirm
    the session exists; 404 must not."""
    signup(client, email="b@example.com")
    sid_b = start_session(client)
    client.post("/auth/signout")
    client.cookies.clear()

    signup(client, email="a@example.com")
    assert client.get(f"/sessions/{sid_b}").status_code == 404
    assert (
        client.post(
            f"/sessions/{sid_b}/assessment", json={"q1": False, "q2": False, "q6": False}
        ).status_code
        == 404
    )


def test_contact_delete_is_404_for_other_users_contact(client):
    signup(client, email="b@example.com", contacts=[{"label": "X", "phone": "08111111111"}])
    cid = client.get("/me/contacts").json()["contacts"][0]["id"]
    client.post("/auth/signout")
    client.cookies.clear()
    signup(client, email="a@example.com")
    assert client.delete(f"/me/contacts/{cid}").status_code == 404


# ---------------------------------------------------------------------------
# Crisis path regressions — these must never break
# ---------------------------------------------------------------------------

def test_trigger_works_while_signed_out(client):
    """The panic button must never hit a login wall."""
    device_token = signup(client).json()["device_token"]
    client.post("/auth/signout")
    client.cookies.clear()

    r = client.post(
        "/trigger",
        json={"alert_id": "t1", "source": "button"},
        headers={"X-Device-Token": device_token},
    )
    assert r.status_code == 200
    assert r.json()["status"] == "received"


def test_trigger_works_with_no_account_at_all(client):
    r = client.post("/trigger", json={"alert_id": "t2", "source": "manual"})
    assert r.status_code == 200
    assert r.json()["resources"]   # still tells them who to call


def test_trigger_returns_resources(client):
    r = client.post("/trigger", json={"alert_id": "t3"})
    assert r.json()["resources"][0]["tel"] == "119"


def test_device_token_survives_signout(client):
    device_token = signup(client).json()["device_token"]
    client.post("/auth/signout")
    client.cookies.clear()
    r = client.post(
        "/trigger", json={"alert_id": "t4"}, headers={"X-Device-Token": device_token}
    )
    assert r.status_code == 200


def test_unpair_revokes_device_token(client):
    device_token = signup(client).json()["device_token"]
    client.post("/me/unpair")
    # Still triggers (never a wall) — just anonymously, with default resources.
    r = client.post(
        "/trigger", json={"alert_id": "t5"}, headers={"X-Device-Token": device_token}
    )
    assert r.status_code == 200


def test_cancel_after_completion_does_not_throw(client):
    client.post("/trigger", json={"alert_id": "t6"})
    r = client.post("/cancel", json={"alert_id": "t6"})
    assert r.status_code == 200
    assert client.post("/cancel", json={"alert_id": "t6"}).status_code == 200


def test_health(client):
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json()["simulation"] is True


# ---------------------------------------------------------------------------
# Deletion
# ---------------------------------------------------------------------------

def test_delete_me_purges_everything(client):
    signup(client, contacts=[{"label": "Sister", "phone": "08123456789"}])
    client.post("/pre-assessment", json={"q1": False, "q2": False, "q6": False})
    sid = start_session(client)
    client.post(f"/sessions/{sid}/assessment", json={"q1": True, "q2": False, "q6": False})

    assert client.delete("/me").status_code == 200

    from db import Assessment, PreAssessment, TrustedContact, User

    with SessionLocal() as db:
        assert db.query(User).count() == 0
        assert db.query(TrustedContact).count() == 0
        assert db.query(PreAssessment).count() == 0
        assert db.query(CheckInSession).count() == 0
        assert db.query(Assessment).count() == 0


# ---------------------------------------------------------------------------
# Contacts edit, relation, reorder & profile edit
# ---------------------------------------------------------------------------

def test_contact_relation_and_edit_with_idor_protection(client):
    signup(client, email="b@example.com")
    created = client.post(
        "/me/contacts",
        json={"label": "Rachel Wu", "relation": "Wife", "phone": "08123456789", "priority": 0},
    )
    assert created.status_code == 200
    body = created.json()
    assert body["relation"] == "Wife"
    assert body["phone_e164"] == "+628123456789"
    cid = body["id"]

    updated = client.patch(
        f"/me/contacts/{cid}",
        json={"label": "Rachel W.", "relation": "Spouse", "phone": "08998877665"},
    )
    assert updated.status_code == 200
    assert updated.json()["label"] == "Rachel W."
    assert updated.json()["relation"] == "Spouse"
    assert updated.json()["phone_e164"] == "+628998877665"

    bad = client.patch(f"/me/contacts/{cid}", json={"phone": "invalid"})
    assert bad.status_code == 422

    # User A cannot edit User B's contact (404, not 403).
    client.post("/auth/signout")
    client.cookies.clear()
    signup(client, email="a@example.com")
    assert client.patch(f"/me/contacts/{cid}", json={"label": "Hijack"}).status_code == 404


def test_contact_reorder_updates_contact_list_order(client):
    signup(client, email="order@example.com")
    c1 = client.post(
        "/me/contacts", json={"label": "First", "phone": "08111111111", "priority": 0}
    ).json()
    c2 = client.post(
        "/me/contacts", json={"label": "Second", "phone": "08222222222", "priority": 1}
    ).json()
    c3 = client.post(
        "/me/contacts", json={"label": "Third", "phone": "08333333333", "priority": 2}
    ).json()

    r = client.put("/me/contacts/reorder", json={"contact_ids": [c3["id"], c1["id"], c2["id"]]})
    assert r.status_code == 200
    assert [c["label"] for c in r.json()["contacts"]] == ["Third", "First", "Second"]

    with SessionLocal() as db:
        from db import User
        from sqlalchemy import select

        user = db.scalar(select(User))
    assert [c["label"] for c in main.contact_list(user)] == ["Third", "First", "Second"]

    # Another user cannot pass foreign contact IDs to reorder.
    client.post("/auth/signout")
    client.cookies.clear()
    signup(client, email="other@example.com")
    assert client.put("/me/contacts/reorder", json={"contact_ids": [c1["id"]]}).status_code == 404


def test_profile_update_and_timezone_validation(client):
    signup(client, email="prof@example.com", tz="Asia/Jakarta")
    r = client.patch("/me", json={"display_name": "John Doe", "timezone": "Asia/Makassar"})
    assert r.status_code == 200
    assert r.json()["display_name"] == "John Doe"
    assert r.json()["timezone"] == "Asia/Makassar"

    bad = client.patch("/me", json={"timezone": "Mars/Olympus"})
    assert bad.status_code == 422


# ---------------------------------------------------------------------------
# Pre-assessment onboarding & Selfty branding
# ---------------------------------------------------------------------------

def test_pre_assessment_onboarding_separate_from_daily_checkin(client):
    res = signup(client, email="onboard@example.com")
    assert res.status_code == 200
    assert res.json()["user"]["pre_assessment_completed"] is False
    assert client.get("/me").json()["pre_assessment_completed"] is False
    assert client.get("/pre-assessment").json()["completed"] is False

    # Completing pre-assessment marks the account onboarded and returns calm copy.
    sub = client.post(
        "/pre-assessment",
        json={"q1": False, "q2": False, "q6": False},
    )
    assert sub.status_code == 200
    body = sub.json()
    assert body["stage"] == "none"
    assert body["pre_assessment_completed"] is True
    assert body["already_completed"] is False
    assert body["resources"][0]["tel"] == "119"

    # Re-submitting is idempotent.
    again = client.post(
        "/pre-assessment",
        json={"q1": False, "q2": False, "q6": False},
    )
    assert again.status_code == 200
    assert again.json()["already_completed"] is True

    # /me and /dashboard reflect completion, AND daily /checkin/today is still available.
    assert client.get("/me").json()["pre_assessment_completed"] is True
    assert client.get("/dashboard").json()["user"]["pre_assessment_completed"] is True
    assert client.get("/checkin/today").json()["status"] == "available"


def test_user_facing_server_copy_uses_selfty_branding():
    from assessment import RESULT_COPY

    for stage, entry in RESULT_COPY.items():
        combined = f"{entry['headline']} {entry['body']}".lower()
        assert "safesignal" not in combined, f"Found SafeSignal in RESULT_COPY[{stage}]"
        assert "safe signal" not in combined, f"Found Safe Signal in RESULT_COPY[{stage}]"
    assert "selfty" in RESULT_COPY["high"]["body"].lower()
    assert "safesignal" not in main.VOICE_MESSAGE.lower()
    assert "safe signal" not in main.VOICE_MESSAGE.lower()
    assert "safesignal" not in main.SMS_MESSAGE.lower()
    assert "safe signal" not in main.SMS_MESSAGE.lower()
    assert "selfty" in main.VOICE_MESSAGE.lower()
    assert "selfty" in main.SMS_MESSAGE.lower()


def test_complete_profile_saves_display_name_and_normalizes_phone(client):
    res = signup(client, email="complete@example.com")
    assert res.status_code == 200
    assert res.json()["user"]["profile_completed"] is False
    assert res.json()["user"]["phone_number"] is None

    # Complete Profile via PATCH /me (Indonesian local format & +62 format)
    upd = client.patch(
        "/me",
        json={"display_name": "Alvina", "phone_number": "0812 3456 7890"},
    )
    assert upd.status_code == 200
    body = upd.json()
    assert body["display_name"] == "Alvina"
    assert body["phone_number"] == "+6281234567890"
    assert body["profile_completed"] is True

    # Persists across /me and /dashboard
    assert client.get("/me").json()["phone_number"] == "+6281234567890"
    assert client.get("/me").json()["profile_completed"] is True
    dash = client.get("/dashboard").json()
    assert dash["user"]["display_name"] == "Alvina"
    assert dash["user"]["phone_number"] == "+6281234567890"
    assert dash["user"]["profile_completed"] is True


def test_complete_profile_rejects_invalid_phone_and_blank_name(client):
    signup(client, email="badprof@example.com")

    bad_phone = client.patch(
        "/me", json={"display_name": "Alvina", "phone_number": "not-a-phone"}
    )
    assert bad_phone.status_code == 422

    short_phone = client.patch(
        "/me", json={"display_name": "Alvina", "phone_number": "123"}
    )
    assert short_phone.status_code == 422

    blank_name = client.patch(
        "/me", json={"display_name": "   ", "phone_number": "08123456789"}
    )
    assert blank_name.status_code == 422

    # Profile remains incomplete after rejected updates
    assert client.get("/me").json()["profile_completed"] is False


def test_profile_update_rejects_blank_phone_number(client):
    signup(client, email="blankphone@example.com")
    ok = client.patch(
        "/me", json={"display_name": "Alvina", "phone_number": "08123456789"}
    )
    assert ok.status_code == 200
    assert ok.json()["phone_number"] == "+628123456789"

    # Blank / whitespace phone number must be rejected and preserve existing number
    for blank in ("", "   "):
        r = client.patch("/me", json={"display_name": "Alvina", "phone_number": blank})
        assert r.status_code == 422
    assert client.get("/me").json()["phone_number"] == "+628123456789"


def test_profile_includes_active_subscription_metadata(client):
    res = signup(client, email="sub@example.com")
    assert res.status_code == 200
    sub = res.json()["user"]["subscription"]
    assert sub["status"] == "active"
    assert sub["is_active"] is True
    assert sub["plan_name"] == "Selfty Basic"
    assert sub["billing_cycle"] == "Monthly Plan"

    member_since = date.fromisoformat(sub["member_since"])
    next_billing = date.fromisoformat(sub["next_billing_date"])
    assert next_billing > member_since

    # Consistent across /me and /dashboard
    assert client.get("/me").json()["subscription"] == sub
    assert client.get("/dashboard").json()["user"]["subscription"] == sub





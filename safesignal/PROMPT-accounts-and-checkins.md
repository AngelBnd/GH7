# SafeSignal — Agent Build Prompt: Accounts, Daily Check-In, C-SSRS Assessment, Journal

## Context

**SafeSignal** is an existing, working IoT crisis-intervention device. A physical
ESP32 button (double-press) pairs over Bluetooth to a browser-based PWA. On
trigger, the web app instantly shows offline-first grounding techniques while, in
parallel, a FastAPI backend places a phone call and SMS to configured contacts via
Twilio.

The current code is at `safesignal/` and it works end-to-end. **Read it first —
especially `server/main.py` and `webapp/app.js` — then extend it. Do not rewrite
it, and do not regress the existing trigger path.**

```
safesignal/
├── firmware/button_firmware.ino   # ESP32 BLE peripheral, double-press detection
├── webapp/                        # vanilla PWA: Web Bluetooth, offline shell, WS client
└── server/main.py                 # FastAPI: /trigger, /cancel, /ws + Twilio
```

Today the app is **single-user and stateless**: contacts come from two env vars
(`TRUSTED_CONTACT_NUMBER`, `CRISIS_LINE_NUMBER`) and events append to a flat
`events.log`. This task turns it into a **multi-user app with accounts**, and adds
a daily self-check-in flow.

This is a sensitive, safety-critical mental-health application. Prioritize
reliability, graceful degradation, and calm/non-clinical UX over feature creep.
Never diagnose, label, score-shame, or make assumptions about the user's mental
state. The app screens and connects people to help — it does not assess or treat.

---

## What to build

Five things, in this order:

1. **Sign-up** — email + password, and **collect trusted contacts during sign-up**.
2. **Sign-in / sign-out** — session tokens.
3. **Dashboard** — the signed-in home; shows check-in state, button pairing, contacts.
4. **Daily check-in — exactly one per day, token-gated**, which opens a *session*.
5. Within each session: **C-SSRS assessment** (submit answers → risk stage) and a
   **journal entry**.

A "session" = one day's check-in. It contains one assessment and one journal entry.

---

## Tech stack

Keep the existing stack. Additions:

| Concern | Choice |
|---|---|
| Storage | **SQLite** via SQLAlchemy 2.x + Alembic migrations (see the DB flag below) |
| Password hashing | **Argon2id** (`argon2-cffi`). Not bcrypt, not SHA-anything. |
| Sessions | Opaque random tokens (`secrets.token_urlsafe(32)`), **stored hashed**, delivered as an `httpOnly; Secure; SameSite=Lax` cookie |
| Frontend | Vanilla HTML/CSS/JS, matching the existing PWA style — no framework, no build step |

Add to `requirements.txt`: `sqlalchemy>=2.0`, `alembic>=1.13`, `argon2-cffi>=23.1`,
`email-validator>=2.0`.

---

## STOP AND ASK — resolve these with me before writing code

These are not implementation details. Get an answer on each; do not pick a default
and move on.

### 1. The `119 ext. 8` fallback probably cannot be dialed by Twilio at all

The requested fallback is **119 ext. 8** (Kemenkes / SEJIWA, Indonesia). There are
three independent problems, and you must verify each against current Twilio docs
before building anything that depends on it:

- **Short codes.** `119` is a 3-digit national short code, not an E.164 number.
  Twilio's Programmable Voice dials E.164 destinations; it does not route to
  arbitrary national short codes.
- **Emergency numbers.** Twilio blocks emergency-services dialing except via
  specific, separately-provisioned products with registered-address requirements.
  `119` is Indonesia's health emergency line.
- **The extension.** Even if `119` connected, `ext. 8` is not part of the number —
  it is a DTMF tone sent *after* the IVR answers. That requires TwiML
  `<Play digits="8"/>` timed against a menu whose prompt timing you do not control
  and cannot test without calling a live emergency line.

**Do not test this by placing real calls to 119.** That is a live emergency
service.

**Likely correct design, which I need to approve:** the fallback is *not* a
server-placed call. Instead the app surfaces `119` prominently in the grounding
overlay as a `tel:119` tap-to-dial link (the user's own handset dials it natively,
which sidesteps all three problems) and the SMS path stays as-is for trusted
contacts. Ask me before assuming otherwise.

Also: **verify the current status of 119 ext. 8 before shipping.** It was
introduced as SEJIWA, a COVID-era psychological support line, and its present
availability and hours should be confirmed from a current Kemenkes source rather
than assumed. Do not hardcode a number you have not confirmed is live. Flag what
you find.

### 2. Contact ordering — `contact_list()` stays a deliberate, visible decision

The existing docstring in `contact_list()` says this must never change silently.
It now has to become per-user. The requested behavior is: *if the user gave
trusted contacts, call them; if not, fall back to the Indonesian hotline.*

Confirm this exact ordering with me before implementing:

1. The user's trusted contacts, in their configured priority order.
2. The crisis line — **and tell me**: is the crisis line contacted *always* (after
   the trusted contacts, as the current code does), or *only* when the user has no
   trusted contacts (as "defaults to" implies)? These are meaningfully different
   products. I have to pick; you must not.
3. Direct emergency-services dialing stays **out**, as today.

### 3. Auth must not gate the panic button

This is the biggest risk in the whole task. Someone in crisis must never hit a
login wall. **The `/trigger` path must keep working without an interactive login.**

Proposed approach, needs my sign-off: at pairing, the device/browser stores a
long-lived **device token** bound to the user account, kept in `localStorage`, and
`/trigger` authenticates with that instead of a session cookie. A logged-out or
expired-session browser still triggers fine. Sign-out must **not** revoke the
device token unless the user explicitly asks to unpair.

Also confirm: what happens when an *unregistered* browser triggers? (Today it
works and calls the env-var contacts.) Options are (a) keep an anonymous path that
dials the default hotline, or (b) require pairing first. Ask me.

### 4. This puts mental-health data in a database

The existing README flags moving off the flat file as a privacy decision to make
explicitly. This task forces it: C-SSRS responses are **sensitive health data**
about suicidal ideation, tied to an identified person, plus free-text journals,
plus the optional geolocation the trigger path already collects.

Before writing the schema, tell me your plan and get my answer on:

- **Encryption at rest** for `assessments.answers` and `journal_entries.body`.
- **Retention** — do assessments and journals live forever by default?
- **Deletion** — is there an account-delete that actually purges, not soft-deletes?
- **Who can read it** — is this admin-readable? Does anyone but the user ever see it?
- **Jurisdiction** — an Indonesian-market app handling health data implicates
  Indonesia's PDP Law (UU 27/2022). Do not attempt to advise me on compliance.
  Flag it as a question for a human and move on.

Do not add analytics, telemetry, or third-party scripts to any page that renders
assessment or journal content.

### 5. The C-SSRS is a licensed instrument

The Columbia Protocol (C-SSRS) is copyrighted by The Research Foundation for
Mental Hygiene / Columbia University. It is free for many uses **but requires
permission/registration**, and it is not to be modified. Flag this to me as a
licensing question before shipping. Reproduce the six items **verbatim** from the
attached `C-SSRS Self-Report - Recent` form — do not reword, abbreviate, soften,
or "improve" them. Rewording a validated instrument invalidates it.

### 6. Should a `high` risk stage auto-trigger the alert?

An assessment returning `high` is exactly the situation the button exists for. But
auto-firing calls from a screening form is a decision with real consequences —
false positives call someone's family; it also creates an incentive for users to
answer dishonestly to avoid the call, which defeats the screener.

My instinct is **no auto-trigger**: show the crisis resources and a prominent,
pre-armed "reach my contacts now" button the user taps themselves. But this is my
call, not yours. Ask.

---

## Data model

```
users
  id, email (unique, citext), password_hash, display_name,
  timezone (IANA, e.g. "Asia/Jakarta"), created_at, deleted_at

trusted_contacts
  id, user_id → users, label, phone_e164, priority (int), created_at
  # priority defines call order. Validate E.164 on write.

auth_sessions
  token_hash (unique), user_id → users, created_at, expires_at, revoked_at

device_tokens
  token_hash (unique), user_id → users, label, created_at, revoked_at
  # long-lived; authenticates /trigger without an interactive login

check_in_tokens
  token_hash (unique), user_id → users, local_date, issued_at, redeemed_at

check_in_sessions
  id, user_id → users, local_date, started_at, completed_at
  UNIQUE (user_id, local_date)          # ← the real one-per-day guard

assessments
  id, session_id → check_in_sessions (unique), answers (JSON), risk_stage,
  computed_at

journal_entries
  id, session_id → check_in_sessions (unique), body, created_at, updated_at
```

Keep `events.log` working as-is for trigger auditing; do not migrate it in this
task. Add `user_id` to the records it already writes.

---

## The "one check-in per day, token-based" flow

Implement both layers — the token is the mechanism, the constraint is the guard:

1. `GET /checkin/today` → returns `{ status, token? }`. `status` is
   `available | completed`. If available, mint a single-use `check_in_token`
   scoped to `(user_id, local_date)` and return it.
2. `POST /checkin` with that token → redeems it (sets `redeemed_at`), creates the
   `check_in_session`, returns the session id.
3. **`UNIQUE (user_id, local_date)` is what actually enforces one-per-day.** A
   token can be replayed, raced, or double-submitted from a flaky mobile
   connection; the constraint cannot. Catch the integrity error and return the
   *existing* session rather than a 500 — a double-submit should be idempotent,
   not an error the user sees.

**"Day" means the user's local day**, from `users.timezone`, not the server's.
A user in `Asia/Jakarta` rolls over at midnight WIB. Store `local_date` as a plain
date computed in their zone. Do not use UTC dates for this; it will silently
produce wrong rollovers for every user not on UTC.

A missed day is **not** a failure state. No streaks, no guilt copy, no "you broke
your chain." If the user misses three days, the dashboard says nothing about it.

---

## C-SSRS assessment

Six yes/no items, verbatim from the attached form, with the form's conditional
routing:

- Q1, Q2 always shown.
- **If Q2 = yes** → show Q3, Q4, Q5, Q6.
- **If Q2 = no** → skip directly to Q6.
- **If Q6 = yes** → ask the follow-up: *"If YES, did this occur in the past 3
  months?"* Store this as its own field (`q6_past_3_months`), not folded into Q6.

### Risk staging

You asked for `Q4/5/6 = high, Q3 = moderate, Q1/2 = low`. That is close to the
standard C-SSRS triage but **collapses a distinction the instrument makes**: Q6
splits on recency. Lifetime behavior with nothing in the past 3 months is
*moderate*; behavior within the past 3 months is *high*. Treating a suicide
attempt from fifteen years ago as identical to one from last month will
over-escalate a large number of people and train them to stop answering honestly.

Implement the standard triage, in **one reviewable function with no branches
elsewhere in the codebase**:

```python
def risk_stage(a: Answers) -> str:
    """Standard C-SSRS Screener triage. DELIBERATE CLINICAL LOGIC —
    do not change silently; see PROMPT-accounts-and-checkins.md.
    """
    if a.q4 or a.q5 or (a.q6 and a.q6_past_3_months):
        return "high"
    if a.q3 or (a.q6 and not a.q6_past_3_months):
        return "moderate"
    if a.q1 or a.q2:
        return "low"
    return "none"
```

**Flag this deviation from my spec back to me** rather than treating it as
approved because it appears here. If I want the simpler rule, I'll say so.

### Presenting the result

- **Never show the user a number, score, or "level 3 of 4."** Stages are internal
  routing, not a grade.
- Never render the word "high risk" at the user. Plain, non-clinical, non-alarming
  language only; something closer to *"Thanks for answering honestly. Here's what's
  available right now."*
- **Every stage, including `none`, shows the crisis resources.** Someone who
  answered all-no still gets the same calm off-ramp. Only the prominence changes.
- Write the result copy and bring it to me for review — **do not ship user-facing
  wording for this screen without my sign-off**, same rule as `VOICE_MESSAGE` and
  the grounding copy.

---

## Journal

One free-text entry per session. Plain textarea, optional, no character minimum,
no prompts that fish for symptoms.

- **Never analyze, score, sentiment-classify, or LLM-process journal text.** It is
  the user's, not the system's. It is stored and shown back to them, nothing else.
- Editable by the user after the fact.
- Autosave to `localStorage` as they type so a crash or a dead battery doesn't eat
  what they wrote; sync to the server on submit.
- Journals must render on the dashboard as *their* writing — no summaries, no
  "insights," no mood graphs derived from it.

---

## Endpoints

```
POST   /auth/signup          {email, password, display_name, timezone, contacts[]}
POST   /auth/signin          {email, password}
POST   /auth/signout
GET    /me
DELETE /me                          # real deletion — see privacy flag

GET    /me/contacts
POST   /me/contacts          {label, phone_e164, priority}
DELETE /me/contacts/{id}

GET    /dashboard                   # check-in state, contacts, recent sessions
GET    /checkin/today               # → {status, token?}
POST   /checkin              {token}  → {session_id}
POST   /sessions/{id}/assessment   {q1..q6, q6_past_3_months} → {stage, resources}
POST   /sessions/{id}/journal      {body}
GET    /sessions/{id}
```

Existing `/trigger`, `/cancel`, `/ws`, `/health` keep their contracts. `/trigger`
gains device-token auth (see flag 3) and resolves contacts per-user.

### Auth hardening — non-negotiable

- Rate-limit `/auth/signin` and `/auth/signup` per-IP **and** per-email.
- Sign-in returns an identical generic error for unknown-email and wrong-password.
  Do not leak which accounts exist.
- Timing-safe comparison on token lookup; store `sha256(token)`, never the token.
- Rotate the session token on sign-in. Bind nothing to a user-supplied value.
- `/sessions/{id}/*` must verify the session **belongs to the caller**. An IDOR
  here leaks someone's suicidality assessment. Write a test that proves user A
  gets a 404 — not a 403, which confirms existence — on user B's session.
- CORS currently defaults to `*`. That cannot ship alongside cookie auth. Set
  `ALLOWED_ORIGINS` to the real origin and `allow_credentials=True`.

---

## Sign-up: collecting trusted contacts

Contacts are collected **during** sign-up, but:

- **Skippable.** A required contact field at sign-up is a wall in front of a
  crisis app. "Skip for now" must be present and must not be a dark pattern.
  Skipping is the case that lands on the hotline fallback — that is the point of
  the fallback, not a degraded state to nag about.
- Validate E.164. Indonesian users will type `08xx…` — normalize to `+628xx…`
  rather than rejecting. Show them the normalized number and let them fix it.
- Explain, in one plain sentence, what a trusted contact will actually receive: a
  phone call and a text saying you pressed the button. People should know what
  they're signing their sister up for.
- **The app cannot verify consent from the contact**, and I don't want a
  verification SMS gate in v1. Note the gap; don't build around it silently.

---

## Testing checklist

- [ ] Sign-up → sign-in → dashboard round-trip
- [ ] Sign-up with contacts skipped → falls back to the hotline path (per flag 1's resolution)
- [ ] Sign-up with contacts → they appear in `contact_list()` in priority order
- [ ] `08xx` normalizes to `+628xx`
- [ ] Second check-in on the same local day is rejected/idempotent, not a 500
- [ ] Concurrent double-`POST /checkin` yields one session, not two (race the constraint)
- [ ] Day rollover is correct for `Asia/Jakarta`, not UTC — test at 23:59 and 00:01 WIB
- [ ] Replaying a redeemed `check_in_token` fails
- [ ] Q2=no correctly skips to Q6
- [ ] Risk staging: table-test all 6 items incl. both Q6 recency branches
- [ ] Q6=yes/recent → high; Q6=yes/not-recent → moderate (the distinction from my spec)
- [ ] Journal saves, edits, and survives a reload mid-typing
- [ ] User A gets 404 on user B's session/assessment/journal
- [ ] Sign-in does not reveal whether an email exists
- [ ] **`/trigger` still fires with the browser signed out** (regression)
- [ ] **Grounding overlay still renders instantly with zero network** (regression)
- [ ] Existing smoke test still passes

---

## Definition of done

A new user signs up, optionally adds trusted contacts, and lands on a dashboard.
Once per local day they can check in: answer the six C-SSRS items, get a calm
non-clinical response with crisis resources always present, and write a journal
entry. A second check-in the same day is refused gracefully. The physical button
still works — signed out, offline, instantly — and now calls *that user's*
contacts, falling back to the hotline when they have none.

## Rules that outrank everything above

- If a change would make the panic button slower, less reliable, or conditional on
  auth, network, or a database read — don't. That path is the product.
- Grounding copy, `VOICE_MESSAGE`, `SMS_MESSAGE`, assessment-result copy, and
  `contact_list()` ordering: **bring changes to me, never decide them**.
- Never invent clinical logic, thresholds, or interpretations not in the
  instrument.
- When the safe thing and the requested thing conflict, say so and wait.

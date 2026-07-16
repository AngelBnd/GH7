# SafeSignal

A web-connected crisis-intervention device. A physical ESP32 button
(double-press to trigger) pairs over Bluetooth to a browser-based PWA. On
trigger, the web app **instantly** shows offline-first grounding techniques
while, in parallel, a backend places a phone call and SMS to the user's trusted
contacts via Twilio.

Alongside the button, SafeSignal offers an optional account with a **once-daily
check-in**: a C-SSRS screening, a calm non-clinical response, and a private
journal entry.

Design priorities: reliability, graceful degradation, and a calm,
non-clinical UX. The grounding content never depends on connectivity, and
**the button never depends on being signed in**.

```
safesignal/
├── firmware/button_firmware.ino   # ESP32 BLE peripheral, double-press detection
├── webapp/                        # vanilla PWA: Web Bluetooth, offline shell, WS client
│   ├── index.html                 # panic surface + pairing (works signed out, offline)
│   ├── signup / signin            # account, trusted contacts
│   ├── dashboard.html             # check-in state, contacts, journal history
│   └── checkin.html               # C-SSRS assessment + journal
└── server/
    ├── main.py                    # FastAPI: crisis path + accounts + check-in
    ├── db.py                      # SQLAlchemy models (SQLite)
    ├── auth.py                    # Argon2 passwords, opaque tokens, rate limiting
    ├── assessment.py              # C-SSRS items + risk staging
    ├── phone.py                   # E.164 normalization (08xx -> +628xx)
    └── test_safesignal.py         # pytest suite
```

## How the pieces talk

```
[ESP32 button] --BLE notify--> [PWA in Chrome/Edge] --POST /trigger--> [FastAPI]
                                     |    ^                               |
                     grounding UI    |    '------- WS /ws status ---------'
                     (instant,       |                                    |
                      fully offline) |                            [Twilio call + SMS]
```

## 1. Firmware bring-up

1. Open `firmware/button_firmware.ino` in the Arduino IDE with the ESP32 core
   installed (uses the built-in BLE Arduino library — no extra installs).
2. Wire a momentary button between **GPIO 4** and **GND** (internal pull-up is
   used). Optional: LiPo through a 1:2 divider on **GPIO 34** for battery.
3. Flash, open Serial Monitor at **115200**, and verify:
   - Two presses within **600 ms** log `Double-press … — TRIGGER`.
   - A single press, or two presses spaced wider, do **not** trigger.
   - After disconnecting from the web app, `restarting advertising` appears
     and re-pairing works without a power cycle.

## 2. Web app

Web Bluetooth requires a **secure context**: serve over HTTPS, or use
`http://localhost` in dev.

```sh
cd webapp
python -m http.server 8080     # dev only; then open http://localhost:8080
```

For phones / production, put it behind TLS (ngrok, Caddy, or nginx):

```sh
ngrok http 8080
```

Then edit the constants at the top of `webapp/app.js`:

- `SERVER_HTTP_URL` / `SERVER_CANCEL_URL` / `SERVER_WS_URL` → your deployed
  backend (use `wss://` when the backend is behind TLS).
- `SERVICE_UUID` / `TRIGGER_CHAR_UUID` / `BATTERY_CHAR_UUID` must be
  **identical** to `firmware/button_firmware.ino`. A mismatch is the most
  common cause of "it doesn't connect".

> **Browser support (hard constraint):** Web Bluetooth only exists in
> Chrome/Edge on desktop and Android. There is no Safari/iOS support and no
> polyfill. The UI says so in the fine print; on unsupported browsers the
> on-screen support button still works.
>
> **Known tradeoff:** the tab must stay open/foregrounded for BLE to keep
> listening reliably. Don't patch around this with background-audio hacks —
> if it becomes a blocker, that's the signal to consider a native wrapper.

## 3. Backend

```sh
cd server
python -m venv .venv && . .venv/bin/activate   # or .venv\Scripts\activate on Windows
pip install -r requirements.txt
cp .env.example .env                            # fill in Twilio + contacts
uvicorn main:app --host 0.0.0.0 --port 8000
```

- Leaving the Twilio values empty runs the server in **simulation mode**:
  events still log and the status feed still streams, but no real calls or
  texts are placed. Good for end-to-end testing without live credentials.
- Every event is appended to `events.log` as JSON lines.
- `GET /health` reports which mode it's in.
- Tables are created on startup. **There are no migrations yet** — `db.py` uses
  `create_all`. Add Alembic before the first schema change reaches real users.

> **`.env` gotcha:** never put a comment on the same line as an *empty* value.
> python-dotenv only strips inline comments when a value precedes them, so
> `CRISIS_LINE_NUMBER=   # E.164` parses as the literal string `"# E.164"`. The
> server now validates and drops junk numbers rather than dialing them, but
> keep comments on their own lines.

Run the tests:

```sh
python -m pytest test_safesignal.py -v
```

### Contact ordering — deliberate decision

`contact_list()` in `server/main.py` decides **who gets called and in what
order**. Current behavior:

1. The user's own trusted contacts, in their configured priority order.
2. **Only if they have none**, fall back to `CRISIS_LINE_NUMBER` — a real,
   dialable E.164 line, if you've configured one. This is *fallback*
   semantics: users with trusted contacts do **not** also get the crisis line.
3. Direct emergency-services dialing is intentionally absent — VoIP 911/112
   rules carry real legal weight.

Change that function only as a deliberate, reviewed decision.

### The 119 hotline is shown, not dialed

Indonesia's **119 ext. 8** (Kemenkes) is surfaced in the UI as a `tel:119`
tap-to-dial link — the user's own handset places the call. Twilio never dials
it, for three independent reasons:

1. `119` is a national **short code**, not an E.164 number; Programmable Voice
   dials E.164 destinations.
2. Twilio **blocks emergency-services dialing** outside separately-provisioned
   products with registered-address requirements.
3. `ext. 8` is a **DTMF tone sent after an IVR answers**, not part of the
   number — it would need `<Play digits="8"/>` timed against a menu we neither
   control nor can test without calling a live emergency line.

Routing it through the handset sidesteps all three. Because the overlay must
render offline, the number is **baked into `app.js`** (`DEFAULT_RESOURCES`) as
well as served by the API — keep the two in sync.

> **Unverified:** 119 ext. 8 launched as SEJIWA, a COVID-era psychological
> support line. **Confirm it is currently live, and its hours, with a current
> Kemenkes source before shipping.** Do not test by calling it.

### Accounts and the crisis path

The panic button **must never hit a login wall**. `POST /trigger` authenticates
with a long-lived **device token** in `localStorage`, not the session cookie:

- Signing out does **not** revoke it — the button keeps working. Only
  `POST /me/unpair` revokes it.
- A browser with **no account at all** still triggers, and still gets the
  crisis resources back.

### C-SSRS assessment

`server/assessment.py` holds the six items **verbatim** from the C-SSRS
Self-Report (Recent) form, the form's routing (Q2=no → skip to Q6; Q6=yes → ask
the 3-month recency follow-up), and the risk staging.

> **Licensing:** the Columbia Protocol (C-SSRS) is copyrighted by The Research
> Foundation for Mental Hygiene / Columbia University. It is free for many uses
> but **requires permission/registration** and must not be modified. Resolve
> this before shipping.

Staging is standard triage, in one function:

| Answers | Stage |
|---|---|
| Q4, Q5, or Q6 **within past 3 months** | high |
| Q3, or Q6 **lifetime only** | moderate |
| Q1 or Q2 | low |
| none endorsed | none |

**This deviates from the original spec** (`Q4/5/6 = high`), which collapsed Q6's
recency split. A lifetime attempt is not clinically equivalent to a recent one,
and treating them alike over-escalates and teaches users to answer dishonestly.
Revisit deliberately if you disagree.

Rules the UI enforces:

- **No score, number, or stage label is ever shown to the user.** Stages route
  prominence; they don't grade.
- **Every stage — including `none` — shows the crisis resources.**
- **A `high` stage does not auto-trigger the alert.** The reach-out button is
  offered, pre-armed; the user taps it themselves. Auto-firing from a screener
  calls someone's family on a false positive and incentivizes dishonest
  answers.

### Journal

One optional free-text entry per check-in session, editable afterwards,
autosaved to `localStorage` while typing. It is **never analyzed, scored,
sentiment-classified, or LLM-processed** — stored and shown back to the user,
nothing else.

### Wording — deliberate decision

`VOICE_MESSAGE` and `SMS_MESSAGE` in `main.py`, and the grounding copy in
`index.html`, are intentionally plain-language, calm, and non-clinical. Treat
wording changes like contact-order changes: deliberate and reviewed.

## 4. Privacy notes

**This app now stores sensitive health data.** `safesignal.db` holds C-SSRS
responses about suicidal ideation, free-text journals, and phone numbers, all
tied to identified people. These are open questions, not settled decisions:

- **Nothing is encrypted at rest.** `assessments.answers` and
  `journal_entries.body` are plain columns in a SQLite file.
- **There is no retention policy.** Assessments and journals live forever until
  the account is deleted.
- **`DELETE /me` is a real purge** — rows cascade and the user's lines are
  rewritten out of `events.log`. It is not a soft delete.
- **Nothing is admin-readable by design**, but nothing prevents it either:
  anyone with the DB file has everything.
- **Jurisdiction:** an Indonesian-market app handling health data implicates
  Indonesia's PDP Law (UU 27/2022). That needs a human answer, not a code
  change.
- If the browser grants geolocation within 4 s of a trigger, approximate
  coordinates are sent to the server, included in the SMS as a maps link, and
  written to `events.log`. To drop that trade-off, remove
  `getLocationQuickly()` from the trigger payload in `app.js`.

Do not add analytics, telemetry, or third-party scripts to any page that
renders assessment or journal content.

### Auth hardening in place

Argon2id passwords; opaque tokens stored only as `sha256`; a fresh session
token per sign-in; identical generic errors for unknown-email and
wrong-password (with timing equalized); `404`-not-`403` on other users'
sessions so existence never leaks; per-IP and per-email rate limiting on
`/auth/*`.

Two caveats:

- **Rate limiting is in-memory.** It doesn't survive a restart and doesn't
  coordinate across workers. Move it to Redis before running more than one
  uvicorn worker.
- **CORS + cookies:** `ALLOWED_ORIGINS` must name the exact origin serving
  `webapp/`; `*` cannot ship alongside cookie auth. Serve the PWA and the API
  from the same registrable domain so the `SameSite=Lax` cookie is sent.

### Consent gap

SafeSignal **cannot verify that a trusted contact agreed to be one**. There is
no verification SMS in v1. Someone can be added, and called, without ever
opting in. Noted rather than solved.

## 5. Testing checklist

Covered by `python -m pytest test_safesignal.py` (52 tests):

- [x] Sign-up → sign-in → dashboard round-trip
- [x] Sign-up with contacts skipped → hotline fallback path
- [x] Trusted contacts resolve in priority order
- [x] `08xx` normalizes to `+628xx`; junk is rejected
- [x] A bad contact at sign-up leaves no half-made account
- [x] Second check-in the same local day is idempotent, not a 500
- [x] The `UNIQUE(user_id, local_date)` constraint — not the token — is the guard
- [x] Replaying a redeemed check-in token creates no second session
- [x] Another user's check-in token is rejected
- [x] Day rollover is correct for `Asia/Jakarta`, not UTC (23:59 vs 00:01 WIB)
- [x] Risk staging table-tested across all six items and both Q6 recency branches
- [x] Result copy contains no stage label, score, or "risk"
- [x] Journal saves and edits
- [x] User A gets **404** (not 403) on user B's session/assessment/journal
- [x] Sign-in doesn't reveal whether an email exists
- [x] **`/trigger` fires while signed out** (device token)
- [x] **`/trigger` fires with no account at all**
- [x] Device token survives sign-out
- [x] `/cancel` after completion returns 200 and doesn't throw
- [x] A malformed `CRISIS_LINE_NUMBER` is dropped, never dialed
- [x] 119 is never handed to Twilio as a dialable contact
- [x] `DELETE /me` purges rows *and* audit-log lines

Still needs hardware or a browser — **not yet verified**:

- [ ] Double-press timing accuracy (600 ms window; singles/slow pairs ignored)
- [ ] Grounding UI renders with zero network dependency (airplane mode)
- [ ] Cold load with no connectivity still works (service worker shell cache)
- [ ] Twilio call + SMS actually fire with live credentials
- [ ] Live WebSocket status updates appear in the overlay
- [ ] Cancel button halts the breathing animation
- [ ] Reconnect flow works after BLE range loss (walk away and back)
- [ ] Phone locked → unlock → still connected or auto-reconnects
- [ ] `prefers-reduced-motion` shows static breathing text, no animated circle
- [ ] Low-battery notice appears when firmware reports ≤ 20%
- [ ] Sign-up → check-in → journal on a real phone

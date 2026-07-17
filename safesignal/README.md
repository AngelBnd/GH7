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
├── webapp/                        # React + Vite PWA (Web Bluetooth, offline shell, WS)
│   ├── src/routes/
│   │   ├── Home.jsx               # `/`         panic surface + pairing (public)
│   │   ├── SignUp.jsx             # `/signup`
│   │   ├── SignIn.jsx             # `/signin`
│   │   ├── CheckIn.jsx            # `/checkin`  assessment -> branch -> journal
│   │   ├── Dashboard.jsx          # `/dashboard`
│   │   └── Help.jsx               # `/help`     professional help (public)
│   ├── src/hooks/
│   │   ├── useAlert.js            # the crisis path: overlay, /trigger, /ws, wake lock
│   │   └── useBleButton.js        # pairing + reconnect
│   └── src/components/
│       ├── GroundingOverlay.jsx
│       ├── ProfessionalHelp.jsx   # the "high" branch
│       └── ResourceLinks.jsx      # tap-to-dial crisis numbers
└── server/
    ├── main.py                    # FastAPI: crisis path + accounts + check-in
    ├── db.py                      # SQLAlchemy models (SQLite)
    ├── auth.py                    # Argon2 passwords, opaque tokens, rate limiting
    ├── assessment.py              # C-SSRS items, risk staging, result copy
    ├── phone.py                   # E.164 normalization (08xx -> +628xx)
    └── test_safesignal.py         # pytest suite
```

## The check-in flow

```
sign in / sign up
      |
      v
  assessment (C-SSRS, 6 items)
      |
      +-- none / low / moderate --> offer to add a trusted contact --> journal
      |
      '-- high ------------------> "this is more than SafeSignal is built to
                                     hold" + nearest hospital + crisis line
                                     (grounding & button still reachable)
                                                                     --> journal
```

Signing in routes straight to `/checkin` when today's check-in is still open,
and to `/dashboard` once it's done.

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

## 2. Web app (React + Vite)

Web Bluetooth requires a **secure context**: serve over HTTPS, or use
`http://localhost` in dev.

```sh
cd webapp
npm install
npm run dev        # http://localhost:8080
```

```sh
npm run build      # -> dist/
npm run preview    # serve the built app on :8080
```

**The app is a SPA — it needs a server that falls back to `index.html`** for
routes like `/checkin` and `/dashboard`. `npm run dev` and `npm run preview` do
this. A plain `python -m http.server` does **not**, and deep links will 404;
behind nginx/Caddy, configure the SPA fallback.

Config lives in `webapp/src/config.js`:

- `API_BASE` → your deployed backend (override with a `VITE_API_BASE` env var
  at build time). `SERVER_WS_URL` is derived from it, so `https://` gives you
  `wss://` automatically.
- `SERVICE_UUID` / `TRIGGER_CHAR_UUID` / `BATTERY_CHAR_UUID` must be
  **identical** to `firmware/button_firmware.ino`. A mismatch is the most
  common cause of "it doesn't connect".
- `DEFAULT_RESOURCES` is the **baked-in** crisis number. The overlay must render
  offline, so it can't be fetched — keep it in sync with the server's
  `CRISIS_LINE_*` values.

For phones / production, put it behind TLS (ngrok, Caddy, or nginx):

```sh
ngrok http 8080
```

The service worker is generated by `vite-plugin-pwa` (Workbox) at build time and
precaches every hashed asset — that list can't be hand-maintained, which is why
the plugin is a dependency rather than a hand-written `service-worker.js`.

> **Conversion tradeoff:** the overlay markup used to be static HTML that
> painted before any JS ran. It now renders from a ~62 KB gzipped React bundle,
> which the service worker precaches. On a cold offline load that's a small
> extra delay before _anything_ paints. Once loaded, triggering is still
> synchronous and network-free. Worth re-measuring on a low-end phone.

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

> **`.env` gotcha:** never put a comment on the same line as an _empty_ value.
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
   dialable E.164 line, if you've configured one. This is _fallback_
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

| Answers                                | Stage    |
| -------------------------------------- | -------- |
| Q4, Q5, or Q6 **within past 3 months** | high     |
| Q3, or Q6 **lifetime only**            | moderate |
| Q1 or Q2                               | low      |
| none endorsed                          | none     |

**This deviates from the original spec** (`Q4/5/6 = high`), which collapsed Q6's
recency split. A lifetime attempt is not clinically equivalent to a recent one,
and treating them alike over-escalates and teaches users to answer dishonestly.
Revisit deliberately if you disagree.

Rules the UI enforces:

- **No score, number, or stage label is ever shown to the user.** Stages route
  prominence and branching; they don't grade.
- **Every stage — including `none` — shows the crisis resources.**
- **A `high` stage does not auto-trigger the alert.** Escalation is offered; the
  user acts on it. Auto-firing from a screener calls someone's family on a false
  positive and incentivizes dishonest answers.

### The `high` branch — honest about limits, never a dead end

`stage: "high"` returns `next_step: "professional_help"`, and the UI says
plainly that SafeSignal isn't built to hold this, points at professional care,
and offers to find a hospital.

Two properties that must not be optimized away:

- **No fabricated hospitals.** There is no hospital database, so "find a
  hospital near you" is a **Google Maps search** run against the user's real
  coordinates (location optional; a generic search works without it). Inventing
  hospital names, addresses, or phone numbers for someone in crisis would be
  actively dangerous, and a hardcoded list is the same bug with a slower fuse.
- **The escalation does not withdraw support.** The crisis line stays, grounding
  stays reachable, the button stays, the journal stays. Saying "this app can't
  help you" _and_ removing every other option is the one version of this screen
  that could do harm.

Two consequences worth revisiting (**flagged, not resolved**):

1. Branching visibly tells users which stage they landed in — the exact
   incentive to under-report that hiding the stage was meant to avoid.
   Answering honestly now costs you the app.
2. High-stage users skip contact setup, so **the person at greatest risk ends up
   with a button that has nobody to call**. They can still add contacts from the
   dashboard, but nothing prompts them to.

`/help` renders the same component and is reachable without an account — nobody
should have to answer six questions to find it.

### Journal

One optional free-text entry per check-in session, editable afterwards,
autosaved to `localStorage` while typing. It is **never analyzed, scored,
sentiment-classified, or LLM-processed** — stored and shown back to the user,
nothing else.

### Grounding: the 3-3-3 sequence

Pressing the button (or "I'd like support now") opens the overlay, which runs a
**3-3-3 sequence**: name three things you can **see**, then **hear**, then
**feel**. Each step has three boxes, answerable by **typing or speech**
(`GroundingSequence.jsx`, `useSpeechInput.js`).

Rules the component exists to enforce:

- **Answers are never judged.** Nothing validates *what* the user wrote — we
  count filled boxes and nothing more. Grounding works by directing attention,
  not by being graded; there is no wrong thing to notice. Semantic validation
  would mean telling someone mid-crisis that what they saw doesn't count.
- **"Let's try again" only ever means the microphone caught nothing.** It is
  never about the content of an answer.
- **The user is never trapped.** Every step skips, at any point, with nothing
  filled in. An incomplete step gets a nudge, not a block. A grounding exercise
  that won't let you leave is the opposite of grounding.
- **Typing is always equal to speech**, never a second-class fallback.
- Answers live in component state. They are **never sent to the server and
  never stored**.
- The crisis line, live contact status, and cancel button stay visible
  throughout — the exercise never hides them.

> **Speech privacy — flagged, not resolved.** In Chrome and Edge,
> `webkitSpeechRecognition` is **not on-device**: microphone audio is sent to
> the browser vendor's servers for transcription. A user's spoken words during a
> crisis therefore leave their phone and reach a third party we don't control.
> The mic is strictly optional and typing always works, but **users are not
> currently told this before they tap the mic** — decide whether that warning
> belongs in the UI.
>
> It also **needs network**, so it will not work in the offline case the overlay
> is explicitly built for, and it doesn't exist in Firefox at all. Typing is
> what always works; the mic hides itself when unsupported.
>
> Recognition language defaults to `navigator.language`. If Indonesian users on
> English-locale phones should dictate in Indonesian, that needs an explicit
> `lang` choice.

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

> **One test currently fails, and it is a real bug**, not a flaky test:
> `test_day_rollover_uses_user_timezone_not_utc`. `user_local_date()` in
> `main.py` was changed to `datetime.now(UTC).date()`, which ignores
> `users.timezone` — so a Jakarta user's check-in rolls over at **07:00 WIB**
> instead of midnight. That edit was a reasonable workaround for
> `ZoneInfoNotFoundError`, whose real cause was a missing `tzdata` dependency
> (now in `requirements.txt`). With `tzdata` installed, restoring the original
> body fixes it:
>
> ```python
> def user_local_date(user: User) -> date:
>     try:
>         tz = ZoneInfo(user.timezone)
>     except (ZoneInfoNotFoundError, ValueError):
>         tz = ZoneInfo("UTC")
>     return datetime.now(tz).date()
> ```

Covered by `python -m pytest test_safesignal.py` (57 passing):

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
- [x] `high` → `next_step: professional_help`; every other stage → `collect_contact`
- [x] `high` copy admits the app's limit without labelling the person
- [x] `/assessment/result-copy/{stage}` is public (so `/help` works signed out)
- [ ] **`user_local_date` honours `users.timezone`** — currently failing, see above
- [x] Journal saves and edits
- [x] User A gets **404** (not 403) on user B's session/assessment/journal
- [x] Sign-in doesn't reveal whether an email exists
- [x] **`/trigger` fires while signed out** (device token)
- [x] **`/trigger` fires with no account at all**
- [x] Device token survives sign-out
- [x] `/cancel` after completion returns 200 and doesn't throw
- [x] A malformed `CRISIS_LINE_NUMBER` is dropped, never dialed
- [x] 119 is never handed to Twilio as a dialable contact
- [x] `DELETE /me` purges rows _and_ audit-log lines

Verified in real Chrome against the real backend (26 checks, headless
puppeteer):

- [x] Home renders signed out; hotline is a `tel:119` link
- [x] Panic overlay + grounding steps render while signed out
- [x] `high` → limits admitted, hospital offered, **no** contact ask
- [x] `high` → crisis line + grounding still reachable (not a dead end)
- [x] `high` → hospital link is a real maps search, not fabricated data
- [x] `low` → contact ask, skippable, **no** professional-help branch
- [x] `08xx` normalizes to `+628xx` through the UI
- [x] Second check-in the same day offers no second assessment
- [x] `/help` renders signed out
- [x] No uncaught page errors across the flow

Grounding sequence, verified in real Chrome (30 checks; the Web Speech API is
stubbed — real recognition needs a mic and a network round-trip):

- [x] Runs see → hear → feel, three slots each
- [x] Typing all three advances; "Perfect!" beat between steps
- [x] Speech splits one utterance ("a fan, traffic and my breathing") across slots
- [x] Incomplete step nudges and offers a skip — never says the answer is wrong
- [x] Every step skippable with nothing filled; whole sequence skippable
- [x] Mic catching nothing says "didn't catch that" and points at typing
- [x] Mic hidden when the Speech API is absent; typing still works
- [x] Hotline, live status, and cancel stay visible throughout

Still needs hardware or a phone — **not yet verified**:

- [ ] Double-press timing accuracy (600 ms window; singles/slow pairs ignored)
- [ ] Grounding UI renders with zero network dependency (airplane mode)
- [ ] Cold load with no connectivity still works (Workbox precache)
- [ ] Twilio call + SMS actually fire with live credentials
- [ ] Live WebSocket status updates appear in the overlay
- [ ] Cancel button halts the breathing animation
- [ ] Reconnect flow works after BLE range loss (walk away and back)
- [ ] Phone locked → unlock → still connected or auto-reconnects
- [ ] `prefers-reduced-motion` shows static breathing text, no animated circle
- [ ] Low-battery notice appears when firmware reports ≤ 20%
- [ ] Bundle parse time on a low-end phone (see the conversion tradeoff above)

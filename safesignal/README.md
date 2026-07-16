# SafeSignal

A web-connected crisis-intervention device. A physical ESP32 button
(double-press to trigger) pairs over Bluetooth to a browser-based PWA. On
trigger, the web app **instantly** shows offline-first grounding techniques
while, in parallel, a backend places a phone call and SMS to a configured
trusted contact and crisis line via Twilio.

Design priorities: reliability, graceful degradation, and a calm,
non-clinical UX. The grounding content never depends on connectivity.

```
safesignal/
├── firmware/button_firmware.ino   # ESP32 BLE peripheral, double-press detection
├── webapp/                        # vanilla PWA: Web Bluetooth, offline shell, WS client
└── server/                        # FastAPI: /trigger, /cancel, /ws + Twilio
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
- `GET /health` reports mode and how many contacts are configured.

### Contact ordering — deliberate decision

`contact_list()` in `server/main.py` decides **who gets contacted and in what
order** (currently: trusted contact, then crisis line). Direct
emergency-services dialing is intentionally absent — VoIP 911/112 rules carry
real legal weight. Change that function only as a deliberate, reviewed
decision, never as a drive-by edit.

### Wording — deliberate decision

`VOICE_MESSAGE` and `SMS_MESSAGE` in `main.py`, and the grounding copy in
`index.html`, are intentionally plain-language, calm, and non-clinical. Treat
wording changes like contact-order changes: deliberate and reviewed.

## 4. Privacy notes

- If the browser grants geolocation within 4 s of a trigger, approximate
  coordinates are sent to the server, included in the SMS as a maps link, and
  written to `events.log`. If that trade-off isn't wanted, remove
  `getLocationQuickly()` from the trigger payload in `app.js`.
- `events.log` is a flat file containing timestamps and (optionally)
  locations. Moving it to a real database, or storing anything more, is a
  privacy decision to make explicitly — not a refactor to do in passing.

## 5. Testing checklist

- [ ] Double-press timing accuracy (600 ms window; singles/slow pairs ignored)
- [ ] Grounding UI renders with zero network dependency (airplane mode,
      network killed — overlay must appear instantly)
- [ ] Cold load with no connectivity still works (service worker shell cache)
- [ ] Trigger reaches server and appears in `events.log`
- [ ] Twilio call + SMS both fire (or simulate, in simulation mode)
- [ ] A failing contact doesn't stop the next one
- [ ] Live WebSocket status updates appear in the overlay
- [ ] Cancel button halts the breathing animation and posts to `/cancel`
- [ ] `/cancel` after completion returns 200 and doesn't throw
- [ ] Reconnect flow works after BLE range loss (walk away and back)
- [ ] Phone locked → unlock → still connected or auto-reconnects
- [ ] `prefers-reduced-motion` shows static breathing text, no animated circle
- [ ] Low-battery notice appears when firmware reports ≤ 20%

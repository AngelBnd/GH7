"""SafeSignal backend.

Endpoints:
  POST /trigger  — log the event, then (in the background) call + SMS each
                   configured contact via Twilio, continuing past failures.
  POST /cancel   — log a cancellation and stop contacting anyone not yet
                   reached. Safe to call even after the alert completed.
  WS   /ws       — live, human-readable status lines pushed to the web app
                   as each contact attempt happens.

Design notes:
  * The web app shows grounding content locally and never waits on this
    server; /trigger therefore ACKs immediately and does the Twilio work in a
    background task.
  * If Twilio credentials are missing, the server runs in SIMULATION mode:
    everything is logged and streamed, no real calls are placed. This keeps
    end-to-end dev/testing possible without live credentials.
  * Audit log is a JSON-lines flat file (events.log). Upgrade to a real DB
    before production — flagged in the README.
"""

import asyncio
import json
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from dotenv import load_dotenv
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

load_dotenv()

EVENTS_LOG = Path(os.getenv("EVENTS_LOG_PATH", "events.log"))

TWILIO_ACCOUNT_SID = os.getenv("TWILIO_ACCOUNT_SID", "")
TWILIO_AUTH_TOKEN = os.getenv("TWILIO_AUTH_TOKEN", "")
TWILIO_FROM_NUMBER = os.getenv("TWILIO_FROM_NUMBER", "")

SIMULATION_MODE = not (TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN and TWILIO_FROM_NUMBER)

# Spoken on the outbound call. Keep this plain-language, calm, and
# non-clinical. Any wording change should be a deliberate, reviewed decision.
VOICE_MESSAGE = (
    "Hello. This is an automated message from Safe Signal. "
    "Someone who trusts you pressed their Safe Signal button just now, "
    "and could use your support. Please reach out to them as soon as you can. "
    "Repeating: your contact pressed their Safe Signal button and could use "
    "your support. Please reach out to them soon."
)

SMS_MESSAGE = (
    "SafeSignal: your contact pressed their SafeSignal button at {time} "
    "and could use your support. Please reach out to them soon.{location}"
)
import os
from dotenv import load_dotenv # <-- 1. Import library pembaca .env

# <-- 2. Jalankan fungsi ini di baris paling atas (sebelum app = FastAPI())
load_dotenv() 

# <-- 3. Cara mengambil datanya harus menggunakan os.getenv()
TWILIO_ACCOUNT_SID = os.getenv("TWILIO_ACCOUNT_SID")
TWILIO_AUTH_TOKEN = os.getenv("TWILIO_AUTH_TOKEN")
TRUSTED_CONTACT_NUMBER = os.getenv("TRUSTED_CONTACT_NUMBER")
TWILIO_FROM_NUMBER = os.getenv("TWILIO_FROM_NUMBER")
CRISIS_LINE_NUMBER = os.getenv("CRISIS_LINE_NUMBER")

def contact_list() -> list[dict]:
    """Who gets contacted, in order.

    DELIBERATE ORDERING DECISION — do not change silently.
    Current order: trusted contact first, then the crisis line. Direct
    emergency-services dialing (911/112) is intentionally NOT here: VoIP
    emergency calling carries legal/regulatory requirements (registered
    address, callback number) that must be a visible, reviewed decision.
    """
    contacts = []
    trusted = os.getenv("TRUSTED_CONTACT_NUMBER")
    crisis = os.getenv("CRISIS_LINE_NUMBER")
    if trusted:
        contacts.append({"label": "your trusted contact", "number": trusted})
    if crisis:
        contacts.append({"label": "the crisis line", "number": crisis})
    return contacts


# --------------------------------------------------------------------------
# Audit log (JSON lines)
# --------------------------------------------------------------------------

def log_event(kind: str, detail: dict) -> None:
    record = {
        "ts": datetime.now(timezone.utc).isoformat(),
        "kind": kind,
        **detail,
    }
    with EVENTS_LOG.open("a", encoding="utf-8") as f:
        f.write(json.dumps(record, ensure_ascii=False) + "\n")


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
    from twilio.rest import Client  # imported lazily so simulation mode
                                    # works without the package configured
    return Client(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN)


def place_call(number: str) -> str:
    """Synchronous Twilio voice call. Returns the call SID."""
    client = _twilio_client()
    twiml = f'<Response><Say voice="alice">{VOICE_MESSAGE}</Say></Response>'
    call = client.calls.create(to=number, from_=TWILIO_FROM_NUMBER, twiml=twiml)
    return call.sid


def send_sms(number: str, body: str) -> str:
    """Synchronous Twilio SMS. Returns the message SID."""
    client = _twilio_client()
    msg = client.messages.create(to=number, from_=TWILIO_FROM_NUMBER, body=body)
    return msg.sid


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

async def notify_contacts(trigger: "TriggerPayload") -> None:
    """Call + SMS every configured contact, continuing past failures."""
    contacts = contact_list()
    if not contacts:
        await manager.broadcast(
            "No contacts are configured on the server — check .env."
        )
        log_event("config_error", {"error": "no contacts configured"})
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
            await manager.broadcast(
                f"Alert cancelled — skipping {contact['label']}."
            )
            log_event("contact_skipped", {
                "alert_id": trigger.alert_id,
                "contact": contact["label"],
                "reason": "cancelled",
            })
            continue

        await manager.broadcast(f"Reaching out to {contact['label']}…")

        for channel, action in (("call", place_call),
                                ("sms", lambda n: send_sms(n, sms_body))):
            try:
                if SIMULATION_MODE:
                    sid = f"SIMULATED-{channel}"
                    await asyncio.sleep(0.5)  # keep the status feed readable
                else:
                    # Twilio SDK is blocking — keep it off the event loop.
                    sid = await asyncio.to_thread(action, contact["number"])
                any_success = True
                log_event(f"{channel}_placed", {
                    "alert_id": trigger.alert_id,
                    "contact": contact["label"],
                    "sid": sid,
                })
                verb = "Phone call placed to" if channel == "call" else "Text message sent to"
                await manager.broadcast(f"{verb} {contact['label']}.")
            except Exception as exc:  # noqa: BLE001 — one failure must never
                                      # stop the remaining contacts/channels
                log_event(f"{channel}_failed", {
                    "alert_id": trigger.alert_id,
                    "contact": contact["label"],
                    "error": str(exc),
                })
                noun = "phone call to" if channel == "call" else "text message to"
                await manager.broadcast(
                    f"Couldn't complete the {noun} {contact['label']} — "
                    "trying the next step."
                )

    if any_success:
        await manager.broadcast("All contact steps finished.")
    else:
        await manager.broadcast(
            "None of the contact steps went through. If you can, please call "
            "someone you trust directly."
        )
    log_event("alert_finished", {
        "alert_id": trigger.alert_id,
        "any_success": any_success,
        "cancelled": cancel_requested.is_set(),
    })


# --------------------------------------------------------------------------
# API
# --------------------------------------------------------------------------

class TriggerPayload(BaseModel):
    alert_id: Optional[str] = None
    source: Optional[str] = None          # "button" | "manual"
    triggered_at: Optional[str] = None
    location: Optional[dict] = None       # {lat, lon, accuracy_m} or null


class CancelPayload(BaseModel):
    alert_id: Optional[str] = None


app = FastAPI(title="SafeSignal server")

# The PWA is typically served from a different origin (e.g. ngrok/Caddy).
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Mengizinkan semua origin (termasuk localhost:8080 kamu)
    allow_credentials=True,
    allow_methods=["*"],  # Mengizinkan semua method termasuk POST dan OPTIONS
    allow_headers=["*"],  # Mengizinkan semua header
)


@app.post("/trigger")
async def trigger(payload: TriggerPayload):
    cancel_requested.clear()
    log_event("trigger", payload.model_dump())
    # ACK immediately; Twilio work happens in the background and streams
    # progress over /ws. The web app never blocks on this response.
    asyncio.create_task(notify_contacts(payload))
    return {"status": "received", "simulation": SIMULATION_MODE}


@app.post("/cancel")
async def cancel(payload: CancelPayload):
    # Must never throw, even if called after the alert already completed —
    # the flag is simply set and logged either way.
    cancel_requested.set()
    log_event("cancel", payload.model_dump())
    await manager.broadcast("Cancellation received.")
    return {"status": "cancelled"}


@app.websocket("/ws")
async def websocket_endpoint(ws: WebSocket):
    await manager.connect(ws)
    try:
        while True:
            # We don't expect inbound messages; this keeps the socket alive
            # and lets us notice disconnects.
            await ws.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(ws)


@app.get("/health")
async def health():
    return {
        "status": "ok",
        "simulation": SIMULATION_MODE,
        "contacts_configured": len(contact_list()),
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=int(os.getenv("PORT", "8000")))

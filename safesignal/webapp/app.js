/* SafeSignal web app.
 *
 * Responsibilities, in priority order:
 *   1. Show the grounding overlay INSTANTLY on trigger — never wait on the
 *      network, the server, or geolocation.
 *   2. In parallel, notify the backend (/trigger) which places the Twilio
 *      call + SMS, and stream live status back over /ws.
 *   3. Keep the BLE connection alive and reconnect after range loss.
 */

"use strict";

// --- Server endpoints (update these to point at the deployed backend) -------
const SERVER_HTTP_URL   = "http://localhost:8000/trigger";
const SERVER_CANCEL_URL = "http://localhost:8000/cancel";
const SERVER_WS_URL     = "ws://localhost:8000/ws";

// --- GATT UUIDs (MUST match firmware/button_firmware.ino) --------------------
const SERVICE_UUID      = "b6f5d0a0-9c4e-4b8a-8f2d-1a2b3c4d5e6f";
const TRIGGER_CHAR_UUID = "b6f5d0a1-9c4e-4b8a-8f2d-1a2b3c4d5e6f";
const BATTERY_CHAR_UUID = "b6f5d0a2-9c4e-4b8a-8f2d-1a2b3c4d5e6f";

const LOW_BATTERY_THRESHOLD = 20;   // percent
const TRIGGER_FETCH_RETRIES = 4;    // total attempts to reach /trigger
const GEO_TIMEOUT_MS = 4000;        // never let location slow the alert down

// --- DOM ---------------------------------------------------------------------
const el = {
  connectBtn:      document.getElementById("connect-btn"),
  manualBtn:       document.getElementById("manual-trigger-btn"),
  connStatus:      document.getElementById("connection-status"),
  batteryStatus:   document.getElementById("battery-status"),
  lowBattery:      document.getElementById("low-battery-notice"),
  btUnsupported:   document.getElementById("bt-unsupported"),
  overlay:         document.getElementById("grounding-overlay"),
  statusFeed:      document.getElementById("status-feed"),
  cancelBtn:       document.getElementById("cancel-btn"),
};

// --- State ---------------------------------------------------------------------
let bleDevice = null;
let reconnectDelayMs = 1000;
let reconnecting = false;
let alertActive = false;
let currentAlertId = null;
let ws = null;
let wakeLock = null;

// ============================================================================
// Bluetooth pairing + reconnect
// ============================================================================

function setConnStatus(text, cls) {
  el.connStatus.textContent = text;
  el.connStatus.className = `status status-${cls}`;
}

async function pairButton() {
  try {
    setConnStatus("Choosing device…", "connecting");
    bleDevice = await navigator.bluetooth.requestDevice({
      filters: [{ services: [SERVICE_UUID] }],
    });
    bleDevice.addEventListener("gattserverdisconnected", onDisconnected);
    await connectGatt();
  } catch (err) {
    // NotFoundError = user dismissed the chooser; not a failure worth alarm.
    if (err.name === "NotFoundError") {
      setConnStatus("Not connected", "disconnected");
    } else {
      console.error("Pairing failed:", err);
      setConnStatus("Couldn't connect — try again", "disconnected");
    }
  }
}

async function connectGatt() {
  setConnStatus("Connecting…", "connecting");
  const server = await bleDevice.gatt.connect();
  const service = await server.getPrimaryService(SERVICE_UUID);

  const triggerChar = await service.getCharacteristic(TRIGGER_CHAR_UUID);
  await triggerChar.startNotifications();
  triggerChar.addEventListener("characteristicvaluechanged", onTriggerNotify);

  try {
    const batteryChar = await service.getCharacteristic(BATTERY_CHAR_UUID);
    const initial = await batteryChar.readValue();
    updateBattery(initial.getUint8(0));
    await batteryChar.startNotifications();
    batteryChar.addEventListener("characteristicvaluechanged", (e) =>
      updateBattery(e.target.value.getUint8(0))
    );
  } catch (err) {
    // Battery is nice-to-have; the trigger path must not depend on it.
    console.warn("Battery characteristic unavailable:", err);
  }

  reconnectDelayMs = 1000;
  reconnecting = false;
  setConnStatus("Connected — double-press the button anytime", "connected");
  el.connectBtn.textContent = "Reconnect button";
}

function onDisconnected() {
  setConnStatus("Connection lost — reconnecting…", "connecting");
  scheduleReconnect();
}

function scheduleReconnect() {
  if (reconnecting || !bleDevice) return;
  reconnecting = true;
  setTimeout(async () => {
    reconnecting = false;
    if (!bleDevice || bleDevice.gatt.connected) return;
    try {
      await connectGatt();
    } catch (err) {
      console.warn("Reconnect attempt failed:", err.message);
      reconnectDelayMs = Math.min(reconnectDelayMs * 2, 30000);
      scheduleReconnect();
    }
  }, reconnectDelayMs);
}

function onTriggerNotify(event) {
  const value = event.target.value.getUint8(0);
  if (value === 0x01) startAlert("button");
}

function updateBattery(pct) {
  el.batteryStatus.textContent = `Button battery: ${pct}%`;
  el.batteryStatus.classList.remove("hidden");
  el.lowBattery.classList.toggle("hidden", pct > LOW_BATTERY_THRESHOLD);
}

// ============================================================================
// Alert flow
// ============================================================================

function startAlert(source) {
  if (alertActive) return;   // debounce: an alert is already in progress
  alertActive = true;
  currentAlertId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  // 1. Grounding UI first — synchronous, zero network dependency.
  el.overlay.classList.remove("hidden", "calmed");
  el.statusFeed.innerHTML = "";
  addStatusLine("Starting to reach your contact…");

  // 2. Everything else in parallel; none of it can block the overlay.
  acquireWakeLock();
  openStatusSocket();
  notifyServer(source);
}

function addStatusLine(text, isError = false) {
  const li = document.createElement("li");
  li.textContent = text;
  if (isError) li.classList.add("status-error");
  el.statusFeed.appendChild(li);
}

// Fire the /trigger request with retries. Location is attached only if it
// arrives within GEO_TIMEOUT_MS — the alert never waits longer for it.
async function notifyServer(source) {
  const payload = {
    alert_id: currentAlertId,
    source,                          // "button" or "manual"
    triggered_at: new Date().toISOString(),
    location: await getLocationQuickly(),
  };

  for (let attempt = 1; attempt <= TRIGGER_FETCH_RETRIES; attempt++) {
    if (!alertActive) return;        // cancelled while retrying
    try {
      const res = await fetch(SERVER_HTTP_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) return;            // live updates now come over the socket
      throw new Error(`HTTP ${res.status}`);
    } catch (err) {
      console.warn(`/trigger attempt ${attempt} failed:`, err.message);
      if (attempt === TRIGGER_FETCH_RETRIES) {
        addStatusLine(
          "Couldn't reach the alert service. The grounding steps above " +
          "still work — and if you can, call someone you trust directly.",
          true
        );
      } else {
        await sleep(1500 * attempt);
      }
    }
  }
}

function getLocationQuickly() {
  return new Promise((resolve) => {
    if (!("geolocation" in navigator)) return resolve(null);
    const timer = setTimeout(() => resolve(null), GEO_TIMEOUT_MS);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        clearTimeout(timer);
        resolve({
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          accuracy_m: Math.round(pos.coords.accuracy),
        });
      },
      () => { clearTimeout(timer); resolve(null); },
      { enableHighAccuracy: false, timeout: GEO_TIMEOUT_MS, maximumAge: 60000 }
    );
  });
}

async function cancelAlert() {
  alertActive = false;
  el.overlay.classList.add("calmed");   // halt breathing animation
  addStatusLine("Cancelling the alert…");

  try {
    const res = await fetch(SERVER_CANCEL_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ alert_id: currentAlertId }),
    });
    addStatusLine(res.ok ? "Alert cancelled." : "Cancel didn't reach the server.", !res.ok);
  } catch {
    addStatusLine(
      "Couldn't reach the server to cancel — your contact may still get a message.",
      true
    );
  }

  releaseWakeLock();
  closeStatusSocket();
  setTimeout(() => el.overlay.classList.add("hidden"), 1600);
}

// ============================================================================
// Live status over WebSocket
// ============================================================================

function openStatusSocket() {
  closeStatusSocket();
  try {
    ws = new WebSocket(SERVER_WS_URL);
    ws.onmessage = (event) => addStatusLine(event.data);
    ws.onclose = () => {
      // Keep listening while the alert is live; the server may come back.
      if (alertActive) setTimeout(openStatusSocket, 3000);
    };
    ws.onerror = () => ws && ws.close();
  } catch (err) {
    console.warn("WebSocket unavailable:", err.message);
  }
}

function closeStatusSocket() {
  if (ws) {
    ws.onclose = null;
    try { ws.close(); } catch { /* already closed */ }
    ws = null;
  }
}

// ============================================================================
// Wake Lock — keep the screen on while the grounding overlay is up
// ============================================================================

async function acquireWakeLock() {
  if (!("wakeLock" in navigator)) return;
  try {
    wakeLock = await navigator.wakeLock.request("screen");
  } catch (err) {
    console.warn("Wake lock refused:", err.message);
  }
}

function releaseWakeLock() {
  if (wakeLock) {
    wakeLock.release().catch(() => {});
    wakeLock = null;
  }
}

// Wake locks are released automatically when the tab is hidden; re-acquire
// when the user comes back mid-alert.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && alertActive) acquireWakeLock();
});

// ============================================================================
// Boot
// ============================================================================

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

el.connectBtn.addEventListener("click", pairButton);
el.manualBtn.addEventListener("click", () => startAlert("manual"));
el.cancelBtn.addEventListener("click", cancelAlert);

if (!("bluetooth" in navigator)) {
  el.btUnsupported.classList.remove("hidden");
  el.connectBtn.disabled = true;
}

if ("serviceWorker" in navigator) {
  navigator.serviceWorker
    .register("service-worker.js")
    .catch((err) => console.warn("Service worker registration failed:", err));
}

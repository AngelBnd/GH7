/* SafeSignal client config. */

// Point at the deployed backend. Cookie auth means this must be an origin
// listed in the server's ALLOWED_ORIGINS.
export const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:8000";

export const SERVER_HTTP_URL = `${API_BASE}/trigger`;
export const SERVER_CANCEL_URL = `${API_BASE}/cancel`;
export const SERVER_WS_URL = `${API_BASE.replace(/^http/, "ws")}/ws`;

// --- GATT UUIDs (MUST match firmware/button_firmware.ino) --------------------
// A mismatch here is the most common cause of "it doesn't connect".
export const SERVICE_UUID = "b6f5d0a0-9c4e-4b8a-8f2d-1a2b3c4d5e6f";
export const TRIGGER_CHAR_UUID = "b6f5d0a1-9c4e-4b8a-8f2d-1a2b3c4d5e6f";
export const BATTERY_CHAR_UUID = "b6f5d0a2-9c4e-4b8a-8f2d-1a2b3c4d5e6f";

export const LOW_BATTERY_THRESHOLD = 20; // percent
export const TRIGGER_FETCH_RETRIES = 4;  // total attempts to reach /trigger
export const GEO_TIMEOUT_MS = 4000;      // never let location slow the alert down

// Authenticates /trigger while signed out. Survives sign-out on purpose; only
// an explicit unpair clears it.
export const DEVICE_TOKEN_KEY = "safesignal_device_token";

// Crisis resources are BAKED IN, not fetched. The overlay renders with zero
// connectivity, so anything it shows must already be on the device. The server
// echoes these back on /trigger and they're refreshed then, but the offline
// path never waits for that.
//
// 119 ext. 8 is dialed by the user's own handset via tel:, never by Twilio —
// it's a short code on an emergency line (see contact_list() in main.py).
// VERIFY this line is currently live before shipping.
export const DEFAULT_RESOURCES = [
  {
    label: "119 ext. 8",
    tel: "119",
    note: "Kemenkes crisis support — press 8 after the call connects.",
  },
];

/* Shared config + API helper for the SafeSignal account pages.
 *
 * The crisis path (index.html / app.js) deliberately does NOT depend on this
 * file — it must work with no account, no session, and no network.
 */

"use strict";

const API_BASE = "http://localhost:8000";

// The device token authenticates POST /trigger while signed out. It survives
// sign-out on purpose; only an explicit unpair clears it.
const DEVICE_TOKEN_KEY = "safesignal_device_token";

function saveDeviceToken(token) {
  if (token) localStorage.setItem(DEVICE_TOKEN_KEY, token);
}

function getDeviceToken() {
  return localStorage.getItem(DEVICE_TOKEN_KEY);
}

function clearDeviceToken() {
  localStorage.removeItem(DEVICE_TOKEN_KEY);
}

/** fetch wrapper: sends the session cookie, throws ApiError on non-2xx. */
class ApiError extends Error {
  constructor(status, detail) {
    super(detail || `HTTP ${status}`);
    this.status = status;
  }
}

async function api(path, { method = "GET", body } = {}) {
  const res = await fetch(API_BASE + path, {
    method,
    credentials: "include", // session cookie is httpOnly; JS never sees it
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });

  if (res.status === 204) return null;

  let data = null;
  try {
    data = await res.json();
  } catch {
    /* empty body */
  }

  if (!res.ok) throw new ApiError(res.status, data && data.detail);
  return data;
}

/** Redirects to sign-in if the call 401s. For pages that require an account. */
async function apiGuarded(path, opts) {
  try {
    return await api(path, opts);
  } catch (err) {
    if (err.status === 401) {
      location.href = "signin.html";
      return null;
    }
    throw err;
  }
}

function showError(el, message) {
  el.textContent = message;
  el.classList.remove("hidden");
}

function hideError(el) {
  el.classList.add("hidden");
}

/** Renders the crisis resources block. Shown on every result, every stage. */
function renderResources(container, resources) {
  container.innerHTML = "";
  for (const r of resources || []) {
    const a = document.createElement("a");
    a.className = "resource-link";
    a.href = `tel:${r.tel}`;
    a.innerHTML = `<strong>Call ${escapeHtml(r.label)}</strong>`;
    const note = document.createElement("span");
    note.className = "resource-note";
    note.textContent = r.note || "";
    a.appendChild(note);
    container.appendChild(a);
  }
}

function escapeHtml(s) {
  const d = document.createElement("div");
  d.textContent = s == null ? "" : String(s);
  return d.innerHTML;
}

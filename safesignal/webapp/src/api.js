/* API helper. The crisis path (useAlert) deliberately does not depend on this
 * module — it must work with no account, no session, and no network. */

import { API_BASE, DEVICE_TOKEN_KEY } from "./config";

export class ApiError extends Error {
  constructor(status, detail) {
    super(detail || `HTTP ${status}`);
    this.status = status;
  }
}

export async function api(path, { method = "GET", body } = {}) {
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

export function saveDeviceToken(token) {
  if (token) localStorage.setItem(DEVICE_TOKEN_KEY, token);
}

export function getDeviceToken() {
  return localStorage.getItem(DEVICE_TOKEN_KEY);
}

/** Where to send someone after sign-in: straight into today's check-in if it's
 *  still open, otherwise the dashboard. */
export async function postAuthDestination() {
  try {
    const today = await api("/checkin/today");
    return today.status === "available" ? "/checkin" : "/dashboard";
  } catch {
    return "/dashboard";
  }
}

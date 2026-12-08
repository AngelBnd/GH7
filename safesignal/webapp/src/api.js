/* API helper. The crisis path (useAlert) deliberately does not depend on this
 * module — it must work with no account, no session, and no network. */

import { API_BASE, DEVICE_TOKEN_KEY } from "./config";

export class ApiError extends Error {
  constructor(status, detail, code = null) {
    super(detail || `HTTP ${status}`);
    this.status = status;
    this.code = code;
  }
}

export async function api(path, { method = "GET", body } = {}) {
  let res;
  try {
    res = await fetch(API_BASE + path, {
      method,
      credentials: "include", // session cookie is httpOnly; JS never sees it
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(
      0,
      "Unable to connect to the server. Please check your internet connection and try again.",
      "network_error"
    );
  }

  if (res.status === 204) return null;

  let data = null;
  try {
    data = await res.json();
  } catch {
    /* empty body */
  }

  if (!res.ok) {
    let detail = null;
    let code = (data && data.code) || null;
    if (data && typeof data.detail === "string") {
      detail = data.detail;
    } else if (data && Array.isArray(data.detail) && data.detail.length > 0) {
      const first = data.detail[0];
      detail = first?.msg || "Please check your input and try again.";
      if (!code && Array.isArray(first?.loc) && first.loc.includes("email")) {
        code = "invalid_email";
      }
    }
    throw new ApiError(res.status, detail, code);
  }
  return data;
}

export function saveDeviceToken(token) {
  if (token) localStorage.setItem(DEVICE_TOKEN_KEY, token);
}

export function getDeviceToken() {
  return localStorage.getItem(DEVICE_TOKEN_KEY);
}

/** Where to send someone after sign-in: straight into today's check-in if it's
 *  still open, otherwise the home screen. */
export async function postAuthDestination() {
  try {
    const today = await api("/checkin/today");
    return today.status === "available" ? "/checkin" : "/home";
  } catch {
    return "/home";
  }
}

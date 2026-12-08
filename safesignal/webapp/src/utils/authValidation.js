/* Client-side auth & profile validation rules (mirrored in server/main.py & server/phone.py). */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const E164_RE = /^\+[1-9]\d{6,14}$/;

export function isValidEmail(raw) {
  return EMAIL_RE.test((raw || "").trim());
}

export function evaluatePassword(password) {
  const value = password || "";
  const minLength = value.length >= 8;
  const hasNumber = /\d/.test(value);
  const hasSymbol = /[^A-Za-z0-9\s]/.test(value);
  return {
    minLength,
    hasNumber,
    hasSymbol,
    allMet: minLength && hasNumber && hasSymbol,
  };
}

/** Normalize user-typed phone input (with +62 Indonesian default) to E.164.
 *  Returns null when input is empty or contains invalid characters. */
export function normalizePhoneCandidate(raw) {
  const trimmed = (raw || "").trim();
  if (!trimmed) return null;
  const s = trimmed.replace(/[\s\-()./]/g, "");
  if (!/^\+?\d+$/.test(s)) return null;

  let candidate;
  if (s.startsWith("+")) {
    candidate = s;
  } else if (s.startsWith("00")) {
    candidate = `+${s.slice(2)}`;
  } else if (s.startsWith("0")) {
    candidate = `+62${s.slice(1)}`;
  } else if (s.startsWith("62")) {
    candidate = `+${s}`;
  } else {
    candidate = `+62${s}`;
  }

  if (!E164_RE.test(candidate)) return null;
  // Indonesian +62 numbers should have at least 7 local digits (+62 + 7 = 9 digits after +).
  if (candidate.startsWith("+62") && candidate.length < 10) return null;
  return candidate;
}

export function isValidPhoneNumber(raw) {
  return normalizePhoneCandidate(raw) !== null;
}

/* Client-side auth validation rules (mirrored in server/main.py). */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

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

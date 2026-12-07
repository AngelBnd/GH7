/* Account creation.
 *
 * Trusted contacts are collected right after the initial C-SSRS check-in
 * (none/low/moderate branch) or anytime from the Contacts tab, matching the
 * existing skippable flow so nothing gates entry to a crisis app.
 */

import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import MobileShell from "../components/MobileShell";
import { EyeIcon } from "../components/Icons";
import { api, saveDeviceToken } from "../api";

const SUPPORTED_ZONES = [
  { value: "Asia/Jakarta", label: "Jakarta (WIB)" },
  { value: "Asia/Makassar", label: "Makassar (WITA)" },
  { value: "Asia/Jayapura", label: "Jayapura (WIT)" },
  { value: "UTC", label: "UTC" },
];

function defaultTimezone() {
  try {
    const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (SUPPORTED_ZONES.some((z) => z.value === detected)) return detected;
  } catch {
    /* ignore */
  }
  return "Asia/Jakarta";
}

export default function SignUp() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    display_name: "",
    email: "",
    password: "",
    confirm_password: "",
    timezone: defaultTimezone(),
  });
  const [showPw, setShowPw] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function onSubmit(e) {
    e.preventDefault();
    setError(null);
    if (!form.display_name.trim()) {
      return setError("Please enter your name.");
    }
    if (form.password.length < 8) {
      return setError("Password needs to be at least 8 characters.");
    }
    if (form.password !== form.confirm_password) {
      return setError("Passwords do not match.");
    }

    setBusy(true);
    try {
      const res = await api("/auth/signup", {
        method: "POST",
        body: {
          display_name: form.display_name.trim(),
          email: form.email.trim(),
          password: form.password,
          timezone: form.timezone,
          contacts: [],
        },
      });
      // Store the device token so the panic button works even when signed out.
      saveDeviceToken(res.device_token);
      // New account: today's check-in is open, so go straight there.
      navigate("/checkin", { replace: true });
    } catch (err) {
      setError(
        err.status === 409
          ? "That email is already registered. Try signing in."
          : err.message || "Couldn't create your account. Please try again."
      );
      setBusy(false);
    }
  }

  return (
    <MobileShell tone="gradient">
      <div className="auth-screen">
        <h1 className="page-title page-title-sm">Sign Up</h1>

        <form onSubmit={onSubmit} noValidate>
          <label className="selfty-field">
            <span className="selfty-field-label">Name</span>
            <div className="selfty-input-wrap">
              <input
                className="selfty-input"
                type="text"
                autoComplete="name"
                placeholder="Enter your name"
                value={form.display_name}
                onChange={set("display_name")}
                required
              />
            </div>
          </label>

          <label className="selfty-field">
            <span className="selfty-field-label">E-mail</span>
            <div className="selfty-input-wrap">
              <input
                className="selfty-input"
                type="email"
                autoComplete="email"
                placeholder="Enter your e-mail"
                value={form.email}
                onChange={set("email")}
                required
              />
            </div>
          </label>

          <label className="selfty-field">
            <span className="selfty-field-label">Password</span>
            <div className="selfty-input-wrap">
              <input
                className="selfty-input"
                type={showPw ? "text" : "password"}
                autoComplete="new-password"
                placeholder="Enter your password"
                minLength={8}
                value={form.password}
                onChange={set("password")}
                required
              />
              <button
                type="button"
                className="selfty-eye-btn"
                onClick={() => setShowPw((v) => !v)}
                aria-label={showPw ? "Hide password" : "Show password"}
              >
                <EyeIcon off={!showPw} size={20} />
              </button>
            </div>
            <span className="selfty-field-help">At least 8 characters.</span>
          </label>

          <label className="selfty-field">
            <span className="selfty-field-label">Confirm Password</span>
            <div className="selfty-input-wrap">
              <input
                className="selfty-input"
                type={showConfirm ? "text" : "password"}
                autoComplete="new-password"
                placeholder="Re-type your password"
                minLength={8}
                value={form.confirm_password}
                onChange={set("confirm_password")}
                required
              />
              <button
                type="button"
                className="selfty-eye-btn"
                onClick={() => setShowConfirm((v) => !v)}
                aria-label={showConfirm ? "Hide confirm password" : "Show confirm password"}
              >
                <EyeIcon off={!showConfirm} size={20} />
              </button>
            </div>
          </label>

          <label className="selfty-field">
            <span className="selfty-field-label">Time Zone</span>
            <div className="selfty-input-wrap">
              <select
                className="selfty-select"
                value={form.timezone}
                onChange={set("timezone")}
              >
                {SUPPORTED_ZONES.map((z) => (
                  <option key={z.value} value={z.value}>
                    {z.label}
                  </option>
                ))}
              </select>
            </div>
            <span className="selfty-field-help">
              Your daily check-in resets at midnight in this zone.
            </span>
          </label>

          {error && (
            <p className="error-banner" role="alert">
              {error}
            </p>
          )}

          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Creating…" : "Sign Up"}
          </button>
        </form>

        <p className="auth-alt">
          Already have an account? <Link to="/signin">Login</Link>
        </p>

        <section className="auth-support-card">
          <p>Need support right now? You don't need an account.</p>
          <Link className="btn btn-white btn-sm" to="/">
            Open the support screen
          </Link>
        </section>
      </div>
    </MobileShell>
  );
}

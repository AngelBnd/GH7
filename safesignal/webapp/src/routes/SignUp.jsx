/* Sign Up screen — aligned with Figma Sign Up (node 24:346).
 *
 * Timezone is auto-detected silently from the browser behind the scenes (with
 * Asia/Jakarta fallback) so daily check-in midnight rollovers work without
 * asking the user to pick a timezone. Display name is derived cleanly from the
 * email local-part and can be edited anytime in Profile.
 *
 * OAuth buttons (Google / Apple) match the Figma UI and are not connected yet.
 */

import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import MobileShell from "../components/MobileShell";
import { AppleIcon, EyeIcon, GoogleIcon } from "../components/Icons";
import { api, saveDeviceToken } from "../api";

function detectTimezone() {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && typeof tz === "string") return tz;
  } catch {
    /* ignore */
  }
  return "Asia/Jakarta";
}

function displayNameFromEmail(email) {
  const local = email.trim().split("@")[0] || "";
  const cleaned = local
    .replace(/[._-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return "Selfty User";
  return cleaned
    .split(" ")
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ""))
    .join(" ")
    .slice(0, 80);
}

export default function SignUp() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    email: "",
    password: "",
    confirm_password: "",
  });
  const [showPw, setShowPw] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function onSubmit(e) {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const email = form.email.trim();
    if (!email) {
      return setError("Please enter your e-mail.");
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
          display_name: displayNameFromEmail(email),
          email,
          password: form.password,
          timezone: detectTimezone(),
          contacts: [],
        },
      });
      // Store the device token so the physical button keeps working even offline.
      saveDeviceToken(res.device_token);
      // New account: proceed straight into pre-assessment (/checkin).
      navigate("/checkin", { replace: true });
    } catch (err) {
      setError(
        err.status === 409
          ? "That email is already registered. Try logging in."
          : err.message || "Couldn't create your account. Please try again."
      );
      setBusy(false);
    }
  }

  function handleOAuthPlaceholder(provider) {
    setError(null);
    setNotice(`${provider} sign-up is not connected yet. Please sign up with e-mail and password.`);
  }

  return (
    <MobileShell tone="gradient">
      <div className="auth-screen">
        <h1 className="login-title">Sign Up</h1>

        <form onSubmit={onSubmit} noValidate>
          <label className="login-field">
            <span className="login-field-label">E-mail</span>
            <div className="login-input-wrap">
              <input
                className="login-input"
                type="email"
                autoComplete="email"
                placeholder="Enter your e-mail"
                value={form.email}
                onChange={set("email")}
                required
              />
            </div>
          </label>

          <label className="login-field">
            <span className="login-field-label">Password</span>
            <div className="login-input-wrap">
              <input
                className="login-input"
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
                <EyeIcon off={!showPw} size={22} />
              </button>
            </div>
          </label>

          <label className="login-field">
            <span className="login-field-label">Confirm Password</span>
            <div className="login-input-wrap">
              <input
                className="login-input"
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
                <EyeIcon off={!showConfirm} size={22} />
              </button>
            </div>
          </label>

          {error && (
            <p className="error-banner" role="alert">
              {error}
            </p>
          )}
          {notice && (
            <p className="hint-banner" role="status">
              {notice}
            </p>
          )}

          <button
            type="submit"
            className="btn btn-primary login-submit-btn"
            disabled={busy}
          >
            {busy ? "Creating…" : "Sign Up"}
          </button>
        </form>

        <div className="login-divider">or</div>

        <div className="oauth-stack">
          <button
            type="button"
            className="btn btn-oauth"
            onClick={() => handleOAuthPlaceholder("Google")}
          >
            <GoogleIcon size={20} />
            <span>Continue with Google</span>
          </button>
          <button
            type="button"
            className="btn btn-oauth"
            onClick={() => handleOAuthPlaceholder("Apple")}
          >
            <AppleIcon size={20} />
            <span>Continue with Apple</span>
          </button>
        </div>

        <p className="auth-alt">
          Already have an account? <Link to="/signin">Login</Link>
        </p>
      </div>
    </MobileShell>
  );
}

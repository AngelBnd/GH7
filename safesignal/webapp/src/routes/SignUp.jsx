/* Sign Up screen — aligned with Figma Sign Up (node 24:346 / 201:91).
 *
 * - Timezone is auto-detected silently behind the scenes (Asia/Jakarta fallback).
 * - Live password criteria checklist beneath Password (>= 8 chars, >= 1 number,
 *   >= 1 symbol).
 * - Submit button stays disabled until required fields are filled and all
 *   password rules are satisfied.
 * - Errors surface in a Selfty-styled pop-up modal (AuthModal), including a
 *   direct CTA to /signin when the e-mail is already registered.
 * - OAuth buttons (Google / Apple) remain UI placeholders (not connected yet).
 */

import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import AuthModal from "../components/AuthModal";
import MobileShell from "../components/MobileShell";
import { AppleIcon, EyeIcon, GoogleIcon } from "../components/Icons";
import { api, saveDeviceToken } from "../api";
import { useApp } from "../context/AppContext";
import { evaluatePassword, isValidEmail } from "../utils/authValidation";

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

function RuleCheckIcon() {
  return (
    <svg width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path
        d="M2.2 6.3 4.8 8.9 9.8 3.3"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function SignUp() {
  const navigate = useNavigate();
  const location = useLocation();
  const { setAuthenticatedUser } = useApp();
  const [form, setForm] = useState({
    email: location.state?.email || "",
    password: "",
    confirm_password: "",
  });
  const [showPw, setShowPw] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [modal, setModal] = useState(null);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const pwRules = evaluatePassword(form.password);
  const canSubmit =
    form.email.trim().length > 0 &&
    form.password.length > 0 &&
    form.confirm_password.length > 0 &&
    pwRules.allMet;

  async function onSubmit(e) {
    e.preventDefault();
    if (!canSubmit || busy) return;

    const trimmedEmail = form.email.trim();
    if (!isValidEmail(trimmedEmail)) {
      setModal({
        tone: "error",
        title: "Invalid E-mail",
        message: "Please enter a valid e-mail address.",
        closeLabel: "Close",
      });
      return;
    }

    if (!pwRules.allMet) {
      setModal({
        tone: "error",
        title: "Weak Password",
        message:
          "Password must be at least 8 characters and include at least 1 number and 1 symbol.",
        closeLabel: "Close",
      });
      return;
    }

    if (form.password !== form.confirm_password) {
      setModal({
        tone: "error",
        title: "Passwords Do Not Match",
        message: "The passwords you entered do not match. Please re-type and try again.",
        closeLabel: "Close",
      });
      return;
    }

    setBusy(true);
    try {
      const res = await api("/auth/signup", {
        method: "POST",
        body: {
          display_name: displayNameFromEmail(trimmedEmail),
          email: trimmedEmail,
          password: form.password,
          timezone: detectTimezone(),
          contacts: [],
        },
      });
      saveDeviceToken(res.device_token);
      setAuthenticatedUser(res.user);
      // New account: Complete Profile (Figma 337:396) -> Pre-Assessment -> Emergency Contact -> Home.
      navigate("/complete-profile", { replace: true });
    } catch (err) {
      if (err.status === 409 || err.code === "email_already_registered") {
        setModal({
          tone: "error",
          title: "Account Already Registered",
          message:
            "This e-mail is already registered with Selfty. Please log in to continue.",
          primaryLabel: "Go to Login",
          onPrimary: () => {
            setModal(null);
            navigate("/signin", { state: { email: trimmedEmail } });
          },
          closeLabel: "Close",
        });
      } else if (err.code === "invalid_email") {
        setModal({
          tone: "error",
          title: "Invalid E-mail",
          message: "Please enter a valid e-mail address.",
          closeLabel: "Close",
        });
      } else if (err.code === "weak_password") {
        setModal({
          tone: "error",
          title: "Weak Password",
          message:
            err.message ||
            "Password must be at least 8 characters and include at least 1 number and 1 symbol.",
          closeLabel: "Close",
        });
      } else if (err.status === 429) {
        setModal({
          tone: "error",
          title: "Too Many Attempts",
          message: "Please wait a moment before trying to sign up again.",
          closeLabel: "Close",
        });
      } else if (err.code === "network_error" || err.status === 0) {
        setModal({
          tone: "error",
          title: "Connection Problem",
          message:
            "Unable to reach the server right now. Please check your connection and try again.",
          closeLabel: "Close",
        });
      } else {
        setModal({
          tone: "error",
          title: "Unable to Sign Up",
          message: err.message || "Couldn't create your account. Please try again.",
          closeLabel: "Close",
        });
      }
      setBusy(false);
    }
  }

  function handleOAuthPlaceholder(provider) {
    setModal({
      tone: "info",
      title: `${provider} Sign-Up Unavailable`,
      message: `${provider} sign-up is not connected yet. Please sign up with your e-mail and password.`,
      closeLabel: "Got it",
    });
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
            <ul className="pw-rules" aria-label="Password requirements">
              <li className={`pw-rule${pwRules.minLength ? " met" : ""}`}>
                <span className="pw-rule-dot" aria-hidden="true">
                  <RuleCheckIcon />
                </span>
                <span>At least 8 characters</span>
              </li>
              <li className={`pw-rule${pwRules.hasNumber ? " met" : ""}`}>
                <span className="pw-rule-dot" aria-hidden="true">
                  <RuleCheckIcon />
                </span>
                <span>At least 1 number</span>
              </li>
              <li className={`pw-rule${pwRules.hasSymbol ? " met" : ""}`}>
                <span className="pw-rule-dot" aria-hidden="true">
                  <RuleCheckIcon />
                </span>
                <span>At least 1 symbol (e.g. !@#$%^&amp;*)</span>
              </li>
            </ul>
          </label>

          <label className="login-field">
            <span className="login-field-label">Confirm Password</span>
            <div className="login-input-wrap">
              <input
                className="login-input"
                type={showConfirm ? "text" : "password"}
                autoComplete="new-password"
                placeholder="Re-type your password"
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

          <button
            type="submit"
            className="btn btn-primary login-submit-btn"
            disabled={busy || !canSubmit}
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

      <AuthModal
        open={Boolean(modal)}
        tone={modal?.tone}
        title={modal?.title}
        message={modal?.message}
        primaryLabel={modal?.primaryLabel}
        onPrimary={modal?.onPrimary}
        closeLabel={modal?.closeLabel || "Close"}
        onClose={() => setModal(null)}
      />
    </MobileShell>
  );
}

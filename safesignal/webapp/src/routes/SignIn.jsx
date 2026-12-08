/* Login screen — aligned with Figma Login (node 24:81).
 *
 * OAuth buttons (Google / Apple) match the Figma UI and are intentionally not
 * connected to external OAuth providers yet. Filling E-mail + Password and
 * pressing Login authenticates and routes to Pre-assessment (/checkin) when
 * today's check-in is open (or /home if already completed today).
 */

import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import MobileShell from "../components/MobileShell";
import { AppleIcon, EyeIcon, GoogleIcon } from "../components/Icons";
import { api, postAuthDestination, saveDeviceToken } from "../api";

export default function SignIn() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!email.trim() || !password) {
      setError("Please enter your e-mail and password.");
      return;
    }

    setBusy(true);
    try {
      const res = await api("/auth/signin", {
        method: "POST",
        body: { email: email.trim(), password },
      });
      saveDeviceToken(res.device_token);
      // Route straight into pre-assessment (/checkin) if today's check-in is open.
      const dest = await postAuthDestination();
      navigate(dest === "/dashboard" ? "/home" : dest, { replace: true });
    } catch (err) {
      if (err.status === 429) {
        setError("Too many attempts. Please wait a moment.");
      } else {
        // Generic message so account existence is never leaked.
        setError(err.message || "Email or password is incorrect.");
      }
      setBusy(false);
    }
  }

  function handleOAuthPlaceholder(provider) {
    setError(null);
    setNotice(`${provider} sign-in is not connected yet. Please login with e-mail and password.`);
  }

  return (
    <MobileShell tone="gradient">
      <div className="auth-screen">
        <h1 className="login-title">Login</h1>

        <form onSubmit={onSubmit} noValidate>
          <label className="login-field">
            <span className="login-field-label">E-mail</span>
            <div className="login-input-wrap">
              <input
                className="login-input"
                type="email"
                autoComplete="email"
                placeholder="Enter your e-mail"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
          </label>

          <label className="login-field">
            <span className="login-field-label">Password</span>
            <div className="login-input-wrap">
              <input
                className="login-input"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <button
                type="button"
                className="selfty-eye-btn"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                <EyeIcon off={!showPassword} size={22} />
              </button>
            </div>
          </label>

          <div className="login-forgot-wrap">
            <button
              type="button"
              className="login-forgot-btn"
              onClick={() => {
                setError(null);
                setNotice("Password recovery is not available yet.");
              }}
            >
              Forgot Password?
            </button>
          </div>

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
            {busy ? "Logging in…" : "Login"}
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
          Need an account? <Link to="/signup">Sign Up</Link>
        </p>
      </div>
    </MobileShell>
  );
}

/* Login screen — aligned with Figma Login (node 24:81 / 201:39).
 *
 * - Submit button stays disabled until both E-mail and Password are non-empty
 *   after trimming.
 * - Login errors surface in a Selfty-styled pop-up modal (AuthModal) matching
 *   the specific cause: invalid e-mail, unregistered account (with CTA to
 *   /signup), incorrect password, rate limit, or network/server failure.
 * - OAuth buttons (Google / Apple) remain UI placeholders (not connected yet).
 */

import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import AuthModal from "../components/AuthModal";
import MobileShell from "../components/MobileShell";
import { AppleIcon, EyeIcon, GoogleIcon } from "../components/Icons";
import { api, saveDeviceToken } from "../api";
import { useApp } from "../context/AppContext";
import { isValidEmail } from "../utils/authValidation";

export default function SignIn() {
  const navigate = useNavigate();
  const location = useLocation();
  const { setAuthenticatedUser } = useApp();
  const [email, setEmail] = useState(location.state?.email || "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [modal, setModal] = useState(null);

  const canSubmit = email.trim().length > 0 && password.trim().length > 0;

  async function onSubmit(e) {
    e.preventDefault();
    if (!canSubmit || busy) return;

    const trimmedEmail = email.trim();
    if (!isValidEmail(trimmedEmail)) {
      setModal({
        tone: "error",
        title: "Invalid E-mail",
        message: "Please enter a valid e-mail address.",
        closeLabel: "Close",
      });
      return;
    }

    setBusy(true);
    try {
      const res = await api("/auth/signin", {
        method: "POST",
        body: { email: trimmedEmail, password },
      });
      saveDeviceToken(res.device_token);
      setAuthenticatedUser(res.user);
      // Existing users go to the daily Check-In flow after Login (not Pre-Assessment).
      navigate("/checkin", { replace: true });
    } catch (err) {
      if (err.code === "invalid_email") {
        setModal({
          tone: "error",
          title: "Invalid E-mail",
          message: "Please enter a valid e-mail address.",
          closeLabel: "Close",
        });
      } else if (err.code === "account_not_registered") {
        setModal({
          tone: "error",
          title: "Account Not Registered",
          message:
            "We couldn't find an account registered with this e-mail address. Would you like to sign up instead?",
          primaryLabel: "Go to Sign Up",
          onPrimary: () => {
            setModal(null);
            navigate("/signup", { state: { email: trimmedEmail } });
          },
          closeLabel: "Close",
        });
      } else if (err.code === "incorrect_password") {
        setModal({
          tone: "error",
          title: "Incorrect Password",
          message: "The password you entered is incorrect. Please try again.",
          closeLabel: "Close",
        });
      } else if (err.status === 429) {
        setModal({
          tone: "error",
          title: "Too Many Attempts",
          message: "Please wait a moment before trying to log in again.",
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
          title: "Unable to Log In",
          message: err.message || "Something went wrong. Please try again.",
          closeLabel: "Close",
        });
      }
      setBusy(false);
    }
  }

  function handleOAuthPlaceholder(provider) {
    setModal({
      tone: "info",
      title: `${provider} Sign-In Unavailable`,
      message: `${provider} sign-in is not connected yet. Please log in with your e-mail and password.`,
      closeLabel: "Got it",
    });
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
              onClick={() =>
                setModal({
                  tone: "info",
                  title: "Forgot Password",
                  message: "Password recovery is not available yet.",
                  closeLabel: "Close",
                })
              }
            >
              Forgot Password?
            </button>
          </div>

          <button
            type="submit"
            className="btn btn-primary login-submit-btn"
            disabled={busy || !canSubmit}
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

import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import MobileShell from "../components/MobileShell";
import { EyeIcon } from "../components/Icons";
import { api, postAuthDestination, saveDeviceToken } from "../api";

export default function SignIn() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await api("/auth/signin", {
        method: "POST",
        body: { email: email.trim(), password },
      });
      saveDeviceToken(res.device_token);
      // Straight into today's check-in if it's still open, otherwise Home.
      const dest = await postAuthDestination();
      navigate(dest === "/dashboard" ? "/" : dest, { replace: true });
    } catch (err) {
      if (err.status === 429) {
        setError("Too many attempts. Please wait a moment.");
      } else {
        // The server returns one generic message for unknown-email and
        // wrong-password alike; never reveal whether an account exists.
        setError(err.message || "Email or password is incorrect.");
      }
      setBusy(false);
    }
  }

  return (
    <MobileShell tone="gradient">
      <div className="auth-screen">
        <h1 className="page-title page-title-sm">Login</h1>

        <form onSubmit={onSubmit} noValidate>
          <label className="selfty-field">
            <span className="selfty-field-label">E-mail</span>
            <div className="selfty-input-wrap">
              <input
                className="selfty-input"
                type="email"
                autoComplete="email"
                placeholder="Enter your e-mail"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
          </label>

          <label className="selfty-field">
            <span className="selfty-field-label">Password</span>
            <div className="selfty-input-wrap">
              <input
                className="selfty-input"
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
                <EyeIcon off={!showPassword} size={20} />
              </button>
            </div>
          </label>

          {error && (
            <p className="error-banner" role="alert">
              {error}
            </p>
          )}

          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Signing in…" : "Login"}
          </button>
        </form>

        <p className="auth-alt">
          Need an account? <Link to="/signup">Sign Up</Link>
        </p>

        <section className="auth-support-card">
          <p>Need support right now? You never need to sign in for help.</p>
          <Link className="btn btn-white btn-sm" to="/">
            Open the support screen
          </Link>
        </section>
      </div>
    </MobileShell>
  );
}

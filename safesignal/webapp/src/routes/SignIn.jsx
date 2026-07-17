import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, postAuthDestination, saveDeviceToken } from "../api";

export default function SignIn() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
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
      // Straight into today's check-in if it's still open.
      navigate(await postAuthDestination(), { replace: true });
    } catch (err) {
      if (err.status === 429) {
        setError("Too many attempts. Please wait a moment.");
      } else {
        // The server returns one generic message for unknown-email and
        // wrong-password alike; don't dress it up into something specific.
        setError(err.message || "Email or password is incorrect.");
      }
      setBusy(false);
    }
  }

  return (
    <main id="main-screen">
      <header className="app-header">
        <img
          src="/icons/icon.svg"
          alt=""
          className="logo"
          width="44"
          height="44"
        />
        <h1>Selfty</h1>
      </header>

      <section className="card">
        <h2>Sign in</h2>
        <form onSubmit={onSubmit} noValidate>
          <label className="field">
            <span>Email</span>
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>
          <label className="field">
            <span>Password</span>
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>
        <p className="alt-action">
          New here? <Link to="/signup">Create an account</Link>
        </p>
      </section>

      <section className="card">
        <h2>Need support right now?</h2>
        <p>You don't need to sign in for this.</p>
        <Link className="btn btn-secondary" to="/">
          Open the support screen
        </Link>
      </section>
    </main>
  );
}

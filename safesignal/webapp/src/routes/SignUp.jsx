/* Account creation.
 *
 * NOTE — trusted contacts are no longer collected here. They're asked for
 * after the assessment, in the low/moderate branch (see CheckIn.jsx), per the
 * requested flow: sign in -> assessment -> contact ask or professional help.
 * The signup endpoint still accepts a `contacts` array; we just send none.
 */

import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, saveDeviceToken } from "../api";

export default function SignUp() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    display_name: "",
    email: "",
    password: "",
    timezone: "Asia/Jakarta",
  });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function onSubmit(e) {
    e.preventDefault();
    setError(null);
    if (form.password.length < 8) {
      return setError("Password needs to be at least 8 characters.");
    }
    setBusy(true);
    try {
      const res = await api("/auth/signup", {
        method: "POST",
        body: { ...form, contacts: [] },
      });
      // Store the device token so the panic button works even when signed out.
      saveDeviceToken(res.device_token);
      // New account: today's check-in is always open, so go straight there.
      navigate("/checkin", { replace: true });
    } catch (err) {
      setError(
        err.status === 409
          ? "That email is already registered. Try signing in."
          : err.message || "Couldn't create your account. Please try again.",
      );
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
        <h2>Create your account</h2>
        <form onSubmit={onSubmit} noValidate>
          <label className="field">
            <span>Your name</span>
            <input
              type="text"
              autoComplete="name"
              value={form.display_name}
              onChange={set("display_name")}
              required
            />
          </label>
          <label className="field">
            <span>Email</span>
            <input
              type="email"
              autoComplete="email"
              value={form.email}
              onChange={set("email")}
              required
            />
          </label>
          <label className="field">
            <span>Password</span>
            <input
              type="password"
              autoComplete="new-password"
              minLength={8}
              value={form.password}
              onChange={set("password")}
              required
            />
            <small>At least 8 characters.</small>
          </label>
          <label className="field">
            <span>Time zone</span>
            <select value={form.timezone} onChange={set("timezone")}>
              <option value="Asia/Jakarta">Jakarta (WIB)</option>
              <option value="Asia/Makassar">Makassar (WITA)</option>
              <option value="Asia/Jayapura">Jayapura (WIT)</option>
              <option value="UTC">UTC</option>
            </select>
            <small>Your daily check-in resets at midnight in this zone.</small>
          </label>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Creating…" : "Create account"}
          </button>
        </form>
        <p className="alt-action">
          Already have an account? <Link to="/signin">Sign in</Link>
        </p>
      </section>
    </main>
  );
}

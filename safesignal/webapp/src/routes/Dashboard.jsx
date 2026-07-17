import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import ResourceLinks from "../components/ResourceLinks";
import { api } from "../api";

export default function Dashboard() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [newLabel, setNewLabel] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [contactNote, setContactNote] = useState(null);

  const load = useCallback(async () => {
    try {
      setData(await api("/dashboard"));
    } catch (err) {
      if (err.status === 401) return navigate("/signin", { replace: true });
      setError(err.message || "Couldn't load your dashboard.");
    }
  }, [navigate]);

  useEffect(() => {
    load();
  }, [load]);

  async function addContact(e) {
    e.preventDefault();
    setContactNote(null);
    try {
      const created = await api("/me/contacts", {
        method: "POST",
        body: {
          label: newLabel.trim() || "your trusted contact",
          phone: newPhone,
          priority: data.contacts.length,
        },
      });
      // Show the normalized number rather than silently "fixing" it.
      if (created.phone_e164 !== newPhone.trim()) {
        setContactNote(
          `Saved as ${created.phone_e164} — that's the number we'll dial.`,
        );
      }
      setNewLabel("");
      setNewPhone("");
      load();
    } catch (err) {
      setContactNote(err.message || "Couldn't add that contact.");
    }
  }

  async function removeContact(id) {
    try {
      await api(`/me/contacts/${id}`, { method: "DELETE" });
      load();
    } catch (err) {
      if (err.status === 401) navigate("/signin", { replace: true });
    }
  }

  async function signOut() {
    try {
      await api("/auth/signout", { method: "POST" });
    } catch {
      /* already signed out */
    }
    // Device token intentionally survives — the button must keep working.
    navigate("/signin", { replace: true });
  }

  if (error) {
    return (
      <main id="main-screen">
        <p className="error" role="alert">
          {error}
        </p>
      </main>
    );
  }
  if (!data) {
    return (
      <main id="main-screen">
        <p className="muted">Loading…</p>
      </main>
    );
  }

  const journals = data.recent_sessions.filter(
    (s) => s.journal && s.journal.trim(),
  );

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

      <p className="greeting">Hello, {data.user.display_name}.</p>

      {/* No streaks, no "you missed 3 days". A missed day is not a failure. */}
      <section className="card">
        <h2>Today</h2>
        {data.today.checked_in ? (
          <>
            <p>You've checked in today. Thanks for taking the time.</p>
            <Link
              className="btn btn-secondary"
              to={`/checkin/${data.today.session_id}`}
            >
              Open today's entry
            </Link>
          </>
        ) : (
          <>
            <p>Would you like to check in? It takes a couple of minutes.</p>
            <Link className="btn btn-primary" to="/checkin">
              Start today's check-in
            </Link>
          </>
        )}
      </section>

      <section className="card">
        <h2>Support any time</h2>
        <ResourceLinks resources={data.resources} />
        <Link className="btn btn-secondary" to="/">
          Open the support screen
        </Link>
      </section>

      <section className="card">
        <h2>Your trusted contacts</h2>
        <p>
          These are the people SafeSignal calls and texts when you press your
          button, in order.
        </p>
        {data.contacts.length === 0 ? (
          <p>
            You haven't added anyone yet. That's okay — the crisis line above is
            always here.
          </p>
        ) : (
          <ul className="contact-list">
            {data.contacts.map((c) => (
              <li key={c.id}>
                <span>
                  <strong>{c.label}</strong>
                  <br />
                  <small>{c.phone_e164}</small>
                </span>
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => removeContact(c.id)}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}

        <form onSubmit={addContact}>
          <label className="field">
            <span>Their name</span>
            <input
              type="text"
              placeholder="e.g. Sister"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
            />
          </label>
          <label className="field">
            <span>Their phone</span>
            <input
              type="tel"
              placeholder="0812 3456 7890"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              required
            />
          </label>
          {contactNote && <p className="hint">{contactNote}</p>}
          <button type="submit" className="btn btn-secondary">
            Add contact
          </button>
        </form>
      </section>

      {/* The user's own words, shown back as they wrote them. No summaries, no
          sentiment, no derived mood. */}
      <section className="card">
        <h2>Your journal</h2>
        <p>Only you can read these.</p>
        {journals.length === 0 ? (
          <p className="muted">Nothing here yet.</p>
        ) : (
          journals.map((s) => (
            <article className="journal-entry" key={s.id}>
              <h3>{s.local_date}</h3>
              <p>{s.journal}</p>
              <Link className="link-btn" to={`/checkin/${s.id}`}>
                Edit
              </Link>
            </article>
          ))
        )}
      </section>

      <footer className="fine-print">
        <button type="button" className="btn btn-quiet" onClick={signOut}>
          Sign out
        </button>
        <p>
          Signing out won't stop your button from working — it stays paired to
          this browser.
        </p>
      </footer>
    </main>
  );
}

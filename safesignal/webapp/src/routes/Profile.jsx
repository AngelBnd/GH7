/* Profile & Settings tab (Figma Profile 62:79).
 *
 * - Logout revokes auth sessions ONLY; the BLE link and device token stay
 *   active so emergency alerts from the ring still work even while signed out.
 * - Unpair explicitly revokes the device token and disconnects BLE.
 * - Delete Account calls DELETE /me (real purge of DB rows + events.log).
 */

import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import AuthModal from "../components/AuthModal";
import MobileShell from "../components/MobileShell";
import {
  ChevronRightIcon,
  EditIcon,
  LogoutIcon,
} from "../components/Icons";
import { api } from "../api";
import { DEVICE_TOKEN_KEY } from "../config";
import { useApp } from "../context/AppContext";

const ZONES = [
  { value: "Asia/Jakarta", label: "Jakarta (WIB)" },
  { value: "Asia/Makassar", label: "Makassar (WITA)" },
  { value: "Asia/Jayapura", label: "Jayapura (WIT)" },
  { value: "UTC", label: "UTC" },
];

export default function Profile() {
  const navigate = useNavigate();
  const { ble, prefs, updatePrefs, setAuthenticatedUser, clearAuth } = useApp();

  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [nameInput, setNameInput] = useState("");
  const [phoneInput, setPhoneInput] = useState("");
  const [tzInput, setTzInput] = useState("Asia/Jakarta");
  const [showAbout, setShowAbout] = useState(false);
  const [languageModalOpen, setLanguageModalOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    api("/me")
      .then((me) => {
        if (!active) return;
        setUser(me);
        setNameInput(me.display_name || "");
        setPhoneInput(me.phone_number || "");
        setTzInput(me.timezone || "Asia/Jakarta");
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setUser(null);
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function saveProfile(e) {
    e.preventDefault();
    setError(null);
    setStatusMsg(null);
    setBusy(true);
    try {
      const body = { display_name: nameInput.trim(), timezone: tzInput };
      if (phoneInput.trim()) body.phone_number = phoneInput.trim();
      const updated = await api("/me", {
        method: "PATCH",
        body,
      });
      setUser(updated);
      setPhoneInput(updated.phone_number || "");
      setAuthenticatedUser(updated);
      setEditing(false);
      setStatusMsg("Profile updated.");
    } catch (err) {
      setError(err.message || "Couldn't update profile.");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    try {
      await api("/auth/signout", { method: "POST" });
    } catch {
      /* already signed out */
    }
    // Clear auth session only; keep BLE & device token active so emergency ring
    // alerts still work even while signed out (unpair explicitly in About App).
    clearAuth();
    navigate("/signin", { replace: true });
  }

  async function unpairDevice() {
    setError(null);
    setStatusMsg(null);
    try {
      if (user) await api("/me/unpair", { method: "POST" });
    } catch {
      /* continue local cleanup even if offline */
    }
    localStorage.removeItem(DEVICE_TOKEN_KEY);
    ble.disconnect();
    setStatusMsg("Device unpaired from this browser.");
  }

  async function deleteAccount() {
    setBusy(true);
    setError(null);
    try {
      await api("/me", { method: "DELETE" });
      localStorage.removeItem(DEVICE_TOKEN_KEY);
      ble.disconnect();
      clearAuth();
      navigate("/", { replace: true });
    } catch (err) {
      setError(err.message || "Couldn't delete account.");
      setBusy(false);
    }
  }

  return (
    <MobileShell showNav tone="gradient">
      <h1 className="page-title">Profile</h1>

      {loading ? (
        <p className="muted" style={{ textAlign: "center" }}>
          Loading…
        </p>
      ) : user ? (
        <section className="profile-hero-card">
          <h2 className="profile-hero-name">{user.display_name}</h2>
          <span className="profile-hero-email">{user.email}</span>
          {user.phone_number && (
            <span className="profile-hero-phone">{user.phone_number}</span>
          )}
          <button
            type="button"
            className="profile-edit-pill"
            onClick={() => {
              setEditing((v) => !v);
              setError(null);
              setStatusMsg(null);
            }}
          >
            <EditIcon size={13} />
            <span>{editing ? "Close Editor" : "Edit Profile"}</span>
          </button>
        </section>
      ) : (
        <section className="profile-hero-card">
          <h2 className="profile-hero-name">Guest Mode</h2>
          <p
            style={{
              fontSize: 13,
              margin: "0 0 14px",
              color: "rgba(255,255,255,0.9)",
            }}
          >
            Your panic button and grounding tools always work without signing in.
          </p>
          <Link to="/signin" className="profile-edit-pill" style={{ textDecoration: "none" }}>
            Sign In / Create Account
          </Link>
        </section>
      )}

      {editing && user && (
        <section className="soft-card">
          <h2>Edit Profile</h2>
          <form onSubmit={saveProfile}>
            <label className="selfty-field">
              <span className="selfty-field-label">Display Name</span>
              <div className="selfty-input-wrap">
                <input
                  className="selfty-input"
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  required
                />
              </div>
            </label>
            <label className="selfty-field">
              <span className="selfty-field-label">Phone Number</span>
              <div className="selfty-input-wrap">
                <input
                  className="selfty-input"
                  type="tel"
                  placeholder="+6281234567890"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                />
              </div>
            </label>
            <label className="selfty-field">
              <span className="selfty-field-label">Time Zone</span>
              <div className="selfty-input-wrap">
                <select
                  className="selfty-select"
                  value={tzInput}
                  onChange={(e) => setTzInput(e.target.value)}
                >
                  {ZONES.map((z) => (
                    <option key={z.value} value={z.value}>
                      {z.label}
                    </option>
                  ))}
                </select>
              </div>
            </label>
            <div className="stack">
              <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
                {busy ? "Saving…" : "Save Changes"}
              </button>
            </div>
          </form>
        </section>
      )}

      {error && (
        <p className="error-banner" role="alert">
          {error}
        </p>
      )}
      {statusMsg && (
        <p className="hint-banner" role="status">
          {statusMsg}
        </p>
      )}

      {/* Menu rows matching Figma 62:79 */}
      <div className="profile-menu-list">
        <Link to="/help" className="profile-menu-row">
          <span>Emergency Support</span>
          <ChevronRightIcon size={18} />
        </Link>

        <button
          type="button"
          className="profile-menu-row"
          onClick={() => setLanguageModalOpen(true)}
        >
          <span>Language</span>
          <span className="profile-menu-right">
            <span>English</span>
            <ChevronRightIcon size={18} />
          </span>
        </button>

        <button
          type="button"
          role="switch"
          aria-checked={prefs.soundEffects}
          aria-label="Sound Effects"
          className="profile-menu-row"
          onClick={() => updatePrefs({ soundEffects: !prefs.soundEffects })}
        >
          <span>Sound Effects</span>
          <span
            className={`toggle-switch${prefs.soundEffects ? " on" : ""}`}
            aria-hidden="true"
          >
            <span className="toggle-switch-thumb" />
          </span>
        </button>

        <button
          type="button"
          className="profile-menu-row"
          onClick={() => setShowAbout((v) => !v)}
        >
          <span>About App</span>
          <ChevronRightIcon size={18} />
        </button>
      </div>

      {showAbout && (
        <section className="soft-card">
          <h2>About Selfty</h2>
          <p>
            Selfty pairs a physical BLE button with instant, offline-first
            grounding and a fast path to human support. Grounding answers never
            leave your device.
          </p>
          <p>
            Web Bluetooth pairing requires Chrome or Edge on desktop or Android.
            On Safari/iOS, use the on-screen support button anytime.
          </p>
          <div className="stack">
            <button
              type="button"
              className="btn btn-soft btn-sm"
              onClick={unpairDevice}
            >
              Unpair Ring &amp; Clear Device Token
            </button>
            {user && !confirmDelete && (
              <button
                type="button"
                className="btn btn-danger-soft btn-sm"
                onClick={() => setConfirmDelete(true)}
              >
                Delete Account Permanently
              </button>
            )}
            {user && confirmDelete && (
              <div className="notice-banner" style={{ textAlign: "left" }}>
                <p style={{ margin: "0 0 8px", color: "#cd0000", fontWeight: 600 }}>
                  This permanently deletes your account, contacts, assessments,
                  and audit log lines.
                </p>
                <div className="stack">
                  <button
                    type="button"
                    className="btn btn-danger-soft btn-sm"
                    disabled={busy}
                    onClick={deleteAccount}
                  >
                    {busy ? "Deleting…" : "Confirm Permanent Delete"}
                  </button>
                  <button
                    type="button"
                    className="btn btn-white btn-sm"
                    onClick={() => setConfirmDelete(false)}
                  >
                    Keep Account
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {user && (
        <div>
          <button type="button" className="profile-logout-pill" onClick={signOut}>
            <LogoutIcon size={15} />
            <span>Logout</span>
          </button>
          <p className="fine-print">
            Your Selfty Ring stays connected and ready to send emergency alerts
            even when you're signed out. You can unpair it anytime in About App.
          </p>
        </div>
      )}
      <AuthModal
        open={languageModalOpen}
        tone="info"
        title="Language"
        message="Only English is available for now. More languages will be supported in a future update."
        closeLabel="Got it"
        onClose={() => setLanguageModalOpen(false)}
      />
    </MobileShell>
  );
}

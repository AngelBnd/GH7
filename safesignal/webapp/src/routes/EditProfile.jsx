/* Dedicated Edit Profile page (/profile/edit).
 *
 * - Display Name and Phone Number are both required (phone cannot be blank).
 * - Save persists via PATCH /me and returns to /profile.
 * - Return navigates back immediately if pristine, or shows a confirmation
 *   pop-up modal when unsaved changes are present.
 */

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import AuthModal from "../components/AuthModal";
import MobileShell from "../components/MobileShell";
import { api } from "../api";
import { useApp } from "../context/AppContext";
import {
  isValidPhoneNumber,
  normalizePhoneCandidate,
} from "../utils/authValidation";

const ZONES = [
  { value: "Asia/Jakarta", label: "Jakarta (WIB)" },
  { value: "Asia/Makassar", label: "Makassar (WITA)" },
  { value: "Asia/Jayapura", label: "Jayapura (WIT)" },
  { value: "UTC", label: "UTC" },
];

export default function EditProfile() {
  const navigate = useNavigate();
  const { setAuthenticatedUser, clearAuth } = useApp();

  const [loading, setLoading] = useState(true);
  const [initial, setInitial] = useState({
    display_name: "",
    phone_number: "",
    timezone: "Asia/Jakarta",
  });
  const [nameInput, setNameInput] = useState("");
  const [phoneInput, setPhoneInput] = useState("");
  const [tzInput, setTzInput] = useState("Asia/Jakarta");
  const [touched, setTouched] = useState({ name: false, phone: false });

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [confirmLeave, setConfirmLeave] = useState(false);

  useEffect(() => {
    let active = true;
    api("/me")
      .then((me) => {
        if (!active) return;
        const snap = {
          display_name: me.display_name || "",
          phone_number: me.phone_number || "",
          timezone: me.timezone || "Asia/Jakarta",
        };
        setInitial(snap);
        setNameInput(snap.display_name);
        setPhoneInput(snap.phone_number);
        setTzInput(snap.timezone);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        if (err.status === 401) {
          clearAuth();
          navigate("/signin", { replace: true });
        } else {
          setError(err.message || "Couldn't load your profile.");
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [clearAuth, navigate]);

  const trimmedName = nameInput.trim();
  const trimmedPhone = phoneInput.trim();
  const nameValid = trimmedName.length > 0;
  const phoneValid = isValidPhoneNumber(trimmedPhone);
  const canSubmit = nameValid && phoneValid && !busy;

  const hasUnsavedChanges =
    !loading &&
    (trimmedName !== initial.display_name.trim() ||
      trimmedPhone !== initial.phone_number.trim() ||
      tzInput !== initial.timezone);

  const nameError =
    touched.name && !nameValid ? "Display name is required." : null;
  const phoneError =
    touched.phone && !trimmedPhone
      ? "Phone number is required."
      : touched.phone && !phoneValid
        ? "Please enter a valid phone number (e.g. +62 812 3456 7890)."
        : null;

  async function onSubmit(e) {
    e.preventDefault();
    setTouched({ name: true, phone: true });
    setError(null);

    if (!nameValid) {
      setError("Display name is required.");
      return;
    }
    const normalizedPhone = normalizePhoneCandidate(trimmedPhone);
    if (!normalizedPhone) {
      setError(
        trimmedPhone
          ? "Please enter a valid phone number (e.g. +62 812 3456 7890)."
          : "Phone number is required."
      );
      return;
    }

    setBusy(true);
    try {
      const updated = await api("/me", {
        method: "PATCH",
        body: {
          display_name: trimmedName,
          phone_number: normalizedPhone,
          timezone: tzInput,
        },
      });
      setAuthenticatedUser(updated);
      navigate("/profile", {
        replace: true,
        state: { statusMsg: "Profile updated." },
      });
    } catch (err) {
      if (err.status === 401) {
        clearAuth();
        navigate("/signin", { replace: true });
        return;
      }
      setError(err.message || "Couldn't update your profile.");
      setBusy(false);
    }
  }

  function handleReturn() {
    if (busy) return;
    if (hasUnsavedChanges) {
      setConfirmLeave(true);
    } else {
      navigate("/profile", { replace: true });
    }
  }

  return (
    <MobileShell tone="gradient">
      <div className="edit-profile-screen">
        <h1 className="login-title edit-profile-title">Edit Profile</h1>

        {loading ? (
          <p className="muted" style={{ textAlign: "center", marginTop: 32 }}>
            Loading…
          </p>
        ) : (
          <form onSubmit={onSubmit} noValidate>
            <label className="login-field">
              <span className="login-field-label">Display Name</span>
              <div className="login-input-wrap">
                <input
                  className="login-input"
                  type="text"
                  autoComplete="name"
                  maxLength={80}
                  placeholder="Enter your display name"
                  value={nameInput}
                  onChange={(e) => {
                    setNameInput(e.target.value);
                    if (!touched.name) setTouched((t) => ({ ...t, name: true }));
                  }}
                  onBlur={() => setTouched((t) => ({ ...t, name: true }))}
                  required
                />
              </div>
              {nameError && (
                <span className="field-error-text" role="alert">
                  {nameError}
                </span>
              )}
            </label>

            <label className="login-field">
              <span className="login-field-label">Phone Number</span>
              <div className="login-input-wrap">
                <input
                  className="login-input"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="+62 812 3456 7890"
                  value={phoneInput}
                  onChange={(e) => {
                    setPhoneInput(e.target.value);
                    if (!touched.phone) setTouched((t) => ({ ...t, phone: true }));
                  }}
                  onBlur={() => setTouched((t) => ({ ...t, phone: true }))}
                  required
                />
              </div>
              {phoneError ? (
                <span className="field-error-text" role="alert">
                  {phoneError}
                </span>
              ) : (
                <span className="selfty-field-help">
                  Required. Indonesian numbers starting with 08 normalize to +628.
                </span>
              )}
            </label>

            <label className="login-field">
              <span className="login-field-label">Time Zone</span>
              <div className="login-input-wrap">
                <select
                  className="login-input edit-profile-select"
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

            {error && (
              <p className="error-banner" role="alert">
                {error}
              </p>
            )}

            <div className="edit-profile-actions">
              <button
                type="submit"
                className="btn btn-primary login-submit-btn"
                disabled={!canSubmit}
              >
                {busy ? "Saving…" : "Save"}
              </button>

              <button
                type="button"
                className="btn edit-profile-return-btn"
                disabled={busy}
                onClick={handleReturn}
              >
                Return
              </button>
            </div>
          </form>
        )}
      </div>

      <AuthModal
        open={confirmLeave}
        tone="info"
        title="Unsaved Changes"
        message="You have unsaved changes. Are you sure you want to leave without saving?"
        primaryLabel="Keep Editing"
        onPrimary={() => setConfirmLeave(false)}
        secondaryLabel="Discard & Return"
        secondaryTone="danger"
        onSecondary={() => navigate("/profile", { replace: true })}
        onClose={() => setConfirmLeave(false)}
      />
    </MobileShell>
  );
}

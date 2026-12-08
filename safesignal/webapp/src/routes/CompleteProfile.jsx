/* Complete Profile screen after Sign Up — aligned with Figma node 337:396.
 *
 * Collects the user's Display Name and Phone Number (+62 prefix) before
 * entering Pre-assessment (/pre-assessment).
 */

import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import AuthModal from "../components/AuthModal";
import MobileShell from "../components/MobileShell";
import { api } from "../api";
import { useApp } from "../context/AppContext";
import {
  isValidPhoneNumber,
  normalizePhoneCandidate,
} from "../utils/authValidation";

export default function CompleteProfile() {
  const navigate = useNavigate();
  const { authUser, setAuthenticatedUser, clearAuth } = useApp();

  const [displayName, setDisplayName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [modal, setModal] = useState(null);

  if (authUser?.profile_completed) {
    const dest =
      authUser.pre_assessment_completed === false ? "/pre-assessment" : "/home";
    return <Navigate to={dest} replace />;
  }

  const nameValid = displayName.trim().length > 0;
  const phoneValid = isValidPhoneNumber(phone);
  const canSubmit = nameValid && phoneValid;
  const showPhoneHint = phone.trim().length > 0 && !phoneValid;

  async function onSubmit(e) {
    e.preventDefault();
    if (!canSubmit || busy) return;

    const normalizedPhone = normalizePhoneCandidate(phone);
    if (!normalizedPhone) {
      setModal({
        tone: "error",
        title: "Invalid Phone Number",
        message: "Please enter a valid phone number (e.g. 812 3456 7890).",
        closeLabel: "Close",
      });
      return;
    }

    setBusy(true);
    try {
      const updated = await api("/me", {
        method: "PATCH",
        body: {
          display_name: displayName.trim(),
          phone_number: normalizedPhone,
        },
      });
      setAuthenticatedUser(updated);
      navigate("/pre-assessment", { replace: true });
    } catch (err) {
      if (err.status === 401) {
        clearAuth();
        navigate("/signin", { replace: true });
        return;
      }
      setModal({
        tone: "error",
        title: "Couldn't Save Profile",
        message: err.message || "Please check your details and try again.",
        closeLabel: "Close",
      });
      setBusy(false);
    }
  }

  return (
    <MobileShell tone="gradient">
      <div className="complete-profile-screen">
        <h1 className="login-title complete-profile-title">Complete Profile</h1>

        <form className="complete-profile-form" onSubmit={onSubmit} noValidate>
          <div className="complete-profile-fields">
            <label className="login-field">
              <span className="login-field-label">Name</span>
              <div className="login-input-wrap">
                <input
                  className="login-input"
                  type="text"
                  autoComplete="name"
                  maxLength={80}
                  placeholder="Enter your display name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  required
                />
              </div>
            </label>

            <label className="login-field">
              <span className="login-field-label">Phone Number</span>
              <div className="login-input-wrap phone-prefix-wrap">
                <span className="phone-prefix" aria-hidden="true">
                  +62
                </span>
                <input
                  className="login-input phone-prefix-input"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel-national"
                  placeholder="Enter your phone number"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                />
              </div>
              {showPhoneHint && (
                <span className="selfty-field-help">
                  Enter a valid Indonesian phone number (e.g. 812 3456 7890).
                </span>
              )}
            </label>
          </div>

          <button
            type="submit"
            className="btn btn-primary login-submit-btn complete-profile-save-btn"
            disabled={busy || !canSubmit}
          >
            {busy ? "Saving…" : "Save"}
          </button>
        </form>
      </div>

      <AuthModal
        open={Boolean(modal)}
        tone={modal?.tone}
        title={modal?.title}
        message={modal?.message}
        closeLabel={modal?.closeLabel || "Close"}
        onClose={() => setModal(null)}
      />
    </MobileShell>
  );
}

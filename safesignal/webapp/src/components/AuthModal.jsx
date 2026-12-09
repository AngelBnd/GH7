/* Selfty-styled pop-up modal for Login / Sign Up errors and notices. */

import { useEffect } from "react";

export default function AuthModal({
  open,
  tone = "error", // "error" | "info"
  title,
  message,
  primaryLabel,
  onPrimary,
  secondaryLabel,
  onSecondary,
  secondaryTone = "soft", // "soft" | "danger"
  closeLabel = "Close",
  onClose,
}) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="auth-modal-backdrop"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      aria-describedby="auth-modal-message"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="auth-modal-card">
        <div
          className={`auth-modal-icon auth-modal-icon-${tone}`}
          aria-hidden="true"
        >
          {tone === "info" ? (
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="2" />
              <path
                d="M12 11v5M12 8h.01"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>
          ) : (
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="2" />
              <path
                d="M12 7.5v5.5M12 16.5h.01"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>
          )}
        </div>

        <h2 id="auth-modal-title" className="auth-modal-title">
          {title}
        </h2>
        <p id="auth-modal-message" className="auth-modal-body">
          {message}
        </p>

        <div className="auth-modal-actions">
          {primaryLabel && onPrimary && (
            <button
              type="button"
              className="btn btn-primary auth-modal-btn"
              onClick={onPrimary}
            >
              {primaryLabel}
            </button>
          )}
          {secondaryLabel && onSecondary ? (
            <button
              type="button"
              className={`btn auth-modal-btn ${
                secondaryTone === "danger" ? "btn-danger-soft" : "btn-soft"
              }`}
              onClick={onSecondary}
            >
              {secondaryLabel}
            </button>
          ) : (
            <button
              type="button"
              className={`btn auth-modal-btn ${
                primaryLabel ? "btn-soft" : "btn-primary"
              }`}
              onClick={onClose}
            >
              {closeLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

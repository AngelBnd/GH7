/* Profile & Settings tab — aligned with Figma Profile (node 62:79).
 *
 * - Hero card displays Display Name + active subscriber Star Badge (337:441),
 *   email, phone number, and a link to the dedicated Edit Profile page (/profile/edit).
 * - Emergency Support, Subscription (Netflix-style membership & billing), and
 *   About App use smooth, tidy English accordions/dropdowns.
 * - Logout revokes auth sessions ONLY; the BLE link and device token stay
 *   active so emergency alerts from the ring still work even while signed out.
 */

import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import AuthModal from "../components/AuthModal";
import MobileShell from "../components/MobileShell";
import {
  ChevronRightIcon,
  EditIcon,
  LogoutIcon,
  PhoneIcon,
  StarBadgeIcon,
} from "../components/Icons";
import { api } from "../api";
import { DEFAULT_RESOURCES, DEVICE_TOKEN_KEY } from "../config";
import { useApp } from "../context/AppContext";

const HOSPITAL_MAPS_URL =
  "https://www.google.com/maps/search/?api=1&query=hospital+near+me";

function formatMembershipDate(isoDate) {
  if (!isoDate) return "—";
  const parts = String(isoDate).slice(0, 10).split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(d);
}

export default function Profile() {
  const navigate = useNavigate();
  const location = useLocation();
  const { ble, prefs, updatePrefs, clearAuth } = useApp();

  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [openSection, setOpenSection] = useState(null); // null | "emergency" | "subscription" | "about"
  const [languageModalOpen, setLanguageModalOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [statusMsg, setStatusMsg] = useState(location.state?.statusMsg || null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  // Clear one-shot route state message after capturing it so refresh doesn't replay it.
  useEffect(() => {
    if (location.state?.statusMsg) {
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.pathname, location.state, navigate]);

  useEffect(() => {
    let active = true;
    api("/me")
      .then((me) => {
        if (!active) return;
        setUser(me);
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

  function toggleSection(name) {
    setOpenSection((prev) => (prev === name ? null : name));
    if (name !== "about") setConfirmDelete(false);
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

  const subscription = user?.subscription || {
    status: "active",
    is_active: true,
    plan_name: "Selfty Basic",
    billing_cycle: "Monthly Plan",
    member_since: null,
    next_billing_date: null,
  };
  const hotline = DEFAULT_RESOURCES[0];

  return (
    <MobileShell showNav tone="gradient">
      <h1 className="page-title">Profile</h1>

      {loading ? (
        <p className="muted" style={{ textAlign: "center" }}>
          Loading…
        </p>
      ) : user ? (
        <section className="profile-hero-card">
          <div className="profile-hero-name-row">
            <h2 className="profile-hero-name">{user.display_name}</h2>
            {subscription.is_active && (
              <span
                className="profile-star-badge"
                title="Active Subscription"
                aria-label="Active Subscription"
              >
                <StarBadgeIcon size={17} />
              </span>
            )}
          </div>
          <span className="profile-hero-email">{user.email}</span>
          {user.phone_number && (
            <span className="profile-hero-phone">{user.phone_number}</span>
          )}
          <Link
            to="/profile/edit"
            className="profile-edit-pill"
            style={{ textDecoration: "none" }}
          >
            <EditIcon size={13} />
            <span>Edit Profile</span>
          </Link>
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
            Your Selfty Ring alerts and calming tools stay accessible even when
            signed out.
          </p>
          <Link
            to="/signin"
            className="profile-edit-pill"
            style={{ textDecoration: "none" }}
          >
            Sign In / Create Account
          </Link>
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

      {/* 5 Menu rows strictly matching Figma Profile (node 62:79) */}
      <div className="profile-menu-list">
        {/* 1. Emergency Support — English Accordion */}
        <div
          className={`profile-accordion${openSection === "emergency" ? " open" : ""}`}
        >
          <button
            type="button"
            className="profile-menu-row profile-accordion-trigger"
            aria-expanded={openSection === "emergency"}
            aria-controls="panel-emergency-support"
            onClick={() => toggleSection("emergency")}
          >
            <span>Emergency Support</span>
            <span className="profile-accordion-chevron" aria-hidden="true">
              <ChevronRightIcon size={18} />
            </span>
          </button>

          <div
            id="panel-emergency-support"
            className="profile-accordion-collapse"
            hidden={openSection !== "emergency"}
          >
            <div className="profile-accordion-body">
              <p className="profile-accordion-text">
                Selfty provides grounding exercises and alerts your trusted
                contacts, but it is not a substitute for trained medical care.
                If you feel unsafe, reach out for immediate professional help.
              </p>

              <a
                href={`tel:${hotline.tel}`}
                className="profile-hotline-card"
                aria-label={`Call ${hotline.label}`}
              >
                <span className="profile-hotline-icon" aria-hidden="true">
                  <PhoneIcon size={16} />
                </span>
                <span className="profile-hotline-info">
                  <strong>Call {hotline.label}</strong>
                  <span>National crisis support — press 8 after connecting.</span>
                </span>
              </a>

              <div className="profile-accordion-actions">
                <a
                  href={HOSPITAL_MAPS_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-primary btn-sm"
                >
                  Find a Hospital Near You
                </a>
                <Link to="/help" className="btn btn-soft btn-sm">
                  Open Support Resources
                </Link>
              </div>
            </div>
          </div>
        </div>

        {/* 2. Language — English-only modal notice */}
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

        {/* 3. Sound Effects — Toggle switch */}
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

        {/* 4. Subscription — Netflix-style Membership & Billing Accordion */}
        {user && (
          <div
            className={`profile-accordion${openSection === "subscription" ? " open" : ""}`}
          >
            <button
              type="button"
              className="profile-menu-row profile-accordion-trigger"
              aria-expanded={openSection === "subscription"}
              aria-controls="panel-subscription"
              onClick={() => toggleSection("subscription")}
            >
              <span>Subscription</span>
              <span className="profile-menu-right">
                <span className="sub-active-chip">
                  <StarBadgeIcon size={12} color="#F5A623" />
                  <span>Active</span>
                </span>
                <span className="profile-accordion-chevron" aria-hidden="true">
                  <ChevronRightIcon size={18} />
                </span>
              </span>
            </button>

            <div
              id="panel-subscription"
              className="profile-accordion-collapse"
              hidden={openSection !== "subscription"}
            >
              <div className="profile-accordion-body sub-panel-body">
                <div className="sub-member-banner">
                  <span className="sub-member-badge">
                    <StarBadgeIcon size={14} color="#FFD859" />
                    <span>Active Member</span>
                  </span>
                  <span className="sub-member-since-pill">
                    Member since {formatMembershipDate(subscription.member_since)}
                  </span>
                </div>

                <dl className="sub-detail-list">
                  <div className="sub-detail-row">
                    <dt>Status</dt>
                    <dd className="sub-status-val">
                      <StarBadgeIcon size={14} color="#F5A623" />
                      <span>Active</span>
                    </dd>
                  </div>
                  <div className="sub-detail-row">
                    <dt>Current Plan</dt>
                    <dd>
                      <strong>{subscription.plan_name}</strong>
                      <span className="sub-detail-sub">
                        {" "}
                        · {subscription.billing_cycle}
                      </span>
                    </dd>
                  </div>
                  <div className="sub-detail-row">
                    <dt>Member Since</dt>
                    <dd>{formatMembershipDate(subscription.member_since)}</dd>
                  </div>
                  <div className="sub-detail-row">
                    <dt>Next Billing Date</dt>
                    <dd>{formatMembershipDate(subscription.next_billing_date)}</dd>
                  </div>
                </dl>

                <p className="sub-footnote">
                  Your Selfty membership is active and paid on time. Selfty Ring
                  alerts, daily check-ins, and emergency contacts remain enabled.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* 5. About App — English Accordion */}
        <div
          className={`profile-accordion${openSection === "about" ? " open" : ""}`}
        >
          <button
            type="button"
            className="profile-menu-row profile-accordion-trigger"
            aria-expanded={openSection === "about"}
            aria-controls="panel-about-app"
            onClick={() => toggleSection("about")}
          >
            <span>About App</span>
            <span className="profile-accordion-chevron" aria-hidden="true">
              <ChevronRightIcon size={18} />
            </span>
          </button>

          <div
            id="panel-about-app"
            className="profile-accordion-collapse"
            hidden={openSection !== "about"}
          >
            <div className="profile-accordion-body">
              <p className="profile-accordion-text">
                Selfty pairs a physical BLE ring button with instant,
                offline-first calming exercises and a direct path to trusted
                human support. Your grounding responses stay private on your
                device.
              </p>
              <p className="profile-accordion-text">
                Web Bluetooth pairing works on Chrome or Edge (desktop and
                Android). On Safari or iOS, you can launch calming support from
                the screen anytime.
              </p>

              <div className="profile-accordion-actions">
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
                    <p
                      style={{
                        margin: "0 0 8px",
                        color: "#cd0000",
                        fontWeight: 600,
                      }}
                    >
                      This permanently deletes your account, contacts,
                      assessments, and audit log entries.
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
            </div>
          </div>
        </div>
      </div>

      {user && (
        <div>
          <button
            type="button"
            className="profile-logout-pill"
            onClick={signOut}
          >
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

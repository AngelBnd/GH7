/* Unified Home / Support surface (Figma Home 56:216 & Home: Connected 242:1443).
 *
 * SAFETY RULE: `/` works signed out, offline, from a cold start — NEVER block
 * this page behind a login wall. If the user happens to be signed in, we enrich
 * the view with their greeting, today's check-in state, contacts, and private
 * journals via /dashboard in the background.
 */

import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import MobileShell from "../components/MobileShell";
import {
  BellHelpIcon,
  BluetoothIcon,
  CheckCircleIcon,
  ChevronRightIcon,
  HandHeartIcon,
  HourglassIcon,
  PhoneIcon,
} from "../components/Icons";
import { api } from "../api";
import { DEFAULT_RESOURCES } from "../config";
import { useApp } from "../context/AppContext";

function timeGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good Morning,";
  if (hour < 18) return "Good Afternoon,";
  return "Good Evening,";
}

function initialsOf(name) {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/);
  return parts.length >= 2
    ? (parts[0][0] + parts[1][0]).toUpperCase()
    : parts[0].slice(0, 2).toUpperCase();
}

export default function Home() {
  const navigate = useNavigate();
  const { alert, ble, openPairModal } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const [dash, setDash] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);

  // Home requires a signed-in Selfty account; redirect to /signin on 401.
  // If offline (no HTTP status), allow rendering so paired hardware/grounding
  // remains usable without connectivity.
  useEffect(() => {
    let active = true;
    api("/dashboard")
      .then((data) => {
        if (!active) return;
        setDash(data);
        setAuthChecked(true);
      })
      .catch((err) => {
        if (!active) return;
        if (err.status === 401) {
          navigate("/signin", { replace: true });
        } else {
          setAuthChecked(true);
        }
      });
    return () => {
      active = false;
    };
  }, [navigate]);

  // Arrived from the check-in result's "reach my contacts" button.
  const reach = searchParams.get("reach") === "1";
  useEffect(() => {
    if (reach) {
      alert.startAlert("manual");
      setSearchParams({}, { replace: true });
    }
  }, [reach, alert, setSearchParams]);

  if (!authChecked) {
    return (
      <MobileShell tone="gradient">
        <p className="muted" style={{ textAlign: "center", marginTop: 64 }}>
          Loading…
        </p>
      </MobileShell>
    );
  }

  const topContact = dash?.contacts?.[0] || null;
  const fallbackResource = (dash?.resources || DEFAULT_RESOURCES)[0];
  const journals = (dash?.recent_sessions || []).filter(
    (s) => s.journal && s.journal.trim()
  );

  const pillLabel = ble.connected
    ? "Connected"
    : ble.connecting
      ? "Connecting…"
      : "Not Connected";

  return (
    <MobileShell showNav tone="gradient">
      <header className="home-header">
        <div>
          <p className="home-greeting-sub">{timeGreeting()}</p>
          <h1 className="home-greeting-name">
            {dash?.user?.display_name || "Selfty"}
          </h1>
        </div>
        <Link
          to="/help"
          className="header-circle-btn"
          aria-label="Emergency support and professional help"
          title="Emergency Support"
        >
          <BellHelpIcon size={22} />
        </Link>
      </header>

      {/* 1. My Ring Card (Figma 220:170 / 242:1480) */}
      <section className="ring-card" aria-label="My Ring">
        <div className="ring-card-top">
          <div>
            <h2 className="ring-card-title">My Ring</h2>
            <p className="ring-card-sub">Pair physical Selfty Ring via Bluetooth</p>
          </div>
          <span
            className={`status-pill status-pill-${ble.status.kind}`}
            role="status"
          >
            <span className="status-pill-dot" aria-hidden="true" />
            {pillLabel}
          </span>
        </div>

        <div className="ring-card-body">
          <div className="ring-avatar">
            {ble.connected ? (
              <img src="/assets/selfty-ring.png" alt="Selfty Ring" />
            ) : (
              <BluetoothIcon size={26} />
            )}
          </div>
          <div>
            {ble.connected ? (
              <>
                {ble.battery !== null && (
                  <p className="ring-battery-text" role="status">
                    Battery: {ble.battery}%
                  </p>
                )}
                <p className="ring-copy">
                  Double-press the button anytime to reach your companion
                </p>
              </>
            ) : !ble.supported ? (
              <p className="ring-copy">
                Web Bluetooth isn't supported in this browser. Use the support
                button below anytime.
              </p>
            ) : (
              <p className="ring-copy">
                Your ring must be connected to use this feature.
              </p>
            )}
          </div>
        </div>

        {ble.lowBattery && (
          <p className="notice-banner" style={{ marginBottom: 12 }}>
            The ring's battery is getting low. Charge it when you have a chance.
          </p>
        )}

        <button
          id="connect-btn"
          type="button"
          className="btn btn-white ring-action-btn"
          onClick={openPairModal}
        >
          {ble.connected
            ? "Manage Ring"
            : ble.everConnected
              ? "Reconnect Ring"
              : "Connect Now"}
        </button>
      </section>

      {/* 2. Daily Check-In Card (Figma 220:268 — calm neutral copy, zero streaks/guilt) */}
      <section className="checkin-card" aria-label="Daily Check-In">
        <h2 className="checkin-card-title">How are you feeling today?</h2>
        <p className="checkin-card-meta">
          <HourglassIcon size={13} />
          <span>Takes about 2 minutes</span>
        </p>

        {dash ? (
          dash.today.checked_in ? (
            <>
              <Link
                to={`/checkin/${dash.today.session_id}`}
                className="btn btn-primary checkin-card-btn"
              >
                <CheckCircleIcon size={16} />
                <span>Open Today's Entry</span>
              </Link>
              <div className="checkin-card-footer">
                <span>Checked in today</span>
                <span>Private &amp; editable anytime</span>
              </div>
            </>
          ) : (
            <>
              <Link to="/checkin" className="btn btn-primary checkin-card-btn">
                <CheckCircleIcon size={16} />
                <span>Check In Now</span>
              </Link>
              <div className="checkin-card-footer">
                <span>One private check-in per day</span>
                <span>No scores or streaks</span>
              </div>
            </>
          )
        ) : (
          <>
            <Link to="/signin" className="btn btn-primary checkin-card-btn">
              <CheckCircleIcon size={16} />
              <span>Sign In to Check In</span>
            </Link>
            <div className="checkin-card-footer">
              <span>Optional private account</span>
              <Link to="/signup">Create account</Link>
            </div>
          </>
        )}
      </section>

      {/* 3. Instant Panic / Support Button (Figma 220:366 — synchronous & offline) */}
      <button
        type="button"
        className="support-banner"
        onClick={() => alert.startAlert("manual")}
      >
        <span className="support-banner-left">
          <HandHeartIcon size={34} />
          <span>I'd like support now</span>
        </span>
        <ChevronRightIcon size={20} />
      </button>

      {/* 4. Recent Contacts / Default Crisis Line Card (Figma 228:710) */}
      <section className="recent-contacts-card" aria-label="Recent Contacts">
        <h2 className="recent-contacts-title">
          {topContact ? "Recent Contacts" : "Call Someone Right Now"}
        </h2>
        <p className="recent-contacts-sub">
          {topContact
            ? "Your top-priority trusted companion"
            : "Always available — taps directly into your phone dialer"}
        </p>

        {topContact ? (
          <div className="recent-contact-row">
            <div className="contact-avatar avatar-tone-3" aria-hidden="true">
              {initialsOf(topContact.label)}
            </div>
            <div className="recent-contact-info">
              <p className="recent-contact-name">{topContact.label}</p>
              <p className="recent-contact-rel">
                {topContact.relation
                  ? `Relation: ${topContact.relation}`
                  : topContact.phone_e164}
              </p>
            </div>
            <a
              href={`tel:${topContact.phone_e164}`}
              className="call-pill-btn"
              aria-label={`Call ${topContact.label}`}
            >
              <PhoneIcon size={18} />
            </a>
          </div>
        ) : (
          <div className="recent-contact-row">
            <div className="contact-avatar avatar-tone-2" aria-hidden="true">
              119
            </div>
            <div className="recent-contact-info">
              <p className="recent-contact-name">Call {fallbackResource.label}</p>
              <p className="recent-contact-rel">{fallbackResource.note}</p>
            </div>
            <a
              href={`tel:${fallbackResource.tel}`}
              className="call-pill-btn"
              aria-label={`Call ${fallbackResource.label}`}
            >
              <PhoneIcon size={18} />
            </a>
          </div>
        )}
      </section>

      {/* 5. Voluntary Calming Activities Shortcut */}
      <section className="soft-card">
        <h2>Calming Activities</h2>
        <p>
          Practice breathing, gentle focus, or 3-3-3 grounding anytime — without
          sending an alert.
        </p>
        <Link to="/activities" className="btn btn-soft btn-sm">
          Open Activities
        </Link>
      </section>

      {/* 6. Private Journal Entries (shown verbatim when signed in — never analyzed) */}
      {dash && (
        <section className="soft-card" aria-label="Your journal">
          <h2>Your Journal</h2>
          <p>Only you can read these.</p>
          {journals.length === 0 ? (
            <p className="muted" style={{ marginBottom: 0 }}>
              Nothing written yet.
            </p>
          ) : (
            journals.slice(0, 5).map((s) => (
              <article className="journal-item" key={s.id}>
                <div className="journal-item-head">
                  <span className="journal-item-date">{s.local_date}</span>
                  <Link to={`/checkin/${s.id}`} style={{ fontSize: 12.5, fontWeight: 600 }}>
                    Edit
                  </Link>
                </div>
                <p className="journal-item-body">{s.journal}</p>
              </article>
            ))
          )}
        </section>
      )}

      <footer className="fine-print">
        Keep this tab open in Chrome or Edge (Android or desktop) so your ring
        stays connected. Your crisis hotline{" "}
        <a href={`tel:${fallbackResource.tel}`}>{fallbackResource.label}</a> is
        always one tap away.
      </footer>
    </MobileShell>
  );
}

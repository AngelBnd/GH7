/* Home screen — aligned with Figma:
 *   - Home (node 56:216): user has saved contacts -> "Recent Contacts"
 *   - Home: Default (node 330:300): no saved contacts -> "Emergency Contact" / "Suicide Hotline"
 *   - Home: Connected (node 242:1443): Selfty Ring connected state with battery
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

function firstInitial(name) {
  if (!name || !name.trim()) return "?";
  return name.trim()[0].toUpperCase();
}

export default function Home() {
  const navigate = useNavigate();
  const { alert, ble, openPairModal, authUser, clearAuth } = useApp();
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
          clearAuth();
          navigate("/signin", { replace: true });
        } else {
          setAuthChecked(true);
        }
      });
    return () => {
      active = false;
    };
  }, [navigate, clearAuth]);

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

  const pillLabel = ble.connected
    ? "Connected"
    : ble.connecting
      ? "Connecting…"
      : "Not Connected";

  function handleRingAction() {
    openPairModal();
    // Web Bluetooth requires requestDevice() inside a direct user gesture.
    if (ble.supported && !ble.connected && ble.pairStage !== "found") {
      ble.scan();
    }
  }

  return (
    <MobileShell showNav tone="gradient">
      <header className="home-header">
        <div>
          <p className="home-greeting-sub">{timeGreeting()}</p>
          <h1 className="home-greeting-name">
            {dash?.user?.display_name || authUser?.display_name || "Selfty"}
          </h1>
        </div>
        <button
          type="button"
          className="header-circle-btn"
          disabled
          aria-label="Notifications (coming soon)"
          title="Notifications coming soon"
        >
          <BellHelpIcon size={22} />
        </button>
      </header>

      {/* 1. My Ring Card (Figma 56:216 / 242:1443) */}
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
                Web Bluetooth isn't supported in this browser. Use support below
                anytime.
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
          onClick={handleRingAction}
        >
          {ble.connected ? "Manage Ring" : "Connect Now"}
        </button>
      </section>

      {/* 2. Daily Check-In Card (Figma 56:216) */}
      <section className="checkin-card" aria-label="Daily Check-In">
        <h2 className="checkin-card-title">How are you feeling today?</h2>
        <p className="checkin-card-meta">
          <HourglassIcon size={13} />
          <span>Takes about 2 minutes</span>
        </p>

        {dash?.today?.checked_in ? (
          <>
            <Link
              to={`/checkin/${dash.today.session_id}`}
              className="btn btn-primary checkin-card-btn"
            >
              <CheckCircleIcon size={15} />
              <span>Checked In Today</span>
            </Link>
            <div className="checkin-card-footer">
              <span>Daily check-in completed</span>
              <span className="checkin-footer-status">
                <span className="checkin-footer-dot" aria-hidden="true" />
                <span>Today</span>
              </span>
            </div>
          </>
        ) : (
          <>
            <Link to="/checkin" className="btn btn-primary checkin-card-btn">
              <CheckCircleIcon size={15} />
              <span>Check In Now</span>
            </Link>
            <div className="checkin-card-footer">
              <span>One private check-in per day</span>
              <span className="checkin-footer-status">
                <span className="checkin-footer-dot" aria-hidden="true" />
                <span>Ready now</span>
              </span>
            </div>
          </>
        )}
      </section>

      {/* 3. Support Now Banner (Figma 56:216) */}
      <button
        type="button"
        className="support-banner"
        onClick={() => alert.startAlert("manual")}
      >
        <span className="support-banner-left">
          <HandHeartIcon size={36} />
          <span>I’d like support now</span>
        </span>
        <ChevronRightIcon size={18} />
      </button>

      {/* 4. Recent Contacts (Figma 56:216) OR Emergency Contact Fallback (Figma 330:300) */}
      <section
        className="recent-contacts-card"
        aria-label={topContact ? "Recent Contacts" : "Emergency Contact"}
      >
        {topContact ? (
          <>
            <h2 className="recent-contacts-title">Recent Contacts</h2>
            <p className="recent-contacts-sub">
              People you've reached out to recently
            </p>

            <div className="recent-contact-row">
              <div className="contact-avatar home-contact-avatar" aria-hidden="true">
                {firstInitial(topContact.label)}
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
                <PhoneIcon size={19} />
              </a>
            </div>
          </>
        ) : (
          <>
            <h2 className="recent-contacts-title">Emergency Contact</h2>
            <p className="recent-contacts-sub">
              People you can reach out for help
            </p>

            <div className="recent-contact-row">
              <div className="contact-avatar home-contact-avatar" aria-hidden="true">
                SH
              </div>
              <div className="recent-contact-info">
                <p className="recent-contact-name">Suicide Hotline</p>
                <p className="recent-contact-rel">Default Emergency Contact</p>
              </div>
              <a
                href={`tel:${fallbackResource.tel}`}
                className="call-pill-btn"
                aria-label={`Call Suicide Hotline (${fallbackResource.label})`}
              >
                <PhoneIcon size={19} />
              </a>
            </div>
          </>
        )}
      </section>
    </MobileShell>
  );
}

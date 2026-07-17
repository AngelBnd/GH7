/* The panic surface. Works signed out, offline, from a cold start.
 *
 * This route holds the BLE connection, so it's the page to leave open — the
 * browser tab must stay open/foregrounded for BLE to keep listening. That's a
 * known, accepted browser limitation; don't paper over it with background
 * tricks (a native wrapper is the real answer if it ever blocks us).
 */

import { useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import GroundingOverlay from "../components/GroundingOverlay";
import ResourceLinks from "../components/ResourceLinks";
import { DEFAULT_RESOURCES } from "../config";
import { useAlert } from "../hooks/useAlert";
import { useBleButton } from "../hooks/useBleButton";

export default function Home() {
  const { active, calmed, statusLines, resources, startAlert, cancelAlert } =
    useAlert();
  const ble = useBleButton(startAlert);
  const [searchParams, setSearchParams] = useSearchParams();

  // Arrived from the check-in result's "reach my contacts" button. The user
  // tapped it; we're honoring that tap, not deciding for them.
  const reach = searchParams.get("reach") === "1";
  useEffect(() => {
    if (reach) {
      startAlert("manual");
      setSearchParams({}, { replace: true }); // don't re-fire on refresh
    }
  }, [reach, startAlert, setSearchParams]);

  return (
    <>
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
          <Link to="/dashboard" className="header-link">
            Dashboard
          </Link>
        </header>

        <section className="card">
          <h2>Your button</h2>
          <p className={`status status-${ble.status.kind}`} role="status">
            {ble.status.text}
          </p>
          {ble.battery !== null && (
            <p className="battery" role="status">
              Button battery: {ble.battery}%
            </p>
          )}
          {ble.lowBattery && (
            <p className="notice">
              The button's battery is getting low. Charge it when you have a
              chance.
            </p>
          )}
          <button
            id="connect-btn"
            className="btn btn-primary"
            type="button"
            onClick={ble.pair}
            disabled={!ble.supported}
          >
            {ble.everConnected ? "Reconnect button" : "Connect button"}
          </button>
        </section>

        <section className="card">
          <h2>Without the button</h2>
          <p>You can also start the same support directly from here.</p>
          <button
            className="btn btn-secondary"
            type="button"
            onClick={() => startAlert("manual")}
          >
            I'd like support now
          </button>
        </section>

        <section className="card">
          <h2>Call someone right now</h2>
          <ResourceLinks resources={DEFAULT_RESOURCES} />
        </section>

        <footer className="fine-print">
          <p>
            Selfty pairing uses Web Bluetooth, which works in{" "}
            <strong>Chrome or Edge on desktop and Android</strong>. It is not
            available in Safari or on iPhone/iPad — there is no workaround for
            that; on those devices, use the on-screen button above.
          </p>
          <p>
            Keep this tab open and in the foreground so the button stays
            connected.
          </p>
          {!ble.supported && (
            <p className="notice">
              This browser doesn't support Web Bluetooth, so the physical button
              can't pair here. The on-screen support button still works.
            </p>
          )}
        </footer>
      </main>

      {active && (
        <GroundingOverlay
          calmed={calmed}
          statusLines={statusLines}
          resources={resources}
          onCancel={cancelAlert}
        />
      )}
    </>
  );
}

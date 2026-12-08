/* Selfty Ring BLE pairing bottom sheet (Figma Pair Device 228:596).
 *
 * Honest Web Bluetooth state machine:
 *   - Browser does NOT support Web Bluetooth -> clear fallback guidance.
 *   - Disconnected -> instructions + Connect button invoking native BLE chooser.
 *   - Connecting -> Loading spinner + live status.
 *   - Connected -> Ring visual, real device name, battery & disconnect option.
 */

import { useEffect } from "react";
import { useApp } from "../context/AppContext";
import { BatteryIcon, PinIcon } from "./Icons";

export default function PairDeviceModal() {
  const { ble, pairModalOpen, closePairModal } = useApp();

  useEffect(() => {
    if (!pairModalOpen) return;
    const onKey = (e) => {
      if (e.key === "Escape") closePairModal();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pairModalOpen, closePairModal]);

  if (!pairModalOpen) return null;

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Pair Selfty Ring"
      onClick={(e) => {
        if (e.target === e.currentTarget) closePairModal();
      }}
    >
      <div className="sheet-panel">
        <div className="sheet-handle" aria-hidden="true" />

        {!ble.supported ? (
          <>
            <h2 className="sheet-title">Bluetooth Unavailable</h2>
            <p className="sheet-sub">
              Web Bluetooth works in Chrome or Edge on desktop and Android. It is
              not available in Safari or on iPhone/iPad.
            </p>
            <img
              src="/assets/selfty-ring.png"
              alt="Selfty Ring"
              className="sheet-ring-visual"
            />
            <p className="sheet-sub">
              You can still tap <strong>I'd like support now</strong> on the Home
              screen anytime — it triggers the same instant grounding and alert.
            </p>
            <button type="button" className="btn btn-primary" onClick={closePairModal}>
              Got it
            </button>
          </>
        ) : ble.connecting ? (
          <>
            <h2 className="sheet-title">Loading…</h2>
            <p className="sheet-sub">{ble.status.text}</p>
            <div className="spinner-ring" role="status" aria-label="Connecting to ring" />
            <button
              type="button"
              className="btn btn-danger-soft"
              onClick={closePairModal}
            >
              Cancel
            </button>
          </>
        ) : ble.connected ? (
          <>
            <h2 className="sheet-title">Connected!</h2>
            <p className="sheet-sub">
              Your Selfty Ring is now successfully connected and ready to use
            </p>
            <img
              src="/assets/selfty-ring.png"
              alt="Connected Selfty Ring"
              className="sheet-ring-visual"
            />
            <p className="sheet-device-name">{ble.deviceInfo.name || "Selfty Ring"}</p>
            {ble.deviceInfo.id && (
              <p className="sheet-device-id">{ble.deviceInfo.id.slice(0, 16)}</p>
            )}

            <div className="sheet-stat-list">
              <div className="sheet-stat-pill">
                <BatteryIcon size={22} />
                <div>
                  <span className="sheet-stat-label">Battery Status</span>
                  <span className="sheet-stat-val">
                    {ble.battery !== null ? `${ble.battery}%` : "Available when reported"}
                  </span>
                </div>
              </div>
              <div className="sheet-stat-pill">
                <PinIcon size={22} />
                <div>
                  <span className="sheet-stat-label">Trigger</span>
                  <span className="sheet-stat-val">Double-press anytime</span>
                </div>
              </div>
            </div>

            {ble.lowBattery && (
              <p className="notice-banner" style={{ marginBottom: 14 }}>
                Your ring's battery is getting low. Charge it when you have a chance.
              </p>
            )}

            <div className="stack">
              <button type="button" className="btn btn-primary" onClick={closePairModal}>
                Ok
              </button>
              <button
                type="button"
                className="btn btn-danger-soft"
                onClick={() => {
                  ble.disconnect();
                  closePairModal();
                }}
              >
                Disconnect Ring
              </button>
            </div>
          </>
        ) : (
          <>
            <h2 className="sheet-title">Pair Selfty Ring</h2>
            <p className="sheet-sub">
              Keep your ring powered on nearby, then tap Connect to choose it from
              your browser's Bluetooth list.
            </p>
            <img
              src="/assets/selfty-ring.png"
              alt="Selfty Ring"
              className="sheet-ring-visual"
            />
            <p className="sheet-device-name">Selfty Ring</p>
            <p className="sheet-device-id">{ble.status.text}</p>
            <div className="stack">
              <button
                type="button"
                className="btn btn-success-soft"
                onClick={() => ble.pair()}
              >
                {ble.everConnected ? "Reconnect" : "Connect"}
              </button>
              <button
                type="button"
                className="btn btn-danger-soft"
                onClick={closePairModal}
              >
                Cancel
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

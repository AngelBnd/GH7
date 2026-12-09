/* Selfty Ring Pair / Search bottom sheet — aligned with Figma node 228:596:
 *   - Searching... (228:597..630): animated magnifying glass scan + Cancel pill
 *   - Found!       (228:788):      Selfty Ring visual + device name/id + Connect & Cancel
 *   - Loading...   (233:1231):     spinner ring + Cancel
 *   - Connected!   (233:919):      Ring visual + Battery/Connection pills + Ok button
 *
 * Includes honest fallbacks for unsupported browsers (Safari/iOS) and when the
 * user cancels the native Web Bluetooth device picker.
 */

import { useEffect } from "react";
import { useApp } from "../context/AppContext";
import { BatteryIcon, PinIcon } from "./Icons";

export default function PairDeviceModal() {
  const { ble, pairModalOpen, closePairModal } = useApp();

  useEffect(() => {
    if (!pairModalOpen) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") {
        ble.cancelPairing();
        closePairModal();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pairModalOpen, ble, closePairModal]);

  if (!pairModalOpen) return null;

  function handleCancel() {
    ble.cancelPairing();
    closePairModal();
  }

  const stage = !ble.supported
    ? "unsupported"
    : ble.connected
      ? "connected"
      : ble.pairStage;

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Pair Selfty Ring"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleCancel();
      }}
    >
      <div className="sheet-panel sheet-panel-figma">
        <div className="sheet-handle" aria-hidden="true" />

        {stage === "unsupported" && (
          <div className="sheet-stage">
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
              You can still tap <strong>I’d like support now</strong> on Home
              anytime for instant grounding and support.
            </p>
            <div className="sheet-actions">
              <button
                type="button"
                className="btn btn-danger-soft sheet-pill-btn"
                onClick={handleCancel}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {(stage === "searching" || stage === "idle") && (
          <div className="sheet-stage">
            <h2 className="sheet-title">Searching...</h2>
            <div className="search-scan-stage" role="status" aria-label="Searching for Selfty Ring">
              <img
                src="/assets/search-magnifier.png"
                alt=""
                className="search-magnifier-img"
              />
            </div>
            <div className="sheet-actions">
              <button
                type="button"
                className="btn btn-danger-soft sheet-pill-btn"
                onClick={handleCancel}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {(stage === "cancelled" || stage === "error") && (
          <div className="sheet-stage">
            <h2 className="sheet-title">
              {stage === "error" ? "Couldn't Connect" : "Searching..."}
            </h2>
            <p className="sheet-sub">
              {stage === "error"
                ? "We couldn't complete pairing with your Selfty Ring. Keep it nearby and try again."
                : "No Selfty Ring was selected. Make sure your ring is powered on nearby."}
            </p>
            <div className="search-scan-stage search-scan-stage-compact">
              <img
                src="/assets/search-magnifier.png"
                alt=""
                className="search-magnifier-static"
              />
            </div>
            <div className="sheet-actions">
              <button
                type="button"
                className="btn btn-success-soft sheet-pill-btn"
                onClick={() => ble.scan()}
              >
                Search Again
              </button>
              <button
                type="button"
                className="btn btn-danger-soft sheet-pill-btn"
                onClick={handleCancel}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {stage === "found" && (
          <div className="sheet-stage">
            <h2 className="sheet-title">Found!</h2>
            <img
              src="/assets/selfty-ring.png"
              alt="Found Selfty Ring"
              className="sheet-ring-visual sheet-ring-visual-lg"
            />
            <p className="sheet-device-name">
              {ble.deviceInfo.name || "Selfty Ring"}
            </p>
            <p className="sheet-device-id">
              {ble.deviceInfo.id ? ble.deviceInfo.id.slice(0, 16) : "BLE Device Ready"}
            </p>
            <div className="sheet-actions">
              <button
                type="button"
                className="btn btn-success-soft sheet-pill-btn"
                onClick={() => ble.connectSelected()}
              >
                Connect
              </button>
              <button
                type="button"
                className="btn btn-danger-soft sheet-pill-btn"
                onClick={handleCancel}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {stage === "loading" && (
          <div className="sheet-stage">
            <h2 className="sheet-title">Loading...</h2>
            <div className="sheet-spinner-stage">
              <div
                className="spinner-ring"
                role="status"
                aria-label="Connecting to Selfty Ring"
              />
            </div>
            <div className="sheet-actions">
              <button
                type="button"
                className="btn btn-danger-soft sheet-pill-btn"
                onClick={handleCancel}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {stage === "connected" && (
          <div className="sheet-stage">
            <h2 className="sheet-title">Connected!</h2>
            <p className="sheet-sub">
              Your Selfty Ring is now successfully connected and ready to use
            </p>
            <img
              src="/assets/selfty-ring.png"
              alt="Connected Selfty Ring"
              className="sheet-ring-visual"
            />
            <p className="sheet-device-name">
              {ble.deviceInfo.name || "Selfty Ring"}
            </p>
            <p className="sheet-device-id">
              {ble.deviceInfo.id ? ble.deviceInfo.id.slice(0, 16) : "BLE Connected"}
            </p>

            <div className="sheet-stat-list">
              <div className="sheet-stat-pill">
                <BatteryIcon size={22} />
                <div>
                  <span className="sheet-stat-label">Battery Status</span>
                  <span className="sheet-stat-val">
                    {ble.battery !== null ? `${ble.battery}%` : "Ready"}
                  </span>
                </div>
              </div>
              <div className="sheet-stat-pill">
                <PinIcon size={22} />
                <div>
                  <span className="sheet-stat-label">Status</span>
                  <span className="sheet-stat-val">Double-press ready</span>
                </div>
              </div>
            </div>

            {ble.lowBattery && (
              <p className="notice-banner" style={{ marginBottom: 14 }}>
                Your ring's battery is getting low. Charge it when you have a chance.
              </p>
            )}

            <div className="sheet-actions">
              <button
                type="button"
                className="btn btn-primary sheet-pill-btn"
                onClick={closePairModal}
              >
                Ok
              </button>
              <button
                type="button"
                className="btn btn-quiet btn-sm"
                onClick={() => {
                  ble.disconnect();
                  closePairModal();
                }}
              >
                Disconnect Ring
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

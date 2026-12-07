/* Global application context:
 *   1. Crisis alert state (useAlert) — lives above routes so the grounding
 *      overlay can open from ANY screen and never drops on navigation.
 *   2. Web Bluetooth state (useBleButton) — stays alive across tab switches
 *      (Home / Contact / Profile) so the ring never disconnects while browsing.
 *   3. Local UI preferences (language for speech recognition, sound toggle).
 *
 * Notice: no auth state or api.js calls happen inside this provider's crisis
 * path, so `/` and the panic overlay remain 100% offline-first and unblocked.
 */

import { createContext, useCallback, useContext, useState } from "react";
import { useAlert } from "../hooks/useAlert";
import { useBleButton } from "../hooks/useBleButton";

const PREFS_KEY = "selfty_prefs_v1";

function loadPrefs() {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        language: parsed.language === "id-ID" ? "id-ID" : "en-US",
        soundEffects: Boolean(parsed.soundEffects),
      };
    }
  } catch {
    /* ignore malformed storage */
  }
  return { language: "en-US", soundEffects: false };
}

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const alert = useAlert();
  const ble = useBleButton(alert.startAlert);
  const [pairModalOpen, setPairModalOpen] = useState(false);
  const [prefs, setPrefs] = useState(loadPrefs);

  const updatePrefs = useCallback((patch) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      } catch {
        /* storage unavailable */
      }
      return next;
    });
  }, []);

  const openPairModal = useCallback(() => setPairModalOpen(true), []);
  const closePairModal = useCallback(() => setPairModalOpen(false), []);

  return (
    <AppContext.Provider
      value={{
        alert,
        ble,
        pairModalOpen,
        openPairModal,
        closePairModal,
        prefs,
        updatePrefs,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}

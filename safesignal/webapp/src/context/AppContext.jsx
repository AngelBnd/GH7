/* Global application context:
 *   1. Crisis alert state (useAlert) — lives above routes so the grounding
 *      overlay can open from ANY screen and never drops on navigation.
 *   2. Web Bluetooth state (useBleButton) — stays alive across tab switches
 *      (Home / Contact / Profile) so the ring never disconnects while browsing.
 *   3. Auth session state (authStatus, authUser) — powers GuestRoute guards so
 *      signed-in users can never navigate back to `/`, `/signin`, or `/signup`
 *      until they explicitly log out. Never blocks the crisis overlay offline.
 *   4. Local UI preferences (language for speech recognition, sound toggle).
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { api } from "../api";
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

  const [authStatus, setAuthStatus] = useState("loading"); // "loading" | "authenticated" | "unauthenticated"
  const [authUser, setAuthUser] = useState(null);

  const refreshAuth = useCallback(async () => {
    try {
      const me = await api("/me");
      setAuthUser(me);
      setAuthStatus("authenticated");
      return me;
    } catch (err) {
      if (err.status === 401) {
        setAuthUser(null);
        setAuthStatus("unauthenticated");
      } else {
        // Offline / server unreachable: don't trap the user in a spinner.
        setAuthStatus((prev) => (prev === "loading" ? "unauthenticated" : prev));
      }
      return null;
    }
  }, []);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  // Re-verify auth if the browser restores a page from bfcache via Back/Forward.
  useEffect(() => {
    const onPageShow = (event) => {
      if (event.persisted) refreshAuth();
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, [refreshAuth]);

  const setAuthenticatedUser = useCallback((user) => {
    setAuthUser(user);
    setAuthStatus("authenticated");
  }, []);

  const markPreAssessmentCompleted = useCallback(() => {
    setAuthUser((prev) =>
      prev ? { ...prev, pre_assessment_completed: true } : prev
    );
  }, []);

  const clearAuth = useCallback(() => {
    setAuthUser(null);
    setAuthStatus("unauthenticated");
  }, []);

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
        authStatus,
        authUser,
        refreshAuth,
        setAuthenticatedUser,
        markPreAssessmentCompleted,
        clearAuth,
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

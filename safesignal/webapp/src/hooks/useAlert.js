/* The alert flow.
 *
 * Priority order, unchanged from the vanilla implementation:
 *   1. Show the grounding overlay INSTANTLY — never wait on the network, the
 *      server, or geolocation.
 *   2. In parallel, notify /trigger (which places the Twilio call + SMS) and
 *      stream live status back over /ws.
 *
 * This module deliberately imports nothing from api.js — the crisis path must
 * not depend on the account layer.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import {
  DEFAULT_RESOURCES,
  DEVICE_TOKEN_KEY,
  GEO_TIMEOUT_MS,
  SERVER_CANCEL_URL,
  SERVER_HTTP_URL,
  SERVER_WS_URL,
  TRIGGER_FETCH_RETRIES,
} from "../config";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function getLocationQuickly() {
  return new Promise((resolve) => {
    if (!("geolocation" in navigator)) return resolve(null);
    const timer = setTimeout(() => resolve(null), GEO_TIMEOUT_MS);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        clearTimeout(timer);
        resolve({
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          accuracy_m: Math.round(pos.coords.accuracy),
        });
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      },
      { enableHighAccuracy: false, timeout: GEO_TIMEOUT_MS, maximumAge: 60000 }
    );
  });
}

export function useAlert() {
  const [active, setActive] = useState(false);
  const [calmed, setCalmed] = useState(false);
  const [statusLines, setStatusLines] = useState([]);
  const [resources, setResources] = useState(DEFAULT_RESOURCES);

  // Refs, not state: the async paths below read these after awaits, where a
  // stale closure over state would silently do the wrong thing.
  const activeRef = useRef(false);
  const alertIdRef = useRef(null);
  const wsRef = useRef(null);
  const wakeLockRef = useRef(null);

  const addStatusLine = useCallback((text, isError = false) => {
    setStatusLines((lines) => [...lines, { text, isError }]);
  }, []);

  // --- Wake lock ---------------------------------------------------------
  const acquireWakeLock = useCallback(async () => {
    if (!("wakeLock" in navigator)) return;
    try {
      wakeLockRef.current = await navigator.wakeLock.request("screen");
    } catch (err) {
      console.warn("Wake lock refused:", err.message);
    }
  }, []);

  const releaseWakeLock = useCallback(() => {
    if (wakeLockRef.current) {
      wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
    }
  }, []);

  // --- Live status socket -------------------------------------------------
  const closeStatusSocket = useCallback(() => {
    if (wsRef.current) {
      wsRef.current.onclose = null;
      try {
        wsRef.current.close();
      } catch {
        /* already closed */
      }
      wsRef.current = null;
    }
  }, []);

  const openStatusSocket = useCallback(() => {
    closeStatusSocket();
    try {
      const ws = new WebSocket(SERVER_WS_URL);
      wsRef.current = ws;
      ws.onmessage = (event) => addStatusLine(event.data);
      ws.onclose = () => {
        // Keep listening while the alert is live; the server may come back.
        if (activeRef.current) setTimeout(openStatusSocket, 3000);
      };
      ws.onerror = () => ws.close();
    } catch (err) {
      console.warn("WebSocket unavailable:", err.message);
    }
  }, [addStatusLine, closeStatusSocket]);

  // --- Server notify ------------------------------------------------------
  const notifyServer = useCallback(
    async (source) => {
      const payload = {
        alert_id: alertIdRef.current,
        source, // "button" | "manual"
        triggered_at: new Date().toISOString(),
        location: await getLocationQuickly(),
      };

      const headers = { "Content-Type": "application/json" };
      const deviceToken = localStorage.getItem(DEVICE_TOKEN_KEY);
      // No token is a supported case: an unpaired browser still triggers, and
      // the server falls back to the default resources. Never gate on sign-in.
      if (deviceToken) headers["X-Device-Token"] = deviceToken;

      for (let attempt = 1; attempt <= TRIGGER_FETCH_RETRIES; attempt++) {
        if (!activeRef.current) return; // cancelled while retrying
        try {
          const res = await fetch(SERVER_HTTP_URL, {
            method: "POST",
            headers,
            body: JSON.stringify(payload),
          });
          if (res.ok) {
            // Refresh the on-screen number if the server has a newer one; the
            // baked-in default already rendered, so this is a nicety.
            try {
              const data = await res.json();
              if (data?.resources?.length) setResources(data.resources);
            } catch {
              /* body isn't required */
            }
            return; // live updates now come over the socket
          }
          throw new Error(`HTTP ${res.status}`);
        } catch (err) {
          console.warn(`/trigger attempt ${attempt} failed:`, err.message);
          if (attempt === TRIGGER_FETCH_RETRIES) {
            addStatusLine(
              "Couldn't reach the alert service. The grounding steps above " +
                "still work — and if you can, call someone you trust directly.",
              true
            );
          } else {
            await sleep(1500 * attempt);
          }
        }
      }
    },
    [addStatusLine]
  );

  // --- Start / cancel -----------------------------------------------------
  const startAlert = useCallback(
    (source) => {
      if (activeRef.current) return; // debounce: an alert is already running
      activeRef.current = true;

      alertIdRef.current = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      // 1. Grounding UI first. React flushes this before paint; nothing below
      //    is awaited before it renders.
      setActive(true);
      setCalmed(false);
      setResources(DEFAULT_RESOURCES);
      setStatusLines([{ text: "Starting to reach your contact…", isError: false }]);

      // 2. Everything else in parallel; none of it can block the overlay.
      acquireWakeLock();
      openStatusSocket();
      notifyServer(source);
    },
    [acquireWakeLock, openStatusSocket, notifyServer]
  );

  const cancelAlert = useCallback(async () => {
    activeRef.current = false;
    setCalmed(true); // halts the breathing animation
    addStatusLine("Cancelling the alert…");

    try {
      const res = await fetch(SERVER_CANCEL_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ alert_id: alertIdRef.current }),
      });
      addStatusLine(
        res.ok ? "Alert cancelled." : "Cancel didn't reach the server.",
        !res.ok
      );
    } catch {
      addStatusLine(
        "Couldn't reach the server to cancel — your contact may still get a message.",
        true
      );
    }

    releaseWakeLock();
    closeStatusSocket();
    setTimeout(() => setActive(false), 1600);
  }, [addStatusLine, releaseWakeLock, closeStatusSocket]);

  // Wake locks are released automatically when the tab is hidden; re-acquire
  // when the user comes back mid-alert.
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "visible" && activeRef.current) {
        acquireWakeLock();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [acquireWakeLock]);

  useEffect(() => () => {
    closeStatusSocket();
    releaseWakeLock();
  }, [closeStatusSocket, releaseWakeLock]);

  return { active, calmed, statusLines, resources, startAlert, cancelAlert };
}

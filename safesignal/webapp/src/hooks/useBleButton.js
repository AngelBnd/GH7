/* Web Bluetooth pairing + reconnect for the physical Selfty Ring button.
 *
 * Supports the 4-stage Figma Pair Device flow (node 228:596):
 *   1. scan()            -> "searching" -> native chooser -> "found"
 *   2. connectSelected() -> "loading"   -> GATT connect   -> "connected"
 *   3. cancelPairing()   -> cleanly returns to idle / connected
 *   4. disconnect()      -> manual disconnect
 *
 * Hard constraint: Web Bluetooth only exists in Chrome/Edge on desktop and
 * Android. There is no Safari/iOS support and no polyfill.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import {
  BATTERY_CHAR_UUID,
  LOW_BATTERY_THRESHOLD,
  SERVICE_UUID,
  TRIGGER_CHAR_UUID,
} from "../config";

export function useBleButton(onTrigger) {
  const supported =
    typeof navigator !== "undefined" &&
    Boolean(navigator.bluetooth) &&
    typeof navigator.bluetooth.requestDevice === "function";

  const [status, setStatus] = useState({
    text: "Not connected",
    kind: "disconnected",
  });
  const [pairStage, setPairStage] = useState("idle");
  // "idle" | "searching" | "found" | "loading" | "connected" | "cancelled" | "error"

  const [battery, setBattery] = useState(null);
  const [everConnected, setEverConnected] = useState(false);
  const [deviceInfo, setDeviceInfo] = useState({ name: null, id: null });

  const deviceRef = useRef(null);
  const reconnectDelayRef = useRef(1000);
  const reconnectingRef = useRef(false);
  const manualDisconnectRef = useRef(false);
  const listenerBoundRef = useRef(false);

  // Keep the latest callback without re-subscribing the BLE listener.
  const onTriggerRef = useRef(onTrigger);
  useEffect(() => {
    onTriggerRef.current = onTrigger;
  }, [onTrigger]);

  const updateBattery = useCallback((pct) => setBattery(pct), []);

  const connectGatt = useCallback(async () => {
    setStatus({ text: "Connecting…", kind: "connecting" });
    setPairStage("loading");

    const server = await deviceRef.current.gatt.connect();
    if (manualDisconnectRef.current || !deviceRef.current) {
      try {
        if (server?.connected) server.disconnect();
      } catch {
        /* ignore */
      }
      return;
    }
    const service = await server.getPrimaryService(SERVICE_UUID);

    const triggerChar = await service.getCharacteristic(TRIGGER_CHAR_UUID);
    await triggerChar.startNotifications();
    triggerChar.addEventListener("characteristicvaluechanged", (event) => {
      if (event.target.value.getUint8(0) === 0x01) onTriggerRef.current("button");
    });

    try {
      const batteryChar = await service.getCharacteristic(BATTERY_CHAR_UUID);
      const initial = await batteryChar.readValue();
      updateBattery(initial.getUint8(0));
      await batteryChar.startNotifications();
      batteryChar.addEventListener("characteristicvaluechanged", (e) =>
        updateBattery(e.target.value.getUint8(0))
      );
    } catch (err) {
      // Battery is nice-to-have; the trigger path must not depend on it.
      console.warn("Battery characteristic unavailable:", err);
    }

    reconnectDelayRef.current = 1000;
    reconnectingRef.current = false;
    setEverConnected(true);
    setDeviceInfo({
      name: deviceRef.current?.name || "Selfty Ring",
      id: deviceRef.current?.id || null,
    });
    setPairStage("connected");
    setStatus({
      text: "Connected — double-press the button anytime",
      kind: "connected",
    });
  }, [updateBattery]);

  const scheduleReconnect = useCallback(() => {
    if (reconnectingRef.current || !deviceRef.current || manualDisconnectRef.current) {
      return;
    }
    reconnectingRef.current = true;
    setTimeout(async () => {
      reconnectingRef.current = false;
      if (
        manualDisconnectRef.current ||
        !deviceRef.current ||
        deviceRef.current.gatt.connected
      ) {
        return;
      }
      try {
        await connectGatt();
      } catch (err) {
        console.warn("Reconnect attempt failed:", err.message);
        reconnectDelayRef.current = Math.min(reconnectDelayRef.current * 2, 30000);
        scheduleReconnect();
      }
    }, reconnectDelayRef.current);
  }, [connectGatt]);

  // Step 1: Discover / choose a BLE ring -> lands on "found" (Figma 228:788).
  const scan = useCallback(async () => {
    if (!supported) return false;
    manualDisconnectRef.current = false;
    setPairStage("searching");
    setStatus({ text: "Searching…", kind: "connecting" });
    try {
      const device = await navigator.bluetooth.requestDevice({
        filters: [{ services: [SERVICE_UUID] }],
      });
      if (manualDisconnectRef.current) return false;
      deviceRef.current = device;
      listenerBoundRef.current = false;
      setDeviceInfo({
        name: device.name || "Selfty Ring",
        id: device.id || null,
      });
      setPairStage("found");
      setStatus({ text: "Ring found — ready to connect", kind: "connecting" });
      return true;
    } catch (err) {
      if (manualDisconnectRef.current) return false;
      if (err.name === "NotFoundError") {
        setPairStage("cancelled");
        setStatus({ text: "Not connected", kind: "disconnected" });
      } else {
        console.error("Device scan failed:", err);
        setPairStage("error");
        setStatus({ text: "Couldn't search — try again", kind: "disconnected" });
      }
      return false;
    }
  }, [supported]);

  // Step 2: Connect GATT on the discovered ring ("loading" -> "connected").
  const connectSelected = useCallback(async () => {
    if (!deviceRef.current) return false;
    manualDisconnectRef.current = false;
    try {
      if (!listenerBoundRef.current) {
        listenerBoundRef.current = true;
        deviceRef.current.addEventListener("gattserverdisconnected", () => {
          if (manualDisconnectRef.current) return;
          setStatus({ text: "Connection lost — reconnecting…", kind: "connecting" });
          setPairStage("loading");
          scheduleReconnect();
        });
      }
      await connectGatt();
      return true;
    } catch (err) {
      console.error("GATT connection failed:", err);
      setPairStage("error");
      setStatus({ text: "Couldn't connect — try again", kind: "disconnected" });
      return false;
    }
  }, [connectGatt, scheduleReconnect]);

  // Convenience one-step pair kept for backward compatibility.
  const pair = useCallback(async () => {
    const found = await scan();
    if (!found) return false;
    return connectSelected();
  }, [scan, connectSelected]);

  const cancelPairing = useCallback(() => {
    if (status.kind === "connected") {
      setPairStage("connected");
      return;
    }
    manualDisconnectRef.current = true;
    reconnectingRef.current = false;
    setPairStage("idle");
    setStatus({ text: "Not connected", kind: "disconnected" });
  }, [status.kind]);

  const disconnect = useCallback(() => {
    manualDisconnectRef.current = true;
    reconnectingRef.current = false;
    listenerBoundRef.current = false;
    try {
      if (deviceRef.current?.gatt?.connected) {
        deviceRef.current.gatt.disconnect();
      }
    } catch {
      /* already disconnected */
    }
    deviceRef.current = null;
    setBattery(null);
    setDeviceInfo({ name: null, id: null });
    setPairStage("idle");
    setStatus({ text: "Not connected", kind: "disconnected" });
  }, []);

  const connected = status.kind === "connected";
  const connecting = status.kind === "connecting";
  const lowBattery = battery !== null && battery <= LOW_BATTERY_THRESHOLD;

  return {
    supported,
    status,
    pairStage,
    connected,
    connecting,
    battery,
    lowBattery,
    everConnected,
    deviceInfo,
    scan,
    connectSelected,
    pair,
    cancelPairing,
    disconnect,
  };
}

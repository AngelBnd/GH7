/* Web Bluetooth pairing + reconnect for the physical button.
 *
 * Hard constraint: Web Bluetooth only exists in Chrome/Edge on desktop and
 * Android. There is no Safari/iOS support and no polyfill. Callers surface
 * `supported === false` in the UI rather than trying to work around it.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import {
  BATTERY_CHAR_UUID,
  LOW_BATTERY_THRESHOLD,
  SERVICE_UUID,
  TRIGGER_CHAR_UUID,
} from "../config";

export function useBleButton(onTrigger) {
  const supported = typeof navigator !== "undefined" && "bluetooth" in navigator;

  const [status, setStatus] = useState({
    text: "Not connected",
    kind: "disconnected",
  });
  const [battery, setBattery] = useState(null);
  const [everConnected, setEverConnected] = useState(false);

  const deviceRef = useRef(null);
  const reconnectDelayRef = useRef(1000);
  const reconnectingRef = useRef(false);
  // Keep the latest callback without re-subscribing the BLE listener.
  const onTriggerRef = useRef(onTrigger);
  useEffect(() => {
    onTriggerRef.current = onTrigger;
  }, [onTrigger]);

  const updateBattery = useCallback((pct) => setBattery(pct), []);

  const connectGatt = useCallback(async () => {
    setStatus({ text: "Connecting…", kind: "connecting" });
    const server = await deviceRef.current.gatt.connect();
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
    setStatus({
      text: "Connected — double-press the button anytime",
      kind: "connected",
    });
  }, [updateBattery]);

  const scheduleReconnect = useCallback(() => {
    if (reconnectingRef.current || !deviceRef.current) return;
    reconnectingRef.current = true;
    setTimeout(async () => {
      reconnectingRef.current = false;
      if (!deviceRef.current || deviceRef.current.gatt.connected) return;
      try {
        await connectGatt();
      } catch (err) {
        console.warn("Reconnect attempt failed:", err.message);
        reconnectDelayRef.current = Math.min(reconnectDelayRef.current * 2, 30000);
        scheduleReconnect();
      }
    }, reconnectDelayRef.current);
  }, [connectGatt]);

  const pair = useCallback(async () => {
    try {
      setStatus({ text: "Choosing device…", kind: "connecting" });
      const device = await navigator.bluetooth.requestDevice({
        filters: [{ services: [SERVICE_UUID] }],
      });
      deviceRef.current = device;
      device.addEventListener("gattserverdisconnected", () => {
        setStatus({ text: "Connection lost — reconnecting…", kind: "connecting" });
        scheduleReconnect();
      });
      await connectGatt();
    } catch (err) {
      // NotFoundError = user dismissed the chooser; not a failure worth alarm.
      if (err.name === "NotFoundError") {
        setStatus({ text: "Not connected", kind: "disconnected" });
      } else {
        console.error("Pairing failed:", err);
        setStatus({ text: "Couldn't connect — try again", kind: "disconnected" });
      }
    }
  }, [connectGatt, scheduleReconnect]);

  const lowBattery = battery !== null && battery <= LOW_BATTERY_THRESHOLD;

  return { supported, status, battery, lowBattery, everConnected, pair };
}

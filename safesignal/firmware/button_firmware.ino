/*
 * SafeSignal button firmware — ESP32 BLE peripheral.
 *
 * Behavior:
 *   - Advertises a custom GATT service.
 *   - A double-press of the button (two presses within DOUBLE_PRESS_WINDOW_MS)
 *     sends a notify on the trigger characteristic. Single presses do nothing.
 *   - Battery level (0-100) is notified periodically on the battery characteristic.
 *   - Advertising resumes automatically after a central disconnects.
 *
 * These UUIDs MUST match SERVICE_UUID / TRIGGER_CHAR_UUID / BATTERY_CHAR_UUID
 * at the top of webapp/app.js. A mismatch is the most common cause of
 * "it doesn't connect".
 */

#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>

// ---- Pins -----------------------------------------------------------------
#define BUTTON_PIN        4    // momentary button to GND, uses internal pull-up
#define BATTERY_ADC_PIN   34   // LiPo through 1:2 voltage divider (optional)
#define LED_PIN           2    // onboard LED: solid = connected, off = advertising

// ---- Timing ----------------------------------------------------------------
#define DOUBLE_PRESS_WINDOW_MS  600   // two presses within this window = trigger
#define DEBOUNCE_MS             35
#define BATTERY_INTERVAL_MS     30000

// ---- GATT UUIDs (keep in sync with webapp/app.js) ---------------------------
#define SERVICE_UUID       "b6f5d0a0-9c4e-4b8a-8f2d-1a2b3c4d5e6f"
#define TRIGGER_CHAR_UUID  "b6f5d0a1-9c4e-4b8a-8f2d-1a2b3c4d5e6f"
#define BATTERY_CHAR_UUID  "b6f5d0a2-9c4e-4b8a-8f2d-1a2b3c4d5e6f"

BLEServer *server = nullptr;
BLECharacteristic *triggerChar = nullptr;
BLECharacteristic *batteryChar = nullptr;

volatile bool centralConnected = false;

unsigned long lastPressMs = 0;      // time of the previous accepted press
unsigned long lastEdgeMs = 0;       // debounce bookkeeping
int lastStableLevel = HIGH;         // pull-up: HIGH = released, LOW = pressed
unsigned long lastBatteryMs = 0;

class ServerCallbacks : public BLEServerCallbacks {
  void onConnect(BLEServer *) override {
    centralConnected = true;
    digitalWrite(LED_PIN, HIGH);
    Serial.println("[BLE] Central connected");
  }
  void onDisconnect(BLEServer *) override {
    centralConnected = false;
    digitalWrite(LED_PIN, LOW);
    Serial.println("[BLE] Central disconnected — restarting advertising");
    // Resume advertising so the web app can reconnect without a power cycle.
    BLEDevice::startAdvertising();
  }
};

void setup() {
  Serial.begin(115200);
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  pinMode(LED_PIN, OUTPUT);
  digitalWrite(LED_PIN, LOW);

  BLEDevice::init("SafeSignal Button");
  server = BLEDevice::createServer();
  server->setCallbacks(new ServerCallbacks());

  BLEService *service = server->createService(SERVICE_UUID);

  triggerChar = service->createCharacteristic(
      TRIGGER_CHAR_UUID, BLECharacteristic::PROPERTY_NOTIFY);
  triggerChar->addDescriptor(new BLE2902());

  batteryChar = service->createCharacteristic(
      BATTERY_CHAR_UUID,
      BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_NOTIFY);
  batteryChar->addDescriptor(new BLE2902());
  uint8_t initial = readBatteryPercent();
  batteryChar->setValue(&initial, 1);

  service->start();

  BLEAdvertising *adv = BLEDevice::getAdvertising();
  adv->addServiceUUID(SERVICE_UUID);
  adv->setScanResponse(true);
  // Helps with iPhone-adjacent connection quirks on some stacks; harmless here.
  adv->setMinPreferred(0x06);
  adv->setMinPreferred(0x12);
  BLEDevice::startAdvertising();

  Serial.println("[BLE] Advertising as 'SafeSignal Button'");
  Serial.println("[BTN] Double-press within 600 ms to trigger");
}

void loop() {
  pollButton();
  pollBattery();
  delay(5);
}

// Debounced falling-edge detection; two accepted presses inside
// DOUBLE_PRESS_WINDOW_MS fire the trigger.
void pollButton() {
  int level = digitalRead(BUTTON_PIN);
  unsigned long now = millis();

  if (level != lastStableLevel && (now - lastEdgeMs) > DEBOUNCE_MS) {
    lastEdgeMs = now;
    lastStableLevel = level;

    if (level == LOW) {  // press
      if (lastPressMs != 0 && (now - lastPressMs) <= DOUBLE_PRESS_WINDOW_MS) {
        Serial.printf("[BTN] Double-press (%lums apart) — TRIGGER\n",
                      now - lastPressMs);
        sendTrigger();
        lastPressMs = 0;  // require a fresh pair for the next trigger
      } else {
        Serial.println("[BTN] Press 1 of 2 …");
        lastPressMs = now;
      }
    }
  }
}

void sendTrigger() {
  if (!centralConnected) {
    Serial.println("[BLE] No central connected — trigger not delivered");
    return;
  }
  uint8_t v = 0x01;
  triggerChar->setValue(&v, 1);
  triggerChar->notify();
  Serial.println("[BLE] Trigger notify sent");
}

void pollBattery() {
  unsigned long now = millis();
  if (now - lastBatteryMs < BATTERY_INTERVAL_MS) return;
  lastBatteryMs = now;

  uint8_t pct = readBatteryPercent();
  batteryChar->setValue(&pct, 1);
  if (centralConnected) batteryChar->notify();
  Serial.printf("[BAT] %u%%\n", pct);
}

// Reads the divider on BATTERY_ADC_PIN and maps a 1S LiPo (3.3-4.2 V) to 0-100.
// If no divider is wired, this floats — treat the value as decorative in dev.
uint8_t readBatteryPercent() {
  int raw = analogRead(BATTERY_ADC_PIN);          // 0-4095 at ~3.3 V full scale
  float volts = (raw / 4095.0f) * 3.3f * 2.0f;    // undo the 1:2 divider
  float pct = (volts - 3.3f) / (4.2f - 3.3f) * 100.0f;
  if (pct < 0) pct = 0;
  if (pct > 100) pct = 100;
  return (uint8_t)pct;
}

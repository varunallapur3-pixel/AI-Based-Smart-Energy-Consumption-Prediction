/**
 * VOLTIX ESP32 + INA219 DC Energy Monitor Firmware
 *
 * Hardware:
 *   - ESP32 Development Board (USB-C)
 *   - INA219 I2C High-Side DC Current & Voltage Sensor (0x40)
 *   - 5V DC Power Supply + LED/Resistor Load
 *
 * Default Wiring:
 *   INA219 VCC -> ESP32 3V3
 *   INA219 GND -> ESP32 GND
 *   INA219 SDA -> ESP32 GPIO21 (configurable in config.h)
 *   INA219 SCL -> ESP32 GPIO22 (configurable in config.h)
 *   Load Path: 5V+ -> INA219 VIN+ -> INA219 VIN- -> Load+ -> Load- -> 5V GND
 *
 * Required Arduino Libraries:
 *   - Adafruit INA219 (by Adafruit)
 *   - WebSockets (by Markus Sattler / Links2004)
 *   - ArduinoJson (by Benoit Blanchon, v6 or v7)
 *
 * Safety:
 *   NEVER connect this low-voltage DC prototype directly to 230V AC mains!
 */

#include <Arduino.h>
#include <Wire.h>
#include <WiFi.h>
#include <WebSocketsServer.h>
#include <Adafruit_INA219.h>
#include <ArduinoJson.h>

#if __has_include("config.h")
  #include "config.h"
#else
  #include "config.example.h"
#endif

Adafruit_INA219 ina219(INA219_I2C_ADDR);
WebSocketsServer webSocket = WebSocketsServer(WS_SERVER_PORT);

bool sensorDetected = false;
bool relayState = true;
unsigned long telemetryIntervalMs = TELEMETRY_INTERVAL_MS;
unsigned long lastTelemetryMs = 0;
unsigned long lastSensorRetryMs = 0;
unsigned long lastWifiCheckMs = 0;
unsigned long lastEnergyCalcMs = 0;
unsigned long sequenceId = 0;
double accumulatedEnergyKwh = 0.0;

// ----------------------------------------------------------------------------
// Sensor Initialization & Verification
// ----------------------------------------------------------------------------
bool initINA219() {
  Wire.begin(INA219_SDA_PIN, INA219_SCL_PIN);
  if (!ina219.begin(&Wire)) {
    sensorDetected = false;
    return false;
  }
  // Default calibration (32V, 2A) works well for 5V DC LED/resistor loads.
  // For higher precision at <400mA, you may switch to setCalibration_16V_400mA().
  ina219.setCalibration_32V_2A();
  sensorDetected = true;
  return true;
}

// ----------------------------------------------------------------------------
// Protocol Frame Builders
// ----------------------------------------------------------------------------
String buildHandshakeAckJson() {
  JsonDocument doc;
  doc["type"] = "handshake_ack";
  doc["device_id"] = DEVICE_ID;
  doc["sensor_model"] = "INA219";
  doc["measurement_type"] = "DC";
  doc["firmware_version"] = FIRMWARE_VERSION;
  doc["sensor_detected"] = sensorDetected;
  doc["ip"] = WiFi.status() == WL_CONNECTED ? WiFi.localIP().toString() : "0.0.0.0";
  doc["mac"] = WiFi.macAddress();
  doc["timestamp"] = millis();
  String out;
  serializeJson(doc, out);
  return out;
}

String buildErrorJson(const char* code, const char* message) {
  JsonDocument doc;
  doc["type"] = "error";
  doc["device_id"] = DEVICE_ID;
  doc["sensor_model"] = "INA219";
  doc["sensor_status"] = "SENSOR_ERROR";
  doc["sensor_detected"] = false;
  doc["code"] = code;
  doc["message"] = message;
  doc["wifi_rssi"] = WiFi.status() == WL_CONNECTED ? WiFi.RSSI() : 0;
  doc["uptime_ms"] = millis();
  doc["timestamp"] = millis();
  String out;
  serializeJson(doc, out);
  return out;
}

String buildTelemetryJson(float busVoltageV, float shuntVoltageMv, float currentMa, float powerMw) {
  float currentA = currentMa / 1000.0f;
  float powerW = powerMw / 1000.0f;
  JsonDocument doc;
  doc["type"] = "telemetry";
  doc["device_id"] = DEVICE_ID;
  doc["sensor_model"] = "INA219";
  doc["measurement_type"] = "DC";
  doc["firmware_version"] = FIRMWARE_VERSION;
  doc["sequence_id"] = ++sequenceId;
  doc["voltage_v"] = serialized(String(busVoltageV, 3));
  doc["bus_voltage_v"] = serialized(String(busVoltageV, 3));
  doc["shunt_voltage_mv"] = serialized(String(shuntVoltageMv, 3));
  doc["current_ma"] = serialized(String(currentMa, 2));
  doc["current_a"] = serialized(String(currentA, 4));
  doc["power_mw"] = serialized(String(powerMw, 2));
  doc["power_w"] = serialized(String(powerW, 4));
  doc["energy_kwh"] = serialized(String(accumulatedEnergyKwh, 7));
  doc["wifi_rssi"] = WiFi.status() == WL_CONNECTED ? WiFi.RSSI() : 0;
  doc["sensor_detected"] = sensorDetected;
  doc["sensor_status"] = sensorDetected ? "OK" : "SENSOR_ERROR";
  doc["relay_state"] = relayState;
  doc["uptime_ms"] = millis();
  String out;
  serializeJson(doc, out);
  return out;
}

// ----------------------------------------------------------------------------
// Command Handler (WebSocket & Serial)
// ----------------------------------------------------------------------------
void handleIncomingMessage(const String& raw, int8_t wsClientNum) {
  JsonDocument doc;
  DeserializationError err = deserializeJson(doc, raw);
  if (err) return;

  const char* type = doc["type"] | "";
  const char* cmd = doc["command"] | "";

  if (strcmp(type, "handshake") == 0) {
    String ack = buildHandshakeAckJson();
    if (wsClientNum >= 0) {
      webSocket.sendTXT(wsClientNum, ack);
    } else {
      Serial.println(ack);
    }
    return;
  }

  if (strcmp(type, "ping") == 0) {
    JsonDocument pong;
    pong["type"] = "pong";
    pong["device_id"] = DEVICE_ID;
    pong["sensor_detected"] = sensorDetected;
    pong["wifi_rssi"] = WiFi.status() == WL_CONNECTED ? WiFi.RSSI() : 0;
    pong["uptime_ms"] = millis();
    String out;
    serializeJson(pong, out);
    if (wsClientNum >= 0) {
      webSocket.sendTXT(wsClientNum, out);
    } else {
      Serial.println(out);
    }
    return;
  }

  if (strcmp(cmd, "ZERO_CALIBRATE") == 0) {
    accumulatedEnergyKwh = 0.0;
    JsonDocument ack;
    ack["type"] = "command_ack";
    ack["device_id"] = DEVICE_ID;
    ack["command"] = "ZERO_CALIBRATE";
    ack["status"] = "ok";
    String out;
    serializeJson(ack, out);
    if (wsClientNum >= 0) webSocket.sendTXT(wsClientNum, out);
    Serial.println(out);
  } else if (strcmp(cmd, "SET_REPORT_RATE") == 0) {
    unsigned long rate = doc["parameters"]["interval_ms"] | TELEMETRY_INTERVAL_MS;
    if (rate >= 250 && rate <= 60000) {
      telemetryIntervalMs = rate;
    }
  } else if (strcmp(cmd, "TRIP_RELAY") == 0 || strcmp(cmd, "CLOSE_RELAY") == 0) {
    relayState = (strcmp(cmd, "CLOSE_RELAY") == 0);
    if (RELAY_GPIO_PIN >= 0) {
      digitalWrite(RELAY_GPIO_PIN, relayState ? HIGH : LOW);
    }
  } else if (strcmp(cmd, "REBOOT") == 0) {
    delay(100);
    ESP.restart();
  }
}

void onWebSocketEvent(uint8_t num, WStype_t type, uint8_t* payload, size_t length) {
  switch (type) {
    case WStype_CONNECTED: {
      String ack = buildHandshakeAckJson();
      webSocket.sendTXT(num, ack);
      break;
    }
    case WStype_TEXT: {
      String msg((char*)payload, length);
      handleIncomingMessage(msg, (int8_t)num);
      break;
    }
    default:
      break;
  }
}

// ----------------------------------------------------------------------------
// Wi-Fi Connection Manager
// ----------------------------------------------------------------------------
void connectWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  unsigned long startAttempt = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - startAttempt < 12000) {
    delay(250);
  }
}

// ----------------------------------------------------------------------------
// Setup & Main Loop
// ----------------------------------------------------------------------------
void setup() {
  Serial.begin(115200);
  delay(200);

  if (RELAY_GPIO_PIN >= 0) {
    pinMode(RELAY_GPIO_PIN, OUTPUT);
    digitalWrite(RELAY_GPIO_PIN, HIGH);
  }

  initINA219();
  connectWiFi();

  webSocket.begin();
  webSocket.onEvent(onWebSocketEvent);

  lastEnergyCalcMs = millis();
  lastTelemetryMs = millis();

  // Print initial handshake over USB Serial
  Serial.println(buildHandshakeAckJson());
}

void loop() {
  webSocket.loop();

  // Handle incoming USB Serial JSON commands
  if (Serial.available()) {
    String line = Serial.readStringUntil('\n');
    line.trim();
    if (line.length() > 0) {
      handleIncomingMessage(line, -1);
    }
  }

  unsigned long now = millis();

  // Periodic Wi-Fi reconnect check (every 15s if disconnected)
  if (WiFi.status() != WL_CONNECTED && (now - lastWifiCheckMs >= 15000)) {
    lastWifiCheckMs = now;
    WiFi.disconnect();
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  }

  // Retry INA219 detection if missing (every 5s)
  if (!sensorDetected && (now - lastSensorRetryMs >= 5000)) {
    lastSensorRetryMs = now;
    if (!initINA219()) {
      String errJson = buildErrorJson(
        "SENSOR_NOT_DETECTED",
        "INA219 not detected on I2C bus. Verify 3V3, GND, SDA, and SCL wiring."
      );
      Serial.println(errJson);
      webSocket.broadcastTXT(errJson);
    }
  }

  // Periodic Telemetry Sampling & Broadcast
  if (now - lastTelemetryMs >= telemetryIntervalMs) {
    lastTelemetryMs = now;

    if (!sensorDetected) {
      return;
    }

    // Read INA219 bus voltage (V), shunt voltage (mV), current (mA), and power (mW)
    float busVoltageV = ina219.getBusVoltage_V();
    float shuntVoltageMv = ina219.getShuntVoltage_mV();
    float currentMa = ina219.getCurrent_mA();
    float powerMw = ina219.getPower_mW();

    // Guard against NaN / negative noise floor
    if (isnan(busVoltageV) || busVoltageV < 0.0f) busVoltageV = 0.0f;
    if (isnan(shuntVoltageMv)) shuntVoltageMv = 0.0f;
    if (isnan(currentMa) || currentMa < 0.0f) currentMa = 0.0f;
    if (isnan(powerMw) || powerMw < 0.0f) powerMw = busVoltageV * currentMa;

    float currentA = currentMa / 1000.0f;
    float powerW = powerMw / 1000.0f;

    // Accumulate energy (kWh) using actual elapsed time
    double dtHours = (double)(now - lastEnergyCalcMs) / 3600000.0;
    lastEnergyCalcMs = now;
    if (dtHours > 0.0 && dtHours < 1.0) {
      accumulatedEnergyKwh += ((double)powerW * dtHours) / 1000.0;
    }

    String frame = buildTelemetryJson(busVoltageV, shuntVoltageMv, currentMa, powerMw);
    Serial.println(frame);
    webSocket.broadcastTXT(frame);
  }
}

# VOLTIX — ESP32 + INA219 Hardware Integration & Deployment Guide

## 1. Safety & Wiring (5V DC Prototype)

> **WARNING:** Never connect this low-voltage INA219 prototype directly to 230V AC household mains.

### I2C & Power Connections
- `INA219 VCC` → `ESP32 3V3`
- `INA219 GND` → `ESP32 GND`
- `INA219 SDA` → `ESP32 GPIO21` (configurable in `config.h`)
- `INA219 SCL` → `ESP32 GPIO22` (configurable in `config.h`)

### Load Measurement Path
- `5V Supply (+)` → `INA219 VIN+`
- `INA219 VIN−` → `LED / Resistor Load (+)`
- `Load (−)` → `5V Supply (−) / GND`

---

## 2. ESP32 Firmware Setup

1. Copy `firmware/esp32_ina219/config.example.h` to `firmware/esp32_ina219/config.h`.
2. Fill in `WIFI_SSID`, `WIFI_PASSWORD`, and `DEVICE_ID` (default: `ESP32_INA219_01`).
3. Flash `firmware/esp32_ina219/esp32_ina219.ino` using Arduino IDE (with `Adafruit INA219`, `WebSockets`, and `ArduinoJson` libraries) or PlatformIO:
   ```bash
   cd firmware/esp32_ina219
   pio run -t upload
   pio device monitor -b 115200
   ```
4. Note the ESP32 IP address printed on Serial Monitor (WebSocket listens on port `81`).

---

## 3. Communication Protocol (Shared JSON)

- **Handshake Request** (Client → ESP32):
  `{"type":"handshake","client":"VOLTIX_WEB"}`
- **Handshake Ack** (ESP32 → Client):
  `{"type":"handshake_ack","device_id":"ESP32_INA219_01","sensor_model":"INA219","measurement_type":"DC","firmware_version":"2.5.0-ina219","sensor_detected":true,"ip":"192.168.1.50","mac":"..."}`
- **Telemetry Frame** (ESP32 → Client, every 1s):
  `{"type":"telemetry","device_id":"ESP32_INA219_01","sensor_model":"INA219","measurement_type":"DC","sequence_id":42,"voltage_v":5.02,"current_a":0.018,"power_w":0.0904,"energy_kwh":0.000012,"wifi_rssi":-54,"sensor_detected":true}`
- **Heartbeat**: `{"type":"ping"}` ↔ `{"type":"pong",...}`
- **Sensor Error**: `{"type":"error","code":"SENSOR_NOT_DETECTED","message":"..."}`

---

## 4. Operating Environments

### A. Local Development (`http://localhost:3000` + `http://localhost:8000`)
- Browser connects directly to `ws://<ESP32_IP>:81` (same 2.4 GHz LAN) OR via **USB-C Web Serial** (Chrome/Edge).
- Frontend automatically persists physical telemetry to `POST /api/telemetry`.

### B. Deployed Website (Vercel HTTPS)
- Browsers block insecure `ws://192.168.x.x:81` from `https://` pages (Mixed Content), and Vercel cloud cannot reach private LAN IPs.
- Run the local Python bridge on your laptop on the same LAN as the ESP32:
  ```bash
  pip install -r gateway/requirements.txt
  python gateway/voltix_gateway.py --ws ws://192.168.1.50:81 --api https://YOUR_BACKEND_URL/api --token YOUR_GATEWAY_TOKEN
  ```
- Or via USB Serial:
  ```bash
  python gateway/voltix_gateway.py --serial COM5 --api https://YOUR_BACKEND_URL/api --token YOUR_GATEWAY_TOKEN
  ```

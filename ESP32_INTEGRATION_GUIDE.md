# VOLTIX ESP32 Integration Guide

## 1. Firmware Configuration
1. Copy `firmware/esp32_ina219/config.example.h` to `firmware/esp32_ina219/config.h` (gitignored).
2. Set `WIFI_SSID`, `WIFI_PASSWORD`, `DEVICE_ID` (e.g. `ESP32_INA219_01`), and `INA219_I2C_ADDR` (`0x40`).
3. Flash `firmware/esp32_ina219/esp32_ina219.ino` via Arduino IDE or PlatformIO (`pio run -t upload`).

## 2. Expected JSON Telemetry Payload (ESP32 -> Gateway -> Backend)
```json
{
  "device_id": "ESP32_INA219_01",
  "bus_voltage_v": 5.02,
  "shunt_voltage_mv": 14.5,
  "current_ma": 250.0,
  "power_mw": 1255.0,
  "energy_kwh": 0.000125,
  "sensor_model": "INA219",
  "sensor_status": "OK",
  "measurement_type": "DC",
  "sequence_id": 42,
  "rssi_dbm": -54,
  "source_type": "PHYSICAL"
}
```

## 3. Authentication
1. Register the device via `POST /api/devices` with `device_type: "PHYSICAL"`.
2. Issue a per-device token via `POST /api/devices/ESP32_INA219_01/token`.
3. Pass the token in `X-Device-Token` (or `VOLTIX_DEVICE_TOKEN` env var in `gateway/voltix_gateway.py`).

## 4. Running the Gateway Bridge
```powershell
# Over Wi-Fi WebSocket
python gateway/voltix_gateway.py --ws ws://<ESP32_IP>:81 --api http://localhost:8000/api --device-token <TOKEN>

# Or over USB Serial
python gateway/voltix_gateway.py --serial COM5 --api http://localhost:8000/api --device-token <TOKEN>
```
